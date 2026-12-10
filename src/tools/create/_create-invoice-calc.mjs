// Pure invoice arithmetic (no DOM) so it can be unit-tested in Node.

export function currencyDecimals(code) {
  try { return new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits; } catch { return 2; }
}
export const roundTo = (n, d) => { const k = 10 ** d; return Math.round((n + Number.EPSILON * Math.sign(n)) * k) / k; };

/**
 * s: { items:[{qty, rate, disc (%), tax (%)}], taxMode:'none'|'gst'|'vat'|'sales', inclusive, gstSplit:'intra'|'inter',
 *      discType:'pct'|'amt', discount, shipping, paid, currency }
 * Line discount applies first, then the overall discount (spread pro-rata), then tax. Every line is rounded to the
 * currency's minor unit and totals are sums of the rounded lines, so the document always adds up.
 */
export function computeInvoice(s) {
  const d = currencyDecimals(s.currency || 'USD');
  const r = (n) => roundTo(n, d);
  const taxOn = s.taxMode && s.taxMode !== 'none';
  const pre = (s.items || []).map((it) => {
    const gross = (Number(it.qty) || 0) * (Number(it.rate) || 0);
    const lineDisc = gross * Math.min(100, Math.max(0, Number(it.disc) || 0)) / 100;
    return { gross, lineDisc, net: gross - lineDisc, rate: taxOn ? Math.max(0, Number(it.tax) || 0) : 0 };
  });
  const netSum = pre.reduce((a, l) => a + l.net, 0);
  const overall = s.discType === 'amt' ? Math.min(Math.max(0, Number(s.discount) || 0), Math.max(0, netSum)) : netSum * Math.min(100, Math.max(0, Number(s.discount) || 0)) / 100;
  const k = netSum > 0 ? 1 - overall / netSum : 1;
  const lines = pre.map((l) => {
    const after = l.net * k;
    const taxable = s.inclusive && taxOn ? after / (1 + l.rate / 100) : after;
    const tax = s.inclusive && taxOn ? after - taxable : taxable * l.rate / 100;
    return { gross: r(l.gross), lineDisc: r(l.lineDisc), amount: r(l.net), taxable: r(taxable), tax: r(tax), rate: l.rate, total: r(r(taxable) + r(tax)) };
  });
  const sum = (f) => r(lines.reduce((a, l) => a + f(l), 0));
  const subtotal = sum((l) => l.amount);
  const taxable = sum((l) => l.taxable);
  const taxTotal = sum((l) => l.tax);
  const byRate = {};
  for (const l of lines) if (l.rate > 0 && l.tax !== 0) byRate[l.rate] = r((byRate[l.rate] || 0) + l.tax);
  const taxRows = [];
  for (const rate of Object.keys(byRate).map(Number).sort((a, b) => a - b)) {
    const amt = byRate[rate];
    if (s.taxMode === 'gst' && s.gstSplit !== 'inter') {
      const half = r(amt / 2);
      taxRows.push({ label: `CGST ${rate / 2}%`, amount: half }, { label: `SGST ${rate / 2}%`, amount: r(amt - half) });
    } else taxRows.push({ label: `${s.taxMode === 'gst' ? 'IGST' : s.taxMode === 'vat' ? 'VAT' : 'Tax'} ${rate}%`, amount: amt });
  }
  const shipping = r(Math.max(0, Number(s.shipping) || 0));
  const total = r(taxable + taxTotal + shipping);
  const paid = r(Math.max(0, Number(s.paid) || 0));
  // "discount" shown on the document = overall discount (line discounts are already inside the line amounts).
  const discount = s.inclusive && taxOn ? r(overall) : r(subtotal - taxable);
  return { decimals: d, lines, subtotal, discount, taxable, taxTotal, taxRows, shipping, total, paid, balance: r(total - paid) };
}

export function money(n, currency, locale) {
  try { return new Intl.NumberFormat(locale || (currency === 'INR' ? 'en-IN' : undefined), { style: 'currency', currency }).format(n); } catch { return `${currency} ${Number(n).toFixed(2)}`; }
}

/** Hours typed as "1.5", "1:30", "1h 30m", "90m" or "45 min" -> decimal hours (1:30 = 1.5). NaN when unreadable. */
export function parseHours(v) {
  const t = String(v ?? '').trim().toLowerCase().replace(',', '.');
  if (!t) return 0;
  let m = t.match(/^(\d*):(\d{1,2})$/);
  if (m) return (Number(m[1]) || 0) + Number(m[2]) / 60;
  m = t.match(/^(\d+(?:\.\d+)?)\s*h(?:rs?|ours?)?\s*(?:(\d+(?:\.\d+)?)\s*m(?:in(?:s|utes?)?)?)?$/);
  if (m) return Number(m[1]) + (Number(m[2]) || 0) / 60;
  m = t.match(/^(\d+(?:\.\d+)?)\s*m(?:in(?:s|utes?)?)?$/);
  if (m) return Number(m[1]) / 60;
  return /^\d*\.?\d+$/.test(t) ? Number(t) : NaN;
}

/** Decimal hours for display: up to 2 decimals, no trailing zeros (1.5, 12.25, 3). */
export const fmtHours = (n) => String(Math.round((Number(n) || 0) * 100) / 100);
