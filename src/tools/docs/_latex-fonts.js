// Font helpers for exports: find the font faces a document uses and inline them as data URIs.
import { readDataURL } from '../../ui.js';

const normWeight = (w) => { w = String(w || 'normal').trim().toLowerCase(); return w === 'normal' ? '400' : w === 'bold' ? '700' : w.split(/\s+/)[0]; };
const normStyle = (s) => { s = String(s || 'normal').trim().toLowerCase(); return s.startsWith('oblique') ? 'italic' : s; };
export const fontKey = (fam, w, s) => `${fam.replace(/["']/g, '').trim().toLowerCase()}|${normWeight(w)}|${normStyle(s)}`;

/**
 * Keys of the font faces a rendered document uses: faces the browser has loaded, plus every family/weight/style
 * requested by elements that contain text (font loading may still be in progress right after a render).
 */
export async function usedFontKeys(doc) {
  const keys = new Set();
  const win = doc.defaultView;
  if (doc.body && win) {
    const walker = doc.createTreeWalker(doc.body, win.NodeFilter.SHOW_TEXT);
    const seen = new Set();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || seen.has(el) || !n.data.trim()) continue;
      seen.add(el);
      const cs = win.getComputedStyle(el);
      for (const fam of cs.fontFamily.split(',')) keys.add(fontKey(fam, cs.fontWeight, cs.fontStyle));
    }
  }
  try { await doc.fonts.ready; } catch { /* ignore */ }
  doc.fonts.forEach((f) => { if (f.status === 'loaded') keys.add(fontKey(f.family, f.weight, f.style)); });
  return keys;
}

/**
 * Inline the fonts in `css` that are in `keys` as data URIs and drop the other @font-face rules,
 * so the exported file works offline without carrying every font.
 */
export async function inlineFonts(css, keys, { firstSrcOnly = false } = {}) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks = [...css.matchAll(/@font-face\s*\{[^}]*\}/g)];
  const cache = new Map();
  let out = '', last = 0;
  for (const m of blocks) {
    const b = m[0];
    const fam = /font-family\s*:\s*([^;}]+)/.exec(b)?.[1] || '';
    const w = /font-weight\s*:\s*([^;}]+)/.exec(b)?.[1];
    const s = /font-style\s*:\s*([^;}]+)/.exec(b)?.[1];
    let rep = '';
    if (keys.has(fontKey(fam, w, s))) {
      rep = firstSrcOnly ? b.replace(/src\s*:\s*([^;}]+)/, (_, v) => `src:${v.split(/,(?=\s*url\()/)[0]}`) : b;
      for (const u of rep.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)) {
        const url = u[2];
        if (url.startsWith('data:')) continue;
        if (!cache.has(url)) {
          const r = await fetch(new URL(url, location.href));
          if (!r.ok) throw new Error(`Could not read the bundled font ${url.split('/').pop()}.`);
          cache.set(url, await readDataURL(await r.blob()));
        }
        rep = rep.split(u[0]).join(`url("${cache.get(url)}")`);
      }
    }
    out += css.slice(last, m.index) + rep;
    last = m.index + b.length;
  }
  return out + css.slice(last);
}

