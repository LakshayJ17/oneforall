// Pure SVG chart renderer (no DOM) - bar, stacked bar, horizontal bar, line, area, pie, donut, scatter.
// renderChart(data, opts) → SVG string. data = { labels: string[], series: [{ name, values: (number|null)[] }] }
// For scatter: data.x = number[] (taken from the first column) and series hold y values.

export const PALETTES = {
  classic: ['#3b6fb6', '#e07b39', '#4c9f70', '#c94f4f', '#8364b8', '#b8952f', '#3aa6b9', '#8a8f98'],
  ink: ['#1f3a5f', '#4f7cac', '#9db8d6', '#c0792a', '#e3b262', '#6b7280', '#2f6f5e', '#a3c4b5'],
  warm: ['#b5442e', '#e08e45', '#f2c14e', '#7a9e7e', '#44633f', '#5a4a42', '#c97b63', '#8d6a9f'],
  mono: ['#111827', '#374151', '#6b7280', '#9ca3af', '#4b5563', '#1f2937', '#d1d5db', '#030712'],
  vivid: ['#2563eb', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'],
};

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tw = (s, size) => { let w = 0; for (const ch of String(s)) w += /[iljtf.,:;'|!]/.test(ch) ? 0.3 : /[mwMW@]/.test(ch) ? 0.85 : /[A-Z0-9]/.test(ch) ? 0.63 : ch.codePointAt(0) > 0x2e80 ? 1 : 0.54; return w * size; };
const f2 = (n) => Math.round(n * 100) / 100;

/** "Nice" axis scale covering [min, max] with about `count` ticks. */
export function niceScale(min, max, count = 6) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) { min = 0; max = 1; }
  if (min === max) { if (min === 0) max = 1; else if (min > 0) min = 0; else max = 0; }
  const span = max - min;
  const raw = span / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step + 1e-9) * step;
  const hi = Math.ceil(max / step - 1e-9) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step * 1e-6; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : +v.toPrecision(12));
  return { min: lo, max: hi, step, ticks };
}

/** Number formatting. fmt: 'auto' | 'plain' | 'compact' | 'percent'; decimals: number|'auto'; prefix/suffix strings. */
export function formatNumber(v, { fmt = 'auto', decimals = 'auto', prefix = '', suffix = '', locale = 'en-US' } = {}) {
  if (v == null || !Number.isFinite(v)) return '';
  const dec = decimals === 'auto' ? undefined : Number(decimals);
  let s;
  if (fmt === 'compact') s = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: dec ?? 1, minimumFractionDigits: dec ?? 0 }).format(v);
  else if (fmt === 'percent') s = `${new Intl.NumberFormat(locale, { maximumFractionDigits: dec ?? 1, minimumFractionDigits: dec ?? 0 }).format(v)}%`;
  else if (fmt === 'plain') s = dec === undefined ? String(+v.toPrecision(10)) : v.toFixed(dec);
  else s = new Intl.NumberFormat(locale, { maximumFractionDigits: dec ?? 2, minimumFractionDigits: dec ?? 0 }).format(v);
  return `${prefix}${s}${suffix}`;
}

/** Parse a cell into a number (handles 1,234.5, (12), 45%, $3, ₹1,00,000) or null. */
export function parseNumber(cell) {
  if (typeof cell === 'number') return Number.isFinite(cell) ? cell : null;
  let s = String(cell ?? '').trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/[\s$€£₹¥%]/g, '').replace(/,(?=\d{2,3}(\D|$))/g, '');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? (neg ? -n : n) : null;
}

/** rows (array of arrays, first row = headers, first column = labels) → chart data. */
export function tableToData(rows, { headerRow = true } = {}) {
  const clean = rows.filter((r) => r && r.some((c) => String(c ?? '').trim() !== ''));
  if (!clean.length) return { labels: [], series: [], x: [] };
  const width = Math.max(...clean.map((r) => r.length));
  if (width === 1) { // a single column of numbers
    const body = headerRow && parseNumber(clean[0][0]) === null ? clean.slice(1) : clean;
    return { labels: body.map((_, i) => String(i + 1)), x: body.map((_, i) => i + 1), series: [{ name: headerRow && body !== clean ? String(clean[0][0]) : 'Value', values: body.map((r) => parseNumber(r[0])) }] };
  }
  const head = headerRow ? clean[0] : clean[0].map((_, i) => (i === 0 ? '' : `Series ${i}`));
  const body = headerRow ? clean.slice(1) : clean;
  const series = [];
  for (let c = 1; c < width; c++) {
    const values = body.map((r) => parseNumber(r[c]));
    if (values.some((v) => v !== null)) series.push({ name: String(head[c] ?? `Series ${c}`).trim() || `Series ${c}`, values });
  }
  return { labels: body.map((r) => String(r[0] ?? '').trim()), x: body.map((r) => parseNumber(r[0])), series };
}

function legendLayout(names, colors, maxW, size) {
  const items = names.map((n, i) => ({ n, c: colors[i % colors.length], w: tw(n, size) + 26 }));
  const rows = [[]]; let x = 0;
  for (const it of items) { if (x + it.w > maxW && rows.at(-1).length) { rows.push([]); x = 0; } rows.at(-1).push(it); x += it.w; }
  return rows;
}

export function renderChart(data, o = {}) {
  const W = o.width || 960; const H = o.height || 600;
  const type = o.type || 'bar';
  const colors = (o.colors && o.colors.length ? o.colors : PALETTES[o.palette] || PALETTES.classic);
  const font = o.font || "Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif";
  const ink = o.ink || '#1c1f26'; const soft = '#5b6270'; const grid = '#e3e6ec';
  const fs = Math.max(10, Math.round(W / 74));
  const nf = (v) => formatNumber(v, o.number || {});
  const out = [];
  const T = (x, y, s, { size = fs, anchor = 'start', weight = 400, fill = soft, rot } = {}) => out.push(`<text x="${f2(x)}" y="${f2(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${rot ? ` transform="rotate(${rot} ${f2(x)} ${f2(y)})"` : ''}>${esc(s)}</text>`);
  const series = data.series || [];
  const labels = data.labels || [];
  const pieLike = type === 'pie' || type === 'donut';

  let top = 18;
  if (o.title) { T(W / 2, top + fs * 1.5, o.title, { size: Math.round(fs * 1.55), anchor: 'middle', weight: 700, fill: ink }); top += fs * 2.3; }
  if (o.subtitle) { T(W / 2, top + fs * 0.9, o.subtitle, { size: fs, anchor: 'middle' }); top += fs * 1.7; }
  top += 8;

  const legendNames = pieLike ? labels : series.map((s) => s.name);
  const showLegend = o.legend !== 'none' && (pieLike ? labels.length > 0 : series.length > 1 || o.legend === 'always');
  let bottom = H - 16;
  if (showLegend) {
    const rows = legendLayout(legendNames, colors, W - 60, fs);
    const lh = fs * 1.7;
    let y = H - 14 - (rows.length - 1) * lh;
    bottom = y - lh;
    for (const row of rows) {
      let x = (W - row.reduce((a, it) => a + it.w, 0)) / 2;
      for (const it of row) { out.push(`<rect x="${f2(x)}" y="${f2(y - fs * 0.8)}" width="${fs * 0.9}" height="${fs * 0.9}" rx="2" fill="${it.c}"/>`); T(x + fs * 1.3, y, it.n, { fill: ink }); x += it.w; }
      y += lh;
    }
  }

  if (!series.length || !series.some((s) => s.values.some((v) => v !== null))) {
    T(W / 2, H / 2, 'Add some numbers to draw a chart', { anchor: 'middle', size: fs * 1.2 });
  } else if (pieLike) {
    const vals = series[0].values.map((v) => (v !== null && v > 0 ? v : 0));
    const total = vals.reduce((a, b) => a + b, 0);
    const cx = W / 2; const cy = (top + bottom) / 2; const R = Math.max(10, Math.min(W / 2 - 110, (bottom - top) / 2 - 26));
    const r0 = type === 'donut' ? R * 0.58 : 0;
    let a = -Math.PI / 2;
    const pt = (r, ang) => `${f2(cx + r * Math.cos(ang))} ${f2(cy + r * Math.sin(ang))}`;
    vals.forEach((v, i) => {
      if (!(v > 0) || !(total > 0)) return;
      const da = (v / total) * Math.PI * 2; const b = a + da; const large = da > Math.PI ? 1 : 0; const c = colors[i % colors.length];
      if (da >= Math.PI * 2 - 1e-9) out.push(r0 ? `<path d="M${pt(R, 0)}A${R} ${R} 0 1 1 ${pt(R, Math.PI)}A${R} ${R} 0 1 1 ${pt(R, 0)}ZM${pt(r0, 0)}A${r0} ${r0} 0 1 0 ${pt(r0, Math.PI)}A${r0} ${r0} 0 1 0 ${pt(r0, 0)}Z" fill="${c}" fill-rule="evenodd"/>` : `<circle cx="${cx}" cy="${f2(cy)}" r="${f2(R)}" fill="${c}"/>`);
      else out.push(`<path d="M${pt(R, a)}A${f2(R)} ${f2(R)} 0 ${large} 1 ${pt(R, b)}L${pt(r0, b)}${r0 ? `A${f2(r0)} ${f2(r0)} 0 ${large} 0 ${pt(r0, a)}` : ''}Z" fill="${c}" stroke="#fff" stroke-width="1.5"/>`);
      if (o.values !== false && da > 0.12) {
        const mid = a + da / 2; const lr = R + 14;
        const pct = `${((v / total) * 100).toFixed(1).replace(/\.0$/, '')}%`;
        T(cx + lr * Math.cos(mid), cy + lr * Math.sin(mid) + fs * 0.35, o.pieLabel === 'value' ? nf(v) : pct, { anchor: Math.cos(mid) > 0.25 ? 'start' : Math.cos(mid) < -0.25 ? 'end' : 'middle', fill: ink, weight: 600 });
      }
      a = b;
    });
    if (type === 'donut' && o.center !== false) { T(cx, cy - 2, nf(total), { anchor: 'middle', size: fs * 1.7, weight: 700, fill: ink }); T(cx, cy + fs * 1.4, 'Total', { anchor: 'middle' }); }
  } else {
    const horizontal = type === 'hbar';
    const stacked = type === 'stacked';
    const scatter = type === 'scatter';
    const n = labels.length;
    // value range
    let vmin = Infinity; let vmax = -Infinity;
    if (stacked) {
      for (let i = 0; i < n; i++) { let pos = 0; let neg = 0; for (const s of series) { const v = s.values[i] ?? 0; if (v >= 0) pos += v; else neg += v; } vmax = Math.max(vmax, pos); vmin = Math.min(vmin, neg); }
    } else for (const s of series) for (const v of s.values) if (v !== null) { vmin = Math.min(vmin, v); vmax = Math.max(vmax, v); }
    if (type !== 'line' && !scatter) { vmin = Math.min(0, vmin); vmax = Math.max(0, vmax); }
    if (o.yMin !== undefined && o.yMin !== '' && Number.isFinite(+o.yMin)) vmin = +o.yMin;
    if (o.yMax !== undefined && o.yMax !== '' && Number.isFinite(+o.yMax)) vmax = +o.yMax;
    const ys = niceScale(vmin, vmax, horizontal ? Math.max(3, Math.round(W / 140)) : Math.max(3, Math.round((bottom - top) / 70)));
    let xs = null;
    if (scatter) { const xv = (data.x || []).filter((v) => v !== null); xs = niceScale(Math.min(...xv), Math.max(...xv), Math.max(3, Math.round(W / 140))); }

    const tickLabels = ys.ticks.map(nf);
    const catW = Math.max(...labels.map((l) => tw(l, fs)), 10);
    const left = 20 + (o.yLabel ? fs * 1.6 : 0) + (horizontal ? Math.min(catW, W * 0.3) : Math.max(...tickLabels.map((t) => tw(t, fs)))) + 10;
    const right = W - 24;
    const slotV = horizontal ? 0 : (right - left) / Math.max(1, n);
    const rotate = !horizontal && !scatter && catW > slotV - 6;
    const xAxisH = (scatter || horizontal ? fs * 1.6 : rotate ? Math.min(catW * 0.72, 120) + 10 : fs * 1.6) + (o.xLabel ? fs * 1.8 : 0);
    const y0 = top + 6; const y1 = bottom - xAxisH;
    const plotW = right - left; const plotH = y1 - y0;
    const sy = (v) => y1 - ((v - ys.min) / (ys.max - ys.min)) * plotH;
    const sxv = (v) => left + ((v - ys.min) / (ys.max - ys.min)) * plotW; // horizontal bars

    // grid + value axis
    ys.ticks.forEach((t, i) => {
      if (horizontal) { const x = sxv(t); if (o.grid !== false) out.push(`<line x1="${f2(x)}" y1="${f2(y0)}" x2="${f2(x)}" y2="${f2(y1)}" stroke="${t === 0 ? '#9aa1ad' : grid}" stroke-width="1"/>`); T(x, y1 + fs * 1.4, tickLabels[i], { anchor: 'middle' }); }
      else { const y = sy(t); if (o.grid !== false || t === 0) out.push(`<line x1="${f2(left)}" y1="${f2(y)}" x2="${f2(right)}" y2="${f2(y)}" stroke="${t === 0 ? '#9aa1ad' : grid}" stroke-width="1"/>`); T(left - 8, y + fs * 0.35, tickLabels[i], { anchor: 'end' }); }
    });
    if (o.yLabel) T(18, (y0 + y1) / 2, o.yLabel, { anchor: 'middle', rot: -90, fill: ink, weight: 600 });
    if (o.xLabel) T((left + right) / 2, bottom - 4, o.xLabel, { anchor: 'middle', fill: ink, weight: 600 });
    const valueLabel = (x, y, v, anchor = 'middle') => { if (o.values) T(x, y, nf(v), { anchor, size: fs * 0.88, fill: ink }); };

    if (scatter) {
      xs.ticks.forEach((t) => { const x = left + ((t - xs.min) / (xs.max - xs.min)) * plotW; if (o.grid !== false) out.push(`<line x1="${f2(x)}" y1="${f2(y0)}" x2="${f2(x)}" y2="${f2(y1)}" stroke="${grid}" stroke-width="1"/>`); T(x, y1 + fs * 1.4, nf(t), { anchor: 'middle' }); });
      series.forEach((s, si) => s.values.forEach((v, i) => { const xv = data.x[i]; if (v === null || xv === null) return; out.push(`<circle cx="${f2(left + ((xv - xs.min) / (xs.max - xs.min)) * plotW)}" cy="${f2(sy(v))}" r="${f2(Math.max(3, fs * 0.36))}" fill="${colors[si % colors.length]}" fill-opacity="0.85"/>`); }));
    } else if (horizontal) {
      const slot = plotH / Math.max(1, n); const groupH = slot * 0.72; const bh = groupH / series.length;
      labels.forEach((l, i) => {
        const cy = y0 + slot * i + slot / 2;
        let lab = l; while (tw(lab, fs) > W * 0.3 && lab.length > 3) lab = `${lab.replace(/\.\.\.$/, '').slice(0, -1)}...`;
        T(left - 8, cy + fs * 0.35, lab, { anchor: 'end', fill: ink });
        series.forEach((s, si) => { const v = s.values[i]; if (v === null) return; const xa = sxv(Math.max(ys.min, Math.min(0, ys.max))); const xb = sxv(v); const yb = cy - groupH / 2 + bh * si;
          out.push(`<rect x="${f2(Math.min(xa, xb))}" y="${f2(yb)}" width="${f2(Math.abs(xb - xa))}" height="${f2(Math.max(1, bh - 1))}" fill="${colors[si % colors.length]}"/>`); valueLabel(xb + (v >= 0 ? 5 : -5), yb + bh / 2 + fs * 0.3, v, v >= 0 ? 'start' : 'end'); });
      });
    } else {
      const slot = plotW / Math.max(1, n);
      const cx = (i) => left + slot * i + slot / 2;
      labels.forEach((l, i) => { if (rotate) { let lab = l; while (tw(lab, fs) > 165 && lab.length > 3) lab = `${lab.replace(/\.\.\.$/, '').slice(0, -1)}...`; T(cx(i) + fs * 0.3, y1 + fs * 1.1, lab, { anchor: 'end', rot: -40, fill: ink }); } else T(cx(i), y1 + fs * 1.4, l, { anchor: 'middle', fill: ink }); });
      const base = sy(Math.max(ys.min, Math.min(0, ys.max)));
      if (type === 'bar') {
        const groupW = slot * 0.72; const bw = groupW / series.length;
        series.forEach((s, si) => s.values.forEach((v, i) => { if (v === null) return; const y = sy(v); const x = cx(i) - groupW / 2 + bw * si;
          out.push(`<rect x="${f2(x)}" y="${f2(Math.min(y, base))}" width="${f2(Math.max(1, bw - (series.length > 1 ? 1 : 0)))}" height="${f2(Math.abs(base - y))}" fill="${colors[si % colors.length]}"/>`); valueLabel(x + bw / 2, v >= 0 ? y - 5 : y + fs, v); }));
      } else if (stacked) {
        const bw = slot * 0.62;
        for (let i = 0; i < n; i++) { let pos = 0; let neg = 0;
          series.forEach((s, si) => { const v = s.values[i]; if (v === null || v === 0) return; const a = v >= 0 ? pos : neg; const b = a + v; if (v >= 0) pos = b; else neg = b;
            out.push(`<rect x="${f2(cx(i) - bw / 2)}" y="${f2(Math.min(sy(a), sy(b)))}" width="${f2(bw)}" height="${f2(Math.abs(sy(a) - sy(b)))}" fill="${colors[si % colors.length]}"/>`); });
          if (o.values) valueLabel(cx(i), sy(pos) - 5, pos + neg);
        }
      } else { // line / area
        series.forEach((s, si) => {
          const c = colors[si % colors.length];
          const segs = []; let cur = [];
          s.values.forEach((v, i) => { if (v === null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([cx(i), sy(v), v]); });
          if (cur.length) segs.push(cur);
          for (const seg of segs) {
            const d = seg.map((p, i) => `${i ? 'L' : 'M'}${f2(p[0])} ${f2(p[1])}`).join('');
            if (type === 'area') out.push(`<path d="${d}L${f2(seg.at(-1)[0])} ${f2(base)}L${f2(seg[0][0])} ${f2(base)}Z" fill="${c}" fill-opacity="0.22"/>`);
            out.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${f2(Math.max(2, fs * 0.2))}" stroke-linejoin="round" stroke-linecap="round"/>`);
            if (o.markers !== false && n <= 60) for (const p of seg) out.push(`<circle cx="${f2(p[0])}" cy="${f2(p[1])}" r="${f2(Math.max(2.5, fs * 0.28))}" fill="#fff" stroke="${c}" stroke-width="2"/>`);
            for (const p of seg) valueLabel(p[0], p[1] - 9, p[2]);
          }
        });
      }
    }
  }
  const bg = o.background === 'transparent' ? '' : `<rect width="${W}" height="${H}" fill="${o.background || '#ffffff'}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${esc(font)}">${bg}${out.join('')}</svg>`;
}
