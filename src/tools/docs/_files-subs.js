// Subtitle editing operations (DOM-free). Cues: { start, end (ms), text with \n and <i>/<b>/<u>, ass? }.
import { stripTags } from './_docs2-subs.js';

const clone = (cues) => cues.map((c) => ({ ...c }));
const plain = (t) => stripTags(String(t)).replace(/\{\\[^}]*\}/g, '');
export const sortCues = (cues) => cues.sort((a, b) => a.start - b.start || a.end - b.end);

/** Shift every cue (or only from cue index `from` onward) by ms. Cues pushed before 0 are clamped or dropped. */
export function shiftCues(cues, ms, { from = 0 } = {}) {
  return clone(cues).map((c, i) => (i >= from ? { ...c, start: c.start + ms, end: c.end + ms } : c)).filter((c) => c.end > 0).map((c) => ({ ...c, start: Math.max(0, Math.round(c.start)), end: Math.round(c.end) }));
}

/** Two-point linear resync: cue ia should start at ta, cue ib at tb (ms). Fixes both offset and drift (e.g. fps mismatch). */
export function resync(cues, ia, ta, ib, tb) {
  if (ia === ib) throw new Error('Pick two different lines for the two sync points.');
  const a = cues[ia].start; const b = cues[ib].start;
  if (a === b) throw new Error('The two sync lines start at the same time.');
  const k = (tb - ta) / (b - a);
  if (!(k > 0.5 && k < 2)) throw new Error('These sync points would stretch the timing by more than 2× — check the times.');
  return clone(cues).map((c) => ({ ...c, start: Math.max(0, Math.round(ta + (c.start - a) * k)), end: Math.max(0, Math.round(ta + (c.end - a) * k)) })).filter((c) => c.end > 0);
}
export function convertFps(cues, from, to) { const k = from / to; return clone(cues).map((c) => ({ ...c, start: Math.round(c.start * k), end: Math.round(c.end * k) })); }

/** Re-wrap a cue's text into lines of at most maxChars, balancing two lines. Tags are kept. */
export function wrapText(text, maxChars = 42) {
  const flat = text.replace(/\s*\n\s*/g, ' ').trim();
  if (plain(flat).length <= maxChars) return flat;
  const words = flat.split(/ +/);
  // best single break: both lines within limit and as balanced as possible
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' '); const l2 = words.slice(i).join(' ');
    const a = plain(l1).length; const b = plain(l2).length;
    if (a <= maxChars && b <= maxChars) { const score = Math.abs(a - b) - (/[.,!?;:]$/.test(plain(l1)) ? 4 : 0); if (!best || score < best.score) best = { score, t: `${l1}\n${l2}` }; }
  }
  if (best) return fixTags(best.t);
  const lines = []; let cur = '';
  for (const w of words) { if (cur && plain(`${cur} ${w}`).length > maxChars) { lines.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w; }
  if (cur) lines.push(cur);
  return fixTags(lines.join('\n'));
}
/** Close/reopen simple tags across line breaks so each line is well-formed. */
function fixTags(t) {
  const open = [];
  return t.split('\n').map((line) => {
    const pre = open.map((x) => `<${x}>`).join('');
    for (const m of line.matchAll(/<(\/?)([ibu])>/g)) { if (m[1]) { const k = open.lastIndexOf(m[2]); if (k >= 0) open.splice(k, 1); } else open.push(m[2]); }
    return pre + line + [...open].reverse().map((x) => `</${x}>`).join('');
  }).join('\n').replace(/<([ibu])><\/\1>/g, '');
}

/** Split cues whose text needs more than maxLines after wrapping into several cues, sharing the time by length. */
export function splitLong(cues, { maxChars = 42, maxLines = 2 } = {}) {
  const out = [];
  for (const c of cues) {
    const wrapped = wrapText(c.text, maxChars).split('\n');
    if (wrapped.length <= maxLines) { out.push({ ...c, text: wrapped.join('\n') }); continue; }
    const groups = []; for (let i = 0; i < wrapped.length; i += maxLines) groups.push(wrapped.slice(i, i + maxLines).join('\n'));
    const total = groups.reduce((s, g) => s + plain(g).length, 0); let t = c.start;
    groups.forEach((g, k) => { const d = k === groups.length - 1 ? c.end - t : Math.round(((c.end - c.start) * plain(g).length) / total); out.push({ ...c, start: t, end: t + d, text: g }); t += d; });
  }
  return out;
}

/**
 * Durations: make each cue last at least minMs and long enough to read at maxCps characters per second,
 * at most maxMs, without running into the next cue (keeps gapMs). Returns { cues, changed }.
 */
export function fixDurations(cues, { minMs = 1000, maxMs = 7000, maxCps = 21, gapMs = 84 } = {}) {
  const out = clone(cues); let changed = 0;
  for (let i = 0; i < out.length; i++) {
    const c = out[i]; const chars = plain(c.text).replace(/\s+/g, ' ').trim().length;
    const want = Math.min(maxMs, Math.max(minMs, Math.round((chars / maxCps) * 1000)));
    const limit = i + 1 < out.length ? out[i + 1].start - gapMs : Infinity;
    let end = c.end;
    if (end - c.start < want) end = Math.min(c.start + want, Math.max(c.end, limit));
    if (end - c.start > maxMs) end = c.start + maxMs;
    if (end !== c.end) { c.end = end; changed++; }
  }
  return { cues: out, changed };
}
export function fixOverlaps(cues, gapMs = 0) {
  const out = clone(sortCues(clone(cues))); let changed = 0;
  for (let i = 0; i < out.length - 1; i++) if (out[i].end > out[i + 1].start - gapMs) { out[i].end = Math.max(out[i].start + 1, out[i + 1].start - gapMs); changed++; }
  return { cues: out, changed };
}

/** Find & replace in cue text. Returns { cues, count }. */
export function findReplace(cues, find, repl, { regex = false, caseSensitive = false, wholeWord = false } = {}) {
  if (!find) return { cues, count: 0 };
  let src = regex ? find : find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (wholeWord) src = `\\b${src}\\b`;
  let re;
  try { re = new RegExp(src, caseSensitive ? 'g' : 'gi'); } catch (e) { throw new Error(`The search pattern is not a valid regular expression: ${e.message}`); }
  let count = 0;
  const out = cues.map((c) => { const t = c.text.replace(re, (...m) => { count++; return regex ? repl.replace(/\$(\d)/g, (x, d) => m[+d] ?? '') : repl; }); return t === c.text ? c : { ...c, text: t, ass: c.ass ? { ...c.ass, raw: null } : c.ass }; }).filter((c) => plain(c.text).trim());
  return { cues: out, count };
}

/**
 * Bilingual merge: each cue of `a` gets the overlapping text of `b` underneath (second language in italics if asked).
 * Cues of `b` that overlap nothing in `a` are kept on their own. Returns sorted cues.
 */
export function mergeBilingual(a, b, { italic = true, minOverlap = 0.3 } = {}) {
  const used = new Set();
  const out = a.map((c) => {
    const parts = [];
    b.forEach((d, j) => {
      const ov = Math.min(c.end, d.end) - Math.max(c.start, d.start);
      if (ov > 0 && ov >= minOverlap * Math.min(c.end - c.start, d.end - d.start)) { parts.push(plain(d.text)); used.add(j); }
    });
    if (!parts.length) return { ...c };
    const second = parts.join('\n');
    return { ...c, text: `${c.text}\n${italic ? second.split('\n').map((l) => `<i>${l}</i>`).join('\n') : second}`, ass: c.ass ? { ...c.ass, raw: null } : c.ass };
  });
  b.forEach((d, j) => { if (!used.has(j)) out.push({ ...d, text: italic ? plain(d.text).split('\n').map((l) => `<i>${l}</i>`).join('\n') : plain(d.text) }); });
  return sortCues(out);
}
/** Join: append `b` after `a`, shifted by offsetMs (e.g. the length of part 1). */
export function joinCues(a, b, offsetMs) { return sortCues([...clone(a), ...b.map((c) => ({ ...c, start: c.start + offsetMs, end: c.end + offsetMs }))]); }
/** Split at ms: [before, after]; the second part can be re-timed to start from zero. */
export function splitCues(cues, ms, { rebase = true } = {}) {
  const A = cues.filter((c) => c.start < ms).map((c) => ({ ...c }));
  const B = cues.filter((c) => c.start >= ms).map((c) => (rebase ? { ...c, start: c.start - ms, end: c.end - ms } : { ...c }));
  return [A, B];
}

/** Quality checks per cue: overlap with next, too short, too fast to read, long lines, too many lines. */
export function problems(cues, { minMs = 700, maxCps = 21, maxChars = 42, maxLines = 2 } = {}) {
  return cues.map((c, i) => {
    const p = [];
    const d = c.end - c.start; const txt = plain(c.text); const chars = txt.replace(/\s+/g, ' ').trim().length;
    if (i + 1 < cues.length && c.end > cues[i + 1].start) p.push('overlap');
    if (d < minMs) p.push('short');
    if (d > 0 && chars / (d / 1000) > maxCps) p.push('fast');
    const lines = txt.split('\n');
    if (lines.some((l) => l.length > maxChars)) p.push('long');
    if (lines.length > maxLines) p.push('lines');
    if (d <= 0) p.push('zero');
    return p;
  });
}
export const PROBLEM_LABEL = { overlap: 'Overlaps next', short: 'Too short', fast: 'Too fast to read', long: 'Line too long', lines: 'Too many lines', zero: 'Ends before it starts' };
