// Pure calendar helpers (no DOM).

export const daysInMonth = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); // m: 0-11
/** Weekday of a date, 0 = Sunday. Uses UTC so no time-zone surprises; valid for years 1–9999. */
export function weekday(y, m, d) { const t = new Date(Date.UTC(2000, m, d)); t.setUTCFullYear(y); return t.getUTCDay(); }

/** Weeks of a month as arrays of 7 day numbers (null = outside the month). weekStart: 0 = Sunday, 1 = Monday. */
export function monthGrid(y, m, weekStart = 1) {
  const first = (weekday(y, m, 1) - weekStart + 7) % 7;
  const n = daysInMonth(y, m);
  const weeks = [];
  let row = new Array(first).fill(null);
  for (let d = 1; d <= n; d++) { row.push(d); if (row.length === 7) { weeks.push(row); row = []; } }
  if (row.length) { while (row.length < 7) row.push(null); weeks.push(row); }
  return weeks;
}

/** ISO-8601 week number. */
export function isoWeek(y, m, d) {
  const t = new Date(Date.UTC(2000, m, d)); t.setUTCFullYear(y);
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(2000, 0, 1)); y0.setUTCFullYear(t.getUTCFullYear());
  return Math.ceil(((t - y0) / 86400000 + 1) / 7);
}

const pad = (n) => String(n).padStart(2, '0');
export const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;

/**
 * Events from text, one per line: "2027-03-14 Pi Day", "14/03/2027 Title" (day first), "03-14 Birthday" (every year).
 * Returns { byDate: { 'YYYY-MM-DD': [title] }, yearly: { 'MM-DD': [title] }, bad: [line] }.
 */
export function parseEvents(text) {
  const byDate = {}; const yearly = {}; const bad = [];
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    let m = line.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[\s,:;-]+(.+)$/);
    if (m) { push(byDate, `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`, m[4]); continue; }
    m = line.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})[\s,:;-]+(.+)$/);
    if (m) { push(byDate, `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`, m[4]); continue; }
    m = line.match(/^(\d{1,2})-(\d{1,2})[\s,:;]+(.+)$/);
    if (m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31) { push(yearly, `${pad(+m[1])}-${pad(+m[2])}`, m[3]); continue; }
    bad.push(line);
  }
  return { byDate, yearly, bad };
}
function push(o, k, v) { (o[k] ||= []).push(v.trim()); }

/** Minimal iCalendar reader: VEVENT with DTSTART + SUMMARY; multi-day all-day events; RRULE FREQ=YEARLY. Returns lines for parseEvents. */
export function icsToLines(ics) {
  const text = String(ics).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '');
  const out = [];
  for (const block of text.split('BEGIN:VEVENT').slice(1)) {
    const body = block.split('END:VEVENT')[0];
    const get = (name) => { const m = body.match(new RegExp(`^${name}(?:;[^:\\n]*)?:(.*)$`, 'm')); return m ? m[1].trim() : ''; };
    const s = get('DTSTART').match(/^(\d{4})(\d{2})(\d{2})/);
    if (!s) continue;
    const title = get('SUMMARY').replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ') || 'Event';
    if (/FREQ=YEARLY/.test(get('RRULE'))) { out.push(`${s[2]}-${s[3]} ${title}`); continue; }
    const e = get('DTEND').match(/^(\d{4})(\d{2})(\d{2})(T)?/);
    const start = Date.UTC(+s[1], +s[2] - 1, +s[3]);
    let end = e ? Date.UTC(+e[1], +e[2] - 1, +e[3]) - (e[4] ? 0 : 86400000) : start; // all-day DTEND is exclusive
    if (end < start) end = start;
    for (let t = start, i = 0; t <= end && i < 60; t += 86400000, i++) { const d = new Date(t); out.push(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${title}`); }
  }
  return out;
}

export function eventsFor(ev, y, m, d) { return [...(ev.byDate[key(y, m, d)] || []), ...(ev.yearly[`${pad(m + 1)}-${pad(d)}`] || [])]; }
