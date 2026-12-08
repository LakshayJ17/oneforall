import { h, field, select, input, checkbox, button } from '../../ui.js';
import { textInput, split, card, job, fmt, copyButton, downloadText, table, kids } from './_text-common.js';
import { EXTRACTORS, toCsv } from './_text-extract.js';

const TYPES = [...Object.entries(EXTRACTORS).map(([id, e]) => [id, e.name]), ['phones', 'Phone numbers'], ['custom', 'Custom pattern (regex)']];
TYPES.splice(3, 0, TYPES.splice(TYPES.findIndex((t) => t[0] === 'phones'), 1)[0]);
const COUNTRIES = [['US', 'United States / Canada'], ['GB', 'United Kingdom'], ['IN', 'India'], ['AU', 'Australia'], ['DE', 'Germany'], ['FR', 'France'], ['ES', 'Spain'], ['IT', 'Italy'], ['BR', 'Brazil'], ['MX', 'Mexico'], ['ID', 'Indonesia'], ['JP', 'Japan'], ['CN', 'China'], ['RU', 'Russia'], ['ZA', 'South Africa'], ['NG', 'Nigeria'], ['PK', 'Pakistan'], ['BD', 'Bangladesh'], ['PH', 'Philippines'], ['TR', 'Türkiye'], ['AE', 'United Arab Emirates'], ['SA', 'Saudi Arabia'], ['NL', 'Netherlands'], ['SE', 'Sweden'], ['SG', 'Singapore']];
const SAMPLE = 'Contact Ana (ana.silva@example.com) or sales@shop.example.co.uk.\nSee https://example.com/pricing?plan=pro and www.example.org.\nCall +1 (415) 555-2671 or +44 20 7946 0958 before 2026-03-15.\nServer 192.168.1.20, colour #1a73e8, total 1,250.50 #launch @team';

export async function mount(root) {
  let type = 'emails'; let res = null;
  const defaultCountry = COUNTRIES.some((c) => c[0] === (navigator.language || '').split('-')[1]) ? navigator.language.split('-')[1] : 'US';
  const o = { dedupe: true, ignoreCase: true, sort: 'none', lower: false, country: defaultCountry, phoneFormat: 'international', pattern: '\\b[A-Z]{2,}\\d+\\b', flags: 'gu', group: 0 };
  const summary = h('div', { class: 'tx-msg', role: 'status' });
  const outBox = h('div', {});
  const listText = () => (res ? res.items.map((i) => i.value).join('\n') : '');
  const show = () => {
    if (!res) { outBox.replaceChildren(); summary.textContent = ''; return; }
    summary.className = 'tx-msg';
    summary.textContent = res.total ? `${fmt(res.total)} found, ${fmt(res.unique)} different.` : 'Nothing of this kind found in the text.';
    const rows = res.items.slice(0, 2000).map((i) => [i.value, fmt(i.count)]);
    outBox.replaceChildren(...kids(res.items.length ? table([{ label: 'Value', mono: true }, { label: 'Times', num: true }], rows) : null, res.items.length > 2000 ? h('div', { class: 'dv-muted' }, `Showing the first 2,000 of ${fmt(res.items.length)}. Copy or download for the full list.`) : null));
  };
  const run = async () => {
    const text = inp.value;
    if (!text) { res = null; show(); return; }
    const r = await job('extract', [text, type, o], { timeout: 15000 }, (e) => { res = null; show(); summary.textContent = e.message; summary.className = 'tx-msg err'; });
    if (!r) return;
    res = r; show();
  };
  const inp = textInput({ label: 'Text', sample: SAMPLE, onChange: run });
  const set = (k) => (v) => { o[k] = v; run(); };
  const phoneOpts = h('div', { class: 'dv-opts', hidden: true },
    field('Numbers without a country code are from', select(COUNTRIES, o.country, set('country'))),
    field('Write numbers as', select([['international', 'International (+1 415 555 2671)'], ['e164', 'Compact (+14155552671)'], ['national', 'National'], ['original', 'As written in the text']], o.phoneFormat, set('phoneFormat'))));
  const customOpts = h('div', { class: 'dv-opts', hidden: true },
    field('Pattern (regular expression)', input({ value: o.pattern, spellcheck: 'false', oninput: (e) => set('pattern')(e.target.value) })),
    field('Flags', input({ value: o.flags, style: { maxWidth: '90px' }, oninput: (e) => set('flags')(e.target.value) })),
    field('Group to keep', input({ type: 'number', value: 0, min: 0, max: 20, style: { maxWidth: '90px' }, oninput: (e) => set('group')(e.target.valueAsNumber || 0) }), '0 = whole match'));
  const typeSel = select(TYPES, type, (v) => { type = v; phoneOpts.hidden = v !== 'phones'; customOpts.hidden = v !== 'custom'; run(); });
  const result = h('div', { class: 'dv-col' },
    h('div', { class: 'dv-head' }, h('h3', {}, 'Found'), copyButton(listText), button('TXT', () => { const t = listText(); if (t) downloadText(t, `${type}.txt`); }, { variant: 'ghost', iconName: 'Download' }),
      button('CSV', () => { if (res && res.items.length) downloadText(toCsv(res.items, type), `${type}.csv`, 'text/csv'); }, { variant: 'ghost', iconName: 'Download' })),
    summary, outBox);
  root.append(h('div', { class: 'tx' },
    card(h('div', { class: 'dv-opts' }, field('What to extract', typeSel), field('Order', select([['none', 'As found'], ['az', 'A → Z'], ['count', 'Most frequent first']], o.sort, set('sort')))),
      phoneOpts, customOpts,
      h('div', { class: 'dv-opts' }, checkbox('Remove duplicates', o.dedupe, set('dedupe')), checkbox('Ignore upper/lower case when comparing', o.ignoreCase, set('ignoreCase')), checkbox('Convert to lowercase', o.lower, set('lower')))),
    split(inp.el, result)));
}
