// PDF outline (bookmarks): read with pdf.js, auto-generate from headings, write with pdf-lib.
// Internal model is a flat list in document order: { id, title, page (0-based | null), level, open, top, url, bold, italic, color }.

let seq = 0;
export const newId = () => `b${++seq}`;

export function makeItem(o = {}) {
  return { id: newId(), title: '', page: 0, level: 0, open: true, top: null, url: null, bold: false, italic: false, color: null, ...o };
}

/* ------------------------------------------------------------------ */
/* Read                                                                */
/* ------------------------------------------------------------------ */

async function resolveDest(pdf, dest) {
  try {
    let d = dest;
    if (typeof d === 'string') d = await pdf.getDestination(d);
    if (!Array.isArray(d) || !d.length) return { page: null, top: null };
    let page = null;
    if (d[0] && typeof d[0] === 'object' && 'num' in d[0]) page = await pdf.getPageIndex(d[0]);
    else if (Number.isInteger(d[0])) page = d[0];
    const kind = d[1] && d[1].name;
    let top = null;
    if (kind === 'XYZ' && typeof d[3] === 'number') top = d[3];
    else if ((kind === 'FitH' || kind === 'FitBH') && typeof d[2] === 'number') top = d[2];
    return { page: page != null && page >= 0 && page < pdf.numPages ? page : null, top };
  } catch {
    return { page: null, top: null };
  }
}

/** Existing outline → flat list. */
export async function readOutline(pdf) {
  const outline = await pdf.getOutline().catch(() => null);
  const out = [];
  if (!outline) return out;
  let guard = 0;
  async function walk(items, level) {
    for (const it of items) {
      if (++guard > 20000) return;
      const { page, top } = it.dest ? await resolveDest(pdf, it.dest) : { page: null, top: null };
      const c = it.color;
      const color = c && (c[0] || c[1] || c[2]) ? [c[0] / 255, c[1] / 255, c[2] / 255] : null;
      out.push(makeItem({
        title: (it.title || '').replace(/[\u0000-\u001f]+/g, ' ').trim() || 'Untitled',
        page, top, level, url: it.url || null,
        open: typeof it.count === 'number' ? it.count > 0 : false,
        bold: !!it.bold, italic: !!it.italic, color,
      }));
      if (it.items && it.items.length && level < 30) await walk(it.items, level + 1);
    }
  }
  await walk(outline, 0);
  return out;
}

/* ------------------------------------------------------------------ */
/* Generate                                                            */
/* ------------------------------------------------------------------ */

const norm = (s) => s.replace(/\s+/g, ' ').trim();

/** Lines of a page: [{text, size, y, x}] in reading order. */
async function pageLines(page) {
  const tc = await page.getTextContent();
  const lines = [];
  let cur = null;
  for (const it of tc.items) {
    if (!it.str && !it.hasEOL) continue;
    const t = it.transform;
    const size = Math.round(Math.hypot(t[2], t[3]) * 2) / 2;
    const y = t[5];
    if (cur && Math.abs(cur.y - y) < Math.max(2, size * 0.3) && Math.abs(cur.size - size) <= 0.5) {
      cur.text += (cur.text && it.str && !/\s$/.test(cur.text) && !/^\s/.test(it.str) && it.transform[4] - cur.endX > size * 0.15 ? ' ' : '') + it.str;
      cur.endX = t[4] + (it.width || 0);
      cur.chars += it.str.length;
    } else {
      if (cur) lines.push(cur);
      cur = it.str ? { text: it.str, size, y, x: t[4], endX: t[4] + (it.width || 0), chars: it.str.length } : null;
    }
    if (it.hasEOL && cur) { lines.push(cur); cur = null; }
  }
  if (cur) lines.push(cur);
  return lines.map((l) => ({ ...l, text: norm(l.text) })).filter((l) => l.text);
}

/**
 * Bookmarks from headings: lines set in a noticeably larger font than the body text.
 * opts: { levels: 1..4, minRatio: 1.15, onProgress(i, n) }
 */
export async function headingsOutline(pdf, { levels = 3, minRatio = 1.15, onProgress } = {}) {
  const n = pdf.numPages;
  const all = [];
  const sizeChars = new Map();
  for (let i = 0; i < n; i++) {
    const page = await pdf.getPage(i + 1);
    const lines = await pageLines(page);
    for (const l of lines) {
      all.push({ ...l, page: i });
      sizeChars.set(l.size, (sizeChars.get(l.size) || 0) + l.chars);
    }
    if (page.cleanup) page.cleanup();
    if (onProgress) onProgress(i + 1, n);
  }
  if (!all.length) return { items: [], body: 0, reason: 'No text was found. The PDF may be scanned. Run OCR first, or use "One per page".' };
  // Body size = font size with the most characters.
  let body = 0, best = -1;
  for (const [s, c] of sizeChars) if (c > best) { best = c; body = s; }
  // Running headers/footers repeat on many pages - ignore them.
  const freq = new Map();
  for (const l of all) { const k = l.text.toLowerCase().replace(/\d+/g, '#'); freq.set(k, (freq.get(k) || new Set()).add(l.page)); }
  const repeated = (l) => n >= 4 && freq.get(l.text.toLowerCase().replace(/\d+/g, '#')).size > Math.max(2, n * 0.3);
  const cands = all.filter((l) => l.size >= body * minRatio && l.text.length <= 160 && /\p{L}/u.test(l.text) && !repeated(l));
  if (!cands.length) return { items: [], body, reason: 'No headings were found (no text noticeably larger than the body text). Try "One per page".' };
  // Merge headings that wrap onto two lines.
  const merged = [];
  for (const l of cands) {
    const p = merged[merged.length - 1];
    if (p && p.page === l.page && p.size === l.size && p.y - l.y > 0 && p.y - l.y < l.size * 1.7 && p.text.length + l.text.length < 200) { p.text += ' ' + l.text; p.y = l.y; }
    else merged.push({ ...l, topY: l.y + l.size * 0.95 });
  }
  const sizes = [...new Set(merged.map((l) => l.size))].sort((a, b) => b - a).slice(0, levels);
  const items = merged.filter((l) => sizes.includes(l.size)).map((l) => makeItem({ title: l.text, page: l.page, level: sizes.indexOf(l.size), top: Math.round(l.topY), open: true }));
  // Levels must not skip (a level-2 heading with no level-1 parent becomes level 1, etc.).
  let prev = -1;
  for (const it of items) { it.level = Math.min(it.level, prev + 1); prev = it.level; }
  return { items, body };
}

/** One bookmark per page, titled with the first text line (or "Page N"). */
export async function perPageOutline(pdf, { useText = true, onProgress } = {}) {
  const items = [];
  for (let i = 0; i < pdf.numPages; i++) {
    let title = `Page ${i + 1}`;
    if (useText) {
      const page = await pdf.getPage(i + 1);
      const lines = await pageLines(page).catch(() => []);
      const first = lines.find((l) => /\p{L}/u.test(l.text) && l.text.length > 1);
      if (first) title = `${i + 1}. ${first.text.length > 80 ? first.text.slice(0, 77) + '...' : first.text}`;
      if (page.cleanup) page.cleanup();
    }
    items.push(makeItem({ title, page: i, level: 0 }));
    if (onProgress) onProgress(i + 1, pdf.numPages);
  }
  return items;
}

/* ------------------------------------------------------------------ */
/* Flat list ⇄ tree helpers                                            */
/* ------------------------------------------------------------------ */

/** Index after the last descendant of item i. */
export function subtreeEnd(list, i) {
  let j = i + 1;
  while (j < list.length && list[j].level > list[i].level) j++;
  return j;
}

export const hasChildren = (list, i) => i + 1 < list.length && list[i + 1].level > list[i].level;

/** Make levels consistent: first item level 0, never jump more than one level deeper. */
export function normalizeLevels(list) {
  let prev = -1;
  for (const it of list) { it.level = Math.max(0, Math.min(it.level, prev + 1)); prev = it.level; }
  return list;
}

export function toTree(list) {
  const root = { children: [] };
  const stack = [{ node: root, level: -1 }];
  for (const it of list) {
    while (stack.length > 1 && stack[stack.length - 1].level >= it.level) stack.pop();
    const node = { item: it, children: [] };
    stack[stack.length - 1].node.children.push(node);
    stack.push({ node, level: it.level });
  }
  return root.children;
}

/* ------------------------------------------------------------------ */
/* Write                                                               */
/* ------------------------------------------------------------------ */

function deleteOldOutline(ctx, lib, catalog) {
  const { PDFName, PDFRef, PDFDict } = lib;
  const ref = catalog.get(PDFName.of('Outlines'));
  if (!(ref instanceof PDFRef)) return;
  const seen = new Set();
  const visit = (r) => {
    if (!(r instanceof PDFRef) || seen.has(r.objectNumber) || seen.size > 50000) return;
    seen.add(r.objectNumber);
    const d = ctx.lookup(r);
    if (!(d instanceof PDFDict)) return;
    visit(d.get(PDFName.of('First')));
    visit(d.get(PDFName.of('Next')));
    // Inline action dicts go with the item; indirect actions may be shared, so leave those.
    ctx.delete(r);
  };
  visit(ref);
}

/**
 * Replace the document outline with `list`.
 * opts.zoom: 'keep' → /XYZ left top null (keeps the reader's zoom) | 'fit' → /Fit
 */
export function writeOutline(doc, lib, list, { zoom = 'keep', showPanel = true } = {}) {
  const { PDFName, PDFNumber, PDFHexString, PDFString, PDFNull } = lib;
  const ctx = doc.context;
  const catalog = doc.catalog;
  deleteOldOutline(ctx, lib, catalog);
  const N = (s) => PDFName.of(s);
  if (!list.length) {
    catalog.delete(N('Outlines'));
    const pm = catalog.get(N('PageMode'));
    if (pm && pm.toString() === '/UseOutlines') catalog.delete(N('PageMode'));
    return 0;
  }
  const pages = doc.getPages();
  const tree = toTree(normalizeLevels(list));
  const rootRef = ctx.nextRef();

  // Returns number of visible descendants (for /Count).
  function writeLevel(nodes, parentRef) {
    const refs = nodes.map(() => ctx.nextRef());
    let visible = 0;
    nodes.forEach((node, i) => {
      const it = node.item;
      const d = ctx.obj({});
      d.set(N('Title'), PDFHexString.fromText(it.title || 'Untitled'));
      d.set(N('Parent'), parentRef);
      if (i > 0) d.set(N('Prev'), refs[i - 1]);
      if (i < nodes.length - 1) d.set(N('Next'), refs[i + 1]);
      if (it.page != null && pages[it.page]) {
        const pageRef = pages[it.page].ref;
        const dest = zoom === 'fit'
          ? ctx.obj([pageRef, N('Fit')])
          : ctx.obj([pageRef, N('XYZ'), PDFNull, it.top != null ? PDFNumber.of(it.top) : PDFNull, PDFNull]);
        d.set(N('Dest'), dest);
      } else if (it.url) {
        d.set(N('A'), ctx.obj({ S: 'URI', URI: PDFString.of(it.url.replace(/[\\()]/g, '\\$&')) }));
      }
      if (it.color) d.set(N('C'), ctx.obj(it.color.map((v) => PDFNumber.of(Math.round(v * 1000) / 1000))));
      const flags = (it.italic ? 1 : 0) | (it.bold ? 2 : 0);
      if (flags) d.set(N('F'), PDFNumber.of(flags));
      if (node.children.length) {
        const kids = writeLevel(node.children, refs[i]);
        d.set(N('First'), kids.first);
        d.set(N('Last'), kids.last);
        // Open: +visible descendants. Closed: −(descendants that would show if opened).
        d.set(N('Count'), PDFNumber.of(it.open ? kids.visible : -kids.visible));
        if (it.open) visible += kids.visible;
      }
      visible += 1;
      ctx.assign(refs[i], d);
    });
    return { first: refs[0], last: refs[refs.length - 1], visible };
  }

  const top = writeLevel(tree, rootRef);
  ctx.assign(rootRef, ctx.obj({ Type: 'Outlines', First: top.first, Last: top.last, Count: PDFNumber.of(top.visible) }));
  catalog.set(N('Outlines'), rootRef);
  if (showPanel) catalog.set(N('PageMode'), N('UseOutlines'));
  return list.length;
}
