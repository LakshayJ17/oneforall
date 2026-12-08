import { h, select, field, input, numberInput, colorInput, button, download, canvasToBlob } from '../../ui.js';
import { head, copyButton, debounce } from './_dev-common.js';

const PRESETS = [
  ['', 'Custom'], ['1920x1080', 'Full HD 1920×1080'], ['1280x720', 'HD 1280×720'], ['1200x630', 'Open Graph 1200×630'], ['1080x1080', 'Instagram post 1080×1080'],
  ['1080x1920', 'Story 1080×1920'], ['1500x500', 'X/Twitter header 1500×500'], ['820x312', 'Facebook cover 820×312'], ['728x90', 'Leaderboard ad 728×90'],
  ['300x250', 'Medium rectangle 300×250'], ['160x600', 'Skyscraper 160×600'], ['800x600', '800×600'], ['640x480', '640×480'], ['512x512', '512×512'], ['150x150', 'Avatar 150×150'],
];
const MAX = 8000;

function escXml(s) { return s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]); }

export function label(st) { return st.text.trim() ? st.text : `${st.w} × ${st.h}`; }
function autoFont(st) { return st.fontSize > 0 ? st.fontSize : Math.max(10, Math.round(Math.min(st.w / Math.max(4, label(st).length) * 1.5, st.h / 4))); }

export function makeSvg(st) {
  const fs = autoFont(st);
  const lines = label(st).split('\n');
  const lh = fs * 1.2;
  const y0 = st.h / 2 - ((lines.length - 1) * lh) / 2;
  const t = lines.map((l, i) => `<text x="50%" y="${(y0 + i * lh).toFixed(1)}" dominant-baseline="central" text-anchor="middle" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="${fs}" font-weight="600" fill="${st.fg}">${escXml(l)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${st.w}" height="${st.h}" viewBox="0 0 ${st.w} ${st.h}"><rect width="100%" height="100%" fill="${st.bg}"/>${t}</svg>`;
}

export function makeCanvas(st) {
  const c = document.createElement('canvas');
  c.width = st.w; c.height = st.h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = st.bg; ctx.fillRect(0, 0, st.w, st.h);
  const fs = autoFont(st);
  ctx.fillStyle = st.fg;
  ctx.font = `600 ${fs}px system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lines = label(st).split('\n');
  const lh = fs * 1.2;
  lines.forEach((l, i) => ctx.fillText(l, st.w / 2, st.h / 2 + (i - (lines.length - 1) / 2) * lh, st.w * 0.95));
  return c;
}

export async function makeBlob(st) {
  if (st.fmt === 'svg') return new Blob([makeSvg(st)], { type: 'image/svg+xml' });
  const type = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[st.fmt];
  return canvasToBlob(makeCanvas(st), type, 0.92);
}

export async function mount(root) {
  const st = { w: 1200, h: 630, bg: '#cccccc', fg: '#555555', text: '', fontSize: 0, fmt: 'png' };
  const img = h('img', { alt: 'Placeholder preview' });
  const prev = h('div', { class: 'dv-placeholder-preview' }, img);
  const err = h('div', { class: 'dv-err' });
  const svgCode = h('div', { class: 'dv-out', style: { maxHeight: '120px' } });
  let url = null;
  const wIn = numberInput(st.w, { min: 1, max: MAX, onChange: (v) => { st.w = v; presetSel.value = ''; upd(); } });
  const hIn = numberInput(st.h, { min: 1, max: MAX, onChange: (v) => { st.h = v; presetSel.value = ''; upd(); } });
  const presetSel = select(PRESETS, '1200x630', (v) => { if (!v) return; const [w, hh] = v.split('x').map(Number); st.w = w; st.h = hh; wIn.value = w; hIn.value = hh; upd(); });

  function valid() {
    if (!(Number.isInteger(st.w) && Number.isInteger(st.h)) || st.w < 1 || st.h < 1 || st.w > MAX || st.h > MAX) { err.textContent = `Width and height must be whole numbers from 1 to ${MAX}.`; return false; }
    err.textContent = ''; return true;
  }
  function upd() {
    if (!valid()) return;
    const svg = makeSvg(st);
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    img.src = url;
    svgCode.textContent = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
  const updD = debounce(upd, 120);

  root.append(h('div', { class: 'dv-split' },
    h('div', { class: 'dv-card' },
      field('Preset', presetSel),
      h('div', { class: 'grid2' }, field('Width (px)', wIn), field('Height (px)', hIn),
        field('Background', colorInput(st.bg, (v) => { st.bg = v; updD(); })), field('Text color', colorInput(st.fg, (v) => { st.fg = v; updD(); }))),
      field('Text', input({ placeholder: 'Defaults to "width × height"', oninput: (e) => { st.text = e.target.value.replace(/\\n/g, '\n'); updD(); } }), 'Use \\n for a line break.'),
      h('div', { class: 'grid2' },
        field('Font size (0 = auto)', numberInput(st.fontSize, { min: 0, max: 1000, onChange: (v) => { st.fontSize = v || 0; updD(); } })),
        field('Format', select([['png', 'PNG'], ['jpg', 'JPG'], ['webp', 'WEBP'], ['svg', 'SVG']], st.fmt, (v) => { st.fmt = v; }))),
      err,
      button('Download image', async () => { if (!valid()) return; download(await makeBlob(st), `placeholder-${st.w}x${st.h}.${st.fmt}`); }, { iconName: 'Download', class: 'btn btn-primary btn-lg' })),
    h('div', { class: 'dv-col' }, head('Preview'), prev, head('SVG data URI', copyButton(() => svgCode.textContent)), svgCode)));
  upd();
  return () => { if (url) URL.revokeObjectURL(url); };
}
