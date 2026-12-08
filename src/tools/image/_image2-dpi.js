// Lossless DPI editing: JPEG (JFIF density + EXIF X/YResolution) and PNG (pHYs). No pixel re-encoding.
import { crc32 } from './_image2-common.js';
import { parseTiffFull, jpegSegments, ascii } from './_image2-exif.js';

export const isJpeg = (u8) => u8[0] === 0xff && u8[1] === 0xd8;
export const isPng = (u8) => u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47;

/** Read the current DPI: { x, y, source } or null. */
export function readDpi(u8) {
  if (isJpeg(u8)) {
    let jfif = null, exif = null;
    for (const s of jpegSegments(u8)) {
      const d = s.data;
      if (s.marker === 0xe0 && ascii(d, 0, 5) === 'JFIF\0' && d[7] === 1) jfif = { x: (d[8] << 8) | d[9], y: (d[10] << 8) | d[11], source: 'JFIF' };
      if (s.marker === 0xe0 && ascii(d, 0, 5) === 'JFIF\0' && d[7] === 2) jfif = { x: Math.round(((d[8] << 8) | d[9]) * 2.54), y: Math.round(((d[10] << 8) | d[11]) * 2.54), source: 'JFIF' };
      if (s.marker === 0xe1 && ascii(d, 0, 6) === 'Exif\0\0') {
        const t = parseTiffFull(d.subarray(6));
        const xr = t && t.ifd0.XResolution, unit = t && t.ifd0.ResolutionUnit;
        if (xr && xr.v) { const k = unit === 3 ? 2.54 : 1; exif = { x: Math.round(xr.v * k), y: Math.round((t.ifd0.YResolution ? t.ifd0.YResolution.v : xr.v) * k), source: 'EXIF' }; }
      }
      if (s.marker === 0xda) break;
    }
    return exif || jfif;
  }
  if (isPng(u8)) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let p = 8;
    while (p + 12 <= u8.length) {
      const len = dv.getUint32(p), type = ascii(u8, p + 4, 4);
      if (type === 'pHYs' && u8[p + 16] === 1) return { x: Math.round(dv.getUint32(p + 8) * 0.0254), y: Math.round(dv.getUint32(p + 12) * 0.0254), source: 'pHYs' };
      if (type === 'IDAT' || type === 'IEND') break;
      p += 12 + len;
    }
  }
  return null;
}

/** Set JPEG DPI: update/insert JFIF APP0 and patch EXIF IFD0 resolution in place. Returns a new Uint8Array. */
export function setJpegDpi(src, dpi) {
  const d = Math.max(1, Math.min(65535, Math.round(dpi)));
  const u8 = src.slice();
  const segs = jpegSegments(u8);
  // EXIF: overwrite IFD0 XResolution/YResolution (RATIONAL) and ResolutionUnit (SHORT) in place.
  for (const s of segs) {
    if (s.marker === 0xda) break;
    if (s.marker !== 0xe1 || ascii(s.data, 0, 6) !== 'Exif\0\0') continue;
    const base = s.start + 4 + 6; // absolute offset of TIFF header
    const t = parseTiffFull(u8.subarray(base, s.start + 2 + s.len));
    if (!t) continue;
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    for (const e of t.entries) {
      if (e.ifd !== t.ifd0) continue;
      if ((e.name === 'XResolution' || e.name === 'YResolution') && e.type === 5 && e.count === 1) {
        dv.setUint32(base + e.valueOffset, d, t.le); dv.setUint32(base + e.valueOffset + 4, 1, t.le);
      } else if (e.name === 'ResolutionUnit' && e.type === 3) {
        dv.setUint16(base + e.entryOffset + 8, 2, t.le);
      }
    }
  }
  // JFIF.
  const jfif = segs.find((s) => s.marker === 0xe0 && ascii(s.data, 0, 5) === 'JFIF\0');
  if (jfif) {
    const o = jfif.start + 4;
    u8[o + 7] = 1;
    u8[o + 8] = d >> 8; u8[o + 9] = d & 255;
    u8[o + 10] = d >> 8; u8[o + 11] = d & 255;
    return u8;
  }
  const app0 = new Uint8Array([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, d >> 8, d & 255, d >> 8, d & 255, 0x00, 0x00]);
  const out = new Uint8Array(u8.length + app0.length);
  out.set(u8.subarray(0, 2), 0);
  out.set(app0, 2);
  out.set(u8.subarray(2), 2 + app0.length);
  return out;
}

/** Set PNG DPI via a pHYs chunk (replacing any existing one), placed right after IHDR. */
export function setPngDpi(u8, dpi) {
  const ppm = Math.round(dpi / 0.0254);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const parts = [u8.subarray(0, 8)];
  let p = 8, inserted = false;
  const chunk = new Uint8Array(21);
  const cdv = new DataView(chunk.buffer);
  cdv.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // 'pHYs'
  cdv.setUint32(8, ppm); cdv.setUint32(12, ppm); chunk[16] = 1;
  cdv.setUint32(17, crc32(chunk, 4, 17));
  while (p + 12 <= u8.length) {
    const len = dv.getUint32(p), type = ascii(u8, p + 4, 4);
    const end = p + 12 + len;
    if (type !== 'pHYs') parts.push(u8.subarray(p, end));
    if (type === 'IHDR' && !inserted) { parts.push(chunk); inserted = true; }
    p = end;
    if (type === 'IEND') break;
  }
  if (!inserted) throw new Error('This PNG has no IHDR chunk (file may be damaged).');
  const total = parts.reduce((s, x) => s + x.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const x of parts) { out.set(x, o); o += x.length; }
  return out;
}
