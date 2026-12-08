import { h, button, field, select, formatBytes, download, dropzone, results, presetStore, tick } from '../../ui.js';
import { card, muted, errorBox, grid, kids } from './_dev2-common.js';
import { readAvro, schemaFields } from './_dev2-avro.js';
import { csvEscape } from './_dev2-tables.js';

const PAGE = 100;
const replacer = (k, v) => (typeof v === 'bigint' ? (v >= BigInt(Number.MIN_SAFE_INTEGER) && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v.toString()) : v instanceof Uint8Array ? `base64:${b64(v)}` : v);
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
/** JSON-safe plain value for display/export. */
export function plain(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'bigint') return v >= BigInt(Number.MIN_SAFE_INTEGER) && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v.toString();
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  if (v instanceof Uint8Array) return `base64:${b64(v)}`;
  if (typeof v === 'object') return JSON.parse(JSON.stringify(v, replacer));
  return v;
}

// ---------- format readers: each returns { kind, columns:[{name,type}], total, info:[[k,v]], page(start,end)→rows[][], all(onChunk) } ----------
async function openParquet(file) {
  const [{ parquetMetadataAsync, parquetSchema, parquetRead }, { compressors }] = await Promise.all([import('hyparquet'), import('hyparquet-compressors')]);
  const buf = { byteLength: file.size, slice: (s, e) => file.slice(s, e).arrayBuffer() };
  const meta = await parquetMetadataAsync(buf);
  const tree = parquetSchema(meta);
  const typeOf = (n) => {
    const el = n.element; const lt = el.logical_type; const ct = el.converted_type;
    if (n.children && n.children.length) return lt?.type || ct || (el.repetition_type === 'REPEATED' ? 'LIST' : 'STRUCT');
    let t = lt ? lt.type + (lt.type === 'DECIMAL' ? `(${lt.precision},${lt.scale})` : lt.unit ? ` (${lt.unit})` : '') : ct || el.type;
    if (el.repetition_type === 'OPTIONAL') t += ' · nullable';
    return t;
  };
  const columns = tree.children.map((c) => ({ name: c.element.name, type: typeOf(c) }));
  // Unannotated BYTE_ARRAY columns are binary per the spec, but old writers (Spark, Impala) store text that way.
  // Read with utf8:false and decide per column from the first rows read: text only if every value is printable UTF-8.
  const rawCols = tree.children.map((c, i) => (!c.children?.length && c.element.type === 'BYTE_ARRAY' && !c.element.logical_type && !c.element.converted_type ? i : -1)).filter((i) => i >= 0);
  const td = new TextDecoder('utf-8', { fatal: true });
  const asText = (v) => { try { const t = td.decode(v); return /[\u0000-\u0008\u000e-\u001f\u007f]/.test(t) ? null : t; } catch { return null; } };
  let textCols = null;
  const fixRows = (rows) => {
    if (!rawCols.length) return rows;
    if (!textCols) textCols = rawCols.filter((c) => rows.every((r) => !(r[c] instanceof Uint8Array) || asText(r[c]) !== null));
    for (const c of textCols) { columns[c].type = columns[c].type.replace('BYTE_ARRAY', 'BYTE_ARRAY (text)'); for (const r of rows) if (r[c] instanceof Uint8Array) r[c] = asText(r[c]) ?? new TextDecoder().decode(r[c]); }
    return rows;
  };
  const read = (rowStart, rowEnd) => new Promise((res, rej) => { parquetRead({ file: buf, rowStart, rowEnd, compressors, utf8: false, rowFormat: 'array', onComplete: (rows) => res(fixRows(rows)) }).catch(rej); });
  const codecs = [...new Set(meta.row_groups.flatMap((g) => g.columns.map((c) => c.meta_data && c.meta_data.codec)).filter(Boolean))];
  return { kind: 'Parquet', columns, total: Number(meta.num_rows),
    info: [['Row groups', meta.row_groups.length], ['Compression', codecs.join(', ') || 'none'], ['Created by', meta.created_by || '-'], ['Format version', meta.version]],
    page: read,
    async all(onChunk) { let s = 0; for (const g of meta.row_groups) { const n = Number(g.num_rows); onChunk(await read(s, s + n)); s += n; } } };
}

async function openAvro(file) {
  const [{ snappyUncompress }, { decompressZstd }] = await Promise.all([import('hyparquet'), import('hyparquet-compressors')]);
  const codecs = {
    deflate: async (b) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()),
    snappy: (b) => { let len = 0; let shift = 0; let i = 0; let x; do { x = b[i++]; len |= (x & 0x7f) << shift; shift += 7; } while (x & 0x80); const out = new Uint8Array(len); snappyUncompress(b, out); return out; },
    zstandard: (b) => decompressZstd(b),
  };
  const r = await readAvro(new Uint8Array(await file.arrayBuffer()), codecs);
  const fields = schemaFields(r.schema);
  const rows = r.rows.map((o) => (fields.length === 1 && fields[0][0] === 'value' && (typeof o !== 'object' || o === null) ? [o] : fields.map(([n]) => o[n])));
  return { kind: 'Avro', columns: fields.map(([name, type]) => ({ name, type })), total: r.total, info: [['Codec', r.codec], ['Schema name', r.schema.name || '-'], ...Object.entries(r.meta).filter(([k]) => k !== 'avro.codec').slice(0, 4)],
    page: async (s, e) => rows.slice(s, e), all: async (cb) => cb(rows), schemaText: JSON.stringify(r.schema, null, 2) };
}

async function openArrow(file) {
  const [{ tableFromIPC, compressionRegistry, CompressionType }, { lz4FrameDecode }, { decompressZstd }] = await Promise.all([import('apache-arrow'), import('./_dev2-lz4.js'), import('hyparquet-compressors')]);
  // Feather v2 files are LZ4-compressed by default; Arrow JS ships no codecs.
  compressionRegistry.set(CompressionType.LZ4_FRAME, { decode: lz4FrameDecode });
  compressionRegistry.set(CompressionType.ZSTD, { decode: (b) => { const r = decompressZstd(b); return r.byteOffset % 8 ? r.slice() : r; } }); // Arrow needs 8-byte-aligned buffers
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x46 && bytes[1] === 0x45 && bytes[2] === 0x41 && bytes[3] === 0x31) throw new Error('This is a Feather v1 file. Only Feather v2 (Arrow IPC) is supported: re-save it with a current pyarrow or R arrow.');
  const t = tableFromIPC(bytes);
  const columns = t.schema.fields.map((f) => ({ name: f.name, type: `${String(f.type)}${f.nullable ? ' · nullable' : ''}` }));
  const conv = (v) => { if (v && typeof v === 'object' && typeof v.toJSON === 'function' && !(v instanceof Date)) return v.toJSON(); if (v && typeof v === 'object' && typeof v.toArray === 'function') return [...v.toArray()].map(conv); return v; };
  // Arrow JS returns decimals as unscaled integers: put the decimal point back.
  const scaleOf = t.schema.fields.map((f) => (f.type && f.type.typeId === 7 ? f.type.scale : null));
  const dec = (v, sc) => { let s = String(v); const neg = s.startsWith('-'); if (neg) s = s.slice(1); if (sc > 0) { s = s.padStart(sc + 1, '0'); s = `${s.slice(0, -sc)}.${s.slice(-sc)}`; } return (neg ? '-' : '') + s; };
  const rowAt = (i) => t.schema.fields.map((f, c) => { const v = t.getChildAt(c).get(i); return v != null && scaleOf[c] != null ? dec(String(conv(v)).replace(/"/g, ''), scaleOf[c]) : conv(v); });
  const page = async (s, e) => { const out = []; for (let i = s; i < Math.min(e, t.numRows); i++) out.push(rowAt(i)); return out; };
  return { kind: 'Arrow IPC / Feather v2', columns, total: t.numRows, info: [['Record batches', t.batches.length]], page,
    async all(cb) { for (let s = 0; s < t.numRows; s += 50000) cb(await page(s, s + 50000)); } };
}

async function openNdjson(file) {
  const text = await file.text();
  const lines = text.split(/\r?\n/);
  const objs = []; const keys = []; const seen = new Set();
  lines.forEach((l, i) => { if (!l.trim()) return; let o; try { o = JSON.parse(l); } catch { throw new Error(`Line ${i + 1} is not valid JSON.`); } objs.push(o); if (o && typeof o === 'object' && !Array.isArray(o)) for (const k of Object.keys(o)) if (!seen.has(k)) { seen.add(k); keys.push(k); } });
  const cols = keys.length ? keys : ['value'];
  const rows = objs.map((o) => (keys.length && o && typeof o === 'object' && !Array.isArray(o) ? cols.map((k) => (o[k] === undefined ? null : o[k])) : [o]));
  const typeOf = (c) => { const ts = new Set(rows.map((r) => r[c]).filter((v) => v !== null && v !== undefined).map((v) => (Array.isArray(v) ? 'array' : typeof v))); return [...ts].join(' | ') || 'null'; };
  return { kind: 'NDJSON / JSON Lines', columns: cols.map((name, i) => ({ name, type: typeOf(i) })), total: rows.length, info: [], page: async (s, e) => rows.slice(s, e), all: async (cb) => cb(rows) };
}

async function openAny(file) {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const tail = new Uint8Array(await file.slice(Math.max(0, file.size - 4)).arrayBuffer());
  const s = String.fromCharCode(...head);
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (s === 'PAR1' && String.fromCharCode(...tail) === 'PAR1') return openParquet(file);
  if (s === 'Obj\x01') return openAvro(file);
  if (s === 'ARRO' || s === 'FEA1' || ext === 'arrow' || ext === 'feather' || ext === 'arrows' || (head[0] === 0xff && head[1] === 0xff && head[2] === 0xff && head[3] === 0xff)) return openArrow(file);
  if (['ndjson', 'jsonl', 'json', 'ldjson'].includes(ext) || head[0] === 0x7b) return openNdjson(file);
  if (ext === 'parquet') throw new Error('This file has a .parquet name but is not a valid Parquet file (missing the PAR1 markers). It may be truncated.');
  throw new Error('Unrecognised format. Supported: Parquet, Avro (.avro container files), Arrow IPC / Feather v2, and NDJSON / JSON Lines.');
}

export async function mount(root) {
  const preset = (presetStore.current && presetStore.current.to) || null;
  let src = null; let file = null; let pageNo = 0;
  const err = errorBox();
  const status = muted('');
  const view = h('div', { class: 'd2-stack' });
  const outSlot = h('div', {});
  async function load(f) {
    err.clear(); view.replaceChildren(); outSlot.replaceChildren(); file = f; pageNo = 0;
    status.textContent = `Opening ${f.name} (${formatBytes(f.size)})...`; await tick();
    try { src = await openAny(f); } catch (e) { status.textContent = ''; err.show(`${f.name}: ${e.message}`); return; }
    status.textContent = '';
    render();
    if (preset) exportAs(preset);
  }
  async function render() {
    const pages = Math.max(1, Math.ceil(src.total / PAGE));
    let rows;
    try { rows = await src.page(pageNo * PAGE, Math.min(src.total, (pageNo + 1) * PAGE)); } catch (e) { err.show(`Could not read rows: ${e.message}`); return; }
    const kv = [['Format', src.kind], ['Rows', src.total.toLocaleString()], ['Columns', src.columns.length], ['File size', formatBytes(file.size)], ...src.info];
    view.replaceChildren(
      card(h('dl', { class: 'd2-kv' }, kv.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))])),
        h('div', { class: 'd2-row' }, h('strong', {}, 'Convert / export:'), ...['csv', 'json', 'ndjson', 'xlsx'].map((k) => button({ csv: 'CSV', json: 'JSON', ndjson: 'NDJSON', xlsx: 'Excel' }[k], () => exportAs(k), { variant: k === (preset || 'csv') ? 'primary' : 'secondary', iconName: 'Download' })))),
      card(h('h3', {}, 'Schema'), h('div', { class: 'd2-grid-wrap', style: { maxHeight: '260px' } }, h('table', { class: 'dv-table' }, h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Column'), h('th', {}, 'Type'))),
        h('tbody', {}, src.columns.map((c, i) => h('tr', {}, h('td', { class: 'd2-rownum' }, String(i + 1)), h('td', { class: 'dv-mono' }, c.name), h('td', { class: 'dv-mono' }, c.type))))))),
      card(h('div', { class: 'd2-row' }, h('h3', { class: 'd2-grow' }, 'Rows'),
        button('Previous', () => { if (pageNo > 0) { pageNo--; render(); } }, { variant: 'ghost', iconName: 'ChevronLeft', disabled: pageNo === 0 }),
        h('span', { class: 'dv-muted' }, `${src.total ? (pageNo * PAGE + 1).toLocaleString() : 0}-${Math.min(src.total, (pageNo + 1) * PAGE).toLocaleString()} of ${src.total.toLocaleString()}`),
        button('Next', () => { if (pageNo < pages - 1) { pageNo++; render(); } }, { variant: 'ghost', iconName: 'ChevronRight', disabled: pageNo >= pages - 1 }),
        field('Page', select(Array.from({ length: Math.min(pages, 5000) }, (_, i) => [String(i), String(i + 1)]), String(pageNo), (v) => { pageNo = Number(v); render(); }))),
      grid(src.columns.map((c) => c.name), rows.map((r) => r.map(plain)), { max: PAGE, numbered: false })));
  }
  async function exportAs(kind) {
    if (!src) return;
    err.clear();
    if (kind === 'xlsx' && src.total > 1048575) { err.show(`Excel sheets hold at most 1,048,576 rows; this file has ${src.total.toLocaleString()}. Export CSV instead.`); return; }
    const base = file.name.replace(/\.[^.]+$/, '');
    const names = src.columns.map((c) => c.name);
    status.textContent = 'Exporting...'; await tick();
    try {
      const parts = []; let done = 0; let first = true;
      if (kind === 'csv') parts.push(`﻿${names.map(csvEscape).join(',')}\r\n`);
      if (kind === 'json') parts.push('[\n');
      const xrows = kind === 'xlsx' ? [names] : null;
      await src.all((rows) => {
        if (kind === 'csv') parts.push(rows.map((r) => r.map((v) => csvEscape(plain(v))).join(',')).join('\r\n') + (rows.length ? '\r\n' : ''));
        else if (kind === 'json' || kind === 'ndjson') {
          const lines = rows.map((r) => JSON.stringify(Object.fromEntries(names.map((n, i) => [n, plain(r[i])]))));
          if (kind === 'json') { if (lines.length) parts.push((first ? '' : ',\n') + lines.join(',\n')); } else parts.push(lines.map((l) => `${l}\n`).join(''));
          if (lines.length) first = false;
        } else rows.forEach((r) => xrows.push(r.map((v) => { const p = plain(v); return p !== null && typeof p === 'object' ? JSON.stringify(p) : p; })));
        done += rows.length; status.textContent = `Exporting... ${done.toLocaleString()} / ${src.total.toLocaleString()} rows`;
      });
      let blob;
      if (kind === 'json') { parts.push('\n]\n'); blob = new Blob(parts, { type: 'application/json' }); } else if (kind === 'xlsx') {
        const XLSX = await import('xlsx'); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(xrows), 'Data');
        blob = new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      } else blob = new Blob(parts, { type: kind === 'csv' ? 'text/csv' : 'application/x-ndjson' });
      status.textContent = '';
      outSlot.replaceChildren(results([{ name: `${base}.${kind}`, blob, note: `${done.toLocaleString()} rows` }], { onReset: () => outSlot.replaceChildren() }));
      outSlot.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) { status.textContent = ''; err.show(`Export failed: ${e.message}`); }
  }
  root.append(h('div', { class: 'd2-stack' },
    dropzone({ accept: '.parquet,.pq,.avro,.arrow,.arrows,.feather,.ipc,.ndjson,.jsonl,.ldjson,.json', label: 'Open a Parquet, Avro, Arrow/Feather or NDJSON file', hint: 'Parquet files are read in pieces, so large files open quickly.', onFiles: (fs) => fs[0] && load(fs[0]) }),
    status, err.el, view, outSlot));
  void kids; void download;
}
