import { h, dropzone, segmented, loadImage, errorMessage, button } from '../../ui.js';
import { copyButton } from './_dev-common.js';

let zxingP;
async function zxing() {
  if (!zxingP) {
    zxingP = Promise.all([import('@zxing/browser'), import('@zxing/library')]).then(([b, l]) => {
      const hints = new Map();
      hints.set(l.DecodeHintType.TRY_HARDER, true);
      hints.set(l.DecodeHintType.POSSIBLE_FORMATS, Object.values(l.BarcodeFormat).filter((v) => typeof v === 'number'));
      return { reader: new b.BrowserMultiFormatReader(hints), BarcodeFormat: l.BarcodeFormat, NotFoundException: l.NotFoundException };
    });
  }
  return zxingP;
}

const PRETTY = { AZTEC: 'Aztec', CODABAR: 'Codabar', CODE_39: 'Code 39', CODE_93: 'Code 93', CODE_128: 'Code 128', DATA_MATRIX: 'Data Matrix', EAN_8: 'EAN-8', EAN_13: 'EAN-13', ITF: 'ITF', MAXICODE: 'MaxiCode', PDF_417: 'PDF417', QR_CODE: 'QR Code', RSS_14: 'GS1 DataBar', RSS_EXPANDED: 'GS1 DataBar Expanded', UPC_A: 'UPC-A', UPC_E: 'UPC-E', UPC_EAN_EXTENSION: 'UPC/EAN extension',
  qr_code: 'QR Code', ean_13: 'EAN-13', ean_8: 'EAN-8', upc_a: 'UPC-A', upc_e: 'UPC-E', code_128: 'Code 128', code_39: 'Code 39', code_93: 'Code 93', codabar: 'Codabar', itf: 'ITF', data_matrix: 'Data Matrix', pdf417: 'PDF417', aztec: 'Aztec' };

async function nativeDetector() {
  if (!('BarcodeDetector' in window)) return null;
  try {
    const fmts = await window.BarcodeDetector.getSupportedFormats();
    if (!fmts.length) return null;
    return new window.BarcodeDetector({ formats: fmts });
  } catch { return null; }
}

/** Draw source onto a canvas at `scale`, rotated by `rot` degrees, with a white underlay. */
function toCanvas(src, scale, rot = 0) {
  const w0 = src.naturalWidth || src.videoWidth || src.width;
  const h0 = src.naturalHeight || src.videoHeight || src.height;
  const w = Math.max(1, Math.round(w0 * scale)); const hh = Math.max(1, Math.round(h0 * scale));
  const c = document.createElement('canvas');
  const sw = rot % 180 ? hh : w; const sh = rot % 180 ? w : hh;
  c.width = sw; c.height = sh;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, sw, sh);
  ctx.translate(sw / 2, sh / 2); ctx.rotate(rot * Math.PI / 180);
  ctx.drawImage(src, -w / 2, -hh / 2, w, hh);
  return c;
}

/** Decode all barcodes we can find in an image. Returns [{format, text}]. */
export async function decodeImage(img) {
  const found = new Map();
  const det = await nativeDetector();
  if (det) {
    try {
      for (const r of await det.detect(img)) found.set(`${r.format}:${r.rawValue}`, { format: PRETTY[r.format] || r.format, text: r.rawValue });
    } catch { /* fall through to zxing */ }
  }
  if (found.size) return [...found.values()];
  const { reader, BarcodeFormat } = await zxing();
  const maxDim = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const scales = [Math.min(1, 1600 / maxDim), Math.min(1, 900 / maxDim), Math.min(2, 1200 / maxDim)];
  for (const rot of [0, 90]) {
    for (const s of scales) {
      try {
        const r = reader.decodeFromCanvas(toCanvas(img, s, rot));
        const f = BarcodeFormat[r.getBarcodeFormat()];
        return [{ format: PRETTY[f] || f, text: r.getText() }];
      } catch { /* try next */ }
    }
  }
  return [];
}

function resultView(items) {
  return h('div', { class: 'stack' }, items.map(({ format, text }) => {
    const isUrl = /^https?:\/\/\S+$/i.test(text.trim());
    return h('div', { class: 'ut-result' },
      h('div', { class: 'ut-toolbar' }, h('strong', {}, `✓ ${format}`), h('span', { class: 'ut-spacer' }), copyButton(text)),
      h('div', { class: 'ut-result-text' }, text),
      isUrl ? h('div', {}, h('a', { href: text.trim(), target: '_blank', rel: 'noopener noreferrer nofollow', class: 'btn btn-secondary' }, 'Open link ↗'), h('div', { class: 'muted small', style: { marginTop: '6px' } }, 'Check the address before opening links from codes.')) : null);
  }));
}

export async function mount(root) {
  let mode = 'image';
  let controls = null;
  let stream = null;
  let raf = 0;
  const body = h('div', { class: 'stack' });
  const out = h('div', {});

  async function scanFile(file) {
    out.replaceChildren(h('div', { class: 'status' }, 'Scanning...'));
    try {
      const img = await loadImage(file);
      const r = await decodeImage(img);
      out.replaceChildren(r.length ? resultView(r) : h('div', { class: 'status', 'data-kind': 'error' }, 'No barcode found. Use a sharp, well-lit image where the code is straight and fills more of the frame.'));
    } catch (e) {
      out.replaceChildren(h('div', { class: 'status', 'data-kind': 'error' }, errorMessage(e)));
    }
  }
  const onPaste = (e) => {
    if (mode !== 'image') return;
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
    if (item) { e.preventDefault(); scanFile(item.getAsFile()); }
  };
  document.addEventListener('paste', onPaste);

  function stopCamera() {
    cancelAnimationFrame(raf); raf = 0;
    if (controls) { try { controls.stop(); } catch { /* ignore */ } controls = null; }
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
  }

  async function startCamera() {
    stopCamera();
    out.replaceChildren();
    const video = h('video', { playsinline: true, muted: true, autoplay: true });
    const msg = h('div', { class: 'muted small' }, 'Starting camera...');
    body.replaceChildren(h('div', { class: 'ut-cam' }, video, h('div', { class: 'ut-cam-frame' })), msg,
      h('div', { class: 'ut-toolbar' }, button('Stop camera', () => { stopCamera(); renderIdle(); }, { variant: 'secondary', iconName: 'CameraOff' })));
    if (!navigator.mediaDevices?.getUserMedia) { msg.textContent = 'Camera access is not available in this browser (it requires HTTPS).'; return; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    } catch (e) {
      msg.textContent = e.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in your browser settings and try again.' : e.name === 'NotFoundError' ? 'No camera was found on this device.' : `Could not start the camera: ${e.message}`;
      return;
    }
    if (mode !== 'camera') { stopCamera(); return; }
    video.srcObject = stream;
    await video.play().catch(() => {});
    msg.textContent = 'Point your camera at a barcode or QR code.';
    const done = (items) => { stopCamera(); out.replaceChildren(resultView(items)); renderIdle('Scan another'); };
    const det = await nativeDetector();
    if (det) {
      let last = 0;
      const loop = async (t) => {
        if (!stream) return;
        raf = requestAnimationFrame(loop);
        if (t - last < 150 || video.readyState < 2) return;
        last = t;
        try {
          const r = await det.detect(video);
          if (r.length && stream) done(r.map((x) => ({ format: PRETTY[x.format] || x.format, text: x.rawValue })));
        } catch { /* keep trying */ }
      };
      raf = requestAnimationFrame(loop);
    } else {
      const { reader, BarcodeFormat } = await zxing();
      if (!stream) return;
      controls = await reader.decodeFromVideoElement(video, (res) => {
        if (res && stream) { const f = BarcodeFormat[res.getBarcodeFormat()]; done([{ format: PRETTY[f] || f, text: res.getText() }]); }
      });
    }
  }

  function renderIdle(label = 'Start camera') {
    body.replaceChildren(h('div', { class: 'card stack', style: { alignItems: 'center', textAlign: 'center', padding: '32px' } },
      h('p', { class: 'muted' }, 'Scan barcodes (EAN, UPC, Code 128, Code 39, ITF, Data Matrix, PDF417...) and QR codes with your camera. Video stays on your device.'),
      button(label, startCamera, { iconName: 'Camera', class: 'btn btn-primary btn-lg' })));
  }
  function render() {
    stopCamera(); out.replaceChildren();
    if (mode === 'image') body.replaceChildren(dropzone({ accept: 'image/*', label: 'Choose an image with a barcode', hint: 'You can also paste a screenshot (Ctrl/⌘ + V).', onFiles: ([f]) => scanFile(f) }));
    else renderIdle();
  }
  root.append(h('div', { class: 'stack' }, segmented([['image', 'From image'], ['camera', 'Use camera']], mode, (m) => { mode = m; render(); }), body, out));
  render();
  return () => { stopCamera(); document.removeEventListener('paste', onPaste); };
}
