import { h, checkbox, button } from '../../ui.js';
import { textInput, split, card, job, fmt, copyButton, downloadText, stat, kids } from './_text-common.js';

const VIEWS = [['both', 'In both lists'], ['onlyA', 'Only in list A'], ['onlyB', 'Only in list B'], ['symdiff', 'In one list only'], ['union', 'All items (merged)']];

export async function mount(root) {
  const o = { ignoreCase: true, trim: true, collapseSpaces: false, ignoreEmpty: true, sort: false };
  let res = null; let view = 'both';
  const summary = h('div', { class: 'stat-grid' });
  const tabs = h('div', { class: 'segmented tx-tabs', role: 'tablist' });
  const outTa = h('textarea', { class: 'textarea tx-ta', readOnly: true, 'aria-label': 'Comparison result', placeholder: 'Paste a list on each side to compare them.' });
  const msg = h('div', { class: 'tx-msg', role: 'status' });
  const current = () => (res ? res[view].join('\n') : '');
  const show = () => {
    if (!res) { summary.replaceChildren(); tabs.replaceChildren(); outTa.value = ''; return; }
    const c = res.counts;
    summary.replaceChildren(stat('In both', fmt(c.both)), stat('Only in A', fmt(c.onlyA)), stat('Only in B', fmt(c.onlyB)), stat('A (unique)', fmt(c.aUnique)), stat('B (unique)', fmt(c.bUnique)), stat('All merged', fmt(c.union)));
    tabs.replaceChildren(...VIEWS.map(([id, label]) => h('button', { type: 'button', class: `seg${id === view ? ' active' : ''}`, role: 'tab', 'aria-selected': String(id === view), onclick: () => { view = id; show(); } }, `${label} (${fmt(c[id])})`)));
    const text = current();
    outTa.value = text.length > 400000 ? `${text.slice(0, 400000)}\n... (first part shown; Copy and Download give everything)` : text;
    msg.textContent = kids(c.aDuplicates && `List A had ${fmt(c.aDuplicates)} repeated line${c.aDuplicates === 1 ? '' : 's'}`, c.bDuplicates && `List B had ${fmt(c.bDuplicates)} repeated line${c.bDuplicates === 1 ? '' : 's'}`).join(' · ');
  };
  const run = async () => {
    if (!a.value && !b.value) { res = null; show(); return; }
    const r = await job('compareLists', [a.value, b.value, o], {}, (e) => { msg.textContent = e.message; });
    if (!r) return;
    res = r; show();
  };
  const a = textInput({ label: 'List A', short: true, onChange: run, sample: 'apple\nbanana\ncherry\ndate\nApple', placeholder: 'One item per line...', ariaLabel: 'List A' });
  const b = textInput({ label: 'List B', short: true, onChange: run, sample: 'banana\ncherry\nelderberry\nfig', placeholder: 'One item per line...', ariaLabel: 'List B' });
  const set = (k) => (v) => { o[k] = v; run(); };
  root.append(h('div', { class: 'tx' },
    split(a.el, b.el),
    card(h('div', { class: 'dv-opts' }, checkbox('Ignore upper/lower case', o.ignoreCase, set('ignoreCase')), checkbox('Trim spaces', o.trim, set('trim')), checkbox('Treat repeated spaces as one', o.collapseSpaces, set('collapseSpaces')), checkbox('Sort the result', o.sort, set('sort')))),
    summary,
    card(h('div', { class: 'dv-head' }, tabs, copyButton(current), button('Download', () => { const t = current(); if (t) downloadText(t, `${view}.txt`); }, { variant: 'ghost', iconName: 'Download' })), outTa, msg)));
}
