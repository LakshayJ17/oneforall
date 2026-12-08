// Pure geometry for the drawing board (no DOM): path building, bounds, hit testing, SVG export.
// Shapes: path {pts,color,width,opacity} · line/arrow {x1,y1,x2,y2,color,width} · rect/ellipse {x,y,w,h,color,width,fill}
//         text {x,y,text,size,color,tw} (x,y = top-left, tw = measured width) · image {x,y,w,h,src}

const f = (n) => Math.round(n * 100) / 100;
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const LINE_H = 1.25;

/** Smooth path through points using quadratic curves between midpoints. */
export function pathD(pts, ox = 0, oy = 0) {
  if (!pts.length) return '';
  const P = (p) => `${f(p[0] - ox)} ${f(p[1] - oy)}`;
  if (pts.length === 1) return `M${P(pts[0])}l0.01 0`;
  if (pts.length === 2) return `M${P(pts[0])}L${P(pts[1])}`;
  let d = `M${P(pts[0])}`;
  for (let i = 1; i < pts.length - 1; i++) { const m = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]; d += `Q${P(pts[i])} ${P(m)}`; }
  return `${d}L${P(pts.at(-1))}`;
}
/** Drop points closer than `min` to the previous kept point (keeps first and last). */
export function thin(pts, min) {
  if (pts.length < 3) return pts.slice();
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) if (Math.hypot(pts[i][0] - out.at(-1)[0], pts[i][1] - out.at(-1)[1]) >= min) out.push(pts[i]);
  out.push(pts.at(-1));
  return out;
}
export function arrowHead(s) {
  const a = Math.atan2(s.y2 - s.y1, s.x2 - s.x1); const L = Math.max(10, s.width * 3.6); const sp = 0.42;
  return [[s.x2, s.y2], [s.x2 - L * Math.cos(a - sp), s.y2 - L * Math.sin(a - sp)], [s.x2 - L * Math.cos(a + sp), s.y2 - L * Math.sin(a + sp)]];
}
export function norm(s) { // rect/ellipse with positive size
  return { ...s, x: Math.min(s.x, s.x + s.w), y: Math.min(s.y, s.y + s.h), w: Math.abs(s.w), h: Math.abs(s.h) };
}
export function textSize(s) { const lines = String(s.text).split('\n'); return { w: s.tw || Math.max(...lines.map((l) => l.length)) * s.size * 0.56, h: lines.length * s.size * LINE_H }; }

export function bounds(s) {
  if (s.type === 'path') { let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity; for (const p of s.pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); } const m = s.width / 2; return { x: x0 - m, y: y0 - m, w: x1 - x0 + s.width, h: y1 - y0 + s.width }; }
  if (s.type === 'line' || s.type === 'arrow') { const m = s.type === 'arrow' ? Math.max(10, s.width * 3.6) * 0.5 + s.width : s.width / 2; return { x: Math.min(s.x1, s.x2) - m, y: Math.min(s.y1, s.y2) - m, w: Math.abs(s.x2 - s.x1) + m * 2, h: Math.abs(s.y2 - s.y1) + m * 2 }; }
  if (s.type === 'text') { const t = textSize(s); return { x: s.x, y: s.y, w: t.w, h: t.h }; }
  if (s.type === 'image') return { x: s.x, y: s.y, w: s.w, h: s.h };
  const n = norm(s); const m = s.width / 2; return { x: n.x - m, y: n.y - m, w: n.w + s.width, h: n.h + s.width };
}
export function allBounds(shapes) {
  if (!shapes.length) return null;
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const s of shapes) { const b = bounds(s); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax; const dy = by - ay; const l2 = dx * dx + dy * dy; const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0; return Math.hypot(px - ax - t * dx, py - ay - t * dy); }

/** Is point (x, y) on the shape, within tolerance? */
export function hit(s, x, y, tol = 6) {
  const b = bounds(s);
  if (x < b.x - tol || y < b.y - tol || x > b.x + b.w + tol || y > b.y + b.h + tol) return false;
  if (s.type === 'path') { const r = s.width / 2 + tol; if (s.pts.length === 1) return Math.hypot(x - s.pts[0][0], y - s.pts[0][1]) <= r; for (let i = 1; i < s.pts.length; i++) if (segDist(x, y, s.pts[i - 1][0], s.pts[i - 1][1], s.pts[i][0], s.pts[i][1]) <= r) return true; return false; }
  if (s.type === 'line' || s.type === 'arrow') return segDist(x, y, s.x1, s.y1, s.x2, s.y2) <= s.width / 2 + tol;
  if (s.type === 'text' || s.type === 'image') return true;
  const n = norm(s); const r = s.width / 2 + tol;
  if (s.type === 'rect') { const inside = x >= n.x && x <= n.x + n.w && y >= n.y && y <= n.y + n.h; if (s.fill) return inside || (x >= n.x - r && x <= n.x + n.w + r && y >= n.y - r && y <= n.y + n.h + r); const inner = x > n.x + r && x < n.x + n.w - r && y > n.y + r && y < n.y + n.h - r; return !inner; }
  const cx = n.x + n.w / 2; const cy = n.y + n.h / 2; const rx = Math.max(0.01, n.w / 2); const ry = Math.max(0.01, n.h / 2);
  const k = Math.hypot((x - cx) / rx, (y - cy) / ry); // 1 on the outline
  if (s.fill) return k <= 1 + r / Math.min(rx, ry);
  return Math.abs(k - 1) * Math.min(rx, ry) <= r;
}
export function moved(s, dx, dy) {
  if (s.type === 'path') return { ...s, pts: s.pts.map((p) => [p[0] + dx, p[1] + dy]) };
  if (s.type === 'line' || s.type === 'arrow') return { ...s, x1: s.x1 + dx, y1: s.y1 + dy, x2: s.x2 + dx, y2: s.y2 + dy };
  return { ...s, x: s.x + dx, y: s.y + dy };
}
export const ellipseD = (n, ox = 0, oy = 0) => { const cx = n.x + n.w / 2 - ox; const cy = n.y + n.h / 2 - oy; const rx = n.w / 2; const ry = n.h / 2; return `M${f(cx - rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 0 ${f(cx + rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 0 ${f(cx - rx)} ${f(cy)}Z`; };

/** One shape as SVG markup, offset by (ox, oy). `asc` = font ascent as a fraction of the size. */
export function shapeSvg(s, ox = 0, oy = 0, { asc = 0.97, font = "Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif" } = {}) {
  if (s.type === 'path') return `<path d="${pathD(s.pts, ox, oy)}" fill="none" stroke="${s.color}" stroke-width="${f(s.width)}" stroke-linecap="round" stroke-linejoin="round"${s.opacity && s.opacity < 1 ? ` stroke-opacity="${s.opacity}"` : ''}/>`;
  if (s.type === 'line' || s.type === 'arrow') {
    let x2 = s.x2; let y2 = s.y2; let head = '';
    if (s.type === 'arrow') { const hd = arrowHead(s); head = `<path d="M${hd.map((p) => `${f(p[0] - ox)} ${f(p[1] - oy)}`).join('L')}Z" fill="${s.color}"/>`; const a = Math.atan2(s.y2 - s.y1, s.x2 - s.x1); const back = Math.min(Math.hypot(s.x2 - s.x1, s.y2 - s.y1), Math.max(10, s.width * 3.6) * 0.8); x2 -= back * Math.cos(a); y2 -= back * Math.sin(a); }
    return `<path d="M${f(s.x1 - ox)} ${f(s.y1 - oy)}L${f(x2 - ox)} ${f(y2 - oy)}" fill="none" stroke="${s.color}" stroke-width="${f(s.width)}" stroke-linecap="round"/>${head}`;
  }
  if (s.type === 'rect') { const n = norm(s); return `<rect x="${f(n.x - ox)}" y="${f(n.y - oy)}" width="${f(n.w)}" height="${f(n.h)}" fill="${s.fill ? s.color : 'none'}"${s.fill ? ' fill-opacity="0.18"' : ''} stroke="${s.color}" stroke-width="${f(s.width)}" stroke-linejoin="round"/>`; }
  if (s.type === 'ellipse') { const n = norm(s); return `<ellipse cx="${f(n.x + n.w / 2 - ox)}" cy="${f(n.y + n.h / 2 - oy)}" rx="${f(n.w / 2)}" ry="${f(n.h / 2)}" fill="${s.fill ? s.color : 'none'}"${s.fill ? ' fill-opacity="0.18"' : ''} stroke="${s.color}" stroke-width="${f(s.width)}"/>`; }
  if (s.type === 'text') return `<text x="${f(s.x - ox)}" y="${f(s.y - oy + s.size * (asc + (LINE_H - 1) / 2))}" font-family="${esc(font)}" font-size="${f(s.size)}" fill="${s.color}" xml:space="preserve">${String(s.text).split('\n').map((l, i) => `<tspan x="${f(s.x - ox)}"${i ? ` dy="${f(s.size * LINE_H)}"` : ''}>${esc(l) || ' '}</tspan>`).join('')}</text>`;
  if (s.type === 'image') return `<image x="${f(s.x - ox)}" y="${f(s.y - oy)}" width="${f(s.w)}" height="${f(s.h)}" href="${esc(s.src)}" preserveAspectRatio="none"/>`;
  return '';
}
export function toSvg(shapes, { padding = 24, background = '#ffffff', asc, font, css = '' } = {}) {
  const b = allBounds(shapes) || { x: 0, y: 0, w: 200, h: 120 };
  const ox = b.x - padding; const oy = b.y - padding; const W = Math.ceil(b.w + padding * 2); const H = Math.ceil(b.h + padding * 2);
  const body = shapes.map((s) => shapeSvg(s, ox, oy, { asc, font })).join('');
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${css ? `<defs><style>${css}</style></defs>` : ''}${background && background !== 'transparent' ? `<rect width="${W}" height="${H}" fill="${background}"/>` : ''}${body}</svg>`, w: W, h: H, ox, oy };
}
