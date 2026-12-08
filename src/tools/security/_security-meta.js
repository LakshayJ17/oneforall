// Document metadata inspection + removal for OOXML (DOCX / XLSX / PPTX) and PDF. Pure functions (JSZip, pdf-lib).
import JSZip from 'jszip';

const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
const strip = (s) => unesc(s.replace(/<[^>]+>/g, '')).trim();

const CORE_LABEL = { 'dc:creator': 'Author', 'cp:lastModifiedBy': 'Last modified by', 'dc:title': 'Title', 'dc:subject': 'Subject', 'dc:description': 'Comments / description', 'cp:keywords': 'Keywords', 'cp:category': 'Category',
  'cp:contentStatus': 'Status', 'cp:revision': 'Revision number', 'dcterms:created': 'Created', 'dcterms:modified': 'Last modified', 'cp:lastPrinted': 'Last printed', 'dc:language': 'Language', 'dc:identifier': 'Identifier', 'cp:version': 'Version' };
const APP_REMOVE = { Company: 'Company', Manager: 'Manager', Template: 'Template', TotalTime: 'Editing time (minutes)', HyperlinkBase: 'Hyperlink base', Application: 'Application', AppVersion: 'Application version' };

export function kindOf(name) {
  const e = name.toLowerCase().split('.').pop();
  if (['docx', 'docm', 'dotx'].includes(e)) return 'word';
  if (['xlsx', 'xlsm', 'xltx'].includes(e)) return 'excel';
  if (['pptx', 'pptm', 'ppsx', 'potx'].includes(e)) return 'ppt';
  if (e === 'pdf') return 'pdf';
  return null;
}

/* ------------------------------ embedded images ------------------------------ */

/**
 * Remove EXIF/XMP/IPTC/comment segments from a JPEG. If the EXIF block carries a rotation, a minimal EXIF block
 * holding only that orientation is written back so the picture does not turn sideways. Returns null if nothing changed.
 */
export function cleanJpeg(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const keep = [b.subarray(0, 2)];
  let o = 2; let removed = 0; let orientation = 1;
  while (o + 4 <= b.length) {
    if (b[o] !== 0xff) return null;
    const m = b[o + 1];
    if (m === 0xda) break; // start of scan: rest is image data
    const len = (b[o + 2] << 8) | b[o + 3];
    if (len < 2 || o + 2 + len > b.length) return null;
    const seg = b.subarray(o, o + 2 + len);
    const id = String.fromCharCode(...seg.subarray(4, 10));
    if (m === 0xe1 && id.startsWith('Exif')) orientation = exifOrientation(seg.subarray(10)) || 1;
    if (m === 0xe1 || m === 0xed || m === 0xfe || (m === 0xe2 && !id.startsWith('ICC_PR') && !id.startsWith('MPF'))) removed += seg.length;
    else keep.push(seg);
    o += 2 + len;
  }
  if (!removed) return null;
  if (orientation > 1 && orientation <= 8) {
    // APP1 "Exif\0\0" + little-endian TIFF with a single IFD entry: Orientation (0x0112, SHORT).
    const e = new Uint8Array([0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00,
      0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, orientation, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    if (removed === e.length) return null; // already minimal
    keep.splice(1, 0, e);
  }
  keep.push(b.subarray(o));
  const out = new Uint8Array(keep.reduce((s, a) => s + a.length, 0));
  let p = 0; for (const k of keep) { out.set(k, p); p += k.length; }
  return out;
}
function exifOrientation(t) {
  try {
    const le = t[0] === 0x49; const dv = new DataView(t.buffer, t.byteOffset, t.byteLength);
    const ifd = dv.getUint32(4, le); const n = dv.getUint16(ifd, le);
    for (let i = 0; i < n; i++) { const e = ifd + 2 + i * 12; if (dv.getUint16(e, le) === 0x0112) return dv.getUint16(e + 8, le); }
  } catch { /* malformed */ }
  return 1;
}
/** Remove text / EXIF / time chunks from a PNG. Returns null if nothing to remove. */
export function cleanPng(b) {
  if (b[0] !== 0x89 || b[1] !== 0x50) return null;
  const keep = [b.subarray(0, 8)]; let o = 8; let removed = 0;
  while (o + 12 <= b.length) {
    const len = ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
    const type = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
    const end = o + 12 + len;
    if (end > b.length) return null;
    if (['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME'].includes(type)) removed += 12 + len; else keep.push(b.subarray(o, end));
    o = end;
  }
  if (!removed) return null;
  const out = new Uint8Array(keep.reduce((s, a) => s + a.length, 0));
  let p = 0; for (const k of keep) { out.set(k, p); p += k.length; }
  return out;
}

/* ------------------------------ OOXML ------------------------------ */

const AUTHOR_ATTR = /\b(w:author|w:initials|w:userId|w15:author|w15:userId|w15:providerId)="[^"]*"/g;

/**
 * Inspect and clean an OOXML file.
 * opts: { comments: true (Word: delete comments), dates: true, images: true }
 * Returns { bytes, found: [{ label, value, removed }], notes: [] }
 */
export async function cleanOoxml(data, kind, opts = {}) {
  const o = { comments: true, dates: true, images: true, ...opts };
  let zip;
  try { zip = await JSZip.loadAsync(data); } catch { throw new Error('This file is not a valid Office document (it may be an old .doc/.xls/.ppt file, or password-protected).'); }
  if (!zip.file('[Content_Types].xml')) throw new Error('This file is not a valid Office document.');
  const found = []; const notes = [];
  const add = (label, value, removed = true) => { if (value != null && String(value).trim() !== '') found.push({ label, value: String(value).trim().slice(0, 300), removed }); };
  const read = async (p) => (zip.file(p) ? zip.file(p).async('string') : null);
  const dropPart = async (path) => {
    zip.remove(path);
    const ct = await read('[Content_Types].xml');
    if (ct) zip.file('[Content_Types].xml', ct.replace(new RegExp(`<Override[^>]*PartName="/${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*/>`, 'g'), ''));
  };
  const dropRel = async (relsPath, test) => {
    const r = await read(relsPath);
    if (r) zip.file(relsPath, r.replace(/<Relationship\b[^>]*\/>/g, (m) => (test(m) ? '' : m)));
  };

  // --- docProps/core.xml
  const core = await read('docProps/core.xml');
  if (core != null) {
    let out = core;
    for (const [tag, label] of Object.entries(CORE_LABEL)) {
      const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>|<${tag}\\b[^>]*/>`, 'g');
      const isDate = tag.startsWith('dcterms:') || tag === 'cp:lastPrinted';
      out = out.replace(re, (m, v) => { const keep = isDate && !o.dates; add(label, strip(v || ''), !keep); return keep ? m : ''; });
    }
    zip.file('docProps/core.xml', out);
  }
  // --- docProps/app.xml
  const app = await read('docProps/app.xml');
  if (app != null) {
    let out = app;
    for (const [tag, label] of Object.entries(APP_REMOVE)) out = out.replace(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>|<${tag}/>`, 'g'), (m, v) => { add(label, strip(v || '')); return ''; });
    zip.file('docProps/app.xml', out);
  }
  // --- docProps/custom.xml
  const custom = await read('docProps/custom.xml');
  if (custom != null) {
    for (const m of custom.matchAll(/<property\b[^>]*\bname="([^"]*)"[^>]*>([\s\S]*?)<\/property>/g)) add(`Custom property "${unesc(m[1])}"`, strip(m[2]));
    await dropPart('docProps/custom.xml');
    await dropRel('_rels/.rels', (r) => /custom-properties/.test(r));
  }
  // --- thumbnail
  for (const p of Object.keys(zip.files).filter((f) => /^docProps\/thumbnail\./i.test(f))) {
    add('Preview thumbnail', p.split('/').pop());
    zip.remove(p);
    await dropRel('_rels/.rels', (r) => /metadata\/thumbnail/.test(r));
  }

  const xmlParts = (prefix) => Object.keys(zip.files).filter((f) => f.startsWith(prefix) && f.endsWith('.xml') && !zip.files[f].dir);

  if (kind === 'word') {
    const authors = new Set(); let rsids = 0; let comments = 0; let tracked = 0;
    const commentParts = ['word/comments.xml', 'word/commentsExtended.xml', 'word/commentsIds.xml', 'word/commentsExtensible.xml', 'word/people.xml'];
    const cx = await read('word/comments.xml');
    if (cx) comments = (cx.match(/<w:comment\b/g) || []).length;
    const people = await read('word/people.xml');
    if (people) for (const m of people.matchAll(/w15:author="([^"]*)"/g)) authors.add(unesc(m[1]));
    for (const p of xmlParts('word/')) {
      if (commentParts.includes(p) && (o.comments || p === 'word/people.xml')) continue;
      let x = await read(p); const before = x;
      for (const m of x.matchAll(/\bw:author="([^"]*)"/g)) authors.add(unesc(m[1]));
      tracked += (x.match(/<w:(ins|del|moveFrom|moveTo|rPrChange|pPrChange)\b[^>]*w:author=/g) || []).length;
      x = x.replace(AUTHOR_ATTR, (m, name) => (name === 'w:initials' ? 'w:initials="A"' : `${name}="Author"`));
      if (o.dates) x = x.replace(/(<w:(?:ins|del|moveFrom|moveTo|rPrChange|pPrChange|sectPrChange|tblPrChange|comment|cellIns|cellDel|numberingChange)\b[^>]*?)\s+w:date="[^"]*"/g, '$1');
      x = x.replace(/\s+w:rsid(?:R|RPr|RDefault|P|Del|Sect|Tr)?="[^"]*"/g, () => { rsids++; return ''; });
      x = x.replace(/<w:rsids>[\s\S]*?<\/w:rsids>/g, () => { rsids++; return ''; });
      if (o.comments) x = x.replace(/<w:commentRangeStart\b[^>]*\/>|<w:commentRangeEnd\b[^>]*\/>/g, '').replace(/<w:r\b[^>]*>(?:<w:rPr>(?:(?!<\/w:rPr>)[\s\S])*<\/w:rPr>)?<w:commentReference\b[^>]*\/><\/w:r>/g, '').replace(/<w:commentReference\b[^>]*\/>/g, '');
      if (x !== before) zip.file(p, x);
    }
    for (const p of commentParts) {
      if (!zip.file(p)) continue;
      if (o.comments || p === 'word/people.xml') {
        await dropPart(p);
        await dropRel('word/_rels/document.xml.rels', (r) => new RegExp(`Target="${p.replace('word/', '')}"`).test(r));
      }
    }
    if (comments) add('Comments', `${comments} comment${comments > 1 ? 's' : ''}`, o.comments);
    if (comments && !o.comments) notes.push('Comments were kept, with their author names replaced by "Author".');
    if (authors.size) add('Author names on comments and tracked changes', [...authors].join(', '));
    if (tracked) { add('Tracked changes', `${tracked} change${tracked > 1 ? 's' : ''} (kept, author names and dates removed)`, false); notes.push('Tracked changes are still in the document, without names. To remove the changes themselves, accept or reject them in Word first.'); }
    if (rsids) add('Editing-session IDs (rsid)', `${rsids} markers`);
  } else if (kind === 'excel') {
    const authors = new Set();
    for (const p of xmlParts('xl/')) {
      let x = await read(p); const before = x;
      if (/^xl\/comments\d*\.xml$/.test(p)) x = x.replace(/<author>([\s\S]*?)<\/author>/g, (m, v) => { if (strip(v)) authors.add(strip(v)); return '<author>Author</author>'; });
      if (/^xl\/persons\//.test(p)) x = x.replace(/\b(displayName|userId|providerId)="([^"]*)"/g, (m, k, v) => { if (k === 'displayName') authors.add(unesc(v)); return `${k}="${k === 'providerId' ? 'None' : 'Author'}"`; });
      if (p === 'xl/workbook.xml') {
        x = x.replace(/<mc:AlternateContent\b(?:(?!<\/mc:AlternateContent>)[\s\S])*?<x15ac:absPath\b[^>]*\burl="([^"]*)"[\s\S]*?<\/mc:AlternateContent>/g, (m, url) => { add('Folder the file was saved in', unesc(url)); return ''; });
        x = x.replace(/<fileSharing\b[^>]*\buserName="([^"]*)"[^>]*\/>/g, (m, u) => { add('File sharing user', unesc(u)); return ''; });
      }
      if (x !== before) zip.file(p, x);
    }
    if (authors.size) add('Comment author names', [...authors].join(', '));
  } else if (kind === 'ppt') {
    const authors = new Set();
    for (const p of ['ppt/commentAuthors.xml', 'ppt/authors.xml']) {
      let x = await read(p); if (!x) continue;
      x = x.replace(/\b(name|initials|userId|providerId)="([^"]*)"/g, (m, k, v) => { if (k === 'name') authors.add(unesc(v)); return `${k}="${k === 'initials' ? 'A' : k === 'providerId' ? 'None' : 'Author'}"`; });
      zip.file(p, x);
    }
    if (authors.size) add('Comment author names', [...authors].join(', '));
  }

  // --- embedded images
  if (o.images) {
    let cleaned = 0;
    for (const p of Object.keys(zip.files).filter((f) => /^(word|xl|ppt)\/media\/[^/]+\.(jpe?g|png)$/i.test(f))) {
      const b = await zip.file(p).async('uint8array');
      const c = /\.jpe?g$/i.test(p) ? cleanJpeg(b) : cleanPng(b);
      if (c) { zip.file(p, c); cleaned++; }
    }
    if (cleaned) add('Camera / editing data inside pictures (EXIF, GPS, comments)', `${cleaned} picture${cleaned > 1 ? 's' : ''}`);
  }

  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 }, mimeType: undefined });
  return { bytes, found, notes };
}

/* ------------------------------ PDF ------------------------------ */

const PDF_LABEL = { Title: 'Title', Author: 'Author', Subject: 'Subject', Keywords: 'Keywords', Creator: 'Created with', Producer: 'PDF producer', CreationDate: 'Created', ModDate: 'Last modified', Trapped: 'Trapped' };

export async function cleanPdf(data, PDFLib) {
  const { PDFDocument, PDFName, PDFDict, PDFStream, PDFRef, PDFString, PDFHexString } = PDFLib;
  let doc;
  try { doc = await PDFDocument.load(data, { updateMetadata: false }); } catch (e) {
    if (/encrypt/i.test(e.message || '')) throw new Error('This PDF is password-protected. Unlock it first with the Unlock PDF tool.');
    throw new Error('This file does not look like a valid PDF.');
  }
  const found = []; const notes = [];
  const ctx = doc.context;
  const infoRef = ctx.trailerInfo.Info;
  const info = infoRef ? ctx.lookup(infoRef) : null;
  if (info instanceof PDFDict) {
    for (const [k, v] of info.entries()) {
      const key = k.decodeText ? k.decodeText() : String(k).slice(1);
      let val = v instanceof PDFString || v instanceof PDFHexString ? v.decodeText() : String(v);
      if (/Date$/.test(key)) { const m = val.match(/D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?/); if (m) val = `${m[1]}-${m[2] || '01'}-${m[3] || '01'}${m[4] ? ` ${m[4]}:${m[5] || '00'}` : ''}`; }
      found.push({ label: PDF_LABEL[key] || `Custom field "${key}"`, value: val.slice(0, 300), removed: true });
    }
    for (const k of [...info.keys()]) info.delete(k);
  }
  // XMP metadata streams (document-level and on pages / images), and editor-private data.
  let xmp = 0; let piece = 0;
  const META = PDFName.of('Metadata'); const PIECE = PDFName.of('PieceInfo'); const LASTMOD = PDFName.of('LastModified');
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    const dict = obj instanceof PDFDict ? obj : obj instanceof PDFStream ? obj.dict : null;
    if (!dict) continue;
    if (dict.get(PDFName.of('Type')) === META && dict.get(PDFName.of('Subtype')) === PDFName.of('XML')) { ctx.delete(ref); xmp++; continue; }
    const m = dict.get(META);
    if (m) { if (m instanceof PDFRef) { if (ctx.lookup(m)) { ctx.delete(m); xmp++; } } dict.delete(META); }
    if (dict.has(PIECE)) { dict.delete(PIECE); dict.delete(LASTMOD); piece++; }
  }
  if (xmp) found.push({ label: 'XMP metadata packet', value: `${xmp} block${xmp > 1 ? 's' : ''} (title, author, software, dates, document IDs)`, removed: true });
  if (piece) found.push({ label: 'Editing-application private data', value: `${piece} block${piece > 1 ? 's' : ''}`, removed: true });
  delete ctx.trailerInfo.ID;
  const bytes = await doc.save({ useObjectStreams: true, updateFieldAppearances: false });
  notes.push('Text, annotations and form data inside the pages are not changed. Use Redact PDF to remove visible content.');
  return { bytes, found, notes };
}
