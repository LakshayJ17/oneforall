import { h, field, select, button, dropzone, createStatus, results, errorMessage, baseName, formatBytes, formatTime, uniqueNamer } from '../../ui.js';
import { VIDEO_ACCEPT, inName, runJob } from './_media-common.js';
import { parseSubs } from './_video2-common.js';
import { getFFmpeg } from '../../lib/ffmpeg.js';
import { probeReport } from '../audio/_media3-common.js';

const IMAGE_CODECS = { hdmv_pgs_subtitle: 'Blu-ray PGS', pgssub: 'Blu-ray PGS', dvd_subtitle: 'DVD VobSub', dvdsub: 'DVD VobSub', dvb_subtitle: 'DVB bitmap', dvbsub: 'DVB bitmap', xsub: 'DivX XSUB' };
const CODEC_LABEL = { subrip: 'SubRip (SRT)', srt: 'SubRip (SRT)', ass: 'ASS / SSA', ssa: 'ASS / SSA', mov_text: 'MP4 timed text', webvtt: 'WebVTT', text: 'Plain text', ttml: 'TTML', eia_608: 'Closed captions (CEA-608)' };
const LANG = { eng: 'English', spa: 'Spanish', fra: 'French', fre: 'French', deu: 'German', ger: 'German', ita: 'Italian', por: 'Portuguese', rus: 'Russian', jpn: 'Japanese', kor: 'Korean', zho: 'Chinese', chi: 'Chinese', hin: 'Hindi', ara: 'Arabic', nld: 'Dutch', dut: 'Dutch', swe: 'Swedish', pol: 'Polish', tur: 'Turkish', ind: 'Indonesian', und: '' };
const FORMATS = [['srt', 'SRT (works everywhere)'], ['vtt', 'WebVTT (web players)'], ['ass', 'ASS (keeps styling)']];
const ENC = { srt: 'srt', vtt: 'webvtt', ass: 'ass' };

/** Subtitle tracks of a parsed report, in subtitle-stream order. */
export function subtitleTracks(info) {
  return info.streams.filter((s) => s.type === 'subtitle').map((s, i) => ({
    n: i, lang: s.language || '', title: s.metadata.title || s.metadata.handler_name || '', codec: s.codec || '', flags: s.flags || [],
    image: !!IMAGE_CODECS[s.codec], label: IMAGE_CODECS[s.codec] || CODEC_LABEL[s.codec] || s.codec,
  }));
}

export async function mount(root) {
  const s = { fmt: 'srt' };
  const status = createStatus();
  const work = h('div', {});
  const out = h('div', {});
  const dz = dropzone({ accept: `${VIDEO_ACCEPT},.mka,.m4a`, label: 'Choose a video', hint: 'MKV, MP4, MOV, WEBM, TS... The subtitles must be inside the file as a track (not burned into the picture).', onFiles: ([f]) => load(f) });
  root.append(h('div', { class: 'tool-work' }, dz, work, status.el, out));
  setTimeout(() => { getFFmpeg().catch(() => {}); }, 1200);

  async function load(file) {
    out.replaceChildren(); work.replaceChildren();
    status.busy(`Looking for subtitle tracks in ${file.name}...`);
    try {
      const info = await probeReport(file, (x) => status.busy(x));
      status.clear();
      render(file, info, subtitleTracks(info));
    } catch (e) { status.error(`Could not read this file. ${errorMessage(e)}`); }
  }

  function render(file, info, tracks) {
    dz.hidden = true;
    const head = h('div', { class: 'panel-head' }, h('h3', {}, file.name), button('Change file', () => { dz.hidden = false; work.replaceChildren(); out.replaceChildren(); status.clear(); }, { variant: 'ghost', iconName: 'RefreshCw' }));
    const meta = h('div', { class: 'mt-info' }, `${formatBytes(file.size)}${info.duration ? ` · ${formatTime(info.duration)}` : ''} · ${info.format || 'video'}`);
    const text = tracks.filter((t) => !t.image);
    if (!tracks.length) {
      work.replaceChildren(h('div', { class: 'card stack' }, head, meta,
        h('p', { class: 'note warn', 'data-none': '1' }, 'This file has no subtitle tracks. If you can see subtitles when it plays, they are part of the picture ("burned in") and cannot be extracted as text. To create subtitles from the speech instead, use the Auto Subtitle Generator.')));
      return;
    }
    const picked = new Set(text.map((t) => t.n));
    const rows = tracks.map((t) => h('tr', { 'data-track': t.n, 'data-image': String(t.image) },
      h('td', {}, t.image ? null : h('input', { type: 'checkbox', checked: true, 'aria-label': `Extract track ${t.n + 1}`, onchange: (e) => { if (e.target.checked) picked.add(t.n); else picked.delete(t.n); btn.disabled = !picked.size; } })),
      h('td', {}, `#${t.n + 1}`),
      h('td', {}, LANG[t.lang] || t.lang || '-', t.title && t.title !== 'SubtitleHandler' && t.title !== (LANG[t.lang] || t.lang) ? h('div', { class: 'field-hint' }, t.title) : null),
      h('td', {}, t.label, t.flags.length ? h('div', { class: 'field-hint' }, t.flags.join(', ')) : null,
        t.image ? h('div', { class: 'field-hint' }, 'Picture-based: stored as images, so it cannot be turned into text.') : null)));
    const btn = button(`Extract subtitles`, run, { iconName: 'Zap', class: 'btn btn-primary btn-lg', disabled: !text.length });
    work.replaceChildren(h('div', { class: 'card stack' }, head, meta,
      h('div', { class: 'm3-scroll' }, h('table', { class: 'm3-table' }, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Track'), h('th', {}, 'Language'), h('th', {}, 'Type'))), h('tbody', {}, rows))),
      tracks.some((t) => t.image) ? h('p', { class: 'note', 'data-image-note': '1' }, 'Picture-based tracks (Blu-ray PGS, DVD VobSub) contain drawings of the text rather than the text itself. Converting them needs character recognition, which this tool does not do.') : null,
      text.length ? field('Save as', select(FORMATS, s.fmt, (v) => { s.fmt = v; })) : null,
      text.length ? h('div', { class: 'run-row' }, btn) : null));

    async function run() {
      btn.disabled = true;
      out.replaceChildren();
      const t0 = performance.now();
      try {
        const name = inName(file);
        const chosen = text.filter((t) => picked.has(t.n));
        // Keep the subtitle times exactly as stored (otherwise ffmpeg can shift them by the audio start offset).
        const args = ['-copyts', '-i', name];
        const outs = [];
        for (const t of chosen) { const o = `sub${t.n}.${s.fmt}`; args.push('-map', `0:s:${t.n}`, '-c:s', ENC[s.fmt], o); outs.push(o); }
        const res = await runJob(status, { inputs: [{ name, file }], args, output: outs, duration: info.duration || undefined, label: 'Extracting subtitles' });
        const unique = uniqueNamer();
        const items = res.map((r) => {
          const t = chosen.find((c) => `sub${c.n}.${s.fmt}` === r.name);
          const txt = new TextDecoder().decode(r.data);
          const cues = parseSubs(txt, s.fmt);
          const tag = t.lang && t.lang !== 'und' ? t.lang : `track${t.n + 1}`;
          return { name: unique(`${baseName(file.name)}.${tag}.${s.fmt}`), blob: new Blob([r.data], { type: s.fmt === 'vtt' ? 'text/vtt' : 'text/plain' }), note: `${cues.length} lines${t.title && t.title !== 'SubtitleHandler' ? ` · ${t.title}` : ''}`, cues: cues.length };
        }).filter((it) => it.blob.size > 0);
        if (!items.length) throw new Error('The selected tracks are empty.');
        status.clear();
        const el = results(items, { zipName: `${baseName(file.name)}-subtitles.zip`, title: items.length > 1 ? `${items.length} subtitle files ready` : 'Your subtitle file is ready' });
        el.append(h('p', { class: 'res-time' }, `Done in ${((performance.now() - t0) / 1000).toFixed(1)}s. Processed entirely on your device.`));
        out.replaceChildren(el);
      } catch (e) { console.warn(e); status.error(errorMessage(e)); } finally { btn.disabled = !picked.size; }
    }
  }
}
