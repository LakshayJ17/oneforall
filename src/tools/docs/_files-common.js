// Shared helpers for the "files" batch (email, contacts, calendar, GPS, notebooks, comics, fonts, e-books, file utilities).
import { h, icon, button, formatBytes } from '../../ui.js';
import './_files.css';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const baseOf = (name) => (name || 'file').replace(/\.[^./\\]+$/, '') || 'file';
export const extOf = (name) => { const m = /\.([^./\\]+)$/.exec(name || ''); return m ? m[1].toLowerCase() : ''; };
export const natCompare = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
export const yieldUI = () => new Promise((r) => setTimeout(r, 0));
export const fmtInt = (n) => Number(n).toLocaleString();
export const safeName = (s, fallback = 'file') => (String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || fallback);

/* ---------------- CSV ---------------- */
export const csvCell = (v, delim = ',') => { const s = v == null ? '' : String(v); return /["\n\r]/.test(s) || s.includes(delim) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCsv = (rows, delim = ',') => rows.map((r) => r.map((c) => csvCell(c, delim)).join(delim)).join('\r\n') + '\r\n';
export const csvBlob = (rows) => new Blob(['﻿', toCsv(rows)], { type: 'text/csv;charset=utf-8' });

/** RFC 4180 CSV parser → array of rows. */
export function parseCsv(text, delim) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  if (!delim) {
    const head = text.slice(0, 5000).split(/\r?\n/)[0] || '';
    const count = (d) => head.split(d).length;
    delim = [',', ';', '\t', '|'].sort((a, b) => count(b) - count(a))[0];
  }
  const rows = [];
  let row = []; let cell = ''; let q = false; let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i += 2; continue; } q = false; i++; continue; }
      cell += ch; i++; continue;
    }
    if (ch === '"' && cell === '') { q = true; i++; continue; }
    if (ch === delim) { row.push(cell); cell = ''; i++; continue; }
    if (ch === '\r') { if (text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; i++; continue; }
    if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; continue; }
    cell += ch; i++;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.length > 1 || (r[0] || '').trim() !== '');
}

/* ---------------- Text encoding detection (own, no external detector) ---------------- */
const CANDIDATES = ['windows-1252', 'windows-1251', 'shift_jis', 'gbk', 'big5', 'euc-kr', 'windows-1250', 'windows-1253', 'windows-1254', 'windows-1255', 'windows-1256', 'iso-8859-2', 'koi8-r'];
const isLatinExt = (c) => c >= 0xc0 && c <= 0x24f && c !== 0xd7 && c !== 0xf7;
function scoreText(s) {
  let score = 0; const n = Math.min(s.length, 20000);
  for (let i = 0; i < n; i++) {
    const c = s.charCodeAt(i);
    if (c === 0xfffd) score -= 12;
    else if (c < 0x20 && c !== 9 && c !== 10 && c !== 13) score -= 6;
    else if (c >= 0x80 && c < 0xa0) score -= 6;
    else if (c < 0x80) score += 0.05;
    else if (isLatinExt(c)) {
      // Real Western text has accents next to plain letters; a run of accented letters means a wrong code page.
      const p = i > 0 ? s.charCodeAt(i - 1) : 32; const q = i + 1 < n ? s.charCodeAt(i + 1) : 32;
      score += isLatinExt(p) && isLatinExt(q) ? -0.6 : 1;
    } else if (c >= 0x3040 && c <= 0x30ff) score += 1.6; // kana: strongly Japanese
    else if (c >= 0xac00 && c <= 0xd7a3) {
      // Hangul: strongly Korean, unless it sits right next to Han ideographs (Chinese read with a Korean code page).
      const han = (x) => x >= 0x4e00 && x <= 0x9fff;
      score += han(s.charCodeAt(i - 1)) || han(s.charCodeAt(i + 1)) ? -1 : 1.3;
    }
    else if ((c >= 0x400 && c <= 0x4ff) || (c >= 0x370 && c <= 0x3ff)) {
      // Cyrillic / Greek: a wrong code page mixes scripts and case inside words (e.g. "Pшнliљ", "уЯЕЫШ").
      const p = i > 0 ? s.charCodeAt(i - 1) : 32; const ch = s[i]; const pc = s[i - 1] || ' ';
      const mixed = (p >= 0x41 && p <= 0x7a && /[A-Za-z]/.test(pc));
      const caseFlip = ch !== ch.toLowerCase() && pc !== pc.toUpperCase();
      score += mixed || caseFlip ? -1 : 1;
    }
    else if ((c >= 0x400 && c <= 0x4ff) || (c >= 0x4e00 && c <= 0x9fff) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0x370 && c <= 0x3ff) || (c >= 0x590 && c <= 0x6ff) || (c >= 0x3000 && c <= 0x303f) || (c >= 0xff01 && c <= 0xff5e)) score += 1;
    else if (c >= 0xa0 && c < 0xc0) score -= 0.4; // symbols block: plausible but rare in running text
    else score -= 0.2;
  }
  return score / Math.max(1, n);
}
/** Guess the encoding of a text file. Returns { encoding, text, confident }. */
export function detectEncoding(bytes, hint) {
  const b = bytes;
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return { encoding: 'utf-8', text: new TextDecoder('utf-8').decode(b.subarray(3)), confident: true };
  if (b[0] === 0xff && b[1] === 0xfe) return { encoding: 'utf-16le', text: new TextDecoder('utf-16le').decode(b.subarray(2)), confident: true };
  if (b[0] === 0xfe && b[1] === 0xff) return { encoding: 'utf-16be', text: new TextDecoder('utf-16be').decode(b.subarray(2)), confident: true };
  if (hint) { try { return { encoding: hint, text: new TextDecoder(hint).decode(b), confident: true }; } catch { /* unknown label */ } }
  // BOM-less UTF-16: many NULs in alternating positions.
  const probe = b.subarray(0, Math.min(b.length, 4000));
  let evenNul = 0; let oddNul = 0;
  for (let i = 0; i < probe.length; i++) if (probe[i] === 0) { if (i % 2) oddNul++; else evenNul++; }
  if (probe.length > 8 && oddNul > probe.length * 0.2 && evenNul < probe.length * 0.05) return { encoding: 'utf-16le', text: new TextDecoder('utf-16le').decode(b), confident: false };
  if (probe.length > 8 && evenNul > probe.length * 0.2 && oddNul < probe.length * 0.05) return { encoding: 'utf-16be', text: new TextDecoder('utf-16be').decode(b), confident: false };
  try { return { encoding: 'utf-8', text: new TextDecoder('utf-8', { fatal: true }).decode(b), confident: true }; } catch { /* not UTF-8 */ }
  const sample = b.subarray(0, Math.min(b.length, 60000));
  let best = null;
  for (const enc of CANDIDATES) {
    let s;
    try { s = new TextDecoder(enc).decode(sample); } catch { continue; }
    let sc = scoreText(s);
    if (enc === 'windows-1252') sc += 0.02; // tie-break towards the most common legacy encoding
    if (!best || sc > best.sc) best = { enc, sc };
  }
  const encoding = best ? best.enc : 'windows-1252';
  return { encoding, text: new TextDecoder(encoding).decode(b), confident: false };
}
export const ENCODINGS = ['utf-8', 'utf-16le', 'utf-16be', ...CANDIDATES];

/* ---------------- SHA-256 (incremental, for files of any size) ---------------- */
const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
export class Sha256 {
  constructor() {
    this.h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    this.buf = new Uint8Array(64); this.len = 0; this.total = 0; this.w = new Uint32Array(64);
  }
  _block(p, o) {
    const w = this.w; const H = this.h;
    for (let i = 0; i < 16; i++) w[i] = (p[o + i * 4] << 24) | (p[o + i * 4 + 1] << 16) | (p[o + i * 4 + 2] << 8) | p[o + i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15]; const b = w[i - 2];
      w[i] = (w[i - 16] + (((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3)) + w[i - 7] + (((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10))) | 0;
    }
    let a = H[0]; let b = H[1]; let c = H[2]; let d = H[3]; let e = H[4]; let f = H[5]; let g = H[6]; let hh = H[7];
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += hh;
  }
  update(data) {
    let o = 0; const n = data.length; this.total += n;
    if (this.len) {
      const take = Math.min(64 - this.len, n);
      this.buf.set(data.subarray(0, take), this.len); this.len += take; o = take;
      if (this.len === 64) { this._block(this.buf, 0); this.len = 0; }
    }
    for (; o + 64 <= n; o += 64) this._block(data, o);
    if (o < n) { this.buf.set(data.subarray(o), 0); this.len = n - o; }
    return this;
  }
  hex() {
    const bits = this.total * 8;
    const pad = new Uint8Array(((this.len + 9 + 63) & ~63) - this.len);
    pad[0] = 0x80;
    const dv = new DataView(pad.buffer);
    dv.setUint32(pad.length - 8, Math.floor(bits / 0x100000000)); dv.setUint32(pad.length - 4, bits >>> 0);
    const t = this.total; this.update(pad); this.total = t;
    return [...this.h].map((x) => x.toString(16).padStart(8, '0')).join('');
  }
}
const hexOf = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
/** SHA-256 of a Blob. Small blobs use WebCrypto; large ones are streamed through the incremental hasher. */
export async function sha256Blob(blob, onProgress, { signal } = {}) {
  const subtle = globalThis.crypto && crypto.subtle;
  if (subtle && blob.size <= 64 * 1024 * 1024) { const d = await subtle.digest('SHA-256', await blob.arrayBuffer()); if (onProgress) onProgress(1); return hexOf(d); }
  const hs = new Sha256(); const STEP = 8 * 1024 * 1024;
  for (let o = 0; o < blob.size; o += STEP) {
    if (signal && signal.aborted) throw new Error('Cancelled');
    hs.update(new Uint8Array(await blob.slice(o, o + STEP).arrayBuffer()));
    if (onProgress) onProgress(Math.min(1, (o + STEP) / blob.size));
  }
  return hs.hex();
}

/* ---------------- Folder / multi-file picking ---------------- */
async function walkEntry(entry, prefix, out) {
  if (entry.isFile) {
    const file = await new Promise((res, rej) => entry.file(res, rej));
    out.push({ file, path: prefix + file.name });
  } else if (entry.isDirectory) {
    const reader = entry.createReader();
    for (;;) {
      const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
      if (!batch.length) break;
      for (const e of batch) await walkEntry(e, `${prefix}${entry.name}/`, out);
    }
  }
}
async function walkHandle(dir, prefix, out) {
  for await (const [name, handle] of dir.entries()) {
    if (handle.kind === 'file') { try { out.push({ file: await handle.getFile(), path: prefix + name, handle, parent: dir }); } catch { /* unreadable */ } }
    else await walkHandle(handle, `${prefix}${name}/`, out);
  }
}
export const hasFsAccess = () => typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';

/**
 * Picker for many files or a whole folder. onItems([{ file, path, handle?, parent? }], { dirHandle? }).
 * The plain <input type=file> comes first so drag-in-from-another-tool (handoff) lands on it.
 */
export function folderPicker({ label = 'Choose files or a folder', hint = '', onItems, allowFiles = true, writable = false }) {
  const fileIn = h('input', { type: 'file', multiple: true, hidden: true, onchange: (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) onItems(fs.map((file) => ({ file, path: file.name })), {}); } });
  const dirIn = h('input', { type: 'file', hidden: true, webkitdirectory: true, multiple: true, 'data-folder': '1', onchange: (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) onItems(fs.map((file) => ({ file, path: file.webkitRelativePath || file.name })), {}); } });
  const err = h('div', { class: 'dz-error', hidden: true });
  const pickDir = async () => {
    if (hasFsAccess()) {
      try {
        const dir = await window.showDirectoryPicker(writable ? { mode: 'readwrite' } : {});
        zone.classList.add('busy');
        const out = [];
        await walkHandle(dir, `${dir.name}/`, out);
        zone.classList.remove('busy');
        if (out.length) onItems(out, { dirHandle: dir }); else { err.hidden = false; err.textContent = 'That folder has no files.'; }
      } catch (e) { zone.classList.remove('busy'); if (e && e.name !== 'AbortError') dirIn.click(); }
    } else dirIn.click();
  };
  const zone = h('div', { class: 'dropzone fx-folderzone', tabindex: 0, role: 'group', 'aria-label': label,
    ondragover: (e) => { e.preventDefault(); zone.classList.add('over'); },
    ondragleave: () => zone.classList.remove('over'),
    ondrop: async (e) => {
      e.preventDefault(); zone.classList.remove('over');
      const items = [...(e.dataTransfer.items || [])].map((it) => (it.webkitGetAsEntry ? it.webkitGetAsEntry() : null)).filter(Boolean);
      const out = [];
      if (items.length) { for (const en of items) await walkEntry(en, '', out); } else for (const f of e.dataTransfer.files) out.push({ file: f, path: f.name });
      if (out.length) onItems(out, {});
    } },
  h('div', { class: 'dz-icon' }, icon('FolderOpen', 32)),
  h('div', { class: 'dz-label' }, label),
  hint ? h('div', { class: 'dz-hint' }, hint) : null,
  h('div', { class: 'fx-pick-row' },
    button('Choose folder', pickDir, { iconName: 'FolderOpen' }),
    allowFiles ? button('Choose files', () => fileIn.click(), { variant: 'secondary', iconName: 'Files' }) : null),
  fileIn, dirIn);
  return h('div', {}, zone, err);
}

/* ---------------- Small UI pieces ---------------- */
/** Like el.replaceChildren(), but skips null / false / undefined (which the DOM would print as text) and flattens arrays. */
export function put(el, ...kids) { el.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false && k !== '')); return el; }

export function tabs(items, active, onSelect) {
  const wrap = h('div', { class: 'd2-tabs fx-tabs', role: 'tablist' });
  const btns = items.map(([id, label, count]) => {
    const b = h('button', { type: 'button', class: 'd2-tab fx-tab' + (id === active ? ' active' : ''), role: 'tab', 'aria-selected': String(id === active),
      onclick: () => { btns.forEach((x) => { x.classList.remove('active'); x.setAttribute('aria-selected', 'false'); }); b.classList.add('active'); b.setAttribute('aria-selected', 'true'); onSelect(id); } },
    label, count != null ? h('span', { class: 'd2-count fx-count' }, String(count)) : null);
    return b;
  });
  wrap.append(...btns);
  return wrap;
}

export function metaList(pairs) {
  return h('dl', { class: 'd2-meta fx-meta' }, pairs.filter(([, v]) => v != null && v !== '').flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v instanceof Node ? v : String(v))]));
}

export function statGrid(pairs) {
  return h('div', { class: 'stat-grid' }, pairs.filter(Boolean).map(([label, value]) => h('div', { class: 'stat' }, h('div', { class: 'stat-val' }, String(value)), h('div', { class: 'stat-label' }, label))));
}

/** Simple table. cols: [label | {label, cls}], rows: array of arrays (strings or Nodes). */
export function table(cols, rows, { cls = '' } = {}) {
  return h('div', { class: 'table-wrap fx-tablewrap' }, h('table', { class: `fx-table ${cls}` },
    h('thead', {}, h('tr', {}, cols.map((c) => h('th', { class: (c && c.cls) || null, scope: 'col' }, (c && c.label) ?? c)))),
    h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c, i) => h('td', { class: (cols[i] && cols[i].cls) || null }, c instanceof Node ? c : (c == null ? '' : String(c)))))))));
}

/** Virtualised list for very long lists. renderRow(i) → Node of fixed height. */
export function virtualList({ count, rowHeight = 44, height = 420, renderRow }) {
  const inner = h('div', { class: 'fx-vinner' });
  const box = h('div', { class: 'fx-vlist', tabindex: 0, style: { height: `${height}px` } }, inner);
  let n = count; let last = '';
  const paint = (force) => {
    const first = Math.max(0, Math.floor(box.scrollTop / rowHeight) - 6);
    const lastIdx = Math.min(n, first + Math.ceil(height / rowHeight) + 12);
    const key = `${first}-${lastIdx}-${n}`;
    if (!force && key === last) return;
    last = key;
    inner.style.height = `${n * rowHeight}px`;
    const frag = [];
    for (let i = first; i < lastIdx; i++) { const row = renderRow(i); row.style.position = 'absolute'; row.style.top = `${i * rowHeight}px`; row.style.height = `${rowHeight}px`; row.style.left = '0'; row.style.right = '0'; frag.push(row); }
    put(inner, ...frag);
  };
  box.addEventListener('scroll', () => paint(false), { passive: true });
  paint(true);
  return { el: box, refresh(newCount) { if (newCount != null) n = newCount; paint(true); }, scrollTo(i) { box.scrollTop = i * rowHeight; paint(true); } };
}

export function emptyNote(text) { return h('p', { class: 'note' }, text); }
export function warnNote(text) { return h('p', { class: 'note warn' }, icon('TriangleAlert', 16), ' ', text); }
export const sizeLabel = formatBytes;

/** Read a File's text with encoding detection. */
export async function readTextSmart(file, hint) {
  return detectEncoding(new Uint8Array(await file.arrayBuffer()), hint);
}

/** Read `presetStore.current.to` safely. */
export function presetTo(presetStore, allowed, fallback) {
  const v = presetStore && presetStore.current && presetStore.current.to;
  return allowed.includes(v) ? v : fallback;
}
