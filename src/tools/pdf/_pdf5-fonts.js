// Font programs for PDF/A: embed metric-compatible substitutes for non-embedded standard fonts.
// Liberation Sans (TrueType, metric-compatible with Helvetica/Arial) and Foxit Type 1 fonts (Times, Courier,
// Symbol, Dingbats - the substitutes pdf.js itself uses) ship with pdfjs-dist.

/* ------------------------------------------------------------------ */
/* Encodings                                                           */
/* ------------------------------------------------------------------ */

const ASCII_NAMES = ['space', 'exclam', 'quotedbl', 'numbersign', 'dollar', 'percent', 'ampersand', 'quotesingle', 'parenleft', 'parenright', 'asterisk', 'plus', 'comma', 'hyphen', 'period', 'slash', 'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'colon', 'semicolon', 'less', 'equal', 'greater', 'question', 'at',
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), 'bracketleft', 'backslash', 'bracketright', 'asciicircum', 'underscore', 'grave', ...'abcdefghijklmnopqrstuvwxyz'.split(''), 'braceleft', 'bar', 'braceright', 'asciitilde'];
const WIN_HIGH = {
  128: 'Euro', 130: 'quotesinglbase', 131: 'florin', 132: 'quotedblbase', 133: 'ellipsis', 134: 'dagger', 135: 'daggerdbl', 136: 'circumflex', 137: 'perthousand', 138: 'Scaron', 139: 'guilsinglleft', 140: 'OE', 142: 'Zcaron',
  145: 'quoteleft', 146: 'quoteright', 147: 'quotedblleft', 148: 'quotedblright', 149: 'bullet', 150: 'endash', 151: 'emdash', 152: 'tilde', 153: 'trademark', 154: 'scaron', 155: 'guilsinglright', 156: 'oe', 158: 'zcaron', 159: 'Ydieresis',
};
const LATIN1 = ['space', 'exclamdown', 'cent', 'sterling', 'currency', 'yen', 'brokenbar', 'section', 'dieresis', 'copyright', 'ordfeminine', 'guillemotleft', 'logicalnot', 'hyphen', 'registered', 'macron', 'degree', 'plusminus', 'twosuperior', 'threesuperior', 'acute', 'mu', 'paragraph', 'periodcentered', 'cedilla', 'onesuperior', 'ordmasculine', 'guillemotright', 'onequarter', 'onehalf', 'threequarters', 'questiondown',
  'Agrave', 'Aacute', 'Acircumflex', 'Atilde', 'Adieresis', 'Aring', 'AE', 'Ccedilla', 'Egrave', 'Eacute', 'Ecircumflex', 'Edieresis', 'Igrave', 'Iacute', 'Icircumflex', 'Idieresis', 'Eth', 'Ntilde', 'Ograve', 'Oacute', 'Ocircumflex', 'Otilde', 'Odieresis', 'multiply', 'Oslash', 'Ugrave', 'Uacute', 'Ucircumflex', 'Udieresis', 'Yacute', 'Thorn', 'germandbls',
  'agrave', 'aacute', 'acircumflex', 'atilde', 'adieresis', 'aring', 'ae', 'ccedilla', 'egrave', 'eacute', 'ecircumflex', 'edieresis', 'igrave', 'iacute', 'icircumflex', 'idieresis', 'eth', 'ntilde', 'ograve', 'oacute', 'ocircumflex', 'otilde', 'odieresis', 'divide', 'oslash', 'ugrave', 'uacute', 'ucircumflex', 'udieresis', 'yacute', 'thorn', 'ydieresis'];

/** WinAnsiEncoding: code → glyph name. */
export const WIN_ANSI = (() => {
  const t = new Array(256).fill(null);
  ASCII_NAMES.forEach((n, i) => { t[32 + i] = n; });
  for (const [c, n] of Object.entries(WIN_HIGH)) t[+c] = n;
  LATIN1.forEach((n, i) => { t[160 + i] = n; });
  t[173] = 'hyphen';
  return t;
})();

/** StandardEncoding (the built-in encoding of the Latin standard fonts). */
export const STANDARD = (() => {
  const t = new Array(256).fill(null);
  ASCII_NAMES.forEach((n, i) => { t[32 + i] = n; });
  t[39] = 'quoteright'; t[96] = 'quoteleft';
  const hi = { 161: 'exclamdown', 162: 'cent', 163: 'sterling', 164: 'fraction', 165: 'yen', 166: 'florin', 167: 'section', 168: 'currency', 169: 'quotesingle', 170: 'quotedblleft', 171: 'guillemotleft', 172: 'guilsinglleft', 173: 'guilsinglright', 174: 'fi', 175: 'fl', 177: 'endash', 178: 'dagger', 179: 'daggerdbl', 180: 'periodcentered', 182: 'paragraph', 183: 'bullet', 184: 'quotesinglbase', 185: 'quotedblbase', 186: 'quotedblright', 187: 'guillemotright', 188: 'ellipsis', 189: 'perthousand', 191: 'questiondown', 193: 'grave', 194: 'acute', 195: 'circumflex', 196: 'tilde', 197: 'macron', 198: 'breve', 199: 'dotaccent', 200: 'dieresis', 202: 'ring', 203: 'cedilla', 205: 'hungarumlaut', 206: 'ogonek', 207: 'caron', 208: 'emdash', 225: 'AE', 227: 'ordfeminine', 232: 'Lslash', 233: 'Oslash', 234: 'OE', 235: 'ordmasculine', 241: 'ae', 245: 'dotlessi', 248: 'lslash', 249: 'oslash', 250: 'oe', 251: 'germandbls' };
  for (const [c, n] of Object.entries(hi)) t[+c] = n;
  return t;
})();

/** MacRomanEncoding differs from WinAnsi in the upper half; we only need it to resolve names. */
const MAC_HIGH = ['Adieresis', 'Aring', 'Ccedilla', 'Eacute', 'Ntilde', 'Odieresis', 'Udieresis', 'aacute', 'agrave', 'acircumflex', 'adieresis', 'atilde', 'aring', 'ccedilla', 'eacute', 'egrave', 'ecircumflex', 'edieresis', 'iacute', 'igrave', 'icircumflex', 'idieresis', 'ntilde', 'oacute', 'ograve', 'ocircumflex', 'odieresis', 'otilde', 'uacute', 'ugrave', 'ucircumflex', 'udieresis', 'dagger', 'degree', 'cent', 'sterling', 'section', 'bullet', 'paragraph', 'germandbls', 'registered', 'copyright', 'trademark', 'acute', 'dieresis', 'notequal', 'AE', 'Oslash', 'infinity', 'plusminus', 'lessequal', 'greaterequal', 'yen', 'mu', 'partialdiff', 'summation', 'product', 'pi', 'integral', 'ordfeminine', 'ordmasculine', 'Omega', 'ae', 'oslash', 'questiondown', 'exclamdown', 'logicalnot', 'radical', 'florin', 'approxequal', 'Delta', 'guillemotleft', 'guillemotright', 'ellipsis', 'space', 'Agrave', 'Atilde', 'Otilde', 'OE', 'oe', 'endash', 'emdash', 'quotedblleft', 'quotedblright', 'quoteleft', 'quoteright', 'divide', 'lozenge', 'ydieresis', 'Ydieresis', 'fraction', 'currency', 'guilsinglleft', 'guilsinglright', 'fi', 'fl', 'daggerdbl', 'periodcentered', 'quotesinglbase', 'quotedblbase', 'perthousand', 'Acircumflex', 'Ecircumflex', 'Aacute', 'Edieresis', 'Egrave', 'Iacute', 'Icircumflex', 'Idieresis', 'Igrave', 'Oacute', 'Ocircumflex', 'apple', 'Ograve', 'Uacute', 'Ucircumflex', 'Ugrave', 'dotlessi', 'circumflex', 'tilde', 'macron', 'breve', 'dotaccent', 'ring', 'cedilla', 'hungarumlaut', 'ogonek', 'caron'];
export const MAC_ROMAN = (() => {
  const t = new Array(256).fill(null);
  ASCII_NAMES.forEach((n, i) => { t[32 + i] = n; });
  t[39] = 'quotesingle'; t[96] = 'grave';
  MAC_HIGH.forEach((n, i) => { t[128 + i] = n; });
  return t;
})();

/** Glyph name → Unicode code point for the names in the tables above (and uniXXXX / uXXXX forms). */
let NAME_TO_UNI = null;
export function glyphUnicode(name) {
  if (!NAME_TO_UNI) {
    NAME_TO_UNI = new Map();
    for (let c = 32; c < 127; c++) NAME_TO_UNI.set(WIN_ANSI[c], c);
    LATIN1.forEach((n, i) => { if (!NAME_TO_UNI.has(n)) NAME_TO_UNI.set(n, 160 + i); });
    const extra = { Euro: 0x20ac, quotesinglbase: 0x201a, florin: 0x192, quotedblbase: 0x201e, ellipsis: 0x2026, dagger: 0x2020, daggerdbl: 0x2021, circumflex: 0x2c6, perthousand: 0x2030, Scaron: 0x160, guilsinglleft: 0x2039, OE: 0x152, Zcaron: 0x17d, quoteleft: 0x2018, quoteright: 0x2019, quotedblleft: 0x201c, quotedblright: 0x201d, bullet: 0x2022, endash: 0x2013, emdash: 0x2014, tilde: 0x2dc, trademark: 0x2122, scaron: 0x161, guilsinglright: 0x203a, oe: 0x153, zcaron: 0x17e, Ydieresis: 0x178, fraction: 0x2044, fi: 0xfb01, fl: 0xfb02, dotlessi: 0x131, Lslash: 0x141, lslash: 0x142, breve: 0x2d8, dotaccent: 0x2d9, ring: 0x2da, hungarumlaut: 0x2dd, ogonek: 0x2db, caron: 0x2c7, notequal: 0x2260, infinity: 0x221e, lessequal: 0x2264, greaterequal: 0x2265, partialdiff: 0x2202, summation: 0x2211, product: 0x220f, pi: 0x3c0, integral: 0x222b, Omega: 0x3a9, radical: 0x221a, approxequal: 0x2248, Delta: 0x2206, lozenge: 0x25ca, minus: 0x2212, nbspace: 0xa0, sfthyphen: 0xad, quotesingle: 0x27, grave: 0x60 };
    for (const [k, v] of Object.entries(extra)) NAME_TO_UNI.set(k, v);
  }
  if (NAME_TO_UNI.has(name)) return NAME_TO_UNI.get(name);
  let m = /^uni([0-9A-Fa-f]{4})$/.exec(name);
  if (m) return parseInt(m[1], 16);
  m = /^u([0-9A-Fa-f]{4,6})$/.exec(name);
  if (m) return parseInt(m[1], 16);
  return null;
}

/* ------------------------------------------------------------------ */
/* CFF (bare Type 1C) parsing - the bundled Foxit fonts are CFF despite their .pfb names */
/* ------------------------------------------------------------------ */

const latin1 = (b, s = 0, e = b.length) => { let r = ""; for (let i = s; i < e; i += 0x8000) r += String.fromCharCode.apply(null, b.subarray(i, Math.min(e, i + 0x8000))); return r; };

// The 391 CFF standard strings (Adobe TN #5176, Appendix A).
const CFF_STD = [
  ".notdef","space","exclam","quotedbl","numbersign","dollar","percent","ampersand","quoteright","parenleft","parenright","asterisk","plus","comma",
  "hyphen","period","slash","zero","one","two","three","four","five","six","seven","eight","nine","colon","semicolon","less","equal","greater",
  "question","at","A","B","C","D","E","F","G","H","I","J","K","L","M","N","O","P","Q","R","S","T","U","V","W","X","Y","Z","bracketleft","backslash",
  "bracketright","asciicircum","underscore","quoteleft","a","b","c","d","e","f","g","h","i","j","k","l","m","n","o","p","q","r","s","t","u","v","w","x",
  "y","z","braceleft","bar","braceright","asciitilde","exclamdown","cent","sterling","fraction","yen","florin","section","currency","quotesingle",
  "quotedblleft","guillemotleft","guilsinglleft","guilsinglright","fi","fl","endash","dagger","daggerdbl","periodcentered","paragraph","bullet",
  "quotesinglbase","quotedblbase","quotedblright","guillemotright","ellipsis","perthousand","questiondown","grave","acute","circumflex","tilde",
  "macron","breve","dotaccent","dieresis","ring","cedilla","hungarumlaut","ogonek","caron","emdash","AE","ordfeminine","Lslash","Oslash","OE",
  "ordmasculine","ae","dotlessi","lslash","oslash","oe","germandbls","onesuperior","logicalnot","mu","trademark","Eth","onehalf","plusminus","Thorn",
  "onequarter","divide","brokenbar","degree","thorn","threequarters","twosuperior","registered","minus","eth","multiply","threesuperior","copyright",
  "Aacute","Acircumflex","Adieresis","Agrave","Aring","Atilde","Ccedilla","Eacute","Ecircumflex","Edieresis","Egrave","Iacute","Icircumflex",
  "Idieresis","Igrave","Ntilde","Oacute","Ocircumflex","Odieresis","Ograve","Otilde","Scaron","Uacute","Ucircumflex","Udieresis","Ugrave","Yacute",
  "Ydieresis","Zcaron","aacute","acircumflex","adieresis","agrave","aring","atilde","ccedilla","eacute","ecircumflex","edieresis","egrave","iacute",
  "icircumflex","idieresis","igrave","ntilde","oacute","ocircumflex","odieresis","ograve","otilde","scaron","uacute","ucircumflex","udieresis","ugrave",
  "yacute","ydieresis","zcaron","exclamsmall","Hungarumlautsmall","dollaroldstyle","dollarsuperior","ampersandsmall","Acutesmall","parenleftsuperior",
  "parenrightsuperior","266 ff","onedotenleader","zerooldstyle","oneoldstyle","twooldstyle","threeoldstyle","fouroldstyle","fiveoldstyle","sixoldstyle",
  "sevenoldstyle","eightoldstyle","nineoldstyle","commasuperior","threequartersemdash","periodsuperior","questionsmall","asuperior","bsuperior",
  "centsuperior","dsuperior","esuperior","isuperior","lsuperior","msuperior","nsuperior","osuperior","rsuperior","ssuperior","tsuperior","ff","ffi",
  "ffl","parenleftinferior","parenrightinferior","Circumflexsmall","hyphensuperior","Gravesmall","Asmall","Bsmall","Csmall","Dsmall","Esmall","Fsmall",
  "Gsmall","Hsmall","Ismall","Jsmall","Ksmall","Lsmall","Msmall","Nsmall","Osmall","Psmall","Qsmall","Rsmall","Ssmall","Tsmall","Usmall","Vsmall",
  "Wsmall","Xsmall","Ysmall","Zsmall","colonmonetary","onefitted","rupiah","Tildesmall","exclamdownsmall","centoldstyle","Lslashsmall","Scaronsmall",
  "Zcaronsmall","Dieresissmall","Brevesmall","Caronsmall","Dotaccentsmall","Macronsmall","figuredash","hypheninferior","Ogoneksmall","Ringsmall",
  "Cedillasmall","questiondownsmall","oneeighth","threeeighths","fiveeighths","seveneighths","onethird","twothirds","zerosuperior","foursuperior",
  "fivesuperior","sixsuperior","sevensuperior","eightsuperior","ninesuperior","zeroinferior","oneinferior","twoinferior","threeinferior","fourinferior",
  "fiveinferior","sixinferior","seveninferior","eightinferior","nineinferior","centinferior","dollarinferior","periodinferior","commainferior",
  "Agravesmall","Aacutesmall","Acircumflexsmall","Atildesmall","Adieresissmall","Aringsmall","AEsmall","Ccedillasmall","Egravesmall","Eacutesmall",
  "Ecircumflexsmall","Edieresissmall","Igravesmall","Iacutesmall","Icircumflexsmall","Idieresissmall","Ethsmall","Ntildesmall","Ogravesmall",
  "Oacutesmall","Ocircumflexsmall","Otildesmall","Odieresissmall","OEsmall","Oslashsmall","Ugravesmall","Uacutesmall","Ucircumflexsmall",
  "Udieresissmall","Yacutesmall","Thornsmall","Ydieresissmall","001.000","001.001","001.002","001.003","Black","Bold","Book","Light","Medium","Regular",
  "Roman","Semibold",
];

function cffIndex(b, pos) {
  const count = (b[pos] << 8) | b[pos + 1];
  if (!count) return { items: [], end: pos + 2 };
  const offSize = b[pos + 2];
  const rd = (i) => { let v = 0; for (let k = 0; k < offSize; k++) v = v * 256 + b[pos + 3 + i * offSize + k]; return v; };
  const base = pos + 3 + (count + 1) * offSize - 1;
  const items = [];
  for (let i = 0; i < count; i++) items.push([base + rd(i), base + rd(i + 1)]);
  return { items, end: base + rd(count) };
}

function cffDict(b, s, e) {
  const d = {};
  let ops = [];
  for (let i = s; i < e;) {
    const v = b[i];
    if (v <= 21) {
      let key = v;
      i++;
      if (v === 12) { key = 1200 + b[i]; i++; }
      d[key] = ops; ops = [];
    } else if (v === 28) { ops.push(((b[i + 1] << 24) >> 16) | b[i + 2]); i += 3; }
    else if (v === 29) { ops.push((b[i + 1] << 24) | (b[i + 2] << 16) | (b[i + 3] << 8) | b[i + 4]); i += 5; }
    else if (v === 30) { // real
      let str = ''; i++;
      const nib = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', 'E', 'E-', '', '-'];
      for (;;) { const x = b[i++]; const hi = x >> 4, lo = x & 15; if (hi === 15) break; str += nib[hi]; if (lo === 15) break; str += nib[lo]; }
      ops.push(parseFloat(str));
    } else if (v >= 32 && v <= 246) { ops.push(v - 139); i++; }
    else if (v >= 247 && v <= 250) { ops.push((v - 247) * 256 + b[i + 1] + 108); i += 2; }
    else if (v >= 251 && v <= 254) { ops.push(-(v - 251) * 256 - b[i + 1] - 108); i += 2; }
    else i++;
  }
  return d;
}

const subrBias = (n) => (n < 1240 ? 107 : n < 33900 ? 1131 : 32768);

/** Advance width of a Type 2 charstring, or null when it uses the default width. Follows subroutine calls. */
function type2Width(b, s, e, gsubrs, lsubrs) {
  const st = [];
  let depth = 0;
  const run = (s0, e0) => {
    for (let i = s0; i < e0;) {
      const v = b[i];
      if (v === 28) { st.push(((b[i + 1] << 24) >> 16) | b[i + 2]); i += 3; continue; }
      if (v === 255) { st.push(((b[i + 1] << 24) | (b[i + 2] << 16) | (b[i + 3] << 8) | b[i + 4]) / 65536); i += 5; continue; }
      if (v >= 32) { st.push(v <= 246 ? v - 139 : v <= 250 ? (v - 247) * 256 + b[i + 1] + 108 : -(v - 251) * 256 - b[i + 1] - 108); i += v <= 246 ? 1 : 2; continue; }
      if (v === 10 || v === 29) { // callsubr / callgsubr
        const subrs = v === 10 ? lsubrs : gsubrs;
        const idx = st.pop() + subrBias(subrs.length);
        const r = subrs[idx];
        if (!r || ++depth > 10) return { done: true, w: null };
        const res = run(r[0], r[1]);
        depth--;
        if (res.done) return res;
        i++;
        continue;
      }
      if (v === 11) return { done: false }; // return
      const n = st.length;
      const first = st[0];
      // First stack-clearing operator decides whether a width operand is present.
      if (v === 1 || v === 3 || v === 18 || v === 23 || v === 19 || v === 20) return { done: true, w: n % 2 === 1 ? first : null };
      if (v === 21) return { done: true, w: n > 2 ? first : null };
      if (v === 4 || v === 22) return { done: true, w: n > 1 ? first : null };
      if (v === 14) return { done: true, w: n === 1 || n === 5 ? first : null };
      return { done: true, w: null };
    }
    return { done: false };
  };
  const r = run(s, e);
  return r.done ? r.w : null;
}

/** Parse a bare CFF font: name, metrics, built-in encoding and glyph widths (1000-unit em). */
export function parseCff(bytes) {
  const b = bytes;
  if (b[0] !== 1) throw new Error('Not a CFF font.');
  const names = cffIndex(b, b[2]);
  const top = cffIndex(b, names.end);
  const strs = cffIndex(b, top.end);
  const gsubrs = cffIndex(b, strs.end).items;
  const str = (sid) => (sid < 391 ? CFF_STD[sid] : (() => { const r = strs.items[sid - 391]; return r ? latin1(b, r[0], r[1]) : null; })());
  const fontName = latin1(b, names.items[0][0], names.items[0][1]);
  const td = cffDict(b, top.items[0][0], top.items[0][1]);
  if (td[1230]) throw new Error('CID-keyed CFF fonts are not supported.');
  const fm = td[1207] || [0.001];
  const scale = fm[0] * 1000;
  const bbox = (td[5] || [0, -250, 1000, 900]).map((v) => Math.round(v * scale));
  const italicAngle = (td[1202] || [0])[0];
  const fixed = !!(td[1201] || [0])[0];
  const [privSize, privOff] = td[18] || [0, 0];
  const pd = privSize ? cffDict(b, privOff, privOff + privSize) : {};
  const lsubrs = pd[19] ? cffIndex(b, privOff + pd[19][0]).items : [];
  const defaultW = (pd[20] || [0])[0];
  const nominalW = (pd[21] || [0])[0];
  const cs = cffIndex(b, td[17][0]);
  const nGlyphs = cs.items.length;
  // charset: glyph id → name
  const gname = ['.notdef'];
  const csOff = (td[15] || [0])[0];
  if (csOff === 0) for (let g = 1; g < nGlyphs; g++) gname.push(CFF_STD[g]);
  else if (csOff > 2) {
    const fmt = b[csOff];
    let p = csOff + 1;
    if (fmt === 0) for (let g = 1; g < nGlyphs; g++, p += 2) gname.push(str((b[p] << 8) | b[p + 1]));
    else while (gname.length < nGlyphs) {
      let sid = (b[p] << 8) | b[p + 1];
      const left = fmt === 1 ? b[p + 2] : (b[p + 2] << 8) | b[p + 3];
      p += fmt === 1 ? 3 : 4;
      for (let k = 0; k <= left && gname.length < nGlyphs; k++) gname.push(str(sid++));
    }
  }
  const widths = new Map();
  cs.items.forEach(([s, e], g) => {
    const w = type2Width(b, s, e, gsubrs, lsubrs);
    widths.set(gname[g], (w == null ? defaultW : nominalW + w) * scale);
  });
  // Built-in encoding: code → glyph name.
  let builtin = STANDARD;
  const encOff = (td[16] || [0])[0];
  if (encOff > 1) {
    builtin = new Array(256).fill(null);
    const fmt = b[encOff] & 0x7f;
    let p = encOff + 1;
    if (fmt === 0) { const n = b[p++]; for (let g = 1; g <= n; g++) builtin[b[p++]] = gname[g]; }
    else if (fmt === 1) {
      const nr = b[p++]; let g = 1;
      for (let r = 0; r < nr; r++) { const first = b[p++]; const left = b[p++]; for (let k = 0; k <= left; k++) builtin[first + k] = gname[g++]; }
    }
    if (b[encOff] & 0x80) { // supplements
      const ns = b[p++];
      for (let k = 0; k < ns; k++) { const code = b[p]; const sid = (b[p + 1] << 8) | b[p + 2]; builtin[code] = str(sid); p += 3; }
    }
  }
  return { kind: 'CFF', fontName, bbox, italicAngle, fixed, builtin, widths, glyphs: new Set(gname), bytes };
}

/* ------------------------------------------------------------------ */
/* TrueType (via opentype.js)                                          */
/* ------------------------------------------------------------------ */

function psName(f) {
  const n = f.names || {};
  for (const tbl of [n, n.windows, n.macintosh, n.unicode]) {
    const v = tbl && tbl.postScriptName;
    if (v) { const s = v.en || Object.values(v)[0]; if (s) return String(s).replace(/[^\x21-\x7e]|[()<>[\]{}/%#]/g, ''); }
  }
  return null;
}

export function parseTrueType(opentype, bytes, fallbackName) {
  const f = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const upm = f.unitsPerEm;
  const k = 1000 / upm;
  const os2 = f.tables.os2 || {};
  const head = f.tables.head;
  const notdef = f.glyphs.get(0).advanceWidth * k;
  return {
    kind: 'TrueType',
    fontName: psName(f) || fallbackName || 'TrueTypeFont',
    bbox: [head.xMin, head.yMin, head.xMax, head.yMax].map((v) => Math.round(v * k)),
    italicAngle: (f.tables.post && f.tables.post.italicAngle) || 0,
    ascent: Math.round((os2.sTypoAscender || f.ascender) * k),
    descent: Math.round((os2.sTypoDescender || f.descender) * k),
    capHeight: Math.round((os2.sCapHeight || f.ascender * 0.7) * k),
    fixed: !!(f.tables.post && f.tables.post.isFixedPitch),
    /** width of the glyph for a Unicode code point (or .notdef width). */
    widthOfUnicode(u) { const g = u == null ? null : f.charToGlyph(String.fromCodePoint(u)); return Math.round((g && g.index ? g.advanceWidth : f.glyphs.get(0).advanceWidth) * k); },
    hasUnicode(u) { const g = f.charToGlyph(String.fromCodePoint(u)); return !!(g && g.index); },
    notdef,
    bytes,
  };
}

/* ------------------------------------------------------------------ */
/* Which substitute for which font name                                */
/* ------------------------------------------------------------------ */

/**
 * Map a (non-embedded) BaseFont name to a bundled substitute.
 * Returns { file, kind: 'tt'|'t1', symbolic, serif, italic, bold } or null.
 */
export function substituteFor(baseFont) {
  const raw = String(baseFont || '').replace(/^[A-Z]{6}\+/, '');
  const n = raw.replace(/[\s_-]/g, '').toLowerCase();
  const bold = /bold|black|heavy|semibold|demi/.test(n);
  const italic = /italic|oblique|kursiv/.test(n);
  const style = bold && italic ? 'BoldItalic' : bold ? 'Bold' : italic ? 'Italic' : '';
  if (/^(symbol|symbolmt)$/.test(n.replace(/,.*/, ''))) return { file: 'FoxitSymbol.pfb', kind: 'cff', symbolic: true };
  if (/^(zapfdingbats|itczapfdingbats|dingbats)/.test(n)) return { file: 'FoxitDingbats.pfb', kind: 'cff', symbolic: true };
  if (/^(helvetica|arial|arialmt|liberationsans|nimbussans|arimo)/.test(n)) return { file: `LiberationSans-${style || 'Regular'}.ttf`, kind: 'tt', bold, italic };
  if (/^(times|timesnewroman|timesroman|liberationserif|nimbusroman|tinos)/.test(n)) return { file: `FoxitSerif${style}.pfb`, kind: 'cff', serif: true, bold, italic };
  if (/^(courier|couriernew|liberationmono|nimbusmono|cousine)/.test(n)) return { file: `FoxitFixed${style}.pfb`, kind: 'cff', fixed: true, bold, italic };
  return null;
}

/* ------------------------------------------------------------------ */
/* Glyph names of embedded programs (for PDF/A-1 CharSet)              */
/* ------------------------------------------------------------------ */

function eexecDecrypt(data, r, skip) {
  const out = new Uint8Array(Math.max(0, data.length - skip));
  for (let i = 0; i < data.length; i++) {
    const c = data[i];
    const p = c ^ (r >> 8);
    r = ((c + r) * 52845 + 22719) & 0xffff;
    if (i >= skip) out[i - skip] = p;
  }
  return out;
}

/** Glyph names defined by a classic Type 1 program (FontFile with Length1/Length2). */
export function type1GlyphNames(bytes, length1) {
  let bin = bytes.subarray(length1);
  // Some producers store the encrypted part as hex.
  const head = latin1(bin, 0, Math.min(4, bin.length));
  if (/^[0-9A-Fa-f\s]{4}$/.test(head)) {
    const hex = latin1(bin).replace(/[^0-9A-Fa-f]/g, '');
    bin = new Uint8Array(hex.length >> 1);
    for (let i = 0; i < bin.length; i++) bin[i] = parseInt(hex.substr(i * 2, 2), 16);
  }
  const txt = latin1(eexecDecrypt(bin, 55665, 4));
  const cs = txt.indexOf('/CharStrings');
  const names = new Set();
  if (cs < 0) return names;
  const re = /\/([^\s/{}[\]()<>]+)\s+(\d+)\s+(RD|-\|)\s/g;
  re.lastIndex = cs + 12;
  let m;
  while ((m = re.exec(txt))) { names.add(m[1]); re.lastIndex = m.index + m[0].length + +m[2]; }
  return names;
}

/** Number of glyphs in a TrueType program (maxp.numGlyphs), or 0. */
export function trueTypeGlyphCount(b) {
  if (b.length < 12) return 0;
  const n = (b[4] << 8) | b[5];
  for (let i = 0; i < n; i++) {
    const o = 12 + i * 16;
    if (latin1(b, o, o + 4) === 'maxp') {
      const off = (b[o + 8] << 24 >>> 0) + (b[o + 9] << 16) + (b[o + 10] << 8) + b[o + 11];
      return (b[off + 4] << 8) | b[off + 5];
    }
  }
  return 0;
}
