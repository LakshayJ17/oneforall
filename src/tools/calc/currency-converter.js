import { h, icon, num, fmt, card, row, rows, outBox, note, heading, table, field, copyIcon, button, prefs } from './_calc-ui.js';
import { segmented } from '../../ui.js';
import { clean } from './_calc-finance.js';

// Daily reference rates published by the European Central Bank, served by the free Frankfurter API (no key, no account).
// The request contains nothing about the user: only the fixed base currency (EUR).
const API = 'https://api.frankfurter.dev/v1/latest?base=EUR';
const CACHE_KEY = 'fx-rates';
const MAX_AGE = 6 * 3600 * 1000;
const POPULAR = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'AUD', 'CAD', 'CHF', 'CNY', 'SGD', 'HKD', 'NZD', 'ZAR', 'BRL', 'MXN', 'KRW', 'IDR', 'THB', 'MYR', 'PHP', 'TRY', 'SEK', 'NOK', 'DKK', 'PLN'];

let names;
const nameOf = (code) => { try { names ||= new Intl.DisplayNames(undefined, { type: 'currency' }); return names.of(code) || code; } catch { return code; } };

/** rates: { CODE: units per 1 EUR } incl. EUR: 1 → amount in `to`. */
export const convertWith = (rates, amount, from, to) => clean((amount / rates[from]) * rates[to]);

export async function loadRates({ force = false, fetchFn = (u) => fetch(u, { cache: 'no-store' }) } = {}) {
  const cached = prefs.get(CACHE_KEY, null);
  const fresh = cached && Date.now() - cached.fetched < MAX_AGE;
  if (cached && fresh && !force) return { ...cached, source: 'cache' };
  try {
    const res = await fetchFn(API);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = await res.json();
    if (!j || !j.rates || typeof j.rates.USD !== 'number') throw new Error('Unexpected response');
    const data = { date: j.date, rates: { EUR: 1, ...j.rates }, fetched: Date.now() };
    prefs.set(CACHE_KEY, data);
    return { ...data, source: 'live' };
  } catch (e) {
    if (cached) return { ...cached, source: 'offline', error: e.message };
    return { source: 'none', error: e.message };
  }
}

export async function mount(root) {
  const st = { mode: 'live', data: null, from: prefs.get('fx-from', 'USD'), to: prefs.get('fx-to', 'EUR'), alive: true };
  const out = outBox(), tbl = outBox(), status = outBox('calc-col');
  const amount = num('Amount', 100, { onInput: calc, min: 0 });
  const fromSel = h('select', { class: 'input', 'aria-label': 'From currency', onchange: (e) => { st.from = e.target.value; prefs.set('fx-from', st.from); calc(); } });
  const toSel = h('select', { class: 'input', 'aria-label': 'To currency', onchange: (e) => { st.to = e.target.value; prefs.set('fx-to', st.to); calc(); } });
  const swap = h('button', { type: 'button', class: 'icon-btn calc-swap', title: 'Swap currencies', 'aria-label': 'Swap currencies', onclick: () => { [st.from, st.to] = [st.to, st.from]; fromSel.value = st.from; toSel.value = st.to; prefs.set('fx-from', st.from); prefs.set('fx-to', st.to); calc(); } }, icon('ArrowLeftRight', 18));
  const manual = num('Your exchange rate', '', { onInput: calc, min: 0, placeholder: 'e.g. 83.25', hint: 'How many units of the second currency you get for 1 of the first.' });
  const liveBox = h('div', { class: 'calc-inline' }, field('From', fromSel), swap, field('To', toSel));
  const mFrom = h('input', { class: 'input', type: 'text', value: st.from, maxlength: 8, 'aria-label': 'From currency label', oninput: calc }), mTo = h('input', { class: 'input', type: 'text', value: st.to, maxlength: 8, 'aria-label': 'To currency label', oninput: calc });
  const manualBox = h('div', { class: 'calc-col', hidden: true }, h('div', { class: 'calc-fields two' }, field('From (label)', mFrom), field('To (label)', mTo)), manual.el);
  const money = (x, code) => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: code }).format(x); } catch { return `${fmt(x, 2, 2)} ${code}`; } };

  function fill() {
    const codes = Object.keys(st.data.rates).sort((a, b) => (POPULAR.indexOf(a) + 1 || 99) - (POPULAR.indexOf(b) + 1 || 99) || a.localeCompare(b));
    if (!codes.includes(st.from)) st.from = 'USD';
    if (!codes.includes(st.to)) st.to = 'EUR';
    for (const [sel, cur] of [[fromSel, st.from], [toSel, st.to]]) sel.replaceChildren(...codes.map((c) => h('option', { value: c, selected: c === cur }, `${c} · ${nameOf(c)}`)));
  }
  function showStatus() {
    const d = st.data;
    if (st.mode === 'manual') { status.set(); return; }
    if (!d || d.source === 'none') { status.set(note('Exchange rates could not be loaded (no connection, or the rate service is unreachable). Switch to "My own rate" to convert with a rate you type in.', true), button('Try again', () => refresh(true), { variant: 'secondary', iconName: 'RefreshCw' })); return; }
    const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${d.date}T00:00:00Z`));
    status.set(h('div', { class: 'calc-actions' }, h('span', { class: 'calc-sub' }, `European Central Bank reference rates for ${day}.${d.source === 'offline' ? ' Showing saved rates: the latest could not be fetched.' : ''}`),
      h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => refresh(true) }, icon('RefreshCw', 14), ' Refresh')));
  }
  function calc() {
    const a = amount.value;
    if (st.mode === 'manual') {
      tbl.set();
      if (!(a >= 0) || !(manual.value > 0)) { out.set(h('p', { class: 'calc-sub' }, 'Enter an amount and your exchange rate.')); return; }
      const v = clean(a * manual.value), f = mFrom.value.trim() || 'A', t = mTo.value.trim() || 'B';
      out.set(h('div', { class: 'calc-sub' }, `${fmt(a, 6)} ${f} =`), h('div', { class: 'calc-hero' }, `${fmt(v, 2, 2)} ${t}`, ' ', copyIcon(String(v))),
        rows(row(`1 ${f}`, `${fmt(manual.value, 6)} ${t}`), row(`1 ${t}`, `${fmt(1 / manual.value, 6)} ${f}`)));
      return;
    }
    if (!st.data || !st.data.rates) { out.set(); tbl.set(); return; }
    if (!(a >= 0)) { out.set(h('p', { class: 'calc-sub' }, 'Enter an amount.')); tbl.set(); return; }
    const r = st.data.rates, v = convertWith(r, a, st.from, st.to), one = convertWith(r, 1, st.from, st.to);
    out.set(h('div', { class: 'calc-sub' }, `${money(a, st.from)} =`), h('div', { class: 'calc-hero' }, money(v, st.to), ' ', copyIcon(String(Number(v.toFixed(4))), 'Copy result')),
      rows(row(`1 ${st.from}`, `${fmt(one, 6)} ${st.to}`, { copy: String(one) }), row(`1 ${st.to}`, `${fmt(1 / one, 6)} ${st.from}`)));
    tbl.set(heading(`${money(a, st.from)} in other currencies`),
      table(['Currency', 'Amount', `1 ${st.from} =`], Object.keys(r).filter((c) => c !== st.from).sort((x, y) => (POPULAR.indexOf(x) + 1 || 99) - (POPULAR.indexOf(y) + 1 || 99) || x.localeCompare(y))
        .map((c) => [`${c} · ${nameOf(c)}`, money(convertWith(r, a, st.from, c), c), fmt(convertWith(r, 1, st.from, c), 5)]), { numeric: [1, 2], maxHeight: 440 }));
  }
  async function refresh(force = false) {
    status.set(h('span', { class: 'calc-sub' }, 'Loading exchange rates...'));
    const d = await loadRates({ force });
    if (!st.alive) return;
    st.data = d;
    if (d.rates) fill();
    showStatus(); calc();
  }

  root.append(h('div', { class: 'calc' },
    card(segmented([['live', 'Daily reference rates'], ['manual', 'My own rate']], st.mode, (v) => { st.mode = v; liveBox.hidden = v !== 'live'; manualBox.hidden = v !== 'manual'; showStatus(); calc(); }),
      amount.el, liveBox, manualBox, status.el),
    out.el, tbl.el,
    note('Rates are the European Central Bank\'s daily reference rates (updated on working days around 16:00 CET), fetched from frankfurter.dev. The request asks only for the rate list: no amounts, currencies you choose or personal data are sent. Rates are saved on this device so the converter keeps working offline. Banks and card companies add their own margin, so the rate you actually get will differ.')));
  refresh();
  return () => { st.alive = false; };
}
