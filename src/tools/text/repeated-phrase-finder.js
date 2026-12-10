// Repeated Word & Phrase Finder: repeated words, overused words, repeated 2-6 word phrases and doubled words, with highlighting.
import { h, field, select, checkbox, numberInput, button } from '../../ui.js';
import { textInput, card, fmt, stat, table, copyButton, downloadText } from './_text-common.js';
import { analyseRepeats, occurrences } from './_text-repeat.mjs';
import './_social.css';

const SAMPLE = `Our new app helps small teams plan their week. With our new app, small teams can plan their week in minutes, not hours.

The app shows every task in one place. Every task has an owner, and every task has a due date. When a task is late, the the app sends a gentle reminder.

Small teams love it because it is simple. Simple tools get used, and tools that get used actually help small teams plan their week.`;

const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const pctFmt = (n) => `${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

export async function mount(root) {
  const o = { stopWords: true, minCount: 2, minN: 2, maxN: 6, hideContained: true, overused: 2 };
  let res = null; let view = 'phrases'; let active = null; let curIdx = 0;
  const stats = h('div', { class: 'stat-grid' });
  const tabs = h('div', { class: 'segmented tx-tabs', role: 'tablist' });
  const tableBox = h('div', {});
  const hl = h('div', { class: 'tx-preview so-hl', 'aria-label': 'Text with highlights' });
  const hlHead = h('div', { class: 'so-muted' });
  const nav = h('div', { class: 'tx-row' });

  const highlight = () => {
    const text = inp.value;
    let ranges = [];
    let cls = '';
    if (active && active.type === 'doubled') { ranges = res.doubled.map((d) => [d.start, d.end]); cls = 'dbl'; }
    else if (active) ranges = occurrences(text, active.term);
    const frag = []; let pos = 0;
    ranges.forEach(([a, b], i) => { frag.push(text.slice(pos, a), h('mark', { class: `${cls}${i === curIdx ? ' cur' : ''}`, 'data-i': i }, text.slice(a, b))); pos = b; });
    frag.push(text.slice(pos));
    hl.replaceChildren(...frag);
    hlHead.textContent = active ? (active.type === 'doubled' ? `${ranges.length} doubled word${ranges.length === 1 ? '' : 's'} highlighted.` : `"${active.term}" appears ${ranges.length} time${ranges.length === 1 ? '' : 's'}.`) : 'Click a word or phrase to highlight every place it appears.';
    const go = (d) => { if (!ranges.length) return; curIdx = (curIdx + d + ranges.length) % ranges.length; highlight(); hl.querySelector('mark.cur')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
    nav.replaceChildren(...(ranges.length > 1 ? [button('Previous', () => go(-1), { variant: 'ghost', iconName: 'ChevronUp' }), button('Next', () => go(1), { variant: 'ghost', iconName: 'ChevronDown' }), h('span', { class: 'so-muted' }, `${curIdx + 1} of ${ranges.length}`)] : []));
  };
  const pick = (a) => { active = a; curIdx = 0; show(); highlight(); const m = hl.querySelector('mark'); if (m) hl.scrollTop = Math.max(0, m.offsetTop - hl.offsetTop - 40); };

  const rows = () => (!res ? [] : view === 'phrases' ? res.phrases : view === 'words' ? res.words : res.doubled);
  const show = () => {
    if (!res) { stats.replaceChildren(); tabs.replaceChildren(); tableBox.replaceChildren(h('div', { class: 'dv-muted' }, 'Paste some text to find repeats.')); return; }
    const over = res.words.filter((w) => w.overused).length;
    stats.replaceChildren(stat('Words', fmt(res.total)), stat('Repeated phrases', fmt(res.phrases.length)), stat('Repeated words', fmt(res.words.length)), stat('Overused words', fmt(over)), stat('Doubled words', fmt(res.doubled.length)));
    const defs = [['phrases', `Phrases (${fmt(res.phrases.length)})`], ['words', `Words (${fmt(res.words.length)})`], ['doubled', `Doubled (${fmt(res.doubled.length)})`]];
    tabs.replaceChildren(...defs.map(([id, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(id === view), class: `seg${id === view ? ' active' : ''}`, 'data-tab': id, onclick: () => { view = id; show(); } }, label)));
    const list = rows();
    const termBtn = (term, type) => h('button', { type: 'button', class: 'so-term', 'data-term': term, onclick: () => pick({ term, type }) }, term);
    let body;
    if (view === 'doubled') {
      body = list.length ? h('div', { class: 'dv-col' }, h('div', { class: 'so-chips' }, list.map((d) => h('span', { class: 'so-chip' }, d.term))), button('Highlight all doubled words', () => pick({ type: 'doubled', term: '' }), { variant: 'secondary', iconName: 'Highlighter' }))
        : h('div', { class: 'dv-muted' }, 'No doubled words like "the the" found.');
    } else if (!list.length) body = h('div', { class: 'dv-muted' }, view === 'phrases' ? 'No phrase repeats with these settings.' : 'No word repeats with these settings.');
    else {
      const max = list[0].count;
      body = table([{ label: view === 'phrases' ? 'Phrase' : 'Word' }, { label: 'Count', num: true }, { label: 'Density', num: true }, { label: '' }],
        list.slice(0, 500).map((x) => [termBtn(x.term, view), fmt(x.count), pctFmt(x.pct), h('div', { class: 'tx-bar', style: { width: `${Math.max(2, (x.count / max) * 80)}px`, background: x.overused ? 'var(--warn)' : '' } })]),
        { rowClass: (r, i) => `${list[i].overused ? 'tx-flag' : ''}${active && active.term === list[i].term ? ' so-click active' : ' so-click'}` });
      body.querySelectorAll('tbody tr').forEach((tr, i) => tr.addEventListener('click', (e) => { if (!e.target.closest('button')) pick({ term: list[i].term, type: view }); }));
    }
    tableBox.replaceChildren(body, view === 'words' && list.some((w) => w.overused) ? h('div', { class: 'so-muted' }, `Shaded rows are overused: 3 or more uses and at least ${o.overused}% of all words.`) : '', list.length > 500 && view !== 'doubled' ? h('div', { class: 'so-muted' }, `Showing the top 500 of ${fmt(list.length)}.`) : '');
  };
  const run = () => {
    const text = inp.value;
    res = text.trim() ? analyseRepeats(text, o) : null;
    if (active && res && active.type !== 'doubled' && !occurrences(text, active.term).length) active = null;
    curIdx = 0;
    show(); highlight();
  };
  const inp = textInput({ label: 'Your text', prose: true, value: SAMPLE, sample: SAMPLE, onChange: run });
  const set = (k) => (v) => { o[k] = v; run(); };
  const num = (k, min, max) => numberInput(o[k], { min, max, step: k === 'overused' ? 0.5 : 1, onChange: (v) => { if (Number.isFinite(v)) set(k)(Math.max(min, Math.min(max, v))); }, style: { width: '90px' } });
  const sizes = [2, 3, 4, 5, 6].map((n) => [n, String(n)]);
  const listText = () => rows().map((x) => (view === 'doubled' ? x.term : `${x.term}\t${x.count}\t${pctFmt(x.pct)}`)).join('\n');
  root.append(h('div', { class: 'tx' }, inp.el,
    card(h('div', { class: 'dv-opts' },
      field('Shortest phrase', select(sizes, o.minN, (v) => set('minN')(+v))),
      field('Longest phrase', select(sizes, o.maxN, (v) => set('maxN')(+v))),
      field('Minimum repeats', num('minCount', 2, 100)),
      field('Overused at (% of words)', num('overused', 0.5, 50))),
    h('div', { class: 'dv-opts' },
      checkbox('Ignore common words (the, and, of...)', o.stopWords, set('stopWords')),
      checkbox('Hide shorter phrases inside longer ones with the same count', o.hideContained, set('hideContained')))),
    stats,
    h('div', { class: 'so-rp' },
      card(h('div', { class: 'dv-head' }, tabs,
        copyButton(listText, { label: 'Copy list', variant: 'ghost' }),
        button('CSV', () => { const r = rows(); if (r.length) downloadText(`term,count,percent\r\n${r.map((x) => `${csvCell(x.term)},${x.count ?? 1},${x.pct ?? ''}`).join('\r\n')}\r\n`, `repeated-${view}.csv`, 'text/csv'); }, { variant: 'ghost', iconName: 'Download' })),
      tableBox),
      card(h('div', { class: 'dv-head' }, h('h3', {}, 'Highlights')), hlHead, nav, hl)),
    h('p', { class: 'note' }, 'Case and punctuation are ignored, and phrases never run across the end of a sentence. With common words ignored, phrases that start or end with one (like "of the") are skipped. Word density is uses divided by all words; phrase density is uses times phrase length divided by all words. Your text stays in your browser.')));
  run();
}
