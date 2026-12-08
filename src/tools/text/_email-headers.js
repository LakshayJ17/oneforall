// Email header analysis: unfolding, RFC 2047 decoding, Received chain, Authentication-Results / ARC / Received-SPF,
// DKIM-Signature fields and common phishing signs. Pure functions, no network (no DNS lookups).

/* ------------------------------ basic parsing ------------------------------ */
/** Split raw text into ordered headers [{ name, value }]. Folded lines are unfolded; the body (after the first blank line) is ignored. */
export function parseHeaders(text) {
  const lines = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
  const headers = []; let started = false; let skipped = 0;
  for (const line of lines) {
    if (line.trim() === '') { if (started) break; continue; }
    if (/^[ \t]/.test(line)) { if (headers.length) headers[headers.length - 1].value += ` ${line.trim()}`; continue; }
    const m = line.match(/^([!-9;-~]+):[ \t]?(.*)$/);
    if (m) { headers.push({ name: m[1], value: m[2].trim() }); started = true; }
    else if (/^From [^:]*\d{4}$/.test(line) && !started) continue; // mbox separator line
    else skipped++;
  }
  return { headers, skipped };
}
const lc = (s) => s.toLowerCase();
export const getAll = (headers, name) => headers.filter((x) => lc(x.name) === lc(name)).map((x) => x.value);
export const getFirst = (headers, name) => getAll(headers, name)[0] ?? '';

/** Decode RFC 2047 encoded words ("=?UTF-8?B?...?="). */
export function decodeWords(s) {
  return String(s || '').replace(/(=\?[^?\s]+\?[BbQq]\?[^?\s]*\?=)\s+(?==\?[^?\s]+\?[BbQq]\?[^?\s]*\?=)/g, '$1').replace(/=\?([^?\s]+)\?([BbQq])\?([^?\s]*)\?=/g, (all, cs, enc, data) => {
    try {
      let bytes;
      if (enc.toUpperCase() === 'B') bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      else {
        const t = data.replace(/_/g, ' '); const out = [];
        for (let i = 0; i < t.length; i++) { if (t[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(t.substr(i + 1, 2))) { out.push(parseInt(t.substr(i + 1, 2), 16)); i += 2; } else out.push(t.charCodeAt(i) & 0xff); }
        bytes = Uint8Array.from(out);
      }
      let dec; try { dec = new TextDecoder(cs.split('*')[0]); } catch { dec = new TextDecoder('utf-8'); }
      return dec.decode(bytes);
    } catch { return all; }
  });
}

/** "Name" <a@b.com> → { name, address, domain } */
export function parseAddress(v) {
  const s = decodeWords(String(v || '').trim());
  if (!s) return { name: '', address: '', domain: '' };
  const m = s.match(/^(.*?)\s*<([^<>]*)>\s*$/);
  let name = ''; let address = '';
  if (m) { name = m[1].trim().replace(/^"(.*)"$/, '$1').replace(/\\(.)/g, '$1'); address = m[2].trim(); }
  else { const a = s.match(/[^\s<>()"]+@[^\s<>()"]+/); address = a ? a[0] : s; name = a ? s.replace(a[0], '').replace(/[()"]/g, '').trim() : ''; }
  address = address.replace(/^mailto:/i, '');
  const at = address.lastIndexOf('@');
  return { name, address, domain: at > 0 ? address.slice(at + 1).toLowerCase().replace(/[>.]+$/, '') : '' };
}

const MULTI_SUFFIX = /^(co|com|org|net|ac|gov|edu|ne|or|gob|govt|ltd|plc|sch|nic)$/;
/** Organisational domain (rough public-suffix handling: example.co.uk → example.co.uk, mail.example.com → example.com). */
export function orgDomain(d) {
  const p = String(d || '').toLowerCase().replace(/\.$/, '').split('.').filter(Boolean);
  if (p.length <= 2) return p.join('.');
  const n = p.length >= 3 && p[p.length - 1].length === 2 && MULTI_SUFFIX.test(p[p.length - 2]) ? 3 : 2;
  return p.slice(-n).join('.');
}

/* ------------------------------ dates ------------------------------ */
const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const ZONES = { UT: 0, UTC: 0, GMT: 0, Z: 0, EST: -300, EDT: -240, CST: -360, CDT: -300, MST: -420, MDT: -360, PST: -480, PDT: -420, CET: 60, CEST: 120, BST: 60, IST: 330, JST: 540 };
/** RFC 5322 date (with comments, fractional seconds, named zones) → epoch ms, or NaN. */
export function parseDate(s) {
  const t = String(s || '').replace(/\([^()]*\)/g, ' ');
  const m = t.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{2,4})\s+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?\s*([+-]\d{4}|[A-Za-z]{1,5})?/);
  if (!m) { const d = Date.parse(t.trim()); return Number.isNaN(d) ? NaN : d; }
  const mon = MON[m[2].toLowerCase()]; if (mon == null) return NaN;
  let y = +m[3]; if (m[3].length === 2) y += y < 50 ? 2000 : 1900;
  const ms = m[7] ? Math.round(+`0.${m[7]}` * 1000) : 0;
  let off = 0; const z = m[8];
  if (z && /^[+-]\d{4}$/.test(z)) off = (z[0] === '-' ? -1 : 1) * (+z.slice(1, 3) * 60 + +z.slice(3));
  else if (z && ZONES[z.toUpperCase()] != null) off = ZONES[z.toUpperCase()];
  return Date.UTC(y, mon, +m[1], +m[4], +m[5], +(m[6] || 0), ms) - off * 60000;
}
export function fmtDelay(ms) {
  if (!Number.isFinite(ms)) return '?';
  const neg = ms < 0; let a = Math.abs(ms) / 1000;
  let s;
  if (a < 10 && Math.round(a * 10) % 10 !== 0) s = `${a.toFixed(1)} s`;
  else if (a < 60) s = `${Math.round(a)} s`;
  else if (a < 3600) { a = Math.round(a); s = `${Math.floor(a / 60)} min${a % 60 ? ` ${a % 60} s` : ''}`; }
  else if (a < 86400) { a = Math.round(a / 60); s = `${Math.floor(a / 60)} h${a % 60 ? ` ${a % 60} min` : ''}`; }
  else { a = Math.round(a / 3600); s = `${Math.floor(a / 24)} d${a % 24 ? ` ${a % 24} h` : ''}`; }
  return neg ? `−${s}` : s;
}

/* ------------------------------ Received ------------------------------ */
/** Split on whitespace at top level; a (parenthesised comment) is one token. */
function tokenize(s) {
  const out = []; let cur = ''; let depth = 0; let q = false;
  for (const ch of s) {
    if (ch === '"' && depth === 0) q = !q;
    if (!q && ch === '(') { if (depth === 0 && cur.trim()) { out.push(cur.trim()); cur = ''; } depth++; cur += ch; continue; }
    if (!q && ch === ')' && depth > 0) { depth--; cur += ch; if (depth === 0) { out.push(cur.trim()); cur = ''; } continue; }
    if (!q && depth === 0 && /\s/.test(ch)) { if (cur.trim()) out.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function lastTopLevel(s, ch) { let depth = 0; let idx = -1; for (let i = 0; i < s.length; i++) { if (s[i] === '(') depth++; else if (s[i] === ')') depth = Math.max(0, depth - 1); else if (s[i] === ch && depth === 0) idx = i; } return idx; }
const IPV4 = /\b((?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3})\b/;
const IPV6 = /\[(?:IPv6:)?([0-9a-fA-F:]*:[0-9a-fA-F:.]+)\]/;
export function isPrivateIp(ip) {
  if (!ip) return false;
  if (/^(10\.|127\.|192\.168\.|169\.254\.)/.test(ip)) return true;
  const m = ip.match(/^172\.(\d+)\./); if (m && +m[1] >= 16 && +m[1] <= 31) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)) return true;
  return /^(::1$|f[cd][0-9a-f]{2}:|fe80:)/i.test(ip);
}
/** Parse one Received header value. */
export function parseReceived(v) {
  let main = v; let dateStr = '';
  const semi = lastTopLevel(v, ';');
  if (semi !== -1) { main = v.slice(0, semi); dateStr = v.slice(semi + 1).trim(); }
  else { const dm = v.match(/(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s+)?\d{1,2}\s+[A-Za-z]{3}\s+\d{4}\s+\d{1,2}:\d{2}.*$/); if (dm) { main = v.slice(0, dm.index); dateStr = dm[0]; } }
  const toks = tokenize(main);
  const clauses = {}; let key = null;
  for (const t of toks) {
    const k = t.toLowerCase();
    if (['from', 'by', 'via', 'with', 'id', 'for'].includes(k) && !(key && clauses[key] && clauses[key].length === 0)) { key = k; clauses[key] = clauses[key] || []; continue; }
    if (key) clauses[key].push(t);
  }
  const words = (k) => (clauses[k] || []).filter((t) => !t.startsWith('('));
  const comments = (k) => (clauses[k] || []).filter((t) => t.startsWith('(')).map((t) => t.slice(1, -1)).join(' ');
  const ipIn = (s) => { const m6 = s.match(IPV6); if (m6) return m6[1]; const m4 = s.match(IPV4); return m4 ? m4[1] : ''; };
  const fromHost = (words('from')[0] || '').replace(/\.$/, '');
  const fromComment = comments('from');
  const fromIp = ipIn(fromComment) || ipIn(fromHost);
  const rdns = (fromComment.match(/^\s*([A-Za-z0-9.-]+\.[A-Za-z]{2,})\.?\s/) || fromComment.match(/^\s*([A-Za-z0-9.-]+\.[A-Za-z]{2,})\.?$/) || [])[1] || '';
  const byHost = (words('by')[0] || '').replace(/\.$/, '');
  const byIp = ipIn(comments('by'));
  const withV = [...words('with'), comments('with') ? `(${comments('with')})` : ''].filter(Boolean).join(' ');
  const time = parseDate(dateStr);
  const tls = /ESMTPS|ESMTPSA|LMTPS|TLS ?1|version=TLS|cipher=/i.test(v);
  return { raw: v, fromHost, fromIp, fromRdns: rdns, fromComment, byHost, byIp, with: withV, protocol: (words('with')[0] || ''), id: (words('id')[0] || '').replace(/;$/, ''), for: (words('for')[0] || '').replace(/^<|>;?$/g, ''), dateStr, time, tls };
}

/* ------------------------------ authentication ------------------------------ */
function splitTop(s, sep = ';') {
  const out = []; let cur = ''; let depth = 0; let q = false;
  for (const ch of s) {
    if (ch === '"') q = !q;
    if (!q && ch === '(') depth++;
    if (!q && ch === ')') depth = Math.max(0, depth - 1);
    if (!q && depth === 0 && ch === sep) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
/** Authentication-Results / ARC-Authentication-Results → { instance, authserv, results: [{ method, result, comment, props }] } */
export function parseAuthResults(v) {
  const parts = splitTop(v);
  let instance = null;
  if (parts[0] && /^i\s*=\s*\d+$/i.test(parts[0])) instance = +parts.shift().split('=')[1];
  const authserv = (parts.shift() || '').replace(/\([^)]*\)/g, '').trim().split(/\s+/)[0] || '';
  const results = [];
  for (const p of parts) {
    const m = p.match(/^\s*([A-Za-z0-9_.-]+)\s*=\s*([A-Za-z0-9_-]+)/);
    if (!m) { if (/^none$/i.test(p.trim())) results.push({ method: 'none', result: 'none', comment: '', props: {} }); continue; }
    const rest = p.slice(m[0].length);
    const comment = [...rest.matchAll(/\(([^()]*)\)/g)].map((x) => x[1]).join(' ');
    const props = {};
    for (const pm of rest.replace(/\([^()]*\)/g, ' ').matchAll(/([A-Za-z0-9_.-]+)\s*=\s*("[^"]*"|[^\s;]+)/g)) props[pm[1].toLowerCase()] = pm[2].replace(/^"|"$/g, '');
    results.push({ method: m[1].toLowerCase(), result: m[2].toLowerCase(), comment, props });
  }
  return { instance, authserv, results };
}
/** Received-SPF: "Pass (comment) client-ip=...; envelope-from=..." */
export function parseReceivedSpf(v) {
  const m = String(v).match(/^\s*([A-Za-z]+)/);
  const comment = (String(v).match(/\(([^()]*)\)/) || [])[1] || '';
  const props = {};
  for (const pm of String(v).replace(/\([^()]*\)/g, ' ').matchAll(/([A-Za-z0-9_.-]+)\s*=\s*("[^"]*"|[^\s;]+)/g)) props[pm[1].toLowerCase()] = pm[2].replace(/^"|"$/g, '');
  return { result: m ? m[1].toLowerCase() : '', comment, props };
}
/** DKIM-Signature / ARC-Seal tags → { tag: value } */
export function parseTags(v) {
  const o = {};
  for (const part of String(v).split(';')) { const i = part.indexOf('='); if (i === -1) continue; const k = part.slice(0, i).trim().toLowerCase(); if (k) o[k] = part.slice(i + 1).replace(/\s+/g, k === 'h' ? '' : ' ').trim(); }
  return o;
}

const EXPLAIN = {
  spf: {
    pass: 'The server that delivered the message is on the list of servers allowed to send for the envelope sender\'s domain.',
    fail: 'The sending server is NOT allowed to send mail for that domain. This is a strong sign of spoofing.',
    softfail: 'The domain says this server is probably not allowed to send for it (~all). Suspicious, though receivers often still deliver.',
    neutral: 'The domain makes no claim either way about this server (?all), so SPF gives no protection here.',
    none: 'The envelope sender\'s domain publishes no SPF record, so it could not be checked.',
    temperror: 'A temporary DNS problem stopped the check. It says nothing about the message itself.',
    permerror: 'The domain\'s SPF record is broken (for example too many lookups), so it could not be evaluated.',
  },
  dkim: {
    pass: 'The message carries a valid digital signature: it really passed through the signing domain and was not changed on the way.',
    fail: 'A signature was present but did not verify. The message may have been altered or forged.',
    neutral: 'A signature was present but could not be checked properly.',
    none: 'The message is not signed with DKIM.',
    policy: 'The signature was valid but not accepted by the receiver\'s policy (for example a weak key).',
    temperror: 'A temporary DNS problem stopped the check.',
    permerror: 'The signature could not be checked (missing or broken public key).',
  },
  dmarc: {
    pass: 'The visible From domain matches a domain that passed SPF or DKIM. This is the check that protects the address you see.',
    fail: 'Neither SPF nor DKIM passed for the domain in the From address. Messages like this are often forged.',
    none: 'The From domain publishes no DMARC policy, so the From address is not protected against spoofing.',
    bestguesspass: 'There is no DMARC record, but the receiver judged the message would have passed one.',
    temperror: 'A temporary DNS problem stopped the check.',
    permerror: 'The domain\'s DMARC record is broken.',
  },
  arc: {
    pass: 'The message was forwarded by servers that recorded the earlier authentication results, and that record is intact.',
    fail: 'The forwarding record (ARC chain) is broken or was tampered with.',
    none: 'This is the first hop in the ARC chain (no earlier forwarding was recorded). That is normal.',
  },
};
export const kindOf = (r) => (r === 'pass' || r === 'bestguesspass' ? 'pass' : ['fail', 'softfail', 'permerror'].includes(r) ? (r === 'softfail' ? 'warn' : 'fail') : r === 'not found' ? 'none' : 'warn');

/* ------------------------------ full analysis ------------------------------ */
export function analyseHeaders(text, now = Date.now()) {
  const { headers, skipped } = parseHeaders(text);
  const H = (n) => getFirst(headers, n);
  const from = parseAddress(H('From'));
  const sender = parseAddress(H('Sender'));
  const replyTo = parseAddress(H('Reply-To'));
  const returnPath = parseAddress(H('Return-Path'));
  const summary = {
    from: decodeWords(H('From')), sender: decodeWords(H('Sender')), replyTo: decodeWords(H('Reply-To')), returnPath: H('Return-Path'),
    to: decodeWords(H('To')), cc: decodeWords(H('Cc')), subject: decodeWords(H('Subject')), date: H('Date'), messageId: H('Message-ID'),
    mailer: H('X-Mailer') || H('User-Agent'), originatingIp: (H('X-Originating-IP') || H('X-Sender-IP')).replace(/[[\]]/g, ''), deliveredTo: H('Delivered-To'),
  };
  const dateMs = parseDate(summary.date);

  // Route: Received headers are added at the top, so reverse them for chronological order.
  const hops = getAll(headers, 'Received').map(parseReceived).reverse();
  const times = hops.map((x) => x.time).filter(Number.isFinite);
  // Measure from the Date header unless it is missing or clearly wrong (later than the first server saw the message).
  const dateUsable = Number.isFinite(dateMs) && (!times.length || dateMs <= times[0] + 15 * 60000);
  let prev = dateUsable ? dateMs : NaN;
  hops.forEach((hp, i) => { hp.n = i + 1; hp.delay = Number.isFinite(hp.time) && Number.isFinite(prev) ? hp.time - prev : NaN; hp.delayFrom = i === 0 ? 'date' : 'hop'; if (Number.isFinite(hp.time)) prev = hp.time; });
  const start = dateUsable ? dateMs : times[0];
  const total = times.length && Number.isFinite(start) ? times[times.length - 1] - start : NaN;

  // Authentication
  const ars = getAll(headers, 'Authentication-Results').map(parseAuthResults);
  const arcArs = getAll(headers, 'ARC-Authentication-Results').map(parseAuthResults).sort((a, b) => (b.instance || 0) - (a.instance || 0));
  const rspf = getAll(headers, 'Received-SPF').map(parseReceivedSpf);
  const primary = ars[0] || null;
  const source = primary ? `Authentication-Results from ${primary.authserv || 'the receiving server'}` : arcArs[0] ? `ARC-Authentication-Results (i=${arcArs[0].instance}) from ${arcArs[0].authserv}` : '';
  const pool = primary ? primary.results : arcArs[0] ? arcArs[0].results : [];
  const pick = (m) => pool.filter((r) => r.method === m);
  const auth = {};
  const spfR = pick('spf')[0];
  if (spfR) auth.spf = { result: spfR.result, detail: spfR.comment, domain: (spfR.props['smtp.mailfrom'] || spfR.props['smtp.helo'] || '').replace(/^.*@/, '').toLowerCase(), source };
  else if (rspf[0]) auth.spf = { result: rspf[0].result, detail: rspf[0].comment, domain: (rspf[0].props['envelope-from'] || '').replace(/^.*@/, '').replace(/[<>]/g, '').toLowerCase(), source: 'Received-SPF header' };
  else auth.spf = { result: 'not found', detail: '', domain: '', source: '' };
  const dk = pick('dkim');
  if (dk.length) {
    const best = dk.find((r) => r.result === 'pass') || dk[0];
    auth.dkim = { result: best.result, all: dk.map((r) => ({ result: r.result, domain: (r.props['header.d'] || r.props['header.i'] || '').replace(/^@/, '').replace(/^.*@/, '').toLowerCase(), selector: r.props['header.s'] || '', comment: r.comment })), source };
    auth.dkim.domain = (best.props['header.d'] || best.props['header.i'] || '').replace(/^.*@/, '').toLowerCase();
  } else auth.dkim = { result: getAll(headers, 'DKIM-Signature').length ? 'not found' : 'none', all: [], domain: '', source };
  const dm = pick('dmarc')[0];
  if (dm) { const pol = (dm.comment.match(/\bp=(\w+)/i) || [])[1] || dm.props['policy.published-domain-policy'] || ''; auth.dmarc = { result: dm.result, policy: pol.toLowerCase(), domain: (dm.props['header.from'] || '').toLowerCase(), action: dm.props.action || '', source }; }
  else auth.dmarc = { result: 'not found', policy: '', domain: '', source };
  const seals = getAll(headers, 'ARC-Seal').map(parseTags).sort((a, b) => (+b.i || 0) - (+a.i || 0));
  const arcPick = pick('arc')[0];
  auth.arc = seals.length || arcPick ? { result: (arcPick ? arcPick.result : (seals[0].cv || '').toLowerCase()) || 'none', instances: seals.length, sealer: seals[0] ? seals[0].d : '', source: arcPick ? source : 'ARC-Seal header' } : null;
  const compauth = pick('compauth')[0];
  if (compauth) auth.compauth = { result: compauth.result, reason: compauth.props.reason || '' };
  for (const k of ['spf', 'dkim', 'dmarc', 'arc']) if (auth[k]) auth[k].explain = EXPLAIN[k][auth[k].result] || (auth[k].result === 'not found' ? 'No result for this check was found in the headers.' : '');

  const dkimSigs = getAll(headers, 'DKIM-Signature').map(parseTags);

  // Warnings
  const flags = [];
  const add = (kind, title, detail) => flags.push({ kind, title, detail });
  const fromOrg = orgDomain(from.domain);
  if (!headers.length) return { headers, skipped, empty: true };
  if (!from.address) add('warn', 'No From address', 'Every normal email has a From header.');
  const nameAddr = from.name.match(/[^\s<>"'()@]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/);
  const nameDomain = nameAddr ? nameAddr[1].toLowerCase() : (from.name.match(/\b((?:[a-z0-9-]+\.)+(?:com|net|org|co|io|gov|edu|uk|de|fr|info|biz|us|ca|au|in))\b/i) || [])[1]?.toLowerCase();
  if (nameDomain && from.domain && orgDomain(nameDomain) !== fromOrg) add('fail', 'The display name shows a different address', `The name reads "${from.name}" but the message actually comes from ${from.address}. Phishers use this to look like a trusted sender.`);
  if (replyTo.domain && from.domain && orgDomain(replyTo.domain) !== fromOrg) add('warn', 'Replies go to a different domain', `Reply-To is ${replyTo.address}, but the From address is at ${from.domain}. Legitimate for some services, but also a common phishing trick to collect replies.`);
  const authBad = ['fail', 'softfail'].includes(auth.spf.result) || auth.dkim.result === 'fail' || auth.dmarc.result === 'fail';
  if (returnPath.domain && from.domain && orgDomain(returnPath.domain) !== fromOrg) add(authBad ? 'warn' : 'info', 'Return-Path differs from From', `Bounces go to ${returnPath.domain} while the From address is at ${from.domain}. Normal for newsletters and mailing services; DMARC decides whether that is acceptable.`);
  if (auth.spf.result === 'fail') add('fail', 'SPF failed', EXPLAIN.spf.fail);
  else if (auth.spf.result === 'softfail') add('warn', 'SPF soft fail', EXPLAIN.spf.softfail);
  if (auth.dkim.result === 'fail') add('fail', 'DKIM signature failed', EXPLAIN.dkim.fail);
  if (auth.dmarc.result === 'fail') add('fail', 'DMARC failed', `${EXPLAIN.dmarc.fail}${auth.dmarc.policy ? ` The domain's policy is "${auth.dmarc.policy}".` : ''}`);
  if (auth.dkim.result === 'pass' && auth.dkim.domain && fromOrg && orgDomain(auth.dkim.domain) !== fromOrg && auth.dmarc.result !== 'pass') add('info', 'Signed by another domain', `The DKIM signature is from ${auth.dkim.domain}, not ${from.domain}, so it does not vouch for the From address.`);
  if (!ars.length && !arcArs.length && !rspf.length) add('info', 'No authentication results', 'These headers contain no SPF, DKIM or DMARC verdicts. They may have been copied from a Sent folder or before your provider checked them.');
  if (/^xn--|\.xn--/i.test(from.domain)) add('warn', 'International (punycode) domain', `${from.domain} uses an encoded international domain, which can imitate a familiar name with look-alike letters.`);
  if (!summary.messageId) add('warn', 'No Message-ID', 'Almost every legitimate mail system adds a Message-ID. Its absence is unusual.');
  else { const mid = (summary.messageId.match(/@([^>\s]+)/) || [])[1]; if (mid && fromOrg && orgDomain(mid) !== fromOrg && !authBad) add('info', 'Message-ID from another domain', `The Message-ID was created at ${mid}. Usually just the sending service; worth noting if other checks fail.`); }
  if (!summary.date) add('warn', 'No Date header', 'Every normal email has a Date header.');
  else if (!Number.isFinite(dateMs)) add('warn', 'Unreadable Date header', `"${summary.date}" is not a valid date.`);
  else {
    const last = times.length ? times[times.length - 1] : now;
    if (dateMs - last > 15 * 60000) add('warn', 'Date is after delivery', `The Date header is ${fmtDelay(dateMs - last)} later than the final delivery time. The sender's clock is wrong or the date was forged.`);
    else if (times.length && times[0] - dateMs > 24 * 3600000) add('warn', 'Long gap before sending', `The first server received it ${fmtDelay(times[0] - dateMs)} after the Date header.`);
  }
  const slow = hops.filter((x) => x.n > 1 && x.delay > 3600000);
  if (slow.length) add('warn', 'Slow hop', `Hop ${slow.map((x) => x.n).join(', ')} took over an hour. Usually a queue or greylisting, but it can also mean the message sat somewhere unexpected.`);
  if (hops.some((x) => x.n > 1 && x.delay < -60000)) add('info', 'Clocks disagree', 'At least one hop has a negative delay: the servers\' clocks are not in sync. This is common and not a sign of a problem by itself.');
  const spamFlag = H('X-Spam-Flag'); const spamStatus = H('X-Spam-Status'); const scl = H('X-MS-Exchange-Organization-SCL');
  if (/yes/i.test(spamFlag) || /^yes/i.test(spamStatus)) add('warn', 'Marked as spam by a filter', `${spamStatus || 'X-Spam-Flag: YES'}`);
  if (scl && +scl >= 5) add('warn', `Microsoft spam score ${scl}`, 'An SCL of 5 or more means Microsoft\'s filter considered it spam.');
  if (!flags.some((f) => f.kind === 'fail' || f.kind === 'warn')) add('pass', 'No warning signs found', auth.dmarc.result === 'pass' ? 'Authentication passed and nothing in the headers looks out of place.' : 'Nothing in the headers looks out of place. Authentication was not fully confirmed, so stay alert to the content.');

  return { headers, skipped, summary, from, replyTo, returnPath, hops, total, totalFrom: dateUsable ? 'date' : 'hop', dateMs, auth, dkimSigs, flags, arcCount: seals.length };
}
