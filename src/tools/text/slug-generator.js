import { h, field, select, numberInput, checkbox } from '../../ui.js';
import { textInput, textOutput, split, card } from './_text-common.js';
import { slugifyBulk } from './_text-slug.js';

export async function mount(root) {
  const o = { separator: '-', lowercase: true, maxLength: 0, stopWords: false, other: 'strip', symbols: true, german: false, keepDots: false, unique: true };
  const out = textOutput({ label: 'Slugs', filename: 'slugs.txt', short: true });
  const run = () => {
    const v = inp.value;
    if (!v.trim()) { out.set(''); out.setMessage(''); return; }
    const res = slugifyBulk(v, o);
    out.set(res);
    const empty = res.split('\n').filter((l, i) => l === '' && v.replace(/\r\n?/g, '\n').split('\n')[i].trim() !== '').length;
    out.setMessage(empty ? `${empty} line${empty === 1 ? '' : 's'} had no letters that can be written in Latin characters. Choose "Keep" for other scripts to keep them.` : '', empty ? 'err' : '');
  };
  const inp = textInput({ label: 'Titles (one per line)', short: true, prose: true, value: '10 Tips for Café Owners & Bakers!\nПривет, мир\nDon’t Stop Believin’\nÜber uns – Größe & Preise', onChange: run, stats: false });
  const set = (k) => (v) => { o[k] = v; run(); };
  root.append(h('div', { class: 'tx' },
    card(h('div', { class: 'dv-opts' },
      field('Separator', select([['-', 'Hyphen (my-title)'], ['_', 'Underscore (my_title)'], ['.', 'Dot (my.title)'], ['', 'None (mytitle)']], o.separator, set('separator'))),
      field('Maximum length', numberInput(0, { min: 0, max: 500, onChange: (v) => set('maxLength')(Number.isFinite(v) ? v : 0) }), '0 = no limit. Cuts at a word.'),
      field('Other scripts (中文, العربية, हिन्दी...)', select([['strip', 'Remove'], ['keep', 'Keep as they are']], o.other, set('other')), 'Latin accents, Cyrillic and Greek are converted to a-z.')),
    h('div', { class: 'dv-opts' }, checkbox('Lowercase', o.lowercase, set('lowercase')), checkbox('Remove filler words (a, the, of...)', o.stopWords, set('stopWords')), checkbox('Write & as "and", % as "percent"', o.symbols, set('symbols')),
      checkbox('German style (ä → ae, ö → oe, ü → ue)', o.german, set('german')), checkbox('Keep dots (v2.0)', o.keepDots, set('keepDots')), checkbox('Make repeated slugs unique (-2, -3...)', o.unique, set('unique')))),
    split(inp.el, out.el)));
  run();
}
