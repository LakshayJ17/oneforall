import { h, field, select, segmented, slider, checkbox, colorInput, extOf, formatTime } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, outName, getDuration, videoArgs, ffProbe, EVEN } from './_media-common.js';
import { parseSubs, toSrt, toVtt, ensureFonts } from './_video2-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

const LANGS = [['eng', 'English'], ['spa', 'Spanish'], ['fra', 'French'], ['deu', 'German'], ['ita', 'Italian'], ['por', 'Portuguese'], ['rus', 'Russian'], ['ukr', 'Ukrainian'], ['pol', 'Polish'], ['nld', 'Dutch'], ['swe', 'Swedish'], ['tur', 'Turkish'], ['ell', 'Greek'], ['ara', 'Arabic'], ['heb', 'Hebrew'], ['fas', 'Persian'], ['hin', 'Hindi'], ['ben', 'Bengali'], ['urd', 'Urdu'], ['tam', 'Tamil'], ['tel', 'Telugu'], ['zho', 'Chinese'], ['jpn', 'Japanese'], ['kor', 'Korean'], ['vie', 'Vietnamese'], ['tha', 'Thai'], ['ind', 'Indonesian'], ['msa', 'Malay'], ['ces', 'Czech'], ['ron', 'Romanian'], ['hun', 'Hungarian'], ['und', 'Unspecified']];

/** "#rrggbb" → ASS "&H00BBGGRR" */
const assColor = (hex, alpha = 0) => `&H${alpha.toString(16).padStart(2, '0').toUpperCase()}${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}`.toUpperCase();

/** Shift every Dialogue start/end in an ASS file by `off` seconds. */
function shiftAss(text, off) {
  if (!off) return text;
  let fmt = null;
  const fmtTs = (sec) => { sec = Math.max(0, sec); const hh = Math.floor(sec / 3600); const mm = Math.floor((sec % 3600) / 60); const ss = sec % 60; return `${hh}:${String(mm).padStart(2, '0')}:${ss.toFixed(2).padStart(5, '0')}`; };
  const toSec = (t) => { const [a, b, c] = t.trim().split(':'); return +a * 3600 + +b * 60 + parseFloat(c); };
  let inEvents = false;
  return text.split(/\r?\n/).map((line) => {
    if (/^\[Events\]/i.test(line)) { inEvents = true; return line; }
    if (/^\[/.test(line)) { inEvents = false; return line; }
    if (!inEvents) return line;
    const fm = /^Format:\s*(.*)$/i.exec(line);
    if (fm) { fmt = fm[1].split(',').map((x) => x.trim().toLowerCase()); return line; }
    const dm = /^(Dialogue:\s*)(.*)$/i.exec(line);
    if (!dm || !fmt) return line;
    const parts = dm[2].split(',');
    const si = fmt.indexOf('start');
    const ei = fmt.indexOf('end');
    parts[si] = fmtTs(toSec(parts[si]) + off);
    parts[ei] = fmtTs(toSec(parts[ei]) + off);
    return dm[1] + parts.join(',');
  }).join('\n');
}

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: { mode: 'soft', lang: 'eng', container: 'auto', offset: 0, size: 7.5, color: '#ffffff', outline: true, boxed: false, pos: 'bottom', keepAss: true, font: null },
    actionLabel: 'Add subtitles',
    options(state, ctx) {
      const s = state.opts;
      const list = h('div', { class: 'v2-cues', hidden: true });
      const info = h('div', { class: 'mt-info' });
      let trackUrl = null;
      ctx.bag.push(() => trackUrl && URL.revokeObjectURL(trackUrl));
      const showTrack = () => {
        const media = ctx.preview && ctx.preview.media;
        if (!media || !s.cues) return;
        media.querySelectorAll('track').forEach((t) => t.remove());
        if (trackUrl) URL.revokeObjectURL(trackUrl);
        const shifted = s.cues.map((c) => ({ ...c, start: c.start + s.offset, end: c.end + s.offset })).filter((c) => c.end > 0);
        trackUrl = URL.createObjectURL(new Blob([toVtt(shifted)], { type: 'text/vtt' }));
        const tr = h('track', { kind: 'subtitles', src: trackUrl, srclang: s.lang.slice(0, 2), label: 'Preview', default: true });
        media.append(tr);
        setTimeout(() => { if (media.textTracks[0]) media.textTracks[0].mode = 'showing'; }, 0);
      };
      const load = async (file) => {
        s.subFile = file;
        s.cues = null;
        list.hidden = true;
        if (!file) { info.textContent = ''; return; }
        const text = await file.text();
        s.subExt = extOf(file.name);
        s.subText = text;
        s.cues = parseSubs(text, s.subExt);
        if (!s.cues.length) { info.textContent = 'No subtitle lines were found in this file. Use an SRT, VTT, ASS or SSA file.'; s.cues = null; return; }
        info.textContent = `${s.cues.length} subtitle lines · ${formatTime(s.cues[0].start)} - ${formatTime(s.cues[s.cues.length - 1].end)}`;
        list.replaceChildren(...s.cues.slice(0, 200).map((c) => h('div', { class: 'v2-cue' }, h('time', {}, `${formatTime(c.start)} → ${formatTime(c.end)}`), h('span', {}, c.text))));
        list.hidden = false;
        const isAss = s.subExt === 'ass' || s.subExt === 'ssa';
        assRow.hidden = !isAss;
        styleBox.hidden = isAss && s.keepAss;
        showTrack();
      };
      const subIn = h('input', { type: 'file', accept: '.srt,.vtt,.ass,.ssa,text/vtt', class: 'input', style: { paddingTop: '8px' }, onchange: (e) => load(e.target.files[0] || null) });
      if (s.subFile && s.cues) setTimeout(() => load(s.subFile), 0);

      const fontIn = h('input', { type: 'file', accept: '.ttf,.otf', class: 'input', style: { paddingTop: '8px' }, onchange: (e) => { s.font = e.target.files[0] || null; } });
      const assRow = checkbox('Keep the ASS file\'s own styling', s.keepAss, (v) => { s.keepAss = v; styleBox.hidden = v && (s.subExt === 'ass' || s.subExt === 'ssa'); });
      assRow.hidden = true;
      const styleBox = h('div', { class: 'stack' },
        h('div', { class: 'grid2' },
          field('Text size (% of height)', slider(s.size, { min: 3, max: 12, step: 0.5, format: (v) => `${v}%`, onChange: (v) => { s.size = v; } })),
          field('Position', select([['bottom', 'Bottom'], ['top', 'Top']], s.pos, (v) => { s.pos = v; }))),
        h('div', { class: 'v2-row' },
          field('Color', colorInput(s.color, (v) => { s.color = v; })),
          checkbox('Outline', s.outline, (v) => { s.outline = v; }),
          checkbox('Dark box behind text', s.boxed, (v) => { s.boxed = v; })));
      const burnBox = h('div', { class: 'stack' }, assRow, styleBox,
        field('Font file (optional, .ttf/.otf)', fontIn, 'The built-in font covers Latin, Greek and Cyrillic. For other scripts (Hindi, Arabic, Chinese...) upload a font that includes them.'));
      const softBox = h('div', { class: 'stack' },
        h('div', { class: 'grid2' },
          field('Language', select(LANGS, s.lang, (v) => { s.lang = v; })),
          field('Container', select([['auto', 'Same as the video'], ['mp4', 'MP4'], ['mkv', 'MKV'], ['webm', 'WEBM']], s.container, (v) => { s.container = v; }))),
        h('p', { class: 'note' }, 'Soft subtitles can be turned on and off in the player. The video and audio are copied without re-encoding. MP4 needs H.264/H.265 video and WEBM needs VP8/VP9; if the copy fails, choose MKV, which accepts anything.'));
      const show = () => { softBox.hidden = s.mode !== 'soft'; burnBox.hidden = s.mode !== 'burn'; };
      show();
      const offIn = h('input', { class: 'input mono', type: 'number', step: 0.1, value: s.offset, oninput: () => { const v = parseFloat(offIn.value); s.offset = Number.isFinite(v) ? v : 0; showTrack(); } });
      return h('div', { class: 'stack' },
        field('Subtitle file (SRT, VTT, ASS, SSA)', subIn), info, list,
        field('Shift timing (seconds, + later / − earlier)', offIn),
        field('Type', segmented([['soft', 'Soft (can be turned off)'], ['burn', 'Burned into the picture']], s.mode, (v) => { s.mode = v; show(); })),
        softBox, burnBox);
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      if (!s.cues) throw new Error('Choose a subtitle file (SRT, VTT, ASS or SSA) first.');
      const name = inName(f);
      const D = await getDuration(f, (m) => status.busy(m));
      const isAss = s.subExt === 'ass' || s.subExt === 'ssa';
      const shifted = s.cues.map((c) => ({ ...c, start: Math.max(0, c.start + s.offset), end: c.end + s.offset })).filter((c) => c.end > 0);
      if (s.mode === 'soft') {
        const src = extOf(f.name);
        let ext = s.container;
        if (ext === 'auto') ext = ['mp4', 'm4v', 'mov'].includes(src) ? 'mp4' : src === 'webm' ? 'webm' : 'mkv';
        let subName;
        let subData;
        let codec;
        if (ext === 'mp4') { subName = 'subs.srt'; subData = toSrt(shifted); codec = 'mov_text'; }
        else if (ext === 'webm') { subName = 'subs.vtt'; subData = toVtt(shifted); codec = 'webvtt'; }
        else if (isAss) { subName = 'subs.ass'; subData = shiftAss(s.subText, s.offset); codec = 'ass'; }
        else { subName = 'subs.srt'; subData = toSrt(shifted); codec = 'srt'; }
        const out = `out.${ext}`;
        const args = ['-i', name, '-i', subName, '-map', '0:v?', '-map', '0:a?', '-map', '1:0', '-c:v', 'copy', '-c:a', 'copy', '-c:s', codec,
          '-metadata:s:s:0', `language=${s.lang}`, '-disposition:s:0', 'default'];
        if (ext === 'mp4') args.push('-movflags', '+faststart');
        args.push(out);
        try {
          const [res] = await runJob(status, { inputs: [{ name, file: f }, { name: subName, file: new TextEncoder().encode(subData) }], args, output: out, duration: D, label: 'Adding subtitles' });
          return [{ name: outName(f, '-subtitled', ext), blob: outBlob(res.data, MIME[ext]), note: `${shifted.length} lines · ${s.lang}` }];
        } catch (e) {
          throw new Error(`The video's codecs can't be stored in ${ext.toUpperCase()} without re-encoding. Choose MKV as the container, or use "Burned into the picture". (${e.message})`);
        }
      }
      // Burn-in via libass.
      status.busy('Loading fonts...');
      const family = await ensureFonts(s.font);
      let subName;
      let subData;
      let force = '';
      if (isAss && s.keepAss) { subName = 'subs.ass'; subData = shiftAss(s.subText, s.offset); if (s.font) force = `:force_style='FontName=${family}'`; }
      else {
        subName = 'subs.srt';
        subData = toSrt(shifted);
        const style = [
          `FontName=${family}`, `FontSize=${Math.round((s.size / 100) * 288)}`, `PrimaryColour=${assColor(s.color)}`,
          s.boxed ? 'BorderStyle=3' : 'BorderStyle=1', `OutlineColour=${s.boxed ? '&H80000000' : '&H00000000'}`, `BackColour=${s.boxed ? '&H80000000' : '&H00000000'}`,
          `Outline=${s.boxed ? 4 : s.outline ? 2 : 0}`, 'Shadow=0', `Alignment=${s.pos === 'top' ? 8 : 2}`, 'MarginV=18',
        ];
        force = `:force_style='${style.join(',')}'`;
      }
      const ext = extOf(f.name) === 'webm' ? 'webm' : 'mp4';
      const p = await ffProbe(f);
      const out = `out.${ext}`;
      const args = ['-i', name, '-map', '0:v:0', '-map', '0:a?', '-vf', `${EVEN},subtitles=${subName}:fontsdir=/fonts${force}`, ...videoArgs(ext, 'high', { audio: p.hasAudio }), out];
      const [res] = await runJob(status, { inputs: [{ name, file: f }, { name: subName, file: new TextEncoder().encode(subData) }], args, output: out, duration: D, label: 'Burning subtitles' });
      return [{ name: outName(f, '-subtitled', ext), blob: outBlob(res.data, MIME[ext]), note: `${shifted.length} lines burned in` }];
    },
  });
}
