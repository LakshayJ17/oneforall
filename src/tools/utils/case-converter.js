import { h } from '../../ui.js';
import { textarea, copyButton, toolbar, debounce, loadTextFile } from './_utils-common.js';

/** Split an identifier or phrase into words: "myHTTPServer_v2 test" → ["my","HTTP","Server","v2","test"] */
export function splitWords(s) {
  return s
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2') // fooBar → foo Bar
    .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, '$1 $2') // HTTPServer → HTTP Server
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const cap = (w) => (w ? w[0].toLocaleUpperCase() + w.slice(1).toLocaleLowerCase() : w);
const SMALL = new Set('a an and as at but by en for if in nor of on or per the to v vs via'.split(' '));

/** Apply fn per line so multi-line input converts line by line for identifier styles. */
const perLine = (fn) => (s) => s.split('\n').map(fn).join('\n');

export const CASES = [
  ['UPPER CASE', (s) => s.toLocaleUpperCase()],
  ['lower case', (s) => s.toLocaleLowerCase()],
  ['Title Case', (s) => s.toLocaleLowerCase().replace(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu, (w, offset, str) => {
    const before = str.slice(0, offset);
    const first = !/[\p{L}\p{N}]/u.test(before) || /[.:!?]\s*$/.test(before);
    return !first && SMALL.has(w) ? w : cap(w);
  })],
  ['Sentence case', (s) => s.toLocaleLowerCase().replace(/(^\s*|[.!?]\s+|\n\s*)(\p{L})/gu, (m, p, c) => p + c.toLocaleUpperCase()).replace(/(^|\s)i(?=[\s'’,;:!?]|$)/gm, '$1I')],
  ['camelCase', perLine((s) => splitWords(s).map((w, i) => (i ? cap(w) : w.toLocaleLowerCase())).join(''))],
  ['PascalCase', perLine((s) => splitWords(s).map(cap).join(''))],
  ['snake_case', perLine((s) => splitWords(s).map((w) => w.toLocaleLowerCase()).join('_'))],
  ['kebab-case', perLine((s) => splitWords(s).map((w) => w.toLocaleLowerCase()).join('-'))],
  ['CONSTANT_CASE', perLine((s) => splitWords(s).map((w) => w.toLocaleUpperCase()).join('_'))],
  ['dot.case', perLine((s) => splitWords(s).map((w) => w.toLocaleLowerCase()).join('.'))],
  ['aLtErNaTiNg cAsE', (s) => { let i = 0; return [...s].map((c) => (/\p{L}/u.test(c) ? (i++ % 2 ? c.toLocaleUpperCase() : c.toLocaleLowerCase()) : c)).join(''); }],
  ['iNVERSE cASE', (s) => [...s].map((c) => { const u = c.toLocaleUpperCase(); return c === u ? c.toLocaleLowerCase() : u; }).join('')],
];

export async function mount(root) {
  const ta = textarea({ class: 'textarea prose', placeholder: 'Type or paste text to convert...', 'aria-label': 'Input text', style: { minHeight: '180px' } });
  ta.value = 'The quick brown fox jumps over the lazy dog';
  const grid = h('div', { class: 'ut-case-grid' });
  const outs = CASES.map(([name, fn]) => {
    const out = h('div', { class: 'ut-case-out' });
    const item = h('div', { class: 'ut-case-item' },
      h('div', { class: 'ut-case-head' }, h('span', { class: 'ut-case-name' }, name),
        h('span', { class: 'ut-toolbar' },
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: 'Replace input with this', onclick: () => { ta.value = fn(ta.value); update(); } }, 'Use'),
          copyButton(() => out.textContent, { class: 'btn btn-secondary btn-sm' }))),
      out);
    grid.append(item);
    return [out, fn];
  });
  const update = () => { for (const [out, fn] of outs) out.textContent = ta.value ? fn(ta.value) : ''; };
  ta.addEventListener('input', debounce(update, 60));
  update();
  root.append(h('div', { class: 'stack' },
    h('div', { class: 'card stack' },
      toolbar(loadTextFile('.txt,.md,text/*', (t) => { ta.value = t; update(); }, 'Open text file'),
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { ta.value = ''; update(); ta.focus(); } }, 'Clear')),
      ta),
    grid));
}
