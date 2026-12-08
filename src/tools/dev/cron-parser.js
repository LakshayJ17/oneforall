import { h, input, field, select, checkbox, segmented } from '../../ui.js';
import { copyButton, card, muted, kids, debounce } from './_dev2-common.js';
import { parseCron, nextRuns, buildCron } from './_dev2-cron.js';

const EXAMPLES = [
  ['*/5 * * * *', 'Every 5 minutes'], ['0 * * * *', 'Every hour'], ['0 9 * * 1-5', 'Weekdays at 9:00'], ['30 2 * * *', 'Daily at 2:30'],
  ['0 0 1 * *', 'First of every month'], ['0 0 * * 0', 'Every Sunday at midnight'], ['0 9 1-7 * 1', '9:00 on day 1-7 or any Monday'], ['@daily', 'Alias: once a day'],
  ['0 0 12 ? * MON-FRI', 'Quartz: weekdays at noon'], ['0 0 0 L * ?', 'Quartz: last day of month'], ['cron(0 18 ? * MON-FRI *)', 'AWS: weekdays 18:00 UTC'], ['*/10 * * * * *', 'Every 10 seconds (6 fields)'],
];
const FIELD_NAMES = { second: 'Second', minute: 'Minute', hour: 'Hour', dom: 'Day of month', month: 'Month', dow: 'Day of week', year: 'Year' };
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export async function mount(root) {
  const { default: cronstrue } = await import('cronstrue');
  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  let zones = ['UTC', localTz];
  try { zones = [...new Set(['UTC', localTz, ...Intl.supportedValuesOf('timeZone')])]; } catch { /* older browsers */ }
  const st = { format: 'auto', tz: localTz, h24: true, count: 10 };

  const exprIn = input({ value: '0 9 * * 1-5', 'aria-label': 'Cron expression', spellcheck: 'false', autocomplete: 'off', style: { fontFamily: 'var(--mono)', fontSize: '18px', height: '48px' } });
  const descEl = h('div', { class: 'd2-big', style: { fontFamily: 'var(--font)' }, 'aria-live': 'polite' });
  const errEl = h('div', { class: 'dv-err', role: 'alert', hidden: true });
  const fieldsEl = h('div', {});
  const runsEl = h('div', { class: 'dv-list' });
  const fmtBadge = h('span', { class: 'dv-badge info' });

  function run() {
    const text = exprIn.value;
    try {
      const c = parseCron(text, st.format);
      errEl.hidden = true;
      fmtBadge.textContent = { unix: 'Unix cron (5 fields)', seconds: 'Cron with seconds (6 fields)', quartz: 'Quartz', aws: 'AWS EventBridge' }[c.format];
      if (c.reboot) { descEl.textContent = 'Once, when the system starts'; fieldsEl.replaceChildren(); runsEl.replaceChildren(muted('@reboot has no schedule: it runs once at startup.')); return; }
      let desc;
      try { desc = cronstrue.toString(c.forCronstrue.expr, { use24HourTimeFormat: st.h24, verbose: false, ...c.forCronstrue.opts }); } catch (e) { desc = 'Valid schedule'; }
      descEl.textContent = desc;
      const order = c.format === 'unix' ? ['minute', 'hour', 'dom', 'month', 'dow'] : c.format === 'aws' ? ['minute', 'hour', 'dom', 'month', 'dow', 'year'] : ['second', 'minute', 'hour', 'dom', 'month', 'dow', 'year'].filter((n) => n !== 'year' || c.normalized.split(' ').length === 7);
      const values = (n) => {
        const f = c.fields[n];
        if (f.any) return f.q ? 'no specific value' : 'every value';
        let vals = [...f.set].sort((a, b) => a - b).map((v) => (n === 'dow' ? DAY_NAMES[v] : n === 'month' ? new Date(2000, v - 1, 1).toLocaleString('en', { month: 'short' }) : String(v)));
        const sp = f.special.map((s) => ({ last: s.off ? `${s.off} days before the last day` : 'last day', lastWeekday: 'last weekday', nearestWeekday: `weekday nearest the ${s.day}`, lastDow: `last ${DAY_NAMES[s.dow]}`, nthDow: `${DAY_NAMES[s.dow]} #${s.nth}` }[s.t]));
        if (vals.length > 16) vals = [...vals.slice(0, 14), `... (${vals.length} values)`];
        return [...vals, ...sp].join(', ');
      };
      fieldsEl.replaceChildren(h('div', { style: { overflowX: 'auto' } }, h('table', { class: 'dv-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Field'), h('th', {}, 'Value'), h('th', {}, 'Matches'))),
        h('tbody', {}, order.map((n) => h('tr', {}, h('td', {}, FIELD_NAMES[n]), h('td', { class: 'dv-mono' }, c.fields[n].text), h('td', {}, values(n))))))));
      const runs = nextRuns(c, { tz: st.tz, count: st.count });
      const df = new Intl.DateTimeFormat(undefined, { timeZone: st.tz, weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: c.format === 'unix' || c.format === 'aws' ? undefined : '2-digit', hourCycle: st.h24 ? 'h23' : 'h12', timeZoneName: 'short' });
      const splitRun = (fmt, t) => { // date and time+zone as two unbreakable halves, so narrow screens wrap between them
        const parts = fmt.formatToParts(t); const k = parts.findIndex((p) => p.type === 'hour');
        const txt = (a) => a.map((p) => p.value).join('').replace(/^[\s,]+|[\s,]+$/g, '');
        return k > 0 ? [h('span', { class: 'd2-nowrap' }, txt(parts.slice(0, k))), ' ', h('span', { class: 'd2-nowrap' }, txt(parts.slice(k)))] : [fmt.format(t)];
      };
      const rel = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
      const relText = (ms) => { const s = (ms - Date.now()) / 1000; if (s < 90) return rel.format(Math.round(s), 'second'); if (s < 5400) return rel.format(Math.round(s / 60), 'minute'); if (s < 129600) return rel.format(Math.round(s / 3600), 'hour'); if (s < 86400 * 60) return rel.format(Math.round(s / 86400), 'day'); if (s < 86400 * 548) return rel.format(Math.round(s / 2629800), 'month'); return rel.format(Math.round(s / 31557600), 'year'); };
      runsEl.replaceChildren(...(runs.length ? runs.map((t, i) => h('div', { class: 'd2-row', 'data-run': new Date(t).toISOString() }, h('span', { class: 'd2-z', style: { width: '22px' } }, String(i + 1)), h('span', { class: 'dv-mono d2-grow' }, ...splitRun(df, t)), h('span', { class: 'dv-muted' }, relText(t))))
        : [muted('This schedule never runs again (no matching date in the next 100 years).')]));
    } catch (e) {
      errEl.textContent = e.message; errEl.hidden = false; descEl.textContent = ''; fieldsEl.replaceChildren(); runsEl.replaceChildren(); fmtBadge.textContent = 'Invalid';
    }
  }
  exprIn.addEventListener('input', debounce(run, 100));

  // ---- builder ----
  const b = { every: 'day', n: 1, minute: 0, hour: 9, days: [1, 2, 3, 4, 5], dom: 1, month: 1 };
  const builderBody = h('div', { class: 'd2-fields' });
  const num = (key, min, max, label) => field(label, input({ type: 'number', min, max, value: b[key], 'aria-label': label, oninput: (e) => { const v = Math.round(Number(e.target.value)); if (v >= min && v <= max) { b[key] = v; apply(); } } }));
  function apply() { exprIn.value = buildCron(b); st.format = 'auto'; fmtSel.value = 'auto'; run(); }
  function renderBuilder() {
    const parts = [];
    if (b.every === 'minute') parts.push(num('n', 1, 59, 'Every N minutes'));
    if (b.every === 'hour') parts.push(num('n', 1, 23, 'Every N hours'), num('minute', 0, 59, 'At minute'));
    if (['day', 'week', 'month', 'year'].includes(b.every)) parts.push(num('hour', 0, 23, 'Hour (0-23)'), num('minute', 0, 59, 'Minute'));
    if (b.every === 'day') parts.push(num('n', 1, 31, 'Every N days'));
    if (b.every === 'month') parts.push(num('dom', 1, 31, 'Day of month'), num('n', 1, 12, 'Every N months'));
    if (b.every === 'year') parts.push(num('dom', 1, 31, 'Day of month'), num('month', 1, 12, 'Month (1-12)'));
    builderBody.replaceChildren(...parts);
    daysRow.hidden = b.every !== 'week';
  }
  const daysRow = h('div', { class: 'd2-row' }, DAY_NAMES.map((d, i) => checkbox(d, b.days.includes(i), (on) => { b.days = on ? [...new Set([...b.days, i])].sort() : b.days.filter((x) => x !== i); apply(); })));
  const everySeg = segmented([['minute', 'Minutes'], ['hour', 'Hourly'], ['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly'], ['year', 'Yearly']], b.every, (v) => { b.every = v; b.n = 1; renderBuilder(); apply(); });

  const fmtSel = select([['auto', 'Detect automatically'], ['unix', 'Unix / Linux cron (5 fields)'], ['seconds', 'With seconds (6 fields)'], ['quartz', 'Quartz / Spring (6-7 fields)'], ['aws', 'AWS EventBridge (6 fields)']], st.format, (v) => { st.format = v; run(); });
  const tzSel = select(zones.map((z) => [z, z === localTz ? `${z} (your time zone)` : z]), st.tz, (v) => { st.tz = v; run(); });

  root.append(h('div', { class: 'd2-stack' },
    card(field('Cron expression', exprIn), h('div', { class: 'd2-row' }, fmtBadge, copyButton(() => exprIn.value, { variant: 'ghost', class: 'btn btn-ghost btn-sm' })), descEl, errEl,
      h('div', { class: 'd2-fields' }, field('Format', fmtSel), field('Time zone for run times', tzSel), field('Clock', segmented([['24', '24-hour'], ['12', '12-hour']], '24', (v) => { st.h24 = v === '24'; run(); })))),
    h('div', { class: 'dv-split' },
      card(h('h3', {}, 'Next 10 runs'), runsEl),
      card(h('h3', {}, 'Fields'), fieldsEl)),
    card(h('h3', {}, 'Build a schedule'), everySeg, builderBody, daysRow),
    card(h('h3', {}, 'Examples'), h('div', { class: 'd2-chips' }, EXAMPLES.map(([e, l]) => h('button', { type: 'button', class: 'd2-chip', onclick: () => { exprIn.value = e; st.format = 'auto'; fmtSel.value = 'auto'; run(); } }, h('code', {}, e), ` ${l}`))),
      muted('Syntax: * any · , list · - range · / step · ? no specific value · L last · W nearest weekday · # nth weekday (Quartz/AWS). In Unix cron, when both day-of-month and day-of-week are set, a day matching either one runs.'))));
  renderBuilder();
  run();
  void kids;
}
