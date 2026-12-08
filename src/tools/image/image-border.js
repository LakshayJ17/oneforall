import { h, field, select, slider, button, segmented, colorInput, makeCanvas } from '../../ui.js';
import { encode, outName, availableFormats } from './_image-lib.js';
import { shell, fileToCanvas, group } from './_image2-common.js';

export async function mount(root) {
  const formats = await availableFormats(['png', 'webp', 'jpg']);
  const { cleanup } = shell(root, {
    label: 'Choose an image',
    hint: 'Add a border, padding, rounded corners, a drop shadow, or crop to a circle.',
    onFiles: ([file], api) => editor(file, api, formats),
  });
  return cleanup;
}

/**
 * Render the framed image. Sizes are in % of the image's shorter side so the preview matches the output.
 * o: { shape: 'rect'|'circle', border, borderColor, padding, padColor, radius, shadow, shadowColor, bg ('transparent'|color) }
 */
export function frame(img, o, scale = 1) {
  let iw = img.width, ih = img.height, sx = 0, sy = 0;
  if (o.shape === 'circle') { const s = Math.min(iw, ih); sx = (iw - s) / 2; sy = (ih - s) / 2; iw = ih = s; }
  const unit = Math.min(iw, ih) / 100;
  const pad = o.padding * unit, bw = o.border * unit;
  const sh = o.shadow ? o.shadow * unit : 0;
  const margin = sh ? sh * 2.2 : 0;
  const boxW = iw + 2 * (pad + bw), boxH = ih + 2 * (pad + bw);
  const W = boxW + margin * 2, H = boxH + margin * 2;
  const c = makeCanvas(W * scale, H * scale);
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  if (o.bg !== 'transparent') { ctx.fillStyle = o.bg; ctx.fillRect(0, 0, W, H); }
  const outerR = o.shape === 'circle' ? Math.min(boxW, boxH) / 2 : Math.min((o.radius / 100) * Math.min(boxW, boxH) / 2, Math.min(boxW, boxH) / 2);
  const path = (x, y, w, hh, r) => {
    ctx.beginPath();
    if (o.shape === 'circle') ctx.ellipse(x + w / 2, y + hh / 2, w / 2, hh / 2, 0, 0, Math.PI * 2);
    else if (r > 0) { r = Math.min(r, w / 2, hh / 2); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + hh, r); ctx.arcTo(x + w, y + hh, x, y + hh, r); ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    else ctx.rect(x, y, w, hh);
  };
  const x0 = margin, y0 = margin;
  // Shadow + border/background of the frame.
  ctx.save();
  if (sh) { ctx.shadowColor = o.shadowColor; ctx.shadowBlur = sh * scale; ctx.shadowOffsetY = sh * 0.35 * scale; }
  path(x0, y0, boxW, boxH, outerR);
  ctx.fillStyle = bw > 0 ? o.borderColor : (pad > 0 ? o.padColor : '#000');
  if (bw > 0 || pad > 0 || sh) ctx.fill();
  ctx.restore();
  // Padding area.
  const innerR = Math.max(0, outerR - bw);
  if (pad > 0) { path(x0 + bw, y0 + bw, boxW - 2 * bw, boxH - 2 * bw, innerR); ctx.fillStyle = o.padColor; ctx.fill(); }
  // Image, clipped to its own (rounded/circular) shape.
  ctx.save();
  path(x0 + bw + pad, y0 + bw + pad, iw, ih, Math.max(0, innerR - pad));
  ctx.clip();
  if (sh && pad === 0 && bw === 0) ctx.clearRect(x0, y0, iw, ih);
  ctx.drawImage(img, sx, sy, iw, ih, x0 + bw + pad, y0 + bw + pad, iw, ih);
  ctx.restore();
  return c;
}

async function editor(file, api, formats) {
  const img = await fileToCanvas(file, 36e6);
  const st = { shape: 'rect', border: 3, borderColor: '#ffffff', padding: 0, padColor: '#ffffff', radius: 8, shadow: 0, shadowColor: 'rgba(0,0,0,0.45)', bg: 'transparent', bgColor: '#f1f5f9', format: 'png' };
  const view = h('div', { class: 'i2-stage' });
  const previewScale = Math.min(1, 900 / Math.max(img.width, img.height));
  const render = () => view.replaceChildren(frame(img, { ...st, bg: st.bg === 'transparent' ? 'transparent' : st.bgColor }, previewScale));
  const radiusField = field('Corner radius', slider(st.radius, { min: 0, max: 100, onChange: (v) => { st.radius = v; render(); }, format: (v) => `${v}%` }));
  const bgColorEl = colorInput(st.bgColor, (v) => { st.bgColor = v; render(); });
  bgColorEl.hidden = true;
  const fmtNote = h('p', { class: 'i2-hint' });
  const syncNote = () => { fmtNote.textContent = st.format === 'jpg' && st.bg === 'transparent' ? 'JPG has no transparency, so corners will be white.' : ''; };

  api.layout(view, [
    h('div', { class: 'panel stack' },
      group('Shape', segmented([['rect', 'Rectangle'], ['circle', 'Circle']], st.shape, (v) => { st.shape = v; radiusField.hidden = v === 'circle'; render(); })),
      radiusField,
      field('Border width', slider(st.border, { min: 0, max: 30, step: 0.5, onChange: (v) => { st.border = v; render(); }, format: (v) => (v ? `${v}%` : 'None') })),
      group('Border color', colorInput(st.borderColor, (v) => { st.borderColor = v; render(); })),
      field('Padding', slider(st.padding, { min: 0, max: 30, step: 0.5, onChange: (v) => { st.padding = v; render(); }, format: (v) => (v ? `${v}%` : 'None') })),
      group('Padding color', colorInput(st.padColor, (v) => { st.padColor = v; render(); })),
      field('Drop shadow', slider(st.shadow, { min: 0, max: 10, step: 0.5, onChange: (v) => { st.shadow = v; render(); }, format: (v) => (v ? `${v}` : 'None') })),
      group('Background', h('div', { class: 'i2-row' }, segmented([['transparent', 'Transparent'], ['color', 'Color']], st.bg, (v) => { st.bg = v; bgColorEl.hidden = v !== 'color'; syncNote(); render(); }), bgColorEl))),
    h('div', { class: 'panel stack' },
      field('Format', select(formats, st.format, (v) => { st.format = v; syncNote(); })),
      fmtNote,
      button('Download image', () => api.run(async () => {
        const c = frame(img, { ...st, bg: st.bg === 'transparent' ? 'transparent' : st.bgColor }, 1);
        return [{ name: outName(file, st.format, st.shape === 'circle' ? '-circle' : '-framed'), blob: await encode(c, st.format, 0.93), note: `${c.width}×${c.height}` }];
      }), { iconName: 'Download', class: 'btn btn-primary btn-lg' })),
  ]);
  render();
}
