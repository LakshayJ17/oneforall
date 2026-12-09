// Expense report arithmetic, CSV and receipt page layout. Pure module (no DOM), tested in Node.
import { amountInWords, decimalsOf } from './_payslip-calc.mjs';

export const CATEGORIES = [
  'Travel (air/train)', 'Local transport / cab', 'Fuel / mileage', 'Lodging', 'Meals', 'Client entertainment',
  'Phone / internet', 'Office supplies', 'Training / courses', 'Other',
];

const round = (n, d) => { const k = 10 ** d; return Math.round((n + Number.EPSILON * Math.sign(n)) * k) / k; };
const num = (x) => { const v = Number(x); return Number.isFinite(v) ? v : 0; };
const str = (x) => String(x ?? '').trim();

/** "INR 1,234.00"-style money text with a fixed locale (en-IN grouping for INR). */
export function formatMoney(n, currency, d = 2) {
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency, minimumFractionDigits: d, maximumFractionDigits: d }).format(n).replace(/[\u00a0\u202f]/g, ' ');
  } catch { return `${currency} ${Number(n).toFixed(d)}`; }
}

/** "2026-11-16" -> "16 Nov 2026" (anything else is returned as given). */
export function fmtDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : String(iso || '');
}

/** Period text from two ISO dates: "16 Nov 2026 to 19 Nov 2026", "From 16 Nov 2026", "" ... */
export function periodLabel(from, to) {
  const a = fmtDay(from); const b = fmtDay(to);
  if (a && b) return a === b ? a : `${a} to ${b}`;
  if (a) return `From ${a}`;
  if (b) return `Until ${b}`;
  return '';
}

/**
 * s: { currency, advance, items: [{ date, category, desc, amount }] }
 * hasReceipt(item) -> boolean (receipts live outside the saved state).
 * Empty lines (no description, no amount, no receipt) are left out; the rest are numbered from 1.
 */
export function computeExpenses(s, hasReceipt = () => false) {
  const currency = s.currency || 'INR';
  const d = decimalsOf(currency);
  const lines = [];
  (s.items || []).forEach((it, src) => {
    const receipt = !!hasReceipt(it, src);
    if (!str(it.desc) && !num(it.amount) && !receipt) return;
    lines.push({ no: lines.length + 1, src, date: str(it.date), category: CATEGORIES.includes(it.category) ? it.category : 'Other', desc: str(it.desc), amount: round(num(it.amount), d), receipt });
  });
  const byCategory = CATEGORIES.map((category) => {
    const ls = lines.filter((l) => l.category === category);
    return { category, count: ls.length, amount: round(ls.reduce((a, l) => a + l.amount, 0), d) };
  }).filter((c) => c.count);
  const total = round(lines.reduce((a, l) => a + l.amount, 0), d);
  const advance = round(Math.max(0, num(s.advance)), d);
  const balance = round(total - advance, d);
  const settle = balance >= 0 ? 'reimburse' : 'return';
  const due = Math.abs(balance);
  return {
    decimals: d, lines, byCategory, total, advance, balance, settle, due,
    settleLabel: settle === 'reimburse' ? 'Amount to reimburse' : 'Amount to return',
    receipts: lines.filter((l) => l.receipt).length,
    words: amountInWords(due, currency),
  };
}

/** One CSV field: quoted when needed; text that a spreadsheet would run as a formula gets a leading apostrophe. */
export function csvField(v, { text = true } = {}) {
  let t = String(v ?? '');
  if (text && /^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[",\r\n]/.test(t) || /^\s|\s$/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/** CSV of the computed lines plus total, advance and balance rows (CRLF line ends, as spreadsheets expect). */
export function expensesCsv(s, calc) {
  const d = calc.decimals;
  const n = (x) => csvField(Number(x).toFixed(d), { text: false });
  const rows = [['No.', 'Date', 'Category', 'Description', `Amount (${s.currency || 'INR'})`, 'Receipt'].map((x) => csvField(x))];
  for (const l of calc.lines) rows.push([String(l.no), csvField(l.date), csvField(l.category), csvField(l.desc), n(l.amount), l.receipt ? 'Yes' : 'No']);
  rows.push(['', '', '', 'Total', n(calc.total), '']);
  if (calc.advance > 0) rows.push(['', '', '', 'Less advance received', n(calc.advance), '']);
  rows.push(['', '', '', calc.settleLabel, n(calc.due), '']);
  return `${rows.map((r) => r.join(',')).join('\r\n')}\r\n`;
}

/** Scale (w, h) to fit inside (maxW, maxH) without enlarging past `upscale` times. Returns { w, h }. */
export function fitInside(w, h, maxW, maxH, upscale = 1) {
  if (!(w > 0 && h > 0)) return { w: 0, h: 0 };
  const k = Math.min(maxW / w, maxH / h, upscale);
  return { w: w * k, h: h * k };
}

/** Caption for a receipt page, limited to characters the standard PDF font can draw. */
export function receiptCaption(no, desc, max = 110) {
  const clean = String(desc || '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...')
    .replace(/\s+/g, ' ').replace(/[^\x20-\x7e\xa0-\xff]/g, '?').trim();
  const t = `Receipt for line ${no}${clean ? `: ${clean}` : ''}`;
  return t.length > max ? `${t.slice(0, max - 3).trimEnd()}...` : t;
}
