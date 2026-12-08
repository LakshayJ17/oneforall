// Shared e-mail engine for the Email Viewer and MBOX Viewer: .eml (postal-mime), Outlook .msg (own reader on top of the
// CFB container reader bundled with SheetJS), safe rendering (sanitised, remote content blocked) and exports.
import DOMPurify from 'dompurify';
import { h, icon, button, download, formatBytes } from '../../ui.js';
import { esc, safeName, extOf, put } from './_files-common.js';

const td = (enc) => { try { return new TextDecoder(enc); } catch { return new TextDecoder('windows-1252'); } };
const addr = (a) => (a ? { name: a.name || '', address: a.address || '' } : null);
const flatAddrs = (list) => (list || []).flatMap((a) => (a.group ? a.group.map(addr) : [addr(a)])).filter(Boolean);
export const fmtAddr = (a) => (a ? (a.name && a.address && a.name !== a.address ? `${a.name} <${a.address}>` : a.address || a.name || '') : '');
export const fmtAddrs = (l) => (l || []).map(fmtAddr).filter(Boolean).join(', ');
export const fmtDate = (d) => (d ? d.toLocaleString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }) : '');

/* ------------------------------------------------ EML ------------------------------------------------ */
export async function parseEml(bytes) {
  const { default: PostalMime } = await import('postal-mime');
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const m = await PostalMime.parse(u8, { forceRfc822Attachments: true });
  if (!m.headers || !m.headers.length) throw new Error('This file has no e-mail headers, so it does not look like an e-mail message.');
  const date = m.date ? new Date(m.date) : null;
  return {
    source: 'eml', raw: u8,
    subject: m.subject || '', from: addr(m.from), sender: addr(m.sender), to: flatAddrs(m.to), cc: flatAddrs(m.cc), bcc: flatAddrs(m.bcc), replyTo: flatAddrs(m.replyTo),
    date: date && !Number.isNaN(+date) ? date : null, messageId: m.messageId || '',
    headers: m.headers.map((x) => [x.originalKey || x.key, x.value]),
    html: m.html || '', text: m.text || '',
    attachments: (m.attachments || []).map((a, i) => {
      const b = a.content instanceof ArrayBuffer ? new Uint8Array(a.content) : typeof a.content === 'string' ? new TextEncoder().encode(a.content) : new Uint8Array(a.content.buffer || a.content);
      const nested = /^message\/rfc822$/i.test(a.mimeType || '');
      return { name: a.filename || (nested ? `attached-message-${i + 1}.eml` : `attachment-${i + 1}${guessExt(a.mimeType)}`), type: a.mimeType || 'application/octet-stream', bytes: b, size: b.length, cid: (a.contentId || '').replace(/^<|>$/g, ''), inline: a.disposition === 'inline' || !!a.related, nested, kind: nested ? 'eml' : '' };
    }),
  };
}
const EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'application/pdf': '.pdf', 'text/plain': '.txt', 'text/html': '.html', 'text/calendar': '.ics', 'image/webp': '.webp', 'image/svg+xml': '.svg' };
const guessExt = (t) => EXT[(t || '').toLowerCase()] || '.bin';

/* ------------------------------------------------ MSG ------------------------------------------------ */
const CODEPAGES = { 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5', 1250: 'windows-1250', 1251: 'windows-1251', 1252: 'windows-1252', 1253: 'windows-1253', 1254: 'windows-1254', 1255: 'windows-1255', 1256: 'windows-1256', 1257: 'windows-1257', 1258: 'windows-1258', 874: 'windows-874', 20127: 'us-ascii', 28591: 'iso-8859-1', 28592: 'iso-8859-2', 28595: 'iso-8859-5', 28597: 'iso-8859-7', 28605: 'iso-8859-15', 65001: 'utf-8', 20866: 'koi8-r', 50220: 'iso-2022-jp', 51932: 'euc-jp', 54936: 'gb18030' };

/** Decompress PR_RTF_COMPRESSED (MS-OXRTFCP, "LZFu"). */
export function decompressRtf(src) {
  const dv = new DataView(src.buffer, src.byteOffset, src.byteLength);
  if (src.length < 16) return new Uint8Array(0);
  const rawSize = dv.getUint32(4, true); const magic = dv.getUint32(8, true);
  if (magic === 0x414c454d) return src.subarray(16, 16 + rawSize); // "MELA": stored
  if (magic !== 0x75465a4c) throw new Error('Unknown RTF compression.');
  const pre = '{\\rtf1\\ansi\\mac\\deff0\\deftab720{\\fonttbl;}{\\f0\\fnil \\froman \\fswiss \\fmodern \\fscript \\fdecor MS Sans SerifSymbolArialTimes New RomanCourier{\\colortbl\\red0\\green0\\blue0\r\n\\par \\pard\\plain\\f0\\fs20\\b\\i\\u\\tab\\tx';
  const dict = new Uint8Array(4096); for (let i = 0; i < pre.length; i++) dict[i] = pre.charCodeAt(i);
  let wp = pre.length; const out = new Uint8Array(rawSize); let op = 0; let ip = 16; const end = Math.min(src.length, dv.getUint32(0, true) + 4);
  while (ip < end && op < rawSize) {
    const ctrl = src[ip++];
    for (let bit = 0; bit < 8 && ip < end && op < rawSize; bit++) {
      if (ctrl & (1 << bit)) {
        const ref = (src[ip] << 8) | src[ip + 1]; ip += 2;
        const off = ref >> 4; const len = (ref & 15) + 2;
        if (off === wp) return out.subarray(0, op);
        for (let k = 0; k < len && op < rawSize; k++) { const c = dict[(off + k) & 4095]; out[op++] = c; dict[wp] = c; wp = (wp + 1) & 4095; }
      } else { const c = src[ip++]; out[op++] = c; dict[wp] = c; wp = (wp + 1) & 4095; }
    }
  }
  return out.subarray(0, op);
}

/** Pull the original HTML (or plain text) back out of "encapsulated" RTF (MS-OXRTFEX). Returns null when the RTF is ordinary RTF. */
export function deencapsulateRtf(rtf) {
  const kind = /\\fromhtml1/.test(rtf.slice(0, 4000)) ? 'html' : /\\fromtext/.test(rtf.slice(0, 4000)) ? 'text' : null;
  if (!kind) return null;
  const cp = (rtf.match(/\\ansicpg(\d+)/) || [])[1]; const dec = td(CODEPAGES[cp] || 'windows-1252');
  let out = ''; let bytes = []; let i = 0; const n = rtf.length; let hide = false; let skip = 0;
  let st = { ignore: false, tag: false }; const stack = [];
  const flush = () => { if (bytes.length) { out += dec.decode(new Uint8Array(bytes)); bytes = []; } };
  const can = () => !st.ignore && (st.tag || !hide);
  const emit = (s) => { if (skip > 0) { skip--; return; } if (can()) { flush(); out += s; } };
  const word = /\\([a-zA-Z]+)(-?\d+)? ?/y;
  while (i < n) {
    const c = rtf[i];
    if (c === '{') { stack.push({ ...st }); i++; } else if (c === '}') { flush(); st = stack.pop() || st; i++; } else if (c === '\\') {
      const nx = rtf[i + 1];
      if (nx === "'") { const b = parseInt(rtf.substr(i + 2, 2), 16); i += 4; if (skip > 0) skip--; else if (can() && !Number.isNaN(b)) bytes.push(b); continue; }
      if (nx === '*') { i += 2; st.ignore = true; continue; }
      word.lastIndex = i; const m = word.exec(rtf);
      if (!m) { i += 2; if (nx === '~') emit(' '); else if (nx === '{' || nx === '}' || nx === '\\') emit(nx); else if (nx === '\r' || nx === '\n') emit('\r\n'); continue; }
      i += m[0].length; const w = m[1]; const num = m[2] === undefined ? undefined : +m[2];
      if (w === 'htmlrtf') { flush(); hide = num !== 0; } else if (w === 'htmltag') { st.ignore = false; st.tag = true; } else if (/^(fonttbl|colortbl|stylesheet|info|generator|pict|themedata|datastore|listtable|listoverridetable|mhtmltag)$/.test(w)) st.ignore = true;
      else if (w === 'par' || w === 'line') emit('\r\n'); else if (w === 'tab') emit('\t'); else if (w === 'u') { emit(String.fromCharCode(num < 0 ? num + 65536 : num)); skip = 1; } else if (w === 'lquote') emit('‘'); else if (w === 'rquote') emit('’'); else if (w === 'ldblquote') emit('“'); else if (w === 'rdblquote') emit('”'); else if (w === 'bullet') emit('•'); else if (w === 'endash') emit('–'); else if (w === 'emdash') emit('—');
    } else if (c === '\r' || c === '\n') i++; else { emit(c); i++; }
  }
  flush();
  return { kind, content: out };
}

const latin1 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return s; };
const filetime = (dv, o) => { const t = dv.getUint32(o, true) + dv.getUint32(o + 4, true) * 4294967296; if (!t) return null; const d = new Date(t / 10000 - 11644473600000); return Number.isNaN(+d) ? null : d; };

/** Read an Outlook .msg (compound file). `XLSX` is the SheetJS module, which ships the CFB reader. */
export async function parseMsg(bytes, XLSX) {
  let cfb;
  try { cfb = XLSX.CFB.read(bytes, { type: 'array' }); } catch { throw new Error('This .msg file could not be opened. It is not an Outlook message file or it is damaged.'); }
  const files = new Map();
  cfb.FullPaths.forEach((p, i) => { const e = cfb.FileIndex[i]; if (e.type === 2) files.set(p.replace(/^[^/]*\//, '').toLowerCase(), e.content instanceof Uint8Array ? e.content : new Uint8Array(e.content || [])); });
  const dirs = cfb.FullPaths.map((p) => p.replace(/^[^/]*\//, '').toLowerCase());
  if (!files.has('__properties_version1.0')) throw new Error('This file is not an Outlook message (.msg). It may be another kind of Outlook item or an OLE document.');
  return readMsgAt('', files, dirs, 32, XLSX);
}

async function readMsgAt(prefix, files, dirs, headerSize) {
  const fixed = (pfx, hdr) => { // fixed-size properties stream → Map(tag → DataView offset)
    const p = files.get(`${pfx}__properties_version1.0`); const map = new Map(); if (!p) return { map, dv: null };
    const dv = new DataView(p.buffer, p.byteOffset, p.byteLength);
    for (let o = hdr; o + 16 <= p.length; o += 16) map.set(dv.getUint16(o + 2, true), { type: dv.getUint16(o, true), o: o + 8 });
    return { map, dv };
  };
  const top = fixed(prefix, headerSize);
  const int = (f, id) => { const e = f.map.get(id); return e && (e.type === 3 || e.type === 2 || e.type === 11) ? f.dv.getInt32(e.o, true) : undefined; };
  const time = (f, id) => { const e = f.map.get(id); return e && e.type === 0x40 ? filetime(f.dv, e.o) : null; };
  const cpName = CODEPAGES[int(top, 0x3ffd)] || CODEPAGES[int(top, 0x3fde)] || 'windows-1252';
  const s8 = td(cpName); const u16 = new TextDecoder('utf-16le');
  const hex = (id) => id.toString(16).padStart(4, '0');
  const str = (pfx, id) => { const u = files.get(`${pfx}__substg1.0_${hex(id)}001f`); if (u) return u16.decode(u).replace(/\0+$/, ''); const a = files.get(`${pfx}__substg1.0_${hex(id)}001e`); return a ? s8.decode(a).replace(/\0+$/, '') : ''; };
  const bin = (pfx, id) => files.get(`${pfx}__substg1.0_${hex(id)}0102`) || null;

  const cls = str(prefix, 0x001a);
  const headersRaw = str(prefix, 0x007d);
  const headers = []; headersRaw.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/).forEach((l) => { const m = l.match(/^([\w-]+):\s*(.*)$/); if (m) headers.push([m[1], m[2]]); });
  const hdr = (k) => (headers.find((x) => x[0].toLowerCase() === k) || [])[1] || '';
  const fromHeader = hdr('from').match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/);
  let fromAddr = str(prefix, 0x5d01) || str(prefix, 0x5d02) || (/@/.test(str(prefix, 0x0c1f)) ? str(prefix, 0x0c1f) : '') || (/@/.test(str(prefix, 0x0065)) ? str(prefix, 0x0065) : '') || (fromHeader ? fromHeader[2] : (hdr('from').match(/[^\s<>]+@[^\s<>]+/) || [''])[0]);
  const from = { name: str(prefix, 0x0c1a) || str(prefix, 0x0042) || (fromHeader ? fromHeader[1] : ''), address: fromAddr };

  // recipients
  const to = []; const cc = []; const bcc = [];
  const recPfx = [...new Set(dirs.filter((d) => d.startsWith(`${prefix}__recip_version1.0_#`) && d.slice(prefix.length).split('/').length >= 2).map((d) => `${prefix}${d.slice(prefix.length).split('/')[0]}/`))].sort();
  for (const rp of recPfx) {
    const f = fixed(rp, 8); const type = int(f, 0x0c15) || 1;
    const email = str(rp, 0x39fe) || (/@/.test(str(rp, 0x3003)) ? str(rp, 0x3003) : '') || (/@/.test(str(rp, 0x3001)) ? str(rp, 0x3001) : '');
    const r = { name: str(rp, 0x3001).replace(/^'|'$/g, ''), address: email };
    (type === 2 ? cc : type === 3 ? bcc : to).push(r);
  }
  // body
  let html = ''; let text = str(prefix, 0x1000); let rtfNote = '';
  const hb = bin(prefix, 0x1013);
  if (hb) { const icp = CODEPAGES[int(top, 0x3fde)]; const head = latin1(hb.subarray(0, 2048)); const m = head.match(/charset\s*=\s*["']?([\w-]+)/i); html = td(m ? m[1] : icp || cpName).decode(hb); } else html = str(prefix, 0x1013);
  if (!html) {
    const rc = bin(prefix, 0x1009);
    if (rc) {
      try {
        const rtf = latin1(decompressRtf(rc)); const de = deencapsulateRtf(rtf);
        if (de && de.kind === 'html') html = de.content; else if (de && de.kind === 'text') { if (!text) text = de.content; } else if (rtf.trim()) { const { parseRtf } = await import('./_docs2-rtf.js'); html = parseRtf(rtf).html; rtfNote = 'rtf'; }
      } catch { /* keep the plain text body */ }
    }
  }
  // attachments
  const attachments = [];
  const attPfx = [...new Set(dirs.filter((d) => d.startsWith(`${prefix}__attach_version1.0_#`) && d.slice(prefix.length).split('/').length >= 2).map((d) => `${prefix}${d.slice(prefix.length).split('/')[0]}/`))].sort();
  for (const [i, ap] of attPfx.entries()) {
    const f = fixed(ap, 8); const method = int(f, 0x3705);
    const name = str(ap, 0x3707) || str(ap, 0x3704) || str(ap, 0x3001);
    const type = str(ap, 0x370e); const cid = str(ap, 0x3712).replace(/^<|>$/g, '');
    const hidden = int(f, 0x7ffe);
    const sub = `${ap}__substg1.0_3701000d/`;
    if (method === 5 || files.has(`${sub}__properties_version1.0`)) {
      try { const inner = await readMsgAt(sub, files, dirs, 24); attachments.push({ name: `${safeName(name || inner.subject || `attached-message-${i + 1}`, 'message')}.msg`, type: 'application/vnd.ms-outlook', bytes: null, size: 0, cid: '', inline: false, nested: true, kind: 'parsed', parsed: inner }); } catch { /* skip unreadable embedded item */ }
      continue;
    }
    const data = bin(ap, 0x3701); if (!data) continue;
    attachments.push({ name: name || `attachment-${i + 1}${guessExt(type)}`, type: type || 'application/octet-stream', bytes: data, size: data.length, cid, inline: !!cid && (hidden === 1 || /^image\//i.test(type) || /\.(png|jpe?g|gif|bmp|webp)$/i.test(name)), nested: /\.eml$/i.test(name) || /^message\/rfc822$/i.test(type), kind: /\.eml$/i.test(name) || /^message\/rfc822$/i.test(type) ? 'eml' : /\.msg$/i.test(name) ? 'msg' : '' });
    if (/\.msg$/i.test(name)) attachments[attachments.length - 1].nested = true;
  }
  const hd = hdr('date') ? new Date(hdr('date')) : null;
  const date = time(top, 0x0039) || time(top, 0x0e06) || (hd && !Number.isNaN(+hd) ? hd : null) || time(top, 0x3007) || time(top, 0x3008);
  const replyTo = str(prefix, 0x0050) ? [{ name: str(prefix, 0x0050), address: '' }] : [];
  if (!headers.length) { // synthesise the usual headers for drafts and internal mail that carry none
    if (fmtAddr(from)) headers.push(['From', fmtAddr(from)]); if (to.length) headers.push(['To', fmtAddrs(to)]); if (cc.length) headers.push(['Cc', fmtAddrs(cc)]);
    headers.push(['Subject', str(prefix, 0x0037)]); if (date) headers.push(['Date', date.toUTCString()]);
  }
  return { source: 'msg', raw: null, itemClass: cls, subject: str(prefix, 0x0037), from, sender: null, to, cc, bcc, replyTo, date, messageId: str(prefix, 0x1035), headers, html, text, attachments, rtfBody: rtfNote === 'rtf' };
}

/** Open any supported mail file. */
export async function parseMailFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return parseMailBytes(bytes, file.name);
}
export async function parseMailBytes(bytes, name = '') {
  const isCfb = bytes.length > 8 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  if (isCfb) { const { getXLSX } = await import('./_docs-sheet.js'); return parseMsg(bytes, await getXLSX()); }
  if (/\.msg$/i.test(name) && !isCfb && !/^[\x09\x0a\x0d\x20-\x7e]{20}/.test(latin1(bytes.subarray(0, 20)))) throw new Error(`"${name}" is not a readable Outlook .msg file.`);
  if (bytes.length > 4 && bytes[0] === 0x78 && bytes[1] === 0x9f && bytes[2] === 0x3e && bytes[3] === 0x22) throw new Error('This is a winmail.dat (TNEF) file, not an e-mail message. It is not supported.');
  return parseEml(bytes);
}

/* ------------------------------------------------ Safe HTML ------------------------------------------------ */
const REMOTE = /^\s*(https?:)?\/\//i;
const u8ToB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const dataUrl = (a) => `data:${/^[\w.+-]+\/[\w.+-]+$/.test(a.type) ? a.type : 'application/octet-stream'};base64,${u8ToB64(a.bytes)}`;
const cleanCss = (css, allowRemote, st) => css.replace(/@import[^;]*;?/gi, () => { st.blocked++; return ''; }).replace(/url\(\s*(['"]?)([^'")]*)\1\s*\)/gi, (m, q, u) => { if (/^data:image\//i.test(u)) return m; if (REMOTE.test(u) && allowRemote) return m; st.blocked++; return 'none'; }).replace(/expression\s*\(|behavior\s*:|-moz-binding/gi, 'x-blocked');

/**
 * Build safe HTML for a message body. Scripts, forms, frames and event handlers are removed; cid: images are inlined from the
 * attachments; remote images, fonts and stylesheets are blocked unless allowRemote is set.
 * Returns { html, blocked, text } where html is the inner body markup.
 */
export function safeBody(mail, { allowRemote = false } = {}) {
  const st = { blocked: 0 };
  if (!mail.html) {
    const t = esc(mail.text || '').replace(/(https?:\/\/[^\s<>"')\]]+)/g, '<a href="$1">$1</a>');
    return { html: `<div style="white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif">${t || '<em>(This message has no text.)</em>'}</div>`, blocked: 0, plain: true };
  }
  const clean = DOMPurify.sanitize(mail.html, {
    WHOLE_DOCUMENT: false, FORCE_BODY: true, ADD_TAGS: ['style', 'center', 'font'], ADD_ATTR: ['target', 'background', 'bgcolor', 'align', 'valign', 'cellpadding', 'cellspacing', 'border'],
    FORBID_TAGS: ['script', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'form', 'input', 'button', 'textarea', 'select', 'option', 'link', 'meta', 'base', 'video', 'audio', 'source', 'track', 'svg', 'math', 'noscript', 'template', 'dialog'],
    FORBID_ATTR: ['srcset', 'ping', 'formaction', 'action', 'poster', 'autofocus'], ALLOW_UNKNOWN_PROTOCOLS: true,
  });
  const tpl = document.createElement('template'); tpl.innerHTML = clean;
  const byCid = new Map(mail.attachments.filter((a) => a.cid && a.bytes).map((a) => [a.cid.toLowerCase(), a]));
  const byName = new Map(mail.attachments.filter((a) => a.bytes).map((a) => [a.name.toLowerCase(), a]));
  const used = new Set();
  for (const el of tpl.content.querySelectorAll('*')) {
    if (el.tagName === 'STYLE') { el.textContent = cleanCss(el.textContent, allowRemote, st); continue; }
    if (el.hasAttribute('style')) el.setAttribute('style', cleanCss(el.getAttribute('style'), allowRemote, st));
    if (el.hasAttribute('background')) { const u = el.getAttribute('background'); if (!(allowRemote && REMOTE.test(u))) { el.removeAttribute('background'); st.blocked++; } }
    if (el.tagName === 'IMG') {
      const src = el.getAttribute('src') || '';
      if (/^cid:/i.test(src)) {
        const key = decodeURIComponent(src.slice(4)).toLowerCase(); const a = byCid.get(key) || byName.get(key) || byCid.get(key.split('@')[0]);
        if (a) { el.setAttribute('src', dataUrl({ ...a, type: /^image\//.test(a.type) ? a.type : `image/${(extOf(a.name) || 'png').replace('jpg', 'jpeg')}` })); used.add(a); } else { el.removeAttribute('src'); el.setAttribute('alt', el.getAttribute('alt') || '[missing image]'); }
      } else if (/^data:image\/(png|jpe?g|gif|webp|bmp)/i.test(src)) { /* keep */ } else if (REMOTE.test(src) && allowRemote) { el.setAttribute('referrerpolicy', 'no-referrer'); el.setAttribute('loading', 'lazy'); } else if (src) {
        if (REMOTE.test(src)) st.blocked++;
        el.removeAttribute('src'); el.setAttribute('data-blocked', '1'); if (!el.getAttribute('alt')) el.setAttribute('alt', '');
      }
    }
    if (el.tagName === 'A' || el.tagName === 'AREA') {
      const href = el.getAttribute('href') || '';
      if (/^\s*(javascript|vbscript|data|file):/i.test(href)) el.removeAttribute('href');
      else if (href && !href.startsWith('#')) { el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer nofollow'); }
    }
    for (const at of [...el.attributes]) if (/^on/i.test(at.name)) el.removeAttribute(at.name);
  }
  return { html: tpl.innerHTML, blocked: st.blocked, plain: false, used };
}

const headRows = (mail) => [['From', fmtAddr(mail.from)], ['To', fmtAddrs(mail.to)], ['Cc', fmtAddrs(mail.cc)], ['Bcc', fmtAddrs(mail.bcc)], ['Reply-To', fmtAddrs(mail.replyTo)], ['Date', fmtDate(mail.date)]].filter((r) => r[1]);
const fileAtts = (mail) => mail.attachments.filter((a) => !a.inline || !a.cid);

/** Sandboxed frame document: no scripts can run and a CSP stops any request the sanitiser might have missed. */
export function frameDoc(bodyHtml, { allowRemote = false } = {}) {
  const csp = `default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:${allowRemote ? ' https: http:' : ''}; font-src data:`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><base target="_blank"><style>html{color-scheme:light}body{margin:0;padding:14px;font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;overflow-wrap:anywhere;background:#fff;color:#111}img{max-width:100%;height:auto}table{max-width:100%}pre{white-space:pre-wrap}img[data-blocked]{display:inline-block;min-width:24px;min-height:24px;border:1px dashed #999;background:#f2f2f2}blockquote{margin:0 0 0 .8em;padding-left:.8em;border-left:2px solid #ccc}</style></head><body>${bodyHtml}</body></html>`;
}

/** Self-contained HTML file of the message (header block + body, images inlined, remote content removed). */
export function mailToHtml(mail, { allowRemote = false, withHeaders = true } = {}) {
  const b = safeBody(mail, { allowRemote });
  const atts = fileAtts(mail);
  const head = withHeaders ? `<div style="font:14px/1.5 system-ui,-apple-system,'Segoe UI',sans-serif;border-bottom:1px solid #ccc;padding:0 0 12px;margin:0 0 16px"><h1 style="font-size:20px;margin:0 0 8px">${esc(mail.subject || '(no subject)')}</h1><table style="border-collapse:collapse;font-size:13px">${headRows(mail).map(([k, v]) => `<tr><td style="padding:1px 12px 1px 0;color:#555;vertical-align:top;white-space:nowrap"><b>${k}</b></td><td>${esc(v)}</td></tr>`).join('')}${atts.length ? `<tr><td style="padding:1px 12px 1px 0;color:#555;vertical-align:top"><b>Attachments</b></td><td>${atts.map((a) => `${esc(a.name)}${a.size ? ` (${formatBytes(a.size)})` : ''}`).join(', ')}</td></tr>` : ''}</table></div>` : '';
  const csp = `default-src 'none'; style-src 'unsafe-inline'; img-src data:${allowRemote ? ' https: http:' : ''}`;
  return `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${csp}"><title>${esc(mail.subject || 'Message')}</title><style>body{max-width:860px;margin:24px auto;padding:0 16px;font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style></head><body>${head}${b.html}</body></html>\n`;
}

export function bodyText(mail) {
  if (mail.text && mail.text.trim()) return mail.text.replace(/\r\n/g, '\n');
  if (!mail.html) return '';
  const tpl = document.createElement('template'); tpl.innerHTML = DOMPurify.sanitize(mail.html, { FORBID_TAGS: ['style', 'script', 'title'] });
  tpl.content.querySelectorAll('br').forEach((b) => b.replaceWith('\n'));
  tpl.content.querySelectorAll('p,div,tr,li,h1,h2,h3,h4,h5,h6,blockquote,table').forEach((b) => b.append('\n'));
  return tpl.content.textContent.replace(/ /g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
export function mailToText(mail) {
  const atts = fileAtts(mail);
  return `${[['Subject', mail.subject || '(no subject)'], ...headRows(mail), ...(atts.length ? [['Attachments', atts.map((a) => a.name).join(', ')]] : [])].map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${bodyText(mail)}\n`;
}

/** PDF of the message: header block, body in a clean reading layout, inline images kept. */
export async function mailToPdf(mail, { page = 'a4', onProgress } = {}) {
  const { sanitize } = await import('./_docs-htmlpdf.js');
  const { bestPdf } = await import('./_files-pdf.js');
  const b = safeBody(mail, { allowRemote: false });
  const tpl = document.createElement('template'); tpl.innerHTML = b.html;
  tpl.content.querySelectorAll('style,img:not([src])').forEach((e) => e.remove());
  const atts = fileAtts(mail);
  const head = `<h2>${esc(mail.subject || '(no subject)')}</h2><table>${headRows(mail).map(([k, v]) => `<tr><td><strong>${k}</strong>&nbsp;&nbsp;</td><td>${esc(v)}</td></tr>`).join('')}${atts.length ? `<tr><td><strong>Attachments</strong>&nbsp;&nbsp;</td><td>${atts.map((a) => `${esc(a.name)}${a.size ? ` (${formatBytes(a.size)})` : ''}`).join(', ')}</td></tr>` : ''}</table><hr>`;
  const body = b.plain ? `<pre style="font-family:inherit">${esc(mail.text || '')}</pre>` : sanitize(tpl.innerHTML);
  return bestPdf(head + body, { page, title: mail.subject || 'Message', onProgress, css: '.fx-raster h2{font-size:20px;margin:0 0 8px}.fx-raster hr{border:0;border-top:1px solid #ccc;margin:12px 0}' });
}

/** Rebuild a minimal .eml for messages that did not come from one (Outlook .msg). */
export function mailToEml(mail) {
  if (mail.raw) return mail.raw;
  const enc = new TextEncoder(); const b64 = (u8) => u8ToB64(u8).replace(/(.{76})/g, '$1\r\n');
  const q = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${u8ToB64(enc.encode(s))}?=`);
  const al = (l) => l.map((a) => (a.name && a.address ? `${q(a.name).includes('=?') ? q(a.name) : `"${a.name.replace(/"/g, '')}"`} <${a.address}>` : a.address || q(a.name))).join(', ');
  const bd = `=_ofa_${Math.random().toString(36).slice(2)}`;
  const H = [];
  if (mail.from) H.push(`From: ${al([mail.from])}`); if (mail.to.length) H.push(`To: ${al(mail.to)}`); if (mail.cc.length) H.push(`Cc: ${al(mail.cc)}`);
  H.push(`Subject: ${q(mail.subject || '')}`); if (mail.date) H.push(`Date: ${mail.date.toUTCString().replace('GMT', '+0000')}`); if (mail.messageId) H.push(`Message-ID: ${mail.messageId}`);
  H.push('MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${bd}"`);
  const parts = [];
  if (mail.text || !mail.html) parts.push(`Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(enc.encode(mail.text || ''))}`);
  if (mail.html) parts.push(`Content-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(enc.encode(mail.html))}`);
  for (const a of mail.attachments) { if (!a.bytes) continue; parts.push(`Content-Type: ${a.type}; name="${q(a.name)}"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: ${a.inline ? 'inline' : 'attachment'}; filename="${q(a.name)}"${a.cid ? `\r\nContent-ID: <${a.cid}>` : ''}\r\n\r\n${b64(a.bytes)}`); }
  return enc.encode(`${H.join('\r\n')}\r\n\r\n${parts.map((p) => `--${bd}\r\n${p}\r\n`).join('')}--${bd}--\r\n`);
}

/* ------------------------------------------------ View ------------------------------------------------ */
/**
 * Message view: header block, attachments and the body in a sandboxed frame.
 * opts.onOpen(mail, title) is called to open an attached message.
 */
export function mailView(mail, { onOpen } = {}) {
  let allowRemote = false; let mode = mail.html ? 'html' : 'text';
  const frameBox = h('div', {}); const bar = h('div', { class: 'fx-row' });
  const head = h('div', { class: 'fx-mail-head' },
    h('h3', { class: 'fx-mail-subject' }, mail.subject || '(no subject)'),
    h('dl', { class: 'fx-mail-dl' }, headRows(mail).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])));
  const atts = fileAtts(mail);
  const attBox = atts.length ? h('div', { class: 'fx-atts' },
    h('div', { class: 'fx-row' }, h('strong', { class: 'fx-grow' }, `${atts.length} attachment${atts.length === 1 ? '' : 's'}`)),
    atts.map((a) => h('div', { class: 'fx-att' }, icon(a.nested ? 'Mail' : /^image\//.test(a.type) ? 'Image' : 'Paperclip', 16),
      h('span', { class: 'fx-att-name' }, a.name), h('span', { class: 'small muted' }, a.size ? formatBytes(a.size) : 'message'),
      a.nested && onOpen ? button('Open', async () => { try { onOpen(a.parsed || await parseMailBytes(a.bytes, a.name), a.name); } catch (e) { alertNote(attBox, e.message); } }, { variant: 'ghost', iconName: 'MailOpen' }) : null,
      a.bytes ? button('Save', () => download(new Blob([a.bytes], { type: a.type }), safeName(a.name, 'attachment')), { variant: 'ghost', iconName: 'Download' }) : null))) : null;
  const paint = () => {
    const b = safeBody(mode === 'text' ? { ...mail, html: '', text: bodyText(mail) } : mail, { allowRemote });
    const fr = h('iframe', { class: 'fx-mail-frame', sandbox: 'allow-same-origin allow-popups allow-popups-to-escape-sandbox', title: 'Message body', referrerpolicy: 'no-referrer' });
    fr.srcdoc = frameDoc(b.html, { allowRemote });
    const fit = () => { try { const d = fr.contentDocument; if (d && d.documentElement) fr.style.height = `${Math.min(20000, Math.max(120, d.documentElement.scrollHeight + 4))}px`; } catch { /* keep default height */ } };
    fr.addEventListener('load', () => { fit(); setTimeout(fit, 300); setTimeout(fit, 1500); });
    put(frameBox, fr);
    put(bar, 
      b.blocked && !allowRemote ? h('div', { class: 'note fx-grow' }, `${b.blocked} remote image${b.blocked === 1 ? '' : 's'} or style${b.blocked === 1 ? '' : 's'} blocked to protect your privacy. `, h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { allowRemote = true; paint(); } }, 'Load remote images')) : h('span', { class: 'fx-grow small muted' }, allowRemote ? 'Remote images are being loaded from the sender\'s servers.' : mail.rtfBody ? 'This message has a rich-text (RTF) body, shown converted.' : ''),
      mail.html ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { mode = mode === 'html' ? 'text' : 'html'; paint(); } }, mode === 'html' ? 'Show plain text' : 'Show formatted') : null);
  };
  paint();
  const hdrs = h('details', { class: 'fx-mail-headers' }, h('summary', {}, `All headers (${mail.headers.length})`), h('pre', { class: 'small mono' }, mail.headers.map(([k, v]) => `${k}: ${v}`).join('\n')));
  return h('div', { class: 'fx-mail' }, head, attBox, bar, frameBox, hdrs);
}
function alertNote(box, msg) { box.append(h('div', { class: 'note warn' }, msg)); }

/** All export items for one message. */
export async function mailExports(mail, base, kinds, { onProgress } = {}) {
  const items = [];
  for (const k of kinds) {
    if (k === 'pdf') { const r = await mailToPdf(mail, { onProgress }); items.push({ name: `${base}.pdf`, blob: r.blob, note: `${r.pages} page${r.pages === 1 ? '' : 's'}${r.raster ? ' · saved as page images so every character shows' : r.unsupported ? ` · ${r.unsupported} symbol${r.unsupported === 1 ? '' : 's'} (such as emoji) shown as ?` : ''}` }); }
    if (k === 'html') items.push({ name: `${base}.html`, blob: new Blob([mailToHtml(mail)], { type: 'text/html;charset=utf-8' }) });
    if (k === 'txt') items.push({ name: `${base}.txt`, blob: new Blob([mailToText(mail)], { type: 'text/plain;charset=utf-8' }) });
    if (k === 'eml') items.push({ name: `${base}.eml`, blob: new Blob([mailToEml(mail)], { type: 'message/rfc822' }) });
  }
  return items;
}
