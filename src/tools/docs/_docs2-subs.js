// Subtitle parsing / writing. Internal cue: { start, end (ms), text (with <i>/<b>/<u> and \n), ass?: {style,name,ml,mr,mv,effect,layer} }

export const SUB_FORMATS = {
  srt: { label: 'SubRip (.srt)', ext: 'srt', mime: 'application/x-subrip' },
  vtt: { label: 'WebVTT (.vtt)', ext: 'vtt', mime: 'text/vtt' },
  ass: { label: 'Advanced SubStation (.ass)', ext: 'ass', mime: 'text/x-ssa' },
  ssa: { label: 'SubStation Alpha (.ssa)', ext: 'ssa', mime: 'text/x-ssa' },
  sbv: { label: 'YouTube SBV (.sbv)', ext: 'sbv', mime: 'text/plain' },
  sub: { label: 'MicroDVD (.sub)', ext: 'sub', mime: 'text/plain' },
  lrc: { label: 'Lyrics (.lrc)', ext: 'lrc', mime: 'text/plain' },
  ttml: { label: 'TTML / DFXP (.ttml)', ext: 'ttml', mime: 'application/ttml+xml' },
  txt: { label: 'Plain text (.txt)', ext: 'txt', mime: 'text/plain' },
  csv: { label: 'Spreadsheet (.csv)', ext: 'csv', mime: 'text/csv' },
};

const pad = (n, w = 2) => String(Math.max(0, Math.floor(n))).padStart(w, '0');
function split(ms) {
  ms = Math.max(0, Math.round(ms));
  return { h: Math.floor(ms / 3600000), m: Math.floor(ms / 60000) % 60, s: Math.floor(ms / 1000) % 60, ms: ms % 1000 };
}
export const fmtSrt = (ms) => { const t = split(ms); return `${pad(t.h)}:${pad(t.m)}:${pad(t.s)},${pad(t.ms, 3)}`; };
export const fmtVtt = (ms) => { const t = split(ms); return `${pad(t.h)}:${pad(t.m)}:${pad(t.s)}.${pad(t.ms, 3)}`; };
const fmtAss = (ms) => { const cs = Math.round(Math.max(0, ms) / 10); return `${Math.floor(cs / 360000)}:${pad(Math.floor(cs / 6000) % 60)}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`; };
const fmtSbv = (ms) => { const t = split(ms); return `${t.h}:${pad(t.m)}:${pad(t.s)}.${pad(t.ms, 3)}`; };
const fmtLrc = (ms) => { const cs = Math.round(Math.max(0, ms) / 10); return `${pad(Math.floor(cs / 6000))}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`; };

/** Parse "01:02:03,456", "02:03.4", "1:02:03.45" etc. into ms. */
export function parseTime(s) {
  const m = /^\s*(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,:](\d{1,3}))?\s*$/.exec(s);
  if (!m) return NaN;
  const frac = m[4] ? Number(m[4].padEnd(3, '0')) : 0;
  return ((Number(m[1] || 0) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000 + frac;
}

const escHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Keep only <i>, <b>, <u> tags (and their closers) - everything else is stripped; other text is unescaped. */
function normalizeTags(s) {
  return s
    .replace(/<\s*(\/?)\s*(i|b|u)\s*>/gi, (m, c, t) => `\u0001${c}${t.toLowerCase()}\u0002`)
    .replace(/<font\b[^>]*>|<\/font>/gi, '')
    .replace(/<[^>\n]{1,200}>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\u0001/g, '<').replace(/\u0002/g, '>');
}
export const stripTags = (s) => s.replace(/<\/?(i|b|u)>/g, '');

/** Detect the format from content (and name as a hint). */
export function detectFormat(text, name = '') {
  const t = text.replace(/^﻿/, '').trimStart();
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (/^WEBVTT/.test(t)) return 'vtt';
  if (/^\[Script Info\]/i.test(t) || /^\[V4\+? Styles\]/im.test(t) || /^Dialogue:/m.test(t)) return /ScriptType:\s*v4\.00\s*$/im.test(t) && !/v4\.00\+/i.test(t) ? 'ssa' : 'ass';
  if (/^<\?xml|^<tt[\s>]/i.test(t) && /<tt[\s>]/i.test(t)) return 'ttml';
  if (/^\{\d+\}\{\d*\}/.test(t)) return 'sub';
  if (/\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->\s*\d/.test(t)) return ext === 'vtt' ? 'vtt' : 'srt';
  if (/^\d+:\d{2}:\d{2}\.\d{3},\d+:\d{2}:\d{2}\.\d{3}/m.test(t)) return 'sbv';
  if (/^\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/m.test(t)) return 'lrc';
  if (/\d{1,2}:\d{2}[.,]\d{1,3}\s*-->\s*\d/.test(t)) return 'vtt';
  return null;
}

function parseSrtLike(text, vtt) {
  const cues = [];
  const blocks = text.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/);
  for (const raw of blocks) {
    const lines = raw.split('\n').filter((l, i, a) => !(i === 0 && !l.trim() && a.length > 1));
    if (vtt && /^(WEBVTT|NOTE|STYLE|REGION)\b/.test(lines[0] || '')) continue;
    const ti = lines.findIndex((l) => l.includes('-->'));
    if (ti < 0 || ti > 2) continue;
    const [a, b] = lines[ti].split('-->');
    const start = parseTime(a.trim().split(/\s+/)[0]);
    const end = parseTime((b || '').trim().split(/\s+/)[0]);
    if (Number.isNaN(start) || Number.isNaN(end)) continue;
    let body = lines.slice(ti + 1).join('\n').replace(/\s+$/, '');
    if (vtt) body = body.replace(/<v(?:\.[^\s>]+)?\s+([^>]+)>/g, (m, who) => `${who.trim()}: `).replace(/<\d{1,2}:[\d:.]+>/g, '');
    body = normalizeTags(body);
    cues.push({ start, end, text: body });
  }
  return cues;
}

function assTagsToHtml(t) {
  let s = t.replace(/\\N/g, '\n').replace(/\\n/g, '\n').replace(/\\h/g, ' ');
  const open = { i: false, b: false, u: false };
  s = s.replace(/\{([^}]*)\}/g, (m, inner) => {
    let out = '';
    for (const mm of inner.matchAll(/\\([ibu])(\d)(?![\d])/g)) {
      const tag = mm[1]; const on = mm[2] !== '0';
      if (on && !open[tag]) { out += `<${tag}>`; open[tag] = true; } else if (!on && open[tag]) { out += `</${tag}>`; open[tag] = false; }
    }
    if (/\\r(?![a-z])/.test(inner)) for (const k of ['u', 'b', 'i']) if (open[k]) { out += `</${k}>`; open[k] = false; }
    return out;
  });
  for (const k of ['u', 'b', 'i']) if (open[k]) s += `</${k}>`;
  return s;
}

function parseAss(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let section = '';
  let fmt = null;
  const cues = [];
  const header = [];
  let inEvents = false;
  for (const line of lines) {
    const sec = /^\s*\[(.+)\]\s*$/.exec(line);
    if (sec) { section = sec[1].toLowerCase(); inEvents = section === 'events'; if (!inEvents) header.push(line); continue; }
    if (!inEvents) { header.push(line); continue; }
    const fm = /^Format:\s*(.*)$/i.exec(line);
    if (fm) { fmt = fm[1].split(',').map((x) => x.trim().toLowerCase()); continue; }
    const dm = /^Dialogue:\s*(.*)$/i.exec(line);
    if (!dm) continue;
    const f = fmt || ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text'];
    const parts = dm[1].split(',');
    const vals = parts.slice(0, f.length - 1);
    vals.push(parts.slice(f.length - 1).join(','));
    const get = (k) => (vals[f.indexOf(k)] || '').trim();
    const start = parseTime(get('start'));
    const end = parseTime(get('end'));
    if (Number.isNaN(start) || Number.isNaN(end)) continue;
    const rawText = vals[f.indexOf('text')] || '';
    cues.push({ start, end, text: assTagsToHtml(rawText), ass: { layer: get('layer') || get('marked') || '0', style: get('style') || 'Default', name: get('name') || get('actor'), ml: get('marginl') || '0', mr: get('marginr') || '0', mv: get('marginv') || '0', effect: get('effect'), raw: rawText } });
  }
  return { cues, assHeader: header.join('\n').trim() };
}

function parseSbv(text) {
  const cues = [];
  for (const raw of text.replace(/\r\n?/g, '\n').split(/\n\s*\n+/)) {
    const lines = raw.split('\n');
    const m = /^(\d+:\d{2}:\d{2}\.\d{1,3}),(\d+:\d{2}:\d{2}\.\d{1,3})/.exec(lines[0] || '');
    if (!m) continue;
    cues.push({ start: parseTime(m[1]), end: parseTime(m[2]), text: normalizeTags(lines.slice(1).join('\n').trim()).replace(/\[br\]/gi, '\n') });
  }
  return cues;
}

function parseMicroDvd(text, fps) {
  const cues = [];
  let rate = fps;
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const m = /^\{(\d+)\}\{(\d*)\}(.*)$/.exec(line.trim());
    if (!m) continue;
    const a = +m[1]; const b = m[2] ? +m[2] : a + Math.round(rate * 3);
    if (a <= 1 && b <= 1 && /^\d+(\.\d+)?$/.test(m[3].trim())) { rate = parseFloat(m[3]); continue; }
    let body = m[3];
    let wrapI = false;
    body = body.replace(/\{y:i\}/gi, () => { wrapI = true; return ''; }).replace(/\{[a-zA-Z]:[^}]*\}/g, '');
    body = body.split('|').map((l) => (/^\/(.*)/.test(l) ? `<i>${l.slice(1)}</i>` : l)).join('\n');
    if (wrapI) body = `<i>${body}</i>`;
    cues.push({ start: (a / rate) * 1000, end: (b / rate) * 1000, text: body });
  }
  return { cues, fps: rate };
}

function parseLrc(text) {
  const items = [];
  let offset = 0;
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const off = /^\[offset:\s*([+-]?\d+)\]/i.exec(line);
    if (off) { offset = +off[1]; continue; }
    const tags = [...line.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (!tags.length) continue;
    const body = line.replace(/\[[^\]]*\]/g, '').replace(/<\d+:\d+(?:\.\d+)?>/g, '').trim();
    for (const t of tags) items.push({ start: (+t[1] * 60 + +t[2]) * 1000 + (t[3] ? Number(t[3].padEnd(3, '0')) : 0), text: body });
  }
  items.sort((a, b) => a.start - b.start);
  const cues = [];
  items.forEach((it, i) => {
    if (!it.text) return;
    const next = items[i + 1];
    const end = next ? Math.min(next.start, it.start + 10000) : it.start + 4000;
    cues.push({ start: Math.max(0, it.start - offset), end: Math.max(0, end - offset), text: it.text });
  });
  return cues;
}

function parseTtml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('The TTML/DFXP file is not well-formed XML.');
  const root = doc.documentElement;
  const getA = (el, name) => { for (const a of el.attributes) if (a.localName === name) return a.value; return null; };
  const fr = parseFloat(getA(root, 'frameRate') || '30') * (getA(root, 'frameRateMultiplier') ? (() => { const [n, d] = getA(root, 'frameRateMultiplier').split(/\s+/).map(Number); return n / d; })() : 1);
  const tick = parseFloat(getA(root, 'tickRate') || '') || fr || 1;
  const t = (v) => {
    if (!v) return NaN;
    v = v.trim();
    let m = /^(\d+):(\d{2}):(\d{2})(?:\.(\d+))?$/.exec(v);
    if (m) return ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000 + (m[4] ? Math.round(parseFloat(`0.${m[4]}`) * 1000) : 0);
    m = /^(\d+):(\d{2}):(\d{2}):(\d+(?:\.\d+)?)$/.exec(v);
    if (m) return ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000 + (+m[4] / fr) * 1000;
    m = /^([\d.]+)(h|m|s|ms|f|t)$/.exec(v);
    if (m) { const n = parseFloat(m[1]); return { h: n * 3600000, m: n * 60000, s: n * 1000, ms: n, f: (n / fr) * 1000, t: (n / tick) * 1000 }[m[2]]; }
    return NaN;
  };
  const styles = {};
  for (const st of doc.getElementsByTagNameNS('*', 'style')) {
    const id = getA(st, 'id');
    if (id) styles[id] = { i: getA(st, 'fontStyle') === 'italic', b: getA(st, 'fontWeight') === 'bold', u: /underline/.test(getA(st, 'textDecoration') || '') };
  }
  const inl = (el) => {
    let s = '';
    for (const c of el.childNodes) {
      if (c.nodeType === 3) s += c.data.replace(/\s+/g, ' ');
      else if (c.nodeType === 1) {
        if (c.localName === 'br') { s += '\n'; continue; }
        const st = styles[getA(c, 'style')] || {};
        const i = getA(c, 'fontStyle') === 'italic' || st.i; const b = getA(c, 'fontWeight') === 'bold' || st.b; const u = /underline/.test(getA(c, 'textDecoration') || '') || st.u;
        let inner = inl(c);
        if (u) inner = `<u>${inner}</u>`; if (b) inner = `<b>${inner}</b>`; if (i) inner = `<i>${inner}</i>`;
        s += inner;
      }
    }
    return s;
  };
  const cues = [];
  const offsetOf = (el) => { let o = 0; for (let p = el.parentElement; p; p = p.parentElement) { const b = t(getA(p, 'begin')); if (!Number.isNaN(b)) o += b; } return o; };
  for (const p of doc.getElementsByTagNameNS('*', 'p')) {
    const off = offsetOf(p);
    const b = t(getA(p, 'begin'));
    let e = t(getA(p, 'end'));
    const d = t(getA(p, 'dur'));
    if (Number.isNaN(e) && !Number.isNaN(d)) e = b + d;
    if (Number.isNaN(b) || Number.isNaN(e)) continue;
    const text = inl(p).split('\n').map((l) => l.trim()).join('\n').trim();
    if (text) cues.push({ start: off + b, end: off + e, text });
  }
  return cues;
}

/** Parse subtitle text. Returns { format, cues, assHeader?, fps? }. */
export function parseSubtitles(text, name = '', { fps = 23.976 } = {}) {
  text = text.replace(/^﻿/, '');
  const format = detectFormat(text, name);
  if (!format) throw new Error(`"${name || 'This file'}" doesn't look like a subtitle file (SRT, VTT, ASS/SSA, SBV, SUB, LRC or TTML).`);
  let res;
  if (format === 'srt') res = { cues: parseSrtLike(text, false) };
  else if (format === 'vtt') res = { cues: parseSrtLike(text, true) };
  else if (format === 'ass' || format === 'ssa') res = parseAss(text);
  else if (format === 'sbv') res = { cues: parseSbv(text) };
  else if (format === 'sub') res = parseMicroDvd(text, fps);
  else if (format === 'lrc') res = { cues: parseLrc(text) };
  else res = { cues: parseTtml(text) };
  res.cues = res.cues.filter((c) => c.end >= c.start && c.text.trim()).sort((a, b) => a.start - b.start || a.end - b.end);
  if (!res.cues.length) throw new Error(`No subtitles were found in "${name || 'the file'}".`);
  return { format, ...res };
}

/**
 * Transform cues. opts: { shiftMs, fromFps, toFps, strip, removeHI, fixOverlaps, minGapMs, firstAt, lastAt }
 */
export function transformCues(cues, o = {}) {
  let out = cues.map((c) => ({ ...c }));
  if (o.fromFps && o.toFps && o.fromFps !== o.toFps) {
    const k = o.fromFps / o.toFps;
    out.forEach((c) => { c.start *= k; c.end *= k; });
  }
  if (Number.isFinite(o.firstAt) && Number.isFinite(o.lastAt) && out.length > 1) {
    // Two-point linear sync: first cue starts at firstAt, last cue starts at lastAt.
    const a0 = out[0].start; const a1 = out[out.length - 1].start;
    if (a1 > a0) { const k = (o.lastAt - o.firstAt) / (a1 - a0); out.forEach((c) => { c.start = o.firstAt + (c.start - a0) * k; c.end = o.firstAt + (c.end - a0) * k; }); }
  }
  if (o.shiftMs) out.forEach((c) => { c.start += o.shiftMs; c.end += o.shiftMs; });
  out = out.filter((c) => c.end > 0).map((c) => ({ ...c, start: Math.max(0, Math.round(c.start)), end: Math.round(c.end) }));
  if (o.removeHI) {
    out = out.map((c) => ({ ...c, ass: c.ass ? { ...c.ass, raw: null } : c.ass, text: c.text
      .replace(/\[[^\]\n]*\]|\([^)\n]*\)|♪[^♪\n]*♪?/g, '')
      .split('\n').map((l) => l.replace(/^\s*(<[ibu]>)?\s*[-–]?\s*[A-Z][A-Z0-9 .'’-]{1,30}:\s*/, '$1').trim()).filter((l) => l && !/^(<\/?[ibu]>)*\s*[-–]?\s*(<\/?[ibu]>)*$/.test(l)).join('\n') }))
      .filter((c) => stripTags(c.text).trim());
  }
  if (o.strip) out = out.map((c) => ({ ...c, text: stripTags(c.text), ass: c.ass ? { ...c.ass, raw: null } : c.ass }));
  if (o.fixOverlaps) {
    const gap = o.minGapMs || 0;
    for (let i = 0; i < out.length - 1; i++) if (out[i].end > out[i + 1].start - gap) out[i].end = Math.max(out[i].start + 1, out[i + 1].start - gap);
  }
  return out;
}

const htmlToAss = (t) => t.replace(/<i>/g, '{\\i1}').replace(/<\/i>/g, '{\\i0}').replace(/<b>/g, '{\\b1}').replace(/<\/b>/g, '{\\b0}').replace(/<u>/g, '{\\u1}').replace(/<\/u>/g, '{\\u0}').replace(/\n/g, '\\N');

function assDoc(cues, { assHeader, title = 'Converted subtitles', ssa = false } = {}) {
  let header = assHeader;
  const reuse = header && !ssa && /\[V4\+ Styles\]/i.test(header);
  if (!reuse) {
    header = ssa
      ? `[Script Info]\nTitle: ${title}\nScriptType: v4.00\nPlayResX: 384\nPlayResY: 288\nWrapStyle: 0\n\n[V4 Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, TertiaryColour, BackColour, Bold, Italic, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, AlphaLevel, Encoding\nStyle: Default,Arial,20,16777215,65535,0,0,0,0,1,2,1,2,10,10,12,0,1`
      : `[Script Info]\nTitle: ${title}\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 0\nScaledBorderAndShadow: yes\nYCbCr Matrix: TV.709\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,64,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,3,1,2,60,60,50,1`;
  }
  const fmt = ssa ? 'Format: Marked, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text' : 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text';
  const lines = cues.map((c) => {
    const a = (reuse && c.ass) || {};
    const text = a.raw != null && reuse ? a.raw : htmlToAss(c.text);
    return `Dialogue: ${ssa ? 'Marked=0' : (a.layer || 0)},${fmtAss(c.start)},${fmtAss(c.end)},${reuse ? (a.style || 'Default') : 'Default'},${a.name || ''},${a.ml || '0'},${a.mr || '0'},${a.mv || '0'},${a.effect || ''},${text}`;
  });
  return `﻿${header.replace(/\s+$/, '')}\n\n[Events]\n${fmt}\n${lines.join('\n')}\n`;
}

function ttmlDoc(cues, lang = 'en') {
  const x = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const body = (t) => {
    // Map our simple tags to spans.
    let out = '';
    const re = /<(\/?)([ibu])>|\n|[^<\n]+|</g;
    const stack = [];
    for (const m of t.matchAll(re)) {
      if (m[0] === '\n') out += '<br/>';
      else if (m[2]) {
        if (!m[1]) { stack.push(m[2]); out += `<span ${{ i: 'tts:fontStyle="italic"', b: 'tts:fontWeight="bold"', u: 'tts:textDecoration="underline"' }[m[2]]}>`; } else if (stack.length) { stack.pop(); out += '</span>'; }
      } else out += x(m[0]);
    }
    while (stack.pop()) out += '</span>';
    return out;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:tts="http://www.w3.org/ns/ttml#styling" xmlns:ttp="http://www.w3.org/ns/ttml#parameter" ttp:timeBase="media" xml:lang="${lang}">
  <head>
    <styling><style xml:id="s1" tts:textAlign="center" tts:color="white" tts:fontFamily="proportionalSansSerif"/></styling>
    <layout><region xml:id="bottom" tts:origin="10% 80%" tts:extent="80% 15%" tts:displayAlign="after" tts:textAlign="center"/></layout>
  </head>
  <body style="s1" region="bottom">
    <div>
${cues.map((c, i) => `      <p xml:id="c${i + 1}" begin="${fmtVtt(c.start)}" end="${fmtVtt(c.end)}">${body(c.text)}</p>`).join('\n')}
    </div>
  </body>
</tt>
`;
}

const csvCell = (s) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** Write cues in a format. */
export function writeSubtitles(cues, format, { fps = 23.976, assHeader, title, lang } = {}) {
  switch (format) {
    case 'srt': return cues.map((c, i) => `${i + 1}\n${fmtSrt(c.start)} --> ${fmtSrt(c.end)}\n${c.text}\n`).join('\n');
    case 'vtt': return `WEBVTT\n\n${cues.map((c, i) => `${i + 1}\n${fmtVtt(c.start)} --> ${fmtVtt(c.end)}\n${c.text.split(/(<\/?[ibu]>)/).map((p) => (/^<\/?[ibu]>$/.test(p) ? p : escHtml(p))).join('').replace(/\n{2,}/g, '\n')}\n`).join('\n')}`;
    case 'ass': return assDoc(cues, { assHeader, title });
    case 'ssa': return assDoc(cues, { title, ssa: true });
    case 'sbv': return cues.map((c) => `${fmtSbv(c.start)},${fmtSbv(c.end)}\n${stripTags(c.text)}\n`).join('\n');
    case 'sub': return cues.map((c) => {
      const lines = c.text.split('\n').map((l) => (/^<i>.*<\/i>$/.test(l) && !/<i>.*<i>/.test(l) ? `/${stripTags(l)}` : stripTags(l)));
      return `{${Math.round((c.start / 1000) * fps)}}{${Math.round((c.end / 1000) * fps)}}${lines.join('|')}`;
    }).join('\r\n') + '\r\n';
    case 'lrc': return `${title ? `[ti:${title}]\n` : ''}${cues.map((c) => `[${fmtLrc(c.start)}]${stripTags(c.text).replace(/\s*\n\s*/g, ' ')}`).join('\n')}\n`;
    case 'ttml': return ttmlDoc(cues, lang);
    case 'txt': return `${cues.map((c) => stripTags(c.text)).join('\n\n')}\n`;
    case 'csv': return `﻿Start,End,Duration (s),Text\n${cues.map((c) => [fmtVtt(c.start), fmtVtt(c.end), ((c.end - c.start) / 1000).toFixed(3), csvCell(stripTags(c.text))].join(',')).join('\n')}\n`;
    default: throw new Error(`Unknown subtitle format: ${format}`);
  }
}
