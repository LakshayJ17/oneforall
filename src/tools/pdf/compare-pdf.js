// Compare PDF: page-by-page text diff (word level) plus a visual pixel-difference overlay.
import { h, icon, dropzone, button, createStatus, errorMessage, segmented, download, baseName, formatBytes } from '../../ui.js';
import { openPdfjs, extractText } from '../../lib/pdf.js';
import { diff, wordTokens } from '../utils/_utils-diff.js';
import { renderPdfjsPage, nn } from './_pdf3-common.js';

export async function mount(root) {
  const wrap = h('div', { class: 'tool-work' });
  root.append(wrap);
  const files = { a: null, b: null };
  let docs = [];

  const pickers = h('div', { class: 'p3-cmp-grid' });
  const status = createStatus();
  const result = h('div', { class: 'p3-stack' });
  const cmpBtn = button('Compare PDFs', compare, { variant: 'primary', iconName: 'GitCompare', class: 'btn btn-primary btn-lg' });

  function picker(key, title) {
    const f = files[key];
    if (f) {
      return h('div', { class: 'p3-cmp-pick' }, h('strong', {}, title),
        h('div', { class: 'p3-cmp-chosen' }, icon('FileText', 18), h('strong', { title: f.name }, f.name), h('span', { class: 'muted small' }, formatBytes(f.size)),
          h('button', { type: 'button', class: 'icon-btn danger', title: 'Remove', 'aria-label': `Remove ${title}`, onclick: () => { files[key] = null; draw(); } }, icon('X', 16))));
    }
    return h('div', { class: 'p3-cmp-pick' }, h('strong', {}, title),
      dropzone({ accept: '.pdf,application/pdf', label: `Choose the ${key === 'a' ? 'original' : 'changed'} PDF`, onFiles: ([file]) => { files[key] = file; draw(); } }));
  }

  function draw() {
    pickers.replaceChildren(picker('a', 'Original (A)'), picker('b', 'Changed (B)'));
    cmpBtn.disabled = !(files.a && files.b);
    result.replaceChildren();
    status.clear();
  }

  wrap.replaceChildren(pickers, h('div', { class: 'run-row' }, cmpBtn), status.el, result);
  draw();

  async function compare() {
    cmpBtn.disabled = true;
    result.replaceChildren();
    docs.forEach((d) => d.destroy());
    docs = [];
    try {
      status.busy('Reading both PDFs...');
      const A = await openPdfjs(files.a).catch((e) => { throw new Error(`Original: ${e.message}`); });
      docs.push(A);
      const B = await openPdfjs(files.b).catch((e) => { throw new Error(`Changed: ${e.message}`); });
      docs.push(B);
      const ta = await extractText(A, (f) => status.progress(f * 0.3, 'Extracting text from the original...'));
      const tb = await extractText(B, (f) => status.progress(0.3 + f * 0.3, 'Extracting text from the changed file...'));
      const n = Math.max(A.numPages, B.numPages);
      const pages = [];
      for (let i = 0; i < n; i++) {
        const a = ta[i] ?? null;
        const b = tb[i] ?? null;
        let ops = [];
        let changes = 0;
        if (a != null && b != null && a !== b) {
          const tA = wordTokens(a);
          const tB = wordTokens(b);
          try { ops = diff(tA, tB); } catch { ops = null; }
          if (ops) changes = ops.filter((o) => o.t !== 'eq' && !/^\s+$/.test(o.t === 'del' ? tA[o.a] : tB[o.b])).length;
          else changes = 1;
          pages.push({ i, a, b, tA, tB, ops, changes, textSame: false });
        } else pages.push({ i, a, b, ops: null, changes: a === b ? 0 : 1, textSame: a === b });
      }
      // Low-res visual check of every page pair.
      for (let i = 0; i < n; i++) {
        status.progress(0.6 + (0.4 * i) / n, `Comparing page ${i + 1} of ${n} visually...`);
        const pg = pages[i];
        if (i < A.numPages && i < B.numPages) {
          const v = await visualDiff(A, B, i + 1, 0.5);
          pg.pixelFrac = v.frac;
          pg.sizeDiffers = v.sizeDiffers;
        }
      }
      status.clear();
      showResults(A, B, pages);
    } catch (e) {
      console.warn(e);
      status.error(errorMessage(e));
    } finally {
      cmpBtn.disabled = !(files.a && files.b);
    }
  }

  function showResults(A, B, pages) {
    const changed = pages.filter((p) => isChanged(p));
    const onlyA = Math.max(0, A.numPages - B.numPages);
    const onlyB = Math.max(0, B.numPages - A.numPages);
    let cur = changed.length ? changed[0].i : 0;
    let view = 'visual';
    const chips = h('div', { class: 'p3-pagechips', role: 'tablist', 'aria-label': 'Pages' });
    const body = h('div', { class: 'p3-stack' });

    const summary = h('div', { class: 'card p3-stack' },
      h('h3', { class: 'res-title' }, icon(changed.length ? 'GitCompare' : 'CircleCheck', 22, changed.length ? '' : 'ok'),
        changed.length ? `${changed.length} of ${pages.length} page${pages.length === 1 ? '' : 's'} differ` : 'No differences found'),
      h('div', { class: 'stat-grid' },
        stat('Pages in A', A.numPages), stat('Pages in B', B.numPages),
        stat('Changed pages', changed.length),
        stat('Word changes', pages.reduce((s, p) => s + (p.ops ? p.changes : 0), 0))),
      onlyA || onlyB ? h('p', { class: 'note warn' }, onlyA ? `The original has ${onlyA} more page(s) than the changed file.` : `The changed file has ${onlyB} more page(s) than the original.`) : null,
      h('div', { class: 'run-row' },
        button('Download report (.html)', () => download(new Blob([report(pages)], { type: 'text/html;charset=utf-8' }), `compare-${baseName(files.a.name)}-vs-${baseName(files.b.name)}.html`), { variant: 'secondary', iconName: 'Download' })));

    const tabs = segmented([['visual', 'Visual'], ['text', 'Text']], view, (v) => { view = v; drawPage(); });

    function drawChips() {
      chips.replaceChildren(...pages.map((p) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(p.i === cur),
        class: `p3-chip ${isChanged(p) ? 'diff' : 'same'}${p.i === cur ? ' active' : ''}`, title: isChanged(p) ? 'Differs' : 'Identical',
        onclick: () => { cur = p.i; drawChips(); drawPage(); } }, `${p.i + 1}`)));
    }

    async function drawPage() {
      const p = pages[cur];
      body.replaceChildren(h('div', { class: 'loading' }, h('span', { class: 'spinner' }), 'Rendering...'));
      if (view === 'text') {
        body.replaceChildren(...nn(
          h('div', { class: 'p3-legend' }, h('span', {}, h('i', { style: { background: 'color-mix(in srgb, var(--err) 35%, transparent)' } }), 'Removed'), h('span', {}, h('i', { style: { background: 'color-mix(in srgb, var(--ok) 35%, transparent)' } }), 'Added')),
          textView(p)));
        return;
      }
      const hasA = cur < A.numPages;
      const hasB = cur < B.numPages;
      if (!hasA || !hasB) {
        const only = await renderPdfjsPage(await (hasA ? A : B).getPage(cur + 1), 1);
        only.className = 'p3-cmp-canvas';
        body.replaceChildren(h('p', { class: 'note warn' }, `Page ${cur + 1} exists only in the ${hasA ? 'original' : 'changed'} file.`), only);
        return;
      }
      const v = await visualDiff(A, B, cur + 1, 1.25, true);
      v.overlay.className = 'p3-cmp-canvas';
      v.a.className = 'p3-cmp-canvas';
      v.b.className = 'p3-cmp-canvas';
      body.replaceChildren(...nn(
        h('div', { class: 'p3-legend' },
          h('span', {}, h('i', { style: { background: '#e5484d' } }), 'Only in original'),
          h('span', {}, h('i', { style: { background: '#30a46c' } }), 'Only in changed'),
          h('span', {}, `${(v.frac * 100).toFixed(2)}% of pixels differ`)),
        v.sizeDiffers ? h('p', { class: 'note warn' }, 'The page sizes differ; pages are compared from the top-left corner.') : null,
        h('div', {}, h('strong', {}, 'Differences overlay'), v.overlay),
        h('div', { class: 'p3-cmp-grid' }, h('div', {}, h('strong', {}, 'Original (A)'), v.a), h('div', {}, h('strong', {}, 'Changed (B)'), v.b))));
    }

    result.replaceChildren(summary, h('div', { class: 'card p3-stack' }, h('div', { class: 'p3-bar', style: { border: 0, padding: 0 } }, h('strong', {}, 'Page'), chips, h('span', { class: 'p3-spacer' }), tabs), body));
    drawChips();
    drawPage();
    result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  return () => { docs.forEach((d) => d.destroy()); };
}

const isChanged = (p) => !p.textSame || (p.pixelFrac != null && p.pixelFrac > 0.0005) || p.sizeDiffers || p.a == null || p.b == null;
const stat = (label, val) => h('div', { class: 'stat' }, h('div', { class: 'stat-val' }, String(val)), h('div', { class: 'stat-label' }, label));

function textView(p) {
  if (p.a == null || p.b == null) return h('div', { class: 'p3-diff' }, p.a == null ? h('ins', {}, p.b) : h('del', {}, p.a));
  if (p.textSame) return h('div', { class: 'p3-diff' }, p.a || h('span', { class: 'muted' }, '(no text on this page)'), '\n\n', h('span', { class: 'muted' }, '(The text of this page is identical)'));
  if (!p.ops) return h('div', { class: 'p3-stack' }, h('p', { class: 'note warn' }, 'This page changed too much for a word-by-word view.'), h('div', { class: 'p3-diff' }, h('del', {}, p.a), '\n', h('ins', {}, p.b)));
  const out = h('div', { class: 'p3-diff' });
  let buf = { t: null, s: '' };
  const flush = () => {
    if (!buf.s) return;
    out.append(buf.t === 'del' ? h('del', {}, buf.s) : buf.t === 'add' ? h('ins', {}, buf.s) : document.createTextNode(buf.s));
    buf = { t: null, s: '' };
  };
  for (const o of p.ops) {
    const s = o.t === 'add' ? p.tB[o.b] : p.tA[o.a];
    if (buf.t !== o.t) flush();
    buf.t = o.t;
    buf.s += s;
  }
  flush();
  return out;
}

/** Render page `n` of both docs at `scale` and compute a pixel difference. */
async function visualDiff(A, B, n, scale, withCanvases = false) {
  const [pa, pb] = await Promise.all([A.getPage(n), B.getPage(n)]);
  const ca = await renderPdfjsPage(pa, scale);
  const cb = await renderPdfjsPage(pb, scale);
  const W = Math.max(ca.width, cb.width);
  const H = Math.max(ca.height, cb.height);
  const sizeDiffers = Math.abs(ca.width - cb.width) > 2 || Math.abs(ca.height - cb.height) > 2;
  const read = (c) => { const x = document.createElement('canvas'); x.width = W; x.height = H; const g = x.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(c, 0, 0); return g.getImageData(0, 0, W, H); };
  const da = read(ca).data;
  const db = read(cb).data;
  const ov = document.createElement('canvas');
  ov.width = W; ov.height = H;
  const og = ov.getContext('2d');
  const img = og.createImageData(W, H);
  const o = img.data;
  let diffPx = 0;
  for (let i = 0; i < da.length; i += 4) {
    const la = 0.299 * da[i] + 0.587 * da[i + 1] + 0.114 * da[i + 2];
    const lb = 0.299 * db[i] + 0.587 * db[i + 1] + 0.114 * db[i + 2];
    const cd = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
    if (cd > 60) {
      diffPx++;
      if (la < lb) { o[i] = 229; o[i + 1] = 72; o[i + 2] = 77; } // darker in A → removed
      else { o[i] = 48; o[i + 1] = 164; o[i + 2] = 108; } // darker in B → added
      o[i + 3] = 255;
    } else {
      const g = 255 - (255 - lb) * 0.35; // faded page for context
      o[i] = o[i + 1] = o[i + 2] = g;
      o[i + 3] = 255;
    }
  }
  og.putImageData(img, 0, 0);
  pa.cleanup(); pb.cleanup();
  const res = { frac: diffPx / (W * H), sizeDiffers, overlay: ov };
  if (withCanvases) { res.a = ca; res.b = cb; } else { ca.width = ca.height = cb.width = cb.height = 0; }
  return res;
}

function report(pages) {
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const body = pages.map((p) => {
    let inner;
    if (p.a == null) inner = `<ins>${esc(p.b)}</ins>`;
    else if (p.b == null) inner = `<del>${esc(p.a)}</del>`;
    else if (p.textSame) inner = `<span class="same">Text identical${p.pixelFrac > 0.0005 ? ` (visual differences: ${(p.pixelFrac * 100).toFixed(2)}% of pixels)` : ''}.</span>`;
    else if (!p.ops) inner = `<del>${esc(p.a)}</del>\n<ins>${esc(p.b)}</ins>`;
    else inner = p.ops.map((o) => (o.t === 'del' ? `<del>${esc(p.tA[o.a])}</del>` : o.t === 'add' ? `<ins>${esc(p.tB[o.b])}</ins>` : esc(p.tA[o.a]))).join('').replace(/<\/del><del>/g, '').replace(/<\/ins><ins>/g, '');
    return `<section><h2>Page ${p.i + 1}${isChanged(p) ? ' (changed)' : ''}</h2><div class="t">${inner}</div></section>`;
  }).join('\n');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>PDF comparison</title><style>
body{font:15px/1.6 system-ui,sans-serif;max-width:900px;margin:32px auto;padding:0 20px;color:#111}
h1{font-size:22px}h2{font-size:16px;margin:28px 0 8px}.t{white-space:pre-wrap;border:1px solid #ddd;border-radius:8px;padding:12px}
del{background:#fde2e2;color:#b42318}ins{background:#dcfae6;color:#067647;text-decoration:none}.same{color:#067647}
</style></head><body><h1>PDF comparison</h1>${body}</body></html>`;
}
