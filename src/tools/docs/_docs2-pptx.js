// PPTX renderer: parses PresentationML (slides, layouts, masters, theme) into a flat model of
// positioned items and paints it onto a canvas. Text is laid out by the browser (so wrapping,
// alignment and bullets match CSS rules), then read back line-by-line so it can be drawn either
// into the canvas (exact image) or as real, selectable PDF text.
//
// Supported: slide size, backgrounds (solid/gradient/image, inherited from layout/master),
// master/layout decorative shapes, placeholders with inherited position + text styles,
// preset geometries (rect, roundRect, ellipse, triangles, arrows, stars, polygons, flowchart
// basics) and custom geometry paths, solid/gradient/image/group fills, outlines with dashes and
// arrowheads, style references (fillRef/lnRef/fontRef), theme colours with lumMod/lumOff/tint/
// shade/alpha, rotation and flips, group shapes, pictures with crop, tables (cell fills, borders,
// merges, built-in style approximation), SmartArt via its cached drawing, AlternateContent
// fallbacks, text: runs (size/bold/italic/underline/strike/colour/font/caps/baseline),
// paragraphs (alignment, indents, bullets incl. auto-numbering, line/paragraph spacing),
// body insets/anchoring/autofit/vertical text, slide-number fields, hyperlinks.
// Not supported: charts, video/audio playback, animations, 3D/effects (shadows, glow), WordArt
// transforms, pattern fills (drawn as solid), EMF/WMF images.
import { openZip, parseXml, kid, kids, desc, desc1, path, attr, resolvePath, dirOf, mimeOf, zipBlob } from './_docs2-common.js';
import { winAnsi } from './_docs-htmlpdf.js';

const EMU_PX = 9525; // 1 CSS px at 96 dpi
const EMU_PT = 12700;
const ANG = 60000; // OOXML angle unit

/* ------------------------------------------------------------------ */
/* Package loading                                                     */
/* ------------------------------------------------------------------ */

async function readRels(zip, partPath) {
  const relPath = `${dirOf(partPath)}_rels/${partPath.split('/').pop()}.rels`;
  const f = zip.file(relPath);
  const map = {};
  if (!f) return map;
  const doc = parseXml(await f.async('string'), relPath);
  for (const r of desc(doc, 'Relationship')) {
    const target = r.getAttribute('Target');
    const external = r.getAttribute('TargetMode') === 'External';
    map[r.getAttribute('Id')] = { type: (r.getAttribute('Type') || '').split('/').pop(), target: external ? target : resolvePath(dirOf(partPath), target), external };
  }
  return map;
}

async function readPart(zip, p) {
  const f = zip.file(p);
  if (!f) return null;
  return parseXml(await f.async('string'), p);
}

/** Open a PPTX file. Returns a deck object used by the other functions. */
export async function loadPptx(file) {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (head[0] === 0xd0 && head[1] === 0xcf) throw new Error(`"${file.name}" is an old PowerPoint 97-2003 (.ppt) file. Open it in PowerPoint, Keynote, LibreOffice or Google Slides and save it as .pptx first.`);
  const zip = await openZip(file, file.name);
  const presPath = 'ppt/presentation.xml';
  const pres = await readPart(zip, presPath);
  if (!pres) throw new Error(`"${file.name}" is not a PowerPoint (.pptx) file.`);
  const presRels = await readRels(zip, presPath);
  const sz = desc1(pres, 'sldSz');
  const width = +attr(sz, 'cx') || 9144000;
  const height = +attr(sz, 'cy') || 6858000;
  const slides = [];
  for (const id of desc(desc1(pres, 'sldIdLst'), 'sldId')) {
    const rel = presRels[attr(id, 'id')];
    if (rel && zip.file(rel.target)) slides.push({ path: rel.target });
  }
  if (!slides.length) {
    // Fallback: numeric order of slide files.
    const names = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10));
    names.forEach((n) => slides.push({ path: n }));
  }
  if (!slides.length) throw new Error('This presentation has no slides.');
  const deck = {
    file, zip, width, height, slides,
    defaultTextStyle: desc1(pres, 'defaultTextStyle'),
    parts: new Map(), rels: new Map(), images: new Map(), tableStyles: null, warnings: new Set(),
  };
  deck.tableStyles = await readPart(zip, 'ppt/tableStyles.xml');
  // Titles + hidden flags (cheap pass)
  for (const s of slides) {
    const doc = await getPart(deck, s.path);
    s.hidden = attr(doc.documentElement, 'show') === '0';
    const title = desc(doc, 'sp').find((sp) => { const ph = desc1(kid(sp, 'nvSpPr'), 'ph'); return ph && /title/i.test(attr(ph, 'type') || ''); });
    s.title = title ? desc(title, 't').map((t) => t.textContent).join('').trim() : '';
  }
  return deck;
}

async function getPart(deck, p) {
  if (!deck.parts.has(p)) deck.parts.set(p, readPart(deck.zip, p));
  return deck.parts.get(p);
}
async function getRels(deck, p) {
  if (!deck.rels.has(p)) deck.rels.set(p, readRels(deck.zip, p));
  return deck.rels.get(p);
}

/** Load an image part into an HTMLImageElement (cached). Returns null for unsupported formats. */
function getImage(deck, p) {
  if (!deck.images.has(p)) {
    deck.images.set(p, (async () => {
      const ext = (p.split('.').pop() || '').toLowerCase();
      if (ext === 'emf' || ext === 'wmf') { deck.warnings.add('EMF/WMF vector images (shown as grey boxes)'); return null; }
      const blob = await zipBlob(deck.zip, p, mimeOf(p));
      if (!blob) return null;
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.decoding = 'async';
      const ok = await new Promise((res) => { img.onload = () => res(true); img.onerror = () => res(false); img.src = url; });
      if (!ok) { deck.warnings.add(`an image in an unsupported format (${ext})`); return null; }
      return img;
    })());
  }
  return deck.images.get(p);
}

/** Free blob URLs. */
export function closeDeck(deck) {
  for (const p of deck.images.values()) p.then((img) => { if (img && img.src.startsWith('blob:')) URL.revokeObjectURL(img.src); });
  deck.images.clear();
}

/* ------------------------------------------------------------------ */
/* Theme + colours                                                     */
/* ------------------------------------------------------------------ */

const PRESET_COLORS = { black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00', cyan: '00FFFF', magenta: 'FF00FF', gray: '808080', grey: '808080', darkGray: 'A9A9A9', lightGray: 'D3D3D3', orange: 'FFA500', purple: '800080', navy: '000080', maroon: '800000', olive: '808000', teal: '008080', silver: 'C0C0C0', lime: '00FF00', darkBlue: '00008B', darkRed: '8B0000', darkGreen: '006400', ltGray: 'D3D3D3', dkGray: 'A9A9A9' };

function hexToRgb(hex) {
  const v = parseInt(hex, 16);
  return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255, a: 1 };
}
function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let hh = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    hh = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hh /= 6;
  }
  return { h: hh, s, l };
}
function hslToRgb(hh, s, l) {
  if (s === 0) { const v = Math.round(l * 255); return { r: v, g: v, b: v }; }
  const f = (p, q, t) => { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return { r: Math.round(f(p, q, hh + 1 / 3) * 255), g: Math.round(f(p, q, hh) * 255), b: Math.round(f(p, q, hh - 1 / 3) * 255) };
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Apply OOXML colour modifiers. */
function applyMods(c, el) {
  let { r, g, b, a } = c;
  for (const m of el.children) {
    const v = +attr(m, 'val') / 100000;
    switch (m.localName) {
      case 'alpha': a = v; break;
      case 'alphaMod': a *= v; break;
      case 'alphaOff': a = clamp01(a + v); break;
      case 'tint': { r = 255 - (255 - r) * v; g = 255 - (255 - g) * v; b = 255 - (255 - b) * v; break; }
      case 'shade': { r *= v; g *= v; b *= v; break; }
      case 'lumMod': case 'lumOff': case 'satMod': case 'satOff': case 'hueMod': case 'hueOff': case 'lum': case 'sat': case 'hue': {
        const hsl = rgbToHsl({ r, g, b });
        if (m.localName === 'lumMod') hsl.l *= v;
        else if (m.localName === 'lumOff') hsl.l += v;
        else if (m.localName === 'lum') hsl.l = v;
        else if (m.localName === 'satMod') hsl.s *= v;
        else if (m.localName === 'satOff') hsl.s += v;
        else if (m.localName === 'sat') hsl.s = v;
        else if (m.localName === 'hueMod') hsl.h *= v;
        else if (m.localName === 'hueOff') hsl.h += (+attr(m, 'val') / ANG) / 360;
        else if (m.localName === 'hue') hsl.h = (+attr(m, 'val') / ANG) / 360;
        hsl.h = ((hsl.h % 1) + 1) % 1;
        ({ r, g, b } = hslToRgb(hsl.h, clamp01(hsl.s), clamp01(hsl.l)));
        break;
      }
      case 'inv': r = 255 - r; g = 255 - g; b = 255 - b; break;
      case 'gray': { const y = 0.3 * r + 0.59 * g + 0.11 * b; r = g = b = y; break; }
      case 'comp': { const hsl = rgbToHsl({ r, g, b }); ({ r, g, b } = hslToRgb((hsl.h + 0.5) % 1, hsl.s, hsl.l)); break; }
      default: break;
    }
  }
  return { r: Math.round(Math.max(0, Math.min(255, r))), g: Math.round(Math.max(0, Math.min(255, g))), b: Math.round(Math.max(0, Math.min(255, b))), a: clamp01(a) };
}

/** Parse a colour choice element (srgbClr, schemeClr, ...). ctx: { scheme(name) → rgb, ph → rgb } */
function colorOf(el, ctx) {
  if (!el) return null;
  let base = null;
  switch (el.localName) {
    case 'srgbClr': base = hexToRgb(attr(el, 'val') || '000000'); break;
    case 'sysClr': base = hexToRgb(attr(el, 'lastClr') || (attr(el, 'val') === 'window' ? 'FFFFFF' : '000000')); break;
    case 'prstClr': base = hexToRgb(PRESET_COLORS[attr(el, 'val')] || '000000'); break;
    case 'scrgbClr': base = { r: Math.round(+attr(el, 'r') / 100000 * 255), g: Math.round(+attr(el, 'g') / 100000 * 255), b: Math.round(+attr(el, 'b') / 100000 * 255), a: 1 }; break;
    case 'hslClr': base = { ...hslToRgb((+attr(el, 'hue') / ANG) / 360, +attr(el, 'sat') / 100000, +attr(el, 'lum') / 100000), a: 1 }; break;
    case 'schemeClr': {
      const v = attr(el, 'val');
      base = v === 'phClr' ? (ctx.ph || { r: 0, g: 0, b: 0, a: 1 }) : ctx.scheme(v);
      if (!base) base = { r: 0, g: 0, b: 0, a: 1 };
      base = { ...base };
      break;
    }
    default: return null;
  }
  if (base.a == null) base.a = 1;
  return applyMods(base, el);
}
/** First colour child of an element (e.g. solidFill). */
function colorIn(el, ctx) {
  if (!el) return null;
  for (const c of el.children) { const v = colorOf(c, ctx); if (v) return v; }
  return null;
}
export const css = (c) => (c ? `rgba(${c.r},${c.g},${c.b},${+c.a.toFixed(3)})` : 'transparent');

async function loadTheme(deck, masterPath) {
  const rels = await getRels(deck, masterPath);
  const themeRel = Object.values(rels).find((r) => r.type === 'theme');
  const theme = themeRel ? await getPart(deck, themeRel.target) : null;
  const scheme = {};
  const cs = desc1(theme, 'clrScheme');
  if (cs) for (const c of cs.children) { const col = colorIn(c, { scheme: () => null }); if (col) scheme[c.localName] = col; }
  const fontScheme = desc1(theme, 'fontScheme');
  const major = attr(path(desc1(fontScheme, 'majorFont'), 'latin'), 'typeface') || 'Calibri Light';
  const minor = attr(path(desc1(fontScheme, 'minorFont'), 'latin'), 'typeface') || 'Calibri';
  const fmt = desc1(theme, 'fmtScheme');
  return {
    scheme, major, minor,
    fillStyles: kids(desc1(fmt, 'fillStyleLst')),
    lineStyles: kids(desc1(fmt, 'lnStyleLst')),
    bgFillStyles: kids(desc1(fmt, 'bgFillStyleLst')),
  };
}

/* ------------------------------------------------------------------ */
/* Slide context (slide → layout → master → theme)                     */
/* ------------------------------------------------------------------ */

async function slideContext(deck, slidePath) {
  const slide = await getPart(deck, slidePath);
  const slideRels = await getRels(deck, slidePath);
  const layoutRel = Object.values(slideRels).find((r) => r.type === 'slideLayout');
  const layoutPath = layoutRel ? layoutRel.target : null;
  const layout = layoutPath ? await getPart(deck, layoutPath) : null;
  const layoutRels = layoutPath ? await getRels(deck, layoutPath) : {};
  const masterRel = Object.values(layoutRels).find((r) => r.type === 'slideMaster');
  const masterPath = masterRel ? masterRel.target : null;
  const master = masterPath ? await getPart(deck, masterPath) : null;
  const masterRels = masterPath ? await getRels(deck, masterPath) : {};
  const theme = masterPath ? await loadTheme(deck, masterPath) : { scheme: {}, major: 'Calibri Light', minor: 'Calibri', fillStyles: [], lineStyles: [], bgFillStyles: [] };

  // Colour map: master clrMap, overridden by layout/slide clrMapOvr.
  const clrMap = {};
  const mapEl = desc1(master, 'clrMap');
  if (mapEl) for (const a of mapEl.attributes) clrMap[a.localName] = a.value;
  for (const doc of [layout, slide]) {
    const ov = desc1(desc1(doc, 'clrMapOvr'), 'overrideClrMapping');
    if (ov) for (const a of ov.attributes) clrMap[a.localName] = a.value;
  }
  const scheme = (name) => {
    let key = clrMap[name] || name;
    if (!theme.scheme[key]) key = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' }[key] || key;
    return theme.scheme[key] || null;
  };

  const phIndex = (doc) => {
    const list = [];
    if (!doc) return list;
    for (const sp of desc(desc1(doc, 'spTree'), 'sp')) {
      const ph = desc1(kid(sp, 'nvSpPr'), 'ph');
      if (ph) list.push({ type: attr(ph, 'type') || 'body', idx: attr(ph, 'idx'), sp });
    }
    return list;
  };
  const txStyles = desc1(master, 'txStyles');
  return {
    deck, slide, slidePath, slideRels, layout, layoutPath, layoutRels, master, masterPath, masterRels, theme, scheme,
    layoutPh: phIndex(layout), masterPh: phIndex(master),
    titleStyle: kid(txStyles, 'titleStyle'), bodyStyle: kid(txStyles, 'bodyStyle'), otherStyle: kid(txStyles, 'otherStyle'),
  };
}

const TYPE_EQ = { ctrTitle: 'title', subTitle: 'body', obj: 'body' };
function findPh(list, type, idx) {
  if (!list.length) return null;
  if (idx != null) { const m = list.find((p) => p.idx === idx); if (m) return m.sp; }
  const t = type || 'body';
  let m = list.find((p) => p.type === t);
  if (!m && TYPE_EQ[t]) m = list.find((p) => p.type === TYPE_EQ[t]);
  if (!m && t === 'body' && idx != null) m = null;
  return m ? m.sp : null;
}

/* ------------------------------------------------------------------ */
/* Model building                                                      */
/* ------------------------------------------------------------------ */

function xfrmOf(spPr) {
  const x = kid(spPr, 'xfrm');
  if (!x) return null;
  const off = kid(x, 'off');
  const ext = kid(x, 'ext');
  if (!off || !ext) return null;
  return {
    x: +attr(off, 'x') || 0, y: +attr(off, 'y') || 0, w: +attr(ext, 'cx') || 0, h: +attr(ext, 'cy') || 0,
    rot: (+attr(x, 'rot') || 0) / ANG, flipH: attr(x, 'flipH') === '1', flipV: attr(x, 'flipV') === '1',
    chOff: kid(x, 'chOff'), chExt: kid(x, 'chExt'),
  };
}

const FILL_NAMES = new Set(['noFill', 'solidFill', 'gradFill', 'blipFill', 'pattFill', 'grpFill']);

/** Resolve a fill element into a model fill. rels for blip lookups. */
function fillFrom(el, cctx, rels, grpFill) {
  if (!el) return undefined;
  switch (el.localName) {
    case 'noFill': return null;
    case 'solidFill': return { type: 'solid', color: colorIn(el, cctx) };
    case 'gradFill': {
      const stops = desc(kid(el, 'gsLst'), 'gs').map((gs) => ({ pos: (+attr(gs, 'pos') || 0) / 100000, color: colorIn(gs, cctx) })).filter((s) => s.color);
      if (!stops.length) return null;
      const lin = kid(el, 'lin');
      const pathEl = kid(el, 'path');
      return { type: 'grad', stops, angle: lin ? (+attr(lin, 'ang') || 0) / ANG : 90, radial: !!pathEl };
    }
    case 'pattFill': { const fg = colorIn(kid(el, 'fgClr'), cctx); const bg = colorIn(kid(el, 'bgClr'), cctx); return { type: 'solid', color: fg && bg ? { r: (fg.r + bg.r) >> 1, g: (fg.g + bg.g) >> 1, b: (fg.b + bg.b) >> 1, a: 1 } : fg || bg }; }
    case 'blipFill': {
      const blip = kid(el, 'blip');
      const rid = attr(blip, 'embed');
      const rel = rid && rels[rid];
      if (!rel) return null;
      return { type: 'image', path: rel.target, tile: !!kid(el, 'tile'), alpha: alphaOfBlip(blip), crop: cropOf(kid(el, 'srcRect')) };
    }
    case 'grpFill': return grpFill === undefined ? null : grpFill;
    default: return undefined;
  }
}
function alphaOfBlip(blip) {
  const am = blip && desc1(blip, 'alphaModFix');
  return am ? (+attr(am, 'amt') || 100000) / 100000 : 1;
}
function cropOf(src) {
  if (!src) return null;
  const v = (n) => (+attr(src, n) || 0) / 100000;
  const c = { l: v('l'), t: v('t'), r: v('r'), b: v('b') };
  return c.l || c.t || c.r || c.b ? c : null;
}

function firstFillChild(spPr) {
  if (!spPr) return undefined;
  for (const c of spPr.children) if (FILL_NAMES.has(c.localName)) return c;
  return undefined;
}

function lineFrom(ln, cctx) {
  if (!ln) return undefined;
  const w = attr(ln, 'w');
  let color;
  const f = firstFillChild(ln);
  if (f && f.localName === 'noFill') return null;
  if (f && f.localName === 'solidFill') color = colorIn(f, cctx);
  if (f && f.localName === 'gradFill') { const g = fillFrom(f, cctx, {}); color = g && g.stops ? g.stops[0].color : null; }
  const dash = attr(kid(ln, 'prstDash'), 'val');
  const end = (n) => { const e = kid(ln, n); const t = e && attr(e, 'type'); return t && t !== 'none' ? { type: t, w: attr(e, 'w') || 'med', len: attr(e, 'len') || 'med' } : null; };
  return { width: w != null ? +w : undefined, color, dash, head: end('headEnd'), tail: end('tailEnd'), cap: attr(ln, 'cap') };
}

/** Resolve inherited spPr pieces for placeholders. */
function inheritedSp(cctx, sp, kind) {
  const ph = desc1(kid(sp, kind === 'pic' ? 'nvPicPr' : kind === 'gf' ? 'nvGraphicFramePr' : 'nvSpPr'), 'ph');
  if (!ph) return { ph: null, chain: [] };
  const type = attr(ph, 'type') || 'body';
  const idx = attr(ph, 'idx');
  const fromLayout = cctx.level === 'slide' ? findPh(cctx.layoutPh, type, idx) : null;
  const fromMaster = cctx.level !== 'master' ? findPh(cctx.masterPh, type === 'body' && idx != null && fromLayout ? (attr(desc1(kid(fromLayout, 'nvSpPr'), 'ph'), 'type') || 'body') : type, null) : null;
  return { ph: { type, idx }, chain: [fromLayout, fromMaster].filter(Boolean) };
}

/** Text style chain for a shape: [own lstStyle, layout ph lstStyle, master ph lstStyle, master tx style]. */
function textChain(cctx, sp, phInfo) {
  const chain = [];
  const own = desc1(kid(sp, 'txBody'), 'lstStyle');
  if (own) chain.push(own);
  for (const s of phInfo.chain) { const l = desc1(kid(s, 'txBody'), 'lstStyle'); if (l) chain.push(l); }
  if (phInfo.ph) {
    const t = phInfo.ph.type;
    if (t === 'title' || t === 'ctrTitle') chain.push(cctx.titleStyle);
    else if (['dt', 'ftr', 'sldNum', 'hdr'].includes(t)) chain.push(cctx.otherStyle);
    else chain.push(cctx.bodyStyle);
  } else {
    chain.push(cctx.otherStyle);
  }
  if (cctx.deck.defaultTextStyle) chain.push(cctx.deck.defaultTextStyle);
  return chain.filter(Boolean);
}

const lvlOf = (lst, lvl) => (lst ? kid(lst, `lvl${lvl + 1}pPr`) || (lvl === 0 ? kid(lst, 'defPPr') : null) : null);

function paragraphModel(p, chain, cctx, opts) {
  const pPr = kid(p, 'pPr');
  const lvl = +attr(pPr, 'lvl') || 0;
  const pChain = [pPr, ...chain.map((l) => lvlOf(l, lvl))].filter(Boolean);
  const pa = (name) => { for (const e of pChain) { const v = attr(e, name); if (v != null) return v; } return null; };
  const pc = (name) => { for (const e of pChain) { const v = kid(e, name); if (v) return v; } return null; };
  const defRInfo = pChain.map((e) => ({ el: kid(e, 'defRPr'), own: e === pPr || (opts.ownLst && e.parentNode === opts.ownLst) })).filter((d) => d.el);
  const defR = defRInfo.map((d) => d.el);
  // Bullet: first level element that says anything about bullets wins.
  let bullet = null;
  for (const e of pChain) {
    if (kid(e, 'buNone')) { bullet = null; break; }
    const ch = kid(e, 'buChar');
    if (ch) { bullet = { char: attr(ch, 'char') || '•' }; break; }
    const an = kid(e, 'buAutoNum');
    if (an) { bullet = { auto: attr(an, 'type') || 'arabicPeriod', start: +attr(an, 'startAt') || 1 }; break; }
    if (kid(e, 'buBlip')) { bullet = { char: '•' }; break; }
  }
  if (bullet) {
    const clr = pc('buClr');
    bullet.color = clr ? colorIn(clr, cctx) : null;
    const szp = pc('buSzPct');
    bullet.scale = szp ? (+attr(szp, 'val') || 100000) / 100000 : 1;
    const bf = pc('buFont');
    bullet.font = bf ? attr(bf, 'typeface') : null;
  }
  const spacing = (el) => {
    if (!el) return null;
    const pct = kid(el, 'spcPct');
    const pts = kid(el, 'spcPts');
    if (pct) return { pct: (+attr(pct, 'val') || 0) / 100000 };
    if (pts) return { pt: (+attr(pts, 'val') || 0) / 100 };
    return null;
  };
  const runs = [];
  const runProps = (rPr) => {
    const chainR = [rPr, ...defR].filter(Boolean);
    const ra = (name) => { for (const e of chainR) { const v = attr(e, name); if (v != null) return v; } return null; };
    const rc = (name) => { for (const e of chainR) { const v = kid(e, name); if (v) return v; } return null; };
    // Colour precedence: run → own list style → style/table override (fontRef, table style) → inherited styles.
    const srcs = [{ el: rPr, own: true }, ...defRInfo].filter((d) => d.el);
    let fillEl = null;
    for (const d of srcs) { if (!d.own) continue; const f = firstFillChild(d.el); if (f) { fillEl = f; break; } }
    if (!fillEl && opts.overrideColor) fillEl = { localName: 'override' };
    if (!fillEl) for (const d of srcs) { const f = firstFillChild(d.el); if (f) { fillEl = f; break; } }
    let color = null;
    if (fillEl && fillEl.localName === 'override') color = opts.overrideColor;
    if (fillEl && fillEl.localName === 'solidFill') color = colorIn(fillEl, cctx);
    else if (fillEl && fillEl.localName === 'gradFill') { const g = fillFrom(fillEl, cctx, {}); color = g && g.stops[0].color; }
    if (!color && fillEl && fillEl.localName === 'noFill') color = { r: 0, g: 0, b: 0, a: 0 };
    if (!color) color = opts.fontColor || cctx.scheme('tx1') || { r: 0, g: 0, b: 0, a: 1 };
    let face = attr(rc('latin'), 'typeface') || attr(rc('ea'), 'typeface') || attr(rc('cs'), 'typeface') || opts.fontFace || null;
    if (!face || face === '+mn-lt' || face === '+mn-ea' || face === '+mn-cs') face = face && face.startsWith('+mj') ? cctx.theme.major : (face ? cctx.theme.minor : (opts.major ? cctx.theme.major : cctx.theme.minor));
    else if (face.startsWith('+mj')) face = cctx.theme.major;
    const sz = +ra('sz') || opts.defaultSize || 1800;
    const link = rc('hlinkClick');
    const lrid = link && attr(link, 'id');
    const href = lrid && opts.rels[lrid] && opts.rels[lrid].external ? opts.rels[lrid].target : null;
    return {
      size: (sz / 100) * (opts.fontScale || 1),
      bold: ['1', 'true'].includes(ra('b')),
      italic: ['1', 'true'].includes(ra('i')),
      underline: (ra('u') && ra('u') !== 'none') || false,
      strike: (ra('strike') && ra('strike') !== 'noStrike') || false,
      caps: ra('cap') === 'all',
      smallCaps: ra('cap') === 'small',
      baseline: (+ra('baseline') || 0) / 1000,
      spacing: (+ra('spc') || 0) / 100,
      color, face, href: href && /^(https?:|mailto:)/i.test(href) ? href : null,
    };
  };
  for (const c of p.children) {
    if (c.localName === 'r') runs.push({ text: (kid(c, 't') || {}).textContent || '', ...runProps(kid(c, 'rPr')) });
    else if (c.localName === 'br') runs.push({ br: true, ...runProps(kid(c, 'rPr')) });
    else if (c.localName === 'fld') {
      let text = (kid(c, 't') || {}).textContent || '';
      if (/slidenum/i.test(attr(c, 'type') || '') && opts.slideNumber != null) text = String(opts.slideNumber);
      runs.push({ text, ...runProps(kid(c, 'rPr')) });
    } else if (c.localName === 'm' || c.localName === 'AlternateContent') {
      const t = desc(c, 't').map((x) => x.textContent).join('');
      if (t) runs.push({ text: t, ...runProps(null) });
    }
  }
  const end = runProps(kid(p, 'endParaRPr'));
  const lnSpc = spacing(pc('lnSpc'));
  if (lnSpc && lnSpc.pct && opts.lnSpcReduction) lnSpc.pct = Math.max(0.5, lnSpc.pct - opts.lnSpcReduction);
  return {
    lvl,
    align: pa('algn') || 'l',
    marL: (+pa('marL') || 0) / EMU_PX,
    indent: (+pa('indent') || 0) / EMU_PX,
    bullet: runs.some((r) => !r.br && r.text) ? bullet : null,
    lnSpc: lnSpc || (opts.lnSpcReduction ? { pct: 1 - opts.lnSpcReduction } : null),
    spcBef: spacing(pc('spcBef')),
    spcAft: spacing(pc('spcAft')),
    rtl: pa('rtl') === '1',
    runs, end,
  };
}

function textBodyModel(txBody, chain, cctx, opts, inheritedBodyPrs = []) {
  if (!txBody) return null;
  const bodyPrs = [kid(txBody, 'bodyPr'), ...inheritedBodyPrs].filter(Boolean);
  const ba = (n) => { for (const b of bodyPrs) { const v = attr(b, n); if (v != null) return v; } return null; };
  const auto = desc1(bodyPrs[0], 'normAutofit');
  const fontScale = auto ? (+attr(auto, 'fontScale') || 100000) / 100000 : 1;
  const lnSpcReduction = auto ? (+attr(auto, 'lnSpcReduction') || 0) / 100000 : 0;
  const o = { ...opts, fontScale, lnSpcReduction };
  const paras = kids(txBody, 'p').map((p) => paragraphModel(p, chain, cctx, o));
  if (!paras.some((p) => p.runs.some((r) => r.text && r.text.trim()))) return null;
  const ins = (n, d) => { const v = ba(n); return (v != null ? +v : d) / EMU_PX; };
  return {
    paras,
    insets: { l: ins('lIns', 91440), t: ins('tIns', 45720), r: ins('rIns', 91440), b: ins('bIns', 45720) },
    anchor: ba('anchor') || 't',
    anchorCtr: ba('anchorCtr') === '1',
    wrap: ba('wrap') !== 'none',
    vert: ba('vert') || 'horz',
    rot: (+ba('rot') || 0) / ANG,
  };
}

/** Walk a spTree into flat items. tf maps child coordinates to slide EMU. */
async function walkTree(tree, cctx, rels, items, tf, grpFill) {
  for (const node of tree.children) {
    await walkNode(node, cctx, rels, items, tf, grpFill);
  }
}

const identity = { map: (x, y) => ({ x, y }), sx: 1, sy: 1, rot: 0 };

function applyTf(tf, xf) {
  const p = tf.map(xf.x, xf.y);
  const w = xf.w * tf.sx, h = xf.h * tf.sy;
  if (!tf.rot) return { ...xf, x: p.x, y: p.y, w, h };
  // Rotate the shape's centre around the group's centre.
  const cx = p.x + w / 2, cy = p.y + h / 2;
  const a = (tf.rot * Math.PI) / 180;
  const dx = cx - tf.cx, dy = cy - tf.cy;
  const ncx = tf.cx + dx * Math.cos(a) - dy * Math.sin(a);
  const ncy = tf.cy + dx * Math.sin(a) + dy * Math.cos(a);
  return { ...xf, x: ncx - w / 2, y: ncy - h / 2, w, h, rot: (xf.rot || 0) + tf.rot };
}

async function walkNode(node, cctx, rels, items, tf, grpFill) {
  const name = node.localName;
  if (name === 'AlternateContent') {
    const fb = kid(node, 'Fallback');
    const choice = kid(node, 'Choice');
    const pick = fb && fb.children.length ? fb : choice;
    if (pick) for (const c of pick.children) await walkNode(c, cctx, rels, items, tf, grpFill);
    return;
  }
  if (name === 'grpSp') {
    const gpr = kid(node, 'grpSpPr');
    const xf = xfrmOf(gpr);
    let ntf = tf;
    if (xf && xf.chOff && xf.chExt) {
      const chx = +attr(xf.chOff, 'x') || 0, chy = +attr(xf.chOff, 'y') || 0;
      const chw = +attr(xf.chExt, 'cx') || xf.w || 1, chh = +attr(xf.chExt, 'cy') || xf.h || 1;
      const outer = applyTf(tf, xf);
      const sx = chw ? outer.w / chw : 1, sy = chh ? outer.h / chh : 1;
      ntf = { map: (x, y) => ({ x: outer.x + (x - chx) * sx, y: outer.y + (y - chy) * sy }), sx: tf.sx * sx, sy: tf.sy * sy, rot: outer.rot || 0, cx: outer.x + outer.w / 2, cy: outer.y + outer.h / 2 };
      // Simplification: map() already includes the parent transform via `outer`; scaling factors are cumulative.
      ntf.sx = sx; ntf.sy = sy;
    }
    const gf = fillFrom(firstFillChild(gpr), cctx, rels, grpFill);
    for (const c of node.children) if (!['nvGrpSpPr', 'grpSpPr'].includes(c.localName)) await walkNode(c, cctx, rels, items, ntf, gf === undefined ? grpFill : gf);
    return;
  }
  if (name === 'sp' || name === 'cxnSp') return shapeItem(node, cctx, rels, items, tf, grpFill);
  if (name === 'pic') return picItem(node, cctx, rels, items, tf);
  if (name === 'graphicFrame') return frameItem(node, cctx, rels, items, tf);
  if (name === 'contentPart') cctx.deck.warnings.add('ink annotations');
}

function shapeItem(sp, cctx, rels, items, tf, grpFill) {
  const isCxn = sp.localName === 'cxnSp';
  const spPr = kid(sp, 'spPr');
  const phInfo = isCxn ? { ph: null, chain: [] } : inheritedSp(cctx, sp, 'sp');
  // Placeholders on layouts/masters are prompts only (not drawn); their geometry feeds the slide.
  if (phInfo.ph && cctx.level !== 'slide') return;
  let xf = xfrmOf(spPr);
  for (const s of phInfo.chain) { if (xf) break; xf = xfrmOf(kid(s, 'spPr')); }
  if (!xf) return;
  xf = applyTf(tf, xf);
  const style = kid(sp, 'style');
  const refColor = (n) => { const r = kid(style, n); return r ? { idx: +attr(r, 'idx') || 0, color: colorIn(r, cctx) } : null; };
  const fillRef = refColor('fillRef');
  const lnRef = refColor('lnRef');
  const fontRef = refColor('fontRef');

  // Fill
  let fill = fillFrom(firstFillChild(spPr), cctx, rels, grpFill);
  for (const s of phInfo.chain) { if (fill !== undefined) break; fill = fillFrom(firstFillChild(kid(s, 'spPr')), cctx, rels, grpFill); }
  if (fill === undefined && fillRef && fillRef.idx > 0) {
    const list = fillRef.idx >= 1000 ? cctx.theme.bgFillStyles : cctx.theme.fillStyles;
    const st = list[(fillRef.idx >= 1000 ? fillRef.idx - 1001 : fillRef.idx - 1)];
    if (st && st.localName === 'noFill') fill = null;
    else if (st && st.localName === 'gradFill') fill = fillFrom(st, { ...cctx, ph: fillRef.color }, rels);
    else fill = fillRef.color ? { type: 'solid', color: st ? colorIn(st, { ...cctx, ph: fillRef.color }) || fillRef.color : fillRef.color } : null;
  }
  if (fill === undefined) fill = null;

  // Line
  let line = lineFrom(kid(spPr, 'ln'), cctx);
  for (const s of phInfo.chain) { if (line !== undefined) break; line = lineFrom(kid(kid(s, 'spPr'), 'ln'), cctx); }
  if (lnRef && lnRef.idx > 0) {
    const st = cctx.theme.lineStyles[lnRef.idx - 1];
    const base = st ? lineFrom(st, { ...cctx, ph: lnRef.color }) : { width: 9525, color: lnRef.color };
    if (line === undefined) line = base;
    else if (line) line = { ...(base || {}), ...Object.fromEntries(Object.entries(line).filter(([, v]) => v != null)) };
  }
  if (line && !line.color) line.color = lnRef && lnRef.color ? lnRef.color : null;
  if (line && line.width == null) line.width = 12700;
  if (line && !line.color) line = null;

  // Geometry
  const prst = kid(spPr, 'prstGeom');
  const cust = kid(spPr, 'custGeom');
  let geom = prst ? attr(prst, 'prst') : cust ? 'custom' : (isCxn ? 'line' : 'rect');
  if (!prst && !cust) for (const s of phInfo.chain) { const g = kid(kid(s, 'spPr'), 'prstGeom'); if (g) { geom = attr(g, 'prst'); break; } }
  const adj = {};
  for (const gd of desc(kid(prst, 'avLst'), 'gd')) { const m = /val\s+(-?\d+)/.exec(attr(gd, 'fmla') || ''); if (m) adj[attr(gd, 'name')] = +m[1]; }
  const paths = cust ? customPaths(cust) : null;
  if (/connector/i.test(geom || '')) geom = 'line';

  // Text
  let text = null;
  const txBody = kid(sp, 'txBody');
  if (txBody) {
    const chain = textChain(cctx, sp, phInfo);
    const inhBody = phInfo.chain.map((s) => desc1(kid(s, 'txBody'), 'bodyPr')).filter(Boolean);
    const phType = phInfo.ph && phInfo.ph.type;
    text = textBodyModel(txBody, chain, cctx, {
      fontColor: fontRef && fontRef.color, overrideColor: fontRef && fontRef.color, ownLst: desc1(txBody, 'lstStyle'), rels, slideNumber: cctx.slideNumber,
      major: phType === 'title' || phType === 'ctrTitle' || (fontRef && attr(kid(style, 'fontRef'), 'idx') === 'major'),
    }, inhBody);
  }
  if (!fill && !line && !text) return;
  items.push({ kind: 'shape', ...xf, geom, adj, paths, fill, line, text });
}

function customPaths(cust) {
  const out = [];
  for (const p of desc(kid(cust, 'pathLst'), 'path')) {
    const pw = +attr(p, 'w') || 0, ph = +attr(p, 'h') || 0;
    const cmds = [];
    const pt = (e) => ({ x: +attr(e, 'x') || 0, y: +attr(e, 'y') || 0 });
    for (const c of p.children) {
      const pts = desc(c, 'pt').map(pt);
      if (c.localName === 'moveTo') cmds.push(['M', pts[0]]);
      else if (c.localName === 'lnTo') cmds.push(['L', pts[0]]);
      else if (c.localName === 'cubicBezTo') cmds.push(['C', ...pts]);
      else if (c.localName === 'quadBezTo') cmds.push(['Q', ...pts]);
      else if (c.localName === 'arcTo') cmds.push(['A', { wR: +attr(c, 'wR') || 0, hR: +attr(c, 'hR') || 0, st: (+attr(c, 'stAng') || 0) / ANG, sw: (+attr(c, 'swAng') || 0) / ANG }]);
      else if (c.localName === 'close') cmds.push(['Z']);
    }
    out.push({ w: pw, h: ph, cmds, fill: attr(p, 'fill') !== 'none', stroke: attr(p, 'stroke') !== '0' && attr(p, 'stroke') !== 'false' });
  }
  return out;
}

function picItem(pic, cctx, rels, items, tf) {
  const phInfo = inheritedSp(cctx, pic, 'pic');
  if (phInfo.ph && cctx.level !== 'slide') return;
  const spPr = kid(pic, 'spPr');
  let xf = xfrmOf(spPr);
  for (const s of phInfo.chain) { if (xf) break; xf = xfrmOf(kid(s, 'spPr')); }
  if (!xf) return;
  xf = applyTf(tf, xf);
  const bf = kid(pic, 'blipFill');
  const blip = kid(bf, 'blip');
  const rid = attr(blip, 'embed') || attr(blip, 'link');
  const rel = rid && rels[rid];
  const prst = kid(spPr, 'prstGeom');
  items.push({
    kind: 'pic', ...xf, path: rel && !rel.external ? rel.target : null, crop: cropOf(kid(bf, 'srcRect')),
    alpha: alphaOfBlip(blip), geom: prst ? attr(prst, 'prst') : 'rect', adj: {}, line: lineFrom(kid(spPr, 'ln'), cctx) || null,
  });
}

async function frameItem(gf, cctx, rels, items, tf) {
  let xf = xfrmOf(gf); // graphicFrame uses p:xfrm directly
  if (!xf) { const x = kid(gf, 'xfrm'); if (x) xf = xfrmOf({ children: [x] }); }
  if (!xf) {
    const phInfo = inheritedSp(cctx, gf, 'gf');
    for (const s of phInfo.chain) { if (xf) break; xf = xfrmOf(kid(s, 'spPr')); }
  }
  if (!xf) return;
  xf = applyTf(tf, xf);
  const gd = desc1(gf, 'graphicData');
  const uri = attr(gd, 'uri') || '';
  const tbl = kid(gd, 'tbl');
  if (tbl) { items.push(tableItem(tbl, xf, cctx, rels)); return; }
  if (/diagram/.test(uri)) {
    // SmartArt: PowerPoint caches a rendered drawing (dsp:drawing) we can paint like normal shapes.
    const relIds = kid(gd, 'relIds');
    const drawingRel = Object.values(rels).find((r) => r.type === 'diagramDrawing' && (!relIds || true));
    const dmId = attr(relIds, 'dm');
    let drawingPath = null;
    if (dmId && rels[dmId]) {
      // Match the drawing whose number corresponds to the data part.
      const n = (rels[dmId].target.match(/(\d+)\.xml$/) || [])[1];
      const cand = Object.values(rels).find((r) => r.type === 'diagramDrawing' && (r.target.match(/(\d+)\.xml$/) || [])[1] === n);
      drawingPath = (cand || drawingRel || {}).target;
    }
    const doc = drawingPath ? await getPart(cctx.deck, drawingPath) : null;
    const tree = desc1(doc, 'spTree');
    if (tree) {
      const drels = await getRels(cctx.deck, drawingPath);
      const ntf = { map: (x, y) => ({ x: x + xf.x, y: y + xf.y }), sx: 1, sy: 1, rot: 0 };
      await walkTree(tree, { ...cctx, level: 'diagram' }, drels, items, ntf, undefined);
      return;
    }
    cctx.deck.warnings.add('SmartArt without a saved preview');
  } else if (/chart/.test(uri)) cctx.deck.warnings.add('charts (shown as a placeholder box)');
  else cctx.deck.warnings.add('embedded objects');
  items.push({ kind: 'unsupported', ...xf, label: /chart/.test(uri) ? 'Chart' : /diagram/.test(uri) ? 'SmartArt' : 'Embedded object' });
}

/* ---------- Tables ---------- */

const BUILTIN_MEDIUM2 = '{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}';

function tableStyleParts(cctx, styleId) {
  const doc = cctx.deck.tableStyles;
  const st = doc ? desc(doc, 'tblStyle').find((s) => attr(s, 'styleId') === styleId) : null;
  if (st) {
    const part = (n) => {
      const e = kid(st, n);
      if (!e) return null;
      const tcStyle = kid(e, 'tcStyle');
      const tx = kid(e, 'tcTxStyle');
      const fillEl = firstFillChild(kid(tcStyle, 'fill'));
      const fill = fillEl ? fillFrom(fillEl, cctx, {}) : undefined;
      const bdr = {};
      const tcBdr = kid(tcStyle, 'tcBdr');
      for (const side of ['left', 'right', 'top', 'bottom', 'insideH', 'insideV']) {
        const ln = kid(kid(tcBdr, side), 'ln');
        if (ln) bdr[side] = lineFrom(ln, cctx);
      }
      const color = colorIn(tx, cctx) || (kid(tx, 'fontRef') ? colorIn(kid(tx, 'fontRef'), cctx) : null);
      return { fill, bdr, bold: attr(tx, 'b') === 'on', color };
    };
    return { wholeTbl: part('wholeTbl'), band1H: part('band1H'), band2H: part('band2H'), band1V: part('band1V'), firstRow: part('firstRow'), lastRow: part('lastRow'), firstCol: part('firstCol'), lastCol: part('lastCol') };
  }
  if (styleId === BUILTIN_MEDIUM2 || !styleId) {
    const acc = cctx.scheme('accent1') || { r: 68, g: 114, b: 196, a: 1 };
    const tint = (t) => ({ r: Math.round(255 - (255 - acc.r) * t), g: Math.round(255 - (255 - acc.g) * t), b: Math.round(255 - (255 - acc.b) * t), a: 1 });
    const white = { r: 255, g: 255, b: 255, a: 1 };
    const wl = { width: 12700, color: white };
    const bdr = { left: wl, right: wl, top: wl, bottom: wl, insideH: wl, insideV: wl };
    if (!styleId) return null;
    return {
      wholeTbl: { fill: { type: 'solid', color: tint(0.2) }, bdr, color: cctx.scheme('tx1') },
      band1H: { fill: { type: 'solid', color: tint(0.4) } },
      firstRow: { fill: { type: 'solid', color: acc }, bold: true, color: cctx.scheme('bg1') || white, bdr: { bottom: { width: 38100, color: white } } },
      lastRow: { fill: { type: 'solid', color: acc }, bold: true, color: cctx.scheme('bg1') || white },
      firstCol: { fill: { type: 'solid', color: acc }, bold: true, color: cctx.scheme('bg1') || white },
      lastCol: { fill: { type: 'solid', color: acc }, bold: true, color: cctx.scheme('bg1') || white },
    };
  }
  return null;
}

function tableItem(tbl, xf, cctx, rels) {
  const tblPr = kid(tbl, 'tblPr');
  const flags = { firstRow: attr(tblPr, 'firstRow') === '1', lastRow: attr(tblPr, 'lastRow') === '1', firstCol: attr(tblPr, 'firstCol') === '1', lastCol: attr(tblPr, 'lastCol') === '1', bandRow: attr(tblPr, 'bandRow') === '1', bandCol: attr(tblPr, 'bandCol') === '1' };
  const styleId = (kid(tblPr, 'tableStyleId') || {}).textContent || null;
  const style = tableStyleParts(cctx, styleId && styleId.trim());
  const cols = desc(kid(tbl, 'tblGrid'), 'gridCol').map((g) => (+attr(g, 'w') || 0));
  const trs = kids(tbl, 'tr');
  const chain = [cctx.otherStyle, cctx.deck.defaultTextStyle].filter(Boolean);
  const rows = trs.map((tr, ri) => ({
    h: +attr(tr, 'h') || 0,
    cells: kids(tr, 'tc').map((tc, ci) => {
      const tcPr = kid(tc, 'tcPr');
      const parts = [];
      if (style) {
        if (style.wholeTbl) parts.push(style.wholeTbl);
        const dataRi = ri - (flags.firstRow ? 1 : 0);
        if (flags.bandRow && dataRi >= 0 && dataRi % 2 === 0 && style.band1H) parts.push(style.band1H);
        if (flags.bandRow && dataRi >= 0 && dataRi % 2 === 1 && style.band2H) parts.push(style.band2H);
        if (flags.bandCol && ci % 2 === 0 && style.band1V) parts.push(style.band1V);
        if (flags.firstCol && ci === 0 && style.firstCol) parts.push(style.firstCol);
        if (flags.lastCol && ci === cols.length - 1 && style.lastCol) parts.push(style.lastCol);
        if (flags.firstRow && ri === 0 && style.firstRow) parts.push(style.firstRow);
        if (flags.lastRow && ri === trs.length - 1 && style.lastRow) parts.push(style.lastRow);
      }
      let sfill;
      let scolor = null;
      let sbold = false;
      const sbdr = {};
      for (const p of parts) {
        if (p.fill !== undefined) sfill = p.fill;
        if (p.color) scolor = p.color;
        if (p.bold) sbold = true;
        if (p.bdr) {
          const map = { left: ci === 0 ? 'left' : 'insideV', right: ci === cols.length - 1 ? 'right' : 'insideV', top: ri === 0 ? 'top' : 'insideH', bottom: ri === trs.length - 1 ? 'bottom' : 'insideH' };
          for (const side of ['left', 'right', 'top', 'bottom']) {
            const v = p.bdr[side] !== undefined ? p.bdr[side] : p.bdr[map[side]];
            if (v !== undefined) sbdr[side] = v;
          }
        }
      }
      const ownFill = fillFrom(firstFillChild(tcPr), cctx, rels);
      const border = (n, side) => { const l = lineFrom(kid(tcPr, n), cctx); return l === undefined ? sbdr[side] : l; };
      const txb = kid(tc, 'txBody');
      const text = textBodyModel(txb, chain, cctx, { rels, fontColor: scolor, overrideColor: scolor, ownLst: desc1(txb, 'lstStyle'), slideNumber: cctx.slideNumber });
      if (text && sbold) for (const p of text.paras) for (const r of p.runs) r.bold = true;
      return {
        span: +attr(tc, 'gridSpan') || 1, rowSpan: +attr(tc, 'rowSpan') || 1,
        hidden: attr(tc, 'hMerge') === '1' || attr(tc, 'vMerge') === '1',
        fill: ownFill !== undefined ? ownFill : sfill || null,
        borders: { l: border('lnL', 'left'), r: border('lnR', 'right'), t: border('lnT', 'top'), b: border('lnB', 'bottom') },
        text,
        mar: { l: (+(attr(tcPr, 'marL') ?? 91440)) / EMU_PX, r: (+(attr(tcPr, 'marR') ?? 91440)) / EMU_PX, t: (+(attr(tcPr, 'marT') ?? 45720)) / EMU_PX, b: (+(attr(tcPr, 'marB') ?? 45720)) / EMU_PX },
        anchor: attr(tcPr, 'anchor') || 't',
      };
    }),
  }));
  return { kind: 'table', ...xf, cols, rows };
}

/* ---------- Background ---------- */

async function backgroundOf(cctx) {
  for (const [doc, rels] of [[cctx.slide, cctx.slideRels], [cctx.layout, cctx.layoutRels], [cctx.master, cctx.masterRels]]) {
    const bg = desc1(desc1(doc, 'cSld'), 'bg');
    if (!bg) continue;
    const bgPr = kid(bg, 'bgPr');
    if (bgPr) { const f = fillFrom(firstFillChild(bgPr), cctx, rels); if (f !== undefined) return f; }
    const ref = kid(bg, 'bgRef');
    if (ref) {
      const idx = +attr(ref, 'idx') || 0;
      const color = colorIn(ref, cctx);
      const st = idx >= 1001 ? cctx.theme.bgFillStyles[idx - 1001] : cctx.theme.fillStyles[idx - 1];
      if (st && st.localName === 'gradFill') return fillFrom(st, { ...cctx, ph: color }, rels);
      if (st && st.localName === 'blipFill') return fillFrom(st, cctx, rels);
      return color ? { type: 'solid', color } : null;
    }
  }
  return { type: 'solid', color: cctx.scheme('bg1') || { r: 255, g: 255, b: 255, a: 1 } };
}

/** Build the render model for slide i (0-based). */
export async function buildSlide(deck, i) {
  const s = deck.slides[i];
  const cctx = await slideContext(deck, s.path);
  cctx.slideNumber = i + 1;
  const items = [];
  const showMasterSlide = attr(cctx.slide.documentElement, 'showMasterSp') !== '0';
  const showMasterLayout = attr(cctx.layout && cctx.layout.documentElement, 'showMasterSp') !== '0';
  if (showMasterSlide && showMasterLayout && cctx.master) await walkTree(desc1(cctx.master, 'spTree'), { ...cctx, level: 'master' }, cctx.masterRels, items, identity, undefined);
  if (showMasterSlide && cctx.layout) await walkTree(desc1(cctx.layout, 'spTree'), { ...cctx, level: 'layout' }, cctx.layoutRels, items, identity, undefined);
  await walkTree(desc1(cctx.slide, 'spTree'), { ...cctx, level: 'slide' }, cctx.slideRels, items, identity, undefined);
  return { bg: await backgroundOf(cctx), items, index: i, hidden: s.hidden };
}

/* ------------------------------------------------------------------ */
/* Text layout (DOM)                                                   */
/* ------------------------------------------------------------------ */

const SERIF = /times|georgia|cambria|garamond|palatino|book antiqua|baskerville|serif|minion|constantia/i;
const MONO = /courier|consolas|mono|menlo|lucida console/i;
export function cssFamily(face) {
  const generic = MONO.test(face || '') ? 'monospace' : SERIF.test(face || '') && !/sans/i.test(face) ? 'serif' : 'sans-serif';
  const alias = { Calibri: 'Calibri, Carlito', 'Calibri Light': '"Calibri Light", Calibri, Carlito', Cambria: 'Cambria, Caladea', Arial: 'Arial, Helvetica, "Liberation Sans"', 'Times New Roman': '"Times New Roman", Times, "Liberation Serif"' };
  return `${alias[face] || (face ? `"${face.replace(/"/g, '')}"` : '')}${face ? ', ' : ''}${generic}`;
}

function autoNum(type, n) {
  const roman = (num) => { const m = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]; let s = ''; for (const [v, r] of m) while (num >= v) { s += r; num -= v; } return s; };
  const alpha = (num) => { let s = ''; while (num > 0) { num--; s = String.fromCharCode(97 + (num % 26)) + s; num = Math.floor(num / 26); } return s; };
  let core = String(n);
  if (/^romanLc/.test(type)) core = roman(n);
  else if (/^romanUc/.test(type)) core = roman(n).toUpperCase();
  else if (/^alphaLc/.test(type)) core = alpha(n);
  else if (/^alphaUc/.test(type)) core = alpha(n).toUpperCase();
  if (/ParenBoth$/.test(type)) return `(${core})`;
  if (/ParenR$/.test(type)) return `${core})`;
  if (/Plain$/.test(type)) return core;
  return `${core}.`;
}

function runSpan(r) {
  const s = document.createElement('span');
  const st = s.style;
  st.fontFamily = cssFamily(r.face);
  st.fontSize = `${r.baseline ? r.size * 0.7 : r.size}pt`;
  if (r.bold) st.fontWeight = 'bold';
  if (r.italic) st.fontStyle = 'italic';
  st.color = css(r.color);
  const deco = [r.underline && 'underline', r.strike && 'line-through'].filter(Boolean).join(' ');
  if (deco) st.textDecoration = deco;
  if (r.caps) st.textTransform = 'uppercase';
  if (r.smallCaps) st.fontVariant = 'small-caps';
  if (r.spacing) st.letterSpacing = `${r.spacing}pt`;
  if (r.baseline) { st.position = 'relative'; st.top = `${-r.baseline * r.size / 100 * 1.333}px`; }
  if (r.href) s.dataset.href = r.href;
  return s;
}

/** Build paragraph elements for a text body into `box`. */
function fillText(box, text) {
  const counters = [];
  let prevLvl = -1;
  for (const p of text.paras) {
    const el = document.createElement('p');
    const firstRun = p.runs.find((r) => !r.br && r.text) || p.end;
    const baseSize = firstRun ? firstRun.size : 18;
    const st = el.style;
    st.margin = '0';
    st.textAlign = { l: 'left', ctr: 'center', r: 'right', just: 'justify', dist: 'justify' }[p.align] || 'left';
    st.paddingLeft = `${Math.max(0, p.marL)}px`;
    st.textIndent = `${p.indent}px`;
    if (p.rtl) st.direction = 'rtl';
    const ls = p.lnSpc;
    st.lineHeight = ls && ls.pct ? String(1.2 * ls.pct) : ls && ls.pt ? `${ls.pt}pt` : '1.2';
    const sp = (v) => (!v ? 0 : v.pt != null ? v.pt * 1.3333 : v.pct * baseSize * 1.3333 * 1.2);
    st.marginTop = `${sp(p.spcBef)}px`;
    st.marginBottom = `${sp(p.spcAft)}px`;
    st.whiteSpace = text.wrap ? 'pre-wrap' : 'pre';
    st.overflowWrap = 'break-word';
    // Auto-numbering counters per level.
    if (p.lvl < prevLvl) counters.length = p.lvl + 1;
    if (p.bullet && p.bullet.auto) {
      if (counters[p.lvl] == null || prevLvl < p.lvl) counters[p.lvl] = p.bullet.start;
      else counters[p.lvl]++;
    } else if (p.lvl === prevLvl || prevLvl < 0) counters[p.lvl] = null;
    prevLvl = p.lvl;
    if (p.bullet) {
      const b = runSpan({ ...firstRun, size: baseSize * (p.bullet.scale || 1), underline: false, strike: false, href: null, face: p.bullet.font && !/wingdings|symbol/i.test(p.bullet.font) ? p.bullet.font : firstRun.face, color: p.bullet.color || firstRun.color });
      let ch = p.bullet.auto ? autoNum(p.bullet.auto, counters[p.lvl]) : p.bullet.char;
      if (/wingdings|symbol/i.test(p.bullet.font || '')) ch = { 'q': '❑', 'Ø': '➢', 'ü': '✓', '§': '■', 'v': '❖', 'n': '■', 'l': '●', 'o': '○', 'Ÿ': '•', 'à': '➔' }[ch] || '•';
      b.textContent = ch;
      b.style.display = 'inline-block';
      b.style.textIndent = '0';
      if (p.indent < 0) b.style.minWidth = `${-p.indent}px`;
      else b.style.marginRight = '0.4em';
      b.dataset.bullet = '1';
      el.append(b);
    }
    let any = false;
    for (const r of p.runs) {
      if (r.br) { el.append(document.createElement('br')); continue; }
      if (!r.text) continue;
      const s = runSpan(r);
      s.textContent = r.text;
      el.append(s);
      any = true;
    }
    if (!any) {
      const s = runSpan(p.end || firstRun || { size: 18, color: { r: 0, g: 0, b: 0, a: 1 } });
      s.textContent = '​';
      el.append(s);
    }
    box.append(el);
  }
}

function textBox(item, text, x, y, w, h) {
  const outer = document.createElement('div');
  let bw = w, bh = h;
  const vert = text.vert === 'vert' || text.vert === 'eaVert' ? 90 : text.vert === 'vert270' ? -90 : 0;
  if (vert) { bw = h; bh = w; }
  outer.style.cssText = `position:absolute;left:${x + (w - bw) / 2}px;top:${y + (h - bh) / 2}px;width:${bw}px;height:${bh}px;display:flex;flex-direction:column;box-sizing:border-box;` +
    `padding:${text.insets.t}px ${text.insets.r}px ${text.insets.b}px ${text.insets.l}px;justify-content:${{ t: 'flex-start', ctr: 'center', b: 'flex-end', just: 'center', dist: 'center' }[text.anchor] || 'flex-start'};`;
  const inner = document.createElement('div');
  inner.style.cssText = `width:${text.wrap ? '100%' : 'max-content'};${text.anchorCtr ? 'align-self:center;' : ''}`;
  if (!text.wrap) {
    const al = text.paras[0] && text.paras[0].align;
    inner.style.alignSelf = al === 'ctr' ? 'center' : al === 'r' ? 'flex-end' : 'flex-start';
  }
  fillText(inner, text);
  outer.append(inner);
  outer.dataset.rot = String(((item.rot || 0) + (text.rot || 0) + vert) % 360);
  outer.dataset.cx = String(x + w / 2);
  outer.dataset.cy = String(y + h / 2);
  return outer;
}

/** Lay out text for every item. Returns { host, texts:[], cells: Map(item → [{rect, cell}]) } */
function layoutText(model, slideWpx, slideHpx) {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = `position:fixed;left:-200000px;top:0;width:${slideWpx}px;height:${slideHpx}px;overflow:visible;pointer-events:none;contain:layout style;text-rendering:geometricPrecision;-webkit-font-smoothing:antialiased;`;
  document.body.append(host);
  const tables = [];
  model.items.forEach((it, idx) => {
    const x = it.x / EMU_PX, y = it.y / EMU_PX, w = it.w / EMU_PX, h = it.h / EMU_PX;
    if (it.kind === 'shape' && it.text) {
      const box = textBox(it, it.text, x, y, w, h);
      box.dataset.item = idx;
      host.append(box);
    } else if (it.kind === 'table') {
      const t = document.createElement('table');
      t.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${it.cols.reduce((a, b) => a + b, 0) / EMU_PX}px;border-collapse:collapse;table-layout:fixed;border-spacing:0;`;
      const cg = document.createElement('colgroup');
      for (const c of it.cols) { const col = document.createElement('col'); col.style.width = `${c / EMU_PX}px`; cg.append(col); }
      t.append(cg);
      const cellRefs = [];
      for (const row of it.rows) {
        const tr = document.createElement('tr');
        tr.style.height = `${row.h / EMU_PX}px`;
        for (const cell of row.cells) {
          if (cell.hidden) continue;
          const td = document.createElement('td');
          if (cell.span > 1) td.colSpan = cell.span;
          if (cell.rowSpan > 1) td.rowSpan = cell.rowSpan;
          td.style.cssText = `padding:${cell.mar.t}px ${cell.mar.r}px ${cell.mar.b}px ${cell.mar.l}px;vertical-align:${{ t: 'top', ctr: 'middle', b: 'bottom' }[cell.anchor] || 'top'};overflow:hidden;box-sizing:border-box;border:0;`;
          if (cell.text) { const inner = document.createElement('div'); fillText(inner, { ...cell.text, wrap: true }); td.append(inner); }
          td.dataset.item = idx;
          td.dataset.rot = String(it.rot || 0);
          td.dataset.cx = String(x + w / 2);
          td.dataset.cy = String(y + h / 2);
          tr.append(td);
          cellRefs.push({ td, cell });
        }
        t.append(tr);
      }
      host.append(t);
      tables.push({ idx, cellRefs, el: t });
    }
  });
  return { host, tables };
}

const ascentCache = new Map();
function ascentRatio(family, weight, style, host) {
  const key = `${family}|${weight}|${style}`;
  if (ascentCache.has(key)) return ascentCache.get(key);
  const span = document.createElement('span');
  span.style.cssText = `font-family:${family};font-weight:${weight};font-style:${style};font-size:100px;line-height:normal;white-space:nowrap;position:absolute;`;
  span.textContent = 'Hxg';
  const mark = document.createElement('span');
  mark.style.cssText = 'display:inline-block;width:1px;height:0;vertical-align:baseline;';
  span.append(mark);
  host.append(span);
  const r = span.getBoundingClientRect();
  const m = mark.getBoundingClientRect();
  span.remove();
  const ratio = r.height ? (m.bottom - r.top) / 100 : 0.8;
  ascentCache.set(key, ratio);
  return ratio;
}

/** Read laid-out text back as line fragments (in slide px, unrotated). */
function collectText(host) {
  const origin = host.getBoundingClientRect();
  const out = [];
  const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let node;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (!parent || !node.data.replace(/[\s​]/g, '')) continue;
    const box = parent.closest('[data-item]');
    if (!box) continue;
    const cs = getComputedStyle(parent);
    const sizePx = parseFloat(cs.fontSize);
    const asc = ascentRatio(cs.fontFamily, cs.fontWeight, cs.fontStyle, host);
    const pre = /^pre/.test(cs.whiteSpace) || cs.whiteSpace === 'break-spaces';
    const data = node.data;
    const re = /\S+/g;
    let m;
    let line = null;
    const upper = cs.textTransform === 'uppercase';
    const deco = cs.textDecorationLine || cs.textDecoration || '';
    const meta = {
      family: cs.fontFamily, weight: cs.fontWeight, style: cs.fontStyle, sizePx, color: cs.color,
      underline: /underline/.test(deco), strike: /line-through/.test(deco), smallCaps: cs.fontVariant === 'small-caps', letterSpacing: parseFloat(cs.letterSpacing) || 0,
      rot: +box.dataset.rot || 0, cx: +box.dataset.cx, cy: +box.dataset.cy, href: parent.dataset.href || null,
    };
    const flush = () => {
      if (!line) return;
      let str = data.slice(line.start, line.end);
      if (!pre) str = str.replace(/\s+/g, ' ');
      if (upper) str = str.toUpperCase();
      out.push({ ...meta, x: line.left - origin.left, w: line.right - line.left, top: line.top - origin.top, bottom: line.bottom - origin.top, base: line.top - origin.top + asc * sizePx, str });
      line = null;
    };
    while ((m = re.exec(data))) {
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].length);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 || r.height > 0);
      if (!rects.length) continue;
      const pieces = rects.length === 1 ? [[m.index, m.index + m[0].length, rects[0]]] : [];
      if (rects.length > 1) {
        for (let i = 0; i < m[0].length; i++) {
          range.setStart(node, m.index + i);
          range.setEnd(node, m.index + i + 1);
          const cr = range.getClientRects()[0];
          if (cr) pieces.push([m.index + i, m.index + i + 1, cr]);
        }
      }
      for (const [s, e, r] of pieces) {
        if (line && Math.abs(r.top - line.top) < sizePx * 0.5) { line.end = e; line.right = Math.max(line.right, r.right); line.bottom = Math.max(line.bottom, r.bottom); }
        else { flush(); line = { start: s, end: e, left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }
      }
    }
    flush();
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Painting                                                            */
/* ------------------------------------------------------------------ */

function geomPath(ctx, geom, w, h, adj) {
  const ss = Math.min(w, h);
  const A = (name, def) => (adj[name] != null ? adj[name] : def) / 100000;
  ctx.beginPath();
  const poly = (pts) => { ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); };
  switch (geom) {
    case 'ellipse': case 'flowChartConnector': case 'donut': case 'cloud': case 'cloudCallout': case 'wedgeEllipseCallout':
      ctx.ellipse(w / 2, h / 2, Math.max(0, w / 2), Math.max(0, h / 2), 0, 0, Math.PI * 2); break;
    case 'roundRect': case 'flowChartAlternateProcess': case 'wedgeRoundRectCallout': {
      const r = Math.min(ss * A('adj', 16667), w / 2, h / 2);
      ctx.roundRect ? ctx.roundRect(0, 0, w, h, r) : ctx.rect(0, 0, w, h); break;
    }
    case 'flowChartTerminator': ctx.roundRect ? ctx.roundRect(0, 0, w, h, Math.min(h / 2, w / 2)) : ctx.rect(0, 0, w, h); break;
    case 'round2SameRect': { const r = Math.min(ss * A('adj1', 16667), w / 2, h / 2); ctx.roundRect ? ctx.roundRect(0, 0, w, h, [r, r, 0, 0]) : ctx.rect(0, 0, w, h); break; }
    case 'round1Rect': { const r = Math.min(ss * A('adj', 16667), w / 2, h / 2); ctx.roundRect ? ctx.roundRect(0, 0, w, h, [0, r, 0, 0]) : ctx.rect(0, 0, w, h); break; }
    case 'triangle': case 'flowChartExtract': poly([[w * A('adj', 50000), 0], [w, h], [0, h]]); break;
    case 'flowChartMerge': poly([[0, 0], [w, 0], [w / 2, h]]); break;
    case 'rtTriangle': poly([[0, 0], [w, h], [0, h]]); break;
    case 'diamond': case 'flowChartDecision': poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]); break;
    case 'parallelogram': case 'flowChartInputOutput': { const o = Math.min(w, ss * A('adj', 25000)); poly([[o, 0], [w, 0], [w - o, h], [0, h]]); break; }
    case 'trapezoid': { const o = Math.min(w / 2, ss * A('adj', 25000)); poly([[o, 0], [w - o, 0], [w, h], [0, h]]); break; }
    case 'pentagon': poly([[w / 2, 0], [w, h * 0.38], [w * 0.81, h], [w * 0.19, h], [0, h * 0.38]]); break;
    case 'hexagon': { const o = Math.min(w / 2, ss * A('adj', 25000)); poly([[o, 0], [w - o, 0], [w, h / 2], [w - o, h], [o, h], [0, h / 2]]); break; }
    case 'octagon': { const o = Math.min(w / 2, h / 2, ss * A('adj', 29289)); poly([[o, 0], [w - o, 0], [w, o], [w, h - o], [w - o, h], [o, h], [0, h - o], [0, o]]); break; }
    case 'homePlate': { const o = Math.min(w, ss * A('adj', 50000)); poly([[0, 0], [w - o, 0], [w, h / 2], [w - o, h], [0, h]]); break; }
    case 'chevron': { const o = Math.min(w, ss * A('adj', 50000)); poly([[0, 0], [w - o, 0], [w, h / 2], [w - o, h], [0, h], [o, h / 2]]); break; }
    case 'rightArrow': { const sh = h * A('adj1', 50000), hl = Math.min(w, ss * A('adj2', 50000)); const y0 = (h - sh) / 2; poly([[0, y0], [w - hl, y0], [w - hl, 0], [w, h / 2], [w - hl, h], [w - hl, y0 + sh], [0, y0 + sh]]); break; }
    case 'leftArrow': { const sh = h * A('adj1', 50000), hl = Math.min(w, ss * A('adj2', 50000)); const y0 = (h - sh) / 2; poly([[w, y0], [hl, y0], [hl, 0], [0, h / 2], [hl, h], [hl, y0 + sh], [w, y0 + sh]]); break; }
    case 'upArrow': { const sw = w * A('adj1', 50000), hl = Math.min(h, ss * A('adj2', 50000)); const x0 = (w - sw) / 2; poly([[x0, h], [x0, hl], [0, hl], [w / 2, 0], [w, hl], [x0 + sw, hl], [x0 + sw, h]]); break; }
    case 'downArrow': { const sw = w * A('adj1', 50000), hl = Math.min(h, ss * A('adj2', 50000)); const x0 = (w - sw) / 2; poly([[x0, 0], [x0, h - hl], [0, h - hl], [w / 2, h], [w, h - hl], [x0 + sw, h - hl], [x0 + sw, 0]]); break; }
    case 'leftRightArrow': { const sh = h * A('adj1', 50000), hl = Math.min(w / 2, ss * A('adj2', 50000)); const y0 = (h - sh) / 2; poly([[0, h / 2], [hl, 0], [hl, y0], [w - hl, y0], [w - hl, 0], [w, h / 2], [w - hl, h], [w - hl, y0 + sh], [hl, y0 + sh], [hl, h]]); break; }
    case 'star5': case 'star4': case 'star6': case 'star8': case 'star10': case 'star12': case 'star16': case 'star24': case 'star32': case 'irregularSeal1': case 'irregularSeal2': {
      const n = parseInt((geom.match(/\d+/) || [5])[0], 10) || 8;
      const inner = geom === 'star5' ? 0.382 : geom === 'star4' ? 0.25 : 0.6;
      const pts = [];
      for (let i = 0; i < n * 2; i++) { const ang = -Math.PI / 2 + (i * Math.PI) / n; const rr = i % 2 ? inner : 1; pts.push([w / 2 + (w / 2) * rr * Math.cos(ang), h / 2 + (h / 2) * rr * Math.sin(ang)]); }
      poly(pts); break;
    }
    case 'plus': case 'mathPlus': { const t = Math.min(w, h) * A('adj', 25000); poly([[t, 0], [w - t, 0], [w - t, t], [w, t], [w, h - t], [w - t, h - t], [w - t, h], [t, h], [t, h - t], [0, h - t], [0, t], [t, t]].map(([a, b]) => [a, b])); break; }
    case 'heart': {
      ctx.moveTo(w / 2, h * 0.25);
      ctx.bezierCurveTo(w / 2, 0, 0, 0, 0, h * 0.3);
      ctx.bezierCurveTo(0, h * 0.6, w / 2, h * 0.8, w / 2, h);
      ctx.bezierCurveTo(w / 2, h * 0.8, w, h * 0.6, w, h * 0.3);
      ctx.bezierCurveTo(w, 0, w / 2, 0, w / 2, h * 0.25);
      ctx.closePath(); break;
    }
    case 'line': case 'straightConnector1': ctx.moveTo(0, 0); ctx.lineTo(w, h); break;
    default: ctx.rect(0, 0, w, h);
  }
}

function customPath(ctx, paths, w, h) {
  ctx.beginPath();
  for (const p of paths) {
    const sx = p.w ? w / p.w : 1, sy = p.h ? h / p.h : 1;
    let cx = 0, cy = 0;
    for (const c of p.cmds) {
      if (c[0] === 'M') { cx = c[1].x * sx; cy = c[1].y * sy; ctx.moveTo(cx, cy); }
      else if (c[0] === 'L') { cx = c[1].x * sx; cy = c[1].y * sy; ctx.lineTo(cx, cy); }
      else if (c[0] === 'C') { ctx.bezierCurveTo(c[1].x * sx, c[1].y * sy, c[2].x * sx, c[2].y * sy, c[3].x * sx, c[3].y * sy); cx = c[3].x * sx; cy = c[3].y * sy; }
      else if (c[0] === 'Q') { ctx.quadraticCurveTo(c[1].x * sx, c[1].y * sy, c[2].x * sx, c[2].y * sy); cx = c[2].x * sx; cy = c[2].y * sy; }
      else if (c[0] === 'A') {
        const { wR, hR, st, sw } = c[1];
        const rx = wR * sx, ry = hR * sy;
        const a0 = (st * Math.PI) / 180, a1 = ((st + sw) * Math.PI) / 180;
        const ecx = cx - rx * Math.cos(a0), ecy = cy - ry * Math.sin(a0);
        if (rx > 0 && ry > 0) ctx.ellipse(ecx, ecy, rx, ry, 0, a0, a1, sw < 0);
        cx = ecx + rx * Math.cos(a1); cy = ecy + ry * Math.sin(a1);
      } else if (c[0] === 'Z') ctx.closePath();
    }
  }
}

function setFill(ctx, fill, w, h, images) {
  if (!fill) return false;
  if (fill.type === 'solid') { if (!fill.color || fill.color.a === 0) return false; ctx.fillStyle = css(fill.color); return true; }
  if (fill.type === 'grad') {
    let g;
    if (fill.radial) g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
    else {
      const a = (fill.angle * Math.PI) / 180;
      const dx = Math.cos(a), dy = Math.sin(a);
      const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
      g = ctx.createLinearGradient(w / 2 - dx * half, h / 2 - dy * half, w / 2 + dx * half, h / 2 + dy * half);
    }
    for (const s of fill.stops) g.addColorStop(Math.max(0, Math.min(1, s.pos)), css(s.color));
    ctx.fillStyle = g;
    return true;
  }
  if (fill.type === 'image') {
    const img = images.get(fill.path);
    if (!img) { ctx.fillStyle = '#d9d9de'; return true; }
    ctx.fillStyle = 'rgba(0,0,0,0)';
    return 'image';
  }
  return false;
}

function drawImageCropped(ctx, img, crop, x, y, w, h, alpha = 1) {
  const iw = img.naturalWidth, ih = img.naturalHeight;
  let sx = 0, sy = 0, sw = iw, sh = ih;
  let dx = x, dy = y, dw = w, dh = h;
  if (crop) {
    // Negative crop values add padding around the picture.
    const l = crop.l, t = crop.t, r = crop.r, b = crop.b;
    const fw = 1 - l - r, fh = 1 - t - b;
    if (fw > 0 && fh > 0) {
      const sl = Math.max(0, l), st = Math.max(0, t), sr = Math.max(0, r), sb = Math.max(0, b);
      sx = sl * iw; sy = st * ih; sw = (1 - sl - sr) * iw; sh = (1 - st - sb) * ih;
      dx = x + (sl - l) / fw * w; dy = y + (st - t) / fh * h;
      dw = w * (1 - sl - sr) / fw; dh = h * (1 - st - sb) / fh;
    }
  }
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * alpha;
  if (sw > 0 && sh > 0 && dw > 0 && dh > 0) ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  ctx.globalAlpha = prev;
}

function strokeLine(ctx, line, scale) {
  if (!line || !line.color || line.color.a === 0) return false;
  ctx.strokeStyle = css(line.color);
  ctx.lineWidth = Math.max(0.75, (line.width / EMU_PX) * scale);
  const lw = ctx.lineWidth;
  const D = { dash: [4, 3], sysDash: [3, 1], dot: [1, 1], sysDot: [1, 1], lgDash: [8, 3], dashDot: [4, 3, 1, 3], lgDashDot: [8, 3, 1, 3], lgDashDotDot: [8, 3, 1, 3, 1, 3], sysDashDot: [3, 1, 1, 1], sysDashDotDot: [3, 1, 1, 1, 1, 1] }[line.dash];
  ctx.setLineDash(D ? D.map((v) => v * lw) : []);
  ctx.lineCap = line.cap === 'rnd' ? 'round' : line.cap === 'sq' ? 'square' : 'butt';
  ctx.lineJoin = 'round';
  return true;
}

function arrowHead(ctx, from, to, end, lw) {
  const size = { sm: 2, med: 3, lg: 5 };
  const len = lw * (size[end.len] || 3);
  const wid = lw * (size[end.w] || 3);
  const a = Math.atan2(to.y - from.y, to.x - from.x);
  ctx.save();
  ctx.setLineDash([]);
  ctx.fillStyle = ctx.strokeStyle;
  ctx.translate(to.x, to.y);
  ctx.rotate(a);
  ctx.beginPath();
  if (end.type === 'oval') ctx.ellipse(0, 0, len / 2, wid / 2, 0, 0, Math.PI * 2);
  else if (end.type === 'diamond') { ctx.moveTo(len / 2, 0); ctx.lineTo(0, wid / 2); ctx.lineTo(-len / 2, 0); ctx.lineTo(0, -wid / 2); ctx.closePath(); }
  else if (end.type === 'arrow') { ctx.moveTo(-len, -wid / 2); ctx.lineTo(0, 0); ctx.lineTo(-len, wid / 2); ctx.lineWidth = lw; ctx.stroke(); ctx.restore(); return; }
  else { ctx.moveTo(0, 0); ctx.lineTo(-len, -wid / 2); ctx.lineTo(end.type === 'stealth' ? -len * 0.6 : -len, 0); ctx.lineTo(-len, wid / 2); ctx.closePath(); }
  ctx.fill();
  ctx.restore();
}

function withItemTransform(ctx, it, scale, fn) {
  const x = (it.x / EMU_PX) * scale, y = (it.y / EMU_PX) * scale, w = (it.w / EMU_PX) * scale, h = (it.h / EMU_PX) * scale;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  if (it.rot) ctx.rotate((it.rot * Math.PI) / 180);
  ctx.scale(it.flipH ? -1 : 1, it.flipV ? -1 : 1);
  ctx.translate(-w / 2, -h / 2);
  fn(w, h);
  ctx.restore();
}

async function paintBackground(ctx, bg, W, H, images) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  if (!bg) return;
  if (bg.type === 'image') {
    const img = images.get(bg.path);
    if (img) {
      if (bg.tile) { const pat = ctx.createPattern(img, 'repeat'); ctx.fillStyle = pat; ctx.fillRect(0, 0, W, H); }
      else drawImageCropped(ctx, img, bg.crop, 0, 0, W, H, bg.alpha);
    }
    return;
  }
  if (setFill(ctx, bg, W, H, images)) ctx.fillRect(0, 0, W, H);
}

function paintItems(ctx, model, scale, images, layout) {
  for (let idx = 0; idx < model.items.length; idx++) {
    const it = model.items[idx];
    if (it.kind === 'shape') {
      withItemTransform(ctx, it, scale, (w, h) => {
        if (it.geom === 'custom' && it.paths) customPath(ctx, it.paths, w, h); else geomPath(ctx, it.geom, w, h, it.adj);
        const isLine = it.geom === 'line' || (it.geom === 'custom' && it.paths && it.paths.every((p) => !p.fill));
        if (!isLine) {
          const f = setFill(ctx, it.fill, w, h, images);
          if (f === 'image') {
            ctx.save(); ctx.clip();
            const img = images.get(it.fill.path);
            if (img) drawImageCropped(ctx, img, it.fill.crop, 0, 0, w, h, it.fill.alpha);
            ctx.restore();
          } else if (f) ctx.fill();
        }
        if (strokeLine(ctx, it.line, scale)) {
          ctx.stroke();
          if (it.geom === 'line') {
            const lw = ctx.lineWidth;
            if (it.line.tail) arrowHead(ctx, { x: 0, y: 0 }, { x: w, y: h }, it.line.tail, lw);
            if (it.line.head) arrowHead(ctx, { x: w, y: h }, { x: 0, y: 0 }, it.line.head, lw);
          }
        }
      });
    } else if (it.kind === 'pic') {
      const img = images.get(it.path);
      withItemTransform(ctx, it, scale, (w, h) => {
        ctx.save();
        if (it.geom && it.geom !== 'rect') { geomPath(ctx, it.geom, w, h, it.adj || {}); ctx.clip(); }
        if (img) drawImageCropped(ctx, img, it.crop, 0, 0, w, h, it.alpha);
        else { ctx.fillStyle = '#e4e4ea'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#b0b0bc'; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, w - 1, h - 1); }
        ctx.restore();
        if (strokeLine(ctx, it.line, scale)) { geomPath(ctx, it.geom || 'rect', w, h, {}); ctx.stroke(); }
      });
    } else if (it.kind === 'table') {
      const t = layout.tables.find((tt) => tt.idx === idx);
      if (!t) continue;
      const origin = layout.host.getBoundingClientRect();
      ctx.save();
      const x0 = it.x / EMU_PX, y0 = it.y / EMU_PX;
      if (it.rot) { const cx = (x0 + it.w / EMU_PX / 2) * scale, cy = (y0 + it.h / EMU_PX / 2) * scale; ctx.translate(cx, cy); ctx.rotate((it.rot * Math.PI) / 180); ctx.translate(-cx, -cy); }
      const rects = t.cellRefs.map(({ td, cell }) => { const r = td.getBoundingClientRect(); return { x: (r.left - origin.left) * scale, y: (r.top - origin.top) * scale, w: r.width * scale, h: r.height * scale, cell }; });
      for (const r of rects) if (setFill(ctx, r.cell.fill, r.w, r.h, images)) { ctx.save(); ctx.translate(r.x, r.y); ctx.fillRect(0, 0, r.w, r.h); ctx.restore(); }
      for (const r of rects) {
        const b = r.cell.borders;
        const seg = (ln, x1, y1, x2, y2) => { if (strokeLine(ctx, ln, scale)) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); } };
        seg(b.t, r.x, r.y, r.x + r.w, r.y);
        seg(b.b, r.x, r.y + r.h, r.x + r.w, r.y + r.h);
        seg(b.l, r.x, r.y, r.x, r.y + r.h);
        seg(b.r, r.x + r.w, r.y, r.x + r.w, r.y + r.h);
      }
      ctx.restore();
    } else if (it.kind === 'unsupported') {
      withItemTransform(ctx, it, scale, (w, h) => {
        ctx.fillStyle = 'rgba(240,240,245,0.9)';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#a0a0b0'; ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5; ctx.strokeRect(1, 1, w - 2, h - 2); ctx.setLineDash([]);
        ctx.fillStyle = '#707080';
        ctx.font = `${Math.max(10, Math.min(w, h) * 0.08)}px sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(`${it.label} (not supported)`, w / 2, h / 2);
        ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
      });
    }
  }
}

function textTransform(ctx, t, scale) {
  if (!t.rot) return false;
  ctx.save();
  ctx.translate(t.cx * scale, t.cy * scale);
  ctx.rotate((t.rot * Math.PI) / 180);
  ctx.translate(-t.cx * scale, -t.cy * scale);
  return true;
}

function paintText(ctx, texts, scale) {
  for (const t of texts) {
    const rot = textTransform(ctx, t, scale);
    ctx.font = `${t.style === 'italic' ? 'italic ' : ''}${t.smallCaps ? 'small-caps ' : ''}${t.weight} ${t.sizePx * scale}px ${t.family}`;
    ctx.fillStyle = t.color;
    ctx.textBaseline = 'alphabetic';
    if (t.letterSpacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${t.letterSpacing * scale}px`;
    const natural = ctx.measureText(t.str).width;
    const target = t.w * scale;
    const x = t.x * scale, y = t.base * scale;
    if (natural > 0 && Math.abs(natural - target) / target > 0.02 && natural / target < 1.3 && natural / target > 0.7) {
      ctx.save(); ctx.translate(x, y); ctx.scale(target / natural, 1); ctx.fillText(t.str, 0, 0); ctx.restore();
    } else ctx.fillText(t.str, x, y);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    if (t.underline || t.strike) {
      ctx.fillStyle = t.color;
      const th = Math.max(1, t.sizePx * scale * 0.06);
      if (t.underline) ctx.fillRect(x, y + t.sizePx * scale * 0.12, target, th);
      if (t.strike) ctx.fillRect(x, y - t.sizePx * scale * 0.3, target, th);
    }
    if (rot) ctx.restore();
  }
}

async function preloadImages(deck, model) {
  const paths = new Set();
  const add = (f) => { if (f && f.type === 'image' && f.path) paths.add(f.path); };
  add(model.bg);
  for (const it of model.items) {
    if (it.kind === 'pic' && it.path) paths.add(it.path);
    if (it.kind === 'shape') add(it.fill);
    if (it.kind === 'table') for (const r of it.rows) for (const c of r.cells) add(c.fill);
  }
  const map = new Map();
  await Promise.all([...paths].map(async (p) => map.set(p, await getImage(deck, p))));
  return map;
}

/**
 * Render a slide. opts.text: 'canvas' (paint text into the image) | 'none' (return texts separately).
 * Returns { canvas, texts (slide px coords), scale, widthPx, heightPx }.
 */
export async function renderSlide(deck, i, { widthPx = 1600, text = 'canvas' } = {}) {
  const model = await buildSlide(deck, i);
  const slideWpx = deck.width / EMU_PX, slideHpx = deck.height / EMU_PX;
  const scale = widthPx / slideWpx;
  const images = await preloadImages(deck, model);
  const layout = layoutText(model, slideWpx, slideHpx);
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(slideWpx * scale);
    canvas.height = Math.round(slideHpx * scale);
    const ctx = canvas.getContext('2d');
    await paintBackground(ctx, model.bg, canvas.width, canvas.height, images);
    paintItems(ctx, model, scale, images, layout);
    const texts = collectText(layout.host);
    let rest = texts;
    if (text === 'canvas') { paintText(ctx, texts, scale); rest = []; }
    else if (text === 'mixed') {
      // Paint text the standard PDF fonts can't encode, so it still looks right; return the rest.
      const raster = [];
      rest = [];
      for (const t of texts) {
        const st = { unsupported: 0, samples: new Set() };
        winAnsi(t.str, st);
        (st.unsupported ? raster : rest).push(t);
      }
      paintText(ctx, raster, scale);
    }
    return { canvas, texts: rest, scale, widthPx: slideWpx, heightPx: slideHpx, model };
  } finally {
    layout.host.remove();
  }
}

/* ------------------------------------------------------------------ */
/* PDF                                                                 */
/* ------------------------------------------------------------------ */

function pdfFont(t) {
  const fam = t.family.toLowerCase();
  let name = 'helvetica';
  const first = fam.split(',')[0];
  if (MONO.test(first) || /monospace/.test(first)) name = 'courier';
  else if ((SERIF.test(first) && !/sans/.test(first)) || /^\s*serif\s*$/.test(first)) name = 'times';
  const bold = parseInt(t.weight, 10) >= 600 || t.weight === 'bold';
  const italic = t.style === 'italic' || t.style === 'oblique';
  return { name, style: bold && italic ? 'bolditalic' : bold ? 'bold' : italic ? 'italic' : 'normal' };
}
function parseCssColor(c) {
  const m = /rgba?\(([^)]+)\)/.exec(c || '');
  if (!m) return [0, 0, 0];
  const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
  return [p[0], p[1], p[2]];
}

/**
 * Convert the deck to PDF. mode: 'text' (image background + selectable text) | 'image' (everything as image).
 * Returns { blob, pages, warnings }
 */
export async function deckToPdf(deck, { mode = 'text', quality = 'high', skipHidden = true, onProgress } = {}) {
  const { jsPDF } = await import('jspdf');
  const wPt = deck.width / EMU_PT, hPt = deck.height / EMU_PT;
  const widthPx = quality === 'max' ? 2560 : quality === 'high' ? 1920 : 1280;
  const pdf = new jsPDF({ unit: 'pt', format: [wPt, hPt], orientation: wPt > hPt ? 'landscape' : 'portrait', compress: true });
  pdf.setProperties({ title: deck.file.name.replace(/\.[^.]+$/, ''), creator: 'OneForAll' });
  const list = deck.slides.map((s, i) => ({ s, i })).filter(({ s }) => !(skipHidden && s.hidden));
  if (!list.length) throw new Error('All slides are hidden. Turn off "Skip hidden slides" to include them.');
  let page = 0;
  for (const { i } of list) {
    const r = await renderSlide(deck, i, { widthPx, text: mode === 'image' ? 'canvas' : 'mixed' });
    if (page++ > 0) pdf.addPage([wPt, hPt], wPt > hPt ? 'landscape' : 'portrait');
    const k = wPt / r.widthPx; // slide px → pt (0.75)
    pdf.addImage(r.canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, wPt, hPt, undefined, 'FAST');
    for (const t of r.texts) {
      const str = winAnsi(t.str);
      if (!str.trim()) continue;
      const f = pdfFont(t);
      pdf.setFont(f.name, f.style);
      pdf.setFontSize(t.sizePx * k);
      pdf.setTextColor(...parseCssColor(t.color));
      const natural = pdf.getTextWidth(str);
      const target = t.w * k;
      let x = t.x * k, y = t.base * k;
      const opts = { baseline: 'alphabetic' };
      if (t.rot) {
        const a = (t.rot * Math.PI) / 180;
        const cx = t.cx * k, cy = t.cy * k;
        const dx = x - cx, dy = y - cy;
        x = cx + dx * Math.cos(a) - dy * Math.sin(a);
        y = cy + dx * Math.sin(a) + dy * Math.cos(a);
        opts.angle = -t.rot;
      } else {
        const hs = natural > 0 && target > 0 ? target / natural : 1;
        if (hs > 0.7 && hs < 1.3 && Math.abs(hs - 1) > 0.005) opts.horizontalScale = hs;
      }
      pdf.text(str, x, y, opts);
      if (!t.rot && (t.underline || t.strike)) {
        pdf.setDrawColor(...parseCssColor(t.color));
        pdf.setLineWidth(Math.max(0.4, t.sizePx * k * 0.06));
        if (t.underline) pdf.line(x, y + t.sizePx * k * 0.12, x + target, y + t.sizePx * k * 0.12);
        if (t.strike) pdf.line(x, y - t.sizePx * k * 0.3, x + target, y - t.sizePx * k * 0.3);
      }
      if (t.href && !t.rot) pdf.link(t.x * k, t.top * k, target, (t.bottom - t.top) * k, { url: t.href });
    }
    onProgress && onProgress(page / list.length);
    await new Promise((res) => setTimeout(res, 0));
  }
  return { blob: new Blob([pdf.output('arraybuffer')], { type: 'application/pdf' }), pages: page, warnings: [...deck.warnings] };
}
