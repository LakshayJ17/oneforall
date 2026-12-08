// Scan to PDF: capture pages with the camera or add photos, crop each page with 4 corners
// (perspective-corrected), clean it up with a document filter, then build a PDF.
import { h, button, createStatus, errorMessage, results, field, select, segmented, slider, dropzone, loadImage, canvasToBlob, icon } from '../../ui.js';
import { getPdfLib, pdfBlob, PAPER } from '../../lib/pdf.js';
import { svg, svgPoint } from './_pdf3-viewer.js';
import { warp, rotateCanvas, applyFilter, detectCorners, fullQuad } from './_pdf3-scan.js';
import { group } from './_pdf1-place.js';

const MAX_SRC = 3200; // longest side kept from photos / camera frames
const FILTERS = [['original', 'Original'], ['enhance', 'Enhance'], ['gray', 'Grayscale'], ['bw', 'B&W document']];

export async function mount(root) {
  const pages = []; // { src: canvas, quad, rot, filter, thumb: canvas|null }
  let active = -1;
  let stream = null;
  let defaultFilter = 'enhance';
  const opts = { size: 'A4', margin: 0, quality: 0.85 };
  const status = createStatus();
  const out = h('div', {});

  /* ---------- camera ---------- */
  const video = h('video', { playsinline: true, muted: true, autoplay: true });
  const camMsg = h('p', { class: 'muted small' });
  const cam = h('div', { class: 'p3-cam', hidden: true },
    video,
    h('div', { class: 'p3-cam-bar' },
      button('Capture page', capture, { variant: 'primary', iconName: 'Camera', 'data-act': 'capture' }),
      button('Done', stopCamera, { variant: 'secondary', iconName: 'Check' })));
  async function startCamera() {
    camMsg.textContent = '';
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) { camMsg.textContent = 'Your browser does not support camera access here. Add photos instead.'; return; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false });
    } catch (e) {
      camMsg.textContent = e && e.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in your browser, or add photos instead.' : `Could not open the camera (${e && e.message ? e.message : e}). Add photos instead.`;
      return;
    }
    video.srcObject = stream;
    cam.hidden = false;
    await video.play().catch(() => {});
  }
  function stopCamera() {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
    cam.hidden = true;
  }
  async function capture() {
    if (!video.videoWidth) return;
    const c = fitCanvas(video, video.videoWidth, video.videoHeight);
    addPage(c);
    cam.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 200 });
  }

  /* ---------- adding pages ---------- */
  async function addFiles(files) {
    status.busy('Reading photos...');
    let failed = 0;
    for (const f of files) {
      try {
        const img = await loadImage(f); // browsers apply EXIF orientation when drawing
        addPage(fitCanvas(img, img.naturalWidth, img.naturalHeight), false);
      } catch { failed++; }
    }
    if (failed) status.error(`${failed} file(s) could not be read as images.`); else status.clear();
    renderAll();
  }
  function addPage(src, render = true) {
    let quad = null;
    try { quad = detectCorners(src); } catch { quad = null; }
    pages.push({ src, quad: quad || fullQuad(src), rot: 0, filter: defaultFilter, thumb: null, detected: !!quad });
    active = pages.length - 1;
    if (render) renderAll();
  }

  /* ---------- page strip ---------- */
  const strip = h('div', { class: 'p3-scan-pages' });
  function thumbOf(p) {
    if (!p.thumb) {
      const w = warp(p.src, p.quad, 320);
      p.thumb = applyFilter(rotateCanvas(w, p.rot), p.filter);
    }
    return p.thumb;
  }
  function renderStrip() {
    strip.replaceChildren(...pages.map((p, i) => {
      const t = thumbOf(p);
      const c = h('canvas', { width: t.width, height: t.height });
      c.getContext('2d').drawImage(t, 0, 0);
      const move = (d) => { const j = i + d; if (j < 0 || j >= pages.length) return; [pages[i], pages[j]] = [pages[j], pages[i]]; active = j; renderAll(); };
      const tb = (name, label, fn, dis) => h('button', { type: 'button', class: 'btn btn-ghost btn-icon', title: label, 'aria-label': label, disabled: dis, onclick: (e) => { e.stopPropagation(); fn(); } }, icon(name, 16));
      return h('div', { class: 'p3-scan-thumb' + (i === active ? ' active' : ''), 'data-page': i, onclick: () => { active = i; renderAll(); } },
        c,
        h('span', { class: 'small muted' }, `Page ${i + 1}`),
        h('div', { class: 'p3-thumb-tools' },
          tb('ChevronLeft', 'Move earlier', () => move(-1), i === 0),
          tb('ChevronRight', 'Move later', () => move(1), i === pages.length - 1),
          tb('RotateCw', 'Rotate', () => { p.rot = (p.rot + 90) % 360; p.thumb = null; renderAll(); }),
          tb('Trash2', 'Remove page', () => { pages.splice(i, 1); active = Math.min(active, pages.length - 1); renderAll(); })));
    }));
  }

  /* ---------- crop editor ---------- */
  const editor = h('div', { class: 'stack' });
  function renderEditor() {
    const p = pages[active];
    if (!p) { editor.replaceChildren(); return; }
    const { src } = p;
    const disp = fitCanvas(src, src.width, src.height, 1400);
    const s = svg('svg', { viewBox: `0 0 ${src.width} ${src.height}`, preserveAspectRatio: 'none' });
    const poly = svg('polygon', { class: 'p3-quad' });
    const r = Math.max(src.width, src.height) / 55;
    const corners = p.quad.map((pt, k) => {
      const c = svg('circle', { class: 'p3-corner', r, 'data-corner': k, tabindex: 0 });
      c.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        c.setPointerCapture(e.pointerId);
        const mv = (ev) => {
          const q = svgPoint(s, ev);
          p.quad[k] = [Math.max(0, Math.min(src.width, q.x)), Math.max(0, Math.min(src.height, q.y))];
          draw();
        };
        const up = () => { c.removeEventListener('pointermove', mv); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); p.thumb = null; renderStrip(); };
        c.addEventListener('pointermove', mv);
        c.addEventListener('pointerup', up);
        c.addEventListener('pointercancel', up);
      });
      return c;
    });
    const draw = () => {
      poly.setAttribute('points', p.quad.map((q) => q.join(',')).join(' '));
      corners.forEach((c, k) => { c.setAttribute('cx', p.quad[k][0]); c.setAttribute('cy', p.quad[k][1]); });
    };
    s.append(poly, ...corners);
    draw();
    const reset = (q) => { p.quad = q; p.thumb = null; renderAll(); };
    editor.replaceChildren(
      h('div', { class: 'p3-bar' },
        h('span', { class: 'p3-fname' }, `Page ${active + 1}: drag the 4 corners onto the page edges`),
        button('Auto-detect', () => { const q = detectCorners(src); if (q) reset(q); else status.info('No clear page edge found. Drag the corners by hand.'); }, { variant: 'ghost', iconName: 'ScanLine' }),
        button('Whole photo', () => reset(fullQuad(src)), { variant: 'ghost', iconName: 'Maximize' }),
        button('Rotate', () => { p.rot = (p.rot + 90) % 360; p.thumb = null; renderStrip(); }, { variant: 'ghost', iconName: 'RotateCw' })),
      group('Filter for this page', segmented(FILTERS, p.filter, (v) => { p.filter = v; p.thumb = null; renderStrip(); })),
      h('div', { class: 'p3-stage-wrap' }, h('div', { class: 'p3-scan-stage' }, disp, s)));
  }

  function renderAll() {
    renderStrip();
    renderEditor();
    pagesCard.hidden = !pages.length;
    makeBtn.disabled = !pages.length;
  }

  /* ---------- build PDF ---------- */
  async function build() {
    out.replaceChildren();
    if (!pages.length) return;
    makeBtn.disabled = true;
    try {
      const lib = await getPdfLib();
      const pdf = await lib.PDFDocument.create();
      pdf.setTitle('Scanned document');
      pdf.setCreator('OneForAll');
      for (let i = 0; i < pages.length; i++) {
        status.busy(`Processing page ${i + 1} of ${pages.length}...`, i / pages.length);
        await new Promise((r) => setTimeout(r, 0));
        const p = pages[i];
        const c = applyFilter(rotateCanvas(warp(p.src, p.quad, 2600), p.rot), p.filter);
        const bw = p.filter === 'bw';
        const blob = await canvasToBlob(c, bw ? 'image/png' : 'image/jpeg', bw ? undefined : opts.quality);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const img = bw ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
        const landscape = c.width > c.height;
        let W, H;
        if (opts.size === 'fit') {
          // Long side = 11 in; keeps a sensible physical size regardless of camera resolution.
          const k = 792 / Math.max(c.width, c.height);
          W = c.width * k; H = c.height * k;
        } else {
          [W, H] = PAPER[opts.size];
          if (landscape) [W, H] = [H, W];
        }
        const m = opts.margin;
        const k = Math.min((W - 2 * m) / c.width, (H - 2 * m) / c.height);
        const w = c.width * k; const hh = c.height * k;
        pdf.addPage([W, H]).drawImage(img, { x: (W - w) / 2, y: (H - hh) / 2, width: w, height: hh });
        c.width = c.height = 0;
      }
      status.busy('Saving...', 1);
      const bytes = await pdf.save();
      status.clear();
      out.replaceChildren(results([{ name: 'scan.pdf', blob: pdfBlob(bytes), note: `${pages.length} page${pages.length === 1 ? '' : 's'}` }], { title: 'Your scanned PDF is ready' }));
      out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) {
      console.warn(e);
      status.error(errorMessage(e));
    } finally {
      makeBtn.disabled = !pages.length;
    }
  }

  const makeBtn = button('Create PDF', build, { variant: 'primary', iconName: 'FileDown', class: 'btn btn-primary btn-lg', disabled: true });
  const pagesCard = h('div', { class: 'stack', hidden: true },
    h('h3', {}, 'Pages'),
    h('p', { class: 'muted small' }, 'Click a page to adjust its corners and filter. Use the arrows to reorder.'),
    strip, editor);

  root.append(h('div', { class: 'tool-work' },
    h('div', { class: 'grid2' },
      dropzone({ accept: 'image/*', multiple: true, label: 'Add photos of pages', hint: 'JPG, PNG, WebP, HEIC (if your browser supports it). Nothing is uploaded.', onFiles: addFiles, compact: true }),
      h('div', { class: 'stack' },
        button('Use camera', startCamera, { variant: 'secondary', iconName: 'Camera', 'data-act': 'camera' }),
        h('p', { class: 'muted small' }, 'Place the page on a darker surface for the best automatic edge detection.'),
        camMsg)),
    cam,
    pagesCard,
    h('div', { class: 'work-grid' },
      h('div', { class: 'opts work-files' }, h('div', {},
        h('div', { class: 'grid2' },
          field('Page size', select([['A4', 'A4'], ['Letter', 'US Letter'], ['Legal', 'US Legal'], ['fit', 'Same as photo']], opts.size, (v) => { opts.size = v; })),
          field('Margin', select([[0, 'None'], [18, 'Small (0.25 in)'], [36, 'Normal (0.5 in)']], opts.margin, (v) => { opts.margin = +v; }))),
        group('Filter for new pages', segmented(FILTERS, defaultFilter, (v) => { defaultFilter = v; })),
        h('div', {}, button('Apply this filter to all pages', () => { pages.forEach((p) => { p.filter = defaultFilter; p.thumb = null; }); renderAll(); }, { variant: 'ghost', iconName: 'Wand2' })),
        field('Image quality', slider(Math.round(opts.quality * 100), { min: 50, max: 95, step: 5, format: (v) => `${v}%`, onChange: (v) => { opts.quality = v / 100; } }), 'B&W pages are saved losslessly.'))),
      h('div', { class: 'work-side' }, h('div', { class: 'run-row' }, makeBtn), status.el)),
    out));

  return () => stopCamera();
}

/** Copy an image/video frame into a canvas, downscaled so the long side ≤ max. */
function fitCanvas(srcEl, w, h0, max = MAX_SRC) {
  const k = Math.min(1, max / Math.max(w, h0));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h0 * k));
  c.getContext('2d', { willReadFrequently: true }).drawImage(srcEl, 0, 0, c.width, c.height);
  return c;
}
