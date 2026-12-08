// Minimal metadata reader + lossless stripper for JPEG, PNG and WEBP.

const TAGS = {
  0x010f: 'Make', 0x0110: 'Model', 0x0112: 'Orientation', 0x0131: 'Software', 0x0132: 'DateTime',
  0x013b: 'Artist', 0x8298: 'Copyright', 0x010e: 'ImageDescription',
  0x9003: 'DateTimeOriginal', 0xa434: 'LensModel', 0xa433: 'LensMake', 0x829a: 'ExposureTime', 0x829d: 'FNumber',
  0x8827: 'ISO', 0x920a: 'FocalLength', 0xa002: 'PixelXDimension', 0xa003: 'PixelYDimension', 0xa420: 'ImageUniqueID',
  0xa430: 'CameraOwnerName', 0xa431: 'BodySerialNumber',
};
const GPS_TAGS = { 1: 'GPSLatitudeRef', 2: 'GPSLatitude', 3: 'GPSLongitudeRef', 4: 'GPSLongitude', 5: 'GPSAltitudeRef', 6: 'GPSAltitude', 29: 'GPSDateStamp' };
const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

/** Parse a TIFF/EXIF block (starting at the "MM"/"II" header). Returns { tags, gps }. */
export function parseTiff(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const le = dv.getUint16(0) === 0x4949;
  if (!le && dv.getUint16(0) !== 0x4d4d) return null;
  const g16 = (o) => dv.getUint16(o, le);
  const g32 = (o) => dv.getUint32(o, le);
  const out = { tags: {}, gps: {} };
  const seen = new Set();
  function readVal(type, count, off) {
    const sz = (TYPE_SIZE[type] || 1) * count;
    const p = sz > 4 ? g32(off) : off;
    if (p + sz > u8.length) return undefined;
    if (type === 2) return new TextDecoder().decode(u8.subarray(p, p + count)).replace(/\0+$/, '').trim();
    const vals = [];
    for (let i = 0; i < Math.min(count, 32); i++) {
      if (type === 3) vals.push(g16(p + i * 2));
      else if (type === 4) vals.push(g32(p + i * 4));
      else if (type === 9) vals.push(dv.getInt32(p + i * 4, le));
      else if (type === 5) { const d = g32(p + i * 8 + 4); vals.push(d ? g32(p + i * 8) / d : 0); }
      else if (type === 10) { const d = dv.getInt32(p + i * 8 + 4, le); vals.push(d ? dv.getInt32(p + i * 8, le) / d : 0); }
      else vals.push(u8[p + i]);
    }
    return count === 1 ? vals[0] : vals;
  }
  function readIFD(off, names, target, depth = 0) {
    if (!off || off + 2 > u8.length || seen.has(off) || depth > 4) return;
    seen.add(off);
    const n = g16(off);
    for (let i = 0; i < n; i++) {
      const e = off + 2 + i * 12;
      if (e + 12 > u8.length) break;
      const tag = g16(e), type = g16(e + 2), count = g32(e + 4);
      if (tag === 0x8769) { readIFD(g32(e + 8), TAGS, out.tags, depth + 1); continue; }
      if (tag === 0x8825) { out.hasGpsIFD = true; readIFD(g32(e + 8), GPS_TAGS, out.gps, depth + 1); continue; }
      const name = names[tag];
      if (!name) continue;
      try { const v = readVal(type, count, e + 8); if (v !== undefined && v !== '') target[name] = v; } catch { /* skip bad entry */ }
    }
  }
  try { readIFD(g32(4), TAGS, out.tags); } catch { /* partial data is fine */ }
  return out;
}

function gpsToDecimal(v, ref) {
  if (!Array.isArray(v) || v.length < 3) return null;
  const d = v[0] + v[1] / 60 + v[2] / 3600;
  return (ref === 'S' || ref === 'W') ? -d : d;
}

/** Inspect metadata. Returns { format, exif:{tags,gps}|null, gpsDecimal, segments:[names], orientation }. */
export function inspect(u8) {
  const info = { format: 'unknown', exif: null, segments: [], orientation: 1 };
  if (u8[0] === 0xff && u8[1] === 0xd8) {
    info.format = 'jpeg';
    for (const s of jpegSegments(u8)) {
      const m = s.marker;
      if (m === 0xe1) {
        const body = u8.subarray(s.start + 4, s.end);
        if (ascii(body, 0, 6) === 'Exif\0\0') { info.segments.push('EXIF'); info.exif = parseTiff(body.subarray(6)); }
        else if (ascii(body, 0, 28).startsWith('http://ns.adobe.com/xap')) info.segments.push('XMP');
        else info.segments.push('APP1');
      } else if (m === 0xed) info.segments.push('IPTC / Photoshop');
      else if (m === 0xe2 && ascii(u8, s.start + 4, 11) === 'ICC_PROFILE') info.segments.includes('ICC color profile') || info.segments.push('ICC color profile');
      else if (m === 0xfe) info.segments.push('Comment');
    }
  } else if (u8[0] === 0x89 && ascii(u8, 1, 3) === 'PNG') {
    info.format = 'png';
    for (const c of pngChunks(u8)) {
      if (c.type === 'eXIf') { info.segments.push('EXIF'); info.exif = parseTiff(u8.subarray(c.start + 8, c.start + 8 + c.len)); }
      else if (['tEXt', 'zTXt', 'iTXt'].includes(c.type)) {
        const key = ascii(u8, c.start + 8, Math.min(c.len, 79)).split('\0')[0];
        info.segments.push(key.startsWith('XML:com.adobe.xmp') ? 'XMP' : `Text (${key})`);
      } else if (c.type === 'tIME') info.segments.push('Modification time');
      else if (c.type === 'iCCP') info.segments.push('ICC color profile');
    }
  } else if (ascii(u8, 0, 4) === 'RIFF' && ascii(u8, 8, 4) === 'WEBP') {
    info.format = 'webp';
    for (const c of riffChunks(u8)) {
      if (c.type === 'EXIF') {
        info.segments.push('EXIF');
        let body = u8.subarray(c.start + 8, c.start + 8 + c.len);
        if (ascii(body, 0, 6) === 'Exif\0\0') body = body.subarray(6);
        info.exif = parseTiff(body);
      } else if (c.type === 'XMP ') info.segments.push('XMP');
      else if (c.type === 'ICCP') info.segments.push('ICC color profile');
    }
  }
  if (info.exif) {
    info.orientation = info.exif.tags.Orientation || 1;
    const g = info.exif.gps;
    const lat = gpsToDecimal(g.GPSLatitude, g.GPSLatitudeRef);
    const lon = gpsToDecimal(g.GPSLongitude, g.GPSLongitudeRef);
    if (lat != null && lon != null && (lat || lon)) info.gpsDecimal = [lat, lon];
  }
  info.segments = [...new Set(info.segments)];
  return info;
}

/**
 * Remove privacy metadata without re-encoding pixels.
 * keepOrientation: re-insert a minimal EXIF with only the orientation tag (JPEG), so photos don't turn sideways.
 * keepICC: keep color profiles (recommended — they are not personal data).
 * Returns Uint8Array, or null if format unsupported.
 */
export function strip(u8, { keepOrientation = true, keepICC = true } = {}) {
  const info = inspect(u8);
  if (info.format === 'jpeg') {
    const parts = [u8.subarray(0, 2)];
    let inserted = false;
    const segs = jpegSegments(u8);
    const minimal = keepOrientation && info.orientation > 1 ? orientationApp1(info.orientation) : null;
    for (const s of segs) {
      const m = s.marker;
      if (m === 0xda) { // start of scan: copy the rest of the file verbatim
        if (minimal && !inserted) { parts.push(minimal); inserted = true; }
        parts.push(u8.subarray(s.start));
        break;
      }
      const isICC = m === 0xe2 && ascii(u8, s.start + 4, 11) === 'ICC_PROFILE';
      const drop = m === 0xe1 || m === 0xed || m === 0xfe || (m >= 0xe3 && m <= 0xec) || (m === 0xe2 && (!isICC || !keepICC)) || m === 0xef;
      if (drop) continue;
      parts.push(u8.subarray(s.start, s.end));
      if (m === 0xe0 && minimal && !inserted) { parts.push(minimal); inserted = true; }
    }
    return concat(parts);
  }
  if (info.format === 'png') {
    const parts = [u8.subarray(0, 8)];
    for (const c of pngChunks(u8)) {
      if (['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME'].includes(c.type)) continue;
      if (c.type === 'iCCP' && !keepICC) continue;
      parts.push(u8.subarray(c.start, c.start + 12 + c.len));
    }
    return concat(parts);
  }
  if (info.format === 'webp') {
    const chunks = [];
    for (const c of riffChunks(u8)) {
      if (c.type === 'EXIF' || c.type === 'XMP ') continue;
      if (c.type === 'ICCP' && !keepICC) continue;
      const raw = u8.slice(c.start, c.start + 8 + c.len + (c.len & 1));
      if (c.type === 'VP8X') raw[8] &= ~(0x08 | 0x04 | (keepICC ? 0 : 0x20)); // clear EXIF / XMP (/ICC) flags
      chunks.push(raw);
    }
    const body = concat(chunks);
    const out = new Uint8Array(12 + body.length);
    out.set(u8.subarray(0, 12));
    new DataView(out.buffer).setUint32(4, 4 + body.length, true);
    out.set(body, 12);
    return out;
  }
  return null;
}

function orientationApp1(o) {
  // "Exif\0\0" + big-endian TIFF with one IFD entry (0x0112 SHORT = o)
  const tiff = [0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0];
  const body = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const len = body.length + 2;
  return new Uint8Array([0xff, 0xe1, len >> 8, len & 255, ...body]);
}

function jpegSegments(u8) {
  const segs = [];
  let p = 2;
  while (p + 4 <= u8.length) {
    if (u8[p] !== 0xff) break;
    let m = u8[p + 1];
    if (m === 0xff) { p++; continue; } // fill byte
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { segs.push({ marker: m, start: p, end: p + 2 }); p += 2; continue; }
    if (m === 0xd9) break;
    const len = (u8[p + 2] << 8) | u8[p + 3];
    segs.push({ marker: m, start: p, end: p + 2 + len });
    if (m === 0xda) break;
    p += 2 + len;
  }
  return segs;
}

function pngChunks(u8) {
  const out = [];
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let p = 8;
  while (p + 12 <= u8.length) {
    const len = dv.getUint32(p);
    const type = ascii(u8, p + 4, 4);
    out.push({ type, start: p, len });
    p += 12 + len;
    if (type === 'IEND') break;
  }
  return out;
}

function riffChunks(u8) {
  const out = [];
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let p = 12;
  while (p + 8 <= u8.length) {
    const type = ascii(u8, p, 4);
    const len = dv.getUint32(p + 4, true);
    out.push({ type, start: p, len });
    p += 8 + len + (len & 1);
  }
  return out;
}

function ascii(u8, off, n) {
  let s = '';
  for (let i = off; i < Math.min(u8.length, off + n); i++) s += String.fromCharCode(u8[i]);
  return s;
}

function concat(parts) {
  const n = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
