// Calendar arithmetic on plain dates (no time zone, no DST): a date is {y, m, d} with m = 1-12. Pure logic.

export const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysInMonth = (y, m) => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];

/** Days since 1970-01-01 (proleptic Gregorian). */
export function toDays({ y, m, d }) {
  // Howard Hinnant's days_from_civil
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
export function fromDays(z) {
  z += 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d };
}

export const parseISO = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  if (!m) return null;
  const dt = { y: +m[1], m: +m[2], d: +m[3] };
  return dt.m >= 1 && dt.m <= 12 && dt.d >= 1 && dt.d <= daysInMonth(dt.y, dt.m) ? dt : null;
};
export const toISO = ({ y, m, d }) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
export const cmp = (a, b) => toDays(a) - toDays(b);
/** 0 = Sunday ... 6 = Saturday */
export const weekday = (dt) => (((toDays(dt) + 4) % 7) + 7) % 7;
export const today = () => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() }; };

/** Add months, clamping the day to the end of the month (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(dt, n) {
  const t = dt.y * 12 + (dt.m - 1) + n;
  const y = Math.floor(t / 12), m = t - y * 12 + 1;
  return { y, m, d: Math.min(dt.d, daysInMonth(y, m)) };
}
export const addDays = (dt, n) => fromDays(toDays(dt) + n);
/** Years and months first (with end-of-month clamping), then weeks and days. */
export function addDuration(dt, { years = 0, months = 0, weeks = 0, days = 0 }, sign = 1) {
  return addDays(addMonths(dt, sign * (years * 12 + months)), sign * (weeks * 7 + days));
}

/**
 * Calendar difference between two dates as whole years, months and days (a ≤ b assumed; swapped otherwise).
 * Counts forward from `a`: the largest number of whole months m with a + m months ≤ b, then leftover days.
 */
export function diffYMD(a, b) {
  let sign = 1;
  if (cmp(a, b) > 0) { [a, b] = [b, a]; sign = -1; }
  let months = (b.y - a.y) * 12 + (b.m - a.m);
  if (cmp(addMonths(a, months), b) > 0) months -= 1;
  const days = toDays(b) - toDays(addMonths(a, months));
  const total = toDays(b) - toDays(a);
  return { sign, years: Math.floor(months / 12), months: months % 12, days, totalMonths: months, totalDays: total, totalWeeks: Math.floor(total / 7), weekRemainder: total % 7 };
}

/** ISO-8601 week number and week-year. */
export function isoWeek(dt) {
  const wd = (weekday(dt) + 6) % 7; // Mon = 0
  const thursday = addDays(dt, 3 - wd);
  const jan1 = { y: thursday.y, m: 1, d: 1 };
  return { week: Math.floor((toDays(thursday) - toDays(jan1)) / 7) + 1, year: thursday.y };
}
export const dayOfYear = (dt) => toDays(dt) - toDays({ y: dt.y, m: 1, d: 1 }) + 1;

/**
 * Working days between a and b. `weekend` = array of weekday numbers that are off (default Sat+Sun),
 * `holidays` = Set of ISO strings. includeStart / includeEnd choose the endpoints (default: start excluded, end included,
 * i.e. the same convention as "days between").
 */
export function workingDays(a, b, { weekend = [0, 6], holidays = new Set(), includeStart = false, includeEnd = true } = {}) {
  let sign = 1;
  if (cmp(a, b) > 0) { [a, b] = [b, a]; sign = -1; }
  let from = toDays(a) + (includeStart ? 0 : 1), to = toDays(b) - (includeEnd ? 0 : 1);
  if (to < from) return 0;
  const n = to - from + 1;
  const off = new Set(weekend);
  // whole weeks + remainder
  const perWeek = 7 - off.size;
  let count = Math.floor(n / 7) * perWeek;
  for (let i = 0, z = from + Math.floor(n / 7) * 7; i < n % 7; i++, z++) if (!off.has((((z + 4) % 7) + 7) % 7)) count++;
  for (const hISO of holidays) {
    const hd = parseISO(hISO); if (!hd) continue;
    const z = toDays(hd);
    if (z >= from && z <= to && !off.has(weekday(hd))) count--;
  }
  return sign * count;
}

/** Add n working days (n may be negative). Day 0 is the start date itself, which is not counted. */
export function addWorkingDays(dt, n, { weekend = [0, 6], holidays = new Set() } = {}) {
  const off = new Set(weekend);
  if (off.size >= 7) return dt;
  let z = toDays(dt), left = Math.abs(n);
  const step = n < 0 ? -1 : 1;
  while (left > 0) {
    z += step;
    const d = fromDays(z);
    if (!off.has(weekday(d)) && !holidays.has(toISO(d))) left--;
  }
  return fromDays(z);
}

/** Age facts for a birth date as of `on`. A Feb 29 birthday is counted on Feb 28 in non-leap years (same clamp rule as addMonths). */
export function age(birth, on) {
  if (cmp(birth, on) > 0) return null;
  const diff = diffYMD(birth, on);
  // next birthday strictly after `on` unless today is the birthday
  let nb = addMonths(birth, (diff.years) * 12);
  const isBirthday = cmp(nb, on) === 0;
  if (!isBirthday) nb = addMonths(birth, (diff.years + 1) * 12);
  const untilNext = isBirthday ? 0 : toDays(nb) - toDays(on);
  return { ...diff, isBirthday, nextBirthday: nb, daysToNext: untilNext, turning: isBirthday ? diff.years : diff.years + 1,
    bornWeekday: weekday(birth), nextWeekday: weekday(nb) };
}

const ZODIAC = [[1, 20, 'Capricorn'], [2, 19, 'Aquarius'], [3, 21, 'Pisces'], [4, 20, 'Aries'], [5, 21, 'Taurus'], [6, 21, 'Gemini'], [7, 23, 'Cancer'],
  [8, 23, 'Leo'], [9, 23, 'Virgo'], [10, 23, 'Libra'], [11, 22, 'Scorpio'], [12, 22, 'Sagittarius'], [13, 1, 'Capricorn']];
export const zodiac = ({ m, d }) => ZODIAC.find(([zm, zd]) => m < zm || (m === zm && d < zd))[2];
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
