// Document engine for the "Create & Design" tools.
//
// Documents (invoices, resumes, certificates, calendars, labels...) are designed as plain HTML/CSS using the
// self-hosted fonts in ./_create-fonts. The browser lays them out; we then read that layout (word boxes via
// Range rects, backgrounds, borders, images) and redraw it with pdf-lib using the SAME font files, embedded.
// Result: real selectable text, full Unicode (accents, ₹ € £, Devanagari), vector rules and exact positions.
// PNG output is the PDF rendered by pdf.js, so both always match.
import { h } from '../../ui.js';
import { getPdfLib, openPdfjs, renderPage } from '../../lib/pdf.js';

export const PX = 0.75; // 1 CSS px = 0.75 pt
export const PAGES = {
  a4: { label: 'A4', w: 595.28, h: 841.89 },
  letter: { label: 'US Letter', w: 612, h: 792 },
};
export const ptToPx = (pt) => pt / PX;
export const mmToPx = (mm) => (mm * 96) / 25.4;

/* ------------------------------------------------------------------ */
/* Fonts                                                               */
/* ------------------------------------------------------------------ */

const URLS = import.meta.glob('./_create-fonts/*.woff', { query: '?url', import: 'default', eager: true });
const RANGES = {
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  // symbol fallbacks (Noto Sans Math, Noto Sans Symbols 2): only characters the text fonts lack
  math: 'U+02C6,U+02D4-02D5,U+02DA,U+0300-030C,U+0310-0312,U+0315,U+031A,U+0323,U+0326-0327,U+032C-0333,U+0338,U+033A,U+033F,U+0346,U+034D,U+0391-03A1,U+03A3-03A9,U+03B1-03C9,U+03D1,U+03D5-03D6,U+03DC-03DD,U+03F0-03F1,U+03F4-03F6,U+0410-044F,U+1D46,U+2016,U+20D0-20DF,U+20E1,U+20E4-20F0,U+2102,U+2107,U+210A-2113,U+2115,U+2118-211D,U+2124,U+2126-2129,U+212B-212D,U+212F-2138,U+213C-214B,U+2190-2300,U+2302,U+2305-2306,U+2308-230B,U+2310-2313,U+2317,U+2319,U+231C-2323,U+232C,U+2332,U+2336-237A,U+237C,U+2394-2395,U+239B-23B9,U+23CE,U+23D0,U+23DC-23E7,U+2422-2423,U+2474-2475,U+2500,U+2506,U+250C,U+2510,U+2514,U+2518,U+2550,U+2571-2572,U+2577,U+2580,U+2584,U+2588,U+258C,U+2590-2593,U+25A0-25CB,U+25CD-25FF,U+2605-2606,U+2609,U+2621,U+263B-263E,U+2640,U+2642,U+2660-2667,U+2669-266F,U+267E,U+2680-2689,U+26A5,U+26AA-26AC,U+26B2,U+2713,U+2720,U+272A,U+2736,U+2739,U+273D,U+2772-2773,U+279B,U+27C0-27FF,U+2900-2B04,U+2B0E-2B4C,U+2B50-2B54,U+2BFE,U+3012,U+3030,U+FE00,U+FF5B,U+FF5D,U+1D400-1D454,U+1D456-1D49C,U+1D49E-1D49F,U+1D4A2,U+1D4A5-1D4A6,U+1D4A9-1D4AC,U+1D4AE-1D4B9,U+1D4BB,U+1D4BD-1D4C3,U+1D4C5-1D505,U+1D507-1D50A,U+1D50D-1D514,U+1D516-1D51C,U+1D51E-1D539,U+1D53B-1D53E,U+1D540-1D544,U+1D546,U+1D54A-1D550,U+1D552-1D6A5,U+1D6A8-1D7CB,U+1D7CE-1D7FF,U+1EE00-1EE03,U+1EE05-1EE1F,U+1EE21-1EE22,U+1EE24,U+1EE27,U+1EE29-1EE32,U+1EE34-1EE37,U+1EE39,U+1EE3B,U+1EE42,U+1EE47,U+1EE49,U+1EE4B,U+1EE4D-1EE4F,U+1EE51-1EE52,U+1EE54,U+1EE57,U+1EE59,U+1EE5B,U+1EE5D,U+1EE5F,U+1EE61-1EE62,U+1EE64,U+1EE67-1EE6A,U+1EE6C-1EE72,U+1EE74-1EE77,U+1EE79-1EE7C,U+1EE7E,U+1EE80-1EE89,U+1EE8B-1EE9B,U+1EEA1-1EEA3,U+1EEA5-1EEA9,U+1EEAB-1EEBB,U+1EEF0-1EEF1,U+1F780-1F7D8',
  sym: 'U+20E2-20E3,U+2316,U+2318,U+231A-231B,U+2324-2328,U+232B,U+237B,U+237D-237F,U+23CF,U+23E9-23EA,U+23ED-23EF,U+23F1-2421,U+2424-2426,U+2440-244A,U+2600-2604,U+2607-2608,U+260E-2612,U+2614-2620,U+2622-2623,U+2630-2637,U+2654-265F,U+2668,U+267F,U+268A-268F,U+269E-26A1,U+26BD-26CD,U+26CF-26E1,U+2700-2704,U+2706-2709,U+270B-2712,U+2714-271C,U+2722-2727,U+2729,U+272B-2735,U+2737-2738,U+273A-273C,U+273E-274B,U+274D,U+274F-2753,U+2756-2771,U+2774-2775,U+2794,U+2798-279A,U+279C-27AF,U+27B1-27BE,U+2800-28FF,U+2B05-2B0D,U+2B4D-2B4F,U+2B55-2B73,U+2B76-2B95,U+2B97-2BFD,U+2BFF,U+4DC0-4DFF,U+FFF9-FFFB,U+10140-1018E,U+10190-1019C,U+101A0,U+101D0-101FD,U+102E0-102FB,U+10E60-10E7E,U+1D2C0-1D2D3,U+1D2E0-1D2F3,U+1D300-1D356,U+1D360-1D378,U+1F000-1F02B,U+1F030-1F093,U+1F0A0-1F0AE,U+1F0B1-1F0BF,U+1F0C1-1F0CF,U+1F0D1-1F0F5,U+1F10D-1F10F,U+1F16D-1F16F,U+1F1AD,U+1F30D-1F30F,U+1F315,U+1F31C,U+1F321-1F32C,U+1F336,U+1F378,U+1F37D,U+1F393-1F39F,U+1F3A7,U+1F3AC-1F3AE,U+1F3C2,U+1F3C4,U+1F3C6,U+1F3CA-1F3CE,U+1F3D4-1F3E0,U+1F3ED,U+1F3F1-1F3F3,U+1F3F5-1F3F7,U+1F408,U+1F415,U+1F41F,U+1F426,U+1F43F,U+1F441-1F442,U+1F446-1F449,U+1F44C-1F44E,U+1F453,U+1F46A,U+1F47D,U+1F4A3,U+1F4B0,U+1F4B3,U+1F4B9,U+1F4BB,U+1F4BF,U+1F4C8-1F4CB,U+1F4DA,U+1F4DF,U+1F4E4-1F4E6,U+1F4EA-1F4ED,U+1F4F7,U+1F4F9-1F4FB,U+1F4FD-1F4FE,U+1F503,U+1F507-1F50A,U+1F50D,U+1F512-1F513,U+1F53E-1F545,U+1F54A,U+1F550-1F579,U+1F57B-1F594,U+1F597-1F5A3,U+1F5A5-1F5FA,U+1F650-1F67F,U+1F687,U+1F68D,U+1F691,U+1F694,U+1F698,U+1F6AD,U+1F6B2,U+1F6B9-1F6BA,U+1F6BC,U+1F6C6-1F6CB,U+1F6CD-1F6CF,U+1F6D3-1F6D7,U+1F6E0-1F6EA,U+1F6F0-1F6F3,U+1F6F7-1F6FC,U+1F774-1F776,U+1F77B-1F77F,U+1F7D9,U+1F7E0-1F7EB,U+1F800-1F80B,U+1F810-1F847,U+1F850-1F859,U+1F860-1F887,U+1F890-1F8AD,U+1F8B0-1F8B1,U+1F900-1F90B,U+1F93B,U+1F946,U+1FA00-1FA53,U+1FA60-1FA6D,U+1FA70-1FA74,U+1FA78-1FA7A,U+1FA80-1FA86,U+1FA90-1FAA8,U+1FAB0-1FAB6,U+1FAC0-1FAC2,U+1FAD0-1FAD6,U+1FB00-1FB92,U+1FB94-1FBCA,U+1FBF0-1FBF9',
  devanagari: 'U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+20F0,U+25CC,U+A830-A839,U+A8E0-A8FF',
};
const SUBSET_ORDER = ['latin', 'latin-ext', 'devanagari', 'math', 'sym'];

/** slug → [{ subset, weight, italic, url, key }] */
const FACES = {};
for (const [path, url] of Object.entries(URLS)) {
  const m = path.match(/([^/]+?)-(latin-ext|latin|devanagari|math|sym)-(\d+)-(normal|italic)\.woff$/);
  if (!m) continue;
  (FACES[m[1]] ||= []).push({ slug: m[1], subset: m[2], weight: +m[3], italic: m[4] === 'italic', url, key: `${m[1]}|${m[2]}|${m[3]}|${m[4]}` });
}

export const FONT_LABELS = {
  inter: 'Inter', 'source-serif-4': 'Source Serif', 'playfair-display': 'Playfair Display', 'noto-sans-devanagari': 'Noto Sans Devanagari',
  caveat: 'Caveat', kalam: 'Kalam', 'patrick-hand': 'Patrick Hand', 'indie-flower': 'Indie Flower', 'homemade-apple': 'Homemade Apple',
  'shadows-into-light': 'Shadows Into Light', 'dancing-script': 'Dancing Script', 'great-vibes': 'Great Vibes', sacramento: 'Sacramento', symbols: 'Noto Sans Math / Symbols',
};
export const cssName = (slug) => `OFA ${slug}`;
/** CSS font-family value: the given families, then Devanagari and symbol fallbacks. */
export const stack = (...slugs) => [...new Set([...slugs, 'noto-sans-devanagari', 'symbols'])].map((s) => `'${cssName(s)}'`).join(', ');

const loaded = new Map(); // slug → Promise
const faceData = new Map(); // key → { bytes, fk }
let fontkitMod = null;

async function getFontkit() {
  if (!fontkitMod) { const m = await import('@cantoo/fontkit'); fontkitMod = m.default && m.default.create ? m.default : m; }
  return fontkitMod;
}

/** Load font families for layout (FontFace) and for PDF embedding (bytes + parsed tables). */
export function loadFonts(slugs) {
  const all = [...new Set([...slugs, 'noto-sans-devanagari', 'symbols'])];
  return Promise.all(all.map((slug) => {
    if (!loaded.has(slug)) {
      loaded.set(slug, (async () => {
        const fk = await getFontkit();
        await Promise.all((FACES[slug] || []).map(async (f) => {
          const bytes = new Uint8Array(await (await fetch(f.url)).arrayBuffer());
          const face = new FontFace(cssName(slug), bytes.buffer.slice(0), { weight: String(f.weight), style: f.italic ? 'italic' : 'normal', unicodeRange: RANGES[f.subset] });
          await face.load();
          document.fonts.add(face);
          faceData.set(f.key, { bytes, fk: fk.create(bytes) });
        }));
      })().catch((e) => { loaded.delete(slug); throw e; }));
    }
    return loaded.get(slug);
  }));
}

function nearestWeight(list, w) {
  let best = list[0];
  for (const x of list) if (Math.abs(x - w) < Math.abs(best - w) || (Math.abs(x - w) === Math.abs(best - w) && x > best && w >= 500)) best = x;
  return best;
}

/** Pick the face that draws code point `cp` for a family list, weight and style (mirrors CSS font matching). */
function pickFace(slugs, weight, italic, cp) {
  for (const slug of slugs) {
    const faces = FACES[slug];
    if (!faces) continue;
    const styled = faces.some((f) => f.italic === italic) ? faces.filter((f) => f.italic === italic) : faces.filter((f) => !f.italic);
    const w = nearestWeight([...new Set(styled.map((f) => f.weight))], weight);
    for (const subset of SUBSET_ORDER) {
      const f = styled.find((x) => x.weight === w && x.subset === subset);
      const d = f && faceData.get(f.key);
      if (d && d.fk.hasGlyphForCodePoint(cp)) return f.key;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Base CSS for documents                                              */
/* ------------------------------------------------------------------ */

let cssDone = false;
export function ensureDocCss() {
  if (cssDone) return;
  cssDone = true;
  document.head.append(h('style', {}, `
  .cdoc, .cdoc * { box-sizing: border-box; margin: 0; padding: 0; font-synthesis: none; font-kerning: none; font-variant-ligatures: none; letter-spacing: 0; }
  .cdoc { background: #fff; color: #16181d; font-family: ${stack('inter')}; font-size: 13px; line-height: 1.45; text-align: left; overflow: hidden; position: relative; overflow-wrap: anywhere; -webkit-font-smoothing: antialiased; }
  .cdoc img { display: block; }
  .cdoc table { border-collapse: collapse; border-spacing: 0; }
  .cdoc ul, .cdoc ol { list-style: none; }
  .cdoc-stage { position: fixed; left: -30000px; top: 0; pointer-events: none; z-index: -1; }
  .cdoc-preview { position: relative; overflow: hidden; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-sunk); }
  .cdoc-preview-inner { transform-origin: 0 0; position: absolute; left: 0; top: 0; display: flex; flex-direction: column; gap: 16px; }
  .cdoc-preview .cdoc { box-shadow: 0 1px 6px rgba(0,0,0,.18); }
  `));
}

/* ------------------------------------------------------------------ */
/* DOM → draw operations                                               */
/* ------------------------------------------------------------------ */

function parseColor(str) {
  if (!str || str === 'transparent') return null;
  const m = str.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    const a = p.length > 3 ? p[3] : 1;
    return a > 0 ? { r: p[0] / 255, g: p[1] / 255, b: p[2] / 255, a } : null;
  }
  const c = str.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/);
  if (c) { const a = c[4] === undefined ? 1 : +c[4]; return a > 0 ? { r: +c[1], g: +c[2], b: +c[3], a } : null; }
  return null;
}

const slugsOf = (fontFamily) => fontFamily.split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter((s) => s.startsWith('OFA ')).map((s) => s.slice(4));
const RASTER = '#raster';
const isMark = (cp) => (cp >= 0x300 && cp <= 0x36f) || cp === 0x200c || cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f);

/** Read the laid-out DOM under `root` into draw operations (CSS px, origin = root's top-left). */
export function collectOps(root) {
  const o = root.getBoundingClientRect();
  const ops = [];
  const baseCache = new Map();
  const range = document.createRange();

  function baselineOffset(cs) {
    const key = `${cs.fontFamily}|${cs.fontSize}|${cs.fontWeight}|${cs.fontStyle}`;
    if (!baseCache.has(key)) {
      const mark = h('span', { style: { display: 'inline-block', width: '0', height: '0' } });
      const probe = h('span', { style: { position: 'absolute', left: '0', top: '0', whiteSpace: 'nowrap', fontFamily: cs.fontFamily, fontSize: cs.fontSize, fontWeight: cs.fontWeight, fontStyle: cs.fontStyle, lineHeight: 'normal' } }, 'Hg', mark);
      root.append(probe);
      range.selectNodeContents(probe.firstChild);
      const tr = range.getBoundingClientRect();
      baseCache.set(key, mark.getBoundingClientRect().bottom - tr.top);
      probe.remove();
    }
    return baseCache.get(key);
  }

  function textNode(node, cs, opacity) {
    const text = node.data;
    if (!/\S/.test(text)) return;
    const slugs = slugsOf(cs.fontFamily);
    if (!slugs.length) return;
    const size = parseFloat(cs.fontSize);
    const weight = parseInt(cs.fontWeight, 10) || 400;
    const italic = cs.fontStyle === 'italic' || cs.fontStyle.startsWith('oblique');
    const color = parseColor(cs.color) || { r: 0, g: 0, b: 0, a: 1 };
    const spaced = parseFloat(cs.letterSpacing) > 0 || parseFloat(cs.letterSpacing) < 0;
    const tt = cs.textTransform;
    const underline = cs.textDecorationLine.includes('underline');
    const base = baselineOffset(cs);
    const textLang = node.parentElement?.closest('[lang]')?.lang || undefined;
    const emit = (s, e, key) => {
      if (key === RASTER) { rasterGlyphs(s, e); return; }
      range.setStart(node, s); range.setEnd(node, e);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0);
      if (!rects.length) return;
      const sameLine = rects.every((r) => Math.abs(r.top - rects[0].top) < 1);
      if (!sameLine && e - s > 1) { // wrapped inside a word: fall back to single characters
        let i = s;
        while (i < e) { let j = i + (text.codePointAt(i) > 0xffff ? 2 : 1); while (j < e && isMark(text.codePointAt(j))) j++; emit(i, j, key); i = j; }
        return;
      }
      const left = Math.min(...rects.map((r) => r.left));
      const right = Math.max(...rects.map((r) => r.right));
      let str = text.slice(s, e);
      const lang = node.parentElement?.closest('[lang]')?.lang || undefined;
      if (tt === 'uppercase') str = str.toLocaleUpperCase(lang); else if (tt === 'lowercase') str = str.toLocaleLowerCase(lang);
      else if (tt === 'capitalize' && (s === 0 || /\s/.test(text[s - 1]))) str = str[0].toUpperCase() + str.slice(1);
      ops.push({ t: 'text', str, x: left - o.left, y: rects[0].top - o.top + base, top: rects[0].top - o.top, bottom: rects[0].bottom - o.top, w: right - left, size, key, color, opacity: opacity * color.a, underline });
    };
    // Characters no bundled font can draw (emoji, rare symbols): drawn as a small high-resolution image of the browser's own rendering.
    const rasterGlyphs = (s, e) => {
      let i = s;
      while (i < e) {
        let j = i + (text.codePointAt(i) > 0xffff ? 2 : 1);
        while (j < e && (isMark(text.codePointAt(j)) || text.codePointAt(j) === 0xfe0f)) j++;
        range.setStart(node, i); range.setEnd(node, j);
        const r = [...range.getClientRects()].find((x) => x.width > 0);
        if (r) {
          const k = 4; const pad = r.height * 0.5; const c = document.createElement('canvas'); c.width = Math.ceil((r.width + pad * 2) * k); c.height = Math.ceil((r.height + pad * 2) * k);
          const g = c.getContext('2d'); g.scale(k, k); g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; g.fillStyle = cs.color; g.textBaseline = 'alphabetic';
          g.fillText(text.slice(i, j), pad, pad + base);
          ops.push({ t: 'img', src: c.toDataURL('image/png'), x: r.left - o.left - pad, y: r.top - o.top - pad, w: c.width / k, h: c.height / k, opacity, top: r.top - o.top, bottom: r.bottom - o.top });
        }
        i = j;
      }
    };
    for (const m of text.matchAll(/\S+/g)) {
      const s0 = m.index; const e0 = s0 + m[0].length;
      // Split the word into runs drawn by the same font file.
      let runStart = s0; let runKey = null; let i = s0;
      while (i < e0) {
        const cp = text.codePointAt(i);
        const len = cp > 0xffff ? 2 : 1;
        const cpT = tt === 'uppercase' ? (String.fromCodePoint(cp).toLocaleUpperCase(textLang).codePointAt(0)) : cp;
        const key = isMark(cp) && runKey ? runKey : (pickFace(slugs, weight, italic, cpT) || (cp === 0xfe0f && runKey) || RASTER);
        if (runKey === null) runKey = key;
        if (key !== runKey || (spaced && i > runStart)) { emit(runStart, i, runKey); runStart = i; runKey = key; }
        i += len;
      }
      if (runKey) emit(runStart, e0, runKey);
    }
  }

  function walk(el, opacity) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none') return;
    const op = opacity * (parseFloat(cs.opacity) || (cs.opacity === '0' ? 0 : 1));
    if (op <= 0) return;
    const visible = cs.visibility !== 'hidden';
    const r = el.getBoundingClientRect();
    const box = { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
    if (visible && r.width > 0 && r.height > 0) {
      if (el.hasAttribute('data-keep')) ops.push({ t: 'keep', top: box.y, bottom: box.y + box.h });
      const radius = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, box.w / 2, box.h / 2);
      const bg = parseColor(cs.backgroundColor);
      if (bg) ops.push({ t: 'rect', ...box, radius, fill: bg, opacity: op * bg.a });
      const sides = ['Top', 'Right', 'Bottom', 'Left'].map((s) => ({ w: parseFloat(cs[`border${s}Width`]) || 0, c: parseColor(cs[`border${s}Color`]), st: cs[`border${s}Style`] }));
      const live = sides.filter((s) => s.w > 0 && s.c && s.st !== 'none' && s.st !== 'hidden');
      const uniform = live.length === 4 && live.every((s) => s.w === live[0].w && s.st === 'solid' && s.c.r === live[0].c.r && s.c.g === live[0].c.g && s.c.b === live[0].c.b);
      if (uniform) {
        const w = live[0].w;
        ops.push({ t: 'stroke', x: box.x + w / 2, y: box.y + w / 2, w: box.w - w, h: box.h - w, radius: Math.max(0, radius - w / 2), lw: w, color: live[0].c, opacity: op * live[0].c.a });
      } else {
        sides.forEach((s, i) => {
          if (!(s.w > 0 && s.c && s.st !== 'none' && s.st !== 'hidden')) return;
          const dash = s.st === 'dashed' ? [s.w * 3, s.w * 2] : s.st === 'dotted' ? [s.w, s.w] : null;
          const line = i === 0 ? [box.x, box.y + s.w / 2, box.x + box.w, box.y + s.w / 2] : i === 1 ? [box.x + box.w - s.w / 2, box.y, box.x + box.w - s.w / 2, box.y + box.h]
            : i === 2 ? [box.x, box.y + box.h - s.w / 2, box.x + box.w, box.y + box.h - s.w / 2] : [box.x + s.w / 2, box.y, box.x + s.w / 2, box.y + box.h];
          ops.push({ t: 'line', x1: line[0], y1: line[1], x2: line[2], y2: line[3], lw: s.w, color: s.c, opacity: op * s.c.a, dash });
        });
      }
      const tag = el.tagName.toLowerCase();
      if (tag === 'img' && (el.currentSrc || el.src) && el.naturalWidth) {
        let { x, y, w, h: hh } = box;
        if (cs.objectFit === 'contain') {
          const k = Math.min(w / el.naturalWidth, hh / el.naturalHeight);
          const nw = el.naturalWidth * k; const nh = el.naturalHeight * k;
          x += (w - nw) / 2; y += (hh - nh) / 2; w = nw; hh = nh;
        }
        ops.push({ t: 'img', src: el.currentSrc || el.src, x, y, w, h: hh, opacity: op, top: y, bottom: y + hh });
        return;
      }
      if (tag === 'svg') {
        const clone = el.cloneNode(true);
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('width', box.w); clone.setAttribute('height', box.h);
        ops.push({ t: 'img', svg: new XMLSerializer().serializeToString(clone), x: box.x, y: box.y, w: box.w, h: box.h, opacity: op, top: box.y, bottom: box.y + box.h });
        return;
      }
    }
    for (const child of el.childNodes) {
      if (child.nodeType === 3) { if (visible) textNode(child, cs, op); } else if (child.nodeType === 1) walk(child, op);
    }
  }
  walk(root, 1);
  return { ops, w: o.width, h: o.height };
}

/** Split a tall flow of ops into pages without cutting text lines, images or [data-keep] blocks. */
export function paginate({ ops, w, h: total }, pageH, { top = 0, bottom = 0 } = {}) {
  const band = pageH - top - bottom;
  const solid = ops.filter((p) => p.t === 'text' || p.t === 'img' || p.t === 'keep');
  const cuts = [0];
  let start = 0;
  while (start + band < total - 0.5) {
    let limit = start + band;
    for (let pass = 0; pass < 20; pass++) {
      const strad = solid.filter((p) => p.top < limit - 0.5 && p.bottom > limit + 0.5 && p.top > start + 1);
      if (!strad.length) break;
      limit = Math.min(...strad.map((p) => p.top));
    }
    if (limit <= start + 1) limit = start + band;
    cuts.push(limit); start = limit;
  }
  cuts.push(Math.max(total, start + 1));
  const pages = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i]; const b = cuts[i + 1]; const dy = top - a;
    const list = [];
    for (const p of ops) {
      if (p.t === 'keep') continue;
      if (p.t === 'text' || p.t === 'img') { const mid = (p.top + p.bottom) / 2; if (mid >= a && mid < b) list.push({ ...p, y: p.y + dy }); continue; }
      if (p.t === 'rect' || p.t === 'stroke') {
        const y1 = Math.max(p.y, a); const y2 = Math.min(p.y + p.h, b);
        if (y2 - y1 <= 0.01) continue;
        const whole = p.y >= a && p.y + p.h <= b;
        if (p.t === 'stroke' && !whole) { // split border: draw the remaining sides as lines
          const L = (x1, yy1, x2, yy2) => list.push({ t: 'line', x1, y1: yy1 + dy, x2, y2: yy2 + dy, lw: p.lw, color: p.color, opacity: p.opacity });
          L(p.x, y1, p.x, y2); L(p.x + p.w, y1, p.x + p.w, y2);
          if (p.y >= a) L(p.x, p.y, p.x + p.w, p.y);
          if (p.y + p.h <= b) L(p.x, p.y + p.h, p.x + p.w, p.y + p.h);
        } else list.push({ ...p, y: y1 + dy, h: y2 - y1, radius: whole ? p.radius : 0 });
        continue;
      }
      if (p.t === 'line') {
        const y1 = Math.max(Math.min(p.y1, p.y2), a); const y2 = Math.min(Math.max(p.y1, p.y2), b);
        if (p.y1 === p.y2) { if (p.y1 >= a && p.y1 < b) list.push({ ...p, y1: p.y1 + dy, y2: p.y2 + dy }); } else if (y2 > y1) list.push({ ...p, y1: y1 + dy, y2: y2 + dy });
      }
    }
    pages.push({ ops: list, w, h: pageH });
  }
  return pages;
}

/* ------------------------------------------------------------------ */
/* Draw operations → PDF                                               */
/* ------------------------------------------------------------------ */

async function imageBytes(op) {
  const rasterize = async (src, w, hh, scale) => {
    const img = new Image();
    img.decoding = 'sync';
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Could not load an image used in the document.')); img.src = src; });
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((w || img.naturalWidth) * scale)); c.height = Math.max(1, Math.round((hh || img.naturalHeight) * scale));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    return { kind: 'png', bytes: new Uint8Array(await blob.arrayBuffer()) };
  };
  if (op.svg) return rasterize(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(op.svg)}`, op.w, op.h, 4);
  const bytes = new Uint8Array(await (await fetch(op.src)).arrayBuffer());
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return { kind: 'png', bytes };
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { kind: 'jpg', bytes };
  return rasterize(op.src, 0, 0, 1);
}

function roundRectPath(x, y, w, hh, r) {
  if (r <= 0.01) return `M${x} ${y}H${x + w}V${y + hh}H${x}Z`;
  return `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + hh - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + hh}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + hh - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}

/**
 * pages: [{ ops, w, h }] in CSS px. Returns PDF bytes. Page size in points = px × 0.75.
 * extra(pdfPage, lib, index) may draw additional vector content.
 */
export async function opsToPdf(pages, { title = 'Document', author = '', subject = '', onProgress } = {}) {
  const lib = await getPdfLib();
  const { PDFDocument, rgb } = lib;
  const fk = await getFontkit();
  const doc = await PDFDocument.create();
  doc.registerFontkit(fk);
  doc.setTitle(title); if (author) doc.setAuthor(author); if (subject) doc.setSubject(subject);
  doc.setCreator('OneForAll'); doc.setProducer('OneForAll (pdf-lib)');
  const fonts = new Map(); const images = new Map();
  const col = (c) => rgb(Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b));
  for (const [pi, pg] of pages.entries()) {
    const H = pg.h * PX;
    const page = doc.addPage([pg.w * PX, H]);
    for (const p of pg.ops) {
      if (p.t === 'rect') {
        page.drawSvgPath(roundRectPath(p.x, p.y, p.w, p.h, p.radius || 0), { x: 0, y: H, scale: PX, color: col(p.fill), opacity: p.opacity, borderWidth: 0 });
      } else if (p.t === 'stroke') {
        page.drawSvgPath(roundRectPath(p.x, p.y, p.w, p.h, p.radius || 0), { x: 0, y: H, scale: PX, borderColor: col(p.color), borderWidth: p.lw, borderOpacity: p.opacity });
      } else if (p.t === 'line') {
        page.drawLine({ start: { x: p.x1 * PX, y: H - p.y1 * PX }, end: { x: p.x2 * PX, y: H - p.y2 * PX }, thickness: p.lw * PX, color: col(p.color), opacity: p.opacity, dashArray: p.dash ? p.dash.map((d) => d * PX) : undefined });
      } else if (p.t === 'img') {
        const id = p.svg || p.src;
        if (!images.has(id)) {
          const { kind, bytes } = await imageBytes(p);
          images.set(id, kind === 'jpg' ? await doc.embedJpg(bytes) : await doc.embedPng(bytes));
        }
        page.drawImage(images.get(id), { x: p.x * PX, y: H - (p.y + p.h) * PX, width: p.w * PX, height: p.h * PX, opacity: p.opacity });
      } else if (p.t === 'text') {
        if (!fonts.has(p.key)) fonts.set(p.key, await doc.embedFont(faceData.get(p.key).bytes, { subset: true }));
        const font = fonts.get(p.key);
        page.drawText(p.str, { x: p.x * PX, y: H - p.y * PX, size: p.size * PX, font, color: col(p.color), opacity: p.opacity });
        if (p.underline) page.drawLine({ start: { x: p.x * PX, y: H - (p.y + p.size * 0.12) * PX }, end: { x: (p.x + p.w) * PX, y: H - (p.y + p.size * 0.12) * PX }, thickness: Math.max(0.4, p.size * PX * 0.06), color: col(p.color), opacity: p.opacity });
      } else if (p.t === 'vector') p.draw(page, lib, H);
    }
    if (onProgress) onProgress((pi + 1) / pages.length);
    if (pi % 8 === 7) await new Promise((r) => setTimeout(r, 0));
  }
  return doc.save();
}

/* ------------------------------------------------------------------ */
/* High-level helpers                                                  */
/* ------------------------------------------------------------------ */

async function settle(host) {
  await Promise.all([...host.querySelectorAll('img')].map((im) => (im.complete && im.naturalWidth ? null : new Promise((r) => { im.onload = im.onerror = r; }))));
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  await new Promise((r) => requestAnimationFrame(() => r()));
}

/** Clone elements into an unscaled off-screen stage, run fn(clones), clean up. */
export async function onStage(els, fn) {
  ensureDocCss();
  const host = h('div', { class: 'cdoc-stage' }, els.map((e) => e.cloneNode(true)));
  document.body.append(host);
  try { await settle(host); return await fn([...host.children]); } finally { host.remove(); }
}

/** Fixed-size page elements (each one .cdoc with explicit width/height) → PDF bytes. */
export function pagesToPdf(pageEls, meta) {
  return onStage(pageEls, (clones) => opsToPdf(clones.map((c) => collectOps(c)), meta));
}

/** A flowing .cdoc element (explicit width = page width, horizontal padding = side margins) → paginated PDF bytes. */
export function flowToPdf(flowEl, { pageH, top = 48, bottom = 48, ...meta }) {
  return onStage([flowEl], ([c]) => opsToPdf(paginate(collectOps(c), pageH, { top, bottom }), meta));
}

/** Page count a flow would need (for previews). */
export function flowPages(flowEl, { pageH, top = 48, bottom = 48 }) {
  return onStage([flowEl], ([c]) => paginate(collectOps(c), pageH, { top, bottom }).length);
}

/** Render PDF bytes to PNG blobs (one per page). */
export async function pdfToPngs(bytes, { scale = 2, pages } = {}) {
  const doc = await openPdfjs(bytes.slice ? bytes.slice() : bytes);
  const out = [];
  try {
    const n = doc.numPages;
    for (let i = 1; i <= n; i++) {
      if (pages && !pages.includes(i)) continue;
      const canvas = await renderPage(await doc.getPage(i), scale);
      out.push(await new Promise((r) => canvas.toBlob(r, 'image/png')));
    }
  } finally { doc.destroy(); }
  return out;
}

/**
 * Live preview box: shows page elements scaled to the available width.
 * Returns { el, set(pageEls) }.
 */
export function previewBox({ maxHeight = 720 } = {}) {
  ensureDocCss();
  const inner = h('div', { class: 'cdoc-preview-inner' });
  const el = h('div', { class: 'cdoc-preview' }, inner);
  let naturalW = 1;
  const fit = () => {
    const avail = el.clientWidth - 24;
    if (avail <= 0) return;
    const k = Math.min(1, avail / naturalW);
    inner.style.transform = `translate(12px, 12px) scale(${k})`;
    const hh = inner.offsetHeight * k + 24;
    el.style.height = `${Math.min(hh, maxHeight)}px`;
    el.style.overflowY = hh > maxHeight ? 'auto' : 'hidden';
  };
  const ro = new ResizeObserver(fit);
  ro.observe(el);
  return {
    el,
    set(pageEls) {
      inner.replaceChildren(...pageEls);
      naturalW = Math.max(1, ...pageEls.map((p) => parseFloat(p.style.width) || p.offsetWidth || 1));
      fit();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
      requestAnimationFrame(fit);
    },
    refit: fit,
    destroy() { ro.disconnect(); },
  };
}

/** A blank page element of a given size in CSS px. */
export function pageEl(wPx, hPx, attrs = {}, ...children) {
  const { style, class: cls, ...rest } = attrs;
  return h('div', { class: `cdoc ${cls || ''}`.trim(), style: { width: `${wPx}px`, height: `${hPx}px`, ...(style || {}) }, ...rest }, ...children);
}

/** Reduce font-size of attached elements until their content fits (no scroll overflow). */
export function shrinkToFit(els, { min = 7, step = 0.5 } = {}) {
  let n = 0;
  for (const el of els) {
    let fs = parseFloat(getComputedStyle(el).fontSize); let changed = false;
    for (let i = 0; i < 80 && fs > min && (el.scrollHeight > el.clientHeight + 0.5 || el.scrollWidth > el.clientWidth + 0.5); i++) { fs -= step; el.style.fontSize = `${fs}px`; changed = true; }
    if (changed) n++;
  }
  return n;
}

/** Attach page elements off-screen (unscaled), run prepare(pages) (e.g. text fitting), and convert to PDF. */
export async function stagedPdf(pages, meta = {}, prepare) {
  ensureDocCss();
  const host = h('div', { class: 'cdoc-stage' }, pages);
  document.body.append(host);
  try { await settle(host); if (prepare) prepare(pages); return await opsToPdf(pages.map((p) => collectOps(p)), meta); } finally { host.remove(); }
}

/**
 * Text → glyph outlines (SVG path data, y down, origin at the baseline start) using the loaded font files.
 * Returns { d, width, ascent, descent } in px for the given size. Families must be loaded with loadFonts first.
 */
export function outlineText(slugs, text, size, { weight = 400, italic = false } = {}) {
  const fams = [...new Set([...slugs, 'noto-sans-devanagari', 'symbols'])];
  const runs = []; let cur = null;
  for (const ch of String(text)) {
    const cp = ch.codePointAt(0);
    const key = (isMark(cp) && cur ? cur.key : null) || pickFace(fams, weight, italic, cp) || (cur && cur.key) || pickFace(fams, weight, italic, 0x3f);
    if (!key) continue;
    if (!cur || cur.key !== key) { cur = { key, str: '' }; runs.push(cur); }
    cur.str += ch;
  }
  let x = 0; let d = ''; let ascent = 0; let descent = 0;
  for (const run of runs) {
    const fk = faceData.get(run.key).fk;
    const k = size / fk.unitsPerEm;
    ascent = Math.max(ascent, fk.ascent * k); descent = Math.max(descent, -fk.descent * k);
    const lay = fk.layout(run.str);
    lay.glyphs.forEach((g, i) => {
      const pos = lay.positions[i];
      const ox = x + (pos.xOffset || 0) * k; const oy = -(pos.yOffset || 0) * k;
      for (const c of g.path.commands) {
        const a = c.args;
        const P = (j) => `${(ox + a[j] * k).toFixed(2)} ${(oy - a[j + 1] * k).toFixed(2)}`;
        if (c.command === 'moveTo') d += `M${P(0)}`; else if (c.command === 'lineTo') d += `L${P(0)}`;
        else if (c.command === 'quadraticCurveTo') d += `Q${P(0)} ${P(2)}`; else if (c.command === 'bezierCurveTo') d += `C${P(0)} ${P(2)} ${P(4)}`;
        else if (c.command === 'closePath') d += 'Z';
      }
      x += (pos.xAdvance || 0) * k;
    });
  }
  return { d, width: x, ascent, descent };
}

/** Split text into runs per font file with their advance widths (px). Families must be loaded. */
export function measureRuns(slugs, text, size, { weight = 400, italic = false } = {}) {
  const fams = [...new Set([...slugs, 'noto-sans-devanagari', 'symbols'])];
  const runs = []; let cur = null;
  for (const ch of String(text)) {
    const cp = ch.codePointAt(0);
    const key = (isMark(cp) && cur ? cur.key : null) || pickFace(fams, weight, italic, cp) || (cur && cur.key) || pickFace(fams, weight, italic, 0x3f);
    if (!key) continue;
    if (!cur || cur.key !== key) { cur = { key, str: '', w: 0 }; runs.push(cur); }
    cur.str += ch;
  }
  for (const r of runs) { const fk = faceData.get(r.key).fk; r.w = (fk.layout(r.str).advanceWidth * size) / fk.unitsPerEm; }
  return runs;
}
/** Ascent of a family's regular face as a fraction of the font size (CSS line box uses hhea metrics). */
export function ascentOf(slug) { const f = (FACES[slug] || []).find((x) => x.subset === 'latin' && !x.italic) || (FACES[slug] || [])[0]; const d = f && faceData.get(f.key); return d ? d.fk.ascent / d.fk.unitsPerEm : 0.95; }
/** @font-face rules with the font files inlined (base64), for the given face keys (from measureRuns). Used to make standalone SVGs render with the same fonts. */
export function fontFaceCss(keys) {
  const all = Object.values(FACES).flat();
  return [...new Set(keys)].map((k) => {
    const f = all.find((x) => x.key === k); const d = faceData.get(k);
    if (!f || !d) return '';
    let bin = ''; for (let i = 0; i < d.bytes.length; i += 0x8000) bin += String.fromCharCode(...d.bytes.subarray(i, i + 0x8000));
    return `@font-face{font-family:'${cssName(f.slug)}';src:url(data:font/woff;base64,${btoa(bin)}) format('woff');font-weight:${f.weight};font-style:${f.italic ? 'italic' : 'normal'};unicode-range:${RANGES[f.subset]}}`;
  }).join('');
}
