// Reference data: device viewports (CSS px + device pixel ratio) and framework breakpoints. Plus unit and clamp() maths.

// [name, kind, width, height, dpr, year]  - portrait for phones/tablets, landscape for laptops/desktops.
export const DEVICES = [
  ['iPhone 16 Pro Max', 'phone', 440, 956, 3, 2024], ['iPhone 16 Pro', 'phone', 402, 874, 3, 2024], ['iPhone 16 Plus / 15 Plus / 15 Pro Max', 'phone', 430, 932, 3, 2023],
  ['iPhone 16 / 15 / 15 Pro / 14 Pro', 'phone', 393, 852, 3, 2022], ['iPhone 14 / 13 / 12', 'phone', 390, 844, 3, 2020], ['iPhone 14 Plus / 13 Pro Max', 'phone', 428, 926, 3, 2021],
  ['iPhone 13 mini / 12 mini', 'phone', 375, 812, 3, 2020], ['iPhone 11 / XR', 'phone', 414, 896, 2, 2018], ['iPhone 11 Pro / X / XS', 'phone', 375, 812, 3, 2017],
  ['iPhone SE (2nd/3rd gen) / 8', 'phone', 375, 667, 2, 2017], ['iPhone SE (1st gen) / 5s', 'phone', 320, 568, 2, 2013],
  ['Samsung Galaxy S24 Ultra / S23 Ultra', 'phone', 412, 891, 3.5, 2023], ['Samsung Galaxy S24 / S23', 'phone', 360, 780, 3, 2023], ['Samsung Galaxy S24+ / S23+', 'phone', 384, 832, 2.8125, 2023],
  ['Samsung Galaxy A54 / A55', 'phone', 412, 915, 2.625, 2023], ['Samsung Galaxy Z Fold (unfolded)', 'phone', 768, 904, 2.5, 2023], ['Samsung Galaxy Z Flip', 'phone', 412, 1004, 2.625, 2023],
  ['Google Pixel 9 Pro XL', 'phone', 448, 998, 3, 2024], ['Google Pixel 9 / 9 Pro', 'phone', 412, 923, 2.625, 2024], ['Google Pixel 8 / 7', 'phone', 412, 915, 2.625, 2022], ['Google Pixel 8a / 7a', 'phone', 412, 915, 2.625, 2023],
  ['OnePlus 12', 'phone', 412, 919, 3.5, 2024], ['Xiaomi Redmi Note 13', 'phone', 393, 873, 2.75, 2023], ['Common Android (small)', 'phone', 360, 640, 3, 2016], ['Common Android (medium)', 'phone', 360, 800, 3, 2020],
  ['iPad Pro 13"', 'tablet', 1032, 1376, 2, 2024], ['iPad Pro 12.9"', 'tablet', 1024, 1366, 2, 2018], ['iPad Pro 11"', 'tablet', 834, 1194, 2, 2018], ['iPad Air 11" / iPad (10th gen)', 'tablet', 820, 1180, 2, 2022],
  ['iPad (9th gen) 10.2"', 'tablet', 810, 1080, 2, 2021], ['iPad mini (6th gen)', 'tablet', 744, 1133, 2, 2021], ['iPad (classic 9.7")', 'tablet', 768, 1024, 2, 2012],
  ['Samsung Galaxy Tab S9', 'tablet', 800, 1280, 2, 2023], ['Samsung Galaxy Tab A8', 'tablet', 800, 1280, 1.5, 2021], ['Amazon Fire HD 10', 'tablet', 800, 1280, 1.5, 2021], ['Microsoft Surface Pro', 'tablet', 912, 1368, 2, 2019],
  ['MacBook Air 13" (M2/M3)', 'laptop', 1470, 956, 2, 2022], ['MacBook Air 15"', 'laptop', 1710, 1107, 2, 2023], ['MacBook Pro 14"', 'laptop', 1512, 982, 2, 2021], ['MacBook Pro 16"', 'laptop', 1728, 1117, 2, 2021],
  ['MacBook Air 13" (older)', 'laptop', 1440, 900, 2, 2018], ['Laptop 1366×768 (HD)', 'laptop', 1366, 768, 1, 2012], ['Laptop 1536×864 (Full HD at 125%)', 'laptop', 1536, 864, 1.25, 2018], ['Laptop 1280×720', 'laptop', 1280, 720, 1.5, 2018],
  ['Chromebook', 'laptop', 1366, 768, 1, 2016], ['Surface Laptop', 'laptop', 1504, 1003, 1.5, 2022],
  ['Desktop Full HD', 'desktop', 1920, 1080, 1, 2012], ['Desktop 1440p (QHD)', 'desktop', 2560, 1440, 1, 2016], ['Desktop 4K at 150%', 'desktop', 2560, 1440, 1.5, 2018], ['Desktop 4K at 200%', 'desktop', 1920, 1080, 2, 2018], ['iMac 24"', 'desktop', 2240, 1260, 2, 2021], ['Ultrawide 3440×1440', 'desktop', 3440, 1440, 1, 2018],
  ['Apple Watch Series 9 (45 mm)', 'watch', 198, 242, 2, 2023], ['Smart TV (1080p)', 'tv', 1920, 1080, 1, 2015],
].map(([name, kind, w, h, dpr, year]) => ({ name, kind, w, h, dpr, year }));

export const BREAKPOINTS = {
  'Tailwind CSS': [['sm', 640], ['md', 768], ['lg', 1024], ['xl', 1280], ['2xl', 1536]],
  'Bootstrap 5': [['sm', 576], ['md', 768], ['lg', 992], ['xl', 1200], ['xxl', 1400]],
  'Material UI (MUI)': [['sm', 600], ['md', 900], ['lg', 1200], ['xl', 1536]],
  'Chakra UI': [['sm', 480], ['md', 768], ['lg', 992], ['xl', 1280], ['2xl', 1536]],
  'Foundation': [['medium', 640], ['large', 1024], ['xlarge', 1200], ['xxlarge', 1440]],
  'Bulma': [['tablet', 769], ['desktop', 1024], ['widescreen', 1216], ['fullhd', 1408]],
};

const round = (x, d = 4) => { const f = 10 ** d; return Math.round((x + Number.EPSILON) * f) / f; };

/** Convert a length between px, rem, em, pt, %, vw, vh. ctx: { base (root px), parent (px for em/%), vw, vh (viewport px) } */
export function convertUnit(value, from, ctx = {}) {
  const base = ctx.base || 16; const parent = ctx.parent || base; const vw = ctx.vw || 1440; const vh = ctx.vh || 900;
  const toPx = { px: 1, rem: base, em: parent, pt: 96 / 72, '%': parent / 100, vw: vw / 100, vh: vh / 100, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4 };
  if (!(from in toPx) || !Number.isFinite(value)) return null;
  const px = value * toPx[from];
  const out = {};
  for (const [u, f] of Object.entries(toPx)) out[u] = round(px / f);
  return out;
}

/**
 * Fluid size: clamp(min, a + b vw, max) that is exactly minPx at minVw and maxPx at maxVw.
 * Returns { css, slopeVw, interceptRem, at(vw) }.
 */
export function fluidClamp(minPx, maxPx, minVw, maxVw, base = 16) {
  if (![minPx, maxPx, minVw, maxVw].every(Number.isFinite) || maxVw === minVw) return null;
  const slope = (maxPx - minPx) / (maxVw - minVw);
  const intercept = minPx - slope * minVw;
  const r = (x) => round(x, 4);
  const lo = Math.min(minPx, maxPx); const hi = Math.max(minPx, maxPx);
  const sign = intercept < 0 ? '-' : '+';
  const css = `clamp(${r(lo / base)}rem, ${r(slope * 100)}vw ${sign} ${r(Math.abs(intercept) / base)}rem, ${r(hi / base)}rem)`;
  return { css, slopeVw: r(slope * 100), interceptRem: r(intercept / base), at: (vw) => Math.min(hi, Math.max(lo, slope * vw + intercept)) };
}
