// Comic Book Converter & Reader: CBZ / CBR / CB7 / CBT / PDF in, read it (single or double page, right-to-left, fit
// modes, keyboard and swipe), convert to CBZ / CB7 / CBT / PDF / image ZIP, optionally recompress, edit ComicInfo.xml.
import { h, field, select, input, checkbox, slider, button, dropzone, results, createStatus, errorMessage, presetStore, uniqueNamer, formatBytes } from '../../ui.js';
import { baseOf, safeName, presetTo, statGrid, put, yieldUI } from './_files-common.js';
import { openComic, collectPages, writeCbz, writeCbt, writeCb7, writePdf, INFO_FIELDS, isRtl } from './_files-comic.js';

const ACCEPT = '.cbz,.cbr,.cb7,.cbt,.cba,.zip,.rar,.7z,.tar,.pdf,application/vnd.comicbook+zip,application/vnd.comicbook-rar,application/pdf';
const TARGETS = [['cbz', 'CBZ (comic ZIP)'], ['pdf', 'PDF'], ['cb7', 'CB7 (comic 7-Zip)'], ['cbt', 'CBT (comic TAR)'], ['zip', 'Images in a ZIP']];

/** The reader. Returns { el, destroy }. */
function reader(comic, { rtl: rtl0 = false } = {}) {
  const n = comic.pages.length;
  const urls = new Map();
  const st = { i: 0, double: false, rtl: rtl0, fit: 'height' };
  const view = h('div', { class: 'fx-comic', tabindex: '0', role: 'region', 'aria-label': 'Comic page viewer. Use the arrow keys to turn pages.' });
  const label = h('span', { class: 'small muted', 'aria-live': 'polite' });
  const range = h('input', { type: 'range', min: 1, max: n, value: 1, class: 'fx-grow', 'aria-label': 'Page' });
  const url = async (i) => {
    if (!urls.has(i)) urls.set(i, comic.pages[i].blob({ renderDpi: 110 }).then((b) => URL.createObjectURL(b)));
    return urls.get(i);
  };
  const spread = (i) => { // pages shown together in double mode: the cover alone, then pairs
    if (!st.double || i === 0) return [i];
    const a = i % 2 === 1 ? i : i - 1;
    return a + 1 < n ? [a, a + 1] : [a];
  };
  let token = 0;
  const paint = async () => {
    const my = ++token;
    const idx = spread(st.i);
    const srcs = await Promise.all(idx.map(url));
    if (my !== token) return;
    view.className = `fx-comic fit-${st.fit}${st.double && idx.length === 2 ? ' double' : ''}${st.rtl ? ' rtl' : ''}`;
    put(view, srcs.map((s, k) => h('img', { src: s, alt: `Page ${idx[k] + 1}`, draggable: 'false' })));
    label.textContent = `Page ${idx.map((x) => x + 1).join('-')} of ${n}`;
    range.value = String(idx[0] + 1);
    view.scrollTop = 0;
    // keep a small window of decoded pages, prefetch the next ones
    for (const k of [...urls.keys()]) if (Math.abs(k - st.i) > 8) { urls.get(k).then((u) => URL.revokeObjectURL(u)); urls.delete(k); }
    for (const k of [st.i + 1, st.i + 2, st.i + 3, st.i - 1]) if (k >= 0 && k < n) url(k);
  };
  const go = (d) => { const idx = spread(st.i); const next = d > 0 ? idx[idx.length - 1] + 1 : idx[0] - 1; if (next < 0 || next >= n) return; st.i = d > 0 ? next : spread(next)[0]; paint(); };
  const fwd = () => go(1); const back = () => go(-1);
  // left/right in screen terms: with right-to-left reading, the left side moves forward
  const left = () => (st.rtl ? fwd() : back()); const right = () => (st.rtl ? back() : fwd());
  view.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft') left(); else if (k === 'ArrowRight') right(); else if (k === 'PageDown' || k === ' ') fwd(); else if (k === 'PageUp') back();
    else if (k === 'Home') { st.i = 0; paint(); } else if (k === 'End') { st.i = n - 1; st.i = spread(st.i)[0]; paint(); } else if (k === 'f') toggleFs(); else if (k === 'd') { st.double = !st.double; sync(); paint(); } else return;
    e.preventDefault();
  });
  view.addEventListener('click', (e) => { const r = view.getBoundingClientRect(); if (e.clientX < r.left + r.width / 2) left(); else right(); view.focus(); });
  let tx = null;
  view.addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; }, { passive: true });
  view.addEventListener('touchend', (e) => { if (tx == null) return; const dx = e.changedTouches[0].clientX - tx; tx = null; if (Math.abs(dx) > 50) (dx > 0 ? left : right)(); }, { passive: true });
  range.addEventListener('input', () => { st.i = spread(+range.value - 1)[0]; paint(); });
  const toggleFs = () => { if (document.fullscreenElement) document.exitFullscreen(); else wrap.requestFullscreen?.().catch(() => {}); };
  const modeSel = select([['single', 'Single page'], ['double', 'Two pages']], 'single', (v) => { st.double = v === 'double'; paint(); });
  const fitSel = select([['height', 'Fit height'], ['width', 'Fit width'], ['original', 'Original size']], st.fit, (v) => { st.fit = v; paint(); });
  const rtlBox = checkbox('Right to left (manga)', st.rtl, (v) => { st.rtl = v; paint(); });
  const sync = () => { modeSel.value = st.double ? 'double' : 'single'; };
  const wrap = h('div', { class: 'fx-panel fx-comic-wrap' },
    h('div', { class: 'fx-row', style: { marginBottom: '8px' } },
      button('', left, { variant: 'ghost', iconName: 'ChevronLeft', 'aria-label': 'Page to the left' }), range, button('', right, { variant: 'ghost', iconName: 'ChevronRight', 'aria-label': 'Page to the right' }), label),
    view,
    h('div', { class: 'fx-row', style: { marginTop: '8px' } }, modeSel, fitSel, rtlBox, h('span', { class: 'fx-grow' }), button('Full screen', toggleFs, { variant: 'ghost', iconName: 'Maximize' })),
    h('p', { class: 'small muted', style: { margin: '6px 0 0' } }, 'Click or tap the left or right half, swipe, or use the arrow keys. F = full screen, D = two pages.'));
  paint();
  return { el: wrap, view, state: st, destroy() { token++; for (const u of urls.values()) u.then((x) => URL.revokeObjectURL(x)); urls.clear(); } };
}

export async function mount(root) {
  const status = createStatus();
  const main = h('div', { class: 'fx-wrap' }); const out = h('div', {});
  const o = { to: presetTo(presetStore, TARGETS.map((t) => t[0]), 'cbz'), recompress: 'none', quality: 85, maxHeight: 0, pageSize: 'image', renderDpi: 200 };
  let comics = []; let cur = 0; let rd = null; let info = {};

  const add = async (files) => {
    const bad = [];
    for (const [i, f] of files.entries()) {
      status.busy(`Opening ${f.name}${files.length > 1 ? ` (${i + 1} of ${files.length})` : ''}...`);
      try { comics.push({ file: f, comic: await openComic(f) }); } catch (e) { bad.push(errorMessage(e)); }
      await yieldUI();
    }
    if (bad.length) status.error(bad.join(' ')); else status.clear();
    if (comics.length) { if (comics.length === files.length - bad.length) cur = 0; show(); }
  };
  const dz = dropzone({ accept: ACCEPT, multiple: true, label: 'Drop comics (CBZ, CBR, CB7, CBT or PDF)', hint: 'Read them here, or convert between comic archives, PDF and image folders. Several files can be converted at once.', onFiles: add });

  const convert = async (list) => {
    try {
      const uniq = uniqueNamer(); const items = [];
      const opts = { recompress: o.recompress, quality: o.quality / 100, maxHeight: +o.maxHeight || 0, renderDpi: o.renderDpi };
      for (const [k, it] of list.entries()) {
        const c = it.comic; const base = safeName(baseOf(it.file.name), 'comic');
        const pre = list.length > 1 ? `${k + 1}/${list.length}: ` : '';
        const pages = await collectPages(c, opts, { onProgress: (f) => status.progress(f * 0.8, `${pre}Preparing pages... ${Math.round(f * 100)}%`) });
        const meta = list.length === 1 || it === comics[cur] ? cleanInfo(info) : c.info;
        status.busy(`${pre}Writing ${o.to.toUpperCase()}...`);
        let blob;
        if (o.to === 'cbz') blob = await writeCbz(pages, meta);
        else if (o.to === 'cbt') blob = await writeCbt(pages, meta);
        else if (o.to === 'cb7') blob = await writeCb7(pages, meta);
        else if (o.to === 'zip') blob = await writeCbz(pages, null, { folder: `${base}/` });
        else blob = await writePdf(pages, meta, { pageSize: o.pageSize, onProgress: (f) => status.progress(0.8 + f * 0.2, `${pre}Writing PDF...`) });
        const inSize = it.file.size;
        items.push({ name: uniq(`${base}.${o.to}`), blob, note: `${pages.length} pages · ${blob.size < inSize ? `${Math.round((1 - blob.size / inSize) * 100)}% smaller` : `${formatBytes(inSize)} before`}` });
        await yieldUI();
      }
      status.clear();
      put(out, results(items, { title: items.length === 1 ? 'Your comic is ready' : `${items.length} comics ready`, zipName: `comics-${o.to}.zip` }));
      out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch (e) { status.error(errorMessage(e)); }
  };

  function show() {
    if (rd) rd.destroy();
    const it = comics[cur]; const c = it.comic;
    info = { ...(c.info || {}) };
    rd = reader(c, { rtl: isRtl(c.info) });
    render();
    rd.view.focus({ preventScroll: true });
  }
  function render() {
    const it = comics[cur]; const c = it.comic;
    const optBox = h('div', { class: 'stack' });
    const paintOpts = () => put(optBox,
      field('Convert to', select(TARGETS, o.to, (v) => { o.to = v; paintOpts(); })),
      field('Pages', select([['none', 'Keep the original images (no quality loss)'], ['jpeg', 'Recompress as JPEG (smaller)'], ['webp', 'Recompress as WebP (smallest)']], o.recompress, (v) => { o.recompress = v; paintOpts(); })),
      o.recompress !== 'none' ? field('Quality', slider(o.quality, { min: 40, max: 100, step: 1, onChange: (v) => { o.quality = +v; }, format: (v) => `${v}%` })) : null,
      field('Shrink tall pages to (pixels high)', select([['0', 'Keep size'], ['3200', '3200 px'], ['2400', '2400 px (tablets)'], ['1800', '1800 px'], ['1200', '1200 px (phones)']], String(o.maxHeight), (v) => { o.maxHeight = +v; })),
      o.to === 'pdf' ? field('PDF page size', select([['image', 'Same as each image'], ['a4', 'A4'], ['letter', 'US Letter']], o.pageSize, (v) => { o.pageSize = v; })) : null,
      c.kind === 'PDF' ? field('Resolution for rendered pages', select([['150', '150 dpi'], ['200', '200 dpi'], ['300', '300 dpi']], String(o.renderDpi), (v) => { o.renderDpi = +v; })) : null,
      o.to === 'cb7' ? h('p', { class: 'small muted' }, 'CB7 pages are stored without extra compression (images are already compressed).') : null,
      o.to === 'zip' ? h('p', { class: 'small muted' }, 'Pages are numbered 001, 002... in a folder, in reading order.') : null);
    paintOpts();
    const meta = h('details', { class: 'fx-panel' }, h('summary', {}, `Comic details (ComicInfo.xml)${c.info ? '' : ': none in this file'}`),
      h('div', { class: 'grid2', style: { marginTop: '10px' } }, ['Title', 'Series', 'Number', 'Volume', 'Writer', 'Publisher', 'Year', 'LanguageISO'].map((k) => field(k === 'LanguageISO' ? 'Language (ISO code)' : k, input({ value: info[k] || '', oninput: (e) => { info[k] = e.target.value; } })))),
      field('Summary', h('textarea', { class: 'input', rows: 3, oninput: (e) => { info.Summary = e.target.value; } }, info.Summary || '')),
      checkbox('Manga: read right to left', isRtl(info), (v) => { info.Manga = v ? 'YesAndRightToLeft' : 'No'; }),
      h('p', { class: 'small muted' }, 'Saved into CBZ, CB7 and CBT files, and as the PDF title, author and subject.'));
    const pagesStat = c.pages.length;
    put(main,
      h('div', { class: 'fx-panel fx-row' },
        comics.length > 1 ? h('div', { class: 'fx-grow' }, select(comics.map((x, i) => [String(i), x.file.name]), String(cur), (v) => { cur = +v; out.replaceChildren(); show(); })) : h('strong', { class: 'fx-grow', style: { overflowWrap: 'anywhere' } }, it.file.name),
        dropzone({ accept: ACCEPT, multiple: true, compact: true, label: 'Add comics', onFiles: add }),
        button('Start over', () => { if (rd) rd.destroy(); rd = null; comics = []; out.replaceChildren(); status.clear(); put(main, dz); }, { variant: 'ghost', iconName: 'RotateCcw' })),
      statGrid([['Pages', String(pagesStat)], ['Format', c.kind], ['Size', formatBytes(it.file.size)], ...(c.info && (c.info.Series || c.info.Title) ? [['Title', [c.info.Series, c.info.Number ? `#${c.info.Number}` : '', c.info.Title].filter(Boolean).join(' ')]] : [])]),
      c.note ? h('p', { class: 'small muted' }, c.note) : null,
      rd.el,
      h('div', { class: 'fx-panel' }, h('h3', {}, 'Convert'), optBox,
        h('div', { class: 'fx-row', style: { marginTop: '12px' } },
          button(comics.length > 1 ? 'Convert this comic' : 'Convert', () => convert([it]), { variant: 'primary', iconName: 'Zap' }),
          comics.length > 1 ? button(`Convert all ${comics.length}`, () => convert(comics), { variant: 'secondary', iconName: 'Files' }) : null)),
      meta);
  }
  const cleanInfo = (x) => { const r = {}; for (const [k, v] of Object.entries(x || {})) if (String(v).trim()) r[k] = String(v).trim(); return Object.keys(r).length ? r : null; };
  main.append(dz);
  root.append(main, status.el, out);
  root._ofa = { INFO_FIELDS };
}
