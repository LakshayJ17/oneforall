// Comic book engine: open CBZ/CBR/CB7/CBT (any archive libarchive reads), image folders/zips and PDFs as a list of pages,
// ComicInfo.xml metadata, and write CBZ / CB7 / CBT / image ZIP / PDF.
import { natCompare, esc, yieldUI } from './_files-common.js';

const IMG_RE = /\.(jpe?g|png|gif|webp|avif|bmp|jxl|tiff?)$/i;
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', jxl: 'image/jxl', tif: 'image/tiff', tiff: 'image/tiff' };
const extOf = (n) => (n.match(/\.([^.\/]+)$/) || [])[1]?.toLowerCase() || '';
export const sniffImage = (b) => (b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[0] === 0x47 && b[1] === 0x49 ? 'image/gif' : b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 ? 'image/webp' : b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70 ? 'image/avif' : b[0] === 0x42 && b[1] === 0x4d ? 'image/bmp' : '');
const isJunk = (p) => /(^|\/)(__MACOSX\/|\._[^/]*$|\.DS_Store$|Thumbs\.db$|desktop\.ini$)/i.test(p);

/* ---------------- ComicInfo.xml ---------------- */
export const INFO_FIELDS = ['Title', 'Series', 'Number', 'Volume', 'Writer', 'Penciller', 'Publisher', 'Year', 'Month', 'Summary', 'LanguageISO', 'Genre', 'Web'];
export function parseComicInfo(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) return null;
  const root = doc.documentElement; const info = {};
  for (const el of root.children) if (!el.children.length && el.textContent.trim()) info[el.localName] = el.textContent.trim();
  return info;
}
export function writeComicInfo(info, pageCount) {
  const keys = [...INFO_FIELDS.filter((k) => info[k]), ...Object.keys(info).filter((k) => !INFO_FIELDS.includes(k) && k !== 'PageCount' && k !== 'Pages' && info[k] && /^[A-Za-z][\w]*$/.test(k))];
  return `<?xml version="1.0" encoding="utf-8"?>\n<ComicInfo xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n${keys.map((k) => `  <${k}>${esc(String(info[k]))}</${k}>`).join('\n')}${keys.length ? '\n' : ''}  <PageCount>${pageCount}</PageCount>\n</ComicInfo>\n`;
}
export const isRtl = (info) => !!info && /YesAndRightToLeft/i.test(info.Manga || '');

/* ---------------- Open ---------------- */
/**
 * Open a comic. Returns { kind, name, pages:[{ name, type, blob() }], info, note, pdf? }.
 * Pages from archives are naturally sorted by path; non-image files and OS junk are skipped.
 */
export async function openComic(file, { onProgress } = {}) {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46) return openPdfComic(file, { onProgress });
  let entries;
  let kind = (extOf(file.name) || 'archive').toUpperCase();
  if (head[0] === 0x50 && head[1] === 0x4b) {
    // ZIP (also the many ".cbr" files that are really ZIPs): JSZip reads lazily, page by page
    const { default: JSZip } = await import('jszip');
    let zip;
    try { zip = await JSZip.loadAsync(file); } catch (e) { throw new Error(`"${file.name}" could not be opened: the ZIP data is damaged (${e.message}).`); }
    entries = Object.values(zip.files).filter((z) => !z.dir).map((z) => ({ path: z.name, read: async () => new Blob([await z.async('uint8array')]) }));
    if (kind === 'CBR') kind = 'CBR (ZIP inside)';
  } else {
    const { openArchive, extractAll, closeArchive } = await import('./_docs2-archive.js');
    let opened;
    try { opened = await openArchive(file, { onProgress }); } catch (e) { throw new Error(/not an archive|could not be opened/i.test(e.message) ? `"${file.name}" is not a comic archive (CBZ, CBR, CB7, CBT) or PDF that can be read.` : e.message); }
    if (opened.encrypted && opened.noDecrypt) { await closeArchive(opened); throw new Error(opened.note || 'This archive is encrypted.'); }
    const all = await extractAll(opened); await closeArchive(opened);
    entries = all.map((x) => ({ path: x.path, read: async () => x.file }));
    if (/^RAR/i.test(opened.kind)) kind = kind === 'CBR' ? 'CBR' : 'RAR'; else if (/7z/i.test(opened.kind)) kind = kind === 'CB7' ? 'CB7' : '7Z';
  }
  entries = entries.filter((e) => !isJunk(e.path));
  let info = null;
  const ci = entries.find((e) => /(^|\/)ComicInfo\.xml$/i.test(e.path));
  if (ci) { try { info = parseComicInfo(await (await ci.read()).text()); } catch { /* ignore broken metadata */ } }
  const imgs = entries.filter((e) => IMG_RE.test(e.path)).sort((a, b) => natCompare(a.path, b.path));
  if (!imgs.length) throw new Error(`No pages were found in "${file.name}": it contains no images.`);
  const pages = imgs.map((e) => {
    let cached;
    return { name: e.path.split('/').pop(), path: e.path, type: MIME[extOf(e.path)] || 'application/octet-stream',
      async blob() { if (!cached) { const b = await e.read(); const sn = sniffImage(new Uint8Array(await b.slice(0, 16).arrayBuffer())); cached = new Blob([b], { type: sn || this.type }); this.type = cached.type; } return cached; } };
  });
  const skipped = entries.length - imgs.length - (ci ? 1 : 0);
  return { kind, name: file.name, pages, info, note: skipped > 0 ? `${skipped} other file${skipped === 1 ? '' : 's'} in the archive ${skipped === 1 ? 'was' : 'were'} skipped.` : '' };
}

/** Pages of a PDF: a page that is a single full-page JPEG is taken out unchanged; other pages are rendered. */
async function openPdfComic(file, { onProgress } = {}) {
  const { openPdfjs, renderPage, getPdfLib } = await import('../../lib/pdf.js');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await openPdfjs(bytes);
  let direct = [];
  try { direct = await directJpegs(bytes, await getPdfLib()); } catch { direct = []; }
  const meta = await doc.getMetadata().catch(() => null);
  const info = {};
  if (meta && meta.info) { if (meta.info.Title) info.Title = meta.info.Title; if (meta.info.Author) info.Writer = meta.info.Author; if (meta.info.Subject) info.Summary = meta.info.Subject; }
  const n = doc.numPages; const width = String(n).length;
  const pages = [];
  let directCount = 0;
  for (let i = 0; i < n; i++) {
    const jpg = direct[i];
    if (jpg) directCount++;
    let cached; let dpi = 0;
    pages.push({ name: `page-${String(i + 1).padStart(Math.max(3, width), '0')}.${jpg ? 'jpg' : 'png'}`, path: `page-${i + 1}`, type: jpg ? 'image/jpeg' : 'image/png', direct: !!jpg,
      async blob({ renderDpi = 200, format } = {}) {
        if (jpg) return new Blob([jpg], { type: 'image/jpeg' });
        if (cached && dpi === renderDpi) return cached;
        const page = await doc.getPage(i + 1);
        const canvas = await renderPage(page, renderDpi / 72, { maxPixels: 36_000_000 });
        page.cleanup();
        const type = format === 'jpeg' ? 'image/jpeg' : 'image/png';
        cached = await new Promise((r) => canvas.toBlob(r, type, 0.92)); dpi = renderDpi; canvas.width = canvas.height = 0;
        return cached;
      } });
    if (onProgress && i % 20 === 0) onProgress(i / n);
  }
  return { kind: 'PDF', name: file.name, pages, info: Object.keys(info).length ? info : null, pdfDoc: doc, note: directCount === n ? 'Every page is a scanned image, so pages are taken out of the PDF unchanged (no quality loss).' : directCount ? `${directCount} of ${n} pages are taken out unchanged; the others are rendered.` : 'Pages are rendered from the PDF.' };
}

/** For each page index, the raw JPEG bytes when the page is just one full-page DCT image, else null. */
async function directJpegs(bytes, lib) {
  const { PDFDocument, PDFName, PDFDict, PDFRawStream, PDFArray, decodePDFRawStream } = lib;
  const pdf = await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false });
  return pdf.getPages().map((page) => {
    try {
      const res = page.node.Resources(); if (!res) return null;
      const xo = res.lookup(PDFName.of('XObject')); if (!(xo instanceof PDFDict)) return null;
      const keys = xo.keys(); if (keys.length !== 1) return null;
      const img = xo.lookup(keys[0]); if (!(img instanceof PDFRawStream)) return null;
      const d = img.dict;
      if (d.get(PDFName.of('Subtype'))?.toString() !== '/Image' || d.get(PDFName.of('SMask')) || d.get(PDFName.of('Mask')) || d.get(PDFName.of('Decode'))) return null;
      let filter = d.lookup(PDFName.of('Filter'));
      if (filter instanceof PDFArray) { if (filter.size() !== 1) return null; filter = filter.lookup(0); }
      if (!filter || filter.toString() !== '/DCTDecode') return null;
      const cs = d.lookup(PDFName.of('ColorSpace')); const csName = cs ? cs.toString() : '';
      if (/CMYK|Indexed|Lab|Separation|DeviceN/i.test(csName)) return null;
      // the page must show the image over the whole page and draw no text
      const w = d.lookup(PDFName.of('Width')).asNumber(); const h = d.lookup(PDFName.of('Height')).asNumber();
      const { width: pw, height: ph } = page.getSize(); const rot = page.getRotation().angle % 180;
      const ratio = rot ? ph / pw : pw / ph;
      if (Math.abs(ratio - w / h) / (w / h) > 0.03) return null;
      const contents = page.node.Contents();
      const streams = contents instanceof PDFArray ? contents.asArray().map((r) => page.doc.context.lookup(r)) : [contents];
      let ops = '';
      for (const s of streams) { if (!s) continue; ops += new TextDecoder('latin1').decode(s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : s.getContents()); }
      if (/\bT[jJ*]\b|\bTd\b|\bBT\b/.test(ops) || (ops.match(/\bDo\b/g) || []).length !== 1 || rot) return null;
      const raw = img.getContents();
      return raw[0] === 0xff && raw[1] === 0xd8 ? raw : null;
    } catch { return null; }
  });
}

/* ---------------- Page processing ---------------- */
/** Re-encode a page when asked (format jpeg/webp, maxHeight); otherwise return the original bytes. */
export async function processPage(blob, { recompress = 'none', quality = 0.85, maxHeight = 0 } = {}) {
  const t = blob.type;
  const needs = recompress !== 'none' || maxHeight > 0 || !/^image\/(jpeg|png|gif|webp)$/.test(t);
  if (!needs) return blob;
  let bmp;
  try { bmp = await createImageBitmap(blob); } catch { throw new Error(`A page (${t || 'unknown type'}) could not be decoded by this browser.`); }
  let { width: w, height: h } = bmp;
  if (maxHeight > 0 && h > maxHeight) { w = Math.round((w * maxHeight) / h); h = maxHeight; }
  if (recompress === 'none' && w === bmp.width && h === bmp.height && /^image\/(avif|bmp|tiff|jxl)$/.test(t)) recompress = 'png';
  const canvas = new OffscreenCanvas(w, h); const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bmp, 0, 0, w, h); bmp.close();
  const type = recompress === 'webp' ? 'image/webp' : recompress === 'png' ? 'image/png' : recompress === 'jpeg' ? 'image/jpeg' : t === 'image/png' ? 'image/png' : 'image/jpeg';
  return canvas.convertToBlob({ type, quality });
}
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/bmp': 'bmp' };

/** Collect processed pages as [{ name, blob }] with zero-padded names that keep the reading order. */
export async function collectPages(comic, opts = {}, { onProgress, signal } = {}) {
  const n = comic.pages.length; const width = Math.max(3, String(n).length); const out = [];
  for (const [i, p] of comic.pages.entries()) {
    if (signal && signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    const src = await p.blob({ renderDpi: opts.renderDpi || 200, format: opts.recompress === 'jpeg' ? 'jpeg' : undefined });
    const blob = await processPage(src, opts);
    out.push({ name: `${String(i + 1).padStart(width, '0')}.${EXT[blob.type] || extOf(p.name) || 'img'}`, blob, orig: p.name });
    if (onProgress) onProgress((i + 1) / n);
    if (i % 4 === 3) await yieldUI();
  }
  return out;
}

/* ---------------- Writers ---------------- */
export async function writeCbz(pages, info, { folder = '' } = {}) {
  const { default: JSZip } = await import('jszip');
  const z = new JSZip(); const d = new Date();
  for (const p of pages) z.file(`${folder}${p.name}`, p.blob, { compression: 'STORE', date: d });
  if (info) z.file('ComicInfo.xml', writeComicInfo(info, pages.length), { compression: 'DEFLATE', date: d });
  return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.comicbook+zip' });
}
export async function writeCbt(pages, info) {
  const { buildTar } = await import('./_docs2-archive.js');
  const now = Date.now();
  const entries = pages.map((p) => ({ path: p.name, file: p.blob, mtime: now }));
  if (info) entries.push({ path: 'ComicInfo.xml', file: new Blob([writeComicInfo(info, pages.length)]), mtime: now });
  return new Blob([buildTar(entries)], { type: 'application/x-cbt' });
}
/* 7z writer: one solid folder with the "Copy" method (pages are already compressed images). Format per 7zFormat.txt. */
let CRC_T;
function crc32(u8, c = 0xffffffff) {
  if (!CRC_T) { CRC_T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let x = n; for (let k = 0; k < 8; k++) x = x & 1 ? 0xedb88320 ^ (x >>> 1) : x >>> 1; CRC_T[n] = x >>> 0; } }
  for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  return c;
}
const crcDone = (c) => (c ^ 0xffffffff) >>> 0;
class Bytes {
  constructor() { this.a = []; }
  byte(b) { this.a.push(b & 0xff); }
  num(v) { // 7z variable-length NUMBER
    let first = 0; let mask = 0x80; let i;
    for (i = 0; i < 8; i++) { if (v < 2 ** (7 * (i + 1))) { first |= Math.floor(v / 2 ** (8 * i)) & 0xff; break; } first |= mask; mask >>= 1; }
    this.byte(first); let rest = v;
    for (let k = 0; k < i; k++) { this.byte(rest % 256); rest = Math.floor(rest / 256); }
  }
  u32(v) { for (let k = 0; k < 4; k++) this.byte(Math.floor(v / 2 ** (8 * k))); }
  u64(v) { for (let k = 0; k < 8; k++) this.byte(Math.floor(v / 2 ** (8 * k)) % 256); }
  bytes(u8) { for (const b of u8) this.a.push(b); }
  out() { return new Uint8Array(this.a); }
}
export async function write7z(files) { // files: [{ name, blob, mtime? }]
  const list = files.filter((f) => f.blob.size > 0);
  const sizes = []; const crcs = []; let total = 0;
  for (const f of list) { const u8 = new Uint8Array(await f.blob.arrayBuffer()); sizes.push(u8.length); crcs.push(crcDone(crc32(u8))); total += u8.length; }
  const H = new Bytes();
  H.byte(0x01); // kHeader
  H.byte(0x04); // kMainStreamsInfo
  H.byte(0x06); H.num(0); H.num(1); H.byte(0x09); H.num(total); H.byte(0x00); // kPackInfo
  H.byte(0x07); H.byte(0x0b); H.num(1); H.byte(0); // kUnPackInfo, kFolder, 1 folder, not external
  H.num(1); H.byte(0x01); H.byte(0x00); // 1 coder, id size 1, Copy
  H.byte(0x0c); H.num(total); H.byte(0x00); // kCodersUnPackSize, kEnd
  H.byte(0x08); H.byte(0x0d); H.num(list.length); // kSubStreamsInfo, kNumUnPackStream
  if (list.length > 1) { H.byte(0x09); for (const s of sizes.slice(0, -1)) H.num(s); }
  H.byte(0x0a); H.byte(1); for (const c of crcs) H.u32(c); H.byte(0x00); // kCRC (all defined), kEnd
  H.byte(0x00); // end of MainStreamsInfo
  H.byte(0x05); H.num(list.length); // kFilesInfo
  const names = new Bytes(); names.byte(0);
  for (const f of list) { for (const ch of f.name) { const c = ch.codePointAt(0); if (c > 0xffff) { const v = c - 0x10000; const hi = 0xd800 + (v >> 10); const lo = 0xdc00 + (v & 0x3ff); names.byte(hi); names.byte(hi >> 8); names.byte(lo); names.byte(lo >> 8); } else { names.byte(c); names.byte(c >> 8); } } names.byte(0); names.byte(0); }
  const nb = names.out(); H.byte(0x11); H.num(nb.length); H.bytes(nb);
  const times = new Bytes(); times.byte(1); times.byte(0);
  for (const f of list) times.u64(((f.mtime || Date.now()) + 11644473600000) * 10000);
  const tb = times.out(); H.byte(0x14); H.num(tb.length); H.bytes(tb);
  H.byte(0x00); H.byte(0x00); // end FilesInfo, end Header
  const header = H.out();
  const start = new Bytes(); start.u64(total); start.u64(header.length); start.u32(crcDone(crc32(header)));
  const st = start.out();
  const sig = new Bytes(); sig.bytes([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c, 0x00, 0x04]); sig.u32(crcDone(crc32(st))); sig.bytes(st);
  return new Blob([sig.out(), ...list.map((f) => f.blob), header], { type: 'application/x-7z-compressed' });
}
export async function writeCb7(pages, info) {
  const files = pages.map((p) => ({ name: p.name, blob: p.blob }));
  if (info) files.push({ name: 'ComicInfo.xml', blob: new Blob([writeComicInfo(info, pages.length)]) });
  const b = await write7z(files);
  return new Blob([b], { type: 'application/x-cb7-compressed' });
}
/** PDF with one page per image. JPEG and PNG pages are embedded as they are (no quality loss). */
export async function writePdf(pages, info, { pageSize = 'image', dpi = 150, onProgress } = {}) {
  const { getPdfLib } = await import('../../lib/pdf.js');
  const { PDFDocument } = await getPdfLib();
  const pdf = await PDFDocument.create();
  const SIZES = { a4: [595.28, 841.89], letter: [612, 792] };
  for (const [i, p] of pages.entries()) {
    const bytes = new Uint8Array(await p.blob.arrayBuffer());
    let img;
    if (p.blob.type === 'image/jpeg') img = await pdf.embedJpg(bytes);
    else if (p.blob.type === 'image/png') img = await pdf.embedPng(bytes);
    else { const conv = await processPage(p.blob, { recompress: 'jpeg', quality: 0.92 }); img = await pdf.embedJpg(new Uint8Array(await conv.arrayBuffer())); }
    let pw; let ph;
    if (pageSize === 'image') { pw = (img.width * 72) / dpi; ph = (img.height * 72) / dpi; } else { [pw, ph] = SIZES[pageSize]; if (img.width > img.height) [pw, ph] = [ph, pw]; }
    const page = pdf.addPage([pw, ph]);
    const s = Math.min(pw / img.width, ph / img.height); const w = img.width * s; const h = img.height * s;
    page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    if (onProgress) onProgress((i + 1) / pages.length);
    if (i % 4 === 3) await yieldUI();
  }
  if (info) {
    const title = [info.Series, info.Number ? `#${info.Number}` : '', info.Title].filter(Boolean).join(' ');
    if (title) pdf.setTitle(title); if (info.Writer) pdf.setAuthor(info.Writer); if (info.Summary) pdf.setSubject(info.Summary.slice(0, 500));
    if (info.Genre) pdf.setKeywords(info.Genre.split(/\s*,\s*/));
  }
  pdf.setCreator('OneForAll comic converter'); pdf.setProducer('OneForAll');
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}
