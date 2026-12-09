// Meeting Planner logic: hour columns across zones, working-hour overlap and .ics export. Pure, no DOM.
import * as Z from './_calc-tz.js';

const pad = (n) => String(n).padStart(2, '0');
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const hm = (w) => `${pad(w.h)}:${pad(w.mi)}`;
export const dayNum = (w) => Date.UTC(w.y, w.m - 1, w.d) / 86400000;
export const weekday = (w) => new Date(Date.UTC(w.y, w.m - 1, w.d)).getUTCDay();
export const shortDate = (w) => `${DAYS[weekday(w)]} ${w.d} ${MONTHS[w.m - 1]}`;
export const longDate = (w) => `${shortDate(w)} ${w.y}`;
/** "UTC+05:30" with an ASCII minus. */
export const offsetText = (min) => { const a = Math.abs(min); return `UTC${min < 0 ? '-' : '+'}${pad(Math.floor(a / 60))}:${pad(a % 60)}`; };
/** "HH:MM" -> minutes since midnight, or NaN. */
export const parseHM = (s) => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : NaN; };
export const minToHM = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;

/** Short letters-only zone name (IST, CET, EST) when the browser has one, else the city name. */
export function shortName(ms, zone) {
  if (zone === 'UTC') return 'UTC';
  if (Z.offsetAt(ms, zone) === 0 && /^(Europe\/(London|Dublin|Belfast|Guernsey|Isle_of_Man|Jersey)|Africa\/(Abidjan|Accra|Dakar|Bamako|Banjul|Conakry|Freetown|Lome|Monrovia|Nouakchott|Ouagadougou|Bissau)|Atlantic\/Reykjavik)$/.test(zone)) return 'GMT';
  for (const loc of ['en-US', 'en-GB', 'en-IN']) {
    const a = Z.zoneAbbr(ms, zone, loc);
    if (/^[A-Z]{2,5}$/.test(a) && !/^(GMT|UTC)$/.test(a)) return a;
  }
  return Z.zoneLabel(zone);
}

/** Kind of an hour slot starting at wall time w: 'off' (weekend), 'work', 'edge' (early/late) or 'night'. */
export function slotKind(w, work) {
  const wd = weekday(w);
  if (wd === 0 || wd === 6) return 'off';
  const t = w.h * 60 + w.mi;
  if (t >= work.start && t < work.end) return 'work';
  if ((t >= Math.min(7 * 60, work.start) && t < work.start) || (t >= work.end && t < Math.max(22 * 60, work.end))) return 'edge';
  return 'night';
}

/**
 * Columns for one date: every hour of the first zone's day (24, or 23/25 on its DST change days).
 * Each column: { ms, cells: [{ zone, w, kind, rel }], working } where rel = local day minus the first zone's chosen day.
 */
export function buildColumns(dateStr, zones, work) {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
  if (!dm || !zones.length) return null;
  const day = { y: +dm[1], m: +dm[2], d: +dm[3] };
  const base = zones[0];
  const start = Z.zonedToInstant({ ...day, h: 0, mi: 0 }, base).ms;
  const nd = new Date(Date.UTC(day.y, day.m - 1, day.d + 1));
  const end = Z.zonedToInstant({ y: nd.getUTCFullYear(), m: nd.getUTCMonth() + 1, d: nd.getUTCDate(), h: 0, mi: 0 }, base).ms;
  const ref = dayNum(day);
  const cols = [];
  for (let ms = start; ms < end && cols.length < 26; ms += 3600000) {
    const cells = zones.map((zone) => { const w = Z.wallTime(ms, zone); return { zone, w, kind: slotKind(w, work), rel: dayNum(w) - ref }; });
    cols.push({ ms, cells, working: cells.filter((c) => c.kind === 'work').length });
  }
  return { day, cols };
}

/** Best columns: all zones working, else the most zones working. Returns { count, full, runs: [[i, j], ...] } (inclusive). */
export function bestRuns(cols, nZones) {
  const max = Math.max(0, ...cols.map((c) => c.working));
  const runs = [];
  if (max > 0) {
    cols.forEach((c, i) => {
      if (c.working !== max) return;
      const last = runs[runs.length - 1];
      if (last && last[1] === i - 1) last[1] = i; else runs.push([i, i]);
    });
  }
  return { count: max, full: max === nZones && nZones > 0, runs };
}

/** "14:30-16:30 IST (09:00-11:00 GMT, 04:00-06:00 EST)" for one run of columns. */
export function runText(cols, [i, j], zones) {
  const a = cols[i].ms, b = cols[j].ms + 3600000;
  const one = (z) => `${hm(Z.wallTime(a, z))}-${hm(Z.wallTime(b, z))} ${shortName(a, z)}`;
  const rest = zones.slice(1).map(one);
  return `${one(zones[0])}${rest.length ? ` (${rest.join(', ')})` : ''}`;
}

const relText = (rel) => (rel === 1 ? 'next day' : rel === -1 ? 'previous day' : rel > 1 ? `+${rel} days` : rel < -1 ? `${rel} days` : '');

/** Per-zone lines for a meeting from ms lasting min minutes. rel is relative to the first zone's local start date. */
export function meetingLines(ms, min, zones) {
  const end = ms + min * 60000;
  const ref = dayNum(Z.wallTime(ms, zones[0]));
  return zones.map((zone) => {
    const s = Z.wallTime(ms, zone), e = Z.wallTime(end, zone);
    const crosses = dayNum(e) !== dayNum(s);
    return { zone, s, e, abbr: shortName(ms, zone), rel: relText(dayNum(s) - ref),
      text: `${longDate(s)}, ${hm(s)}-${hm(e)}${crosses ? ` (ends ${shortDate(e)})` : ''}` };
  });
}

export const durationText = (min) => (min % 60 ? (min < 60 ? `${min} min` : `${min / 60} h`) : `${min / 60} h`);

export function meetingText(ms, min, zones) {
  return [`Meeting (${durationText(min)})`, ...meetingLines(ms, min, zones).map((l) => `${Z.zoneLabel(l.zone)}${l.abbr !== Z.zoneLabel(l.zone) ? ` (${l.abbr})` : ''}: ${l.text}${l.rel ? ` [${l.rel}]` : ''}`)].join('\n');
}

const icsTime = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsEscape = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** Fold content lines to 75 octets (ASCII text here, so characters = octets). */
const fold = (line) => { const out = []; let s = line; out.push(s.slice(0, 75)); s = s.slice(75); while (s.length) { out.push(` ${s.slice(0, 74)}`); s = s.slice(74); } return out.join('\r\n'); };

/** iCalendar file text for a meeting (times in UTC, CRLF line endings). */
export function buildIcs(ms, min, zones, now = Date.now()) {
  const rnd = (globalThis.crypto?.randomUUID?.() || `${now.toString(36)}-${Math.random().toString(36).slice(2)}`);
  const desc = meetingLines(ms, min, zones).map((l) => `${Z.zoneLabel(l.zone)}: ${l.text}`).join('\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OneForAll//Meeting Planner//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${rnd}@oneforall`, `DTSTAMP:${icsTime(now)}`, `DTSTART:${icsTime(ms)}`, `DTEND:${icsTime(ms + min * 60000)}`,
    'SUMMARY:Meeting', `DESCRIPTION:${icsEscape(desc)}`, 'END:VEVENT', 'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n';
}
