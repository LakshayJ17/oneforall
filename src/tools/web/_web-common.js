// Shared UI helpers for the Web & SEO tools.
import { h, segmented, button, download } from '../../ui.js';
import './_web.css';
export { head, downloadButton, kvRow, kids, copyText, copyButton, textarea, debounce, stat, loadTextFile, toolbar } from '../dev/_dev-common.js';
import { copyButton, head } from '../dev/_dev-common.js';

/** Titled card. */
export function card(title, ...children) {
  return h('section', { class: 'dv-card' }, title ? h('h3', { class: 'wb-card-title' }, title) : null, ...children.flat().filter((c) => c != null && c !== false));
}

/** Tab strip that swaps panes. tabsDef: [[id, label, buildFn]] - panes are built lazily, once. */
export function tabs(tabsDef, initial, onChange) {
  const panes = new Map();
  const host = h('div', { class: 'wb-pane' });
  const show = (id) => {
    if (!panes.has(id)) panes.set(id, tabsDef.find((t) => t[0] === id)[2]());
    host.replaceChildren(panes.get(id));
    if (onChange) onChange(id);
  };
  const seg = segmented(tabsDef.map(([id, label]) => [id, label]), initial || tabsDef[0][0], show);
  seg.classList.add('wb-tabs');
  const el = h('div', { class: 'wb-stack' }, seg, host);
  show(initial || tabsDef[0][0]);
  el.show = (id) => { [...seg.children].forEach((b, i) => { const on = tabsDef[i][0] === id; b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on)); }); show(id); };
  return el;
}

/** Read-only code box with Copy (+ optional Download). Returns { el, set(text), get() }. */
export function codeBox(title, { filename, type = 'text/plain', lang = '' } = {}) {
  const pre = h('pre', { class: 'dv-out wb-code', tabindex: 0, 'aria-label': title, 'data-lang': lang });
  let text = '';
  const actions = [copyButton(() => text, { variant: 'secondary', class: 'btn btn-secondary btn-sm' })];
  if (filename) actions.push(button('Download', () => { if (text) download(new Blob([text], { type: `${type};charset=utf-8` }), typeof filename === 'function' ? filename() : filename); }, { variant: 'ghost', iconName: 'Download', class: 'btn btn-ghost btn-sm' }));
  const el = h('div', { class: 'dv-col' }, head(title, ...actions), pre);
  return { el, pre, set(t) { text = t; pre.textContent = t; }, get: () => text };
}

/** localStorage-backed state (never throws). */
export function saved(key, def) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v === 'object' ? { ...def, ...v } : def; } catch { return def; }
}
export function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode / quota */ } }

export function badge(kind, text) { return h('span', { class: `dv-badge ${kind}` }, text); }
export const fmt = (n, d = 0) => Number(n).toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d });
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Today's date in the visitor's own time zone as YYYY-MM-DD (toISOString would give the UTC day). */
export const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
