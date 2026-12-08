// Label & Sticker Sheet Maker: address labels, name tags, QR / barcode stickers on standard or custom sheets → exact-size PDF.
import QRCode from 'qrcode';
import { h } from '../../ui.js';
import { parseCsv, detectDelimiter } from '../docs/_docs-sheet.js';
import { PX, loadFonts, stack, ensureDocCss, collectOps, opsToPdf, previewBox, pageEl, mmToPx } from './_create-doc.js';
import { esc, draft, num, pick, toggle, section, grid, grid3, field, exportBar, editorLayout, pdfItem, debounce } from './_create-ui.js';
import { LABEL_SHEETS, labelPositions, labelFit } from './_create-layout.mjs';

const blank = () => ({
  sheet: (navigator.language || '').endsWith('US') || (navigator.language || '').endsWith('CA') ? 'avery-5160' : 'avery-l7160',
  custom: { pageW: 210, pageH: 297, w: 70, h: 37, cols: 3, rows: 8, left: 0, top: 0.5, gapX: 0, gapY: 0 },
  mode: 'same', text: 'Your Name\n12 Example Street\nCity, Postcode', data: 'name,address,city\nPriya Sharma,14 Lake View Road,Bengaluru 560001\nJosé García,Calle Mayor 8,28013 Madrid\nZoë Müller,Königstraße 5,70173 Stuttgart',
  template: '{name}\n{address}\n{city}', code: 'none', codeValue: '', align: 'left', font: 'sans', size: 11, boldFirst: true, skip: 0, copies: 1, sheets: 1, outlines: false,
});

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  document.head.append(h('style', {}, `
  .lbs .lb { position: absolute; display: flex; align-items: center; gap: 8px; padding: 6px 9px; overflow: hidden; }
  .lbs .lb.o { border: 0.5px dashed #9aa1ad; border-radius: 4px; }
  .lbs .lb .tx { flex: 1; min-width: 0; line-height: 1.28; white-space: pre-wrap; } .lbs .lb .tx b { font-weight: 700; }
  .lbs .lb.center .tx { text-align: center; } .lbs .lb.serif .tx { font-family: ${stack('source-serif-4')}; }
  .lbs .lb img { flex: none; height: 78%; max-height: 110px; width: auto; max-width: 46%; object-fit: contain; }
  .lbs .lb.bar { flex-direction: column; justify-content: center; gap: 3px; } .lbs .lb.bar img { height: 46%; width: 88%; max-width: 88%; object-fit: fill; } .lbs .lb.bar .tx { flex: none; text-align: center; width: 100%; }
  `));
}

const fill = (tpl, row) => String(tpl || '').replace(/\{([^{}]+)\}/g, (m, k) => (row[k.trim().toLowerCase()] !== undefined ? row[k.trim().toLowerCase()] : m));

export function parseRecords(text) {
  const t = String(text || '').replace(/\r\n?/g, '\n').trim();
  if (!t) return { head: [], rows: [] };
  const all = parseCsv(t, detectDelimiter(t)).filter((r) => r.some((c) => c.trim()));
  const head = all[0].map((c) => c.trim().toLowerCase());
  return { head, rows: all.slice(1).map((r) => Object.fromEntries(head.map((k, i) => [k, (r[i] || '').trim()]))) };
}

let barcodeLib;
async function codeImage(kind, value) {
  if (!value) return '';
  if (kind === 'qr') return QRCode.toDataURL(value, { errorCorrectionLevel: 'M', margin: 0, scale: 8 });
  barcodeLib ||= (await import('jsbarcode')).default;
  const c = document.createElement('canvas');
  try { barcodeLib(c, value, { format: 'CODE128', width: 4, height: 140, displayValue: false, margin: 0 }); } catch { return ''; }
  return c.toDataURL('image/png');
}

const specOf = (s) => (s.sheet === 'custom' ? { ...s.custom } : LABEL_SHEETS[s.sheet] || LABEL_SHEETS['avery-l7160']);

/** Build sheet page elements. Returns { pages, count, fitMsg }. */
export async function buildSheets(s) {
  css();
  const spec = specOf(s);
  const fitMsg = labelFit(spec);
  const pos = labelPositions(spec);
  let labels;
  if (s.mode === 'data') {
    const { rows } = parseRecords(s.data);
    labels = rows.flatMap((r) => Array.from({ length: Math.max(1, Math.min(100, Number(s.copies) || 1)) }, () => ({ text: fill(s.template, r), code: fill(s.codeValue, r) })));
  } else {
    const n = pos.length * Math.max(1, Math.min(50, Number(s.sheets) || 1)) - Math.min(pos.length - 1, Math.max(0, Number(s.skip) || 0));
    labels = Array.from({ length: n }, () => ({ text: s.text, code: s.codeValue }));
  }
  if (labels.length > 5000) throw new Error('That is more than 5,000 labels. Please split your list.');
  const skip = Math.min(pos.length - 1, Math.max(0, Number(s.skip) || 0));
  const cache = new Map();
  const pages = [];
  let page = null;
  for (const [i, lab] of labels.entries()) {
    const slot = (i + skip) % pos.length;
    if (!page || (slot === 0 && i > 0)) { page = pageEl(mmToPx(spec.pageW), mmToPx(spec.pageH), { class: 'lbs' }); pages.push(page); }
    const p = pos[slot];
    let img = '';
    if (s.code !== 'none' && lab.code) { const k = `${s.code}|${lab.code}`; if (!cache.has(k)) cache.set(k, await codeImage(s.code, lab.code)); img = cache.get(k); }
    const lines = esc(lab.text.replace(/\n{2,}/g, '\n').trim()).split('\n');
    const html = lines.map((l, j) => (j === 0 && s.boldFirst ? `<b>${l}</b>` : l)).join('\n');
    const el = h('div', { class: `lb ${s.align === 'center' ? 'center' : ''} ${s.font === 'serif' ? 'serif' : ''} ${s.code === 'barcode' && img ? 'bar' : ''} ${s.outlines ? 'o' : ''}`,
      style: { left: `${mmToPx(p.x)}px`, top: `${mmToPx(p.y)}px`, width: `${mmToPx(p.w)}px`, height: `${mmToPx(p.h)}px`, fontSize: `${(Number(s.size) || 11) / PX}px` } });
    el.innerHTML = `${img ? `<img src="${img}" alt="">` : ''}<div class="tx">${html}</div>`;
    page.append(el);
  }
  if (!pages.length) pages.push(pageEl(mmToPx(spec.pageW), mmToPx(spec.pageH), { class: 'lbs' }));
  return { pages, count: labels.length, perSheet: pos.length, fitMsg, spec };
}

/** Shrink text that does not fit its label (elements must be attached to the document). Returns how many were shrunk. */
export function fitLabels(pages) {
  let shrunk = 0;
  for (const pg of pages) for (const el of pg.querySelectorAll('.lb')) {
    let fs = parseFloat(el.style.fontSize); let changed = false;
    for (let i = 0; i < 40 && fs > 6.5 && (el.scrollHeight > el.clientHeight + 0.5 || el.scrollWidth > el.clientWidth + 0.5); i++) { fs -= 0.5; el.style.fontSize = `${fs}px`; changed = true; }
    if (changed) shrunk++;
  }
  return shrunk;
}

export async function mount(root) {
  ensureDocCss();
  const d = draft('labels', blank());
  const s = d.data;
  if (!s.custom) s.custom = blank().custom;
  const preview = previewBox({ maxHeight: 640 });
  const info = h('div', { class: 'cr-meta' });
  const fontsReady = loadFonts(['inter', 'source-serif-4']);
  let token = 0;
  const render = async () => {
    const my = ++token;
    try {
      const { pages, count, perSheet, fitMsg } = await buildSheets({ ...s, outlines: true });
      if (my !== token) return;
      preview.set(pages.slice(0, 1));
      const shrunk = fitLabels(pages.slice(0, 1));
      info.textContent = fitMsg || `${count} label${count === 1 ? '' : 's'} · ${perSheet} per sheet · ${pages.length} sheet${pages.length > 1 ? 's' : ''}${shrunk ? ' · text was shrunk to fit some labels' : ''}`;
      info.style.color = fitMsg ? 'var(--err)' : '';
    } catch (e) { info.textContent = e.message; }
  };
  const change = debounce(() => { d.data = s; render(); }, 180);
  const formHost = h('div', { class: 'cr-form' });
  const ta = (key, rows, ph) => h('textarea', { class: 'textarea', rows, spellcheck: false, placeholder: ph || '', oninput: (e) => { s[key] = e.target.value; change(); } }, s[key]);
  function buildForm() {
    const c = s.custom;
    return [
      section('Label sheet', [
        field('Sheet type', pick(s, 'sheet', [...Object.entries(LABEL_SHEETS).map(([k, v]) => [k, v.label]), ['custom', 'Custom size...']], () => { rebuild(); })),
        s.sheet === 'custom' ? h('div', { class: 'cr-list-body' },
          grid(field('Page width (mm)', num(c, 'pageW', change, { min: 20, step: 'any' })), field('Page height (mm)', num(c, 'pageH', change, { min: 20, step: 'any' })), field('Label width (mm)', num(c, 'w', change, { min: 5, step: 'any' })), field('Label height (mm)', num(c, 'h', change, { min: 5, step: 'any' }))),
          grid(field('Columns', num(c, 'cols', change, { min: 1, max: 20, step: 1 })), field('Rows', num(c, 'rows', change, { min: 1, max: 40, step: 1 })), field('Left margin (mm)', num(c, 'left', change, { min: 0, step: 'any' })), field('Top margin (mm)', num(c, 'top', change, { min: 0, step: 'any' })), field('Gap between columns (mm)', num(c, 'gapX', change, { min: 0, step: 'any' })), field('Gap between rows (mm)', num(c, 'gapY', change, { min: 0, step: 'any' })))) : null,
        field('Labels already used on the first sheet', num(s, 'skip', change, { min: 0, step: 1 })),
      ].filter(Boolean)),
      section('Content', [
        field('What goes on the labels', pick(s, 'mode', [['same', 'The same label repeated'], ['data', 'A different label per row of a list (mail merge)']], () => { rebuild(); })),
        ...(s.mode === 'same' ? [field('Label text', ta('text', 4)), field('Sheets to fill', num(s, 'sheets', change, { min: 1, max: 50, step: 1 }))]
          : [field('Your list (first row = column names; paste from a spreadsheet or CSV)', ta('data', 6)), field('Label layout (use column names in {braces})', ta('template', 3)), field('Copies of each label', num(s, 'copies', change, { min: 1, max: 100, step: 1 }))]),
        grid(field('Add a code', pick(s, 'code', [['none', 'No code'], ['qr', 'QR code'], ['barcode', 'Barcode (Code 128)']], () => { rebuild(); })), s.code !== 'none' ? field(s.mode === 'data' ? 'Code content (may use {columns})' : 'Code content', h('input', { class: 'input', value: s.codeValue, placeholder: s.mode === 'data' ? '{sku}' : 'https://example.com', oninput: (e) => { s.codeValue = e.target.value; change(); } })) : null),
      ]),
      section('Style', [grid3(field('Font', pick(s, 'font', [['sans', 'Sans-serif'], ['serif', 'Serif']], change)), field('Text size (pt)', num(s, 'size', change, { min: 5, max: 40, step: 0.5 })), field('Align', pick(s, 'align', [['left', 'Left'], ['center', 'Centre']], change))),
        h('div', { class: 'cr-row' }, toggle(s, 'boldFirst', 'Bold first line', change), toggle(s, 'outlines', 'Print label outlines (for a test page on plain paper)', change))], { open: false }),
    ];
  }
  function rebuild() { formHost.replaceChildren(...buildForm()); change(); }
  const bar = exportBar([{ label: 'Download PDF', primary: true, icon: 'Printer', busy: 'Laying out labels', run: async (status) => {
    await fontsReady;
    const { pages, count, fitMsg, spec } = await buildSheets(s);
    if (fitMsg) throw new Error(fitMsg);
    if (!count) throw new Error('There are no labels to print yet. Add text or a list.');
    const host = h('div', { class: 'cdoc-stage' }, pages);
    document.body.append(host);
    try {
      await Promise.all([...host.querySelectorAll('img')].map((im) => (im.complete ? null : new Promise((r) => { im.onload = im.onerror = r; }))));
      fitLabels(pages);
      const bytes = await opsToPdf(pages.map((p) => collectOps(p)), { title: 'Labels', onProgress: (f) => status.progress(f, 'Laying out labels...') });
      return [pdfItem(bytes, 'labels.pdf', `${count} labels · ${pages.length} sheet${pages.length > 1 ? 's' : ''} · ${Math.round(spec.pageW)} × ${Math.round(spec.pageH)} mm`)];
    } finally { host.remove(); }
  } }], { note: 'Print at 100% / "Actual size" (not "Fit to page"), or the labels will drift. Try one sheet on plain paper first and hold it against the label sheet.' });
  root.append(editorLayout(formHost, [preview.el, info, bar]));
  formHost.replaceChildren(...buildForm());
  await fontsReady.catch(() => {});
  render();
  return () => preview.destroy();
}
