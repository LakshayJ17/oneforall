// Font containers: sniff, TTC extraction, WOFF 1.0 read/write (own implementation), WOFF2 via wawoff2, metadata via opentype.js.

const tagStr = (dv, o) => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
const align4 = (n) => (n + 3) & ~3;

export function sniffFont(bytes) {
  if (bytes.length < 12) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = tagStr(dv, 0);
  if (tag === 'wOFF') return 'woff';
  if (tag === 'wOF2') return 'woff2';
  if (tag === 'ttcf') return 'ttc';
  if (tag === 'OTTO') return 'otf';
  if (dv.getUint32(0) === 0x00010000 || tag === 'true' || tag === 'typ1') return 'ttf';
  return null;
}

export function checksum(bytes, isHead = false) {
  const n = align4(bytes.length);
  const padded = n === bytes.length ? bytes : (() => { const p = new Uint8Array(n); p.set(bytes); return p; })();
  const dv = new DataView(padded.buffer, padded.byteOffset, n);
  let sum = 0;
  for (let i = 0; i < n; i += 4) {
    const v = isHead && i === 8 ? 0 : dv.getUint32(i);
    sum = (sum + v) >>> 0;
  }
  return sum;
}

/** Read the table directory of an sfnt at `offset`. */
export function readSfntTables(bytes, offset = 0) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const flavor = dv.getUint32(offset);
  const num = dv.getUint16(offset + 4);
  const tables = [];
  for (let i = 0; i < num; i++) {
    const r = offset + 12 + i * 16;
    const tag = tagStr(dv, r);
    const off = dv.getUint32(r + 8);
    const len = dv.getUint32(r + 12);
    if (off + len > bytes.length) throw new Error(`The font is truncated (table ${tag} runs past the end of the file).`);
    tables.push({ tag, checksum: dv.getUint32(r + 4), data: bytes.subarray(off, off + len) });
  }
  return { flavor, tables };
}

/** Build a valid sfnt from tables (sorted, 4-byte aligned, checksums and head.checkSumAdjustment fixed). */
export function buildSfnt(flavor, tables) {
  const list = [...tables].sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));
  const num = list.length;
  let es = 0; while ((1 << (es + 1)) <= num) es++;
  const searchRange = (1 << es) * 16;
  const headerLen = 12 + num * 16;
  let total = headerLen;
  for (const t of list) total += align4(t.data.length);
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, flavor);
  dv.setUint16(4, num); dv.setUint16(6, searchRange); dv.setUint16(8, es); dv.setUint16(10, num * 16 - searchRange);
  let off = headerLen;
  let headOff = -1;
  list.forEach((t, i) => {
    const data = new Uint8Array(t.data);
    if (t.tag === 'head' && data.length >= 12) { new DataView(data.buffer, data.byteOffset).setUint32(8, 0); headOff = off; }
    const r = 12 + i * 16;
    for (let k = 0; k < 4; k++) dv.setUint8(r + k, t.tag.charCodeAt(k));
    dv.setUint32(r + 4, checksum(data, t.tag === 'head'));
    dv.setUint32(r + 8, off);
    dv.setUint32(r + 12, data.length);
    out.set(data, off);
    off += align4(data.length);
  });
  if (headOff >= 0) dv.setUint32(headOff + 8, (0xb1b0afba - checksum(out)) >>> 0);
  return out;
}

/** Fonts inside a TrueType/OpenType collection. */
export function ttcCount(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return dv.getUint32(8);
}
export function extractTtc(bytes, index = 0) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = dv.getUint32(8);
  if (index >= n) throw new Error(`The collection has only ${n} fonts.`);
  const off = dv.getUint32(12 + index * 4);
  const { flavor, tables } = readSfntTables(bytes, off);
  return buildSfnt(flavor, tables.filter((t) => t.tag !== 'DSIG'));
}

async function zlib(data, mode) {
  const s = new Blob([data]).stream().pipeThrough(mode === 'c' ? new CompressionStream('deflate') : new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** WOFF 1.0 → sfnt */
export async function woffToSfnt(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const flavor = dv.getUint32(4);
  const num = dv.getUint16(12);
  const tables = [];
  for (let i = 0; i < num; i++) {
    const r = 44 + i * 20;
    const tag = tagStr(dv, r);
    const off = dv.getUint32(r + 4); const comp = dv.getUint32(r + 8); const orig = dv.getUint32(r + 12);
    let data = bytes.subarray(off, off + comp);
    if (comp < orig) data = await zlib(data, 'd');
    if (data.length !== orig) throw new Error(`WOFF table ${tag} is damaged.`);
    tables.push({ tag, data });
  }
  return buildSfnt(flavor, tables);
}

/** sfnt → WOFF 1.0 (zlib-compressed tables, checksums, 4-byte padding, as per W3C WOFF 1.0). */
export async function sfntToWoff(sfnt) {
  const { flavor, tables } = readSfntTables(sfnt);
  const sorted = [...tables].sort((a, b) => (a.tag < b.tag ? -1 : 1));
  const enc = [];
  for (const t of sorted) {
    const z = await zlib(t.data, 'c');
    const useZ = z.length < t.data.length;
    enc.push({ tag: t.tag, orig: t.data, data: useZ ? z : t.data, sum: checksum(t.data, t.tag === 'head') });
  }
  const num = enc.length;
  const head = 44 + num * 20;
  let total = head;
  for (const e of enc) total += align4(e.data.length);
  const totalSfntSize = 12 + 16 * num + enc.reduce((a, e) => a + align4(e.orig.length), 0);
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x774f4646); // 'wOFF'
  dv.setUint32(4, flavor);
  dv.setUint32(8, total);
  dv.setUint16(12, num);
  dv.setUint16(14, 0);
  dv.setUint32(16, totalSfntSize);
  // Font version from head.fontRevision (16.16)
  const headT = sorted.find((t) => t.tag === 'head');
  if (headT && headT.data.length >= 8) { const hv = new DataView(headT.data.buffer, headT.data.byteOffset); dv.setUint16(20, hv.getUint16(4)); dv.setUint16(22, hv.getUint16(6)); } else { dv.setUint16(20, 1); dv.setUint16(22, 0); }
  // metadata / private blocks: none (offsets/lengths already 0)
  let off = head;
  enc.forEach((e, i) => {
    const r = 44 + i * 20;
    for (let k = 0; k < 4; k++) dv.setUint8(r + k, e.tag.charCodeAt(k));
    dv.setUint32(r + 4, off);
    dv.setUint32(r + 8, e.data.length);
    dv.setUint32(r + 12, e.orig.length);
    dv.setUint32(r + 16, e.sum);
    out.set(e.data, off);
    off += align4(e.data.length);
  });
  return out;
}

// wawoff2's CommonJS wrapper only exports in Node, so the Emscripten bindings are run as classic
// scripts inside a short-lived worker (served from our own origin; the wasm is embedded in the script).
async function runWoff2(kind, bytes) {
  const url = kind === 'compress'
    ? (await import('wawoff2/build/compress_binding.js?url')).default
    : (await import('wawoff2/build/decompress_binding.js?url')).default;
  const abs = new URL(url, location.href).href;
  const src = `self.Module={onRuntimeInitialized:function(){self.postMessage({ready:true})}};importScripts(${JSON.stringify(abs)});self.onmessage=function(e){try{var r=Module.${kind}(e.data);self.postMessage(r===false?{error:'failed'}:{result:new Uint8Array(r)})}catch(err){self.postMessage({error:String(err&&err.message||err)})}};`;
  const blobUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  const w = new Worker(blobUrl);
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('The WOFF2 engine did not respond.')), 60000);
      w.onerror = (e) => { clearTimeout(timer); reject(new Error(e.message || 'The WOFF2 engine failed to load.')); };
      w.onmessage = (e) => {
        if (e.data.ready) { w.postMessage(bytes); return; }
        clearTimeout(timer);
        if (e.data.error) reject(new Error(e.data.error)); else resolve(e.data.result);
      };
    });
  } finally { w.terminate(); URL.revokeObjectURL(blobUrl); }
}
export async function woff2ToSfnt(bytes) {
  try { return await runWoff2('decompress', bytes); } catch (e) { console.warn(e); throw new Error('This WOFF2 font could not be decoded. It may be damaged.'); }
}
export async function sfntToWoff2(sfnt) {
  try { return await runWoff2('compress', sfnt); } catch (e) { console.warn(e); throw new Error('This font could not be compressed to WOFF2 (the encoder rejected it).'); }
}

/** Any supported container → { sfnt, kind (ttf|otf), source (ttf|otf|woff|woff2|ttc), ttcFonts? } */
export async function toSfnt(bytes, { ttcIndex = 0 } = {}) {
  const kind = sniffFont(bytes);
  if (!kind) throw new Error('This is not a font file (TTF, OTF, WOFF, WOFF2 or TTC).');
  let sfnt;
  let ttcFonts;
  if (kind === 'woff') sfnt = await woffToSfnt(bytes);
  else if (kind === 'woff2') sfnt = await woff2ToSfnt(bytes);
  else if (kind === 'ttc') { ttcFonts = ttcCount(bytes); sfnt = extractTtc(bytes, ttcIndex); }
  else sfnt = bytes;
  const flavor = new DataView(sfnt.buffer, sfnt.byteOffset).getUint32(0);
  return { sfnt, kind: flavor === 0x4f54544f ? 'otf' : 'ttf', source: kind, ttcFonts };
}

const FS_TYPE = (v) => {
  if (v == null) return '';
  const parts = [];
  if ((v & 0x000e) === 0) parts.push('Installable');
  if (v & 0x0002) parts.push('Restricted license (no embedding)');
  if (v & 0x0004) parts.push('Preview & print embedding');
  if (v & 0x0008) parts.push('Editable embedding');
  if (v & 0x0100) parts.push('No subsetting');
  if (v & 0x0200) parts.push('Bitmap embedding only');
  return parts.join(', ');
};
const WEIGHTS = { 100: 'Thin', 200: 'Extra Light', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semi Bold', 700: 'Bold', 800: 'Extra Bold', 900: 'Black' };

/** Minimal 'name' table reader (used when opentype.js cannot parse a font). */
export function readNames(sfnt) {
  const out = {};
  try {
    const t = readSfntTables(sfnt).tables.find((x) => x.tag === 'name');
    if (!t) return out;
    const dv = new DataView(t.data.buffer, t.data.byteOffset, t.data.byteLength);
    const count = dv.getUint16(2);
    const strOff = dv.getUint16(4);
    const rank = (pid, lang) => (pid === 3 && lang === 0x409 ? 0 : pid === 3 ? 1 : pid === 0 ? 2 : pid === 1 && lang === 0 ? 3 : 9);
    const best = {};
    for (let i = 0; i < count; i++) {
      const r = 6 + i * 12;
      const pid = dv.getUint16(r); const lang = dv.getUint16(r + 4); const id = dv.getUint16(r + 6);
      const len = dv.getUint16(r + 8); const off = dv.getUint16(r + 10);
      const rk = rank(pid, lang);
      if (rk === 9 || (best[id] && best[id].rk <= rk)) continue;
      const raw = t.data.subarray(strOff + off, strOff + off + len);
      const text = pid === 1 ? new TextDecoder('macintosh').decode(raw) : new TextDecoder('utf-16be').decode(raw);
      best[id] = { rk, text };
    }
    for (const [id, v] of Object.entries(best)) out[id] = v.text;
  } catch { /* ignore */ }
  return out;
}

let otP;
export const getOpentype = () => (otP ||= import('opentype.js').then((m) => m.default || m));

/** Parse metadata with opentype.js; returns { font (opentype), info: [[k,v]], family, style, weight, italic, glyphs } — font may be null if parsing fails. */
export async function fontInfo(sfnt) {
  const ot = await getOpentype();
  const { tables } = readSfntTables(sfnt);
  const tableTags = tables.map((t) => t.tag);
  let font = null;
  let err = null;
  try { font = ot.parse(sfnt.buffer.slice(sfnt.byteOffset, sfnt.byteOffset + sfnt.byteLength)); } catch (e) { err = e; }
  const raw = font ? null : readNames(sfnt);
  const RAW_ID = { copyright: 0, fontFamily: 1, fontSubfamily: 2, fullName: 4, version: 5, manufacturer: 8, designer: 9, license: 13, licenseURL: 14, preferredFamily: 16, preferredSubfamily: 17 };
  const nm = (k) => { if (!font) return (raw && raw[RAW_ID[k]]) || ''; const n = font.names && (font.names[k] || (font.names.windows && font.names.windows[k]) || (font.names.macintosh && font.names.macintosh[k])); if (!n) return ''; return n.en || n[Object.keys(n)[0]] || ''; };
  const os2 = font && font.tables.os2;
  const head = font && font.tables.head;
  const weight = (os2 && os2.usWeightClass) || 400;
  const italic = !!((os2 && os2.fsSelection & 1) || (head && head.macStyle & 2) || /italic|oblique/i.test(nm('fontSubfamily')));
  const family = nm('preferredFamily') || nm('fontFamily') || 'Unknown font';
  const style = nm('preferredSubfamily') || nm('fontSubfamily') || (italic ? 'Italic' : 'Regular');
  const info = [];
  const add = (k, v) => { if (v !== '' && v != null) info.push([k, String(v)]); };
  add('Family', family);
  add('Style', style);
  add('Full name', nm('fullName'));
  add('Version', nm('version'));
  add('Weight', `${weight}${WEIGHTS[weight] ? ` (${WEIGHTS[weight]})` : ''}`);
  add('Outlines', tableTags.includes('CFF ') || tableTags.includes('CFF2') ? 'PostScript / CFF (OpenType)' : tableTags.includes('glyf') ? 'TrueType' : tableTags.includes('CBDT') || tableTags.includes('sbix') ? 'Bitmap / colour' : '—');
  if (font) {
    add('Glyphs', font.numGlyphs);
    add('Units per em', font.unitsPerEm);
    add('Ascender / descender', `${font.ascender} / ${font.descender}`);
    if (os2) { add('x-height / cap height', os2.sxHeight ? `${os2.sxHeight} / ${os2.sCapHeight}` : ''); add('Embedding', FS_TYPE(os2.fsType)); }
    if (tableTags.includes('fvar') && font.tables.fvar) add('Variable axes', font.tables.fvar.axes.map((a) => `${a.tag} ${a.minValue}–${a.maxValue}`).join(', '));
    add('Designer', nm('designer'));
    add('Manufacturer', nm('manufacturer'));
    add('Copyright', nm('copyright'));
    add('License', nm('license'));
    add('License URL', nm('licenseURL'));
  }
  add('Tables', tableTags.join(' ').replace(/\s+/g, ' '));
  if (err) add('Note', `Detailed metadata unavailable (${err.message || err}); conversion still works.`);
  return { font, info, family, style, weight, italic, tables: tableTags };
}
