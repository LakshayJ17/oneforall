// IPv4 / IPv6 subnet maths with BigInt. Pure functions (unit-tested in Node against Python's ipaddress).

export function parseV4(s) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s.trim());
  if (!m) return null;
  let n = 0n;
  for (let i = 1; i <= 4; i++) {
    if (m[i].length > 1 && m[i][0] === '0') return null; // no octal-looking octets
    const o = Number(m[i]);
    if (o > 255) return null;
    n = (n << 8n) | BigInt(o);
  }
  return n;
}

export function parseV6(input) {
  let s = input.trim();
  const zone = s.indexOf('%');
  if (zone >= 0) s = s.slice(0, zone);
  if (!/^[0-9a-fA-F:.]+$/.test(s) || !s.includes(':')) return null;
  // Embedded IPv4 tail
  const lastColon = s.lastIndexOf(':');
  const tail = s.slice(lastColon + 1);
  if (tail.includes('.')) {
    const v4 = parseV4(tail);
    if (v4 == null) return null;
    s = `${s.slice(0, lastColon + 1)}${((v4 >> 16n) & 0xffffn).toString(16)}:${(v4 & 0xffffn).toString(16)}`;
  }
  const dbl = s.split('::');
  if (dbl.length > 2) return null;
  const toGroups = (p) => (p === '' ? [] : p.split(':'));
  let groups;
  if (dbl.length === 2) {
    const a = toGroups(dbl[0]);
    const b = toGroups(dbl[1]);
    if (a.length + b.length > 7) return null;
    groups = [...a, ...Array(8 - a.length - b.length).fill('0'), ...b];
  } else groups = toGroups(s);
  if (groups.length !== 8) return null;
  let n = 0n;
  for (const g of groups) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
    n = (n << 16n) | BigInt(parseInt(g, 16));
  }
  return n;
}

export function fmtV4(n) {
  return [24n, 16n, 8n, 0n].map((sh) => String((n >> sh) & 255n)).join('.');
}

/** RFC 5952 compressed form. */
export function fmtV6(n) {
  const g = [];
  for (let i = 7; i >= 0; i--) g.push(Number((n >> BigInt(i * 16)) & 0xffffn));
  let best = -1; let bestLen = 0;
  for (let i = 0; i < 8;) {
    if (g[i] !== 0) { i++; continue; }
    let j = i;
    while (j < 8 && g[j] === 0) j++;
    if (j - i > bestLen && j - i >= 2) { best = i; bestLen = j - i; }
    i = j;
  }
  const hex = g.map((x) => x.toString(16));
  if (best < 0) return hex.join(':');
  return `${hex.slice(0, best).join(':')}::${hex.slice(best + bestLen).join(':')}`;
}

export function fmtV6Full(n) {
  const g = [];
  for (let i = 7; i >= 0; i--) g.push(((n >> BigInt(i * 16)) & 0xffffn).toString(16).padStart(4, '0'));
  return g.join(':');
}

export const bitsOf = (v) => (v === 4 ? 32 : 128);
export const fmt = (v, n) => (v === 4 ? fmtV4(n) : fmtV6(n));
const allOnes = (bits) => (1n << BigInt(bits)) - 1n;
export const maskOf = (v, prefix) => { const b = bitsOf(v); return prefix === 0 ? 0n : (allOnes(b) >> BigInt(b - prefix)) << BigInt(b - prefix); };

/** Parse "addr", "addr/prefix" or "addr netmask" (IPv4). Returns {v, addr, prefix} or throws. */
export function parseCidr(text) {
  const s = text.trim();
  if (!s) throw new Error('Enter an IP address or CIDR block.');
  let addrPart = s; let prefixPart = null;
  const sp = s.split(/\s+/);
  if (sp.length === 2 && !s.includes('/')) { [addrPart, prefixPart] = sp; } else if (s.includes('/')) { const i = s.indexOf('/'); addrPart = s.slice(0, i).trim(); prefixPart = s.slice(i + 1).trim(); }
  let v = 4; let addr = parseV4(addrPart);
  if (addr == null) { addr = parseV6(addrPart); v = 6; }
  if (addr == null) throw new Error(`"${addrPart}" is not a valid IPv4 or IPv6 address.`);
  const bits = bitsOf(v);
  let prefix = bits;
  if (prefixPart != null && prefixPart !== '') {
    if (/^\d+$/.test(prefixPart)) prefix = Number(prefixPart);
    else if (v === 4 && parseV4(prefixPart) != null) {
      const m = parseV4(prefixPart);
      // netmask or wildcard mask
      const fromMask = (mm) => { const inv = (~mm) & allOnes(32); if ((inv & (inv + 1n)) !== 0n) return null; return 32 - inv.toString(2).replace(/^0$/, '').length; };
      let p = fromMask(m);
      if (p == null) p = fromMask((~m) & allOnes(32)); // wildcard like 0.0.0.255
      if (p == null) throw new Error(`"${prefixPart}" is not a valid subnet mask.`);
      prefix = p;
    } else throw new Error(`"${prefixPart}" is not a valid prefix length.`);
    if (prefix < 0 || prefix > bits) throw new Error(`Prefix length must be between 0 and ${bits}.`);
  }
  return { v, addr, prefix };
}

export function v4Class(addr) {
  const o = Number(addr >> 24n);
  if (o < 128) return 'A'; if (o < 192) return 'B'; if (o < 224) return 'C'; if (o < 240) return 'D (multicast)'; return 'E (reserved)';
}

const V4_SPECIAL = [
  ['0.0.0.0/8', 'This network'], ['10.0.0.0/8', 'Private (RFC 1918)'], ['100.64.0.0/10', 'Shared address space / CGNAT (RFC 6598)'],
  ['127.0.0.0/8', 'Loopback'], ['169.254.0.0/16', 'Link-local'], ['172.16.0.0/12', 'Private (RFC 1918)'], ['192.0.0.0/24', 'IETF protocol assignments'],
  ['192.0.2.0/24', 'Documentation (TEST-NET-1)'], ['192.88.99.0/24', '6to4 relay anycast (deprecated)'], ['192.168.0.0/16', 'Private (RFC 1918)'],
  ['198.18.0.0/15', 'Benchmarking'], ['198.51.100.0/24', 'Documentation (TEST-NET-2)'], ['203.0.113.0/24', 'Documentation (TEST-NET-3)'],
  ['224.0.0.0/4', 'Multicast'], ['255.255.255.255/32', 'Limited broadcast'], ['240.0.0.0/4', 'Reserved'],
];
const V6_SPECIAL = [
  ['::/128', 'Unspecified'], ['::1/128', 'Loopback'], ['::ffff:0:0/96', 'IPv4-mapped'], ['64:ff9b::/96', 'NAT64'], ['100::/64', 'Discard-only'],
  ['2001:db8::/32', 'Documentation'], ['2001::/32', 'Teredo'], ['2002::/16', '6to4'], ['fc00::/7', 'Unique local (private)'],
  ['fe80::/10', 'Link-local'], ['ff00::/8', 'Multicast'], ['2000::/3', 'Global unicast'],
];
export function addressType(v, addr) {
  for (const [c, name] of (v === 4 ? V4_SPECIAL : V6_SPECIAL)) {
    const p = parseCidr(c);
    if ((addr & maskOf(v, p.prefix)) === p.addr) return name;
  }
  return v === 4 ? 'Public' : 'Reserved / unassigned';
}

/** Everything about one block. */
export function describe({ v, addr, prefix }) {
  const bits = bitsOf(v);
  const mask = maskOf(v, prefix);
  const network = addr & mask;
  const size = 1n << BigInt(bits - prefix);
  const last = network + size - 1n;
  const out = { v, bits, prefix, addr, mask, network, last, size, cidr: `${fmt(v, network)}/${prefix}`, type: addressType(v, addr) };
  if (v === 4) {
    out.wildcard = (~mask) & allOnes(32);
    out.broadcast = last;
    if (prefix >= 31) { out.firstHost = network; out.lastHost = last; out.hosts = size; } else { out.firstHost = network + 1n; out.lastHost = last - 1n; out.hosts = size - 2n; }
    out.cls = v4Class(addr);
    out.binary = addr.toString(2).padStart(32, '0').replace(/(.{8})(?=.)/g, '$1.');
    out.maskBinary = mask.toString(2).padStart(32, '0').replace(/(.{8})(?=.)/g, '$1.');
    out.hex = `0x${addr.toString(16).padStart(8, '0').toUpperCase()}`;
    out.decimal = addr.toString();
    out.ptr = `${fmtV4(addr).split('.').reverse().join('.')}.in-addr.arpa`;
    out.mapped = `::ffff:${fmtV4(addr)}`;
  } else {
    out.firstHost = network; out.lastHost = last; out.hosts = size;
    out.full = fmtV6Full(addr);
    out.ptr = `${fmtV6Full(addr).replace(/:/g, '').split('').reverse().join('.')}.ip6.arpa`;
    out.decimal = addr.toString();
  }
  return out;
}

/** Split a block into subnets of newPrefix. Returns {count, list (first `limit`)}. */
export function split({ v, addr, prefix }, newPrefix, limit = 1024) {
  const bits = bitsOf(v);
  if (newPrefix < prefix || newPrefix > bits) throw new Error(`New prefix must be between /${prefix} and /${bits}.`);
  const network = addr & maskOf(v, prefix);
  const count = 1n << BigInt(newPrefix - prefix);
  const step = 1n << BigInt(bits - newPrefix);
  const list = [];
  for (let i = 0n; i < count && i < BigInt(limit); i++) list.push({ v, addr: network + i * step, prefix: newPrefix });
  return { count, list };
}

/** Minimal list of CIDR blocks covering [first, last]. */
export function rangeToCidrs(v, first, last, limit = 4096) {
  if (last < first) throw new Error('The end of the range is before its start.');
  const bits = bitsOf(v);
  const out = [];
  let cur = first;
  while (cur <= last) {
    let size = bits; // host bits we can use
    // largest block aligned at cur
    let tz = 0;
    if (cur === 0n) tz = bits; else { let x = cur; while ((x & 1n) === 0n) { x >>= 1n; tz++; } }
    let hostBits = tz;
    while (hostBits > 0 && cur + (1n << BigInt(hostBits)) - 1n > last) hostBits--;
    size = bits - hostBits;
    out.push({ v, addr: cur, prefix: size });
    cur += 1n << BigInt(hostBits);
    if (out.length > limit) throw new Error('Too many blocks.');
  }
  return out;
}

/** Collapse a list of blocks into the fewest blocks covering exactly the same addresses (like ipaddress.collapse_addresses). */
export function aggregate(blocks) {
  const res = [];
  for (const v of [4, 6]) {
    const ranges = blocks.filter((b) => b.v === v).map((b) => { const n = b.addr & maskOf(v, b.prefix); return [n, n + (1n << BigInt(bitsOf(v) - b.prefix)) - 1n]; })
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const merged = [];
    for (const r of ranges) {
      const l = merged[merged.length - 1];
      if (l && r[0] <= l[1] + 1n) { if (r[1] > l[1]) l[1] = r[1]; } else merged.push([...r]);
    }
    for (const [a, b] of merged) res.push(...rangeToCidrs(v, a, b, 100000));
  }
  return res;
}

/** Smallest single block containing all the given blocks (same family). */
export function supernet(blocks) {
  if (!blocks.length) throw new Error('Nothing to summarise.');
  const v = blocks[0].v;
  if (blocks.some((b) => b.v !== v)) throw new Error('Mixing IPv4 and IPv6 is not possible in one supernet.');
  const bits = bitsOf(v);
  let lo = null; let hi = null;
  for (const b of blocks) {
    const n = b.addr & maskOf(v, b.prefix); const l = n + (1n << BigInt(bits - b.prefix)) - 1n;
    if (lo == null || n < lo) lo = n; if (hi == null || l > hi) hi = l;
  }
  let prefix = bits;
  while (prefix > 0 && (lo & maskOf(v, prefix)) !== (hi & maskOf(v, prefix))) prefix--;
  return { v, addr: lo & maskOf(v, prefix), prefix };
}

export function contains(block, other) {
  if (block.v !== other.v) return false;
  const m = maskOf(block.v, block.prefix);
  return other.prefix >= block.prefix && (other.addr & m) === (block.addr & m);
}

export function parseAddr(text) {
  const s = text.trim();
  const a4 = parseV4(s); if (a4 != null) return { v: 4, addr: a4 };
  const a6 = parseV6(s); if (a6 != null) return { v: 6, addr: a6 };
  throw new Error(`"${s}" is not a valid IP address.`);
}

export function fmtCount(n) {
  const s = n.toString();
  const grouped = s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (s.length <= 15) return grouped;
  return `${grouped} (≈ ${s[0]}.${s.slice(1, 3)} × 10^${s.length - 1})`;
}
