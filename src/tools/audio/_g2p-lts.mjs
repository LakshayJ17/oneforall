// Tiny sequence model for words that are in no dictionary: letters → phonemes.
// Architecture: embedding → 2-layer bidirectional GRU → linear → CTC greedy decode. Trained by us on the misaki
// gold lexicon (Apache-2.0); inference is plain JS (about a million weights), so it runs anywhere, no ML runtime.
// File format: "OFAS" | uint32 header length | JSON header | (pad to even) | float16 weights.

function f16to32(u16) {
  const out = new Float32Array(u16.length);
  for (let i = 0; i < u16.length; i++) {
    const h = u16[i]; const s = (h & 0x8000) ? -1 : 1; const e = (h >> 10) & 0x1f; const f = h & 0x3ff;
    out[i] = e === 0 ? s * 2 ** -14 * (f / 1024) : e === 31 ? (f ? NaN : s * Infinity) : s * 2 ** (e - 15) * (1 + f / 1024);
  }
  return out;
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

/** One GRU direction over xs (array of Float32Array[inDim]); returns array of Float32Array[H]. */
function gru(xs, Wih, Whh, bih, bhh, H, inDim, reverse) {
  const T = xs.length;
  const out = new Array(T);
  let h = new Float32Array(H);
  const gi = new Float32Array(3 * H), gh = new Float32Array(3 * H);
  for (let step = 0; step < T; step++) {
    const t = reverse ? T - 1 - step : step;
    const x = xs[t];
    for (let r = 0; r < 3 * H; r++) {
      let a = bih[r]; const o = r * inDim;
      for (let k = 0; k < inDim; k++) a += Wih[o + k] * x[k];
      gi[r] = a;
      let b = bhh[r]; const o2 = r * H;
      for (let k = 0; k < H; k++) b += Whh[o2 + k] * h[k];
      gh[r] = b;
    }
    const nh = new Float32Array(H);
    for (let k = 0; k < H; k++) {
      const rg = sigmoid(gi[k] + gh[k]);
      const zg = sigmoid(gi[H + k] + gh[H + k]);
      const ng = Math.tanh(gi[2 * H + k] + rg * gh[2 * H + k]);
      nh[k] = (1 - zg) * ng + zg * h[k];
    }
    h = nh; out[t] = nh;
  }
  return out;
}

/** @param {ArrayBuffer} buf @returns {(symbols:string[]) => string|null} */
export function createSeqModel(buf) {
  const dv = new DataView(buf);
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'OFAS') throw new Error('Bad model file');
  const hl = dv.getUint32(4, true);
  const hdr = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
  const start = 8 + hl + ((8 + hl) % 2);
  const all = f16to32(new Uint16Array(buf.slice(start)));
  const T = {};
  for (const t of hdr.tensors) T[t.name] = all.subarray(t.offset, t.offset + t.shape.reduce((a, b) => a * b, 1));
  const { isyms, osyms, up, emb: E, hid: H } = hdr;
  const idx = new Map(isyms.map((s, i) => [s, i + 1]));
  const V = osyms.length + 1;
  return function run(symbols) {
    const ids = symbols.map((s) => idx.get(s)).filter((x) => x != null);
    if (!ids.length || ids.length > 40) return null;
    let xs = [];
    for (const id of ids) for (let u = 0; u < up; u++) { const v = new Float32Array(E); for (let k = 0; k < E; k++) v[k] = T['emb.weight'][id * E + k] + T['pos.weight'][u * E + k]; xs.push(v); }
    let inDim = E;
    for (let layer = 0; layer < 2; layer++) {
      const f = gru(xs, T[`gru.weight_ih_l${layer}`], T[`gru.weight_hh_l${layer}`], T[`gru.bias_ih_l${layer}`], T[`gru.bias_hh_l${layer}`], H, inDim, false);
      const b = gru(xs, T[`gru.weight_ih_l${layer}_reverse`], T[`gru.weight_hh_l${layer}_reverse`], T[`gru.bias_ih_l${layer}_reverse`], T[`gru.bias_hh_l${layer}_reverse`], H, inDim, true);
      xs = f.map((v, t) => { const c = new Float32Array(2 * H); c.set(v); c.set(b[t], H); return c; });
      inDim = 2 * H;
    }
    const W = T['out.weight'], B = T['out.bias'];
    let prev = 0; let out = '';
    for (const x of xs) {
      let best = 0, bs = -Infinity;
      for (let v = 0; v < V; v++) { let a = B[v]; const o = v * inDim; for (let k = 0; k < inDim; k++) a += W[o + k] * x[k]; if (a > bs) { bs = a; best = v; } }
      if (best !== prev && best !== 0) out += osyms[best - 1];
      prev = best;
    }
    return out || null;
  };
}
