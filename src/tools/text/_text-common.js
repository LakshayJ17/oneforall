// Shared UI for the Text tools: one consistent input / output layout (paste, open, drop, sample, copy, download, live stats)
// and a background worker for heavy jobs.
import { h, button, download, formatBytes } from '../../ui.js';
import { copyText, copyButton, debounce, stat } from '../utils/_utils-common.js';
import '../dev/_dev.css';
import './_text.css';

export { copyText, copyButton, debounce, stat };
export const kids = (...a) => a.flat().filter((x) => x != null && x !== false);
export const fmt = (n) => (typeof n === 'number' ? n.toLocaleString() : n);

/* ------------------------------ worker ------------------------------ */

let worker = null;
let seq = 0;
const pending = new Map(); // id → { resolve, reject, timer, channel }

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./_text-worker.mjs', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    const p = pending.get(data.id);
    if (!p) return;
    pending.delete(data.id); clearTimeout(p.timer);
    if (data.error != null) p.reject(new Error(data.error)); else p.resolve(data.result);
  };
  worker.onerror = (e) => { for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error(e.message || 'The text worker crashed.')); } pending.clear(); worker = null; };
  return worker;
}
function killWorker(reason) {
  if (worker) worker.terminate();
  worker = null;
  for (const p of pending.values()) { clearTimeout(p.timer); p.reject(reason); }
  pending.clear();
}

export class Superseded extends Error { constructor() { super('superseded'); this.superseded = true; } }

/**
 * Run a job in the worker. A newer job on the same `channel` cancels the older one (its promise rejects with Superseded).
 * A job that runs longer than `timeout` ms is killed (protects against runaway regular expressions).
 */
export function runJob(op, args, { channel = op, timeout = 30000 } = {}) {
  // If an older job on this channel is still running, the worker is busy with stale work: restart it.
  for (const p of pending.values()) if (p.channel === channel) { killWorker(new Superseded()); break; }
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { if (pending.has(id)) killWorker(new Error(`Stopped after ${Math.round(timeout / 1000)} s: this is taking too long. Try a simpler pattern or a smaller text.`)); }, timeout);
    pending.set(id, { resolve, reject, timer, channel });
    getWorker().postMessage({ id, op, args });
  });
}
/** Run and ignore "superseded" rejections; other errors go to onError. */
export async function job(op, args, opts, onError) {
  try { return await runJob(op, args, opts); } catch (e) { if (e && e.superseded) return undefined; if (onError) { onError(e); return undefined; } throw e; }
}

/* ------------------------------ stats ------------------------------ */

export function quickStats(text) {
  const len = text.length;
  if (!len) return { chars: 0, words: 0, lines: 0, bytes: 0 };
  let lines = 1;
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) lines++;
  // Words: cheap regex count; skipped for very large inputs.
  const words = len <= 3_000_000 ? (text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length : null;
  let chars = len;
  if (len <= 3_000_000) { chars = 0; for (const _ of text) chars++; } // code points (not UTF-16 units)
  return { chars, words, lines, bytes: len <= 3_000_000 ? new TextEncoder().encode(text).length : null };
}
export function statsLine(text) {
  const s = quickStats(text);
  if (!s.chars) return '';
  return kids(`${fmt(s.chars)} characters`, s.words != null && `${fmt(s.words)} words`, `${fmt(s.lines)} line${s.lines === 1 ? '' : 's'}`, s.bytes != null && formatBytes(s.bytes)).join(' · ');
}

/* ------------------------------ input pane ------------------------------ */

const SHOW_LIMIT = 400_000; // characters rendered in an output box; the full text is still copied / downloaded

/**
 * Text input with header actions. Returns { el, ta, get value, set(text), focus() }.
 * opts: { label, placeholder, sample, accept, onChange(text), prose, short, value, ariaLabel, stats (default true), debounceMs }
 */
export function textInput(o = {}) {
  let huge = null; // text too large to edit comfortably in a textarea is held here
  const ta = h('textarea', { class: `textarea tx-ta${o.prose ? ' prose' : ''}${o.short ? ' tx-short' : ''}`, spellcheck: 'false', placeholder: o.placeholder || 'Type or paste text here, or drop a text file...', 'aria-label': o.ariaLabel || o.label || 'Input text' });
  const stats = h('div', { class: 'tx-stats', 'aria-live': 'off' });
  const api = {
    get value() { return huge ?? ta.value; },
    set(text, { silent = false } = {}) {
      if (text.length > 2_000_000) { huge = text; ta.value = `${text.slice(0, 200_000)}\n\n... (${fmt(text.length)} characters loaded; only the start is shown here, the whole text is processed)`; ta.readOnly = true; }
      else { huge = null; ta.readOnly = false; ta.value = text; }
      if (!silent) changed(true);
    },
    focus: () => ta.focus(),
    ta,
  };
  const fire = () => { if (o.stats !== false) stats.textContent = statsLine(api.value); o.onChange && o.onChange(api.value); };
  const slow = debounce(fire, o.debounceMs ?? 160);
  const slower = debounce(fire, 450);
  function changed(now) { if (now) fire(); else if (ta.value.length > 200_000) slower(); else slow(); }
  ta.addEventListener('input', () => { huge = null; changed(false); });

  const readFile = async (f) => {
    if (!f) return;
    if (f.size > 60 * 1024 * 1024) { stats.textContent = `${f.name} is ${formatBytes(f.size)}. Text files up to 60 MB can be opened here.`; return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch {
      // Not UTF-8: UTF-16 with BOM, otherwise Windows-1252.
      text = buf[0] === 0xff && buf[1] === 0xfe ? new TextDecoder('utf-16le').decode(buf) : buf[0] === 0xfe && buf[1] === 0xff ? new TextDecoder('utf-16be').decode(buf) : new TextDecoder('windows-1252').decode(buf);
    }
    api.set(text.replace(/^﻿/, ''));
    o.onFile && o.onFile(f);
  };
  const fileIn = h('input', { type: 'file', accept: o.accept || '.txt,.md,.csv,.tsv,.log,.json,.xml,.html,.htm,.srt,.vtt,.yaml,.yml,.ini,.conf,.sql,.js,.ts,.css,.py,text/*', hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; readFile(f); } });
  ta.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); ta.classList.add('drag'); } });
  ta.addEventListener('dragleave', () => ta.classList.remove('drag'));
  ta.addEventListener('drop', (e) => { ta.classList.remove('drag'); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) { e.preventDefault(); readFile(f); } });

  const pasteBtn = button('Paste', async () => {
    try { const t = await navigator.clipboard.readText(); if (t) api.set(t); } catch { ta.focus(); stats.textContent = 'Your browser blocked clipboard access. Press Ctrl/⌘ + V in the box instead.'; }
  }, { variant: 'ghost', iconName: 'ClipboardPaste' });
  const actions = kids(
    pasteBtn,
    h('span', {}, button('Open file', () => fileIn.click(), { variant: 'ghost', iconName: 'FolderOpen' }), fileIn),
    o.sample != null && button('Sample', () => api.set(typeof o.sample === 'function' ? o.sample() : o.sample), { variant: 'ghost', iconName: 'Sparkles' }),
    button('Clear', () => { api.set(''); ta.focus(); }, { variant: 'ghost', iconName: 'Eraser' }));
  api.el = h('div', { class: 'dv-col' }, h('div', { class: 'dv-head' }, h('h3', {}, o.label || 'Input'), ...actions), ta, o.stats === false ? null : stats);
  if (o.value) api.set(o.value, { silent: true });
  if (o.stats !== false && o.value) stats.textContent = statsLine(o.value);
  return api;
}

/**
 * Read-only output with Copy / Download. Returns { el, set(text), get text, ta, setMessage(text, kind) }.
 * opts: { label, filename (string | fn), mime, prose, short, placeholder, extra: Node[] , stats (default true) }
 */
export function textOutput(o = {}) {
  let full = '';
  const ta = h('textarea', { class: `textarea tx-ta${o.prose ? ' prose' : ''}${o.short ? ' tx-short' : ''}`, readOnly: true, spellcheck: 'false', placeholder: o.placeholder || 'The result appears here.', 'aria-label': o.label || 'Result' });
  const stats = h('div', { class: 'tx-stats' });
  const msg = h('div', { class: 'tx-msg', role: 'status' });
  const api = {
    get text() { return full; },
    ta,
    set(text) {
      full = text ?? '';
      ta.value = full.length > SHOW_LIMIT ? `${full.slice(0, SHOW_LIMIT)}\n\n... (showing the first ${fmt(SHOW_LIMIT)} of ${fmt(full.length)} characters; Copy and Download give the whole result)` : full;
      if (o.stats !== false) stats.textContent = statsLine(full);
    },
    setMessage(text = '', kind = '') { msg.textContent = text; msg.className = `tx-msg${kind ? ` ${kind}` : ''}`; },
  };
  const dl = button('Download', () => { if (!full) return; const name = typeof o.filename === 'function' ? o.filename() : o.filename || 'result.txt'; download(new Blob([full], { type: `${o.mime || 'text/plain'};charset=utf-8` }), name); }, { variant: 'ghost', iconName: 'Download' });
  api.el = h('div', { class: 'dv-col' }, h('div', { class: 'dv-head' }, h('h3', {}, o.label || 'Result'), ...kids(o.extra), copyButton(() => full), dl), ta, msg, o.stats === false ? null : stats);
  return api;
}

export const split = (...cols) => h('div', { class: 'dv-split' }, ...cols);
export const optsRow = (...c) => h('div', { class: 'dv-opts' }, ...kids(c));
export const card = (...c) => h('div', { class: 'dv-card' }, ...kids(c));
export const note = (text, warn = false) => h('p', { class: `note${warn ? ' warn' : ''}` }, text);
export const msgLine = () => { const el = h('div', { class: 'tx-msg', role: 'status' }); return { el, set(text = '', kind = '') { el.textContent = text; el.className = `tx-msg${kind ? ` ${kind}` : ''}`; } }; };

/** Small table from rows of cells (strings or Nodes). cols: [{ label, num, mono }] */
export function table(cols, rows, { rowClass } = {}) {
  return h('div', { class: 'tx-table-wrap' }, h('table', { class: 'tx-table' },
    h('thead', {}, h('tr', {}, cols.map((c) => h('th', { class: c.num ? 'num' : '' }, c.label)))),
    h('tbody', {}, rows.map((r, i) => h('tr', { class: rowClass ? rowClass(r, i) || '' : '' }, r.map((cell, k) => h('td', { class: `${cols[k].num ? 'num' : ''}${cols[k].mono ? ' mono' : ''}` }, cell == null ? '' : cell)))))));
}

export function downloadText(text, name, mime = 'text/plain') { download(new Blob([text], { type: `${mime};charset=utf-8` }), name); }
