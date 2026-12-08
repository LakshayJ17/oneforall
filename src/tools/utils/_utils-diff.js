// Myers O(ND) diff over token arrays.

/**
 * Diff two arrays using `key(x)` for equality.
 * Returns ops: [{ t: 'eq'|'del'|'add', a?: index in A, b?: index in B }] in order.
 * Throws if the inputs are too different to diff within `maxD` edits (protects memory).
 */
export function diff(A, B, key = (x) => x, maxD = 6000) {
  // Map tokens to ints for fast comparison.
  const ids = new Map();
  const id = (x) => { const k = key(x); let v = ids.get(k); if (v === undefined) { v = ids.size; ids.set(k, v); } return v; };
  const a = A.map(id);
  const b = B.map(id);

  // Trim common prefix / suffix.
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const ca = a.slice(pre, a.length - suf);
  const cb = b.slice(pre, b.length - suf);

  const mid = core(ca, cb, maxD);
  const ops = [];
  for (let i = 0; i < pre; i++) ops.push({ t: 'eq', a: i, b: i });
  for (const o of mid) ops.push({ t: o.t, a: o.a == null ? undefined : o.a + pre, b: o.b == null ? undefined : o.b + pre });
  for (let i = 0; i < suf; i++) ops.push({ t: 'eq', a: a.length - suf + i, b: b.length - suf + i });
  return ops;
}

function core(a, b, maxD) {
  const n = a.length;
  const m = b.length;
  if (!n) return b.map((_, j) => ({ t: 'add', b: j }));
  if (!m) return a.map((_, i) => ({ t: 'del', a: i }));
  const max = n + m;
  const off = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace = [];
  let found = -1;
  outer: for (let d = 0; d <= max; d++) {
    if (d > maxD) { const e = new Error('The texts are too different to compare in detail.'); e.code = 'TOO_DIFFERENT'; throw e; }
    trace.push(v.slice(off - d, off + d + 1));
    for (let k = -d; k <= d; k += 2) {
      let x = (k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x++; y++; }
      v[off + k] = x;
      if (x >= n && y >= m) { found = d; break outer; }
    }
  }
  const ops = [];
  let x = n;
  let y = m;
  for (let d = found; d > 0; d--) {
    const vd = trace[d]; // v as it was before step d (valid for k in [-(d-1), d-1])
    const at = (k) => vd[k + d];
    const k = x - y;
    const prevK = (k === -d || (k !== d && at(k - 1) < at(k + 1))) ? k + 1 : k - 1;
    const prevX = at(prevK);
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) { ops.push({ t: 'eq', a: x - 1, b: y - 1 }); x--; y--; }
    if (x === prevX) ops.push({ t: 'add', b: prevY });
    else ops.push({ t: 'del', a: prevX });
    x = prevX;
    y = prevY;
  }
  while (x > 0 && y > 0) { ops.push({ t: 'eq', a: x - 1, b: y - 1 }); x--; y--; }
  return ops.reverse();
}

/** Split text into word / whitespace / punctuation tokens. */
export function wordTokens(s) {
  return s.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) || [];
}

export function splitLines(s) {
  if (s === '') return [];
  const lines = s.split(/\r\n|\r|\n/);
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}
