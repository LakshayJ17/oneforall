// Shared helpers for Developer tools. Re-exports the Utilities helpers so tools import from one place.
import { h, button, download } from '../../ui.js';
import './_dev.css';
export { copyText, copyButton, textarea, debounce, stat, loadTextFile, toolbar } from '../utils/_utils-common.js';
import { copyButton } from '../utils/_utils-common.js';

/** Column header with title and actions. */
export function head(title, ...actions) {
  return h('div', { class: 'dv-head' }, h('h3', {}, title), ...actions);
}

/** A "Download" ghost button that saves getText() as a file. */
export function downloadButton(getText, filename, type = 'text/plain', label = 'Download') {
  return button(label, () => {
    const t = typeof getText === 'function' ? getText() : getText;
    if (t == null || t === '') return;
    const name = typeof filename === 'function' ? filename() : filename;
    download(new Blob([t], { type: `${type};charset=utf-8` }), name);
  }, { variant: 'ghost', iconName: 'Download' });
}

/** Label/value row with copy. */
export function kvRow(label, value, { copy = true } = {}) {
  const val = h('div', { class: 'dv-row-val' }, value ?? '');
  return h('div', { class: 'dv-row' }, h('div', { class: 'dv-row-label' }, label), val,
    copy ? copyButton(() => val.textContent, { label: 'Copy', variant: 'ghost', class: 'btn btn-ghost btn-sm' }) : h('span'));
}

/** Convert absolute offset to {line, col} (1-based). */
export function lineCol(text, pos) {
  const before = text.slice(0, pos);
  const line = before.split('\n').length;
  return { line, col: pos - before.lastIndexOf('\n') };
}

/** Uniform random integer in [0, n) using rejection sampling (no modulo bias). */
export function randInt(n) {
  if (n <= 0 || n > 2 ** 32) throw new Error('bad range');
  const limit = Math.floor(2 ** 32 / n) * n;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % n;
  }
}

/** Safe children for replaceChildren (drops null/false). */
export const kids = (...a) => a.flat().filter((x) => x != null && x !== false);
