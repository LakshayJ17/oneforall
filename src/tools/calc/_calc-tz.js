// Time-zone conversion on top of Intl (IANA database built into the browser). Pure logic.

const fmtCache = new Map();
function partsFmt(zone) {
  let f = fmtCache.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', era: 'short' });
    fmtCache.set(zone, f);
  }
  return f;
}

/** Wall-clock fields of an instant (ms since epoch) in a zone. */
export function wallTime(ms, zone) {
  const o = {};
  for (const { type, value } of partsFmt(zone).formatToParts(new Date(ms))) o[type] = value;
  const y = (o.era === 'BC' ? 1 - +o.year : +o.year);
  return { y, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second };
}
/** UTC offset in minutes (east positive) of a zone at an instant. */
export function offsetAt(ms, zone) {
  const w = wallTime(ms, zone);
  const asUtc = Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi, w.s);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
}
/**
 * Wall-clock time in a zone → instant. Handles DST: for a skipped time (spring forward) returns the instant after the gap
 * with `gap: true`; for a repeated time (fall back) returns the earlier instant with `ambiguous: true`.
 */
export function zonedToInstant({ y, m, d, h = 0, mi = 0 }, zone) {
  const local = Date.UTC(y, m - 1, d, h, mi);
  // candidates from offsets around the time
  const offs = [...new Set([offsetAt(local - 86400000, zone), offsetAt(local, zone), offsetAt(local + 86400000, zone)])];
  const hits = offs.map((o) => local - o * 60000).filter((t) => offsetAt(t, zone) * 60000 === local - t).sort((a, b) => a - b);
  if (hits.length) return { ms: hits[0], ambiguous: hits.length > 1, gap: false };
  // in a gap: shift forward by the size of the gap (use the earlier offset)
  const before = offsetAt(local - 86400000, zone);
  return { ms: local - before * 60000, ambiguous: false, gap: true };
}

export const formatOffset = (min) => { const a = Math.abs(min); return `UTC${min < 0 ? '−' : '+'}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`; };

/** Short zone name at an instant, e.g. "IST", "GMT+5:30", "PDT". */
export function zoneAbbr(ms, zone, locale = 'en-US') {
  try { return new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: 'short' }).formatToParts(new Date(ms)).find((x) => x.type === 'timeZoneName').value; } catch { return ''; }
}

const RENAMES = { 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Saigon': 'Asia/Ho_Chi_Minh', 'Asia/Katmandu': 'Asia/Kathmandu', 'Asia/Rangoon': 'Asia/Yangon',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires', 'Europe/Kiev': 'Europe/Kyiv', 'Atlantic/Faeroe': 'Atlantic/Faroe', 'America/Godthab': 'America/Nuuk',
  'Pacific/Truk': 'Pacific/Chuuk', 'Pacific/Ponape': 'Pacific/Pohnpei', 'Asia/Ujung_Pandang': 'Asia/Makassar', 'America/Indianapolis': 'America/Indiana/Indianapolis',
  'America/Louisville': 'America/Kentucky/Louisville', 'America/Catamarca': 'America/Argentina/Catamarca', 'America/Cordoba': 'America/Argentina/Cordoba',
  'America/Jujuy': 'America/Argentina/Jujuy', 'America/Mendoza': 'America/Argentina/Mendoza', 'Pacific/Enderbury': 'Pacific/Kanton', 'America/Coral_Harbour': 'America/Atikokan' };
export function isValidZone(zone) { try { partsFmt(zone); return true; } catch { return false; } }

/** All IANA zones the runtime knows (falls back to a short list on very old browsers). */
export function allZones() {
  let z = [];
  try { z = Intl.supportedValuesOf('timeZone'); } catch { /* old browser */ }
  if (!z.length) z = ['UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney'];
  // Browsers list some zones under legacy names (Asia/Calcutta, Europe/Kiev...): show the current names instead.
  z = z.map((name) => { const modern = RENAMES[name]; return modern && isValidZone(modern) ? modern : name; });
  if (!z.includes('UTC')) z = ['UTC', ...z];
  return [...new Set(z)];
}

// Extra search words: big cities and common abbreviations that are not IANA zone names themselves.
export const ALIASES = {
  'Asia/Kolkata': 'India IST Mumbai Delhi New Delhi Bengaluru Bangalore Chennai Hyderabad Pune Calcutta', 'America/New_York': 'EST EDT Eastern Washington Boston Miami Atlanta Philadelphia',
  'America/Chicago': 'CST CDT Central Houston Dallas Austin', 'America/Denver': 'MST MDT Mountain Salt Lake City', 'America/Los_Angeles': 'PST PDT Pacific San Francisco Seattle San Diego Silicon Valley Las Vegas',
  'America/Phoenix': 'Arizona MST', 'America/Anchorage': 'Alaska AKST', 'Pacific/Honolulu': 'Hawaii HST', 'America/Toronto': 'Canada Eastern Ottawa Montreal', 'America/Vancouver': 'Canada Pacific',
  'Europe/London': 'UK GMT BST England Britain Manchester Edinburgh', 'Europe/Paris': 'France CET CEST', 'Europe/Berlin': 'Germany CET CEST Munich Frankfurt Hamburg', 'Europe/Madrid': 'Spain Barcelona',
  'Europe/Rome': 'Italy Milan', 'Europe/Amsterdam': 'Netherlands', 'Europe/Zurich': 'Switzerland Geneva', 'Europe/Moscow': 'Russia MSK', 'Europe/Istanbul': 'Turkey Ankara', 'Europe/Kyiv': 'Ukraine Kiev',
  'Asia/Dubai': 'UAE GST Abu Dhabi Gulf', 'Asia/Riyadh': 'Saudi Arabia', 'Asia/Karachi': 'Pakistan PKT Lahore Islamabad', 'Asia/Dhaka': 'Bangladesh', 'Asia/Kathmandu': 'Nepal',
  'Asia/Colombo': 'Sri Lanka', 'Asia/Singapore': 'SGT', 'Asia/Hong_Kong': 'HKT', 'Asia/Shanghai': 'China CST Beijing Shenzhen Guangzhou', 'Asia/Tokyo': 'Japan JST Osaka',
  'Asia/Seoul': 'Korea KST', 'Asia/Jakarta': 'Indonesia WIB', 'Asia/Manila': 'Philippines', 'Asia/Bangkok': 'Thailand', 'Asia/Ho_Chi_Minh': 'Vietnam Saigon Hanoi',
  'Asia/Kuala_Lumpur': 'Malaysia', 'Asia/Jerusalem': 'Israel Tel Aviv', 'Australia/Sydney': 'AEST AEDT Canberra', 'Australia/Melbourne': 'AEST AEDT', 'Australia/Perth': 'AWST',
  'Australia/Brisbane': 'AEST Queensland', 'Pacific/Auckland': 'New Zealand NZST NZDT Wellington', 'America/Sao_Paulo': 'Brazil BRT Rio de Janeiro', 'America/Mexico_City': 'Mexico',
  'America/Argentina/Buenos_Aires': 'Argentina', 'America/Bogota': 'Colombia', 'America/Lima': 'Peru', 'America/Santiago': 'Chile', 'Africa/Johannesburg': 'South Africa SAST Cape Town',
  'Africa/Lagos': 'Nigeria WAT', 'Africa/Cairo': 'Egypt', 'Africa/Nairobi': 'Kenya EAT', 'UTC': 'GMT Zulu Coordinated Universal Time',
};
export const zoneLabel = (zone) => zone.split('/').pop().replace(/_/g, ' ');
/** Search zones by city, region, country or abbreviation. */
export function searchZones(query, zones = allZones(), limit = 30) {
  const q = query.trim().toLowerCase();
  if (!q) return zones.slice(0, limit);
  const scored = [];
  for (const z of zones) {
    const label = zoneLabel(z).toLowerCase(), full = z.toLowerCase().replace(/_/g, ' '), alias = (ALIASES[z] || '').toLowerCase();
    let s = 0;
    if (label === q) s = 100; else if (label.startsWith(q)) s = 80;
    else if (alias.split(' ').includes(q) || alias.includes(` ${q}`) || alias.startsWith(q)) s = 70;
    else if (full.includes(q)) s = 50; else if (alias.includes(q)) s = 40;
    if (s) scored.push([s, z]);
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].localeCompare(b[1])).slice(0, limit).map((x) => x[1]);
}
