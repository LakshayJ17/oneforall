import { h, icon, button, field, segmented, select, input, numberInput, results, createStatus, baseName, errorMessage, parseRanges, tick } from '../../ui.js';
import { openPdfjs, loadPdfLib, renderPage, pdfBlob } from '../../lib/pdf.js';
import { singleFileFlow, contentBounds, pageRotation, visibleSize } from './_pdf2-common.js';

const UNITS = { mm: 72 / 25.4, in: 72, pt: 1 };
const MIN = 0.05; // smallest crop box, as a fraction of the page

/** Visible-orientation margins (points) → margins of the unrotated box. */
function unrotateMargins({ t, r, b, l }, rot) {
  switch (rot) {
    case 90: return { left: t, top: r, right: b, bottom: l };
    case 180: return { bottom: t, left: r, top: b, right: l };
    case 270: return { right: t, bottom: r, left: b, top: l };
    default: return { left: l, right: r, bottom: b, top: t };
  }
}

/** Find whitespace margins of a rendered page as fractions. */
async function detectMargins(page, padFrac = 0.01) {
  const vp = page.getViewport({ scale: 1 });
  const scale = Math.min(2, 900 / Math.max(vp.width, vp.height));
  const canvas = await renderPage(page, scale);
  const bb = contentBounds(canvas, { threshold: 240 });
  const W = canvas.width, H = canvas.height;
  canvas.width = canvas.height = 0;
  if (!bb) return null;
  return {
    l: Math.max(0, bb.x / W - padFrac),
    t: Math.max(0, bb.y / H - padFrac),
    r: Math.max(0, 1 - (bb.x + bb.w) / W - padFrac),
    b: Math.max(0, 1 - (bb.y + bb.h) / H - padFrac),
  };
}

export async function mount(root) {
  return singleFileFlow(root, {
    dropLabel: 'Choose a PDF to crop',
    async onFile(file, area) {
      const status = createStatus();
      const pdf = await openPdfjs(file);
      const n = pdf.numPages;
      const sizes = [];
      for (let i = 1; i <= n; i++) {
        const vp = (await pdf.getPage(i)).getViewport({ scale: 1 });
        sizes.push({ w: vp.width, h: vp.height });
      }
      // Margins in PDF points, in the page's visible orientation; the same amounts are removed from every page.
      const s0 = sizes[0];
      const crop = { t: 0.05 * s0.h, r: 0.05 * s0.w, b: 0.05 * s0.h, l: 0.05 * s0.w };
      /** Margins of the current page as fractions (clamped so the box never inverts). */
      const fr = () => {
        const s = sizes[cur];
        let t = crop.t / s.h, b = crop.b / s.h, l = crop.l / s.w, r = crop.r / s.w;
        if (t + b > 1 - MIN) { const k = (1 - MIN) / (t + b); t *= k; b *= k; }
        if (l + r > 1 - MIN) { const k = (1 - MIN) / (l + r); l *= k; r *= k; }
        return { t, r, b, l };
      };
      const setFr = (f) => { const s = sizes[cur]; Object.assign(crop, { t: f.t * s.h, b: f.b * s.h, l: f.l * s.w, r: f.r * s.w }); };
      const opts = { unit: 'mm', apply: 'all', range: `1-${n}`, mode: 'manual' };
      let cur = 0, token = 0;

      // ---------- viewer with crop overlay
      const stage = h('div', { class: 'p2-stage' });
      const shades = ['t', 'b', 'l', 'r'].map(() => h('div', { class: 'p2-crop-shade' }));
      const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((k) => h('div', { class: 'p2-crop-h', 'data-h': k }));
      const box = h('div', { class: 'p2-crop-box', title: 'Drag to move, drag handles to resize' }, handles);
      const pageLabel = h('span', {});
      const prevBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Previous page', onclick: () => go(cur - 1) }, icon('ChevronLeft', 18));
      const nextBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Next page', onclick: () => go(cur + 1) }, icon('ChevronRight', 18));
      const viewer = h('div', { class: 'p2-viewer' }, h('div', { class: 'p2-pager' }, prevBtn, pageLabel, nextBtn), stage);

      function layoutOverlay() {
        const { t, r, b, l } = fr();
        Object.assign(box.style, { left: `${l * 100}%`, top: `${t * 100}%`, width: `${(1 - l - r) * 100}%`, height: `${(1 - t - b) * 100}%` });
        Object.assign(shades[0].style, { left: 0, top: 0, width: '100%', height: `${t * 100}%` });
        Object.assign(shades[1].style, { left: 0, bottom: 0, width: '100%', height: `${b * 100}%` });
        Object.assign(shades[2].style, { left: 0, top: `${t * 100}%`, width: `${l * 100}%`, height: `${(1 - t - b) * 100}%` });
        Object.assign(shades[3].style, { right: 0, top: `${t * 100}%`, width: `${r * 100}%`, height: `${(1 - t - b) * 100}%` });
        syncInputs();
      }

      async function go(i) {
        if (i < 0 || i >= n) return;
        cur = i;
        const my = ++token;
        pageLabel.textContent = `Page ${cur + 1} of ${n}`;
        prevBtn.disabled = cur === 0;
        nextBtn.disabled = cur === n - 1;
        const avail = Math.min(820, Math.max(260, viewer.clientWidth - 30));
        const { w, h: hh } = sizes[cur];
        const maxH = Math.max(420, window.innerHeight - 150); // whole page visible without scrolling
        const cssW = Math.min(avail, (maxH * w) / hh);
        stage.style.width = `${cssW}px`;
        stage.style.aspectRatio = `${w} / ${hh}`;
        const canvas = await renderPage(await pdf.getPage(cur + 1), (cssW / w) * Math.max(1, window.devicePixelRatio || 1));
        if (my !== token) return;
        stage.replaceChildren(canvas, ...shades, box);
        layoutOverlay();
      }

      // drag / resize
      let drag = null;
      box.addEventListener('pointerdown', (e) => {
        if (opts.mode !== 'manual') return;
        e.preventDefault();
        box.setPointerCapture(e.pointerId);
        drag = { k: e.target.dataset.h || 'move', x: e.clientX, y: e.clientY, start: fr() };
      });
      box.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const rect = stage.getBoundingClientRect();
        const dx = (e.clientX - drag.x) / rect.width, dy = (e.clientY - drag.y) / rect.height;
        const s = drag.start;
        const c = { ...s };
        if (drag.k === 'move') {
          const bw = 1 - s.l - s.r, bh = 1 - s.t - s.b;
          c.l = Math.min(1 - bw, Math.max(0, s.l + dx)); c.r = 1 - bw - c.l;
          c.t = Math.min(1 - bh, Math.max(0, s.t + dy)); c.b = 1 - bh - c.t;
        } else {
          if (drag.k.includes('w')) c.l = Math.min(1 - s.r - MIN, Math.max(0, s.l + dx));
          if (drag.k.includes('e')) c.r = Math.min(1 - s.l - MIN, Math.max(0, s.r - dx));
          if (drag.k.includes('n')) c.t = Math.min(1 - s.b - MIN, Math.max(0, s.t + dy));
          if (drag.k.includes('s')) c.b = Math.min(1 - s.t - MIN, Math.max(0, s.b - dy));
        }
        setFr(c);
        layoutOverlay();
      });
      const endDrag = () => { drag = null; };
      box.addEventListener('pointerup', endDrag);
      box.addEventListener('pointercancel', endDrag);

      // ---------- numeric margins
      const marginInputs = {};
      const toUnit = (pt) => +(pt / UNITS[opts.unit]).toFixed(opts.unit === 'in' ? 2 : 1);
      function syncInputs() {
        const s = sizes[cur];
        const f = fr();
        for (const k of ['t', 'r', 'b', 'l']) if (document.activeElement !== marginInputs[k]) marginInputs[k].value = toUnit(crop[k]);
        sizeInfo.textContent = `Result on this page: ${toUnit((1 - f.l - f.r) * s.w)} × ${toUnit((1 - f.t - f.b) * s.h)} ${opts.unit}`;
      }
      const sizeInfo = h('p', { class: 'field-hint' });
      for (const [k, label] of [['t', 'Top'], ['r', 'Right'], ['b', 'Bottom'], ['l', 'Left']]) {
        marginInputs[k] = numberInput(0, { min: 0, step: 0.5, onChange: (v) => {
          if (!Number.isFinite(v) || v < 0) return;
          const s = sizes[cur];
          const dim = k === 't' || k === 'b' ? s.h : s.w;
          const opp = { t: 'b', b: 't', l: 'r', r: 'l' }[k];
          crop[k] = Math.max(0, Math.min(dim * (1 - MIN) - crop[opp], v * UNITS[opts.unit]));
          layoutOverlay();
        } });
        marginInputs[k].dataset.label = label;
      }

      const autoBtn = button('Auto-detect margins', async () => {
        status.busy('Detecting content area...');
        const m = await detectMargins(await pdf.getPage(cur + 1));
        if (!m) { status.info('This page looks blank, nothing to detect.'); return; }
        setFr(m);
        status.clear();
        layoutOverlay();
      }, { variant: 'secondary', iconName: 'ScanSearch', class: 'btn btn-secondary btn-sm' });
      const resetBtn = button('Reset', () => { Object.assign(crop, { t: 0, r: 0, b: 0, l: 0 }); layoutOverlay(); }, { variant: 'ghost', iconName: 'RotateCcw', class: 'btn btn-ghost btn-sm' });

      const manualBox = h('div', { class: 'stack' },
        h('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'center' } }, h('span', { class: 'field-label' }, 'Margins to remove'),
          Object.assign(select([['mm', 'mm'], ['in', 'inches'], ['pt', 'points']], opts.unit, (v) => { opts.unit = v; syncInputs(); }), { style: 'width:auto;min-width:110px' })),
        h('div', { class: 'grid2' }, ['t', 'b', 'l', 'r'].map((k) => field(marginInputs[k].dataset.label, marginInputs[k]))),
        sizeInfo,
        h('div', { class: 'row' }, autoBtn, resetBtn),
        h('p', { class: 'field-hint' }, 'The same margins are removed from every selected page.'));
      const autoNote = h('p', { class: 'note' }, 'Each page is analysed separately and cropped tightly around its content, with a small border.');

      const rangeIn = input({ value: opts.range, oninput: (e) => { opts.range = e.target.value; } });
      const rangeField = field('Pages', rangeIn, 'Example: 1-3, 5');
      const showMode = () => {
        manualBox.hidden = opts.mode !== 'manual';
        autoNote.hidden = opts.mode !== 'auto';
        box.style.display = shades[0].style.display = opts.mode === 'manual' ? '' : 'none';
        shades.forEach((s) => { s.style.display = opts.mode === 'manual' ? '' : 'none'; });
        rangeField.hidden = opts.apply !== 'range';
      };

      const resultBox = h('div', {});
      const runBtn = button('Crop PDF', run, { iconName: 'Crop', class: 'btn btn-primary btn-lg' });

      async function run() {
        runBtn.disabled = true;
        resultBox.replaceChildren();
        try {
          let targets;
          if (opts.apply === 'all') targets = [...Array(n).keys()];
          else if (opts.apply === 'current') targets = [cur];
          else targets = parseRanges(opts.range, n);
              status.busy('Cropping...', 0);
          const doc = await loadPdfLib(file);
          const pages = doc.getPages();
          let done = 0;
          for (const idx of targets) {
            const page = pages[idx];
            let auto = null;
            if (opts.mode === 'auto') {
              status.progress(done / targets.length, `Analysing page ${idx + 1}...`);
              auto = await detectMargins(await pdf.getPage(idx + 1));
              await tick();
              if (!auto) { done++; continue; }
            }
            const bx = page.getCropBox();
            const rot = pageRotation(page);
            const vis = visibleSize(bx, rot);
            const vm = auto ? { t: auto.t * vis.h, b: auto.b * vis.h, l: auto.l * vis.w, r: auto.r * vis.w } : { ...crop };
            if (vm.t + vm.b > vis.h - 1 || vm.l + vm.r > vis.w - 1) throw new Error(`Page ${idx + 1} (${Math.round(vis.w)} × ${Math.round(vis.h)} pt) is smaller than the margins you chose.`);
            const m = unrotateMargins(vm, rot);
            const x = bx.x + m.left, y = bx.y + m.bottom;
            const w = bx.width - m.left - m.right, hh = bx.height - m.bottom - m.top;
            if (w < 1 || hh < 1) throw new Error(`Page ${idx + 1}: crop area is too small.`);
            page.setMediaBox(x, y, w, hh);
            page.setCropBox(x, y, w, hh);
            done++;
          }
          status.busy('Saving...', 1);
          const bytes = await doc.save();
          status.clear();
          resultBox.replaceChildren(results([{ name: `${baseName(file.name)}-cropped.pdf`, blob: pdfBlob(bytes), note: `${targets.length} page${targets.length > 1 ? 's' : ''} cropped` }]));
          resultBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } catch (e) {
          console.error(e);
          status.error(errorMessage(e));
        } finally {
          runBtn.disabled = false;
        }
      }

      area.append(h('div', { class: 'p2-layout' },
        viewer,
        h('div', { class: 'p2-side' },
          h('div', { class: 'card stack' },
            field('Crop mode', segmented([['manual', 'Manual'], ['auto', 'Auto-trim whitespace']], opts.mode, (v) => { opts.mode = v; showMode(); })),
            manualBox, autoNote,
            field('Apply to', segmented([['all', 'All pages'], ['current', 'This page'], ['range', 'Custom']], opts.apply, (v) => { opts.apply = v; showMode(); })),
            rangeField),
          runBtn, status.el, resultBox)));
      showMode();

      const onResize = () => { clearTimeout(onResize.t); onResize.t = setTimeout(() => go(cur), 200); };
      window.addEventListener('resize', onResize);
      await go(0);
      return () => { window.removeEventListener('resize', onResize); pdf.destroy(); };
    },
  });
}
