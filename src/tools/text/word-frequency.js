import { h, field, select, numberInput, checkbox, button } from '../../ui.js';
import { textInput, card, job, fmt, stat, table, downloadText, kids } from './_text-common.js';
import { freqCsv } from './_text-freq.js';

const LANGS = [['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['pt', 'Portuguese'], ['id', 'Indonesian'], ['hi', 'Hindi']];
const SAMPLE = 'The quick brown fox jumps over the lazy dog. The dog was not amused, but the fox was very pleased with itself.\n\nA quick brown fox is a clever animal. Clever animals find food easily, and the quick brown fox found plenty.';
const dur = (min) => { const s = Math.round(min * 60); return s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min ${s % 60 ? `${s % 60} sec` : ''}`.trim(); };

export async function mount(root) {
  const o = { ignoreCase: true, stopLangs: ['en'], minLength: 1, phraseSizes: [2, 3], numbers: true };
  let res = null; let view = 'words';
  const stats = h('div', { class: 'stat-grid' });
  const read = h('div', {});
  const tabs = h('div', { class: 'segmented tx-tabs' });
  const tableBox = h('div', {});
  const msg = h('div', { class: 'tx-msg', role: 'status' });
  const rowsOf = () => (!res ? [] : view === 'words' ? res.words : res.phrases[view === 'two' ? 2 : 3]);
  const show = () => {
    if (!res) { stats.replaceChildren(); read.replaceChildren(); tabs.replaceChildren(); tableBox.replaceChildren(); return; }
    stats.replaceChildren(stat('Words', fmt(res.totalWords)), stat('Different words', fmt(res.uniqueWords)), stat('Characters', fmt(res.chars)), stat('Sentences', fmt(res.sentences)), stat('Paragraphs', fmt(res.paragraphs)), stat('Reading time', dur(res.readingMinutes)), stat('Speaking time', dur(res.speakingMinutes)), stat('Avg. word length', fmt(res.avgWordLength)));
    const r = res.readability;
    read.replaceChildren(...kids(r && card(h('div', { class: 'dv-head' }, h('h3', {}, 'Readability (English formulas)'), h('span', { class: 'dv-badge info' }, r.level)),
      table([{ label: 'Score' }, { label: 'Value', num: true }, { label: 'What it means' }], [
        ['Flesch Reading Ease', fmt(r.fleschReadingEase), '0-100. Higher is easier; 60-70 is plain English.'],
        ['Flesch-Kincaid Grade', fmt(r.fleschKincaidGrade), 'US school grade needed to understand the text.'],
        ['Gunning Fog', fmt(r.gunningFog), 'Years of education needed; under 12 suits a wide audience.'],
        ['SMOG', fmt(r.smog), 'Grade level, based on words of 3+ syllables.'],
        ['Coleman-Liau', fmt(r.colemanLiau), 'Grade level, based on letters per word.'],
        ['Automated Readability', fmt(r.ari), 'Grade level, based on characters per word.'],
        ['Average grade', fmt(r.averageGrade), 'Mean of the five grade scores.']]),
      h('div', { class: 'dv-muted' }, `${fmt(r.wordsPerSentence)} words per sentence · ${fmt(r.syllablesPerWord)} syllables per word · ${fmt(r.counts.polysyllables)} words with 3+ syllables. Syllables are estimated, and these formulas are designed for English.`))));
    const tabDefs = [['words', `Words (${fmt(res.words.length)})`], ['two', `2-word phrases (${fmt(res.phrases[2].length)})`], ['three', `3-word phrases (${fmt(res.phrases[3].length)})`]];
    tabs.replaceChildren(...tabDefs.map(([id, label]) => h('button', { type: 'button', class: `seg${id === view ? ' active' : ''}`, onclick: () => { view = id; show(); } }, label)));
    const rows = rowsOf();
    const max = rows.length ? rows[0].count : 1;
    tableBox.replaceChildren(...kids(rows.length ? table([{ label: '#', num: true }, { label: view === 'words' ? 'Word' : 'Phrase' }, { label: 'Count', num: true }, { label: 'Density', num: true }, { label: '' }],
      rows.slice(0, 500).map((x, i) => [String(i + 1), x.term, fmt(x.count), `${x.pct.toLocaleString(undefined, { minimumFractionDigits: 2 })}%`, h('div', { class: 'tx-bar', style: { width: `${Math.max(2, (x.count / max) * 120)}px` } })]))
      : h('div', { class: 'dv-muted' }, view === 'words' ? 'No words to show with these settings.' : 'No phrase appears more than once.'),
    rows.length > 500 ? h('div', { class: 'dv-muted' }, `Showing the top 500 of ${fmt(rows.length)}. Download the CSV for all.`) : null));
  };
  const run = async () => {
    msg.textContent = '';
    if (!inp.value.trim()) { res = null; show(); return; }
    const r = await job('analyze', [inp.value, o], { timeout: 60000 }, (e) => { msg.textContent = e.message; });
    if (!r) return;
    res = r; show();
  };
  const inp = textInput({ label: 'Text', prose: true, sample: SAMPLE, onChange: run, stats: false });
  const set = (k) => (v) => { o[k] = v; run(); };
  let stopOn = true; let lang = 'en';
  const applyStops = () => { o.stopLangs = stopOn ? [lang] : null; run(); };
  root.append(h('div', { class: 'tx' }, inp.el,
    card(h('div', { class: 'dv-opts' },
      field('Common words to ignore', select(LANGS, lang, (v) => { lang = v; applyStops(); })),
      field('Shortest word to count', numberInput(1, { min: 1, max: 30, onChange: (v) => set('minLength')(Number.isFinite(v) ? v : 1) }), 'letters')),
    h('div', { class: 'dv-opts' }, checkbox('Ignore common words (the, and, of...)', stopOn, (v) => { stopOn = v; applyStops(); }), checkbox('Ignore upper/lower case', o.ignoreCase, set('ignoreCase')), checkbox('Count numbers', o.numbers, set('numbers')))),
    msg, stats, read,
    card(h('div', { class: 'dv-head' }, tabs, button('Download CSV', () => { const rows = rowsOf(); if (rows.length) downloadText(freqCsv(rows), `${view === 'words' ? 'word' : 'phrase'}-frequency.csv`, 'text/csv'); }, { variant: 'ghost', iconName: 'Download' })), tableBox)));
}
