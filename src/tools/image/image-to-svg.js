import { h, field, select, slider, button, checkbox, formatBytes, makeCanvas, baseName } from '../../ui.js';
import { shell, fileToCanvas } from './_image2-common.js';

// Presets map onto imagetracerjs options (see its optionpresets).
const PRESETS = {
  default: { label: 'Balanced', o: {} },
  detailed: { label: 'Detailed', o: { pathomit: 0, roundcoords: 2, ltres: 0.5, qtres: 0.5, numberofcolors: 64 } },
  smoothed: { label: 'Smooth', o: { blurradius: 5, blurdelta: 64 } },
  curvy: { label: 'Curvy', o: { ltres: 0.01, linefilter: true, rightangleenhance: false } },
  sharp: { label: 'Sharp corners', o: { qtres: 0.01, linefilter: false } },
  posterized: { label: 'Posterized', o: { colorsampling: 0, numberofcolors: 4, colorquantcycles: 1 } },
  logo: { label: 'Logo / flat art', o: { numberofcolors: 8, pathomit: 8, ltres: 1, qtres: 1, colorsampling: 2, colorquantcycles: 3 } },
  bw: { label: 'Black & white', o: { colorsampling: 0, numberofcolors: 2, pal: [{ r: 0, g: 0, b: 0, a: 255 }, { r: 255, g: 255, b: 255, a: 255 }] } },
  grayscale: { label: 'Grayscale', o: { colorsampling: 0, colorquantcycles: 1, numberofcolors: 7 } },
  artistic: { label: 'Artistic', o: { colorsampling: 0, colorquantcycles: 1, pathomit: 0, blurradius: 5, blurdelta: 64, ltres: 0.01, linefilter: true, numberofcolors: 16, strokewidth: 2 } },
};

export function traceSvg(canvas, options) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./_image2-trace.worker.js', import.meta.url), { type: 'module' });
    const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    worker.onmessage = (e) => { worker.terminate(); if (e.data.error) reject(new Error(e.data.error)); else resolve(e.data.svg); };
    worker.onerror = (e) => { worker.terminate(); reject(new Error(e.message || 'Vectorizing failed.')); };
    worker.postMessage({ id: 1, width: d.width, height: d.height, data: d.data.buffer, options }, [d.data.buffer]);
  });
}

export async function mount(root) {
  const { cleanup } = shell(root, {
    label: 'Choose an image to vectorize',
    hint: 'Works best on logos, icons, drawings and flat illustrations.',
    onFiles: ([file], api) => editor(file, api),
  });
  return cleanup;
}

async function editor(file, api) {
  const full = await fileToCanvas(file, 24e6);
  const st = { preset: 'default', colors: 16, detail: 50, maxSide: Math.min(1000, Math.max(full.width, full.height)), keepSize: true, removeBg: false };
  let svgText = '';
  let job = 0;
  const orig = h('div', { class: 'i2-stage' }, (() => { const s = Math.min(1, 600 / Math.max(full.width, full.height)); const c = makeCanvas(full.width * s, full.height * s); c.getContext('2d').drawImage(full, 0, 0, c.width, c.height); return c; })());
  const out = h('div', { class: 'i2-stage' }, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), 'Tracing...'));
  const info = h('span', { class: 'i2-pill' }, '-');
  const warn = h('p', { class: 'note warn', hidden: true });
  const dlBtn = button('Download SVG', () => api.show([{ name: `${baseName(file.name)}.svg`, blob: new Blob([svgText], { type: 'image/svg+xml' }), note: info.textContent }]), { iconName: 'Download', class: 'btn btn-primary btn-lg', disabled: true });

  async function trace() {
    const my = ++job;
    dlBtn.disabled = true;
    out.replaceChildren(h('div', { class: 'loading' }, h('span', { class: 'spinner' }), 'Tracing...'));
    // Work at a capped size (tracing cost grows quickly with pixels); scale the SVG back up after.
    const s = Math.min(1, st.maxSide / Math.max(full.width, full.height));
    const c = makeCanvas(full.width * s, full.height * s);
    c.getContext('2d').drawImage(full, 0, 0, c.width, c.height);
    // detail 0..100 → line/curve tolerance and speck removal.
    const tol = 0.1 + (1 - st.detail / 100) * 2.9;
    const options = {
      ...PRESETS[st.preset].o,
      viewbox: false,
      scale: st.keepSize ? 1 / s : 1,
      roundcoords: 1,
      desc: false,
    };
    if (!('pal' in options) && !(st.preset === 'posterized' || st.preset === 'bw')) options.numberofcolors = st.colors;
    if (!('ltres' in PRESETS[st.preset].o)) { options.ltres = tol; options.qtres = tol; }
    if (!('pathomit' in PRESETS[st.preset].o)) options.pathomit = Math.round(2 + (1 - st.detail / 100) * 14);
    try {
      let svg = await traceSvg(c, options);
      // Give the SVG both a size and a viewBox (scalable, and sized correctly in viewers), and drop the non-standard desc attribute.
      svg = svg.replace(/^<svg width="([\d.]+)" height="([\d.]+)" /, (m, w, hh) => { const W = Math.round(+w), H = Math.round(+hh); return `<svg width="${W}" height="${H}" viewBox="0 0 ${w} ${hh}" `; }).replace(/ desc="[^"]*"/, '');
      if (my !== job) return;
      if (st.removeBg) svg = dropBackground(svg);
      svgText = svg;
      const bytes = new Blob([svg]).size;
      const paths = (svg.match(/<path/g) || []).length;
      info.textContent = `${formatBytes(bytes)} · ${paths.toLocaleString()} paths`;
      warn.hidden = bytes < 2 * 1024 * 1024;
      warn.textContent = `This SVG is large (${formatBytes(bytes)}). Lower the colors or detail for a lighter file; photos rarely vectorize well.`;
      const img = h('img', { alt: 'Vector preview', src: URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })) });
      out.replaceChildren(img);
      dlBtn.disabled = false;
    } catch (e) {
      if (my === job) out.replaceChildren(h('div', { class: 'status', 'data-kind': 'error' }, e.message || String(e)));
    }
  }
  let tmr;
  const later = () => { clearTimeout(tmr); tmr = setTimeout(trace, 350); };

  api.layout(h('div', { class: 'i2-two' },
    h('div', { class: 'stack' }, h('strong', {}, 'Original'), orig),
    h('div', { class: 'stack' }, h('div', { class: 'i2-row', style: { justifyContent: 'space-between' } }, h('strong', {}, 'Vector (SVG)'), info), out)), [
    h('div', { class: 'panel stack' },
      field('Preset', select(Object.entries(PRESETS).map(([k, v]) => [k, v.label]), st.preset, (v) => { st.preset = v; later(); })),
      field('Colors', slider(st.colors, { min: 2, max: 64, onChange: (v) => { st.colors = v; later(); }, format: (v) => `${v}` }), 'Ignored by the Posterized and Black & white presets.'),
      field('Detail', slider(st.detail, { min: 0, max: 100, onChange: (v) => { st.detail = v; later(); }, format: (v) => `${v}%` })),
      field('Trace resolution', slider(st.maxSide, { min: 200, max: Math.max(200, Math.min(2000, Math.max(full.width, full.height))), step: 50, onChange: (v) => { st.maxSide = v; later(); }, format: (v) => `${v}px` }), 'Higher is more accurate but slower.'),
      checkbox('Keep original dimensions', st.keepSize, (v) => { st.keepSize = v; later(); }),
      checkbox('Remove background shape', st.removeBg, (v) => { st.removeBg = v; later(); })),
    h('div', { class: 'panel stack' }, warn, dlBtn),
  ], { wide: true });
  trace();
}

/** Drop the largest single-color layer's first path when it covers the full canvas (the "background"). */
function dropBackground(svg) {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement;
  const vb = (root.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
  const W = vb[2] || parseFloat(root.getAttribute('width')), H = vb[3] || parseFloat(root.getAttribute('height'));
  const paths = [...doc.querySelectorAll('path')];
  for (const p of paths) {
    const nums = (p.getAttribute('d') || '').match(/-?[\d.]+/g);
    if (!nums) continue;
    const xs = nums.filter((_, i) => i % 2 === 0).map(Number), ys = nums.filter((_, i) => i % 2 === 1).map(Number);
    if (Math.min(...xs) <= 1 && Math.min(...ys) <= 1 && Math.max(...xs) >= W - 1 && Math.max(...ys) >= H - 1) { p.remove(); break; }
  }
  return new XMLSerializer().serializeToString(doc);
}
