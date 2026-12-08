// Cron expression parsing and next-run calculation (Unix 5-field, 6-field with seconds, Quartz, AWS EventBridge). Pure functions.

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
export const ALIASES = {
  '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *',
};

const FIELD = {
  second: { min: 0, max: 59, label: 'second' }, minute: { min: 0, max: 59, label: 'minute' }, hour: { min: 0, max: 23, label: 'hour' },
  dom: { min: 1, max: 31, label: 'day of month' }, month: { min: 1, max: 12, label: 'month' }, dow: { min: 0, max: 7, label: 'day of week' },
  year: { min: 1970, max: 2199, label: 'year' },
};

function num(tok, name, sundayOne) {
  const f = FIELD[name];
  let t = tok.toUpperCase();
  if (name === 'month' && MONTHS.includes(t)) return MONTHS.indexOf(t) + 1;
  if (name === 'dow' && DAYS.includes(t)) return DAYS.indexOf(t); // 0 = Sunday (internal)
  if (!/^\d+$/.test(t)) throw new Error(`"${tok}" is not valid in the ${f.label} field.`);
  let n = Number(t);
  if (name === 'dow') {
    if (sundayOne) { if (n < 1 || n > 7) throw new Error(`Day of week must be 1–7 (1 = Sunday) in this format, got ${n}.`); return n - 1; }
    if (n < 0 || n > 7) throw new Error(`Day of week must be 0–7, got ${n}.`);
    return n % 7;
  }
  if (n < f.min || n > f.max) throw new Error(`${f.label[0].toUpperCase()}${f.label.slice(1)} must be ${f.min}–${f.max}, got ${n}.`);
  return n;
}

/** Parse one field into {any, set:Set<number>, special:[...]} */
function parseField(text, name, sundayOne) {
  const f = FIELD[name];
  const out = { text, any: false, set: new Set(), special: [] };
  const lo = name === 'dow' ? 0 : f.min; const hi = name === 'dow' ? 6 : f.max;
  if (text === '*' || text === '?') { out.any = true; out.q = text === '?'; return out; }
  if (text === '') throw new Error(`The ${f.label} field is empty.`);
  for (const part of text.split(',')) {
    if (part === '') throw new Error(`Empty list item in the ${f.label} field.`);
    const up = part.toUpperCase();
    if (name === 'dom') {
      if (up === 'L') { out.special.push({ t: 'last', off: 0 }); continue; }
      let m = /^L-(\d+)$/.exec(up); if (m) { out.special.push({ t: 'last', off: Number(m[1]) }); continue; }
      if (up === 'LW' || up === 'WL') { out.special.push({ t: 'lastWeekday' }); continue; }
      m = /^(\d+)W$/.exec(up); if (m) { out.special.push({ t: 'nearestWeekday', day: num(m[1], 'dom') }); continue; }
    }
    if (name === 'dow') {
      let m = /^([A-Z0-9]+)L$/.exec(up); if (m && up !== 'L') { out.special.push({ t: 'lastDow', dow: num(m[1], 'dow', sundayOne) }); continue; }
      if (up === 'L') { out.set.add(6); continue; }
      m = /^([A-Z0-9]+)#(\d)$/.exec(up);
      if (m) { const nth = Number(m[2]); if (nth < 1 || nth > 5) throw new Error('The number after # must be 1–5.'); out.special.push({ t: 'nthDow', dow: num(m[1], 'dow', sundayOne), nth }); continue; }
    }
    const [range, stepText, extra] = part.split('/');
    if (extra !== undefined) throw new Error(`Too many "/" in "${part}".`);
    let step = 1;
    if (stepText !== undefined) {
      if (!/^\d+$/.test(stepText) || Number(stepText) === 0) throw new Error(`Step "${stepText}" in the ${f.label} field must be a positive number.`);
      step = Number(stepText);
    }
    let a; let b;
    if (range === '*' || range === '?') { a = lo; b = hi; } else if (range.includes('-')) {
      const [x, y, z] = range.split('-');
      if (z !== undefined || x === '' || y === '') throw new Error(`"${range}" is not a valid range in the ${f.label} field.`);
      a = num(x, name, sundayOne); b = num(y, name, sundayOne);
      if (name === 'dow' && !sundayOne && /^7$/.test(y)) b = 7; // "5-7" means Fri–Sun
    } else { a = num(range, name, sundayOne); b = stepText !== undefined ? hi : a; }
    if (a > b) {
      if (name === 'year') throw new Error(`Range "${range}" is backwards.`);
      // wrap-around, e.g. FRI-MON or 22-2
      for (let i = a; i <= hi; i += step) out.set.add(name === 'dow' ? i % 7 : i);
      const start = lo + ((step - ((hi - a + 1) % step)) % step);
      for (let i = start; i <= b; i += step) out.set.add(name === 'dow' ? i % 7 : i);
    } else for (let i = a; i <= b; i += step) out.set.add(name === 'dow' ? i % 7 : i);
  }
  return out;
}

/**
 * format: 'auto' | 'unix' | 'seconds' | 'quartz' | 'aws'
 * Returns { format, fields:{second,minute,hour,dom,month,dow,year}, normalized, forCronstrue:{expr, opts} }
 */
export function parseCron(input, format = 'auto') {
  let expr = input.trim().replace(/\s+/g, ' ');
  if (!expr) throw new Error('Enter a cron expression.');
  let reboot = false;
  if (expr.startsWith('@')) {
    const a = expr.toLowerCase();
    if (a === '@reboot') reboot = true;
    else if (ALIASES[a]) { expr = ALIASES[a]; format = 'unix'; } else throw new Error(`Unknown alias "${expr}". Known: ${Object.keys(ALIASES).join(', ')}, @reboot.`);
  }
  if (reboot) return { format: 'unix', reboot: true, normalized: '@reboot' };
  // AWS wrapper: cron(...)
  const aws = /^cron\((.*)\)$/i.exec(expr);
  if (aws) { expr = aws[1].trim(); format = 'aws'; }
  const parts = expr.split(' ');
  if (format === 'auto') {
    if (parts.length === 5) format = 'unix';
    else if (parts.length === 7) format = 'quartz';
    else if (parts.length === 6) {
      const hasQuartz = /[?LW#]/i.test(parts[3]) || /[?L#]/i.test(parts[5]);
      const yearLast = /^(\*|[\d,\-/*]*\d{4}[\d,\-/*]*)$/.test(parts[5]) && parts[5] !== '*' ? true : false;
      if (yearLast || parts[2] === '?' || parts[4] === '?') format = 'aws';
      else format = hasQuartz ? 'quartz' : 'seconds';
    } else throw new Error(`A cron expression has 5 fields (or 6–7 with seconds/year); this one has ${parts.length}.`);
  }
  const need = { unix: [5], seconds: [6], quartz: [6, 7], aws: [6] }[format];
  if (!need.includes(parts.length)) throw new Error(`${{ unix: 'Unix cron', seconds: 'Cron with seconds', quartz: 'Quartz', aws: 'AWS EventBridge' }[format]} needs ${need.join(' or ')} fields; this expression has ${parts.length}.`);
  let names;
  if (format === 'unix') names = ['minute', 'hour', 'dom', 'month', 'dow'];
  else if (format === 'seconds') names = ['second', 'minute', 'hour', 'dom', 'month', 'dow'];
  else if (format === 'quartz') names = ['second', 'minute', 'hour', 'dom', 'month', 'dow', 'year'].slice(0, parts.length);
  else names = ['minute', 'hour', 'dom', 'month', 'dow', 'year'];
  const sundayOne = format === 'quartz' || format === 'aws';
  const fields = {};
  names.forEach((n, i) => {
    if (parts[i].includes('?') && n !== 'dom' && n !== 'dow') throw new Error(`"?" is only allowed in the day-of-month and day-of-week fields.`);
    if ((format === 'unix' || format === 'seconds') && parts[i] === '?') { /* tolerated as * */ }
    fields[n] = parseField(parts[i], n, sundayOne);
  });
  if (!fields.second) fields.second = { text: '0', any: false, set: new Set([0]), special: [] };
  if (!fields.year) fields.year = { text: '*', any: true, set: new Set(), special: [] };
  if (sundayOne) {
    const dq = fields.dom.q; const wq = fields.dow.q;
    if (format === 'aws' && !dq && !wq) throw new Error('AWS cron needs "?" in either day-of-month or day-of-week.');
    if (format === 'quartz' && !dq && !wq && !(fields.dom.any || fields.dow.any)) throw new Error('Quartz does not support specifying both day-of-month and day-of-week; use "?" in one of them.');
  }
  // cronstrue input
  let cs = parts.join(' ');
  if (format === 'aws') cs = `0 ${cs}`;
  return { format, fields, normalized: parts.join(' '), forCronstrue: { expr: cs, opts: { dayOfWeekStartIndexZero: !sundayOne } } };
}

const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m 1-based
const dowOf = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();

function domSpecialMatch(sp, y, m, d) {
  const last = dim(y, m);
  if (sp.t === 'last') return d === last - sp.off;
  if (sp.t === 'lastWeekday') { let x = last; while ([0, 6].includes(dowOf(y, m, x))) x--; return d === x; }
  if (sp.t === 'nearestWeekday') {
    let x = Math.min(sp.day, last); const w = dowOf(y, m, x);
    if (w === 6) x = x > 1 ? x - 1 : x + 2; else if (w === 0) x = x < last ? x + 1 : x - 2;
    return d === x;
  }
  return false;
}
function dowSpecialMatch(sp, y, m, d) {
  const w = dowOf(y, m, d);
  if (w !== sp.dow) return false;
  if (sp.t === 'lastDow') return d + 7 > dim(y, m);
  if (sp.t === 'nthDow') return Math.ceil(d / 7) === sp.nth;
  return false;
}

export function dayMatches(c, y, m, d) {
  const f = c.fields;
  if (!f.year.any && !f.year.set.has(y)) return false;
  if (!f.month.any && !f.month.set.has(m)) return false;
  const domOk = f.dom.any || f.dom.set.has(d) || f.dom.special.some((s) => domSpecialMatch(s, y, m, d));
  const dowOk = f.dow.any || f.dow.set.has(dowOf(y, m, d)) || f.dow.special.some((s) => dowSpecialMatch(s, y, m, d));
  // Classic cron: when both day fields are restricted, a day matching either one runs.
  const domStar = f.dom.text.startsWith('*') || f.dom.text === '?';
  const dowStar = f.dow.text.startsWith('*') || f.dow.text === '?';
  if ((c.format === 'unix' || c.format === 'seconds') && !domStar && !dowStar) return domOk || dowOk;
  return domOk && dowOk;
}

// ---- time zones ----
const fmtCache = new Map();
function tzParts(ms, tz) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    fmtCache.set(tz, f);
  }
  const o = {};
  for (const p of f.formatToParts(new Date(ms))) if (p.type !== 'literal') o[p.type] = Number(p.value);
  return o;
}
const tzOffset = (ms, tz) => { const p = tzParts(ms, tz); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000; };

/** Wall-clock time in tz → epoch ms. Returns null when that local time does not exist (DST gap). */
export function wallToUtc(y, m, d, hh, mm, ss, tz) {
  const guess = Date.UTC(y, m - 1, d, hh, mm, ss);
  if (tz === 'UTC') return guess;
  const cands = new Set([guess - tzOffset(guess, tz), guess - tzOffset(guess - 86400000, tz), guess - tzOffset(guess + 86400000, tz)]);
  const ok = [...cands].filter((t) => { const p = tzParts(t, tz); return p.year === y && p.month === m && p.day === d && p.hour === hh && p.minute === mm && p.second === ss; });
  return ok.length ? Math.min(...ok) : null;
}

const sorted = (f, lo, hi) => { if (f.any) { const a = []; for (let i = lo; i <= hi; i++) a.push(i); return a; } return [...f.set].sort((a, b) => a - b); };

/** Next `count` run times (epoch ms) strictly after `from`. */
export function nextRuns(c, { tz = 'UTC', from = Date.now(), count = 10, maxYears = 100 } = {}) {
  if (c.reboot) return [];
  const out = [];
  const secs = sorted(c.fields.second, 0, 59); const mins = sorted(c.fields.minute, 0, 59); const hours = sorted(c.fields.hour, 0, 23);
  const start = tzParts(from, tz);
  let y = start.year; let m = start.month; let d = start.day;
  const endYear = y + maxYears;
  while (y <= endYear && out.length < count) {
    if (!c.fields.year.any && !c.fields.year.set.has(y)) {
      const later = [...c.fields.year.set].filter((x) => x > y);
      if (!later.length) break;
      y = Math.min(...later); m = 1; d = 1; continue;
    }
    if (!c.fields.month.any && !c.fields.month.set.has(m)) { m++; d = 1; if (m > 12) { m = 1; y++; } continue; }
    if (dayMatches(c, y, m, d)) {
      // On a day with a clock change, times inside the skipped hour run right after the jump (as cron does),
      // so the day's run times can come out of order: collect, sort and de-duplicate them.
      const dayStart = Date.UTC(y, m - 1, d);
      const shifted = tz !== 'UTC' && tzOffset(dayStart - 43200000, tz) !== tzOffset(dayStart + 129600000, tz);
      const small = secs.length * mins.length * hours.length <= 6000;
      const dayRuns = [];
      let last = out.length ? out[out.length - 1] : from;
      for (const hh of hours) {
        for (const mm of mins) {
          for (const ss of secs) {
            let t = wallToUtc(y, m, d, hh, mm, ss, tz);
            if (t == null) t = Date.UTC(y, m - 1, d, hh, mm, ss) - tzOffset(dayStart - 43200000, tz);
            if (shifted && small) { dayRuns.push(t); continue; }
            if (t > last) { out.push(t); last = t; if (out.length >= count) return out; }
          }
        }
      }
      if (dayRuns.length) {
        dayRuns.sort((p, q) => p - q);
        for (const t of dayRuns) if (t > last) { out.push(t); last = t; if (out.length >= count) return out; }
      }
    }
    d++;
    if (d > dim(y, m)) { d = 1; m++; if (m > 12) { m = 1; y++; } }
  }
  return out;
}

/** Build an expression from simple builder choices. */
export function buildCron(b) {
  const pad = (x) => String(x);
  switch (b.every) {
    case 'minute': return b.n > 1 ? `*/${b.n} * * * *` : '* * * * *';
    case 'hour': return `${pad(b.minute)} ${b.n > 1 ? `*/${b.n}` : '*'} * * *`;
    case 'day': return `${pad(b.minute)} ${pad(b.hour)} ${b.n > 1 ? `*/${b.n}` : '*'} * *`;
    case 'week': return `${pad(b.minute)} ${pad(b.hour)} * * ${b.days.length ? b.days.join(',') : '*'}`;
    case 'month': return `${pad(b.minute)} ${pad(b.hour)} ${b.dom} ${b.n > 1 ? `*/${b.n}` : '*'} *`;
    case 'year': return `${pad(b.minute)} ${pad(b.hour)} ${b.dom} ${b.month} *`;
    default: return '* * * * *';
  }
}
