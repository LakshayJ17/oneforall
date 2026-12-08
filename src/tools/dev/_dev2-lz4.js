// LZ4 frame format decoder (https://github.com/lz4/lz4/blob/dev/doc/lz4_Frame_format.md), used for Arrow IPC / Feather v2
// buffers. Handles linked and independent blocks, uncompressed blocks, optional checksums (not verified), and concatenated frames.
export function lz4FrameDecode(src) {
  let out = new Uint8Array(Math.max(1024, src.length * 4)); let len = 0;
  const need = (n) => { if (len + n <= out.length) return; let cap = out.length * 2; while (cap < len + n) cap *= 2; const o = new Uint8Array(cap); o.set(out.subarray(0, len)); out = o; };
  const u32 = (i) => (src[i] | (src[i + 1] << 8) | (src[i + 2] << 16) | (src[i + 3] << 24)) >>> 0;
  let p = 0;
  while (p < src.length) {
    const magic = u32(p);
    if (magic >= 0x184d2a50 && magic <= 0x184d2a5f) { p += 8 + u32(p + 4); continue; } // skippable frame
    if (magic !== 0x184d2204) throw new Error('Not an LZ4 frame (bad magic number).');
    const flg = src[p + 4]; p += 6; // FLG, BD
    if ((flg >> 6) !== 1) throw new Error('Unsupported LZ4 frame version.');
    if (flg & 0x08) p += 8; // content size
    if (flg & 0x01) p += 4; // dictionary id
    p += 1; // header checksum
    for (;;) {
      const raw = u32(p); p += 4;
      if (raw === 0) break; // end mark
      const size = raw & 0x7fffffff;
      if (p + size > src.length) throw new Error('Truncated LZ4 frame.');
      if (raw & 0x80000000) { need(size); out.set(src.subarray(p, p + size), len); len += size; } else {
        const end = p + size;
        for (let i = p; i < end;) {
          const token = src[i++];
          let lit = token >> 4;
          if (lit === 15) { let b; do { b = src[i++]; lit += b; } while (b === 255); }
          need(lit); out.set(src.subarray(i, i + lit), len); len += lit; i += lit;
          if (i >= end) break;
          const off = src[i] | (src[i + 1] << 8); i += 2;
          if (!off || off > len) throw new Error('Corrupt LZ4 data (bad match offset).');
          let ml = token & 15;
          if (ml === 15) { let b; do { b = src[i++]; ml += b; } while (b === 255); }
          ml += 4; need(ml);
          for (let k = 0, s = len - off; k < ml; k++) out[len++] = out[s + k];
        }
      }
      p += size;
      if (flg & 0x10) p += 4; // block checksum
    }
    if (flg & 0x04) p += 4; // content checksum
  }
  return out.slice(0, len);
}
