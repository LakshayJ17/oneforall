// Redact PDF: draw boxes or search text; redacted pages are re-rendered as images with the boxes burned in,
// so the hidden text is truly gone (not just covered).
import { h, icon, dropzone, button, createStatus, errorMessage, results, checkbox, field, select, baseName, readArrayBuffer } from '../../ui.js';
import { openPdfjs, loadPdfLib, getPdfLib, getPdfjs, pdfBlob } from '../../lib/pdf.js';
import { createViewer, svg, svgPoint } from './_pdf3-viewer.js';
import { renderPdfjsPage, canvasBytes, copyInfo } from './_pdf3-common.js';

export async function mount(root) {
  const wrap = h('div', { class: 'tool-work' });
  root.append(wrap);
  let cleanup = null;
  const reset = () => {
    if (cleanup) { cleanup(); cleanup = null; }
    wrap.replaceChildren(dropzone({ accept: '.pdf,application/pdf', label: 'Choose a PDF to redact', hint: 'Black out names, numbers or any area. Redacted text is permanently removed.', onFiles: ([f]) => start(f) }));
  };

  async function start(file) {
    const status = createStatus();
    wrap.replaceChildren(status.el);
    status.busy('Opening PDF...');
    try {
      const bytes = await readArrayBuffer(file);
      await loadPdfLib(bytes);
      const doc = await openPdfjs(bytes);
      cleanup = await redactor(wrap, file, bytes, doc, reset);
    } catch (e) {
      console.warn(e);
      status.error(errorMessage(e));
      wrap.append(button('Choose another file', reset, { variant: 'secondary', iconName: 'RefreshCw' }));
    }
  }
  reset();
  return () => { if (cleanup) cleanup(); };
}

async function redactor(wrap, file, bytes, doc, reset) {
  const boxes = []; // per page: [{x,y,w,h,src:'draw'|'search'}]
  const opts = { dpi: 200, meta: true, query: '', caseSensitive: false, wholeWord: false };
  const status = createStatus();
  const out = h('div', {});
  const pagesBox = h('div', {});
  const countEl = h('span', { class: 'pill' });
  const searchMsg = h('p', { class: 'muted small' });
  const qInput = h('input', { class: 'input', type: 'search', placeholder: 'e.g. John Smith, 555-0199, @example.com', 'aria-label': 'Text to redact',
    oninput: (e) => { opts.query = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } } });
  const applyBtn = button('Redact & download', apply, { variant: 'primary', iconName: 'SquareSlash', class: 'btn btn-primary btn-lg' });

  wrap.replaceChildren(
    h('div', { class: 'p3-bar' }, icon('FileText', 18), h('span', { class: 'p3-fname', title: file.name }, file.name),
      h('span', { class: 'pill' }, `${doc.numPages} page${doc.numPages > 1 ? 's' : ''}`), countEl,
      button('Change file', reset, { variant: 'ghost', iconName: 'RefreshCw' })),
    h('div', { class: 'p3-editor' },
      h('div', {}, h('p', { class: 'note', style: { marginBottom: '12px' } }, 'Drag on a page to draw a redaction box. Click a box to remove it.'), pagesBox),
      h('div', { class: 'p3-side' },
        h('div', { class: 'card' },
          h('h3', {}, 'Find text to redact'),
          field('Search for', qInput, 'Separate several terms with | (e.g. Smith|Jones).'),
          checkbox('Match case', opts.caseSensitive, (v) => { opts.caseSensitive = v; }),
          checkbox('Whole words only', opts.wholeWord, (v) => { opts.wholeWord = v; }),
          button('Mark all matches', search, { variant: 'secondary', iconName: 'Search' }),
          searchMsg),
        h('div', { class: 'card' },
          field('Quality of redacted pages', select([[150, '150 DPI (smaller)'], [200, '200 DPI (recommended)'], [300, '300 DPI (sharp)']], opts.dpi, (v) => { opts.dpi = +v; })),
          checkbox('Also remove document metadata', opts.meta, (v) => { opts.meta = v; }),
          h('p', { class: 'muted small' }, 'Pages with redactions are turned into images with the boxes burned in, so the hidden text can\'t be recovered or copied. Other pages stay unchanged.'),
          button('Clear all boxes', () => { boxes.forEach((b, i) => { boxes[i] = []; }); redrawAll(); }, { variant: 'ghost', iconName: 'Trash2' }),
          applyBtn),
        status.el)),
    out);

  const viewer = await createViewer(pagesBox, doc);
  viewer.pages.forEach((pg) => { boxes[pg.index] = []; pg.el.dataset.tool = 'rect'; attach(pg); });
  redrawAll();

  function redraw(i) {
    const pg = viewer.pages[i];
    pg.svg.replaceChildren(...boxes[i].map((b, k) => {
      const r = svg('rect', { class: 'p3-redbox', x: b.x, y: b.y, width: b.w, height: b.h, 'data-k': k });
      const t = svg('title', {}); t.textContent = 'Click to remove';
      r.append(t);
      return r;
    }));
  }
  function redrawAll() {
    viewer.pages.forEach((pg) => redraw(pg.index));
    const n = boxes.reduce((s, b) => s + b.length, 0);
    countEl.textContent = `${n} redaction${n === 1 ? '' : 's'}`;
    applyBtn.disabled = !n;
  }

  function attach(pg) {
    pg.svg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      const hit = e.target.closest && e.target.closest('.p3-redbox');
      if (hit) {
        boxes[pg.index].splice(+hit.dataset.k, 1);
        redrawAll();
        return;
      }
      const s = svgPoint(pg.svg, e);
      const b = { x: s.x, y: s.y, w: 0, h: 0, src: 'draw' };
      boxes[pg.index].push(b);
      const move = (ev) => {
        const q = svgPoint(pg.svg, ev);
        const cx = Math.max(0, Math.min(pg.W, q.x));
        const cy = Math.max(0, Math.min(pg.H, q.y));
        b.x = Math.min(s.x, cx); b.y = Math.min(s.y, cy); b.w = Math.abs(cx - s.x); b.h = Math.abs(cy - s.y);
        redraw(pg.index);
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        if (b.w < 2 || b.h < 2) boxes[pg.index].splice(boxes[pg.index].indexOf(b), 1);
        redrawAll();
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
  }

  async function search() {
    const terms = opts.query.split('|').map((t) => t.trim()).filter(Boolean);
    if (!terms.length) { searchMsg.textContent = 'Type something to search for.'; return; }
    searchMsg.textContent = 'Searching...';
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
    const wb = opts.wholeWord ? '(?<![\\p{L}\\p{N}_])' : '';
    const we = opts.wholeWord ? '(?![\\p{L}\\p{N}_])' : '';
    const re = new RegExp(`${wb}(?:${terms.map(esc).join('|')})${we}`, `gu${opts.caseSensitive ? '' : 'i'}`);
    const pdfjs = await getPdfjs();
    let found = 0;
    let pagesHit = 0;
    for (const pg of viewer.pages) {
      const rects = await findOnPage(pdfjs, pg.pdfPage, re);
      // Skip duplicates of existing search boxes.
      const fresh = rects.filter((r) => !boxes[pg.index].some((b) => Math.abs(b.x - r.x) < 0.5 && Math.abs(b.y - r.y) < 0.5 && Math.abs(b.w - r.w) < 0.5));
      boxes[pg.index].push(...fresh.map((r) => ({ ...r, src: 'search' })));
      found += rects.length;
      if (rects.length) pagesHit++;
    }
    redrawAll();
    searchMsg.textContent = found ? `Found ${found} match${found === 1 ? '' : 'es'} on ${pagesHit} page${pagesHit === 1 ? '' : 's'}. Review the boxes, then redact.`
      : 'No matches. Scanned pages have no text layer: draw boxes by hand, or run OCR PDF first.';
  }

  async function apply() {
    applyBtn.disabled = true;
    out.replaceChildren();
    try {
      const lib = await getPdfLib();
      const src = await loadPdfLib(bytes);
      const dst = await lib.PDFDocument.create();
      const redactIdx = new Set(boxes.map((b, i) => (b.length ? i : -1)).filter((i) => i >= 0));
      const keep = src.getPageIndices().filter((i) => !redactIdx.has(i));
      const copied = keep.length ? await dst.copyPages(src, keep) : [];
      const copiedMap = new Map(keep.map((i, k) => [i, copied[k]]));
      const scale = opts.dpi / 72;
      let done = 0;
      for (let i = 0; i < src.getPageCount(); i++) {
        if (!redactIdx.has(i)) { dst.addPage(copiedMap.get(i)); continue; }
        status.busy(`Redacting page ${i + 1}...`, done / redactIdx.size);
        const pg = viewer.pages[i];
        const c = await renderPdfjsPage(pg.pdfPage, scale);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#000';
        for (const b of boxes[i]) ctx.fillRect(Math.floor(b.x * scale), Math.floor(b.y * scale), Math.ceil(b.w * scale) + 1, Math.ceil(b.h * scale) + 1);
        const img = await dst.embedJpg(await canvasBytes(c, 'image/jpeg', 0.9));
        const page = dst.addPage([pg.W, pg.H]);
        page.drawImage(img, { x: 0, y: 0, width: pg.W, height: pg.H });
        c.width = c.height = 0;
        done++;
      }
      if (opts.meta) {
        dst.setTitle(''); dst.setAuthor(''); dst.setSubject(''); dst.setKeywords([]); dst.setCreator(''); dst.setProducer('');
      } else copyInfo(src, dst);
      status.busy('Saving...', 1);
      const outBytes = await dst.save();
      status.clear();
      const n = boxes.reduce((s, b) => s + b.length, 0);
      out.replaceChildren(results([{ name: `${baseName(file.name)}-redacted.pdf`, blob: pdfBlob(outBytes), note: `${n} redaction${n === 1 ? '' : 's'} on ${redactIdx.size} page${redactIdx.size === 1 ? '' : 's'}` }], { title: 'Your redacted PDF is ready' }));
      out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) {
      console.warn(e);
      status.error(errorMessage(e));
    } finally {
      applyBtn.disabled = false;
    }
  }

  return () => { viewer.destroy(); doc.destroy(); };
}

/**
 * Find regex matches in a page's text layer. Returns boxes in visible page points (top-left origin).
 */
export async function findOnPage(pdfjs, page, re) {
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const items = tc.items.filter((it) => 'str' in it);
  let text = '';
  const map = []; // per char: [itemIndex, charIndexInItem]
  items.forEach((it, k) => {
    for (let c = 0; c < it.str.length; c++) { map.push([k, c]); }
    text += it.str;
    if (it.hasEOL) { text += ' '; map.push([-1, 0]); }
  });
  const rects = [];
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(text))) {
    if (!m[0].length) { re.lastIndex++; continue; }
    // Group the matched characters by item.
    const spans = new Map();
    for (let i = m.index; i < m.index + m[0].length; i++) {
      const [k, c] = map[i] || [-1, 0];
      if (k < 0) continue;
      const s = spans.get(k) || [c, c];
      s[0] = Math.min(s[0], c); s[1] = Math.max(s[1], c);
      spans.set(k, s);
    }
    for (const [k, [c0, c1]] of spans) rects.push(itemSubRect(pdfjs, vp, items[k], c0, c1 + 1, tc.styles));
  }
  return rects.filter(Boolean);
}

function itemSubRect(pdfjs, vp, it, c0, c1, styles) {
  const tx = pdfjs.Util.transform(vp.transform, it.transform);
  const len = it.str.length || 1;
  const fontH = Math.hypot(tx[2], tx[3]);
  const angle = Math.atan2(tx[1], tx[0]);
  const style = styles && styles[it.fontName];
  const asc = style && style.ascent ? style.ascent : 0.85;
  const desc = style && style.descent ? -style.descent : 0.25;
  const totalW = (it.width || 0) * vp.scale;
  const x0 = (totalW * c0) / len;
  const x1 = (totalW * c1) / len;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // Baseline start (tx[4], tx[5]); "up" is perpendicular to the text direction (screen y grows downward).
  const pts = [];
  for (const along of [x0, x1]) {
    for (const up of [asc * fontH, -Math.min(0.35, Math.max(0.15, desc)) * fontH]) {
      pts.push([tx[4] + along * cos + up * sin, tx[5] + along * sin - up * cos]);
    }
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const pad = 1;
  const x = Math.min(...xs) - pad;
  const y = Math.min(...ys) - pad;
  return { x, y, w: Math.max(...xs) - x + pad, h: Math.max(...ys) - y + pad };
}
