// E-book core for the reader and the converter. Books are opened with foliate-js (EPUB 2/3, MOBI 6, KF8/AZW3, FB2),
// refused when DRM-protected, made safe to display (no scripts, no remote loads unless allowed), and turned into a
// plain model that the EPUB / HTML / TXT / PDF writers below use.
import { esc, baseOf, extOf, yieldUI } from './_files-common.js';

export const XHTML_NS = 'http://www.w3.org/1999/xhtml';
const EPUB_NS = 'http://www.idpf.org/2007/ops';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';
const XLINK_NS = 'http://www.w3.org/1999/xlink';
const SVG_NS = 'http://www.w3.org/2000/svg';
const MATHML_NS = 'http://www.w3.org/1998/Math/MathML';

export const BOOK_ACCEPT = '.epub,.mobi,.azw3,.azw,.prc,.pdb,.fb2,.fbz,.zip,.kfx,application/epub+zip,application/x-mobipocket-ebook,application/x-fictionbook+xml';
export const FORMAT_LABEL = { epub: 'EPUB', mobi: 'MOBI', kf8: 'AZW3 (KF8)', fb2: 'FB2', fbz: 'FB2 (zipped)' };

/* ------------------------------------------------------------------ */
/* Sniffing and DRM                                                    */
/* ------------------------------------------------------------------ */

const ascii = (b, s, e) => String.fromCharCode(...b.subarray(s, e));

/**
 * Work out what a file is from its bytes. Returns { kind, version?, drm? } where kind is epub | mobi | kf8 | fb2 | fbz |
 * kfx | topaz | pdf | unknown, and drm names the protection scheme when there is one.
 */
export async function sniffBook(file) {
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  if (head.length < 4) return { kind: 'unknown' };
  if (head[0] === 0xea && ascii(head, 1, 7) === 'DRMION') return { kind: 'kfx', drm: 'Amazon KFX' };
  if (ascii(head, 0, 4) === 'CONT') return { kind: 'kfx' };
  if (ascii(head, 0, 3) === 'TPZ') return { kind: 'topaz' };
  if (ascii(head, 0, 5) === '%PDF-') return { kind: 'pdf' };
  if (ascii(head, 0, 4) === 'PK\x03\x04') return sniffZip(file);
  if (head.length >= 78 && /^(BOOKMOBI|TEXtREAd)$/.test(ascii(head, 60, 68))) return sniffMobi(file, ascii(head, 60, 68));
  const text = new TextDecoder('latin1').decode(head);
  if (/<FictionBook[\s>]/.test(text)) return { kind: 'fb2' };
  return { kind: 'unknown' };
}

async function sniffZip(file) {
  const { default: JSZip } = await import('jszip');
  let zip;
  try { zip = await JSZip.loadAsync(file); } catch (e) { throw new Error(`"${file.name}" looks like a ZIP file but it is damaged (${e.message}).`); }
  const names = Object.keys(zip.files);
  const fb2 = names.find((n) => /\.fb2$/i.test(n));
  if (!zip.file('META-INF/container.xml') && !names.some((n) => /\.opf$/i.test(n))) return fb2 ? { kind: 'fbz' } : { kind: 'unknown' };
  const out = { kind: 'epub' };
  const opf = names.find((n) => /\.opf$/i.test(n));
  if (opf) { const m = /<package[^>]*\bversion\s*=\s*["']([\d.]+)/.exec(await zip.file(opf).async('string')); if (m) out.version = m[1]; }
  if (zip.file('META-INF/sinf.xml')) out.drm = 'Apple FairPlay';
  else if (zip.file('META-INF/license.lcpl')) out.drm = 'Readium LCP';
  const enc = zip.file('META-INF/encryption.xml');
  if (enc && !out.drm) {
    const x = new DOMParser().parseFromString(await enc.async('string'), 'application/xml');
    for (const ed of x.getElementsByTagNameNS('*', 'EncryptedData')) {
      const algo = ed.getElementsByTagNameNS('*', 'EncryptionMethod')[0]?.getAttribute('Algorithm') || '';
      const uri = ed.getElementsByTagNameNS('*', 'CipherReference')[0]?.getAttribute('URI') || '';
      // Font obfuscation (IDPF / Adobe) is not DRM; foliate undoes it.
      if (/idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/.test(algo) || /\.(ttf|otf|woff2?)$/i.test(uri)) continue;
      out.drm = zip.file('META-INF/rights.xml') ? 'Adobe Adept' : 'encryption';
      break;
    }
  }
  return out;
}

async function sniffMobi(file, type) {
  const buf = new Uint8Array(await file.slice(0, 200000).arrayBuffer());
  const dv = new DataView(buf.buffer);
  const n = dv.getUint16(76);
  if (n < 1 || buf.length < 86) throw new Error(`"${file.name}" is a damaged MOBI file.`);
  if (78 + n * 8 <= buf.length) {
    let last = 0; for (let i = 0; i < n; i++) last = Math.max(last, dv.getUint32(78 + i * 8));
    if (last >= file.size) throw new BookError(`"${file.name}" is incomplete: the file is cut off (${file.size.toLocaleString()} bytes, but its index points past the end). Download it again.`);
  }
  const r0 = dv.getUint32(78);
  if (r0 + 16 > buf.length) throw new Error(`"${file.name}" is a damaged MOBI file.`);
  const encryption = dv.getUint16(r0 + 12);
  if (type === 'TEXtREAd') return { kind: 'mobi', version: 'PalmDOC', drm: encryption ? 'Mobipocket' : undefined };
  let version = 0; let kf8 = false;
  if (r0 + 40 <= buf.length && ascii(buf, r0 + 16, r0 + 20) === 'MOBI') {
    version = dv.getUint32(r0 + 36);
    const hdrLen = dv.getUint32(r0 + 20);
    const exthFlag = r0 + 0x80 + 4 <= buf.length ? dv.getUint32(r0 + 0x80) : 0;
    if (exthFlag & 0x40) {
      const e = r0 + 16 + hdrLen;
      if (e + 12 <= buf.length && ascii(buf, e, e + 4) === 'EXTH') {
        const count = dv.getUint32(e + 8); let p = e + 12;
        for (let i = 0; i < count && p + 8 <= buf.length; i++) {
          const t = dv.getUint32(p); const l = dv.getUint32(p + 4);
          if (t === 121 && l >= 12 && dv.getUint32(p + 8) !== 0xffffffff) kf8 = true; // KF8 boundary (combined MOBI)
          if (l < 8) break; p += l;
        }
      }
    }
  }
  const kind = version >= 8 || kf8 ? 'kf8' : 'mobi';
  const drm = encryption === 1 ? 'Mobipocket (old)' : encryption === 2 ? 'Mobipocket / Kindle' : encryption ? `type ${encryption}` : undefined;
  return { kind, version, drm };
}

export class BookError extends Error {}

const drmMessage = (name, scheme) => `"${name}" is protected with DRM (${scheme}). It can only be opened in the app or on the device it was bought for. This tool does not remove DRM; a DRM-free copy (for example from the shop's "download for other readers" option, or a public-domain library) will open fine.`;

/** Open a book with foliate-js. Throws BookError with a readable message for DRM, unsupported or damaged files. */
export async function openBook(file) {
  const info = await sniffBook(file);
  if (info.kind !== 'kfx' && info.drm) throw new BookError(drmMessage(file.name, info.drm));
  if (info.kind === 'kfx') throw new BookError(`"${file.name}" is a Kindle KFX book. KFX is Amazon's newest format and cannot be read outside Kindle apps and devices (and is usually DRM-protected). Download the book as AZW3 or MOBI instead if you can.`);
  if (info.kind === 'topaz') throw new BookError(`"${file.name}" is an old Kindle Topaz book, which only Kindle apps can open.`);
  if (info.kind === 'pdf') throw new BookError(`"${file.name}" is a PDF, not an e-book file. Open it with the PDF tools instead.`);
  if (info.kind === 'unknown') throw new BookError(`"${file.name}" is not an EPUB, MOBI, AZW3 or FB2 book.`);
  let f = file;
  // foliate picks the parser for FB2 by file name / type; make sure renamed files still work.
  if (info.kind === 'fb2' && !/\.fb2$/i.test(file.name)) f = new File([file], `${baseOf(file.name)}.fb2`, { type: 'application/x-fictionbook+xml' });
  if (info.kind === 'fbz' && !/\.(fbz|fb2\.zip)$/i.test(file.name)) f = new File([file], `${baseOf(file.name)}.fbz`, { type: 'application/x-zip-compressed-fb2' });
  if (info.kind === 'epub' && /\.cbz$/i.test(file.name)) f = new File([file], `${baseOf(file.name)}.epub`, { type: 'application/epub+zip' });
  const { makeBook } = await import('foliate-js/view.js');
  let book;
  try { book = await makeBook(f); } catch (e) { throw new BookError(`"${file.name}" could not be opened: ${/not supported/i.test(e.message) ? 'the format is not supported' : `the file is damaged or incomplete (${e.message || e})`}.`); }
  if (!book || !book.sections || !book.sections.length) throw new BookError(`"${file.name}" has no readable content.`);
  book.ofaFormat = info.kind;
  book.ofaVersion = info.version;
  return book;
}

/* ------------------------------------------------------------------ */
/* Safety: scripts, event handlers and remote loads are removed         */
/* ------------------------------------------------------------------ */

const DANGEROUS = ['script', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'base', 'portal', 'noscript', 'form', 'input', 'button', 'textarea', 'select'];
const URL_ATTR = /^(href|src|srcset|poster|action|formaction|data|background|lowsrc|dynsrc|xlink:href|ping|longdesc|codebase|manifest)$/i;
const isRemote = (v) => /^\s*(?:https?:|ftp:)?\/\//i.test(v);
const isLocalUrl = (v) => /^\s*(blob:|data:(?!text\/html))/i.test(v);

/** Remove remote url(...) and @import from CSS unless remote loading is allowed. */
export function cleanCss(css, { remote = false } = {}, stats = {}) {
  let s = String(css).replace(/expression\s*\(/gi, '(').replace(/javascript:/gi, '');
  if (remote) return s;
  s = s.replace(/@import\s+(?:url\(\s*)?["']?\s*(?:https?:|ftp:)?\/\/[^;]*;?/gi, () => { stats.remote = (stats.remote || 0) + 1; return ''; });
  return s.replace(/url\(\s*(["']?)\s*(?:https?:|ftp:)?\/\/[^)]*\)/gi, () => { stats.remote = (stats.remote || 0) + 1; return 'none'; });
}

/**
 * Make a section document safe to show or convert: removes scripts, frames, forms, event handlers, javascript: URLs
 * and (unless allowed) every remote resource; adds a Content-Security-Policy as a second line of defence.
 */
export function cleanDoc(doc, { remote = false, csp = true } = {}, stats = {}) {
  stats.removed = stats.removed || 0; stats.remote = stats.remote || 0;
  for (const tag of DANGEROUS) for (const el of [...doc.getElementsByTagNameNS('*', tag)]) {
    if (tag === 'form') { el.replaceWith(...el.childNodes); continue; }
    el.remove(); stats.removed++;
  }
  for (const el of [...doc.getElementsByTagNameNS('*', 'meta')]) if (el.hasAttribute('http-equiv')) el.remove();
  for (const el of [...doc.getElementsByTagNameNS('*', 'link')]) {
    const href = el.getAttribute('href') || '';
    if (!/stylesheet/i.test(el.getAttribute('rel') || '')) { el.remove(); continue; }
    if (!isLocalUrl(href) && /^[a-z][\w+.-]*:|^\/\//i.test(href)) { if (!remote || !isRemote(href)) { el.remove(); stats.remote++; } }
  }
  for (const el of doc.getElementsByTagNameNS('*', '*')) {
    for (const a of [...el.attributes]) {
      const n = a.name.toLowerCase(); const v = a.value;
      if (n.startsWith('on')) { el.removeAttributeNode(a); stats.removed++; continue; }
      if (URL_ATTR.test(n)) {
        if (/^\s*(javascript|vbscript|livescript|data:text\/html|data:application)/i.test(v)) { el.removeAttributeNode(a); stats.removed++; continue; }
        const isLink = el.localName === 'a' && (n === 'href' || n === 'xlink:href');
        if (!isLink && (isRemote(v) || (n === 'srcset' && /(?:https?:)?\/\//i.test(v)))) {
          if (!remote) { el.setAttribute('data-ofa-remote', v); el.removeAttributeNode(a); stats.remote++; }
        }
      } else if (n === 'style') {
        const c = cleanCss(v, { remote }, stats); if (c !== v) el.setAttribute('style', c);
      }
    }
  }
  for (const st of doc.getElementsByTagNameNS('*', 'style')) { const c = cleanCss(st.textContent, { remote }, stats); if (c !== st.textContent) st.textContent = c; }
  if (csp) {
    const head = doc.getElementsByTagNameNS('*', 'head')[0] || doc.documentElement;
    const m = doc.createElementNS(XHTML_NS, 'meta');
    m.setAttribute('http-equiv', 'Content-Security-Policy');
    m.setAttribute('content', `default-src 'none'; img-src blob: data:${remote ? ' https: http:' : ''}; media-src blob: data:; style-src blob: data: 'unsafe-inline'${remote ? ' https:' : ''}; font-src blob: data:${remote ? ' https:' : ''}`);
    head.insertBefore(m, head.firstChild);
  }
  return stats;
}

const parseSection = (text, type) => {
  const t = /xml/.test(type || '') ? (/svg/.test(type) ? 'image/svg+xml' : 'application/xhtml+xml') : 'text/html';
  let doc = new DOMParser().parseFromString(text, t);
  if (t !== 'text/html' && (doc.getElementsByTagName('parsererror').length || !doc.documentElement || (t === 'application/xhtml+xml' && (doc.documentElement.namespaceURI !== XHTML_NS || !doc.body)))) doc = new DOMParser().parseFromString(text, 'text/html');
  return doc;
};
const serializeDoc = (doc) => (doc.contentType === 'text/html' ? `<!DOCTYPE html>\n${doc.documentElement.outerHTML}` : new XMLSerializer().serializeToString(doc));

/**
 * Wrap a foliate book so every section is cleaned before the reader shows it. Returns a stats object that is updated
 * as sections load: { remote, removed }.
 */
export function secureBook(book, { remote = false } = {}) {
  const stats = { remote: 0, removed: 0, seen: new Set() };
  book.sections.forEach((s, i) => {
    if (!s.load) return;
    const orig = s.load.bind(s); const origUnload = s.unload ? s.unload.bind(s) : null;
    let mine = null;
    s.load = async () => {
      if (mine) return mine; // the page may still be showing it: never revoke a URL that is in use
      const url = await orig();
      const blob = await (await fetch(url)).blob();
      const type = blob.type || 'application/xhtml+xml';
      const doc = parseSection(await blob.text(), type);
      const st = {};
      cleanDoc(doc, { remote }, st);
      if (!stats.seen.has(i)) { stats.seen.add(i); stats.remote += st.remote; stats.removed += st.removed; book.onSecurity?.(stats); }
      mine = URL.createObjectURL(new Blob([serializeDoc(doc)], { type: doc.contentType === 'text/html' ? 'text/html' : type }));
      return mine;
    };
    s.unload = () => { if (mine) { URL.revokeObjectURL(mine); mine = null; } origUnload?.(); };
  });
  book.transformTarget?.addEventListener('data', ({ detail }) => {
    if (detail.type === 'text/css') detail.data = Promise.resolve(detail.data).then((css) => cleanCss(css, { remote }, stats));
  });
  return stats;
}

/* ------------------------------------------------------------------ */
/* Metadata                                                            */
/* ------------------------------------------------------------------ */

const langMap = (x) => { if (x == null) return ''; if (typeof x === 'string') return x; if (Array.isArray(x)) return x.map(langMap).filter(Boolean).join(', '); if (typeof x === 'object') { if ('name' in x) return langMap(x.name); const k = Object.keys(x); return k.length ? langMap(x[k[0]]) : ''; } return String(x); };
const person = (x) => (typeof x === 'string' ? { name: x.trim(), sortAs: '' } : { name: langMap(x?.name).trim(), sortAs: langMap(x?.sortAs).trim() });
const list = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const textOf = (html) => { if (!html) return ''; const s = String(html); if (!/[<&]/.test(s)) return s.trim(); const d = new DOMParser().parseFromString(s, 'text/html'); return (d.body.textContent || '').replace(/\s+/g, ' ').trim(); };

/** Normalise foliate's metadata (strings, language maps, contributor objects) into plain fields. */
export function bookMeta(book) {
  const m = book.metadata || {};
  const authors = list(m.author).map(person).filter((p) => p.name);
  const translators = list(m.translator).map(person).filter((p) => p.name);
  const language = langMap(list(m.language)[0] || '').trim();
  return {
    title: langMap(m.title).trim(),
    authors, translators,
    language,
    publisher: langMap(m.publisher).trim(),
    published: langMap(m.published).trim(),
    description: textOf(langMap(m.description)),
    subjects: list(m.subject).map((s) => langMap(s?.name ?? s?.code ?? s).trim()).filter(Boolean),
    identifier: langMap(list(m.identifier)[0] || '').trim(),
    rights: langMap(m.rights).trim(),
  };
}
export const authorLine = (meta) => meta.authors.map((a) => a.name).join(', ');

/** Turn a language value into a well-formed BCP 47 tag ('und' when unknown). */
export function normLang(l) {
  const s = String(l || '').trim().replace(/_/g, '-');
  if (/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(s)) { const [p, ...rest] = s.split('-'); return [p.toLowerCase(), ...rest.map((x) => (x.length === 2 ? x.toUpperCase() : x))].join('-'); }
  return 'und';
}
/** A date for dc:date (YYYY, YYYY-MM, YYYY-MM-DD or a full timestamp), or '' when it cannot be read. */
export function normDate(d) {
  const s = String(d || '').trim();
  if (/^\d{4}(-\d{2}(-\d{2})?)?$/.test(s)) return s;
  const m = /^(\d{4}-\d{2}-\d{2})[T ]/.exec(s); if (m) return m[1];
  const t = Date.parse(s); return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : '';
}

/* ------------------------------------------------------------------ */
/* Resources                                                           */
/* ------------------------------------------------------------------ */

export function sniffType(b, hint = '') {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length > 6 && ascii(b, 0, 4) === 'GIF8') return 'image/gif';
  if (b.length > 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') return 'image/webp';
  if (b.length > 2 && b[0] === 0x42 && b[1] === 0x4d) return 'image/bmp';
  if (b.length > 4 && ascii(b, 0, 4) === 'wOFF') return 'font/woff';
  if (b.length > 4 && ascii(b, 0, 4) === 'wOF2') return 'font/woff2';
  if (b.length > 4 && ascii(b, 0, 4) === 'OTTO') return 'font/otf';
  if (b.length > 4 && ((b[0] === 0 && b[1] === 1 && b[2] === 0 && b[3] === 0) || ascii(b, 0, 4) === 'true')) return 'font/ttf';
  const t = new TextDecoder().decode(b.subarray(0, 600));
  if (/<svg[\s>]/i.test(t)) return 'image/svg+xml';
  if (/^image\/|^font\/|^text\/css/.test(hint)) return hint.split(';')[0];
  return 'application/octet-stream';
}
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'font/woff': 'woff', 'font/woff2': 'woff2', 'font/otf': 'otf', 'font/ttf': 'ttf', 'text/css': 'css' };
const FOLDER = (type) => (/^image\//.test(type) ? 'images' : /^font\//.test(type) ? 'fonts' : 'styles');

async function toPng(bytes, type) {
  const bmp = await createImageBitmap(new Blob([bytes], { type }));
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  c.getContext('2d').drawImage(bmp, 0, 0); bmp.close?.();
  return new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/png'))).arrayBuffer());
}

/** Collects the images, fonts and style sheets a book uses (blob: and data: URLs) under stable file names. */
class Resources {
  constructor() { this.byUrl = new Map(); this.items = []; this.count = { images: 0, fonts: 0, styles: 0 }; }
  async get(url) {
    if (this.byUrl.has(url)) return this.byUrl.get(url);
    const p = this.load(url).catch(() => null);
    this.byUrl.set(url, p);
    return p;
  }
  async load(url) {
    const res = await fetch(url);
    let bytes = new Uint8Array(await res.arrayBuffer());
    let type = sniffType(bytes, (res.headers.get('content-type') || '').toLowerCase());
    if (type === 'application/octet-stream' && /\.css$|text\/css/.test(url)) type = 'text/css';
    if (type === 'image/bmp') { bytes = await toPng(bytes, type); type = 'image/png'; }
    if (type === 'application/octet-stream') {
      // style sheets come back without a type from some loaders
      const t = new TextDecoder().decode(bytes.subarray(0, 2000));
      if (/[{};]\s*$|^\s*(@|[.#a-z*][^{]*\{)/im.test(t) && !/<\w/.test(t.slice(0, 200))) type = 'text/css'; else return null;
    }
    const folder = FOLDER(type);
    const n = ++this.count[folder];
    const item = { path: `${folder}/${folder === 'images' ? 'img' : folder === 'fonts' ? 'font' : 'style'}-${String(n).padStart(3, '0')}.${EXT[type] || 'bin'}`, type, bytes, url };
    if (type === 'text/css') {
      let css = cleanCss(new TextDecoder().decode(bytes));
      css = await this.rewriteCss(css, (p) => `../${p}`);
      item.text = css; item.bytes = null;
    }
    this.items.push(item);
    return item;
  }
  /** Replace blob:/data: url(...) references in CSS with paths made by `rel`. Unknown ones are dropped. */
  async rewriteCss(css, rel) {
    const urls = [...new Set([...css.matchAll(/url\(\s*(["']?)((?:blob|data):[^"')]+)\1\s*\)/gi)].map((m) => m[2]))];
    for (const u of urls) {
      const it = await this.get(u);
      css = css.split(u).join(it ? rel(it.path) : '');
    }
    return css.replace(/url\(\s*(["']?)\s*\1\s*\)/g, 'none');
  }
  async dataUrl(url) {
    const it = await this.get(url);
    if (!it || !it.bytes) return null;
    let s = ''; const b = it.bytes;
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return `data:${it.type};base64,${btoa(s)}`;
  }
}

/* ------------------------------------------------------------------ */
/* Book model                                                          */
/* ------------------------------------------------------------------ */

const isElement = (x) => x && x.nodeType === 1;
const anchorElement = (x) => {
  if (!x) return null;
  if (x.nodeType === 9) return null;
  if (typeof x.startContainer !== 'undefined') { const n = x.startContainer; return n.nodeType === 1 ? n.childNodes[x.startOffset] || n : n.parentElement; }
  return isElement(x) ? x : x.parentElement || null;
};

/**
 * Read a whole book into { meta, cover, coverType, sections: [{ doc, title }], toc, links, res, format }.
 * toc items: { label, index, el, children }. links: Map<a element, { index, el } | { external }>.
 */
export async function readBook(book, { onProgress, signal } = {}) {
  const res = new Resources();
  const sections = [];
  const total = book.sections.length;
  for (let i = 0; i < total; i++) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const s = book.sections[i];
    let doc = null;
    try {
      const url = s.load ? await s.load() : null;
      if (url) { const blob = await (await fetch(url)).blob(); doc = parseSection(await blob.text(), blob.type || 'application/xhtml+xml'); }
      else if (s.createDocument) doc = await s.createDocument();
    } catch (e) { console.warn('section skipped', i, e); }
    if (doc && !doc.body && doc.documentElement?.localName === 'svg') {
      // a bare SVG page: wrap it in an XHTML document
      const d = document.implementation.createHTMLDocument(''); d.body.append(d.importNode(doc.documentElement, true)); doc = d;
    }
    if (doc && doc.body) { cleanDoc(doc, { csp: false }); sections.push({ doc, index: i, linear: s.linear !== 'no' }); } else sections.push({ doc: null, index: i });
    onProgress?.((i + 1) / total * 0.5);
    if (i % 4 === 3) await yieldUI();
  }
  const resolve = async (href) => {
    try {
      const r = await book.resolveHref(href);
      if (!r || r.index == null || !sections[r.index]?.doc) return null;
      let el = null;
      try { el = anchorElement(r.anchor ? r.anchor(sections[r.index].doc) : null); } catch { el = null; }
      if (el && (el === sections[r.index].doc.body || el === sections[r.index].doc.documentElement)) el = null;
      return { index: r.index, el };
    } catch { return null; }
  };
  // table of contents
  const walk = async (items, depth) => {
    const out = [];
    for (const it of items || []) {
      if (depth > 6) break;
      const t = it.href ? await resolve(it.href) : null;
      const children = await walk(it.subitems, depth + 1);
      let label = String(it.label ?? '').replace(/\s+/g, ' ').trim();
      // titles made of several lines (FB2 <title><p>...</p><p>...</p>) come through glued together: re-split them
      const titleEl = t ? (t.el || sections[t.index]?.doc?.body.querySelector('.title, h1, h2')) : null;
      const sq = (x) => String(x || '').replace(/\s+/g, '');
      if (titleEl && titleEl.children.length > 1 && sq(titleEl.textContent) === sq(label)) {
        const lines = [...titleEl.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
        if (lines.length > 1 && sq(lines.join('')) === sq(label)) label = lines.join(': ');
      }
      if (!t && !children.length) continue;
      out.push({ label: label || 'Untitled', index: t ? t.index : children[0].index, el: t ? t.el : null, children });
    }
    return out;
  };
  let toc = await walk(book.toc, 0);
  // internal links
  const links = new Map();
  for (const sec of sections) {
    if (!sec.doc) continue;
    for (const a of sec.doc.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href') || '';
      if (/^(https?:|mailto:)/i.test(href)) { links.set(a, { external: href }); continue; }
      if (book.isExternal?.(href) || /^[a-z][\w+.-]*:/i.test(href) && !/^(filepos|kindle|blob):/i.test(href)) { links.set(a, null); continue; }
      const abs = book.sections[sec.index].resolveHref?.(href) ?? href;
      links.set(a, await resolve(abs));
    }
  }
  onProgress?.(0.6);
  // titles for sections: TOC label, else first heading
  const tocBySection = new Map();
  const flat = (items) => items.flatMap((x) => [x, ...flat(x.children)]);
  for (const t of flat(toc)) if (!tocBySection.has(t.index)) tocBySection.set(t.index, t.label);
  for (const sec of sections) {
    if (!sec.doc) continue;
    const hd = sec.doc.body.querySelector('h1,h2,h3,.title');
    sec.title = tocBySection.get(sec.index) || (hd && hd.textContent.replace(/\s+/g, ' ').trim().slice(0, 120)) || '';
  }
  if (!toc.length) toc = sections.filter((s) => s.doc && s.title).map((s) => ({ label: s.title, index: s.index, el: null, children: [] }));
  // cover
  let cover = null; let coverType = '';
  try {
    const c = await book.getCover?.();
    if (c && c.size) { let bytes = new Uint8Array(await c.arrayBuffer()); coverType = sniffType(bytes, c.type); if (coverType === 'image/bmp') { bytes = await toPng(bytes, coverType); coverType = 'image/png'; } if (/^image\//.test(coverType)) cover = bytes; }
  } catch { /* no cover */ }
  return { meta: bookMeta(book), cover, coverType, sections: sections.filter((s) => s.doc), toc, links, res, format: book.ofaFormat, dir: book.dir };
}

/** Words in the book (for notes in the UI). */
export const wordCount = (model) => model.sections.reduce((n, s) => n + ((s.doc.body.textContent || '').match(/\S+/g) || []).length, 0);

/* ------------------------------------------------------------------ */
/* EPUB writer                                                         */
/* ------------------------------------------------------------------ */

const HTML5 = new Set('a abbr address article aside audio b bdi bdo blockquote br caption cite code col colgroup data dd del details dfn div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hgroup hr i img ins kbd li main mark nav ol p picture pre q rp rt ruby s samp section small source span strong sub summary sup table tbody td tfoot th thead time tr track u ul var video wbr'.split(' '));
const BLOCK = new Set('address article aside blockquote details div dl figure footer h1 h2 h3 h4 h5 h6 header hgroup hr main nav ol p pre section table ul'.split(' '));
const PHRASING_PARENT = new Set('span em strong i b u s small sub sup code kbd samp var cite dfn abbr q mark bdi bdo time data label font big tt strike'.split(' '));
const GLOBAL_ATTR = new Set(['id', 'class', 'style', 'title', 'lang', 'dir', 'role', 'hidden']);
const ELEM_ATTR = {
  a: ['href'], img: ['src', 'alt', 'width', 'height'], td: ['colspan', 'rowspan', 'headers'], th: ['colspan', 'rowspan', 'headers', 'scope', 'abbr'],
  ol: ['start', 'reversed', 'type'], li: ['value'], col: ['span'], colgroup: ['span'], blockquote: ['cite'], q: ['cite'], del: ['cite', 'datetime'], ins: ['cite', 'datetime'],
  time: ['datetime'], data: ['value'], table: ['border'], abbr: [], video: ['src', 'poster', 'controls', 'width', 'height'], audio: ['src', 'controls'], source: ['src', 'type'], details: ['open'],
};
const FONT_SIZE = { 1: 'x-small', 2: 'small', 3: 'medium', 4: 'large', 5: 'x-large', 6: 'xx-large', 7: 'xx-large' };
const XML_NAME = /^[A-Za-z_][\w.-]*$/;
const NCNAME = /^[A-Za-z_][\w.-]*$/;

function addStyle(el, css) { const cur = el.getAttribute('style') || ''; el.setAttribute('style', `${cur}${cur && !/;\s*$/.test(cur) ? ';' : ''}${css}`); }
const len = (v) => (/^\d+$/.test(v) ? `${v}px` : /^\d+(\.\d+)?%$/.test(v) ? v : null);

/**
 * Rewrite one section body in place so it validates as EPUB 3 XHTML: obsolete tags → modern ones with CSS,
 * presentational attributes → style, unknown attributes dropped, ids made valid and unique.
 * `replaced` maps old elements to their replacements so link targets can follow them.
 */
function normalizeBody(doc, replaced) {
  const rename = (el, tag, css) => {
    const rep = doc.createElementNS(XHTML_NS, tag);
    for (const a of [...el.attributes]) { try { rep.setAttributeNS(a.namespaceURI, a.name, a.value); } catch { /* invalid name */ } }
    if (css) addStyle(rep, css);
    rep.append(...el.childNodes);
    el.replaceWith(rep); replaced.set(el, rep);
    return rep;
  };
  const isHtml = (el) => el.namespaceURI === XHTML_NS || el.namespaceURI == null;
  const all = [...doc.body.getElementsByTagName('*')];
  for (let el of all) {
    if (!el.isConnected) continue;
    if (!isHtml(el)) {
      // SVG / MathML: keep, but strip anything that is not a plain attribute
      if (el.namespaceURI === SVG_NS || el.namespaceURI === MATHML_NS) for (const a of [...el.attributes]) if (!XML_NAME.test(a.localName)) el.removeAttributeNode(a);
      continue;
    }
    const tag = el.localName.toLowerCase();
    if (tag === 'svg' || tag === 'math') continue;
    if (!HTML5.has(tag)) {
      if (tag === 'center') el = rename(el, 'div', 'text-align:center');
      else if (tag === 'font') {
        const css = [el.getAttribute('color') && `color:${el.getAttribute('color')}`, el.getAttribute('face') && `font-family:${el.getAttribute('face')}`, FONT_SIZE[(el.getAttribute('size') || '').replace(/^\+/, '')] && `font-size:${FONT_SIZE[(el.getAttribute('size') || '').replace(/^\+/, '')]}`].filter(Boolean).join(';');
        el = rename(el, [...el.children].some((c) => BLOCK.has(c.localName)) ? 'div' : 'span', css);
      } else if (tag === 'big') el = rename(el, 'span', 'font-size:larger');
      else if (tag === 'tt') el = rename(el, 'code');
      else if (tag === 'strike') el = rename(el, 's');
      else if (tag === 'acronym') el = rename(el, 'abbr');
      else if (/pagebreak$/.test(tag)) { const d = rename(el, 'div', 'page-break-before:always;break-before:page'); if (!d.childNodes.length) d.setAttribute('class', `${d.getAttribute('class') || ''} pagebreak`.trim()); el = d; }
      else if (tag === 'image') el = rename(el, 'img');
      else el = rename(el, el.querySelector(':scope > ' + [...BLOCK].join(',:scope > ')) ? 'div' : 'span');
    }
    const t = el.localName;
    // presentational attributes → CSS
    const al = el.getAttribute('align');
    if (al) { if (t === 'img' && /^(left|right)$/i.test(al)) addStyle(el, `float:${al.toLowerCase()}`); else if (/^(left|right|center|justify)$/i.test(al)) addStyle(el, `text-align:${al.toLowerCase()}`); }
    if (el.getAttribute('valign')) addStyle(el, `vertical-align:${el.getAttribute('valign')}`);
    if (el.getAttribute('bgcolor')) addStyle(el, `background-color:${el.getAttribute('bgcolor')}`);
    if (t !== 'img' && t !== 'video') for (const k of ['width', 'height']) { const v = el.getAttribute(k); if (v && len(v)) addStyle(el, `${k}:${len(v)}`); }
    if (t === 'img') for (const k of ['width', 'height']) { const v = el.getAttribute(k); if (v && !/^\d+$/.test(v)) { if (len(v)) addStyle(el, `${k}:${len(v)}`); el.removeAttribute(k); } }
    if (t === 'a' && el.getAttribute('name') && !el.id) el.id = el.getAttribute('name');
    // attributes
    const allowed = new Set(ELEM_ATTR[t] || []);
    for (const a of [...el.attributes]) {
      const n = a.name;
      if (n === 'epub:type' || (a.namespaceURI === EPUB_NS && a.localName === 'type')) { const v = a.value; el.removeAttributeNode(a); if (v.trim()) el.setAttributeNS(EPUB_NS, 'epub:type', v.trim()); continue; }
      if (n === 'xml:lang' || n === 'lang') { const v = normLang(a.value); el.removeAttributeNode(a); if (v !== 'und') { el.setAttribute('lang', v); el.setAttributeNS(XML_NS, 'xml:lang', v); } continue; }
      if (a.namespaceURI === XML_NS) continue;
      if (GLOBAL_ATTR.has(n) || allowed.has(n) || /^aria-[a-z]+$/.test(n) || /^data-[a-z0-9_.-]+$/.test(n) && n !== 'data-ofa-remote') {
        if (n === 'dir' && !/^(ltr|rtl|auto)$/i.test(a.value)) el.removeAttributeNode(a);
        else if (n === 'border' && !/^1?$/.test(a.value)) el.setAttribute('border', '1');
        else if (n === 'hidden') el.setAttribute('hidden', 'hidden');
        else if (n === 'reversed') el.setAttribute('reversed', 'reversed');
        else if (n === 'value' && t === 'li' && el.parentElement?.localName !== 'ol') el.removeAttributeNode(a);
        else if ((n === 'colspan' || n === 'rowspan' || n === 'span' || n === 'start' || n === 'value') && !/^-?\d+$/.test(a.value)) el.removeAttributeNode(a);
        else if (n === 'type' && t === 'ol' && !/^[1aAiI]$/.test(a.value)) el.removeAttributeNode(a);
        else if (n === 'scope' && !/^(row|col|rowgroup|colgroup)$/.test(a.value)) el.removeAttributeNode(a);
        else if (n === 'class') { const v = a.value.replace(/\s+/g, ' ').trim(); if (v) el.setAttribute('class', v); else el.removeAttributeNode(a); }
        continue;
      }
      el.removeAttributeNode(a);
    }
  }
  // block content inside phrasing elements: promote the parent to a div; a <p> holding blocks becomes a div
  for (const el of [...doc.body.getElementsByTagName('*')]) {
    if (!el.isConnected || el.namespaceURI !== XHTML_NS && el.namespaceURI != null) continue;
    if (!BLOCK.has(el.localName)) continue;
    let p = el.parentElement;
    while (p && p !== doc.body && (p.localName === 'p' || PHRASING_PARENT.has(p.localName))) {
      const rep = rename(p, 'div');
      p = rep.parentElement;
    }
  }
  // lists: stray <li> outside a list
  for (const li of [...doc.body.getElementsByTagName('li')]) { const p = li.parentElement; if (p && !/^(ul|ol|menu)$/.test(p.localName)) rename(li, 'div'); }
  // ids: valid NCName, unique
  const seen = new Set();
  for (const el of doc.body.querySelectorAll('[id]')) {
    let id = el.id.trim().replace(/[^\w.-]/g, '_');
    if (!NCNAME.test(id)) id = `id_${id}`;
    let k = id; let n = 2; while (seen.has(k)) k = `${id}_${n++}`;
    seen.add(k); if (k !== el.id) el.id = k;
  }
  return seen;
}

const xmlEsc = (s) => esc(s).replace(/&#39;/g, '&#39;');
function uuid() { if (crypto.randomUUID) return crypto.randomUUID(); const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; const x = [...b].map((v) => v.toString(16).padStart(2, '0')).join(''); return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`; }

const SECTION_CSS = `img { max-width: 100%; height: auto; }
.cover { margin: 0; padding: 0; text-align: center; height: 100%; }
.cover img { max-height: 100%; }
div.pagebreak { height: 0; }
`;

/**
 * Write an EPUB 3 (with an EPUB 2 NCX and guide for older readers).
 * overrides: { title, author, language } replace the book's own values when given.
 */
export async function writeEpub(model, overrides = {}, { onProgress } = {}) {
  const { default: JSZip } = await import('jszip');
  const zip0 = new JSZip();
  // only real files in the container (no folder entries)
  const zip = { file: (p, d, opts = {}) => zip0.file(p, d, { createFolders: false, ...opts }), generateAsync: (...a) => zip0.generateAsync(...a) };
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' }); // must be the first entry
  const meta = { ...model.meta };
  if (overrides.title) meta.title = overrides.title;
  if (overrides.author) meta.authors = overrides.author.split(/\s*;\s*/).filter(Boolean).map((name) => ({ name, sortAs: '' }));
  const lang = normLang(overrides.language || meta.language);
  const title = meta.title || 'Untitled';
  const uid = `urn:uuid:${uuid()}`;
  const replaced = new Map();
  const final = (el) => { while (el && replaced.has(el)) el = replaced.get(el); return el; };
  const files = model.sections.map((s, i) => ({ sec: s, name: `text/part-${String(i + 1).padStart(4, '0')}.xhtml`, id: `part${i + 1}` }));
  const fileOf = new Map(files.map((f) => [f.sec.index, f]));
  // Give every link / TOC target an id before the bodies are rewritten.
  let auto = 0;
  const target = (index, el) => {
    const f = fileOf.get(index); if (!f) return null;
    if (!el) return { f, el: null };
    if (!el.id) el.id = `ofa-t${++auto}`;
    return { f, el };
  };
  const linkTargets = new Map();
  for (const [a, l] of model.links) { if (!a.isConnected) continue; linkTargets.set(a, l && !l.external ? target(l.index, l.el) : l); }
  const walkToc = (items) => items.map((t) => ({ label: t.label, t: target(t.index, t.el), children: walkToc(t.children) }));
  const toc = walkToc(model.toc);
  // Normalise bodies, then fix links using final ids.
  for (const f of files) normalizeBody(f.sec.doc, replaced);
  for (const [a0, l] of linkTargets) {
    const a = final(a0);
    if (!a || !a.isConnected) continue;
    if (!l) { a.removeAttribute('href'); continue; }
    if (l.external) { a.setAttribute('href', l.external); continue; }
    const el = final(l.el);
    a.setAttribute('href', `${l.f === null ? '' : l.f.name.replace('text/', '')}${el && el.id ? `#${el.id}` : ''}`);
  }
  const hrefOf = (item) => { const t = item && item.t; if (!t) return null; const el = final(t.el); return `${t.f.name}${el && el.id ? `#${el.id}` : ''}`; };
  onProgress?.(0.7);

  const manifest = []; const spine = [];
  const res = model.res;
  // section documents
  for (const f of files) {
    const doc = f.sec.doc;
    // resources
    for (const img of [...doc.body.querySelectorAll('img')]) {
      const src = img.getAttribute('src') || '';
      const it = isLocalUrl(src) ? await res.get(src) : null;
      if (it && /^image\//.test(it.type)) { img.setAttribute('src', `../${it.path}`); if (!img.hasAttribute('alt')) img.setAttribute('alt', ''); } else img.remove();
    }
    for (const im of [...doc.body.getElementsByTagNameNS(SVG_NS, 'image')]) {
      const src = im.getAttributeNS(XLINK_NS, 'href') || im.getAttribute('href') || '';
      const it = isLocalUrl(src) ? await res.get(src) : null;
      if (it) { im.removeAttribute('href'); im.setAttributeNS(XLINK_NS, 'xlink:href', `../${it.path}`); } else im.remove();
    }
    for (const el of doc.body.querySelectorAll('video,audio,source')) el.remove();
    for (const el of doc.body.querySelectorAll('[style]')) { const v = el.getAttribute('style'); if (/url\(/i.test(v)) el.setAttribute('style', await res.rewriteCss(v, (p) => `../${p}`)); }
    const heads = [];
    for (const l of doc.querySelectorAll('head link[rel~="stylesheet" i]')) { const it = await res.get(l.getAttribute('href') || ''); if (it && it.type === 'text/css') heads.push(`<link rel="stylesheet" type="text/css" href="../${it.path}"/>`); }
    for (const st of doc.querySelectorAll('head style, body style')) { const css = await res.rewriteCss(cleanCss(st.textContent), (p) => `../${p}`); if (css.trim()) heads.push(`<style type="text/css">${css.replace(/<\//g, '<\\/').replace(/]]>/g, ']] >')}</style>`); st.remove(); }
    heads.push('<link rel="stylesheet" type="text/css" href="../styles/ofa-base.css"/>');
    // serialise the body through an XML document so the markup is well-formed
    const x = document.implementation.createDocument(XHTML_NS, 'html', null);
    const body = x.createElementNS(XHTML_NS, 'body');
    for (const a of ['class', 'style', 'dir']) if (doc.body.getAttribute(a)) body.setAttribute(a, doc.body.getAttribute(a));
    for (const n of [...doc.body.childNodes]) { if (n.nodeType === 1 || n.nodeType === 3) { try { body.appendChild(x.importNode(n, true)); } catch { /* skip node */ } } }
    x.documentElement.appendChild(body);
    let bodyXml = new XMLSerializer().serializeToString(body).replace(/^<body xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/, '<body');
    bodyXml = bodyXml.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F￾￿]/g, '');
    const props = [/<svg[\s>]|<\w+:svg[\s>]/.test(bodyXml) || /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(bodyXml) ? 'svg' : '', /Math\/MathML/.test(bodyXml) ? 'mathml' : ''].filter(Boolean).join(' ');
    const dir = model.dir === 'rtl' ? ' dir="rtl"' : '';
    zip.file(`OEBPS/${f.name}`, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="${XHTML_NS}" xmlns:epub="${EPUB_NS}" lang="${lang}" xml:lang="${lang}"${dir}>
<head>
<meta charset="UTF-8"/>
<title>${xmlEsc(f.sec.title || title)}</title>
${heads.join('\n')}
</head>
${bodyXml}
</html>
`);
    manifest.push(`<item id="${f.id}" href="${f.name}" media-type="application/xhtml+xml"${props ? ` properties="${props}"` : ''}/>`);
    spine.push(`<itemref idref="${f.id}"/>`);
  }
  onProgress?.(0.85);
  // cover
  let coverItem = null;
  if (model.cover) {
    const ext = EXT[model.coverType] || 'jpg';
    zip.file(`OEBPS/images/cover.${ext}`, model.cover);
    manifest.push(`<item id="cover-image" href="images/cover.${ext}" media-type="${model.coverType}" properties="cover-image"/>`);
    zip.file('OEBPS/text/cover.xhtml', `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="${XHTML_NS}" xmlns:epub="${EPUB_NS}" lang="${lang}" xml:lang="${lang}">
<head>
<meta charset="UTF-8"/>
<title>Cover</title>
<link rel="stylesheet" type="text/css" href="../styles/ofa-base.css"/>
</head>
<body class="cover"><section class="cover" epub:type="cover"><img src="../images/cover.${ext}" alt="${xmlEsc(title)}"/></section></body>
</html>
`);
    manifest.push('<item id="cover" href="text/cover.xhtml" media-type="application/xhtml+xml"/>');
    spine.unshift('<itemref idref="cover" linear="yes"/>');
    coverItem = 'text/cover.xhtml';
  }
  // resources (only after every reference has been resolved)
  for (const it of res.items) {
    if (it.type === 'text/css') { zip.file(`OEBPS/${it.path}`, it.text); manifest.push(`<item id="r-${it.path.replace(/\W/g, '-')}" href="${it.path}" media-type="text/css"/>`); }
    else { zip.file(`OEBPS/${it.path}`, it.bytes); manifest.push(`<item id="r-${it.path.replace(/\W/g, '-')}" href="${it.path}" media-type="${it.type}"/>`); }
  }
  zip.file('OEBPS/styles/ofa-base.css', SECTION_CSS);
  manifest.push('<item id="ofa-base-css" href="styles/ofa-base.css" media-type="text/css"/>');
  // navigation
  let navItems = toc.filter((t) => t.t || t.children.length);
  if (!navItems.length) navItems = files.map((f, i) => ({ label: f.sec.title || `Part ${i + 1}`, t: { f, el: null }, children: [] }));
  const navOl = (items, ind) => `${ind}<ol>\n${items.map((t) => `${ind}  <li>${t.t ? `<a href="${xmlEsc(hrefOf(t).replace('text/', ''))}">${xmlEsc(t.label)}</a>` : `<span>${xmlEsc(t.label)}</span>`}${t.children.length ? `\n${navOl(t.children, `${ind}    `)}\n${ind}  ` : ''}</li>`).join('\n')}\n${ind}</ol>`;
  // nav <span> entries need a nested list; drop label-only items without children (cannot happen) and keep valid
  zip.file('OEBPS/text/nav.xhtml', `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="${XHTML_NS}" xmlns:epub="${EPUB_NS}" lang="${lang}" xml:lang="${lang}">
<head>
<meta charset="UTF-8"/>
<title>Contents</title>
<link rel="stylesheet" type="text/css" href="../styles/ofa-base.css"/>
</head>
<body>
<nav epub:type="toc" id="toc">
<h1>Contents</h1>
${navOl(navItems, '')}
</nav>
<nav epub:type="landmarks" id="landmarks" hidden="hidden">
<ol>
${coverItem ? '<li><a epub:type="cover" href="cover.xhtml">Cover</a></li>\n' : ''}<li><a epub:type="bodymatter" href="${files[0] ? files[0].name.replace('text/', '') : 'nav.xhtml'}">Start</a></li>
</ol>
</nav>
</body>
</html>
`);
  manifest.unshift('<item id="nav" href="text/nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>');
  let order = 0; let depth = 0; let np = 0;
  const playOrder = new Map(); // NCX: entries pointing at the same place must share a playOrder
  const navPoints = (items, d, ind) => items.map((t) => {
    depth = Math.max(depth, d);
    const href = t.t ? hrefOf(t) : hrefOf(firstTarget(t));
    if (!playOrder.has(href)) playOrder.set(href, ++order);
    return `${ind}<navPoint id="np${++np}" playOrder="${playOrder.get(href)}"><navLabel><text>${xmlEsc(t.label)}</text></navLabel><content src="${xmlEsc(href)}"/>${t.children.length ? `\n${navPoints(t.children, d + 1, `${ind}  `)}\n${ind}` : ''}</navPoint>`;
  }).join('\n');
  const firstTarget = (t) => (t.t ? t : firstTarget(t.children[0]));
  const points = navPoints(navItems, 1, '    ');
  zip.file('OEBPS/toc.ncx', `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="${lang}">
  <head>
    <meta name="dtb:uid" content="${uid}"/>
    <meta name="dtb:depth" content="${depth}"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${xmlEsc(title)}</text></docTitle>
${meta.authors.map((a) => `  <docAuthor><text>${xmlEsc(a.name)}</text></docAuthor>`).join('\n')}
  <navMap>
${points}
  </navMap>
</ncx>
`);
  manifest.push('<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>');
  // package document
  const md = [`<dc:identifier id="bookid">${uid}</dc:identifier>`, `<dc:title id="title">${xmlEsc(title)}</dc:title>`, `<dc:language>${lang}</dc:language>`];
  meta.authors.forEach((a, i) => { md.push(`<dc:creator id="creator${i + 1}">${xmlEsc(a.name)}</dc:creator>`, `<meta refines="#creator${i + 1}" property="role" scheme="marc:relators">aut</meta>`); if (a.sortAs) md.push(`<meta refines="#creator${i + 1}" property="file-as">${xmlEsc(a.sortAs)}</meta>`); });
  (meta.translators || []).forEach((a, i) => md.push(`<dc:contributor id="trl${i + 1}">${xmlEsc(a.name)}</dc:contributor>`, `<meta refines="#trl${i + 1}" property="role" scheme="marc:relators">trl</meta>`));
  if (meta.publisher) md.push(`<dc:publisher>${xmlEsc(meta.publisher)}</dc:publisher>`);
  const date = normDate(meta.published); if (date) md.push(`<dc:date>${date}</dc:date>`);
  if (meta.description) md.push(`<dc:description>${xmlEsc(meta.description)}</dc:description>`);
  for (const s of meta.subjects) md.push(`<dc:subject>${xmlEsc(s)}</dc:subject>`);
  if (meta.rights) md.push(`<dc:rights>${xmlEsc(meta.rights)}</dc:rights>`);
  if (meta.identifier) md.push(`<dc:source>${xmlEsc(meta.identifier)}</dc:source>`);
  md.push(`<meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')}</meta>`);
  if (model.cover) md.push('<meta name="cover" content="cover-image"/>');
  zip.file('META-INF/container.xml', `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`);
  zip.file('OEBPS/content.opf', `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${lang}"${model.dir === 'rtl' ? ' dir="rtl"' : ''}>
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    ${md.join('\n    ')}
  </metadata>
  <manifest>
    ${manifest.join('\n    ')}
  </manifest>
  <spine toc="ncx"${model.dir === 'rtl' ? ' page-progression-direction="rtl"' : ''}>
    ${spine.join('\n    ')}
  </spine>
  <guide>
${coverItem ? `    <reference type="cover" title="Cover" href="${coverItem}"/>\n` : ''}    <reference type="toc" title="Contents" href="text/nav.xhtml"/>
${files[0] ? `    <reference type="text" title="Start" href="${files[0].name}"/>\n` : ''}  </guide>
</package>
`);
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip', compression: 'DEFLATE', compressionOptions: { level: 6 } }, (m) => onProgress?.(0.9 + (m.percent / 1000)));
  return { blob, parts: files.length, images: res.items.filter((i) => /^image\//.test(i.type)).length + (model.cover ? 1 : 0), tocEntries: countToc(navItems) };
}
const countToc = (items) => items.reduce((n, t) => n + 1 + countToc(t.children), 0);

/* ------------------------------------------------------------------ */
/* Single-file HTML, plain text and PDF                                 */
/* ------------------------------------------------------------------ */

const READ_CSS = `:root { color-scheme: light dark; }
body { font: 18px/1.6 Georgia, 'Iowan Old Style', 'Times New Roman', serif; max-width: 42em; margin: 0 auto; padding: 1.5em 1.2em 4em; color: #1d1d1f; background: #fffefa; }
@media (prefers-color-scheme: dark) { body { color: #e6e3dc; background: #161513; } a { color: #8ab4f8; } }
h1, h2, h3, h4 { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; line-height: 1.25; }
img, svg { max-width: 100%; height: auto; }
.book-head { text-align: center; margin-bottom: 2em; }
.book-head img { max-height: 70vh; box-shadow: 0 4px 24px rgba(0,0,0,.25); }
.book-toc { border: 1px solid rgba(127,127,127,.35); border-radius: 10px; padding: .6em 1.2em; margin: 1.5em 0 3em; font-family: system-ui, sans-serif; font-size: .9em; }
.book-toc ol { padding-left: 1.2em; }
section.part { border-top: 1px solid rgba(127,127,127,.25); padding-top: 1.5em; margin-top: 2.5em; }
pre { white-space: pre-wrap; }
table { border-collapse: collapse; } td, th { border: 1px solid rgba(127,127,127,.5); padding: .2em .5em; }
blockquote { margin: 1em 1.5em; }
`;

/** Prefix ids per part so they stay unique in one page; returns a body HTML string with images as data URIs. */
async function partHtml(model, sec, p, links, { images = true } = {}) {
  const body = sec.doc.body.cloneNode(true);
  // map original anchors (by path) to clone: walk both trees in step
  const map = new Map();
  const a = [sec.doc.body, ...sec.doc.body.querySelectorAll('*')]; const b = [body, ...body.querySelectorAll('*')];
  a.forEach((el, i) => map.set(el, b[i]));
  for (const [orig, l] of links) {
    const el = map.get(orig); if (!el) continue;
    if (!l) el.removeAttribute('href');
    else if (l.external) el.setAttribute('href', l.external);
    else el.setAttribute('href', `#${l.anchor}`);
  }
  for (const el of body.querySelectorAll('[id]')) el.id = `p${p}-${el.id}`;
  for (const img of [...body.querySelectorAll('img')]) {
    const src = img.getAttribute('src') || '';
    const d = images && isLocalUrl(src) ? await model.res.dataUrl(src) : null;
    if (d) img.setAttribute('src', d); else img.remove();
  }
  for (const im of [...body.getElementsByTagNameNS(SVG_NS, 'image')]) {
    const src = im.getAttributeNS(XLINK_NS, 'href') || im.getAttribute('href') || '';
    const d = images && isLocalUrl(src) ? await model.res.dataUrl(src) : null;
    if (d) { im.removeAttributeNS(XLINK_NS, 'href'); im.setAttribute('href', d); } else im.remove();
  }
  for (const el of body.querySelectorAll('[data-ofa-remote]')) el.removeAttribute('data-ofa-remote');
  for (const el of body.querySelectorAll('style,link,video,audio,source')) el.remove();
  for (const el of body.querySelectorAll('[style*="url("]')) el.setAttribute('style', el.getAttribute('style').replace(/url\([^)]*\)/gi, 'none'));
  const tmp = document.createElement('div');
  for (const n of [...body.childNodes]) tmp.appendChild(document.importNode(n, true));
  return tmp.innerHTML;
}

/** Work out link targets for one-page outputs: every link and TOC entry gets an anchor id like "p3-ofa-t1". */
function onePageTargets(model) {
  const partNo = new Map(model.sections.map((s, i) => [s.index, i + 1]));
  let auto = 0;
  const anchorOf = (index, el) => { const p = partNo.get(index); if (!p) return null; if (!el) return `part-${p}`; if (!el.id) el.id = `ofa-a${++auto}`; return `p${p}-${el.id}`; };
  const links = new Map();
  for (const [a, l] of model.links) links.set(a, l && !l.external ? (anchorOf(l.index, l.el) ? { anchor: anchorOf(l.index, l.el) } : null) : l);
  const toc = (items) => items.map((t) => ({ label: t.label, anchor: anchorOf(t.index, t.el), children: toc(t.children) }));
  return { links, toc: toc(model.toc), partNo };
}

const tocHtml = (items) => `<ol>${items.map((t) => `<li>${t.anchor ? `<a href="#${esc(t.anchor)}">${esc(t.label)}</a>` : esc(t.label)}${t.children.length ? tocHtml(t.children) : ''}</li>`).join('')}</ol>`;

export async function writeHtml(model, { images = true, onProgress } = {}) {
  const { links, toc } = onePageTargets(model);
  const m = model.meta;
  const parts = [];
  for (const [i, sec] of model.sections.entries()) {
    parts.push(`<section class="part" id="part-${i + 1}">\n${await partHtml(model, sec, i + 1, links, { images })}\n</section>`);
    onProgress?.((i + 1) / model.sections.length);
    if (i % 5 === 4) await yieldUI();
  }
  let cover = '';
  if (images && model.cover) { let s = ''; for (let i = 0; i < model.cover.length; i += 0x8000) s += String.fromCharCode(...model.cover.subarray(i, i + 0x8000)); cover = `<img src="data:${model.coverType};base64,${btoa(s)}" alt="Cover"/>`; }
  const info = [authorLine(m) && `<p class="by">${esc(authorLine(m))}</p>`, m.publisher && `<p><small>${esc(m.publisher)}${normDate(m.published) ? `, ${esc(normDate(m.published).slice(0, 4))}` : ''}</small></p>`].filter(Boolean).join('');
  const lang = normLang(m.language);
  const html = `<!DOCTYPE html>
<html lang="${lang === 'und' ? '' : lang}"${model.dir === 'rtl' ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>${esc(m.title || 'Book')}</title>
${m.authors.length ? `<meta name="author" content="${esc(authorLine(m))}">` : ''}
${m.description ? `<meta name="description" content="${esc(m.description.slice(0, 300))}">` : ''}
<style>${READ_CSS}</style>
</head>
<body>
<header class="book-head">${cover}<h1>${esc(m.title || 'Untitled')}</h1>${info}</header>
${toc.length ? `<nav class="book-toc" aria-label="Contents"><h2>Contents</h2>${tocHtml(toc)}</nav>` : ''}
${parts.join('\n')}
</body>
</html>
`;
  return new Blob([html], { type: 'text/html;charset=utf-8' });
}

const BLOCK_TEXT = /^(p|div|h[1-6]|li|blockquote|pre|tr|section|article|header|footer|aside|figure|figcaption|dt|dd|table|ul|ol|hr|nav|title|br|address|center|poem|stanza|epigraph)$/;
/** Plain text of one body: paragraphs separated by blank lines, list items bulleted, table cells tab-separated. */
export function bodyText(body) {
  let out = '';
  const nl = (n) => { const m = /\n*$/.exec(out)[0].length; if (out && m < n) out += '\n'.repeat(n - m); };
  const walk = (node, pre) => {
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { out += pre ? c.data : c.data.replace(/\s+/g, ' '); continue; }
      if (c.nodeType !== 1) continue;
      const t = c.localName.toLowerCase();
      if (t === 'script' || t === 'style' || t === 'head') continue;
      if (t === 'br') { out += '\n'; continue; }
      if (t === 'img') { const alt = (c.getAttribute('alt') || '').trim(); if (alt) out += `[${alt}]`; continue; }
      if (t === 'hr') { nl(2); out += '* * *'; nl(2); continue; }
      if (t === 'td' || t === 'th') { walk(c, pre); out += '\t'; continue; }
      const block = BLOCK_TEXT.test(t) || /pagebreak/.test(t);
      if (block) nl(t === 'li' || t === 'tr' || t === 'dd' || t === 'dt' ? 1 : 2);
      if (t === 'li') out += c.parentElement && c.parentElement.localName === 'ol' ? `${[...c.parentElement.children].indexOf(c) + 1}. ` : '• ';
      walk(c, pre || t === 'pre');
      if (block) nl(t === 'li' || t === 'tr' || t === 'dd' || t === 'dt' ? 1 : 2);
    }
  };
  walk(body, false);
  return out.split('\n').map((l) => l.replace(/[ \t]+$/g, '').replace(/^ +/, '')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function writeTxt(model, { eol = '\n' } = {}) {
  const m = model.meta;
  const head = [m.title || 'Untitled', authorLine(m) && `by ${authorLine(m)}`].filter(Boolean).join('\n');
  const parts = model.sections.map((s) => bodyText(s.doc.body)).filter(Boolean);
  const text = `${head}\n\n\n${parts.join('\n\n\n')}\n`;
  return new Blob([`﻿${eol === '\n' ? text : text.replace(/\n/g, eol)}`], { type: 'text/plain;charset=utf-8' });
}

/**
 * PDF: each part is laid out with real (selectable) text when the standard PDF fonts cover the book's language,
 * otherwise as page images; parts start on a new page, the cover becomes page 1 and the contents become PDF bookmarks.
 */
export async function writePdf(model, { page = 'a4', fontSizePt = 11, images = true, onProgress, signal } = {}) {
  const { bestPdf, needsRaster } = await import('./_files-pdf.js');
  const { getPdfLib } = await import('../../lib/pdf.js');
  const lib = await getPdfLib();
  const { PDFDocument, PDFName, PDFHexString, PDFNull, PDFNumber } = lib;
  const { links, toc } = onePageTargets(model);
  const m = model.meta;
  const sample = model.sections.slice(0, 40).map((s) => (s.doc.body.textContent || '').slice(0, 20000)).join(' ');
  const raster = needsRaster(esc(sample));
  const out = await PDFDocument.create();
  const sizes = { a4: [595.28, 841.89], letter: [612, 792], a5: [419.53, 595.28] };
  const [pw, ph] = sizes[page] || sizes.a4;
  // cover page
  if (images && model.cover && /jpeg|png/.test(model.coverType)) {
    try {
      const img = model.coverType === 'image/png' ? await out.embedPng(model.cover) : await out.embedJpg(model.cover);
      const pg = out.addPage([pw, ph]); const k = Math.min(pw / img.width, ph / img.height);
      pg.drawImage(img, { x: (pw - img.width * k) / 2, y: (ph - img.height * k) / 2, width: img.width * k, height: img.height * k });
    } catch { /* cover not embeddable */ }
  }
  const partStart = new Map(); const anchorPage = new Map();
  const titleBlock = `<div style="text-align:center;margin:30% 0 2em"><h1>${esc(m.title || 'Untitled')}</h1>${authorLine(m) ? `<p>${esc(authorLine(m))}</p>` : ''}</div>`;
  for (const [i, sec] of model.sections.entries()) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    let html = await partHtml(model, sec, i + 1, links, { images });
    if (i === 0) html = titleBlock + html;
    if (!(sec.doc.body.textContent || '').trim() && !/<img/i.test(html)) continue;
    const r = await bestPdf(html, { title: m.title, page, fontSizePt, marginMm: 18, force: raster });
    const src = await PDFDocument.load(await r.blob.arrayBuffer());
    const copied = await out.copyPages(src, src.getPageIndices());
    partStart.set(i + 1, out.getPageCount());
    for (const p of copied) out.addPage(p);
    onProgress?.((i + 1) / model.sections.length * 0.95);
    await yieldUI();
  }
  if (!out.getPageCount()) throw new Error('The book has no printable content.');
  for (const [p, start] of partStart) anchorPage.set(`part-${p}`, start);
  const pageOf = (anchor) => { if (!anchor) return null; const m2 = /^(?:part-|p)(\d+)/.exec(anchor); if (!m2) return null; return anchorPage.get(`part-${m2[1]}`) ?? null; };
  // bookmarks (outline)
  const pages = out.getPages();
  const ctx = out.context;
  const build = (items, parentRef) => {
    const ok = items.map((t) => ({ t, page: pageOf(t.anchor) ?? (t.children.length ? pageOf(t.children[0].anchor) : null) })).filter((x) => x.page != null);
    const refs = ok.map(() => ctx.nextRef());
    let count = 0;
    ok.forEach(({ t, page: pg }, i) => {
      const d = new Map();
      d.set(PDFName.of('Title'), PDFHexString.fromText(t.label));
      d.set(PDFName.of('Parent'), parentRef);
      d.set(PDFName.of('Dest'), ctx.obj([pages[pg].ref, PDFName.of('XYZ'), PDFNull, PDFNull, PDFNull]));
      if (i > 0) d.set(PDFName.of('Prev'), refs[i - 1]);
      if (i < ok.length - 1) d.set(PDFName.of('Next'), refs[i + 1]);
      const kids = build(t.children, refs[i]);
      if (kids.first) { d.set(PDFName.of('First'), kids.first); d.set(PDFName.of('Last'), kids.last); d.set(PDFName.of('Count'), PDFNumber.of(-kids.count)); }
      const dict = ctx.obj({}); for (const [k, v] of d) dict.set(k, v);
      ctx.assign(refs[i], dict);
      count++;
    });
    return { first: refs[0], last: refs[refs.length - 1], count };
  };
  const rootRef = ctx.nextRef();
  const top = build(toc, rootRef);
  if (top.first) {
    const root = ctx.obj({}); root.set(PDFName.of('Type'), PDFName.of('Outlines')); root.set(PDFName.of('First'), top.first); root.set(PDFName.of('Last'), top.last); root.set(PDFName.of('Count'), PDFNumber.of(top.count));
    ctx.assign(rootRef, root);
    out.catalog.set(PDFName.of('Outlines'), rootRef);
    out.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
  }
  out.setTitle(m.title || 'Untitled', { showInWindowTitleBar: true });
  if (m.authors.length) out.setAuthor(authorLine(m));
  if (m.description) out.setSubject(m.description.slice(0, 500));
  if (m.subjects.length) out.setKeywords(m.subjects);
  if (normLang(m.language) !== 'und') out.setLanguage(normLang(m.language));
  out.setCreator('E-book converter (in-browser)');
  const bytes = await out.save();
  onProgress?.(1);
  return { blob: new Blob([bytes], { type: 'application/pdf' }), pages: out.getPageCount(), raster, bookmarks: top.count ? countBookmarks(toc) : 0 };
}
const countBookmarks = (items) => items.reduce((n, t) => n + 1 + countBookmarks(t.children), 0);

export const fileBase = (file, meta) => baseOf(file.name) || (meta && meta.title) || 'book';
export { extOf };
