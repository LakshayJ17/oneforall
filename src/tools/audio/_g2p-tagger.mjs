// Small part-of-speech tagger (greedy averaged perceptron, Penn Treebank tags) used by our G2P to pick the right
// pronunciation of words like "read", "live", "record", "the", "a", "in". Our own code; the weights are trained by us.
// Punctuation / symbol tags are decided by rules in _g2p-en.mjs and passed in as `fixed`.

const suf = (w, n) => (w.length > n ? w.slice(-n) : w);

export function normalize(word) {
  if (/\d/.test(word)) {
    if (/^\d{4}$/.test(word)) return '!YEAR';
    if (/^-?[\d,.]+$/.test(word)) return '!NUM';
    if (/^\d+(st|nd|rd|th)$/i.test(word)) return '!ORD';
    return '!ALNUM';
  }
  return word.toLowerCase().replace(/[‘’]/g, "'");
}

/** Feature strings for position i. ctx = normalized words padded with 2 start and 2 end markers. */
export function features(i, word, ctx, prev, prev2, nextFixed) {
  const j = i + 2;
  const w = ctx[j];
  const f = ['b', `s3 ${suf(w, 3)}`, `s2 ${suf(w, 2)}`, `s4 ${suf(w, 4)}`, `p1 ${w[0]}`, `t1 ${prev}`, `t2 ${prev2}`, `t12 ${prev} ${prev2}`, `w ${w}`, `t1w ${prev} ${w}`,
    `w-1 ${ctx[j - 1]}`, `s-1 ${suf(ctx[j - 1], 3)}`, `w-2 ${ctx[j - 2]}`, `w+1 ${ctx[j + 1]}`, `s+1 ${suf(ctx[j + 1], 3)}`, `w+2 ${ctx[j + 2]}`,
    `w-1w ${ctx[j - 1]} ${w}`, `ww+1 ${w} ${ctx[j + 1]}`];
  if (nextFixed) f.push(`nf ${nextFixed}`);
  const c0 = word[0];
  if (c0 !== c0.toLowerCase()) {
    f.push(i === 0 ? 'cap0' : 'cap');
    if (word.length > 1 && word === word.toUpperCase()) f.push('allcap');
  } else if (/[A-Z]/.test(word)) f.push('midcap');
  if (word.includes('-')) f.push('hyph');
  const ap = w.indexOf("'");
  if (ap >= 0) f.push(`cl ${w.slice(ap)}`);
  return f;
}

/**
 * model: { tags: string[], dict: {word: tagIndex}, w: {feature: [tagIndex, weight, tagIndex, weight, ...]} }
 * returns (words: string[], fixed: (string|null)[]) => string[]
 */
export function createTagger(model) {
  const { tags, dict, w: weights } = model;
  const n = tags.length;
  return function tag(words, fixed = []) {
    const ctx = ['-S2-', '-S-', ...words.map(normalize), '-E-', '-E2-'];
    const out = new Array(words.length);
    let prev = '-S-', prev2 = '-S2-';
    const scores = new Float64Array(n);
    for (let i = 0; i < words.length; i++) {
      let t = fixed[i] || null;
      if (!t) {
        const d = dict[ctx[i + 2]];
        if (d != null) t = tags[d];
        else {
          scores.fill(0);
          for (const f of features(i, words[i], ctx, prev, prev2, fixed[i + 1] || null)) {
            const ws = weights[f];
            if (ws) for (let k = 0; k < ws.length; k += 2) scores[ws[k]] += ws[k + 1];
          }
          let best = 0;
          for (let k = 1; k < n; k++) if (scores[k] > scores[best]) best = k;
          t = tags[best];
        }
      }
      out[i] = t; prev2 = prev; prev = t;
    }
    return out;
  };
}
