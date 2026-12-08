import { h, field, slider, button, extOf, makeCanvas, canvasToBlob } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, ffProbe, outName, videoArgs, EVEN } from './_media-common.js';
import { grabFrame } from './_video2-common.js';
import { runFFmpeg, outBlob, MIME } from '../../lib/ffmpeg.js';
import { chips, debounce, copyAudioArgs } from '../audio/_media3-common.js';

export const DEFAULTS = { preset: 'none', brightness: 0, contrast: 1, saturation: 1, gamma: 1, hue: 0, temperature: 6500, blur: 0, sharpen: 0, denoise: 0, vignette: 0 };
const PRESETS = [['none', 'None'], ['bw', 'Black & white'], ['sepia', 'Sepia'], ['vintage', 'Vintage'], ['cool', 'Cool'], ['warm', 'Warm'], ['vivid', 'Vivid'], ['faded', 'Faded'], ['negative', 'Negative']];
const PRESET_FILTER = {
  bw: 'hue=s=0',
  sepia: 'colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131',
  vintage: 'curves=preset=vintage',
  cool: 'colortemperature=temperature=9500',
  warm: 'colortemperature=temperature=4300',
  vivid: 'eq=contrast=1.15:saturation=1.45',
  faded: 'eq=contrast=0.85:saturation=0.7:brightness=0.04',
  negative: 'negate',
};

/** The ffmpeg -vf chain for the current settings ('' when nothing is changed). The same chain drives the preview and the final render. */
export function buildChain(s) {
  const p = [];
  if (s.denoise > 0) p.push(`hqdn3d=${(s.denoise * 0.8).toFixed(1)}:${(s.denoise * 0.6).toFixed(1)}:${(s.denoise * 1.2).toFixed(1)}:${(s.denoise * 0.9).toFixed(1)}`);
  if (PRESET_FILTER[s.preset]) p.push(PRESET_FILTER[s.preset]);
  if (s.brightness !== 0 || s.contrast !== 1 || s.saturation !== 1 || s.gamma !== 1) p.push(`eq=brightness=${s.brightness}:contrast=${s.contrast}:saturation=${s.saturation}:gamma=${s.gamma}`);
  if (s.hue !== 0) p.push(`hue=h=${s.hue}`);
  if (s.temperature !== 6500) p.push(`colortemperature=temperature=${s.temperature}`);
  if (s.blur > 0) p.push(`gblur=sigma=${s.blur}`);
  if (s.sharpen > 0) p.push(`unsharp=5:5:${s.sharpen}:5:5:0`);
  if (s.vignette > 0) p.push(`vignette=angle=${(s.vignette * Math.PI / 2.4).toFixed(4)}`);
  return p.join(',');
}

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: { ...DEFAULTS },
    actionLabel: 'Apply filters',
    options(state, ctx) {
      const s = state.opts;
      const f = state.files[0];
      const img = h('img', { class: 'm3-video', alt: 'Preview of the filtered frame', 'data-preview': '1', hidden: true });
      const msg = h('div', { class: 'field-hint' }, 'Loading preview...');
      let still = null;   // PNG bytes of the reference frame (≤ 640 px wide)
      let stillUrl = null, outUrl = null;
      let seq = 0;
      let stillJob = null;
      ctx.bag.push(() => { if (stillUrl) URL.revokeObjectURL(stillUrl); if (outUrl) URL.revokeObjectURL(outUrl); seq = -1; });

      async function takeStill() {
        const media = ctx.preview && ctx.preview.media;
        const info = await ctx.preview.ready;
        let blob;
        if (info.playable && media && media.videoWidth) {
          if (media.readyState < 2) await new Promise((r) => { media.addEventListener('loadeddata', r, { once: true }); setTimeout(r, 3000); });
          if (media.currentTime === 0 && info.duration > 1) { media.currentTime = Math.min(1, info.duration / 3); await new Promise((r) => { media.addEventListener('seeked', r, { once: true }); setTimeout(r, 3000); }); }
          const k = Math.min(1, 640 / media.videoWidth);
          const c = makeCanvas(Math.round(media.videoWidth * k / 2) * 2, Math.round(media.videoHeight * k / 2) * 2);
          c.getContext('2d').drawImage(media, 0, 0, c.width, c.height);
          blob = await canvasToBlob(c, 'image/png');
        } else blob = await grabFrame(f, Math.min(1, (info.duration || 2) / 2));
        still = new Uint8Array(await blob.arrayBuffer());
        if (stillUrl) URL.revokeObjectURL(stillUrl);
        stillUrl = URL.createObjectURL(blob);
      }
      async function render() {
        const my = ++seq;
        try {
          if (!still) { stillJob = stillJob || takeStill().finally(() => { stillJob = null; }); await stillJob; }
          if (my !== seq) return;
          const chain = buildChain(s);
          if (chain) { msg.textContent = 'Updating preview...'; img.dataset.state = 'busy'; }
          if (!chain) { img.src = stillUrl; img.hidden = false; img.dataset.state = 'ready'; msg.textContent = 'This is the original frame. Pick a look or move a slider.'; return; }
          const [res] = await runFFmpeg({ inputs: [{ name: 'pv_in.png', file: still.slice() }], args: ['-i', 'pv_in.png', '-vf', `format=yuv420p,${chain}`, '-frames:v', '1', 'pv_out.png'], output: 'pv_out.png' });
          if (my !== seq) return;
          if (outUrl) URL.revokeObjectURL(outUrl);
          outUrl = URL.createObjectURL(new Blob([res.data], { type: 'image/png' }));
          img.src = outUrl; img.hidden = false; img.dataset.state = 'ready';
          msg.textContent = 'Preview of one frame, made with the same filters as the final video. Hold "Compare" to see the original.';
        } catch (e) { if (my === seq) msg.textContent = `Preview unavailable: ${e.message || e}`; }
      }
      const queue = debounce(render, 220);
      const sliders = {};
      const mk = (key, label, o) => { const sl = slider(s[key], { ...o, onChange: (v) => { s[key] = v; queue(); } }); sliders[key] = sl; return field(label, sl); };
      const presetChips = chips(PRESETS, s.preset, (v) => { s.preset = v; queue(); });
      const cmp = button('Compare', () => {}, { variant: 'secondary', iconName: 'Eye', class: 'btn btn-secondary btn-sm' });
      const showOrig = (on) => { if (stillUrl && outUrl) img.src = on ? stillUrl : outUrl; };
      cmp.addEventListener('pointerdown', () => showOrig(true));
      cmp.addEventListener('pointerup', () => showOrig(false));
      cmp.addEventListener('pointerleave', () => showOrig(false));
      cmp.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') showOrig(true); });
      cmp.addEventListener('keyup', () => showOrig(false));
      const refresh = button('Use the frame shown in the player', async () => { still = null; render(); }, { variant: 'ghost', iconName: 'RefreshCw', class: 'btn btn-ghost btn-sm' });
      const reset = button('Reset', () => {
        Object.assign(s, DEFAULTS);
        presetChips.set('none');
        for (const [k, w] of Object.entries(sliders)) { const r = w.querySelector('input'); r.value = s[k]; w.querySelector('output').textContent = r.value; }
        queue();
      }, { variant: 'ghost', iconName: 'RotateCcw', class: 'btn btn-ghost btn-sm' });
      render();
      return h('div', { class: 'stack' },
        img, h('div', { class: 'm3-row' }, cmp, refresh, reset), msg,
        field('Look', presetChips.el),
        mk('brightness', 'Brightness', { min: -0.5, max: 0.5, step: 0.01, format: (v) => (v > 0 ? `+${v}` : String(v)) }),
        mk('contrast', 'Contrast', { min: 0.3, max: 2, step: 0.01, format: (v) => `${Math.round(v * 100)}%` }),
        mk('saturation', 'Saturation', { min: 0, max: 3, step: 0.01, format: (v) => `${Math.round(v * 100)}%` }),
        mk('gamma', 'Gamma', { min: 0.3, max: 3, step: 0.01, format: (v) => v.toFixed(2) }),
        mk('hue', 'Hue shift', { min: -180, max: 180, step: 1, format: (v) => `${v}°` }),
        mk('temperature', 'Colour temperature', { min: 2000, max: 12000, step: 100, format: (v) => `${v} K${v < 6500 ? ' (warmer)' : v > 6500 ? ' (cooler)' : ''}` }),
        mk('sharpen', 'Sharpen', { min: 0, max: 3, step: 0.1, format: (v) => v.toFixed(1) }),
        mk('blur', 'Blur', { min: 0, max: 20, step: 0.5, format: (v) => v.toFixed(1) }),
        mk('denoise', 'Reduce noise', { min: 0, max: 10, step: 0.5, format: (v) => v.toFixed(1) }),
        mk('vignette', 'Vignette (dark corners)', { min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%` }));
    },
    async run(state, status) {
      const f = state.files[0];
      const chain = buildChain(state.opts);
      if (!chain) throw new Error('Nothing to apply yet: pick a look or move a slider.');
      const p = await ffProbe(f, (x) => status.busy(x));
      if (!p.hasVideo) throw new Error('No video stream found.');
      const name = inName(f);
      const fmt = extOf(f.name) === 'webm' ? 'webm' : 'mp4';
      const out = `out.${fmt}`;
      const args = ['-i', name, '-map', '0:v:0', '-map', '0:a:0?', '-vf', `format=yuv420p,${chain},${EVEN}`, ...copyAudioArgs(videoArgs(fmt, 'high', { audio: p.hasAudio }), fmt, p.acodec), out];
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration: p.duration, label: 'Applying filters' });
      return [{ name: outName(f, '-filtered', fmt), blob: outBlob(res.data, MIME[fmt]) }];
    },
  });
}
