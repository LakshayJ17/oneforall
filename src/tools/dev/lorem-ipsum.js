import { h, select, field, checkbox, numberInput, button } from '../../ui.js';
import { head, copyButton, downloadButton } from './_dev-common.js';

const WORDS = ('lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum '
  + 'curabitur pretium tincidunt lacus nulla gravida orci a odio nullam varius turpis et commodo pharetra est eros bibendum elit nec luctus magna felis sollicitudin mauris integer dignissim ligula vitae porttitor maecenas sagittis vulputate risus cras scelerisque metus quisque tristique faucibus vestibulum ante primis ultrices posuere cubilia curae donec tellus augue fringilla iaculis semper morbi accumsan sapien pellentesque habitant senectus netus malesuada fames ac egestas praesent placerat viverra suscipit').split(' ');
const CLASSIC = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.';

const rnd = (n) => Math.floor(Math.random() * n);
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export function sentence() {
  const n = 6 + rnd(10);
  const w = Array.from({ length: n }, () => WORDS[rnd(WORDS.length)]);
  if (n > 9 && Math.random() < 0.5) w[3 + rnd(n - 6)] += ',';
  return `${cap(w.join(' '))}.`;
}
export function paragraph() {
  return Array.from({ length: 4 + rnd(4) }, sentence).join(' ');
}

export function generate({ unit = 'paragraphs', count = 3, classic = true, html = false }) {
  count = Math.max(1, Math.min(1000, count | 0));
  let items;
  if (unit === 'words') {
    const w = Array.from({ length: count }, () => WORDS[rnd(WORDS.length)]);
    if (classic) CLASSIC.replace(/[.,]/g, '').toLowerCase().split(' ').slice(0, count).forEach((x, i) => { w[i] = x; });
    const text = cap(w.join(' '));
    return html ? `<p>${text}</p>` : text;
  }
  if (unit === 'sentences') items = Array.from({ length: count }, sentence);
  else if (unit === 'list') items = Array.from({ length: count }, () => sentence().replace(/\.$/, ''));
  else items = Array.from({ length: count }, paragraph);
  if (classic) {
    if (unit === 'paragraphs') items[0] = `${CLASSIC} ${items[0]}`;
    else items[0] = unit === 'list' ? CLASSIC.replace(/\.$/, '') : CLASSIC;
  }
  if (unit === 'list') return html ? `<ul>\n${items.map((s) => `  <li>${s}</li>`).join('\n')}\n</ul>` : items.map((s) => `• ${s}`).join('\n');
  if (unit === 'sentences') return html ? `<p>${items.join(' ')}</p>` : items.join(' ');
  return html ? items.map((p) => `<p>${p}</p>`).join('\n\n') : items.join('\n\n');
}

export async function mount(root) {
  const st = { unit: 'paragraphs', count: 3, classic: true, html: false };
  const out = h('textarea', { class: 'textarea prose dv-ta', readonly: true, 'aria-label': 'Generated text' });
  const stats = h('div', { class: 'dv-muted' });
  function gen() {
    out.value = generate(st);
    const words = out.value.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
    stats.textContent = `${words} words · ${out.value.length} characters`;
  }
  root.append(h('div', { class: 'stack' },
    h('div', { class: 'dv-card' }, h('div', { class: 'dv-opts' },
      field('Generate', select([['paragraphs', 'Paragraphs'], ['sentences', 'Sentences'], ['words', 'Words'], ['list', 'List items']], st.unit, (v) => { st.unit = v; gen(); })),
      field('How many', numberInput(st.count, { min: 1, max: 1000, onChange: (v) => { if (v >= 1) { st.count = v; gen(); } }, style: { width: '110px' } })),
      checkbox('Start with "Lorem ipsum..."', st.classic, (v) => { st.classic = v; gen(); }),
      checkbox('Wrap in HTML tags', st.html, (v) => { st.html = v; gen(); }),
      button('Regenerate', gen, { iconName: 'RefreshCw' }))),
    h('div', { class: 'dv-col' }, head('Text', copyButton(() => out.value), downloadButton(() => out.value, () => (st.html ? 'lorem-ipsum.html' : 'lorem-ipsum.txt'))), out, stats)));
  gen();
}
