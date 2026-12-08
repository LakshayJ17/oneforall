import { h, dropzone, createStatus, errorMessage, button, formatTime } from '../../ui.js';
import { MEDIA_ACCEPT, mediaPreview } from '../video/_media-common.js';
import { decodeAudio, resample, note } from './_audio2-common.js';
import { estimateBpm } from './_audio2-dsp.js';

export async function mount(root) {
  let bag = [];
  const flush = () => { bag.forEach((f) => { try { f(); } catch { /* ignore */ } }); bag = []; };
  const status = createStatus();
  const result = h('div', { class: 'stack' });
  const left = h('div', { class: 'stack' });
  const dz = dropzone({ accept: MEDIA_ACCEPT, label: 'Choose a song', hint: 'MP3, WAV, M4A, FLAC... or a video. The first 2 minutes are analyzed.', onFiles: ([f]) => analyze(f) });

  // Tap tempo
  const taps = [];
  const tapOut = h('div', { class: 'a2-big' }, '-');
  const tapInfo = h('div', { class: 'muted small' }, 'Tap at least 4 times along with the beat.');
  const tap = () => {
    const t = performance.now();
    if (taps.length && t - taps[taps.length - 1] > 2500) taps.length = 0;
    taps.push(t);
    if (taps.length > 16) taps.shift();
    if (taps.length >= 2) {
      const iv = [];
      for (let i = 1; i < taps.length; i++) iv.push(taps[i] - taps[i - 1]);
      const avg = iv.reduce((a, b) => a + b, 0) / iv.length;
      tapOut.textContent = (60000 / avg).toFixed(1);
      tapInfo.textContent = taps.length < 4 ? 'Keep tapping...' : `${taps.length} taps · resets after a 2.5 s pause`;
    }
  };
  const tapBtn = h('button', { type: 'button', class: 'a2-tap', onpointerdown: (e) => { e.preventDefault(); tap(); } }, 'TAP (or press Space)');
  const onKey = (e) => { if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement?.tagName || '')) { e.preventDefault(); tap(); } };
  window.addEventListener('keydown', onKey);

  const tapCard = h('div', { class: 'card stack' }, h('h3', {}, 'Tap tempo'), tapBtn,
    h('div', { class: 'a2-bpm-card' }, tapOut, h('div', { class: 'muted' }, 'BPM'), tapInfo),
    button('Reset', () => { taps.length = 0; tapOut.textContent = '-'; tapInfo.textContent = 'Tap at least 4 times along with the beat.'; }, { variant: 'ghost', iconName: 'RotateCcw' }));

  left.append(dz);
  root.append(h('div', { class: 'work-grid' }, h('div', { class: 'stack' }, left, status.el, result), tapCard));

  async function analyze(f) {
    flush();
    result.replaceChildren();
    const pv = mediaPreview(f, bag, { audioOnly: true });
    left.replaceChildren(h('div', { class: 'card stack' }, h('div', { class: 'panel-head' }, h('h3', {}, f.name),
      button('Change file', () => { flush(); status.clear(); result.replaceChildren(); left.replaceChildren(dz); }, { variant: 'ghost', iconName: 'RefreshCw' })), pv.el));
    status.busy('Decoding audio...');
    try {
      const ab = await decodeAudio(f, (x) => status.busy(x));
      status.busy('Detecting tempo...');
      await new Promise((r) => setTimeout(r, 30));
      // Analyse up to 120 s, starting 10% in to skip intros, at 22.05 kHz mono.
      const mono = await resample(ab, 22050, 1);
      const x = mono.getChannelData(0);
      const total = x.length / 22050;
      const startS = total > 60 ? Math.min(total * 0.1, total - 60) : 0;
      const seg = x.subarray(Math.floor(startS * 22050), Math.floor(Math.min(total, startS + 120) * 22050));
      const r = estimateBpm(seg, 22050);
      status.clear();
      const main = r.bpm;
      const conf = r.confidence;
      const confLabel = conf > 0.75 ? 'High' : conf > 0.5 ? 'Medium' : 'Low';
      result.replaceChildren(h('div', { class: 'a2-bpm-card' },
        h('div', { class: 'muted small' }, 'Detected tempo'),
        h('div', { class: 'a2-big', 'data-bpm': main.toFixed(2) }, Math.round(main)),
        h('div', {}, `BPM · exact ${main.toFixed(1)} · confidence: ${confLabel}`),
        h('div', { class: 'muted small' }, `Half / double time: ${(main / 2).toFixed(1)} / ${(main * 2).toFixed(1)} BPM`),
        h('div', { class: 'a2-cands' }, r.candidates.slice(1, 5).map((c) => h('span', { class: 'pill' }, `${c.bpm.toFixed(1)} BPM`))),
        h('div', { class: 'muted small' }, `Analyzed ${formatTime(Math.min(120, total))} of ${formatTime(ab.duration)}.`)),
      note('Other candidates are shown in case the song has an ambiguous feel (e.g. half-time). If the detection seems off, use Tap tempo while the song plays.'));
    } catch (e) {
      console.warn(e);
      status.error(errorMessage(e));
    }
  }

  return () => { flush(); window.removeEventListener('keydown', onKey); };
}
