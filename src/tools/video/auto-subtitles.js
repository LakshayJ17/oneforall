import { h, field, select, segmented, slider, checkbox, colorInput, numberInput, button, icon, dropzone, createStatus, results, errorMessage, baseName, formatBytes, formatTime, extOf } from '../../ui.js';
import { MEDIA_ACCEPT, mediaPreview, inName, runJob, videoArgs, EVEN, outName, timeStr, parseTime } from './_media-common.js';
import { ensureFonts } from './_video2-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';
import { decodeAudio, resample, monoMix } from '../audio/_audio2-common.js';
import { cleanChunks } from '../audio/transcribe-audio.js';
import '../audio/_media3-common.js';
import { reflowCues, cuesToSrt, cuesToVtt, toAss, speechRegions, snapToSpeech } from '../audio/_media3-dsp.mjs';

const MODELS = [['onnx-community/whisper-tiny', 'Tiny: fastest (41 MB)'], ['onnx-community/whisper-base', 'Base: recommended (77 MB)'], ['onnx-community/whisper-small', 'Small: most accurate, slow (249 MB)']];
const LANGS = [['auto', 'Detect automatically'], ['english', 'English'], ['spanish', 'Spanish'], ['french', 'French'], ['german', 'German'], ['italian', 'Italian'], ['portuguese', 'Portuguese'], ['dutch', 'Dutch'], ['russian', 'Russian'], ['ukrainian', 'Ukrainian'], ['polish', 'Polish'], ['turkish', 'Turkish'], ['arabic', 'Arabic'], ['hindi', 'Hindi'], ['bengali', 'Bengali'], ['urdu', 'Urdu'], ['chinese', 'Chinese'], ['japanese', 'Japanese'], ['korean', 'Korean'], ['vietnamese', 'Vietnamese'], ['indonesian', 'Indonesian'], ['thai', 'Thai'], ['swedish', 'Swedish'], ['greek', 'Greek'], ['hebrew', 'Hebrew']];

export async function mount(root) {
  const s = { model: MODELS[1][0], language: 'auto', translate: false, maxChars: 42, maxLines: 2,
    burn: { size: 6, color: '#ffffff', outline: true, boxed: false, pos: 'bottom', bold: false, font: null } };
  let file = null, pv = null, worker = null, bag = [];
  let raw = [];   // segments straight from the speech model
  let cues = [];  // editable captions
  let duration = 0;
  let missed = [];  // speech the model left without a caption
  let trackUrl = null;
  const flush = () => { bag.forEach((f) => { try { f(); } catch { /* ignore */ } }); bag = []; };
  const status = createStatus();
  const left = h('div', { class: 'stack' });
  const editor = h('div', { class: 'stack' });
  const out = h('div', {});

  const runBtn = button('Generate subtitles', () => generate(), { iconName: 'Zap', class: 'btn btn-primary btn-lg', disabled: true });
  const cancelBtn = button('Cancel', () => cancel(), { variant: 'ghost', iconName: 'X', hidden: true });
  const opts = h('div', { class: 'card stack' },
    field('Speech model', select(MODELS, s.model, (v) => { s.model = v; }), 'Downloads once from the Hugging Face hub, then stays cached in your browser. Your audio never leaves your device.'),
    field('Spoken language', select(LANGS, s.language, (v) => { s.language = v; })),
    checkbox('Translate the subtitles to English', s.translate, (v) => { s.translate = v; }),
    h('div', { class: 'grid2' },
      field('Characters per line', numberInput(s.maxChars, { min: 16, max: 80, step: 1, onChange: (v) => { if (v >= 16 && v <= 80) s.maxChars = Math.round(v); } })),
      field('Lines per caption', select([[1, '1 line'], [2, '2 lines'], [3, '3 lines']], s.maxLines, (v) => { s.maxLines = +v; }))),
    h('div', { class: 'run-row' }, runBtn, cancelBtn),
    status.el);
  const dz = dropzone({ accept: MEDIA_ACCEPT, label: 'Choose a video or audio file', hint: 'MP4, MOV, MKV, WEBM, MP3, WAV... Speech in about 99 languages.', onFiles: ([f]) => pick(f) });
  left.append(dz);
  root.append(h('div', { class: 'tool-work' }, h('div', { class: 'work-grid' }, left, opts), editor, out));

  function pick(f) {
    flush(); cancel();
    file = f; raw = []; cues = [];
    editor.replaceChildren(); out.replaceChildren(); status.clear();
    pv = mediaPreview(f, bag);
    pv.ready.then((i) => { duration = i.duration || 0; });
    left.replaceChildren(h('div', { class: 'card stack' },
      h('div', { class: 'panel-head' }, h('h3', {}, f.name), button('Change file', () => { cancel(); flush(); file = null; runBtn.disabled = true; editor.replaceChildren(); out.replaceChildren(); left.replaceChildren(dz); }, { variant: 'ghost', iconName: 'RefreshCw' })),
      pv.el));
    runBtn.disabled = false;
  }
  function cancel() {
    if (worker) { worker.terminate(); worker = null; }
    cancelBtn.hidden = true;
    runBtn.disabled = !file;
  }

  async function generate() {
    runBtn.disabled = true;
    out.replaceChildren();
    try {
      status.busy('Reading the sound...');
      const ab = await decodeAudio(file, (x) => status.busy(x));
      duration = ab.duration;
      const audio = new Float32Array(monoMix(await resample(ab, 16000, 1)));
      // Where speech actually is: the model's timestamps are per segment and can run into pauses.
      const regions = speechRegions(audio, 16000);
      if (!worker) worker = new Worker(new URL('../audio/_audio2-whisper-worker.mjs', import.meta.url), { type: 'module' });
      cancelBtn.hidden = false;
      const res = await new Promise((resolve, reject) => {
        worker.onmessage = ({ data: m }) => {
          if (m.type === 'download') status.busy(`Downloading the speech model... ${formatBytes(m.loaded)}${m.total ? ` of ${formatBytes(m.total)}` : ''}`, m.total ? m.loaded / m.total : null);
          else if (m.type === 'status') status.busy(m.text);
          else if (m.type === 'progress') status.busy(`Listening... part ${Math.min(m.done + 1, m.total)} of ${m.total} (${formatTime(duration)} of audio)`, m.total ? m.done / m.total : null);
          else if (m.type === 'result') resolve(m);
          else if (m.type === 'error') reject(new Error(m.message));
        };
        worker.onerror = (e) => reject(new Error(e.message || 'The speech engine failed to start.'));
        worker.postMessage({ type: 'run', audio: audio.slice(), model: s.model, device: 'wasm', language: s.language, task: s.translate ? 'translate' : 'transcribe' });
      });
      cancelBtn.hidden = true;
      raw = snapToSpeech(cleanChunks(res.chunks, duration), regions);
      missed = regions.filter((r) => r.end - r.start >= 0.8 && !raw.some((c) => c.end > r.start + 0.2 && c.start < r.end - 0.2));
      if (!raw.length) throw new Error('No speech was recognised in this file.');
      cues = reflowCues(raw, { maxChars: s.maxChars, maxLines: s.maxLines });
      status.clear();
      renderEditor();
    } catch (e) {
      console.warn(e);
      cancelBtn.hidden = true;
      const m = errorMessage(e);
      status.error(/fetch|network|Failed to load|404/i.test(m) ? `Could not download the speech model. Check your internet connection and try again. (${m})` : m);
    } finally { runBtn.disabled = !file; }
  }

  function updateTrack() {
    const media = pv && pv.media;
    if (!media || pv.isAudio || media.hidden) return;
    media.querySelectorAll('track').forEach((t) => t.remove());
    if (trackUrl) URL.revokeObjectURL(trackUrl);
    trackUrl = URL.createObjectURL(new Blob([cuesToVtt(sorted())], { type: 'text/vtt' }));
    const tr = h('track', { kind: 'subtitles', src: trackUrl, srclang: 'en', label: 'Subtitles', default: true });
    media.append(tr);
    tr.track.mode = 'showing';
  }
  const sorted = () => cues.filter((c) => c.text.trim() && c.end > c.start).sort((a, b) => a.start - b.start);

  function renderEditor() {
    const body = h('tbody', {});
    const count = h('span', { class: 'pill', 'data-count': '' });
    const media = pv && pv.media;
    const draw = () => {
      count.textContent = `${cues.length} captions`;
      count.dataset.count = cues.length;
      body.replaceChildren(...cues.map((c, i) => {
        const tIn = (key) => h('input', { class: 'input mono', value: timeStr(c[key]), 'aria-label': `${key === 'start' ? 'Start' : 'End'} of caption ${i + 1}`, style: { width: '96px' },
          onchange: (e) => { const t = parseTime(e.target.value); if (Number.isFinite(t)) c[key] = t; e.target.value = timeStr(c[key]); updateTrack(); } });
        return h('tr', {},
          h('td', {}, h('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: 'Play from here', 'aria-label': `Play caption ${i + 1}`, onclick: () => { if (media && !media.hidden) { media.currentTime = c.start; media.play().catch(() => {}); } } }, icon('Play', 14))),
          h('td', {}, tIn('start')), h('td', {}, tIn('end')),
          h('td', { style: { width: '100%' } }, h('textarea', { class: 'input', rows: Math.max(1, c.text.split('\n').length), 'aria-label': `Text of caption ${i + 1}`, oninput: (e) => { c.text = e.target.value; }, onchange: () => updateTrack() }, c.text)),
          h('td', {}, h('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: 'Delete caption', 'aria-label': `Delete caption ${i + 1}`, onclick: () => { cues.splice(i, 1); draw(); updateTrack(); } }, icon('Trash2', 14))));
      }));
    };
    draw(); updateTrack();
    const isVideo = pv && !pv.isAudio;
    const b = s.burn;
    const fontIn = h('input', { type: 'file', accept: '.ttf,.otf', class: 'input', style: { paddingTop: '8px' }, onchange: (e) => { b.font = e.target.files[0] || null; } });
    const burnBtn = button('Burn into the video', () => burn(burnBtn), { variant: 'secondary', iconName: 'Flame', disabled: !isVideo });
    editor.replaceChildren(h('div', { class: 'card stack' },
      h('div', { class: 'panel-head' }, h('h3', {}, 'Edit subtitles'), count),
      h('p', { class: 'field-hint' }, 'Fix any words the model misheard, and adjust times as mm:ss.cc. The preview above updates as you edit.'),
      missed.length ? h('p', { class: 'note warn', 'data-missed': missed.length }, `Speech at ${missed.slice(0, 4).map((r) => `${timeStr(r.start)}-${timeStr(r.end)}`).join(', ')}${missed.length > 4 ? '...' : ''} has no caption: the model skipped it. Add a caption for it, or try a larger speech model.`) : '',
      h('div', { class: 'm3-scroll' }, h('table', { class: 'm3-table m3-captions' }, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Start'), h('th', {}, 'End'), h('th', {}, 'Text'), h('th', {}, ''))), body)),
      h('div', { class: 'm3-row' },
        button('Add caption', () => { const last = cues[cues.length - 1]; const st = media && !media.hidden ? media.currentTime : last ? last.end : 0; cues.push({ start: st, end: st + 2, text: '' }); cues.sort((x, y) => x.start - y.start); draw(); }, { variant: 'secondary', iconName: 'Plus' }),
        button('Re-flow lines', () => { cues = reflowCues(raw.length ? raw : sorted(), { maxChars: s.maxChars, maxLines: s.maxLines }); draw(); updateTrack(); }, { variant: 'ghost', iconName: 'WrapText', title: 'Split the original captions again using the line settings above (text edits are reset)' }),
        button('Download subtitle files', () => exportFiles(), { iconName: 'Download' })),
      h('details', { open: isVideo },
        h('summary', { style: { cursor: 'pointer', fontWeight: '600' } }, 'Burn the subtitles into the video'),
        h('div', { class: 'stack', style: { marginTop: '12px' } },
          isVideo ? null : h('p', { class: 'note' }, 'This is an audio file, so there is no picture to burn subtitles into.'),
          h('div', { class: 'grid2' },
            field('Text size', slider(b.size, { min: 3, max: 12, step: 0.5, format: (v) => `${v}% of the height`, onChange: (v) => { b.size = v; } })),
            field('Position', segmented([['bottom', 'Bottom'], ['middle', 'Middle'], ['top', 'Top']], b.pos, (v) => { b.pos = v; }))),
          h('div', { class: 'm3-row' }, field('Colour', colorInput(b.color, (v) => { b.color = v; })),
            checkbox('Outline', b.outline, (v) => { b.outline = v; }), checkbox('Dark box', b.boxed, (v) => { b.boxed = v; }), checkbox('Bold', b.bold, (v) => { b.bold = v; })),
          field('Font file (optional, .ttf / .otf)', fontIn, 'The built-in font covers Latin, Greek and Cyrillic. For Hindi, Arabic, Chinese and other scripts, upload a font that contains them.'),
          h('div', { class: 'run-row' }, burnBtn)))));
    editor.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function exportFiles() {
    const list = sorted();
    const name = baseName(file.name);
    const text = list.map((c) => c.text.replace(/\n/g, ' ')).join('\n');
    const el = results([
      { name: `${name}.srt`, blob: new Blob([cuesToSrt(list)], { type: 'application/x-subrip' }), note: `${list.length} captions · works everywhere` },
      { name: `${name}.vtt`, blob: new Blob([cuesToVtt(list)], { type: 'text/vtt' }), note: 'for web players' },
      { name: `${name}.ass`, blob: new Blob([toAss(list, { ...s.burn, size: Math.round((s.burn.size / 100) * 288) })], { type: 'text/plain' }), note: 'with styling' },
      { name: `${name}.txt`, blob: new Blob([`${text}\n`], { type: 'text/plain' }), note: 'plain transcript' },
    ], { zipName: `${name}-subtitles.zip`, title: 'Subtitle files ready' });
    out.replaceChildren(el);
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function burn(btn) {
    btn.disabled = true;
    const t0 = performance.now();
    try {
      const list = sorted();
      if (!list.length) throw new Error('There are no captions to burn in.');
      status.busy('Loading fonts...');
      const family = await ensureFonts(s.burn.font);
      const ass = toAss(list, { ...s.burn, font: family, size: Math.round((s.burn.size / 100) * 288) });
      const name = inName(file);
      const ext = extOf(file.name) === 'webm' ? 'webm' : 'mp4';
      const o = `subbed.${ext}`;
      const args = ['-i', name, '-map', '0:v:0', '-map', '0:a:0?', '-vf', `${EVEN},ass=subs.ass:fontsdir=/fonts`, ...videoArgs(ext, 'high', { audio: true }), o];
      const [res] = await runJob(status, { inputs: [{ name, file }, { name: 'subs.ass', file: new TextEncoder().encode(ass) }], args, output: o, duration, label: 'Burning subtitles' });
      status.clear();
      const el = results([{ name: outName(file, '-subtitled', ext), blob: outBlob(res.data, MIME[ext]), note: `${list.length} captions burned in` }], {});
      el.append(h('p', { class: 'res-time' }, `Done in ${((performance.now() - t0) / 1000).toFixed(1)}s. Processed entirely on your device.`));
      out.replaceChildren(el);
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) { console.warn(e); status.error(errorMessage(e)); } finally { btn.disabled = false; }
  }

  return () => { if (worker) worker.terminate(); flush(); if (trackUrl) URL.revokeObjectURL(trackUrl); };
}
