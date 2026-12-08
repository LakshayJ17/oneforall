import './_docs2.css';
import { h, field, select, checkbox, input, simpleTool, uniqueNamer } from '../../ui.js';
import { decodeBytes } from './_docs2-common.js';
import { SUB_FORMATS, parseSubtitles, transformCues, writeSubtitles, fmtSrt, parseTime, stripTags } from './_docs2-subs.js';

const FPS = [[0, 'No change'], [23.976, '23.976'], [24, '24'], [25, '25 (PAL)'], [29.97, '29.97 (NTSC)'], [30, '30'], [50, '50'], [59.94, '59.94'], [60, '60']];
const ACCEPT = '.srt,.vtt,.webvtt,.ass,.ssa,.sbv,.sub,.lrc,.ttml,.dfxp,.xml,.txt,text/vtt,application/x-subrip';

/** "-1.5", "+2", "00:00:01,500", "-0:01.2" → ms */
function parseShift(s) {
  s = String(s || '').trim();
  if (!s) return 0;
  const neg = s.startsWith('-');
  const body = s.replace(/^[+-]/, '');
  let ms;
  if (/^\d+(\.\d+)?$/.test(body)) ms = parseFloat(body) * 1000;
  else ms = parseTime(body.includes(':') && body.split(':').length === 2 ? `0:${body}` : body);
  if (!Number.isFinite(ms)) throw new Error(`"${s}" is not a valid time shift. Use seconds like -1.5 or a time like 00:00:01,500.`);
  return neg ? -ms : ms;
}
const parseAt = (s) => {
  s = String(s || '').trim();
  if (!s) return NaN;
  const ms = /^\d+(\.\d+)?$/.test(s) ? parseFloat(s) * 1000 : parseTime(s.split(':').length === 2 ? `0:${s}` : s);
  if (!Number.isFinite(ms)) throw new Error(`"${s}" is not a valid time. Use hh:mm:ss,mmm.`);
  return ms;
};

export async function mount(root) {
  const parsed = new WeakMap();
  const parseFile = async (f, fps) => {
    const key = `${fps}`;
    const c = parsed.get(f);
    if (c && c.key === key) return c.res;
    const text = decodeBytes(new Uint8Array(await f.arrayBuffer()));
    const res = parseSubtitles(text, f.name, { fps });
    parsed.set(f, { key, res });
    return res;
  };
  const optsFrom = (o) => ({
    shiftMs: parseShift(o.shift),
    fromFps: +o.fromFps || 0,
    toFps: +o.toFps || 0,
    strip: o.strip,
    removeHI: o.removeHI,
    fixOverlaps: o.fixOverlaps,
    minGapMs: 0,
    firstAt: o.sync ? parseAt(o.firstAt) : NaN,
    lastAt: o.sync ? parseAt(o.lastAt) : NaN,
  });

  simpleTool(root, {
    accept: ACCEPT,
    multiple: true,
    dropLabel: 'Drop subtitle files',
    dropHint: 'SRT, VTT, ASS/SSA, SBV, MicroDVD SUB, LRC, TTML/DFXP. Convert, shift timing, change frame rate, clean up.',
    defaults: { format: 'srt', shift: '', fromFps: 0, toFps: 0, subFps: 23.976, strip: false, removeHI: false, fixOverlaps: false, bom: false, sync: false, firstAt: '', lastAt: '' },
    describe: (f) => { const c = parsed.get(f); return c ? `${c.res.cues.length} cues · ${c.res.format.toUpperCase()}` : ''; },
    onFiles: async (state) => {
      const bad = [];
      for (const f of state.files) { try { await parseFile(f, state.opts.subFps); } catch (e) { bad.push(e.message); } }
      if (bad.length) throw new Error(bad.join(' '));
    },
    options: (state) => {
      const o = state.opts;
      const prevBody = h('tbody');
      const prevNote = h('p', { class: 'muted small' });
      const refresh = async () => {
        const f = state.files[0];
        if (!f) return;
        try {
          const res = await parseFile(f, o.subFps);
          const cues = transformCues(res.cues, optsFrom(o));
          prevBody.replaceChildren(...cues.slice(0, 8).map((c, i) => h('tr', {}, h('td', { class: 'd2-t' }, String(i + 1)), h('td', { class: 'd2-t' }, `${fmtSrt(c.start)} → ${fmtSrt(c.end)}`), h('td', { class: 'd2-x' }, stripTags(c.text)))));
          prevNote.textContent = `Preview of ${f.name}: ${cues.length} of ${res.cues.length} cues${cues.length > 8 ? ' (first 8 shown)' : ''}.`;
        } catch (e) { prevNote.textContent = e.message; }
      };
      let t = null;
      const later = () => { clearTimeout(t); t = setTimeout(refresh, 150); };
      const syncBox = h('div', { class: 'grid2' },
        field('First subtitle should start at', input({ value: o.firstAt, placeholder: '00:00:12,300', oninput: (e) => { o.firstAt = e.target.value; later(); } })),
        field('Last subtitle should start at', input({ value: o.lastAt, placeholder: '01:42:05,000', oninput: (e) => { o.lastAt = e.target.value; later(); } })));
      syncBox.hidden = !o.sync;
      const box = h('div', { class: 'stack' },
        field('Convert to', select(Object.entries(SUB_FORMATS).map(([k, v]) => [k, v.label]), o.format, (v) => { o.format = v; })),
        field('Shift timing', input({ value: o.shift, placeholder: 'e.g. 2.5 or -1.2 seconds, or -00:00:01,500', oninput: (e) => { o.shift = e.target.value; later(); } }), 'Positive delays the subtitles, negative shows them earlier.'),
        h('div', { class: 'grid2' },
          field('Frame rate: from', select(FPS, o.fromFps, (v) => { o.fromFps = +v; later(); })),
          field('to', select(FPS, o.toFps, (v) => { o.toFps = +v; later(); }))),
        checkbox('Two-point sync (fix drift: set when the first and last lines should appear)', o.sync, (v) => { o.sync = v; syncBox.hidden = !v; later(); }),
        syncBox,
        checkbox('Remove formatting tags (italic, bold, colours)', o.strip, (v) => { o.strip = v; later(); }),
        checkbox('Remove hearing-impaired text ([music], (laughs), NAME:)', o.removeHI, (v) => { o.removeHI = v; later(); }),
        checkbox('Fix overlapping subtitles', o.fixOverlaps, (v) => { o.fixOverlaps = v; later(); }),
        field('Frame rate of MicroDVD .sub files', select(FPS.slice(1), o.subFps, (v) => { o.subFps = +v; later(); }), 'Used to read and write frame-based .sub files.'),
        checkbox('Add UTF-8 BOM (helps some old players and Excel)', o.bom, (v) => { o.bom = v; }),
        h('div', { class: 'd2-cues' }, h('table', {}, prevBody)), prevNote);
      refresh();
      return box;
    },
    actionLabel: 'Convert subtitles',
    run: async (state, status) => {
      const o = state.opts;
      const fmt = SUB_FORMATS[o.format];
      const tr = optsFrom(o);
      const uniq = uniqueNamer();
      const items = [];
      let i = 0;
      for (const f of state.files) {
        status.progress(i++ / state.files.length, `Converting ${f.name}...`);
        const res = await parseFile(f, o.subFps);
        const cues = transformCues(res.cues, tr);
        if (!cues.length) throw new Error(`No subtitles left in "${f.name}" after these changes.`);
        let text = writeSubtitles(cues, o.format, { fps: o.subFps, assHeader: res.format === 'ass' ? res.assHeader : null, title: f.name.replace(/\.[^.]+$/, '') });
        text = text.replace(/^﻿/, '');
        if (o.bom || o.format === 'ass' || o.format === 'ssa' || o.format === 'csv') text = `﻿${text}`;
        if (o.format === 'srt' || o.format === 'sub') text = text.replace(/\r?\n/g, '\r\n');
        const base = f.name.replace(/\.[^.]+$/, '');
        items.push({ name: uniq(`${base}.${fmt.ext}`), blob: new Blob([text], { type: `${fmt.mime};charset=utf-8` }), note: `${cues.length} cues` });
      }
      return { items, zipName: 'subtitles.zip' };
    },
  });
}
