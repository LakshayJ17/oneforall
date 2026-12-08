import { h, select, field, checkbox, numberInput, button } from '../../ui.js';
import { head, copyButton, downloadButton, randInt, kids } from './_dev-common.js';

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const fmt = (b) => { const x = hex(b); return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`; };

export function uuidv4() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  return fmt(b);
}

// UUIDv7 (RFC 9562): 48-bit Unix ms timestamp, then version, 12-bit counter (monotonic within a ms), variant, random.
let v7last = -1;
let v7seq = 0;
export function uuidv7(now = Date.now()) {
  const b = crypto.getRandomValues(new Uint8Array(16));
  let ms = now;
  if (ms <= v7last) {
    v7seq++;
    if (v7seq > 0xfff) { v7last++; v7seq = 0; }
    ms = v7last;
  } else {
    v7last = ms;
    v7seq = (b[6] & 0x07) << 8; // random start in 0x000–0x700, leaving room to count up within the same ms
  }
  b[0] = (ms / 2 ** 40) & 0xff; b[1] = (ms / 2 ** 32) & 0xff; b[2] = (ms >>> 24) & 0xff;
  b[3] = (ms >>> 16) & 0xff; b[4] = (ms >>> 8) & 0xff; b[5] = ms & 0xff;
  b[6] = 0x70 | ((v7seq >>> 8) & 0x0f);
  b[7] = v7seq & 0xff;
  b[8] = (b[8] & 0x3f) | 0x80;
  return fmt(b);
}

// UUIDv1-style with a random node (no MAC address is exposed) and random clock sequence.
export function uuidv1() {
  const t = BigInt(Date.now()) * 10000n + 0x01b21dd213814000n + BigInt(randInt(10000));
  const tl = Number(t & 0xffffffffn);
  const tm = Number((t >> 32n) & 0xffffn);
  const th = Number((t >> 48n) & 0x0fffn) | 0x1000;
  const r = crypto.getRandomValues(new Uint8Array(8));
  r[0] = (r[0] & 0x3f) | 0x80;
  r[2] |= 0x01; // multicast bit marks a random node id
  const x = tl.toString(16).padStart(8, '0') + tm.toString(16).padStart(4, '0') + th.toString(16).padStart(4, '0') + hex(r);
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
let ulidLast = -1;
let ulidRand = null;
export function ulid(now = Date.now()) {
  let r;
  if (now === ulidLast && ulidRand) {
    // Monotonic: increment the 80-bit random part.
    r = ulidRand.slice();
    for (let i = r.length - 1; i >= 0; i--) { if (r[i] < 31) { r[i]++; break; } r[i] = 0; }
  } else {
    r = Array.from({ length: 16 }, () => randInt(32));
  }
  ulidLast = now; ulidRand = r;
  let t = now;
  let ts = '';
  for (let i = 0; i < 10; i++) { ts = CROCKFORD[t % 32] + ts; t = Math.floor(t / 32); }
  return ts + r.map((i) => CROCKFORD[i]).join('');
}

const NANO = 'useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict';
export function nanoid(size = 21, alphabet = NANO) {
  let s = '';
  for (let i = 0; i < size; i++) s += alphabet[randInt(alphabet.length)];
  return s;
}

export async function mount(root) {
  const st = { type: 'v4', count: 10, upper: false, hyphens: true, braces: false, nanoSize: 21 };
  const out = h('textarea', { class: 'textarea dv-ta', readonly: true, 'aria-label': 'Generated IDs', style: { fontSize: '14px' } });
  const extra = h('div', {});
  const info = h('div', { class: 'dv-muted' });
  const INFO = {
    v4: 'UUID v4: 122 random bits. The standard choice for unique IDs.',
    v7: 'UUID v7: starts with a millisecond timestamp, so IDs sort by creation time. Great for database keys.',
    v1: 'UUID v1: time-based. This generator uses a random node ID instead of your MAC address.',
    nil: 'Nil UUID: all zeros.',
    ulid: 'ULID: 26-character, time-sortable, Crockford base32.',
    nanoid: 'NanoID: compact URL-safe random ID (default 21 characters ≈ 126 bits).',
  };

  function gen() {
    const n = Math.min(10000, Math.max(1, st.count | 0));
    const list = [];
    for (let i = 0; i < n; i++) {
      let id;
      if (st.type === 'v4') id = uuidv4();
      else if (st.type === 'v7') id = uuidv7();
      else if (st.type === 'v1') id = uuidv1();
      else if (st.type === 'nil') id = '00000000-0000-0000-0000-000000000000';
      else if (st.type === 'ulid') id = ulid();
      else id = nanoid(Math.min(256, Math.max(2, st.nanoSize | 0)));
      if (['v4', 'v7', 'v1', 'nil'].includes(st.type)) {
        if (!st.hyphens) id = id.replace(/-/g, '');
        if (st.upper) id = id.toUpperCase();
        if (st.braces) id = `{${id}}`;
      }
      list.push(id);
    }
    out.value = list.join('\n');
    info.textContent = INFO[st.type];
    renderExtra();
  }
  function renderExtra() {
    const isUuid = ['v4', 'v7', 'v1', 'nil'].includes(st.type);
    extra.replaceChildren(...kids(
      isUuid ? h('div', { class: 'dv-opts' },
        checkbox('Uppercase', st.upper, (v) => { st.upper = v; gen(); }),
        checkbox('Hyphens', st.hyphens, (v) => { st.hyphens = v; gen(); }),
        checkbox('{Braces}', st.braces, (v) => { st.braces = v; gen(); })) : null,
      st.type === 'nanoid' ? field('Length', numberInput(st.nanoSize, { min: 2, max: 256, onChange: (v) => { if (Number.isFinite(v)) { st.nanoSize = v; gen(); } }, style: { width: '120px' } })) : null));
  }

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'dv-card' },
      h('div', { class: 'dv-opts' },
        field('Type', select([['v4', 'UUID v4 (random)'], ['v7', 'UUID v7 (time-ordered)'], ['v1', 'UUID v1 (time-based)'], ['ulid', 'ULID'], ['nanoid', 'NanoID'], ['nil', 'Nil UUID']], st.type, (v) => { st.type = v; gen(); })),
        field('How many', numberInput(st.count, { min: 1, max: 10000, onChange: (v) => { if (Number.isFinite(v)) st.count = v; }, style: { width: '120px' } })),
        button('Generate', gen, { iconName: 'RefreshCw' })),
      extra, info),
    h('div', { class: 'dv-col' }, head('Result', copyButton(() => out.value), downloadButton(() => out.value, () => `${st.type}-ids.txt`)), out)));
  gen();
}
