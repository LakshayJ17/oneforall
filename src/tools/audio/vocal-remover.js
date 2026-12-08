import { h, field, segmented, slider, checkbox, select, button, formatTime } from '../../ui.js';
import { mediaTool, MEDIA_ACCEPT, outName } from '../video/_media-common.js';
import { BITRATES, DEFAULT_BITRATE } from '../video/_media-common.js';
import { decodeAudio, encodeWav, encodeFrom, note } from './_audio2-common.js';
import { centerSeparate, channelSimilarity } from './_audio2-dsp.js';

const FORMATS = [['mp3', 'MP3'], ['wav', 'WAV'], ['m4a', 'M4A (AAC)'], ['ogg', 'OGG'], ['flac', 'FLAC']];

export async function mount(root) {
  const cache = new WeakMap();
  const decode = (f, onStatus) => {
    if (!cache.has(f)) { const p = decodeAudio(f, onStatus); p.catch(() => cache.delete(f)); cache.set(f, p); }
    return cache.get(f);
  };

  return mediaTool(root, {
    accept: MEDIA_ACCEPT,
    audioOnly: true,
    preload: false,
    dropLabel: 'Choose a song',
    dropHint: 'A stereo MP3, WAV, M4A, FLAC... Works best on studio recordings with the vocal in the center.',
    defaults: { mode: 'remove', width: 0.3, keepBass: true, fmt: 'mp3', bitrate: 192 },
    actionLabel: 'Separate',
    options(state, ctx) {
      const s = state.opts;
      const f = state.files[0];
      const check = h('div', { class: 'note' }, 'Analyzing channels...');
      decode(f).then((ab) => {
        if (ab.numberOfChannels < 2) { check.className = 'note warn'; check.textContent = 'This file is mono. Vocal removal needs a stereo recording (the vocal is found by comparing left and right), so it can\'t work on this file.'; return; }
        const sim = channelSimilarity(ab.getChannelData(0), ab.getChannelData(1));
        if (sim.identical) { check.className = 'note warn'; check.textContent = 'Both channels are identical (mono saved as stereo), so there is nothing to separate.'; return; }
        check.className = 'note';
        check.textContent = `Stereo, ${formatTime(ab.duration)}, ${ab.sampleRate / 1000} kHz. Channel correlation ${sim.correlation.toFixed(2)}${sim.correlation > 0.97 ? '. Very narrow stereo, results may be weak.' : '.'}`;
      }).catch((e) => { check.className = 'note warn'; check.textContent = e.message; });

      // Short preview rendered in the browser.
      const player = h('audio', { class: 'a2-prev-audio', controls: true, hidden: true });
      const msg = h('span', { class: 'a2-prev-msg' }, 'Hear 15 seconds with the current settings.');
      let url = null;
      ctx.bag.push(() => { if (url) URL.revokeObjectURL(url); });
      const prevBtn = button('Preview 15 s', async () => {
        prevBtn.disabled = true; msg.textContent = 'Rendering preview...';
        try {
          const ab = await decode(f);
          if (ab.numberOfChannels < 2) throw new Error('Needs a stereo file.');
          const media = ctx.preview && ctx.preview.media;
          let t0 = media && Number.isFinite(media.currentTime) ? media.currentTime : 0;
          if (t0 > ab.duration - 15) t0 = Math.max(0, ab.duration - 15);
          const a = Math.floor(t0 * ab.sampleRate), b = Math.min(ab.length, a + 15 * ab.sampleRate);
          const [L, R] = await centerSeparate(ab.getChannelData(0).subarray(a, b), ab.getChannelData(1).subarray(a, b), params(s, ab.sampleRate));
          if (url) URL.revokeObjectURL(url);
          url = URL.createObjectURL(encodeWav([L, R], ab.sampleRate));
          player.src = url; player.hidden = false;
          if (media) media.pause();
          player.play().catch(() => {});
          msg.textContent = `Preview from ${formatTime(t0)}.`;
        } catch (e) { msg.textContent = e.message; } finally { prevBtn.disabled = false; }
      }, { variant: 'secondary', iconName: 'Headphones', class: 'btn btn-secondary btn-sm' });

      const brWrap = h('div');
      const drawBr = () => {
        const list = BITRATES[s.fmt];
        if (!list) { brWrap.replaceChildren(); return; }
        if (!list.includes(s.bitrate)) s.bitrate = DEFAULT_BITRATE[s.fmt];
        brWrap.replaceChildren(field('Bitrate', select(list.map((x) => [x, `${x} kbps`]), s.bitrate, (v) => { s.bitrate = +v; })));
      };
      drawBr();
      return h('div', { class: 'stack' },
        check,
        field('Output', segmented([['remove', 'Remove vocals (karaoke / instrumental)'], ['isolate', 'Isolate vocals (a cappella)']], s.mode, (v) => { s.mode = v; })),
        field('Detection width', slider(s.width, { min: 0.1, max: 0.8, step: 0.05, format: (v) => (v < 0.25 ? 'Narrow' : v < 0.45 ? 'Normal' : 'Wide'), onChange: (v) => { s.width = v; } }),
          'Wider catches more of the vocal (including reverb) but also removes more centered instruments.'),
        checkbox('Keep bass and kick drum (they\'re usually centered too)', s.keepBass, (v) => { s.keepBass = v; }),
        h('div', { class: 'a2-prev' }, h('div', { class: 'a2-prev-head' }, prevBtn, msg), player),
        h('div', { class: 'grid2' }, field('Format', select(FORMATS, s.fmt, (v) => { s.fmt = v; drawBr(); })), brWrap),
        note('How it works: anything that sounds the same in the left and right speakers (usually the lead vocal) is detected and removed or kept. It cannot separate vocals that are panned to one side or mixed in mono, and centered instruments (bass, kick, snare, solos) are affected too. It\'s great for karaoke tracks, not a studio-grade stem splitter.'));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      status.busy('Decoding audio...');
      const ab = await decode(f, (x) => status.busy(x));
      if (ab.numberOfChannels < 2) throw new Error('This file is mono. Vocal removal needs a stereo recording.');
      const Lc = ab.getChannelData(0), Rc = ab.getChannelData(1);
      if (channelSimilarity(Lc, Rc).identical) throw new Error('Both channels are identical (mono saved as stereo), so vocals can\'t be separated.');
      const [L, R] = await centerSeparate(Lc, Rc, { ...params(s, ab.sampleRate), onProgress: (p) => status.progress(p * 0.85, `Separating... ${Math.round(p * 100)}%`) });
      // Avoid clipping in the WAV: normalise if peaks exceed full scale.
      let peak = 0;
      for (let i = 0; i < L.length; i++) { const a = Math.abs(L[i]), b = Math.abs(R[i]); if (a > peak) peak = a; if (b > peak) peak = b; }
      if (peak > 0.99) { const k = 0.99 / peak; for (let i = 0; i < L.length; i++) { L[i] *= k; R[i] *= k; } }
      status.progress(0.9, 'Encoding...');
      const wav = encodeWav([L, R], ab.sampleRate);
      const { blob, ext } = await encodeFrom(wav, s.fmt, { bitrate: s.bitrate, status, duration: ab.duration, label: 'Encoding' });
      return [{ name: outName(f, s.mode === 'remove' ? '-instrumental' : '-vocals', ext), blob }];
    },
  });
}

function params(s, sampleRate) {
  return { mode: s.mode, width: s.width, lowCut: s.keepBass ? 150 : 20, highCut: 16000, sampleRate };
}
