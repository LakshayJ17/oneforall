import { h, field, slider, select, button, segmented, colorInput, input, makeCanvas, dropzone } from '../../ui.js';
import { IMAGE_ACCEPT } from './_image-lib.js';
import { shell, fileToCanvas, group } from './_image2-common.js';
import { rrect, drawCover, encodeOut, extOf, stem, formatControls, rafThrottle, swatch } from './_image3-common.js';

export const GRADIENTS = [
  ['Sunset', 135, ['#ff7e5f', '#feb47b']], ['Ocean', 135, ['#2193b0', '#6dd5ed']], ['Violet', 135, ['#7f00ff', '#e100ff']], ['Mint', 135, ['#11998e', '#38ef7d']],
  ['Peach', 135, ['#ffecd2', '#fcb69f']], ['Sky', 180, ['#a1c4fd', '#c2e9fb']], ['Night', 135, ['#0f2027', '#203a43', '#2c5364']], ['Candy', 135, ['#ff9a9e', '#fad0c4', '#fbc2eb']],
  ['Ember', 135, ['#f12711', '#f5af19']], ['Slate', 160, ['#434343', '#000000']], ['Aurora', 120, ['#00c6ff', '#0072ff', '#7f00ff']], ['Paper', 180, ['#fdfbfb', '#ebedee']],
];
const ASPECTS = { auto: null, '16:9': 16 / 9, '4:3': 4 / 3, '3:2': 3 / 2, '1:1': 1, '4:5': 4 / 5, '9:16': 9 / 16, '2:1': 2 };

function paintGradient(ctx, W, H, angle, stops) {
  const a = ((angle - 90) * Math.PI) / 180, cx = W / 2, cy = H / 2;
  const len = Math.abs(W * Math.cos(a)) + Math.abs(H * Math.sin(a));
  const g = ctx.createLinearGradient(cx - (Math.cos(a) * len) / 2, cy - (Math.sin(a) * len) / 2, cx + (Math.cos(a) * len) / 2, cy + (Math.sin(a) * len) / 2);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

/**
 * Compose the final picture.
 * o: { bg: 'gradient'|'solid'|'image'|'none', gradient: index, color, bgImage: canvas|null, padding 0..30 (% of the longer window side),
 *      radius 0..40 (px at 1000 px width, scaled), shadow 0..100, frame: 'none'|'mac'|'browser'|'phone', dark: bool, url: string,
 *      aspect: key of ASPECTS, inset: bool }
 * scale: output multiplier (1 or 2); k: how much `img` was shrunk for a preview (keeps the frame proportions identical).
 */
export function compose(img, o, scale = 1, k = 1) {
  const iw = img.width * scale, ih = img.height * scale;
  const unit = Math.max(iw, 600 * scale * k) / 1000; // chrome scales with the screenshot width (k = preview shrink)
  const frame = o.frame;
  const bar = frame === 'mac' ? Math.round(34 * unit) : frame === 'browser' ? Math.round(46 * unit) : 0;
  const bezel = frame === 'phone' ? Math.round(Math.min(iw, ih) * 0.035 + 6 * unit) : 0;
  const winW = iw + bezel * 2, winH = ih + bar + bezel * 2;
  const radius = frame === 'phone' ? Math.round(Math.min(winW, winH) * 0.11) : Math.round(o.radius * unit);
  const pad = Math.round((o.padding / 100) * Math.max(winW, winH));
  let W = winW + pad * 2, H = winH + pad * 2;
  const ar = ASPECTS[o.aspect];
  if (ar) { if (W / H < ar) W = Math.round(H * ar); else H = Math.round(W / ar); }
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  // Background
  if (o.bg === 'gradient') { const g = GRADIENTS[o.gradient] || GRADIENTS[0]; paintGradient(ctx, W, H, g[1], g[2]); }
  else if (o.bg === 'solid') { ctx.fillStyle = o.color; ctx.fillRect(0, 0, W, H); }
  else if (o.bg === 'image' && o.bgImage) drawCover(ctx, o.bgImage, 0, 0, W, H);
  const x = Math.round((W - winW) / 2), y = Math.round((H - winH) / 2);
  // Shadow
  if (o.shadow > 0) {
    ctx.save();
    ctx.shadowColor = `rgba(0,0,0,${0.18 + 0.4 * (o.shadow / 100)})`;
    ctx.shadowBlur = (12 + o.shadow * 0.9) * unit;
    ctx.shadowOffsetY = (4 + o.shadow * 0.28) * unit;
    rrect(ctx, x, y, winW, winH, radius);
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.restore();
  }
  // Window
  ctx.save();
  rrect(ctx, x, y, winW, winH, radius);
  ctx.clip();
  ctx.clearRect(x, y, winW, winH);
  const chrome = o.dark ? '#2b2d31' : '#f1f3f5', line = o.dark ? '#1e1f22' : '#d9dde2', textC = o.dark ? '#c9ccd1' : '#5f6570';
  if (frame === 'phone') {
    ctx.fillStyle = o.dark ? '#0b0b0c' : '#f5f5f7'; ctx.fillRect(x, y, winW, winH);
    ctx.save();
    rrect(ctx, x + bezel, y + bezel, iw, ih, Math.max(0, radius - bezel));
    ctx.clip();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x + bezel, y + bezel, iw, ih);
    ctx.restore();
    // Speaker / camera pill
    const pw = Math.min(iw * 0.28, 220 * unit), phh = Math.max(8, bezel * 0.55);
    ctx.fillStyle = o.dark ? '#1c1c1e' : '#0b0b0c';
    rrect(ctx, x + winW / 2 - pw / 2, y + bezel + phh * 0.9, pw, phh * 1.6, phh);
    ctx.fill();
  } else {
    if (bar) {
      ctx.fillStyle = chrome; ctx.fillRect(x, y, winW, bar);
      ctx.fillStyle = line; ctx.fillRect(x, y + bar - Math.max(1, Math.round(unit)), winW, Math.max(1, Math.round(unit)));
      const r = 6 * unit, cy = y + bar / 2;
      ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => { ctx.beginPath(); ctx.arc(x + 20 * unit + i * 20 * unit, cy, r, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); });
      if (frame === 'browser') {
        const ux = x + 96 * unit, uw = winW - 96 * unit - 28 * unit, uh = bar * 0.56;
        if (uw > 60 * unit) {
          ctx.fillStyle = o.dark ? '#1e1f22' : '#ffffff';
          rrect(ctx, ux, cy - uh / 2, uw, uh, uh / 2); ctx.fill();
          ctx.fillStyle = textC; ctx.font = `${Math.round(13 * unit)}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
          let t = o.url || 'example.com';
          while (t.length > 3 && ctx.measureText(t).width > uw - 28 * unit) t = t.slice(0, -2);
          if (t !== (o.url || 'example.com')) t += '...';
          ctx.fillText(t, ux + 14 * unit, cy + unit * 0.5);
        }
      } else if (o.url) {
        ctx.fillStyle = textC; ctx.font = `600 ${Math.round(13 * unit)}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
        let t = o.url; const maxW = winW - 200 * unit;
        if (maxW > 40 * unit) { while (t.length > 3 && ctx.measureText(t).width > maxW) t = t.slice(0, -2); if (t !== o.url) t += '...'; ctx.fillText(t, x + winW / 2, cy + unit * 0.5); }
      }
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x, y + bar, iw, ih);
  }
  ctx.restore();
  return c;
}

export async function mount(root) {
  const { cleanup } = shell(root, {
    label: 'Choose a screenshot',
    hint: 'Or paste one with Ctrl/⌘ + V. Add a background, shadow, rounded corners and a window frame.',
    onFiles: ([file], api) => editor(file, api),
  });
  // Paste a capture straight from the clipboard while the start screen is showing.
  const onPaste = (e) => {
    if (root.querySelector('.ofa-img-layout')) return;
    const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'));
    const zone = root.querySelector('.dropzone');
    if (!file || !zone?.handleFiles) return;
    e.preventDefault();
    zone.handleFiles([file]);
  };
  document.addEventListener('paste', onPaste);
  return () => { document.removeEventListener('paste', onPaste); cleanup(); };
}

async function editor(file, api) {
  const img = await fileToCanvas(file, 24e6);
  const st = { bg: 'gradient', gradient: 1, color: '#e5e7eb', bgImage: null, padding: 8, radius: 12, shadow: 55, frame: 'mac', dark: false, url: '', aspect: 'auto', scale: 1, format: 'png', quality: 0.92 };
  const view = h('div', { class: 'i2-stage' });
  const dims = h('p', { class: 'i2-hint' });
  const size = () => { const c = compose(makeCanvas(img.width, img.height), { ...st, bgImage: null, bg: 'none', shadow: 0 }, 1); return [c.width, c.height]; };
  const render = rafThrottle(() => {
    const [W, H] = size();
    const k = Math.min(1, 1100 / Math.max(W, H));
    // Preview: compose a smaller copy of the screenshot so sliders stay fluid on huge captures.
    let src = img;
    if (k < 1) { src = makeCanvas(img.width * k, img.height * k); const c = src.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, src.width, src.height); }
    view.replaceChildren(compose(src, st, 1, Math.min(1, k)));
    dims.textContent = `Output: ${W * st.scale} × ${H * st.scale} px`;
    if (W * st.scale * H * st.scale > 120e6) dims.textContent += ' (very large: use 1× if the download fails)';
  });

  const gradBox = h('div', { class: 'i3-swatches' }, GRADIENTS.map(([name, angle, stops], i) => {
    const b = swatch(`linear-gradient(${angle}deg, ${stops.join(', ')})`, { title: name, active: i === st.gradient, size: 34, onclick: () => { st.gradient = i; gradBox.querySelectorAll('.i3-swatch').forEach((x, j) => x.classList.toggle('active', j === i)); render(); } });
    return b;
  }));
  const colorEl = colorInput(st.color, (v) => { st.color = v; render(); });
  const imgDrop = dropzone({ accept: IMAGE_ACCEPT, compact: true, label: 'Choose a background image', onFiles: async ([f]) => {
    try { st.bgImage = await fileToCanvas(f, 12e6); render(); } catch (e) { api.status.error(e.message); }
  } });
  const syncBg = () => { gradBox.hidden = st.bg !== 'gradient'; colorEl.hidden = st.bg !== 'solid'; imgDrop.hidden = st.bg !== 'image'; };
  syncBg();
  const urlField = field('Address / title', input({ value: st.url, placeholder: 'example.com', maxLength: 120, oninput: (e) => { st.url = e.target.value.trim(); render(); } }));
  const themeField = group('Frame colour', segmented([['light', 'Light'], ['dark', 'Dark']], 'light', (v) => { st.dark = v === 'dark'; render(); }));
  const radiusField = field('Corner radius', slider(st.radius, { min: 0, max: 40, onChange: (v) => { st.radius = v; render(); }, format: (v) => `${v}` }));
  const syncFrame = () => { urlField.hidden = !(st.frame === 'browser' || st.frame === 'mac'); themeField.hidden = st.frame === 'none'; radiusField.hidden = st.frame === 'phone'; };
  syncFrame();
  const [fmtField, qField] = await formatControls(st, { keys: ['png', 'jpg', 'webp'] });

  api.layout(h('div', { class: 'stack' }, view, dims), [
    h('div', { class: 'panel stack' },
      group('Background', segmented([['gradient', 'Gradient'], ['solid', 'Colour'], ['image', 'Image'], ['none', 'None']], st.bg, (v) => { st.bg = v; syncBg(); render(); })),
      gradBox, colorEl, imgDrop,
      field('Padding', slider(st.padding, { min: 0, max: 30, onChange: (v) => { st.padding = v; render(); }, format: (v) => `${v}%` })),
      field('Shadow', slider(st.shadow, { min: 0, max: 100, onChange: (v) => { st.shadow = v; render(); }, format: (v) => (v ? `${v}` : 'Off') })),
      radiusField),
    h('div', { class: 'panel stack' },
      group('Frame', segmented([['none', 'None'], ['mac', 'Window'], ['browser', 'Browser'], ['phone', 'Phone']], st.frame, (v) => { st.frame = v; syncFrame(); render(); })),
      themeField, urlField,
      field('Canvas shape', select(Object.keys(ASPECTS).map((k) => [k, k === 'auto' ? 'Automatic (fits the screenshot)' : k]), st.aspect, (v) => { st.aspect = v; render(); }))),
    h('div', { class: 'panel stack' },
      group('Export size', segmented([[1, '1×'], [2, '2× (sharper on HD screens)']], st.scale, (v) => { st.scale = v; render(); })),
      fmtField, qField,
      button('Download image', () => api.run(async () => {
        const c = compose(img, st, st.scale);
        const transparent = st.bg === 'none';
        return [{ name: `${stem(file)}-beautified.${extOf(st.format)}`, blob: await encodeOut(c, st.format, st.quality, transparent ? '#ffffff' : st.color), note: `${c.width}×${c.height}` }];
      }), { iconName: 'Download', class: 'btn btn-primary btn-lg' })),
  ], { wide: true });
  render();
}
