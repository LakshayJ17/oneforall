// Small shared helpers for the docs2 tools (ODT/RTF/EPUB/PPTX/fonts/subtitles/sqlite/archives).
import { h, icon } from '../../ui.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let jszipP;
export function getJSZip() {
  if (!jszipP) jszipP = import('jszip').then((m) => m.default || m);
  return jszipP;
}

/** Open a zip (File/Blob/ArrayBuffer). Friendly error if not a zip. */
export async function openZip(data, label = 'file') {
  const JSZip = await getJSZip();
  try {
    return await JSZip.loadAsync(data);
  } catch (e) {
    throw new Error(`"${label}" could not be opened (${(e && e.message) || e}). It may be damaged or not the expected format.`);
  }
}

/** Parse XML string; throws on parser errors. */
export function parseXml(str, label = 'XML') {
  const doc = new DOMParser().parseFromString(str, 'application/xml');
  const err = doc.getElementsByTagName('parsererror')[0];
  if (err) throw new Error(`${label} is not well-formed: ${err.textContent.slice(0, 160)}`);
  return doc;
}

/** Element children by local name (namespace-agnostic). */
export const kids = (el, name) => (el ? [...el.children].filter((c) => !name || c.localName === name) : []);
export const kid = (el, name) => (el ? [...el.children].find((c) => c.localName === name) || null : null);
/** Descendant elements by local name. */
export const desc = (el, name) => (el ? [...el.getElementsByTagNameNS('*', name)] : []);
export const desc1 = (el, name) => (el ? el.getElementsByTagNameNS('*', name)[0] || null : null);
/** Walk a path of local names: path(el, 'spPr', 'xfrm', 'off') */
export function path(el, ...names) {
  let cur = el;
  for (const n of names) { cur = kid(cur, n); if (!cur) return null; }
  return cur;
}
/** Attribute by local name, ignoring prefixes. */
export function attr(el, name) {
  if (!el) return null;
  if (el.hasAttribute(name)) return el.getAttribute(name);
  for (const a of el.attributes) if (a.localName === name) return a.value;
  return null;
}

/** Resolve a relative zip path ("../media/x.png" from "ppt/slides/") into an absolute one. */
export function resolvePath(baseDir, rel) {
  if (rel.startsWith('/')) return rel.slice(1);
  const parts = (baseDir ? baseDir.replace(/\/$/, '').split('/') : []);
  for (const seg of rel.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.' && seg !== '') parts.push(seg);
  }
  return parts.join('/');
}
export const dirOf = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '');

export const IMG_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml', tif: 'image/tiff', tiff: 'image/tiff', emf: 'image/emf', wmf: 'image/wmf', avif: 'image/avif', ico: 'image/x-icon' };
export const mimeOf = (name) => IMG_MIME[(name.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';

/** Read a zip entry as a typed Blob, or null. */
export async function zipBlob(zip, p, type) {
  const f = zip.file(p);
  if (!f) return null;
  const buf = await f.async('uint8array');
  return new Blob([buf], { type: type || mimeOf(p) });
}

export function blobToDataURL(blob) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
}

/** Decode bytes as text: BOM-aware, UTF-8 with Windows-1252 fallback. */
export function decodeBytes(bytes) {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder('utf-8').decode(bytes.subarray(3));
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}
export async function readTextFile(file) { return decodeBytes(new Uint8Array(await file.arrayBuffer())); }

/** Simple header row for single-file custom tools: file name + size + "change" button. */
export function fileBar(file, onChange, extra = []) {
  return h('div', { class: 'dx-bar' },
    h('div', { class: 'dx-file' }, icon('File', 18), h('span', { class: 'dx-fname', title: file.name }, file.name),
      h('span', { class: 'dx-fmeta' }, fmtSize(file.size))),
    h('div', { class: 'dx-bar-right' }, ...extra,
      h('button', { type: 'button', class: 'btn btn-ghost', onclick: onChange }, icon('RefreshCw', 18), 'Change file')));
}

export function fmtSize(n) {
  if (!Number.isFinite(n)) return '—';
  if (n < 1024) return `${n} B`;
  const u = ['KB', 'MB', 'GB', 'TB'];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
  return `${n.toFixed(n >= 100 ? 0 : n >= 10 ? 1 : 2)} ${u[i]}`;
}

/** Wrap text into a plain text file name from another name. */
export const swapExt = (name, ext) => `${name.replace(/\.[^./\\]+$/, '') || 'file'}.${ext}`;

/** Convert sanitized HTML to plain text keeping paragraph breaks, list numbers and table rows (tab-separated). */
export function htmlToText(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const out = [];
  const block = /^(P|DIV|H[1-6]|LI|BLOCKQUOTE|PRE|SECTION|ARTICLE|HEADER|FOOTER|UL|OL|HR|FIGURE|FIGCAPTION|DT|DD|ADDRESS|MAIN|ASIDE|NAV)$/;
  let buf = '';
  let li = false;
  const flush = () => {
    if (buf.trim()) {
      const lead = /^ */.exec(buf.replace(/^\n+/, ''))[0];
      out.push({ t: lead + buf.replace(/[ \t]+\n/g, '\n').replace(/\n[ ]+/g, '\n').replace(/ {2,}/g, ' ').trim(), li });
    }
    buf = '';
    li = false;
  };
  const inlineText = (n) => {
    let t = '';
    const w = (x) => { for (const c of x.childNodes) { if (c.nodeType === 3) t += c.data.replace(/\s+/g, ' '); else if (c.nodeType === 1) { if (c.tagName === 'BR') t += ' '; else if (c.tagName === 'IMG') t += c.getAttribute('alt') ? `[${c.getAttribute('alt')}]` : ''; else { w(c); if (block.test(c.tagName)) t += ' '; } } } };
    w(n);
    return t.replace(/\s+/g, ' ').trim();
  };
  const walk = (n, inPre, depth) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { buf += inPre ? c.data : c.data.replace(/\s+/g, ' '); continue; }
      if (c.nodeType !== 1) continue;
      const t = c.tagName;
      if (t === 'BR') { buf += '\n'; continue; }
      if (t === 'SCRIPT' || t === 'STYLE') continue;
      if (t === 'TABLE') {
        flush();
        const rows = [...c.querySelectorAll('tr')].filter((r) => r.closest('table') === c);
        out.push({ t: rows.map((r) => [...r.children].filter((x) => /^T[HD]$/.test(x.tagName)).map(inlineText).join('\t')).join('\n') });
        continue;
      }
      if (t === 'IMG' && c.getAttribute('alt')) { buf += `[${c.getAttribute('alt')}]`; continue; }
      const isBlock = block.test(t);
      if (isBlock) flush();
      if (t === 'LI') {
        li = true;
        const parent = c.parentElement;
        const pad = '  '.repeat(Math.max(0, depth - 1));
        if (parent && parent.tagName === 'OL') {
          const idx = [...parent.children].filter((x) => x.tagName === 'LI').indexOf(c) + (+parent.getAttribute('start') || 1);
          buf += `${pad}${idx}. `;
        } else buf += `${pad}• `;
      }
      if (t === 'HR') { out.push({ t: '———' }); continue; }
      walk(c, inPre || t === 'PRE', depth + (t === 'UL' || t === 'OL' ? 1 : 0));
      if (isBlock) flush();
    }
  };
  walk(tpl.content, false, 0);
  flush();
  // Consecutive list items are separated by single newlines, other blocks by a blank line.
  return out.map((b, i) => (i === 0 ? '' : b.li && out[i - 1].li ? '\n' : '\n\n') + b.t).join('');
}

/** Small promise-based concurrency-free sleep to let the UI paint. */
export const yieldUI = () => new Promise((r) => setTimeout(r, 0));
