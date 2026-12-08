// Tag helpers for the MP3 Tag Editor (pure, no DOM): ffmetadata parsing, filename patterns, FLAC picture blocks.

export const FIELDS = [
  ['title', 'Title'], ['artist', 'Artist'], ['album', 'Album'], ['album_artist', 'Album artist'], ['date', 'Year'], ['track', 'Track'], ['disc', 'Disc'],
  ['genre', 'Genre'], ['composer', 'Composer'], ['comment', 'Comment'], ['lyrics', 'Lyrics'],
];
export const FIELD_KEYS = FIELDS.map((f) => f[0]);

// Native tag names (as ffmpeg reports them) → our field names.
const ALIASES = {
  title: 'title', tit2: 'title', inam: 'title', artist: 'artist', tpe1: 'artist', iart: 'artist', album: 'album', talb: 'album', iprd: 'album',
  album_artist: 'album_artist', albumartist: 'album_artist', 'album artist': 'album_artist', tpe2: 'album_artist',
  date: 'date', year: 'date', tyer: 'date', tdrc: 'date', icrd: 'date', originaldate: null,
  track: 'track', tracknumber: 'track', trck: 'track', iprt: 'track', itrk: 'track', disc: 'disc', discnumber: 'disc', tpos: 'disc',
  genre: 'genre', tcon: 'genre', ignr: 'genre', composer: 'composer', tcom: 'composer', comment: 'comment', description: 'comment', icmt: 'comment',
  lyrics: 'lyrics', unsyncedlyrics: 'lyrics', uslt: 'lyrics',
};

/** Parse an ffmetadata file into { key: value } (global section only). */
export function parseFFMeta(text) {
  const out = {};
  let section = '';
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (!line || line[0] === ';' || line[0] === '#') continue;
    if (line[0] === '[') { section = line; continue; }
    if (section) continue;
    // A trailing unescaped backslash continues the value on the next line.
    while (/(^|[^\\])(\\\\)*\\$/.test(line) && i + 1 < lines.length) line = `${line.slice(0, -1)}\n${lines[++i]}`;
    let eq = -1;
    for (let j = 0; j < line.length; j++) { if (line[j] === '\\') { j++; continue; } if (line[j] === '=') { eq = j; break; } }
    if (eq < 0) continue;
    const un = (s) => s.replace(/\\([\s\S])/g, '$1');
    out[un(line.slice(0, eq))] = un(line.slice(eq + 1));
  }
  return out;
}

/** Map raw tag dictionaries (global first, then stream) to our fields. Returns { tags, raw: {field: originalKey[]} }. */
export function normalizeTags(...dicts) {
  const tags = {};
  const keys = {};
  for (const d of dicts) {
    for (const [k, v] of Object.entries(d || {})) {
      const lk = k.toLowerCase();
      let f = ALIASES[lk];
      if (f === undefined && /^lyrics(-|$)/.test(lk)) f = 'lyrics';
      if (!f) continue;
      (keys[f] ||= []).push(k);
      if (tags[f] == null || tags[f] === '') tags[f] = String(v);
    }
  }
  if (tags.date && /^\d{4}-\d\d-\d\dT/.test(tags.date)) tags.date = tags.date.slice(0, 10);
  return { tags, keys };
}

const TOKENS = { artist: 'artist', title: 'title', album: 'album', track: 'track', year: 'date', albumartist: 'album_artist', disc: 'disc', genre: 'genre', composer: 'composer' };
export const PATTERN_HELP = Object.keys(TOKENS).map((t) => `%${t}%`).join(' ');

/** "%artist% - %title%" + "Queen - Bohemian Rhapsody" → { artist, title } or null when the name does not fit. */
export function tagsFromName(pattern, name) {
  const fields = [];
  let re = '^';
  let last = 0;
  const tok = /%([a-z_]+)%/gi;
  let m;
  while ((m = tok.exec(pattern))) {
    re += pattern.slice(last, m.index).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
    const key = m[1].toLowerCase();
    if (key === 'skip' || key === 'dummy') re += '.+?';
    else if (TOKENS[key]) { fields.push(TOKENS[key]); re += TOKENS[key] === 'track' || TOKENS[key] === 'disc' ? '(\\d+)' : TOKENS[key] === 'date' ? '(\\d{4})' : '(.+?)'; } else return null;
    last = m.index + m[0].length;
  }
  re += pattern.slice(last).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*') + '$';
  if (!fields.length) return null;
  const r = new RegExp(re).exec(name.trim());
  if (!r) return null;
  const out = {};
  fields.forEach((f, i) => { out[f] = r[i + 1].trim(); });
  return out;
}

/** Build a file name from tags. Track numbers are zero-padded to 2 digits; characters not allowed in file names are replaced. */
export function nameFromTags(pattern, tags, fallback = '') {
  let empty = false;
  let s = pattern.replace(/%([a-z_]+)%/gi, (all, k) => {
    const f = TOKENS[k.toLowerCase()];
    if (!f) return all;
    let v = (tags[f] || '').trim();
    if (f === 'track' || f === 'disc') { v = v.split('/')[0]; if (/^\d$/.test(v)) v = `0${v}`; }
    if (f === 'date') v = v.slice(0, 4);
    if (!v) empty = true;
    return v;
  });
  s = s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').trim().replace(/^[.\s-]+|[.\s-]+$/g, '');
  return !s || (empty && !s.replace(/[\s_-]/g, '')) ? fallback : s.slice(0, 180);
}

function b64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return (typeof btoa === 'function' ? btoa : (x) => Buffer.from(x, 'binary').toString('base64'))(s);
}

/** Base64 METADATA_BLOCK_PICTURE (front cover) for Ogg Vorbis / Opus comments. */
export function flacPictureBlock(data, mime, width = 0, height = 0) {
  const enc = new TextEncoder();
  const m = enc.encode(mime);
  const buf = new Uint8Array(32 + m.length + data.length);
  const dv = new DataView(buf.buffer);
  let o = 0;
  dv.setUint32(o, 3); o += 4;               // picture type: front cover
  dv.setUint32(o, m.length); o += 4; buf.set(m, o); o += m.length;
  dv.setUint32(o, 0); o += 4;               // description length
  dv.setUint32(o, width); o += 4; dv.setUint32(o, height); o += 4;
  dv.setUint32(o, 24); o += 4; dv.setUint32(o, 0); o += 4; // depth, indexed colours
  dv.setUint32(o, data.length); o += 4; buf.set(data, o);
  return b64(buf);
}

/** What the container can hold. */
export function capabilities(ext) {
  const e = ext.toLowerCase();
  if (e === 'mp3') return { cover: 'stream', where: 'global', lyricsKey: 'lyrics', label: 'ID3v2' };
  if (['m4a', 'm4b', 'mp4', 'aac'].includes(e)) return { cover: e === 'aac' ? null : 'stream', where: 'global', lyricsKey: 'lyrics', label: 'iTunes tags', readOnly: e === 'aac' };
  if (e === 'flac') return { cover: 'stream', where: 'global', lyricsKey: 'LYRICS', label: 'Vorbis comments' };
  if (['ogg', 'oga', 'opus'].includes(e)) return { cover: 'block', where: 'stream', lyricsKey: 'LYRICS', label: 'Vorbis comments' };
  if (e === 'wav') return { cover: null, where: 'global', lyricsKey: null, label: 'RIFF INFO', limited: ['title', 'artist', 'album', 'date', 'track', 'genre', 'comment'] };
  return null;
}

/**
 * ffmpeg's ID3 writer stores a comment as TXXX:comment and lyrics as TXXX:USLT, which players ignore. Rewrite
 * such frames into standard COMM / USLT frames (language "eng", empty description). Only the tag is touched; the audio bytes
 * after it are returned unchanged. Returns the input when there is nothing to do or the tag is unusual.
 */
export function id3CommentFix(b) {
  if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return b;
  const ver = b[3], flags = b[5];
  if ((ver !== 3 && ver !== 4) || flags & 0xc0) return b; // unsynchronised or extended header: leave alone
  const ss = (i) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];
  const end = 10 + ss(6);
  if (end > b.length) return b;
  const frames = [];
  let pos = 10, changed = false;
  while (pos + 10 <= end && b[pos] !== 0) {
    const id = String.fromCharCode(b[pos], b[pos + 1], b[pos + 2], b[pos + 3]);
    const size = ver === 4 ? ss(pos + 4) : ((b[pos + 4] << 24) >>> 0) + (b[pos + 5] << 16) + (b[pos + 6] << 8) + b[pos + 7];
    if (pos + 10 + size > end) return b;
    let frame = b.subarray(pos, pos + 10 + size);
    const data = b.subarray(pos + 10, pos + 10 + size);
    if (id === 'TXXX' && b[pos + 8] === 0 && b[pos + 9] === 0 && size > 1) {
      const enc = data[0];
      const wide = enc === 1 || enc === 2;
      let i = 1;
      if (wide) { while (i + 1 < data.length && (data[i] || data[i + 1])) i += 2; } else { while (i < data.length && data[i]) i++; }
      const descBytes = data.subarray(1, i);
      const desc = wide ? new TextDecoder(enc === 2 ? 'utf-16be' : 'utf-16').decode(descBytes) : new TextDecoder(enc === 3 ? 'utf-8' : 'latin1').decode(descBytes);
      const kind = { comment: 'COMM', uslt: 'USLT', lyrics: 'USLT', 'lyrics-eng': 'USLT', unsyncedlyrics: 'USLT' }[desc.replace(/^\uFEFF/, '').toLowerCase()];
      if (kind) {
        const value = data.subarray(i + (wide ? 2 : 1));
        const emptyDesc = enc === 1 ? [0xff, 0xfe, 0, 0] : wide ? [0, 0] : [0];
        const body = new Uint8Array(1 + 3 + emptyDesc.length + value.length);
        body.set([enc, 0x65, 0x6e, 0x67, ...emptyDesc]); body.set(value, 4 + emptyDesc.length);
        const n = body.length;
        frame = new Uint8Array(10 + n);
        frame.set([...kind].map((c) => c.charCodeAt(0)));
        frame.set(ver === 4 ? [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127] : [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255], 4);
        frame.set(body, 10);
        changed = true;
      }
    }
    frames.push(frame);
    pos += 10 + size;
  }
  if (!changed) return b;
  const oldUsed = pos - 10, room = end - 10;
  const used = frames.reduce((a, f) => a + f.length, 0);
  const total = Math.max(used, room - oldUsed + used >= used ? room - oldUsed + used : used);
  const out = new Uint8Array(10 + total + (b.length - end));
  out.set(b.subarray(0, 10));
  out.set([(total >> 21) & 127, (total >> 14) & 127, (total >> 7) & 127, total & 127], 6);
  let o = 10;
  for (const f of frames) { out.set(f, o); o += f.length; }
  out.set(b.subarray(end), 10 + total);
  return out;
}
