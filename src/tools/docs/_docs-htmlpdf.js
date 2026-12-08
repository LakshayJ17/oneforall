// HTML → PDF renderer used by Word to PDF and Markdown to PDF.
//
// The HTML is laid out by the browser in an off-screen container whose width equals the PDF
// content width (1 CSS px = 0.75 pt). We then read the browser's own layout (line boxes via
// Range rects, element boxes, images) and redraw it with jsPDF: real, selectable text in the
// standard PDF fonts, with page breaks chosen between lines/rows/images so nothing is cut.

import DOMPurify from 'dompurify';

export const PX_TO_PT = 0.75;

export const PAGE_SIZES = {
  a4: { label: 'A4', w: 595.28, h: 841.89 },
  letter: { label: 'Letter', w: 612, h: 792 },
  legal: { label: 'Legal', w: 612, h: 1008 },
  a5: { label: 'A5', w: 419.53, h: 595.28 },
};

/** Stylesheet used for layout, standalone HTML export and printing. */
export function docCss({ font = 'sans', fontSizePt = 11 } = {}) {
  const fam = font === 'serif' ? "'Times New Roman', Times, serif" : 'Helvetica, Arial, sans-serif';
  return `
  .ofa-doc { font-family: ${fam}; font-size: ${fontSizePt}pt; line-height: 1.45; color: #111; background: #fff; text-align: left; overflow-wrap: break-word; word-wrap: break-word; }
  .ofa-doc * { box-sizing: border-box; }
  .ofa-doc h1, .ofa-doc h2, .ofa-doc h3, .ofa-doc h4, .ofa-doc h5, .ofa-doc h6 { font-family: ${fam}; font-weight: bold; line-height: 1.25; margin: 1.1em 0 .45em; color: #000; }
  .ofa-doc h1 { font-size: 2em; } .ofa-doc h2 { font-size: 1.5em; } .ofa-doc h3 { font-size: 1.25em; }
  .ofa-doc h4 { font-size: 1.1em; } .ofa-doc h5, .ofa-doc h6 { font-size: 1em; }
  .ofa-doc > :first-child { margin-top: 0; }
  .ofa-doc p { margin: 0 0 .75em; }
  .ofa-doc ul, .ofa-doc ol { margin: 0 0 .75em; padding-left: 1.8em; }
  .ofa-doc li { margin: .15em 0; }
  .ofa-doc li > p { margin: 0; }
  .ofa-doc table { border-collapse: collapse; margin: .5em 0 1em; max-width: 100%; }
  .ofa-doc th, .ofa-doc td { border: 1px solid #9a9aa6; padding: 4px 8px; vertical-align: top; text-align: left; }
  .ofa-doc th { background: #eeeef3; font-weight: bold; }
  .ofa-doc td > :last-child, .ofa-doc th > :last-child { margin-bottom: 0; }
  .ofa-doc img { max-width: 100%; height: auto; }
  .ofa-doc a { color: #1a56db; text-decoration: underline; }
  .ofa-doc blockquote { margin: 0 0 .75em; padding: .2em 0 .2em 1em; border-left: 3px solid #c8c8d4; color: #444; }
  .ofa-doc code { font-family: 'Courier New', Courier, monospace; font-size: .92em; background: #f1f1f5; padding: 0 .2em; }
  .ofa-doc pre { font-family: 'Courier New', Courier, monospace; font-size: .9em; background: #f4f4f7; border: 1px solid #e0e0e8; padding: 8px 10px; white-space: pre-wrap; margin: 0 0 .75em; line-height: 1.35; }
  .ofa-doc pre code { background: none; padding: 0; font-size: 1em; }
  .ofa-doc hr { border: 0; border-top: 1px solid #c8c8d4; margin: 1em 0; }
  .ofa-doc sup, .ofa-doc sub { font-size: .75em; }
  `;
}

/** Sanitize untrusted HTML (from documents) for display/rendering. Keeps data: images. */
export function sanitize(html) {
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select', 'iframe', 'object', 'embed', 'video', 'audio', 'source', 'link', 'meta', 'base'],
    FORBID_ATTR: ['style', 'class', 'id'],
  });
}

/** Full standalone HTML document (for download or printing). */
export function standaloneHtml(bodyHtml, { title = 'Document', font, fontSizePt, page, marginMm, print = false } = {}) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pageCss = print && page ? `@page { size: ${page.w}pt ${page.h}pt; margin: ${marginMm}mm; } html, body { margin: 0; } .ofa-doc { padding: 0; max-width: none; }
  .ofa-doc h1, .ofa-doc h2, .ofa-doc h3, .ofa-doc h4 { break-after: avoid; } .ofa-doc tr, .ofa-doc img, .ofa-doc pre { break-inside: avoid; }` :
    'body { margin: 0; background: #f4f4f6; } .ofa-doc { max-width: 820px; margin: 32px auto; padding: 48px 56px; box-shadow: 0 2px 16px rgba(0,0,0,.08); } @media print { body { background: #fff; } .ofa-doc { box-shadow: none; margin: 0; padding: 0; max-width: none; } }';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>${docCss({ font, fontSizePt })}
${pageCss}</style>
</head>
<body>
<article class="ofa-doc">
${bodyHtml}
</article>
</body>
</html>
`;
}

/** Print HTML via a hidden iframe (browser "Save as PDF" keeps full Unicode and fonts). */
export function printHtml(bodyHtml, opts) {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  Object.assign(iframe.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0', visibility: 'hidden' });
  document.body.append(iframe);
  const d = iframe.contentDocument;
  d.open();
  d.write(standaloneHtml(bodyHtml, { ...opts, print: true }));
  d.close();
  const go = async () => {
    try {
      await Promise.all([...d.images].map((im) => (im.complete ? null : new Promise((r) => { im.onload = im.onerror = r; }))));
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      setTimeout(() => iframe.remove(), 60_000);
    }
  };
  if (d.readyState === 'complete') go(); else iframe.onload = go;
}

/* ------------------------------------------------------------------ */
/* WinAnsi support (standard PDF fonts)                               */
/* ------------------------------------------------------------------ */

const CP1252_EXTRA = new Set([0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x017d,
  0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178]);
const SUBST = { '−': '-', '‐': '-', '‑': '-', ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', '​': '', '→': '->', '←': '<-', '≤': '<=', '≥': '>=', '≠': '!=', '✓': 'v', '✔': 'v', '●': '•', '▪': '•', '◦': 'o', '‣': '•', 'ﬁ': 'fi', 'ﬂ': 'fl', '′': "'", '″': '"', '­': '' };

function isWinAnsi(cp) {
  return (cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff) || CP1252_EXTRA.has(cp);
}

/** Map text into characters the standard fonts can draw. Returns [text, unsupportedCount]. */
function toWinAnsi(s, stats) {
  let out = '';
  for (const ch of s) {
    if (SUBST[ch] !== undefined) { out += SUBST[ch]; continue; }
    const cp = ch.codePointAt(0);
    if (cp === 0x09) { out += '    '; continue; }
    if (cp === 0x0a || cp === 0x0d) { out += ch; continue; }
    if (isWinAnsi(cp)) { out += ch; continue; }
    const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (base && [...base].every((c) => isWinAnsi(c.codePointAt(0)))) { out += base; continue; }
    out += '?';
    stats.unsupported++;
    if (stats.samples.size < 8) stats.samples.add(ch);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function parseColor(c) {
  const m = /rgba?\(([^)]+)\)/.exec(c || '');
  if (!m) return null;
  const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
  const a = p.length > 3 ? p[3] : 1;
  if (a === 0) return null;
  // Blend translucent colors over white.
  return [0, 1, 2].map((i) => Math.round(p[i] * a + 255 * (1 - a)));
}

function pdfFont(cs) {
  const fam = cs.fontFamily.toLowerCase();
  let name = 'helvetica';
  if (/courier|mono|consolas|menlo/.test(fam)) name = 'courier';
  else if (/times|georgia|(^|[^-])serif/.test(fam) && !/sans-serif\s*$/.test(fam.split(',')[0])) name = /sans/.test(fam.split(',')[0]) ? 'helvetica' : 'times';
  const bold = parseInt(cs.fontWeight, 10) >= 600 || cs.fontWeight === 'bold';
  const italic = cs.fontStyle === 'italic' || cs.fontStyle === 'oblique';
  return { name, style: bold && italic ? 'bolditalic' : bold ? 'bold' : italic ? 'italic' : 'normal' };
}

const ascentCache = new Map();
/** Distance from the top of an inline box to its baseline, as a fraction of font-size, for a CSS font-family. */
function ascentRatio(family, host) {
  if (ascentCache.has(family)) return ascentCache.get(family);
  const span = document.createElement('span');
  span.style.cssText = `font-family:${family};font-size:100px;line-height:normal;white-space:nowrap;`;
  span.textContent = 'Hxg';
  const mark = document.createElement('span');
  mark.style.cssText = 'display:inline-block;width:1px;height:0;vertical-align:baseline;';
  span.append(mark);
  host.append(span);
  const r = span.getBoundingClientRect();
  const m = mark.getBoundingClientRect();
  span.remove();
  const ratio = r.height ? (m.bottom - r.top) / 100 : 0.8;
  ascentCache.set(family, ratio);
  return ratio;
}

function waitImages(root) {
  return Promise.all([...root.querySelectorAll('img')].map((img) => (img.complete ? null : new Promise((res) => { img.onload = img.onerror = res; }))));
}

/** Replace list markers (which have no DOM text) with real text so they render in the PDF. */
function materializeListMarkers(root) {
  for (const list of root.querySelectorAll('ul, ol')) {
    const ordered = list.tagName === 'OL';
    let n = ordered ? parseInt(list.getAttribute('start') || '1', 10) : 0;
    if (!Number.isFinite(n)) n = 1;
    const depth = (() => { let d = 0, p = list.parentElement; while (p && p !== root) { if (p.tagName === 'UL' || p.tagName === 'OL') d++; p = p.parentElement; } return d; })();
    const bullet = ['•', 'o', '-'][depth % 3];
    for (const li of list.children) {
      if (li.tagName !== 'LI') continue;
      const mk = document.createElement('span');
      mk.className = 'ofa-mk';
      mk.textContent = ordered ? `${n++}.` : bullet;
      // Put the marker inside the first paragraph if the item starts with one, so it shares its first line.
      const first = li.firstElementChild && li.firstChild === li.firstElementChild && /^(P|H[1-6])$/.test(li.firstElementChild.tagName) ? li.firstElementChild : li;
      first.prepend(mk);
    }
    list.style.listStyle = 'none';
  }
}

/* ------------------------------------------------------------------ */
/* Main renderer                                                       */
/* ------------------------------------------------------------------ */

/**
 * Render sanitized HTML to a PDF.
 * opts: { page: {w,h} in pt, marginMm, font: 'sans'|'serif', fontSizePt, title, onProgress(frac) }
 * Returns { blob, pages, unsupported, samples }
 */
export async function htmlToPdf(html, { page = PAGE_SIZES.a4, landscape = false, marginMm = 18, font = 'sans', fontSizePt = 11, title = 'Document', onProgress } = {}) {
  const { jsPDF } = await import('jspdf');
  const pageW = landscape ? Math.max(page.w, page.h) : Math.min(page.w, page.h);
  const pageH = landscape ? Math.min(page.w, page.h) : Math.max(page.w, page.h);
  const margin = (marginMm / 25.4) * 72;
  const contentWpt = pageW - margin * 2;
  const contentHpt = pageH - margin * 2;
  if (contentWpt < 72 || contentHpt < 72) throw new Error('Margins are too large for this page size.');
  const contentWpx = contentWpt / PX_TO_PT;
  const pageHpx = contentHpt / PX_TO_PT;

  // ---- Off-screen layout ----
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = `position:fixed;left:-100000px;top:0;width:${contentWpx}px;pointer-events:none;z-index:-1;contain:layout style;`;
  const style = document.createElement('style');
  style.textContent = docCss({ font, fontSizePt }) +
    `.ofa-doc { width:${contentWpx}px; padding:0; margin:0; }
     .ofa-doc img { max-height:${Math.floor(pageHpx)}px; object-fit: contain; }
     .ofa-doc .ofa-mk { display:inline-block; width:1.8em; margin-left:-1.8em; text-align:left; font-weight:normal; font-style:normal; text-decoration:none; color:#111; }
     .ofa-doc ol > li > .ofa-mk, .ofa-doc ol > li > p:first-child > .ofa-mk { text-align:left; }`;
  const docEl = document.createElement('div');
  docEl.className = 'ofa-doc';
  docEl.innerHTML = html;
  host.append(style, docEl);
  document.body.append(host);

  const stats = { unsupported: 0, samples: new Set() };
  try {
    materializeListMarkers(docEl);
    await waitImages(docEl);
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const origin = docEl.getBoundingClientRect();
    const ox = origin.left;
    const oy = origin.top;
    const rel = (r) => ({ x: r.left - ox, y: r.top - oy, w: r.width, h: r.height, top: r.top - oy, bottom: r.bottom - oy });

    // ---- Collect drawables ----
    const texts = []; // {x,y(baseline),w,top,bottom,str,font,sizePt,color,href}
    const boxes = []; // {x,y,w,h,fill,borders:[{side,width,color}]}
    const images = []; // {img,x,y,w,h}
    const blocks = []; // for pagination: {top,bottom,keepWithNext}

    const walker = document.createTreeWalker(docEl, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let node;
    let processed = 0;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || !node.data.trim()) continue;
      const cs = getComputedStyle(parent);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      const pre = /^pre/.test(cs.whiteSpace) || cs.whiteSpace === 'break-spaces';
      const f = pdfFont(cs);
      const sizePx = parseFloat(cs.fontSize);
      const color = parseColor(cs.color) || [17, 17, 17];
      const asc = ascentRatio(cs.fontFamily, host);
      const link = parent.closest('a[href]');
      const href = link && /^(https?:|mailto:)/i.test(link.getAttribute('href')) ? link.getAttribute('href') : null;
      const heading = parent.closest('h1,h2,h3,h4,h5,h6');
      const upper = cs.textTransform === 'uppercase';
      // Tokenize into words (non-space runs) and group by visual line.
      const data = node.data;
      const re = pre ? /[^\n]+/g : /\S+/g;
      let m;
      let line = null;
      const flush = () => {
        if (!line) return;
        let str = data.slice(line.start, line.end);
        if (!pre) str = str.replace(/\s+/g, ' ');
        if (upper) str = str.toUpperCase();
        texts.push({ x: line.left, w: line.right - line.left, top: line.top, bottom: line.bottom, base: line.top + asc * sizePx, str, font: f, sizePt: sizePx * PX_TO_PT, color, href });
        blocks.push({ top: line.top, bottom: line.bottom, keepWithNext: !!heading });
        line = null;
      };
      while ((m = re.exec(data))) {
        // Split long tokens that the browser may wrap mid-word (overflow-wrap) by checking all rects.
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        const rects = [...range.getClientRects()].filter((r) => r.width > 0 || r.height > 0);
        if (!rects.length) continue;
        if (rects.length === 1) {
          const r = rel(rects[0]);
          if (line && Math.abs(r.top - line.top) < sizePx * 0.5) { line.end = m.index + m[0].length; line.right = Math.max(line.right, r.x + r.w); line.bottom = Math.max(line.bottom, r.bottom); }
          else { flush(); line = { start: m.index, end: m.index + m[0].length, left: r.x, right: r.x + r.w, top: r.top, bottom: r.bottom }; }
        } else {
          // Word broken across lines: fall back to per-character placement.
          for (let i = 0; i < m[0].length; i++) {
            range.setStart(node, m.index + i);
            range.setEnd(node, m.index + i + 1);
            const cr = range.getClientRects()[0];
            if (!cr) continue;
            const r = rel(cr);
            if (line && Math.abs(r.top - line.top) < sizePx * 0.5) { line.end = m.index + i + 1; line.right = Math.max(line.right, r.x + r.w); line.bottom = Math.max(line.bottom, r.bottom); }
            else { flush(); line = { start: m.index + i, end: m.index + i + 1, left: r.x, right: r.x + r.w, top: r.top, bottom: r.bottom }; }
          }
        }
      }
      flush();
      if (++processed % 200 === 0) { onProgress && onProgress(0.3 * Math.min(1, processed / 3000)); await new Promise((r) => setTimeout(r, 0)); }
    }

    for (const el of docEl.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none') continue;
      const r = rel(el.getBoundingClientRect());
      if (!r.w && !r.h) continue;
      if (el.tagName === 'IMG') {
        if (el.naturalWidth && r.w && r.h) { images.push({ img: el, ...r }); blocks.push({ top: r.top, bottom: r.bottom }); }
        continue;
      }
      if (el.tagName === 'TR') blocks.push({ top: r.top, bottom: r.bottom, row: true });
      if (el.tagName === 'HR') blocks.push({ top: r.top, bottom: r.bottom });
      const fill = parseColor(cs.backgroundColor);
      const borders = [];
      for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
        const w = parseFloat(cs[`border${side}Width`]);
        const st = cs[`border${side}Style`];
        const col = parseColor(cs[`border${side}Color`]);
        if (w > 0 && st !== 'none' && st !== 'hidden' && col) borders.push({ side, w, color: col });
      }
      if (fill || borders.length) boxes.push({ ...r, fill, borders });
    }

    // ---- Pagination: choose break positions that never cut a line, row or image ----
    const docH = Math.max(docEl.scrollHeight, ...blocks.map((b) => b.bottom), 1);
    const breaks = [0];
    let start = 0;
    let guard = 0;
    while (docH - start > pageHpx + 0.5 && guard++ < 10000) {
      const limit = start + pageHpx;
      // First thing that does not fit on this page.
      let cand = Infinity;
      for (const b of blocks) if (b.bottom > limit + 0.5 && b.top >= start - 0.5 && b.top < cand) cand = b.top;
      if (!Number.isFinite(cand)) cand = limit;
      // Keep headings with the following content.
      if (Number.isFinite(cand) && cand < limit + 0.5) {
        for (let k = 0; k < 20; k++) {
          let prev = null;
          for (const b of blocks) if (b.bottom <= cand + 0.5 && b.top >= start - 0.5 && (!prev || b.bottom > prev.bottom)) prev = b;
          if (prev && prev.keepWithNext && prev.top > start + 1 && cand - prev.top < pageHpx * 0.3) cand = prev.top;
          else break;
        }
      }
      // Don't cut through any box that straddles the break (e.g. other table cells).
      for (let iter = 0; iter < 50; iter++) {
        let moved = false;
        for (const b of blocks) {
          if (b.top < cand - 0.5 && b.bottom > cand + 0.5 && b.top > start + 1 && b.bottom - b.top <= pageHpx) { cand = b.top; moved = true; }
        }
        if (!moved) break;
      }
      if (cand <= start + 1 || cand > limit + 0.5) cand = limit; // oversized content: hard cut
      breaks.push(cand);
      start = cand;
    }
    onProgress && onProgress(0.4);

    // ---- Draw ----
    const pdf = new jsPDF({ unit: 'pt', format: [pageW, pageH], orientation: landscape ? 'landscape' : 'portrait', compress: true });
    pdf.setProperties({ title, creator: 'OneForAll' });
    const imgCache = new Map();
    const imageData = (img) => {
      if (imgCache.has(img)) return imgCache.get(img);
      const src = img.currentSrc || img.src;
      let entry;
      const isJpeg = /^data:image\/jpe?g/i.test(src);
      if (isJpeg) entry = { data: src, fmt: 'JPEG' };
      else {
        const c = document.createElement('canvas');
        const scale = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
        c.width = Math.max(1, Math.round(img.naturalWidth * scale));
        c.height = Math.max(1, Math.round(img.naturalHeight * scale));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        try { entry = { data: c.toDataURL('image/png'), fmt: 'PNG' }; } catch { entry = null; }
      }
      imgCache.set(img, entry);
      return entry;
    };

    for (let p = 0; p < breaks.length; p++) {
      const y0 = breaks[p];
      const y1 = p + 1 < breaks.length ? breaks[p + 1] : docH;
      if (p > 0) pdf.addPage([pageW, pageH], landscape ? 'landscape' : 'portrait');
      const X = (x) => margin + x * PX_TO_PT;
      const Y = (y) => margin + (y - y0) * PX_TO_PT;
      const visible = (top, bottom) => bottom > y0 + 0.01 && top < y1 - 0.01;

      pdf.saveGraphicsState();
      // Clip to the content area of this slice so partially-visible boxes don't bleed into margins.
      pdf.rect(margin - 2, margin, contentWpt + 4, (y1 - y0) * PX_TO_PT + 0.5, null);
      pdf.clip();
      pdf.discardPath();

      for (const b of boxes) {
        if (!visible(b.top, b.bottom)) continue;
        if (b.fill) { pdf.setFillColor(...b.fill); pdf.rect(X(b.x), Y(b.top), b.w * PX_TO_PT, b.h * PX_TO_PT, 'F'); }
      }
      for (const b of boxes) {
        if (!visible(b.top, b.bottom)) continue;
        for (const br of b.borders) {
          const lw = Math.max(0.25, br.w * PX_TO_PT);
          pdf.setLineWidth(lw);
          pdf.setDrawColor(...br.color);
          const x0 = X(b.x), xx = X(b.x + b.w), yt = Y(b.top), yb = Y(b.bottom);
          const off = lw / 2;
          if (br.side === 'Top') pdf.line(x0, yt + off, xx, yt + off);
          if (br.side === 'Bottom') pdf.line(x0, yb - off, xx, yb - off);
          if (br.side === 'Left') pdf.line(x0 + off, yt, x0 + off, yb);
          if (br.side === 'Right') pdf.line(xx - off, yt, xx - off, yb);
        }
      }
      for (const im of images) {
        if (!visible(im.top, im.bottom)) continue;
        const d = imageData(im.img);
        if (d) pdf.addImage(d.data, d.fmt, X(im.x), Y(im.top), im.w * PX_TO_PT, im.h * PX_TO_PT, undefined, 'FAST');
      }
      for (const t of texts) {
        // Each line lives entirely on the page where its top falls.
        if (t.top < y0 - 0.5 || t.top >= y1 - 0.5) continue;
        const str = toWinAnsi(t.str, stats);
        if (!str.trim()) continue;
        pdf.setFont(t.font.name, t.font.style);
        pdf.setFontSize(t.sizePt);
        pdf.setTextColor(...t.color);
        const natural = pdf.getTextWidth(str);
        const target = t.w * PX_TO_PT;
        let hs = natural > 0 && target > 0 ? target / natural : 1;
        if (!(hs > 0.7 && hs < 1.3)) hs = 1;
        const opts = { baseline: 'alphabetic' };
        if (Math.abs(hs - 1) > 0.005) opts.horizontalScale = hs;
        pdf.text(str, X(t.x), Y(t.base), opts);
        if (t.href) pdf.link(X(t.x), Y(t.top), target, (t.bottom - t.top) * PX_TO_PT, { url: t.href });
      }
      pdf.restoreGraphicsState();
      onProgress && onProgress(0.4 + 0.6 * ((p + 1) / breaks.length));
      if (p % 5 === 4) await new Promise((r) => setTimeout(r, 0));
    }

    const blob = pdf.output('blob');
    return { blob: new Blob([blob], { type: 'application/pdf' }), pages: breaks.length, unsupported: stats.unsupported, samples: [...stats.samples] };
  } finally {
    host.remove();
  }
}

/** Public helper: map text to what jsPDF's standard fonts can draw. stats = { unsupported, samples:Set } (mutated). */
export function winAnsi(s, stats = { unsupported: 0, samples: new Set() }) {
  return toWinAnsi(String(s), stats);
}
export const newCharStats = () => ({ unsupported: 0, samples: new Set() });
