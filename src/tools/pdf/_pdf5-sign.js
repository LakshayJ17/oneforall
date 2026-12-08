// PDF digital signatures: sign via incremental update (existing signatures stay valid) and find/verify signatures.
import { getPdfLib, loadPdfLib } from '../../lib/pdf.js';
import { appendUpdate, latin1 } from './_pdf5-incremental.js';
import { buildCms, verifyCms } from './_pdf5-crypto.js';
import { visibleFrame } from './_pdf3-common.js';
import { canEncode } from './_pdf1-place.js';

const PLACEHOLDER = 9999999999;
const enc = new TextEncoder();

function pdfDate(d) {
  const p = (n) => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${sign}${p(Math.floor(a / 60))}'${p(a % 60)}'`;
}

/** Human date like "2026-12-08 14:03:22 +05:30". */
export function displayDate(d) {
  const p = (n) => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const a = Math.abs(off);
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())} ${off >= 0 ? '+' : '-'}${p(Math.floor(a / 60))}:${p(a % 60)}`;
}

function textValue(lib, s) {
  const { PDFHexString, PDFString } = lib;
  return /^[\x20-\x7e]*$/.test(s) ? PDFString.of(s.replace(/([()\\])/g, '\\$1')) : PDFHexString.fromText(s);
}

/** Collect existing signature-field names so the new field gets a unique one. */
function existingFieldNames(lib, ctx, acro) {
  const { PDFName, PDFArray, PDFDict, PDFString, PDFHexString } = lib;
  const names = new Set();
  const walk = (arr, depth) => {
    if (!(arr instanceof PDFArray) || depth > 20) return;
    for (let i = 0; i < arr.size(); i++) {
      const d = ctx.lookup(arr.get(i));
      if (!(d instanceof PDFDict)) continue;
      const t = d.get(PDFName.of('T'));
      if (t instanceof PDFString || t instanceof PDFHexString) names.add(t.decodeText());
      walk(ctx.lookup(d.get(PDFName.of('Kids'))), depth + 1);
    }
  };
  if (acro) walk(ctx.lookup(acro.get(PDFName.of('Fields'))), 0);
  return names;
}

/** Build the visible appearance stream operators; returns { ops, resources } in a W×H box. */
async function appearance(lib, doc, { W, H, lines, imageBytes, imageType, border }) {
  const {
    StandardFonts, PDFName, pushGraphicsState, popGraphicsState, rectangle, stroke, setStrokingRgbColor, setLineWidth,
    beginText, endText, setFontAndSize, moveText, showText, setFillingRgbColor, concatTransformationMatrix, drawObject,
  } = lib;
  const ops = [];
  const res = { Font: {}, XObject: {} };
  const pad = Math.min(W, H) * 0.06;
  let textX = pad;
  let textW = W - 2 * pad;
  if (border) ops.push(pushGraphicsState(), setStrokingRgbColor(0.25, 0.32, 0.6), setLineWidth(1), rectangle(0.5, 0.5, W - 1, H - 1), stroke(), popGraphicsState());

  if (imageBytes) {
    const img = imageType === 'jpg' ? await doc.embedJpg(imageBytes) : await doc.embedPng(imageBytes);
    const boxW = lines.length ? W * 0.42 : W - 2 * pad;
    const boxH = H - 2 * pad;
    const s = Math.min(boxW / img.width, boxH / img.height);
    const iw = img.width * s;
    const ih = img.height * s;
    res.XObject.Im1 = img.ref;
    ops.push(pushGraphicsState(), concatTransformationMatrix(iw, 0, 0, ih, pad + (boxW - iw) / 2, pad + (boxH - ih) / 2), drawObject('Im1'), popGraphicsState());
    if (lines.length) { textX = pad * 2 + boxW; textW = W - textX - pad; }
  }

  if (lines.length) {
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const all = lines.join('');
    if (canEncode(font, all)) {
      res.Font.F1 = font.ref;
      let size = Math.min(12, (H - 2 * pad) / (lines.length * 1.22));
      const widest = Math.max(...lines.map((l) => font.widthOfTextAtSize(l, 1)));
      if (widest * size > textW) size = textW / widest;
      size = Math.max(3, size);
      const lh = size * 1.22;
      const blockH = lh * lines.length;
      let y = (H + blockH) / 2 - size * 0.95;
      ops.push(pushGraphicsState(), setFillingRgbColor(0.1, 0.1, 0.15), beginText(), setFontAndSize('F1', size), moveText(textX, y));
      lines.forEach((l, i) => {
        if (i) ops.push(moveText(0, -lh));
        ops.push(showText(font.encodeText(l)));
      });
      ops.push(endText(), popGraphicsState());
      y -= lh;
    } else {
      // Non-Latin text: render the lines as an image (standard PDF fonts only cover Latin).
      const png = await renderLinesPng(lines, textW, H - 2 * pad);
      const img = await doc.embedPng(png.bytes);
      res.XObject.Im2 = img.ref;
      const s = Math.min(textW / png.w, (H - 2 * pad) / png.h);
      const iw = png.w * s;
      const ih = png.h * s;
      ops.push(pushGraphicsState(), concatTransformationMatrix(iw, 0, 0, ih, textX, (H - ih) / 2), drawObject('Im2'), popGraphicsState());
    }
  }
  const resources = {};
  if (Object.keys(res.Font).length) resources.Font = res.Font;
  if (Object.keys(res.XObject).length) resources.XObject = res.XObject;
  void PDFName;
  return { ops, resources };
}

async function renderLinesPng(lines, w, h) {
  const scale = 4;
  const fontPx = Math.max(8, Math.min(12, h / (lines.length * 1.22))) * scale;
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = `${fontPx}px system-ui, sans-serif`;
  const widest = Math.max(...lines.map((l) => g.measureText(l).width));
  c.width = Math.ceil(Math.max(widest, 10) + 4);
  c.height = Math.ceil(fontPx * 1.22 * lines.length + 4);
  g.font = `${fontPx}px system-ui, sans-serif`;
  g.fillStyle = '#1a1a26';
  g.textBaseline = 'top';
  lines.forEach((l, i) => g.fillText(l, 2, 2 + i * fontPx * 1.22));
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  void w;
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
}

/**
 * Sign a PDF.
 * opts = {
 *   identity: { key, cert, chain, info },
 *   subFilter: 'ETSI.CAdES.detached' | 'adbe.pkcs7.detached',
 *   reason, location, contact,
 *   visible: false | { pageIndex, rect: { x, y, w, h } (visible coords, bottom-left origin, points),
 *                      lines: string[], image?: Uint8Array, imageType?: 'png'|'jpg', border?: boolean },
 *   date?: Date,
 * }
 * Returns Uint8Array of the signed PDF.
 */
export async function signPdf(fileBytes, opts, onStatus) {
  const lib = await getPdfLib();
  const { PDFName, PDFArray, PDFDict, PDFRef, PDFHexString, PDFNumber } = lib;
  const original = fileBytes instanceof Uint8Array ? fileBytes : new Uint8Array(fileBytes);
  onStatus && onStatus('Reading PDF...');
  const doc = await loadPdfLib(original.slice().buffer);
  const ctx = doc.context;
  const origMax = ctx.largestObjectNumber;
  const changed = new Map();
  const mark = (ref) => { if (ref instanceof PDFRef) changed.set(ref.objectNumber, ref); };
  const date = opts.date || new Date();
  const N = (s) => PDFName.of(s);

  // --- Signature dictionary with placeholders.
  const sigLen = opts.sigLen || 16384;
  const sigDict = ctx.obj({
    Type: 'Sig',
    Filter: 'Adobe.PPKLite',
    SubFilter: opts.subFilter || 'ETSI.CAdES.detached',
    ByteRange: [0, PLACEHOLDER, PLACEHOLDER, PLACEHOLDER],
    M: lib.PDFString.of(pdfDate(date)),
  });
  sigDict.set(N('Contents'), PDFHexString.of('0'.repeat(sigLen * 2)));
  const name = opts.identity.info.name;
  if (name) sigDict.set(N('Name'), textValue(lib, name));
  if (opts.reason) sigDict.set(N('Reason'), textValue(lib, opts.reason));
  if (opts.location) sigDict.set(N('Location'), textValue(lib, opts.location));
  if (opts.contact) sigDict.set(N('ContactInfo'), textValue(lib, opts.contact));
  sigDict.set(N('Prop_Build'), ctx.obj({ App: { Name: 'OneForAll' } }));
  const sigRef = ctx.register(sigDict);

  // --- AcroForm.
  const rootRef = ctx.trailerInfo.Root;
  const catalog = doc.catalog;
  let acro;
  const acroRaw = catalog.get(N('AcroForm'));
  if (acroRaw instanceof PDFRef) { acro = ctx.lookup(acroRaw, PDFDict); mark(acroRaw); }
  else if (acroRaw instanceof PDFDict) { acro = acroRaw; mark(rootRef); }
  else { acro = ctx.obj({ Fields: [] }); catalog.set(N('AcroForm'), ctx.register(acro)); mark(rootRef); }
  const taken = existingFieldNames(lib, ctx, acro);
  let fieldName = 'Signature1';
  for (let i = 2; taken.has(fieldName); i++) fieldName = `Signature${i}`;

  // --- Widget + appearance.
  const pages = doc.getPages();
  const vis = opts.visible;
  const pageIndex = vis ? Math.max(0, Math.min(pages.length - 1, vis.pageIndex)) : 0;
  const page = pages[pageIndex];
  let rectArr = [0, 0, 0, 0];
  let apRef;
  if (vis) {
    const f = visibleFrame(page);
    const { x, y, w, h } = vis.rect;
    const [a, b, c, d, e, ff] = f.matrix;
    const pts = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([u, v]) => [a * u + c * v + e, b * u + d * v + ff]);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    rectArr = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const { ops, resources } = await appearance(lib, doc, { W: w, H: h, lines: vis.lines || [], imageBytes: vis.image, imageType: vis.imageType, border: vis.border });
    const form = ctx.formXObject(ops, { BBox: [0, 0, w, h], Matrix: [a, b, c, d, 0, 0], Resources: resources });
    apRef = ctx.register(form);
  } else {
    apRef = ctx.register(ctx.formXObject([], { BBox: [0, 0, 0, 0], Resources: {} }));
  }
  const widget = ctx.obj({
    Type: 'Annot', Subtype: 'Widget', FT: 'Sig', F: 132, Rect: rectArr, V: sigRef, P: page.ref, AP: { N: apRef },
  });
  widget.set(N('T'), textValue(lib, fieldName));
  const widgetRef = ctx.register(widget);

  // Page /Annots.
  const annotsRaw = page.node.get(N('Annots'));
  if (annotsRaw instanceof PDFRef) { const arr = ctx.lookup(annotsRaw, PDFArray); arr.push(widgetRef); mark(annotsRaw); }
  else if (annotsRaw instanceof PDFArray) { annotsRaw.push(widgetRef); mark(page.ref); }
  else { page.node.set(N('Annots'), ctx.obj([widgetRef])); mark(page.ref); }

  // AcroForm /Fields + /SigFlags.
  const fieldsRaw = acro.get(N('Fields'));
  if (fieldsRaw instanceof PDFRef) { ctx.lookup(fieldsRaw, PDFArray).push(widgetRef); mark(fieldsRaw); }
  else if (fieldsRaw instanceof PDFArray) fieldsRaw.push(widgetRef);
  else acro.set(N('Fields'), ctx.obj([widgetRef]));
  acro.set(N('SigFlags'), PDFNumber.of(3));

  await doc.flush();
  const refs = [...changed.values()];
  for (const [ref] of ctx.enumerateIndirectObjects()) if (ref.objectNumber > origMax) refs.push(ref);

  onStatus && onStatus('Preparing signature...');
  const { bytes, offsets } = appendUpdate(original, ctx, refs);

  // --- Locate placeholders inside the signature dictionary we just wrote.
  const sigOff = offsets.get(sigRef.objectNumber);
  const region = latin1(bytes, sigOff, Math.min(bytes.length, sigOff + sigLen * 2 + 4096));
  const brMatch = /\/ByteRange\s*\[\s*0\s+9999999999\s+9999999999\s+9999999999\s*\]/.exec(region);
  const cIdx = region.indexOf(`<${'0'.repeat(64)}`);
  if (!brMatch || cIdx < 0) throw new Error('Internal error: could not place the signature.');
  const contentsStart = sigOff + cIdx;
  const contentsEnd = contentsStart + sigLen * 2 + 2;
  const byteRange = [0, contentsStart, contentsEnd, bytes.length - contentsEnd];
  const brText = brMatch[0];
  let repl = `/ByteRange [0 ${byteRange[1]} ${byteRange[2]} ${byteRange[3]}`;
  if (repl.length + 1 > brText.length) throw new Error('Internal error: ByteRange too long.');
  repl = repl.padEnd(brText.length - 1, ' ') + ']';
  bytes.set(enc.encode(repl), sigOff + brMatch.index);

  // --- Sign the covered byte ranges.
  onStatus && onStatus('Signing...');
  const data = new Uint8Array(byteRange[1] + byteRange[3]);
  data.set(bytes.subarray(0, byteRange[1]), 0);
  data.set(bytes.subarray(byteRange[2]), byteRange[1]);
  const cms = await buildCms(data, opts.identity, { cades: (opts.subFilter || 'ETSI.CAdES.detached') === 'ETSI.CAdES.detached', signingTime: date });
  if (cms.length > sigLen) {
    if (sigLen >= 65536) throw new Error('The signature is too large (certificate chain too long).');
    return signPdf(fileBytes, { ...opts, sigLen: sigLen * 2, date }, onStatus);
  }
  const hex = [...cms].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
  bytes.set(enc.encode(hex), contentsStart + 1);
  return bytes;
}

/* ------------------------------------------------------------------ */
/* Finding & verifying signatures                                      */
/* ------------------------------------------------------------------ */

function decodePdfString(s) {
  // Minimal literal-string decoder for regex fallback.
  return s.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (m, c) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' }[c] ?? String.fromCharCode(parseInt(c, 8))));
}

/** List signature dictionaries in a PDF: [{ fieldName, byteRange, contents (Uint8Array), subFilter, name, reason, location, contact, m, page }]. */
export async function findSignatures(bytes) {
  const lib = await getPdfLib();
  const { PDFDocument, PDFName, PDFArray, PDFDict, PDFRef, PDFNumber, PDFString, PDFHexString } = lib;
  const N = (s) => PDFName.of(s);
  const txt = (v) => (v instanceof PDFString || v instanceof PDFHexString ? v.decodeText() : '');
  const out = [];
  let doc;
  try {
    doc = await PDFDocument.load(bytes.slice().buffer, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false });
  } catch {
    doc = null;
  }
  if (doc) {
    const ctx = doc.context;
    const pageIndexByRef = new Map();
    try { doc.getPages().forEach((p, i) => pageIndexByRef.set(p.ref.objectNumber, i)); } catch { /* ignore */ }
    const seen = new Set();
    const visit = (d, parentName, depth) => {
      if (!(d instanceof PDFDict) || depth > 30) return;
      const t = txt(d.get(N('T')));
      const full = parentName && t ? `${parentName}.${t}` : t || parentName;
      const kids = ctx.lookup(d.get(N('Kids')));
      if (kids instanceof PDFArray) for (let i = 0; i < kids.size(); i++) visit(ctx.lookup(kids.get(i)), full, depth + 1);
      const ft = d.get(N('FT'));
      const vRaw = d.get(N('V'));
      const v = ctx.lookup(vRaw);
      if ((ft === N('Sig') || ft == null) && v instanceof PDFDict && v.get(N('ByteRange'))) {
        const key = vRaw instanceof PDFRef ? vRaw.objectNumber : full;
        if (seen.has(key)) return;
        seen.add(key);
        const br = ctx.lookup(v.get(N('ByteRange')));
        const contents = v.get(N('Contents'));
        const pRef = d.get(N('P'));
        out.push({
          fieldName: full || 'Signature',
          byteRange: br instanceof PDFArray ? br.asArray().map((n) => (n instanceof PDFNumber ? n.asNumber() : NaN)) : [],
          contents: contents instanceof PDFHexString ? contents.asBytes() : contents instanceof PDFString ? contents.asBytes() : new Uint8Array(),
          subFilter: (ctx.lookup(v.get(N('SubFilter'))) || '').toString().replace(/^\//, ''),
          name: txt(v.get(N('Name'))), reason: txt(v.get(N('Reason'))), location: txt(v.get(N('Location'))), contact: txt(v.get(N('ContactInfo'))),
          m: txt(v.get(N('M'))),
          page: pRef instanceof PDFRef && pageIndexByRef.has(pRef.objectNumber) ? pageIndexByRef.get(pRef.objectNumber) + 1 : null,
          visible: (() => { const r = ctx.lookup(d.get(N('Rect'))); if (!(r instanceof PDFArray)) return false; const a = r.asArray().map((n) => n.asNumber ? n.asNumber() : 0); return Math.abs(a[2] - a[0]) > 0.5 && Math.abs(a[3] - a[1]) > 0.5; })(),
        });
      }
    };
    const acro = ctx.lookup(doc.catalog.get(N('AcroForm')));
    const fields = acro instanceof PDFDict ? ctx.lookup(acro.get(N('Fields'))) : null;
    if (fields instanceof PDFArray) for (let i = 0; i < fields.size(); i++) visit(ctx.lookup(fields.get(i)), '', 0);
    // Widgets that are only referenced from pages.
    try {
      for (const p of doc.getPages()) {
        const annots = ctx.lookup(p.node.get(N('Annots')));
        if (annots instanceof PDFArray) for (let i = 0; i < annots.size(); i++) visit(ctx.lookup(annots.get(i)), '', 0);
      }
    } catch { /* ignore */ }
  }
  if (!out.length) {
    // Fallback: scan raw bytes (damaged or unusual files).
    const s = latin1(bytes);
    const re = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g;
    let m;
    while ((m = re.exec(s))) {
      const br = m.slice(1, 5).map(Number);
      const hexStart = br[1];
      if (s[hexStart] !== '<') continue;
      const hex = s.slice(hexStart + 1, br[2] - 1).replace(/[^0-9a-fA-F]/g, '');
      const contents = new Uint8Array(hex.length >> 1);
      for (let i = 0; i < contents.length; i++) contents[i] = parseInt(hex.substr(i * 2, 2), 16);
      const win = s.slice(Math.max(0, m.index - 3000), m.index + 3000);
      const sf = /\/SubFilter\s*\/([A-Za-z0-9.]+)/.exec(win);
      const nm = /\/Name\s*\(((?:\\.|[^\\)])*)\)/.exec(win);
      const mm = /\/M\s*\(((?:\\.|[^\\)])*)\)/.exec(win);
      out.push({ fieldName: `Signature ${out.length + 1}`, byteRange: br, contents, subFilter: sf ? sf[1] : 'adbe.pkcs7.detached', name: nm ? decodePdfString(nm[1]) : '', reason: '', location: '', contact: '', m: mm ? mm[1] : '', page: null, visible: false });
    }
  }
  return out;
}

export function parsePdfDate(s) {
  const m = /D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?([Zz+-])?(\d{2})?'?(\d{2})?/.exec(s || '');
  if (!m) return null;
  const [, Y, Mo = '01', D = '01', H = '00', Mi = '00', S = '00', z, oh = '00', om = '00'] = m;
  let iso = `${Y}-${Mo}-${D}T${H}:${Mi}:${S}`;
  if (z === 'Z' || z === 'z') iso += 'Z';
  else if (z === '+' || z === '-') iso += `${z}${oh}:${om}`;
  const d = new Date(iso);
  return isNaN(d) ? null : d;
}

/**
 * Verify every signature in a PDF. Returns [{ ...sig, result, coversWholeFile, revision, signedRevisionLength, structureOk }].
 */
/** Total length of a definite-length DER SEQUENCE at the start of `b` (0 if not determinable). */
function outerDerLength(b) {
  if (b.length < 2 || b[0] !== 0x30) return 0;
  const l = b[1];
  if (l < 0x80) return 2 + l;
  const n = l & 0x7f;
  if (n === 0 || n > 4 || b.length < 2 + n) return 0; // indefinite length → fall back
  let v = 0;
  for (let i = 0; i < n; i++) v = v * 256 + b[2 + i];
  return 2 + n + v;
}

export async function verifyPdf(bytes) {
  const sigs = await findSignatures(bytes);
  const results = [];
  for (const sig of sigs) {
    const br = sig.byteRange;
    const r = { ...sig, structureOk: true, coversWholeFile: false, result: null, signedLength: 0 };
    if (br.length !== 4 || br.some((n) => !Number.isFinite(n) || n < 0) || br[0] !== 0 || br[1] + br[3] > bytes.length || br[2] < br[1] || br[2] + br[3] > bytes.length) {
      r.structureOk = false;
      r.result = { valid: false, reason: 'The signature\'s byte range is invalid (the file may be damaged or manipulated).' };
      results.push(r);
      continue;
    }
    // The gap must be exactly the <hex> Contents string.
    if (bytes[br[1]] !== 0x3c || bytes[br[2] - 1] !== 0x3e) {
      r.structureOk = false;
      r.result = { valid: false, reason: 'The signature\'s byte range does not exclude exactly the signature value: possible manipulation.' };
      results.push(r);
      continue;
    }
    r.signedLength = br[2] + br[3];
    r.coversWholeFile = r.signedLength === bytes.length;
    const data = new Uint8Array(br[1] + br[3]);
    data.set(bytes.subarray(0, br[1]), 0);
    data.set(bytes.subarray(br[2], br[2] + br[3]), br[1]);
    // Trim zero padding after the DER structure.
    let cms = sig.contents;
    const derLen = outerDerLength(cms);
    if (derLen && derLen <= cms.length) cms = cms.subarray(0, derLen);
    else {
      let end = cms.length;
      while (end > 0 && cms[end - 1] === 0) end--;
      cms = cms.subarray(0, Math.min(cms.length, end + 2));
    }
    if (sig.subFilter === 'adbe.x509.rsa_sha1') {
      r.result = { valid: false, reason: 'This signature uses the legacy adbe.x509.rsa_sha1 format, which this tool cannot verify.' };
    } else {
      r.result = await verifyCms(cms, data, sig.subFilter);
    }
    r.mDate = parsePdfDate(sig.m);
    results.push(r);
  }
  // Order by how much of the file each signature covers (= revision order).
  results.sort((a, b) => a.signedLength - b.signedLength);
  results.forEach((r, i) => { r.revision = i + 1; });
  return results;
}
