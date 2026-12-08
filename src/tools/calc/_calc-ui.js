// Shared UI helpers for the calculators.
import { h, icon, field, button, download } from '../../ui.js';
import { copyText } from '../utils/_utils-common.js';
import './_calc.css';

export { copyText };

/** Locale number formatting. */
export const fmt = (x, max = 2, min = 0) => (Number.isFinite(x) ? new Intl.NumberFormat(undefined, { maximumFractionDigits: max, minimumFractionDigits: Math.min(min, max) }).format(x) : '-');
/** Money with an ISO currency code ('' = plain number with 2 decimals). */
export function money(x, cur, dp = 2) {
  if (!Number.isFinite(x)) return '-';
  if (!cur) return fmt(x, dp, dp);
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: dp, minimumFractionDigits: dp }).format(x); } catch { return `${fmt(x, dp, dp)} ${cur}`; }
}
/** ASCII-only money for PDFs (standard PDF fonts cannot draw ₹, € ...). */
export const moneyAscii = (x, cur) => `${cur ? cur + ' ' : ''}${Number.isFinite(x) ? x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}`;

export const CURRENCY_CODES = ['', 'USD', 'EUR', 'GBP', 'INR', 'JPY', 'AUD', 'CAD', 'CHF', 'CNY', 'AED', 'SAR', 'SGD', 'HKD', 'NZD', 'ZAR', 'BRL', 'MXN', 'KRW', 'IDR', 'PKR', 'BDT', 'LKR', 'NPR', 'PHP', 'THB', 'MYR', 'TRY', 'SEK', 'NOK', 'DKK', 'PLN'];
const REGION_CUR = { US: 'USD', IN: 'INR', GB: 'GBP', AU: 'AUD', CA: 'CAD', JP: 'JPY', DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR', IE: 'EUR', PT: 'EUR', AT: 'EUR', BE: 'EUR', BR: 'BRL', MX: 'MXN', ID: 'IDR', PK: 'PKR', BD: 'BDT', SG: 'SGD', AE: 'AED', ZA: 'ZAR', NZ: 'NZD', CH: 'CHF', CN: 'CNY', KR: 'KRW', PH: 'PHP', TH: 'THB', MY: 'MYR', TR: 'TRY', LK: 'LKR', NP: 'NPR', SA: 'SAR', HK: 'HKD' };
const prefs = {
  get(k, d) { try { const v = localStorage.getItem(`ofa-calc-${k}`); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`ofa-calc-${k}`, JSON.stringify(v)); } catch { /* private mode */ } },
};
export { prefs };
export function defaultCurrency() {
  const saved = prefs.get('cur', null);
  if (saved != null) return saved;
  try { const r = new Intl.Locale(navigator.language).maximize().region; return REGION_CUR[r] || ''; } catch { return ''; }
}
/** Currency <select> that remembers the choice across the calculators. */
export function currencySelect(value, onChange) {
  return h('select', { class: 'input', 'aria-label': 'Currency', onchange: (e) => { prefs.set('cur', e.target.value); onChange(e.target.value); } },
    CURRENCY_CODES.map((c) => h('option', { value: c, selected: c === value }, c || 'No symbol')));
}

/**
 * Labelled numeric input. Returns { el, input, value } where value is a getter (NaN when empty/invalid).
 * opts: { min, max, step, hint, suffix, onInput, placeholder }
 */
export function num(label, value, { onInput, hint, min, max, step = 'any', placeholder, ...rest } = {}) {
  const input = h('input', { class: 'input', type: 'number', inputmode: 'decimal', value: value ?? '', min, max, step, placeholder, oninput: () => onInput && onInput(), ...rest });
  const el = field(label, input, hint);
  return { el, input, get value() { return input.value.trim() === '' ? NaN : input.valueAsNumber; }, set value(v) { input.value = Number.isFinite(v) ? v : ''; } };
}
export function text(label, value, { onInput, hint, ...rest } = {}) {
  const input = h('input', { class: 'input', type: 'text', value: value ?? '', oninput: () => onInput && onInput(), ...rest });
  return { el: field(label, input, hint), input, get value() { return input.value; }, set value(v) { input.value = v; } };
}
export function date(label, value, { onInput, hint, ...rest } = {}) {
  const input = h('input', { class: 'input', type: 'date', value: value ?? '', oninput: () => onInput && onInput(), onchange: () => onInput && onInput(), ...rest });
  return { el: field(label, input, hint), input, get value() { return input.value; }, set value(v) { input.value = v; } };
}
export function pick(label, options, value, onChange, hint) {
  const sel = h('select', { class: 'input', onchange: (e) => onChange && onChange(e.target.value) },
    options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: String(v) === String(value) }, l); }));
  return { el: field(label, sel, hint), input: sel, get value() { return sel.value; }, set value(v) { sel.value = v; } };
}

/** Small icon button that copies text. */
export function copyIcon(getText, title = 'Copy') {
  const b = h('button', { type: 'button', class: 'icon-btn', title, 'aria-label': title, onclick: async () => {
    const ok = await copyText(typeof getText === 'function' ? getText() : getText);
    b.replaceChildren(icon(ok ? 'Check' : 'X', 16)); setTimeout(() => b.replaceChildren(icon('Copy', 16)), 1200);
  } }, icon('Copy', 16));
  return b;
}

/** One result line. opts: { big, copy (string to copy, or true to copy the shown value), note } */
export function row(label, value, { big = false, copy = false, cls = '' } = {}) {
  const shown = value instanceof Node ? value.textContent : String(value);
  return h('div', { class: `calc-row${big ? ' big' : ''}${cls ? ` ${cls}` : ''}` },
    h('span', { class: 'calc-row-label' }, label),
    h('span', { class: 'calc-row-val' }, value, copy ? copyIcon(copy === true ? shown : copy) : null));
}
/** Container whose content is replaced on every recalculation. Falsy children are skipped. */
export function outBox(cls = 'card calc-col') {
  const el = h('div', { class: cls, 'aria-live': 'polite' });
  el.hidden = true;
  return { el, set(...children) { const kids = children.flat(Infinity).filter((c) => c != null && c !== false && c !== ''); el.hidden = !kids.length; el.replaceChildren(...kids); } };
}
export const rows = (...r) => h('div', { class: 'calc-rows' }, r.flat().filter(Boolean));
export const card = (...children) => h('div', { class: 'card calc-col' }, children.flat().filter(Boolean));
export const heading = (t) => h('h3', { class: 'calc-h' }, t);
export const note = (t, warn = false) => h('div', { class: `note${warn ? ' warn' : ''}` }, t);
export const grid = (left, right, wide = false) => h('div', { class: `calc-grid${wide ? ' wide-out' : ''}` }, left, right);
export const fields = (...f) => h('div', { class: 'calc-fields' }, f.flat().filter(Boolean).map((x) => x.el || x));
export const empty = (t = 'Enter values to see the result.') => h('p', { class: 'calc-sub' }, t);

/** Table from header + rows; numeric columns right-aligned. */
export function table(head, body, { numeric = [], maxHeight } = {}) {
  const isNum = (i) => numeric === true || numeric.includes(i);
  return h('div', { class: 'table-wrap', style: maxHeight ? { maxHeight: `${maxHeight}px` } : {} },
    h('table', { class: 'data' },
      h('thead', {}, h('tr', {}, head.map((c, i) => h('th', { class: isNum(i) ? 'num' : '' }, c)))),
      h('tbody', {}, body.map((r) => h('tr', {}, r.map((c, i) => h('td', { class: isNum(i) ? 'num' : '' }, c)))))));
}

export function csvDownload(name, head, body) {
  const esc = (v) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  download(new Blob(['﻿' + [head, ...body].map((r) => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv' }), name);
}

/** Simple table PDF with pdf-lib (ASCII text only). cols: [{ title, width, align }]. */
export async function tablePdf({ title, lines = [], cols, body, filename }) {
  const { getPdfLib } = await import('../../lib/pdf.js');
  const { PDFDocument, StandardFonts, rgb } = await getPdfLib();
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28, H = 841.89, M = 40;
  const total = cols.reduce((s, c) => s + c.width, 0), scale = (W - 2 * M) / total;
  const ascii = (s) => String(s).replace(/[^\x20-\x7E]/g, '?');
  let page, y;
  const header = () => {
    let x = M;
    page.drawRectangle({ x: M, y: y - 5, width: W - 2 * M, height: 17, color: rgb(0.93, 0.93, 0.93) });
    for (const c of cols) { const w = c.width * scale; const t = ascii(c.title); page.drawText(t, { x: c.align === 'right' ? x + w - 4 - bold.widthOfTextAtSize(t, 8.5) : x + 4, y, size: 8.5, font: bold }); x += w; }
    y -= 17;
  };
  const newPage = () => { page = doc.addPage([W, H]); y = H - M; };
  newPage();
  page.drawText(ascii(title), { x: M, y: y - 6, size: 16, font: bold }); y -= 28;
  for (const l of lines) { page.drawText(ascii(l), { x: M, y, size: 10, font }); y -= 14; }
  y -= 8; header();
  for (const r of body) {
    if (y < M + 14) { newPage(); header(); }
    let x = M;
    r.forEach((cell, i) => { const w = cols[i].width * scale; const t = ascii(cell); page.drawText(t, { x: cols[i].align === 'right' ? x + w - 4 - font.widthOfTextAtSize(t, 8.5) : x + 4, y, size: 8.5, font }); x += w; });
    y -= 13;
  }
  doc.setTitle(ascii(title));
  download(new Blob([await doc.save()], { type: 'application/pdf' }), filename);
}

/** Re-run `fn` on any input/change inside root (for forms built from plain controls). */
export function live(root, fn) { root.addEventListener('input', fn); root.addEventListener('change', fn); fn(); }
export { h, icon, field, button, download };
