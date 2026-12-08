// Full-ish metadata reader: EXIF (IFD0/Exif/GPS/Interop/IFD1), JFIF, XMP, IPTC, ICC, PNG chunks, WEBP, GIF, TIFF, HEIC/AVIF.

const IFD0 = {
  0x0100: 'ImageWidth', 0x0101: 'ImageHeight', 0x0102: 'BitsPerSample', 0x0103: 'Compression', 0x0106: 'PhotometricInterpretation',
  0x010e: 'ImageDescription', 0x010f: 'Make', 0x0110: 'Model', 0x0111: 'StripOffsets', 0x0112: 'Orientation', 0x0115: 'SamplesPerPixel',
  0x0116: 'RowsPerStrip', 0x0117: 'StripByteCounts', 0x011a: 'XResolution', 0x011b: 'YResolution', 0x011c: 'PlanarConfiguration',
  0x0128: 'ResolutionUnit', 0x0131: 'Software', 0x0132: 'DateTime', 0x013b: 'Artist', 0x013c: 'HostComputer', 0x013e: 'WhitePoint',
  0x013f: 'PrimaryChromaticities', 0x0201: 'ThumbnailOffset', 0x0202: 'ThumbnailLength', 0x0211: 'YCbCrCoefficients',
  0x0212: 'YCbCrSubSampling', 0x0213: 'YCbCrPositioning', 0x0214: 'ReferenceBlackWhite', 0x02bc: 'XMLPacket', 0x4746: 'Rating', 0x4749: 'RatingPercent',
  0x8298: 'Copyright', 0x83bb: 'IPTC-NAA', 0x8773: 'ICCProfile', 0x9c9b: 'XPTitle', 0x9c9c: 'XPComment', 0x9c9d: 'XPAuthor', 0x9c9e: 'XPKeywords', 0x9c9f: 'XPSubject',
  0xa401: 'CustomRendered', 0xc4a5: 'PrintIM',
};
const EXIF = {
  0x829a: 'ExposureTime', 0x829d: 'FNumber', 0x8822: 'ExposureProgram', 0x8824: 'SpectralSensitivity', 0x8827: 'ISO', 0x8830: 'SensitivityType',
  0x8832: 'RecommendedExposureIndex', 0x9000: 'ExifVersion', 0x9003: 'DateTimeOriginal', 0x9004: 'DateTimeDigitized', 0x9010: 'OffsetTime',
  0x9011: 'OffsetTimeOriginal', 0x9012: 'OffsetTimeDigitized', 0x9101: 'ComponentsConfiguration', 0x9102: 'CompressedBitsPerPixel',
  0x9201: 'ShutterSpeedValue', 0x9202: 'ApertureValue', 0x9203: 'BrightnessValue', 0x9204: 'ExposureBiasValue', 0x9205: 'MaxApertureValue',
  0x9206: 'SubjectDistance', 0x9207: 'MeteringMode', 0x9208: 'LightSource', 0x9209: 'Flash', 0x920a: 'FocalLength', 0x9214: 'SubjectArea',
  0x927c: 'MakerNote', 0x9286: 'UserComment', 0x9290: 'SubSecTime', 0x9291: 'SubSecTimeOriginal', 0x9292: 'SubSecTimeDigitized',
  0xa000: 'FlashpixVersion', 0xa001: 'ColorSpace', 0xa002: 'PixelXDimension', 0xa003: 'PixelYDimension', 0xa004: 'RelatedSoundFile',
  0xa20e: 'FocalPlaneXResolution', 0xa20f: 'FocalPlaneYResolution', 0xa210: 'FocalPlaneResolutionUnit', 0xa215: 'ExposureIndex',
  0xa217: 'SensingMethod', 0xa300: 'FileSource', 0xa301: 'SceneType', 0xa302: 'CFAPattern', 0xa401: 'CustomRendered', 0xa402: 'ExposureMode',
  0xa403: 'WhiteBalance', 0xa404: 'DigitalZoomRatio', 0xa405: 'FocalLengthIn35mmFormat', 0xa406: 'SceneCaptureType', 0xa407: 'GainControl',
  0xa408: 'Contrast', 0xa409: 'Saturation', 0xa40a: 'Sharpness', 0xa40c: 'SubjectDistanceRange', 0xa420: 'ImageUniqueID',
  0xa430: 'CameraOwnerName', 0xa431: 'BodySerialNumber', 0xa432: 'LensSpecification', 0xa433: 'LensMake', 0xa434: 'LensModel',
  0xa435: 'LensSerialNumber', 0xa460: 'CompositeImage', 0xa500: 'Gamma',
};
const GPS = {
  0: 'GPSVersionID', 1: 'GPSLatitudeRef', 2: 'GPSLatitude', 3: 'GPSLongitudeRef', 4: 'GPSLongitude', 5: 'GPSAltitudeRef', 6: 'GPSAltitude',
  7: 'GPSTimeStamp', 8: 'GPSSatellites', 9: 'GPSStatus', 10: 'GPSMeasureMode', 11: 'GPSDOP', 12: 'GPSSpeedRef', 13: 'GPSSpeed',
  14: 'GPSTrackRef', 15: 'GPSTrack', 16: 'GPSImgDirectionRef', 17: 'GPSImgDirection', 18: 'GPSMapDatum', 19: 'GPSDestLatitudeRef',
  20: 'GPSDestLatitude', 21: 'GPSDestLongitudeRef', 22: 'GPSDestLongitude', 23: 'GPSDestBearingRef', 24: 'GPSDestBearing',
  25: 'GPSDestDistanceRef', 26: 'GPSDestDistance', 27: 'GPSProcessingMethod', 28: 'GPSAreaInformation', 29: 'GPSDateStamp',
  30: 'GPSDifferential', 31: 'GPSHPositioningError',
};
const INTEROP = { 1: 'InteropIndex', 2: 'InteropVersion' };

const ENUMS = {
  Orientation: { 1: 'Normal', 2: 'Mirrored horizontally', 3: 'Rotated 180°', 4: 'Mirrored vertically', 5: 'Mirrored + rotated 90° CCW', 6: 'Rotated 90° CW', 7: 'Mirrored + rotated 90° CW', 8: 'Rotated 90° CCW' },
  ResolutionUnit: { 1: 'None', 2: 'inches', 3: 'cm' },
  FocalPlaneResolutionUnit: { 1: 'None', 2: 'inches', 3: 'cm', 4: 'mm', 5: 'µm' },
  Compression: { 1: 'Uncompressed', 2: 'CCITT 1D', 3: 'CCITT Group 3', 4: 'CCITT Group 4', 5: 'LZW', 6: 'JPEG (old-style)', 7: 'JPEG', 8: 'Deflate', 32773: 'PackBits', 32946: 'Deflate' },
  PhotometricInterpretation: { 0: 'WhiteIsZero', 1: 'BlackIsZero', 2: 'RGB', 3: 'Palette', 4: 'Transparency mask', 5: 'CMYK', 6: 'YCbCr', 8: 'CIELab' },
  ExposureProgram: { 0: 'Not defined', 1: 'Manual', 2: 'Program AE', 3: 'Aperture priority', 4: 'Shutter priority', 5: 'Creative (slow speed)', 6: 'Action (high speed)', 7: 'Portrait', 8: 'Landscape' },
  MeteringMode: { 0: 'Unknown', 1: 'Average', 2: 'Center-weighted average', 3: 'Spot', 4: 'Multi-spot', 5: 'Multi-segment (pattern)', 6: 'Partial', 255: 'Other' },
  LightSource: { 0: 'Unknown', 1: 'Daylight', 2: 'Fluorescent', 3: 'Tungsten', 4: 'Flash', 9: 'Fine weather', 10: 'Cloudy', 11: 'Shade', 12: 'Daylight fluorescent', 13: 'Day white fluorescent', 14: 'Cool white fluorescent', 15: 'White fluorescent', 17: 'Standard light A', 18: 'Standard light B', 19: 'Standard light C', 20: 'D55', 21: 'D65', 22: 'D75', 23: 'D50', 24: 'ISO studio tungsten', 255: 'Other' },
  ColorSpace: { 1: 'sRGB', 2: 'Adobe RGB', 0xfffd: 'Wide gamut RGB', 0xfffe: 'ICC profile', 0xffff: 'Uncalibrated' },
  WhiteBalance: { 0: 'Auto', 1: 'Manual' },
  ExposureMode: { 0: 'Auto', 1: 'Manual', 2: 'Auto bracket' },
  SceneCaptureType: { 0: 'Standard', 1: 'Landscape', 2: 'Portrait', 3: 'Night', 4: 'Other' },
  GainControl: { 0: 'None', 1: 'Low gain up', 2: 'High gain up', 3: 'Low gain down', 4: 'High gain down' },
  Contrast: { 0: 'Normal', 1: 'Low', 2: 'High' },
  Saturation: { 0: 'Normal', 1: 'Low', 2: 'High' },
  Sharpness: { 0: 'Normal', 1: 'Soft', 2: 'Hard' },
  SubjectDistanceRange: { 0: 'Unknown', 1: 'Macro', 2: 'Close', 3: 'Distant' },
  SensingMethod: { 1: 'Not defined', 2: 'One-chip color area', 3: 'Two-chip color area', 4: 'Three-chip color area', 5: 'Color sequential area', 7: 'Trilinear', 8: 'Color sequential linear' },
  CustomRendered: { 0: 'Normal', 1: 'Custom', 2: 'HDR (no original saved)', 3: 'HDR (original saved)', 4: 'Original (for HDR)', 6: 'Panorama', 7: 'Portrait HDR', 8: 'Portrait' },
  YCbCrPositioning: { 1: 'Centered', 2: 'Co-sited' },
  PlanarConfiguration: { 1: 'Chunky', 2: 'Planar' },
  GPSAltitudeRef: { 0: 'Above sea level', 1: 'Below sea level' },
  SensitivityType: { 0: 'Unknown', 1: 'Standard output sensitivity', 2: 'Recommended exposure index', 3: 'ISO speed', 4: 'SOS + REI', 5: 'SOS + ISO', 6: 'REI + ISO', 7: 'SOS + REI + ISO' },
  CompositeImage: { 0: 'Unknown', 1: 'Not composite', 2: 'General composite', 3: 'Composite captured while shooting' },
};

const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };
const td = (u8, enc = 'utf-8') => new TextDecoder(enc).decode(u8);
const ascii = (u8, o, n) => { let s = ''; for (let i = 0; i < n && o + i < u8.length; i++) s += String.fromCharCode(u8[o + i]); return s; };

/**
 * Parse a TIFF structure (EXIF block or a whole TIFF file).
 * Returns { byteOrder, ifd0:{}, exif:{}, gps:{}, interop:{}, ifd1:{}, thumbnail: Uint8Array|null, offsets: { tag: absOffset } }.
 */
export function parseTiffFull(u8) {
  if (u8.length < 8) return null;
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const le = dv.getUint16(0) === 0x4949;
  if (!le && dv.getUint16(0) !== 0x4d4d) return null;
  if (dv.getUint16(2, le) !== 42) return null;
  const g16 = (o) => dv.getUint16(o, le);
  const g32 = (o) => dv.getUint32(o, le);
  const res = { byteOrder: le ? 'Little-endian (Intel)' : 'Big-endian (Motorola)', ifd0: {}, exif: {}, gps: {}, interop: {}, ifd1: {}, thumbnail: null, entries: [] };
  const seen = new Set();

  function readVal(type, count, valOff) {
    const size = (TYPE_SIZE[type] || 1) * count;
    const p = size > 4 ? g32(valOff) : valOff;
    if (p + size > u8.length || p < 0) return undefined;
    if (type === 2) return td(u8.subarray(p, p + count)).replace(/\0+$/, '').trim();
    if (type === 7 || type === 1 && count > 64) return u8.slice(p, p + Math.min(count, 65536));
    const n = Math.min(count, 256);
    const vals = [];
    for (let i = 0; i < n; i++) {
      switch (type) {
        case 1: vals.push(u8[p + i]); break;
        case 6: vals.push(dv.getInt8(p + i)); break;
        case 3: vals.push(g16(p + i * 2)); break;
        case 8: vals.push(dv.getInt16(p + i * 2, le)); break;
        case 4: case 13: vals.push(g32(p + i * 4)); break;
        case 9: vals.push(dv.getInt32(p + i * 4, le)); break;
        case 5: { const nu = g32(p + i * 8), de = g32(p + i * 8 + 4); vals.push({ n: nu, d: de, v: de ? nu / de : 0 }); break; }
        case 10: { const nu = dv.getInt32(p + i * 8, le), de = dv.getInt32(p + i * 8 + 4, le); vals.push({ n: nu, d: de, v: de ? nu / de : 0 }); break; }
        case 11: vals.push(dv.getFloat32(p + i * 4, le)); break;
        case 12: vals.push(dv.getFloat64(p + i * 8, le)); break;
        default: vals.push(u8[p + i]);
      }
    }
    return count === 1 ? vals[0] : vals;
  }

  function readIFD(off, names, target, depth) {
    if (!off || off + 2 > u8.length || seen.has(off) || depth > 5) return 0;
    seen.add(off);
    const n = g16(off);
    if (n > 1000) return 0;
    for (let i = 0; i < n; i++) {
      const e = off + 2 + i * 12;
      if (e + 12 > u8.length) break;
      const tag = g16(e), type = g16(e + 2), count = g32(e + 4);
      if (tag === 0x8769) { readIFD(g32(e + 8), EXIF, res.exif, depth + 1); continue; }
      if (tag === 0x8825) { readIFD(g32(e + 8), GPS, res.gps, depth + 1); continue; }
      if (tag === 0xa005) { readIFD(g32(e + 8), INTEROP, res.interop, depth + 1); continue; }
      const name = names[tag] || `Tag 0x${tag.toString(16).padStart(4, '0')}`;
      try {
        const v = readVal(type, count, e + 8);
        if (v !== undefined && v !== '') target[name] = v;
        res.entries.push({ name, tag, type, count, entryOffset: e, valueOffset: (TYPE_SIZE[type] || 1) * count > 4 ? g32(e + 8) : e + 8, ifd: target });
      } catch { /* skip */ }
    }
    const nextPtr = off + 2 + n * 12;
    return nextPtr + 4 <= u8.length ? g32(nextPtr) : 0;
  }
  const ifd1 = readIFD(g32(4), IFD0, res.ifd0, 0);
  if (ifd1) {
    readIFD(ifd1, IFD0, res.ifd1, 0);
    const to = res.ifd1.ThumbnailOffset, tl = res.ifd1.ThumbnailLength;
    if (to && tl && to + tl <= u8.length) res.thumbnail = u8.slice(to, to + tl);
  }
  res.le = le;
  return res;
}

/* --------------------------- Formatting --------------------------- */

const rat = (v) => (v && typeof v === 'object' && 'v' in v ? v.v : v);
const trim = (n, d = 4) => String(Math.round(n * 10 ** d) / 10 ** d);

function dms(arr, ref) {
  if (!Array.isArray(arr) || arr.length < 3) return null;
  const [d, m, s] = arr.map(rat);
  const dec = d + m / 60 + s / 3600;
  return { dec: ref === 'S' || ref === 'W' ? -dec : dec, text: `${Math.floor(d)}° ${Math.floor(m)}' ${trim(s, 2)}" ${ref || ''}`.trim() };
}

function decodeUserComment(v) {
  if (!(v instanceof Uint8Array)) return String(v);
  const head = ascii(v, 0, 8).replace(/\0/g, '');
  const body = v.subarray(8);
  if (head === 'UNICODE') {
    const le = body[0] !== 0 && body[1] === 0;
    return td(body, le ? 'utf-16le' : 'utf-16be').replace(/\0+$/, '').trim();
  }
  return td(head === 'ASCII' || head === '' ? body : v).replace(/\0+$/, '').trim();
}

function fmtValue(name, v) {
  if (v == null) return '';
  if (ENUMS[name] && typeof v === 'number') return `${ENUMS[name][v] ?? 'Unknown'} (${v})`;
  switch (name) {
    case 'ExposureTime': { const t = rat(v); return t >= 1 ? `${trim(t, 2)} s` : `1/${Math.round(1 / t)} s`; }
    case 'FNumber': return `f/${trim(rat(v), 1)}`;
    case 'ApertureValue': case 'MaxApertureValue': return `f/${trim(Math.SQRT2 ** rat(v), 1)}`;
    case 'ShutterSpeedValue': { const t = 2 ** -rat(v); return t >= 1 ? `${trim(t, 2)} s` : `1/${Math.round(1 / t)} s`; }
    case 'FocalLength': return `${trim(rat(v), 1)} mm`;
    case 'FocalLengthIn35mmFormat': return `${v} mm`;
    case 'ExposureBiasValue': return `${rat(v) > 0 ? '+' : ''}${trim(rat(v), 2)} EV`;
    case 'SubjectDistance': return `${trim(rat(v), 2)} m`;
    case 'XResolution': case 'YResolution': return trim(rat(v), 2);
    case 'Flash': {
      const fired = v & 1, mode = (v >> 3) & 3, red = v & 0x40, none = v & 0x20;
      if (none) return 'No flash function';
      return `${fired ? 'Fired' : 'Did not fire'}${mode === 3 ? ', auto' : mode === 1 ? ', compulsory' : mode === 2 ? ', off' : ''}${red ? ', red-eye reduction' : ''} (${v})`;
    }
    case 'ExifVersion': case 'FlashpixVersion': case 'InteropVersion':
      return v instanceof Uint8Array ? ascii(v, 0, v.length).replace(/\0/g, '') : Array.isArray(v) ? v.map((c) => String.fromCharCode(c)).join('') : String(v);
    case 'UserComment': return decodeUserComment(v);
    case 'XPTitle': case 'XPComment': case 'XPAuthor': case 'XPKeywords': case 'XPSubject': {
      const b = v instanceof Uint8Array ? v : Uint8Array.from(Array.isArray(v) ? v : [v]);
      return td(b, 'utf-16le').replace(/\0+$/, '');
    }
    case 'GPSLatitude': case 'GPSLongitude': case 'GPSDestLatitude': case 'GPSDestLongitude': { const r = dms(v, ''); return r ? r.text : String(v); }
    case 'GPSAltitude': return `${trim(rat(v), 1)} m`;
    case 'GPSTimeStamp': return Array.isArray(v) ? v.map((x) => String(Math.floor(rat(x))).padStart(2, '0')).join(':') + ' UTC' : String(v);
    case 'GPSVersionID': return Array.isArray(v) ? v.join('.') : String(v);
    case 'GPSSpeed': case 'GPSImgDirection': case 'GPSTrack': case 'GPSDestBearing': case 'GPSDOP': case 'GPSHPositioningError': return trim(rat(v), 2);
    case 'GPSProcessingMethod': case 'GPSAreaInformation': return decodeUserComment(v);
    case 'LensSpecification': {
      if (!Array.isArray(v) || v.length < 4) break;
      const [a, b, c, d] = v.map(rat);
      return `${trim(a, 1)}${b && b !== a ? `–${trim(b, 1)}` : ''} mm f/${trim(c, 1)}${d && d !== c ? `–${trim(d, 1)}` : ''}`;
    }
    case 'MakerNote': return `${v.length ?? '?'} bytes (manufacturer-specific, not decoded)`;
    case 'ComponentsConfiguration': return v instanceof Uint8Array ? [...v].map((c) => ['-', 'Y', 'Cb', 'Cr', 'R', 'G', 'B'][c] || '?').join('') : String(v);
    case 'FileSource': return (v instanceof Uint8Array ? v[0] : v) === 3 ? 'Digital camera' : String(v);
    case 'SceneType': return (v instanceof Uint8Array ? v[0] : v) === 1 ? 'Directly photographed' : String(v);
    default:
  }
  if (v instanceof Uint8Array) return v.length <= 32 ? [...v].map((b) => b.toString(16).padStart(2, '0')).join(' ') : `${v.length} bytes of binary data`;
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' ? trim(x.v) : x)).join(', ');
  if (typeof v === 'object' && 'v' in v) return `${trim(v.v)}${v.d !== 1 ? ` (${v.n}/${v.d})` : ''}`;
  return String(v);
}

const SKIP = new Set(['StripOffsets', 'StripByteCounts', 'ThumbnailOffset', 'ThumbnailLength', 'XMLPacket', 'ICCProfile', 'IPTC-NAA', 'PrintIM']);
const rows = (obj) => Object.entries(obj).filter(([k]) => !SKIP.has(k)).map(([k, v]) => [pretty(k), fmtValue(k, v)]);
const pretty = (k) => k.replace(/^GPS/, 'GPS ').replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/ (\d)/g, '$1').trim();

/* --------------------------- Containers --------------------------- */

function jpegSegments(u8) {
  const out = [];
  let i = 2;
  while (i + 4 <= u8.length) {
    if (u8[i] !== 0xff) { i++; continue; }
    const m = u8[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { i += 2; continue; }
    if (m === 0xd9) break;
    const len = (u8[i + 2] << 8) | u8[i + 3];
    out.push({ marker: m, start: i, len, data: u8.subarray(i + 4, i + 2 + len) });
    if (m === 0xda) break;
    i += 2 + len;
  }
  return out;
}

async function inflate(bytes) {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('deflate');
    const out = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
    return new Uint8Array(out);
  } catch { return null; }
}

function iccDescription(icc) {
  try {
    const dv = new DataView(icc.buffer, icc.byteOffset, icc.byteLength);
    const n = dv.getUint32(128);
    for (let i = 0; i < n; i++) {
      const sig = ascii(icc, 132 + i * 12, 4);
      if (sig !== 'desc') continue;
      const off = dv.getUint32(136 + i * 12);
      const type = ascii(icc, off, 4);
      if (type === 'desc') { const len = dv.getUint32(off + 8); return ascii(icc, off + 12, len).replace(/\0+$/, ''); }
      if (type === 'mluc') {
        const recSize = dv.getUint32(off + 12);
        const strLen = dv.getUint32(off + 16 + 4), strOff = dv.getUint32(off + 16 + 8);
        if (recSize) return td(icc.subarray(off + strOff, off + strOff + strLen), 'utf-16be').replace(/\0+$/, '');
      }
    }
  } catch { /* ignore */ }
  return null;
}

const IPTC = { 5: 'Object name', 10: 'Urgency', 15: 'Category', 20: 'Supplemental category', 25: 'Keywords', 40: 'Special instructions', 55: 'Date created', 60: 'Time created', 80: 'By-line (author)', 85: 'By-line title', 90: 'City', 92: 'Sub-location', 95: 'Province/State', 100: 'Country code', 101: 'Country', 103: 'Transmission reference', 105: 'Headline', 110: 'Credit', 115: 'Source', 116: 'Copyright notice', 118: 'Contact', 120: 'Caption / description', 122: 'Caption writer' };

function parseIptc(u8) {
  const out = {};
  // Find IPTC IRB (8BIM 0x0404) inside Photoshop APP13.
  for (let i = 0; i + 12 < u8.length; i++) {
    if (u8[i] === 0x38 && u8[i + 1] === 0x42 && u8[i + 2] === 0x49 && u8[i + 3] === 0x4d && u8[i + 4] === 0x04 && u8[i + 5] === 0x04) {
      let p = i + 6;
      const nameLen = u8[p]; p += 1 + nameLen + ((nameLen + 1) % 2);
      const size = (u8[p] << 24) | (u8[p + 1] << 16) | (u8[p + 2] << 8) | u8[p + 3]; p += 4;
      const end = Math.min(u8.length, p + size);
      while (p + 5 <= end && u8[p] === 0x1c) {
        const rec = u8[p + 1], ds = u8[p + 2], len = (u8[p + 3] << 8) | u8[p + 4];
        const val = td(u8.subarray(p + 5, p + 5 + len));
        if (rec === 2 && IPTC[ds]) { const k = IPTC[ds]; out[k] = out[k] ? `${out[k]}, ${val}` : val; }
        p += 5 + len;
      }
      break;
    }
  }
  return out;
}

function findTiffAfterExif(u8) {
  for (let i = 0; i + 10 < u8.length; i++) {
    if (u8[i] === 0x45 && u8[i + 1] === 0x78 && u8[i + 2] === 0x69 && u8[i + 3] === 0x66 && u8[i + 4] === 0 && u8[i + 5] === 0
      && ((u8[i + 6] === 0x4d && u8[i + 7] === 0x4d) || (u8[i + 6] === 0x49 && u8[i + 7] === 0x49))) return i + 6;
  }
  return -1;
}

/**
 * Read all metadata of an image file.
 * Returns { format, width, height, sections: [{ title, rows: [[label, value]] }], gps: {lat, lon, alt}|null, thumbnail: Blob|null, xmp: string|null, raw: {...} }
 */
export async function readMetadata(file) {
  const u8 = new Uint8Array(await file.arrayBuffer());
  const r = { format: 'Unknown', sections: [], gps: null, thumbnail: null, xmp: null, raw: {} };
  const file_ = [['File name', file.name], ['File size', `${file.size.toLocaleString()} bytes`], ['MIME type', file.type || '—']];
  if (file.lastModified) file_.push(['Last modified', new Date(file.lastModified).toLocaleString()]);
  const image = [];
  let tiff = null;
  const extra = [];

  if (u8[0] === 0xff && u8[1] === 0xd8) {
    r.format = 'JPEG';
    for (const s of jpegSegments(u8)) {
      const d = s.data;
      if (s.marker === 0xe0 && ascii(d, 0, 5) === 'JFIF\0') {
        const units = d[7], xd = (d[8] << 8) | d[9], yd = (d[10] << 8) | d[11];
        extra.push({ title: 'JFIF', rows: [['Version', `${d[5]}.${String(d[6]).padStart(2, '0')}`], ['Density', `${xd} × ${yd} ${['(aspect ratio only)', 'dpi', 'dots per cm'][units] || ''}`]] });
        r.raw.jfif = { units, xd, yd };
      } else if (s.marker === 0xe1 && ascii(d, 0, 6) === 'Exif\0\0') {
        tiff = parseTiffFull(d.subarray(6));
      } else if (s.marker === 0xe1 && ascii(d, 0, 29) === 'http://ns.adobe.com/xap/1.0/\0') {
        r.xmp = td(d.subarray(29));
      } else if (s.marker === 0xe2 && ascii(d, 0, 12) === 'ICC_PROFILE\0') {
        const desc = iccDescription(d.subarray(14));
        if (desc) extra.push({ title: 'Color profile', rows: [['Profile', desc]] });
      } else if (s.marker === 0xed) {
        const iptc = parseIptc(d);
        if (Object.keys(iptc).length) extra.push({ title: 'IPTC', rows: Object.entries(iptc) });
      } else if (s.marker === 0xfe) {
        extra.push({ title: 'Comment', rows: [['Comment', td(d)]] });
      } else if ((s.marker >= 0xc0 && s.marker <= 0xcf) && ![0xc4, 0xc8, 0xcc].includes(s.marker)) {
        r.height = (d[1] << 8) | d[2]; r.width = (d[3] << 8) | d[4];
        image.push(['Dimensions', `${r.width} × ${r.height} px`], ['Bits per sample', d[0]], ['Color components', `${d[5]} (${{ 1: 'grayscale', 3: 'YCbCr/RGB', 4: 'CMYK' }[d[5]] || '?'})`],
          ['Encoding', s.marker === 0xc2 ? 'Progressive' : s.marker === 0xc0 ? 'Baseline' : `SOF${s.marker - 0xc0}`]);
        if (d[5] === 3 && d.length >= 9) image.push(['Chroma subsampling', `${d[7] >> 4}×${d[7] & 15}`]);
      }
    }
  } else if (u8[0] === 0x89 && ascii(u8, 1, 3) === 'PNG') {
    r.format = 'PNG';
    const dv = new DataView(u8.buffer);
    const texts = [];
    let p = 8, frames = null;
    while (p + 12 <= u8.length) {
      const len = dv.getUint32(p), type = ascii(u8, p + 4, 4);
      const d = u8.subarray(p + 8, p + 8 + len);
      if (type === 'IHDR') {
        r.width = dv.getUint32(p + 8); r.height = dv.getUint32(p + 12);
        image.push(['Dimensions', `${r.width} × ${r.height} px`], ['Bit depth', d[8]], ['Color type', { 0: 'Grayscale', 2: 'RGB', 3: 'Indexed (palette)', 4: 'Grayscale + alpha', 6: 'RGBA' }[d[9]] || d[9]], ['Interlaced', d[12] ? 'Yes (Adam7)' : 'No']);
      } else if (type === 'pHYs') {
        const x = dv.getUint32(p + 8), y = dv.getUint32(p + 12), unit = d[8];
        image.push(['Pixel density', unit === 1 ? `${Math.round(x * 0.0254)} × ${Math.round(y * 0.0254)} dpi` : `${x} × ${y} (aspect only)`]);
        r.raw.phys = { x, y, unit };
      } else if (type === 'tEXt') {
        const z = d.indexOf(0); texts.push([td(d.subarray(0, z), 'latin1'), td(d.subarray(z + 1), 'latin1')]);
      } else if (type === 'zTXt') {
        const z = d.indexOf(0); const body = await inflate(d.subarray(z + 2));
        texts.push([td(d.subarray(0, z), 'latin1'), body ? td(body, 'latin1') : '(compressed)']);
      } else if (type === 'iTXt') {
        const z = d.indexOf(0); const key = td(d.subarray(0, z), 'latin1');
        const comp = d[z + 1];
        let q = z + 3; q = d.indexOf(0, q) + 1; q = d.indexOf(0, q) + 1; // skip language + translated keyword
        const body = comp ? await inflate(d.subarray(q)) : d.subarray(q);
        const val = body ? td(body) : '(compressed)';
        if (key === 'XML:com.adobe.xmp') r.xmp = val; else texts.push([key, val]);
      } else if (type === 'eXIf') {
        tiff = parseTiffFull(d);
      } else if (type === 'tIME') {
        image.push(['Modified (tIME)', `${dv.getUint16(p + 8)}-${String(d[2]).padStart(2, '0')}-${String(d[3]).padStart(2, '0')} ${String(d[4]).padStart(2, '0')}:${String(d[5]).padStart(2, '0')}:${String(d[6]).padStart(2, '0')} UTC`]);
      } else if (type === 'iCCP') {
        extra.push({ title: 'Color profile', rows: [['Profile name', td(d.subarray(0, d.indexOf(0)), 'latin1')]] });
      } else if (type === 'sRGB') image.push(['Color space', 'sRGB']);
      else if (type === 'gAMA') image.push(['Gamma', trim(dv.getUint32(p + 8) / 100000, 5)]);
      else if (type === 'acTL') frames = dv.getUint32(p + 8);
      if (type === 'IEND') break;
      p += 12 + len;
    }
    if (frames) image.push(['Animation', `APNG, ${frames} frames`]);
    if (texts.length) extra.push({ title: 'Text chunks', rows: texts });
  } else if (ascii(u8, 0, 4) === 'RIFF' && ascii(u8, 8, 4) === 'WEBP') {
    r.format = 'WEBP';
    const dv = new DataView(u8.buffer);
    let p = 12;
    while (p + 8 <= u8.length) {
      const type = ascii(u8, p, 4), len = dv.getUint32(p + 4, true);
      const d = u8.subarray(p + 8, p + 8 + len);
      if (type === 'VP8X') {
        r.width = 1 + (d[4] | (d[5] << 8) | (d[6] << 16)); r.height = 1 + (d[7] | (d[8] << 8) | (d[9] << 16));
        const f = d[0];
        image.push(['Features', [f & 0x10 ? 'alpha' : '', f & 0x02 ? 'animation' : '', f & 0x20 ? 'ICC' : '', f & 0x08 ? 'EXIF' : '', f & 0x04 ? 'XMP' : ''].filter(Boolean).join(', ') || 'none']);
      } else if (type === 'VP8 ' && !r.width) { r.width = (d[6] | (d[7] << 8)) & 0x3fff; r.height = (d[8] | (d[9] << 8)) & 0x3fff; image.push(['Compression', 'Lossy (VP8)']); }
      else if (type === 'VP8L' && !r.width) { const b = d[1] | (d[2] << 8) | (d[3] << 16) | (d[4] << 24); r.width = (b & 0x3fff) + 1; r.height = ((b >> 14) & 0x3fff) + 1; image.push(['Compression', 'Lossless (VP8L)']); }
      else if (type === 'VP8 ') image.push(['Compression', 'Lossy (VP8)']);
      else if (type === 'VP8L') image.push(['Compression', 'Lossless (VP8L)']);
      else if (type === 'EXIF') { const o = ascii(d, 0, 6) === 'Exif\0\0' ? 6 : 0; tiff = parseTiffFull(d.subarray(o)); }
      else if (type === 'XMP ') r.xmp = td(d);
      else if (type === 'ICCP') { const desc = iccDescription(d); if (desc) extra.push({ title: 'Color profile', rows: [['Profile', desc]] }); }
      p += 8 + len + (len & 1);
    }
    if (r.width) image.unshift(['Dimensions', `${r.width} × ${r.height} px`]);
  } else if ((u8[0] === 0x49 && u8[1] === 0x49 && u8[2] === 42) || (u8[0] === 0x4d && u8[1] === 0x4d && u8[3] === 42)) {
    r.format = 'TIFF';
    tiff = parseTiffFull(u8);
    if (tiff) { r.width = tiff.ifd0.ImageWidth; r.height = tiff.ifd0.ImageHeight; }
  } else if (ascii(u8, 0, 3) === 'GIF') {
    r.format = `GIF (${ascii(u8, 3, 3)})`;
    r.width = u8[6] | (u8[7] << 8); r.height = u8[8] | (u8[9] << 8);
    image.push(['Dimensions', `${r.width} × ${r.height} px`]);
  } else if (ascii(u8, 4, 4) === 'ftyp') {
    const brand = ascii(u8, 8, 4);
    r.format = /avi[fs]/.test(brand) ? 'AVIF' : /hei|mif1|msf1|heix/.test(brand) ? 'HEIC/HEIF' : `ISO media (${brand})`;
    // Grid HEICs carry one ispe per tile plus one for the grid and the thumbnail: the largest is the full image.
    const ispe = (() => { let best = null; for (let i = 0; i + 20 < Math.min(u8.length, 2e6); i++) if (u8[i] === 0x69 && ascii(u8, i, 4) === 'ispe') { const dv = new DataView(u8.buffer, u8.byteOffset + i + 8, 8); const d = [dv.getUint32(0), dv.getUint32(4)]; if (!best || d[0] * d[1] > best[0] * best[1]) best = d; } return best; })();
    if (ispe) { [r.width, r.height] = ispe; image.push(['Dimensions', `${r.width} × ${r.height} px (primary image)`]); }
    const t = findTiffAfterExif(u8);
    if (t >= 0) tiff = parseTiffFull(u8.subarray(t));
    const xi = td(u8.subarray(0, Math.min(u8.length, 4e6)), 'latin1').indexOf('<x:xmpmeta');
    if (xi >= 0) { const end = td(u8.subarray(xi, Math.min(u8.length, xi + 200000)), 'latin1').indexOf('</x:xmpmeta>'); if (end > 0) r.xmp = td(u8.subarray(xi, xi + end + 12)); }
  } else if (ascii(u8, 0, 2) === 'BM') {
    r.format = 'BMP';
    const dv = new DataView(u8.buffer);
    r.width = dv.getInt32(18, true); r.height = Math.abs(dv.getInt32(22, true));
    image.push(['Dimensions', `${r.width} × ${r.height} px`], ['Bits per pixel', dv.getUint16(28, true)]);
  }

  r.sections.push({ title: 'File', rows: file_.concat([['Format', r.format]]) });
  if (image.length) r.sections.push({ title: 'Image', rows: image });
  if (tiff) {
    r.raw.tiff = tiff;
    const sec = (title, obj) => { const rr = rows(obj); if (rr.length) r.sections.push({ title, rows: rr }); };
    sec('Camera & image (IFD0)', tiff.ifd0);
    sec('Exposure & capture (EXIF)', tiff.exif);
    sec('GPS location', tiff.gps);
    sec('Interoperability', tiff.interop);
    sec(r.format === 'TIFF' ? 'Page 2 (IFD1)' : 'Thumbnail (IFD1)', tiff.ifd1);
    const g = tiff.gps;
    const lat = dms(g.GPSLatitude, g.GPSLatitudeRef), lon = dms(g.GPSLongitude, g.GPSLongitudeRef);
    if (lat && lon && (lat.dec || lon.dec)) r.gps = { lat: lat.dec, lon: lon.dec, alt: g.GPSAltitude ? rat(g.GPSAltitude) * (g.GPSAltitudeRef === 1 ? -1 : 1) : null };
    if (tiff.thumbnail && tiff.thumbnail[0] === 0xff && tiff.thumbnail[1] === 0xd8) r.thumbnail = new Blob([tiff.thumbnail], { type: 'image/jpeg' });
    if (!r.xmp && typeof tiff.ifd0.XMLPacket !== 'undefined') { const x = tiff.ifd0.XMLPacket; r.xmp = x instanceof Uint8Array ? td(x) : String(x); }
  }
  r.sections.push(...extra);
  if (r.xmp) r.sections.push({ title: 'XMP', rows: xmpRows(r.xmp), xmp: r.xmp });
  return r;
}

/** Pull simple name/value pairs out of an XMP packet (attributes and simple elements). */
function xmpRows(xmp) {
  const out = [];
  try {
    const doc = new DOMParser().parseFromString(xmp.replace(/^[^<]*/, '').replace(/<\?xpacket[^>]*\?>/g, ''), 'application/xml');
    if (doc.querySelector('parsererror')) return [['XMP', `${xmp.length} characters (could not parse)`]];
    const walk = (el) => {
      for (const a of el.attributes || []) {
        if (/^(xmlns|rdf:about|x:xmptk)/.test(a.name)) continue;
        if (a.name.includes(':')) out.push([a.name, a.value]);
      }
      for (const c of el.children) {
        const leafText = c.children.length === 0 ? c.textContent.trim() : '';
        const li = [...c.querySelectorAll('li')].map((x) => x.textContent.trim()).filter(Boolean);
        if (c.prefix && c.prefix !== 'rdf' && c.prefix !== 'x' && (leafText || li.length)) out.push([c.tagName, li.length ? li.join(', ') : leafText]);
        else walk(c);
      }
    };
    walk(doc.documentElement);
  } catch { /* ignore */ }
  return out.length ? out.slice(0, 200) : [['XMP', `${xmp.length} characters`]];
}

export { jpegSegments, ascii };
