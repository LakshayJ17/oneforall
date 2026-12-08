import { h, field, select, slider, button, segmented, checkbox, colorInput, makeCanvas, icon } from '../../ui.js';
import { encode, outName, availableFormats } from './_image-lib.js';
import { shell, fileToCanvas, pointerPos, group } from './_image2-common.js';

export const FONTS = [
  ['impact', 'Impact (classic)', "Impact, Haettenschweiler, 'Arial Narrow Bold', 'Franklin Gothic Bold', 'Arial Black', sans-serif", 'normal'],
  ['arialblack', 'Arial Black', "'Arial Black', 'Helvetica Neue', Arial, sans-serif", '900'],
  ['helvetica', 'Helvetica Bold', "'Helvetica Neue', Helvetica, Arial, sans-serif", '700'],
  ['comic', 'Comic', "'Comic Sans MS', 'Comic Neue', 'Chalkboard SE', cursive", '700'],
  ['serif', 'Serif', "Georgia, 'Times New Roman', serif", '700'],
  ['mono', 'Monospace', "'Courier New', ui-monospace, monospace", '700'],
];
const fontOf = (k) => FONTS.find((f) => f[0] === k) || FONTS[0];

/** Wrap text into lines that fit maxW at the current ctx font. Honors explicit newlines. */
export function wrapLines(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(''); continue; }
    let line = '';
    for (const w of words) {
      const t = line ? `${line} ${w}` : w;
      if (ctx.measureText(t).width <= maxW || !line) line = t;
      else { out.push(line); line = w; }
    }
    out.push(line);
  }
  return out;
}

export async function mount(root) {
  const formats = await availableFormats(['jpg', 'png', 'webp']);
  const { cleanup } = shell(root, {
    label: 'Choose an image for your meme',
    onFiles: ([file], api) => editor(file, api, formats),
  });
  return cleanup;
}

async function editor(file, api, formats) {
  const img = await fileToCanvas(file, 24e6);
  const st = {
    font: 'impact', upper: true, auto: true, size: 10, color: '#ffffff', stroke: '#000000', strokeW: 8,
    style: 'classic', format: 'jpg',
    caps: [
      { text: 'TOP TEXT', anchor: 'top', cx: 0.5, y: 0.02 },
      { text: 'BOTTOM TEXT', anchor: 'bottom', cx: 0.5, y: 0.98 },
    ],
  };
  let layout = [];

  /** Render the meme to a canvas at `scale` of the output size. Returns caption hit boxes in canvas px. */
  function draw(canvas, scale) {
    const W = img.width, Hh = img.height;
    const bars = st.style === 'bars';
    const ctxM = makeCanvas(1, 1).getContext('2d');
    const [, , family, weight] = fontOf(st.font);
    const fontAt = (px) => `${weight} ${px}px ${family}`;
    const txt = (c) => (st.upper ? c.text.toUpperCase() : c.text);

    // Measure captions (at output scale).
    const measured = st.caps.map((c, i) => {
      const inBar = bars && (i === 0 || i === 1) && (c.anchor === 'top' || c.anchor === 'bottom');
      const maxW = W * 0.94;
      const maxH = inBar ? Hh * 0.3 : Hh * 0.28;
      let size = st.auto ? Math.max(12, W * 0.11) : (W * st.size) / 100;
      let lines;
      for (;;) {
        ctxM.font = fontAt(size);
        lines = txt(c).trim() ? wrapLines(ctxM, txt(c), maxW) : [];
        const tooWide = lines.some((l) => ctxM.measureText(l).width > maxW);
        if (!st.auto || size <= 10 || (lines.length * size * 1.12 <= maxH && !tooWide)) break;
        size *= 0.92;
      }
      return { c, i, size, lines, inBar, blockH: lines.length * size * 1.12 };
    });
    const topBar = bars ? Math.max(0, ...measured.filter((m) => m.inBar && m.c.anchor === 'top' && m.lines.length).map((m) => m.blockH + m.size * 0.6)) : 0;
    const botBar = bars ? Math.max(0, ...measured.filter((m) => m.inBar && m.c.anchor === 'bottom' && m.lines.length).map((m) => m.blockH + m.size * 0.6)) : 0;
    const OW = W, OH = Hh + topBar + botBar;
    canvas.width = Math.max(1, Math.round(OW * scale));
    canvas.height = Math.max(1, Math.round(OH * scale));
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, OW, OH);
    ctx.drawImage(img, 0, topBar, W, Hh);
    const boxes = [];
    for (const m of measured) {
      if (!m.lines.length) { boxes.push(null); continue; }
      const { c, size, lines, blockH } = m;
      let top;
      if (m.inBar) top = c.anchor === 'top' ? (topBar - blockH) / 2 : topBar + Hh + (botBar - blockH) / 2;
      else if (c.anchor === 'top') top = topBar + c.y * Hh;
      else if (c.anchor === 'bottom') top = topBar + c.y * Hh - blockH;
      else top = topBar + c.y * Hh - blockH / 2;
      const cx = m.inBar ? OW / 2 : c.cx * OW;
      ctx.font = fontAt(size);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      let maxLW = 0;
      lines.forEach((l, li) => {
        const y = top + li * size * 1.12 + size * 0.04;
        maxLW = Math.max(maxLW, ctx.measureText(l).width);
        if (m.inBar) { ctx.fillStyle = '#000'; ctx.fillText(l, cx, y); return; }
        if (st.strokeW > 0) { ctx.strokeStyle = st.stroke; ctx.lineWidth = (size * st.strokeW) / 100 * 2; ctx.strokeText(l, cx, y); }
        ctx.fillStyle = st.color;
        ctx.fillText(l, cx, y);
      });
      boxes.push(m.inBar ? null : { x: (cx - maxLW / 2) * scale, y: top * scale, w: maxLW * scale, h: blockH * scale, i: m.i, topBar });
    }
    ctx.restore();
    return boxes;
  }

  const view = makeCanvas(10, 10);
  const stage = h('div', { class: 'i2-stage' }, h('div', { class: 'i2-canvaswrap' }, view));
  const previewScale = () => Math.min(1, 1000 / Math.max(img.width, img.height));
  const render = () => { layout = draw(view, previewScale()); };

  // Drag captions on the preview.
  let drag = null;
  view.addEventListener('pointerdown', (e) => {
    const [x, y] = pointerPos(view, e);
    const hit = [...layout].reverse().find((b) => b && x >= b.x - 8 && x <= b.x + b.w + 8 && y >= b.y - 8 && y <= b.y + b.h + 8);
    if (!hit) return;
    const s = previewScale();
    drag = { i: hit.i, dx: x - (hit.x + hit.w / 2), dy: y - (hit.y + hit.h / 2), s, topBar: hit.topBar };
    view.setPointerCapture(e.pointerId);
    view.style.cursor = 'grabbing';
  });
  view.addEventListener('pointermove', (e) => {
    const [x, y] = pointerPos(view, e);
    if (!drag) {
      view.style.cursor = layout.some((b) => b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) ? 'grab' : 'default';
      return;
    }
    const c = st.caps[drag.i];
    c.anchor = 'center';
    c.cx = Math.min(1, Math.max(0, (x - drag.dx) / drag.s / img.width));
    c.y = Math.min(1, Math.max(0, ((y - drag.dy) / drag.s - drag.topBar) / img.height));
    render();
  });
  const end = () => { drag = null; view.style.cursor = 'default'; };
  view.addEventListener('pointerup', end);
  view.addEventListener('pointercancel', end);

  const capsBox = h('div', { class: 'stack' });
  function renderCaps() {
    capsBox.replaceChildren(...st.caps.map((c, i) => h('div', { class: 'i2-row' },
      h('textarea', { class: 'textarea prose i2-grow', rows: 2, style: { minHeight: '56px' }, placeholder: `Text ${i + 1}`, value: c.text, 'aria-label': `Caption ${i + 1}`,
        oninput: (e) => { c.text = e.target.value; render(); } }),
      i > 1 ? h('button', { type: 'button', class: 'icon-btn danger', title: 'Remove caption', onclick: () => { st.caps.splice(i, 1); renderCaps(); render(); } }, icon('X', 16)) : null)));
  }
  renderCaps();
  const sizeField = field('Text size', slider(st.size, { min: 3, max: 25, onChange: (v) => { st.size = v; render(); }, format: (v) => `${v}%` }));
  sizeField.hidden = st.auto;

  api.layout(h('div', {}, stage, h('p', { class: 'i2-hint', style: { marginTop: '8px' } }, 'Drag text on the image to move it.')), [
    h('div', { class: 'panel stack' },
      h('div', { class: 'panel-head', style: { marginBottom: 0 } }, h('h3', {}, 'Captions'),
        button('Add text', () => { st.caps.push({ text: 'MORE TEXT', anchor: 'center', cx: 0.5, y: 0.5 }); renderCaps(); render(); }, { variant: 'ghost', iconName: 'Plus', class: 'btn btn-ghost btn-sm' })),
      capsBox,
      group('Style', segmented([['classic', 'On image'], ['bars', 'White bars']], st.style, (v) => { st.style = v; render(); })),
      field('Font', select(FONTS.map(([k, l]) => [k, l]), st.font, (v) => { st.font = v; render(); })),
      checkbox('UPPERCASE', st.upper, (v) => { st.upper = v; render(); }),
      checkbox('Auto-fit text size', st.auto, (v) => { st.auto = v; sizeField.hidden = v; render(); }),
      sizeField,
      h('div', { class: 'grid2' },
        group('Text color', colorInput(st.color, (v) => { st.color = v; render(); })),
        group('Outline color', colorInput(st.stroke, (v) => { st.stroke = v; render(); }))),
      field('Outline width', slider(st.strokeW, { min: 0, max: 20, onChange: (v) => { st.strokeW = v; render(); }, format: (v) => (v ? `${v}` : 'None') }))),
    h('div', { class: 'panel stack' },
      field('Format', select(formats, st.format, (v) => { st.format = v; })),
      button('Download meme', () => api.run(async () => {
        const c = makeCanvas(1, 1);
        draw(c, 1);
        const blob = await encode(c, st.format, 0.92);
        return [{ name: outName(file, st.format, '-meme'), blob, note: `${c.width}×${c.height}` }];
      }), { iconName: 'Download', class: 'btn btn-primary btn-lg' })),
  ]);
  // Make sure web fonts that might be used (system fonts) are ready before the first paint.
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  render();
}

