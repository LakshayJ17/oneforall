import { h, field, slider, select, button, segmented, colorInput, checkbox, makeCanvas } from '../../ui.js';
import { shell, fileToCanvas, group } from './_image2-common.js';
import { rrect, encodeOut, extOf, stem, formatControls, rafThrottle, swatch, drag, scaleCanvas } from './_image3-common.js';

const BG_GRADIENTS = [['#ff9a9e', '#fad0c4'], ['#a18cd1', '#fbc2eb'], ['#84fab0', '#8fd3f4'], ['#fccb90', '#d57eeb'], ['#4facfe', '#00f2fe'], ['#f6d365', '#fda085'], ['#30cfd0', '#330867'], ['#232526', '#414345']];

/**
 * Render the profile picture at `size` px.
 * o: { shape: 'circle'|'square'|'rounded', zoom ≥ 1, cx, cy (centre of the crop in source coords, 0..1), bg: 'original'|'color'|'gradient'|'none',
 *      color, gradient: index, ring: 0..12 (% of size), ringColor, cut: canvas|null (subject with background removed) }
 */
export function renderProfile(src, o, size) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const ring = Math.round((o.ring / 100) * size);
  const radius = o.shape === 'circle' ? size / 2 : o.shape === 'rounded' ? size * 0.22 : 0;
  ctx.save();
  rrect(ctx, 0, 0, size, size, radius);
  ctx.clip();
  const useCut = o.bg !== 'original' && o.cut;
  if (o.bg === 'color') { ctx.fillStyle = o.color; ctx.fillRect(0, 0, size, size); }
  else if (o.bg === 'gradient') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    const stops = BG_GRADIENTS[o.gradient] || BG_GRADIENTS[0];
    g.addColorStop(0, stops[0]); g.addColorStop(1, stops[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  }
  const img = useCut ? o.cut : src;
  const side = Math.min(src.width, src.height) / o.zoom; // source px shown across the picture
  const sx = Math.min(Math.max(0, o.cx * src.width - side / 2), src.width - side), sy = Math.min(Math.max(0, o.cy * src.height - side / 2), src.height - side);
  ctx.imageSmoothingQuality = 'high';
  const k = img.width / src.width; // the cut-out may be stored at a different scale
  ctx.drawImage(img, sx * k, sy * k, side * k, side * k, 0, 0, size, size);
  ctx.restore();
  if (ring > 0) {
    ctx.save();
    ctx.lineWidth = ring; ctx.strokeStyle = o.ringColor;
    rrect(ctx, ring / 2, ring / 2, size - ring, size - ring, Math.max(0, radius - ring / 2));
    ctx.stroke();
    ctx.restore();
  }
  return c;
}

export async function mount(root) {
  const { cleanup } = shell(root, {
    label: 'Choose a photo',
    hint: 'Crop it to a circle or square, swap the background, add a ring, and export at any size.',
    onFiles: ([file], api) => editor(file, api),
  });
  return cleanup;
}

async function editor(file, api) {
  const src = await fileToCanvas(file, 36e6);
  const st = { shape: 'circle', zoom: 1, cx: 0.5, cy: 0.5, bg: 'original', color: '#ffd166', gradient: 0, ring: 0, ringColor: '#ffffff', cut: null, cutMode: 'ai', size: 800, format: 'png', quality: 0.92 };
  const P = 520;
  const prevSrc = (() => { const s = Math.min(1, 1600 / Math.max(src.width, src.height)); return s < 1 ? scaleCanvas(src, src.width * s, src.height * s) : src; })();
  const stage = h('div', { class: 'i2-stage i3-pfp-stage i2-grab', tabindex: 0, 'aria-label': 'Preview: drag to move the photo, scroll to zoom' });
  const render = rafThrottle(() => stage.replaceChildren(renderProfile(prevSrc, st, P)));

  // Pan by dragging, zoom with wheel / pinch slider.
  let last = null;
  const clampCentre = () => {
    const half = (Math.min(src.width, src.height) / st.zoom) / 2;
    st.cx = Math.min(1 - half / src.width, Math.max(half / src.width, st.cx));
    st.cy = Math.min(1 - half / src.height, Math.max(half / src.height, st.cy));
  };
  api.onCleanup(drag(stage, {
    down: (e) => { last = [e.clientX, e.clientY]; },
    move: (e) => {
      const r = stage.querySelector('canvas').getBoundingClientRect();
      const side = Math.min(src.width, src.height) / st.zoom;
      st.cx -= ((e.clientX - last[0]) / r.width) * side / src.width;
      st.cy -= ((e.clientY - last[1]) / r.height) * side / src.height;
      last = [e.clientX, e.clientY];
      clampCentre(); render();
    },
  }));
  const zoomSlider = slider(100, { min: 100, max: 400, onChange: (v) => { st.zoom = v / 100; clampCentre(); render(); }, format: (v) => `${(v / 100).toFixed(1)}×` });
  const onWheel = (e) => { e.preventDefault(); const z = Math.min(4, Math.max(1, st.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); st.zoom = z; const r = zoomSlider.querySelector('input'); r.value = Math.round(z * 100); zoomSlider.querySelector('output').textContent = `${z.toFixed(1)}×`; clampCentre(); render(); };
  stage.addEventListener('wheel', onWheel, { passive: false });
  stage.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault(); st.cx += d[0] * 0.02 / st.zoom; st.cy += d[1] * 0.02 / st.zoom; clampCentre(); render();
  });
  clampCentre();

  async function ensureCut() {
    if (st.cut && st.cut.mode === st.cutMode) return true;
    api.status.busy('Removing the background...');
    try {
      const { u2netMask, personMask, refineMask } = await import('./_image2-ai.js');
      const work = (() => { const s = Math.min(1, 2400 / Math.max(src.width, src.height)); return s < 1 ? scaleCanvas(src, src.width * s, src.height * s) : src; })();
      const small = st.cutMode === 'person' ? await personMask(work, (t) => api.status.busy(t)) : await u2netMask(work, (t) => api.status.busy(t));
      const mask = refineMask(small, work.width, work.height, { refine: 55, feather: Math.max(1, Math.max(work.width, work.height) / 1500) });
      const cut = makeCanvas(work.width, work.height);
      const c = cut.getContext('2d');
      c.drawImage(work, 0, 0);
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(mask, 0, 0);
      cut.mode = st.cutMode;
      st.cut = cut;
      api.status.clear();
      return true;
    } catch (e) {
      console.warn(e);
      api.status.error(`The background could not be removed: ${e.message || e}`);
      return false;
    }
  }
  // The preview source and the cut-out may differ in size: renderProfile handles the ratio via img.width / src.width.
  const setBg = async (v) => {
    st.bg = v;
    syncBg();
    if (v !== 'original') await ensureCut();
    render();
  };
  const colorEl = colorInput(st.color, (v) => { st.color = v; render(); });
  const gradBox = h('div', { class: 'i3-swatches' }, BG_GRADIENTS.map((g, i) => swatch(`linear-gradient(135deg, ${g[0]}, ${g[1]})`, { title: `Gradient ${i + 1}`, active: i === 0, size: 34, onclick: (e) => { st.gradient = i; gradBox.querySelectorAll('.i3-swatch').forEach((x, j) => x.classList.toggle('active', j === i)); render(); } })));
  const modeField = group('Subject', segmented([['ai', 'Any subject'], ['person', 'People']], st.cutMode, async (v) => { st.cutMode = v; if (st.bg !== 'original') { await ensureCut(); render(); } }));
  const syncBg = () => { colorEl.hidden = st.bg !== 'color'; gradBox.hidden = st.bg !== 'gradient'; modeField.hidden = st.bg === 'original'; bgNote.hidden = st.bg === 'original'; };
  const bgNote = h('p', { class: 'i2-hint' }, 'The background is removed on your device with a small AI model (downloaded once).');
  const ringColorField = group('Ring colour', colorInput(st.ringColor, (v) => { st.ringColor = v; render(); }));
  ringColorField.hidden = true;
  syncBg();
  const [fmtField, qField] = await formatControls(st, { keys: ['png', 'jpg', 'webp'] });
  const fmtNote = h('p', { class: 'i2-hint' }, 'PNG and WebP keep the corners transparent; JPG fills them with white.');

  api.layout(h('div', { class: 'stack' }, stage, h('p', { class: 'i2-hint' }, 'Drag the photo to position it. Scroll or use the slider to zoom.')), [
    h('div', { class: 'panel stack' },
      group('Shape', segmented([['circle', 'Circle'], ['rounded', 'Rounded'], ['square', 'Square']], st.shape, (v) => { st.shape = v; render(); })),
      field('Zoom', zoomSlider),
      group('Background', segmented([['original', 'Original'], ['color', 'Colour'], ['gradient', 'Gradient'], ['none', 'Transparent']], st.bg, setBg)),
      colorEl, gradBox, modeField, bgNote,
      field('Ring', slider(st.ring, { min: 0, max: 12, step: 0.5, onChange: (v) => { st.ring = v; ringColorField.hidden = !v; render(); }, format: (v) => (v ? `${v}%` : 'None') })),
      ringColorField),
    h('div', { class: 'panel stack' },
      field('Size', select([[180, '180 × 180'], [320, '320 × 320'], [400, '400 × 400'], [512, '512 × 512'], [640, '640 × 640'], [800, '800 × 800'], [1080, '1080 × 1080'], [2048, '2048 × 2048']], st.size, (v) => { st.size = +v; })),
      fmtField, qField, fmtNote,
      button('Download profile picture', () => api.run(async () => {
        if (st.bg !== 'original' && !(await ensureCut())) return null;
        const c = renderProfile(src, st, st.size);
        return [{ name: `${stem(file)}-profile-${st.size}.${extOf(st.format)}`, blob: await encodeOut(c, st.format, st.quality, '#ffffff'), note: `${st.size}×${st.size}` }];
      }), { iconName: 'Download', class: 'btn btn-primary btn-lg' })),
  ]);
  render();
}
