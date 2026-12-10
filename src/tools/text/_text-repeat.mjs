// Repeated words and phrases (no DOM). Unit tested in Node.

export const STOP_EN = new Set(`a about above after again against all almost also am an and any are aren't as at be because been before being below
between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down during each either else even ever every few for from
further get gets got had hadn't has hasn't have haven't having he he'd he'll he's her here here's hers herself him himself his how how's however i
i'd i'll i'm i've if in into is isn't it it's its itself just let's like made make many may me might more most much must mustn't my myself neither
no nor not now of off often on once one only or other ought our ours ourselves out over own per quite rather really same say says shall shan't she
she'd she'll she's should shouldn't since so some such than that that's the their theirs them themselves then there there's these they they'd
they'll they're they've this those though through thus to too under until up upon us very via was wasn't we we'd we'll we're we've well were weren't
what what's when when's where where's whether which while who who's whom whose why why's will with within without won't would wouldn't yet you
you'd you'll you're you've your yours yourself yourselves`.split(/\s+/));

const WORD = /[\p{L}\p{N}]+(?:['\u2019-][\p{L}\p{N}]+)*/gu;
const norm = (w) => w.toLowerCase().replace(/\u2019/g, "'");

/** Words with offsets and a sentence index (phrases never cross . ! ? ; : or a blank line). */
export function tokenize(text) {
  const out = []; let sent = 0; let last = 0; let m;
  WORD.lastIndex = 0;
  while ((m = WORD.exec(text))) {
    const gap = text.slice(last, m.index);
    if (out.length && (/[.!?;:\u2026]/.test(gap) || /\n\s*\n/.test(gap))) sent++;
    out.push({ w: norm(m[0]), raw: m[0], start: m.index, end: m.index + m[0].length, sent, gap });
    last = m.index + m[0].length;
  }
  return out;
}

/**
 * opts: { stopWords (true), minCount (2), minN (2), maxN (6), hideContained (true), overused (2 = density % that flags a word), minLength (1) }
 * Returns { total, words: [{ term, count, pct, overused }], phrases: [{ term, n, count, pct }], doubled: [{ term, start, end }] }
 * Word density is count / total words. Phrase density is count x phrase length / total words (the usual keyword density formula).
 */
export function analyseRepeats(text, opts = {}) {
  const o = { stopWords: true, minCount: 2, minN: 2, maxN: 6, hideContained: true, overused: 2, minLength: 1, ...opts };
  const toks = tokenize(String(text || ''));
  const total = toks.length;
  const isStop = (w) => o.stopWords && STOP_EN.has(w);
  const pct = (c) => (total ? Math.round((c / total) * 10000) / 100 : 0);
  const wc = new Map();
  for (const t of toks) if (!isStop(t.w) && [...t.w].length >= o.minLength) wc.set(t.w, (wc.get(t.w) || 0) + 1);
  const words = [...wc].filter(([, c]) => c >= o.minCount).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([term, count]) => ({ term, count, pct: pct(count), overused: count >= 3 && pct(count) >= o.overused }));

  const counts = new Map();
  const minN = Math.max(2, Math.min(o.minN, o.maxN)); const maxN = Math.min(6, Math.max(o.minN, o.maxN));
  for (let n = minN; n <= maxN; n++) {
    for (let i = 0; i + n <= toks.length; i++) {
      if (toks[i].sent !== toks[i + n - 1].sent) continue;
      const g = toks.slice(i, i + n).map((t) => t.w);
      if (o.stopWords && (g.every((w) => STOP_EN.has(w)) || STOP_EN.has(g[0]) || STOP_EN.has(g[n - 1]))) continue;
      const key = g.join(' ');
      const e = counts.get(key); if (e) e.count++; else counts.set(key, { term: key, n, count: 1 });
    }
  }
  let phrases = [...counts.values()].filter((p) => p.count >= o.minCount);
  if (o.hideContained) {
    const byKey = new Map(phrases.map((p) => [p.term, p]));
    // Hide a phrase when a longer phrase that contains it occurs just as often (it adds nothing new).
    const longer = phrases.filter((p) => p.n > minN);
    const hide = new Set();
    for (const L of longer) {
      const ws = L.term.split(' ');
      for (let k = 1; k < ws.length; k++) for (let s = 0; s + k <= ws.length; s++) {
        const sub = ws.slice(s, s + k).join(' ');
        const p = byKey.get(sub); if (p && p.count <= L.count) hide.add(sub);
      }
    }
    phrases = phrases.filter((p) => !hide.has(p.term));
  }
  phrases = phrases.map((p) => ({ ...p, pct: total ? Math.round(((p.count * p.n) / total) * 10000) / 100 : 0 }))
    .sort((a, b) => b.count - a.count || b.n - a.n || (a.term < b.term ? -1 : 1));

  const doubled = [];
  for (let i = 1; i < toks.length; i++) {
    const a = toks[i - 1]; const b = toks[i];
    if (a.w === b.w && /^\s+$/.test(b.gap) && !/^\p{N}+$/u.test(a.w)) doubled.push({ term: `${a.raw} ${b.raw}`, start: a.start, end: b.end });
  }
  return { total, words, phrases, doubled };
}

/** Offsets [start, end] of every occurrence of a word or phrase (case and punctuation ignored, same rules as the counts). */
export function occurrences(text, term) {
  const toks = tokenize(String(text || ''));
  const ws = term.split(' '); const n = ws.length; const out = [];
  for (let i = 0; i + n <= toks.length; i++) {
    let ok = toks[i].sent === toks[i + n - 1].sent;
    for (let k = 0; ok && k < n; k++) if (toks[i + k].w !== ws[k]) ok = false;
    if (ok) out.push([toks[i].start, toks[i + n - 1].end]);
  }
  return out;
}
