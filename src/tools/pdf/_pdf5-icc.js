// A compact ICC v2.1 sRGB display profile, generated in code (no third-party profile bytes needed).
// Primaries are the D50-adapted (Bradford) sRGB values from IEC 61966-2-1; the tone curve is the sRGB
// piecewise function sampled at 1024 points.

const enc = new TextEncoder();

function s15(v) { return Math.round(v * 65536) | 0; }

export function srgbIcc() {
  const tags = [];
  const desc = 'sRGB IEC61966-2.1';
  // --- tag payloads
  const descData = (() => {
    const ascii = enc.encode(desc + '\0');
    const b = new Uint8Array(12 + ascii.length + 4 + 4 + 2 + 1 + 67);
    const dv = new DataView(b.buffer);
    b.set(enc.encode('desc'), 0);
    dv.setUint32(8, ascii.length);
    b.set(ascii, 12);
    return b; // unicode/scriptcode parts are all zero
  })();
  const textData = (s) => { const t = enc.encode(s + '\0'); const b = new Uint8Array(8 + t.length); b.set(enc.encode('text'), 0); b.set(t, 8); return b; };
  const xyz = (x, y, z) => { const b = new Uint8Array(20); const dv = new DataView(b.buffer); b.set(enc.encode('XYZ '), 0); dv.setInt32(8, s15(x)); dv.setInt32(12, s15(y)); dv.setInt32(16, s15(z)); return b; };
  const curve = (() => {
    const n = 1024;
    const b = new Uint8Array(12 + n * 2);
    const dv = new DataView(b.buffer);
    b.set(enc.encode('curv'), 0);
    dv.setUint32(8, n);
    for (let i = 0; i < n; i++) {
      const v = i / (n - 1);
      const lin = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      dv.setUint16(12 + i * 2, Math.round(lin * 65535));
    }
    return b;
  })();
  tags.push(['desc', descData]);
  tags.push(['cprt', textData('No copyright, use freely')]);
  tags.push(['wtpt', xyz(0.9505, 1.0, 1.0891)]);
  tags.push(['rXYZ', xyz(0.4360747, 0.2225045, 0.0139322)]);
  tags.push(['gXYZ', xyz(0.3850649, 0.7168786, 0.0971045)]);
  tags.push(['bXYZ', xyz(0.1430804, 0.0606169, 0.7141733)]);
  tags.push(['rTRC', curve]);
  tags.push(['gTRC', curve]); // shared data
  tags.push(['bTRC', curve]);

  // --- layout
  const tableSize = 4 + tags.length * 12;
  let off = 128 + tableSize;
  const placed = new Map();
  const entries = [];
  const blobs = [];
  for (const [sig, data] of tags) {
    let at = placed.get(data);
    if (at == null) {
      off = (off + 3) & ~3;
      at = off;
      placed.set(data, at);
      blobs.push([at, data]);
      off += data.length;
    }
    entries.push([sig, at, data.length]);
  }
  const size = (off + 3) & ~3;
  const out = new Uint8Array(size);
  const dv = new DataView(out.buffer);
  // --- header
  dv.setUint32(0, size);
  dv.setUint32(8, 0x02100000);
  out.set(enc.encode('mntr'), 12);
  out.set(enc.encode('RGB '), 16);
  out.set(enc.encode('XYZ '), 20);
  const d = new Date();
  [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()].forEach((v, i) => dv.setUint16(24 + i * 2, v));
  out.set(enc.encode('acsp'), 36);
  dv.setUint32(64, 0); // perceptual
  dv.setInt32(68, s15(0.9642)); dv.setInt32(72, s15(1.0)); dv.setInt32(76, s15(0.8249));
  // --- tag table
  dv.setUint32(128, tags.length);
  entries.forEach(([sig, at, len], i) => {
    out.set(enc.encode(sig), 132 + i * 12);
    dv.setUint32(136 + i * 12, at);
    dv.setUint32(140 + i * 12, len);
  });
  for (const [at, data] of blobs) out.set(data, at);
  return out;
}

/** Minimal sanity check of an ICC profile header. → { ok, version, cls, space, size, reason } */
export function iccInfo(bytes) {
  if (!bytes || bytes.length < 132) return { ok: false, reason: 'too short' };
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const str = (o) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  const size = dv.getUint32(0);
  const version = `${bytes[8]}.${bytes[9] >> 4}`;
  const info = { size, version, major: bytes[8], minor: bytes[9] >> 4, cls: str(12), space: str(16).trim(), pcs: str(20).trim() };
  if (str(36) !== 'acsp') return { ...info, ok: false, reason: 'missing acsp signature' };
  if (size !== bytes.length) return { ...info, ok: false, reason: `declared size ${size} ≠ actual ${bytes.length}` };
  return { ...info, ok: true };
}
