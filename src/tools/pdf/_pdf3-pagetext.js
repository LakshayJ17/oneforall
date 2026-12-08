// Existing text on a page, in viewer coordinates (points, origin top-left, /Rotate applied), for Edit PDF:
// "Edit text" (click a line of the original text to replace it) and tick marks that snap into ☐ boxes.
import { getPdfjs } from '../../lib/pdf.js';

const BOX_CHARS = /[☐☑☒□■▢❏❑]/;

/**
 * Text runs on a page: horizontal pieces of text on one baseline whose gaps are no wider than about a space.
 * Returns { runs: [{ x, y, w, h, base, size, text, font }], boxes: [{ x, y, w, h }] } - boxes are ☐-like glyphs.
 */
export async function pageText(pdfPage) {
  const { Util } = await getPdfjs();
  const vp = pdfPage.getViewport({ scale: 1 });
  const tc = await pdfPage.getTextContent();
  const pieces = [];
  const boxes = [];
  for (const it of tc.items) {
    if (!('str' in it) || !it.str) continue;
    const t = Util.transform(vp.transform, it.transform);
    if (Math.abs(t[1]) > 1e-3 * Math.abs(t[0] || 1) || Math.abs(t[2]) > 1e-3 * Math.abs(t[3] || 1) || t[0] <= 0) continue; // rotated or mirrored
    const size = Math.hypot(t[2], t[3]) || Math.abs(it.height) || 10;
    const scaleX = Math.hypot(t[0], t[1]) / (Math.hypot(it.transform[0], it.transform[1]) || 1);
    const w = Math.max(0, it.width * scaleX);
    const x = t[4];
    const base = t[5];
    const font = fontInfo(pdfPage, it.fontName, tc.styles[it.fontName]);
    if (BOX_CHARS.test(it.str)) {
      // Glyph boxes for tick marks: assume equal widths within the item (exact for a lone "☐").
      const cw = w / [...it.str].length;
      [...it.str].forEach((ch, i) => { if (BOX_CHARS.test(ch)) boxes.push({ x: x + i * cw, y: base - size * 0.8, w: cw, h: size * 0.8 }); });
    }
    pieces.push({ x, base, w, size, text: it.str, font });
  }
  // Join pieces on the same baseline into runs.
  pieces.sort((a, b) => a.base - b.base || a.x - b.x);
  const runs = [];
  for (const p of pieces) {
    if (!p.text.trim() && !p.w) continue;
    const r = runs.find((q) => Math.abs(q.base - p.base) < Math.max(1, q.size * 0.2) && p.x >= q.x + q.w - q.size * 0.3 && p.x - (q.x + q.w) < q.size * 0.6);
    if (r) {
      const gap = p.x - (r.x + r.w);
      r.text += (gap > r.size * 0.15 && !/\s$/.test(r.text) && !/^\s/.test(p.text) ? ' ' : '') + p.text;
      r.w = p.x + p.w - r.x;
      if (p.text.trim() && p.size > r.size) { r.size = p.size; r.font = p.font; }
    } else runs.push({ ...p });
  }
  for (const r of runs) {
    // Trim surrounding spaces and drop runs that are only box glyphs or blanks.
    const lead = r.text.length - r.text.trimStart().length;
    const cw = r.text.length ? r.w / r.text.length : 0;
    r.x += lead * cw;
    r.w -= (lead + (r.text.length - r.text.trimEnd().length)) * cw;
    r.text = r.text.trim();
    r.y = r.base - r.size * 0.9;
    r.h = r.size * 1.15;
  }
  return { runs: runs.filter((r) => r.text && !/^[☐☑☒□■▢❏❑\s]+$/.test(r.text)), boxes };
}

/** Closest standard font for a pdf.js font: { family: 'sans'|'serif'|'mono', bold, italic }. */
function fontInfo(pdfPage, fontName, style) {
  let name = '';
  try { if (pdfPage.commonObjs.has(fontName)) name = pdfPage.commonObjs.get(fontName).name || ''; } catch { /* not loaded yet */ }
  const n = `${name} ${style?.fontFamily || ''}`.toLowerCase();
  const family = /courier|mono|consol|menlo/.test(n) ? 'mono'
    : /times|georgia|garamond|cambria|minion|palatino|book ?antiqua|baskerville|\bserif/.test(n) && !/sans/.test(n) ? 'serif' : 'sans';
  return { family, bold: /bold|black|heavy|semibold|demi/.test(n), italic: /italic|oblique/.test(n) };
}

/** STD_FONTS key for fontInfo(). */
export function stdFontKey(f) {
  const base = f.family === 'serif' ? 'TimesRoman' : f.family === 'mono' ? 'Courier' : 'Helvetica';
  return f.bold ? `${base}Bold` : base;
}

/**
 * Background and text colour of a region of a rendered page canvas (box in points).
 * Background: the most common colour along the box's edge. Text: the pixel that differs most from it.
 */
export function sampleColors(canvas, pageW, box) {
  const fallback = { bg: '#ffffff', fg: '#000000' };
  if (!canvas) return fallback;
  const k = canvas.width / pageW;
  const x0 = Math.max(0, Math.floor(box.x * k)); const y0 = Math.max(0, Math.floor(box.y * k));
  const x1 = Math.min(canvas.width, Math.ceil((box.x + box.w) * k)); const y1 = Math.min(canvas.height, Math.ceil((box.y + box.h) * k));
  if (x1 - x0 < 2 || y1 - y0 < 2) return fallback;
  let d;
  try { d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(x0, y0, x1 - x0, y1 - y0); } catch { return fallback; }
  const W = x1 - x0; const H = y1 - y0;
  const px = (x, y) => { const i = (y * W + x) * 4; return [d.data[i], d.data[i + 1], d.data[i + 2]]; };
  const counts = new Map();
  const add = (c) => { const key = c.map((v) => v >> 3).join(','); const e = counts.get(key); if (e) e.n++; else counts.set(key, { n: 1, c }); };
  for (let x = 0; x < W; x++) { add(px(x, 0)); add(px(x, H - 1)); }
  for (let y = 0; y < H; y++) { add(px(0, y)); add(px(W - 1, y)); }
  const bg = [...counts.values()].sort((a, b) => b.n - a.n)[0].c;
  let best = null; let bestD = 0;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const c = px(x, y);
    const dd = Math.abs(c[0] - bg[0]) + Math.abs(c[1] - bg[1]) + Math.abs(c[2] - bg[2]);
    if (dd > bestD) { bestD = dd; best = c; }
  }
  const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  return { bg: hex(bg), fg: best && bestD > 60 ? hex(best) : '#000000' };
}
