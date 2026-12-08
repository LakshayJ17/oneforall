// High-efficiency encoders for the compressor: MozJPEG (smaller JPGs than the browser's encoder),
// UPNG (lossy PNG via color quantization, like TinyPNG) and OxiPNG (lossless PNG optimization).
// Every encoder falls back to canvas encoding if its wasm can't load.
import mozWasmUrl from '@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm?url';
import oxiWasmUrl from '@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm?url';
import { canvasToBlob } from '../../ui.js';
import { flatten } from './_image-lib.js';

let mozP = null;
function getMoz() {
  if (!mozP) {
    mozP = import('@jsquash/jpeg/encode.js').then(async (m) => {
      await m.init({ locateFile: () => new URL(mozWasmUrl, location.href).href });
      return m.default;
    }).catch((e) => { console.warn('MozJPEG unavailable, using browser encoder', e); mozP = Promise.resolve(null); return null; });
  }
  return mozP;
}

let oxiP = null;
function getOxi() {
  if (!oxiP) {
    oxiP = import('@jsquash/oxipng/optimise.js').then(async (m) => {
      await m.init(new URL(oxiWasmUrl, location.href).href);
      return m.default;
    }).catch((e) => { console.warn('OxiPNG unavailable', e); oxiP = Promise.resolve(null); return null; });
  }
  return oxiP;
}

let upngP = null;
const getUpng = () => (upngP ||= import('upng-js').then((m) => m.default || m));

/** JPEG via MozJPEG (progressive, optimized Huffman, trellis). quality 0..1. */
export async function encodeJpeg(canvas, quality, background = '#ffffff') {
  const flat = flatten(canvas, background);
  const enc = await getMoz();
  if (enc) {
    try {
      const data = flat.getContext('2d').getImageData(0, 0, flat.width, flat.height);
      const buf = await enc(data, { quality: Math.round(Math.min(1, Math.max(0.01, quality)) * 100), progressive: true, optimize_coding: true });
      return new Blob([buf], { type: 'image/jpeg' });
    } catch (e) { console.warn('MozJPEG failed, falling back', e); }
  }
  return canvasToBlob(flat, 'image/jpeg', quality);
}

/**
 * PNG. colors = 0 → lossless; 2..256 → palette-quantized (lossy, much smaller).
 * optimize → run OxiPNG on the result (lossless recompression).
 */
export async function encodePng(canvas, { colors = 0, optimize = true } = {}) {
  let bytes;
  if (colors > 0) {
    const UPNG = await getUpng();
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    bytes = new Uint8Array(UPNG.encode([data.buffer.slice(0)], canvas.width, canvas.height, Math.min(256, Math.max(2, colors))));
  } else {
    bytes = new Uint8Array(await (await canvasToBlob(canvas, 'image/png')).arrayBuffer());
  }
  if (optimize) {
    const opt = await getOxi();
    if (opt) {
      try {
        const out = new Uint8Array(await opt(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), { level: 2, optimiseAlpha: true }));
        if (out.length && out.length < bytes.length) bytes = out;
      } catch (e) { console.warn('OxiPNG failed', e); }
    }
  }
  return new Blob([bytes], { type: 'image/png' });
}
