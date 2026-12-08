// Pull structured items (emails, links, phone numbers...) out of free text (pure; phone parsing lazily loads libphonenumber-js).

const TLD = '(?:[a-z]{2,24}|xn--[a-z0-9-]{2,59})';
const HOST = `(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+${TLD}`;
const UHOST = `(?:[\\p{L}\\p{N}](?:[\\p{L}\\p{N}-]{0,61}[\\p{L}\\p{N}])?\\.)+(?:[\\p{L}]{2,24}|xn--[a-z0-9-]{2,59})`;

const trimUrl = (u) => {
  // Drop trailing punctuation that belongs to the sentence, and an unbalanced closing bracket.
  let s = u.replace(/[.,;:!?'"’”»]+$/u, '');
  for (const [o, c] of [['(', ')'], ['[', ']'], ['{', '}']]) while (s.endsWith(c) && s.split(c).length > s.split(o).length) s = s.slice(0, -1).replace(/[.,;:!?'"]+$/, '');
  return s;
};

const validIPv4 = (s) => s.split('.').every((p) => p !== '' && +p <= 255 && !(p.length > 1 && p[0] === '0'));
function validIPv6(s) {
  if (!/^[0-9a-f:.]+$/i.test(s) || !s.includes(':')) return false;
  let str = s; let v4 = 0;
  const m = /^(.*:)(\d{1,3}(?:\.\d{1,3}){3})$/.exec(str);
  if (m) { if (!validIPv4(m[2])) return false; str = `${m[1]}0:0`; v4 = 1; }
  const dbl = str.split('::');
  if (dbl.length > 2) return false;
  const groups = (x) => (x === '' ? [] : x.split(':'));
  const a = groups(dbl[0]), b = dbl.length === 2 ? groups(dbl[1]) : [];
  if (![...a, ...b].every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return false;
  return dbl.length === 2 ? a.length + b.length <= 7 : a.length === 8;
}

const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

/** Each extractor: { name, find(text) → string[] } (in order of appearance, duplicates included). */
export const EXTRACTORS = {
  emails: { name: 'Email addresses',
    find: (t) => (t.match(new RegExp(`[\\p{L}\\p{N}._%+'-]+@${UHOST}`, 'giu')) || []).map((e) => e.replace(/^['.]+/, '')).filter((e) => !/\.\.|^\.|\.@/.test(e.split('@')[0]) && e.split('@')[0].length <= 64) },
  urls: { name: 'Links (URLs)',
    find: (t) => (t.match(new RegExp(`(?:(?:https?|ftp)://[^\\s<>"'\`\\\\^{}|]+|(?<![@\\p{L}\\p{N}._-])www\\.${HOST}(?:[/?#][^\\s<>"'\`\\\\^{}|]*)?)`, 'giu')) || []).map(trimUrl) },
  domains: { name: 'Domain names',
    find: (t) => {
      const out = [];
      for (const m of t.matchAll(new RegExp(`(?<![\\p{L}\\p{N}_-])${UHOST}(?![\\p{L}\\p{N}-]|@)`, 'giu'))) {
        const d = m[0].toLowerCase();
        if (t[m.index - 1] === '@' && !/[\p{L}\p{N}._%+'-]/u.test(t[m.index - 2] || ' ')) continue; // an @mention such as @ana.silva, not an email's domain
        if (/^\d+(\.\d+)+$/.test(d)) continue; // version numbers / IPs
        if (/\.(?:png|jpe?g|gif|pdf|docx?|xlsx?|txt|zip|mp[34]|html?|js|css|json|csv|exe|py|md)$/i.test(d) && !/^www\./.test(d)) continue; // file names
        out.push(d.replace(/^www\./, ''));
      }
      return out;
    } },
  ipv4: { name: 'IPv4 addresses', find: (t) => (t.match(/(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?:\/\d{1,2})?(?![\d.]*\d)/g) || []).filter((s) => { const [ip, cidr] = s.split('/'); return validIPv4(ip) && (cidr == null || +cidr <= 32); }) },
  ipv6: { name: 'IPv6 addresses', find: (t) => (t.match(/(?<![0-9a-f:.])(?:[0-9a-f]{0,4}:){2,7}(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f]{0,4})(?![0-9a-f:])/gi) || []).filter((s) => s.length > 2 && validIPv6(s)) },
  hashtags: { name: 'Hashtags', find: (t) => (t.match(/(?<![\p{L}\p{N}_&/])#(?=[\p{L}\p{N}_]*[\p{L}_])[\p{L}\p{N}\p{M}_]+/gu) || []).filter((x) => !(/^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(x) && /\d/.test(x))) },
  mentions: { name: '@mentions', find: (t) => (t.match(/(?<![\p{L}\p{N}_.@/-])@[A-Za-z0-9_](?:[A-Za-z0-9_.]{0,28}[A-Za-z0-9_])?(?!@|\.[a-z]{2,})/gu) || []) },
  numbers: { name: 'Numbers', find: (t) => (t.match(/(?<![\p{L}\p{N}_.,:/#@-])[-+−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:e[-+]?\d+)?%?(?![\p{L}_]|[.,]?\d|[-/:][\da-f:])/giu) || []) },
  dates: { name: 'Dates',
    find: (t) => {
      const re = new RegExp([
        '\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])(?:[T ]\\d{2}:\\d{2}(?::\\d{2}(?:\\.\\d+)?)?(?:Z|[+-]\\d{2}:?\\d{2})?)?', // ISO 8601
        '(?:0?[1-9]|[12]\\d|3[01])[/.-](?:0?[1-9]|1[0-2])[/.-](?:\\d{4}|\\d{2})', // d/m/y
        '(?:0?[1-9]|1[0-2])[/.-](?:0?[1-9]|[12]\\d|3[01])[/.-](?:\\d{4}|\\d{2})', // m/d/y
        `(?:0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?\\s+(?:${MONTHS})\\.?,?\\s+\\d{4}`, // 5 March 2024
        `(?:${MONTHS})\\.?\\s+(?:0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?,?\\s+\\d{4}`, // March 5, 2024
        `(?:${MONTHS})\\.?\\s+\\d{4}`, // March 2024
      ].map((p) => `(?<![\\p{L}\\p{N}/.-])${p}(?![\\p{L}\\p{N}]|[/-]\\d)`).join('|'), 'giu');
      return t.match(re) || [];
    } },
  colors: { name: 'Hex colours', find: (t) => (t.match(/(?<![\p{L}\p{N}_&])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\p{L}\p{N}_])/giu) || []).filter((x) => !/^#\d{4}$/.test(x)) },
};

/** Phone numbers with libphonenumber-js (international + national for `country`); falls back to a pattern if the library fails to load. */
export async function findPhones(text, country = 'US', format = 'international') {
  try {
    const lib = await import('libphonenumber-js/min');
    // In running text a comma or semicolon separates items; the library would otherwise read "...2671, 020" as an extension.
    const scan = text.replace(/[,;]/g, '\n');
    return lib.findPhoneNumbersInText(scan, country || undefined).map((m) => {
      const n = m.number;
      return format === 'e164' ? n.number : format === 'national' ? n.formatNational() : format === 'original' ? text.slice(m.startsAt, m.endsAt) : n.formatInternational();
    });
  } catch {
    return (text.match(/(?<![\w.])\+?(?:\(\d{1,4}\)|\d{1,4})(?:[ .-]?\(?\d{2,4}\)?){2,5}(?![\w])/g) || []).filter((s) => { const d = s.replace(/\D/g, ''); return d.length >= 7 && d.length <= 15; });
  }
}

/**
 * opts: { dedupe, ignoreCase, sort: 'none'|'az'|'count', lower }
 * Returns { items: [{ value, count }], total, unique }
 */
export function summarize(list, o = {}) {
  const map = new Map();
  for (const raw of list) {
    const value = o.lower ? raw.toLowerCase() : raw;
    const key = o.ignoreCase ? value.toLowerCase() : value;
    const e = map.get(key);
    if (e) e.count++; else map.set(key, { value, count: 1 });
  }
  let items = o.dedupe === false ? list.map((v) => ({ value: o.lower ? v.toLowerCase() : v, count: map.get(o.ignoreCase || o.lower ? v.toLowerCase() : v)?.count ?? 1 })) : [...map.values()];
  if (o.sort === 'az') { const coll = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }); items = items.slice().sort((a, b) => coll.compare(a.value, b.value)); }
  else if (o.sort === 'count') items = items.slice().sort((a, b) => b.count - a.count);
  return { items, total: list.length, unique: map.size };
}

export function customExtract(text, pattern, flags = 'giu', group = 0) {
  let re;
  try { re = new RegExp(pattern, flags.includes('g') ? flags : `${flags}g`); } catch (e) { throw new Error(`Invalid pattern: ${e.message.replace(/^Invalid regular expression: /, '')}`); }
  const out = [];
  for (const m of text.matchAll(re)) { const v = m[group] ?? m[0]; if (v !== '') out.push(v); if (m[0] === '') re.lastIndex++; }
  return out;
}

export const csvCell = (s) => (/[",\n\r]/.test(s) || /^[=@\t]/.test(s) ? `"${(/^[=@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"` : s);
export function toCsv(items, type) {
  return `${['value', 'count', 'type'].join(',')}\r\n${items.map((i) => [csvCell(i.value), i.count, type].join(',')).join('\r\n')}\r\n`;
}
