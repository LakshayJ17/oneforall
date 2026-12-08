// Shared helpers for the email tools (Email Writer, Subject Line Tester, List Cleaner, Mailto Link Generator,
// Header Analyzer): RFC 6068 mailto encoding, RFC 5322 / 2047 / 2045 message building, small UI bits.
import { h } from '../../ui.js';
import { card, kids, copyButton, copyText, debounce, downloadText, table, fmt } from './_text-common.js';
import './_email.css';

export { card, kids, copyButton, copyText, debounce, downloadText, table, fmt };

/* ------------------------------ storage ------------------------------ */
export function load(key, def) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v === 'object' ? { ...def, ...v } : { ...def }; } catch { return { ...def }; }
}
export function store(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode / quota */ } }

/* ------------------------------ mailto (RFC 6068) ------------------------------ */
export const MAILTO_WARN = 2000;

/** Percent-encode a header value for a mailto query: UTF-8, spaces as %20 (never +), line breaks as %0D%0A. */
export function mailtoValue(s) {
  return encodeURIComponent(String(s ?? '').replace(/\r\n|\r|\n/g, '\r\n'));
}
/** Encode one address for the mailto path / to= value: everything unsafe is escaped, '@' is kept readable. */
export function mailtoAddr(a) {
  return encodeURIComponent(String(a).trim()).replace(/%40/g, '@');
}
/** Split "a@b.com, c@d.com; e@f.com\n..." into trimmed addresses (keeps "Name <a@b>" whole). */
export function splitAddrs(s) {
  const out = []; let cur = ''; let q = false; let ang = false;
  for (const ch of String(s || '')) {
    if (ch === '"' ) q = !q;
    else if (ch === '<' && !q) ang = true;
    else if (ch === '>' && !q) ang = false;
    if (!q && !ang && /[,;\n\r]/.test(ch)) { if (cur.trim()) out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
/** Build a mailto: URL. to/cc/bcc are arrays of addresses. */
export function buildMailto({ to = [], cc = [], bcc = [], subject = '', body = '' } = {}) {
  const q = [];
  if (cc.length) q.push(`cc=${cc.map(mailtoAddr).join(',')}`);
  if (bcc.length) q.push(`bcc=${bcc.map(mailtoAddr).join(',')}`);
  if (subject) q.push(`subject=${mailtoValue(subject)}`);
  if (body) q.push(`body=${mailtoValue(body)}`);
  return `mailto:${to.map(mailtoAddr).join(',')}${q.length ? `?${q.join('&')}` : ''}`;
}
/** Bare address out of "Name <a@b.com>". */
export const bareAddr = (s) => { const m = String(s).match(/<([^<>]*)>\s*$/); return (m ? m[1] : String(s)).trim(); };
/** Loose shape check used for warnings in the writer / mailto tools (the List Cleaner has the full validator). */
export const looksLikeEmail = (s) => /^[^\s@<>()[\]",;]+@[^\s@<>()[\]",;]+\.[^\s@<>()[\]",;.]{2,}$/u.test(bareAddr(s));

/* ------------------------------ message building (RFC 5322 / 2045 / 2047) ------------------------------ */
const utf8 = (s) => new TextEncoder().encode(s);
function b64(bytes) { let bin = ''; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]); return btoa(bin); }
const isPlainAscii = (s) => /^[\x20-\x7e]*$/.test(s);

/** RFC 2047 "B" encoded words, split on character boundaries so no word exceeds 75 characters. Folded with CRLF + space. */
export function encodeWords(s) {
  if (isPlainAscii(s) && !/=\?/.test(s)) return s;
  const words = []; let chunk = []; let size = 0;
  for (const ch of s) {
    const b = utf8(ch);
    if (size + b.length > 39) { words.push(chunk); chunk = []; size = 0; }
    chunk.push(...b); size += b.length;
  }
  if (chunk.length) words.push(chunk);
  return words.map((w) => `=?UTF-8?B?${b64(Uint8Array.from(w))}?=`).join('\r\n ');
}
/** Display name + address for From/To: quoted or encoded as needed. */
export function encodeMailbox(name, addr) {
  name = String(name || '').trim(); addr = String(addr || '').trim();
  if (!name) return addr;
  let n;
  if (!isPlainAscii(name)) n = encodeWords(name);
  else if (/[()<>[\]:;@\\,."]/.test(name)) n = `"${name.replace(/(["\\])/g, '\\$1')}"`;
  else n = name;
  return `${n} <${addr}>`;
}
/** Quoted-printable (RFC 2045) of UTF-8 text with CRLF line breaks and soft breaks at 76 characters. */
export function quotedPrintable(text) {
  const lines = String(text).replace(/\r\n|\r/g, '\n').split('\n');
  const out = [];
  for (const line of lines) {
    const bytes = utf8(line); const toks = [];
    for (let i = 0; i < bytes.length; i++) {
      const c = bytes[i]; const last = i === bytes.length - 1;
      if ((c >= 33 && c <= 126 && c !== 61) || ((c === 32 || c === 9) && !last)) toks.push(String.fromCharCode(c));
      else toks.push(`=${c.toString(16).toUpperCase().padStart(2, '0')}`);
    }
    // A line starting with "." or "From " can confuse some transports: encode the first character.
    if (toks.length && (toks[0] === '.' || (toks[0] === 'F' && line.startsWith('From ')))) toks[0] = `=${toks[0].charCodeAt(0).toString(16).toUpperCase()}`;
    let cur = '';
    for (const t of toks) { if (cur.length + t.length > 75) { out.push(`${cur}=`); cur = ''; } cur += t; }
    out.push(cur);
  }
  return out.join('\r\n');
}
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** RFC 5322 date in the local time zone. */
export function rfcDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset(); const sign = off >= 0 ? '+' : '-'; const a = Math.abs(off);
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONS[d.getMonth()]} ${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())} ${sign}${p(Math.floor(a / 60))}${p(a % 60)}`;
}
/**
 * A complete, standards-compliant .eml (plain text). Marked X-Unsent so Outlook opens it as a draft.
 * m = { fromName, from, to: [], cc: [], subject, body }
 */
export function buildEml(m) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  const addrList = (list) => list.map((a) => { const mm = String(a).match(/^\s*(.*?)\s*<([^<>]+)>\s*$/); return mm ? encodeMailbox(mm[1].replace(/^"|"$/g, ''), mm[2]) : String(a).trim(); }).join(',\r\n ');
  const head = [];
  if (m.from) head.push(`From: ${encodeMailbox(m.fromName, m.from)}`);
  if (m.to && m.to.length) head.push(`To: ${addrList(m.to)}`);
  if (m.cc && m.cc.length) head.push(`Cc: ${addrList(m.cc)}`);
  head.push(`Subject: ${encodeWords(m.subject || '')}`);
  head.push(`Date: ${rfcDate(m.date || new Date())}`);
  head.push(`Message-ID: <${id}@oneforall.local>`);
  head.push('MIME-Version: 1.0');
  head.push('Content-Type: text/plain; charset=UTF-8');
  head.push('Content-Transfer-Encoding: quoted-printable');
  head.push('X-Unsent: 1');
  return `${head.join('\r\n')}\r\n\r\n${quotedPrintable(m.body || '')}\r\n`;
}

/* ------------------------------ UI bits ------------------------------ */
/** Pass / warn / fail / info message row. */
export function msg(kind, title, detail, extra) {
  return h('div', { class: `em-msg ${kind}` }, h('span', { class: 'em-dot', 'aria-hidden': 'true' }),
    h('div', { class: 'em-msg-body' }, h('div', { class: 'em-msg-title' }, title), detail ? h('div', { class: 'em-msg-detail' }, detail) : null), extra || null);
}
export function badge(kind, text) { return h('span', { class: `dv-badge ${kind}` }, text); }
export const KIND_LABEL = { pass: 'Pass', warn: 'Warning', fail: 'Problem', info: 'Note' };
export function note(text) { return h('p', { class: 'em-note' }, text); }
/** Escape for HTML snippets. */
export const escHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** CSV cell. */
export const csvCell = (v) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"` : s; };
export const toCsv = (rows) => `${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
