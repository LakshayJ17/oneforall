// Payslip arithmetic and amount-in-words. Pure module (no DOM), tested in Node.

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function below1000(n) {
  const hd = Math.floor(n / 100); const r = n % 100;
  const parts = [];
  if (hd) parts.push(`${ONES[hd]} Hundred`);
  if (r) parts.push(r < 20 ? ONES[r] : `${TENS[Math.floor(r / 10)]}${r % 10 ? `-${ONES[r % 10]}` : ''}`);
  return parts.join(' ');
}

/** Whole number in English words. indian: lakh/crore grouping (12,34,567 -> Twelve Lakh Thirty-Four Thousand ...). */
export function intToWords(n, indian = false) {
  n = Math.floor(Math.abs(Number(n) || 0));
  if (n === 0) return 'Zero';
  const parts = [];
  if (indian) {
    const crore = Math.floor(n / 1e7); n %= 1e7;
    const lakh = Math.floor(n / 1e5); n %= 1e5;
    const thousand = Math.floor(n / 1000); n %= 1000;
    if (crore) parts.push(`${intToWords(crore, true)} Crore`);
    if (lakh) parts.push(`${below1000(lakh)} Lakh`);
    if (thousand) parts.push(`${below1000(thousand)} Thousand`);
    if (n) parts.push(below1000(n));
  } else {
    const scales = [[1e12, 'Trillion'], [1e9, 'Billion'], [1e6, 'Million'], [1e3, 'Thousand']];
    for (const [v, w] of scales) { const q = Math.floor(n / v); if (q) { parts.push(`${below1000(q)} ${w}`); n %= v; } }
    if (n) parts.push(below1000(n));
  }
  return parts.join(' ');
}

const UNITS = {
  INR: ['Rupees', 'Paise'], USD: ['US Dollars', 'Cents'], EUR: ['Euros', 'Cents'], GBP: ['Pounds', 'Pence'], AUD: ['Australian Dollars', 'Cents'],
  CAD: ['Canadian Dollars', 'Cents'], SGD: ['Singapore Dollars', 'Cents'], AED: ['Dirhams', 'Fils'], SAR: ['Riyals', 'Halalas'], NZD: ['New Zealand Dollars', 'Cents'],
  ZAR: ['Rand', 'Cents'], PKR: ['Rupees', 'Paisa'], BDT: ['Taka', 'Poisha'], LKR: ['Rupees', 'Cents'], NPR: ['Rupees', 'Paisa'], NGN: ['Naira', 'Kobo'], KES: ['Shillings', 'Cents'],
  MYR: ['Ringgit', 'Sen'], PHP: ['Pesos', 'Centavos'], IDR: ['Rupiah', ''], JPY: ['Yen', ''],
};

/** "Rupees Forty-Five Thousand Two Hundred and Fifty Paise Only"-style text for an amount. */
export function amountInWords(amount, currency = 'INR') {
  const v = Math.round(Math.abs(Number(amount) || 0) * 100) / 100;
  const whole = Math.floor(v); const cents = Math.round((v - whole) * 100);
  const [major, minor] = UNITS[currency] || [currency, ''];
  const indian = ['INR', 'PKR', 'NPR', 'BDT', 'LKR'].includes(currency);
  let s = `${major} ${intToWords(whole, indian)}`;
  if (cents && minor) s += ` and ${intToWords(cents)} ${minor}`;
  return `${s} Only`;
}

export function decimalsOf(code) {
  try { return new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits; } catch { return 2; }
}
const round = (n, d) => { const k = 10 ** d; return Math.round((n + Number.EPSILON * Math.sign(n)) * k) / k; };
const num = (x) => { const v = Number(x); return Number.isFinite(v) ? v : 0; };

/**
 * s: { currency, roundWhole, prorate, workingDays, paidDays, earnings: [{label, amount}], deductions: [{label, amount}] }
 * Earnings are the full-month amounts; with prorate on they are scaled by paid days / working days.
 */
export function computePayslip(s) {
  const d = s.roundWhole ? 0 : decimalsOf(s.currency || 'INR');
  const working = Math.max(0, num(s.workingDays));
  const paid = s.paidDays === '' || s.paidDays == null ? working : Math.max(0, Math.min(num(s.paidDays), working || num(s.paidDays)));
  const factor = s.prorate && working > 0 ? paid / working : 1;
  const earnings = (s.earnings || []).filter((r) => String(r.label || '').trim() || num(r.amount)).map((r) => ({ label: String(r.label || '').trim(), full: num(r.amount), amount: round(num(r.amount) * factor, d) }));
  const deductions = (s.deductions || []).filter((r) => String(r.label || '').trim() || num(r.amount)).map((r) => ({ label: String(r.label || '').trim(), amount: round(num(r.amount), d) }));
  const gross = round(earnings.reduce((a, r) => a + r.amount, 0), d);
  const totalDed = round(deductions.reduce((a, r) => a + r.amount, 0), d);
  const net = round(gross - totalDed, d);
  return { working, paid, lop: Math.max(0, round(working - paid, 2)), factor, earnings, deductions, gross, totalDed, net, decimals: d, words: amountInWords(Math.max(0, net), s.currency || 'INR') };
}

/** "2026-11" -> "November 2026". */
export function monthLabel(ym) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  if (!m) return String(ym || '');
  return new Date(Date.UTC(+m[1], +m[2] - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** Number of days in a "YYYY-MM" month. */
export function daysInMonth(ym) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  return m ? new Date(Date.UTC(+m[1], +m[2], 0)).getUTCDate() : 30;
}

/** "2026-11" -> "2026-12". */
export function nextMonth(ym) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  if (!m) return ym;
  const d = new Date(Date.UTC(+m[1], +m[2], 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
