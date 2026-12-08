// Pure gradient / pattern maths shared by the CSS, canvas and SVG outputs (no DOM needed except a 2D context passed in).

export const hexToRgb = (hex) => { let s = String(hex).replace('#', ''); if (s.length === 3) s = [...s].map((c) => c + c).join(''); const n = parseInt(s, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const sortedStops = (stops) => stops.map((s) => ({ color: s.color, pos: Math.min(100, Math.max(0, Number(s.pos) || 0)) })).sort((a, b) => a.pos - b.pos);
const f = (n) => +Number(n).toFixed(2);

/** CSS linear-gradient geometry: end points of the gradient line for an angle (0deg = up, clockwise) in a W×H box. */
export function linearPoints(angle, W, H) {
  const a = (angle * Math.PI) / 180;
  const dx = Math.sin(a); const dy = -Math.cos(a);
  const len = Math.abs(W * dx) + Math.abs(H * dy);
  return { x0: W / 2 - (dx * len) / 2, y0: H / 2 - (dy * len) / 2, x1: W / 2 + (dx * len) / 2, y1: H / 2 + (dy * len) / 2 };
}
/** Radius of "circle farthest-corner" at (cx, cy). */
export const farCorner = (cx, cy, W, H) => Math.max(Math.hypot(cx, cy), Math.hypot(W - cx, cy), Math.hypot(cx, H - cy), Math.hypot(W - cx, H - cy));

export const MESH_SPOTS = [[0, 0], [100, 0], [100, 100], [0, 100], [50, 50]];

export function toCss(g) {
  if (g.mode === 'pattern') {
    const s = Math.max(2, Number(g.psize) || 24); const a = g.c1; const b = g.c2;
    if (g.pattern === 'stripes') return `background: repeating-linear-gradient(${f(g.angle)}deg, ${a} 0 ${f(s / 2)}px, ${b} ${f(s / 2)}px ${f(s)}px);`;
    if (g.pattern === 'dots') return `background-color: ${b};\nbackground-image: radial-gradient(${a} ${f(s * 0.22)}px, transparent ${f(s * 0.22 + 0.6)}px);\nbackground-size: ${s}px ${s}px;`;
    if (g.pattern === 'grid') return `background-color: ${b};\nbackground-image: linear-gradient(${a} 2px, transparent 2px), linear-gradient(90deg, ${a} 2px, transparent 2px);\nbackground-size: ${s}px ${s}px;`;
    return `background: conic-gradient(${a} 25%, ${b} 0 50%, ${a} 0 75%, ${b} 0) 0 0 / ${s}px ${s}px;`;
  }
  let css;
  if (g.mode === 'mesh') {
    const cols = sortedStops(g.stops).map((x) => x.color);
    const layers = cols.slice(1, 6).map((c, i) => `radial-gradient(circle at ${MESH_SPOTS[i][0]}% ${MESH_SPOTS[i][1]}%, ${c} 0%, transparent ${f(g.spread)}%)`);
    css = `background-color: ${cols[0]};\nbackground-image: ${layers.join(',\n  ')};`;
  } else {
    const st = sortedStops(g.stops).map((x) => `${x.color} ${f(x.pos)}%`).join(', ');
    css = g.type === 'radial' ? `background: radial-gradient(circle farthest-corner at ${f(g.cx)}% ${f(g.cy)}%, ${st});`
      : g.type === 'conic' ? `background: conic-gradient(from ${f(g.angle)}deg at ${f(g.cx)}% ${f(g.cy)}%, ${st});`
        : `background: linear-gradient(${f(g.angle)}deg, ${st});`;
  }
  return css;
}

/** Draw onto a 2D canvas context of size W×H (pixels). */
export function paint(ctx, g, W, H, scale = 1) {
  ctx.save();
  if (g.mode === 'pattern') {
    const s = Math.max(2, Number(g.psize) || 24) * scale;
    ctx.fillStyle = g.c2; ctx.fillRect(0, 0, W, H); ctx.fillStyle = g.c1;
    if (g.pattern === 'stripes') {
      // repeating-linear-gradient: bands perpendicular to the gradient line, starting at its start point
      const { x0, y0, x1, y1 } = linearPoints(g.angle, W, H);
      const len = Math.hypot(x1 - x0, y1 - y0); const ux = (x1 - x0) / len; const uy = (y1 - y0) / len;
      const far = Math.hypot(W, H);
      ctx.translate(x0, y0); ctx.rotate(Math.atan2(uy, ux));
      ctx.fillStyle = g.c2; ctx.fillRect(-far, -far, far * 3, far * 2); ctx.fillStyle = g.c1;
      for (let t = 0; t < len + s; t += s) ctx.fillRect(t, -far, s / 2, far * 2);
    } else if (g.pattern === 'dots') {
      for (let y = s / 2; y < H + s; y += s) for (let x = s / 2; x < W + s; x += s) { ctx.beginPath(); ctx.arc(x, y, s * 0.22 + 0.3 * scale, 0, Math.PI * 2); ctx.fill(); }
    } else if (g.pattern === 'grid') {
      const lw = 2 * scale;
      for (let y = 0; y < H; y += s) ctx.fillRect(0, y, W, lw);
      for (let x = 0; x < W; x += s) ctx.fillRect(x, 0, lw, H);
    } else { // checker: conic-gradient(a 25%, b 0 50%, a 0 75%, b 0) → a in top-right & bottom-left quadrants
      const hf = s / 2;
      for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) { ctx.fillRect(x + hf, y, hf, hf); ctx.fillRect(x, y + hf, hf, hf); }
    }
  } else if (g.mode === 'mesh') {
    const cols = sortedStops(g.stops).map((x) => x.color);
    ctx.fillStyle = cols[0]; ctx.fillRect(0, 0, W, H);
    // CSS paints the first listed layer on top, so draw in reverse order
    const layers = cols.slice(1, 6).map((c, i) => ({ c, x: (MESH_SPOTS[i][0] / 100) * W, y: (MESH_SPOTS[i][1] / 100) * H }));
    for (const l of layers.reverse()) {
      const r = farCorner(l.x, l.y, W, H);
      const gr = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, r);
      const [R, G, B] = hexToRgb(l.c);
      gr.addColorStop(0, `rgba(${R},${G},${B},1)`); gr.addColorStop(Math.min(1, Math.max(0.01, g.spread / 100)), `rgba(${R},${G},${B},0)`);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    }
  } else {
    const st = sortedStops(g.stops);
    const cx = (g.cx / 100) * W; const cy = (g.cy / 100) * H;
    let gr;
    if (g.type === 'radial') gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, farCorner(cx, cy, W, H));
    else if (g.type === 'conic') gr = ctx.createConicGradient(((g.angle - 90) * Math.PI) / 180, cx, cy);
    else { const p = linearPoints(g.angle, W, H); gr = ctx.createLinearGradient(p.x0, p.y0, p.x1, p.y1); }
    for (const x of st) gr.addColorStop(x.pos / 100, x.color);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
  if (g.noise > 0 && ctx.getImageData) {
    const img = ctx.getImageData(0, 0, W, H); const dd = img.data; const amp = g.noise * 0.9;
    let seed = 987654321;
    for (let i = 0; i < dd.length; i += 4) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; const n = ((seed >>> 8) / 16777216 - 0.5) * amp; dd[i] += n; dd[i + 1] += n; dd[i + 2] += n; }
    ctx.putImageData(img, 0, 0);
  }
}

/** SVG markup (vector) for everything except conic gradients (not expressible in SVG): returns null for those. */
export function toSvg(g, W, H) {
  const head = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
  const noise = g.noise > 0 ? `<filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope="${f(g.noise / 220)}"/></feComponentTransfer></filter>` : '';
  const grain = g.noise > 0 ? `<rect width="${W}" height="${H}" filter="url(#n)"/>` : '';
  if (g.mode === 'pattern') {
    const s = Math.max(2, Number(g.psize) || 24); const a = g.c1; const b = g.c2; let pat;
    if (g.pattern === 'stripes') { const p = linearPoints(g.angle, W, H); const rot = (Math.atan2(p.y1 - p.y0, p.x1 - p.x0) * 180) / Math.PI; pat = `<pattern id="p" width="${s}" height="${s}" patternUnits="userSpaceOnUse" patternTransform="translate(${f(p.x0)} ${f(p.y0)}) rotate(${f(rot)})"><rect width="${s / 2}" height="${s}" fill="${a}"/></pattern>`; }
    else if (g.pattern === 'dots') pat = `<pattern id="p" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><circle cx="${s / 2}" cy="${s / 2}" r="${f(s * 0.22 + 0.3)}" fill="${a}"/></pattern>`;
    else if (g.pattern === 'grid') pat = `<pattern id="p" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><rect width="${s}" height="2" fill="${a}"/><rect width="2" height="${s}" fill="${a}"/></pattern>`;
    else pat = `<pattern id="p" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><rect x="${s / 2}" width="${s / 2}" height="${s / 2}" fill="${a}"/><rect y="${s / 2}" width="${s / 2}" height="${s / 2}" fill="${a}"/></pattern>`;
    return `${head}<defs>${pat}${noise}</defs><rect width="${W}" height="${H}" fill="${b}"/><rect width="${W}" height="${H}" fill="url(#p)"/>${grain}</svg>`;
  }
  if (g.mode === 'mesh') {
    const cols = sortedStops(g.stops).map((x) => x.color);
    const layers = cols.slice(1, 6).map((c, i) => ({ c, x: (MESH_SPOTS[i][0] / 100) * W, y: (MESH_SPOTS[i][1] / 100) * H })).reverse();
    const defs = layers.map((l, i) => `<radialGradient id="m${i}" gradientUnits="userSpaceOnUse" cx="${f(l.x)}" cy="${f(l.y)}" r="${f(farCorner(l.x, l.y, W, H))}"><stop offset="0" stop-color="${l.c}"/><stop offset="${f(Math.min(1, Math.max(0.01, g.spread / 100)))}" stop-color="${l.c}" stop-opacity="0"/></radialGradient>`).join('');
    return `${head}<defs>${defs}${noise}</defs><rect width="${W}" height="${H}" fill="${cols[0]}"/>${layers.map((_, i) => `<rect width="${W}" height="${H}" fill="url(#m${i})"/>`).join('')}${grain}</svg>`;
  }
  if (g.type === 'conic') return null;
  const stops = sortedStops(g.stops).map((x) => `<stop offset="${f(x.pos / 100)}" stop-color="${x.color}"/>`).join('');
  let def;
  if (g.type === 'radial') { const cx = (g.cx / 100) * W; const cy = (g.cy / 100) * H; def = `<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="${f(cx)}" cy="${f(cy)}" r="${f(farCorner(cx, cy, W, H))}">${stops}</radialGradient>`; }
  else { const p = linearPoints(g.angle, W, H); def = `<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="${f(p.x0)}" y1="${f(p.y0)}" x2="${f(p.x1)}" y2="${f(p.y1)}">${stops}</linearGradient>`; }
  return `${head}<defs>${def}${noise}</defs><rect width="${W}" height="${H}" fill="url(#g)"/>${grain}</svg>`;
}

export const PRESETS = [
  { name: 'Dusk', type: 'linear', angle: 135, stops: [{ color: '#1f3a5f', pos: 0 }, { color: '#7d5a8c', pos: 55 }, { color: '#e8a87c', pos: 100 }] },
  { name: 'Sea glass', type: 'linear', angle: 160, stops: [{ color: '#0f4c5c', pos: 0 }, { color: '#5fb49c', pos: 60 }, { color: '#e3f2c1', pos: 100 }] },
  { name: 'Ember', type: 'linear', angle: 45, stops: [{ color: '#3d0c11', pos: 0 }, { color: '#d7263d', pos: 50 }, { color: '#f9a03f', pos: 100 }] },
  { name: 'Paper', type: 'linear', angle: 180, stops: [{ color: '#fbfaf6', pos: 0 }, { color: '#e9e4d8', pos: 100 }] },
  { name: 'Graphite', type: 'linear', angle: 120, stops: [{ color: '#16181d', pos: 0 }, { color: '#3a3f4b', pos: 100 }] },
  { name: 'Spotlight', type: 'radial', angle: 0, cx: 30, cy: 25, stops: [{ color: '#fff3d6', pos: 0 }, { color: '#f0a15e', pos: 45 }, { color: '#3b2a4a', pos: 100 }] },
  { name: 'Moss', type: 'radial', angle: 0, cx: 50, cy: 100, stops: [{ color: '#d8e2a8', pos: 0 }, { color: '#5a7d4f', pos: 60 }, { color: '#1e3329', pos: 100 }] },
  { name: 'Wheel', type: 'conic', angle: 0, cx: 50, cy: 50, stops: [{ color: '#e5484d', pos: 0 }, { color: '#f5a524', pos: 25 }, { color: '#30a46c', pos: 50 }, { color: '#3e63dd', pos: 75 }, { color: '#e5484d', pos: 100 }] },
  { name: 'Aurora', mode: 'mesh', spread: 62, stops: [{ color: '#101a33', pos: 0 }, { color: '#2e8b7a', pos: 25 }, { color: '#7a4fc2', pos: 50 }, { color: '#e36f8a', pos: 75 }, { color: '#27408b', pos: 100 }] },
  { name: 'Peach', mode: 'mesh', spread: 70, stops: [{ color: '#fff4e6', pos: 0 }, { color: '#ffb199', pos: 25 }, { color: '#ffd39a', pos: 50 }, { color: '#f7a1c4', pos: 75 }, { color: '#c9e4de', pos: 100 }] },
];
