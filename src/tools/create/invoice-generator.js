// Invoice Generator: invoices, proforma invoices, quotes, estimates, receipts, purchase orders, packing slips,
// delivery notes and credit notes, to PDF / PNG. mountDoc() is shared by the thin wrapper tools.
import { h, button } from '../../ui.js';
import { PAGES, PX, loadFonts, stack, ensureDocCss, flowToPdf, pdfToPngs, previewBox } from './_create-doc.js';
import { esc, draft, txt, num, area, pick, color, toggle, section, grid, grid3, field, imageField, exportBar, editorLayout, pdfItem, safeName, listEditor, debounce } from './_create-ui.js';
import { computeInvoice, money, parseHours, fmtHours } from './_create-invoice-calc.mjs';
import { amountInWords } from './_payslip-calc.mjs';
import { TYPES, typeOf, famOf, renumber, hasPrices, canHourly, dueLabel, toLabel, refLabel, refField, dueDays } from './_doc-types.mjs';
import { example } from './_doc-examples.mjs';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'AUD', 'CAD', 'SGD', 'AED', 'SAR', 'JPY', 'CNY', 'CHF', 'SEK', 'NOK', 'DKK', 'NZD', 'ZAR', 'BRL', 'MXN', 'IDR', 'MYR', 'PHP', 'THB', 'VND', 'KRW', 'HKD', 'PKR', 'BDT', 'LKR', 'NPR', 'NGN', 'KES', 'EGP', 'TRY', 'PLN', 'CZK', 'HUF', 'ILS', 'QAR', 'KWD'];
const PAY_METHODS = ['Cash', 'UPI', 'Bank transfer', 'Card', 'Cheque', 'PayPal', 'Other'];
const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

const blank = (kind = 'invoice') => ({
  kind, template: 'classic', accent: '#1f3a5f', page: 'a4', currency: 'USD',
  number: `${typeOf(kind).prefix}-0001`, date: today(), due: dueDays(kind) ? plusDays(dueDays(kind)) : '', po: '',
  logo: '', fromName: '', fromDetails: '', fromTax: '', toName: '', toDetails: '', toTax: '',
  items: [{ desc: '', qty: 1, rate: 0, disc: 0, tax: 0 }],
  taxMode: 'none', inclusive: false, gstSplit: 'intra', discType: 'pct', discount: 0, shipping: 0, paid: 0,
  notes: '', terms: '', showDisc: false,
  // added with the other document types; old drafts get these defaults
  hourly: false, words: false, shipName: '', shipDetails: '', shipMethod: '', tracking: '', packages: '', weight: '',
  payMethod: '', payDate: '', payRef: '', received: 0, payTerms: '', origNo: '', origDate: '', reason: '',
});
const BUSINESS = ['fromName', 'fromDetails', 'fromTax', 'logo', 'currency', 'template', 'accent', 'page', 'taxMode', 'gstSplit'];

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}
const lines = (s) => esc(s).replace(/\n/g, '<br>');

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  document.head.append(h('style', {}, `
  .inv { --a: #1f3a5f; font-family: ${stack('inter')}; font-size: 12.5px; color: #1b1e24; padding: 0 58px; }
  .inv .muted { color: #6a7180; } .inv .lbl { font-size: 9.5px; font-weight: 600; text-transform: uppercase; color: #6a7180; margin-bottom: 5px; }
  .inv .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; }
  .inv .logo { max-height: 64px; max-width: 200px; object-fit: contain; height: 64px; width: auto; }
  .inv .title { font-size: 30px; font-weight: 700; line-height: 1.1; color: var(--a); text-align: right; }
  .inv .meta { margin-top: 10px; display: grid; grid-template-columns: auto auto; gap: 3px 16px; justify-content: end; font-size: 12px; }
  .inv .meta span:nth-child(odd) { color: #6a7180; text-align: right; } .inv .meta span:nth-child(even) { font-weight: 600; text-align: right; }
  .inv .biz { font-size: 16px; font-weight: 700; margin-bottom: 3px; }
  .inv .parties { display: flex; gap: 40px; margin-top: 30px; } .inv .parties > div { flex: 1; min-width: 0; }
  .inv .pname { font-weight: 600; font-size: 13.5px; }
  .inv .items { width: 100%; margin-top: 28px; }
  .inv .items th { font-size: 9.5px; font-weight: 600; text-transform: uppercase; color: #6a7180; text-align: right; padding: 8px 8px; border-bottom: 1.5px solid #1b1e24; }
  .inv .items th:first-child, .inv .items td:first-child { text-align: left; padding-left: 0; } .inv .items th:last-child, .inv .items td:last-child { padding-right: 0; }
  .inv .items td { text-align: right; padding: 9px 8px; border-bottom: 1px solid #e3e6ec; vertical-align: top; white-space: nowrap; }
  .inv .items td:first-child { white-space: pre-wrap; width: 46%; }
  .inv .totals { margin-top: 16px; margin-left: auto; width: 46%; }
  .inv .totals .row { display: flex; justify-content: space-between; padding: 5px 0; } .inv .totals .row span:first-child { color: #4b5261; }
  .inv .totals .grand { border-top: 1.5px solid #1b1e24; margin-top: 6px; padding-top: 9px; font-size: 15px; font-weight: 700; } .inv .totals .grand span:first-child { color: #1b1e24; }
  .inv .totals .due { background: #f3f5f8; padding: 8px 10px; margin: 8px -10px 0; font-weight: 700; border-radius: 4px; }
  .inv .foot { margin-top: 32px; display: flex; flex-direction: column; gap: 16px; } .inv .foot p { white-space: pre-wrap; color: #3d4350; }
  /* modern */
  .inv.t-modern .band { background: var(--a); color: #fff; margin: 0 -58px; padding: 30px 58px; }
  .inv.t-modern .band .title, .inv.t-modern .band .biz { color: #fff; } .inv.t-modern .band .muted, .inv.t-modern .band .meta span:nth-child(odd) { color: #ffffff; opacity: .78; }
  .inv.t-modern .items th { background: #f3f5f8; border-bottom: 0; color: #3d4350; padding: 9px 8px; } .inv.t-modern .items th:first-child, .inv.t-modern .items td:first-child { padding-left: 10px; } .inv.t-modern .items th:last-child, .inv.t-modern .items td:last-child { padding-right: 10px; }
  .inv.t-modern .totals .grand { border-top: 0; background: var(--a); color: #fff; padding: 10px; margin: 8px -10px 0; border-radius: 4px; } .inv.t-modern .totals .grand span:first-child { color: #fff; }
  .inv.t-modern .lbl { color: var(--a); }
  /* minimal */
  .inv.t-minimal { font-family: ${stack('source-serif-4')}; font-size: 13px; }
  .inv.t-minimal .title { font-weight: 400; font-size: 26px; color: #1b1e24; text-transform: uppercase; letter-spacing: 3px; }
  .inv.t-minimal .items th { border-bottom: 1px solid #1b1e24; font-family: ${stack('inter')}; } .inv.t-minimal .lbl { font-family: ${stack('inter')}; }
  .inv.t-minimal .totals .grand { border-top: 1px solid #1b1e24; } .inv.t-minimal .biz { font-weight: 600; }
  /* other document types */
  .inv .stampw { text-align: right; margin-top: 10px; } .inv .stamp { display: inline-block; border: 2px solid #1f8a4c; color: #1f8a4c; font-weight: 700; font-size: 14px; padding: 3px 12px; border-radius: 4px; }
  .inv.t-modern .band .stamp { border-color: #fff; color: #fff; }
  .inv .block { margin-top: 22px; } .inv .block p { white-space: pre-wrap; color: #3d4350; }
  .inv .words { margin-top: 12px; color: #3d4350; }
  .inv .sign { margin-top: 56px; width: 46%; border-top: 1px solid #1b1e24; padding-top: 6px; color: #6a7180; font-size: 11px; }
  `));
}

export function buildInvoice(s) {
  css();
  const T = typeOf(s.kind); const fam = T.fam;
  const c = computeInvoice(s);
  const m = (n) => esc(money(n, s.currency));
  const page = PAGES[s.page] || PAGES.a4;
  const priced = hasPrices(s.kind);
  const hourly = !!s.hourly && canHourly(s.kind);
  const taxOn = priced && s.taxMode !== 'none';
  const anyDisc = priced && s.items.some((it) => Number(it.disc) > 0);
  const taxName = s.taxMode === 'gst' ? 'GST' : s.taxMode === 'vat' ? 'VAT' : 'Tax';
  const taxIdLabel = s.taxMode === 'gst' ? 'GSTIN' : s.taxMode === 'vat' ? 'VAT No.' : 'Tax ID';
  const received = fam === 'receipt' ? (Number(s.received) > 0 ? Math.round(Number(s.received) * 10 ** c.decimals) / 10 ** c.decimals : c.total) : 0;
  const meta = [
    [T.no, s.number], ['Date', fmtDate(s.date)],
    dueLabel(s.kind) ? [dueLabel(s.kind), fmtDate(s.due)] : null,
    fam === 'po' ? ['Payment terms', s.payTerms] : null,
    fam === 'receipt' ? ['Payment date', fmtDate(s.payDate || s.date)] : null,
    fam === 'receipt' ? ['Payment method', s.payMethod] : null,
    fam === 'receipt' ? ['Transaction ref.', s.payRef] : null,
    fam === 'credit' ? ['Original invoice', s.origNo] : null,
    fam === 'credit' ? ['Invoice date', fmtDate(s.origDate)] : null,
    s.po ? [refLabel(s.kind), s.po] : null,
    fam === 'packing' ? ['Ship via', s.shipMethod] : null,
    fam === 'packing' ? ['Tracking No.', s.tracking] : null,
    fam === 'packing' ? ['Packages', s.packages] : null,
    fam === 'packing' ? ['Weight', s.weight] : null,
  ].filter((x) => x && x[1]);
  const title = fam === 'invoice' && taxOn && s.taxMode === 'gst' ? 'Tax Invoice' : esc(T.title);
  const stamp = fam === 'receipt' ? `<div class="stampw"><span class="stamp">${received + 1e-9 >= c.total ? 'PAID' : 'PART PAID'}</span></div>` : '';
  const headLeft = `${s.logo ? `<img class="logo" src="${esc(s.logo)}" alt="">` : ''}<div${s.logo ? ' style="margin-top:12px"' : ''}><div class="biz">${esc(s.fromName || 'Your business')}</div><div class="muted">${lines(s.fromDetails)}</div>${s.fromTax ? `<div class="muted">${taxIdLabel}: ${esc(s.fromTax)}</div>` : ''}</div>`;
  const headRight = `<div class="title">${title}</div><div class="meta">${meta.map(([a, b]) => `<span>${esc(a)}</span><span>${esc(b)}</span>`).join('')}</div>${stamp}`;
  const party = (lbl, name, details, tax) => `<div><div class="lbl">${esc(lbl)}</div><div class="pname">${esc(name)}</div><div class="muted">${lines(details)}</div>${tax ? `<div class="muted">${taxIdLabel}: ${esc(tax)}</div>` : ''}</div>`;
  const placeholder = { po: 'Vendor name', packing: 'Recipient name', receipt: 'Payer name', credit: 'Customer name' }[fam] || 'Client name';
  const ship = fam === 'po' ? party('Ship to', s.shipName || s.fromName || 'Delivery address', s.shipName || s.shipDetails ? s.shipDetails : s.fromDetails, '')
    : (fam === 'invoice' || fam === 'proforma') && (s.shipName || s.shipDetails) ? party('Ship to', s.shipName, s.shipDetails, '') : '<div></div>';
  const qtyHead = hourly ? 'Hours' : 'Qty'; const rateHead = hourly ? 'Rate per hour' : 'Rate';
  const qtyCell = (it) => esc(hourly ? fmtHours(it.qty) : String(Number(it.qty) || 0));
  const rows = s.items.map((it, i) => {
    const l = c.lines[i];
    if (!priced) return `<tr data-keep><td>${esc(it.desc || '-')}</td><td>${qtyCell(it)}</td></tr>`;
    return `<tr data-keep><td>${esc(it.desc || '-')}</td><td>${qtyCell(it)}</td><td>${m(Number(it.rate) || 0)}</td>${anyDisc ? `<td>${Number(it.disc) ? `${esc(String(it.disc))}%` : '-'}</td>` : ''}${taxOn ? `<td>${l.rate}%</td>` : ''}<td>${m(l.amount)}</td></tr>`;
  }).join('');
  const head = priced ? `<th>Description</th><th>${qtyHead}</th><th>${rateHead}</th>${anyDisc ? '<th>Disc.</th>' : ''}${taxOn ? `<th>${taxName}</th>` : ''}<th>Amount</th>` : '<th>Description</th><th>Qty</th>';
  let totals;
  if (!priced) {
    const q = s.items.reduce((a, it) => a + (Number(it.qty) || 0), 0);
    totals = `<div class="row grand"><span>Total quantity</span><span>${esc(String(Math.round(q * 1000) / 1000))}</span></div>`;
  } else {
    const tot = [];
    if (hourly) tot.push(['Total hours', esc(fmtHours(s.items.reduce((a, it) => a + (Number(it.qty) || 0), 0)))]);
    tot.push(['Subtotal', m(c.subtotal)]);
    if (c.discount > 0) tot.push([`Discount${s.discType === 'pct' ? ` (${Number(s.discount)}%)` : ''}`, `−${m(c.discount)}`]);
    if (taxOn && s.inclusive) tot.push([`Taxable amount`, m(c.taxable)]);
    for (const t of c.taxRows) tot.push([t.label, m(t.amount)]);
    if (c.shipping > 0) tot.push(['Shipping', m(c.shipping)]);
    const grand = fam === 'credit' ? 'Total credit' : 'Total';
    let after = '';
    if (fam === 'invoice' && c.paid > 0) after = `<div class="row"><span>Amount paid</span><span>−${m(c.paid)}</span></div><div class="row due"><span>${c.balance < 0 ? 'Credit' : 'Balance due'}</span><span>${m(Math.abs(c.balance))}</span></div>`;
    if (fam === 'receipt') after = `<div class="row due"><span>Amount received</span><span>${m(received)}</span></div>${received + 1e-9 < c.total ? `<div class="row"><span>Balance due</span><span>${m(c.total - received)}</span></div>` : ''}`;
    totals = `${tot.map(([a, b]) => `<div class="row"><span>${esc(a)}</span><span>${b}</span></div>`).join('')}
      <div class="row grand"><span>${grand}${taxOn && s.inclusive ? ` (incl. ${taxName})` : ''}</span><span>${m(c.total)}</span></div>
      ${after}`;
  }
  const wordsAmt = fam === 'receipt' ? received : c.total;
  const wordsLbl = { receipt: 'Amount received in words', credit: 'Credit amount in words' }[fam] || 'Amount in words';
  const words = priced && s.words ? `<div class="words" data-keep><span class="lbl" style="display:inline">${wordsLbl}:</span> ${esc(amountInWords(wordsAmt, s.currency))}</div>` : '';
  const reason = fam === 'credit' && s.reason ? `<div class="block" data-keep><div class="lbl">Reason for credit</div><p>${esc(s.reason)}</p></div>` : '';
  const sign = fam === 'packing' ? '<div class="sign" data-keep>Received in good condition by (name, signature and date)</div>' : '';
  const html = `
    ${s.template === 'modern' ? `<div class="band"><div class="head"><div>${headLeft}</div><div>${headRight}</div></div></div>` : `<div class="head"><div>${headLeft}</div><div>${headRight}</div></div>`}
    <div class="parties" data-keep>
      ${party(toLabel(s.kind), s.toName || placeholder, s.toDetails, s.toTax)}
      ${ship}
    </div>${reason}
    <table class="items"><thead><tr data-keep>${head}</tr></thead><tbody>${rows}</tbody></table>
    <div class="totals" data-keep>
      ${totals}
    </div>${words}
    <div class="foot">${s.notes ? `<div data-keep><div class="lbl">Notes</div><p>${esc(s.notes)}</p></div>` : ''}${s.terms ? `<div data-keep><div class="lbl">Terms</div><p>${esc(s.terms)}</p></div>` : ''}</div>${sign}`;
  const el = h('div', { class: `cdoc inv t-${s.template}`, style: { width: `${page.w / PX}px`, height: 'auto', '--a': s.accent } });
  el.innerHTML = html;
  return { el, calc: c, page, received };
}

/** Business details from the invoice draft, so a new receipt or PO starts with them filled in. */
function savedBusiness() {
  try { const o = JSON.parse(localStorage.getItem('ofa-create-invoice') || 'null'); return o ? Object.fromEntries(BUSINESS.filter((k) => o[k]).map((k) => [k, o[k]])) : {}; } catch { return {}; }
}

/** The editor, preset to docType. The invoice page keeps its old draft key; each wrapper tool has its own. */
export async function mountDoc(root, tool, docType = 'invoice') {
  ensureDocCss();
  const key = docType === 'invoice' ? 'invoice' : `doc-${docType}`;
  const fresh = (() => { try { return !localStorage.getItem(`ofa-create-${key}`); } catch { return true; } })();
  const d = draft(key, blank(docType));
  let s = d.data;
  if (!TYPES[s.kind]) s.kind = docType;
  if (fresh && docType !== 'invoice') Object.assign(s, savedBusiness());
  if (!Array.isArray(s.items) || !s.items.length) s.items = blank().items;
  const preview = previewBox({ maxHeight: 760 });
  const summary = h('div', { class: 'cr-meta' });
  const fontsReady = loadFonts(['inter', 'source-serif-4']);

  const margins = () => (s.template === 'modern' ? { top: 0, bottom: 44 } : { top: 52, bottom: 44 });
  const render = () => {
    const { el, calc, page, received } = buildInvoice(s);
    el.style.minHeight = `${page.h / PX}px`;
    el.style.paddingTop = `${margins().top}px`; el.style.paddingBottom = '44px';
    preview.set([el]);
    const fam = famOf(s.kind);
    const hrs = s.hourly && canHourly(s.kind) ? `${fmtHours(s.items.reduce((a, it) => a + (Number(it.qty) || 0), 0))} h, ` : '';
    if (fam === 'packing') summary.textContent = `${s.items.length} line${s.items.length === 1 ? '' : 's'}, total quantity ${s.items.reduce((a, it) => a + (Number(it.qty) || 0), 0)}`;
    else if (fam === 'receipt') summary.textContent = `Total ${money(calc.total, s.currency)}, received ${money(received, s.currency)}`;
    else if (fam === 'credit') summary.textContent = `Total credit ${money(calc.total, s.currency)}`;
    else summary.textContent = `${hrs}Total ${money(calc.total, s.currency)}${fam === 'invoice' && calc.paid > 0 ? ` · balance ${money(calc.balance, s.currency)}` : ''}`;
  };
  const change = debounce(() => { d.data = s; render(); }, 120);

  const hoursInput = (it) => h('input', { class: 'input', type: 'text', inputmode: 'decimal', value: fmtHours(it.qty), placeholder: '1:30 or 1.5', 'aria-label': 'Hours',
    oninput: (e) => { const v = parseHours(e.target.value); const bad = !Number.isFinite(v) || v < 0; e.target.setAttribute('aria-invalid', bad ? 'true' : 'false'); e.target.style.borderColor = bad ? 'var(--err)' : ''; if (!bad) { it.qty = v; change(); } } });
  const itemRow = (it) => {
    if (!hasPrices(s.kind)) return h('div', { class: 'cr-list-body' },
      field('Description', area(it, 'desc', change, { rows: 2, placeholder: 'Item, size, colour or SKU' })),
      h('div', { class: 'cr-grid' }, field('Qty', num(it, 'qty', change, { min: 0, step: 'any' }))));
    const hourly = s.hourly && canHourly(s.kind);
    return h('div', { class: 'cr-list-body' },
      field('Description', area(it, 'desc', change, { rows: 2, placeholder: hourly ? 'Task or service' : 'Item or service' })),
      h('div', { class: 'cr-grid cr-grid3' },
        hourly ? field('Hours (h:mm or decimal)', hoursInput(it)) : field('Qty', num(it, 'qty', change, { min: 0, step: 'any' })),
        field(hourly ? 'Rate per hour' : 'Rate', num(it, 'rate', change, { min: 0, step: 'any' })),
        field('Discount %', num(it, 'disc', change, { min: 0, max: 100, step: 'any' })),
        field('Tax %', num(it, 'tax', change, { min: 0, step: 'any' }))));
  };

  const setKind = () => {
    s.number = renumber(s.number, s.kind);
    if (dueLabel(s.kind) && !s.due) s.due = plusDays(dueDays(s.kind));
    rebuild();
  };

  function buildForm() {
    const fam = famOf(s.kind); const priced = hasPrices(s.kind);
    const out = [
      section('Document', [
        grid(field('Document type', pick(s, 'kind', Object.entries(TYPES).map(([k, t]) => [k, t.label]), setKind)),
          field(fam === 'po' ? 'PO number' : 'Number', txt(s, 'number', change)),
          field(fam === 'receipt' ? 'Receipt date' : fam === 'po' ? 'PO date' : 'Date', txt(s, 'date', change, { type: 'date' })),
          dueLabel(s.kind) ? field(dueLabel(s.kind), txt(s, 'due', change, { type: 'date' })) : null,
          fam === 'po' ? field('Payment terms', txt(s, 'payTerms', change, { placeholder: 'Net 30' })) : null,
          fam === 'credit' ? null : field(refField(s.kind), txt(s, 'po', change)),
          priced ? field('Currency', pick(s, 'currency', CURRENCIES, change)) : null),
        grid3(field('Template', pick(s, 'template', [['classic', 'Classic'], ['modern', 'Modern'], ['minimal', 'Minimal serif']], change)),
          field('Paper', pick(s, 'page', [['a4', 'A4'], ['letter', 'US Letter']], change)),
          field('Accent colour', color(s, 'accent', change))),
      ]),
      section(fam === 'po' ? 'From (buyer: your business)' : 'From (your business)', [
        field('Logo (optional)', imageField(s, 'logo', change, { label: 'Add logo', max: 600 })),
        field('Business name', txt(s, 'fromName', change, { autocomplete: 'organization' })),
        field('Address & contact', area(s, 'fromDetails', change, { placeholder: 'Street, city, postcode\nEmail, phone' })),
        field('Tax ID / GSTIN / VAT no. (optional)', txt(s, 'fromTax', change)),
      ]),
      section(toLabel(s.kind), [
        field({ po: 'Vendor name', packing: 'Recipient name', receipt: 'Payer name', credit: 'Customer name' }[fam] || 'Client name', txt(s, 'toName', change)),
        field(fam === 'packing' ? 'Delivery address & contact' : 'Address & contact', area(s, 'toDetails', change)),
        fam === 'packing' ? null : field(fam === 'po' ? 'Vendor tax ID (optional)' : 'Client tax ID (optional)', txt(s, 'toTax', change)),
      ]),
    ];
    if (fam === 'po') out.push(section('Ship to', [
      field('Name', txt(s, 'shipName', change, { placeholder: 'Leave empty to use your business address' })),
      field('Delivery address & contact', area(s, 'shipDetails', change)),
    ]));
    if (fam === 'packing') out.push(section('Shipping', [
      grid(field('Shipping method / carrier', txt(s, 'shipMethod', change, { placeholder: 'Courier, road freight...' })),
        field('Tracking number', txt(s, 'tracking', change)),
        field('Packages (optional)', txt(s, 'packages', change, { placeholder: '3 cartons' })),
        field('Weight (optional)', txt(s, 'weight', change, { placeholder: '12.5 kg' }))),
    ]));
    if (fam === 'receipt') out.push(section('Payment', [
      grid(field('Payment method', pick(s, 'payMethod', [['', 'Choose...'], ...PAY_METHODS], change)),
        field('Payment date', txt(s, 'payDate', change, { type: 'date' })),
        field('Transaction / cheque ref. (optional)', txt(s, 'payRef', change)),
        field('Amount received (0 = full total)', num(s, 'received', change, { min: 0, step: 'any' }))),
    ]));
    if (fam === 'credit') out.push(section('Original invoice', [
      grid(field('Original invoice number', txt(s, 'origNo', change, { placeholder: 'INV-0001' })),
        field('Original invoice date', txt(s, 'origDate', change, { type: 'date' }))),
      field('Reason for credit', area(s, 'reason', change, { placeholder: 'Returned goods, price correction, cancelled service...' })),
    ]));
    out.push(section('Items', [
      canHourly(s.kind) ? toggle(s, 'hourly', 'Bill by the hour (Hours and Rate per hour, type 1:30 for 1.5 h)', () => rebuild()) : null,
      listEditor(s.items, { render: itemRow, add: () => ({ desc: '', qty: 1, rate: 0, disc: 0, tax: s.items.at(-1)?.tax || 0 }), addLabel: 'Add item', onChange: change, min: 1 }),
    ].filter(Boolean)));
    if (priced) out.push(section(fam === 'invoice' ? 'Tax, discount & payment' : 'Tax & discount', [
      grid(field('Tax type', pick(s, 'taxMode', [['none', 'No tax'], ['gst', 'GST (India)'], ['vat', 'VAT'], ['sales', 'Sales tax']], change)),
        field('GST split', pick(s, 'gstSplit', [['intra', 'CGST + SGST (same state)'], ['inter', 'IGST (other state)']], change))),
      toggle(s, 'inclusive', 'Rates already include tax', change),
      grid3(field('Overall discount', num(s, 'discount', change, { min: 0, step: 'any' })),
        field('Discount is', pick(s, 'discType', [['pct', 'Percent'], ['amt', 'Fixed amount']], change)),
        field('Shipping', num(s, 'shipping', change, { min: 0, step: 'any' }))),
      fam === 'invoice' ? field('Amount already paid', num(s, 'paid', change, { min: 0, step: 'any' })) : null,
      toggle(s, 'words', 'Show the amount in words', change),
    ].filter(Boolean)));
    out.push(section('Notes & terms', [
      field('Notes', area(s, 'notes', change, { placeholder: fam === 'packing' ? 'Handling or delivery instructions.' : 'Thank you for your business.' })),
      field(fam === 'po' ? 'Terms (delivery, inspection, payment)' : 'Terms / payment details', area(s, 'terms', change, { placeholder: fam === 'po' ? 'Delivery window, inspection, payment terms...' : 'Bank details, payment terms...' })),
    ], { open: false }));
    return out;
  }

  const formHost = h('div', { class: 'cr-form' });
  function rebuild() { formHost.replaceChildren(...buildForm()); change(); }

  const makePdf = async () => {
    await fontsReady;
    const { el, page } = buildInvoice(s);
    const mg = margins();
    return flowToPdf(el, { pageH: page.h / PX, ...mg, title: `${typeOf(s.kind).title} ${s.number}`, author: s.fromName });
  };
  const base = () => safeName(`${typeOf(s.kind).title}-${s.number}`, s.kind);
  const bar = exportBar([
    { label: 'Download PDF', primary: true, icon: 'FileDown', run: async () => [pdfItem(await makePdf(), `${base()}.pdf`)] },
    { label: 'PNG image', icon: 'Image', run: async () => { const pngs = await pdfToPngs(await makePdf(), { scale: 2 }); return { items: pngs.map((b, i) => ({ name: pngs.length > 1 ? `${base()}-p${i + 1}.png` : `${base()}.png`, blob: b })), zipName: `${base()}.zip` }; } },
  ]);
  const reset = button('Start a new one', () => { if (!confirm('Clear this document and start again?')) return; const keep = { fromName: s.fromName, fromDetails: s.fromDetails, fromTax: s.fromTax, logo: s.logo, currency: s.currency, template: s.template, accent: s.accent, page: s.page, taxMode: s.taxMode, gstSplit: s.gstSplit, terms: s.terms }; s = { ...blank(s.kind), ...keep }; d.data = s; rebuild(); }, { variant: 'ghost', iconName: 'RotateCcw' });
  const sample = button('Load example', () => { if (!confirm('Replace what you have with the example?')) return; s = { ...blank(s.kind), template: s.template, accent: s.accent, page: s.page, ...structuredClone(example(s.kind)) }; d.data = s; rebuild(); }, { variant: 'ghost', iconName: 'Sparkles' });

  root.append(editorLayout(formHost, [preview.el, h('div', { class: 'cr-row' }, summary, h('span', { class: 'grow' }), sample, reset), bar,
    h('p', { class: 'field-hint' }, 'Your draft is saved on this device only. Your business details are kept when you start a new document.')]));
  formHost.replaceChildren(...buildForm());
  await fontsReady.catch(() => {});
  render();
  return () => preview.destroy();
}

export async function mount(root, tool) {
  return mountDoc(root, tool, 'invoice');
}
