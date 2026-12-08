import jsQR from 'jsqr';
import { h, dropzone, segmented, loadImage, errorMessage, button } from '../../ui.js';
import { copyButton } from './_utils-common.js';

/** Decode a QR code from an image source; tries several scales. Returns the jsQR result or null. */
export function decodeImage(img) {
  const w0 = img.naturalWidth || img.videoWidth || img.width;
  const h0 = img.naturalHeight || img.videoHeight || img.height;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const maxes = [1600, 1000, 600, 2600];
  for (const max of maxes) {
    const s = Math.min(1, max / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * s));
    const hh = Math.max(1, Math.round(h0 * s));
    canvas.width = w;
    canvas.height = hh;
    // White underlay so transparent PNG codes decode.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, hh);
    ctx.drawImage(img, 0, 0, w, hh);
    const data = ctx.getImageData(0, 0, w, hh);
    const r = jsQR(data.data, w, hh, { inversionAttempts: 'attemptBoth' });
    if (r) return r;
    if (s === 1 && max >= Math.max(w0, h0)) break; // already tried full size
  }
  return null;
}

function parseWifi(s) {
  const out = {};
  const body = s.slice(5);
  const re = /([TSPH]):((?:\\.|[^;])*);/g;
  let m;
  while ((m = re.exec(body))) out[m[1]] = m[2].replace(/\\(.)/g, '$1');
  return out;
}

function resultView(text) {
  const isUrl = /^https?:\/\/\S+$/i.test(text.trim());
  let extra = null;
  if (isUrl) {
    extra = h('div', {}, h('a', { href: text.trim(), target: '_blank', rel: 'noopener noreferrer nofollow', class: 'btn btn-primary' }, 'Open link ↗'),
      h('div', { class: 'muted small', style: { marginTop: '6px' } }, 'Check the address before opening links from QR codes.'));
  } else if (/^WIFI:/i.test(text)) {
    const w = parseWifi(text);
    extra = h('dl', { class: 'ut-kv' }, h('dt', {}, 'Network'), h('dd', {}, w.S || '-'), h('dt', {}, 'Security'), h('dd', {}, w.T || 'nopass'),
      h('dt', {}, 'Password'), h('dd', {}, w.P || '(none)'), w.H ? [h('dt', {}, 'Hidden'), h('dd', {}, w.H)] : null);
  } else if (/^mailto:/i.test(text)) {
    extra = h('a', { href: text, class: 'btn btn-secondary' }, 'Compose email');
  } else if (/^tel:/i.test(text)) {
    extra = h('a', { href: text, class: 'btn btn-secondary' }, 'Call number');
  }
  const kind = isUrl ? 'Link' : /^WIFI:/i.test(text) ? 'Wi-Fi network' : /^BEGIN:VCARD/i.test(text) ? 'Contact (vCard)' : /^mailto:/i.test(text) ? 'Email' : /^(SMSTO|sms):/i.test(text) ? 'SMS' : /^tel:/i.test(text) ? 'Phone' : 'Text';
  return h('div', { class: 'ut-result' },
    h('div', { class: 'ut-toolbar' }, h('strong', {}, `✓ QR code found · ${kind}`), h('span', { class: 'ut-spacer' }), copyButton(text)),
    h('div', { class: 'ut-result-text' }, text),
    extra);
}

export async function mount(root) {
  let mode = 'image';
  let stream = null;
  let raf = 0;
  const body = h('div', { class: 'stack' });
  const out = h('div', {});

  async function scanFile(file) {
    out.replaceChildren(h('div', { class: 'status' }, 'Scanning...'));
    try {
      const img = await loadImage(file);
      const r = decodeImage(img);
      out.replaceChildren(r ? resultView(r.data) : h('div', { class: 'status', 'data-kind': 'error' }, 'No QR code found. Try a sharper, well-lit image where the code fills more of the frame.'));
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
    cancelAnimationFrame(raf);
    raf = 0;
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
  }

  async function startCamera() {
    stopCamera();
    out.replaceChildren();
    const video = h('video', { playsinline: true, muted: true, autoplay: true });
    const cam = h('div', { class: 'ut-cam' }, video, h('div', { class: 'ut-cam-frame' }));
    const msg = h('div', { class: 'muted small' }, 'Starting camera...');
    body.replaceChildren(cam, msg, h('div', { class: 'ut-toolbar' }, button('Stop camera', () => { stopCamera(); renderCameraIdle(); }, { variant: 'secondary', iconName: 'CameraOff' })));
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
    msg.textContent = 'Point your camera at a QR code.';
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let last = 0;
    const loop = (t) => {
      if (!stream) return;
      raf = requestAnimationFrame(loop);
      if (t - last < 120 || video.readyState < 2 || !video.videoWidth) return;
      last = t;
      const s = Math.min(1, 800 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * s);
      canvas.height = Math.round(video.videoHeight * s);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const d = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const r = jsQR(d.data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
      if (r && r.data) {
        stopCamera();
        out.replaceChildren(resultView(r.data));
        renderCameraIdle('Scan another');
      }
    };
    raf = requestAnimationFrame(loop);
  }

  function renderCameraIdle(label = 'Start camera') {
    body.replaceChildren(h('div', { class: 'card stack', style: { alignItems: 'center', textAlign: 'center', padding: '32px' } },
      h('p', { class: 'muted' }, 'Scan a QR code live with your device\'s camera. The video stays on your device.'),
      button(label, startCamera, { iconName: 'Camera', class: 'btn btn-primary btn-lg' })));
  }

  function render() {
    stopCamera();
    out.replaceChildren();
    if (mode === 'image') body.replaceChildren(dropzone({ accept: 'image/*', label: 'Choose an image with a QR code', hint: 'You can also paste a screenshot (Ctrl/⌘ + V).', onFiles: ([f]) => scanFile(f) }));
    else renderCameraIdle();
  }

  root.append(h('div', { class: 'stack' },
    segmented([['image', 'From image'], ['camera', 'Use camera']], mode, (m) => { mode = m; render(); }),
    body, out));
  render();
  return () => { stopCamera(); document.removeEventListener('paste', onPaste); };
}
