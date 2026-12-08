import { h, icon, dropzone, createStatus, button, download, formatBytes, formatTime, errorMessage, baseName } from '../../ui.js';
import { runFFmpeg, getFFmpeg } from '../../lib/ffmpeg.js';
import { inName } from './_media-common.js';
import './_video2-common.js';

/** Split on commas that are not inside parentheses/brackets. */
function splitTop(str) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of str) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const indentOf = (l) => /^ */.exec(l)[0].length;

/** Parse the "ffmpeg -i" report into a structured object. */
export function parseReport(lines) {
  const info = { format: '', formatLong: '', duration: null, start: null, bitrate: null, metadata: {}, chapters: [], streams: [] };
  let ctx = null; // object receiving "Metadata:" key/values
  let ctxIndent = 0;
  for (const raw of lines) {
    const line = raw.replace(/\r/g, '');
    if (!line.trim()) continue;
    const ind = indentOf(line);
    const t = line.trim();
    let m;
    if ((m = /^Input #\d+, (.+?), from '/.exec(t))) { info.format = m[1]; ctx = null; continue; }
    if (/^Metadata:$/.test(t)) {
      // Metadata belongs to whatever came just before at a lower indent.
      if (ind <= 2) ctx = info.metadata;
      else if (info._last) ctx = info._last.metadata;
      ctxIndent = ind;
      continue;
    }
    if ((m = /^Duration:\s*([\d:.]+|N\/A)(?:, start:\s*([-\d.]+))?(?:, bitrate:\s*(\d+)\s*kb\/s)?/.exec(t))) {
      if (m[1] !== 'N/A') { const [hh, mm, ss] = m[1].split(':'); info.duration = +hh * 3600 + +mm * 60 + +ss; }
      if (m[2]) info.start = +m[2];
      if (m[3]) info.bitrate = +m[3] * 1000;
      ctx = null;
      continue;
    }
    if ((m = /^Chapter #\d+:(\d+): start ([-\d.]+), end ([-\d.]+)/.exec(t))) {
      const c = { index: +m[1], start: +m[2], end: +m[3], metadata: {} };
      info.chapters.push(c);
      info._last = c;
      ctx = null;
      continue;
    }
    if ((m = /^Stream #\d+:(\d+)(?:\[(0x[0-9a-f]+)\])?(?:\(([^)]+)\))?: (\w+): (.*)$/i.exec(t))) {
      const st = { index: +m[1], id: m[2] || null, language: m[3] || null, type: m[4].toLowerCase(), metadata: {}, flags: [] };
      const rest = m[5];
      const flagRe = /\((default|forced|attached pic|dub|original|comment|lyrics|karaoke|hearing impaired|visual impaired|clean effects|captions|descriptions|metadata|dependent|still image)\)/g;
      let f;
      while ((f = flagRe.exec(rest))) st.flags.push(f[1]);
      const body = rest.replace(flagRe, '').trim();
      const segs = splitTop(body);
      const head = segs.shift() || '';
      const cm = /^([\w-]+)(?:\s+\(([^)]+)\))?(?:\s+\(([^)]+)\))?/.exec(head);
      if (cm) {
        st.codec = cm[1];
        if (cm[3]) { st.profile = cm[2]; st.tag = cm[3]; } else if (cm[2]) { if (/\/ 0x/.test(cm[2])) st.tag = cm[2]; else st.profile = cm[2]; }
      }
      for (const sgm of segs) {
        let q;
        if ((q = /^(\d{1,5})x(\d{1,5})(?:\s*\[SAR (\d+:\d+) DAR (\d+:\d+)\])?/.exec(sgm))) { st.width = +q[1]; st.height = +q[2]; if (q[3]) { st.sar = q[3]; st.dar = q[4]; } }
        else if ((q = /^([\d.]+)\s*kb\/s/.exec(sgm))) st.bitrate = +q[1] * 1000;
        else if ((q = /^([\d.]+k?)\s*fps/.exec(sgm))) st.fps = q[1].endsWith('k') ? parseFloat(q[1]) * 1000 : +q[1];
        else if ((q = /^([\d.]+k?)\s*tbr/.exec(sgm))) st.tbr = q[1];
        else if (/tbn$|tbc$/.test(sgm)) { /* time bases, skip */ }
        else if ((q = /^(\d+)\s*Hz/.exec(sgm))) st.sampleRate = +q[1];
        else if (st.type === 'audio' && /^(mono|stereo|2\.1|3\.0|quad|4\.0|5\.0|5\.1|6\.1|7\.1|downmix|hexagonal|octagonal|\d+ channels)(\(.*\))?$/.test(sgm)) st.channels = sgm;
        else if (st.type === 'audio' && /^(u8|s16|s32|s64|flt|dbl)p?(\s*\(\d+ bit\))?$/.test(sgm)) st.sampleFormat = sgm;
        else if (st.type === 'video' && !st.pixelFormat && /^[a-z0-9_]+(\(.*\))?$/i.test(sgm) && /yuv|rgb|bgr|gray|nv|pal|ya|p0|gbr|monob|monow|argb|rgba|bgra/i.test(sgm)) {
          st.pixelFormat = sgm.replace(/\(.*$/, '');
          const extra = /\((.*)\)/.exec(sgm);
          if (extra) st.color = extra[1];
        } else (st.extra ||= []).push(sgm);
      }
      info.streams.push(st);
      info._last = st;
      ctx = null;
      continue;
    }
    if (ctx && ind > ctxIndent && (m = /^([^:]+?)\s*:\s?(.*)$/.exec(t))) {
      const k = m[1].trim();
      ctx[k] = ctx[k] != null && ctx[k] !== '' ? `${ctx[k]}\n${m[2]}` : m[2];
      continue;
    }
    if (ctx && ind > ctxIndent && /^:\s?/.test(t)) {
      // continuation line of a multi-line tag value
      const keys = Object.keys(ctx);
      if (keys.length) ctx[keys[keys.length - 1]] += `\n${t.replace(/^:\s?/, '')}`;
      continue;
    }
    if (ind <= ctxIndent) ctx = null;
  }
  delete info._last;
  for (const c of info.chapters) delete c._;
  return info;
}

const kbps = (b) => (b >= 1e6 ? `${(b / 1e6).toFixed(2)} Mb/s` : `${Math.round(b / 1000)} kb/s`);

export async function mount(root) {
  const status = createStatus();
  const out = h('div', { class: 'stack' });
  let current = null;

  const zone = dropzone({ accept: '*', label: 'Choose a media file', hint: 'Video, audio or image: MP4, MKV, MOV, WEBM, AVI, MP3, FLAC, WAV, M4A, OGG and more.', onFiles: (f) => inspect(f[0]) });
  const again = dropzone({ accept: '*', compact: true, label: 'Inspect another file', onFiles: (f) => inspect(f[0]) });
  again.hidden = true;
  root.append(h('div', { class: 'tool-work' }, zone, status.el, out, again));
  setTimeout(() => { getFFmpeg().catch(() => {}); }, 1500);

  async function inspect(file) {
    current = file;
    out.replaceChildren();
    status.busy(`Reading ${file.name}...`);
    const lines = [];
    const name = inName(file);
    try {
      await runFFmpeg({
        inputs: [{ name, file }],
        args: ['-hide_banner', '-i', name, '-t', '0', '-f', 'ffmetadata', 'mi_meta.txt'],
        output: 'mi_meta.txt',
        onStatus: (s) => { if (/Loading/.test(s)) status.busy(s); },
        onLog: (l) => lines.push(l),
      }).catch((e) => { if (!lines.some((l) => /Stream #|Duration:/.test(l))) throw e; });
    } catch (e) {
      if (current !== file) return;
      const invalid = lines.some((l) => /Invalid data found|could not find codec|moov atom not found/i.test(l));
      status.error(invalid ? 'This file isn\'t a media format that can be read, or it is damaged.' : errorMessage(e));
      return;
    }
    if (current !== file) return;
    const report = lines.join('\n');
    const info = parseReport(lines);
    if (!info.streams.length && info.duration == null) {
      status.error('No audio, video or image streams were found in this file.');
      return;
    }
    status.clear();
    zone.hidden = true;
    again.hidden = false;
    render(file, info, report);
  }

  function render(file, info, report) {
    const json = {
      file: { name: file.name, size: file.size, type: file.type || null, lastModified: file.lastModified ? new Date(file.lastModified).toISOString() : null },
      format: info.format, duration: info.duration, start: info.start, bitrate: info.bitrate, metadata: info.metadata, chapters: info.chapters, streams: info.streams,
    };
    const kv = (pairs) => h('dl', { class: 'v2-kv' }, pairs.filter(([, v]) => v != null && v !== '').flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))]));
    const metaList = (md) => { const e = Object.entries(md); return e.length ? kv(e) : null; };
    const general = h('div', { class: 'card stack' },
      h('h3', {}, icon('FileVideo', 18), ' General'),
      kv([
        ['File name', file.name], ['File size', `${formatBytes(file.size)} (${file.size.toLocaleString()} bytes)`],
        ['Container', info.format], ['Duration', info.duration != null ? `${formatTime(info.duration)} (${info.duration.toFixed(3)} s)` : null],
        ['Overall bitrate', info.bitrate ? kbps(info.bitrate) : (info.duration ? `${kbps((file.size * 8) / info.duration)} (estimated)` : null)],
        ['Start time', info.start != null ? `${info.start} s` : null],
        ['Streams', `${info.streams.length} (${['video', 'audio', 'subtitle', 'data', 'attachment'].map((t) => [t, info.streams.filter((s) => s.type === t).length]).filter(([, n]) => n).map(([t, n]) => `${n} ${t}`).join(', ')})`],
        ['Last modified', file.lastModified ? new Date(file.lastModified).toLocaleString() : null],
      ]),
      Object.keys(info.metadata).length ? h('h4', { class: 'muted small' }, 'Tags') : null,
      metaList(info.metadata));
    const streams = h('div', { class: 'v2-streams' }, info.streams.map((st) => {
      const ic = st.type === 'video' ? (st.flags.includes('attached pic') ? 'Image' : 'Film') : st.type === 'audio' ? 'AudioLines' : st.type === 'subtitle' ? 'Captions' : 'Binary';
      return h('div', { class: 'v2-stream' },
        h('h4', {}, icon(ic, 18), `Stream #${st.index}`, h('span', { class: 'v2-tag' }, st.flags.includes('attached pic') ? 'cover art' : st.type)),
        kv([
          ['Codec', st.codec ? `${st.codec}${st.profile ? ` (${st.profile})` : ''}` : null],
          ['Codec tag', st.tag],
          ['Resolution', st.width ? `${st.width}×${st.height}` : null],
          ['Aspect ratio', st.dar ? `${st.dar} (pixel ${st.sar})` : null],
          ['Frame rate', st.fps ? `${st.fps} fps` : st.tbr ? `${st.tbr} (tbr)` : null],
          ['Pixel format', st.pixelFormat],
          ['Details', st.color],
          ['Sample rate', st.sampleRate ? `${st.sampleRate.toLocaleString()} Hz` : null],
          ['Channels', st.channels],
          ['Sample format', st.sampleFormat],
          ['Bitrate', st.bitrate ? kbps(st.bitrate) : null],
          ['Language', st.language && st.language !== 'und' ? st.language : null],
          ['Flags', st.flags.filter((f) => f !== 'attached pic').join(', ')],
          ['Other', st.extra ? st.extra.join(', ') : null],
        ]),
        metaList(st.metadata));
    }));
    const chapters = info.chapters.length ? h('div', { class: 'card stack' }, h('h3', {}, icon('ListOrdered', 18), ` Chapters (${info.chapters.length})`),
      h('div', { class: 'v2-cues' }, info.chapters.map((c) => h('div', { class: 'v2-cue' }, h('time', {}, `${formatTime(c.start)} → ${formatTime(c.end)}`), h('span', {}, c.metadata.title || `Chapter ${c.index + 1}`))))) : null;
    const text = buildText(json);
    const copyBtn = (label, val) => button(label, async (e) => {
      const b = e.currentTarget;
      try { await navigator.clipboard.writeText(val); b.lastChild.textContent = 'Copied!'; } catch { b.lastChild.textContent = 'Copy failed'; }
      setTimeout(() => { b.lastChild.textContent = label; }, 1500);
    }, { variant: 'secondary', iconName: 'Copy' });
    const jsonStr = JSON.stringify(json, null, 2);
    const raw = h('details', { class: 'card' }, h('summary', { style: { cursor: 'pointer', fontWeight: '600' } }, 'Raw ffmpeg report'), h('pre', { class: 'output-box', style: { marginTop: '12px' } }, report.trim()));
    out.replaceChildren(...[
      h('div', { class: 'res-actions' },
        copyBtn('Copy as text', text), copyBtn('Copy as JSON', jsonStr),
        button('Download JSON', () => download(new Blob([jsonStr], { type: 'application/json' }), `${baseName(file.name)}-mediainfo.json`), { variant: 'secondary', iconName: 'Download' })),
      general,
      info.streams.length ? h('h3', {}, 'Streams') : null,
      streams, chapters, raw].filter(Boolean));
  }
}

function buildText(j) {
  const L = [];
  L.push(`File: ${j.file.name}`, `Size: ${formatBytes(j.file.size)} (${j.file.size} bytes)`, `Container: ${j.format}`);
  if (j.duration != null) L.push(`Duration: ${formatTime(j.duration)} (${j.duration.toFixed(3)} s)`);
  if (j.bitrate) L.push(`Overall bitrate: ${kbps(j.bitrate)}`);
  for (const [k, v] of Object.entries(j.metadata)) L.push(`  ${k}: ${v}`);
  for (const s of j.streams) {
    L.push('', `Stream #${s.index} (${s.type})${s.language ? ` [${s.language}]` : ''}`);
    const add = (k, v) => { if (v != null && v !== '') L.push(`  ${k}: ${v}`); };
    add('Codec', s.codec ? `${s.codec}${s.profile ? ` (${s.profile})` : ''}` : null);
    add('Resolution', s.width ? `${s.width}x${s.height}` : null);
    add('Display aspect', s.dar);
    add('Frame rate', s.fps ? `${s.fps} fps` : null);
    add('Pixel format', s.pixelFormat);
    add('Sample rate', s.sampleRate ? `${s.sampleRate} Hz` : null);
    add('Channels', s.channels);
    add('Sample format', s.sampleFormat);
    add('Bitrate', s.bitrate ? kbps(s.bitrate) : null);
    add('Flags', s.flags.join(', '));
    for (const [k, v] of Object.entries(s.metadata)) add(k, v);
  }
  if (j.chapters.length) { L.push('', 'Chapters:'); j.chapters.forEach((c) => L.push(`  ${formatTime(c.start)} - ${formatTime(c.end)}  ${c.metadata.title || ''}`)); }
  return L.join('\n');
}
