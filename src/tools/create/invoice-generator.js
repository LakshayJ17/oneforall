// Invoice Generator: invoices, quotes, estimates and receipts → PDF / PNG.
import { h, button } from '../../ui.js';
import { PAGES, PX, loadFonts, stack, ensureDocCss, flowToPdf, pdfToPngs, previewBox } from './_create-doc.js';
import { esc, draft, txt, num, area, pick, color, toggle, section, grid, grid3, field, imageField, exportBar, editorLayout, pdfItem, safeName, listEditor, debounce } from './_create-ui.js';
import { computeInvoice, money } from './_create-invoice-calc.mjs';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'AUD', 'CAD', 'SGD', 'AED', 'SAR', 'JPY', 'CNY', 'CHF', 'SEK', 'NOK', 'DKK', 'NZD', 'ZAR', 'BRL', 'MXN', 'IDR', 'MYR', 'PHP', 'THB', 'VND', 'KRW', 'HKD', 'PKR', 'BDT', 'LKR', 'NPR', 'NGN', 'KES', 'EGP', 'TRY', 'PLN', 'CZK', 'HUF', 'ILS', 'QAR', 'KWD'];
const KINDS = { invoice: 'Invoice', quote: 'Quote', estimate: 'Estimate', receipt: 'Receipt' };
const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

const blank = () => ({
  kind: 'invoice', template: 'classic', accent: '#1f3a5f', page: 'a4', currency: 'USD',
  number: 'INV-0001', date: today(), due: plusDays(14), po: '',
  logo: '', fromName: '', fromDetails: '', fromTax: '', toName: '', toDetails: '', toTax: '',
  items: [{ desc: '', qty: 1, rate: 0, disc: 0, tax: 0 }],
  taxMode: 'none', inclusive: false, gstSplit: 'intra', discType: 'pct', discount: 0, shipping: 0, paid: 0,
  notes: '', terms: '', showDisc: false,
});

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
  `));
}

export function buildInvoice(s) {
  css();
  const c = computeInvoice(s);
  const m = (n) => esc(money(n, s.currency));
  const page = PAGES[s.page] || PAGES.a4;
  const isQuote = s.kind === 'quote' || s.kind === 'estimate';
  const taxOn = s.taxMode !== 'none';
  const anyDisc = s.items.some((it) => Number(it.disc) > 0);
  const taxName = s.taxMode === 'gst' ? 'GST' : s.taxMode === 'vat' ? 'VAT' : 'Tax';
  const taxIdLabel = s.taxMode === 'gst' ? 'GSTIN' : s.taxMode === 'vat' ? 'VAT No.' : 'Tax ID';
  const meta = [
    [`${KINDS[s.kind]} No.`, s.number], ['Date', fmtDate(s.date)],
    s.kind === 'receipt' ? null : [isQuote ? 'Valid until' : 'Due date', fmtDate(s.due)],
    s.po ? ['PO / Ref.', s.po] : null,
  ].filter((x) => x && x[1]);
  const headLeft = `${s.logo ? `<img class="logo" src="${esc(s.logo)}" alt="">` : ''}<div${s.logo ? ' style="margin-top:12px"' : ''}><div class="biz">${esc(s.fromName || 'Your business')}</div><div class="muted">${lines(s.fromDetails)}</div>${s.fromTax ? `<div class="muted">${taxIdLabel}: ${esc(s.fromTax)}</div>` : ''}</div>`;
  const headRight = `<div class="title">${esc(KINDS[s.kind]).toUpperCase() === 'INVOICE' && taxOn && s.taxMode === 'gst' ? 'Tax Invoice' : esc(KINDS[s.kind])}</div><div class="meta">${meta.map(([a, b]) => `<span>${esc(a)}</span><span>${esc(b)}</span>`).join('')}</div>`;
  const rows = s.items.map((it, i) => {
    const l = c.lines[i];
    return `<tr data-keep><td>${esc(it.desc || '-')}</td><td>${esc(String(Number(it.qty) || 0))}</td><td>${m(Number(it.rate) || 0)}</td>${anyDisc ? `<td>${Number(it.disc) ? `${esc(String(it.disc))}%` : '-'}</td>` : ''}${taxOn ? `<td>${l.rate}%</td>` : ''}<td>${m(l.amount)}</td></tr>`;
  }).join('');
  const tot = [];
  tot.push(['Subtotal', m(c.subtotal)]);
  if (c.discount > 0) tot.push([`Discount${s.discType === 'pct' ? ` (${Number(s.discount)}%)` : ''}`, `−${m(c.discount)}`]);
  if (taxOn && s.inclusive) tot.push([`Taxable amount`, m(c.taxable)]);
  for (const t of c.taxRows) tot.push([t.label, m(t.amount)]);
  if (c.shipping > 0) tot.push(['Shipping', m(c.shipping)]);
  const html = `
    ${s.template === 'modern' ? `<div class="band"><div class="head"><div>${headLeft}</div><div>${headRight}</div></div></div>` : `<div class="head"><div>${headLeft}</div><div>${headRight}</div></div>`}
    <div class="parties" data-keep>
      <div><div class="lbl">${isQuote ? 'Prepared for' : s.kind === 'receipt' ? 'Received from' : 'Bill to'}</div><div class="pname">${esc(s.toName || 'Client name')}</div><div class="muted">${lines(s.toDetails)}</div>${s.toTax ? `<div class="muted">${taxIdLabel}: ${esc(s.toTax)}</div>` : ''}</div>
      <div></div>
    </div>
    <table class="items"><thead><tr data-keep><th>Description</th><th>Qty</th><th>Rate</th>${anyDisc ? '<th>Disc.</th>' : ''}${taxOn ? `<th>${taxName}</th>` : ''}<th>Amount</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="totals" data-keep>
      ${tot.map(([a, b]) => `<div class="row"><span>${esc(a)}</span><span>${b}</span></div>`).join('')}
      <div class="row grand"><span>Total${taxOn && s.inclusive ? ` (incl. ${taxName})` : ''}</span><span>${m(c.total)}</span></div>
      ${!isQuote && c.paid > 0 ? `<div class="row"><span>Amount paid</span><span>−${m(c.paid)}</span></div><div class="row due"><span>${c.balance < 0 ? 'Credit' : 'Balance due'}</span><span>${m(Math.abs(c.balance))}</span></div>` : ''}
    </div>
    <div class="foot">${s.notes ? `<div data-keep><div class="lbl">Notes</div><p>${esc(s.notes)}</p></div>` : ''}${s.terms ? `<div data-keep><div class="lbl">Terms</div><p>${esc(s.terms)}</p></div>` : ''}</div>`;
  const el = h('div', { class: `cdoc inv t-${s.template}`, style: { width: `${page.w / PX}px`, height: 'auto', '--a': s.accent } });
  el.innerHTML = html;
  return { el, calc: c, page };
}

export async function mount(root) {
  ensureDocCss();
  const d = draft('invoice', blank());
  let s = d.data;
  if (!Array.isArray(s.items) || !s.items.length) s.items = blank().items;
  const preview = previewBox({ maxHeight: 760 });
  const summary = h('div', { class: 'cr-meta' });
  const fontsReady = loadFonts(['inter', 'source-serif-4']);

  const margins = () => (s.template === 'modern' ? { top: 0, bottom: 44 } : { top: 52, bottom: 44 });
  const render = () => {
    const { el, calc, page } = buildInvoice(s);
    el.style.minHeight = `${page.h / PX}px`;
    el.style.paddingTop = `${margins().top}px`; el.style.paddingBottom = '44px';
    preview.set([el]);
    summary.textContent = `Total ${money(calc.total, s.currency)}${calc.paid > 0 ? ` · balance ${money(calc.balance, s.currency)}` : ''}`;
  };
  const change = debounce(() => { d.data = s; render(); }, 120);

  const itemRow = (it) => h('div', { class: 'cr-list-body' },
    field('Description', area(it, 'desc', change, { rows: 2, placeholder: 'Item or service' })),
    h('div', { class: 'cr-grid cr-grid3' },
      field('Qty', num(it, 'qty', change, { min: 0, step: 'any' })),
      field('Rate', num(it, 'rate', change, { min: 0, step: 'any' })),
      field('Discount %', num(it, 'disc', change, { min: 0, max: 100, step: 'any' })),
      field('Tax %', num(it, 'tax', change, { min: 0, step: 'any' }))));

  function buildForm() {
    return [
      section('Document', [
        grid(field('Type', pick(s, 'kind', Object.entries(KINDS), () => { if (/^(INV|QUO|EST|REC)-/.test(s.number)) s.number = s.number.replace(/^[A-Z]+/, { invoice: 'INV', quote: 'QUO', estimate: 'EST', receipt: 'REC' }[s.kind]); rebuild(); })),
          field('Number', txt(s, 'number', change)),
          field('Date', txt(s, 'date', change, { type: 'date' })),
          field(s.kind === 'quote' || s.kind === 'estimate' ? 'Valid until' : 'Due date', txt(s, 'due', change, { type: 'date' })),
          field('PO / reference (optional)', txt(s, 'po', change)),
          field('Currency', pick(s, 'currency', CURRENCIES, change))),
        grid3(field('Template', pick(s, 'template', [['classic', 'Classic'], ['modern', 'Modern'], ['minimal', 'Minimal serif']], change)),
          field('Paper', pick(s, 'page', [['a4', 'A4'], ['letter', 'US Letter']], change)),
          field('Accent colour', color(s, 'accent', change))),
      ]),
      section('From (your business)', [
        field('Logo (optional)', imageField(s, 'logo', change, { label: 'Add logo', max: 600 })),
        field('Business name', txt(s, 'fromName', change, { autocomplete: 'organization' })),
        field('Address & contact', area(s, 'fromDetails', change, { placeholder: 'Street, city, postcode\nEmail · phone' })),
        field('Tax ID / GSTIN / VAT no. (optional)', txt(s, 'fromTax', change)),
      ]),
      section('Bill to', [
        field('Client name', txt(s, 'toName', change)),
        field('Address & contact', area(s, 'toDetails', change)),
        field('Client tax ID (optional)', txt(s, 'toTax', change)),
      ]),
      section('Items', listEditor(s.items, { render: itemRow, add: () => ({ desc: '', qty: 1, rate: 0, disc: 0, tax: s.items.at(-1)?.tax || 0 }), addLabel: 'Add item', onChange: change, min: 1 })),
      section('Tax, discount & payment', [
        grid(field('Tax type', pick(s, 'taxMode', [['none', 'No tax'], ['gst', 'GST (India)'], ['vat', 'VAT'], ['sales', 'Sales tax']], change)),
          field('GST split', pick(s, 'gstSplit', [['intra', 'CGST + SGST (same state)'], ['inter', 'IGST (other state)']], change))),
        toggle(s, 'inclusive', 'Rates already include tax', change),
        grid3(field('Overall discount', num(s, 'discount', change, { min: 0, step: 'any' })),
          field('Discount is', pick(s, 'discType', [['pct', 'Percent'], ['amt', 'Fixed amount']], change)),
          field('Shipping', num(s, 'shipping', change, { min: 0, step: 'any' }))),
        field('Amount already paid', num(s, 'paid', change, { min: 0, step: 'any' })),
      ]),
      section('Notes & terms', [
        field('Notes', area(s, 'notes', change, { placeholder: 'Thank you for your business.' })),
        field('Terms / payment details', area(s, 'terms', change, { placeholder: 'Bank details, payment terms...' })),
      ], { open: false }),
    ];
  }

  const formHost = h('div', { class: 'cr-form' });
  function rebuild() { formHost.replaceChildren(...buildForm()); change(); }

  const makePdf = async () => {
    await fontsReady;
    const { el, page } = buildInvoice(s);
    const mg = margins();
    return flowToPdf(el, { pageH: page.h / PX, ...mg, title: `${KINDS[s.kind]} ${s.number}`, author: s.fromName });
  };
  const base = () => safeName(`${KINDS[s.kind]}-${s.number}`, 'invoice');
  const bar = exportBar([
    { label: 'Download PDF', primary: true, icon: 'FileDown', run: async () => [pdfItem(await makePdf(), `${base()}.pdf`)] },
    { label: 'PNG image', icon: 'Image', run: async () => { const pngs = await pdfToPngs(await makePdf(), { scale: 2 }); return { items: pngs.map((b, i) => ({ name: pngs.length > 1 ? `${base()}-p${i + 1}.png` : `${base()}.png`, blob: b })), zipName: `${base()}.zip` }; } },
  ]);
  const reset = button('Start a new one', () => { if (!confirm('Clear this document and start again?')) return; const keep = { fromName: s.fromName, fromDetails: s.fromDetails, fromTax: s.fromTax, logo: s.logo, currency: s.currency, template: s.template, accent: s.accent, page: s.page, taxMode: s.taxMode, gstSplit: s.gstSplit, terms: s.terms }; s = { ...blank(), ...keep }; d.data = s; rebuild(); }, { variant: 'ghost', iconName: 'RotateCcw' });

  root.append(editorLayout(formHost, [preview.el, h('div', { class: 'cr-row' }, summary, h('span', { class: 'grow' }), reset), bar,
    h('p', { class: 'field-hint' }, 'Your draft is saved on this device only. Your business details are kept when you start a new document.')]));
  formHost.replaceChildren(...buildForm());
  await fontsReady.catch(() => {});
  render();
  return () => preview.destroy();
}
