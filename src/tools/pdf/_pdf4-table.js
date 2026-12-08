// Table reconstruction from pdf.js text positions (used by PDF → Excel).

/**
 * Text segments of one page: runs of text on the same line separated by small gaps.
 * Returns { lines: [{ y, size, segs: [{ x0, x1, text, size }] }], width, height }.
 */
export async function pageSegments(page, Util) {
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const items = [];
  for (const it of tc.items) {
    if (!('str' in it) || !it.str || !it.str.trim()) continue;
    const t = Util.transform(vp.transform, it.transform);
    if (Math.abs(t[1]) > 1e-3 * Math.abs(t[0] || 1) || Math.abs(t[2]) > 1e-3 * Math.abs(t[3] || 1)) continue; // rotated text isn't tabular
    const size = Math.hypot(t[2], t[3]) || Math.abs(it.height) || 10;
    const scaleX = Math.hypot(t[0], t[1]) / (Math.hypot(it.transform[0], it.transform[1]) || 1);
    const width = Math.max(0, it.width * scaleX);
    const x0 = t[4];
    // Some generators put whole rows in one string, padding columns with runs of spaces: split them.
    const str = it.str;
    if (/\S\s{2,}\S/.test(str) && str.length > 0) {
      const cw = width / str.length;
      const re = /\S+(?:\s\S+)*/g;
      let m;
      while ((m = re.exec(str))) items.push({ x0: x0 + m.index * cw, x1: x0 + (m.index + m[0].length) * cw, y: t[5], size, text: m[0] });
    } else {
      const lead = str.length - str.trimStart().length;
      const cw = str.length ? width / str.length : 0;
      items.push({ x0: x0 + lead * cw, x1: x0 + width - (str.length - str.trimEnd().length) * cw, y: t[5], size, text: str.trim() });
    }
  }
  items.sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const lines = [];
  for (const it of items) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(it.y - last.y) <= Math.max(1.5, 0.5 * Math.min(it.size, last.size))) last.items.push(it);
    else lines.push({ y: it.y, size: it.size, items: [it] });
  }
  for (const ln of lines) {
    ln.items.sort((a, b) => a.x0 - b.x0);
    ln.segs = [];
    for (const it of ln.items) {
      const prev = ln.segs[ln.segs.length - 1];
      const gap = prev ? it.x0 - prev.x1 : Infinity;
      if (prev && gap < 0.6 * Math.min(it.size, prev.size)) {
        prev.text += gap > 0.12 * it.size ? ` ${it.text}` : it.text;
        prev.x1 = Math.max(prev.x1, it.x1);
      } else ln.segs.push({ x0: it.x0, x1: it.x1, text: it.text, size: it.size });
    }
    delete ln.items;
  }
  return { lines, width: vp.width, height: vp.height };
}

/**
 * Column bands from the lines that look tabular (2+ segments). A gap is a vertical strip that
 * (almost) no table row covers; a few spanning cells (merged headers) are tolerated.
 */
export function columnBands(lines, pageWidth) {
  const table = lines.filter((l) => l.segs.length >= 2);
  const src = table.length ? table : lines;
  if (!src.length) return [];
  const W = Math.ceil(Math.max(pageWidth, ...src.flatMap((l) => l.segs.map((s) => s.x1)))) + 2;
  const cov = new Uint16Array(W + 1);
  for (const l of src) for (const s of l.segs) for (let x = Math.max(0, Math.floor(s.x0)); x <= Math.min(W, Math.ceil(s.x1)); x++) cov[x]++;
  const thr = Math.floor(src.length * 0.12);
  const minGap = 3;
  const bands = [];
  let start = -1;
  let x = 0;
  while (x <= W) {
    if (cov[x] > thr) { if (start < 0) start = x; x++; continue; }
    // run of (almost) uncovered columns
    let e = x;
    while (e <= W && cov[e] <= thr) e++;
    if (start >= 0 && (e - x >= minGap || e > W)) { bands.push([start, x]); start = -1; }
    x = e;
  }
  if (start >= 0) bands.push([start, W]);
  return bands;
}

/** Assign each line's segments to bands → array of row arrays (strings). */
export function toRows(lines, bands, { tablesOnly = false } = {}) {
  const rows = [];
  if (!bands.length) bands = [[0, Infinity]];
  for (const l of lines) {
    if (tablesOnly && l.segs.length < 2) continue;
    const row = new Array(bands.length).fill('');
    for (const s of l.segs) {
      // Anchor at the segment's left edge (merged/spanning cells start in their first column);
      // if the left edge falls in a gap, use the band with the largest overlap.
      let bi = bands.findIndex(([a, b]) => s.x0 + 0.5 >= a && s.x0 + 0.5 <= b);
      if (bi < 0) {
        let best = -1, bestOv = 0;
        bands.forEach(([a, b], i) => { const ov = Math.min(b, s.x1) - Math.max(a, s.x0); if (ov > bestOv) { bestOv = ov; best = i; } });
        bi = best >= 0 ? best : bands.findIndex(([a]) => a > s.x0) - 1;
        if (bi < 0) bi = s.x0 < bands[0][0] ? 0 : bands.length - 1;
      }
      row[bi] = row[bi] ? `${row[bi]} ${s.text}` : s.text;
    }
    rows.push(row);
  }
  // Drop columns that ended up empty.
  const used = bands.map((_, i) => rows.some((r) => r[i] !== ''));
  return rows.map((r) => r.filter((_, i) => used[i]));
}

/**
 * Parse a cell as a number. Returns { v, z } (value + Excel number format) or null to keep as text.
 * Handles 1,234.56 · 1.234,56 · (1,234) · -12 · 12% · $1,200 · 1 234,5 (space thousands) · 1.2e5.
 */
export function parseNumber(raw) {
  let s = String(raw).trim().replace(/ | /g, ' ');
  if (!s || s.length > 30) return null;
  let neg = false, pct = false, cur = '';
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1).trim(); }
  const curRe = /^([$€£¥₹]|USD|EUR|GBP|INR|Rs\.?)\s?|\s?([$€£¥₹]|USD|EUR|GBP|INR)$/;
  const cm = s.match(curRe);
  if (cm) { cur = (cm[1] || cm[2]).trim(); s = s.replace(curRe, '').trim(); }
  if (/^[-+−–]/.test(s)) { if (/^[-−–]/.test(s)) neg = !neg; s = s.slice(1).trim(); }
  if (!cur) { const cm2 = s.match(curRe); if (cm2) { cur = (cm2[1] || cm2[2]).trim(); s = s.replace(curRe, '').trim(); } }
  if (s.endsWith('%')) { pct = true; s = s.slice(0, -1).trim(); }
  if (/-$/.test(s)) { neg = !neg; s = s.slice(0, -1); }
  let v, decimals = 0, grouped = false;
  if (/^\d+$/.test(s)) {
    if (s.length > 1 && s[0] === '0') return null; // leading zeros: IDs, ZIP codes
    if (s.length > 15) return null;
    v = +s;
  } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) { grouped = true; decimals = (s.split('.')[1] || '').length; v = +s.replace(/,/g, ''); } else if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) && (s.includes(',') || s.split('.').length > 2)) { grouped = true; decimals = (s.split(',')[1] || '').length; v = +s.replace(/\./g, '').replace(',', '.'); } else if (/^\d{1,3}( \d{3})+([.,]\d+)?$/.test(s)) { grouped = true; decimals = (s.split(/[.,]/)[1] || '').length; v = +s.replace(/ /g, '').replace(',', '.'); } else if (/^\d*\.\d+$/.test(s)) { decimals = s.split('.')[1].length; v = +s; } else if (/^\d+,\d{1,2}$/.test(s)) { decimals = s.split(',')[1].length; v = +s.replace(',', '.'); } else if (/^\d+(\.\d+)?[eE][-+]?\d+$/.test(s)) { v = +s; } else return null;
  if (!Number.isFinite(v)) return null;
  if (neg) v = -v;
  const dec = decimals ? `.${'0'.repeat(Math.min(decimals, 10))}` : '';
  let z = grouped ? `#,##0${dec}` : decimals ? `0${dec}` : 'General';
  if (pct) { v /= 100; z = `0${dec}%`; }
  else if (cur) z = `"${cur.replace(/"/g, '')}"#,##0${dec || '.00'}`;
  return { v, z };
}
