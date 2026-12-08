import { h, field, select, button, segmented, colorInput, numberInput, makeCanvas, tick } from '../../ui.js';
import { shell, group, blurCanvas } from './_image2-common.js';
import { loadAll, drawCover, drawContain, scaleCanvas, encodeOut, extOf, stem, formatControls, rafThrottle } from './_image3-common.js';

// Recommended upload sizes (px). Platforms recompress, so these are the sizes that survive best.
export const PRESETS = [
  ['Instagram', [['ig-square', 'Square post', 1080, 1080], ['ig-portrait', 'Portrait post 4:5', 1080, 1350], ['ig-tall', 'Tall post 3:4', 1080, 1440], ['ig-landscape', 'Landscape post', 1080, 566], ['ig-story', 'Story / Reel', 1080, 1920], ['ig-profile', 'Profile photo', 320, 320]]],
  ['YouTube', [['yt-thumbnail', 'Thumbnail', 1280, 720], ['yt-banner', 'Channel banner', 2560, 1440], ['yt-profile', 'Channel icon', 800, 800]]],
  ['Facebook', [['fb-post', 'Post / link image', 1200, 630], ['fb-cover', 'Page cover', 851, 315], ['fb-story', 'Story', 1080, 1920], ['fb-event', 'Event cover', 1920, 1005], ['fb-profile', 'Profile photo', 720, 720]]],
  ['X (Twitter)', [['x-post', 'Post image 16:9', 1600, 900], ['x-header', 'Header', 1500, 500], ['x-profile', 'Profile photo', 400, 400]]],
  ['LinkedIn', [['li-post', 'Post / link image', 1200, 627], ['li-square', 'Square post', 1200, 1200], ['li-cover', 'Profile banner', 1584, 396], ['li-company', 'Company cover', 1128, 191], ['li-profile', 'Profile photo', 400, 400]]],
  ['Pinterest', [['pin-standard', 'Pin 2:3', 1000, 1500], ['pin-square', 'Square pin', 1000, 1000]]],
  ['TikTok', [['tt-video', 'Video cover', 1080, 1920], ['tt-profile', 'Profile photo', 720, 720]]],
  ['WhatsApp', [['wa-dp', 'Profile photo (DP)', 640, 640], ['wa-status', 'Status', 1080, 1920]]],
  ['Other', [['twitch-banner', 'Twitch banner', 1200, 480], ['og-image', 'Website share image (Open Graph)', 1200, 630], ['threads-post', 'Threads post 4:5', 1080, 1350]]],
];
export const presetById = Object.fromEntries(PRESETS.flatMap(([platform, list]) => list.map(([id, label, w, hh]) => [id, { id, platform, label, w, h: hh }])));

/**
 * Render one size. o: { mode: 'fill'|'fit', focus: [fx, fy] (0..1), fitBg: 'blur'|'color', color }
 */
export function renderSize(src, w, hh, o) {
  const c = makeCanvas(w, hh);
  const ctx = c.getContext('2d');
  // Shrink in halving steps first: much sharper than one big drawImage reduction.
  const need = o.mode === 'fill' ? Math.max(w / src.width, hh / src.height) : Math.min(w / src.width, hh / src.height);
  let s = src;
  if (need < 0.5) s = scaleCanvas(src, Math.ceil(src.width * need * 2), Math.ceil(src.height * need * 2));
  if (o.mode === 'fill') drawCover(ctx, s, 0, 0, w, hh, { fx: o.focus[0], fy: o.focus[1] });
  else {
    if (o.fitBg === 'blur') {
      const tiny = makeCanvas(Math.max(2, Math.round(w / 8)), Math.max(2, Math.round(hh / 8)));
      drawCover(tiny.getContext('2d'), s, 0, 0, tiny.width, tiny.height);
      const b = blurCanvas(tiny, Math.max(2, Math.min(tiny.width, tiny.height) / 14));
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(b, 0, 0, w, hh);
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, 0, w, hh);
    } else { ctx.fillStyle = o.color; ctx.fillRect(0, 0, w, hh); }
    drawContain(ctx, s, 0, 0, w, hh);
  }
  return c;
}

/** Focal point from face boxes: centre of all faces, weighted by size. */
export function faceFocus(faces, W, H) {
  if (!faces.length) return null;
  let sx = 0, sy = 0, sw = 0;
  for (const f of faces) { const wt = f.w * f.h; sx += (f.x + f.w / 2) * wt; sy += (f.y + f.h / 2) * wt; sw += wt; }
  return [sx / sw / W, sy / sw / H];
}

export async function mount(root) {
  const { cleanup } = shell(root, {
    multiple: true,
    label: 'Choose images',
    hint: 'Pick the platforms you need: each image is resized to every selected size in one go.',
    onFiles: (files, api) => editor(files, api),
  });
  return cleanup;
}

const FOCUS = { center: [0.5, 0.5], top: [0.5, 0], bottom: [0.5, 1], left: [0, 0.5], right: [1, 0.5] };

async function editor(files, api) {
  const imgs = await loadAll(files, { maxPixels: 40e6 });
  const st = { picked: new Set(['ig-square', 'ig-portrait', 'ig-story', 'yt-thumbnail']), mode: 'fill', focus: 'center', fitBg: 'blur', color: '#ffffff', format: 'jpg', quality: 0.9, customW: 1200, customH: 1200, custom: false };
  const faceCache = new Map(); // image index → [fx, fy] | null
  const focusFor = (i) => (st.focus === 'faces' ? (faceCache.get(i) || FOCUS.center) : FOCUS[st.focus]);
  const sizes = () => { const out = [...st.picked].map((id) => presetById[id]); if (st.custom && st.customW >= 16 && st.customH >= 16) out.push({ id: 'custom', platform: 'Custom', label: 'Custom size', w: st.customW, h: st.customH }); return out; };
  const optsFor = (i) => ({ mode: st.mode, focus: focusFor(i), fitBg: st.fitBg, color: st.color });

  const previews = h('div', { class: 'i3-social' });
  const small = scaleCanvas(imgs[0].canvas, ...(() => { const s = Math.min(1, 900 / Math.max(imgs[0].canvas.width, imgs[0].canvas.height)); return [imgs[0].canvas.width * s, imgs[0].canvas.height * s]; })());
  const render = rafThrottle(() => {
    const list = sizes();
    goBtn.disabled = !list.length;
    goBtn.lastChild.textContent = list.length ? `Create ${list.length * imgs.length} image${list.length * imgs.length === 1 ? '' : 's'}` : 'Pick at least one size';
    previews.replaceChildren(...(list.length ? list.map((p) => {
      const k = Math.min(1, 220 / Math.max(p.w, p.h));
      const c = renderSize(small, Math.max(8, Math.round(p.w * k)), Math.max(8, Math.round(p.h * k)), optsFor(0));
      return h('figure', { class: 'i3-social-item' }, c, h('figcaption', {}, h('strong', {}, `${p.platform} · ${p.label}`), h('span', {}, `${p.w}×${p.h}`)));
    }) : [h('p', { class: 'i2-hint' }, 'Tick the sizes you need on the right.')]));
  });

  async function ensureFaces() {
    api.status.busy('Looking for faces...');
    try {
      const { detectFaces } = await import('./_image2-ai.js');
      for (let i = 0; i < imgs.length; i++) {
        if (faceCache.has(i)) continue;
        const c = imgs[i].canvas, s = Math.min(1, 1280 / Math.max(c.width, c.height));
        const sm = s < 1 ? scaleCanvas(c, c.width * s, c.height * s) : c;
        const faces = await detectFaces(sm, { onStatus: (t) => api.status.busy(t) });
        faceCache.set(i, faceFocus(faces, sm.width, sm.height));
      }
      const found = [...faceCache.values()].filter(Boolean).length;
      api.status.info(found ? `Faces found in ${found} of ${imgs.length} image${imgs.length > 1 ? 's' : ''}: crops are centred on them.` : 'No faces found: the crops stay centred.');
    } catch (e) { console.warn(e); api.status.error('The face detector could not be loaded. Crops stay centred.'); }
    render();
  }

  const platformBoxes = PRESETS.map(([platform, list]) => h('fieldset', { class: 'i3-fs' },
    h('legend', {}, platform),
    list.map(([id, label, w, hh]) => h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: st.picked.has(id), onchange: (e) => { if (e.target.checked) st.picked.add(id); else st.picked.delete(id); render(); } }),
      h('span', {}, label, ' ', h('span', { class: 'i2-hint' }, `${w}×${hh}`))))));
  const sizeBox = h('div', { class: 'stack' }, platformBoxes);
  const customRow = h('div', { class: 'i3-pair', hidden: true },
    field('Width (px)', numberInput(st.customW, { min: 16, max: 8000, onChange: (v) => { st.customW = Math.min(8000, Math.floor(v) || 0); render(); } })),
    field('Height (px)', numberInput(st.customH, { min: 16, max: 8000, onChange: (v) => { st.customH = Math.min(8000, Math.floor(v) || 0); render(); } })));
  const focusField = field('Keep in view', select([['center', 'Centre'], ['faces', 'Faces (automatic)'], ['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']], st.focus, (v) => { st.focus = v; if (v === 'faces') ensureFaces(); else { api.status.clear(); render(); } }));
  const colorEl = colorInput(st.color, (v) => { st.color = v; render(); });
  colorEl.hidden = true;
  const fitField = group('Fill the empty space with', h('div', { class: 'i2-row' }, segmented([['blur', 'Blurred photo'], ['color', 'Colour']], st.fitBg, (v) => { st.fitBg = v; colorEl.hidden = v !== 'color'; render(); }), colorEl));
  fitField.hidden = true;
  const [fmtField, qField] = await formatControls(st, { keys: ['jpg', 'png', 'webp'] });
  const goBtn = button('Create images', () => api.run(async () => {
    const list = sizes();
    if (!list.length) throw new Error('Pick at least one size.');
    const items = [];
    const total = list.length * imgs.length;
    for (let i = 0; i < imgs.length; i++) {
      for (const p of list) {
        api.status.busy(`Creating image ${items.length + 1} of ${total}...`, items.length / total);
        await tick();
        const c = renderSize(imgs[i].canvas, p.w, p.h, optsFor(i));
        items.push({ name: `${stem(imgs[i].file)}-${p.id}-${p.w}x${p.h}.${extOf(st.format)}`, blob: await encodeOut(c, st.format, st.quality, st.color), note: `${p.platform} · ${p.label} · ${p.w}×${p.h}` });
      }
    }
    return { items, zipName: 'social-media-images.zip' };
  }), { iconName: 'Download', class: 'btn btn-primary btn-lg' });

  api.layout(h('div', { class: 'stack' },
    imgs.length > 1 ? h('p', { class: 'note' }, `Preview shows ${imgs[0].file.name}. All ${imgs.length} images are resized the same way.`) : null,
    previews), [
    h('div', { class: 'panel stack' },
      group('How to fit', segmented([['fill', 'Crop to fill'], ['fit', 'Fit whole image']], st.mode, (v) => { st.mode = v; focusField.hidden = v !== 'fill'; fitField.hidden = v !== 'fit'; render(); })),
      focusField, fitField),
    h('div', { class: 'panel stack i3-sizes' },
      h('div', { class: 'i2-row' },
        button('Select all', () => { PRESETS.forEach(([, l]) => l.forEach(([id]) => st.picked.add(id))); sizeBox.querySelectorAll('.i3-fs input[type=checkbox]').forEach((c) => { c.checked = true; }); render(); }, { variant: 'ghost', class: 'btn btn-ghost btn-sm' }),
        button('Clear', () => { st.picked.clear(); sizeBox.querySelectorAll('.i3-fs input[type=checkbox]').forEach((c) => { c.checked = false; }); render(); }, { variant: 'ghost', class: 'btn btn-ghost btn-sm' })),
      sizeBox,
      h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { st.custom = e.target.checked; customRow.hidden = !st.custom; render(); } }), h('span', {}, 'Custom size')),
      customRow),
    h('div', { class: 'panel stack' },
      fmtField, qField,
      imgs.failed.length ? h('p', { class: 'note warn' }, `Skipped (could not be read): ${imgs.failed.join(', ')}`) : null,
      goBtn),
  ], { wide: true });
  render();
}
