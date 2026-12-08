import JsBarcode from 'jsbarcode';
import { h, select, field, input, checkbox, numberInput, colorInput, segmented, button, download, zipFiles, canvasToBlob } from '../../ui.js';
import { head, textarea, kids, debounce } from './_dev-common.js';

export const FORMATS = [
  ['CODE128', 'Code 128 (auto)', 'Any ASCII text'], ['CODE128A', 'Code 128 A', 'Uppercase, digits, control chars'], ['CODE128B', 'Code 128 B', 'Upper/lowercase, digits, symbols'], ['CODE128C', 'Code 128 C', 'Even number of digits'],
  ['EAN13', 'EAN-13', '12 digits (check digit added) or 13'], ['EAN8', 'EAN-8', '7 digits (check digit added) or 8'], ['EAN5', 'EAN-5 (add-on)', '5 digits'], ['EAN2', 'EAN-2 (add-on)', '2 digits'],
  ['UPC', 'UPC-A', '11 digits (check digit added) or 12'], ['UPCE', 'UPC-E', '6 or 8 digits'], ['CODE39', 'Code 39', 'A-Z, 0-9, space, - . $ / + %'],
  ['ITF', 'ITF (Interleaved 2 of 5)', 'Even number of digits'], ['ITF14', 'ITF-14', '13 digits (check digit added) or 14'],
  ['MSI', 'MSI', 'Digits'], ['MSI10', 'MSI Mod 10', 'Digits'], ['MSI11', 'MSI Mod 11', 'Digits'], ['MSI1010', 'MSI Mod 1010', 'Digits'], ['MSI1110', 'MSI Mod 1110', 'Digits'],
  ['pharmacode', 'Pharmacode', 'Number 3-131070'], ['codabar', 'Codabar', 'Digits and - $ : / . + (A-D start/stop optional)'],
];
const SAMPLES = { CODE128: 'OneForAll-2026', CODE128A: 'ONEFORALL', CODE128B: 'OneForAll', CODE128C: '12345678', EAN13: '590123412345', EAN8: '9638507', EAN5: '54495', EAN2: '53', UPC: '03600029145', UPCE: '01245714', CODE39: 'CODE-39 TEST', ITF: '123456', ITF14: '1234567890123', MSI: '1234', MSI10: '1234', MSI11: '1234', MSI1010: '1234', MSI1110: '1234', pharmacode: '1234', codabar: 'A1234B' };

/** GS1 mod-10 check digit for EAN/UPC/ITF-14 payloads (without check digit). */
export function gs1Check(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    const d = +digits[digits.length - 1 - i];
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10;
}

/** Explain checksum handling for GS1 formats, or report a wrong check digit. Returns {msg, ok}. */
export function checksumInfo(format, v) {
  const L = { EAN13: 13, EAN8: 8, UPC: 12, ITF14: 14 }[format];
  if (!L || !/^\d+$/.test(v)) return null;
  if (v.length === L - 1) return { ok: true, msg: `Check digit ${gs1Check(v)} will be added → ${v}${gs1Check(v)}` };
  if (v.length === L) {
    const want = gs1Check(v.slice(0, -1));
    return +v.at(-1) === want ? { ok: true, msg: 'Check digit is correct.' } : { ok: false, msg: `Wrong check digit: the last digit should be ${want} (→ ${v.slice(0, -1)}${want}).` };
  }
  return { ok: false, msg: `${format === 'UPC' ? 'UPC-A' : format} needs ${L - 1} or ${L} digits; you entered ${v.length}.` };
}

function opts(st) {
  return {
    format: st.format, width: st.width, height: st.height, margin: st.margin, displayValue: st.text, fontSize: st.fontSize,
    lineColor: st.fg, background: st.bgTransparent ? 'rgba(0,0,0,0)' : st.bg, textMargin: 2, font: 'monospace', flat: false,
  };
}

/** Render into an element; returns true if valid. */
export function renderBarcode(el, value, st) {
  let valid = true;
  try {
    JsBarcode(el, value, { ...opts(st), valid: (ok) => { valid = ok; } });
  } catch {
    valid = false;
  }
  return valid;
}

export async function makePng(value, st, scale = 2) {
  const c = document.createElement('canvas');
  if (!renderBarcode(c, value, { ...st, width: st.width * scale, height: st.height * scale, margin: st.margin * scale, fontSize: st.fontSize * scale })) throw new Error(`"${value}" is not valid for ${st.format}.`);
  return canvasToBlob(c, 'image/png');
}
export function makeSvg(value, st) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  if (!renderBarcode(svg, value, st)) throw new Error(`"${value}" is not valid for ${st.format}.`);
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  return new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(svg)}`], { type: 'image/svg+xml' });
}

export async function mount(root) {
  const st = { mode: 'single', format: 'CODE128', value: SAMPLES.CODE128, width: 2, height: 100, margin: 10, text: true, fontSize: 18, fg: '#000000', bg: '#ffffff', bgTransparent: false, bulkFmt: 'png' };
  const valIn = input({ value: st.value, style: { fontFamily: 'var(--mono)', fontSize: '16px' }, 'aria-label': 'Barcode value' });
  const preview = h('div', { class: 'dv-bc-preview' });
  const msg = h('div', {});
  const hint = h('div', { class: 'dv-muted' });
  const bulkTa = textarea({ class: 'textarea', style: { minHeight: '180px' }, placeholder: 'One value per line', 'aria-label': 'Values, one per line' });
  const single = h('div', { class: 'stack' });
  const bulk = h('div', { class: 'stack', hidden: true });
  const bulkMsg = h('div', {});

  function render() {
    st.value = valIn.value;
    hint.textContent = `Accepts: ${FORMATS.find((f) => f[0] === st.format)[2]}`;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    if (!st.value) { preview.replaceChildren(); msg.replaceChildren(); return; }
    const ok = renderBarcode(svg, st.value, st);
    const cs = checksumInfo(st.format, st.value.trim());
    if (ok) {
      preview.replaceChildren(svg);
      msg.replaceChildren(...kids(h('div', { class: 'dv-ok' }, '✓ Valid barcode'), cs && h('div', { class: cs.ok ? 'dv-muted' : 'dv-err' }, cs.msg)));
    } else {
      preview.replaceChildren(h('div', { class: 'dv-muted' }, 'No preview'));
      msg.replaceChildren(h('div', { class: 'dv-err' }, `✗ ${cs && !cs.ok ? cs.msg : `"${st.value}" can't be encoded as ${FORMATS.find((f) => f[0] === st.format)[1]}.`}`));
    }
  }
  valIn.addEventListener('input', debounce(render, 100));

  const safe = (s) => s.replace(/[^\w.-]+/g, '_').slice(0, 60) || 'barcode';
  async function dl(kind) {
    try {
      const b = kind === 'png' ? await makePng(st.value, st) : makeSvg(st.value, st);
      download(b, `${safe(st.value)}.${kind}`);
    } catch (e) { msg.replaceChildren(h('div', { class: 'dv-err' }, `✗ ${e.message}`)); }
  }

  async function bulkGen() {
    const lines = bulkTa.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (!lines.length) { bulkMsg.replaceChildren(h('div', { class: 'dv-err' }, 'Enter at least one value.')); return; }
    if (lines.length > 2000) { bulkMsg.replaceChildren(h('div', { class: 'dv-err' }, 'Up to 2,000 barcodes at a time.')); return; }
    const files = []; const bad = [];
    for (const v of lines) {
      try { files.push({ name: `${safe(v)}.${st.bulkFmt}`, blob: st.bulkFmt === 'png' ? await makePng(v, st) : makeSvg(v, st) }); } catch { bad.push(v); }
    }
    if (files.length) download(await zipFiles(files), `barcodes-${st.format}.zip`);
    bulkMsg.replaceChildren(...kids(h('div', { class: 'dv-ok' }, `✓ ${files.length} barcode${files.length === 1 ? '' : 's'} created`), bad.length && h('div', { class: 'dv-err' }, `Skipped ${bad.length} invalid: ${bad.slice(0, 10).join(', ')}${bad.length > 10 ? '...' : ''}`)));
  }

  const fmtSel = select(FORMATS.map(([v, l]) => [v, l]), st.format, (v) => {
    const wasSample = Object.values(SAMPLES).includes(valIn.value);
    st.format = v;
    if (wasSample || !valIn.value) valIn.value = SAMPLES[v];
    render();
  });

  single.append(field('Value', valIn), hint, msg, preview,
    h('div', { class: 'dv-opts' }, button('Download PNG', () => dl('png'), { iconName: 'Download' }), button('Download SVG', () => dl('svg'), { variant: 'secondary', iconName: 'Download' })));
  bulk.append(bulkTa, h('div', { class: 'dv-opts' }, field('File type', select([['png', 'PNG'], ['svg', 'SVG']], st.bulkFmt, (v) => { st.bulkFmt = v; })), button('Generate ZIP', bulkGen, { iconName: 'FileArchive' })), bulkMsg);

  const re = () => render();
  root.append(h('div', { class: 'dv-split' },
    h('div', { class: 'dv-card' },
      h('div', { class: 'dv-opts' }, field('Format', fmtSel), segmented([['single', 'Single'], ['bulk', 'Bulk']], st.mode, (m) => { st.mode = m; single.hidden = m !== 'single'; bulk.hidden = m !== 'bulk'; })),
      single, bulk),
    h('div', { class: 'dv-card' },
      head('Appearance'),
      h('div', { class: 'grid2' },
        field('Bar width (px)', numberInput(st.width, { min: 1, max: 6, onChange: (v) => { if (v >= 1) { st.width = v; re(); } } })),
        field('Height (px)', numberInput(st.height, { min: 20, max: 400, onChange: (v) => { if (v >= 10) { st.height = v; re(); } } })),
        field('Margin (px)', numberInput(st.margin, { min: 0, max: 100, onChange: (v) => { if (v >= 0) { st.margin = v; re(); } } })),
        field('Font size', numberInput(st.fontSize, { min: 8, max: 48, onChange: (v) => { if (v >= 6) { st.fontSize = v; re(); } } })),
        field('Bars', colorInput(st.fg, (v) => { st.fg = v; re(); })),
        field('Background', colorInput(st.bg, (v) => { st.bg = v; re(); }))),
      checkbox('Show text under the barcode', st.text, (v) => { st.text = v; re(); }),
      checkbox('Transparent background', st.bgTransparent, (v) => { st.bgTransparent = v; re(); }))));
  render();
}
