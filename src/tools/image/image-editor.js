import { h, dropzone, field, select, slider, button, createStatus, results, errorMessage } from '../../ui.js';
import { IMAGE_ACCEPT, decode, encode, outName, formatOf, availableFormats } from './_image-lib.js';
import { DEFAULTS, PRESETS, renderAdjusted } from './_image-filters.js';

const CONTROLS = [
  ['brightness', 'Brightness', 0, 200, '%'],
  ['contrast', 'Contrast', 0, 200, '%'],
  ['saturate', 'Saturation', 0, 300, '%'],
  ['hue', 'Hue', -180, 180, '°'],
  ['blur', 'Blur', 0, 40, 'px'],
  ['grayscale', 'Grayscale', 0, 100, '%'],
  ['sepia', 'Sepia', 0, 100, '%'],
  ['invert', 'Invert', 0, 100, '%'],
];

export async function mount(root) {
  const formats = await availableFormats(['jpg', 'png', 'webp', 'avif']);
  let dec = null, file = null, raf = 0;
  const status = createStatus();
  const wrap = h('div', { class: 'tool-work' });
  root.append(wrap);

  const start = () => {
    if (dec) { dec.close(); dec = null; }
    wrap.replaceChildren(dropzone({ accept: IMAGE_ACCEPT, label: 'Choose an image to edit', onFiles: ([f]) => load(f) }));
  };
  async function load(f) {
    try { const d = await decode(f); if (dec) dec.close(); dec = d; file = f; editor(); }
    catch (e) { start(); wrap.append(h('div', { class: 'status', 'data-kind': 'error' }, errorMessage(e))); }
  }

  function editor() {
    const W = dec.width, H = dec.height;
    const adj = { ...DEFAULTS };
    const o = { format: formats.some(([k]) => k === formatOf(file)) ? formatOf(file) : 'png', quality: 92 };
    // Preview source: downscaled once for responsive slider updates.
    const s = Math.min(1, 1000 / Math.max(W, H));
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(W * s)); small.height = Math.max(1, Math.round(H * s));
    small.getContext('2d').drawImage(dec.src, 0, 0, small.width, small.height);
    const stage = h('div', { class: 'ofa-img-stage' });
    let showOriginal = false;

    const draw = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const c = showOriginal ? small : renderAdjusted(small, small.width, small.height, adj, s);
        stage.replaceChildren(c === small ? cloneCanvas(small) : c);
      });
    };

    const sliders = {};
    const controls = CONTROLS.map(([k, label, min, max, unit]) => {
      const sl = slider(adj[k], { min, max, onChange: (v) => { adj[k] = v; draw(); }, format: (v) => `${v}${unit}` });
      sliders[k] = sl;
      return field(label, sl);
    });
    const setAll = (vals) => {
      Object.assign(adj, vals);
      for (const [k] of CONTROLS) {
        const r = sliders[k].querySelector('input');
        r.value = adj[k];
        sliders[k].querySelector('output').textContent = sliders[k].querySelector('output').textContent.replace(/^-?[\d.]+/, String(adj[k]));
      }
      draw();
    };

    const compare = button('Hold to compare', null, { variant: 'secondary', iconName: 'Eye', class: 'btn btn-secondary btn-sm' });
    const on = () => { showOriginal = true; draw(); }, off = () => { if (showOriginal) { showOriginal = false; draw(); } };
    compare.addEventListener('pointerdown', on);
    compare.addEventListener('pointerup', off);
    compare.addEventListener('pointerleave', off);

    const qField = field('Quality', slider(o.quality, { min: 10, max: 100, onChange: (v) => { o.quality = v; }, format: (v) => `${v}%` }));
    qField.hidden = o.format === 'png';
    const resBox = h('div');
    const saveBtn = button('Apply & download', async () => {
      saveBtn.disabled = true;
      status.busy('Applying adjustments at full resolution...');
      try {
        await new Promise((r) => setTimeout(r, 30));
        const c = renderAdjusted(dec.src, W, H, adj, 1);
        const blob = await encode(c, o.format, o.quality / 100);
        status.clear();
        resBox.replaceChildren(results([{ name: outName(file, o.format, '-edited'), blob, note: `${W}×${H}` }], { onReset: start }));
        resBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (e) { status.error(errorMessage(e)); } finally { saveBtn.disabled = false; }
    }, { iconName: 'Download', class: 'btn btn-primary btn-lg' });

    wrap.replaceChildren(
      h('div', { class: 'ofa-img-layout' },
        h('div', { class: 'card' },
          h('div', { class: 'ofa-img-headrow' }, h('h3', {}, file.name),
            h('span', { class: 'row', style: { alignItems: 'center' } }, compare, button('Change image', start, { variant: 'ghost', iconName: 'RefreshCw' }))),
          stage,
          h('div', { class: 'row', style: { marginTop: '12px' } },
            Object.keys(PRESETS).map((name) => button(name, () => setAll(PRESETS[name]), { variant: 'secondary', class: 'btn btn-secondary btn-sm' })))),
        h('div', { class: 'ofa-img-side' },
          h('div', { class: 'card stack' },
            h('div', { class: 'ofa-img-headrow', style: { marginBottom: 0 } }, h('h3', {}, 'Adjustments'), button('Reset', () => setAll(DEFAULTS), { variant: 'ghost', iconName: 'RotateCcw', class: 'btn btn-ghost btn-sm' })),
            ...controls,
            h('hr', { class: 'sep' }),
            field('Output format', select(formats, o.format, (v) => { o.format = v; qField.hidden = v === 'png'; })),
            qField),
          h('div', { class: 'run-row' }, saveBtn),
          status.el)),
      resBox);
    draw();
  }

  start();
  return () => { if (dec) dec.close(); cancelAnimationFrame(raf); };
}

function cloneCanvas(c) {
  const n = document.createElement('canvas');
  n.width = c.width; n.height = c.height;
  n.getContext('2d').drawImage(c, 0, 0);
  return n;
}
