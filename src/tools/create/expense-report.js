// Expense Report Maker: employee + expense lines (+ receipts) -> report PDF with receipts appended, or CSV.
import { h, icon, button, errorMessage } from '../../ui.js';
import { getPdfLib } from '../../lib/pdf.js';
import { PAGES, PX, loadFonts, stack, ensureDocCss, flowToPdf, previewBox } from './_create-doc.js';
import { esc, draft, txt, num, area, pick, color, section, grid, field, imageField, exportBar, editorLayout, pdfItem, safeName, listEditor, debounce } from './_create-ui.js';
import { CATEGORIES, computeExpenses, expensesCsv, formatMoney, fmtDay, periodLabel, fitInside, receiptCaption } from './_expense-calc.mjs';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'SGD', 'AED', 'SAR', 'NZD', 'ZAR', 'PKR', 'BDT', 'LKR', 'NPR', 'NGN', 'KES', 'MYR', 'PHP', 'IDR', 'JPY'];
const RECEIPT_ACCEPT = 'image/*,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,.pdf';
const today = () => new Date().toISOString().slice(0, 10);
const line = (date = today(), category = 'Travel (air/train)') => ({ date, category, desc: '', amount: 0 });

const blank = () => ({
  page: 'a4', accent: '#1f3a5f', currency: 'INR',
  logo: '', company: '', name: '', empId: '', department: '', approver: '',
  title: '', from: '', to: '', advance: 0,
  items: [line()],
  note: '',
});
const SAMPLE = () => ({
  ...blank(), company: 'Lumen Health Private Limited', name: 'Priya Sharma', empId: 'LH-0042', department: 'Engineering', approver: 'Rahul Verma',
  title: 'Client visit to Mumbai', from: '2026-11-16', to: '2026-11-19', advance: 20000,
  items: [
    { date: '2026-11-16', category: 'Travel (air/train)', desc: 'Flight Bengaluru to Mumbai', amount: 6850 },
    { date: '2026-11-16', category: 'Local transport / cab', desc: 'Cab from airport to hotel', amount: 780 },
    { date: '2026-11-19', category: 'Lodging', desc: 'Hotel, 3 nights (16 to 19 Nov)', amount: 13500 },
    { date: '2026-11-17', category: 'Client entertainment', desc: 'Dinner with Northwind team (4 people)', amount: 5200 },
    { date: '2026-11-17', category: 'Meals', desc: 'Working lunch', amount: 650 },
    { date: '2026-11-18', category: 'Local transport / cab', desc: 'Cabs to client office and back', amount: 1240 },
    { date: '2026-11-19', category: 'Travel (air/train)', desc: 'Flight Mumbai to Bengaluru', amount: 7120 },
    { date: '2026-11-19', category: 'Meals', desc: 'Meal at airport', amount: 420 },
  ],
  note: 'I confirm that these expenses were incurred wholly for company business.',
});

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  document.head.append(h('style', {}, `
  .ex { --a: #1f3a5f; font-family: ${stack('inter')}; font-size: 12px; color: #1b1e24; padding: 0 52px; }
  .ex .ex-head { display: flex; align-items: center; gap: 18px; padding-bottom: 16px; border-bottom: 2px solid var(--a); }
  .ex .ex-logo { height: 54px; width: auto; max-width: 160px; object-fit: contain; }
  .ex .ex-co { flex: 1; min-width: 0; } .ex .ex-co b { display: block; font-size: 17px; }
  .ex .ex-ttl { text-align: right; max-width: 55%; } .ex .ex-ttl b { display: block; font-size: 20px; color: var(--a); } .ex .ex-ttl span { display: block; color: #5d6472; }
  .ex .ex-ttl .ex-purpose { color: #1b1e24; font-weight: 600; margin-top: 2px; }
  .ex .ex-emp { display: grid; grid-template-columns: 1fr 1fr; gap: 0 32px; margin-top: 16px; }
  .ex .ex-row { display: flex; justify-content: space-between; gap: 12px; padding: 5px 0; border-bottom: 1px solid #eceef2; }
  .ex .ex-row span:first-child { color: #5d6472; } .ex .ex-row span:last-child { font-weight: 600; text-align: right; }
  .ex table { width: 100%; border-collapse: collapse; }
  .ex .ex-lines { margin-top: 22px; }
  .ex th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .5px; color: #fff; background: var(--a); padding: 7px 8px; white-space: nowrap; }
  .ex td { padding: 7px 8px; border-bottom: 1px solid #eceef2; vertical-align: top; }
  .ex .ex-lines td:nth-child(1), .ex .ex-lines td:nth-child(2) { white-space: nowrap; }
  .ex .ex-lines td:nth-child(4) { white-space: pre-wrap; }
  .ex .r { text-align: right; white-space: nowrap; } .ex .c { text-align: center; }
  .ex .ex-tot td { font-weight: 700; border-top: 1.5px solid #1b1e24; border-bottom: 0; }
  .ex .ex-sum { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; margin-top: 22px; align-items: start; }
  .ex .ex-box { border: 1px solid #dfe3ea; border-radius: 4px; overflow: hidden; }
  .ex .ex-box .ex-row { padding: 8px 12px; } .ex .ex-box .ex-row:last-child { border-bottom: 0; }
  .ex .ex-due { background: #f3f5f8; border-left: 4px solid var(--a); } .ex .ex-due span { color: #1b1e24 !important; font-weight: 700; font-size: 14px; }
  .ex .ex-words { margin-top: 10px; color: #3d4350; }
  .ex .ex-note { margin-top: 18px; color: #3d4350; white-space: pre-wrap; }
  .ex .ex-sign { display: flex; justify-content: space-between; gap: 40px; margin-top: 48px; color: #3d4350; }
  .ex .ex-sign > div { flex: 1; border-top: 1px solid #1b1e24; padding-top: 6px; }
  .ex .ex-sign b { display: block; color: #1b1e24; } .ex .ex-sign span { display: block; margin-top: 3px; }
  .ex .ex-att { margin-top: 6px; color: #7a8190; font-size: 11px; }
  `));
}

export function buildReport(s, hasReceipt) {
  css();
  const page = PAGES[s.page] || PAGES.a4;
  const c = computeExpenses(s, hasReceipt);
  const m = (n) => esc(formatMoney(n, s.currency, c.decimals));
  const period = periodLabel(s.from, s.to);
  const emp = [['Employee name', s.name], ['Employee ID', s.empId], ['Department', s.department], ['Manager / approver', s.approver], ['Report period', period], ['Currency', s.currency]]
    .filter(([, v]) => String(v || '').trim());
  const rows = c.lines.length
    ? c.lines.map((l) => `<tr data-keep><td>${l.no}</td><td>${esc(fmtDay(l.date) || '-')}</td><td>${esc(l.category)}</td><td>${esc(l.desc || '-')}</td><td class="r">${m(l.amount)}</td><td class="c">${l.receipt ? 'Yes' : 'No'}</td></tr>`).join('')
    : '<tr><td colspan="6" class="c">No expenses yet</td></tr>';
  const cats = c.byCategory.map((x) => `<tr data-keep><td>${esc(x.category)}</td><td class="c">${x.count}</td><td class="r">${m(x.amount)}</td></tr>`).join('');
  const el = h('div', { class: 'cdoc ex', style: { width: `${page.w / PX}px`, height: 'auto', '--a': s.accent } });
  el.innerHTML = `
    <div class="ex-head">${s.logo ? `<img class="ex-logo" src="${esc(s.logo)}" alt="">` : ''}
      <div class="ex-co"><b>${esc(s.company || 'Company name')}</b></div>
      <div class="ex-ttl"><b>Expense Report</b>${String(s.title || '').trim() ? `<span class="ex-purpose">${esc(s.title.trim())}</span>` : ''}${period ? `<span>${esc(period)}</span>` : ''}</div></div>
    ${emp.length ? `<div class="ex-emp">${emp.map(([k, v]) => `<div class="ex-row"><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}</div>` : ''}
    <table class="ex-lines"><thead><tr data-keep><th style="width:30px">No.</th><th style="width:82px">Date</th><th style="width:128px">Category</th><th>Description</th><th class="r" style="width:98px">Amount</th><th class="c" style="width:58px">Receipt</th></tr></thead>
      <tbody>${rows}<tr class="ex-tot" data-keep><td colspan="4">Total</td><td class="r">${m(c.total)}</td><td></td></tr></tbody></table>
    ${c.receipts ? `<div class="ex-att" data-keep>${c.receipts} receipt${c.receipts > 1 ? 's' : ''} attached on the pages after this report.</div>` : ''}
    <div class="ex-sum" data-keep>
      <table><thead><tr><th>Summary by category</th><th class="c" style="width:44px">Items</th><th class="r">Amount</th></tr></thead><tbody>${cats || '<tr><td colspan="3">-</td></tr>'}<tr class="ex-tot"><td>Total</td><td class="c">${c.lines.length}</td><td class="r">${m(c.total)}</td></tr></tbody></table>
      <div class="ex-box">
        <div class="ex-row"><span>Total expenses</span><span>${m(c.total)}</span></div>
        <div class="ex-row"><span>Less advance received</span><span>${m(c.advance)}</span></div>
        <div class="ex-row ex-due"><span>${esc(c.settleLabel)}</span><span>${m(c.due)}</span></div>
      </div>
    </div>
    <div class="ex-words" data-keep>${esc(c.settleLabel)} in words: ${esc(c.words)}</div>
    ${String(s.note || '').trim() ? `<div class="ex-note" data-keep>${esc(s.note.trim())}</div>` : ''}
    <div class="ex-sign" data-keep>
      <div><b>Employee signature</b><span>${esc(s.name || 'Name')}</span><span>Date: ____________</span></div>
      <div><b>Approved by</b><span>${esc(s.approver || 'Manager / approver')}</span><span>Date: ____________</span></div>
    </div>
`;
  return { el, page, calc: c };
}

/* ---------------- receipts (memory only) ---------------- */

const isHeic = (f) => /\.(heic|heif)$/i.test(f.name || '') || /image\/hei[cf]/i.test(f.type || '');
const isPdf = (f) => /\.pdf$/i.test(f.name || '') || f.type === 'application/pdf';

async function loadImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('This image could not be read. Try a JPG, PNG or WebP file.')); img.src = url; });
    return img;
  } finally { URL.revokeObjectURL(url); }
}
const canvasBytes = (c, type, q) => new Promise((res, rej) => c.toBlob((b) => (b ? b.arrayBuffer().then((a) => res(new Uint8Array(a)), rej) : rej(new Error('Could not encode the image.'))), type, q));

/** File -> { kind, name, bytes, w, h, pages, thumb }. Images are flattened onto white and stored as JPEG (max 2000 px). */
async function readReceipt(file) {
  if (isPdf(file)) {
    const { PDFDocument } = await getPdfLib();
    const bytes = new Uint8Array(await file.arrayBuffer());
    let doc;
    try { doc = await PDFDocument.load(bytes, { updateMetadata: false }); } catch (e) {
      throw new Error(/encrypt/i.test(e && e.message) ? 'This PDF is password-protected. Unlock it first with the Unlock PDF tool.' : 'This file does not look like a valid PDF.');
    }
    return { kind: 'pdf', name: file.name || 'receipt.pdf', bytes, pages: doc.getPageCount() };
  }
  let blob = file;
  if (isHeic(file)) { const { heicToBlob } = await import('../image/_image-lib.js'); blob = await heicToBlob(file, 'image/jpeg'); }
  else if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name || '')) throw new Error('Please choose an image (JPG, PNG, WebP, HEIC) or a PDF file.');
  const img = await loadImage(blob);
  const w0 = img.naturalWidth || 1; const h0 = img.naturalHeight || 1;
  const draw = (max) => {
    const k = Math.min(1, max / Math.max(w0, h0));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  };
  const big = draw(2000);
  return { kind: 'image', name: file.name || 'receipt.jpg', bytes: await canvasBytes(big, 'image/jpeg', 0.88), w: big.width, h: big.height, thumb: draw(160).toDataURL('image/jpeg', 0.8) };
}

/** Report bytes + receipts -> one PDF. Image receipts get their own page; PDF receipts keep all their pages. */
async function appendReceipts(reportBytes, calc, s, receipts) {
  const list = calc.lines.map((l) => ({ l, r: receipts.get(s.items[l.src]) })).filter((x) => x.r);
  if (!list.length) return reportBytes;
  const { PDFDocument, StandardFonts, rgb } = await getPdfLib();
  const doc = await PDFDocument.load(reportBytes, { updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const ink = rgb(0.24, 0.26, 0.31);
  const page = PAGES[s.page] || PAGES.a4;
  const M = 36; const SIZE = 9.5; const CAP = 22;
  for (const { l, r } of list) {
    const cap = receiptCaption(l.no, l.desc);
    if (r.kind === 'image') {
      const pg = doc.addPage([page.w, page.h]);
      pg.drawText(cap, { x: M, y: page.h - M - SIZE, size: SIZE, font, color: ink, maxWidth: page.w - 2 * M });
      const img = await doc.embedJpg(r.bytes);
      const fit = fitInside(img.width, img.height, page.w - 2 * M, page.h - 2 * M - CAP, 4);
      pg.drawImage(img, { x: (page.w - fit.w) / 2, y: page.h - M - CAP - fit.h, width: fit.w, height: fit.h });
    } else {
      const src = await PDFDocument.load(r.bytes, { updateMetadata: false });
      const pages = await doc.copyPages(src, src.getPageIndices());
      pages.forEach((pg, i) => {
        doc.addPage(pg);
        if (i !== 0 || (pg.getRotation().angle % 360) !== 0) return;
        // Grow the first page upward and write the caption in the new strip, so nothing on the receipt is covered.
        const mb = pg.getMediaBox(); const cb = pg.getCropBox();
        const top = Math.max(mb.y + mb.height, cb.y + cb.height);
        pg.setMediaBox(mb.x, mb.y, mb.width, top - mb.y + CAP);
        pg.setCropBox(cb.x, cb.y, cb.width, top - cb.y + CAP);
        pg.drawRectangle({ x: Math.min(mb.x, cb.x), y: top, width: Math.max(mb.width, cb.width), height: CAP, color: rgb(1, 1, 1) });
        pg.drawText(cap, { x: cb.x + 12, y: top + (CAP - SIZE) / 2 + 1.5, size: SIZE, font, color: ink, maxWidth: cb.width - 24 });
      });
    }
  }
  return doc.save();
}

export async function mount(root) {
  ensureDocCss();
  const d = draft('expense-report', blank());
  let s = d.data;
  const fresh = blank();
  for (const k of Object.keys(fresh)) if (s[k] === undefined || typeof s[k] !== typeof fresh[k]) s[k] = structuredClone(fresh[k]);
  if (!Array.isArray(s.items) || !s.items.length) s.items = blank().items;
  // Receipts are kept in memory only, keyed by the line object (so reordering lines keeps them attached).
  let receipts = new WeakMap();
  const hasReceipt = (it) => receipts.has(it);
  const preview = previewBox({ maxHeight: 760 });
  const fontsReady = loadFonts(['inter']);
  const summary = h('div', { class: 'cr-meta' });

  const render = () => {
    const { el, page, calc } = buildReport(s, hasReceipt);
    el.style.minHeight = `${page.h / PX}px`; el.style.paddingTop = '48px'; el.style.paddingBottom = '48px';
    preview.set([el]);
    const f = (n) => formatMoney(n, s.currency, calc.decimals);
    summary.textContent = `Total ${f(calc.total)}, ${calc.settleLabel.toLowerCase()} ${f(calc.due)}${calc.receipts ? `, ${calc.receipts} receipt${calc.receipts > 1 ? 's' : ''}` : ''}`;
  };
  const change = debounce(() => { d.data = s; render(); }, 120);
  const formHost = h('div', { class: 'cr-form' });
  const rebuild = () => { formHost.replaceChildren(...buildForm()); change(); };

  const receiptField = (it) => {
    const wrap = h('div', { class: 'ex-rc' });
    const err = h('div', { class: 'dz-error', hidden: true });
    let busy = false;
    const input = h('input', { type: 'file', accept: RECEIPT_ACCEPT, hidden: true, onchange: async (e) => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      busy = true; err.hidden = true; draw();
      try { receipts.set(it, await readReceipt(f)); change(); } catch (ex) { err.textContent = errorMessage(ex); err.hidden = false; } finally { busy = false; draw(); }
    } });
    function draw() {
      const r = receipts.get(it);
      wrap.replaceChildren(...[
        r && r.kind === 'image' ? h('img', { class: 'ex-rc-thumb', src: r.thumb, alt: '' }) : null,
        r && r.kind === 'pdf' ? h('span', { class: 'ex-rc-pdf' }, icon('FileText', 20)) : null,
        r ? h('span', { class: 'ex-rc-name', title: r.name }, `${r.name}${r.kind === 'pdf' ? ` (${r.pages} page${r.pages > 1 ? 's' : ''})` : ''}`) : null,
        button(busy ? 'Reading...' : r ? 'Replace' : 'Add receipt', () => input.click(), { variant: 'secondary', iconName: 'Paperclip', disabled: busy }),
        r ? button('Remove', () => { receipts.delete(it); draw(); change(); }, { variant: 'ghost', iconName: 'X' }) : null,
        input, err].filter(Boolean));
    }
    draw();
    return wrap;
  };
  const lineRow = (it) => h('div', { class: 'cr-list-body' },
    grid(field('Date', txt(it, 'date', change, { type: 'date' })), field('Category', pick(it, 'category', CATEGORIES, change))),
    field('Description', txt(it, 'desc', change, { placeholder: 'e.g. Cab from airport to hotel' })),
    grid(field(`Amount (${s.currency})`, num(it, 'amount', change, { min: 0, step: 'any' })), field('Receipt (optional)', receiptField(it))));

  function buildForm() {
    return [
      section('Report', [
        field('Title or purpose', txt(s, 'title', change, { placeholder: 'e.g. Client visit to Mumbai' })),
        grid(field('Period from', txt(s, 'from', change, { type: 'date' })), field('Period to', txt(s, 'to', change, { type: 'date' })),
          field('Currency', pick(s, 'currency', CURRENCIES, rebuild)), field('Advance already received', num(s, 'advance', change, { min: 0, step: 'any' }))),
      ]),
      section('Employee and company', [
        grid(field('Employee name', txt(s, 'name', change, { autocomplete: 'name' })), field('Employee ID', txt(s, 'empId', change)),
          field('Department', txt(s, 'department', change)), field('Manager / approver', txt(s, 'approver', change))),
        field('Company name', txt(s, 'company', change, { autocomplete: 'organization' })),
        field('Logo (optional)', imageField(s, 'logo', change, { label: 'Add logo', max: 600 })),
      ]),
      section('Expenses', [
        listEditor(s.items, { render: lineRow, add: () => line(s.items.at(-1)?.date || today(), s.items.at(-1)?.category || 'Travel (air/train)'), addLabel: 'Add expense', onChange: change, min: 1 }),
        h('p', { class: 'field-hint' }, 'Receipts can be photos (JPG, PNG, WebP, HEIC) or PDF files. They are added as extra pages at the end of the PDF. Receipts are not saved in the draft; add them again after reloading.'),
      ]),
      section('Design and notes', [
        grid(field('Paper', pick(s, 'page', [['a4', 'A4'], ['letter', 'US Letter']], change)), field('Accent colour', color(s, 'accent', change))),
        field('Declaration or notes (optional)', area(s, 'note', change, { rows: 2, placeholder: 'e.g. I confirm that these expenses were incurred for company business.' })),
      ], { open: false }),
    ];
  }

  const base = () => safeName(`expense report ${s.name || ''} ${s.title || ''} ${s.from || ''}`, 'expense-report').replace(/\s+/g, '-');
  const makePdf = async () => {
    await fontsReady;
    const { el, page, calc } = buildReport(s, hasReceipt);
    const report = await flowToPdf(el, { pageH: page.h / PX, top: 48, bottom: 48, title: `Expense Report${s.title ? `: ${s.title}` : ''}`, author: s.name || s.company });
    return appendReceipts(report, calc, s, receipts);
  };
  const bar = exportBar([
    { label: 'Download PDF', primary: true, icon: 'FileDown', run: async () => {
      const { calc } = buildReport(s, hasReceipt);
      return [pdfItem(await makePdf(), `${base()}.pdf`, calc.receipts ? `${calc.receipts} receipt${calc.receipts > 1 ? 's' : ''} included` : undefined)];
    } },
    { label: 'CSV', icon: 'Sheet', run: async () => {
      const { calc } = buildReport(s, hasReceipt);
      return [{ name: `${base()}.csv`, blob: new Blob(['\ufeff', expensesCsv(s, calc)], { type: 'text/csv;charset=utf-8' }) }];
    } },
  ]);
  const tools = h('div', { class: 'cr-row' },
    summary, h('span', { class: 'grow' }),
    button('Load example', () => { if (!confirm('Replace what you have with the example?')) return; s = SAMPLE(); receipts = new WeakMap(); d.data = s; rebuild(); }, { variant: 'ghost', iconName: 'Sparkles' }),
    button('Clear', () => { if (!confirm('Clear everything, including receipts?')) return; s = blank(); receipts = new WeakMap(); d.data = s; rebuild(); }, { variant: 'ghost', iconName: 'Trash2' }));
  root.append(editorLayout(formHost, [preview.el, tools, bar,
    h('p', { class: 'field-hint' }, 'Everything stays on this device: the text is saved as a draft in your browser, receipts stay in memory, and nothing is uploaded.')]));
  formHost.replaceChildren(...buildForm());
  await fontsReady.catch(() => {});
  render();
  return () => preview.destroy();
}
