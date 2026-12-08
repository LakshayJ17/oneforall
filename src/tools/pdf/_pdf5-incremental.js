// Incremental-update writer for pdf-lib documents.
// Appends only new/changed objects after the original bytes (plus a new xref section), so the original
// file - and any existing digital signatures - stay byte-for-byte intact.

const enc = new TextEncoder();

/** Serialize a pdf-lib object (dict, array, stream...) to bytes. */
export function objBytes(obj) {
  const n = obj.sizeInBytes();
  const buf = new Uint8Array(n);
  const w = obj.copyBytesInto(buf, 0);
  return w === n ? buf : buf.subarray(0, w);
}

export function latin1(bytes, start = 0, end = bytes.length) {
  let s = '';
  const CH = 0x8000;
  for (let i = start; i < end; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(end, i + CH)));
  return s;
}

/** Offset stored after the last `startxref` keyword. */
export function lastStartXref(bytes) {
  const from = Math.max(0, bytes.length - 4096);
  const tail = latin1(bytes, from);
  const i = tail.lastIndexOf('startxref');
  if (i < 0) throw new Error('This PDF has no cross-reference table (startxref missing).');
  const m = /startxref\s+(\d+)/.exec(tail.slice(i));
  if (!m) throw new Error('This PDF has a damaged startxref entry.');
  return parseInt(m[1], 10);
}

/** True if the xref section at `offset` is a classic `xref` table (false → xref stream). */
export function isClassicXref(bytes, offset) {
  let i = offset;
  while (i < bytes.length && (bytes[i] === 0x20 || bytes[i] === 0x0a || bytes[i] === 0x0d || bytes[i] === 0x09)) i++;
  return latin1(bytes, i, Math.min(bytes.length, i + 4)) === 'xref';
}

const refStr = (ref) => `${ref.objectNumber} ${ref.generationNumber} R`;

function randomHex(n = 16) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function concat(chunks) {
  let len = 0;
  for (const c of chunks) len += c.length;
  const out = new Uint8Array(len);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

/** Group sorted object numbers into xref subsections [[start, [entries...]], ...]. */
function subsections(entries) {
  const out = [];
  for (const e of entries) {
    const last = out[out.length - 1];
    if (last && last.start + last.items.length === e.num) last.items.push(e);
    else out.push({ start: e.num, items: [e] });
  }
  return out;
}

/**
 * Append an incremental update containing `refs` (new or changed indirect objects of `ctx`).
 * Returns { bytes, offsets: Map<objectNumber, byteOffset> }.
 */
export function appendUpdate(original, ctx, refs) {
  const prev = lastStartXref(original);
  const classic = isClassicXref(original, prev);
  const chunks = [original];
  let pos = original.length;
  const push = (b) => { chunks.push(b); pos += b.length; };
  if (original[original.length - 1] !== 0x0a && original[original.length - 1] !== 0x0d) push(enc.encode('\n'));

  // De-duplicate and sort by object number.
  const uniq = new Map();
  for (const r of refs) uniq.set(r.objectNumber, r);
  const sorted = [...uniq.values()].sort((a, b) => a.objectNumber - b.objectNumber);

  const offsets = new Map();
  const entries = [];
  for (const ref of sorted) {
    const obj = ctx.lookup(ref);
    if (!obj) continue;
    offsets.set(ref.objectNumber, pos);
    entries.push({ num: ref.objectNumber, gen: ref.generationNumber, off: pos });
    push(enc.encode(`${ref.objectNumber} ${ref.generationNumber} obj\n`));
    push(objBytes(obj));
    push(enc.encode('\nendobj\n'));
  }

  const t = ctx.trailerInfo;
  if (!t.Root) throw new Error('This PDF has no document catalog.');
  const idBytes = t.ID ? latin1(objBytes(t.ID)) : `[<${randomHex()}> <${randomHex()}>]`;
  let size = ctx.largestObjectNumber + 1;
  for (const e of entries) size = Math.max(size, e.num + 1);
  const common = `/Root ${refStr(t.Root)}${t.Info ? ` /Info ${refStr(t.Info)}` : ''} /ID ${idBytes} /Prev ${prev}`;

  if (classic) {
    const xrefOff = pos;
    let s = 'xref\n';
    for (const sec of subsections(entries)) {
      s += `${sec.start} ${sec.items.length}\n`;
      for (const e of sec.items) s += `${String(e.off).padStart(10, '0')} ${String(e.gen).padStart(5, '0')} n\r\n`;
    }
    s += `trailer\n<< /Size ${size} ${common} >>\nstartxref\n${xrefOff}\n%%EOF\n`;
    push(enc.encode(s));
  } else {
    // Cross-reference stream (the original uses one, so the update does too).
    const xnum = size;
    size = xnum + 1;
    const xrefOff = pos;
    const all = [...entries, { num: xnum, gen: 0, off: xrefOff }];
    const secs = subsections(all);
    const data = new Uint8Array(all.length * 7);
    let k = 0;
    for (const sec of secs) for (const e of sec.items) {
      data[k++] = 1;
      data[k++] = (e.off >>> 24) & 255; data[k++] = (e.off >>> 16) & 255; data[k++] = (e.off >>> 8) & 255; data[k++] = e.off & 255;
      data[k++] = (e.gen >>> 8) & 255; data[k++] = e.gen & 255;
    }
    const index = secs.map((sec) => `${sec.start} ${sec.items.length}`).join(' ');
    push(enc.encode(`${xnum} 0 obj\n<< /Type /XRef /Size ${size} /W [1 4 2] /Index [${index}] ${common} /Length ${data.length} >>\nstream\n`));
    push(data);
    push(enc.encode(`\nendstream\nendobj\nstartxref\n${xrefOff}\n%%EOF\n`));
  }
  return { bytes: concat(chunks), offsets };
}
