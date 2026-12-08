// Subtitle Editor & Sync: open SRT/VTT/ASS/SSA/SBV/SUB/LRC/TTML in any encoding, edit lines in a table with a local
// video preview, fix timing (shift, two-point resync, frame rate), clean up (overlaps, durations, long lines, formatting,
// hearing-impaired notes), find & replace, merge two languages, join or split, and save in any format.
import { h, field, select, input, numberInput, checkbox, button, dropzone, results, createStatus, errorMessage, presetStore } from '../../ui.js';
import { baseOf, safeName, put, detectEncoding, ENCODINGS, statGrid, presetTo } from './_files-common.js';
import { parseSubtitles, writeSubtitles, transformCues, SUB_FORMATS, fmtSrt, parseTime } from './_docs2-subs.js';
import { shiftCues, resync, convertFps, splitLong, fixDurations, fixOverlaps, findReplace, mergeBilingual, joinCues, splitCues, problems, PROBLEM_LABEL, sortCues, wrapText } from './_files-subs.js';

const ACCEPT = '.srt,.vtt,.ass,.ssa,.sbv,.sub,.lrc,.ttml,.dfxp,.xml,.txt,text/vtt,application/x-subrip';
const PAGE = 100;
const FPS = [['23.976', '23.976'], ['24', '24'], ['25', '25 (PAL)'], ['29.97', '29.97 (NTSC)'], ['30', '30'], ['50', '50'], ['59.94', '59.94'], ['60', '60']];
const t2s = (ms) => fmtSrt(ms);
const s2t = (s) => { const v = parseTime(String(s).trim().replace('.', ',')); if (!Number.isFinite(v)) throw new Error(`"${s}" is not a time. Use the form 00:01:23,456.`); return v; };

async function readSub(file, encoding) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const det = encoding ? { encoding, text: new TextDecoder(encoding).decode(bytes), confident: true } : detectEncoding(bytes);
  const parsed = parseSubtitles(det.text, file.name);
  return { ...parsed, encoding: det.encoding, confident: det.confident, name: file.name, file };
}

export async function mount(root) {
  const status = createStatus();
  const main = h('div', { class: 'fx-wrap' }); const out = h('div', {});
  let doc = null; // { cues, format, assHeader, encoding, name, file }
  let undo = []; let redo = []; let page = 0; let sel = -1; let panel = 'timing';
  let video = null; let videoUrl = ''; let trackUrl = ''; let second = null;
  const o = { to: presetTo(presetStore, Object.keys(SUB_FORMATS), ''), bom: false, maxChars: 42, maxCps: 21, minMs: 1000, gapMs: 84 };

  const commit = (cues, msg) => { undo.push(doc.cues); if (undo.length > 100) undo.shift(); redo = []; doc.cues = sortCues(cues); if (msg) status.success(msg); render(); };
  const open = async (file, enc) => {
    try { doc = await readSub(file, enc); undo = []; redo = []; page = 0; sel = -1; if (!o.to || !SUB_FORMATS[o.to]) o.to = doc.format; out.replaceChildren(); status.clear(); render(); } catch (e) { status.error(errorMessage(e)); }
  };
  const dz = dropzone({ accept: ACCEPT, multiple: false, label: 'Drop a subtitle file', hint: 'SRT, VTT, ASS/SSA, SBV, MicroDVD SUB, LRC or TTML, in any text encoding. You can add the video afterwards to check the timing.', onFiles: ([f]) => open(f) });

  /* ----- video ----- */
  const refreshTrack = () => {
    if (!video) return;
    if (trackUrl) URL.revokeObjectURL(trackUrl);
    trackUrl = URL.createObjectURL(new Blob([writeSubtitles(doc.cues, 'vtt')], { type: 'text/vtt' }));
    video.querySelectorAll('track').forEach((t) => t.remove());
    const tr = h('track', { kind: 'subtitles', label: 'Editing', srclang: 'und', src: trackUrl, default: true });
    video.append(tr); tr.track.mode = 'showing';
  };
  const cueAt = (ms) => { let lo = 0; let hi = doc.cues.length - 1; let hit = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (doc.cues[m].start <= ms) { hit = m; lo = m + 1; } else hi = m - 1; } return hit >= 0 && doc.cues[hit].end >= ms ? hit : -1; };

  /* ----- table ----- */
  function tableView() {
    const probs = problems(doc.cues, { maxCps: o.maxCps, maxChars: o.maxChars });
    const pages = Math.max(1, Math.ceil(doc.cues.length / PAGE)); page = Math.min(page, pages - 1);
    const rows = [];
    for (let i = page * PAGE; i < Math.min(doc.cues.length, (page + 1) * PAGE); i++) {
      const c = doc.cues[i];
      const timeIn = (key) => { const el = input({ value: t2s(c[key]), class: 'input mono fx-time', 'aria-label': `${key === 'start' ? 'Start' : 'End'} of line ${i + 1}`, onchange: () => { try { const v = s2t(el.value); const cues = doc.cues.map((x) => ({ ...x })); cues[i][key] = v; commit(cues); } catch (e) { status.error(e.message); el.value = t2s(c[key]); } } }); return el; };
      const ta = h('textarea', { class: 'input fx-cue-text', rows: Math.min(4, c.text.split('\n').length), 'aria-label': `Text of line ${i + 1}`, onchange: () => { const cues = doc.cues.map((x) => ({ ...x })); cues[i].text = ta.value.replace(/\r/g, ''); if (cues[i].ass) cues[i].ass = { ...cues[i].ass, raw: null }; commit(cues.filter((x) => x.text.trim())); } }, c.text);
      rows.push(h('tr', { 'data-i': i, class: i === sel ? 'fx-cue-sel' : '', onclick: (e) => { if (e.target.closest('input,textarea,button')) return; sel = i; if (video) video.currentTime = c.start / 1000 + 0.01; markRows(); } },
        h('td', { class: 'mono small' }, String(i + 1)),
        h('td', {}, timeIn('start'), timeIn('end'), h('div', { class: 'small muted mono' }, `${((c.end - c.start) / 1000).toFixed(2)} s`)),
        h('td', { class: 'fx-cue-textcell' }, ta, probs[i].length ? h('div', { class: 'fx-row' }, probs[i].map((p) => h('span', { class: `pill fx-prob fx-prob-${p}` }, PROBLEM_LABEL[p]))) : null),
        h('td', { class: 'fx-cue-actions' },
          button('', () => { const cues = doc.cues.map((x) => ({ ...x })); const next = cues[i + 1]; const s = c.end + 1; cues.splice(i + 1, 0, { start: s, end: next ? Math.max(s + 1, Math.min(s + 2000, next.start - 1)) : s + 2000, text: '...' }); commit(cues); }, { variant: 'ghost', iconName: 'Plus', 'aria-label': `Insert a line after line ${i + 1}`, title: 'Insert after' }),
          i + 1 < doc.cues.length ? button('', () => { const cues = doc.cues.map((x) => ({ ...x })); const n = cues[i + 1]; cues.splice(i, 2, { ...c, end: Math.max(c.end, n.end), text: `${c.text}\n${n.text}`, ass: c.ass ? { ...c.ass, raw: null } : c.ass }); commit(cues); }, { variant: 'ghost', iconName: 'Merge', 'aria-label': `Merge line ${i + 1} with the next`, title: 'Merge with next' }) : null,
          button('', () => { const cues = doc.cues.map((x) => ({ ...x })); const lines = c.text.split('\n'); const mid = c.start + Math.round((c.end - c.start) / 2); const a = lines.length > 1 ? lines.slice(0, Math.ceil(lines.length / 2)).join('\n') : c.text.slice(0, Math.ceil(c.text.length / 2)); const b = lines.length > 1 ? lines.slice(Math.ceil(lines.length / 2)).join('\n') : c.text.slice(Math.ceil(c.text.length / 2)); cues.splice(i, 1, { ...c, end: mid, text: a.trim() || '...' }, { ...c, start: mid + 1, text: b.trim() || '...' }); commit(cues); }, { variant: 'ghost', iconName: 'SplitSquareVertical', 'aria-label': `Split line ${i + 1}`, title: 'Split in two' }),
          button('', () => { const cues = doc.cues.filter((x, k) => k !== i); if (!cues.length) { status.error('A subtitle file needs at least one line.'); return; } commit(cues); }, { variant: 'ghost', iconName: 'Trash2', 'aria-label': `Delete line ${i + 1}`, title: 'Delete' }))));
    }
    const counts = {}; probs.forEach((p) => p.forEach((x) => { counts[x] = (counts[x] || 0) + 1; }));
    return h('div', { class: 'stack' },
      h('div', { class: 'fx-row' }, h('strong', { class: 'fx-grow' }, `${doc.cues.length.toLocaleString()} lines`),
        Object.keys(counts).length ? h('span', { class: 'small muted' }, Object.entries(counts).map(([k, n]) => `${n} ${PROBLEM_LABEL[k].toLowerCase()}`).join(' · ')) : h('span', { class: 'small muted' }, 'No timing or length problems found.'),
        pages > 1 ? h('div', { class: 'fx-row' }, button('', () => { page = Math.max(0, page - 1); render(); }, { variant: 'ghost', iconName: 'ChevronLeft', 'aria-label': 'Previous lines' }), h('span', { class: 'small muted' }, `${page + 1} / ${pages}`), button('', () => { page = Math.min(pages - 1, page + 1); render(); }, { variant: 'ghost', iconName: 'ChevronRight', 'aria-label': 'Next lines' })) : null),
      h('div', { class: 'table-wrap fx-tablewrap fx-cue-table' }, h('table', { class: 'fx-table' }, h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Time'), h('th', {}, 'Text'), h('th', {}, h('span', { class: 'sr-only' }, 'Actions')))), h('tbody', {}, rows))));
  }
  const markRows = () => { main.querySelectorAll('tr[data-i]').forEach((tr) => { tr.classList.toggle('fx-cue-sel', +tr.dataset.i === sel); }); };

  /* ----- tool panels ----- */
  function timingPanel() {
    const ms = numberInput(0, { step: 100, 'aria-label': 'Milliseconds' });
    const fromSel = select([['0', 'all lines'], ...(sel > 0 ? [[String(sel), `line ${sel + 1} onward`]] : [])], '0');
    const n = doc.cues.length;
    const ia = numberInput(1, { min: 1, max: n, 'aria-label': 'First sync line number' }); const ta = input({ value: t2s(doc.cues[0].start), class: 'input mono', 'aria-label': 'Correct start time for the first sync line' });
    const ib = numberInput(n, { min: 1, max: n, 'aria-label': 'Second sync line number' }); const tb = input({ value: t2s(doc.cues[n - 1].start), class: 'input mono', 'aria-label': 'Correct start time for the second sync line' });
    const showA = h('div', { class: 'small muted fx-ellip' }); const showB = h('div', { class: 'small muted fx-ellip' });
    const sync = () => { const a = doc.cues[+ia.value - 1]; const b = doc.cues[+ib.value - 1]; showA.textContent = a ? `now ${t2s(a.start)} · ${a.text.replace(/\n/g, ' ')}` : ''; showB.textContent = b ? `now ${t2s(b.start)} · ${b.text.replace(/\n/g, ' ')}` : ''; };
    ia.addEventListener('input', sync); ib.addEventListener('input', sync); sync();
    const fromFps = select(FPS, '25', null); const toFps = select(FPS, '23.976', null);
    return h('div', { class: 'stack' },
      h('h3', {}, 'Shift'), h('div', { class: 'fx-row' }, h('span', {}, 'Move'), fromSel, h('span', {}, 'by'), ms, h('span', {}, 'ms'),
        button('Later', () => commit(shiftCues(doc.cues, Math.abs(+ms.value || 0), { from: +fromSel.value }), `Moved ${Math.abs(+ms.value || 0)} ms later.`), { variant: 'secondary', iconName: 'FastForward' }),
        button('Earlier', () => commit(shiftCues(doc.cues, -Math.abs(+ms.value || 0), { from: +fromSel.value }), `Moved ${Math.abs(+ms.value || 0)} ms earlier.`), { variant: 'secondary', iconName: 'Rewind' })),
      h('h3', {}, 'Sync with two points'), h('p', { class: 'small muted' }, 'For subtitles that start right but drift out of sync. Give the correct start time of an early line and a late line; everything in between is stretched to match.'),
      h('div', { class: 'grid2' },
        h('div', { class: 'fx-min0' }, h('div', { class: 'fx-row' }, h('span', {}, 'Line'), ia, h('span', {}, 'should start at'), ta, video ? button('Use video time', () => { ta.value = t2s(Math.round(video.currentTime * 1000)); }, { variant: 'ghost', iconName: 'Clock' }) : null), showA),
        h('div', { class: 'fx-min0' }, h('div', { class: 'fx-row' }, h('span', {}, 'Line'), ib, h('span', {}, 'should start at'), tb, video ? button('Use video time', () => { tb.value = t2s(Math.round(video.currentTime * 1000)); }, { variant: 'ghost', iconName: 'Clock' }) : null), showB)),
      h('div', {}, button('Resync', () => { try { commit(resync(doc.cues, +ia.value - 1, s2t(ta.value), +ib.value - 1, s2t(tb.value)), 'Timing stretched to match both points.'); } catch (e) { status.error(e.message); } }, { variant: 'secondary', iconName: 'Timer' })),
      h('h3', {}, 'Frame rate'), h('div', { class: 'fx-row' }, h('span', {}, 'Made for'), fromFps, h('span', {}, 'fps, video is'), toFps, h('span', {}, 'fps'),
        button('Convert', () => { if (fromFps.value === toFps.value) { status.info('Both frame rates are the same.'); return; } commit(convertFps(doc.cues, +fromFps.value, +toFps.value), `Converted from ${fromFps.value} to ${toFps.value} fps.`); }, { variant: 'secondary', iconName: 'Gauge' })));
  }
  function cleanPanel() {
    const nb = (v, k, min, max, step = 1) => numberInput(v, { min, max, step, onChange: (x) => { o[k] = +x; } });
    return h('div', { class: 'stack' },
      h('div', { class: 'grid2' }, field('Max characters per line', nb(o.maxChars, 'maxChars', 20, 80)), field('Max reading speed (characters / second)', nb(o.maxCps, 'maxCps', 10, 40)), field('Shortest line (ms)', nb(o.minMs, 'minMs', 300, 5000, 100)), field('Gap between lines (ms)', nb(o.gapMs, 'gapMs', 0, 500))),
      h('div', { class: 'fx-row' },
        button('Fix overlaps', () => { const r = fixOverlaps(doc.cues, o.gapMs); commit(r.cues, `${r.changed} overlap${r.changed === 1 ? '' : 's'} fixed.`); }, { variant: 'secondary', iconName: 'AlignHorizontalSpaceBetween' }),
        button('Fix durations', () => { const r = fixDurations(doc.cues, { minMs: o.minMs, maxCps: o.maxCps, gapMs: o.gapMs }); commit(r.cues, `${r.changed} line${r.changed === 1 ? '' : 's'} lengthened or shortened.`); }, { variant: 'secondary', iconName: 'Timer' }),
        button('Re-wrap long lines', () => { let n = 0; const cues = splitLong(doc.cues.map((c) => { const t = wrapText(c.text, o.maxChars); if (t !== c.text) n++; return { ...c, text: t }; }), { maxChars: o.maxChars }); commit(cues, `${n} line${n === 1 ? '' : 's'} re-wrapped${cues.length > doc.cues.length ? `, ${cues.length - doc.cues.length} split` : ''}.`); }, { variant: 'secondary', iconName: 'WrapText' })),
      h('div', { class: 'fx-row' },
        button('Remove formatting', () => commit(transformCues(doc.cues, { strip: true }), 'Italics, bold and other formatting removed.'), { variant: 'secondary', iconName: 'RemoveFormatting' }),
        button('Remove hearing-impaired notes', () => { const before = doc.cues.length; const cues = transformCues(doc.cues, { removeHI: true }); commit(cues, `Sound descriptions and speaker names removed${before - cues.length ? `; ${before - cues.length} empty line${before - cues.length === 1 ? '' : 's'} dropped` : ''}.`); }, { variant: 'secondary', iconName: 'EarOff' })));
  }
  function findPanel() {
    const f = input({ placeholder: 'Find', 'aria-label': 'Find' }); const r = input({ placeholder: 'Replace with', 'aria-label': 'Replace with' });
    const opts = { regex: false, caseSensitive: false, wholeWord: false };
    const hits = h('span', { class: 'small muted' });
    const count = () => { try { hits.textContent = f.value ? `${findReplace(doc.cues, f.value, '', opts).count} found` : ''; } catch (e) { hits.textContent = e.message; } };
    f.addEventListener('input', count);
    return h('div', { class: 'stack' }, h('div', { class: 'grid2' }, f, r),
      h('div', { class: 'fx-row' }, checkbox('Match case', false, (v) => { opts.caseSensitive = v; count(); }), checkbox('Whole words', false, (v) => { opts.wholeWord = v; count(); }), checkbox('Regular expression', false, (v) => { opts.regex = v; count(); }), hits),
      h('div', {}, button('Replace all', () => { try { const res = findReplace(doc.cues, f.value, r.value, opts); if (!res.count) { status.info('Nothing found.'); return; } commit(res.cues, `${res.count} replacement${res.count === 1 ? '' : 's'} made.`); } catch (e) { status.error(e.message); } }, { variant: 'secondary', iconName: 'Replace' })));
  }
  function twoPanel() {
    const box = h('div', { class: 'stack' });
    const paint = () => put(box,
      second ? h('p', { class: 'small' }, `Second file: ${second.name} · ${second.cues.length} lines · ${second.encoding}`) : h('p', { class: 'small muted' }, 'Add a second subtitle file to combine it with this one.'),
      dropzone({ accept: ACCEPT, multiple: false, compact: true, label: second ? 'Use another second file' : 'Add second file', onFiles: async ([f]) => { try { second = await readSub(f); paint(); } catch (e) { status.error(errorMessage(e)); } } }),
      second ? h('div', { class: 'fx-row' },
        button('Merge as two languages', () => commit(mergeBilingual(doc.cues, second.cues, { italic: true }), 'Merged: the second language appears under the first, in italics.'), { variant: 'secondary', iconName: 'Languages' }),
        joinRow()) : null,
      h('h3', {}, 'Split this file'), splitRow());
    const joinRow = () => {
      const at = input({ value: t2s(doc.cues[doc.cues.length - 1].end + 1000), class: 'input mono', 'aria-label': 'Start time of the second file' });
      return h('div', { class: 'fx-row' }, h('span', {}, 'Or append it, starting at'), at,
        button('Append', () => { try { commit(joinCues(doc.cues, second.cues, s2t(at.value)), 'Files joined.'); } catch (e) { status.error(e.message); } }, { variant: 'secondary', iconName: 'ListPlus' }));
    };
    const splitRow = () => {
      const at = input({ value: t2s(doc.cues[Math.floor(doc.cues.length / 2)].start), class: 'input mono', 'aria-label': 'Split time' }); let rebase = true;
      return h('div', { class: 'fx-row' }, h('span', {}, 'Split at'), at, video ? button('Video time', () => { at.value = t2s(Math.round(video.currentTime * 1000)); }, { variant: 'ghost', iconName: 'Clock' }) : null, checkbox('Second part starts at 0:00', true, (v) => { rebase = v; }),
        button('Split', () => { try { const ms = s2t(at.value); const [A, B] = splitCues(doc.cues, ms, { rebase }); if (!A.length || !B.length) throw new Error('Both parts must contain lines: choose a time between the first and last line.'); const fmt = o.to || doc.format; const base = safeName(baseOf(doc.name), 'subtitles'); put(out, results([A, B].map((c, k) => ({ name: `${base}.part${k + 1}.${SUB_FORMATS[fmt].ext}`, blob: blobOf(c, fmt), note: `${c.length} lines` })), { title: 'Two parts ready', zipName: `${base}-parts.zip` })); } catch (e) { status.error(e.message); } }, { variant: 'secondary', iconName: 'Scissors' }));
    };
    paint();
    return box;
  }
  const blobOf = (cues, fmt) => { const text = writeSubtitles(cues, fmt, { assHeader: doc.assHeader, title: baseOf(doc.name) }); return new Blob([o.bom && !text.startsWith('﻿') ? '﻿' : '', text], { type: `${SUB_FORMATS[fmt].mime};charset=utf-8` }); };

  function render() {
    const vbox = h('div', { class: 'fx-panel' });
    if (video) { vbox.append(video, h('div', { class: 'fx-row', style: { marginTop: '8px' } }, button('Set start of selected line', () => setFromVideo('start'), { variant: 'ghost', iconName: 'ArrowLeftToLine' }), button('Set end', () => setFromVideo('end'), { variant: 'ghost', iconName: 'ArrowRightToLine' }), h('span', { class: 'fx-grow' }), button('Remove video', () => { URL.revokeObjectURL(videoUrl); video = null; render(); }, { variant: 'ghost', iconName: 'X' }))); refreshTrack(); }
    else vbox.append(dropzone({ accept: 'video/*,audio/*,.mkv,.mp4,.webm,.mov', multiple: false, compact: true, label: 'Add the video to check the timing (stays on your device)', onFiles: ([f]) => { videoUrl = URL.createObjectURL(f); video = h('video', { class: 'fx-video', src: videoUrl, controls: true, preload: 'metadata', playsinline: true }); video.addEventListener('timeupdate', () => { const i = cueAt(video.currentTime * 1000); main.querySelectorAll('tr.fx-cue-now').forEach((tr) => tr.classList.remove('fx-cue-now')); const tr = i >= 0 && main.querySelector(`tr[data-i="${i}"]`); if (tr) tr.classList.add('fx-cue-now'); }); video.addEventListener('error', () => status.error('This browser cannot play that video format. MP4 (H.264) and WebM work everywhere.')); render(); } }));
    const tabsEl = h('div', { class: 'fx-tabs', role: 'tablist' }, [['timing', 'Timing'], ['clean', 'Clean up'], ['find', 'Find & replace'], ['two', 'Merge / join / split']].map(([k, l]) => h('button', { type: 'button', role: 'tab', class: `fx-tab${panel === k ? ' active' : ''}`, 'aria-selected': String(panel === k), onclick: () => { panel = k; render(); } }, l)));
    const body = panel === 'timing' ? timingPanel() : panel === 'clean' ? cleanPanel() : panel === 'find' ? findPanel() : twoPanel();
    const encSel = select(ENCODINGS.map((e) => [e, e]), doc.encoding, (v) => open(doc.file, v));
    put(main,
      h('div', { class: 'fx-panel fx-row' }, h('div', { class: 'fx-grow', style: { minWidth: '0' } }, h('strong', { style: { overflowWrap: 'anywhere' } }, doc.name), h('div', { class: 'small muted' }, `${SUB_FORMATS[doc.format].label} · read as `, encSel, doc.confident ? '' : ' (best guess: change it if letters look wrong)')),
        button('Undo', () => { if (!undo.length) return; redo.push(doc.cues); doc.cues = undo.pop(); render(); }, { variant: 'ghost', iconName: 'Undo2', disabled: !undo.length }),
        button('Redo', () => { if (!redo.length) return; undo.push(doc.cues); doc.cues = redo.pop(); render(); }, { variant: 'ghost', iconName: 'Redo2', disabled: !redo.length }),
        button('Open another', () => { if (video) URL.revokeObjectURL(videoUrl); video = null; doc = null; second = null; out.replaceChildren(); status.clear(); put(main, dz); }, { variant: 'ghost', iconName: 'RotateCcw' })),
      statGrid([['Lines', doc.cues.length.toLocaleString()], ['First', t2s(doc.cues[0].start)], ['Last ends', t2s(doc.cues[doc.cues.length - 1].end)]]),
      vbox,
      h('div', { class: 'fx-panel' }, tabsEl, h('div', { style: { marginTop: '12px' } }, body)),
      h('div', { class: 'fx-panel' }, tableView()),
      h('div', { class: 'fx-panel fx-row' }, h('span', {}, 'Save as'), select(Object.entries(SUB_FORMATS).map(([k, v]) => [k, v.label]), o.to || doc.format, (v) => { o.to = v; }), checkbox('Add a byte-order mark (for old players)', o.bom, (v) => { o.bom = v; }),
        button('Save', () => { try { const fmt = o.to || doc.format; const name = `${safeName(baseOf(doc.name), 'subtitles')}.${SUB_FORMATS[fmt].ext}`; put(out, results([{ name, blob: blobOf(doc.cues, fmt), note: `${doc.cues.length} lines · UTF-8` }], { title: 'Your subtitles are ready' })); out.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { status.error(errorMessage(e)); } }, { variant: 'primary', iconName: 'Download' })));
  }
  const setFromVideo = (key) => {
    if (sel < 0) { status.info('Click a line in the table first.'); return; }
    const cues = doc.cues.map((x) => ({ ...x })); const t = Math.round(video.currentTime * 1000);
    if (key === 'start') { const d = cues[sel].end - cues[sel].start; cues[sel].start = t; if (cues[sel].end <= t) cues[sel].end = t + Math.max(d, 500); } else { if (t <= cues[sel].start) { status.error('The end must be after the start.'); return; } cues[sel].end = t; }
    commit(cues);
  };
  main.append(dz);
  root.append(main, status.el, out);
}
