// iCalendar (RFC 5545) reader/writer, recurrence expansion and CSV/Excel row mapping. No DOM dependencies.
// Times are kept as "wall clock" parts { y, m, d, hh, mm, ss } plus an optional tzid / utc flag, so nothing shifts silently.
import { foldLine } from './_files-vcard.js';

const pad = (n, w = 2) => String(n).padStart(w, '0');
export const partsToStamp = (p, withTime = true) => `${pad(p.y, 4)}${pad(p.m)}${pad(p.d)}${withTime ? `T${pad(p.hh || 0)}${pad(p.mm || 0)}${pad(p.ss || 0)}` : ''}`;
export const partsToDate = (p) => new Date(Date.UTC(p.y, p.m - 1, p.d, p.hh || 0, p.mm || 0, p.ss || 0)); // floating → UTC container
export const dateToParts = (d) => ({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), hh: d.getUTCHours(), mm: d.getUTCMinutes(), ss: d.getUTCSeconds() });
export function parseStamp(v) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/.exec(String(v).trim());
  if (!m) return null;
  return { y: +m[1], m: +m[2], d: +m[3], hh: m[4] ? +m[4] : 0, mm: m[5] ? +m[5] : 0, ss: m[6] ? +m[6] : 0, hasTime: !!m[4], utc: !!m[7] };
}

/* ---------------- Time zones (via Intl) ---------------- */
/** UTC offset in minutes of `tz` at the given UTC instant (ms). */
const fmtCache = new Map();
export function tzOffsetMin(tz, utcMs) {
  let f = fmtCache.get(tz);
  if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); fmtCache.set(tz, f); }
  const o = {}; for (const p of f.formatToParts(new Date(utcMs))) o[p.type] = +p.value;
  return Math.round((Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second) - Math.floor(utcMs / 1000) * 1000) / 60000);
}
/** Wall-clock parts in `tz` → UTC ms. */
export function wallToUtc(p, tz) {
  const guess = Date.UTC(p.y, p.m - 1, p.d, p.hh || 0, p.mm || 0, p.ss || 0);
  let off = tzOffsetMin(tz, guess);
  let t = guess - off * 60000;
  const off2 = tzOffsetMin(tz, t);
  if (off2 !== off) t = guess - off2 * 60000;
  return t;
}
export function utcToWall(ms, tz) { return dateToParts(new Date(ms + tzOffsetMin(tz, ms) * 60000)); }
export function isValidTz(tz) { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } }

const offStr = (min) => `${min < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(min) / 60))}${pad(Math.abs(min) % 60)}`;
/** Find the DST transitions of a zone in a year: [{ utc, before, after }]. */
function transitions(tz, year) {
  const out = [];
  let t = Date.UTC(year, 0, 1); const end = Date.UTC(year + 1, 0, 1);
  let prev = tzOffsetMin(tz, t);
  const DAY = 86400000;
  for (let d = t + DAY; d <= end; d += DAY) {
    const cur = tzOffsetMin(tz, d);
    if (cur !== prev) {
      let lo = d - DAY; let hi = d;
      while (hi - lo > 60000) { const mid = Math.floor((lo + hi) / 2 / 60000) * 60000; if (tzOffsetMin(tz, mid) === prev) lo = mid; else hi = mid; }
      out.push({ utc: hi, before: prev, after: cur });
      prev = cur;
    }
  }
  return out;
}
/** Build a VTIMEZONE block for a zone, valid around `year` (yearly rules when the zone follows a stable pattern). */
export function vtimezone(tz, year) {
  const lines = ['BEGIN:VTIMEZONE', `TZID:${tz}`];
  const tr = transitions(tz, year);
  if (!tr.length) {
    const off = tzOffsetMin(tz, Date.UTC(year, 6, 1));
    lines.push('BEGIN:STANDARD', 'DTSTART:19700101T000000', `TZOFFSETFROM:${offStr(off)}`, `TZOFFSETTO:${offStr(off)}`, 'END:STANDARD');
  } else {
    const next = transitions(tz, year + 1);
    tr.forEach((x, i) => {
      const local = dateToParts(new Date(x.utc + x.before * 60000)); // wall time just before the change
      const dow = new Date(Date.UTC(local.y, local.m - 1, local.d)).getUTCDay();
      const nth = Math.ceil(local.d / 7);
      const dim = new Date(Date.UTC(local.y, local.m, 0)).getUTCDate();
      const last = local.d + 7 > dim;
      const kind = x.after > x.before ? 'DAYLIGHT' : 'STANDARD';
      const n2 = next[i] ? dateToParts(new Date(next[i].utc + next[i].before * 60000)) : null;
      const sameRule = n2 && n2.m === local.m && new Date(Date.UTC(n2.y, n2.m - 1, n2.d)).getUTCDay() === dow && (last ? n2.d + 7 > new Date(Date.UTC(n2.y, n2.m, 0)).getUTCDate() : Math.ceil(n2.d / 7) === nth);
      lines.push(`BEGIN:${kind}`, `DTSTART:${partsToStamp({ ...local, y: sameRule ? 1970 : local.y, d: sameRule ? firstMatch(1970, local.m, dow, last ? -1 : nth) : local.d })}`,
        `TZOFFSETFROM:${offStr(x.before)}`, `TZOFFSETTO:${offStr(x.after)}`);
      if (sameRule) lines.push(`RRULE:FREQ=YEARLY;BYMONTH=${local.m};BYDAY=${last ? -1 : nth}${DAYS[dow]}`);
      lines.push(`END:${kind}`);
    });
  }
  lines.push('END:VTIMEZONE');
  return lines;
}
function firstMatch(year, month, dow, nth) {
  const dim = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const hits = [];
  for (let d = 1; d <= dim; d++) if (new Date(Date.UTC(year, month - 1, d)).getUTCDay() === dow) hits.push(d);
  return nth === -1 ? hits[hits.length - 1] : hits[nth - 1] || hits[hits.length - 1];
}

/* ---------------- Reader ---------------- */
const unescapeText = (s) => String(s).replace(/\\([nN,;\\])/g, (m, c) => (c === 'n' || c === 'N' ? '\n' : c));
function contentLines(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const out = [];
  for (const l of text.replace(/\r\n?/g, '\n').split('\n')) { if ((l[0] === ' ' || l[0] === '\t') && out.length) out[out.length - 1] += l.slice(1); else if (l) out.push(l); }
  return out;
}
function parseProp(line) {
  let i = 0; let q = false;
  for (; i < line.length; i++) { if (line[i] === '"') q = !q; else if (line[i] === ':' && !q) break; }
  const head = line.slice(0, i); const value = line.slice(i + 1);
  const segs = []; let cur = ''; q = false;
  for (const c of head) { if (c === '"') { q = !q; continue; } if (c === ';' && !q) { segs.push(cur); cur = ''; } else cur += c; }
  segs.push(cur);
  const params = {};
  for (const s of segs.slice(1)) { const e = s.indexOf('='); if (e > 0) params[s.slice(0, e).toUpperCase()] = s.slice(e + 1); }
  return { name: segs[0].toUpperCase(), params, value };
}
const mailOf = (v) => String(v || '').replace(/^mailto:/i, '');
function parseDuration(v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(v).trim());
  if (!m) return null;
  const s = (+m[2] || 0) * 604800 + (+m[3] || 0) * 86400 + (+m[4] || 0) * 3600 + (+m[5] || 0) * 60 + (+m[6] || 0);
  return (m[1] === '-' ? -1 : 1) * s;
}

/** Parse an .ics file → { name, events: [...], todos: n, errors: [] }. */
export function parseIcs(text) {
  const lines = contentLines(text);
  if (!lines.some((l) => /^BEGIN:VCALENDAR/i.test(l))) throw new Error('This is not an iCalendar file (BEGIN:VCALENDAR is missing).');
  const cal = { name: '', events: [], todos: 0, tzids: new Set() };
  const stack = []; let ev = null; let alarm = null;
  for (const line of lines) {
    const p = parseProp(line);
    if (p.name === 'BEGIN') {
      const c = p.value.trim().toUpperCase(); stack.push(c);
      if (c === 'VEVENT') ev = { uid: '', summary: '', description: '', location: '', start: null, end: null, allDay: false, tzid: '', rrule: '', exdates: [], rdates: [], status: '', organizer: '', attendees: [], url: '', categories: [], alarms: [], transp: '', recurrenceId: '', created: '', sequence: 0 };
      else if (c === 'VALARM' && ev) alarm = {};
      else if (c === 'VTODO') cal.todos++;
      continue;
    }
    if (p.name === 'END') {
      const c = stack.pop();
      if (c === 'VEVENT' && ev) {
        if (ev.start) {
          if (!ev.end && ev._duration != null) ev.end = dateToParts(new Date(+partsToDate(ev.start) + ev._duration * 1000));
          if (!ev.end) ev.end = ev.allDay ? dateToParts(new Date(+partsToDate(ev.start) + 86400000)) : { ...ev.start };
          delete ev._duration;
          cal.events.push(ev);
        }
        ev = null;
      } else if (c === 'VALARM' && ev && alarm) { if (alarm.minutes != null) ev.alarms.push(alarm.minutes); alarm = null; }
      continue;
    }
    const top = stack[stack.length - 1];
    if (top === 'VCALENDAR') { if (p.name === 'X-WR-CALNAME' || p.name === 'NAME') cal.name ||= unescapeText(p.value); continue; }
    if (top === 'VALARM' && alarm) { if (p.name === 'TRIGGER') { const s = parseDuration(p.value); if (s != null && s <= 0) alarm.minutes = Math.round(-s / 60); } continue; }
    if (top !== 'VEVENT' || !ev) continue;
    const v = p.value;
    switch (p.name) {
      case 'UID': ev.uid = v.trim(); break;
      case 'SUMMARY': ev.summary = unescapeText(v); break;
      case 'DESCRIPTION': ev.description = unescapeText(v); break;
      case 'LOCATION': ev.location = unescapeText(v); break;
      case 'DTSTART': case 'DTEND': {
        const s = parseStamp(v); if (!s) break;
        const allDay = p.params.VALUE === 'DATE' || !s.hasTime;
        const tz = s.utc ? 'UTC' : (p.params.TZID || '').replace(/^\//, '');
        if (p.name === 'DTSTART') { ev.start = s; ev.allDay = allDay; ev.tzid = allDay ? '' : tz; if (tz) cal.tzids.add(tz); } else ev.end = s;
        break;
      }
      case 'DURATION': ev._duration = parseDuration(v); break;
      case 'RRULE': ev.rrule = v.trim(); break;
      case 'EXDATE': ev.exdates.push(...v.split(',').map(parseStamp).filter(Boolean)); break;
      case 'RDATE': ev.rdates.push(...v.split(',').map((x) => parseStamp(x.split('/')[0])).filter(Boolean)); break;
      case 'STATUS': ev.status = v.trim().toUpperCase(); break;
      case 'TRANSP': ev.transp = v.trim().toUpperCase(); break;
      case 'ORGANIZER': ev.organizer = [p.params.CN, mailOf(v)].filter(Boolean).join(' ').replace(/^(.+) (\S+@\S+)$/, '$1 <$2>'); break;
      case 'ATTENDEE': ev.attendees.push({ name: p.params.CN || '', email: mailOf(v), status: (p.params.PARTSTAT || '').toUpperCase(), role: p.params.ROLE || '' }); break;
      case 'URL': ev.url = v.trim(); break;
      case 'CATEGORIES': ev.categories.push(...v.split(',').map((x) => unescapeText(x).trim()).filter(Boolean)); break;
      case 'RECURRENCE-ID': ev.recurrenceId = v.trim(); break;
      case 'SEQUENCE': ev.sequence = parseInt(v, 10) || 0; break;
      default:
    }
  }
  return { name: cal.name, events: cal.events, todos: cal.todos, tzids: [...cal.tzids] };
}

/* ---------------- Writer ---------------- */
const escText = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
let uidCounter = 0;
export function newUid() {
  const a = new Uint8Array(12); globalThis.crypto.getRandomValues(a);
  return `${[...a].map((x) => x.toString(16).padStart(2, '0')).join('')}-${(uidCounter++).toString(36)}@oneforall`;
}

/** Write events to iCalendar text. opts: { name, now: Date } */
export function writeIcs(events, { name = '', now = new Date(), method = 'PUBLISH' } = {}) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OneForAll//Calendar File Maker//EN', 'CALSCALE:GREGORIAN', `METHOD:${method}`];
  if (name) L.push(`X-WR-CALNAME:${escText(name)}`);
  const zones = new Map();
  for (const e of events) if (!e.allDay && e.tzid && e.tzid !== 'UTC' && isValidTz(e.tzid)) { const y = e.start.y; if (!zones.has(e.tzid) || zones.get(e.tzid) > y) zones.set(e.tzid, y); }
  for (const [tz, y] of zones) L.push(...vtimezone(tz, y));
  const stamp = `${partsToStamp(dateToParts(now))}Z`;
  for (const e of events) {
    const dt = (label, p) => {
      if (e.allDay) return `${label};VALUE=DATE:${partsToStamp(p, false)}`;
      if (e.tzid === 'UTC') return `${label}:${partsToStamp(p)}Z`;
      if (e.tzid && isValidTz(e.tzid)) return `${label};TZID=${e.tzid}:${partsToStamp(p)}`;
      return `${label}:${partsToStamp(p)}`; // floating time
    };
    L.push('BEGIN:VEVENT', `UID:${e.uid || newUid()}`, `DTSTAMP:${stamp}`, dt('DTSTART', e.start));
    if (e.end) L.push(dt('DTEND', e.end));
    L.push(`SUMMARY:${escText(e.summary || 'Untitled event')}`);
    if (e.description) L.push(`DESCRIPTION:${escText(e.description)}`);
    if (e.location) L.push(`LOCATION:${escText(e.location)}`);
    if (e.url) L.push(`URL:${e.url}`);
    if (e.rrule) L.push(`RRULE:${e.rrule.replace(/^RRULE:/i, '')}`);
    if (e.exdates && e.exdates.length) L.push(`EXDATE${e.allDay ? ';VALUE=DATE' : e.tzid && e.tzid !== 'UTC' ? `;TZID=${e.tzid}` : ''}:${e.exdates.map((x) => partsToStamp(x, !e.allDay) + (!e.allDay && e.tzid === 'UTC' ? 'Z' : '')).join(',')}`);
    if (e.status) L.push(`STATUS:${e.status}`);
    if (e.transp) L.push(`TRANSP:${e.transp}`);
    if (e.categories && e.categories.length) L.push(`CATEGORIES:${e.categories.map(escText).join(',')}`);
    if (e.organizer) { const m = /^(.*?)\s*<?([^\s<>]+@[^\s<>]+)>?$/.exec(e.organizer); if (m) L.push(`ORGANIZER${m[1] ? `;CN="${m[1].replace(/"/g, '')}"` : ''}:mailto:${m[2]}`); }
    for (const a of e.attendees || []) if (a.email) L.push(`ATTENDEE${a.name ? `;CN="${a.name.replace(/"/g, '')}"` : ''};ROLE=${a.role || 'REQ-PARTICIPANT'};PARTSTAT=${a.status || 'NEEDS-ACTION'};RSVP=TRUE:mailto:${a.email}`);
    for (const min of e.alarms || []) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escText(e.summary || 'Reminder')}`, `TRIGGER:-PT${Math.max(0, Math.round(min))}M`, 'END:VALARM');
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(foldLine).join('\r\n') + '\r\n';
}

/* ---------------- Recurrence ---------------- */
export const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
export function parseRrule(s) {
  const r = { freq: '', interval: 1, count: 0, until: null, byday: [], bymonthday: [], bymonth: [], bysetpos: [], wkst: 1 };
  for (const part of String(s || '').replace(/^RRULE:/i, '').split(';')) {
    const [k, v] = part.split('=');
    if (!k || v == null) continue;
    switch (k.toUpperCase()) {
      case 'FREQ': r.freq = v.toUpperCase(); break;
      case 'INTERVAL': r.interval = Math.max(1, parseInt(v, 10) || 1); break;
      case 'COUNT': r.count = parseInt(v, 10) || 0; break;
      case 'UNTIL': r.until = parseStamp(v); break;
      case 'BYDAY': r.byday = v.split(',').map((x) => { const m = /^([+-]?\d+)?([A-Z]{2})$/.exec(x.trim().toUpperCase()); return m ? { n: m[1] ? parseInt(m[1], 10) : 0, d: DAYS.indexOf(m[2]) } : null; }).filter((x) => x && x.d >= 0); break;
      case 'BYMONTHDAY': r.bymonthday = v.split(',').map((x) => parseInt(x, 10)).filter(Boolean); break;
      case 'BYMONTH': r.bymonth = v.split(',').map((x) => parseInt(x, 10)).filter(Boolean); break;
      case 'BYSETPOS': r.bysetpos = v.split(',').map((x) => parseInt(x, 10)).filter(Boolean); break;
      case 'WKST': r.wkst = Math.max(0, DAYS.indexOf(v.toUpperCase())); break;
      default:
    }
  }
  return r;
}
const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const dow = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
/** Days of a month matching BYDAY entries (with optional ordinals). */
function monthDays(y, m, byday) {
  const n = dim(y, m); const out = new Set();
  for (const b of byday) {
    const hits = []; for (let d = 1; d <= n; d++) if (dow(y, m, d) === b.d) hits.push(d);
    if (!b.n) hits.forEach((d) => out.add(d)); else { const d = b.n > 0 ? hits[b.n - 1] : hits[hits.length + b.n]; if (d) out.add(d); }
  }
  return [...out].sort((a, b) => a - b);
}
const applySetpos = (list, pos) => (pos.length ? pos.map((p) => (p > 0 ? list[p - 1] : list[list.length + p])).filter((x) => x != null) : list);

/**
 * Expand an event's start times (floating wall-clock Dates in a UTC container) between `from` and `to`.
 * Supports FREQ=DAILY/WEEKLY/MONTHLY/YEARLY with INTERVAL, COUNT, UNTIL, BYDAY (with ordinals), BYMONTHDAY, BYMONTH, BYSETPOS, WKST, EXDATE, RDATE.
 */
export function expandStarts(ev, from, to, limit = 2000) {
  const start = partsToDate(ev.start);
  const ex = new Set((ev.exdates || []).map((x) => {
    if (ev.allDay || !x.hasTime) return partsToStamp(x, false);
    if (x.utc && ev.tzid && ev.tzid !== 'UTC' && isValidTz(ev.tzid)) return partsToStamp(utcToWall(+partsToDate(x), ev.tzid));
    return partsToStamp(x);
  }));
  const isEx = (d) => { const p = dateToParts(d); return ex.has(partsToStamp(p)) || ex.has(partsToStamp(p, false)); };
  const out = [];
  const push = (d) => { if (d >= from && d <= to && !isEx(d)) out.push(d); };
  const extra = (ev.rdates || []).map(partsToDate);
  if (!ev.rrule) { push(start); extra.forEach(push); return out.sort((a, b) => a - b); }
  const r = parseRrule(ev.rrule);
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(r.freq)) { push(start); return out; }
  let until = r.until ? partsToDate(r.until) : null;
  if (until && r.until.utc && r.until.hasTime && ev.tzid && ev.tzid !== 'UTC' && isValidTz(ev.tzid)) until = partsToDate(utcToWall(+until, ev.tzid)); // UNTIL is given in UTC for zoned events
  if (until && r.until && !r.until.hasTime) until = new Date(+until + 86399000);
  const s = dateToParts(start);
  const tod = (y, m, d) => new Date(Date.UTC(y, m - 1, d, s.hh, s.mm, s.ss));
  let made = 0; let guard = 0;
  const emit = (d) => {
    if (d < start) return true;
    if (until && d > until) return false;
    if (r.count && made >= r.count) return false;
    made++;
    if (d > to) return false;
    if (d >= from && !isEx(d)) out.push(d);
    return out.length < limit;
  };
  if (r.freq === 'DAILY') {
    for (let t = +start; guard++ < 200000; t += r.interval * 86400000) {
      const d = new Date(t); const p = dateToParts(d);
      if (r.bymonth.length && !r.bymonth.includes(p.m)) { if (d > to) break; continue; }
      if (r.byday.length && !r.byday.some((b) => b.d === d.getUTCDay())) { if (d > to) break; continue; }
      if (r.bymonthday.length && !r.bymonthday.includes(p.d)) { if (d > to) break; continue; }
      if (!emit(d)) break;
    }
  } else if (r.freq === 'WEEKLY') {
    const days = (r.byday.length ? r.byday.map((b) => b.d) : [start.getUTCDay()]);
    // start of the week containing DTSTART, according to WKST
    const ws = new Date(Date.UTC(s.y, s.m - 1, s.d) - (((start.getUTCDay() - r.wkst) + 7) % 7) * 86400000);
    outer: for (let w = 0; guard++ < 50000; w += r.interval) {
      const list = days.map((dd) => new Date(+ws + w * 7 * 86400000 + (((dd - r.wkst) + 7) % 7) * 86400000)).sort((a, b) => a - b);
      for (const day of list) { const p = dateToParts(day); if (r.bymonth.length && !r.bymonth.includes(p.m)) continue; if (!emit(tod(p.y, p.m, p.d))) break outer; }
      if (+ws + w * 7 * 86400000 > +to) break;
    }
  } else if (r.freq === 'MONTHLY') {
    outer: for (let i = 0; guard++ < 20000; i += r.interval) {
      const mi = s.m - 1 + i; const y = s.y + Math.floor(mi / 12); const m = (mi % 12) + 1;
      if (Date.UTC(y, m - 1, 1) > +to) break;
      if (r.bymonth.length && !r.bymonth.includes(m)) continue;
      let list;
      if (r.byday.length) { list = monthDays(y, m, r.byday); if (r.bymonthday.length) list = list.filter((d) => r.bymonthday.some((x) => (x > 0 ? x : dim(y, m) + x + 1) === d)); } else if (r.bymonthday.length) list = r.bymonthday.map((x) => (x > 0 ? x : dim(y, m) + x + 1)).filter((d) => d >= 1 && d <= dim(y, m)).sort((a, b) => a - b);
      else list = s.d <= dim(y, m) ? [s.d] : [];
      for (const d of applySetpos(list, r.bysetpos)) if (!emit(tod(y, m, d))) break outer;
    }
  } else {
    outer: for (let i = 0; guard++ < 2000; i += r.interval) {
      const y = s.y + i;
      if (Date.UTC(y, 0, 1) > +to) break;
      const months = r.bymonth.length ? [...r.bymonth].sort((a, b) => a - b) : [s.m];
      const cands = [];
      for (const m of months) {
        let list;
        if (r.byday.length) list = monthDays(y, m, r.byday);
        else if (r.bymonthday.length) list = r.bymonthday.map((x) => (x > 0 ? x : dim(y, m) + x + 1)).filter((d) => d >= 1 && d <= dim(y, m));
        else list = s.d <= dim(y, m) ? [s.d] : [];
        for (const d of list) cands.push(tod(y, m, d));
      }
      cands.sort((a, b) => a - b);
      for (const d of applySetpos(cands, r.bysetpos)) if (!emit(d)) break outer;
    }
  }
  extra.forEach(push);
  return [...new Map(out.map((d) => [+d, d])).values()].sort((a, b) => a - b);
}

/** Plain-language summary of an RRULE. */
export function describeRrule(s) {
  if (!s) return '';
  const r = parseRrule(s);
  const unit = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' }[r.freq];
  if (!unit) return s;
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const ord = (n) => (n === -1 ? 'last' : ['', 'first', 'second', 'third', 'fourth', 'fifth'][n] || `${n}th`);
  let t = r.interval > 1 ? `Every ${r.interval} ${unit}s` : `Every ${unit}`;
  if (r.byday.length) t += ` on ${r.byday.map((b) => `${b.n ? `the ${ord(b.n)} ` : ''}${names[b.d]}`).join(', ')}`;
  if (r.bymonthday.length) t += ` on day ${r.bymonthday.join(', ')}`;
  if (r.count) t += `, ${r.count} times`;
  if (r.until) t += `, until ${pad(r.until.y, 4)}-${pad(r.until.m)}-${pad(r.until.d)}`;
  return t;
}

/* ---------------- Rows (CSV / Excel), Google Calendar import layout ---------------- */
export const ROW_HEAD = ['Subject', 'Start Date', 'Start Time', 'End Date', 'End Time', 'All Day Event', 'Description', 'Location', 'Time Zone', 'Repeat', 'Reminder (minutes)', 'Organizer', 'Attendees', 'URL', 'Categories', 'Status', 'UID'];
const dISO = (p) => `${pad(p.y, 4)}-${pad(p.m)}-${pad(p.d)}`;
const tISO = (p) => `${pad(p.hh)}:${pad(p.mm)}`;
export function eventsToRows(events) {
  return [ROW_HEAD, ...events.map((e) => {
    // all-day DTEND is exclusive: show the last day
    const end = e.allDay && e.end ? dateToParts(new Date(Math.max(+partsToDate(e.start), +partsToDate(e.end) - 86400000))) : e.end || e.start;
    return [e.summary, dISO(e.start), e.allDay ? '' : tISO(e.start), dISO(end), e.allDay ? '' : tISO(end), e.allDay ? 'True' : 'False', e.description, e.location, e.allDay ? '' : e.tzid, e.rrule, (e.alarms || []).join(', '), e.organizer, (e.attendees || []).map((a) => (a.name ? `${a.name} <${a.email}>` : a.email)).join('; '), e.url, (e.categories || []).join(', '), e.status, e.uid];
  })];
}
function parseDateCell(v) {
  v = String(v || '').trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(v);
  if (m) return { y: +m[1], m: +m[2], d: +m[3] };
  m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})/.exec(v); // US month/day/year as used by Google Calendar CSV
  if (m) return { y: +m[3] < 100 ? 2000 + +m[3] : +m[3], m: +m[1], d: +m[2] };
  const t = Date.parse(v);
  if (!Number.isNaN(t)) { const d = new Date(t); return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }; }
  return null;
}
function parseTimeCell(v) {
  const m = /^(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?\s*([ap])?\.?m?\.?$/i.exec(String(v || '').trim());
  if (!m) return null;
  let hh = +m[1]; const ap = (m[4] || '').toLowerCase();
  if (ap === 'p' && hh < 12) hh += 12; if (ap === 'a' && hh === 12) hh = 0;
  if (hh > 23 || +(m[2] || 0) > 59) return null;
  return { hh, mm: +(m[2] || 0), ss: +(m[3] || 0) };
}
/** Table rows → events. Returns { events, skipped: [{ row, reason }] }. */
export function rowsToEvents(rows, defaultTz = '') {
  if (!rows.length) return { events: [], skipped: [] };
  const H = rows[0].map((x) => String(x ?? '').trim().toLowerCase());
  const col = (...names) => H.findIndex((x) => names.includes(x));
  const ix = { subject: col('subject', 'title', 'summary', 'event', 'name'), sd: col('start date', 'date', 'start'), st: col('start time', 'time'), ed: col('end date', 'end'), et: col('end time'), all: col('all day event', 'all day', 'allday'), desc: col('description', 'notes', 'details'), loc: col('location', 'place', 'where'), tz: col('time zone', 'timezone', 'tz'), rr: col('repeat', 'rrule', 'recurrence'), rem: col('reminder (minutes)', 'reminder', 'alarm'), org: col('organizer'), att: col('attendees', 'guests'), url: col('url', 'link'), cat: col('categories', 'category'), status: col('status'), uid: col('uid') };
  if (ix.subject < 0 || ix.sd < 0) throw new Error('The table needs at least a “Subject” (or Title) column and a “Start Date” column.');
  const events = []; const skipped = [];
  rows.slice(1).forEach((r, i) => {
    const g = (k) => (ix[k] >= 0 ? String(r[ix[k]] ?? '').trim() : '');
    if (!r.some((c) => String(c ?? '').trim())) return;
    const sd = parseDateCell(g('sd'));
    if (!sd) { skipped.push({ row: i + 2, reason: `start date “${g('sd')}” is not a date` }); return; }
    const st = parseTimeCell(g('st')) || (/[T ]\d{1,2}:\d{2}/.test(g('sd')) ? parseTimeCell(/(\d{1,2}:\d{2}(?::\d{2})?\s*[ap]?m?)/i.exec(g('sd'))[1]) : null);
    const allDay = /^(true|yes|1|y)$/i.test(g('all')) || !st;
    const ed = parseDateCell(g('ed')) || sd;
    const et = parseTimeCell(g('et'));
    const start = { ...sd, hh: allDay ? 0 : st.hh, mm: allDay ? 0 : st.mm, ss: 0, hasTime: !allDay };
    let end;
    if (allDay) end = dateToParts(new Date(+partsToDate({ ...ed, hh: 0, mm: 0, ss: 0 }) + 86400000));
    else end = et ? { ...ed, ...et } : dateToParts(new Date(+partsToDate(start) + 3600000));
    if (+partsToDate(end) < +partsToDate(start)) { skipped.push({ row: i + 2, reason: 'the end is before the start' }); return; }
    const tz = g('tz') || defaultTz;
    events.push({ uid: g('uid') || newUid(), summary: g('subject') || 'Untitled event', description: g('desc'), location: g('loc'), start, end, allDay, tzid: allDay ? '' : (tz && isValidTz(tz) ? tz : ''), rrule: g('rr').replace(/^RRULE:/i, ''), exdates: [], rdates: [],
      status: g('status').toUpperCase(), organizer: g('org'), attendees: g('att') ? g('att').split(/[;,]\s*/).map((x) => { const m = /^(.*?)\s*<([^>]+)>$/.exec(x.trim()); return m ? { name: m[1], email: m[2] } : { name: '', email: x.trim() }; }).filter((a) => /@/.test(a.email)) : [],
      url: g('url'), categories: g('cat') ? g('cat').split(/,\s*/) : [], alarms: g('rem') ? g('rem').split(/[,;]\s*/).map(Number).filter((n) => Number.isFinite(n) && n >= 0) : [] });
  });
  return { events, skipped };
}
