import { h, field, button, slider, colorInput, makeCanvas, canvasToBlob } from '../../ui.js';
import { shell, fileToCanvas, previewCanvas } from './_image2-common.js';
import { outName } from './_image-lib.js';

function drawGrid(source, divisions, color, opacity, blank) {
  const canvas = makeCanvas(source.width, source.height);
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  if (blank) { ctx.fillStyle = 'white'; ctx.fillRect(0, 0, width, height); }
  else ctx.drawImage(source, 0, 0, width, height);
  const step = Math.max(width, height) / divisions;
  ctx.strokeStyle = blank ? '#555555' : color;
  ctx.globalAlpha = blank ? 0.7 : opacity / 100;
  ctx.lineWidth = Math.max(1, Math.max(width, height) / 750);
  ctx.beginPath();
  for (let i = 1; i < divisions; i++) {
    const at = i * step;
    if (at < width) { ctx.moveTo(at, 0); ctx.lineTo(at, height); }
    if (at < height) { ctx.moveTo(0, at); ctx.lineTo(width, at); }
  }
  ctx.stroke();
  return canvas;
}

export async function mount(root) {
  const { cleanup } = shell(root, { label: 'Choose a reference photo', hint: 'Overlay a square grid and export a matching blank drawing guide.', onFiles: async ([file], api) => {
    const source = await fileToCanvas(file, 36e6);
    const preview = previewCanvas(source, 1000);
    const stage = h('div', { class: 'i2-stage' });
    let divisions = 8, color = '#242424', opacity = 70;
    const redraw = () => stage.replaceChildren(drawGrid(preview, divisions, color, opacity, false));
    function exportGrid(blank) {
      return api.run(async () => {
        const canvas = drawGrid(source, divisions, color, opacity, blank);
        return [{ name: outName(file, 'png', blank ? '-blank-grid' : '-reference-grid'), blob: await canvasToBlob(canvas, 'image/png'), note: canvas.width + ' × ' + canvas.height }];
      });
    }
    const divisionsControl = slider(divisions, { min: 2, max: 40, onChange: (v) => { divisions = v; redraw(); } });
    divisionsControl.querySelector('input').setAttribute('aria-label', 'Squares along longest edge');
    const opacityControl = slider(opacity, { min: 10, max: 100, onChange: (v) => { opacity = v; redraw(); }, format: (v) => v + '%' });
    opacityControl.querySelector('input').setAttribute('aria-label', 'Line opacity');
    api.layout(stage, [h('div', { class: 'panel stack' },
      field('Squares along longest edge', divisionsControl),
      field('Line colour', colorInput(color, (v) => { color = v; redraw(); })),
      field('Line opacity', opacityControl),
      h('p', { class: 'i2-hint' }, 'Output size: ' + source.width + ' × ' + source.height + ' px. A partial row or column preserves the photo’s proportions.'),
      button('Export gridded photo', () => exportGrid(false), { iconName: 'Download' }),
      button('Export blank grey grid', () => exportGrid(true), { variant: 'secondary' }))]);
    redraw();
  } });
  return cleanup;
}
