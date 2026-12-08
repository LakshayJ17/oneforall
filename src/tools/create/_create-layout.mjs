// Pure print-layout maths (mm) for business-card sheets and label sheets, plus a vCard builder.

export const CARD_SIZES = {
  us: { label: 'US / Canada — 3.5 × 2 in', w: 88.9, h: 50.8 },
  eu: { label: 'Europe — 85 × 55 mm', w: 85, h: 55 },
  in: { label: 'India / ISO — 90 × 55 mm', w: 90, h: 55 },
  jp: { label: 'Japan — 91 × 55 mm', w: 91, h: 55 },
};

/** Cards butted together in a centred grid, with crop marks outside the block. */
export function sheetLayout({ pageW, pageH, cardW, cardH, cols = 2, rows = 5, markLen = 5, markGap = 1.5, markWidth = 0.1 }) {
  while (rows > 1 && rows * cardH > pageH - 4) rows--;
  while (cols > 1 && cols * cardW > pageW - 4) cols--;
  const x0 = (pageW - cols * cardW) / 2; const y0 = (pageH - rows * cardH) / 2;
  const slots = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) slots.push({ col: c, row: r, x: x0 + c * cardW, y: y0 + r * cardH });
  const marks = [];
  const lenX = Math.min(markLen, x0 - markGap - 1); const lenY = Math.min(markLen, y0 - markGap - 1);
  if (lenY > 0.5) for (let c = 0; c <= cols; c++) { const x = x0 + c * cardW - markWidth / 2; marks.push({ x, y: y0 - markGap - lenY, w: markWidth, h: lenY }, { x, y: y0 + rows * cardH + markGap, w: markWidth, h: lenY }); }
  if (lenX > 0.5) for (let r = 0; r <= rows; r++) { const y = y0 + r * cardH - markWidth / 2; marks.push({ x: x0 - markGap - lenX, y, w: lenX, h: markWidth }, { x: x0 + cols * cardW + markGap, y, w: lenX, h: markWidth }); }
  return { x0, y0, cols, rows, slots, marks };
}

const IN = 25.4;
/** Label sheets. All values in mm: page size, label size, top/left margin to the first label, pitch (label + gap). */
export const LABEL_SHEETS = {
  'avery-5160': { label: 'Avery 5160 / 8160 — 30 per sheet (2⅝ × 1 in)', pageW: 8.5 * IN, pageH: 11 * IN, w: 2.625 * IN, h: 1 * IN, cols: 3, rows: 10, left: 0.1875 * IN, top: 0.5 * IN, pitchX: 2.75 * IN, pitchY: 1 * IN },
  'avery-5161': { label: 'Avery 5161 / 8161 — 20 per sheet (4 × 1 in)', pageW: 8.5 * IN, pageH: 11 * IN, w: 4 * IN, h: 1 * IN, cols: 2, rows: 10, left: 0.15625 * IN, top: 0.5 * IN, pitchX: 4.1875 * IN, pitchY: 1 * IN },
  'avery-5162': { label: 'Avery 5162 / 8162 — 14 per sheet (4 × 1⅓ in)', pageW: 8.5 * IN, pageH: 11 * IN, w: 4 * IN, h: (4 / 3) * IN, cols: 2, rows: 7, left: 0.15625 * IN, top: (5 / 6) * IN, pitchX: 4.1875 * IN, pitchY: (4 / 3) * IN },
  'avery-5163': { label: 'Avery 5163 / 8163 — 10 per sheet (4 × 2 in)', pageW: 8.5 * IN, pageH: 11 * IN, w: 4 * IN, h: 2 * IN, cols: 2, rows: 5, left: 0.15625 * IN, top: 0.5 * IN, pitchX: 4.1875 * IN, pitchY: 2 * IN },
  'avery-5164': { label: 'Avery 5164 / 8164 — 6 per sheet (4 × 3⅓ in)', pageW: 8.5 * IN, pageH: 11 * IN, w: 4 * IN, h: (10 / 3) * IN, cols: 2, rows: 3, left: 0.15625 * IN, top: 0.5 * IN, pitchX: 4.1875 * IN, pitchY: (10 / 3) * IN },
  'avery-5167': { label: 'Avery 5167 / 8167 — 80 per sheet (1¾ × ½ in)', pageW: 8.5 * IN, pageH: 11 * IN, w: 1.75 * IN, h: 0.5 * IN, cols: 4, rows: 20, left: 0.28125 * IN, top: 0.5 * IN, pitchX: 2.0625 * IN, pitchY: 0.5 * IN },
  'avery-l7160': { label: 'Avery L7160 / J8160 — 21 per sheet (63.5 × 38.1 mm)', pageW: 210, pageH: 297, w: 63.5, h: 38.1, cols: 3, rows: 7, left: 7.21, top: 15.15, pitchX: 66.04, pitchY: 38.1 },
  'avery-l7159': { label: 'Avery L7159 / J8159 — 24 per sheet (63.5 × 33.9 mm)', pageW: 210, pageH: 297, w: 63.5, h: 33.9, cols: 3, rows: 8, left: 7.21, top: 12.9, pitchX: 66.04, pitchY: 33.9 },
  'avery-l7161': { label: 'Avery L7161 / J8161 — 18 per sheet (63.5 × 46.6 mm)', pageW: 210, pageH: 297, w: 63.5, h: 46.6, cols: 3, rows: 6, left: 7.21, top: 8.7, pitchX: 66.04, pitchY: 46.6 },
  'avery-l7162': { label: 'Avery L7162 / J8162 — 16 per sheet (99.1 × 33.9 mm)', pageW: 210, pageH: 297, w: 99.1, h: 33.9, cols: 2, rows: 8, left: 4.63, top: 12.9, pitchX: 101.64, pitchY: 33.9 },
  'avery-l7163': { label: 'Avery L7163 / J8163 — 14 per sheet (99.1 × 38.1 mm)', pageW: 210, pageH: 297, w: 99.1, h: 38.1, cols: 2, rows: 7, left: 4.63, top: 15.15, pitchX: 101.64, pitchY: 38.1 },
  'avery-l7165': { label: 'Avery L7165 / J8165 — 8 per sheet (99.1 × 67.7 mm)', pageW: 210, pageH: 297, w: 99.1, h: 67.7, cols: 2, rows: 4, left: 4.63, top: 13.1, pitchX: 101.64, pitchY: 67.7 },
  'avery-l7651': { label: 'Avery L7651 / J8651 — 65 per sheet (38.1 × 21.2 mm)', pageW: 210, pageH: 297, w: 38.1, h: 21.2, cols: 5, rows: 13, left: 4.67, top: 10.7, pitchX: 40.64, pitchY: 21.2 },
};

/** Label rectangles for one sheet, row by row. spec may be a preset or custom {pageW,pageH,w,h,cols,rows,left,top,gapX,gapY}. */
export function labelPositions(spec) {
  const px = spec.pitchX ?? spec.w + (spec.gapX || 0); const py = spec.pitchY ?? spec.h + (spec.gapY || 0);
  const out = [];
  for (let r = 0; r < spec.rows; r++) for (let c = 0; c < spec.cols; c++) out.push({ col: c, row: r, x: spec.left + c * px, y: spec.top + r * py, w: spec.w, h: spec.h });
  return out;
}
/** Does the grid fit on the page? Returns '' or a message. */
export function labelFit(spec) {
  const p = labelPositions(spec); if (!p.length) return 'Add at least one row and one column.';
  const last = p.at(-1);
  if (last.x + last.w > spec.pageW + 0.05) return `The labels are ${(last.x + last.w - spec.pageW).toFixed(1)} mm wider than the page.`;
  if (last.y + last.h > spec.pageH + 0.05) return `The labels are ${(last.y + last.h - spec.pageH).toFixed(1)} mm taller than the page.`;
  return '';
}

const vEsc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
export function vcard(s) {
  const parts = String(s.name || '').trim().split(/\s+/);
  const last = parts.length > 1 ? parts.pop() : ''; const first = parts.join(' ');
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N:${vEsc(last)};${vEsc(first)};;;`, `FN:${vEsc(s.name || s.company || '')}`];
  if (s.company) lines.push(`ORG:${vEsc(s.company)}`);
  if (s.title) lines.push(`TITLE:${vEsc(s.title)}`);
  if (s.phone) lines.push(`TEL;TYPE=WORK,VOICE:${String(s.phone).replace(/[^\d+]/g, '')}`);
  if (s.email) lines.push(`EMAIL;TYPE=INTERNET:${vEsc(s.email)}`);
  if (s.website) lines.push(`URL:${/^[a-z]+:/i.test(s.website) ? s.website : `https://${s.website}`}`);
  if (s.address) lines.push(`ADR;TYPE=WORK:;;${vEsc(String(s.address).replace(/\n/g, ', '))};;;;`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}
