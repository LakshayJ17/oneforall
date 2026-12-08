import { h, select, field, input, button } from '../../ui.js';
import { head, kvRow, debounce, kids } from './_dev-common.js';

/** Offset (minutes, east-positive) of `tz` at instant `ms`. */
export function tzOffset(ms, tz) {
  const dtf = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p = Object.fromEntries(dtf.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return Math.round((asUTC - Math.floor(ms / 1000) * 1000) / 60000);
}
const pad = (n, l = 2) => String(Math.abs(n)).padStart(l, '0');
const offStr = (m, colon = true) => `${m >= 0 ? '+' : '-'}${pad(Math.floor(Math.abs(m) / 60))}${colon ? ':' : ''}${pad(Math.abs(m) % 60)}`;

/** Wall-clock parts in tz. */
function parts(ms, tz) {
  const dtf = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', weekday: 'short', year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p = Object.fromEntries(dtf.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const num = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { ...p, y: +num.year, mo: +num.month, d: +num.day, hour: pad(+p.hour % 24) };
}

export function isoInTz(ms, tz) {
  const off = tzOffset(ms, tz);
  const w = new Date(ms + off * 60000);
  const msPart = w.getUTCMilliseconds();
  return `${w.getUTCFullYear()}-${pad(w.getUTCMonth() + 1)}-${pad(w.getUTCDate())}T${pad(w.getUTCHours())}:${pad(w.getUTCMinutes())}:${pad(w.getUTCSeconds())}${msPart ? `.${pad(msPart, 3)}` : ''}${off === 0 && tz === 'UTC' ? 'Z' : offStr(off)}`;
}
export function rfc2822(ms, tz) {
  const p = parts(ms, tz);
  return `${p.weekday}, ${p.day} ${p.month} ${p.year} ${p.hour}:${p.minute}:${p.second} ${offStr(tzOffset(ms, tz), false)}`;
}

/** Convert wall-clock time in tz to epoch ms (handles DST by iterating). */
export function wallToEpoch(y, mo, d, hh, mm, ss, tz) {
  const guess = Date.UTC(y, mo - 1, d, hh, mm, ss);
  let t = guess - tzOffset(guess, tz) * 60000;
  t = guess - tzOffset(t, tz) * 60000;
  return t;
}

/**
 * Parse user input → { ms (Number), ns (BigInt), unit }.
 * Integers are read as seconds/ms/µs/ns by digit count (10/13/16/19); anything else goes through Date parsing.
 */
export function parseInput(s, forcedUnit = 'auto') {
  const t = s.trim();
  if (!t) return null;
  if (/^-?\d+(\.\d+)?$/.test(t)) {
    const [intPart, frac = ''] = t.replace('-', '').split('.');
    const neg = t.startsWith('-');
    let unit = forcedUnit;
    if (unit === 'auto') { const n = intPart.length; unit = n <= 11 ? 's' : n <= 14 ? 'ms' : n <= 17 ? 'us' : 'ns'; }
    const mult = { s: 9, ms: 6, us: 3, ns: 0 }[unit];
    let ns = BigInt(intPart) * 10n ** BigInt(mult) + BigInt((frac + '0'.repeat(9)).slice(0, mult) || '0');
    if (neg) ns = -ns;
    const ms = Number(ns / 1000000n);
    if (!Number.isFinite(ms) || Math.abs(ms) > 8.64e15) throw new Error('That timestamp is outside the range JavaScript dates support (±275,000 years).');
    return { ms, ns, unit };
  }
  const ms = Date.parse(t);
  if (Number.isNaN(ms)) throw new Error('Could not understand that date. Try ISO 8601 (2026-12-07T10:30:00Z), RFC 2822, or a Unix timestamp.');
  return { ms, ns: BigInt(ms) * 1000000n, unit: 'date' };
}

export function relative(ms, now = Date.now()) {
  const diff = ms - now;
  const abs = Math.abs(diff);
  const units = [['year', 31557600000], ['month', 2629800000], ['week', 604800000], ['day', 86400000], ['hour', 3600000], ['minute', 60000], ['second', 1000]];
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  for (const [u, n] of units) if (abs >= n || u === 'second') return rtf.format(Math.round(diff / n), u);
  return '';
}

function isoWeek(y, mo, d) {
  const date = new Date(Date.UTC(y, mo - 1, d));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return { week: Math.ceil(((date - yStart) / 86400000 + 1) / 7), year: date.getUTCFullYear() };
}

export function diffBreakdown(a, b) {
  const [x, y] = a <= b ? [a, b] : [b, a];
  const X = new Date(x); const Y = new Date(y);
  // Add whole months to the start (clamping the day, e.g. Jan 31 + 1 month = Feb 29) without passing the end.
  const addMonths = (n) => {
    const yy = X.getUTCFullYear(); const mm = X.getUTCMonth() + n;
    const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
    return Date.UTC(yy, mm, Math.min(X.getUTCDate(), last), X.getUTCHours(), X.getUTCMinutes(), X.getUTCSeconds(), X.getUTCMilliseconds());
  };
  let months = (Y.getUTCFullYear() - X.getUTCFullYear()) * 12 + (Y.getUTCMonth() - X.getUTCMonth());
  while (months > 0 && addMonths(months) > y) months--;
  let rest = y - addMonths(months);
  const days = Math.floor(rest / 86400000); rest -= days * 86400000;
  const hours = Math.floor(rest / 3600000); rest -= hours * 3600000;
  const minutes = Math.floor(rest / 60000); rest -= minutes * 60000;
  return { years: Math.floor(months / 12), months: months % 12, days, hours, minutes, seconds: Math.floor(rest / 1000) };
}

export async function mount(root) {
  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  let zones = ['UTC'];
  try { zones = Intl.supportedValuesOf('timeZone'); if (!zones.includes('UTC')) zones.unshift('UTC'); } catch { zones = ['UTC', localTz]; }
  if (!zones.includes(localTz)) zones.push(localTz);
  const st = { tz: localTz, unit: 'auto' };

  // Live clock
  const nowS = h('div', { class: 'dv-now' });
  const nowMs = h('div', { class: 'dv-muted dv-mono' });
  const tick = () => { const n = Date.now(); nowS.textContent = Math.floor(n / 1000); nowMs.textContent = `${n} ms · ${new Date(n).toISOString()}`; };
  tick();
  const timer = setInterval(tick, 250);

  // Timestamp → date
  const tsIn = input({ placeholder: 'e.g. 1765101600, 1765101600000, 2026-12-07T10:00:00Z', style: { fontFamily: 'var(--mono)', fontSize: '15px' }, 'aria-label': 'Timestamp or date' });
  const tsOut = h('div', { class: 'dv-list' });
  const tzSel = select(zones.map((z) => [z, z.replace(/_/g, ' ')]), st.tz, (v) => { st.tz = v; convert(); fromWall(); });
  function convert() {
    let r;
    try { r = parseInput(tsIn.value, st.unit); } catch (e) { tsOut.replaceChildren(h('div', { class: 'dv-err' }, `✗ ${e.message}`)); return; }
    if (!r) { tsOut.replaceChildren(); return; }
    const { ms, ns } = r;
    const p = parts(ms, st.tz);
    const wk = isoWeek(p.y, p.mo, p.d);
    const doy = Math.round((Date.UTC(p.y, p.mo - 1, p.d) - Date.UTC(p.y, 0, 1)) / 86400000) + 1;
    const fmtLong = new Intl.DateTimeFormat(undefined, { timeZone: st.tz, dateStyle: 'full', timeStyle: 'long' }).format(new Date(ms));
    tsOut.replaceChildren(...kids(
      r.unit !== 'date' ? h('div', { class: 'dv-muted' }, `Read as ${{ s: 'seconds', ms: 'milliseconds', us: 'microseconds', ns: 'nanoseconds' }[r.unit]} since 1970-01-01 UTC`) : null,
      kvRow(`In ${st.tz}`, fmtLong),
      kvRow('ISO 8601 (UTC)', new Date(ms).toISOString()),
      kvRow(`ISO 8601 (${st.tz})`, isoInTz(ms, st.tz)),
      kvRow('RFC 2822', rfc2822(ms, st.tz)),
      kvRow('Relative', relative(ms)),
      kvRow('Unix seconds', String(ns / 1000000000n) + (ns % 1000000000n && ns >= 0n ? `.${String(ns % 1000000000n).padStart(9, '0').replace(/0+$/, '')}` : '')),
      kvRow('Milliseconds', String(ns / 1000000n)),
      kvRow('Microseconds', String(ns / 1000n)),
      kvRow('Nanoseconds', String(ns)),
      kvRow('Day of year / ISO week', `Day ${doy} · Week ${wk.week} of ${wk.year}`, { copy: false })));
  }
  tsIn.addEventListener('input', debounce(convert, 150));

  // Date → timestamp
  const wallIn = h('input', { type: 'datetime-local', class: 'input', step: '1', 'aria-label': 'Date and time' });
  const wallOut = h('div', { class: 'dv-list' });
  function fromWall() {
    const v = wallIn.value;
    if (!v) { wallOut.replaceChildren(); return; }
    const m = /^(\d{4,})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d))?/.exec(v);
    if (!m) return;
    const ms = wallToEpoch(+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] || 0), st.tz);
    wallOut.replaceChildren(kvRow('Unix seconds', String(Math.floor(ms / 1000))), kvRow('Milliseconds', String(ms)), kvRow('ISO 8601 (UTC)', new Date(ms).toISOString()));
  }
  wallIn.addEventListener('input', fromWall);

  // Difference
  const dA = h('input', { type: 'datetime-local', class: 'input', step: '1', 'aria-label': 'Start' });
  const dB = h('input', { type: 'datetime-local', class: 'input', step: '1', 'aria-label': 'End' });
  const diffOut = h('div', { class: 'dv-list' });
  function diff() {
    if (!dA.value || !dB.value) { diffOut.replaceChildren(); return; }
    const a = Date.parse(`${dA.value}${dA.value.length === 16 ? ':00' : ''}Z`);
    const b = Date.parse(`${dB.value}${dB.value.length === 16 ? ':00' : ''}Z`);
    const d = diffBreakdown(a, b);
    const tot = Math.abs(b - a);
    const parts2 = [['year', d.years], ['month', d.months], ['day', d.days], ['hour', d.hours], ['minute', d.minutes], ['second', d.seconds]].filter(([, v]) => v).map(([u, v]) => `${v} ${u}${v > 1 ? 's' : ''}`);
    diffOut.replaceChildren(kvRow('Difference', parts2.join(', ') || '0 seconds'),
      kvRow('Total days', (tot / 86400000).toLocaleString(undefined, { maximumFractionDigits: 4 })),
      kvRow('Total hours', (tot / 3600000).toLocaleString(undefined, { maximumFractionDigits: 3 })),
      kvRow('Total seconds', String(tot / 1000)));
  }
  dA.addEventListener('input', diff);
  dB.addEventListener('input', diff);

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'dv-card' }, head('Current Unix time', button('Use now', () => { tsIn.value = String(Math.floor(Date.now() / 1000)); convert(); }, { variant: 'secondary', iconName: 'Clock' })), nowS, nowMs),
    h('div', { class: 'dv-card' },
      head('Timestamp or date → readable'),
      h('div', { class: 'dv-opts' }, h('div', { style: { flex: '1', minWidth: '260px' } }, tsIn),
        field('Unit', select([['auto', 'Auto-detect'], ['s', 'Seconds'], ['ms', 'Milliseconds'], ['us', 'Microseconds'], ['ns', 'Nanoseconds']], st.unit, (v) => { st.unit = v; convert(); })),
        field('Time zone', tzSel)),
      tsOut),
    h('div', { class: 'dv-card' }, head('Date → timestamp'), h('div', { class: 'dv-muted' }, 'Interpreted in the selected time zone above.'), wallIn, wallOut),
    h('div', { class: 'dv-card' }, head('Time between two dates (UTC)'), h('div', { class: 'grid2' }, field('From', dA), field('To', dB)), diffOut)));
  tsIn.value = String(Math.floor(Date.now() / 1000));
  convert();
  return () => clearInterval(timer);
}
