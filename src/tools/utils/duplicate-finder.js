// Duplicate File Finder: size → quick partial hash → full SHA-256. Optional look-alike image detection (perceptual hash).
import { h, checkbox, results, createStatus, errorMessage, formatBytes, button, download, icon } from '../../ui.js';
import { folderPicker, sha256Blob, Sha256, csvBlob, statGrid, yieldUI, put } from '../docs/_files-common.js';

const PART = 64 * 1024;
/** Cheap pre-filter: hash of the first and last 64 KB (plus the middle for big files). */
async function quickHash(file) {
  if (file.size <= PART * 3) return sha256Blob(file);
  const hs = new Sha256();
  const mid = Math.floor(file.size / 2);
  for (const [a, b] of [[0, PART], [mid, mid + PART], [file.size - PART, file.size]]) hs.update(new Uint8Array(await file.slice(a, b).arrayBuffer()));
  return hs.hex();
}

const IMG_RE = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;
/** 64-bit difference hash of an image (as a 16-hex-digit string), or null. */
async function dHash(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { return null; }
  const c = document.createElement('canvas'); c.width = 9; c.height = 8;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, 9, 8);
  if (bmp.close) bmp.close();
  const d = ctx.getImageData(0, 0, 9, 8).data;
  const g = (x, y) => { const i = (y * 9 + x) * 4; return d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; };
  let bits = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += g(x, y) > g(x + 1, y) ? '1' : '0';
  return BigInt(`0b${bits}`).toString(16).padStart(16, '0');
}
const hamming = (a, b) => { let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`); let n = 0; while (x) { n += Number(x & 1n); x >>= 1n; } return n; };

export async function mount(root) {
  const status = createStatus();
  const o = { similar: false, ignoreEmpty: true };
  let items = [];
  let abort = null;
  const out = h('div', {});
  const head = h('div', {});
  root.append(h('div', { class: 'fx-wrap' }, head, status.el, out));

  const start = () => {
    items = []; out.replaceChildren(); status.clear();
    put(head, 
      folderPicker({ label: 'Choose a folder or files to check', hint: 'Files are compared by their content, not their names. Everything is read on your device; nothing is uploaded or deleted.', onItems: (its) => { items = its; ready(); } }),
      h('div', { class: 'fx-row' }, checkbox('Also find look-alike images (resized or re-saved copies)', o.similar, (v) => { o.similar = v; }), checkbox('Ignore empty files', o.ignoreEmpty, (v) => { o.ignoreEmpty = v; })));
  };

  const ready = () => {
    const total = items.reduce((s, x) => s + x.file.size, 0);
    put(head, h('div', { class: 'fx-panel fx-row' },
      h('div', { class: 'fx-grow' }, h('strong', {}, `${items.length.toLocaleString()} files`), ` · ${formatBytes(total)}`),
      checkbox('Look-alike images', o.similar, (v) => { o.similar = v; }),
      button('Find duplicates', scan, { iconName: 'Search' }),
      button('Start over', start, { variant: 'ghost', iconName: 'RotateCcw' })));
    scan();
  };

  async function scan() {
    if (abort) abort.abort();
    abort = new AbortController();
    const { signal } = abort;
    out.replaceChildren();
    const cancelBtn = button('Cancel', () => abort.abort(), { variant: 'ghost', iconName: 'X' });
    out.append(cancelBtn);
    try {
      const pool = items.filter((x) => !(o.ignoreEmpty && x.file.size === 0));
      // 1) by size
      const bySize = new Map();
      for (const it of pool) { if (!bySize.has(it.file.size)) bySize.set(it.file.size, []); bySize.get(it.file.size).push(it); }
      const sizeGroups = [...bySize.values()].filter((g) => g.length > 1);
      const cand = sizeGroups.flat();
      // 2) quick hash
      let n = 0;
      const byQuick = new Map();
      for (const it of cand) {
        if (signal.aborted) throw new Error('Cancelled.');
        status.busy(`Comparing ${cand.length.toLocaleString()} same-size files...`, (n++ / Math.max(1, cand.length)) * 0.3);
        let q;
        try { q = await quickHash(it.file); } catch { continue; }
        const k = `${it.file.size}:${q}`;
        if (!byQuick.has(k)) byQuick.set(k, []);
        byQuick.get(k).push(it);
        if (n % 40 === 0) await yieldUI();
      }
      // 3) full hash where still ambiguous (small files were already fully hashed)
      const groups = [];
      const pend = [...byQuick.values()].filter((g) => g.length > 1);
      const bytes = pend.reduce((s, g) => s + (g[0].file.size > PART * 3 ? g.length * g[0].file.size : 0), 0);
      let done = 0;
      for (const g of pend) {
        if (g[0].file.size <= PART * 3) { groups.push(g); continue; }
        const byFull = new Map();
        for (const it of g) {
          if (signal.aborted) throw new Error('Cancelled.');
          status.busy(`Verifying ${it.path}`, 0.3 + (done / Math.max(1, bytes)) * 0.6);
          let fx;
          try { fx = await sha256Blob(it.file, (p) => status.progress(0.3 + ((done + it.file.size * p) / Math.max(1, bytes)) * 0.6), { signal }); } catch (e) { if (signal.aborted) throw new Error('Cancelled.'); continue; }
          done += it.file.size;
          if (!byFull.has(fx)) byFull.set(fx, []);
          byFull.get(fx).push(it);
        }
        for (const gg of byFull.values()) if (gg.length > 1) groups.push(gg);
      }
      groups.sort((a, b) => b[0].file.size * (b.length - 1) - a[0].file.size * (a.length - 1));
      for (const g of groups) g.sort((a, b) => a.path.length - b.path.length || a.path.localeCompare(b.path));

      // 4) look-alike images
      let similar = [];
      if (o.similar) {
        const exact = new Set(groups.flatMap((g) => g.slice(1)));
        const imgs = pool.filter((x) => IMG_RE.test(x.file.name) && !exact.has(x));
        const hashes = [];
        let k = 0;
        for (const it of imgs) {
          if (signal.aborted) throw new Error('Cancelled.');
          status.busy(`Comparing images... ${++k} of ${imgs.length}`, 0.9 + (k / imgs.length) * 0.1);
          const d = await dHash(it.file);
          if (d) hashes.push({ it, d });
        }
        const used = new Set();
        for (let i = 0; i < hashes.length; i++) {
          if (used.has(i)) continue;
          const g = [hashes[i].it];
          for (let j = i + 1; j < hashes.length; j++) if (!used.has(j) && hamming(hashes[i].d, hashes[j].d) <= 6) { g.push(hashes[j].it); used.add(j); }
          if (g.length > 1) similar.push(g);
        }
        similar = similar.filter((g) => g.length > 1);
      }
      status.clear();
      show(pool, groups, similar);
    } catch (e) { status.error(errorMessage(e)); out.replaceChildren(); }
  }

  function show(pool, groups, similar) {
    const dupFiles = groups.reduce((s, g) => s + g.length - 1, 0);
    const wasted = groups.reduce((s, g) => s + g[0].file.size * (g.length - 1), 0);
    const total = pool.reduce((s, x) => s + x.file.size, 0);
    const dupSet = new Set(groups.flatMap((g) => g.slice(1)));
    const csv = () => csvBlob([['Group', 'Keep/Duplicate', 'Path', 'Size (bytes)', 'Modified'],
      ...groups.flatMap((g, i) => g.map((x, j) => [i + 1, j === 0 ? 'keep' : 'duplicate', x.path, x.file.size, new Date(x.file.lastModified).toISOString()]))]);
    const groupEl = (g, i, label) => h('section', { class: 'fx-dupe' },
      h('header', {}, h('span', {}, `${label} ${i + 1}`), h('span', { class: 'muted' }, `${g.length} files · ${formatBytes(g[0].file.size)} each`),
        label === 'Group' ? h('span', { class: 'muted' }, `wastes ${formatBytes(g[0].file.size * (g.length - 1))}`) : null),
      h('ul', {}, g.map((x, j) => h('li', { class: j === 0 ? 'keep' : '' }, j === 0 ? icon('Check', 14) : icon('Copy', 14), ' ', x.path, label !== 'Group' ? ` (${formatBytes(x.file.size)})` : ''))));
    const MAXSHOW = 300;
    const unique = pool.filter((x) => !dupSet.has(x));
    const uniqueBytes = unique.reduce((s, x) => s + x.file.size, 0);
    const zipHolder = h('div', {});
    put(out, 
      statGrid([['Files checked', pool.length.toLocaleString()], ['Duplicate groups', groups.length.toLocaleString()], ['Extra copies', dupFiles.toLocaleString()], ['Wasted space', formatBytes(wasted)], ['Share of total', total ? `${((wasted / total) * 100).toFixed(1)}%` : '0%']]),
      groups.length ? h('div', { class: 'fx-row' },
        button('Export report (CSV)', () => download(csv(), 'duplicate-files.csv'), { variant: 'secondary', iconName: 'FileSpreadsheet' }),
        button(`Download unique files as ZIP (${formatBytes(uniqueBytes)})`, async (e) => {
          const b = e.currentTarget; b.disabled = true; status.busy('Building ZIP...');
          try {
            if (uniqueBytes > 1.5 * 1024 ** 3) throw new Error('The unique files total more than 1.5 GB, which is too large to zip in the browser. Use the CSV report to clean up instead.');
            const { default: JSZip } = await import('jszip');
            const zip = new JSZip();
            for (const x of unique) zip.file(x.path, x.file, { date: new Date(x.file.lastModified) });
            const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', streamFiles: true }, (m) => status.progress(m.percent / 100, 'Building ZIP...'));
            status.clear();
            put(zipHolder, results([{ name: 'unique-files.zip', blob, note: `${unique.length} files without the duplicate copies` }], { title: 'Unique files' }));
          } catch (err) { status.error(errorMessage(err)); } finally { b.disabled = false; }
        }, { variant: 'secondary', iconName: 'FileArchive' })) : h('p', { class: 'note' }, 'No identical files were found.'),
      zipHolder,
      groups.length ? h('p', { class: 'small muted' }, 'The first file in each group (shortest path) is marked as the one to keep. Nothing is deleted by this tool.') : null,
      h('div', {}, groups.slice(0, MAXSHOW).map((g, i) => groupEl(g, i, 'Group'))),
      groups.length > MAXSHOW ? h('p', { class: 'note' }, `Showing the ${MAXSHOW} largest groups; the CSV report lists all ${groups.length}.`) : null,
      o.similar ? h('div', {}, h('h3', {}, `Look-alike images (${similar.length})`),
        similar.length ? similar.slice(0, 100).map((g, i) => h('section', { class: 'fx-dupe' },
          h('header', {}, `Set ${i + 1}`, h('span', { class: 'muted' }, `${g.length} images`)),
          h('div', { class: 'thumb-grid', style: { padding: '8px' } }, g.map((x) => h('div', { class: 'thumb' }, h('img', { src: URL.createObjectURL(x.file), alt: x.path, loading: 'lazy' }), h('span', { class: 'thumb-label', title: x.path }, `${x.file.name} · ${formatBytes(x.file.size)}`))))))
          : h('p', { class: 'note' }, 'No look-alike images were found.')) : null);
  }
  start();
}
