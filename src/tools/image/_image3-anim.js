// Decode and encode animated GIF / WebP / APNG with frame delays and loop counts preserved.
// Decoders: gifuct-js (GIF), UPNG (APNG), own RIFF demuxer + the browser's still-WebP decoder (animated WebP).
// Encoders: gifenc (GIF), UPNG (APNG), libwebp (wasm, @jsquash/webp) per frame + own RIFF muxer (animated WebP).
import webpWasmUrl from '@jsquash/webp/codec/enc/webp_enc.wasm?url';
import webpSimdWasmUrl from '@jsquash/webp/codec/enc/webp_enc_simd.wasm?url';
import { makeCanvas, canvasToBlob } from '../../ui.js';
import { encodeGIF } from './_image-lib.js';
import { isWebp, demuxWebp, muxWebp, readApngInfo, setApngPlays, readGifLoop } from './_image3-core.js';

const tick = () => new Promise((r) => setTimeout(r, 0));
const getUpng = () => import('upng-js').then((m) => m.default || m);

export function sniff(u8, name = '') {
  if (u8[0] === 0x47 && u8[1] === 0x49 && u8[2] === 0x46) return 'gif';
  if (isWebp(u8)) return 'webp';
  if (u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47) return 'png';
  const e = name.split('.').pop().toLowerCase();
  return ['gif', 'webp', 'png', 'apng'].includes(e) ? (e === 'apng' ? 'png' : e) : null;
}

function rgbaCanvas(rgba, w, h) {
  const c = makeCanvas(w, h);
  c.getContext('2d').putImageData(new ImageData(rgba instanceof Uint8ClampedArray ? rgba : new Uint8ClampedArray(rgba.buffer || rgba, rgba.byteOffset || 0, w * h * 4), w, h), 0, 0);
  return c;
}
const snapshot = (canvas) => { const c = makeCanvas(canvas.width, canvas.height); c.getContext('2d').drawImage(canvas, 0, 0); return c; };

/**
 * Decode a file into fully composited frames.
 * Returns { type: 'gif'|'webp'|'png', width, height, loop (0 = forever, n = total plays), animated, frames: [{ canvas, delay (ms) }] }
 */
export async function decodeAnimation(file, { maxFrames = 2000, onProgress } = {}) {
  const u8 = new Uint8Array(await file.arrayBuffer());
  const type = sniff(u8, file.name || '');
  if (!type) throw new Error(`"${file.name}" is not a GIF, WebP or PNG/APNG file.`);
  if (type === 'gif') return decodeGif(u8, maxFrames, onProgress);
  if (type === 'webp') return decodeWebp(u8, file, maxFrames, onProgress);
  return decodeApng(u8, maxFrames, onProgress);
}

async function decodeGif(u8, maxFrames, onProgress) {
  const { parseGIF, decompressFrames } = await import('gifuct-js');
  let gif, raw;
  try { gif = parseGIF(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength)); raw = decompressFrames(gif, true); } catch (e) { throw new Error('This GIF is damaged and could not be read.'); }
  if (!raw.length) throw new Error('This GIF contains no frames.');
  const width = gif.lsd.width, height = gif.lsd.height;
  const work = makeCanvas(width, height);
  const ctx = work.getContext('2d', { willReadFrequently: true });
  const frames = [];
  let prev = null, saved = null;
  for (let i = 0; i < raw.length && frames.length < maxFrames; i++) {
    const f = raw[i];
    if (prev) {
      if (prev.disposalType === 2) ctx.clearRect(prev.dims.left, prev.dims.top, prev.dims.width, prev.dims.height);
      else if (prev.disposalType === 3 && saved) { ctx.clearRect(0, 0, width, height); ctx.drawImage(saved, 0, 0); }
    }
    saved = f.disposalType === 3 ? snapshot(work) : null;
    if (f.dims.width > 0 && f.dims.height > 0) ctx.drawImage(rgbaCanvas(f.patch, f.dims.width, f.dims.height), f.dims.left, f.dims.top);
    // Browsers play GIF delays under 20 ms as 100 ms; keep what viewers actually see.
    const delay = f.delay < 20 ? 100 : f.delay;
    frames.push({ canvas: snapshot(work), delay });
    prev = f;
    if (i % 8 === 7) { onProgress && onProgress(i / raw.length); await tick(); }
  }
  const lp = readGifLoop(u8); // -1 none → plays once; 0 forever; n → n extra repeats
  return { type: 'gif', width, height, loop: lp < 0 ? 1 : lp === 0 ? 0 : lp + 1, animated: frames.length > 1, frames };
}

async function decodeWebp(u8, file, maxFrames, onProgress) {
  const info = demuxWebp(u8);
  if (!info.animated) {
    const bmp = await createImageBitmap(new Blob([u8], { type: 'image/webp' }));
    const c = makeCanvas(bmp.width, bmp.height); c.getContext('2d').drawImage(bmp, 0, 0); bmp.close();
    return { type: 'webp', width: c.width, height: c.height, loop: 0, animated: false, frames: [{ canvas: c, delay: 100 }] };
  }
  const work = makeCanvas(info.width, info.height);
  const ctx = work.getContext('2d');
  const frames = [];
  let prev = null;
  for (let i = 0; i < info.frames.length && frames.length < maxFrames; i++) {
    const f = info.frames[i];
    if (prev && prev.dispose) ctx.clearRect(prev.x, prev.y, prev.w, prev.h);
    let bmp;
    try { bmp = await createImageBitmap(new Blob([f.bytes], { type: 'image/webp' })); } catch { throw new Error(`Frame ${i + 1} of this WebP could not be decoded.`); }
    if (!f.blend) ctx.clearRect(f.x, f.y, f.w, f.h);
    ctx.drawImage(bmp, f.x, f.y);
    bmp.close();
    frames.push({ canvas: snapshot(work), delay: f.delay < 11 ? 100 : f.delay }); // viewers treat ≤10 ms as 100 ms
    prev = f;
    if (i % 8 === 7) { onProgress && onProgress(i / info.frames.length); await tick(); }
  }
  return { type: 'webp', width: info.width, height: info.height, loop: info.loop, animated: frames.length > 1, frames };
}

async function decodeApng(u8, maxFrames, onProgress) {
  const UPNG = await getUpng();
  let img, bufs;
  try { img = UPNG.decode(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength)); bufs = UPNG.toRGBA8(img); } catch { throw new Error('This PNG is damaged and could not be read.'); }
  const info = readApngInfo(u8);
  const frames = [];
  const n = Math.min(bufs.length, maxFrames);
  for (let i = 0; i < n; i++) {
    const fr = img.frames[i];
    frames.push({ canvas: rgbaCanvas(new Uint8ClampedArray(bufs[i]), img.width, img.height), delay: fr ? (fr.delay < 11 ? 100 : Math.round(fr.delay)) : 100 });
    if (i % 8 === 7) { onProgress && onProgress(i / n); await tick(); }
  }
  return { type: 'png', width: img.width, height: img.height, loop: info ? info.plays : 0, animated: frames.length > 1, frames };
}

/* ------------------------------ Transform ------------------------------ */

/**
 * Speed, resize and thin frames. opts: { speed (1 = same, 2 = twice as fast), maxWidth, maxHeight, maxFrames, everyNth }
 * Total duration is preserved when frames are dropped (their time is added to the kept frame).
 */
export function transformFrames(anim, { speed = 1, maxWidth = 0, maxHeight = 0, everyNth = 1, maxFrames = 0 } = {}) {
  let frames = anim.frames;
  if (everyNth > 1) {
    const out = [];
    for (let i = 0; i < frames.length; i += everyNth) {
      let d = 0;
      for (let j = i; j < Math.min(frames.length, i + everyNth); j++) d += frames[j].delay;
      out.push({ canvas: frames[i].canvas, delay: d });
    }
    frames = out;
  }
  if (maxFrames > 0 && frames.length > maxFrames) frames = frames.slice(0, maxFrames);
  let w = anim.width, h = anim.height, s = 1;
  if (maxWidth && w > maxWidth) s = Math.min(s, maxWidth / w);
  if (maxHeight && h > maxHeight) s = Math.min(s, maxHeight / h);
  w = Math.max(1, Math.round(w * s)); h = Math.max(1, Math.round(h * s));
  frames = frames.map((f) => {
    let canvas = f.canvas;
    if (s !== 1) { canvas = makeCanvas(w, h); const c = canvas.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(f.canvas, 0, 0, w, h); }
    return { canvas, delay: Math.max(1, Math.round(f.delay / speed)) };
  });
  return { ...anim, width: w, height: h, frames };
}

/* ------------------------------ Encoders ------------------------------ */

let webpEncP = null;
function getWebpEncoder() {
  if (!webpEncP) {
    webpEncP = import('@jsquash/webp/encode.js').then(async (m) => {
      await m.init({ locateFile: (p) => new URL(p.includes('simd') ? webpSimdWasmUrl : webpWasmUrl, location.href).href });
      return m.default;
    }).catch((e) => { console.warn('libwebp unavailable, using the browser encoder', e); return null; });
  }
  return webpEncP;
}

async function webpStill(canvas, { quality = 0.8, lossless = false }) {
  const enc = await getWebpEncoder();
  if (enc) {
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    return new Uint8Array(await enc(data, lossless ? { lossless: 1, quality: 75, exact: 0 } : { quality: Math.round(quality * 100), method: 4 }));
  }
  const blob = await canvasToBlob(canvas, 'image/webp', lossless ? 1 : quality);
  if (!blob || blob.type !== 'image/webp') throw new Error('This browser cannot create WebP images.');
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Encode frames. to: 'gif' | 'webp' | 'apng'. loop: 0 = forever, n = total plays.
 * opts: { quality 0..1 (WebP), lossless (WebP), colors (APNG: 0 = full colour, else palette size), onProgress }
 * A single frame becomes a normal still image.
 */
export async function encodeAnimation(anim, to, { loop = anim.loop, quality = 0.8, lossless = false, colors = 0, onProgress } = {}) {
  const { frames, width, height } = anim;
  if (!frames.length) throw new Error('No frames to encode.');
  if (to === 'gif') {
    // GIF delays are whole centiseconds, and viewers show anything under 20 ms as 100 ms.
    const fr = frames.map((f) => ({ canvas: f.canvas, delay: Math.max(20, Math.round(f.delay / 10) * 10) }));
    return encodeGIF(fr, { loop: frames.length === 1 ? -1 : loop === 0 ? 0 : loop === 1 ? -1 : loop - 1, onProgress });
  }
  if (to === 'apng' || to === 'png') {
    const UPNG = await getUpng();
    const bufs = [];
    for (let i = 0; i < frames.length; i++) {
      bufs.push(frames[i].canvas.getContext('2d').getImageData(0, 0, width, height).data.buffer);
      if (i % 8 === 7) { onProgress && onProgress(i / frames.length * 0.5); await tick(); }
    }
    const out = new Uint8Array(UPNG.encode(bufs, width, height, colors, frames.length > 1 ? frames.map((f) => f.delay) : undefined));
    if (frames.length > 1) setApngPlays(out, loop);
    onProgress && onProgress(1);
    return new Blob([out], { type: frames.length > 1 ? 'image/apng' : 'image/png' });
  }
  if (to === 'webp') {
    if (frames.length === 1) return new Blob([await webpStill(frames[0].canvas, { quality, lossless })], { type: 'image/webp' });
    const parts = [];
    for (let i = 0; i < frames.length; i++) {
      parts.push({ bytes: await webpStill(frames[i].canvas, { quality, lossless }), delay: frames[i].delay, w: width, h: height });
      onProgress && onProgress((i + 1) / frames.length);
      if (i % 2) await tick();
    }
    return new Blob([muxWebp(parts, { width, height, loop })], { type: 'image/webp' });
  }
  throw new Error(`Unknown format ${to}`);
}

export const totalDuration = (anim) => anim.frames.reduce((s, f) => s + f.delay, 0);
