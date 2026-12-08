// Remove the original glyphs under "Edit text" covers from a page's content stream, so replaced text is gone from
// the file (copy, search, screen readers), not only hidden. Glyphs whose centre falls inside a cover rectangle are
// dropped from their Tj/TJ/'/" operator and replaced by an equal TJ offset, so the rest of the line stays exactly
// where it was. Anything this can't measure safely (Type3 fonts, fonts without widths, multi-byte CMaps other than
// Identity, text inside form XObjects) is left alone: the cover still hides it.

/* ---------------- tokenizer ---------------- */
const WS = new Set([0, 9, 10, 12, 13, 32]);
const DELIM = new Set([40, 41, 60, 62, 91, 93, 123, 125, 47, 37]);

/** Tokens: { t: 'num'|'name'|'str'|'arr'|'dict'|'op'|'bool'|'null', v, s, e } with byte offsets s..e. */
function tokenize(b) {
  const out = [];
  let i = 0;
  const n = b.length;
  const stack = []; // open arrays: [{ items, s }]
  const push = (tok) => { if (stack.length) stack[stack.length - 1].items.push(tok); else out.push(tok); };
  while (i < n) {
    const c = b[i];
    if (WS.has(c)) { i++; continue; }
    if (c === 37) { while (i < n && b[i] !== 10 && b[i] !== 13) i++; continue; } // % comment
    const s = i;
    if (c === 40) { // ( literal string )
      const bytes = [];
      let depth = 1; i++;
      while (i < n && depth) {
        let ch = b[i++];
        if (ch === 92) { // backslash
          const e = b[i++];
          if (e === 110) bytes.push(10); else if (e === 114) bytes.push(13); else if (e === 116) bytes.push(9);
          else if (e === 98) bytes.push(8); else if (e === 102) bytes.push(12);
          else if (e === 13) { if (b[i] === 10) i++; } else if (e === 10) { /* line continuation */ }
          else if (e >= 48 && e <= 55) { let v = e - 48; for (let k = 0; k < 2 && b[i] >= 48 && b[i] <= 55; k++) v = v * 8 + (b[i++] - 48); bytes.push(v & 255); }
          else bytes.push(e);
          continue;
        }
        if (ch === 40) depth++;
        else if (ch === 41 && --depth === 0) break;
        bytes.push(ch);
      }
      push({ t: 'str', v: Uint8Array.from(bytes), s, e: i });
      continue;
    }
    if (c === 60 && b[i + 1] === 60) { i += 2; push({ t: 'dict-open', s, e: i }); continue; }
    if (c === 62 && b[i + 1] === 62) { i += 2; push({ t: 'dict-close', s, e: i }); continue; }
    if (c === 60) { // <hex>
      i++;
      let hex = '';
      while (i < n && b[i] !== 62) { if (!WS.has(b[i])) hex += String.fromCharCode(b[i]); i++; }
      i++;
      if (hex.length % 2) hex += '0';
      const v = new Uint8Array(hex.length / 2);
      for (let k = 0; k < v.length; k++) v[k] = parseInt(hex.substr(k * 2, 2), 16);
      push({ t: 'str', v, s, e: i });
      continue;
    }
    if (c === 91) { i++; stack.push({ items: [], s }); continue; }
    if (c === 93) { i++; const a = stack.pop(); if (!a) continue; push({ t: 'arr', v: a.items, s: a.s, e: i }); continue; }
    if (c === 47) { // /Name
      i++;
      while (i < n && !WS.has(b[i]) && !DELIM.has(b[i])) i++;
      push({ t: 'name', v: decodeName(b, s + 1, i), s, e: i });
      continue;
    }
    // number or operator
    while (i < n && !WS.has(b[i]) && !DELIM.has(b[i])) i++;
    if (i === s) { i++; continue; } // stray delimiter
    const word = String.fromCharCode(...b.subarray(s, i));
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) push({ t: 'num', v: parseFloat(word), s, e: i });
    else if (word === 'true' || word === 'false') push({ t: 'bool', v: word === 'true', s, e: i });
    else if (word === 'null') push({ t: 'null', s, e: i });
    else {
      push({ t: 'op', v: word, s, e: i });
      if (word === 'ID') { // inline image data: skip to EI
        let j = i + 1;
        while (j < n - 1 && !(b[j] === 69 && b[j + 1] === 73 && WS.has(b[j - 1]) && (j + 2 >= n || WS.has(b[j + 2]) || DELIM.has(b[j + 2])))) j++;
        i = j + 2;
        push({ t: 'op', v: 'EI', s: j, e: i });
      }
    }
  }
  return out;
}

function decodeName(b, s, e) {
  let r = '';
  for (let i = s; i < e; i++) {
    if (b[i] === 35 && i + 2 < e) { r += String.fromCharCode(parseInt(String.fromCharCode(b[i + 1], b[i + 2]), 16)); i += 2; } else r += String.fromCharCode(b[i]);
  }
  return r;
}

/* ---------------- matrices (PDF row-vector convention) ---------------- */
const mul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
const apply = (m, x, y) => [x * m[0] + y * m[2] + m[4], x * m[1] + y * m[3] + m[5]];
const ID = [1, 0, 0, 1, 0, 0];

/* ---------------- fonts ---------------- */
/** Width source for a font dictionary, or null when glyph widths can't be known reliably. */
function fontMetrics(lib, ctx, fontDict) {
  const { PDFName, PDFArray, PDFNumber } = lib;
  const get = (d, k) => { const v = d.get(PDFName.of(k)); return v ? ctx.lookup(v) : undefined; };
  const num = (v) => (v instanceof PDFNumber ? v.asNumber() : undefined);
  const sub = get(fontDict, 'Subtype');
  const subtype = sub ? sub.asString().slice(1) : '';
  if (subtype === 'Type0') {
    const enc = get(fontDict, 'Encoding');
    const encName = enc && enc.asString ? enc.asString().slice(1) : '';
    if (!/^Identity-[HV]$/.test(encName)) return null;
    const desc = get(fontDict, 'DescendantFonts');
    const cid = desc instanceof PDFArray ? ctx.lookup(desc.get(0)) : null;
    if (!cid) return null;
    const dw = num(get(cid, 'DW')) ?? 1000;
    const widths = new Map();
    const W = get(cid, 'W');
    if (W instanceof PDFArray) {
      const arr = W.asArray().map((x) => ctx.lookup(x));
      for (let k = 0; k < arr.length;) {
        const first = num(arr[k]);
        const next = arr[k + 1];
        if (next instanceof PDFArray) { next.asArray().forEach((w, j) => widths.set(first + j, num(ctx.lookup(w)) ?? dw)); k += 2; }
        else { const last = num(next); const w = num(arr[k + 2]) ?? dw; for (let c = first; c <= last && c - first < 65536; c++) widths.set(c, w); k += 3; }
      }
    }
    return { bytes: 2, width: (code) => widths.get(code) ?? dw };
  }
  if (subtype === 'Type1' || subtype === 'TrueType' || subtype === 'MMType1') {
    const W = get(fontDict, 'Widths');
    const first = num(get(fontDict, 'FirstChar'));
    if (!(W instanceof PDFArray) || first == null) return standardMetrics(lib, get(fontDict, 'BaseFont'), get(fontDict, 'Encoding'));
    const ws = W.asArray().map((x) => num(ctx.lookup(x)) ?? 0);
    const fd = get(fontDict, 'FontDescriptor');
    const missing = (fd && num(get(fd, 'MissingWidth'))) || 0;
    return { bytes: 1, width: (code) => (code >= first && code < first + ws.length ? ws[code - first] : missing) };
  }
  return null; // Type3 and others
}

// Standard 14 fonts used without a /Widths array: AFM widths from pdf-lib, WinAnsi (or default) encoding only.
const STD_NAMES = {
  Helvetica: 'Helvetica', 'Helvetica-Bold': 'HelveticaBold', 'Helvetica-Oblique': 'HelveticaOblique', 'Helvetica-BoldOblique': 'HelveticaBoldOblique',
  'Times-Roman': 'TimesRoman', 'Times-Bold': 'TimesRomanBold', 'Times-Italic': 'TimesRomanItalic', 'Times-BoldItalic': 'TimesRomanBoldItalic',
  Courier: 'Courier', 'Courier-Bold': 'CourierBold', 'Courier-Oblique': 'CourierOblique', 'Courier-BoldOblique': 'CourierBoldOblique',
  Arial: 'Helvetica', 'Arial,Bold': 'HelveticaBold', 'Arial-BoldMT': 'HelveticaBold', ArialMT: 'Helvetica', TimesNewRoman: 'TimesRoman', 'TimesNewRoman,Bold': 'TimesRomanBold', CourierNew: 'Courier',
};
const WIN_HIGH = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008DŽ\u008F\u0090‘’“”•–—˜™š›œ\u009Džÿ';
function standardMetrics(lib, baseFont, encoding) {
  const base = baseFont && baseFont.asString ? baseFont.asString().slice(1).replace(/^[A-Z]{6}\+/, '') : '';
  const key = STD_NAMES[base];
  const encName = encoding && encoding.asString ? encoding.asString().slice(1) : encoding ? 'other' : '';
  if (!key || (encName && encName !== 'WinAnsiEncoding')) return null;
  let emb;
  try { emb = lib.StandardFontEmbedder.for(lib.StandardFonts[key]); } catch { return null; }
  const cache = new Map();
  const width = (code) => {
    if (!cache.has(code)) {
      const ch = code >= 0x80 && code < 0xa0 ? WIN_HIGH[code - 0x80] : String.fromCharCode(code);
      let w = 0;
      try { w = emb.widthOfTextAtSize(ch, 1000); } catch { w = 0; }
      cache.set(code, w);
    }
    return cache.get(code);
  };
  return { bytes: 1, width };
}

/* ---------------- main ---------------- */
const hex = (bytes) => `<${[...bytes].map((x) => x.toString(16).padStart(2, '0')).join('')}>`;
const fmt = (x) => (Math.round(x * 1000) / 1000).toString();

/**
 * @param lib pdf-lib module
 * @param pdf PDFDocument
 * @param page PDFPage
 * @param rects covers in viewer coordinates (points, top-left origin, page rotation applied)
 * @param vt pdf.js viewport transform at scale 1 (user space → viewer coordinates)
 * @returns number of glyphs removed
 */
export async function removeTextIn(lib, pdf, page, rects, vt) {
  if (!rects.length) return 0;
  const { PDFName, PDFArray, PDFDict, PDFRawStream, decodePDFRawStream } = lib;
  const ctx = pdf.context;
  const contents = page.node.get(PDFName.of('Contents'));
  if (!contents) return 0;
  const resolved = ctx.lookup(contents);
  const streams = resolved instanceof PDFArray ? resolved.asArray().map((r) => ctx.lookup(r)) : [resolved];
  const parts = [];
  for (const s of streams) {
    if (!(s instanceof PDFRawStream)) return 0;
    parts.push(decodePDFRawStream(s).decode());
    parts.push(Uint8Array.of(10));
  }
  const total = parts.reduce((a, p) => a + p.length, 0);
  const src = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { src.set(p, off); off += p.length; }

  const res = page.node.Resources();
  const fonts = res && res.lookup(PDFName.of('Font'), PDFDict);
  const metricsCache = new Map();
  const metrics = (name) => {
    if (!metricsCache.has(name)) {
      let m = null;
      try { const d = fonts && fonts.lookup(PDFName.of(name), PDFDict); if (d) m = fontMetrics(lib, ctx, d); } catch { m = null; }
      metricsCache.set(name, m);
    }
    return metricsCache.get(name);
  };

  const inside = (x, y) => rects.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
  const toks = tokenize(src);
  const edits = []; // { s, e, text }
  let removed = 0;
  let gs = { ctm: ID, Tc: 0, Tw: 0, Th: 1, TL: 0, font: null, size: 0, rise: 0 };
  const stack = [];
  let Tm = ID; let Tlm = ID;
  let lost = false; // text position unknown (a show with unknown widths) until the next line move
  let operands = [];

  // Show one string; returns the TJ elements to write instead (or null if nothing inside a cover).
  const show = (bytes, m) => {
    const elems = [];
    let cur = [];
    let hit = false;
    const step = m.bytes;
    for (let k = 0; k + step <= bytes.length; k += step) {
      const code = step === 2 ? (bytes[k] << 8) | bytes[k + 1] : bytes[k];
      const w0 = m.width(code) / 1000;
      const adv = (w0 * gs.size + gs.Tc + (step === 1 && code === 32 ? gs.Tw : 0)) * gs.Th;
      const trm = mul(Tm, gs.ctm);
      const [ux, uy] = apply(trm, (w0 * gs.size * gs.Th) / 2, gs.rise + gs.size * 0.35);
      const [vx, vy] = apply(vt, ux, uy);
      if (inside(vx, vy)) {
        hit = true;
        removed++;
        if (cur.length) { elems.push({ str: cur }); cur = []; }
        // Same advance as the glyph: TJ numbers move by -n/1000 * size * Th.
        elems.push({ num: -(adv * 1000) / (gs.size * gs.Th) });
      } else cur.push(...bytes.subarray(k, k + step));
      Tm = mul([1, 0, 0, 1, adv, 0], Tm);
    }
    if (cur.length) elems.push({ str: cur });
    return hit ? elems : null;
  };
  const writeElems = (elems) => elems.map((x) => (x.str ? hex(x.str) : fmt(x.num))).join(' ');

  for (const tk of toks) {
    if (tk.t !== 'op') { operands.push(tk); continue; }
    const op = tk.v;
    const nums = operands.map((o) => o.v);
    const first = operands.length ? operands[0].s : tk.s;
    switch (op) {
      case 'q': stack.push({ ...gs }); break;
      case 'Q': if (stack.length) gs = stack.pop(); break;
      case 'cm': if (operands.length === 6) gs.ctm = mul(nums, gs.ctm); break;
      case 'BT': Tm = ID; Tlm = ID; lost = false; break;
      case 'Tm': if (operands.length === 6) { Tm = nums.slice(); Tlm = nums.slice(); lost = false; } break;
      case 'Td': Tlm = mul([1, 0, 0, 1, nums[0], nums[1]], Tlm); Tm = Tlm; lost = false; break;
      case 'TD': gs.TL = -nums[1]; Tlm = mul([1, 0, 0, 1, nums[0], nums[1]], Tlm); Tm = Tlm; lost = false; break;
      case 'T*': Tlm = mul([1, 0, 0, 1, 0, -gs.TL], Tlm); Tm = Tlm; lost = false; break;
      case 'Tc': gs.Tc = nums[0]; break;
      case 'Tw': gs.Tw = nums[0]; break;
      case 'Tz': gs.Th = nums[0] / 100; break;
      case 'TL': gs.TL = nums[0]; break;
      case 'Ts': gs.rise = nums[0]; break;
      case 'Tf': gs.font = operands[0] && operands[0].v; gs.size = nums[1]; break;
      case 'Tj': case "'": case '"': case 'TJ': {
        if (op === "'" || op === '"') {
          if (op === '"') { gs.Tw = nums[0]; gs.Tc = nums[1]; }
          Tlm = mul([1, 0, 0, 1, 0, -gs.TL], Tlm); Tm = Tlm; lost = false;
        }
        const m = gs.font && gs.size ? metrics(gs.font) : null;
        const arg = operands[operands.length - 1];
        if (!m || !arg || lost) { lost = true; operands = []; continue; } // unknown widths: position unknown until the next line move
        if (op === 'TJ' && arg.t === 'arr') {
          const out = [];
          let hit = false;
          for (const el of arg.v) {
            if (el.t === 'num') { out.push({ num: el.v }); Tm = mul([1, 0, 0, 1, (-el.v / 1000) * gs.size * gs.Th, 0], Tm); }
            else if (el.t === 'str') { const r = show(el.v, m); if (r) { hit = true; out.push(...r); } else out.push({ str: [...el.v] }); }
          }
          if (hit) edits.push({ s: arg.s, e: tk.e, text: `[${writeElems(out)}] TJ` });
        } else if (arg.t === 'str') {
          const r = show(arg.v, m);
          if (r) {
            // ' and " also move to the next line (and " sets spacing): keep that part as separate operators.
            const pre = op === "'" ? 'T* ' : op === '"' ? `${fmt(nums[0])} Tw ${fmt(nums[1])} Tc T* ` : '';
            edits.push({ s: first, e: tk.e, text: `${pre}[${writeElems(r)}] TJ` });
          }
        }
        break;
      }
      default:
    }
    operands = [];
  }
  if (!edits.length) return 0;

  // Splice edits into the original bytes.
  const enc = new TextEncoder();
  const chunks = [];
  let pos = 0;
  for (const ed of edits.sort((a, b) => a.s - b.s)) {
    chunks.push(src.subarray(pos, ed.s), enc.encode(ed.text));
    pos = ed.e;
  }
  chunks.push(src.subarray(pos));
  const len = chunks.reduce((a, c) => a + c.length, 0);
  const outBytes = new Uint8Array(len);
  off = 0;
  for (const c of chunks) { outBytes.set(c, off); off += c.length; }
  const ref = ctx.register(ctx.flateStream(outBytes));
  page.node.set(PDFName.of('Contents'), ctx.obj([ref]));
  return removed;
}
