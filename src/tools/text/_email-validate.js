// Email list parsing, syntax validation (practical RFC 5321/5322 subset), typo, role and disposable checks.
// Pure functions, no network: whether a mailbox exists cannot be known without asking the mail server.
import { PROVIDERS, TLD_TYPOS, ROLE_ACCOUNTS, DISPOSABLE } from './_email-data.js';

const ROLE = new Set(ROLE_ACCOUNTS);
const DISP = new Set(DISPOSABLE);
const PROV = new Set(PROVIDERS);
// Distance matching only against providers with a distinctive name: short ones (aol, att, cox, msn, qq...) collide with real domains.
const PROV_FUZZY = PROVIDERS.filter((d) => d.split('.')[0].length >= 5);

/* ------------------------------ parsing ------------------------------ */
/** Split messy text into entries. Returns { entries: [{ raw, input, name }], skipped: [text] }. */
export function parseList(text) {
  const toks = []; let cur = ''; let q = false; let ang = false;
  for (const ch of String(text || '')) {
    if (ch === '"') q = !q;
    else if (ch === '<' && !q) ang = true;
    else if (ch === '>' && !q) ang = false;
    if (ch === '\n' || ch === '\r') { q = false; ang = false; }
    if (!q && !ang && /[,;\n\r\t|]/.test(ch)) { toks.push(cur); cur = ''; } else cur += ch;
  }
  toks.push(cur);
  const entries = []; const skipped = []; let carry = '';
  for (let k = 0; k < toks.length; k++) {
    let t = toks[k].trim();
    if (!t) continue;
    if (!t.includes('@')) {
      // "Smith, John <john@x.com>": an unquoted display name containing a comma was split off its address.
      if (/^[\p{L}\p{M}.' -]+$/u.test(t) && /^\s*[^@<,;]*<[^<>]*@[^<>]*>/.test(toks[k + 1] || '')) { carry = `${t}, `; continue; }
      const bare = t.replace(/^["'(<[]+|[)"'>\].,:;!?]+$/g, '');
      // Looks like an address with the @ missing (no spaces, has a dot, not just a word or number)
      if (/^[^\s]+\.[^\s.]{2,}$/.test(bare) && !/^[\d.,]+$/.test(bare) && !/^https?:|^www\./i.test(bare)) entries.push({ raw: t, input: bare, name: '' });
      else skipped.push(t);
      continue;
    }
    const angle = t.match(/^(.*?)<([^<>]*@[^<>]*)>\s*(.*)$/);
    if (angle) {
      const name = carry + angle[1].trim().replace(/^"(.*)"$/, '$1').replace(/\\(.)/g, '$1').trim();
      entries.push({ raw: carry + t, input: angle[2].trim().replace(/^mailto:/i, ''), name: name.trim().replace(/,$/, '') });
      carry = '';
      continue;
    }
    // Remove (comments) outside quotes, a mailto: prefix and labels like "Email:".
    let s = t.replace(/^mailto:/i, '');
    if (!/^"/.test(s)) s = s.replace(/\([^()]*\)/g, ' ').trim();
    const pieces = /^"[^"]*"@\S+$/.test(s) ? [s] : s.split(/\s+/).filter((p) => p.includes('@'));
    if (!pieces.length) { skipped.push(t); continue; }
    for (let p of pieces) {
      p = p.replace(/^mailto:/i, '');
      if (!/^"/.test(p) || !/^"[^"]*"@/.test(p)) p = p.replace(/^["'(<[]+/, '');
      if (!/@\[[^\]]*\]$/.test(p)) p = p.replace(/[)"'>\],:;!?]+$/, '').replace(/\.+$/, '');
      entries.push({ raw: t, input: p, name: '' });
    }
  }
  return { entries, skipped };
}

/* ------------------------------ validation ------------------------------ */
const ATEXT = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]$/;
const utf8len = (s) => new TextEncoder().encode(s).length;

/** Convert a (possibly international) domain to ASCII (punycode). Returns null if the browser rejects it. */
export function toAscii(domain) {
  if (/^[\x00-\x7f]*$/.test(domain)) return domain.toLowerCase();
  try { return new URL(`http://${domain}/`).hostname; } catch { return null; }
}

/** Validate one address. Returns { ok, reason, local, domain, ascii, quoted, unicode }. */
export function validate(addr) {
  const a = String(addr || '').trim();
  const bad = (reason) => ({ ok: false, reason });
  if (!a) return bad('Empty');
  if (!a.includes('@')) return bad('Missing the @ sign');
  let local; let domain; let quoted = false;
  const qm = a.match(/^"((?:[^"\\]|\\.)*)"@(.*)$/s);
  if (qm) {
    quoted = true; local = `"${qm[1]}"`; domain = qm[2];
    if (/[^\x20-\x7e]/.test(qm[1].replace(/\\./g, ''))) return bad('The quoted part contains characters that are not allowed');
  } else {
    const i = a.indexOf('@');
    if (a.indexOf('@', i + 1) !== -1) return bad('More than one @ sign');
    local = a.slice(0, i); domain = a.slice(i + 1);
    if (!local) return bad('Nothing before the @');
    for (const ch of local) {
      if (ch.charCodeAt(0) < 128 && !ATEXT.test(ch)) return bad(ch === ' ' ? 'Contains a space' : `Character "${ch}" is not allowed before the @`);
    }
    if (local.startsWith('.') || local.endsWith('.')) return bad('The part before the @ starts or ends with a dot');
    if (local.includes('..')) return bad('Two dots in a row before the @');
  }
  if (utf8len(local) > 64) return bad('The part before the @ is longer than 64 characters');
  if (!domain) return bad('Nothing after the @');
  if (/^\[.*\]$/.test(domain)) return bad('Uses an IP address instead of a domain name (rarely accepted by mail services)');
  if (/\s/.test(domain)) return bad('Contains a space');
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) return bad('The domain has an empty part (a dot at the start or end, or two dots in a row)');
  const labels = domain.split('.');
  if (labels.length < 2) return bad('The domain has no dot (expected something like example.com)');
  for (const l of labels) {
    const m = l.match(/[^\p{L}\p{N}\p{M}-]/u);
    if (m) return bad(`Character "${m[0]}" is not allowed in the domain`);
    if (l.startsWith('-') || l.endsWith('-')) return bad('A domain part starts or ends with a hyphen');
  }
  const ascii = toAscii(domain);
  if (!ascii) return bad('The domain is not a valid international domain name');
  if (ascii.length > 253) return bad('The domain is longer than 253 characters');
  const al = ascii.split('.');
  if (al.some((l) => l.length > 63)) return bad('A domain part is longer than 63 characters');
  const tld = al[al.length - 1];
  if (!/^[a-z]{2,63}$/.test(tld) && !/^xn--[a-z0-9-]{2,59}$/.test(tld)) return bad(`".${labels[labels.length - 1]}" is not a valid ending for a domain`);
  if (utf8len(local) + 1 + ascii.length > 254) return bad('The address is longer than 254 characters');
  return { ok: true, reason: '', local, domain: domain.toLowerCase(), ascii, quoted, unicode: /[^\x00-\x7f]/.test(local + domain) };
}

/* ------------------------------ typo / role / disposable ------------------------------ */
/** Optimal string alignment distance (Levenshtein + adjacent transpositions). */
export function distance(a, b) {
  const m = a.length; const n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...new Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    const c = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[m][n];
}
const typoCache = new Map();
/** Suggested domain for a likely typo, or ''. */
export function domainTypo(ascii) {
  if (typoCache.has(ascii)) return typoCache.get(ascii);
  let out = '';
  if (!PROV.has(ascii) && !DISP.has(ascii)) {
    const parts = ascii.split('.');
    const tld = parts[parts.length - 1];
    let fixed = ascii;
    if (TLD_TYPOS[tld]) { fixed = [...parts.slice(0, -1), TLD_TYPOS[tld]].join('.'); out = fixed; }
    if (!PROV.has(fixed)) {
      let best = ''; let bd = 9;
      for (const p of PROV_FUZZY) { const dd = distance(fixed, p); if (dd < bd) { bd = dd; best = p; } }
      const sameTld = (x, y) => x.split('.').pop() === y.split('.').pop();
      if (bd === 1 || (bd === 2 && fixed.length >= 9 && sameTld(fixed, best))) out = best;
    }
  }
  typoCache.set(ascii, out);
  return out;
}
export const isRole = (local) => ROLE.has(local.toLowerCase().replace(/^"|"$/g, '').split('+')[0].replace(/[._-]/g, ''));
export function isDisposable(ascii) {
  if (DISP.has(ascii)) return true;
  const p = ascii.split('.');
  for (let i = 1; i < p.length - 1; i++) if (DISP.has(p.slice(i).join('.'))) return true;
  return false;
}

/* ------------------------------ whole list ------------------------------ */
export const STATUSES = ['valid', 'invalid', 'typo', 'role', 'disposable', 'duplicate'];
export const STATUS_LABEL = { valid: 'Valid', invalid: 'Invalid', typo: 'Possible typo', role: 'Role account', disposable: 'Disposable', duplicate: 'Duplicate' };

/**
 * Classify parsed entries. opts: { lowerLocal, gmail }
 * Each result: { n, raw, input, name, email, status, reason, suggestion, role, disposable, dupOf, key }
 */
export function classify(entries, { lowerLocal = false, gmail = false } = {}) {
  const seen = new Map(); const out = [];
  entries.forEach((e, idx) => {
    const r = { n: idx + 1, raw: e.raw, input: e.input, name: e.name || '', email: '', status: 'valid', reason: '', suggestion: '', role: false, disposable: false, dupOf: 0, key: '' };
    const v = validate(e.input);
    if (!v.ok) { r.status = 'invalid'; r.reason = v.reason; r.email = e.input; out.push(r); return; }
    const local = lowerLocal && !v.quoted ? v.local.toLowerCase() : v.local;
    r.email = `${local}@${v.domain}`;
    let kl = v.local.toLowerCase(); let kd = v.ascii;
    if (gmail && (kd === 'gmail.com' || kd === 'googlemail.com') && !v.quoted) { kl = kl.split('+')[0].replace(/\./g, ''); kd = 'gmail.com'; }
    r.key = `${kl}@${kd}`;
    r.role = isRole(v.local);
    r.disposable = isDisposable(v.ascii);
    const typo = domainTypo(v.ascii);
    if (seen.has(r.key)) { r.status = 'duplicate'; r.dupOf = seen.get(r.key); r.reason = `Same as line ${r.dupOf}${r.email !== out[r.dupOf - 1].email ? ` (${out[r.dupOf - 1].email})` : ''}`; out.push(r); return; }
    seen.set(r.key, r.n);
    if (typo) { r.status = 'typo'; r.suggestion = `${local}@${typo}`; r.reason = `"${v.domain}" looks like a misspelling of ${typo}`; }
    else if (r.disposable) { r.status = 'disposable'; r.reason = 'Throwaway inbox service; usually abandoned soon after sign-up'; }
    else if (r.role) { r.status = 'role'; r.reason = 'Goes to a team or a system, not one person'; }
    else if (v.unicode) r.reason = 'International address: some older mail systems cannot deliver to it';
    else if (v.quoted) r.reason = 'Quoted local part: valid, but many sites reject it';
    out.push(r);
  });
  return out;
}

export function counts(results) {
  const c = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const r of results) c[r.status]++;
  return c;
}
