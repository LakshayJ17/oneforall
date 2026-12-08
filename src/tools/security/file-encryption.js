// Encrypt / Decrypt File - AES-256-GCM, key from password via PBKDF2-HMAC-SHA256, streamed in 1 MiB chunks.
//
// File format "OFAENC" v1 (all integers big-endian) - see FORMAT_SPEC below, shown to the user so files are not locked to this site.
import { h, simpleTool, formatBytes } from '../../ui.js';
import { enc, dec, concat, randomBytes, deriveAesKey, needSubtle, passwordField, PBKDF2_ITERATIONS } from './_security-common.js';

export const MAGIC = enc.encode('OFAENC1\n');
export const HEADER = 42;
const CHUNK = 1024 * 1024;
const TAG = 16;

export const FORMAT_SPEC = `OFAENC format, version 1 (integers are big-endian)

Header, 42 bytes:
  0   8  magic "OFAENC1\\n"
  8   1  version = 1
  9   1  key derivation = 1 (PBKDF2-HMAC-SHA256)
  10  4  PBKDF2 iterations
  14  16 salt
  30  8  nonce prefix
  38  4  chunk size C (plaintext bytes per chunk)

Key  = PBKDF2-HMAC-SHA256(password as UTF-8 (NFC), salt, iterations) -> 32 bytes
Body = chunks of AES-256-GCM output, each C + 16 bytes (the last one may be shorter).
  Chunk i (from 0): nonce = nonce prefix || uint32(i)
                    additional data = the 42 header bytes || one byte: 1 for the last chunk, else 0
                    stored as ciphertext || 16-byte tag
Decrypted stream = uint16 name length || original file name (UTF-8) || file contents

Python (pip install cryptography):
  d = open(path, 'rb').read(); hdr = d[:42]
  it = int.from_bytes(d[10:14], 'big'); C = int.from_bytes(d[38:42], 'big')
  key = hashlib.pbkdf2_hmac('sha256', password.encode(), d[14:30], it, 32)
  body = d[42:]; parts = [body[i:i + C + 16] for i in range(0, len(body), C + 16)]
  out = b''.join(AESGCM(key).decrypt(d[30:38] + i.to_bytes(4, 'big'), p, hdr + bytes([i == len(parts) - 1]))
                 for i, p in enumerate(parts))
  n = int.from_bytes(out[:2], 'big'); name, data = out[2:2 + n].decode(), out[2 + n:]`;

async function isEncrypted(file) {
  if (file.size < HEADER + TAG) return false;
  const b = new Uint8Array(await file.slice(0, MAGIC.length).arrayBuffer());
  return MAGIC.every((v, i) => b[i] === v);
}

// Collects output chunks; folds them into Blobs regularly so large files do not sit in the JS heap.
function collector(type = 'application/octet-stream') {
  let parts = [];
  let pending = [];
  let pendingSize = 0;
  return {
    push(u8) { pending.push(u8); pendingSize += u8.byteLength; if (pendingSize >= 64 * CHUNK) this.fold(); },
    fold() { if (pending.length) { parts.push(new Blob(pending)); pending = []; pendingSize = 0; } },
    blob() { this.fold(); return new Blob(parts, { type }); },
  };
}

export async function encryptFile(file, password, onProgress, iterations = PBKDF2_ITERATIONS) {
  const subtle = needSubtle();
  const header = new Uint8Array(HEADER);
  header.set(MAGIC, 0); header[8] = 1; header[9] = 1;
  const dv = new DataView(header.buffer);
  dv.setUint32(10, iterations);
  header.set(randomBytes(16), 14);
  header.set(randomBytes(8), 30);
  dv.setUint32(38, CHUNK);
  const key = await deriveAesKey(password, header.subarray(14, 30), iterations);

  let nameBytes = enc.encode(file.name || 'file');
  if (nameBytes.length > 65535) nameBytes = nameBytes.subarray(0, 65535);
  const meta = new Uint8Array(2 + nameBytes.length);
  new DataView(meta.buffer).setUint16(0, nameBytes.length);
  meta.set(nameBytes, 2);

  const total = meta.length + file.size;
  const n = Math.max(1, Math.ceil(total / CHUNK));
  if (n > 0xffffffff) throw new Error('This file is too large to encrypt.');
  const out = collector();
  out.push(header);
  const nonce = new Uint8Array(12);
  nonce.set(header.subarray(30, 38), 0);
  const aad = new Uint8Array(HEADER + 1);
  aad.set(header, 0);
  for (let i = 0; i < n; i++) {
    const start = i * CHUNK;
    const end = Math.min(total, start + CHUNK);
    let plain;
    if (start < meta.length) {
      const fromMeta = meta.subarray(start, Math.min(meta.length, end));
      const fileEnd = Math.max(0, end - meta.length);
      plain = fileEnd > 0 ? concat(fromMeta, new Uint8Array(await file.slice(0, fileEnd).arrayBuffer())) : fromMeta;
    } else {
      plain = new Uint8Array(await file.slice(start - meta.length, end - meta.length).arrayBuffer());
    }
    new DataView(nonce.buffer).setUint32(8, i);
    aad[HEADER] = i === n - 1 ? 1 : 0;
    out.push(new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: aad }, key, plain)));
    if (onProgress) onProgress(end / total);
  }
  return out.blob();
}

export async function decryptFile(file, password, onProgress) {
  const subtle = needSubtle();
  const header = new Uint8Array(await file.slice(0, HEADER).arrayBuffer());
  if (header.length < HEADER || !MAGIC.every((v, i) => header[i] === v)) throw new Error(`${file.name} was not encrypted with this tool.`);
  if (header[8] !== 1 || header[9] !== 1) throw new Error(`${file.name} was made by a newer version of this tool.`);
  const dv = new DataView(header.buffer);
  const iterations = dv.getUint32(10);
  const chunk = dv.getUint32(38);
  if (iterations < 1000 || iterations > 50000000 || chunk < 1024 || chunk > 64 * 1024 * 1024) throw new Error(`${file.name}: the file header is damaged.`);
  const bodyLen = file.size - HEADER;
  if (bodyLen < TAG) throw new Error(`${file.name}: the file is incomplete.`);
  const key = await deriveAesKey(password, header.subarray(14, 30), iterations);
  const step = chunk + TAG;
  const n = Math.ceil(bodyLen / step);
  const nonce = new Uint8Array(12);
  nonce.set(header.subarray(30, 38), 0);
  const aad = new Uint8Array(HEADER + 1);
  aad.set(header, 0);
  const out = collector();
  let name = 'decrypted-file';
  let metaLeft = null; // bytes of name still to read (when the name spans chunks; only with tiny chunk sizes)
  let metaBuf = new Uint8Array(0);
  for (let i = 0; i < n; i++) {
    const ct = await file.slice(HEADER + i * step, Math.min(file.size, HEADER + (i + 1) * step)).arrayBuffer();
    new DataView(nonce.buffer).setUint32(8, i);
    aad[HEADER] = i === n - 1 ? 1 : 0;
    let plain;
    try {
      plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce, additionalData: aad }, key, ct));
    } catch {
      throw new Error(i === 0
        ? `Could not decrypt ${file.name}: wrong password, or the file was changed or damaged.`
        : `${file.name} is damaged or incomplete (part ${i + 1} of ${n} failed its integrity check). Nothing was saved.`);
    }
    if (metaLeft !== 0) {
      metaBuf = concat(metaBuf, plain);
      if (metaBuf.length < 2) continue;
      const len = new DataView(metaBuf.buffer).getUint16(0);
      if (metaBuf.length < 2 + len) { metaLeft = 1; continue; }
      try { name = dec.decode(metaBuf.subarray(2, 2 + len)) || name; } catch { /* keep default */ }
      plain = metaBuf.subarray(2 + len);
      metaLeft = 0;
      metaBuf = null;
    }
    out.push(plain);
    if (onProgress) onProgress((i + 1) / n);
  }
  if (metaLeft !== 0) throw new Error(`${file.name}: the file is incomplete.`);
  // Never let a stored name carry a path.
  name = name.replace(/[\\/\0]/g, '_');
  return { name, blob: out.blob() };
}

export async function mount(root) {
  const kinds = new WeakMap(); // File → 'enc' | 'dec'
  const pw = passwordField({ placeholder: 'Password', meter: true, generate: true, autocomplete: 'new-password' });
  const pw2 = passwordField({ placeholder: 'Type the password again', label: 'Confirm password', autocomplete: 'new-password' });
  const confirmWrap = h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Confirm password'), pw2.el);
  const summary = h('p', { class: 'sec-muted' });

  simpleTool(root, {
    accept: '*',
    multiple: true,
    reorder: false,
    dropLabel: 'Choose files to encrypt or decrypt',
    dropHint: 'Any file type, any size · encrypted files (.ofaenc) are detected automatically',
    actionLabel: 'Encrypt / Decrypt',
    describe: (f) => `${formatBytes(f.size)} · ${kinds.get(f) === 'dec' ? 'will be decrypted' : 'will be encrypted'}`,
    async onFiles(state) {
      for (const f of state.files) if (!kinds.has(f)) kinds.set(f, (await isEncrypted(f)) ? 'dec' : 'enc');
    },
    options(state) {
      const nEnc = state.files.filter((f) => kinds.get(f) !== 'dec').length;
      const nDec = state.files.length - nEnc;
      confirmWrap.hidden = !nEnc;
      summary.textContent = [nEnc ? `${nEnc} file${nEnc > 1 ? 's' : ''} to encrypt` : '', nDec ? `${nDec} file${nDec > 1 ? 's' : ''} to decrypt` : ''].filter(Boolean).join(' · ');
      return h('div', {},
        summary,
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Password'), pw.el),
        confirmWrap,
        nEnc ? h('div', { class: 'note warn' }, 'There is no way to recover a lost password. Without it the file cannot be opened by anyone, including us. Store the password somewhere safe.') : null,
        h('details', { class: 'sec-details' }, h('summary', {}, 'How it works & file format'),
          h('p', { class: 'sec-muted' }, `AES-256-GCM authenticated encryption. The key is derived from your password with PBKDF2-HMAC-SHA256 (${PBKDF2_ITERATIONS.toLocaleString()} iterations, random salt). The original file name is encrypted too. Any change to the encrypted file is detected when decrypting. The format is open, so the file can be decrypted without this site:`),
          h('pre', {}, FORMAT_SPEC)));
    },
    async run(state, status) {
      const password = pw.value;
      if (!password) throw new Error('Enter a password.');
      const toEnc = state.files.filter((f) => kinds.get(f) !== 'dec');
      if (toEnc.length && password !== pw2.value) throw new Error('The two passwords do not match.');
      const items = [];
      const total = state.files.reduce((s, f) => s + f.size, 0) || 1;
      let done = 0;
      for (const f of state.files) {
        const isDec = kinds.get(f) === 'dec';
        const prog = (frac) => status.progress((done + frac * f.size) / total, `${isDec ? 'Decrypting' : 'Encrypting'} ${f.name}...`);
        status.busy(`${isDec ? 'Decrypting' : 'Encrypting'} ${f.name}...`);
        if (isDec) {
          const r = await decryptFile(f, password, prog);
          items.push({ name: r.name, blob: r.blob, note: 'decrypted' });
        } else {
          items.push({ name: `${f.name}.ofaenc`, blob: await encryptFile(f, password, prog), note: 'encrypted · AES-256-GCM' });
        }
        done += f.size;
      }
      return { items, zipName: 'files.zip', title: items.length > 1 ? `${items.length} files ready` : (items[0].note === 'decrypted' ? 'File decrypted' : 'File encrypted') };
    },
  });
}
