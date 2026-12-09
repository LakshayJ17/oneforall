// Shared editor for the agreement generators (NDA, service, sales, partnership): form, live preview, PDF, Word, text.
import { h, button, icon } from '../../ui.js';
import { PAGES, PX, loadFonts, stack, ensureDocCss, flowToPdf, previewBox } from './_create-doc.js';
import { esc, draft, txt, num, area, pick, toggle, section, grid, field, exportBar, editorLayout, pdfItem, safeName, listEditor, debounce } from './_create-ui.js';
import { AGREEMENTS, CURRENCIES, build, toText, salesTotals, money, blankParty, blankPartner, shareTotal } from './_agreements.mjs';

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  document.head.append(h('style', {}, `
  .agr { font-family: ${stack('source-serif-4')}; font-size: 12.5px; line-height: 1.55; color: #1b1e24; padding: 0 64px; }
  .agr.agr-sans { font-family: ${stack('inter')}; font-size: 12px; }
  .agr h1 { font-size: 20px; font-weight: 700; text-align: center; text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 22px; }
  .agr .agr-p { margin-top: 9px; text-align: justify; }
  .agr .agr-li { display: flex; gap: 8px; margin-top: 5px; padding-left: 22px; text-align: justify; }
  .agr .agr-n { flex: none; min-width: 26px; }
  .agr .agr-cl { margin-top: 16px; }
  .agr h2 { font-size: 13px; font-weight: 700; display: flex; gap: 8px; }
  .agr .agr-sub { display: flex; gap: 8px; margin-top: 7px; text-align: justify; }
  .agr .agr-sub > div { flex: 1; min-width: 0; }
  .agr .agr-sub .agr-li { padding-left: 0; }
  .agr .agr-indent { padding-left: 34px; }
  .agr table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11.5px; }
  .agr th, .agr td { border: 1px solid #b9bec8; padding: 6px 8px; text-align: right; vertical-align: top; }
  .agr th { background: #f1f3f6; font-weight: 700; }
  .agr th:first-child, .agr td:first-child { text-align: left; }
  .agr .agr-foot td { font-weight: 700; }
  .agr .agr-signed { margin-top: 26px; }
  .agr .agr-signs { display: grid; grid-template-columns: 1fr 1fr; gap: 26px 40px; margin-top: 16px; }
  .agr .agr-sign h3 { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 8px; }
  .agr .agr-sign div { margin-top: 12px; }
  .agr .agr-sign div:first-of-type { margin-top: 0; font-weight: 600; }
  .agr .agr-wit { margin-top: 26px; }
  .agr .agr-wit div { margin-top: 12px; }
  `));
}

/** Render one paragraph (string, lettered list or the goods table) as HTML. */
function paraHtml(p, m, cls = 'agr-p') {
  if (typeof p === 'string') return `<p class="${cls}">${esc(p)}</p>`;
  if (p.table) {
    const tb = m.table;
    if (!tb) return '';
    return `<table><thead><tr>${tb.head.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${tb.rows.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}${tb.foot.map(([l, v]) => `<tr class="agr-foot"><td colspan="${tb.head.length - 1}">${esc(l)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`;
  }
  return `${p.text ? `<p class="${cls}">${esc(p.text)}</p>` : ''}${p.items.map((it, i) => `<div class="agr-li"><span class="agr-n">(${LETTERS[i]})</span><span>${esc(it)}</span></div>`).join('')}`;
}

/** Clause numbering: a clause with more than one numbered paragraph gets 1.1, 1.2...; lists and tables are not numbered. */
function numbered(cl) {
  const out = []; let n = 0;
  const multi = cl.paras.filter((p) => typeof p === 'string' || (p.text && !p.table)).length > 1;
  for (const p of cl.paras) {
    if (multi && (typeof p === 'string' || p.text)) { n++; out.push({ p, n }); } else out.push({ p, n: 0 });
  }
  return out;
}

export function buildDoc(kind, s) {
  css();
  const m = build(kind, s);
  const page = PAGES[s.page] || PAGES.a4;
  const el = h('div', { class: `cdoc agr${s.style === 'sans' ? ' agr-sans' : ''}`, style: { width: `${page.w / PX}px`, height: 'auto' } });
  let html = `<h1>${esc(m.title)}</h1>${m.intro.map((p) => paraHtml(p, m)).join('')}`;
  m.clauses.forEach((cl, ci) => {
    const parts = numbered(cl).map(({ p, n }) => {
      if (!n) return `<div class="agr-indent">${paraHtml(p, m)}</div>`;
      const text = typeof p === 'string' ? p : p.text;
      const items = typeof p === 'string' ? '' : p.items.map((it, i) => `<div class="agr-li"><span class="agr-n">(${LETTERS[i]})</span><span>${esc(it)}</span></div>`).join('');
      return `<div class="agr-sub"><span class="agr-n">${ci + 1}.${n}</span><div>${esc(text)}${items}</div></div>`;
    });
    // Keep the heading with its first paragraph.
    html += `<div class="agr-cl"><div data-keep><h2><span>${ci + 1}.</span><span>${esc(cl.heading)}</span></h2>${parts[0] || ''}</div>${parts.slice(1).join('')}</div>`;
  });
  html += '<p class="agr-p agr-signed">Signed by the parties on the dates shown below.</p>';
  html += `<div class="agr-signs">${m.signers.map((sg) => `<div class="agr-sign" data-keep><h3>${esc(sg.heading)}</h3>${sg.lines.map((l) => `<div>${esc(l)}</div>`).join('')}</div>`).join('')}</div>`;
  if (m.witnesses) html += '<div class="agr-wit" data-keep><h3 style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px">Witnesses</h3><div>1. Name: ______________________  Signature: ______________________</div><div>2. Name: ______________________  Signature: ______________________</div></div>';
  el.innerHTML = html;
  return { el, page, m };
}

/** Word (.docx) version of the same document. */
export async function buildDocx(kind, s) {
  const { Document, Packer, Paragraph, TextRun, AlignmentType, Table, TableRow, TableCell, WidthType, BorderStyle, convertMillimetersToTwip } = await import('docx');
  const m = build(kind, s);
  const font = s.style === 'sans' ? 'Calibri' : 'Georgia';
  const size = 22;
  const R = (text, o = {}) => new TextRun({ text, font, size, ...o });
  const out = [];
  const P = (children, o = {}) => out.push(new Paragraph({ children, spacing: { before: 120, after: 0, line: 300 }, alignment: AlignmentType.JUSTIFIED, ...o }));
  const items = (p, left) => p.items.forEach((it, i) => P([R(`(${LETTERS[i]})\t${it}`)], { indent: { left: left + 400, hanging: 400 }, tabStops: [{ type: 'left', position: left + 400 }], spacing: { before: 60, line: 300 } }));
  const table = () => {
    const tb = m.table; if (!tb) return;
    const border = { style: BorderStyle.SINGLE, size: 4, color: 'B9BEC8' };
    const borders = { top: border, bottom: border, left: border, right: border };
    const cell = (text, { bold = false, right = false, span = 1 } = {}) => new TableCell({ columnSpan: span, borders, margins: { top: 60, bottom: 60, left: 100, right: 100 },
      children: [new Paragraph({ alignment: right ? AlignmentType.RIGHT : AlignmentType.LEFT, children: [R(text, { bold, size: 20 })] })] });
    const rows = [
      new TableRow({ tableHeader: true, children: tb.head.map((x, i) => cell(x, { bold: true, right: i > 0 })) }),
      ...tb.rows.map((r) => new TableRow({ children: r.map((x, i) => cell(x, { right: i > 0 })) })),
      ...tb.foot.map(([l, v]) => new TableRow({ children: [cell(l, { bold: true, span: tb.head.length - 1 }), cell(v, { bold: true, right: true })] })),
    ];
    out.push(new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }));
  };
  P([R(m.title.toUpperCase(), { bold: true, size: 32 })], { alignment: AlignmentType.CENTER, spacing: { after: 240 } });
  for (const p of m.intro) {
    if (typeof p === 'string') P([R(p)]);
    else { if (p.text) P([R(p.text)]); items(p, 0); }
  }
  m.clauses.forEach((cl, ci) => {
    P([R(`${ci + 1}.\t${cl.heading}`, { bold: true })], { spacing: { before: 280, line: 300 }, keepNext: true, tabStops: [{ type: 'left', position: 560 }], alignment: AlignmentType.LEFT });
    for (const { p, n } of numbered(cl)) {
      if (p.table) { table(); continue; }
      if (n) {
        const text = typeof p === 'string' ? p : p.text;
        P([R(`${ci + 1}.${n}\t${text}`)], { indent: { left: 560, hanging: 560 }, tabStops: [{ type: 'left', position: 560 }] });
        if (typeof p !== 'string') items(p, 560);
      } else if (typeof p === 'string') P([R(p)], { indent: { left: 560 } });
      else { if (p.text) P([R(p.text)], { indent: { left: 560 } }); items(p, 560); }
    }
  });
  P([R('Signed by the parties on the dates shown below.')], { spacing: { before: 360 } });
  for (const sg of m.signers) {
    P([R(sg.heading.toUpperCase(), { bold: true, size: 20 })], { spacing: { before: 360 }, keepNext: true });
    sg.lines.forEach((l, i) => P([R(l, { bold: i === 0 })], { spacing: { before: i ? 200 : 80 }, keepNext: i < sg.lines.length - 1, alignment: AlignmentType.LEFT }));
  }
  if (m.witnesses) {
    P([R('WITNESSES', { bold: true, size: 20 })], { spacing: { before: 360 }, keepNext: true });
    for (const i of [1, 2]) P([R(`${i}. Name: ______________________  Signature: ______________________`)], { spacing: { before: 200 }, alignment: AlignmentType.LEFT });
  }
  const letter = s.page === 'letter';
  const mg = convertMillimetersToTwip(22);
  const doc = new Document({ creator: 'OneForAll', title: m.title, sections: [{ properties: { page: { size: { width: convertMillimetersToTwip(letter ? 215.9 : 210), height: convertMillimetersToTwip(letter ? 279.4 : 297) }, margin: { top: mg, bottom: mg, left: mg, right: mg } } }, children: out }] });
  return Packer.toBlob(doc);
}

/* ------------------------------------------------------------------ */
/* Editor                                                              */
/* ------------------------------------------------------------------ */

function partyForm(p, role, change, rebuild) {
  const company = p.kind !== 'individual';
  return [
    grid(field(`${role} name`, txt(p, 'name', change, { placeholder: company ? 'Registered business name' : 'Full name' })),
      field('Type', pick(p, 'kind', [['company', 'Company'], ['business', 'Firm, LLP or other business'], ['individual', 'Individual']], rebuild))),
    grid(field(company ? 'Registered in' : 'Resident in (optional)', txt(p, 'reg', change, { placeholder: 'e.g. India, Delaware, England and Wales' })),
      company ? field('Registration number (optional)', txt(p, 'regNo', change, { placeholder: 'e.g. CIN, company number' })) : h('span')),
    field('Address', area(p, 'address', change, { rows: 2 })),
    company ? grid(field('Signing person', txt(p, 'signer', change, { placeholder: 'Name of the person who signs' })), field('Their title', txt(p, 'signerTitle', change, { placeholder: 'e.g. Director, CEO, Founder' }))) : null,
  ];
}

function lawForm(s, change) {
  return [
    grid(field('Governing law', txt(s, 'law', change, { placeholder: 'e.g. India, the State of California' })),
      field('City for disputes', txt(s, 'venue', change, { placeholder: 'e.g. Mumbai, London' }))),
    field('How disputes are resolved', pick(s, 'disputes', [['courts', 'Courts of that city'], ['mediation', 'Negotiation, then mediation, then courts'], ['arbitration', 'Negotiation, then arbitration']], change)),
  ];
}

function termsForm(kind, s, change, rebuild) {
  if (kind === 'nda') {
    return [
      field('Type of NDA', pick(s, 'mutual', [['mutual', 'Mutual (both parties share information)'], ['one-way', 'One-way (only the first party shares)']], rebuild)),
      field('Purpose of sharing information', txt(s, 'purpose', change, { placeholder: 'e.g. evaluating a possible investment in the company' }), 'Completes the sentence "for the purpose of ...".'),
      grid(field('Covers information shared for (years)', num(s, 'termYears', change, { min: 1, max: 20 })), field('Stays confidential for (years after)', num(s, 'survivalYears', change, { min: 1, max: 20 }))),
      field('Return or destroy information within (days)', num(s, 'returnDays', change, { min: 1, max: 90 })),
      toggle(s, 'tradeSecrets', 'Trade secrets stay confidential for as long as they are trade secrets', change),
      toggle(s, 'nonSolicit', 'Add a no-poaching clause (no hiring the other side\'s staff)', rebuild),
      s.nonSolicit ? field('No-poaching period (months after)', num(s, 'nonSolicitMonths', change, { min: 1, max: 36 })) : null,
    ];
  }
  if (kind === 'service') {
    return [
      field('Services', area(s, 'services', change, { rows: 4, placeholder: 'One service per line' })),
      field('Deliverables (optional)', area(s, 'deliverables', change, { rows: 3, placeholder: 'One deliverable per line' })),
      grid(field('Start date', txt(s, 'start', change, { type: 'date' })), field('Ends', pick(s, 'endType', [['completion', 'When the work is done'], ['date', 'On a fixed date'], ['ongoing', 'Ongoing until cancelled']], rebuild))),
      s.endType === 'date' ? field('End date', txt(s, 'end', change, { type: 'date' })) : null,
      grid(field('Fee type', pick(s, 'feeModel', [['fixed', 'Fixed project fee'], ['hourly', 'Hourly rate'], ['monthly', 'Monthly retainer']], rebuild)), field('Currency', pick(s, 'currency', CURRENCIES, change))),
      grid(field(s.feeModel === 'hourly' ? 'Hourly rate' : s.feeModel === 'monthly' ? 'Monthly fee' : 'Total fee', num(s, 'fee', change, { min: 0, step: 'any' })),
        s.feeModel === 'hourly' ? field('Monthly hour cap (0 = none)', num(s, 'hourCap', change, { min: 0 }))
          : s.feeModel === 'fixed' ? field('Invoicing', pick(s, 'schedule', [['deposit', 'Deposit, then balance on completion'], ['advance', 'Full fee up front'], ['completion', 'Full fee on completion']], rebuild)) : h('span')),
      s.feeModel === 'fixed' && s.schedule === 'deposit' ? field('Deposit (%)', num(s, 'deposit', change, { min: 0, max: 100 })) : null,
      grid(field('Invoices due within (days)', num(s, 'invoiceDays', change, { min: 0, max: 120 })), field('Notice to end the agreement (days)', num(s, 'noticeDays', change, { min: 0, max: 180 }))),
      field('Who owns the work', pick(s, 'ip', [['client', 'Client owns it after paying'], ['provider', 'Service Provider owns it, Client gets a licence']], change)),
      toggle(s, 'taxExtra', 'Fees are plus tax (GST, VAT, sales tax)', change),
      toggle(s, 'lateFee', 'Charge interest on late payments', rebuild),
      s.lateFee ? field('Late interest (% per month)', num(s, 'lateRate', change, { min: 0, max: 10, step: 'any' })) : null,
      toggle(s, 'expenses', 'Client pays approved expenses', change),
      toggle(s, 'confidentiality', 'Confidentiality clause', change),
      toggle(s, 'liabilityCap', 'Limit liability to 12 months of fees', change),
      toggle(s, 'nonSolicit', 'No-poaching clause', change),
    ];
  }
  if (kind === 'sales') {
    const totalEl = h('div', { class: 'cr-meta' });
    const showTotal = () => { totalEl.textContent = `Total price: ${money(salesTotals(s).total, s.currency)}`; };
    showTotal();
    const ch = () => { showTotal(); change(); };
    const row = (it) => h('div', { class: 'cr-list-body' },
      field('Description of goods', txt(it, 'desc', ch, { placeholder: 'Product, model, colour, condition' })),
      h('div', { class: 'cr-grid' }, field('Quantity', num(it, 'qty', ch, { min: 0, step: 'any' })), field('Unit price', num(it, 'price', ch, { min: 0, step: 'any' }))));
    return [
      field('Currency', pick(s, 'currency', CURRENCIES, ch)),
      listEditor(s.items, { render: row, add: () => ({ desc: '', qty: 1, price: 0 }), addLabel: 'Add goods', onChange: ch, min: 1 }),
      grid(field('Delivery charge (0 = free)', num(s, 'deliveryCharge', ch, { min: 0, step: 'any' })), h('span')),
      totalEl,
      toggle(s, 'taxIncluded', 'Prices include tax', change),
      grid(field('Payment', pick(s, 'payment', [['deposit', 'Deposit, balance on delivery'], ['advance', 'Full payment before delivery'], ['delivery', 'Full payment on delivery'], ['credit', 'Pay within days after delivery']], rebuild)),
        s.payment === 'deposit' ? field('Deposit (%)', num(s, 'deposit', change, { min: 0, max: 100 })) : s.payment === 'credit' ? field('Days to pay', num(s, 'creditDays', change, { min: 1, max: 180 })) : h('span')),
      field('Payment method', txt(s, 'payMethod', change, { placeholder: 'bank transfer' })),
      grid(field('Delivery', pick(s, 'deliveryBy', [['seller', 'Seller delivers'], ['buyer', 'Buyer collects']], change)), field('Delivery date', txt(s, 'deliveryDate', change, { type: 'date' }))),
      field('Delivery or collection address', area(s, 'deliveryPlace', change, { rows: 2 })),
      grid(field('Inspection period (days)', num(s, 'inspectDays', change, { min: 0, max: 60 })), field('Buyer owns the goods', pick(s, 'title', [['payment', 'After full payment'], ['delivery', 'On delivery']], change))),
      grid(field('Warranty', pick(s, 'warranty', [['months', 'Seller warranty against defects'], ['none', 'Sold as is']], rebuild)), s.warranty === 'months' ? field('Warranty (months)', num(s, 'warrantyMonths', change, { min: 1, max: 120 })) : h('span')),
      toggle(s, 'liabilityCap', 'Limit the Seller\'s liability to the price', change),
    ];
  }
  // partnership
  const shareEl = h('div', { class: 'cr-meta' });
  const showShare = () => { const tot = shareTotal(s); shareEl.textContent = `Profit shares add up to ${tot}%${tot === 100 ? '.' : '. They should add up to 100%.'}`; shareEl.classList.toggle('cr-warn', tot !== 100); };
  showShare();
  const ch = () => { showShare(); change(); };
  const row = (p) => h('div', { class: 'cr-list-body' },
    field('Partner name', txt(p, 'name', ch)),
    field('Address', txt(p, 'address', ch)),
    h('div', { class: 'cr-grid' }, field(`Capital (${s.currency})`, num(p, 'capital', ch, { min: 0, step: 'any' })), field('Profit share (%)', num(p, 'share', ch, { min: 0, max: 100, step: 'any' }))));
  return [
    field('Partnership name', txt(s, 'firm', change, { placeholder: 'e.g. Mehta & Nair Design Studio' })),
    field('Business of the partnership', txt(s, 'business', change, { placeholder: 'e.g. running a cafe in Pune' }), 'Completes the sentence "The business of the Firm is ...".'),
    field('Principal place of business', area(s, 'place', change, { rows: 2 })),
    grid(field('Start date', txt(s, 'start', change, { type: 'date' })), field('Duration', pick(s, 'duration', [['will', 'Until dissolved'], ['fixed', 'Until a fixed date']], rebuild))),
    s.duration === 'fixed' ? field('End date', txt(s, 'end', change, { type: 'date' })) : null,
    field('Currency', pick(s, 'currency', CURRENCIES, rebuild)),
    h('h4', { class: 'cr-sub' }, 'Partners'),
    listEditor(s.partners, { render: row, add: () => ({ ...blankPartner(), share: 0 }), addLabel: 'Add partner', onChange: ch, min: 2 }),
    shareEl,
    grid(field('Ordinary decisions', pick(s, 'decisions', [['majority', 'Majority of partners'], ['shares', 'Majority by profit share'], ['unanimous', 'All partners']], change)),
      field('Bank payments approved by', pick(s, 'bank', [['any', 'Any one partner'], ['two', 'Any two partners'], ['all', 'All partners']], change))),
    grid(field('All partners must approve spending over', num(s, 'spendLimit', change, { min: 0, step: 'any' })), field('Financial year ends on', txt(s, 'fyEnd', change, { placeholder: '31 March' }))),
    grid(field('Notice to leave (days)', num(s, 'withdrawalDays', change, { min: 0, max: 365 })), field('Pay out a leaving partner within (months)', num(s, 'payoutMonths', change, { min: 0, max: 60 }))),
    toggle(s, 'remuneration', 'Partners may be paid a salary if all agree', change),
    toggle(s, 'nonCompete', 'Partners may not run a competing business', change),
  ];
}

/**
 * Mount an agreement generator. kind: 'nda' | 'service' | 'sales' | 'partnership'.
 */
export async function mountAgreement(root, kind) {
  ensureDocCss();
  const A = AGREEMENTS[kind];
  const blank = A.blank;
  const d = draft(`agreement-${kind}`, blank());
  let s = d.data;
  const fresh = blank();
  for (const k of Object.keys(fresh)) if (s[k] === undefined || typeof s[k] !== typeof fresh[k]) s[k] = structuredClone(fresh[k]);
  for (const k of ['a', 'b']) if (s[k]) s[k] = { ...blankParty(), ...s[k] };
  const preview = previewBox({ maxHeight: 780 });
  const fontsReady = loadFonts(['inter', 'source-serif-4']);
  const info = h('div', { class: 'cr-meta' });

  const render = () => {
    const { el, page, m } = buildDoc(kind, s);
    el.style.minHeight = `${page.h / PX}px`; el.style.paddingTop = '56px'; el.style.paddingBottom = '56px';
    preview.set([el]);
    info.textContent = [m.missing ? `${m.missing} blank${m.missing === 1 ? '' : 's'} in [brackets] still to fill in.` : 'All fields are filled in.', ...m.warnings].join(' ');
    info.classList.toggle('cr-warn', !!m.warnings.length);
  };
  const change = debounce(() => { d.data = s; render(); }, 150);
  const formHost = h('div', { class: 'cr-form' });
  const rebuild = () => { formHost.replaceChildren(...buildForm()); change(); };

  function buildForm() {
    const [ra, rb] = A.roles(s);
    return [
      section('Document', [
        grid(field('Date of agreement', txt(s, 'date', change, { type: 'date' })), field('Paper', pick(s, 'page', [['a4', 'A4'], ['letter', 'US Letter']], change))),
        field('Font', pick(s, 'style', [['serif', 'Serif (traditional)'], ['sans', 'Sans-serif (modern)']], change)),
      ]),
      ...(kind === 'partnership' ? [] : [
        section(ra, partyForm(s.a, ra, change, rebuild)),
        section(rb, partyForm(s.b, rb, change, rebuild)),
      ]),
      section(kind === 'partnership' ? 'Partnership and partners' : 'Terms', termsForm(kind, s, change, rebuild)),
      section('Law and disputes', lawForm(s, change)),
      section('Extras', [
        toggle(s, 'witnesses', 'Add lines for two witnesses', change),
        field('Additional terms (optional)', area(s, 'extra', change, { rows: 4, placeholder: 'Anything else the parties agreed. Leave a blank line between paragraphs.' })),
      ], { open: false }),
    ];
  }

  const base = () => safeName(`${A.title} ${kind === 'partnership' ? s.firm : [s.a?.name, s.b?.name].filter(Boolean).join(' and ')}`).replace(/\s+/g, '-');
  const makePdf = async () => { await fontsReady; const { el, page, m } = buildDoc(kind, s); return flowToPdf(el, { pageH: page.h / PX, top: 56, bottom: 56, title: m.title, author: 'OneForAll', subject: m.title }); };
  const bar = exportBar([
    { label: 'Download PDF', primary: true, icon: 'FileDown', run: async () => [pdfItem(await makePdf(), `${base()}.pdf`)] },
    { label: 'Word (.docx)', icon: 'FileText', run: async () => [{ name: `${base()}.docx`, blob: await buildDocx(kind, s) }] },
    { label: 'Plain text', icon: 'FileType', run: async () => [{ name: `${base()}.txt`, blob: new Blob([toText(build(kind, s))], { type: 'text/plain' }) }] },
  ]);
  const tools = h('div', { class: 'cr-row' },
    button('Load example', () => { if (!confirm('Replace what you have with the example?')) return; s = A.sample(); d.data = s; rebuild(); }, { variant: 'ghost', iconName: 'Sparkles' }),
    button('Clear', () => { if (!confirm('Clear everything?')) return; s = blank(); d.data = s; rebuild(); }, { variant: 'ghost', iconName: 'Trash2' }));
  const note = h('div', { class: 'note' }, icon('Scale', 16), h('span', {},
    'This is a general template, not legal advice. Laws differ between countries and states, and some agreements need stamp duty, notarisation or registration to be valid or enforceable (for example, stamp paper in India). For important deals, ask a lawyer to review it.'));

  root.append(note, editorLayout(formHost, [preview.el, info, bar, tools, h('p', { class: 'field-hint' }, 'Your draft is saved automatically on this device. Nothing is uploaded.')]));
  formHost.replaceChildren(...buildForm());
  await fontsReady.catch(() => {});
  render();
  return () => preview.destroy();
}
