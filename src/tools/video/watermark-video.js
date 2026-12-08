import { h, field, select, slider, checkbox, colorInput, extOf, loadImage, makeCanvas, canvasToBlob } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, videoArgs, outName, getDuration, parseTime, timeStr } from './_media-common.js';
import { mediaStage, textPng, positionPicker, placeAt, clamp } from './_video2-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

const FONTS = [
  ['Inter, Arial, Helvetica, sans-serif', 'Sans-serif'],
  ['Georgia, "Times New Roman", serif', 'Serif'],
  ['"Courier New", ui-monospace, monospace', 'Monospace'],
  ['Impact, "Arial Black", sans-serif', 'Impact'],
  ['"Comic Sans MS", "Comic Neue", cursive', 'Casual'],
  ['"Brush Script MT", "Segoe Script", cursive', 'Script'],
];

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: {
      useText: true, text: '© My Channel', font: FONTS[0][0], sizePct: 6, color: '#ffffff', opacity: 0.85, bold: true, outline: true, box: false, boxColor: '#000000', boxOpacity: 0.5,
      useLogo: false, logo: null, logoPct: 18, logoOpacity: 0.9,
      timed: false, from: 0, to: null, quality: 'high',
    },
    actionLabel: 'Add watermark',
    options(state, ctx) {
      const s = state.opts;
      const f = state.files[0];
      if (s.forFile !== f) { s.forFile = f; s.layers = { text: { pos: 'br', x: null, y: null }, logo: { pos: 'tl', x: null, y: null } }; s.to = null; }
      const stage = mediaStage(f, ctx.preview, ctx.bag);
      const els = { text: h('div', { class: 'v2-wm', hidden: true }, h('img', { alt: '' })), logo: h('div', { class: 'v2-wm', hidden: true }, h('img', { alt: '' })) };
      const urls = {};
      ctx.bag.push(() => Object.values(urls).forEach((u) => u && URL.revokeObjectURL(u)));
      let src = null;
      let margin = 0;
      const pickers = {};

      const layout = () => {
        if (!src) return;
        const c = stage.contentRect();
        const k = c.width / src.w;
        for (const key of ['text', 'logo']) {
          const L = s.layers[key];
          const e = els[key];
          if (!L.png || !(key === 'text' ? s.useText : s.useLogo && s.logo)) { e.hidden = true; continue; }
          if (L.x == null) Object.assign(L, placeAt(L.pos, src.w, src.h, L.png.w, L.png.h, margin));
          L.x = clamp(L.x, 0, Math.max(0, src.w - L.png.w));
          L.y = clamp(L.y, 0, Math.max(0, src.h - L.png.h));
          e.hidden = false;
          Object.assign(e.style, { left: `${c.left + L.x * k}px`, top: `${c.top + L.y * k}px`, width: `${L.png.w * k}px`, height: `${L.png.h * k}px` });
        }
      };

      const render = async (key) => {
        if (!src) return;
        const L = s.layers[key];
        try {
          if (key === 'text') {
            if (!s.useText || !s.text.trim()) { L.png = null; layout(); return; }
            L.png = await textPng({ text: s.text, size: (s.sizePct / 100) * src.h, font: s.font, bold: s.bold, color: s.color, opacity: s.opacity, outline: s.outline ? 'rgba(0,0,0,0.85)' : '', bg: s.box ? s.boxColor : '', bgOpacity: s.boxOpacity });
          } else {
            if (!s.useLogo || !s.logo) { L.png = null; layout(); return; }
            const img = await loadImage(s.logo);
            const w = Math.max(2, Math.round((s.logoPct / 100) * src.w / 2) * 2);
            const hh = Math.max(2, Math.round((img.naturalHeight / img.naturalWidth) * w / 2) * 2);
            const c = makeCanvas(w, hh);
            const cx = c.getContext('2d');
            cx.globalAlpha = s.logoOpacity;
            cx.drawImage(img, 0, 0, w, hh);
            L.png = { blob: await canvasToBlob(c, 'image/png'), w, h: hh };
          }
          if (urls[key]) URL.revokeObjectURL(urls[key]);
          urls[key] = URL.createObjectURL(L.png.blob);
          els[key].firstChild.src = urls[key];
          if (L.pos) { L.x = null; }
          layout();
        } catch (e) { L.png = null; layout(); }
      };
      let timers = {};
      const rerender = (key) => { clearTimeout(timers[key]); timers[key] = setTimeout(() => render(key), 120); };

      // Dragging a layer switches it to a custom position.
      for (const key of ['text', 'logo']) {
        const e = els[key];
        e.addEventListener('pointerdown', (ev) => {
          ev.preventDefault();
          const L = s.layers[key];
          const c = stage.contentRect();
          const k = c.width / src.w;
          const sx = ev.clientX; const sy = ev.clientY; const ox = L.x; const oy = L.y;
          e.setPointerCapture(ev.pointerId);
          const move = (m) => { L.pos = null; pickers[key] && pickers[key].clear(); L.x = ox + (m.clientX - sx) / k; L.y = oy + (m.clientY - sy) / k; layout(); };
          const up = () => { e.removeEventListener('pointermove', move); e.removeEventListener('pointerup', up); };
          e.addEventListener('pointermove', move);
          e.addEventListener('pointerup', up);
        });
      }

      stage.ready.then(({ w, h: hh }) => {
        src = { w, h: hh };
        s.src = src;
        margin = Math.round(Math.min(w, hh) * 0.03);
        stage.overlay.append(els.logo, els.text);
        const ro = new ResizeObserver(layout);
        ro.observe(stage.el);
        ctx.bag.push(() => ro.disconnect());
        render('text'); render('logo');
      });
      ctx.preview.ready.then((i) => { s.duration = i.duration; if (s.to == null && Number.isFinite(i.duration)) { s.to = i.duration; toIn.value = timeStr(i.duration); } });

      const setPos = (key) => (v) => { const L = s.layers[key]; L.pos = v; L.x = null; layout(); };
      pickers.text = positionPicker(s.layers.text.pos, setPos('text'));
      pickers.logo = positionPicker(s.layers.logo.pos, setPos('logo'));

      const textBox = h('div', { class: 'stack' },
        field('Text', h('textarea', { class: 'textarea prose', rows: 2, style: { minHeight: '60px' }, value: s.text, oninput: (e) => { s.text = e.target.value; rerender('text'); } })),
        h('div', { class: 'grid2' },
          field('Font', select(FONTS, s.font, (v) => { s.font = v; rerender('text'); })),
          field('Size (% of video height)', slider(s.sizePct, { min: 2, max: 25, step: 0.5, format: (v) => `${v}%`, onChange: (v) => { s.sizePct = v; rerender('text'); } }))),
        h('div', { class: 'v2-row' },
          field('Color', colorInput(s.color, (v) => { s.color = v; rerender('text'); })),
          field('Opacity', slider(s.opacity, { min: 0.1, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%`, onChange: (v) => { s.opacity = v; rerender('text'); } }))),
        h('div', { class: 'v2-row' },
          checkbox('Bold', s.bold, (v) => { s.bold = v; rerender('text'); }),
          checkbox('Outline', s.outline, (v) => { s.outline = v; rerender('text'); }),
          checkbox('Background box', s.box, (v) => { s.box = v; boxOpts.hidden = !v; rerender('text'); })),
        (() => { const b = h('div', { class: 'v2-row' }, field('Box color', colorInput(s.boxColor, (v) => { s.boxColor = v; rerender('text'); })), field('Box opacity', slider(s.boxOpacity, { min: 0.1, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%`, onChange: (v) => { s.boxOpacity = v; rerender('text'); } }))); return b; })(),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Text position (or drag it on the video)'), pickers.text));
      const boxOpts = textBox.children[4];
      boxOpts.hidden = !s.box;
      textBox.hidden = !s.useText;

      const logoInput = h('input', { type: 'file', accept: 'image/*', class: 'input', style: { paddingTop: '8px' }, onchange: (e) => { s.logo = e.target.files[0] || null; rerender('logo'); } });
      const logoBox = h('div', { class: 'stack' },
        field('Logo image (PNG with transparency works best)', logoInput),
        h('div', { class: 'grid2' },
          field('Logo width (% of video width)', slider(s.logoPct, { min: 3, max: 60, step: 1, format: (v) => `${v}%`, onChange: (v) => { s.logoPct = v; rerender('logo'); } })),
          field('Logo opacity', slider(s.logoOpacity, { min: 0.1, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%`, onChange: (v) => { s.logoOpacity = v; rerender('logo'); } }))),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Logo position (or drag it on the video)'), pickers.logo));
      logoBox.hidden = !s.useLogo;

      const fromIn = h('input', { class: 'input mono', value: timeStr(s.from), onchange: () => { const t = parseTime(fromIn.value); if (Number.isFinite(t)) s.from = t; fromIn.value = timeStr(s.from); } });
      const toIn = h('input', { class: 'input mono', value: s.to != null ? timeStr(s.to) : '', onchange: () => { const t = parseTime(toIn.value); if (Number.isFinite(t)) s.to = t; toIn.value = timeStr(s.to); } });
      const timeBox = h('div', { class: 'grid2' }, field('Show from', fromIn), field('Until', toIn));
      timeBox.hidden = !s.timed;

      return h('div', { class: 'stack' },
        checkbox('Text watermark', s.useText, (v) => { s.useText = v; textBox.hidden = !v; rerender('text'); }),
        textBox,
        h('hr', { class: 'sep' }),
        checkbox('Logo / image watermark', s.useLogo, (v) => { s.useLogo = v; logoBox.hidden = !v; rerender('logo'); }),
        logoBox,
        h('hr', { class: 'sep' }),
        checkbox('Only show during part of the video', s.timed, (v) => { s.timed = v; timeBox.hidden = !v; }),
        timeBox,
        field('Quality', select([['high', 'High'], ['medium', 'Balanced'], ['low', 'Small file']], s.quality, (v) => { s.quality = v; })));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      if (!s.src) throw new Error('The video is still loading. Try again in a moment.');
      const layers = [];
      if (s.useText && s.text.trim()) layers.push(s.layers.text);
      if (s.useLogo) { if (!s.logo) throw new Error('Choose a logo image, or untick "Logo / image watermark".'); layers.push(s.layers.logo); }
      if (!layers.length) throw new Error('Add some watermark text or a logo first.');
      if (layers.some((L) => !L.png)) throw new Error('The watermark is still rendering. Try again in a moment.');
      let enable = '';
      if (s.timed) {
        if (!(s.to > s.from)) throw new Error('"Until" must be after "Show from".');
        enable = `:enable='between(t,${s.from.toFixed(3)},${s.to.toFixed(3)})'`;
      }
      const name = inName(f);
      const inputs = [{ name, file: f }];
      const parts = [];
      let last = '0:v';
      layers.forEach((L, i) => {
        const n = `wm${i}.png`;
        inputs.push({ name: n, file: L.png.blob });
        const outLabel = i === layers.length - 1 ? 'vout' : `v${i}`;
        parts.push(`[${last}][${i + 1}:v]overlay=${Math.round(L.x)}:${Math.round(L.y)}:format=auto${enable}[${outLabel}]`);
        last = outLabel;
      });
      parts[parts.length - 1] = parts[parts.length - 1].replace('[vout]', ',scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p[vout]');
      const ext = extOf(f.name) === 'webm' ? 'webm' : 'mp4';
      const duration = await getDuration(f, (m) => status.busy(m));
      const out = `out.${ext}`;
      const args = ['-i', name, ...layers.flatMap((_, i) => ['-i', `wm${i}.png`]), '-filter_complex', parts.join(';'), '-map', '[vout]', '-map', '0:a?', ...videoArgs(ext, s.quality), out];
      const [res] = await runJob(status, { inputs, args, output: out, duration, label: 'Adding watermark' });
      return [{ name: outName(f, '-watermarked', ext), blob: outBlob(res.data, MIME[ext]) }];
    },
  });
}
