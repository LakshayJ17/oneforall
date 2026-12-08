// Color math: parsing and conversion between sRGB, HSL, HSV, HWB, CMYK, OKLab/OKLCH; WCAG contrast; palettes.

const NAMED_SRC = 'aliceblue:f0f8ff antiquewhite:faebd7 aqua:00ffff aquamarine:7fffd4 azure:f0ffff beige:f5f5dc bisque:ffe4c4 black:000000 blanchedalmond:ffebcd blue:0000ff blueviolet:8a2be2 brown:a52a2a burlywood:deb887 cadetblue:5f9ea0 chartreuse:7fff00 chocolate:d2691e coral:ff7f50 cornflowerblue:6495ed cornsilk:fff8dc crimson:dc143c cyan:00ffff darkblue:00008b darkcyan:008b8b darkgoldenrod:b8860b darkgray:a9a9a9 darkgreen:006400 darkgrey:a9a9a9 darkkhaki:bdb76b darkmagenta:8b008b darkolivegreen:556b2f darkorange:ff8c00 darkorchid:9932cc darkred:8b0000 darksalmon:e9967a darkseagreen:8fbc8f darkslateblue:483d8b darkslategray:2f4f4f darkslategrey:2f4f4f darkturquoise:00ced1 darkviolet:9400d3 deeppink:ff1493 deepskyblue:00bfff dimgray:696969 dimgrey:696969 dodgerblue:1e90ff firebrick:b22222 floralwhite:fffaf0 forestgreen:228b22 fuchsia:ff00ff gainsboro:dcdcdc ghostwhite:f8f8ff gold:ffd700 goldenrod:daa520 gray:808080 green:008000 greenyellow:adff2f grey:808080 honeydew:f0fff0 hotpink:ff69b4 indianred:cd5c5c indigo:4b0082 ivory:fffff0 khaki:f0e68c lavender:e6e6fa lavenderblush:fff0f5 lawngreen:7cfc00 lemonchiffon:fffacd lightblue:add8e6 lightcoral:f08080 lightcyan:e0ffff lightgoldenrodyellow:fafad2 lightgray:d3d3d3 lightgreen:90ee90 lightgrey:d3d3d3 lightpink:ffb6c1 lightsalmon:ffa07a lightseagreen:20b2aa lightskyblue:87cefa lightslategray:778899 lightslategrey:778899 lightsteelblue:b0c4de lightyellow:ffffe0 lime:00ff00 limegreen:32cd32 linen:faf0e6 magenta:ff00ff maroon:800000 mediumaquamarine:66cdaa mediumblue:0000cd mediumorchid:ba55d3 mediumpurple:9370db mediumseagreen:3cb371 mediumslateblue:7b68ee mediumspringgreen:00fa9a mediumturquoise:48d1cc mediumvioletred:c71585 midnightblue:191970 mintcream:f5fffa mistyrose:ffe4e1 moccasin:ffe4b5 navajowhite:ffdead navy:000080 oldlace:fdf5e6 olive:808000 olivedrab:6b8e23 orange:ffa500 orangered:ff4500 orchid:da70d6 palegoldenrod:eee8aa palegreen:98fb98 paleturquoise:afeeee palevioletred:db7093 papayawhip:ffefd5 peachpuff:ffdab9 peru:cd853f pink:ffc0cb plum:dda0dd powderblue:b0e0e6 purple:800080 rebeccapurple:663399 red:ff0000 rosybrown:bc8f8f royalblue:4169e1 saddlebrown:8b4513 salmon:fa8072 sandybrown:f4a460 seagreen:2e8b57 seashell:fff5ee sienna:a0522d silver:c0c0c0 skyblue:87ceeb slateblue:6a5acd slategray:708090 slategrey:708090 snow:fffafa springgreen:00ff7f steelblue:4682b4 tan:d2b48c teal:008080 thistle:d8bfd8 tomato:ff6347 turquoise:40e0d0 violet:ee82ee wheat:f5deb3 white:ffffff whitesmoke:f5f5f5 yellow:ffff00 yellowgreen:9acd32';
export const NAMED = Object.fromEntries(NAMED_SRC.split(' ').map((p) => p.split(':')));

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const round = (x, d = 0) => { const f = 10 ** d; return Math.round(x * f) / f; };

/** Parse a CSS-ish color string → {r,g,b,a} with r,g,b in 0-255 (floats) and a in 0-1. Throws on failure. */
export function parseColor(input) {
  const s = String(input).trim().toLowerCase();
  if (!s) throw new Error('Enter a color.');
  if (NAMED[s]) return parseColor(`#${NAMED[s]}`);
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  let m = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
  if (m) {
    let x = m[1];
    if (x.length <= 4) x = [...x].map((c) => c + c).join('');
    return { r: parseInt(x.slice(0, 2), 16), g: parseInt(x.slice(2, 4), 16), b: parseInt(x.slice(4, 6), 16), a: x.length === 8 ? parseInt(x.slice(6, 8), 16) / 255 : 1 };
  }
  m = /^([a-z-]+)\(\s*([^)]*)\)$/.exec(s);
  if (m) {
    const fn = m[1];
    const raw = m[2].replace(/\s*\/\s*/, ' / ').split(/[\s,]+/).filter(Boolean);
    const slash = raw.indexOf('/');
    let args = slash >= 0 ? raw.slice(0, slash) : raw;
    let alphaS = slash >= 0 ? raw[slash + 1] : (['rgba', 'hsla'].includes(fn) || (fn === 'rgb' || fn === 'hsl')) && args.length === 4 ? args[3] : undefined;
    if (alphaS !== undefined && slash < 0) args = args.slice(0, 3);
    const num = (v, pctScale = 1) => (v.endsWith('%') ? parseFloat(v) / 100 * pctScale : parseFloat(v));
    const hue = (v) => { const x = parseFloat(v); if (v.endsWith('turn')) return x * 360; if (v.endsWith('rad')) return x * 180 / Math.PI; if (v.endsWith('grad')) return x * 0.9; return x; };
    const a = alphaS === undefined ? 1 : clamp(num(alphaS, 1));
    let rgb;
    if (fn === 'rgb' || fn === 'rgba') rgb = { r: num(args[0], 255), g: num(args[1], 255), b: num(args[2], 255) };
    else if (fn === 'hsl' || fn === 'hsla') rgb = hslToRgb(hue(args[0]), num(args[1], 100), num(args[2], 100));
    else if (fn === 'hsv' || fn === 'hsb') rgb = hsvToRgb(hue(args[0]), num(args[1], 100), num(args[2], 100));
    else if (fn === 'hwb') rgb = hwbToRgb(hue(args[0]), num(args[1], 100), num(args[2], 100));
    else if (fn === 'cmyk' || fn === 'device-cmyk') rgb = cmykToRgb(...args.slice(0, 4).map((v) => clamp(num(v, 1)))); // 0-1 numbers or percentages
    else if (fn === 'oklch') rgb = oklchToRgb(num(args[0], 1), num(args[1], 0.4), hue(args[2]));
    else if (fn === 'oklab') rgb = oklabToRgb(num(args[0], 1), num(args[1], 0.4), num(args[2], 0.4));
    else throw new Error(`Unsupported color function "${fn}()".`);
    if ([rgb.r, rgb.g, rgb.b].some((v) => !Number.isFinite(v))) throw new Error('Could not read the color values.');
    return { r: clamp(rgb.r, 0, 255), g: clamp(rgb.g, 0, 255), b: clamp(rgb.b, 0, 255), a };
  }
  throw new Error('Unrecognized color. Try #ff8800, rgb(255 136 0), hsl(32 100% 50%), oklch(0.75 0.18 55) or a CSS name.');
}

// HSL with s,l in 0-100
export function hslToRgb(h, s, l) {
  s = clamp(s / 100); l = clamp(l / 100); h = ((h % 360) + 360) % 360;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return { r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 };
}
export function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b); const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0; let s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return { h, s: s * 100, l: l * 100 };
}
export function hsvToRgb(h, s, v) {
  s = clamp(s / 100); v = clamp(v / 100); h = ((h % 360) + 360) % 360;
  const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return { r: f(5) * 255, g: f(3) * 255, b: f(1) * 255 };
}
export function rgbToHsv({ r, g, b }) {
  const { h } = rgbToHsl({ r, g, b });
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b); const min = Math.min(r, g, b);
  return { h, s: max ? (max - min) / max * 100 : 0, v: max * 100 };
}
export function hwbToRgb(h, w, bl) {
  w /= 100; bl /= 100;
  if (w + bl >= 1) { const g = w / (w + bl) * 255; return { r: g, g, b: g }; }
  const { r, g, b } = hslToRgb(h, 100, 50);
  const f = (c) => (c / 255 * (1 - w - bl) + w) * 255;
  return { r: f(r), g: f(g), b: f(b) };
}
export function rgbToHwb(c) {
  const { h } = rgbToHsl(c);
  return { h, w: Math.min(c.r, c.g, c.b) / 255 * 100, b: (1 - Math.max(c.r, c.g, c.b) / 255) * 100 };
}
export function cmykToRgb(c, m, y, k) {
  return { r: 255 * (1 - c) * (1 - k), g: 255 * (1 - m) * (1 - k), b: 255 * (1 - y) * (1 - k) };
}
export function rgbToCmyk({ r, g, b }) {
  const r1 = r / 255; const g1 = g / 255; const b1 = b / 255;
  const k = 1 - Math.max(r1, g1, b1);
  if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
  return { c: (1 - r1 - k) / (1 - k) * 100, m: (1 - g1 - k) / (1 - k) * 100, y: (1 - b1 - k) / (1 - k) * 100, k: k * 100 };
}

const toLin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const fromLin = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
export function rgbToOklab({ r, g, b }) {
  const R = toLin(r); const G = toLin(g); const B = toLin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return { L: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, a: 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s };
}
export function oklabToRgb(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return {
    r: clamp(fromLin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), 0, 255),
    g: clamp(fromLin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), 0, 255),
    b: clamp(fromLin(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s), 0, 255),
  };
}
export function rgbToOklch(c) {
  const { L, a, b } = rgbToOklab(c);
  let h = Math.atan2(b, a) * 180 / Math.PI;
  if (h < 0) h += 360;
  const C = Math.hypot(a, b);
  return { L, C, h: C < 1e-4 ? 0 : h };
}
export function oklchToRgb(L, C, h) {
  const r = h * Math.PI / 180;
  return oklabToRgb(L, C * Math.cos(r), C * Math.sin(r));
}

export const toHex = ({ r, g, b, a = 1 }) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}${a < 1 ? Math.round(a * 255).toString(16).padStart(2, '0') : ''}`;

export function formats(c) {
  const hsl = rgbToHsl(c); const hsv = rgbToHsv(c); const hwb = rgbToHwb(c); const cmyk = rgbToCmyk(c); const lch = rgbToOklch(c);
  const A = c.a < 1 ? ` / ${round(c.a, 3)}` : '';
  return {
    HEX: toHex(c).toUpperCase(),
    RGB: `rgb(${Math.round(c.r)} ${Math.round(c.g)} ${Math.round(c.b)}${A})`,
    'RGB (legacy)': c.a < 1 ? `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${round(c.a, 3)})` : `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`,
    HSL: `hsl(${round(hsl.h)} ${round(hsl.s)}% ${round(hsl.l)}%${A})`,
    HSV: `hsv(${round(hsv.h)}, ${round(hsv.s)}%, ${round(hsv.v)}%)`,
    HWB: `hwb(${round(hwb.h)} ${round(hwb.w)}% ${round(hwb.b)}%${A})`,
    CMYK: `cmyk(${round(cmyk.c)}%, ${round(cmyk.m)}%, ${round(cmyk.y)}%, ${round(cmyk.k)}%)`,
    OKLCH: `oklch(${round(lch.L, 4)} ${round(lch.C, 4)} ${round(lch.h, 2)}${A})`,
  };
}

export function nearestNamed(c) {
  let best = null; let bd = Infinity;
  const o = rgbToOklab(c);
  for (const [name, hex] of Object.entries(NAMED)) {
    const p = rgbToOklab(parseColor(`#${hex}`));
    const d = (p.L - o.L) ** 2 + (p.a - o.a) ** 2 + (p.b - o.b) ** 2;
    if (d < bd) { bd = d; best = name; }
  }
  return { name: best, exact: bd < 1e-10 };
}

/** WCAG 2.x relative luminance and contrast ratio. */
export function luminance({ r, g, b }) {
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}
export function contrast(c1, c2) {
  const a = luminance(c1); const b = luminance(c2);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
/** Composite a translucent fg over an opaque bg. */
export function over(fg, bg) {
  const a = fg.a ?? 1;
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
}

export function rotateHue(c, deg) {
  const { h, s, l } = rgbToHsl(c);
  return { ...hslToRgb(h + deg, s, l), a: c.a };
}
export function mix(c, d, t) {
  return { r: c.r + (d.r - c.r) * t, g: c.g + (d.g - c.g) * t, b: c.b + (d.b - c.b) * t, a: c.a };
}
export function palettes(c) {
  const white = { r: 255, g: 255, b: 255 }; const black = { r: 0, g: 0, b: 0 };
  return {
    Complementary: [c, rotateHue(c, 180)],
    'Split complementary': [c, rotateHue(c, 150), rotateHue(c, 210)],
    Triadic: [c, rotateHue(c, 120), rotateHue(c, 240)],
    Tetradic: [c, rotateHue(c, 90), rotateHue(c, 180), rotateHue(c, 270)],
    Analogous: [rotateHue(c, -30), c, rotateHue(c, 30)],
    Tints: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map((t) => mix(c, white, t)),
    Shades: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map((t) => mix(c, black, t)),
  };
}
