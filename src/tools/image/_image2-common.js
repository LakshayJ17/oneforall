// Shared scaffolding for the second batch of image tools (prefix .i2-).
import { h, button, dropzone, createStatus, results, errorMessage, makeCanvas } from '../../ui.js';
import { IMAGE_ACCEPT, decode } from './_image-lib.js';
import './_image2.css';

/**
 * Single-workspace tool shell: dropzone → custom editor → results.
 * cfg: { accept, multiple, label, hint, onFiles(files, api) }
 * api: { wrap, status, start(), layout(stage, sideNodes[]), show(items, opts), run(fn) }
 */
export function shell(root, cfg) {
  const status = createStatus();
  const wrap = h('div', { class: 'tool-work' });
  const resBox = h('div', { class: 'i2-res' });
  root.append(wrap);
  let cleanups = [];
  let current = []; // files being edited

  const api = {
    wrap, status,
    start,
    onCleanup(fn) { cleanups.push(fn); },
    layout(stage, side, { wide = false } = {}) {
      resBox.replaceChildren();
      status.clear();
      // File name and a way to start over with another image, available at any point (not only after a download).
      const many = current.length > 1;
      const head = current.length ? h('div', { class: 'ofa-img-headrow i2-filebar' },
        h('h3', { title: many ? '' : current[0].name }, many ? `${current.length} images` : current[0].name),
        button(many ? 'Change images' : 'Change image', start, { variant: 'ghost', iconName: 'RefreshCw' })) : null;
      wrap.replaceChildren(head || '',
        h('div', { class: 'ofa-img-layout' + (wide ? ' i2-wide' : '') },
          h('div', { class: 'panel i2-stagepanel' }, stage),
          h('div', { class: 'ofa-img-side' }, ...side.filter(Boolean), status.el)),
        resBox);
    },
    show(items, opts = {}) {
      resBox.replaceChildren(results(items, { onReset: start, ...opts }));
      resBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    },
    async run(fn, busyText = 'Working...') {
      status.busy(busyText);
      try {
        const out = await fn();
        if (out == null) { status.clear(); return; }
        const res = Array.isArray(out) ? { items: out } : out;
        if (!res.items || !res.items.length) throw new Error('Nothing was produced.');
        status.clear();
        api.show(res.items, res);
      } catch (e) {
        console.warn(e);
        status.error(errorMessage(e));
      }
    },
  };

  function runCleanups() { for (const fn of cleanups) { try { fn(); } catch { /* ignore */ } } cleanups = []; }

  function start() {
    runCleanups();
    status.clear();
    resBox.replaceChildren();
    wrap.replaceChildren(dropzone({
      accept: cfg.accept || IMAGE_ACCEPT, multiple: !!cfg.multiple, label: cfg.label, hint: cfg.hint,
      onFiles: async (files) => {
        runCleanups();
        current = [...files];
        wrap.replaceChildren(h('div', { class: 'loading' }, h('span', { class: 'spinner' }), 'Loading...'));
        try { await cfg.onFiles(files, api); } catch (e) {
          console.warn(e);
          start();
          wrap.append(h('div', { class: 'status', 'data-kind': 'error' }, errorMessage(e)));
        }
      },
    }));
  }
  start();
  return { api, cleanup: runCleanups };
}

/** Decode a file into a full-resolution canvas (EXIF orientation applied). Caps huge images at maxPixels. */
export async function fileToCanvas(file, maxPixels = 64e6) {
  const dec = await decode(file);
  let w = dec.width, hh = dec.height;
  if (w * hh > maxPixels) { const s = Math.sqrt(maxPixels / (w * hh)); w = Math.round(w * s); hh = Math.round(hh * s); }
  const c = makeCanvas(w, hh);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(dec.src, 0, 0, w, hh);
  dec.close();
  return c;
}

/** Downscaled copy for on-screen preview. */
export function previewCanvas(src, maxSide = 1400) {
  const s = Math.min(1, maxSide / Math.max(src.width, src.height));
  const c = makeCanvas(src.width * s, src.height * s);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  c.scale = s;
  return c;
}

/** Pointer position on a (CSS-scaled) canvas/element, in that element's pixel space (w×h). */
export function pointerPos(el, e, w = el.width, hh = el.height) {
  const r = el.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * hh];
}

/** Gaussian-ish blur of a canvas region into a new canvas; uses ctx.filter when available, else 3× box blur. */
export function blurCanvas(src, radius) {
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d');
  if (radius <= 0) { ctx.drawImage(src, 0, 0); return c; }
  if (supportsFilter()) {
    ctx.filter = `blur(${radius}px)`;
    // Draw with an edge-extended copy to avoid transparent fringes at borders.
    const pad = Math.ceil(radius * 2);
    const big = makeCanvas(src.width + pad * 2, src.height + pad * 2);
    const b = big.getContext('2d');
    b.drawImage(src, pad, pad);
    b.drawImage(src, 0, 0, src.width, 1, pad, 0, src.width, pad);
    b.drawImage(src, 0, src.height - 1, src.width, 1, pad, pad + src.height, src.width, pad);
    b.drawImage(big, pad, 0, 1, big.height, 0, 0, pad, big.height);
    b.drawImage(big, pad + src.width - 1, 0, 1, big.height, pad + src.width, 0, pad, big.height);
    ctx.drawImage(big, -pad, -pad);
    ctx.filter = 'none';
    return c;
  }
  const img = src.getContext('2d').getImageData(0, 0, src.width, src.height);
  boxBlurRGBA(img.data, src.width, src.height, Math.max(1, Math.round(radius / 1.7)));
  ctx.putImageData(img, 0, 0);
  return c;
}

let filterOK;
export function supportsFilter() {
  if (filterOK != null) return filterOK;
  try {
    const c = makeCanvas(4, 4);
    const ctx = c.getContext('2d');
    if (!('filter' in ctx)) return (filterOK = false);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 4, 4);
    ctx.filter = 'invert(1)';
    ctx.drawImage(c, 0, 0);
    filterOK = ctx.getImageData(1, 1, 1, 1).data[0] > 200;
  } catch { filterOK = false; }
  return filterOK;
}

/** In-place 3-pass separable box blur on RGBA bytes (approximates a Gaussian). */
export function boxBlurRGBA(d, w, hh, r) {
  const tmp = new Uint8ClampedArray(d.length);
  for (let pass = 0; pass < 3; pass++) {
    blur1(d, tmp, w, hh, r, true);
    blur1(tmp, d, w, hh, r, false);
  }
}
function blur1(src, dst, w, hh, r, horiz) {
  const len = horiz ? w : hh, lines = horiz ? hh : w;
  const step = horiz ? 4 : w * 4;
  const div = r * 2 + 1;
  for (let l = 0; l < lines; l++) {
    const base = horiz ? l * w * 4 : l * 4;
    for (let ch = 0; ch < 4; ch++) {
      let acc = 0;
      for (let i = -r; i <= r; i++) acc += src[base + Math.min(len - 1, Math.max(0, i)) * step + ch];
      for (let i = 0; i < len; i++) {
        dst[base + i * step + ch] = acc / div;
        const add = Math.min(len - 1, i + r + 1), rem = Math.max(0, i - r);
        acc += src[base + add * step + ch] - src[base + rem * step + ch];
      }
    }
  }
}

/** Pixelate a canvas into blocks of `size` px. */
export function pixelateCanvas(src, size) {
  size = Math.max(2, Math.round(size));
  const small = makeCanvas(Math.max(1, Math.ceil(src.width / size)), Math.max(1, Math.ceil(src.height / size)));
  const s = small.getContext('2d');
  s.imageSmoothingQuality = 'high';
  s.drawImage(src, 0, 0, small.width, small.height);
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, small.width * size, small.height * size);
  return c;
}

/** Copy a rectangle of a canvas into a new canvas. */
export function cropCanvas(src, x, y, w, hh) {
  const c = makeCanvas(w, hh);
  c.getContext('2d').drawImage(src, x, y, w, hh, 0, 0, c.width, c.height);
  return c;
}

/** CRC32 (for PNG chunks). */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(u8, start = 0, end = u8.length) {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function hexColor(r, g, b) { return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''); }
export function parseHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A labeled group (div, not label - avoids label click forwarding to buttons). */
export function group(label, ...children) {
  return h('div', { class: 'field' }, h('span', { class: 'field-label' }, label), ...children);
}

/** Small toolbar button. */
export function tbtn(label, iconEl, onclick, extra = {}) {
  return h('button', { type: 'button', class: 'i2-tbtn', title: label, 'aria-label': label, onclick, ...extra }, iconEl, h('span', {}, label));
}
