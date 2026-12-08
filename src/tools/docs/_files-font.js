// Font helpers for the Font Viewer: Unicode coverage by script, feature names, embedding flags, and subsetting with
// HarfBuzz (hb-subset compiled to WebAssembly, harfbuzzjs, MIT), which keeps hinting, kerning, layout and variations.

/** Unicode blocks grouped by script, for the coverage view. [label, ranges[[from,to]...]] */
export const SCRIPTS = [
  ['Basic Latin', [[0x20, 0x7e]]], ['Latin-1 Supplement', [[0xa0, 0xff]]], ['Latin Extended', [[0x100, 0x24f], [0x1e00, 0x1eff]]],
  ['IPA & phonetics', [[0x250, 0x2af], [0x1d00, 0x1dbf]]], ['Combining marks', [[0x300, 0x36f]]], ['Greek', [[0x370, 0x3ff], [0x1f00, 0x1fff]]],
  ['Cyrillic', [[0x400, 0x52f]]], ['Armenian', [[0x530, 0x58f]]], ['Hebrew', [[0x590, 0x5ff]]], ['Arabic', [[0x600, 0x6ff], [0x750, 0x77f], [0xfb50, 0xfdff], [0xfe70, 0xfeff]]],
  ['Devanagari', [[0x900, 0x97f]]], ['Bengali', [[0x980, 0x9ff]]], ['Tamil', [[0xb80, 0xbff]]], ['Thai', [[0xe00, 0xe7f]]], ['Georgian', [[0x10a0, 0x10ff]]],
  ['Hangul', [[0x1100, 0x11ff], [0x3130, 0x318f], [0xac00, 0xd7a3]]], ['Hiragana & Katakana', [[0x3040, 0x30ff], [0x31f0, 0x31ff]]], ['CJK ideographs', [[0x4e00, 0x9fff], [0x3400, 0x4dbf]]],
  ['CJK punctuation & full-width', [[0x3000, 0x303f], [0xff00, 0xffef]]], ['General punctuation', [[0x2000, 0x206f]]], ['Currency symbols', [[0x20a0, 0x20cf]]],
  ['Letterlike & number forms', [[0x2100, 0x218f]]], ['Arrows', [[0x2190, 0x21ff]]], ['Math operators', [[0x2200, 0x22ff], [0x27c0, 0x27ef], [0x2980, 0x2aff]]],
  ['Technical', [[0x2300, 0x23ff]]], ['Box drawing & blocks', [[0x2500, 0x259f]]], ['Geometric shapes', [[0x25a0, 0x25ff]]], ['Misc symbols & dingbats', [[0x2600, 0x27bf]]],
  ['Private use', [[0xe000, 0xf8ff]]], ['Emoji', [[0x1f300, 0x1faff]]],
];
export function coverage(codepoints) {
  const set = codepoints instanceof Set ? codepoints : new Set(codepoints);
  const rows = [];
  for (const [label, ranges] of SCRIPTS) {
    let total = 0; let have = 0;
    for (const [a, b] of ranges) { total += b - a + 1; for (let c = a; c <= b; c++) if (set.has(c)) have++; }
    if (have) rows.push({ label, have, total, ranges });
  }
  return rows;
}

export const FEATURE_NAMES = { liga: 'Standard ligatures', dlig: 'Discretionary ligatures', hlig: 'Historical ligatures', clig: 'Contextual ligatures', calt: 'Contextual alternates', kern: 'Kerning', smcp: 'Small capitals', c2sc: 'Capitals to small capitals', pcap: 'Petite capitals', case: 'Case-sensitive forms', onum: 'Old-style figures', lnum: 'Lining figures', tnum: 'Tabular figures', pnum: 'Proportional figures', zero: 'Slashed zero', frac: 'Fractions', afrc: 'Alternative fractions', sups: 'Superscript', subs: 'Subscript', sinf: 'Scientific inferiors', ordn: 'Ordinals', swsh: 'Swash', salt: 'Stylistic alternates', titl: 'Titling', unic: 'Unicase', hist: 'Historical forms', locl: 'Localized forms', ccmp: 'Glyph composition', mark: 'Mark positioning', mkmk: 'Mark-to-mark', rlig: 'Required ligatures', init: 'Initial forms', medi: 'Medial forms', fina: 'Final forms', isol: 'Isolated forms', aalt: 'Access all alternates', cpsp: 'Capital spacing', ss: 'Stylistic set', cv: 'Character variant' };
export const featureName = (t) => FEATURE_NAMES[t] || (/^ss\d\d$/.test(t) ? `Stylistic set ${+t.slice(2)}` : /^cv\d\d$/.test(t) ? `Character variant ${+t.slice(2)}` : t);
/** Features applied by default by browsers: toggling them means switching them off. */
export const DEFAULT_ON = new Set(['liga', 'clig', 'calt', 'kern', 'locl', 'ccmp', 'mark', 'mkmk', 'rlig', 'init', 'medi', 'fina', 'isol', 'rvrn', 'rclt']);

export function fsTypeFlags(v) {
  if (v == null) return { text: 'Not specified', canSubset: true, restricted: false };
  const usage = v & 0x000f;
  const text = usage === 0 ? 'Installable: may be embedded and installed' : usage & 0x2 ? 'Restricted licence: must not be embedded' : usage & 0x4 ? 'Preview & print: embed for viewing and printing only' : usage & 0x8 ? 'Editable: may be embedded in editable documents' : `Usage bits ${usage}`;
  return { text: `${text}${v & 0x100 ? ' · no subsetting allowed' : ''}${v & 0x200 ? ' · bitmap embedding only' : ''}`, canSubset: !(v & 0x100), restricted: !!(usage & 0x2) };
}

/** Parse "abc", "U+0041-005A, U+00E9" or a mix into a set of code points. */
export function parseChars(text) {
  const set = new Set();
  const rest = String(text).replace(/\bU\+([0-9A-F]{1,6})(?:\s*-\s*(?:U\+)?([0-9A-F]{1,6}))?\b,?/gi, (m, a, b) => {
    const from = parseInt(a, 16); const to = b ? parseInt(b, 16) : from;
    for (let c = from; c <= Math.min(to, from + 0x30000); c++) set.add(c);
    return '';
  });
  for (const ch of rest) { const c = ch.codePointAt(0); if (c >= 0x20 && !/[\n\r\t]/.test(ch)) set.add(c); }
  return set;
}
export const PRESETS = [
  ['ascii', 'Basic Latin (English)', 'U+0020-007E'],
  ['latin1', 'Western European (Latin-1)', 'U+0020-007E, U+00A0-00FF, U+2013-2014, U+2018-201E, U+2022, U+2026, U+20AC, U+2122'],
  ['latinext', 'European Latin (Latin Extended)', 'U+0020-007E, U+00A0-024F, U+1E00-1EFF, U+2000-206F, U+20A0-20CF, U+2122'],
  ['digits', 'Digits and basic punctuation', '0123456789.,:;-+%$€£ '],
];

let hbP;
async function getHb() {
  if (!hbP) {
    hbP = (async () => {
      const { default: url } = await import('harfbuzzjs/dist/harfbuzz-subset.wasm?url');
      const res = await fetch(url);
      const { instance } = await WebAssembly.instantiate(await res.arrayBuffer(), {});
      if (instance.exports._initialize) instance.exports._initialize();
      return instance.exports;
    })();
    hbP.catch(() => { hbP = null; });
  }
  return hbP;
}
const tag = (s) => ((s.charCodeAt(0) << 24) | (s.charCodeAt(1) << 16) | (s.charCodeAt(2) << 8) | s.charCodeAt(3)) >>> 0;

/**
 * Subset an sfnt font to the given code points. opts.keepAllFeatures keeps every OpenType feature (default: true);
 * opts.pin = { wght: 700, ... } freezes variable axes at those values (a static instance).
 * Returns Uint8Array (sfnt).
 */
export async function subsetFont(sfnt, codepoints, { keepAllFeatures = true, pin = null, keepNames = true } = {}) {
  const hb = await getHb();
  const fontPtr = hb.malloc(sfnt.byteLength);
  new Uint8Array(hb.memory.buffer).set(sfnt, fontPtr);
  const blob = hb.hb_blob_create(fontPtr, sfnt.byteLength, 2, 0, 0);
  const face = hb.hb_face_create(blob, 0);
  hb.hb_blob_destroy(blob);
  const input = hb.hb_subset_input_create_or_fail();
  if (!input) { hb.hb_face_destroy(face); hb.free(fontPtr); throw new Error('The subsetter could not start (out of memory).'); }
  try {
    const uni = hb.hb_subset_input_unicode_set(input);
    for (const c of codepoints) hb.hb_set_add(uni, c);
    if (keepAllFeatures) { const fs = hb.hb_subset_input_set(input, 6); hb.hb_set_clear(fs); hb.hb_set_invert(fs); }
    if (keepNames) { const ns = hb.hb_subset_input_set(input, 4); hb.hb_set_clear(ns); hb.hb_set_invert(ns); }
    if (pin) for (const [t, v] of Object.entries(pin)) hb.hb_subset_input_pin_axis_location(input, face, tag(t), v);
    const sub = hb.hb_subset_or_fail(face, input);
    if (!sub) throw new Error('HarfBuzz could not subset this font.');
    const rb = hb.hb_face_reference_blob(sub);
    const ptr = hb.hb_blob_get_data(rb, 0); const len = hb.hb_blob_get_length(rb);
    const out = new Uint8Array(hb.memory.buffer, ptr, len).slice();
    hb.hb_blob_destroy(rb); hb.hb_face_destroy(sub);
    if (!len) throw new Error('The subset came out empty: none of the chosen characters are in this font.');
    return out;
  } finally {
    hb.hb_subset_input_destroy(input); hb.hb_face_destroy(face); hb.free(fontPtr);
  }
}

/**
 * Facts read straight from the tables, so they are right even when opentype.js cannot parse a font:
 * { numGlyphs, cps:Set, feats:[tags], fsType, axes:[{tag,min,def,max,name}], instances:[{coords,nameId}] }
 */
export function rawFacts(sfnt, readSfntTables) {
  const { tables } = readSfntTables(sfnt);
  const dv = new DataView(sfnt.buffer, sfnt.byteOffset, sfnt.byteLength);
  const T = (tag) => { const t = tables.find((x) => x.tag === tag); return t ? { offset: t.data.byteOffset - sfnt.byteOffset, length: t.data.byteLength } : null; };
  const u16 = (o) => dv.getUint16(o); const u32 = (o) => dv.getUint32(o); const fx = (o) => dv.getInt32(o) / 65536;
  const out = { numGlyphs: 0, cps: new Set(), feats: [], fsType: null, axes: [], instances: [] };
  try { const m = T('maxp'); if (m) out.numGlyphs = u16(m.offset + 4); } catch { /* ignore */ }
  try { const o = T('OS/2'); if (o) out.fsType = u16(o.offset + 8); } catch { /* ignore */ }
  try {
    const c = T('cmap');
    if (c) {
      const n = u16(c.offset + 2); let best = null; let bestScore = -1;
      for (let i = 0; i < n; i++) {
        const pid = u16(c.offset + 4 + i * 8); const eid = u16(c.offset + 6 + i * 8); const off = c.offset + u32(c.offset + 8 + i * 8); const fmt = u16(off);
        const score = fmt === 12 ? 3 : fmt === 4 && (pid === 0 || (pid === 3 && eid === 1)) ? 2 : fmt === 4 ? 1 : -1;
        if (score > bestScore) { bestScore = score; best = off; }
      }
      if (best != null) {
        const fmt = u16(best);
        if (fmt === 12) { const groups = u32(best + 12); for (let g = 0; g < groups; g++) { const s0 = u32(best + 16 + g * 12); const e0 = u32(best + 20 + g * 12); const gid = u32(best + 24 + g * 12); for (let cp = s0; cp <= e0 && cp - s0 < 0x30000; cp++) if (gid + (cp - s0)) out.cps.add(cp); } }
        else if (fmt === 4) {
          const segX2 = u16(best + 6); const ends = best + 14; const starts = ends + segX2 + 2; const deltas = starts + segX2; const offs = deltas + segX2;
          for (let s = 0; s < segX2 / 2; s++) {
            const end = u16(ends + s * 2); const start = u16(starts + s * 2); const delta = dv.getInt16(deltas + s * 2); const ro = u16(offs + s * 2);
            for (let cp = start; cp <= end && cp !== 0xffff; cp++) {
              let gid;
              if (!ro) gid = (cp + delta) & 0xffff; else { const gi = offs + s * 2 + ro + (cp - start) * 2; gid = u16(gi); if (gid) gid = (gid + delta) & 0xffff; }
              if (gid) out.cps.add(cp);
            }
          }
        }
      }
    }
  } catch { /* ignore */ }
  out.cps.delete(0);
  const feats = new Set();
  for (const tg of ['GSUB', 'GPOS']) {
    try { const t = T(tg); if (!t) continue; const fl = t.offset + u16(t.offset + 6); const n = u16(fl); for (let i = 0; i < n; i++) feats.add(String.fromCharCode(dv.getUint8(fl + 2 + i * 6), dv.getUint8(fl + 3 + i * 6), dv.getUint8(fl + 4 + i * 6), dv.getUint8(fl + 5 + i * 6))); } catch { /* ignore */ }
  }
  out.feats = [...feats].sort();
  try {
    const f = T('fvar');
    if (f) {
      const b = f.offset; const axesOff = b + u16(b + 4); const nAxes = u16(b + 8); const axisSize = u16(b + 10); const nInst = u16(b + 12); const instSize = u16(b + 14);
      for (let i = 0; i < nAxes; i++) { const o = axesOff + i * axisSize; out.axes.push({ tag: String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3)), min: fx(o + 4), def: fx(o + 8), max: fx(o + 12), nameId: u16(o + 18) }); }
      const instOff = axesOff + nAxes * axisSize;
      for (let i = 0; i < nInst; i++) { const o = instOff + i * instSize; const coords = {}; out.axes.forEach((a, k) => { coords[a.tag] = fx(o + 4 + k * 4); }); out.instances.push({ nameId: u16(o), coords }); }
    }
  } catch { /* ignore */ }
  return out;
}
