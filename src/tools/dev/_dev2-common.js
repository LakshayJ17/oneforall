// Shared UI helpers for the developer tools.
import { h, button, download, select, field, formatBytes } from '../../ui.js';
import { head, textarea, copyButton, debounce, kids, loadTextFile, downloadButton, toolbar } from './_dev-common.js';
import './_dev2.css';

export { head, textarea, copyButton, debounce, kids, loadTextFile, downloadButton, toolbar };

/** Read-only code output with Copy / Download. getName() → file name. */
export function codeOutput({ label = 'Output', getName = () => 'output.txt', type = 'text/plain', rows = 'dv-ta' } = {}) {
  const ta = textarea({ class: `textarea ${rows}`, readonly: true, 'aria-label': label });
  const el = h('div', { class: 'dv-col' },
    head(label, copyButton(() => ta.value, { class: 'btn btn-secondary btn-sm' }), downloadButton(() => ta.value, getName, type)),
    ta);
  return { el, ta, set: (v) => { ta.value = v ?? ''; }, get: () => ta.value };
}

/** Editable code input with "Open file" / "Sample" / "Clear". */
export function codeInput({ label = 'Input', accept = '*', placeholder = '', sample, onInput, rows = 'dv-ta', onFile } = {}) {
  const ta = textarea({ class: `textarea ${rows}`, placeholder, 'aria-label': label });
  const fire = () => onInput && onInput(ta.value);
  ta.addEventListener('input', debounce(fire, 180));
  const set = (v, silent) => { ta.value = v; if (!silent) fire(); };
  const el = h('div', { class: 'dv-col' },
    head(label,
      loadTextFile(accept, (text, file) => { if (onFile) onFile(file, text); set(text); }),
      sample != null ? button('Sample', () => set(typeof sample === 'function' ? sample() : sample), { variant: 'ghost' }) : null,
      button('Clear', () => set(''), { variant: 'ghost' })),
    ta);
  return { el, ta, set, get: () => ta.value };
}

export const errorBox = () => {
  const el = h('div', { class: 'dv-err', role: 'alert', hidden: true });
  return { el, show: (m) => { el.textContent = m; el.hidden = !m; }, clear: () => { el.hidden = true; el.textContent = ''; } };
};

export const opts = (...children) => h('div', { class: 'dv-opts' }, ...children.filter(Boolean));
export const card = (...children) => h('div', { class: 'dv-card' }, ...children.filter(Boolean));
export const muted = (text) => h('div', { class: 'dv-muted' }, text);
export const sel = (label, options, value, onChange) => field(label, select(options, value, onChange));

/** gzip size of a string (bytes), or null where CompressionStream is missing. */
export async function gzipSize(text) {
  if (typeof CompressionStream === 'undefined') return null;
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return (await new Response(stream).arrayBuffer()).byteLength;
}
export const utf8Size = (s) => new Blob([s]).size;
export { formatBytes, download };

/** Simple data grid for row arrays. columns: string[]; rows: any[][] */
export function grid(columns, rows, { max = 500, numbered = true } = {}) {
  const fmt = (v) => {
    if (v === null || v === undefined) return h('span', { class: 'd2-null' }, 'null');
    if (typeof v === 'object') return JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? x.toString() : x));
    return String(v);
  };
  const shown = rows.slice(0, max);
  return h('div', { class: 'd2-grid-wrap', tabindex: 0 }, h('table', { class: 'dv-table d2-grid' },
    h('thead', {}, h('tr', {}, numbered ? h('th', { class: 'd2-rownum' }, '#') : null, columns.map((c) => h('th', {}, c)))),
    h('tbody', {}, shown.map((r, i) => h('tr', {}, numbered ? h('td', { class: 'd2-rownum' }, String(i + 1)) : null, r.map((v) => h('td', {}, fmt(v))))))));
}
