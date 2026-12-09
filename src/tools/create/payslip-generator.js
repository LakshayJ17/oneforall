// Payslip Generator: company + employee + earnings/deductions -> payslip PDF/PNG (real text, same engine as invoices).
import { h, button } from '../../ui.js';
import { PAGES, PX, loadFonts, stack, ensureDocCss, flowToPdf, previewBox, pdfToPngs } from './_create-doc.js';
import { esc, draft, txt, num, area, pick, color, toggle, section, grid, field, imageField, exportBar, editorLayout, pdfItem, safeName, listEditor, debounce } from './_create-ui.js';
import { computePayslip, monthLabel, daysInMonth, nextMonth } from './_payslip-calc.mjs';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'SGD', 'AED', 'SAR', 'NZD', 'ZAR', 'PKR', 'BDT', 'LKR', 'NPR', 'NGN', 'KES', 'MYR', 'PHP', 'IDR', 'JPY'];
const thisMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

const blank = () => ({
  page: 'a4', accent: '#1f3a5f', currency: 'INR', roundWhole: true,
  logo: '', company: '', companyAddress: '',
  month: thisMonth(), payDate: '', workingDays: daysInMonth(thisMonth()), paidDays: daysInMonth(thisMonth()), prorate: true,
  name: '', empId: '', designation: '', department: '', joined: '', location: '', taxId: '', pfNo: '', bank: '', account: '',
  earnings: [{ label: 'Basic salary', amount: 0 }, { label: 'House rent allowance (HRA)', amount: 0 }, { label: 'Special allowance', amount: 0 }],
  deductions: [{ label: 'Provident fund (PF)', amount: 0 }, { label: 'Professional tax', amount: 0 }, { label: 'Income tax (TDS)', amount: 0 }],
  note: 'This is a computer-generated payslip and does not need a signature.', signature: false,
});
const SAMPLE = () => ({
  ...blank(), company: 'Lumen Health Private Limited', companyAddress: '12 MG Road, Bengaluru 560001, India', month: '2026-11', payDate: '2026-11-30', workingDays: 30, paidDays: 29,
  name: 'Priya Sharma', empId: 'LH-0042', designation: 'Software Engineer', department: 'Engineering', joined: '2025-04-01', location: 'Bengaluru', taxId: 'ABCDE1234F', pfNo: '100200300400', bank: 'HDFC Bank', account: 'XXXXXX4321',
  earnings: [{ label: 'Basic salary', amount: 40000 }, { label: 'House rent allowance (HRA)', amount: 16000 }, { label: 'Special allowance', amount: 14000 }, { label: 'Performance bonus', amount: 0 }],
  deductions: [{ label: 'Provident fund (PF)', amount: 1800 }, { label: 'Professional tax', amount: 200 }, { label: 'Income tax (TDS)', amount: 4500 }],
});

function fmt(n, currency, d) {
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency, minimumFractionDigits: d, maximumFractionDigits: d }).format(n).replace(/ /g, ' ');
  } catch { return `${currency} ${Number(n).toFixed(d)}`; }
}
function fmtDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : String(iso || '');
}

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  document.head.append(h('style', {}, `
  .ps { --a: #1f3a5f; font-family: ${stack('inter')}; font-size: 12px; color: #1b1e24; padding: 0 52px; }
  .ps .ps-head { display: flex; align-items: center; gap: 18px; padding-bottom: 16px; border-bottom: 2px solid var(--a); }
  .ps .ps-logo { height: 54px; width: auto; max-width: 160px; object-fit: contain; }
  .ps .ps-co { flex: 1; min-width: 0; } .ps .ps-co b { display: block; font-size: 17px; } .ps .ps-co span { color: #5d6472; white-space: pre-wrap; }
  .ps .ps-title { text-align: right; } .ps .ps-title b { display: block; font-size: 18px; color: var(--a); } .ps .ps-title span { color: #5d6472; }
  .ps .ps-emp { display: grid; grid-template-columns: 1fr 1fr; gap: 0 32px; margin-top: 18px; }
  .ps .ps-row { display: flex; justify-content: space-between; gap: 12px; padding: 5px 0; border-bottom: 1px solid #eceef2; }
  .ps .ps-row span:first-child { color: #5d6472; } .ps .ps-row span:last-child { font-weight: 600; text-align: right; }
  .ps .ps-tables { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 22px; }
  .ps table { width: 100%; border-collapse: collapse; }
  .ps th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .6px; color: #fff; background: var(--a); padding: 7px 9px; }
  .ps th:last-child, .ps td:last-child { text-align: right; }
  .ps td { padding: 7px 9px; border-bottom: 1px solid #eceef2; }
  .ps .ps-tot td { font-weight: 700; border-top: 1.5px solid #1b1e24; border-bottom: 0; }
  .ps .ps-net { margin-top: 22px; background: #f3f5f8; border-left: 4px solid var(--a); padding: 14px 16px; display: flex; justify-content: space-between; align-items: center; gap: 16px; }
  .ps .ps-net b { font-size: 20px; } .ps .ps-net span { color: #5d6472; }
  .ps .ps-words { margin-top: 8px; color: #3d4350; }
  .ps .ps-sum { margin-top: 10px; color: #5d6472; }
  .ps .ps-sign { display: flex; justify-content: space-between; margin-top: 56px; color: #3d4350; }
  .ps .ps-sign div { border-top: 1px solid #1b1e24; padding-top: 6px; min-width: 180px; text-align: center; }
  .ps .ps-note { margin-top: 28px; text-align: center; color: #7a8190; font-size: 11px; }
  `));
}

export function buildPayslip(s) {
  css();
  const page = PAGES[s.page] || PAGES.a4;
  const c = computePayslip(s);
  const cur = s.currency; const d = c.decimals;
  const el = h('div', { class: 'cdoc ps', style: { width: `${page.w / PX}px`, height: 'auto', '--a': s.accent } });
  const emp = [
    ['Employee name', s.name], ['Employee ID', s.empId], ['Designation', s.designation], ['Department', s.department],
    ['Date of joining', fmtDay(s.joined)], ['Location', s.location], ['Tax ID (PAN)', s.taxId], ['PF / UAN no.', s.pfNo],
    ['Bank', s.bank], ['Account no.', s.account], ['Working days', String(c.working)], ['Paid days', String(c.paid)],
  ].filter(([, v]) => String(v || '').trim());
  if (c.lop > 0) emp.push(['Loss of pay days', String(c.lop)]);
  const rows = (list, total, label) => {
    const n = Math.max(c.earnings.length, c.deductions.length);
    const body = list.map((r) => `<tr><td>${esc(r.label || '-')}</td><td>${esc(fmt(r.amount, cur, d))}</td></tr>`).join('')
      + Array.from({ length: n - list.length }, () => '<tr><td>&nbsp;</td><td></td></tr>').join('');
    return `${body}<tr class="ps-tot"><td>${label}</td><td>${esc(fmt(total, cur, d))}</td></tr>`;
  };
  el.innerHTML = `
    <div class="ps-head">${s.logo ? `<img class="ps-logo" src="${esc(s.logo)}" alt="">` : ''}
      <div class="ps-co"><b>${esc(s.company || 'Company name')}</b><span>${esc(s.companyAddress)}</span></div>
      <div class="ps-title"><b>Payslip</b><span>${esc(monthLabel(s.month))}</span>${s.payDate ? `<br><span>Paid on ${esc(fmtDay(s.payDate))}</span>` : ''}</div></div>
    <div class="ps-emp">${emp.map(([k, v]) => `<div class="ps-row"><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}</div>
    <div class="ps-tables">
      <table><thead><tr><th>Earnings</th><th>Amount</th></tr></thead><tbody>${rows(c.earnings, c.gross, 'Gross earnings')}</tbody></table>
      <table><thead><tr><th>Deductions</th><th>Amount</th></tr></thead><tbody>${rows(c.deductions, c.totalDed, 'Total deductions')}</tbody></table>
    </div>
    <div class="ps-net" data-keep><span>Net pay${c.factor < 1 ? ` (for ${c.paid} of ${c.working} days)` : ''}</span><b>${esc(fmt(c.net, cur, d))}</b></div>
    <div class="ps-words">${esc(c.words)}</div>
    <div class="ps-sum">Gross earnings ${esc(fmt(c.gross, cur, d))} - Total deductions ${esc(fmt(c.totalDed, cur, d))} = Net pay ${esc(fmt(c.net, cur, d))}</div>
    ${s.signature ? '<div class="ps-sign" data-keep><div>Employee signature</div><div>Authorised signatory</div></div>' : ''}
    ${String(s.note || '').trim() ? `<div class="ps-note">${esc(s.note.trim())}</div>` : ''}`;
  return { el, page, calc: c };
}

export async function mount(root) {
  ensureDocCss();
  const d = draft('payslip', blank());
  let s = d.data;
  const fresh = blank();
  for (const k of Object.keys(fresh)) if (s[k] === undefined || typeof s[k] !== typeof fresh[k]) s[k] = structuredClone(fresh[k]);
  const preview = previewBox({ maxHeight: 760 });
  const fontsReady = loadFonts(['inter']);
  const summary = h('div', { class: 'cr-meta' });

  const render = () => {
    const { el, page, calc } = buildPayslip(s);
    el.style.minHeight = `${page.h / PX}px`; el.style.paddingTop = '48px'; el.style.paddingBottom = '48px';
    preview.set([el]);
    summary.textContent = `Net pay ${fmt(calc.net, s.currency, calc.decimals)}${calc.net < 0 ? '. Deductions are larger than earnings.' : ''}`;
    summary.classList.toggle('cr-warn', calc.net < 0);
  };
  const change = debounce(() => { d.data = s; render(); }, 120);
  const formHost = h('div', { class: 'cr-form' });
  const rebuild = () => { formHost.replaceChildren(...buildForm()); change(); };
  const lineRow = (r) => h('div', { class: 'cr-list-body' }, h('div', { class: 'cr-grid' },
    field('Name', txt(r, 'label', change)), field(`Amount (${s.currency})`, num(r, 'amount', change, { min: 0, step: 'any' }))));

  function buildForm() {
    return [
      section('Company', [
        field('Logo (optional)', imageField(s, 'logo', change, { label: 'Add logo', max: 600 })),
        field('Company name', txt(s, 'company', change, { autocomplete: 'organization' })),
        field('Address', area(s, 'companyAddress', change, { rows: 2 })),
      ]),
      section('Pay period', [
        grid(field('Month', txt(s, 'month', () => { s.workingDays = daysInMonth(s.month); s.paidDays = s.workingDays; rebuild(); }, { type: 'month' })), field('Pay date (optional)', txt(s, 'payDate', change, { type: 'date' }))),
        grid(field('Working days', num(s, 'workingDays', change, { min: 0, max: 31, step: 'any' })), field('Paid days', num(s, 'paidDays', change, { min: 0, max: 31, step: 'any' }))),
        toggle(s, 'prorate', 'Reduce earnings for unpaid days (loss of pay)', change),
        grid(field('Currency', pick(s, 'currency', CURRENCIES, rebuild)), field('Paper', pick(s, 'page', [['a4', 'A4'], ['letter', 'US Letter']], change))),
        toggle(s, 'roundWhole', 'Round amounts to whole numbers', change),
      ]),
      section('Employee', [
        grid(field('Name', txt(s, 'name', change)), field('Employee ID', txt(s, 'empId', change)),
          field('Designation', txt(s, 'designation', change)), field('Department', txt(s, 'department', change)),
          field('Date of joining', txt(s, 'joined', change, { type: 'date' })), field('Location', txt(s, 'location', change)),
          field('Tax ID (PAN, SSN...)', txt(s, 'taxId', change)), field('PF / UAN number', txt(s, 'pfNo', change)),
          field('Bank', txt(s, 'bank', change)), field('Account number', txt(s, 'account', change, { placeholder: 'e.g. XXXXXX4321' }))),
        h('p', { class: 'field-hint' }, 'Empty fields are left off the payslip.'),
      ]),
      section('Earnings (full month)', listEditor(s.earnings, { render: lineRow, add: () => ({ label: '', amount: 0 }), addLabel: 'Add earning', onChange: change, min: 1 })),
      section('Deductions', listEditor(s.deductions, { render: lineRow, add: () => ({ label: '', amount: 0 }), addLabel: 'Add deduction', onChange: change })),
      section('Design and footer', [
        field('Accent colour', color(s, 'accent', change)),
        field('Footer note', txt(s, 'note', change)),
        toggle(s, 'signature', 'Add signature lines', change),
      ], { open: false }),
    ];
  }

  const base = () => safeName(`payslip ${s.name || 'employee'} ${s.month}`).replace(/\s+/g, '-');
  const makePdf = async () => { await fontsReady; const { el, page } = buildPayslip(s); return flowToPdf(el, { pageH: page.h / PX, top: 48, bottom: 48, title: `Payslip ${monthLabel(s.month)}${s.name ? `: ${s.name}` : ''}`, author: s.company }); };
  const bar = exportBar([
    { label: 'Download PDF', primary: true, icon: 'FileDown', run: async () => [pdfItem(await makePdf(), `${base()}.pdf`)] },
    { label: 'PNG image', icon: 'Image', run: async () => { const pngs = await pdfToPngs(await makePdf(), { scale: 2 }); return { items: pngs.map((b, i) => ({ name: pngs.length > 1 ? `${base()}-p${i + 1}.png` : `${base()}.png`, blob: b })), zipName: `${base()}.zip` }; } },
  ]);
  const tools = h('div', { class: 'cr-row' },
    summary, h('span', { class: 'grow' }),
    button('Next month', () => { s.month = nextMonth(s.month); s.workingDays = daysInMonth(s.month); s.paidDays = s.workingDays; s.payDate = ''; rebuild(); }, { variant: 'ghost', iconName: 'CalendarPlus' }),
    button('Load example', () => { if (!confirm('Replace what you have with the example?')) return; s = SAMPLE(); d.data = s; rebuild(); }, { variant: 'ghost', iconName: 'Sparkles' }),
    button('Clear', () => { if (!confirm('Clear everything?')) return; s = blank(); d.data = s; rebuild(); }, { variant: 'ghost', iconName: 'Trash2' }));
  root.append(editorLayout(formHost, [preview.el, tools, bar,
    h('p', { class: 'field-hint' }, 'Salary details stay on this device: the draft is saved in your browser and nothing is uploaded. Use Next month to make the following payslip with the same details. Check deductions such as PF and tax against your local rules.')]));
  formHost.replaceChildren(...buildForm());
  await fontsReady.catch(() => {});
  render();
  return () => preview.destroy();
}
