// Pure-JS decoders for single compressed files that libarchive.js cannot expose as a raw entry:
// bzip2 (.bz2) and xz (.xz, LZMA2 filter). Both verify their checksums. Used from a worker.

/* ------------------------------------------------------------------ */
/* Growable output buffer                                              */
/* ------------------------------------------------------------------ */
class Out {
  constructor(n = 1 << 20) { this.buf = new Uint8Array(n); this.len = 0; }
  ensure(extra) {
    if (this.len + extra <= this.buf.length) return;
    let n = this.buf.length * 2;
    while (n < this.len + extra) n *= 2;
    if (n > 0x7fffffff) n = this.len + extra;
    const b = new Uint8Array(n); b.set(this.buf.subarray(0, this.len)); this.buf = b;
  }
  result() { return this.buf.slice(0, this.len); }
}

const MAX_OUT = 2 ** 31 - 1;
const tooBig = () => new Error('The decompressed file is larger than 2 GB, which is more than the browser can hold in memory.');

/* ------------------------------------------------------------------ */
/* bzip2                                                               */
/* ------------------------------------------------------------------ */
const BZ_CRC = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i << 24;
    for (let k = 0; k < 8; k++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1;
    t[i] = c >>> 0;
  }
  return t;
})();

class BitReader {
  constructor(data) { this.d = data; this.pos = 0; this.bitBuf = 0; this.bitCnt = 0; }
  bits(n) {
    let v = 0;
    while (n > 0) {
      if (this.bitCnt === 0) {
        if (this.pos >= this.d.length) throw new Error('The bzip2 file is truncated.');
        this.bitBuf = this.d[this.pos++]; this.bitCnt = 8;
      }
      const take = Math.min(n, this.bitCnt);
      v = v * (1 << take) + ((this.bitBuf >>> (this.bitCnt - take)) & ((1 << take) - 1));
      this.bitCnt -= take; n -= take;
    }
    return v;
  }
  bit() { return this.bits(1); }
  alignByte() { this.bitCnt = 0; }
  eof() { return this.pos >= this.d.length && this.bitCnt === 0; }
}

export function bunzip2(data, onProgress) {
  const br = new BitReader(data);
  const out = new Out(Math.max(1 << 16, data.length * 4));
  let streams = 0;
  while (true) {
    // Skip zero padding between concatenated streams.
    br.alignByte();
    while (br.pos < data.length && data[br.pos] === 0) br.pos++;
    if (br.pos >= data.length) break;
    if (br.pos + 4 > data.length) break;
    if (data[br.pos] !== 0x42 || data[br.pos + 1] !== 0x5a || data[br.pos + 2] !== 0x68) {
      if (streams) break; // trailing garbage after a complete stream
      throw new Error('This is not a bzip2 file.');
    }
    const level = data[br.pos + 3] - 0x30;
    if (level < 1 || level > 9) throw new Error('Invalid bzip2 block size.');
    br.pos += 4;
    const blockMax = level * 100000;
    const tt = new Uint32Array(blockMax);
    let combined = 0;
    while (true) {
      const m1 = br.bits(24); const m2 = br.bits(24);
      if (m1 === 0x177245 && m2 === 0x385090) {
        const crc = br.bits(32) >>> 0;
        if (crc !== combined >>> 0) throw new Error('bzip2 stream checksum mismatch: the file is damaged.');
        break;
      }
      if (m1 !== 0x314159 || m2 !== 0x265359) throw new Error('Corrupt bzip2 data (bad block header).');
      const blockCrc = br.bits(32) >>> 0;
      const crc = decodeBzBlock(br, tt, blockMax, out);
      if (crc !== blockCrc) throw new Error('bzip2 block checksum mismatch: the file is damaged.');
      combined = (((combined << 1) | (combined >>> 31)) ^ crc) >>> 0;
      if (onProgress) onProgress(br.pos / data.length);
    }
    streams++;
  }
  if (!streams) throw new Error('This is not a bzip2 file.');
  return out.result();
}

function decodeBzBlock(br, tt, blockMax, out) {
  if (br.bit()) throw new Error('This bzip2 file uses the obsolete “randomised” mode, which is not supported.');
  const origPtr = br.bits(24);
  // Symbol map
  const used = br.bits(16);
  const seqToUnseq = new Uint8Array(256);
  let nInUse = 0;
  for (let i = 0; i < 16; i++) {
    if (used & (0x8000 >> i)) {
      const bits = br.bits(16);
      for (let j = 0; j < 16; j++) if (bits & (0x8000 >> j)) seqToUnseq[nInUse++] = i * 16 + j;
    }
  }
  if (!nInUse) throw new Error('Corrupt bzip2 data (empty symbol map).');
  const alphaSize = nInUse + 2;
  const nGroups = br.bits(3);
  if (nGroups < 2 || nGroups > 6) throw new Error('Corrupt bzip2 data (bad Huffman group count).');
  const nSelectors = br.bits(15);
  if (!nSelectors) throw new Error('Corrupt bzip2 data (no selectors).');
  const mtfGroups = [0, 1, 2, 3, 4, 5].slice(0, nGroups);
  const selectors = new Uint8Array(Math.min(nSelectors, 18002));
  for (let i = 0; i < nSelectors; i++) {
    let j = 0;
    while (br.bit()) { j++; if (j >= nGroups) throw new Error('Corrupt bzip2 data (bad selector).'); }
    const v = mtfGroups[j];
    mtfGroups.splice(j, 1); mtfGroups.unshift(v);
    if (i < selectors.length) selectors[i] = v;
  }
  // Huffman tables
  const tables = [];
  for (let g = 0; g < nGroups; g++) {
    const len = new Uint8Array(alphaSize);
    let cur = br.bits(5);
    for (let s = 0; s < alphaSize; s++) {
      while (true) {
        if (cur < 1 || cur > 20) throw new Error('Corrupt bzip2 data (bad code length).');
        if (!br.bit()) break;
        cur += br.bit() ? -1 : 1;
      }
      len[s] = cur;
    }
    let minLen = 32; let maxLen = 0;
    for (let s = 0; s < alphaSize; s++) { if (len[s] > maxLen) maxLen = len[s]; if (len[s] < minLen) minLen = len[s]; }
    const perm = new Int32Array(alphaSize);
    let pp = 0;
    for (let l = minLen; l <= maxLen; l++) for (let s = 0; s < alphaSize; s++) if (len[s] === l) perm[pp++] = s;
    const count = new Int32Array(maxLen + 1);
    for (let s = 0; s < alphaSize; s++) count[len[s]]++;
    const base = new Int32Array(maxLen + 1); const limit = new Int32Array(maxLen + 1);
    let code = 0; let idx = 0;
    for (let l = minLen; l <= maxLen; l++) {
      base[l] = idx - code;
      code += count[l]; idx += count[l];
      limit[l] = code - 1;
      code <<= 1;
    }
    tables.push({ minLen, maxLen, perm, base, limit });
  }
  // Decode MTF/RLE2 symbols into tt (low byte = symbol)
  const mtf = new Uint8Array(256);
  for (let i = 0; i < 256; i++) mtf[i] = i;
  const unzftab = new Int32Array(256);
  const EOB = alphaSize - 1;
  let n = 0; let groupPos = 0; let selIdx = 0; let t = null;
  let runPos = 0; let run = 0;
  const flushRun = () => {
    if (!runPos) return;
    const uc = seqToUnseq[mtf[0]];
    if (n + run > blockMax) throw new Error('Corrupt bzip2 data (block overflow).');
    unzftab[uc] += run;
    for (let k = 0; k < run; k++) tt[n++] = uc;
    runPos = 0; run = 0;
  };
  while (true) {
    if (groupPos === 0) {
      if (selIdx >= selectors.length) throw new Error('Corrupt bzip2 data (ran out of selectors).');
      t = tables[selectors[selIdx++]]; groupPos = 50;
    }
    groupPos--;
    let l = t.minLen;
    let code = br.bits(l);
    while (l <= t.maxLen && code > t.limit[l]) { code = (code << 1) | br.bit(); l++; }
    if (l > t.maxLen) throw new Error('Corrupt bzip2 data (bad Huffman code).');
    const sym = t.perm[code + t.base[l]];
    if (sym <= 1) { // RUNA / RUNB
      if (!runPos) runPos = 1;
      run += runPos * (sym + 1);
      runPos *= 2;
      if (run > blockMax) throw new Error('Corrupt bzip2 data (run too long).');
      continue;
    }
    flushRun();
    if (sym === EOB) break;
    if (n >= blockMax) throw new Error('Corrupt bzip2 data (block overflow).');
    const v = sym - 1;
    const uc = mtf[v];
    mtf.copyWithin(1, 0, v); mtf[0] = uc;
    const b = seqToUnseq[uc];
    unzftab[b]++;
    tt[n++] = b;
  }
  if (origPtr >= n) throw new Error('Corrupt bzip2 data (bad origin pointer).');
  // Inverse BWT
  const cftab = new Int32Array(257);
  for (let i = 0; i < 256; i++) cftab[i + 1] = cftab[i] + unzftab[i];
  for (let i = 0; i < n; i++) { const uc = tt[i] & 0xff; tt[cftab[uc]++] |= i << 8; }
  // Undo RLE1 while computing the CRC
  let tPos = tt[origPtr] >>> 8;
  let crc = 0xffffffff;
  out.ensure(n * 2);
  let last = -1; let rep = 0;
  for (let k = 0; k < n; k++) {
    tPos = tt[tPos];
    const ch = tPos & 0xff; tPos >>>= 8;
    if (rep === 4) {
      out.ensure(ch);
      if (out.len + ch > MAX_OUT) throw tooBig();
      for (let r = 0; r < ch; r++) { out.buf[out.len++] = last; crc = (crc << 8) ^ BZ_CRC[((crc >>> 24) ^ last) & 0xff]; }
      rep = 0; last = -1;
      continue;
    }
    if (ch === last) rep++; else { rep = 1; last = ch; }
    if (out.len >= out.buf.length) out.ensure(1 << 16);
    out.buf[out.len++] = ch;
    crc = (crc << 8) ^ BZ_CRC[((crc >>> 24) ^ ch) & 0xff];
  }
  return ~crc >>> 0;
}

/* ------------------------------------------------------------------ */
/* xz / LZMA2                                                          */
/* ------------------------------------------------------------------ */
const CRC32 = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; }
  return t;
})();
function crc32(d, from = 0, to = d.length) {
  let c = 0xffffffff;
  for (let i = from; i < to; i++) c = CRC32[(c ^ d[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}
const CRC64 = (() => {
  const lo = new Uint32Array(256); const hi = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let l = i; let h = 0;
    for (let k = 0; k < 8; k++) {
      const odd = l & 1;
      l = ((l >>> 1) | ((h & 1) << 31)) >>> 0; h >>>= 1;
      if (odd) { h = (h ^ 0xc96c5795) >>> 0; l = (l ^ 0xd7870f42) >>> 0; }
    }
    lo[i] = l; hi[i] = h;
  }
  return { lo, hi };
})();
function crc64(d, from, to) {
  let l = 0xffffffff; let h = 0xffffffff;
  for (let i = from; i < to; i++) {
    const idx = (l ^ d[i]) & 0xff;
    l = ((l >>> 8) | (h << 24)) >>> 0; h >>>= 8;
    l = (l ^ CRC64.lo[idx]) >>> 0; h = (h ^ CRC64.hi[idx]) >>> 0;
  }
  return [~l >>> 0, ~h >>> 0];
}
const u32le = (d, o) => (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0;

function readVli(d, st) {
  let v = 0; let mul = 1;
  for (let i = 0; i < 9; i++) {
    if (st.pos >= d.length) throw new Error('The xz file is truncated.');
    const b = d[st.pos++];
    v += (b & 0x7f) * mul; mul *= 128;
    if (!(b & 0x80)) return v;
  }
  throw new Error('Corrupt xz data (bad integer).');
}

const XZ_FILTERS = { 0x03: 'Delta', 0x04: 'x86 BCJ', 0x05: 'PowerPC BCJ', 0x06: 'IA-64 BCJ', 0x07: 'ARM BCJ', 0x08: 'ARM-Thumb BCJ', 0x09: 'SPARC BCJ', 0x0a: 'ARM64 BCJ', 0x0b: 'RISC-V BCJ' };

export function unxz(data, onProgress) {
  const out = new Out(Math.max(1 << 16, data.length * 4));
  const st = { pos: 0 };
  let streams = 0;
  while (st.pos < data.length) {
    // Stream padding (multiples of 4 zero bytes) between streams.
    if (streams) { while (st.pos < data.length && data[st.pos] === 0) st.pos++; if (st.pos >= data.length) break; }
    const p = st.pos;
    if (!(data[p] === 0xfd && data[p + 1] === 0x37 && data[p + 2] === 0x7a && data[p + 3] === 0x58 && data[p + 4] === 0x5a && data[p + 5] === 0)) {
      if (streams) break;
      throw new Error('This is not an xz file.');
    }
    if (data.length < p + 12) throw new Error('The xz file is truncated.');
    if (crc32(data, p + 6, p + 8) !== u32le(data, p + 8)) throw new Error('Corrupt xz stream header.');
    const check = data[p + 7] & 0x0f;
    const checkSize = check === 0 ? 0 : check <= 3 ? 4 : check <= 6 ? 8 : check <= 9 ? 16 : check <= 12 ? 32 : 64;
    st.pos = p + 12;
    // Blocks until the index
    while (true) {
      if (st.pos >= data.length) throw new Error('The xz file is truncated.');
      const hsz = data[st.pos];
      if (hsz === 0) break; // index
      const hStart = st.pos; const hLen = (hsz + 1) * 4;
      if (hStart + hLen > data.length) throw new Error('The xz file is truncated.');
      if (crc32(data, hStart, hStart + hLen - 4) !== u32le(data, hStart + hLen - 4)) throw new Error('Corrupt xz block header.');
      const flags = data[hStart + 1];
      const nFilters = (flags & 3) + 1;
      st.pos = hStart + 2;
      if (flags & 0x40) readVli(data, st);
      if (flags & 0x80) readVli(data, st);
      let dictProp = -1;
      for (let i = 0; i < nFilters; i++) {
        const id = readVli(data, st); const psz = readVli(data, st);
        if (id === 0x21) { if (psz !== 1) throw new Error('Corrupt xz LZMA2 properties.'); dictProp = data[st.pos]; }
        else throw new Error(`This xz file uses the ${XZ_FILTERS[id] || `0x${id.toString(16)}`} filter, which is not supported here (only plain LZMA2).`);
        st.pos += psz;
      }
      if (dictProp < 0 || dictProp > 40) throw new Error('Corrupt xz LZMA2 properties.');
      st.pos = hStart + hLen;
      const startOut = out.len;
      lzma2(data, st, out);
      while (st.pos % 4 !== (p % 4)) { if (data[st.pos] !== 0) throw new Error('Corrupt xz block padding.'); st.pos++; }
      if (check === 1) {
        if (crc32(out.buf, startOut, out.len) !== u32le(data, st.pos)) throw new Error('xz checksum mismatch: the file is damaged.');
      } else if (check === 4) {
        const [l, hh] = crc64(out.buf, startOut, out.len);
        if (l !== u32le(data, st.pos) || hh !== u32le(data, st.pos + 4)) throw new Error('xz checksum mismatch: the file is damaged.');
      }
      st.pos += checkSize;
      if (onProgress) onProgress(st.pos / data.length);
    }
    // Index: indicator, count, records, padding, CRC32
    const iStart = st.pos; st.pos++;
    const nRec = readVli(data, st);
    for (let i = 0; i < nRec; i++) { readVli(data, st); readVli(data, st); }
    while ((st.pos - iStart) % 4) st.pos++;
    if (crc32(data, iStart, st.pos) !== u32le(data, st.pos)) throw new Error('Corrupt xz index.');
    st.pos += 4;
    // Footer: CRC32, backward size, flags, 'YZ'
    if (data[st.pos + 10] !== 0x59 || data[st.pos + 11] !== 0x5a) throw new Error('Corrupt xz stream footer.');
    st.pos += 12;
    streams++;
  }
  return out.result();
}

/* LZMA2 decoder: reads chunks from data at st.pos, appends to out. */
function lzma2(data, st, out) {
  let lz = null; // LZMA state
  let dictStart = out.len;
  let needDictReset = true; let needProps = true;
  while (true) {
    if (st.pos >= data.length) throw new Error('The xz file is truncated.');
    const ctl = data[st.pos++];
    if (ctl === 0) return;
    if (ctl === 1 || ctl === 2) {
      if (ctl === 1) { dictStart = out.len; needDictReset = false; } else if (needDictReset) throw new Error('Corrupt LZMA2 data.');
      const size = ((data[st.pos] << 8) | data[st.pos + 1]) + 1; st.pos += 2;
      if (st.pos + size > data.length) throw new Error('The xz file is truncated.');
      if (out.len + size > MAX_OUT) throw tooBig();
      out.ensure(size);
      out.buf.set(data.subarray(st.pos, st.pos + size), out.len);
      out.len += size; st.pos += size;
      continue;
    }
    if (ctl < 0x80) throw new Error('Corrupt LZMA2 data (bad control byte).');
    const usize = ((ctl & 0x1f) << 16) + (data[st.pos] << 8) + data[st.pos + 1] + 1;
    const psize = (data[st.pos + 2] << 8) + data[st.pos + 3] + 1;
    st.pos += 4;
    const reset = (ctl >> 5) & 3;
    if (reset === 3) { dictStart = out.len; needDictReset = false; } else if (needDictReset) throw new Error('Corrupt LZMA2 data (no dictionary reset).');
    if (reset >= 2) {
      const pr = data[st.pos++];
      if (pr > 224) throw new Error('Corrupt LZMA2 properties.');
      const lc = pr % 9; const rest = (pr / 9) | 0; const lp = rest % 5; const pb = (rest / 5) | 0;
      if (lc + lp > 4) throw new Error('Corrupt LZMA2 properties.');
      lz = new Lzma(lc, lp, pb);
      needProps = false;
    } else if (needProps) throw new Error('Corrupt LZMA2 data (missing properties).');
    else if (reset === 1) lz.reset();
    const chunkStart = st.pos;
    if (chunkStart + psize > data.length) throw new Error('The xz file is truncated.');
    if (out.len + usize > MAX_OUT) throw tooBig();
    out.ensure(usize);
    lz.decode(data, chunkStart, out, out.len + usize, dictStart);
    st.pos = chunkStart + psize;
  }
}

class Lzma {
  constructor(lc, lp, pb) { this.lc = lc; this.lp = lp; this.pb = pb; this.reset(); }
  reset() {
    const P = (n) => new Uint16Array(n).fill(1024);
    this.lit = P(0x300 << (this.lc + this.lp));
    this.isMatch = P(192); this.isRep = P(12); this.isRepG0 = P(12); this.isRepG1 = P(12); this.isRepG2 = P(12); this.isRep0Long = P(192);
    this.posSlot = P(256); this.posDec = P(115); this.align = P(16);
    this.lenD = { choice: P(2), low: P(256), mid: P(256), high: P(256) };
    this.repLenD = { choice: P(2), low: P(256), mid: P(256), high: P(256) };
    this.state = 0; this.rep0 = 0; this.rep1 = 0; this.rep2 = 0; this.rep3 = 0;
  }
  decode(d, ip, out, end, dictStart) {
    // Range decoder (5-byte init per chunk)
    if (d[ip] !== 0) throw new Error('Corrupt LZMA data.');
    let range = 0xffffffff;
    let code = ((d[ip + 1] << 24) | (d[ip + 2] << 16) | (d[ip + 3] << 8) | d[ip + 4]) >>> 0;
    ip += 5;
    const bit = (probs, i) => {
      const p = probs[i];
      const bound = (range >>> 11) * p;
      let b;
      if (code < bound) { range = bound; probs[i] = p + ((2048 - p) >> 5); b = 0; }
      else { range -= bound; code -= bound; probs[i] = p - (p >> 5); b = 1; }
      if (range < 0x1000000) { range = (range * 256) >>> 0; code = ((code * 256) + d[ip++]) >>> 0; }
      return b;
    };
    const tree = (probs, off, nb) => { let m = 1; for (let i = 0; i < nb; i++) m = (m << 1) + bit(probs, off + m); return m - (1 << nb); };
    const rtree = (probs, off, nb) => { let m = 1; let s = 0; for (let i = 0; i < nb; i++) { const b = bit(probs, off + m); m = (m << 1) + b; s |= b << i; } return s; };
    const direct = (nb) => {
      let r = 0;
      for (let i = 0; i < nb; i++) {
        range >>>= 1;
        let b = 0;
        if (code >= range) { code -= range; b = 1; }
        r = r * 2 + b;
        if (range < 0x1000000) { range = (range * 256) >>> 0; code = ((code * 256) + d[ip++]) >>> 0; }
      }
      return r;
    };
    const lenDecode = (L, posState) => {
      if (!bit(L.choice, 0)) return tree(L.low, posState << 3, 3);
      if (!bit(L.choice, 1)) return 8 + tree(L.mid, posState << 3, 3);
      return 16 + tree(L.high, 0, 8);
    };
    const buf = out.buf;
    let pos = out.len;
    const { lc, lp, pb } = this;
    const pbMask = (1 << pb) - 1; const lpMask = (1 << lp) - 1;
    let { state, rep0, rep1, rep2, rep3 } = this;
    while (pos < end) {
      const rel = pos - dictStart;
      const posState = rel & pbMask;
      if (!bit(this.isMatch, (state << 4) + posState)) {
        const prev = rel > 0 ? buf[pos - 1] : 0;
        const off = 0x300 * (((rel & lpMask) << lc) + (prev >> (8 - lc)));
        let sym = 1;
        if (state >= 7) {
          let mb = buf[pos - rep0 - 1];
          while (sym < 0x100) {
            const mbit = (mb >> 7) & 1; mb <<= 1;
            const b = bit(this.lit, off + ((1 + mbit) << 8) + sym);
            sym = (sym << 1) | b;
            if (mbit !== b) break;
          }
        }
        while (sym < 0x100) sym = (sym << 1) | bit(this.lit, off + sym);
        buf[pos++] = sym - 0x100;
        state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6;
        continue;
      }
      let len;
      if (bit(this.isRep, state)) {
        if (rel === 0) throw new Error('Corrupt LZMA data.');
        if (!bit(this.isRepG0, state)) {
          if (!bit(this.isRep0Long, (state << 4) + posState)) {
            state = state < 7 ? 9 : 11;
            buf[pos] = buf[pos - rep0 - 1]; pos++;
            continue;
          }
        } else {
          let dist;
          if (!bit(this.isRepG1, state)) dist = rep1;
          else {
            if (!bit(this.isRepG2, state)) dist = rep2;
            else { dist = rep3; rep3 = rep2; }
            rep2 = rep1;
          }
          rep1 = rep0; rep0 = dist;
        }
        len = lenDecode(this.repLenD, posState);
        state = state < 7 ? 8 : 11;
      } else {
        rep3 = rep2; rep2 = rep1; rep1 = rep0;
        len = lenDecode(this.lenD, posState);
        state = state < 7 ? 7 : 10;
        const lenState = len < 3 ? len : 3;
        const slot = tree(this.posSlot, lenState << 6, 6);
        if (slot < 4) rep0 = slot;
        else {
          const nd = (slot >> 1) - 1;
          let dist = (2 | (slot & 1)) * 2 ** nd;
          if (slot < 14) dist += rtree(this.posDec, dist - slot, nd);
          else dist += direct(nd - 4) * 16 + rtree(this.align, 0, 4);
          rep0 = dist;
        }
        if (rep0 === 0xffffffff) throw new Error('Corrupt LZMA2 data (unexpected end marker).');
      }
      len += 2;
      if (rep0 >= pos - dictStart) throw new Error('Corrupt LZMA data (distance beyond dictionary).');
      if (pos + len > end) throw new Error('Corrupt LZMA data (match beyond chunk).');
      let src = pos - rep0 - 1;
      if (rep0 + 1 >= len) { buf.copyWithin(pos, src, src + len); pos += len; }
      else for (let i = 0; i < len; i++) buf[pos++] = buf[src++];
    }
    out.len = pos;
    Object.assign(this, { state, rep0, rep1, rep2, rep3 });
  }
}
