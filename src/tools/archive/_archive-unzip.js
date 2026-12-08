// Minimal, defensive ZIP reader (central directory based, ZIP64 aware).
// Lists every entry, even in archives with encrypted entries (which JSZip refuses to open),
// and extracts STORED/DEFLATE entries on demand with the browser's DecompressionStream.

export const MAX_ENTRIES = 250_000;

const CP437 = '\u0000☺☻♥♦♣♠•◘○◙♂♀♪♫☼►◄↕‼¶§▬↨↑↓→←∟↔▲▼ !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~⌂ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';

function decodeName(bytes, utf8) {
  if (utf8) return new TextDecoder('utf-8').decode(bytes);
  // Not flagged UTF-8: many tools still write UTF-8; otherwise it's CP437.
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { /* fall through */ }
  let s = '';
  for (const b of bytes) s += CP437[b];
  return s;
}

/** Make an archive path safe: no absolute paths, drive letters, "..", or control characters. */
export function safePath(name) {
  const parts = name.replace(/\\/g, '/').split('/')
    .map((p) => p.replace(/[\u0000-\u001f\u007f]/g, '').trim())
    .filter((p) => p && p !== '.' && p !== '..');
  if (parts.length && /^[a-zA-Z]:$/.test(parts[0])) parts.shift();
  return parts.map((p) => p.replace(/[<>:"|?*]/g, '_')).join('/');
}

function dosDate(time, date) {
  if (!date) return null;
  const d = new Date(1980 + (date >> 9), ((date >> 5) & 15) - 1, date & 31, time >> 11, (time >> 5) & 63, (time & 31) * 2);
  return Number.isNaN(d.getTime()) ? null : d;
}

const u64 = (v, o) => Number(v.getBigUint64(o, true));

/** Read the central directory. Returns { entries, comment, truncated }. */
export async function readZip(file) {
  const size = file.size;
  if (size < 22) {
    const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    if (String.fromCharCode(...head.slice(0, 4)).startsWith('Rar!')) throw new Error('This is a RAR archive. Only ZIP archives can be opened here.');
    throw new Error('This file is too small to be a ZIP archive.');
  }
  const tailLen = Math.min(size, 65535 + 22 + 20);
  const tail = new DataView(await file.slice(size - tailLen).arrayBuffer());
  let eocd = -1;
  for (let i = tailLen - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) {
    const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const sig = String.fromCharCode(...head.slice(0, 4));
    if (sig.startsWith('Rar!')) throw new Error('This is a RAR archive. Only ZIP archives can be opened here.');
    if (head[0] === 0x37 && head[1] === 0x7a && head[2] === 0xbc) throw new Error('This is a 7-Zip archive. Only ZIP archives can be opened here.');
    if (head[0] === 0x1f && head[1] === 0x8b) throw new Error('This is a GZIP (.gz / .tar.gz) file. Only ZIP archives can be opened here.');
    if (head[0] === 0x50 && head[1] === 0x4b) throw new Error('This ZIP archive is incomplete or damaged (its directory is missing).');
    throw new Error('This file is not a ZIP archive.');
  }
  let count = tail.getUint16(eocd + 10, true);
  let cdSize = tail.getUint32(eocd + 12, true);
  let cdOffset = tail.getUint32(eocd + 16, true);
  const commentLen = tail.getUint16(eocd + 20, true);
  const comment = new TextDecoder().decode(new Uint8Array(tail.buffer, tail.byteOffset + eocd + 22, Math.min(commentLen, tailLen - eocd - 22)));
  // ZIP64?
  if ((count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) && eocd >= 20 && tail.getUint32(eocd - 20, true) === 0x07064b50) {
    const z64Off = u64(tail, eocd - 20 + 8);
    const z = new DataView(await file.slice(z64Off, z64Off + 56).arrayBuffer());
    if (z.getUint32(0, true) === 0x06064b50) {
      count = u64(z, 32);
      cdSize = u64(z, 40);
      cdOffset = u64(z, 48);
    }
  }
  if (cdOffset + cdSize > size) throw new Error('This ZIP archive is damaged (directory points past the end of the file).');
  const cd = new DataView(await file.slice(cdOffset, cdOffset + cdSize).arrayBuffer());
  const entries = [];
  let p = 0;
  let truncated = false;
  while (p + 46 <= cd.byteLength && cd.getUint32(p, true) === 0x02014b50) {
    if (entries.length >= MAX_ENTRIES) { truncated = true; break; }
    const flags = cd.getUint16(p + 8, true);
    const method = cd.getUint16(p + 10, true);
    const time = cd.getUint16(p + 12, true);
    const date = cd.getUint16(p + 14, true);
    const crc = cd.getUint32(p + 16, true);
    let csize = cd.getUint32(p + 20, true);
    let usize = cd.getUint32(p + 24, true);
    const nlen = cd.getUint16(p + 28, true);
    const elen = cd.getUint16(p + 30, true);
    const clen = cd.getUint16(p + 32, true);
    const extAttr = cd.getUint32(p + 38, true);
    let offset = cd.getUint32(p + 42, true);
    const nameBytes = new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nlen);
    let name = decodeName(nameBytes, !!(flags & 0x800));
    // Extra fields: ZIP64 sizes/offset, Info-ZIP Unicode path, AES encryption.
    let aes = false;
    let e = p + 46 + nlen;
    const eEnd = e + elen;
    while (e + 4 <= eEnd) {
      const id = cd.getUint16(e, true);
      const len = cd.getUint16(e + 2, true);
      let q = e + 4;
      if (id === 0x0001) {
        if (usize === 0xffffffff && q + 8 <= e + 4 + len) { usize = u64(cd, q); q += 8; }
        if (csize === 0xffffffff && q + 8 <= e + 4 + len) { csize = u64(cd, q); q += 8; }
        if (offset === 0xffffffff && q + 8 <= e + 4 + len) { offset = u64(cd, q); q += 8; }
      } else if (id === 0x7075 && len > 5) {
        name = new TextDecoder().decode(new Uint8Array(cd.buffer, cd.byteOffset + e + 9, len - 5));
      } else if (id === 0x9901) aes = true;
      e += 4 + len;
    }
    const isDir = name.endsWith('/') || name.endsWith('\\') || ((extAttr & 0x10) !== 0 && usize === 0);
    entries.push({
      rawName: name,
      path: safePath(name),
      dir: isDir,
      encrypted: !!(flags & 1) || aes,
      method: aes ? 99 : method,
      crc, csize, usize, offset,
      date: dosDate(time, date),
    });
    p += 46 + nlen + elen + clen;
  }
  if (!entries.length && count > 0) throw new Error('This ZIP archive is damaged (no readable entries).');
  return { entries, comment, truncated };
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();

export const METHOD_NAMES = { 0: 'Stored', 8: 'Deflate', 9: 'Deflate64', 12: 'BZIP2', 14: 'LZMA', 93: 'Zstandard', 95: 'XZ', 98: 'PPMd', 99: 'AES-encrypted' };

/** Why an entry can't be extracted, or null. */
export function unsupportedReason(entry) {
  if (entry.encrypted) return 'Password-protected — encrypted entries can’t be extracted in the browser.';
  if (entry.method !== 0 && entry.method !== 8) return `Uses ${METHOD_NAMES[entry.method] || `method ${entry.method}`} compression, which isn’t supported here.`;
  return null;
}

/** Extract one entry to a Blob, verifying size and CRC-32. */
export async function extractEntry(file, entry, type = '') {
  const why = unsupportedReason(entry);
  if (why) throw new Error(`${entry.path}: ${why}`);
  const lh = new DataView(await file.slice(entry.offset, entry.offset + 30).arrayBuffer());
  if (lh.byteLength < 30 || lh.getUint32(0, true) !== 0x04034b50) throw new Error(`${entry.path}: damaged local header.`);
  const start = entry.offset + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
  const raw = file.slice(start, start + entry.csize);
  let stream = raw.stream();
  if (entry.method === 8) stream = stream.pipeThrough(new DecompressionStream('deflate-raw'));
  // Verify CRC and guard against size lies (zip bombs) while streaming.
  let crc = 0xffffffff;
  let total = 0;
  const limit = entry.usize;
  const check = new TransformStream({
    transform(chunk, ctl) {
      total += chunk.length;
      if (total > limit) throw new Error(`${entry.path}: data is larger than the archive says — the file may be damaged or malicious.`);
      for (let i = 0; i < chunk.length; i++) crc = CRC_TABLE[(crc ^ chunk[i]) & 0xff] ^ (crc >>> 8);
      ctl.enqueue(chunk);
    },
    flush() {
      if (total !== limit) throw new Error(`${entry.path}: size mismatch — the archive is damaged.`);
      if (((crc ^ 0xffffffff) >>> 0) !== entry.crc) throw new Error(`${entry.path}: checksum mismatch — the archive is damaged.`);
    },
  });
  try {
    const blob = await new Response(stream.pipeThrough(check)).blob();
    return type ? new Blob([blob], { type }) : blob;
  } catch (e) {
    if (e && /mismatch|larger than|damaged/.test(e.message)) throw e;
    throw new Error(`${entry.path}: could not decompress (${(e && e.message) || e}).`);
  }
}

const MIME = { txt: 'text/plain', html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', xml: 'application/xml', csv: 'text/csv', md: 'text/markdown',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', ico: 'image/x-icon', avif: 'image/avif',
  pdf: 'application/pdf', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', zip: 'application/zip' };
export const mimeFor = (name) => MIME[(name.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';
