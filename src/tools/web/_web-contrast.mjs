// Contrast maths: WCAG 2.x ratio, APCA (draft) Lc, passing-colour search, colour-vision simulation. Pure, Node-testable.

const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const unlin = (v) => { const c = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; return Math.round(Math.min(1, Math.max(0, c)) * 255); };

export function parseHex(s) {
  let h = String(s).trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}
export const toHex = ({ r, g, b }) => `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;

export const luminance = ({ r, g, b }) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function ratio(a, b) {
  const la = luminance(a); const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** WCAG 2.2 thresholds. */
export function wcag(r) {
  return { aaNormal: r >= 4.5, aaLarge: r >= 3, aaaNormal: r >= 7, aaaLarge: r >= 4.5, ui: r >= 3 };
}

/** APCA-W3 0.0.98G-4g (draft WCAG 3 method). Returns signed Lc: positive = dark text on light. */
export function apca(text, bg) {
  const Y = ({ r, g, b }) => 0.2126729 * (r / 255) ** 2.4 + 0.7151522 * (g / 255) ** 2.4 + 0.072175 * (b / 255) ** 2.4;
  const clampY = (y) => (y > 0.022 ? y : y + (0.022 - y) ** 1.414);
  const yt = clampY(Y(text)); const yb = clampY(Y(bg));
  if (Math.abs(yb - yt) < 0.0005) return 0;
  let out;
  if (yb > yt) { const s = (yb ** 0.56 - yt ** 0.57) * 1.14; out = s < 0.1 ? 0 : s - 0.027; }
  else { const s = (yb ** 0.65 - yt ** 0.62) * 1.14; out = s > -0.1 ? 0 : s + 0.027; }
  return out * 100;
}

// --- HSL helpers (for nudging a colour while keeping its hue)
export function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const l = (max + min) / 2; const d = max - min;
  let h = 0; let s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return { h, s, l };
}
export function hslToRgb({ h, s, l }) {
  const c = (1 - Math.abs(2 * l - 1)) * s; const x = c * (1 - Math.abs(((h / 60) % 2) - 1)); const m = l - c / 2;
  let r = 0; let g = 0; let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
}

/**
 * Closest colour to `color` (same hue & saturation, lightness changed as little as possible) that reaches `target`
 * contrast against `other`. Tries both darker and lighter; returns the nearer one, or null if impossible.
 */
export function suggest(color, other, target) {
  if (ratio(color, other) >= target) return color;
  const hsl = rgbToHsl(color);
  const find = (dir) => {
    // scan lightness in the given direction at 0.1 % steps; first hit is the closest
    for (let i = 1; i <= 1000; i++) {
      const l = hsl.l + dir * i / 1000;
      if (l < 0 || l > 1) break;
      const c = hslToRgb({ ...hsl, l });
      if (ratio(c, other) >= target) return { c, d: i };
    }
    return null;
  };
  const a = find(-1); const b = find(1);
  if (!a && !b) return null;
  if (a && b) return a.d <= b.d ? a.c : b.c;
  return (a || b).c;
}

// --- Colour-vision deficiency simulation (Viénot/Brettel-style matrices on linear RGB; Machado 2009 severity 1.0)
const CVD = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
};
export const CVD_TYPES = [['protanopia', 'Protanopia (no red cones)'], ['deuteranopia', 'Deuteranopia (no green cones)'], ['tritanopia', 'Tritanopia (no blue cones)'], ['achromatopsia', 'Achromatopsia (no colour)']];
export function simulate(c, type) {
  const R = lin(c.r); const G = lin(c.g); const B = lin(c.b);
  if (type === 'achromatopsia') { const y = unlin(0.2126 * R + 0.7152 * G + 0.0722 * B); return { r: y, g: y, b: y }; }
  const m = CVD[type];
  if (!m) return c;
  return { r: unlin(m[0][0] * R + m[0][1] * G + m[0][2] * B), g: unlin(m[1][0] * R + m[1][1] * G + m[1][2] * B), b: unlin(m[2][0] * R + m[2][1] * G + m[2][2] * B) };
}
