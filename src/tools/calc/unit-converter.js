import { GROUPS, groupById, convert, formula, Q } from './_calc-units.js';
import { h, icon, field, card, outBox, table, note, copyIcon, prefs, pick } from './_calc-ui.js';
import { checkbox } from '../../ui.js';

/** Group digits of a plain decimal string for display ("1234567.891" → "1,234,567.891" in the user's locale). */
function pretty(dec) {
  if (/e/.test(dec)) return dec.replace('e+', ' × 10^').replace('e-', ' × 10^-');
  const neg = dec.startsWith('-'); const [i, f] = dec.replace('-', '').split('.');
  const parts = new Intl.NumberFormat().formatToParts(1234567.5);
  const g = parts.find((p) => p.type === 'group')?.value ?? ',', d = parts.find((p) => p.type === 'decimal')?.value ?? '.';
  return (neg ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, g) + (f ? d + f : '');
}

export async function mount(root) {
  const st = { group: prefs.get('unit-group', 'length'), from: null, to: null, full: false };
  if (!groupById[st.group]) st.group = 'length';
  const groupSel = pick('Quantity', GROUPS.map((g) => [g.id, g.name]), st.group, (v) => { st.group = v; prefs.set('unit-group', v); setGroup(); });
  const valueIn = h('input', { class: 'input', type: 'text', inputmode: 'decimal', value: '1', autocomplete: 'off', 'aria-label': 'Value to convert', oninput: () => calc() });
  const fromSel = h('select', { class: 'input', 'aria-label': 'From unit', onchange: (e) => { st.from = e.target.value; calc(); } });
  const toSel = h('select', { class: 'input', 'aria-label': 'To unit', onchange: (e) => { st.to = e.target.value; calc(); } });
  const swap = h('button', { type: 'button', class: 'icon-btn calc-swap', title: 'Swap units', 'aria-label': 'Swap units', onclick: () => { [st.from, st.to] = [st.to, st.from]; fromSel.value = st.from; toSel.value = st.to; calc(); } }, icon('ArrowLeftRight', 18));
  const out = outBox();
  const all = outBox('calc-col');

  function setGroup() {
    const g = groupById[st.group];
    const defaults = { length: ['m', 'ft'], mass: ['kg', 'lb'], temperature: ['c', 'f'], area: ['m2', 'ft2'], volume: ['l', 'gal_us'], speed: ['kmh', 'mph'], time: ['h', 'min'],
      data: ['gb', 'gib'], datarate: ['mbps', 'MBps'], energy: ['kwh', 'mj'], power: ['kw', 'hp'], pressure: ['bar', 'psi'], force: ['n', 'lbf'], angle: ['deg', 'rad'],
      frequency: ['hz', 'rpm'], fuel: ['l100', 'mpg_us'], density: ['gcm3', 'lbft3'], torque: ['nm', 'lbft'], cooking: ['cup', 'ml'], acceleration: ['g', 'ms2'], flow: ['lmin', 'gpm'], typography: ['px', 'rem'] };
    [st.from, st.to] = defaults[g.id] || [g.units[0].id, g.units[1].id];
    for (const [sel, cur] of [[fromSel, st.from], [toSel, st.to]]) sel.replaceChildren(...g.units.map((u) => h('option', { value: u.id, selected: u.id === cur }, `${u.name} (${u.sym})`)));
    calc();
  }

  function calc() {
    const g = groupById[st.group];
    const raw = valueIn.value.trim();
    const v = Q.parse(raw.replace(/(\d),(\d{1,2})$/, '$1.$2')); // "2,5" typed with a decimal comma
    const from = g.units.find((u) => u.id === st.from), to = g.units.find((u) => u.id === st.to);
    if (raw === '') { out.set(h('p', { class: 'calc-sub' }, 'Type a value to convert.')); all.set(); return; }
    if (!v) { out.set(note('That is not a number. Use digits, for example 12.5 or 1.2e6.', true)); all.set(); return; }
    const sig = st.full ? 30 : 10;
    const r = convert(g.id, st.from, st.to, v);
    if (!r) { out.set(note(`${from.name} cannot be zero.`, true)); all.set(); return; }
    const dec = r.toDecimal(sig);
    const f = formula(g.id, st.from, st.to);
    out.set(
      h('div', { class: 'calc-sub' }, `${pretty(v.toDecimal(30))} ${from.sym} =`),
      h('div', { class: 'calc-hero' }, `${pretty(dec)} ${to.sym}`, ' ', copyIcon(dec, 'Copy result')),
      f ? h('div', { class: 'calc-formula' }, f) : null,
      g.id === 'temperature' && convert(g.id, st.from, 'k', v).n < 0n ? note('This is below absolute zero (0 K), which is not physically possible.', true) : null);
    all.set(h('h3', { class: 'calc-h' }, `${pretty(v.toDecimal(30))} ${from.sym} in every ${g.name.toLowerCase()} unit`),
      h('div', { class: 'calc-wrap-cells' }, table(['Unit', 'Value'], g.units.filter((u) => u.id !== st.from).map((u) => { const x = convert(g.id, st.from, u.id, v); return [`${u.name} (${u.sym})`, x ? pretty(x.toDecimal(sig)) : '—']; }), { numeric: [1], maxHeight: 480 })));
  }

  root.append(h('div', { class: 'calc' },
    card(groupSel.el,
      h('div', { class: 'calc-inline' }, field('Value', valueIn), field('From', fromSel), swap, field('To', toSel)),
      checkbox('Full precision (up to 30 digits)', st.full, (v) => { st.full = v; calc(); })),
    out.el, all.el,
    note('Conversion factors are the exact legal definitions (for example 1 inch = 2.54 cm, 1 lb = 0.45359237 kg) and the arithmetic is exact, so results are not affected by floating-point rounding.')));
  setGroup();
}
