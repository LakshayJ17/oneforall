import { h, select, input, checkbox, numberInput, button } from '../../ui.js';
import { head, textarea, copyButton, downloadButton, loadTextFile, debounce, randInt } from '../dev/_dev-common.js';

const lines = (t) => t.split(/\r?\n/);
const join = (a) => a.join('\n');

/** Operation definitions: defaults + apply(text, params). */
export const OPS = {
  trim: { name: 'Trim each line', defaults: {}, apply: (t) => join(lines(t).map((l) => l.trim())) },
  removeEmpty: { name: 'Remove empty lines', defaults: {}, apply: (t) => join(lines(t).filter((l) => l.trim() !== '')) },
  dedupe: { name: 'Remove duplicate lines', defaults: { ignoreCase: false, trimCompare: true },
    apply: (t, p) => { const seen = new Set(); return join(lines(t).filter((l) => { let k = p.trimCompare ? l.trim() : l; if (p.ignoreCase) k = k.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })); } },
  sort: { name: 'Sort lines', defaults: { order: 'az', ignoreCase: true },
    apply: (t, p) => {
      const a = lines(t);
      if (p.order === 'random') { for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return join(a); }
      const coll = new Intl.Collator(undefined, { numeric: p.order === 'natural' || p.order === 'natural-desc', sensitivity: p.ignoreCase ? 'base' : 'variant' });
      const num = (s) => { const m = /-?\d+(?:[.,]\d+)?/.exec(s); return m ? parseFloat(m[0].replace(',', '.')) : Number.POSITIVE_INFINITY; };
      const cmp = {
        az: (x, y) => coll.compare(x, y), za: (x, y) => coll.compare(y, x),
        natural: (x, y) => coll.compare(x, y), 'natural-desc': (x, y) => coll.compare(y, x),
        numeric: (x, y) => num(x) - num(y) || coll.compare(x, y), 'numeric-desc': (x, y) => num(y) - num(x) || coll.compare(x, y),
        length: (x, y) => x.length - y.length || coll.compare(x, y), 'length-desc': (x, y) => y.length - x.length || coll.compare(x, y),
      }[p.order];
      return join(a.sort(cmp));
    } },
  reverse: { name: 'Reverse line order', defaults: {}, apply: (t) => join(lines(t).reverse()) },
  filter: { name: 'Keep / remove lines containing', defaults: { mode: 'remove', text: '', regex: false, ignoreCase: true },
    apply: (t, p) => {
      if (!p.text) return t;
      let test;
      if (p.regex) { const re = new RegExp(p.text, p.ignoreCase ? 'i' : ''); test = (l) => re.test(l); } else { const n = p.ignoreCase ? p.text.toLowerCase() : p.text; test = (l) => (p.ignoreCase ? l.toLowerCase() : l).includes(n); }
      return join(lines(t).filter((l) => (p.mode === 'keep' ? test(l) : !test(l))));
    } },
  replace: { name: 'Find & replace', defaults: { find: '', repl: '', regex: false, ignoreCase: false },
    apply: (t, p) => {
      if (!p.find) return t;
      if (p.regex) return t.replace(new RegExp(p.find, `g${p.ignoreCase ? 'i' : ''}m`), p.repl.replace(/\\n/g, '\n').replace(/\\t/g, '\t'));
      const esc = p.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return t.replace(new RegExp(esc, `g${p.ignoreCase ? 'i' : ''}`), () => p.repl);
    } },
  prefix: { name: 'Add prefix / suffix', defaults: { pre: '', suf: '', skipEmpty: true }, apply: (t, p) => join(lines(t).map((l) => (p.skipEmpty && !l.trim() ? l : p.pre + l + p.suf))) },
  number: { name: 'Number lines', defaults: { start: 1, sep: '. ', skipEmpty: false },
    apply: (t, p) => { let n = Number.isFinite(p.start) ? p.start : 1; return join(lines(t).map((l) => (p.skipEmpty && !l.trim() ? l : `${n++}${p.sep}${l}`))); } },
  collapse: { name: 'Collapse repeated spaces', defaults: {}, apply: (t) => t.replace(/[ \t ]{2,}/g, ' ') },
  joinLines: { name: 'Remove line breaks (join lines)', defaults: { sep: ' ', keepParagraphs: false },
    apply: (t, p) => {
      const sep = p.sep.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
      if (p.keepParagraphs) return t.split(/\r?\n\s*\r?\n/).map((para) => lines(para).map((l) => l.trim()).filter(Boolean).join(sep)).join('\n\n');
      return lines(t).map((l) => l.trim()).filter(Boolean).join(sep);
    } },
  splitLines: { name: 'Split into lines at', defaults: { sep: ',' }, apply: (t, p) => (p.sep ? t.split(p.sep.replace(/\\n/g, '\n').replace(/\\t/g, '\t')).map((s) => s.trim()).join('\n') : t) },
  tabsToSpaces: { name: 'Tabs → spaces', defaults: { n: 4 }, apply: (t, p) => t.replace(/\t/g, ' '.repeat(Math.max(0, p.n | 0))) },
  spacesToTabs: { name: 'Leading spaces → tabs', defaults: { n: 4 }, apply: (t, p) => { const n = Math.max(1, p.n | 0); return join(lines(t).map((l) => l.replace(/^ +/, (s) => '\t'.repeat(Math.floor(s.length / n)) + ' '.repeat(s.length % n)))); } },
  accents: { name: 'Remove accents (é → e)', defaults: {}, apply: (t) => t.normalize('NFD').replace(/\p{M}+/gu, '').replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/Æ/g, 'AE').replace(/ø/g, 'o').replace(/Ø/g, 'O').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/ł/g, 'l').replace(/Ł/g, 'L').normalize('NFC') },
  stripHtml: { name: 'Strip HTML tags', defaults: {},
    apply: (t) => {
      const doc = new DOMParser().parseFromString(t, 'text/html'); // inert document: nothing runs or loads
      doc.querySelectorAll('script,style,noscript,template').forEach((e) => e.remove());
      doc.querySelectorAll('br').forEach((e) => e.replaceWith('\n'));
      doc.querySelectorAll('p,div,li,tr,h1,h2,h3,h4,h5,h6,section,article,blockquote,pre').forEach((e) => e.append('\n'));
      return doc.body.textContent.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    } },
  smartQuotes: { name: 'Straighten quotes & dashes', defaults: {}, apply: (t) => t.replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/ /g, ' ') },
  invisible: { name: 'Remove invisible characters', defaults: {}, apply: (t) => t.replace(/[​-‏‪-‮⁠-⁤﻿­]/g, '') },
};

export function runPipeline(text, ops) {
  let t = text;
  for (const op of ops) if (op.enabled !== false) t = OPS[op.type].apply(t, op.p);
  return t;
}

const SORT_ORDERS = [['az', 'A → Z'], ['za', 'Z → A'], ['natural', 'Natural (file2 < file10)'], ['natural-desc', 'Natural, descending'], ['numeric', 'Numeric ↑'], ['numeric-desc', 'Numeric ↓'], ['length', 'Length ↑'], ['length-desc', 'Length ↓'], ['random', 'Random shuffle']];

function stats(t) {
  const l = t === '' ? 0 : lines(t).length;
  const w = (t.match(/\S+/g) || []).length;
  return `${l} lines · ${w} words · ${[...t].length} characters`;
}

export async function mount(root) {
  const ops = [];
  const inTa = textarea({ class: 'textarea dv-ta', placeholder: 'Paste text here...', 'aria-label': 'Input text' });
  const outTa = textarea({ class: 'textarea dv-ta', readonly: true, 'aria-label': 'Result' });
  const inStats = h('div', { class: 'dv-muted' });
  const outStats = h('div', { class: 'dv-muted' });
  const err = h('div', { class: 'dv-err' });
  const list = h('div', { class: 'dv-ops' });

  function run() {
    inStats.textContent = stats(inTa.value);
    err.textContent = '';
    try { outTa.value = runPipeline(inTa.value, ops); } catch (e) { err.textContent = `✗ ${e.message}`; }
    outStats.textContent = stats(outTa.value);
  }
  const runD = debounce(run, 120);
  inTa.addEventListener('input', runD);

  function opControls(op) {
    const p = op.p;
    const on = (k) => (v) => { p[k] = v; runD(); };
    const txt = (k, ph, w = '140px') => input({ value: p[k], placeholder: ph, style: { width: w, fontFamily: 'var(--mono)' }, oninput: (e) => { p[k] = e.target.value; runD(); }, 'aria-label': ph });
    switch (op.type) {
      case 'sort': return [select(SORT_ORDERS, p.order, on('order')), checkbox('Ignore case', p.ignoreCase, on('ignoreCase'))];
      case 'dedupe': return [checkbox('Ignore case', p.ignoreCase, on('ignoreCase')), checkbox('Ignore surrounding spaces', p.trimCompare, on('trimCompare'))];
      case 'filter': return [select([['remove', 'Remove'], ['keep', 'Keep only']], p.mode, on('mode')), txt('text', 'text...'), checkbox('Regex', p.regex, on('regex')), checkbox('Ignore case', p.ignoreCase, on('ignoreCase'))];
      case 'replace': return [txt('find', 'Find'), txt('repl', 'Replace with'), checkbox('Regex', p.regex, on('regex')), checkbox('Ignore case', p.ignoreCase, on('ignoreCase'))];
      case 'prefix': return [txt('pre', 'Prefix', '110px'), txt('suf', 'Suffix', '110px'), checkbox('Skip empty lines', p.skipEmpty, on('skipEmpty'))];
      case 'number': return [numberInput(p.start, { style: { width: '80px' }, onChange: on('start'), 'aria-label': 'Start at' }), txt('sep', 'Separator', '80px'), checkbox('Skip empty lines', p.skipEmpty, on('skipEmpty'))];
      case 'joinLines': return [txt('sep', 'Separator (space)', '120px'), checkbox('Keep paragraphs', p.keepParagraphs, on('keepParagraphs'))];
      case 'splitLines': return [txt('sep', 'Separator', '100px')];
      case 'tabsToSpaces': case 'spacesToTabs': return [h('span', { class: 'dv-muted' }, 'Width'), numberInput(p.n, { min: 1, max: 16, style: { width: '70px' }, onChange: on('n'), 'aria-label': 'Tab width' })];
      default: return [];
    }
  }
  function renderOps() {
    list.replaceChildren(...(ops.length ? ops.map((op, i) => h('div', { class: 'dv-op' },
      h('input', { type: 'checkbox', checked: op.enabled !== false, title: 'Enable', onchange: (e) => { op.enabled = e.target.checked; run(); }, 'aria-label': 'Enable step' }),
      h('span', { class: 'dv-op-name' }, `${i + 1}. ${OPS[op.type].name}`),
      ...opControls(op),
      h('button', { type: 'button', class: 'icon-btn', title: 'Move up', disabled: i === 0, onclick: () => { [ops[i - 1], ops[i]] = [ops[i], ops[i - 1]]; renderOps(); run(); } }, '↑'),
      h('button', { type: 'button', class: 'icon-btn', title: 'Move down', disabled: i === ops.length - 1, onclick: () => { [ops[i + 1], ops[i]] = [ops[i], ops[i + 1]]; renderOps(); run(); } }, '↓'),
      h('button', { type: 'button', class: 'icon-btn danger', title: 'Remove step', onclick: () => { ops.splice(i, 1); renderOps(); run(); } }, '✕'))) : [h('div', { class: 'dv-muted' }, 'Add steps below. They run top to bottom, and the result updates as you type.')]));
  }
  function add(type) { ops.push({ type, p: structuredClone(OPS[type].defaults), enabled: true }); renderOps(); run(); }

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'dv-card' },
      head('Steps', button('Clear steps', () => { ops.length = 0; renderOps(); run(); }, { variant: 'ghost', iconName: 'Trash2' })),
      list,
      h('div', { class: 'dv-op-grid' }, Object.entries(OPS).map(([k, v]) => button(`+ ${v.name}`, () => add(k), { variant: 'secondary', class: 'btn btn-secondary btn-sm' }))),
      err),
    h('div', { class: 'dv-split' },
      h('div', { class: 'dv-col' }, head('Input', loadTextFile('.txt,.csv,.md,.log,.html,.json,text/*', (t) => { inTa.value = t; run(); })), inTa, inStats),
      h('div', { class: 'dv-col' }, head('Result', copyButton(() => outTa.value), downloadButton(() => outTa.value, 'cleaned.txt'), button('Use as input', () => { inTa.value = outTa.value; run(); }, { variant: 'ghost', iconName: 'CornerUpLeft' })), outTa, outStats))));
  add('trim');
  add('removeEmpty');
  renderOps();
  run();
}
