// PDF → PDF/A-1b / 2b / 3b conversion and a programmatic conformance check.
import { getPdfLib, openPdfjs } from '../../lib/pdf.js';
import { srgbIcc, iccInfo } from './_pdf5-icc.js';
import { parseCff, parseTrueType, substituteFor, WIN_ANSI, STANDARD, MAC_ROMAN, glyphUnicode, type1GlyphNames, trueTypeGlyphCount } from './_pdf5-fonts.js';
import cmykIccUrl from 'pdfjs-dist/iccs/CGATS001Compat-v2-micro.icc?url';
import libSansR from 'pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf?url';
import libSansB from 'pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf?url';
import libSansI from 'pdfjs-dist/standard_fonts/LiberationSans-Italic.ttf?url';
import libSansBI from 'pdfjs-dist/standard_fonts/LiberationSans-BoldItalic.ttf?url';
import serifR from 'pdfjs-dist/standard_fonts/FoxitSerif.pfb?url';
import serifB from 'pdfjs-dist/standard_fonts/FoxitSerifBold.pfb?url';
import serifI from 'pdfjs-dist/standard_fonts/FoxitSerifItalic.pfb?url';
import serifBI from 'pdfjs-dist/standard_fonts/FoxitSerifBoldItalic.pfb?url';
import fixedR from 'pdfjs-dist/standard_fonts/FoxitFixed.pfb?url';
import fixedB from 'pdfjs-dist/standard_fonts/FoxitFixedBold.pfb?url';
import fixedI from 'pdfjs-dist/standard_fonts/FoxitFixedItalic.pfb?url';
import fixedBI from 'pdfjs-dist/standard_fonts/FoxitFixedBoldItalic.pfb?url';
import symbolF from 'pdfjs-dist/standard_fonts/FoxitSymbol.pfb?url';
import dingbatsF from 'pdfjs-dist/standard_fonts/FoxitDingbats.pfb?url';

const ASSETS = {
  'LiberationSans-Regular.ttf': libSansR, 'LiberationSans-Bold.ttf': libSansB, 'LiberationSans-Italic.ttf': libSansI, 'LiberationSans-BoldItalic.ttf': libSansBI,
  'FoxitSerif.pfb': serifR, 'FoxitSerifBold.pfb': serifB, 'FoxitSerifItalic.pfb': serifI, 'FoxitSerifBoldItalic.pfb': serifBI,
  'FoxitFixed.pfb': fixedR, 'FoxitFixedBold.pfb': fixedB, 'FoxitFixedItalic.pfb': fixedI, 'FoxitFixedBoldItalic.pfb': fixedBI,
  'FoxitSymbol.pfb': symbolF, 'FoxitDingbats.pfb': dingbatsF, 'cmyk.icc': cmykIccUrl,
};
// AFM metrics used for the descriptors of the CFF substitutes.
const AFM_FOR = {
  'FoxitSerif.pfb': 'Times-Roman', 'FoxitSerifBold.pfb': 'Times-Bold', 'FoxitSerifItalic.pfb': 'Times-Italic', 'FoxitSerifBoldItalic.pfb': 'Times-BoldItalic',
  'FoxitFixed.pfb': 'Courier', 'FoxitFixedBold.pfb': 'Courier-Bold', 'FoxitFixedItalic.pfb': 'Courier-Oblique', 'FoxitFixedBoldItalic.pfb': 'Courier-BoldOblique',
  'FoxitSymbol.pfb': 'Symbol', 'FoxitDingbats.pfb': 'ZapfDingbats',
};

let assetLoader = async (name) => {
  const r = await fetch(ASSETS[name]);
  if (!r.ok) throw new Error(`Could not load ${name}`);
  return new Uint8Array(await r.arrayBuffer());
};
/** For tests outside the browser. */
export function setAssetLoader(fn) { assetLoader = fn; }

const getOpentype = () => import('opentype.js').then((m) => m.default || m);
const getStdFonts = () => import('@cantoo/pdf-lib/standard-fonts');

const FORBIDDEN_ACTIONS = new Set(['Launch', 'Sound', 'Movie', 'ResetForm', 'ImportData', 'JavaScript', 'Hide', 'SetOCGState', 'Rendition', 'Trans', 'GoTo3DView', 'RichMediaExecute']);
const ALLOWED_NAMED_1 = new Set(['NextPage', 'PrevPage', 'FirstPage', 'LastPage']);
const ANNOTS_1 = new Set(['Text', 'Link', 'FreeText', 'Line', 'Square', 'Circle', 'Polygon', 'PolyLine', 'Highlight', 'Underline', 'Squiggly', 'StrikeOut', 'Stamp', 'Ink', 'Popup', 'Widget', 'PrinterMark', 'TrapNet']);
const ANNOTS_2 = new Set([...ANNOTS_1, 'Caret', 'Watermark', 'Redact']);
const BLEND_STD = new Set(['Normal', 'Compatible', 'Multiply', 'Screen', 'Overlay', 'Darken', 'Lighten', 'ColorDodge', 'ColorBurn', 'HardLight', 'SoftLight', 'Difference', 'Exclusion', 'Hue', 'Saturation', 'Color', 'Luminosity']);
const INTENTS = new Set(['RelativeColorimetric', 'AbsoluteColorimetric', 'Perceptual', 'Saturation']);

/* ------------------------------------------------------------------ */
/* Small helpers bound to a pdf-lib library instance                   */
/* ------------------------------------------------------------------ */

function kit(lib, ctx) {
  const { PDFName, PDFDict, PDFArray, PDFStream, PDFRef, PDFNumber, PDFString, PDFHexString, PDFBool } = lib;
  const N = (s) => PDFName.of(s);
  const L = (x) => (x instanceof PDFRef ? ctx.lookup(x) : x);
  const nm = (x) => { const v = L(x); return v instanceof PDFName ? v.decodeText() : null; };
  const num = (x) => { const v = L(x); return v instanceof PDFNumber ? v.asNumber() : null; };
  const dictOf = (x) => { const v = L(x); return v instanceof PDFDict ? v : v instanceof PDFStream ? v.dict : null; };
  const arr = (x) => { const v = L(x); return v instanceof PDFArray ? v : null; };
  const get = (d, k) => (d ? d.get(N(k)) : undefined);
  const has = (d, k) => !!(d && d.has(N(k)));
  const del = (d, k) => { if (d && d.has(N(k))) { d.delete(N(k)); return true; } return false; };
  const text = (x) => { const v = L(x); return v instanceof PDFString || v instanceof PDFHexString ? v.decodeText() : null; };
  return { N, L, nm, num, dictOf, arr, get, has, del, text, PDFName, PDFDict, PDFArray, PDFStream, PDFRef, PDFNumber, PDFString, PDFHexString, PDFBool };
}

function allObjects(ctx) {
  return ctx.enumerateIndirectObjects();
}

/**
 * Every dictionary in the file - indirect objects and the direct dicts nested inside them
 * (pdf-lib, for example, writes ExtGState and action dicts inline). yields [dict, ref|null, obj|null].
 */
function* allDicts(lib, ctx) {
  const { PDFDict, PDFArray, PDFStream } = lib;
  for (const [ref, obj] of [...ctx.enumerateIndirectObjects()]) {
    const top = obj instanceof PDFStream ? obj.dict : obj;
    const stack = [[top, true]];
    while (stack.length) {
      const [x, isTop] = stack.pop();
      if (x instanceof PDFDict) {
        yield [x, isTop ? ref : null, isTop ? obj : null];
        for (const [, v] of x.entries()) if (v instanceof PDFDict || v instanceof PDFArray) stack.push([v, false]);
      } else if (x instanceof PDFArray) {
        for (const v of x.asArray()) if (v instanceof PDFDict || v instanceof PDFArray) stack.push([v, false]);
      }
    }
  }
}

/** Resource dictionaries reachable from a page (page, forms, patterns, Type3 fonts, annotation appearances). */
function resourceDicts(K, startRes, extraXObjects = []) {
  const out = [];
  const seen = new Set();
  const stack = [startRes, ...extraXObjects.map((x) => ({ xobj: x }))];
  while (stack.length) {
    const it = stack.pop();
    let res = it && it.xobj !== undefined ? K.get(K.dictOf(it.xobj), 'Resources') : it;
    if (it && it.xobj !== undefined) {
      const key = it.xobj instanceof K.PDFRef ? it.xobj.objectNumber : null;
      if (key != null) { if (seen.has('x' + key)) continue; seen.add('x' + key); }
    }
    const rd = K.dictOf(res);
    if (!rd) continue;
    if (res instanceof K.PDFRef) { if (seen.has('r' + res.objectNumber)) continue; seen.add('r' + res.objectNumber); }
    out.push(rd);
    for (const cat of ['XObject', 'Pattern']) {
      const d = K.dictOf(K.get(rd, cat));
      if (!d) continue;
      for (const [, v] of d.entries()) {
        const x = K.dictOf(v);
        if (!x) continue;
        if (cat === 'XObject' && K.nm(K.get(x, 'Subtype')) !== 'Form') continue;
        stack.push({ xobj: v });
      }
    }
    const fonts = K.dictOf(K.get(rd, 'Font'));
    if (fonts) for (const [, v] of fonts.entries()) { const f = K.dictOf(v); if (f && K.nm(K.get(f, 'Subtype')) === 'Type3') stack.push({ xobj: v }); }
  }
  return out;
}

function annotAppearanceStreams(K, annot) {
  const out = [];
  const ap = K.dictOf(K.get(annot, 'AP'));
  if (!ap) return out;
  for (const [, v] of ap.entries()) {
    const x = K.L(v);
    if (x instanceof K.PDFStream) out.push(v);
    else if (x instanceof K.PDFDict) for (const [, s] of x.entries()) out.push(s);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Analysis                                                            */
/* ------------------------------------------------------------------ */

function fontEmbedded(K, font) {
  const sub = K.nm(K.get(font, 'Subtype'));
  if (sub === 'Type3') return true;
  let fd;
  if (sub === 'Type0') {
    const desc = K.arr(K.get(font, 'DescendantFonts'));
    const cid = desc && K.dictOf(desc.get(0));
    fd = K.dictOf(K.get(cid, 'FontDescriptor'));
  } else fd = K.dictOf(K.get(font, 'FontDescriptor'));
  return !!(fd && (K.has(fd, 'FontFile') || K.has(fd, 'FontFile2') || K.has(fd, 'FontFile3')));
}

function isFontDict(K, d) {
  const t = K.nm(K.get(d, 'Type'));
  const s = K.nm(K.get(d, 'Subtype'));
  if (t === 'Font' || (!t && K.has(d, 'BaseFont'))) return ['Type1', 'MMType1', 'TrueType', 'Type0', 'Type3'].includes(s);
  return false;
}

/** Transparency used on a page (for PDF/A-1). */
function usesTransparency(K, rds) {
  for (const rd of rds) {
    const gs = K.dictOf(K.get(rd, 'ExtGState'));
    if (gs) for (const [, v] of gs.entries()) {
      const g = K.dictOf(v);
      if (!g) continue;
      const sm = K.get(g, 'SMask');
      if (sm && K.nm(sm) !== 'None') return 'soft mask';
      const ca = K.num(K.get(g, 'ca'));
      const CA = K.num(K.get(g, 'CA'));
      if ((ca != null && ca < 1) || (CA != null && CA < 1)) return 'opacity';
      const bm = K.L(K.get(g, 'BM'));
      const bmName = bm instanceof K.PDFArray ? K.nm(bm.get(0)) : K.nm(bm);
      if (bmName && bmName !== 'Normal' && bmName !== 'Compatible') return 'blend mode';
    }
    const xo = K.dictOf(K.get(rd, 'XObject'));
    if (xo) for (const [, v] of xo.entries()) {
      const x = K.dictOf(v);
      if (!x || K.nm(K.get(x, 'Subtype')) !== 'Image') continue;
      if (K.has(x, 'SMask') || (K.num(K.get(x, 'SMaskInData')) || 0) > 0) return 'image with alpha channel';
    }
  }
  return null;
}

/**
 * Inspect a PDF and describe what conversion will have to do.
 */
export async function analyze(bytes, { password } = {}) {
  const lib = await getPdfLib();
  let doc;
  try {
    doc = await lib.PDFDocument.load(bytes.slice().buffer, { updateMetadata: false, ...(password != null ? { password } : {}) });
  } catch (e) {
    const m = (e && e.message) || '';
    if (e && (e.name === 'EncryptedPDFError' || /encrypt|password/i.test(m))) {
      if (password == null) {
        try { await lib.PDFDocument.load(bytes.slice().buffer, { updateMetadata: false, password: '' }); return analyze(bytes, { password: '' }); } catch { /* needs a real password */ }
      }
      const err = new Error(password ? 'Incorrect password.' : 'This PDF is password-protected.');
      err.code = password ? 'BAD_PASSWORD' : 'NEEDS_PASSWORD';
      throw err;
    }
    throw e;
  }
  const ctx = doc.context;
  const K = kit(lib, ctx);
  const pages = doc.getPages();
  const fonts = [];
  for (const [ref, obj] of allObjects(ctx)) {
    const d = K.dictOf(obj);
    if (!d || !isFontDict(K, d)) continue;
    const base = (K.nm(K.get(d, 'BaseFont')) || '').replace(/^[A-Z]{6}\+/, '');
    const sub = K.nm(K.get(d, 'Subtype'));
    const embedded = fontEmbedded(K, d);
    const subst = !embedded && sub !== 'Type0' ? substituteFor(base) : null;
    fonts.push({ ref, name: base || '(unnamed)', subtype: sub, embedded, substitute: subst ? subst.file.replace(/\.(ttf|pfb)$/, '') : null, fixable: embedded || !!subst, pages: [] });
  }
  const byRef = new Map(fonts.map((f) => [f.ref.objectNumber, f]));
  const transparency = [];
  pages.forEach((p, i) => {
    const annots = K.arr(K.get(p.node, 'Annots'));
    const aps = [];
    if (annots) for (let k = 0; k < annots.size(); k++) { const a = K.dictOf(annots.get(k)); if (a) aps.push(...annotAppearanceStreams(K, a)); }
    const res = p.node.Resources();
    const rds = resourceDicts(K, res, aps);
    const pageRds = resourceDicts(K, res);
    for (const rd of rds) {
      const fd = K.dictOf(K.get(rd, 'Font'));
      if (fd) for (const [, v] of fd.entries()) if (v instanceof K.PDFRef && byRef.has(v.objectNumber)) { const f = byRef.get(v.objectNumber); if (!f.pages.includes(i)) f.pages.push(i); }
    }
    const t = usesTransparency(K, pageRds);
    if (t) transparency.push({ page: i, kind: t });
  });
  const cat = doc.catalog;
  const names = K.dictOf(K.get(cat, 'Names'));
  let js = 0, actions = 0, embeddedFiles = 0, signatures = 0, lzw = 0, hiddenAnnots = 0, forbiddenAnnots = 0;
  if (names && K.has(names, 'JavaScript')) js++;
  if (names && K.has(names, 'EmbeddedFiles')) embeddedFiles++;
  for (const [d, , obj] of allDicts(lib, ctx)) {
    const s = K.nm(K.get(d, 'S'));
    if (s === 'JavaScript' || K.has(d, 'JS')) js++;
    else if (s && FORBIDDEN_ACTIONS.has(s)) actions++;
    if (K.nm(K.get(d, 'FT')) === 'Sig' && K.has(d, 'V')) signatures++;
    const sub = K.nm(K.get(d, 'Subtype'));
    if (K.nm(K.get(d, 'Type')) === 'Annot' || (sub && K.has(d, 'Rect') && K.has(d, 'Subtype'))) {
      const f = K.num(K.get(d, 'F')) || 0;
      if (f & (1 | 2 | 32)) hiddenAnnots++;
      if (sub && !ANNOTS_2.has(sub)) forbiddenAnnots++;
    }
    if (obj instanceof K.PDFStream) {
      const flt = K.L(K.get(d, 'Filter'));
      const list = flt instanceof K.PDFArray ? flt.asArray().map((x) => K.nm(x)) : [K.nm(flt)];
      if (list.includes('LZWDecode')) lzw++;
    }
  }
  if (K.has(cat, 'OpenAction') && K.nm(K.get(K.dictOf(K.get(cat, 'OpenAction')), 'S')) === 'JavaScript') js++;
  let existing = null;
  const meta = K.L(K.get(cat, 'Metadata'));
  if (meta instanceof K.PDFStream) {
    try {
      const xml = new TextDecoder().decode(lib.decodePDFRawStream ? lib.decodePDFRawStream(meta).decode() : meta.getContents());
      const part = /pdfaid:part(?:>|=")\s*(\d)/.exec(xml);
      const conf = /pdfaid:conformance(?:>|=")\s*([ABU])/i.exec(xml);
      if (part) existing = `PDF/A-${part[1]}${conf ? conf[1].toLowerCase() : ''}`;
    } catch { /* ignore */ }
  }
  return {
    password,
    pages: pages.length,
    encrypted: password != null,
    fonts: fonts.map((f) => { const o = { ...f }; delete o.ref; return o; }),
    unfixableFontPages: [...new Set(fonts.filter((f) => !f.fixable).flatMap((f) => f.pages))].sort((a, b) => a - b),
    transparency,
    js, actions, embeddedFiles, signatures, lzw, hiddenAnnots, forbiddenAnnots,
    ocg: K.has(cat, 'OCProperties'),
    existing,
  };
}

/* ------------------------------------------------------------------ */
/* Font substitution                                                   */
/* ------------------------------------------------------------------ */

function encodingOf(K, font) {
  const e = K.L(K.get(font, 'Encoding'));
  const res = { base: null, diffs: new Map(), raw: e };
  if (e instanceof K.PDFName) res.base = e.decodeText().replace('Encoding', '');
  else if (e instanceof K.PDFDict) {
    const b = K.nm(K.get(e, 'BaseEncoding'));
    if (b) res.base = b.replace('Encoding', '');
    const d = K.arr(K.get(e, 'Differences'));
    if (d) {
      let code = 0;
      for (const x of d.asArray()) {
        const v = K.L(x);
        if (v instanceof K.PDFNumber) code = v.asNumber();
        else if (v instanceof K.PDFName) { res.diffs.set(code, v.decodeText()); code++; }
      }
    }
  }
  return res;
}

const TABLES = { WinAnsi: WIN_ANSI, MacRoman: MAC_ROMAN, Standard: STANDARD };

class FontEmbedder {
  constructor(lib, doc, part, warn) {
    this.lib = lib; this.doc = doc; this.ctx = doc.context; this.part = part; this.warn = warn;
    this.K = kit(lib, this.ctx);
    this.programs = new Map();
  }

  async program(file) {
    if (this.programs.has(file)) return this.programs.get(file);
    const p = (async () => {
      const bytes = await assetLoader(file);
      const { ctx } = this;
      if (file.endsWith('.ttf')) {
        const parsed = parseTrueType(await getOpentype(), bytes, file.replace(/\.ttf$/, ''));
        const ref = ctx.register(ctx.flateStream(bytes, { Length1: bytes.length }));
        return { kind: 'tt', parsed, ref };
      }
      const parsed = parseCff(bytes);
      const ref = ctx.register(ctx.flateStream(bytes, { Subtype: 'Type1C' }));
      const afm = (await getStdFonts()).Font.load(AFM_FOR[file]);
      return { kind: 'cff', parsed, ref, afm };
    })();
    this.programs.set(file, p);
    return p;
  }

  /** Replace a non-embedded simple font's program with a bundled substitute. */
  async substitute(fontDict, sub) {
    const { K, ctx } = this;
    const prog = await this.program(sub.file);
    const enc = encodingOf(K, fontDict);
    const widths = new Array(256);
    let flags;
    let descriptor;
    if (prog.kind === 'tt') {
      const p = prog.parsed;
      // Effective code → glyph name in the original font.
      const base = TABLES[enc.base] || STANDARD;
      const want = (c) => (enc.diffs.has(c) ? enc.diffs.get(c) : base[c]);
      const exactWin = (enc.base === 'WinAnsi' || enc.base === 'MacRoman') && !enc.diffs.size && !(enc.raw instanceof K.PDFDict);
      let names;
      if (exactWin) {
        fontDict.set(K.N('Encoding'), K.N(`${enc.base}Encoding`));
        names = TABLES[enc.base];
      } else {
        const diffs = [];
        for (let c = 0; c < 256; c++) { const w = want(c); if (w && w !== WIN_ANSI[c] && glyphUnicode(w) != null) diffs.push([c, w]); }
        if (!diffs.length || this.part === 1) {
          fontDict.set(K.N('Encoding'), K.N('WinAnsiEncoding'));
          if (diffs.length) this.warn(`Font ${K.nm(K.get(fontDict, 'BaseFont'))}: custom character encoding simplified to WinAnsi for PDF/A-1 (a few symbols may change).`);
          names = WIN_ANSI;
        } else {
          const arr = [];
          let last = -2;
          for (const [c, w] of diffs) { if (c !== last + 1) arr.push(c); arr.push(K.N(w)); last = c; }
          fontDict.set(K.N('Encoding'), ctx.obj({ Type: 'Encoding', BaseEncoding: 'WinAnsiEncoding', Differences: arr }));
          names = WIN_ANSI.slice();
          for (const [c, w] of diffs) names[c] = w;
        }
      }
      for (let c = 0; c < 256; c++) widths[c] = names[c] ? p.widthOfUnicode(glyphUnicode(names[c])) : Math.round(p.notdef);
      flags = 32 | (sub.italic ? 64 : 0) | (p.fixed ? 1 : 0);
      descriptor = ctx.obj({
        Type: 'FontDescriptor', FontName: K.N(p.fontName), Flags: flags, FontBBox: p.bbox, ItalicAngle: p.italicAngle,
        Ascent: p.ascent, Descent: p.descent, CapHeight: p.capHeight, StemV: sub.bold ? 120 : 80, FontFile2: prog.ref,
      });
      fontDict.set(K.N('Subtype'), K.N('TrueType'));
      fontDict.set(K.N('BaseFont'), K.N(p.fontName));
    } else {
      const p = prog.parsed;
      const afm = prog.afm;
      let names;
      if (sub.symbolic) {
        // The CFF's built-in encoding is StandardEncoding; spell out the real Symbol/Dingbats encoding.
        const se = (await getStdFonts()).Encodings[AFM_FOR[sub.file] === 'Symbol' ? 'Symbol' : 'ZapfDingbats'];
        names = new Array(256).fill(null);
        const uni = new Map();
        for (const [u, [code, name]] of Object.entries(se.unicodeMappings)) { names[code] = name; uni.set(code, +u); }
        // ToUnicode so text in the renamed font still copies/searches as the right symbols.
        const lines = [...uni].filter(([c]) => !enc.diffs.has(c)).map(([c, u]) => `<${c.toString(16).padStart(2, '0')}> <${u.toString(16).padStart(4, '0')}>`);
        const chunks = [];
        for (let i = 0; i < lines.length; i += 100) chunks.push(`${Math.min(100, lines.length - i)} beginbfchar\n${lines.slice(i, i + 100).join('\n')}\nendbfchar`);
        const cmap = `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<00> <ff>\nendcodespacerange\n${chunks.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
        if (!K.has(fontDict, 'ToUnicode')) fontDict.set(K.N('ToUnicode'), ctx.register(ctx.flateStream(new TextEncoder().encode(cmap))));
        for (const [c, n] of enc.diffs) names[c] = n;
        const arr = [];
        let last = -2;
        for (let c = 0; c < 256; c++) { if (!names[c] || !p.widths.has(names[c])) continue; if (c !== last + 1) arr.push(c); arr.push(K.N(names[c])); last = c; }
        fontDict.set(K.N('Encoding'), ctx.obj({ Type: 'Encoding', Differences: arr }));
        flags = 4;
      } else {
        const base = TABLES[enc.base] || STANDARD;
        names = base.slice();
        for (const [c, n] of enc.diffs) names[c] = n;
        flags = 32 | (sub.serif ? 2 : 0) | (sub.fixed ? 1 : 0) | (sub.italic ? 64 : 0);
      }
      const nd = p.widths.get('.notdef') || 0;
      for (let c = 0; c < 256; c++) widths[c] = Math.round(names[c] && p.widths.has(names[c]) ? p.widths.get(names[c]) : nd);
      descriptor = ctx.obj({
        Type: 'FontDescriptor', FontName: K.N(p.fontName), Flags: flags, FontBBox: p.bbox, ItalicAngle: p.italicAngle,
        Ascent: Math.round(afm.Ascender ?? p.bbox[3]), Descent: Math.round(afm.Descender ?? p.bbox[1]), CapHeight: Math.round(afm.CapHeight ?? p.bbox[3] * 0.7),
        StemV: Math.round(afm.StdVW ?? 80), FontFile3: prog.ref,
      });
      fontDict.set(K.N('Subtype'), K.N('Type1'));
      fontDict.set(K.N('BaseFont'), K.N(p.fontName));
    }
    fontDict.set(K.N('FirstChar'), ctx.obj(0));
    fontDict.set(K.N('LastChar'), ctx.obj(255));
    fontDict.set(K.N('Widths'), ctx.obj(widths));
    fontDict.set(K.N('FontDescriptor'), ctx.register(descriptor));
  }

  /** A fresh WinAnsi Liberation Sans font (for invisible OCR-style text). */
  async invisibleFont() {
    if (this._inv) return this._inv;
    const { ctx, K } = this;
    const d = ctx.obj({ Type: 'Font', Subtype: 'TrueType', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding' });
    await this.substitute(d, { file: 'LiberationSans-Regular.ttf', kind: 'tt' });
    const prog = await this.program('LiberationSans-Regular.ttf');
    const widths = K.arr(K.get(d, 'Widths')).asArray().map((x) => K.num(x));
    const uniToCode = new Map();
    for (let c = 32; c < 256; c++) { const u = glyphUnicode(WIN_ANSI[c]); if (u != null && !uniToCode.has(u)) uniToCode.set(u, c); }
    this._inv = { ref: ctx.register(d), widths, uniToCode, prog };
    return this._inv;
  }
}

/* ------------------------------------------------------------------ */
/* Rasterize a page (with invisible text)                              */
/* ------------------------------------------------------------------ */

async function rasterizePage(lib, doc, pdfjsDoc, pageIndex, fonts, { dpi = 200 } = {}) {
  const K = kit(lib, doc.context);
  const ctx = doc.context;
  const pg = await pdfjsDoc.getPage(pageIndex + 1);
  const [x0, y0, x1, y1] = pg.view;
  const w = x1 - x0;
  const hh = y1 - y0;
  const scale = Math.min(dpi / 72, 5000 / Math.max(w, hh));
  const vp = pg.getViewport({ scale, rotation: 0 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(vp.width));
  canvas.height = Math.max(1, Math.round(vp.height));
  const g = canvas.getContext('2d', { alpha: false });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  await pg.render({ canvas, canvasContext: g, viewport: vp, annotationMode: 0 }).promise;
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
  const img = await doc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
  canvas.width = canvas.height = 1;
  const tc = await pg.getTextContent();
  const inv = await fonts.invisibleFont();
  const fmt = (v) => (Math.abs(v) < 1e-6 ? '0' : (+v.toFixed(4)).toString());
  let ops = `q ${fmt(w)} 0 0 ${fmt(hh)} ${fmt(x0)} ${fmt(y0)} cm /Im0 Do Q\n`;
  let dropped = 0;
  const textOps = [];
  for (const it of tc.items) {
    if (!it.str || !it.str.trim()) continue;
    const t = it.transform;
    const sx = Math.hypot(t[0], t[1]);
    if (!sx) continue;
    let hex = '';
    let natural = 0;
    for (const ch of it.str) {
      let c = inv.uniToCode.get(ch.codePointAt(0));
      if (c == null) { c = 32; dropped++; }
      hex += c.toString(16).padStart(2, '0');
      natural += inv.widths[c] / 1000;
    }
    const tz = natural > 0 && it.width > 0 ? (100 * it.width) / (natural * sx) : 100;
    textOps.push(`${fmt(t[0])} ${fmt(t[1])} ${fmt(t[2])} ${fmt(t[3])} ${fmt(t[4])} ${fmt(t[5])} Tm ${fmt(Math.max(1, Math.min(1000, tz)))} Tz <${hex}> Tj`);
  }
  if (textOps.length) ops += `BT 3 Tr /F0 1 Tf\n${textOps.join('\n')}\nET\n`;
  pg.cleanup();
  const page = doc.getPage(pageIndex);
  const stream = ctx.flateStream(new TextEncoder().encode(ops));
  page.node.set(K.N('Contents'), ctx.register(stream));
  page.node.set(K.N('Resources'), ctx.obj({ XObject: { Im0: img.ref }, Font: { F0: inv.ref } }));
  page.node.delete(K.N('Group'));
  return { dropped };
}

/* ------------------------------------------------------------------ */
/* XMP / Info                                                          */
/* ------------------------------------------------------------------ */

const xmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const pad = (n, l = 2) => String(n).padStart(l, '0');

function dateStrings(d) {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const oh = pad(Math.floor(Math.abs(off) / 60));
  const om = pad(Math.abs(off) % 60);
  const base = [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate()), pad(d.getHours()), pad(d.getMinutes()), pad(d.getSeconds())];
  return {
    pdf: `D:${base.join('')}${sign}${oh}'${om}'`,
    xmp: `${base[0]}-${base[1]}-${base[2]}T${base[3]}:${base[4]}:${base[5]}${sign}${oh}:${om}`,
  };
}

function buildXmp({ part, title, author, subject, keywords, creator, producer, created, modified }) {
  const li = (v) => `<rdf:Alt><rdf:li xml:lang="x-default">${xmlEsc(v)}</rdf:li></rdf:Alt>`;
  const lines = [
    '<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    ' <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '  <rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/">',
    `   <pdfaid:part>${part}</pdfaid:part>`,
    '   <pdfaid:conformance>B</pdfaid:conformance>',
    '  </rdf:Description>',
    '  <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    '   <dc:format>application/pdf</dc:format>',
    title ? `   <dc:title>${li(title)}</dc:title>` : null,
    author ? `   <dc:creator><rdf:Seq><rdf:li>${xmlEsc(author)}</rdf:li></rdf:Seq></dc:creator>` : null,
    subject ? `   <dc:description>${li(subject)}</dc:description>` : null,
    '  </rdf:Description>',
    '  <rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/">',
    `   <xmp:CreateDate>${created}</xmp:CreateDate>`,
    `   <xmp:ModifyDate>${modified}</xmp:ModifyDate>`,
    `   <xmp:MetadataDate>${modified}</xmp:MetadataDate>`,
    creator ? `   <xmp:CreatorTool>${xmlEsc(creator)}</xmp:CreatorTool>` : null,
    '  </rdf:Description>',
    '  <rdf:Description rdf:about="" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">',
    `   <pdf:Producer>${xmlEsc(producer)}</pdf:Producer>`,
    keywords ? `   <pdf:Keywords>${xmlEsc(keywords)}</pdf:Keywords>` : null,
    '  </rdf:Description>',
    ' </rdf:RDF>',
    '</x:xmpmeta>',
  ].filter((l) => l != null);
  const padding = (' '.repeat(99) + '\n').repeat(20);
  return lines.join('\n') + '\n' + padding + '<?xpacket end="w"?>';
}

/* ------------------------------------------------------------------ */
/* Conversion                                                          */
/* ------------------------------------------------------------------ */

/**
 * Convert to PDF/A-{part}b.
 * opts: { part: 1|2|3, password, rasterize: true (pages with unfixable fonts / PDF/A-1 transparency), dpi, onStatus }
 * → { bytes, report: { done: string[], warnings: string[], rasterized: number[] } }
 */
export async function convertToPdfA(bytes, { part = 2, password, rasterize = true, dpi = 200, onStatus = () => {} } = {}) {
  const lib = await getPdfLib();
  const { PDFDocument, PDFHeader, decodePDFRawStream, PDFRawStream } = lib;
  const done = [];
  const warnings = [];
  const warn = (m) => { if (!warnings.includes(m)) warnings.push(m); };
  onStatus('Reading PDF...');
  const loadOpts = { updateMetadata: false, ...(password != null ? { password } : {}) };
  const doc = await PDFDocument.load(bytes.slice().buffer, loadOpts);
  if (password != null) done.push('Removed password protection / encryption');
  const ctx = doc.context;
  const K = kit(lib, ctx);
  const { N } = K;
  const cat = doc.catalog;
  const pages = doc.getPages();

  // Capture metadata first (before anything is changed).
  const g = (fn) => { try { return fn(); } catch { return undefined; } };
  const meta = {
    title: g(() => doc.getTitle()), author: g(() => doc.getAuthor()), subject: g(() => doc.getSubject()),
    keywords: g(() => doc.getKeywords()), creator: g(() => doc.getCreator()), created: g(() => doc.getCreationDate()),
  };
  let sigCount = 0;

  // --- Forms: build missing appearances (they may need fonts, which are fixed below).
  const acro = K.dictOf(K.get(cat, 'AcroForm'));
  if (acro) {
    if (K.del(acro, 'XFA')) done.push('Removed XFA form data');
    const needs = K.L(K.get(acro, 'NeedAppearances'));
    if (needs && needs.asBoolean && needs.asBoolean()) {
      try { doc.getForm().updateFieldAppearances(); await doc.flush(); done.push('Generated form field appearances'); } catch { warn('Some form fields have no appearance and could not be generated.'); }
    }
    K.del(acro, 'NeedAppearances');
  }

  // --- Which pages must be rasterized?
  const analysis = await analyze(bytes, { password });
  const raster = new Set(rasterize ? analysis.unfixableFontPages : []);
  if (part === 1 && rasterize) for (const t of analysis.transparency) raster.add(t.page);
  if (!rasterize) {
    if (analysis.unfixableFontPages.length) warn(`${analysis.fonts.filter((f) => !f.fixable).length} font(s) are not embedded and have no substitute, so the result will not be valid PDF/A. Enable "Rasterize" to fix this.`);
    if (part === 1 && analysis.transparency.length) warn(`${analysis.transparency.length} page(s) use transparency, which PDF/A-1 forbids, so the result will not be valid PDF/A-1. Choose PDF/A-2b or enable "Rasterize".`);
  }

  const fe = new FontEmbedder(lib, doc, part, warn);
  if (raster.size) {
    onStatus(`Rasterizing ${raster.size} page${raster.size > 1 ? 's' : ''}...`);
    const pdf = await openPdfjs(bytes, password);
    let dropped = 0;
    try {
      for (const i of [...raster].sort((a, b) => a - b)) {
        onStatus(`Rasterizing page ${i + 1}...`);
        const r = await rasterizePage(lib, doc, pdf, i, fe, { dpi });
        dropped += r.dropped;
      }
    } finally { pdf.destroy(); }
    const why = [analysis.unfixableFontPages.length ? 'fonts that cannot be embedded' : null, part === 1 && analysis.transparency.length ? 'transparency' : null].filter(Boolean).join(' / ');
    done.push(`Converted ${raster.size} page${raster.size > 1 ? 's' : ''} (${[...raster].map((i) => i + 1).join(', ')}) to images because of ${why}; text stays searchable through an invisible text layer`);
    if (dropped) warn(`${dropped} character${dropped > 1 ? 's' : ''} outside the Latin-1 range could not be included in the invisible text layer of rasterized pages.`);
  }

  // --- Fonts.
  onStatus('Embedding fonts...');
  const fontFix = [];
  for (const [, obj] of [...allObjects(ctx)]) {
    const d = K.dictOf(obj);
    if (!d || !isFontDict(K, d)) continue;
    const sub = K.nm(K.get(d, 'Subtype'));
    if (sub === 'Type0') {
      const desc = K.arr(K.get(d, 'DescendantFonts'));
      const cid = desc && K.dictOf(desc.get(0));
      if (cid && K.nm(K.get(cid, 'Subtype')) === 'CIDFontType2' && !K.has(cid, 'CIDToGIDMap')) cid.set(N('CIDToGIDMap'), N('Identity'));
      const fd = K.dictOf(K.get(cid, 'FontDescriptor'));
      if (fd) {
        if (part === 1) {
          const ff2 = K.L(K.get(fd, 'FontFile2'));
          const subset = /^[A-Z]{6}\+/.test(K.nm(K.get(d, 'BaseFont')) || '');
          if (subset && ff2 instanceof lib.PDFStream && K.nm(K.get(cid, 'CIDToGIDMap')) === 'Identity') {
            try {
              const n = trueTypeGlyphCount(ff2 instanceof PDFRawStream ? decodePDFRawStream(ff2).decode() : ff2.getContents());
              if (n) { const bits = new Uint8Array(Math.ceil(n / 8)); for (let i = 0; i < n; i++) bits[i >> 3] |= 0x80 >> (i & 7); fd.set(N('CIDSet'), ctx.register(ctx.flateStream(bits))); }
            } catch { warn('A CID font subset is missing its CIDSet and it could not be rebuilt.'); }
          } else if (subset && !K.has(fd, 'CIDSet')) warn(`Font ${K.nm(K.get(d, 'BaseFont'))} is a CID subset without CIDSet (required by PDF/A-1). Try PDF/A-2b.`);
        } else K.del(fd, 'CIDSet');
      }
      continue;
    }
    if (sub === 'Type3') continue;
    const fd = K.dictOf(K.get(d, 'FontDescriptor'));
    const embedded = fd && (K.has(fd, 'FontFile') || K.has(fd, 'FontFile2') || K.has(fd, 'FontFile3'));
    if (embedded) {
      if (sub === 'MMType1') d.set(N('Subtype'), N('Type1'));
      // CharSet: PDF/A-1 requires it for Type 1 subsets; PDF/A-2 only requires it to be complete if present.
      const subset = /^[A-Z]{6}\+/.test(K.nm(K.get(d, 'BaseFont')) || '');
      if (part === 1 && subset && (K.has(fd, 'FontFile') || K.has(fd, 'FontFile3'))) {
        try {
          let names;
          const ff = K.L(K.get(fd, 'FontFile'));
          const ff3 = K.L(K.get(fd, 'FontFile3'));
          const data = (s) => (s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : s.getContents());
          if (ff) names = type1GlyphNames(data(ff), K.num(K.get(ff.dict, 'Length1')) || 0);
          else if (ff3 && K.nm(K.get(ff3.dict, 'Subtype')) === 'Type1C') names = parseCff(data(ff3)).glyphs;
          if (names && names.size) fd.set(N('CharSet'), lib.PDFString.of([...names].filter((n) => n !== '.notdef').map((n) => '/' + n).join('')));
        } catch { warn(`Could not rebuild the CharSet of font ${K.nm(K.get(d, 'BaseFont'))}.`); }
      } else if (part !== 1) K.del(fd, 'CharSet');
      continue;
    }
    const base = K.nm(K.get(d, 'BaseFont')) || '';
    const s = substituteFor(base);
    if (!s) continue; // pages using it were rasterized (or a warning was issued)
    await fe.substitute(d, s);
    fontFix.push(`${base.replace(/^[A-Z]{6}\+/, '')} → ${K.nm(K.get(d, 'BaseFont'))}`);
  }
  if (fontFix.length) done.push(`Embedded ${fontFix.length} font${fontFix.length > 1 ? 's' : ''} using metric-compatible substitutes (${[...new Set(fontFix)].slice(0, 6).join(', ')}${fontFix.length > 6 ? ', ...' : ''})`);

  // --- Colour: output intent + DefaultCMYK.
  onStatus('Adding colour profile...');
  const icc = srgbIcc();
  const iccRef = ctx.register(ctx.flateStream(icc, { N: 3 }));
  const oi = ctx.obj({ Type: 'OutputIntent', S: 'GTS_PDFA1', OutputConditionIdentifier: lib.PDFString.of('sRGB IEC61966-2.1'), Info: lib.PDFString.of('sRGB IEC61966-2.1'), RegistryName: lib.PDFString.of('http://www.color.org'), DestOutputProfile: iccRef });
  cat.set(N('OutputIntents'), ctx.obj([ctx.register(oi)]));
  done.push('Added an sRGB output intent (ICC v2 profile)');
  let cmykRef = null;
  try {
    const cmyk = await assetLoader('cmyk.icc');
    cmykRef = ctx.register(ctx.flateStream(cmyk, { N: 4, Alternate: 'DeviceCMYK' }));
  } catch { warn('Could not load the CMYK profile; DeviceCMYK colours may not validate.'); }
  const cmykCS = cmykRef ? ctx.register(ctx.obj([N('ICCBased'), cmykRef])) : null;

  // --- Walk every object and fix what PDF/A forbids.
  onStatus('Removing forbidden content...');
  const counts = { js: 0, actions: 0, aa: 0, annotsRemoved: 0, annotsFixed: 0, ap: 0, interp: 0, ext: 0, lzw: 0, gs: 0, meta: 0, ps: 0, oc: 0 };
  const fixAction = (holder, key) => {
    const a = K.dictOf(K.get(holder, key));
    if (!a) return;
    const s = K.nm(K.get(a, 'S'));
    const bad = FORBIDDEN_ACTIONS.has(s) || (s === 'Named' && part === 1 && !ALLOWED_NAMED_1.has(K.nm(K.get(a, 'N'))));
    if (bad) { holder.delete(N(key)); if (s === 'JavaScript') counts.js++; else counts.actions++; return; }
    // Chained actions (/Next) could hide forbidden ones; drop the chain.
    K.del(a, 'Next');
  };

  for (const [d, ref, obj] of [...allDicts(lib, ctx)]) {
    if (K.del(d, 'AA')) counts.aa++;
    if (K.has(d, 'A')) fixAction(d, 'A');
    if (part === 1 && K.del(d, 'OC')) counts.oc++;
    const type = K.nm(K.get(d, 'Type'));
    const subtype = K.nm(K.get(d, 'Subtype'));
    if (obj instanceof lib.PDFStream) {
      if (K.del(d, 'F') | K.del(d, 'FFilter') | K.del(d, 'FDecodeParms')) counts.ext++;
      const flt = K.L(K.get(d, 'Filter'));
      const list = flt instanceof lib.PDFArray ? flt.asArray().map((x) => K.nm(x)) : flt ? [K.nm(flt)] : [];
      if (list.includes('LZWDecode') && obj instanceof PDFRawStream) {
        try {
          const raw = decodePDFRawStream(obj).decode();
          const dict = d.clone(ctx);
          dict.delete(N('Filter')); dict.delete(N('DecodeParms')); dict.delete(N('Length'));
          const fresh = ctx.flateStream(raw, {});
          for (const [k, v] of dict.entries()) fresh.dict.set(k, v);
          ctx.assign(ref, fresh);
          counts.lzw++;
        } catch { warn('A stream uses LZW compression (forbidden) and could not be re-encoded.'); }
      }
    }
    if (subtype === 'Image' || type === 'XObject' && subtype === 'Image') {
      const it = K.L(K.get(d, 'Interpolate'));
      if (it && it.asBoolean && it.asBoolean()) { d.set(N('Interpolate'), lib.PDFBool.False); counts.interp++; }
      K.del(d, 'Alternates'); K.del(d, 'OPI');
    }
    if (subtype === 'Form') {
      K.del(d, 'OPI'); K.del(d, 'PS');
      if (K.nm(K.get(d, 'Subtype2')) === 'PS') K.del(d, 'Subtype2');
      if (part === 1) { const grp = K.dictOf(K.get(d, 'Group')); if (grp && K.nm(K.get(grp, 'S')) === 'Transparency') d.delete(N('Group')); }
    }
    if (subtype === 'PS' && obj instanceof lib.PDFStream) {
      // PostScript XObjects are forbidden: replace with an empty form.
      ctx.assign(ref, ctx.stream(new Uint8Array(0), { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 0, 0] }));
      counts.ps++;
    }
    if (type === 'ExtGState' || ['TR', 'TR2', 'HTP', 'HTO', 'BM', 'RI'].some((k) => K.has(d, k))) {
      let changed = K.del(d, 'TR') | K.del(d, 'HTP');
      const tr2 = K.get(d, 'TR2');
      if (tr2 && K.nm(tr2) !== 'Default') { d.delete(N('TR2')); changed = 1; }
      if (part !== 1 && K.del(d, 'HTO')) changed = 1;
      const ri = K.nm(K.get(d, 'RI'));
      if (ri && !INTENTS.has(ri)) { d.delete(N('RI')); changed = 1; }
      const bm = K.L(K.get(d, 'BM'));
      const bmName = bm instanceof lib.PDFArray ? K.nm(bm.get(0)) : K.nm(bm);
      if (bm && (!bmName || !BLEND_STD.has(bmName))) { d.set(N('BM'), N('Normal')); changed = 1; }
      if (changed) counts.gs++;
    }
    // Metadata on objects other than the catalog: may contain non-PDF/A XMP - drop it.
    if (d !== cat && K.has(d, 'Metadata') && type !== 'Catalog') { d.delete(N('Metadata')); counts.meta++; }
    // Transparency groups using device CMYK need a calibrated space (PDF/A-2).
    const grp = K.dictOf(K.get(d, 'Group'));
    if (grp && cmykCS && K.nm(K.get(grp, 'CS')) === 'DeviceCMYK') grp.set(N('CS'), cmykCS);
    if (K.nm(K.get(d, 'FT')) === 'Sig' && K.has(d, 'V')) sigCount++;
  }

  // --- Pages and annotations.
  const allowedAnnots = part === 1 ? ANNOTS_1 : part === 3 ? new Set([...ANNOTS_2, 'FileAttachment']) : ANNOTS_2;
  for (const page of pages) {
    const node = page.node;
    K.del(node, 'AA'); K.del(node, 'PresSteps');
    if (part === 1) {
      const grp = K.dictOf(K.get(node, 'Group'));
      if (grp) node.delete(N('Group'));
    }
    // DefaultCMYK so DeviceCMYK content is colour-managed.
    if (cmykCS) {
      const res = node.Resources ? node.Resources() : K.dictOf(K.get(node, 'Resources'));
      const rds = res ? resourceDicts(K, res) : [];
      for (const rd of rds) {
        let cs = K.dictOf(K.get(rd, 'ColorSpace'));
        if (!cs) { cs = ctx.obj({}); rd.set(N('ColorSpace'), cs); }
        if (!K.has(cs, 'DefaultCMYK')) cs.set(N('DefaultCMYK'), cmykCS);
      }
    }
    const annots = K.arr(K.get(node, 'Annots'));
    if (!annots) continue;
    const keep = [];
    for (let i = 0; i < annots.size(); i++) {
      const aRef = annots.get(i);
      const a = K.dictOf(aRef);
      if (!a) continue;
      const sub = K.nm(K.get(a, 'Subtype'));
      let f = K.num(K.get(a, 'F')) || 0;
      if (!allowedAnnots.has(sub) || (f & (1 | 2 | 32 | 256) && sub !== 'Popup')) { counts.annotsRemoved++; continue; }
      let fixed = false;
      if (!(f & 4)) { f |= 4; fixed = true; }
      a.set(N('F'), ctx.obj(f));
      if (part === 1) { const ca = K.num(K.get(a, 'CA')); if (ca != null && ca !== 1) { a.set(N('CA'), ctx.obj(1)); fixed = true; } }
      const ap = K.dictOf(K.get(a, 'AP'));
      if (ap) { if (K.del(ap, 'D') | K.del(ap, 'R')) fixed = true; }
      const rect = K.arr(K.get(a, 'Rect'));
      const r = rect ? rect.asArray().map((x) => K.num(x) || 0) : [0, 0, 0, 0];
      const w = Math.abs(r[2] - r[0]);
      const hh = Math.abs(r[3] - r[1]);
      if (part !== 1 && !ap && sub !== 'Popup' && sub !== 'Link' && w > 0 && hh > 0) {
        const content = sub === 'Text' ? '1 0.92 0.4 rg 0.45 0.38 0.1 RG 1 w 1 1 18 18 re B 0.45 0.38 0.1 RG 4 13 m 16 13 l 4 9.5 m 16 9.5 l 4 6 m 12 6 l S' : '';
        const form = ctx.stream(new TextEncoder().encode(content), { Type: 'XObject', Subtype: 'Form', BBox: sub === 'Text' ? [0, 0, 20, 20] : [0, 0, w, hh], Resources: {} });
        a.set(N('AP'), ctx.obj({ N: ctx.register(form) }));
        counts.ap++;
      }
      if (sub === 'FileAttachment' && part === 3) {
        const fs = K.dictOf(K.get(a, 'FS'));
        if (fs && !K.has(fs, 'AFRelationship')) fs.set(N('AFRelationship'), N('Unspecified'));
      }
      if (fixed) counts.annotsFixed++;
      keep.push(aRef);
    }
    if (keep.length !== annots.size()) {
      if (keep.length) node.set(N('Annots'), ctx.obj(keep));
      else node.delete(N('Annots'));
    }
  }

  // --- Catalog.
  K.del(cat, 'AA');
  const oa = K.dictOf(K.get(cat, 'OpenAction'));
  if (oa && K.has(oa, 'S')) fixAction(cat, 'OpenAction');
  const names = K.dictOf(K.get(cat, 'Names'));
  if (names) {
    if (K.del(names, 'JavaScript')) counts.js++;
    if (part !== 3 && K.del(names, 'EmbeddedFiles')) done.push('Removed embedded file attachments (only allowed in PDF/A-3)');
  }
  if (part !== 3) K.del(cat, 'Collection');
  K.del(cat, 'Version');
  K.del(cat, 'Requirements');
  K.del(cat, 'Perms');
  if (part === 3 && names && K.has(names, 'EmbeddedFiles')) {
    const specs = [];
    const walk = (node, depth = 0) => {
      const nd = K.dictOf(node);
      if (!nd || depth > 20) return;
      const arr = K.arr(K.get(nd, 'Names'));
      if (arr) for (let i = 1; i < arr.size(); i += 2) specs.push(arr.get(i));
      const kids = K.arr(K.get(nd, 'Kids'));
      if (kids) for (let i = 0; i < kids.size(); i++) walk(kids.get(i), depth + 1);
    };
    walk(K.get(names, 'EmbeddedFiles'));
    for (const sref of specs) {
      const fs = K.dictOf(sref);
      if (!fs) continue;
      if (!K.has(fs, 'AFRelationship')) fs.set(N('AFRelationship'), N('Unspecified'));
      if (!K.has(fs, 'UF') && K.has(fs, 'F')) fs.set(N('UF'), K.get(fs, 'F'));
      const ef = K.dictOf(K.get(fs, 'EF'));
      const stream = ef && K.dictOf(K.get(ef, 'F'));
      if (stream && !K.has(stream, 'Subtype')) stream.set(N('Subtype'), N('application/octet-stream'));
    }
    if (specs.length) { cat.set(N('AF'), ctx.obj(specs)); done.push(`Kept ${specs.length} attachment${specs.length > 1 ? 's' : ''} as PDF/A-3 associated files`); }
  }
  const ocp = K.dictOf(K.get(cat, 'OCProperties'));
  if (ocp) {
    if (part === 1) { cat.delete(N('OCProperties')); done.push('Removed optional content (layers): all layers are now always visible'); }
    else {
      const ocgs = K.arr(K.get(ocp, 'OCGs'));
      const fixCfg = (cfg, name) => {
        const c = K.dictOf(cfg);
        if (!c) return;
        if (!K.has(c, 'Name')) c.set(N('Name'), lib.PDFString.of(name));
        K.del(c, 'AS');
        const order = K.arr(K.get(c, 'Order'));
        if (order && ocgs) {
          const present = new Set();
          const collect = (a, depth = 0) => { if (!a || depth > 10) return; for (const x of a.asArray()) { if (x instanceof lib.PDFRef) present.add(x.objectNumber); const sub = K.arr(x); if (sub) collect(sub, depth + 1); } };
          collect(order);
          for (const x of ocgs.asArray()) if (x instanceof lib.PDFRef && !present.has(x.objectNumber)) order.push(x);
        }
      };
      fixCfg(K.get(ocp, 'D'), 'Default');
      const cfgs = K.arr(K.get(ocp, 'Configs'));
      if (cfgs) cfgs.asArray().forEach((c, i) => fixCfg(c, `Configuration ${i + 1}`));
    }
  }

  const tally = [
    counts.js && `${counts.js} JavaScript action${counts.js > 1 ? 's' : ''}`,
    counts.actions && `${counts.actions} forbidden action${counts.actions > 1 ? 's' : ''} (launch, sound, movie, reset...)`,
    counts.aa && `${counts.aa} automatic trigger${counts.aa > 1 ? 's' : ''} (AA)`,
    counts.annotsRemoved && `${counts.annotsRemoved} hidden or unsupported annotation${counts.annotsRemoved > 1 ? 's' : ''}`,
    counts.ps && `${counts.ps} PostScript object${counts.ps > 1 ? 's' : ''}`,
    counts.ext && `${counts.ext} external stream reference${counts.ext > 1 ? 's' : ''}`,
  ].filter(Boolean);
  if (tally.length) done.push(`Removed ${tally.join(', ')}`);
  if (counts.annotsFixed) done.push(`Fixed print/visibility flags on ${counts.annotsFixed} annotation${counts.annotsFixed > 1 ? 's' : ''}`);
  if (counts.ap) done.push(`Added appearance streams to ${counts.ap} annotation${counts.ap > 1 ? 's' : ''}`);
  if (counts.lzw) done.push(`Re-compressed ${counts.lzw} LZW stream${counts.lzw > 1 ? 's' : ''} with Flate`);
  if (counts.interp) done.push(`Turned off image interpolation on ${counts.interp} image${counts.interp > 1 ? 's' : ''}`);
  if (counts.gs) done.push(`Cleaned ${counts.gs} graphics state${counts.gs > 1 ? 's' : ''} (transfer functions, blend modes)`);
  if (sigCount) warn(`This PDF had ${sigCount} digital signature${sigCount > 1 ? 's' : ''}. Converting rewrites the file, so ${sigCount > 1 ? 'they are' : 'it is'} no longer valid. Sign the PDF/A file again if needed.`);

  // --- Info + XMP.
  onStatus('Writing metadata...');
  const now = new Date();
  const created = meta.created instanceof Date && !isNaN(meta.created) ? meta.created : now;
  const cs = dateStrings(created);
  const ms = dateStrings(now);
  const producer = 'OneForAll PDF/A converter (pdf-lib)';
  const info = ctx.obj({});
  const hexText = (s) => lib.PDFHexString.fromText(s);
  if (meta.title) info.set(N('Title'), hexText(meta.title));
  if (meta.author) info.set(N('Author'), hexText(meta.author));
  if (meta.subject) info.set(N('Subject'), hexText(meta.subject));
  if (meta.keywords) info.set(N('Keywords'), hexText(meta.keywords));
  if (meta.creator) info.set(N('Creator'), hexText(meta.creator));
  info.set(N('Producer'), hexText(producer));
  info.set(N('CreationDate'), lib.PDFString.of(cs.pdf));
  info.set(N('ModDate'), lib.PDFString.of(ms.pdf));
  ctx.trailerInfo.Info = ctx.register(info);
  const xmp = new TextEncoder().encode(buildXmp({ part, ...meta, producer, created: cs.xmp, modified: ms.xmp }));
  const metaStream = ctx.stream(xmp, { Type: 'Metadata', Subtype: 'XML' });
  cat.set(N('Metadata'), ctx.register(metaStream));
  done.push(`Wrote XMP metadata identifying the file as PDF/A-${part}b`);

  // --- Trailer ID, header, unused objects.
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  const oldId = K.arr(ctx.trailerInfo.ID);
  const first = oldId && oldId.get(0) instanceof lib.PDFHexString ? oldId.get(0) : lib.PDFHexString.of(id);
  ctx.trailerInfo.ID = ctx.obj([first, lib.PDFHexString.of(id)]);
  delete ctx.trailerInfo.Encrypt;
  ctx.header = PDFHeader.forVersion(1, part === 1 ? 4 : 7);
  prune(lib, ctx);

  onStatus('Saving...');
  const out = await doc.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false });
  return { bytes: out, report: { done, warnings, rasterized: [...raster].sort((a, b) => a - b) } };
}

/** Delete objects that are no longer reachable from the trailer. */
function prune(lib, ctx) {
  const { PDFRef, PDFDict, PDFArray, PDFStream } = lib;
  const seen = new Set();
  const stack = [ctx.trailerInfo.Root, ctx.trailerInfo.Info, ctx.trailerInfo.ID].filter(Boolean);
  while (stack.length) {
    const x = stack.pop();
    if (x instanceof PDFRef) {
      if (seen.has(x.objectNumber)) continue;
      seen.add(x.objectNumber);
      const o = ctx.lookup(x);
      if (o) stack.push(o);
    } else if (x instanceof PDFDict) for (const [, v] of x.entries()) stack.push(v);
    else if (x instanceof PDFArray) for (const v of x.asArray()) stack.push(v);
    else if (x instanceof PDFStream) stack.push(x.dict);
  }
  let n = 0;
  for (const [ref] of ctx.enumerateIndirectObjects()) if (!seen.has(ref.objectNumber)) { ctx.delete(ref); n++; }
  return n;
}

/* ------------------------------------------------------------------ */
/* Programmatic check                                                  */
/* ------------------------------------------------------------------ */

/**
 * Re-open a converted file and test the PDF/A requirements that most often fail.
 * → [{ label, ok, detail }]
 */
export async function checkPdfA(bytes, part) {
  const lib = await getPdfLib();
  const checks = [];
  const add = (label, ok, detail = '') => checks.push({ label, ok: !!ok, detail });
  const head = String.fromCharCode(...bytes.subarray(0, 32));
  const hm = /^%PDF-1\.(\d)\r?\n%([\x80-\xff]{4})/.exec(head);
  add('File header and binary marker', hm && (part !== 1 || +hm[1] <= 4), hm ? `PDF 1.${hm[1]}` : 'header malformed');
  const tail = String.fromCharCode(...bytes.subarray(Math.max(0, bytes.length - 64)));
  add('Nothing after the final %%EOF', /%%EOF\r?\n?$/.test(tail));
  let all = '';
  for (let i = 0; i < bytes.length; i += 0x8000) all += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  if (part === 1) add('No object or cross-reference streams (PDF 1.4)', !/\/Type\s*\/(ObjStm|XRef)\b/.test(all));
  const doc = await lib.PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  const ctx = doc.context;
  const K = kit(lib, ctx);
  const cat = doc.catalog;
  add('Not encrypted', !ctx.trailerInfo.Encrypt);
  const id = K.arr(ctx.trailerInfo.ID);
  add('Trailer has a file identifier (ID)', id && id.size() === 2);
  // XMP
  const ms = K.L(K.get(cat, 'Metadata'));
  let xml = '';
  if (ms instanceof lib.PDFStream) xml = new TextDecoder().decode(ms instanceof lib.PDFRawStream ? lib.decodePDFRawStream(ms).decode() : ms.getContents());
  const pm = /<pdfaid:part>(\d)<\/pdfaid:part>/.exec(xml);
  const cm = /<pdfaid:conformance>([AB])<\/pdfaid:conformance>/.exec(xml);
  add('XMP metadata declares PDF/A', pm && +pm[1] === part && cm, pm ? `part ${pm[1]}, conformance ${cm ? cm[1] : '?'}` : 'missing');
  add('XMP stream is uncompressed', ms instanceof lib.PDFStream && !K.has(ms.dict, 'Filter'));
  const info = K.dictOf(ctx.trailerInfo.Info);
  const infoText = (k) => K.text(K.get(info, k));
  const xmpVal = (re) => { const m = re.exec(xml); return m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&') : null; };
  const pairs = [
    ['Title', /<dc:title><rdf:Alt><rdf:li xml:lang="x-default">([\s\S]*?)<\/rdf:li>/],
    ['Author', /<dc:creator><rdf:Seq><rdf:li>([\s\S]*?)<\/rdf:li>/],
    ['Subject', /<dc:description><rdf:Alt><rdf:li xml:lang="x-default">([\s\S]*?)<\/rdf:li>/],
    ['Keywords', /<pdf:Keywords>([\s\S]*?)<\/pdf:Keywords>/],
    ['Creator', /<xmp:CreatorTool>([\s\S]*?)<\/xmp:CreatorTool>/],
    ['Producer', /<pdf:Producer>([\s\S]*?)<\/pdf:Producer>/],
  ];
  const mismatch = pairs.filter(([k, re]) => (infoText(k) || null) !== xmpVal(re)).map(([k]) => k);
  add('Document info matches XMP', !mismatch.length, mismatch.length ? `differs: ${mismatch.join(', ')}` : '');
  // Output intent
  const ois = K.arr(K.get(cat, 'OutputIntents'));
  let oiOk = false;
  let oiDetail = 'missing';
  if (ois && ois.size()) {
    const oi = K.dictOf(ois.get(0));
    const prof = K.L(K.get(oi, 'DestOutputProfile'));
    if (K.nm(K.get(oi, 'S')) === 'GTS_PDFA1' && prof instanceof lib.PDFStream) {
      const data = prof instanceof lib.PDFRawStream ? lib.decodePDFRawStream(prof).decode() : prof.getContents();
      const ii = iccInfo(data);
      oiOk = ii.ok && (ii.cls === 'mntr' || ii.cls === 'prtr') && (part !== 1 || ii.major < 4) && K.num(K.get(prof.dict, 'N')) === 3;
      oiDetail = `${ii.space} ${ii.cls} profile, ICC v${ii.version}${ii.ok ? '' : ` (${ii.reason})`}`;
    }
  }
  add('Output intent with a valid ICC profile', oiOk, oiDetail);
  // Walk everything
  let unembedded = [], badAction = 0, js = 0, aa = 0, badAnnot = 0, flags = 0, apExtra = 0, apMissing = 0, transparency = 0, lzw = 0, ext = 0, interp = 0, widthsMissing = 0;
  for (const [d, , obj] of allDicts(lib, ctx)) {
    if (isFontDict(K, d) && !fontEmbedded(K, d)) unembedded.push(K.nm(K.get(d, 'BaseFont')));
    if (isFontDict(K, d) && ['Type1', 'TrueType'].includes(K.nm(K.get(d, 'Subtype'))) && !K.has(d, 'Widths')) widthsMissing++;
    const s = K.nm(K.get(d, 'S'));
    if (s === 'JavaScript' || K.has(d, 'JS')) js++;
    else if (s && FORBIDDEN_ACTIONS.has(s)) badAction++;
    if (K.has(d, 'AA')) aa++;
    if (obj instanceof lib.PDFStream) {
      const f = K.L(K.get(d, 'Filter'));
      const list = f instanceof lib.PDFArray ? f.asArray().map((x) => K.nm(x)) : [K.nm(f)];
      if (list.includes('LZWDecode') || list.includes('Crypt')) lzw++;
      if (K.has(d, 'F')) ext++;
    }
    const it = K.L(K.get(d, 'Interpolate'));
    if (it && it.asBoolean && it.asBoolean()) interp++;
    if (part === 1) {
      const sm = K.get(d, 'SMask');
      if (sm && K.nm(sm) !== 'None') transparency++;
      const ca = K.num(K.get(d, 'ca'));
      const CA = K.num(K.get(d, 'CA'));
      if ((ca != null && ca < 1) || (CA != null && CA < 1)) transparency++;
      const grp = K.dictOf(K.get(d, 'Group'));
      if (grp && K.nm(K.get(grp, 'S')) === 'Transparency') transparency++;
    }
  }
  const allowed = part === 1 ? ANNOTS_1 : part === 3 ? new Set([...ANNOTS_2, 'FileAttachment']) : ANNOTS_2;
  for (const p of doc.getPages()) {
    const annots = K.arr(K.get(p.node, 'Annots'));
    if (!annots) continue;
    for (const a0 of annots.asArray()) {
      const a = K.dictOf(a0);
      if (!a) continue;
      const sub = K.nm(K.get(a, 'Subtype'));
      if (!allowed.has(sub)) badAnnot++;
      const f = K.num(K.get(a, 'F')) || 0;
      if (sub !== 'Popup' && (!(f & 4) || (f & (1 | 2 | 32 | 256)))) flags++;
      const ap = K.dictOf(K.get(a, 'AP'));
      if (ap && (K.has(ap, 'D') || K.has(ap, 'R'))) apExtra++;
      if (part !== 1 && !ap && sub !== 'Popup' && sub !== 'Link') {
        const r = K.arr(K.get(a, 'Rect'));
        const v = r ? r.asArray().map((x) => K.num(x) || 0) : [0, 0, 0, 0];
        if (v[2] !== v[0] && v[3] !== v[1]) apMissing++;
      }
    }
  }
  add('All fonts embedded', !unembedded.length, unembedded.length ? [...new Set(unembedded)].join(', ') : '');
  add('Simple fonts have glyph widths', !widthsMissing, widthsMissing ? `${widthsMissing} without Widths` : '');
  add('No JavaScript', !js && !K.has(K.dictOf(K.get(cat, 'Names')), 'JavaScript'));
  add('No forbidden actions or automatic triggers', !badAction && !aa);
  add('Annotations are allowed types with print flag set', !badAnnot && !flags, badAnnot || flags ? `${badAnnot} type, ${flags} flag issue(s)` : '');
  add('Annotation appearances valid', !apExtra && !apMissing, apExtra || apMissing ? `${apExtra} extra states, ${apMissing} missing` : '');
  add('No LZW/Crypt compression or external streams', !lzw && !ext);
  add('No image interpolation', !interp);
  if (part === 1) {
    add('No transparency (PDF/A-1)', !transparency, transparency ? `${transparency} object(s)` : '');
    add('No optional content / layers (PDF/A-1)', !K.has(cat, 'OCProperties'));
    add('No embedded files (PDF/A-1)', !K.has(K.dictOf(K.get(cat, 'Names')), 'EmbeddedFiles'));
  } else if (part === 2) add('No embedded files (PDF/A-2b, non-PDF/A attachments)', !K.has(K.dictOf(K.get(cat, 'Names')), 'EmbeddedFiles'));
  return checks;
}
