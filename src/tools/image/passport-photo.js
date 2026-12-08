import { h, field, select, slider, button, segmented, checkbox, colorInput, numberInput, makeCanvas, canvasToBlob, baseName } from '../../ui.js';
import { shell, fileToCanvas, group } from './_image2-common.js';
import { personMask, refineMask, detectFaces } from './_image2-ai.js';
import { setJpegDpi } from './_image2-dpi.js';

// Sizes in mm; head = chin-to-crown range in mm (official guidance; always check your authority's current rules).
export const PRESETS = [
  { id: 'us', label: 'USA passport / visa (2×2 in)', w: 50.8, h: 50.8, head: [25, 35] },
  { id: 'india', label: 'India passport (35×45 mm)', w: 35, h: 45, head: [25, 35] },
  { id: 'india-visa', label: 'India visa / OCI (2×2 in)', w: 50.8, h: 50.8, head: [25, 35] },
  { id: 'uk', label: 'UK passport (35×45 mm)', w: 35, h: 45, head: [29, 34] },
  { id: 'eu', label: 'EU / Schengen (35×45 mm)', w: 35, h: 45, head: [32, 36] },
  { id: 'au', label: 'Australia (35×45 mm)', w: 35, h: 45, head: [32, 36] },
  { id: 'ca', label: 'Canada (50×70 mm)', w: 50, h: 70, head: [31, 36] },
  { id: 'cn', label: 'China (33×48 mm)', w: 33, h: 48, head: [28, 33] },
  { id: 'jp', label: 'Japan (35×45 mm)', w: 35, h: 45, head: [32, 36] },
  { id: 'my', label: 'Malaysia (35×50 mm)', w: 35, h: 50, head: [32, 36] },
  { id: 'custom', label: 'Custom size...', w: 35, h: 45, head: [31, 36] },
];
const DPI = 300;
const mmToPx = (mm) => Math.round((mm / 25.4) * DPI);

export async function mount(root) {
  const { cleanup } = shell(root, {
    label: 'Choose a portrait photo',
    hint: 'Use a well-lit, front-facing photo with a plain background. Everything stays on your device.',
    onFiles: ([file], api) => editor(file, api),
  });
  return cleanup;
}

async function editor(file, api) {
  const src = await fileToCanvas(file, 36e6);
  const st = { preset: 'us', w: 50.8, h: 50.8, head: [25, 35], zoom: 1, x: 0, y: 0, scale: 1, guides: true, bgOn: false, bg: '#ffffff', sheet: '4x6' };
  let personSmall = null;
  let cutout = null; // full-res person cutout (alpha), computed when background replacement is on

  const preset = () => PRESETS.find((p) => p.id === st.preset);
  let face = null; // largest detected face box (source px), used to place the head on the guides
  const guideTop = () => Math.max(1.5, (st.h - st.head[1]) * 0.42);
  /** Fit the photo to the frame. With a detected face, scale and place the head between the guides; otherwise cover the frame, biased to the top. */
  function fit() {
    const cover = Math.max(st.w / src.width, st.h / src.height);
    if (face) {
      const headMm = (st.head[0] + st.head[1]) / 2;
      // The detector's box spans roughly brows to chin; crown-to-chin is about 1.5× its height.
      st.zoom = Math.min(6, Math.max(1, headMm / (face.h * 1.5) / cover));
      st.scale = cover * st.zoom;
      st.x = st.w / 2 - (face.x + face.w / 2) * st.scale;
      st.y = guideTop() + headMm - (face.y + face.h) * st.scale;
      // Keep the frame covered by the photo where possible.
      st.x = Math.min(0, Math.max(st.w - src.width * st.scale, st.x));
      st.y = Math.min(0, Math.max(st.h - src.height * st.scale, st.y));
      syncZoom();
      return;
    }
    st.scale = cover * st.zoom;
    st.x = (st.w - src.width * st.scale) / 2;
    st.y = Math.min(0, Math.max(st.h - src.height * st.scale, (st.h - src.height * st.scale) * 0.3));
  }
  function syncZoom() { zoomSl.querySelector('input').value = st.zoom; zoomSl.querySelector('output').textContent = `${Math.round(st.zoom * 100)}%`; }
  const DISPLAY_W = 300;
  const frame = h('div', { class: 'i2-pp' });
  const photo = makeCanvas(10, 10);
  const guides = makeCanvas(10, 10);
  guides.style.pointerEvents = 'none';
  frame.append(photo, guides);

  /** Draw the photo (frame units mm) into ctx at px-per-mm f. */
  function drawPhoto(ctx, f) {
    ctx.fillStyle = st.bgOn ? st.bg : '#ffffff';
    ctx.fillRect(0, 0, st.w * f, st.h * f);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(st.bgOn && cutout ? cutout : src, st.x * f, st.y * f, src.width * st.scale * f, src.height * st.scale * f);
  }

  function render() {
    const f = DISPLAY_W / st.w;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    frame.style.width = `${DISPLAY_W}px`;
    frame.style.height = `${(st.h * f).toFixed(1)}px`;
    for (const c of [photo, guides]) { c.width = Math.round(st.w * f * dpr); c.height = Math.round(st.h * f * dpr); }
    const ctx = photo.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPhoto(ctx, f);
    const g = guides.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, st.w * f, st.h * f);
    if (!st.guides) return;
    const [hmin, hmax] = st.head;
    const top = guideTop();
    g.lineWidth = 1.2;
    g.setLineDash([5, 4]);
    g.strokeStyle = 'rgba(34,197,94,.95)';
    // Oval for the head (largest allowed size).
    g.beginPath();
    g.ellipse((st.w / 2) * f, (top + hmax / 2) * f, (hmax * 0.37) * f, (hmax / 2) * f, 0, 0, Math.PI * 2);
    g.stroke();
    // Crown line and chin band.
    const line = (y, color, label) => {
      g.strokeStyle = color; g.beginPath(); g.moveTo(0, y * f); g.lineTo(st.w * f, y * f); g.stroke();
      g.save(); g.setLineDash([]); g.font = '600 10px system-ui, sans-serif'; g.fillStyle = color; g.fillText(label, 4, y * f - 3); g.restore();
    };
    line(top, 'rgba(59,130,246,.95)', 'top of head');
    line(top + hmin, 'rgba(239,68,68,.95)', 'chin (min)');
    line(top + hmax, 'rgba(239,68,68,.95)', 'chin (max)');
    g.strokeStyle = 'rgba(255,255,255,.6)';
    g.beginPath(); g.moveTo((st.w / 2) * f, 0); g.lineTo((st.w / 2) * f, st.h * f); g.stroke();
  }

  // Pan & zoom.
  let drag = null;
  frame.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, sx: st.x, sy: st.y }; frame.setPointerCapture(e.pointerId); });
  frame.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const f = DISPLAY_W / st.w;
    st.x = drag.sx + (e.clientX - drag.x) / f;
    st.y = drag.sy + (e.clientY - drag.y) / f;
    render();
  });
  frame.addEventListener('pointerup', () => { drag = null; });
  frame.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(st.zoom * (e.deltaY < 0 ? 1.05 : 1 / 1.05)); zoomSl.querySelector('input').value = st.zoom; zoomSl.querySelector('output').textContent = `${Math.round(st.zoom * 100)}%`; }, { passive: false });
  function setZoom(z) {
    z = Math.min(6, Math.max(1, z));
    const cover = Math.max(st.w / src.width, st.h / src.height);
    const ns = cover * z;
    // Zoom around the frame center.
    const cx = st.w / 2, cy = st.h / 2;
    st.x = cx - ((cx - st.x) * ns) / st.scale;
    st.y = cy - ((cy - st.y) * ns) / st.scale;
    st.scale = ns; st.zoom = z;
    render();
  }
  const zoomSl = slider(1, { min: 1, max: 6, step: 0.01, onChange: (v) => setZoom(v), format: (v) => `${Math.round(v * 100)}%` });

  const customBox = h('div', { class: 'grid2' },
    field('Width (mm)', numberInput(st.w, { min: 10, max: 200, onChange: (v) => { if (v >= 10 && v <= 200) { st.w = v; fit(); render(); } } })),
    field('Height (mm)', numberInput(st.h, { min: 10, max: 200, onChange: (v) => { if (v >= 10 && v <= 200) { st.h = v; st.head = [st.h * 0.69, st.h * 0.8]; fit(); render(); } } })));
  customBox.hidden = true;

  async function setBg(on) {
    st.bgOn = on;
    if (on && !cutout) {
      api.status.busy('Separating you from the background...');
      try {
        personSmall = personSmall || await personMask(src, (t) => api.status.busy(t));
        const mask = refineMask(personSmall, src.width, src.height, { refine: 60, feather: Math.max(1, src.width / 1500) });
        cutout = makeCanvas(src.width, src.height);
        const c = cutout.getContext('2d');
        c.drawImage(src, 0, 0);
        c.globalCompositeOperation = 'destination-in';
        c.drawImage(mask, 0, 0);
        api.status.clear();
      } catch (e) {
        st.bgOn = false; bgCb.querySelector('input').checked = false;
        api.status.error(e.message || String(e));
      }
    }
    render();
  }
  const bgCb = checkbox('Replace background (AI)', st.bgOn, (v) => setBg(v));
  const bgColors = segmented([['#ffffff', 'White'], ['#f2f2f2', 'Off-white'], ['#dbe9f6', 'Light blue']], st.bg, (v) => { st.bg = v; bgPick.value = v; render(); });
  const bgPick = colorInput(st.bg, (v) => { st.bg = v; render(); });

  const sheetInfo = h('span', { class: 'i2-hint' });
  function sheetLayout() {
    const [A, B] = st.sheet === '4x6' ? [152.4, 101.6] : st.sheet === '5x7' ? [177.8, 127] : [210, 297];
    // Try roomy spacing first, then tighter (shared cut lines), in both orientations; keep whichever fits the most photos.
    let best = null;
    for (const [margin, gap] of [[4, 3], [2, 2], [0, 0]]) {
      for (const [SW, SH] of [[A, B], [B, A]]) {
        const cols = Math.max(0, Math.floor((SW - 2 * margin + gap + 1e-6) / (st.w + gap)));
        const rows = Math.max(0, Math.floor((SH - 2 * margin + gap + 1e-6) / (st.h + gap)));
        if (!best || cols * rows > best.cols * best.rows) best = { SW, SH, cols, rows, gap };
      }
    }
    return best;
  }
  const updSheet = () => { const l = sheetLayout(); sheetInfo.textContent = `${l.cols * l.rows} photos per sheet`; };

  api.layout(h('div', { class: 'stack', style: { alignItems: 'center' } },
    h('div', { class: 'i2-stage', style: { width: '100%', minHeight: '420px' } }, frame),
    h('p', { class: 'i2-hint' }, 'Drag to position and use the zoom slider or mouse wheel. Align the top of your head with the blue line and your chin between the red lines.')), [
    h('div', { class: 'panel stack' },
      field('Document', select(PRESETS.map((p) => [p.id, p.label]), st.preset, (v) => {
        st.preset = v;
        const p = preset();
        customBox.hidden = v !== 'custom';
        if (v !== 'custom') { st.w = p.w; st.h = p.h; st.head = p.head; }
        st.zoom = 1; syncZoom();
        fit(); updSheet(); render();
      })),
      customBox,
      field('Zoom', zoomSl),
      checkbox('Show guides', st.guides, (v) => { st.guides = v; render(); }),
      h('p', { class: 'i2-hint' }, 'Guides follow common official head-size rules. Requirements change; check your government\'s current rules before printing.')),
    h('div', { class: 'panel stack' },
      bgCb,
      group('Background color', h('div', { class: 'i2-row' }, bgColors, bgPick))),
    h('div', { class: 'panel stack' },
      group('Print sheet', segmented([['4x6', '4×6 in'], ['5x7', '5×7 in'], ['a4', 'A4']], st.sheet, (v) => { st.sheet = v; updSheet(); })),
      sheetInfo,
      button('Create photo + print sheet', () => api.run(exportAll, 'Rendering at 300 DPI...'), { iconName: 'Download', class: 'btn btn-primary btn-lg' })),
  ]);

  async function exportAll() {
    const pw = mmToPx(st.w), ph = mmToPx(st.h);
    const single = makeCanvas(pw, ph);
    drawPhoto(single.getContext('2d'), pw / st.w);
    const jpg = async (c) => setJpegDpi(new Uint8Array(await (await canvasToBlob(c, 'image/jpeg', 0.95)).arrayBuffer()), DPI);
    const l = sheetLayout();
    if (!l.cols || !l.rows) throw new Error('The photo is larger than the selected sheet.');
    const sw = mmToPx(l.SW), sh = mmToPx(l.SH);
    const sheet = makeCanvas(sw, sh);
    const s = sheet.getContext('2d');
    s.fillStyle = '#ffffff'; s.fillRect(0, 0, sw, sh);
    const gridW = l.cols * st.w + (l.cols - 1) * l.gap, gridH = l.rows * st.h + (l.rows - 1) * l.gap;
    const ox = (l.SW - gridW) / 2, oy = (l.SH - gridH) / 2;
    s.strokeStyle = '#b8b8b8'; s.lineWidth = 1;
    for (let r = 0; r < l.rows; r++) {
      for (let c = 0; c < l.cols; c++) {
        const x = mmToPx(ox + c * (st.w + l.gap)), y = mmToPx(oy + r * (st.h + l.gap));
        s.drawImage(single, x, y, pw, ph);
        s.strokeRect(x - 0.5, y - 0.5, pw + 1, ph + 1); // cut line
      }
    }
    const name = baseName(file.name);
    const p = preset();
    const inch = (mm) => Math.abs(mm / 25.4 - Math.round(mm / 25.4)) < 0.01;
    const sizeLabel = inch(st.w) && inch(st.h) ? `${Math.round(st.w / 25.4)}×${Math.round(st.h / 25.4)} in` : `${st.w}×${st.h} mm`;
    return {
      items: [
        { name: `${name}-passport-${p.id}.jpg`, blob: new Blob([await jpg(single)], { type: 'image/jpeg' }), note: `${sizeLabel} · ${pw}×${ph} px @ 300 dpi` },
        { name: `${name}-passport-sheet-${st.sheet}.jpg`, blob: new Blob([await jpg(sheet)], { type: 'image/jpeg' }), note: `${l.cols * l.rows} photos · print at 100% / actual size` },
      ],
      zipName: `${name}-passport-photos.zip`,
    };
  }

  fit(); updSheet(); render();

  // Find the face in the background and place the head on the guides automatically (unless the user already moved the photo).
  let touched = false;
  frame.addEventListener('pointerdown', () => { touched = true; });
  frame.addEventListener('wheel', () => { touched = true; });
  detectFaces(src, { minConfidence: 0.5 }).then((faces) => {
    if (!faces.length || !frame.isConnected) return;
    face = faces.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
    if (!touched) { fit(); render(); }
  }).catch(() => { /* manual positioning still works */ });
}
