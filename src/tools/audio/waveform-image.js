import { h, field, segmented, slider, numberInput, colorInput, checkbox, select, button, dropzone, createStatus, results, errorMessage, baseName, canvasToBlob } from '../../ui.js';
import { MEDIA_ACCEPT } from '../video/_media-common.js';
import { decodeAudio, note } from './_audio2-common.js';

/** Peak (max |x|) and RMS per column for the selected channel(s). */
function analyze(ab, columns, channel) {
  const chans = [];
  if (channel === 'left' || ab.numberOfChannels === 1) chans.push(ab.getChannelData(0));
  else if (channel === 'right') chans.push(ab.getChannelData(1));
  else for (let c = 0; c < ab.numberOfChannels; c++) chans.push(ab.getChannelData(c));
  const len = ab.length;
  const peaks = new Float32Array(columns);
  const rms = new Float32Array(columns);
  for (let c = 0; c < columns; c++) {
    const a = Math.floor((c / columns) * len);
    const b = Math.max(a + 1, Math.floor(((c + 1) / columns) * len));
    let m = 0, sq = 0, cnt = 0;
    for (const d of chans) for (let i = a; i < b; i++) { const v = Math.abs(d[i]); if (v > m) m = v; sq += v * v; cnt++; }
    peaks[c] = m; rms[c] = Math.sqrt(sq / Math.max(1, cnt));
  }
  return { peaks, rms };
}

export async function mount(root) {
  const s = { width: 1600, height: 300, style: 'bars', bar: 4, gap: 2, radius: true, color: '#7c3aed', color2: '#db2777', gradient: true, bg: '#ffffff', transparent: true, normalize: true, channel: 'mix', metric: 'peak' };
  let ab = null;
  let file = null;
  const status = createStatus();
  const out = h('div');
  const canvas = h('canvas');
  const left = h('div', { class: 'stack' });

  function geometry() {
    const W = Math.max(50, Math.min(8000, Math.round(s.width)));
    const H = Math.max(20, Math.min(4000, Math.round(s.height)));
    const cols = s.style === 'bars' ? Math.max(1, Math.floor((W + s.gap) / (s.bar + s.gap))) : W;
    return { W, H, cols };
  }
  function data(cols) {
    const { peaks, rms } = analyze(ab, cols, s.channel);
    const v = s.metric === 'rms' ? rms : peaks;
    let max = 0;
    for (const x of v) if (x > max) max = x;
    const k = s.normalize && max > 0 ? 1 / max : 1;
    return Array.from(v, (x) => Math.min(1, x * k));
  }

  function draw() {
    if (!ab) return;
    const { W, H, cols } = geometry();
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    if (!s.transparent) { ctx.fillStyle = s.bg; ctx.fillRect(0, 0, W, H); }
    let fill = s.color;
    if (s.gradient) { const g = ctx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, s.color); g.addColorStop(1, s.color2); fill = g; }
    ctx.fillStyle = fill; ctx.strokeStyle = fill;
    const v = data(cols);
    const mid = H / 2;
    if (s.style === 'bars') {
      for (let i = 0; i < cols; i++) {
        const bh = Math.max(2, v[i] * H * 0.96);
        const x = i * (s.bar + s.gap);
        const y = mid - bh / 2;
        if (s.radius && ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, s.bar, bh, Math.min(s.bar / 2, bh / 2)); ctx.fill(); } else ctx.fillRect(x, y, s.bar, bh);
      }
    } else if (s.style === 'mirror') {
      ctx.beginPath(); ctx.moveTo(0, mid);
      for (let i = 0; i < cols; i++) ctx.lineTo(i, mid - (v[i] * H * 0.48));
      for (let i = cols - 1; i >= 0; i--) ctx.lineTo(i, mid + (v[i] * H * 0.48));
      ctx.closePath(); ctx.fill();
    } else if (s.style === 'bottom') {
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let i = 0; i < cols; i++) ctx.lineTo(i, H - v[i] * H * 0.96);
      ctx.lineTo(cols - 1, H); ctx.closePath(); ctx.fill();
    } else {
      ctx.lineWidth = Math.max(1, s.bar / 2); ctx.lineJoin = 'round';
      // Outline: upper and lower envelope.
      for (const sign of [-1, 1]) {
        ctx.beginPath();
        for (let i = 0; i < cols; i++) { const y = mid + sign * v[i] * H * 0.47; i ? ctx.lineTo(i, y) : ctx.moveTo(i, y); }
        ctx.stroke();
      }
    }
  }

  function svg() {
    const { W, H, cols } = geometry();
    const v = data(cols);
    const mid = H / 2;
    const f = (n) => Number(n.toFixed(2));
    let body = '';
    const fillRef = s.gradient ? 'url(#g)' : s.color;
    const defs = s.gradient ? `<defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${s.color}"/><stop offset="1" stop-color="${s.color2}"/></linearGradient></defs>` : '';
    if (s.style === 'bars') {
      const rects = [];
      for (let i = 0; i < cols; i++) {
        const bh = Math.max(2, v[i] * H * 0.96);
        const r = s.radius ? ` rx="${f(Math.min(s.bar / 2, bh / 2))}"` : '';
        rects.push(`<rect x="${f(i * (s.bar + s.gap))}" y="${f(mid - bh / 2)}" width="${s.bar}" height="${f(bh)}"${r}/>`);
      }
      body = `<g fill="${fillRef}">${rects.join('')}</g>`;
    } else if (s.style === 'mirror' || s.style === 'bottom') {
      const pts = [];
      if (s.style === 'mirror') {
        for (let i = 0; i < cols; i++) pts.push(`${i},${f(mid - v[i] * H * 0.48)}`);
        for (let i = cols - 1; i >= 0; i--) pts.push(`${i},${f(mid + v[i] * H * 0.48)}`);
      } else {
        pts.push(`0,${H}`);
        for (let i = 0; i < cols; i++) pts.push(`${i},${f(H - v[i] * H * 0.96)}`);
        pts.push(`${cols - 1},${H}`);
      }
      body = `<polygon fill="${fillRef}" points="${pts.join(' ')}"/>`;
    } else {
      body = [-1, 1].map((sign) => {
        const pts = [];
        for (let i = 0; i < cols; i++) pts.push(`${i},${f(mid + sign * v[i] * H * 0.47)}`);
        return `<polyline fill="none" stroke="${fillRef}" stroke-width="${Math.max(1, s.bar / 2)}" stroke-linejoin="round" points="${pts.join(' ')}"/>`;
      }).join('');
    }
    const bg = s.transparent ? '' : `<rect width="100%" height="100%" fill="${s.bg}"/>`;
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}${bg}${body}</svg>\n`;
  }

  let timer = 0;
  const redraw = () => { clearTimeout(timer); timer = setTimeout(draw, 30); };
  const set = (k) => (v) => { s[k] = v; redraw(); };

  const barOpts = h('div', { class: 'grid2' },
    field('Bar width (px)', numberInput(s.bar, { min: 1, max: 40, onChange: (v) => { if (v >= 1) set('bar')(v); } })),
    field('Gap (px)', numberInput(s.gap, { min: 0, max: 40, onChange: (v) => { if (v >= 0) set('gap')(v); } })));
  const roundChk = checkbox('Rounded bars', s.radius, set('radius'));
  const bgColor = colorInput(s.bg, set('bg'));
  const color2 = colorInput(s.color2, set('color2'));
  const syncVis = () => { barOpts.hidden = s.style !== 'bars'; roundChk.hidden = s.style !== 'bars'; bgColor.disabled = s.transparent; color2.disabled = !s.gradient; };

  const controls = h('div', { class: 'card stack' },
    field('Style', segmented([['bars', 'Bars'], ['mirror', 'Mirrored'], ['bottom', 'Bottom'], ['line', 'Line']], s.style, (v) => { s.style = v; syncVis(); redraw(); })),
    h('div', { class: 'grid2' },
      field('Width (px)', numberInput(s.width, { min: 50, max: 8000, onChange: (v) => { if (v >= 50) set('width')(v); } })),
      field('Height (px)', numberInput(s.height, { min: 20, max: 4000, onChange: (v) => { if (v >= 20) set('height')(v); } }))),
    barOpts, roundChk,
    h('div', { class: 'a2-row' }, field('Color', colorInput(s.color, set('color'))), checkbox('Gradient to', s.gradient, (v) => { s.gradient = v; syncVis(); redraw(); }), color2),
    h('div', { class: 'a2-row' }, checkbox('Transparent background', s.transparent, (v) => { s.transparent = v; syncVis(); redraw(); }), bgColor),
    h('div', { class: 'grid2' },
      field('Channel', select([['mix', 'All channels'], ['left', 'Left'], ['right', 'Right']], s.channel, set('channel'))),
      field('Measure', select([['peak', 'Peak (classic)'], ['rms', 'RMS (smoother)']], s.metric, set('metric')))),
    checkbox('Normalize (fill the height)', s.normalize, set('normalize')),
    h('div', { class: 'a2-actions' },
      button('Download PNG', async () => { try { const b = await canvasToBlob(canvas, 'image/png'); out.replaceChildren(results([{ name: `${baseName(file.name)}-waveform.png`, blob: b }])); } catch (e) { status.error(errorMessage(e)); } }, { iconName: 'Download' }),
      button('Download SVG', () => { const b = new Blob([svg()], { type: 'image/svg+xml' }); out.replaceChildren(results([{ name: `${baseName(file.name)}-waveform.svg`, blob: b }])); }, { variant: 'secondary', iconName: 'Download' })));

  const dz = dropzone({ accept: MEDIA_ACCEPT, label: 'Choose an audio file', hint: 'MP3, WAV, M4A, OGG, FLAC... or a video.', onFiles: ([f]) => load(f) });
  left.append(dz);
  root.append(left, status.el, out);

  async function load(f) {
    file = f;
    status.busy('Decoding audio...');
    out.replaceChildren();
    try {
      ab = await decodeAudio(f, (x) => status.busy(x));
      status.clear();
      left.replaceChildren(h('div', { class: 'work-grid' },
        h('div', { class: 'stack' },
          h('div', { class: 'panel-head' }, h('h3', {}, f.name), button('Change file', () => { ab = null; left.replaceChildren(dz); out.replaceChildren(); }, { variant: 'ghost', iconName: 'RefreshCw' })),
          h('div', { class: 'a2-canvas-wrap' }, canvas),
          note('Preview is scaled to fit; the download uses the exact width and height you set.')),
        controls));
      syncVis();
      draw();
    } catch (e) {
      status.error(errorMessage(e));
    }
  }
  return () => clearTimeout(timer);
}
