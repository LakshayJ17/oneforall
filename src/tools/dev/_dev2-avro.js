// Minimal Avro Object Container File reader (spec 1.11): null / deflate / snappy / zstandard codecs, all schema types,
// logical types decoded for display. Pure functions; `inflateRaw`, `snappy`, `zstd` decompressors are injected.

class Reader {
  constructor(buf) { this.b = buf; this.p = 0; this.dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength); this.td = new TextDecoder(); }
  eof() { return this.p >= this.b.length; }
  long() { // zig-zag varint → BigInt-safe Number/BigInt
    let shift = 0n; let n = 0n; let byte;
    do { if (this.p >= this.b.length) throw new Error('Unexpected end of Avro data.'); byte = this.b[this.p++]; n |= BigInt(byte & 0x7f) << shift; shift += 7n; } while (byte & 0x80);
    const v = (n >> 1n) ^ -(n & 1n);
    return v >= BigInt(Number.MIN_SAFE_INTEGER) && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v;
  }
  int() { return Number(this.long()); }
  bytes() { const n = this.int(); if (n < 0 || this.p + n > this.b.length) throw new Error('Corrupt Avro data (bad length).'); const s = this.b.subarray(this.p, this.p + n); this.p += n; return s; }
  fixed(n) { const s = this.b.subarray(this.p, this.p + n); this.p += n; return s; }
  string() { return this.td.decode(this.bytes()); }
  float() { const v = this.dv.getFloat32(this.p, true); this.p += 4; return v; }
  double() { const v = this.dv.getFloat64(this.p, true); this.p += 8; return v; }
  bool() { return this.b[this.p++] !== 0; }
}

const bytesToBigInt = (bytes) => { // two's complement big-endian
  let n = 0n; for (const x of bytes) n = (n << 8n) | BigInt(x);
  if (bytes.length && (bytes[0] & 0x80)) n -= 1n << BigInt(bytes.length * 8);
  return n;
};
const decimalStr = (bytes, scale) => {
  let n = bytesToBigInt(bytes); const neg = n < 0n; if (neg) n = -n;
  let s = n.toString();
  if (scale > 0) { s = s.padStart(scale + 1, '0'); s = `${s.slice(0, -scale)}.${s.slice(-scale)}`; }
  return (neg ? '-' : '') + s;
};
const hexOf = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
const pad = (n, w = 2) => String(n).padStart(w, '0');

/** Build a decoder function for a schema. `named` collects named types for references. */
function compile(schema, named, ns) {
  if (typeof schema === 'string') {
    switch (schema) {
      case 'null': return () => null;
      case 'boolean': return (r) => r.bool();
      case 'int': return (r) => r.int();
      case 'long': return (r) => r.long();
      case 'float': return (r) => r.float();
      case 'double': return (r) => r.double();
      case 'bytes': return (r) => hexOf(r.bytes());
      case 'string': return (r) => r.string();
      default: {
        const full = schema.includes('.') || !ns ? schema : `${ns}.${schema}`;
        return (r) => { const f = named.get(full) || named.get(schema); if (!f) throw new Error(`Unknown Avro type "${schema}".`); return f(r); };
      }
    }
  }
  if (Array.isArray(schema)) {
    const branches = schema.map((s) => compile(s, named, ns));
    return (r) => { const i = r.int(); if (i < 0 || i >= branches.length) throw new Error('Corrupt Avro data (bad union index).'); return branches[i](r); };
  }
  const lt = schema.logicalType;
  const type = schema.type;
  const space = schema.namespace ?? ns;
  const reg = (fn) => { if (schema.name) { const full = schema.name.includes('.') || !space ? schema.name : `${space}.${schema.name}`; named.set(full, fn); named.set(schema.name, fn); for (const a of schema.aliases || []) named.set(a, fn); } return fn; };
  if (typeof type === 'object') return compile(type, named, space);
  switch (type) {
    case 'record': case 'error': {
      const fields = [];
      const fn = reg((r) => { const o = {}; for (const [n, d] of fields) o[n] = d(r); return o; });
      for (const f of schema.fields) fields.push([f.name, compile(f.type, named, space)]);
      return fn;
    }
    case 'enum': return reg((r) => schema.symbols[r.int()]);
    case 'fixed': {
      if (lt === 'decimal') return reg((r) => decimalStr(r.fixed(schema.size), schema.scale || 0));
      if (lt === 'duration') return reg((r) => { const b = r.fixed(12); const dv = new DataView(b.buffer, b.byteOffset, 12); return `P${dv.getUint32(0, true)}M${dv.getUint32(4, true)}DT${dv.getUint32(8, true) / 1000}S`; });
      return reg((r) => hexOf(r.fixed(schema.size)));
    }
    case 'array': {
      const item = compile(schema.items, named, space);
      return (r) => { const out = []; for (;;) { let n = r.long(); if (n === 0) break; if (n < 0) { n = -n; r.long(); } for (let i = 0; i < n; i++) out.push(item(r)); } return out; };
    }
    case 'map': {
      const val = compile(schema.values, named, space);
      return (r) => { const out = {}; for (;;) { let n = r.long(); if (n === 0) break; if (n < 0) { n = -n; r.long(); } for (let i = 0; i < n; i++) { const k = r.string(); out[k] = val(r); } } return out; };
    }
    case 'bytes': if (lt === 'decimal') return (r) => decimalStr(r.bytes(), schema.scale || 0); return (r) => hexOf(r.bytes());
    case 'string': return (r) => r.string(); // uuid logical type is already a string
    case 'int':
      if (lt === 'date') return (r) => new Date(r.int() * 86400000).toISOString().slice(0, 10);
      if (lt === 'time-millis') return (r) => { const ms = r.int(); return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}.${pad(ms % 1000, 3)}`; };
      return (r) => r.int();
    case 'long': {
      const iso = (ms) => { const d = new Date(ms); return Number.isNaN(d.getTime()) ? String(ms) : d.toISOString(); };
      if (lt === 'timestamp-millis') return (r) => iso(Number(r.long()));
      if (lt === 'timestamp-micros') return (r) => { const v = BigInt(r.long()); const ms = Number(v / 1000n); const us = Number(((v % 1000n) + 1000n) % 1000n); const s = iso(v < 0n && us ? ms - 1 : ms); return s.endsWith('Z') ? `${s.slice(0, -1)}${pad(us, 3)}Z` : s; };
      if (lt === 'local-timestamp-millis') return (r) => iso(Number(r.long())).replace('Z', '');
      if (lt === 'local-timestamp-micros') return (r) => { const v = BigInt(r.long()); return `${iso(Number(v / 1000n)).replace('Z', '')}${pad(Number(((v % 1000n) + 1000n) % 1000n), 3)}`; };
      if (lt === 'time-micros') return (r) => { const us = Number(r.long()); const ms = Math.floor(us / 1000); return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}.${pad(us % 1000000, 6)}`; };
      return (r) => r.long();
    }
    default: return compile(type, named, space);
  }
}

const MAGIC = [0x4f, 0x62, 0x6a, 0x01];

/**
 * Read an Avro container file.
 * codecs: { deflate(Uint8Array)→Promise<Uint8Array>, snappy(Uint8Array)→Uint8Array, zstandard(Uint8Array)→Uint8Array }
 * Returns { schema, codec, rows, total, truncated, meta }
 */
export async function readAvro(buf, codecs = {}, { limit = Infinity } = {}) {
  const r = new Reader(buf);
  for (let i = 0; i < 4; i++) if (buf[i] !== MAGIC[i]) throw new Error('This is not an Avro container file (missing "Obj\\x01" header). Avro data without the container header cannot be read without its schema.');
  r.p = 4;
  const meta = {};
  for (;;) { let n = r.long(); if (n === 0) break; if (n < 0) { n = -n; r.long(); } for (let i = 0; i < n; i++) { const k = r.string(); meta[k] = r.bytes(); } }
  const td = new TextDecoder();
  if (!meta['avro.schema']) throw new Error('The Avro file has no schema in its header.');
  const schema = JSON.parse(td.decode(meta['avro.schema']));
  const codec = meta['avro.codec'] ? td.decode(meta['avro.codec']) : 'null';
  const sync = r.fixed(16);
  const decode = compile(schema, new Map(), '');
  const rows = []; let total = 0; let truncated = false;
  while (!r.eof()) {
    const count = Number(r.long());
    const size = Number(r.long());
    let block = r.fixed(size);
    if (block.length !== size) throw new Error('The Avro file is truncated.');
    const s2 = r.fixed(16);
    for (let i = 0; i < 16; i++) if (s2[i] !== sync[i]) throw new Error('Corrupt Avro file (sync marker mismatch).');
    total += count;
    if (rows.length >= limit) { truncated = true; continue; }
    if (codec === 'deflate') { if (!codecs.deflate) throw new Error('Deflate codec unavailable.'); block = await codecs.deflate(block); } else if (codec === 'snappy') { if (!codecs.snappy) throw new Error('Snappy codec unavailable.'); block = codecs.snappy(block.subarray(0, block.length - 4)); } else if (codec === 'zstandard') { if (!codecs.zstandard) throw new Error('Zstandard codec unavailable.'); block = codecs.zstandard(block); } else if (codec !== 'null') throw new Error(`Avro codec "${codec}" is not supported (supported: null, deflate, snappy, zstandard).`);
    const br = new Reader(block);
    for (let i = 0; i < count; i++) { if (rows.length >= limit) { truncated = true; break; } rows.push(decode(br)); }
  }
  const info = {}; for (const [k, v] of Object.entries(meta)) if (k !== 'avro.schema') info[k] = td.decode(v);
  return { schema, codec, rows, total, truncated, meta: info };
}

/** Flatten an Avro schema into [name, typeText] for display. */
export function schemaFields(schema) {
  const tname = (s) => {
    if (typeof s === 'string') return s;
    if (Array.isArray(s)) return s.map(tname).join(' | ');
    if (s.logicalType) return `${s.logicalType} (${typeof s.type === 'string' ? s.type : tname(s.type)})`;
    if (s.type === 'array') return `array<${tname(s.items)}>`;
    if (s.type === 'map') return `map<${tname(s.values)}>`;
    if (s.type === 'record') return `record ${s.name}`;
    if (s.type === 'enum') return `enum ${s.name}`;
    if (s.type === 'fixed') return `fixed(${s.size})`;
    return typeof s.type === 'string' ? s.type : tname(s.type);
  };
  const top = typeof schema === 'object' && !Array.isArray(schema) && schema.type === 'record' ? schema.fields : [{ name: 'value', type: schema }];
  return top.map((f) => [f.name, tname(f.type)]);
}
