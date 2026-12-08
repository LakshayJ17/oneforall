// Archive helpers: libarchive.js (RAR, 7z, TAR, GZ/BZ2/XZ/ZST, ISO, CAB, CPIO, ZIP...) reading, and an own TAR (ustar + PAX) writer.

let libP;
/** libarchive.js with an explicit worker URL (Vite builds the module worker and emits libarchive.wasm next to it). */
export function getLibarchive() {
  if (!libP) {
    libP = Promise.all([import('libarchive.js'), import('libarchive.js/dist/worker-bundle.js?worker&url')]).then(([m, w]) => {
      m.Archive.init({ workerUrl: w.default });
      return m.Archive;
    });
    libP.catch(() => { libP = null; });
  }
  return libP;
}

export function archiveKind(name, head) {
  const b = head;
  const ascii = (o, n) => String.fromCharCode(...b.subarray(o, o + n));
  if (ascii(0, 4) === 'Rar!') return b[6] === 1 ? 'RAR 5' : 'RAR 4';
  if (b[0] === 0x37 && b[1] === 0x7a && b[2] === 0xbc && b[3] === 0xaf) return '7-Zip';
  if (b[0] === 0x50 && b[1] === 0x4b) return 'ZIP';
  if (b[0] === 0x1f && b[1] === 0x8b) return /\.(tgz|tar\.gz)$/i.test(name) ? 'TAR.GZ' : 'GZIP';
  if (ascii(0, 3) === 'BZh') return /\.(tbz2?|tar\.bz2)$/i.test(name) ? 'TAR.BZ2' : 'BZIP2';
  if (b[0] === 0xfd && ascii(1, 4) === '7zXZ') return /\.(txz|tar\.xz)$/i.test(name) ? 'TAR.XZ' : 'XZ';
  if (b[0] === 0x28 && b[1] === 0xb5 && b[2] === 0x2f && b[3] === 0xfd) return /\.(tzst|tar\.zst)$/i.test(name) ? 'TAR.ZST' : 'Zstandard';
  if (ascii(0, 4) === 'MSCF') return 'CAB';
  if (b[0] === 0x04 && b[1] === 0x22 && b[2] === 0x4d && b[3] === 0x18) return 'LZ4';
  if (ascii(0, 4) === 'LZIP') return 'LZ';
  if (b[0] === 0x1f && b[1] === 0x9d) return 'Z';
  if (b[0] === 0x5d && b[1] === 0 && b[2] === 0 && /\.(lzma|tlz)$/i.test(name)) return 'LZMA';
  if (b.length > 262 && ascii(257, 5) === 'ustar') return 'TAR';
  if (ascii(0, 6) === '070707' || ascii(0, 6) === '070701' || ascii(0, 6) === '070702' || (b[0] === 0xc7 && b[1] === 0x71)) return 'CPIO';
  if (ascii(0, 8) === '!<arch>\n') return 'AR / DEB';
  if (ascii(0, 4) === 'xar!') return 'XAR / PKG';
  if (b[0] === 0xed && b[1] === 0xab && b[2] === 0xee && b[3] === 0xdb) return 'RPM';
  if (/\.iso$/i.test(name)) return 'ISO';
  if (/\.tar$/i.test(name)) return 'TAR';
  if (/\.lzh|\.lha$/i.test(name)) return 'LHA';
  return (name.split('.').pop() || '').toUpperCase() || 'Archive';
}

/** Does this 512-byte block look like a TAR header (ustar magic or a valid v7 checksum)? */
export function looksLikeTar(b) {
  if (b.length < 512) return false;
  if (String.fromCharCode(...b.subarray(257, 262)) === 'ustar') return true;
  const stored = parseInt(String.fromCharCode(...b.subarray(148, 156)).replace(/[^0-7]/g, ''), 8);
  if (!Number.isFinite(stored) || !b[0]) return false;
  let sum = 0;
  for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : b[i];
  return sum === stored;
}

let workerUrlP;
/** Decompress a single .gz (native), .bz2 or .xz (own decoders in a worker) file → Uint8Array. */
export async function decompressSingle(file, kind, onProgress) {
  if (kind === 'gzip') {
    try {
      const s = file.stream().pipeThrough(new DecompressionStream('gzip'));
      return new Uint8Array(await new Response(s).arrayBuffer());
    } catch (e) {
      throw new Error(`"${file.name}" is not a valid gzip file or is damaged (${(e && e.message) || e}).`);
    }
  }
  if (kind !== 'bzip2' && kind !== 'xz') throw new Error(`${kind} files are not supported.`);
  if (!workerUrlP) workerUrlP = import('./_docs2-decomp-worker.js?worker&url').then((m) => m.default);
  const url = await workerUrlP;
  const buf = await file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const w = new Worker(url, { type: 'module' });
    w.onmessage = (e) => {
      const m = e.data;
      if (m.progress != null) { if (onProgress) onProgress(m.progress); return; }
      w.terminate();
      if (m.error) reject(new Error(`"${file.name}": ${m.error}`)); else resolve(new Uint8Array(m.done));
    };
    w.onerror = (e) => { w.terminate(); reject(new Error(`Decompression failed: ${e.message || 'worker error'}`)); };
    w.postMessage({ kind, buf }, [buf]);
  });
}

const SINGLE_KIND = { GZIP: 'gzip', 'TAR.GZ': 'gzip', BZIP2: 'bzip2', 'TAR.BZ2': 'bzip2', XZ: 'xz', 'TAR.XZ': 'xz' };
const NO_DECRYPT = { 'RAR 4': 'RAR', 'RAR 5': 'RAR', '7-Zip': '7-Zip' };

/**
 * Open an archive. Returns { archive, entries: [{ path, name, size, lastModified, cf? , file? }], encrypted, kind, single, note }.
 * Single compressed files (.gz/.bz2/.xz) are decompressed here; if the result is a TAR it is opened as one.
 * Options: { password, onProgress }.
 */
export async function openArchive(file, { password = '', onProgress } = {}) {
  const head = new Uint8Array(await file.slice(0, 512).arrayBuffer());
  let kind = archiveKind(file.name, head);
  if (kind === 'Zstandard' || kind === 'TAR.ZST') throw new Error('Zstandard (.zst) compression is not supported in the browser yet. Decompress it with "zstd -d" or 7-Zip first.');
  let src = file;
  if (SINGLE_KIND[kind]) {
    const data = await decompressSingle(file, SINGLE_KIND[kind], onProgress);
    const inner = file.name.replace(/\.(t?gz|tbz2?|bz2|t?xz|gzip)$/i, (m) => (/^\.t/i.test(m) ? '.tar' : '')) || 'file';
    if (looksLikeTar(data.subarray(0, 512))) {
      src = new File([data], /\.tar$/i.test(inner) ? inner : `${inner}.tar`, { lastModified: file.lastModified });
      kind = `TAR.${SINGLE_KIND[kind] === 'gzip' ? 'GZ' : SINGLE_KIND[kind] === 'bzip2' ? 'BZ2' : 'XZ'}`;
    } else {
      const name = inner.split('/').pop() || 'file';
      const f = new File([data], name, { lastModified: file.lastModified });
      return { archive: null, entries: [{ path: name, name, size: f.size, lastModified: file.lastModified, file: f }], encrypted: false, kind: kind.replace('TAR.', ''), single: true };
    }
  }
  const Archive = await getLibarchive();
  let archive;
  try {
    archive = await Archive.open(src);
  } catch (e) {
    throw new Error(`"${file.name}" could not be opened as an archive (${(e && e.message) || e}).`);
  }
  if (password) { try { await archive.usePassword(password); } catch { /* ignored */ } }
  let list;
  try {
    list = await archive.getFilesArray();
  } catch (e) {
    await archive.close().catch(() => {});
    const m = (e && e.message) || String(e);
    if (/passphrase|encrypt|password/i.test(m)) throw Object.assign(new Error(NO_DECRYPT[kind] ? `This ${NO_DECRYPT[kind]} archive encrypts its file names. Encrypted ${NO_DECRYPT[kind]} archives can't be decrypted in the browser; use 7-Zip or WinRAR.` : 'This archive is password-protected (including its file names). Enter the password to open it.'), { needsPassword: !NO_DECRYPT[kind] });
    if (/Unrecognized archive format/i.test(m)) throw new Error(`"${file.name}" is not an archive format that can be read here.`);
    throw new Error(`"${file.name}" could not be read: ${m}`);
  }
  let encrypted = null;
  try { encrypted = await archive.hasEncryptedData(); } catch { /* unknown */ }
  const entries = list.map(({ file: cf, path }) => ({ path: `${path}${cf.name}`, name: cf.name, size: cf.size, lastModified: cf.lastModified, cf }));
  if (!entries.length) {
    await archive.close().catch(() => {});
    if (/^(LZ4|LZMA|Z|LZ)$/.test(kind)) throw new Error(`Single ${kind}-compressed files can't be unpacked here (only TAR archives compressed with ${kind}).`);
    throw new Error(`No files were found in "${file.name}". It may be empty, damaged, or not an archive.`);
  }
  const note = encrypted && NO_DECRYPT[kind] ? `This ${NO_DECRYPT[kind]} archive is encrypted. Encrypted ${NO_DECRYPT[kind]} files can't be decrypted in the browser (only encrypted ZIP files can); use 7-Zip or WinRAR for those.` : '';
  return { archive, entries, encrypted: !!encrypted, kind, single: false, note, noDecrypt: !!NO_DECRYPT[kind] };
}

/** Is this an OS metadata entry (macOS resource forks, Finder/Windows thumbnails)? */
export const isJunkPath = (p) => /(^|\/)(__MACOSX\/|\._[^/]*$|\.DS_Store$|Thumbs\.db$|desktop\.ini$)/i.test(p);

/** Extract one entry → File (named by its path's last component). */
export async function extractEntry(entry) {
  if (entry.file) return entry.file;
  const f = await entry.cf.extract();
  return new File([f], entry.name, { lastModified: f.lastModified || Date.now() });
}

/** Extract all entries; returns [{ path, file }]. NOTE: libarchive closes its worker afterwards. */
export async function extractAll(opened) {
  if (!opened.archive) return opened.entries.map((e) => ({ path: e.path, file: e.file }));
  const tree = await opened.archive.extractFiles();
  const out = [];
  const walk = (node, prefix) => {
    for (const [k, v] of Object.entries(node)) {
      if (v instanceof File) out.push({ path: `${prefix}${k}`, file: v });
      else if (v && typeof v === 'object') walk(v, `${prefix}${k}/`);
    }
  };
  walk(tree, '');
  return out;
}

/** Close the libarchive worker (safe to call twice). */
export async function closeArchive(opened) {
  if (opened && opened.archive) { try { await opened.archive.close(); } catch { /* ignore */ } }
}

/** Make an archive path safe for writing: no absolute paths, "..", drive letters or control characters. */
export function safeArchivePath(p) {
  const parts = String(p).replace(/\\/g, '/').split('/')
    .map((s) => s.replace(/[\u0000-\u001f\u007f]/g, '').trim())
    .filter((s) => s && s !== '.' && s !== '..');
  if (parts.length && /^[a-zA-Z]:$/.test(parts[0])) parts.shift();
  return parts.join('/');
}

/* ------------------------------------------------------------------ */
/* TAR writer (POSIX ustar, PAX extended headers for long/Unicode names or > 8 GiB files) */
/* ------------------------------------------------------------------ */

const enc = new TextEncoder();
function octal(n, width) {
  // width includes the trailing NUL
  return n.toString(8).padStart(width - 1, '0').slice(-(width - 1)) + '\0';
}
function writeStr(buf, off, len, s) {
  const b = typeof s === 'string' ? enc.encode(s) : s;
  buf.set(b.subarray(0, len), off);
}
function header({ name, prefix = '', size = 0, mtime, mode, type = '0', uname = 'user', gname = 'user' }) {
  const h = new Uint8Array(512);
  writeStr(h, 0, 100, name);
  writeStr(h, 100, 8, octal(mode, 8));
  writeStr(h, 108, 8, octal(0, 8));
  writeStr(h, 116, 8, octal(0, 8));
  writeStr(h, 124, 12, octal(size, 12));
  writeStr(h, 136, 12, octal(Math.max(0, Math.floor(mtime)), 12));
  writeStr(h, 148, 8, '        ');
  h[156] = type.charCodeAt(0);
  writeStr(h, 257, 6, 'ustar\0');
  writeStr(h, 263, 2, '00');
  writeStr(h, 265, 32, uname);
  writeStr(h, 297, 32, gname);
  writeStr(h, 329, 8, octal(0, 8));
  writeStr(h, 337, 8, octal(0, 8));
  writeStr(h, 345, 155, prefix);
  let sum = 0;
  for (let i = 0; i < 512; i++) sum += h[i];
  writeStr(h, 148, 8, `${sum.toString(8).padStart(6, '0')}\0 `);
  return h;
}
function paxRecord(key, value) {
  const body = ` ${key}=${value}\n`;
  const bodyLen = enc.encode(body).length;
  let len = bodyLen + String(bodyLen).length;
  if (String(len).length !== String(len - bodyLen).length) len = bodyLen + String(len).length;
  return `${len}${body}`;
}
/** Split a path into ustar prefix/name if possible (ASCII only, name ≤ 100, prefix ≤ 155). */
function splitUstar(path) {
  const b = enc.encode(path);
  if (b.length !== path.length) return null; // non-ASCII → PAX
  if (b.length <= 100) return { name: path, prefix: '' };
  for (let i = path.length - 1; i > 0; i--) {
    if (path[i] !== '/') continue;
    const prefix = path.slice(0, i); const name = path.slice(i + 1);
    if (prefix.length <= 155 && name.length <= 100 && name.length > 0) return { name, prefix };
  }
  return null;
}
const pad512 = (n) => (512 - (n % 512)) % 512;

/**
 * Build a TAR Blob. entries: [{ path, file?: Blob, dir?: boolean, mtime?: ms, mode? }]
 * Directories for every file's parent are added automatically.
 */
export function buildTar(entries) {
  const parts = [];
  const seenDirs = new Set();
  let total = 0;
  const push = (p) => { parts.push(p); total += p.size ?? p.length; };
  const addDir = (dir, mtime) => {
    if (!dir || seenDirs.has(dir)) return;
    const parent = dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : '';
    addDir(parent, mtime);
    seenDirs.add(dir);
    emit(`${dir}/`, null, mtime, 0o755, '5');
  };
  function emit(path, blob, mtimeMs, mode, type) {
    const size = blob ? blob.size : 0;
    const secs = Math.floor((mtimeMs || Date.now()) / 1000);
    const split = splitUstar(path);
    const needPax = !split || size > 0o77777777777;
    if (needPax) {
      let recs = paxRecord('path', path);
      if (size > 0o77777777777) recs += paxRecord('size', String(size));
      recs += paxRecord('mtime', String(secs));
      const data = enc.encode(recs);
      const shortName = enc.encode(`PaxHeader/${path.split('/').pop()}`).subarray(0, 99);
      push(header({ name: shortName, size: data.length, mtime: secs, mode: 0o644, type: 'x' }));
      push(data);
      if (pad512(data.length)) push(new Uint8Array(pad512(data.length)));
    }
    const fallbackName = split ? split : (() => {
      // Truncated ASCII fallback for readers without PAX support.
      const ascii = path.replace(/[^\x20-\x7e]/g, '_');
      return splitUstar(ascii) || { name: ascii.slice(-100), prefix: '' };
    })();
    push(header({ name: fallbackName.name, prefix: fallbackName.prefix, size: size > 0o77777777777 ? 0 : size, mtime: secs, mode, type }));
    if (blob && size) { push(blob); if (pad512(size)) push(new Uint8Array(pad512(size))); }
  }
  for (const e of entries) {
    const path = safeArchivePath(e.path);
    if (!path) continue;
    if (e.dir) { addDir(path, e.mtime); continue; }
    const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
    addDir(parent, e.mtime);
    emit(path, e.file, e.mtime || (e.file && e.file.lastModified), e.mode || 0o644, '0');
  }
  push(new Uint8Array(1024)); // end-of-archive: two zero blocks
  const rec = 10240;
  if (total % rec) push(new Uint8Array(rec - (total % rec)));
  return new Blob(parts, { type: 'application/x-tar' });
}

/** gzip a Blob with the browser's CompressionStream. */
export async function gzipBlob(blob, type = 'application/gzip') {
  const s = blob.stream().pipeThrough(new CompressionStream('gzip'));
  return new Blob([await new Response(s).arrayBuffer()], { type });
}
