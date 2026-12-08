// URL helpers: punycode (RFC 3492) decoding for IDN display, multi-level decoding, comparison. Pure, Node-testable.

/** Decode one punycode label body (the part after "xn--"). */
export function punyDecode(input) {
  const base = 36; const tMin = 1; const tMax = 26; const skew = 38; const damp = 700;
  let n = 128; let i = 0; let bias = 72;
  const out = [];
  const d = input.lastIndexOf('-');
  if (d > 0) for (const ch of input.slice(0, d)) { if (ch.charCodeAt(0) >= 128) throw new Error('bad input'); out.push(ch.codePointAt(0)); }
  let idx = d > 0 ? d + 1 : 0;
  const digit = (c) => (c >= 48 && c <= 57 ? c - 22 : c >= 65 && c <= 90 ? c - 65 : c >= 97 && c <= 122 ? c - 97 : base);
  const adapt = (delta, num, first) => { let k = 0; delta = first ? Math.floor(delta / damp) : delta >> 1; delta += Math.floor(delta / num); for (; delta > ((base - tMin) * tMax) >> 1; k += base) delta = Math.floor(delta / (base - tMin)); return k + Math.floor(((base - tMin + 1) * delta) / (delta + skew)); };
  while (idx < input.length) {
    const oldi = i; let w = 1;
    for (let k = base; ; k += base) {
      if (idx >= input.length) throw new Error('bad input');
      const dg = digit(input.charCodeAt(idx++));
      if (dg >= base) throw new Error('bad input');
      i += dg * w;
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (dg < t) break;
      w *= base - t;
    }
    bias = adapt(i - oldi, out.length + 1, oldi === 0);
    n += Math.floor(i / (out.length + 1)); i %= out.length + 1;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

/** "xn--mnchen-3ya.de" → "münchen.de". Labels that fail to decode are left unchanged. */
export function toUnicodeHost(host) {
  return String(host).split('.').map((l) => { if (!/^xn--/i.test(l)) return l; try { return punyDecode(l.slice(4)); } catch { return l; } }).join('.');
}

/** Decode percent-encoding repeatedly; returns every level until it stops changing (max 5). */
export function decodeLevels(s) {
  const out = []; let cur = String(s);
  for (let i = 0; i < 5; i++) {
    let next;
    try { next = decodeURIComponent(cur.replace(/\+/g, i === 0 ? '+' : '+')); } catch { break; }
    if (next === cur) break;
    out.push(next); cur = next;
  }
  return out;
}

/** What a query value looks like once decoded: 'url' | 'json' | 'base64' | 'jwt' | ''. */
export function sniff(v) {
  const s = String(v).trim();
  if (/^https?:\/\/[^\s]+$/i.test(s)) return 'url';
  if (/^[\[{]/.test(s)) { try { JSON.parse(s); return 'json'; } catch { /* no */ } }
  if (/^eyJ[\w-]+\.[\w-]+\.[\w-]*$/.test(s)) return 'jwt';
  if (s.length >= 16 && s.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(s)) {
    try { const d = atob(s); if (/^[\x09\x0a\x0d\x20-\x7e]+$/.test(d)) return 'base64'; } catch { /* no */ }
  }
  return '';
}

export const DEFAULT_PORTS = { 'http:': '80', 'https:': '443', 'ftp:': '21', 'ws:': '80', 'wss:': '443' };

/** Parse with a helpful fallback: bare "example.com/x" gets https://. */
export function parseLoose(raw) {
  const s = String(raw).trim();
  if (!s) return null;
  try { if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return new URL(s); } catch { return null; }
  try { return new URL(`https://${s}`); } catch { return null; }
}

/** Structured parts of a URL. */
export function parts(u) {
  const segs = u.pathname.split('/').slice(1);
  return {
    href: u.href, origin: u.origin, protocol: u.protocol, username: u.username, password: u.password,
    hostname: u.hostname, unicodeHost: toUnicodeHost(u.hostname), port: u.port, effectivePort: u.port || DEFAULT_PORTS[u.protocol] || '',
    pathname: u.pathname, segments: segs.map((s) => { try { return decodeURIComponent(s); } catch { return s; } }),
    search: u.search, hash: u.hash,
    params: [...u.searchParams.entries()].map(([k, v]) => ({ k, v })),
  };
}

/** Compare two URLs part by part. Returns { same, rows:[{part,a,b,same}], params:[{k,a,b,status}] }. */
export function compareUrls(a, b) {
  const pa = parts(a); const pb = parts(b);
  const rows = ['protocol', 'hostname', 'effectivePort', 'pathname', 'hash', 'username', 'password'].map((k) => ({ part: k === 'effectivePort' ? 'port' : k, a: pa[k], b: pb[k], same: pa[k] === pb[k] }));
  const group = (ps) => { const m = new Map(); for (const { k, v } of ps) m.set(k, [...(m.get(k) || []), v]); return m; };
  const ga = group(pa.params); const gb = group(pb.params);
  const params = [...new Set([...ga.keys(), ...gb.keys()])].map((k) => {
    const x = ga.get(k); const y = gb.get(k);
    const status = !x ? 'added' : !y ? 'removed' : JSON.stringify(x) === JSON.stringify(y) ? 'same' : 'changed';
    return { k, a: x ? x.join(', ') : '', b: y ? y.join(', ') : '', status };
  });
  const orderSame = JSON.stringify(pa.params) === JSON.stringify(pb.params);
  const same = rows.every((r) => r.same) && params.every((p) => p.status === 'same');
  return { same, identical: a.href === b.href, orderOnly: same && !orderSame, rows, params };
}
