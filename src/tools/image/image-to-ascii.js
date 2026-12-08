import { h, field, select, slider, button, checkbox, input, makeCanvas, canvasToBlob, baseName } from '../../ui.js';
import { copyText } from './_image-lib.js';
import { shell, fileToCanvas, group } from './_image2-common.js';

// Charsets ordered from "light" (low ink) to "dark" (high ink).
const CHARSETS = {
  standard: ' .:-=+*#%@',
  detailed: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
  blocks: ' ░▒▓█',
  simple: ' .oO@',
  binary: ' 01',
  dots: ' ⠁⠃⠇⠏⠟⠿⡿⣿',
};

/** Convert an image canvas to ASCII. Returns { lines: string[], colors: [[r,g,b]...] per char }. */
export function toAscii(src, { width = 100, chars = CHARSETS.standard, invert = false, aspect = 0.5, contrast = 0 } = {}) {
  const cols = Math.max(4, Math.min(600, Math.round(width)));
  const rows = Math.max(1, Math.round((src.height / src.width) * cols * aspect));
  const c = makeCanvas(cols, rows);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cols, rows);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, cols, rows);
  const d = ctx.getImageData(0, 0, cols, rows).data;
  const set = [...chars];
  const n = set.length;
  const k = (259 * (contrast + 255)) / (255 * (259 - contrast));
  const lines = [], colors = [];
  for (let y = 0; y < rows; y++) {
    let line = '';
    const rowCols = [];
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      let lum = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      lum = Math.max(0, Math.min(255, k * (lum - 128) + 128));
      // Dark pixels → dense chars (for dark text on a light background).
      let t = 1 - lum / 255;
      if (invert) t = 1 - t;
      line += set[Math.min(n - 1, Math.round(t * (n - 1)))];
      rowCols.push([d[i], d[i + 1], d[i + 2]]);
    }
    lines.push(line);
    colors.push(rowCols);
  }
  return { lines, colors, cols, rows };
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function mount(root) {
  const { cleanup } = shell(root, {
    label: 'Choose an image',
    onFiles: ([file], api) => editor(file, api),
  });
  return cleanup;
}

async function editor(file, api) {
  const src = await fileToCanvas(file, 16e6);
  const st = { width: 100, set: 'standard', custom: '', invert: false, color: false, contrast: 20, dark: true, fontSize: 8 };
  let res = null;
  const pre = h('pre', { class: 'i2-ascii' });
  const chars = () => (st.set === 'custom' ? (st.custom.length >= 2 ? st.custom : ' #') : CHARSETS[st.set]);
  function render() {
    res = toAscii(src, { width: st.width, chars: chars(), invert: st.dark ? !st.invert : st.invert, contrast: st.contrast });
    pre.classList.toggle('light', !st.dark);
    pre.style.fontSize = `${st.fontSize}px`;
    if (st.color) pre.innerHTML = colorHtml(res);
    else pre.textContent = res.lines.join('\n');
  }
  const colorHtml = (r) => r.lines.map((l, y) => [...l].map((ch, x) => { const [cr, cg, cb] = r.colors[y][x]; return `<span style="color:rgb(${cr},${cg},${cb})">${esc(ch)}</span>`; }).join('')).join('\n');
  const customIn = input({ value: st.custom, placeholder: 'Light → dark, e.g.  .:*#', oninput: (e) => { st.custom = e.target.value; render(); } });
  customIn.hidden = true;

  const text = () => res.lines.join('\n');
  function htmlDoc() {
    const bg = st.dark ? '#0b0b10' : '#ffffff', fg = st.dark ? '#e8e8f0' : '#111111';
    const body = st.color ? colorHtml(res) : esc(text());
    return `<!DOCTYPE html>\n<html><head><meta charset="utf-8"><title>${esc(baseName(file.name))} ASCII art</title>\n<style>body{margin:0;background:${bg};}pre{margin:16px;font:${st.fontSize}px/1 ui-monospace,Menlo,Consolas,monospace;color:${fg};}</style></head>\n<body><pre>${body}</pre></body></html>\n`;
  }
  async function png() {
    const fs = 14, cw = fs * 0.6, lh = fs;
    const c = makeCanvas(res.cols * cw + 24, res.rows * lh + 24);
    const ctx = c.getContext('2d');
    ctx.fillStyle = st.dark ? '#0b0b10' : '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.font = `${fs}px ui-monospace, Menlo, Consolas, monospace`;
    ctx.textBaseline = 'top';
    res.lines.forEach((l, y) => [...l].forEach((ch, x) => {
      if (ch === ' ') return;
      const [r, g, b] = res.colors[y][x];
      ctx.fillStyle = st.color ? `rgb(${r},${g},${b})` : st.dark ? '#e8e8f0' : '#111111';
      ctx.fillText(ch, 12 + x * cw, 12 + y * lh);
    }));
    return canvasToBlob(c, 'image/png');
  }

  const copyBtn = button('Copy text', (e) => copyText(text(), e.currentTarget), { variant: 'secondary', iconName: 'Copy' });
  api.layout(pre, [
    h('div', { class: 'panel stack' },
      field('Width (characters)', slider(st.width, { min: 20, max: 300, onChange: (v) => { st.width = v; render(); }, format: (v) => `${v}` })),
      field('Characters', select([['standard', 'Standard  .:-=+*#%@'], ['detailed', 'Detailed (70 levels)'], ['blocks', 'Blocks ░▒▓█'], ['simple', 'Simple .oO@'], ['binary', 'Binary 01'], ['dots', 'Braille dots'], ['custom', 'Custom...']], st.set, (v) => { st.set = v; customIn.hidden = v !== 'custom'; render(); })),
      customIn,
      field('Contrast', slider(st.contrast, { min: -100, max: 150, onChange: (v) => { st.contrast = v; render(); }, format: (v) => `${v}` })),
      field('Preview font size', slider(st.fontSize, { min: 4, max: 16, onChange: (v) => { st.fontSize = v; render(); }, format: (v) => `${v}px` })),
      checkbox('Dark background', st.dark, (v) => { st.dark = v; render(); }),
      checkbox('Invert', st.invert, (v) => { st.invert = v; render(); }),
      checkbox('Color (HTML/PNG)', st.color, (v) => { st.color = v; render(); })),
    h('div', { class: 'panel stack' },
      copyBtn,
      group('Download', h('div', { class: 'i2-row' },
        button('.txt', () => api.show([{ name: `${baseName(file.name)}-ascii.txt`, blob: new Blob([text() + '\n'], { type: 'text/plain;charset=utf-8' }), note: `${res.cols}×${res.rows} characters` }]), { variant: 'secondary', iconName: 'FileText' }),
        button('.html', () => api.show([{ name: `${baseName(file.name)}-ascii.html`, blob: new Blob([htmlDoc()], { type: 'text/html;charset=utf-8' }) }]), { variant: 'secondary', iconName: 'FileCode' }),
        button('.png', async () => api.show([{ name: `${baseName(file.name)}-ascii.png`, blob: await png() }]), { variant: 'secondary', iconName: 'Image' })))),
  ], { wide: true });
  render();
}
