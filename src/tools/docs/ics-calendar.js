// Calendar File (ICS) Maker & Viewer: create events with recurrence and reminders, view .ics files (list + month grid),
// and convert ICS ⇄ CSV / Excel.
import { h, field, select, input, checkbox, button, dropzone, results, createStatus, errorMessage, presetStore, icon } from '../../ui.js';
import { parseIcs, writeIcs, expandStarts, describeRrule, eventsToRows, rowsToEvents, newUid, partsToDate, dateToParts, DAYS, isValidTz } from './_files-ics.js';
import { detectEncoding, parseCsv, toCsv, tabs, presetTo, put } from './_files-common.js';
import { getXLSX } from './_docs-sheet.js';

const pad = (n) => String(n).padStart(2, '0');
const dStr = (p) => `${String(p.y).padStart(4, '0')}-${pad(p.m)}-${pad(p.d)}`;
const tStr = (p) => `${pad(p.hh || 0)}:${pad(p.mm || 0)}`;
const fromInputs = (d, t) => { const [y, m, dd] = d.split('-').map(Number); const [hh, mm] = (t || '00:00').split(':').map(Number); return { y, m, d: dd, hh: hh || 0, mm: mm || 0, ss: 0, hasTime: !!t }; };
const LOCAL_TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } })();
const ZONES = (() => { let z = []; try { z = Intl.supportedValuesOf('timeZone'); } catch { z = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Asia/Kolkata', 'Asia/Tokyo', 'Asia/Shanghai', 'Australia/Sydney']; } return [...new Set([LOCAL_TZ, 'UTC', ...z])]; })();
const fmtWhen = (e, startDate) => {
  const s = startDate ? dateToParts(startDate) : e.start;
  const dur = +partsToDate(e.end || e.start) - +partsToDate(e.start);
  const en = dateToParts(new Date(+partsToDate(s) + dur));
  const dl = (p) => new Date(Date.UTC(p.y, p.m - 1, p.d)).toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
  if (e.allDay) { const last = dateToParts(new Date(+partsToDate(en) - 86400000)); return dStr(last) === dStr(s) || +partsToDate(last) < +partsToDate(s) ? dl(s) : `${dl(s)} - ${dl(last)}`; }
  return `${dl(s)}, ${tStr(s)} - ${dStr(en) === dStr(s) ? '' : `${dl(en)}, `}${tStr(en)}${e.tzid ? ` (${e.tzid})` : ''}`;
};

async function readFile(file) {
  const name = file.name.toLowerCase();
  if (/\.(xlsx|xls|ods)$/.test(name)) {
    const XLSX = await getXLSX();
    const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
    return { ...rowsToEvents(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }), LOCAL_TZ), name: '' };
  }
  const { text } = detectEncoding(new Uint8Array(await file.arrayBuffer()));
  if (/BEGIN:VCALENDAR/i.test(text.slice(0, 3000)) || /\.(ics|ical|ifb|vcs)$/.test(name)) { const c = parseIcs(text); return { events: c.events, skipped: [], name: c.name, todos: c.todos }; }
  return { ...rowsToEvents(parseCsv(text), LOCAL_TZ), name: '' };
}

export async function mount(root) {
  const status = createStatus();
  let events = [];
  let calName = '';
  let view = 'list';
  let editing = null; // index or null
  const now = new Date();
  let month = { y: now.getFullYear(), m: now.getMonth() + 1 };
  const outFmt = presetTo(presetStore, ['ics', 'csv', 'xlsx'], 'ics');
  const listBox = h('div', {}); const formBox = h('div', {}); const outBox = h('div', {});
  const drop = dropzone({ accept: '.ics,.ical,.vcs,.csv,.tsv,.xlsx,.xls,.ods,text/calendar,text/csv', multiple: true, compact: true, label: 'Open .ics, CSV or Excel files', onFiles: importFiles });
  root.append(h('div', { class: 'fx-wrap' }, drop, status.el, h('div', { class: 'fx-cols wide-side' }, h('div', { class: 'stack' }, listBox, outBox), formBox)));

  async function importFiles(files) {
    status.busy('Reading...');
    const msgs = []; let added = 0;
    for (const f of files) {
      try {
        const r = await readFile(f);
        events.push(...r.events); added += r.events.length;
        if (r.name && !calName) calName = r.name;
        if (r.skipped && r.skipped.length) msgs.push(`${f.name}: skipped ${r.skipped.length} row(s): ${r.skipped.slice(0, 3).map((s) => `row ${s.row} (${s.reason})`).join('; ')}`);
        if (r.todos) msgs.push(`${f.name}: ${r.todos} to-do item(s) are not shown.`);
        if (!r.events.length) msgs.push(`${f.name}: no events found.`);
      } catch (e) { msgs.push(`${f.name}: ${errorMessage(e)}`); }
    }
    events.sort((a, b) => +partsToDate(a.start) - +partsToDate(b.start));
    if (added) { const first = events[0].start; const upcoming = events.find((e) => +partsToDate(e.start) >= Date.now() - 86400000) || events[0]; month = { y: upcoming.start.y || first.y, m: upcoming.start.m || first.m }; }
    if (msgs.length) status[added ? 'info' : 'error'](msgs.join(' ')); else status.success(`Added ${added} event${added === 1 ? '' : 's'}.`);
    renderList(); outBox.replaceChildren();
  }

  /* ---------------- Event form ---------------- */
  function renderForm() {
    const e = editing != null ? events[editing] : null;
    const base = new Date(Date.now() + 3600000); base.setMinutes(0, 0, 0);
    const init = e ? e.start : { y: base.getFullYear(), m: base.getMonth() + 1, d: base.getDate(), hh: base.getHours(), mm: 0 };
    const initEnd = e ? (e.allDay ? dateToParts(new Date(+partsToDate(e.end) - 86400000)) : e.end) : dateToParts(new Date(+partsToDate(init) + 3600000));
    const f = { summary: e ? e.summary : '', allDay: e ? e.allDay : false, sd: dStr(init), st: tStr(init), ed: dStr(initEnd), et: tStr(initEnd), tz: e ? (e.tzid || 'floating') : LOCAL_TZ, location: e ? e.location : '', description: e ? e.description : '', url: e ? e.url : '',
      repeat: 'none', interval: 1, days: new Set(), monthMode: 'day', ends: 'never', count: 10, until: '', custom: e ? e.rrule : '', alarms: new Set(e ? e.alarms : [15]), organizer: e ? e.organizer : '', attendees: e ? (e.attendees || []).map((a) => a.email).join(', ') : '' };
    if (e && e.rrule) f.repeat = 'custom';
    const rep = h('div', { class: 'stack' });
    const err = h('p', { class: 'note warn', hidden: true });
    const buildRrule = () => {
      if (f.repeat === 'none') return '';
      if (f.repeat === 'custom') return f.custom.trim().replace(/^RRULE:/i, '');
      const s = fromInputs(f.sd, f.st);
      const parts = [`FREQ=${f.repeat.toUpperCase()}`];
      if (f.interval > 1) parts.push(`INTERVAL=${Math.floor(f.interval)}`);
      if (f.repeat === 'weekly' && f.days.size) parts.push(`BYDAY=${[...f.days].sort().map((d) => DAYS[d]).join(',')}`);
      if (f.repeat === 'monthly' && f.monthMode === 'weekday') { const dw = new Date(Date.UTC(s.y, s.m - 1, s.d)).getUTCDay(); const last = s.d + 7 > new Date(Date.UTC(s.y, s.m, 0)).getUTCDate(); parts.push(`BYDAY=${last && s.d > 28 ? -1 : Math.ceil(s.d / 7)}${DAYS[dw]}`); }
      if (f.ends === 'count') parts.push(`COUNT=${Math.max(1, Math.floor(f.count) || 1)}`);
      if (f.ends === 'until' && f.until) parts.push(`UNTIL=${f.until.replace(/-/g, '')}${f.allDay ? '' : 'T235959'}`);
      return parts.join(';');
    };
    const paintRep = () => {
      const s = fromInputs(f.sd, f.st);
      const dw = new Date(Date.UTC(s.y, s.m - 1, s.d)).getUTCDay();
      const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const unit = { daily: 'day(s)', weekly: 'week(s)', monthly: 'month(s)', yearly: 'year(s)' }[f.repeat];
      put(rep, ...[
        unit ? field(`Every ... ${unit}`, h('input', { class: 'input', type: 'number', min: 1, max: 999, value: f.interval, oninput: (ev) => { f.interval = ev.target.valueAsNumber || 1; } })) : null,
        f.repeat === 'weekly' ? h('div', { class: 'fx-row', role: 'group', 'aria-label': 'Repeat on days' }, names.map((n, i) => checkbox(n, f.days.has(i) || (!f.days.size && i === dw), (v) => { if (!f.days.size) f.days.add(dw); if (v) f.days.add(i); else f.days.delete(i); }))) : null,
        f.repeat === 'monthly' ? field('Repeat on', select([['day', `Day ${s.d} of the month`], ['weekday', `The ${['first', 'second', 'third', 'fourth', 'last'][Math.min(4, Math.ceil(s.d / 7) - 1)]} ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dw]}`]], f.monthMode, (v) => { f.monthMode = v; })) : null,
        unit ? h('div', { class: 'grid2' },
          field('Ends', select([['never', 'Never'], ['count', 'After a number of times'], ['until', 'On a date']], f.ends, (v) => { f.ends = v; paintRep(); })),
          f.ends === 'count' ? field('Occurrences', h('input', { class: 'input', type: 'number', min: 1, max: 9999, value: f.count, oninput: (ev) => { f.count = ev.target.valueAsNumber || 1; } }))
            : f.ends === 'until' ? field('Last date', h('input', { class: 'input', type: 'date', value: f.until, oninput: (ev) => { f.until = ev.target.value; } })) : h('div', {})) : null,
        f.repeat === 'custom' ? field('Recurrence rule (RRULE)', input({ value: f.custom, placeholder: 'FREQ=WEEKLY;BYDAY=MO,WE', spellcheck: 'false', oninput: (ev) => { f.custom = ev.target.value; } }), describeRrule(f.custom) || 'iCalendar RRULE syntax') : null,
      ].filter(Boolean));
    };
    const timeFields = h('div', { class: 'stack' });
    const paintTimes = () => put(timeFields, 
      h('div', { class: 'grid2' },
        field('Starts', h('input', { class: 'input', type: 'date', value: f.sd, required: true, oninput: (ev) => { const old = f.sd; f.sd = ev.target.value; if (f.ed < f.sd || f.ed === old) { f.ed = f.sd; paintTimes(); } paintRep(); } })),
        f.allDay ? h('div', {}) : field('Start time', h('input', { class: 'input', type: 'time', value: f.st, oninput: (ev) => { f.st = ev.target.value; } }))),
      h('div', { class: 'grid2' },
        field('Ends', h('input', { class: 'input', type: 'date', value: f.ed, oninput: (ev) => { f.ed = ev.target.value; } })),
        f.allDay ? h('div', {}) : field('End time', h('input', { class: 'input', type: 'time', value: f.et, oninput: (ev) => { f.et = ev.target.value; } }))),
      ...(f.allDay ? [] : [field('Time zone', select([['floating', 'Floating (same clock time everywhere)'], ...ZONES.map((z) => [z, z.replace(/_/g, ' ')])], f.tz, (v) => { f.tz = v; }))]));
    const save = () => {
      err.hidden = true;
      try {
        if (!f.summary.trim()) throw new Error('Give the event a title.');
        if (!f.sd) throw new Error('Choose a start date.');
        const start = fromInputs(f.sd, f.allDay ? '' : f.st || '00:00');
        let end = fromInputs(f.ed || f.sd, f.allDay ? '' : f.et || f.st || '00:00');
        if (f.allDay) end = dateToParts(new Date(+partsToDate(end) + 86400000));
        if (+partsToDate(end) < +partsToDate(start) || (f.allDay && +partsToDate(end) <= +partsToDate(start))) throw new Error('The event ends before it starts.');
        const emails = f.attendees.split(/[,;\s]+/).filter(Boolean);
        const badMail = emails.find((x) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));
        if (badMail) throw new Error(`"${badMail}" is not an email address.`);
        const rrule = buildRrule();
        if (rrule && !/^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY|HOURLY|MINUTELY|SECONDLY)/i.test(rrule)) throw new Error('A recurrence rule must start with FREQ=DAILY, WEEKLY, MONTHLY or YEARLY.');
        const ev = { uid: e ? e.uid : newUid(), summary: f.summary.trim(), description: f.description, location: f.location, url: f.url.trim(), start, end, allDay: f.allDay, tzid: f.allDay || f.tz === 'floating' ? '' : (isValidTz(f.tz) ? f.tz : ''), rrule, exdates: e ? e.exdates : [], rdates: [], alarms: [...f.alarms].sort((a, b) => a - b), organizer: f.organizer.trim(), attendees: emails.map((email) => ({ name: '', email })), categories: e ? e.categories : [], status: e ? e.status : '' };
        if (editing != null) events[editing] = ev; else events.push(ev);
        events.sort((a, b) => +partsToDate(a.start) - +partsToDate(b.start));
        month = { y: ev.start.y, m: ev.start.m };
        editing = null; outBox.replaceChildren(); status.clear();
        renderList(); renderForm();
      } catch (x) { err.hidden = false; err.textContent = x.message; }
    };
    const REM = [[0, 'At start'], [5, '5 min'], [15, '15 min'], [30, '30 min'], [60, '1 hour'], [1440, '1 day'], [10080, '1 week']];
    put(formBox, h('form', { class: 'fx-panel stack', onsubmit: (ev) => { ev.preventDefault(); save(); } },
      h('h3', {}, e ? 'Edit event' : 'New event'),
      field('Title', input({ value: f.summary, placeholder: 'Team meeting', required: true, oninput: (ev) => { f.summary = ev.target.value; } })),
      checkbox('All-day event', f.allDay, (v) => { f.allDay = v; paintTimes(); }),
      timeFields,
      field('Location', input({ value: f.location, oninput: (ev) => { f.location = ev.target.value; } })),
      field('Description', h('textarea', { class: 'input textarea', rows: 3, value: f.description, oninput: (ev) => { f.description = ev.target.value; } })),
      field('Repeats', select([['none', 'Does not repeat'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly'], ['custom', 'Custom rule...']], f.repeat, (v) => { f.repeat = v; paintRep(); })),
      rep,
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Reminders before the event'), h('div', { class: 'fx-row' }, REM.map(([m, l]) => checkbox(l, f.alarms.has(m), (v) => { if (v) f.alarms.add(m); else f.alarms.delete(m); })))),
      h('details', {}, h('summary', {}, 'Invite, organizer and link'),
        h('div', { class: 'stack', style: { marginTop: '10px' } },
          field('Organizer', input({ value: f.organizer, placeholder: 'Name <you@example.com>', oninput: (ev) => { f.organizer = ev.target.value; } })),
          field('Guests (email addresses)', input({ value: f.attendees, placeholder: 'ann@example.com, bob@example.com', oninput: (ev) => { f.attendees = ev.target.value; } })),
          field('Link', input({ value: f.url, type: 'url', placeholder: 'https://', oninput: (ev) => { f.url = ev.target.value; } })))),
      err,
      h('div', { class: 'fx-row' }, h('button', { type: 'submit', class: 'btn btn-primary' }, icon(e ? 'Check' : 'Plus', 18), e ? 'Save changes' : 'Add event'),
        e ? button('Cancel', () => { editing = null; renderForm(); }, { variant: 'ghost' }) : null)));
    paintTimes(); paintRep();
  }

  /* ---------------- List / month ---------------- */
  function renderList() {
    if (!events.length) { put(listBox, h('div', { class: 'fx-panel' }, h('p', { class: 'muted' }, 'No events yet. Add one with the form, or open a calendar file above.'))); return; }
    const body = h('div', {});
    const paint = () => {
      if (view === 'list') {
        put(body, h('div', { class: 'stack' }, events.map((e, i) => h('div', { class: 'fx-panel' },
          h('div', { class: 'fx-row' }, h('strong', { class: 'fx-grow' }, e.summary || 'Untitled event'),
            h('button', { type: 'button', class: 'icon-btn', title: 'Edit', 'aria-label': `Edit ${e.summary}`, onclick: () => { editing = i; renderForm(); formBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } }, icon('Pencil', 16)),
            h('button', { type: 'button', class: 'icon-btn danger', title: 'Delete', 'aria-label': `Delete ${e.summary}`, onclick: () => { events.splice(i, 1); editing = null; outBox.replaceChildren(); renderList(); renderForm(); } }, icon('Trash2', 16))),
          h('div', { class: 'small muted' }, fmtWhen(e)),
          e.rrule ? h('div', { class: 'small' }, icon('Repeat', 14), ' ', describeRrule(e.rrule)) : null,
          e.location ? h('div', { class: 'small' }, icon('MapPin', 14), ' ', e.location) : null,
          e.alarms && e.alarms.length ? h('div', { class: 'small muted' }, icon('Bell', 14), ` ${e.alarms.map((m) => (m >= 1440 ? `${m / 1440} d` : m >= 60 ? `${m / 60} h` : `${m} min`)).join(', ')} before`) : null,
          e.description ? h('div', { class: 'small', style: { whiteSpace: 'pre-wrap', marginTop: '4px' } }, e.description.length > 300 ? `${e.description.slice(0, 300)}...` : e.description) : null))));
      } else {
        const first = new Date(Date.UTC(month.y, month.m - 1, 1));
        const gridStart = new Date(+first - first.getUTCDay() * 86400000);
        const from = gridStart; const to = new Date(+gridStart + 42 * 86400000);
        const byDay = new Map();
        for (const e of events) {
          const durDays = e.allDay ? Math.max(1, Math.round((+partsToDate(e.end) - +partsToDate(e.start)) / 86400000)) : 1;
          for (const s of expandStarts(e, new Date(+from - 40 * 86400000), to, 400)) {
            for (let k = 0; k < durDays; k++) { const key = new Date(+s + k * 86400000).toISOString().slice(0, 10); if (!byDay.has(key)) byDay.set(key, []); byDay.get(key).push({ e, s }); }
          }
        }
        const cells = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => h('div', { class: 'head' }, d));
        for (let i = 0; i < 42; i++) {
          const d = new Date(+gridStart + i * 86400000); const key = d.toISOString().slice(0, 10);
          const list = byDay.get(key) || [];
          cells.push(h('div', { class: d.getUTCMonth() + 1 === month.m ? '' : 'out' }, h('span', { class: 'fx-day' }, d.getUTCDate()),
            list.slice(0, 3).map(({ e, s }) => h('span', { class: 'fx-ev', title: `${e.summary}: ${fmtWhen(e, s)}` }, `${e.allDay ? '' : `${tStr(dateToParts(s))} `}${e.summary}`)),
            list.length > 3 ? h('span', { class: 'small muted' }, `+${list.length - 3} more`) : null));
        }
        const step = (n) => { const d = new Date(Date.UTC(month.y, month.m - 1 + n, 1)); month = { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 }; paint(); };
        put(body, h('div', { class: 'fx-row', style: { marginBottom: '8px' } },
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Previous month', onclick: () => step(-1) }, icon('ChevronLeft', 18)),
          h('strong', { class: 'fx-grow', style: { textAlign: 'center' } }, first.toLocaleDateString(undefined, { timeZone: 'UTC', month: 'long', year: 'numeric' })),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Next month', onclick: () => step(1) }, icon('ChevronRight', 18))),
        h('div', { class: 'fx-cal' }, cells));
      }
    };
    const exportTo = async (fmt) => {
      try {
        const base = (calName || 'calendar').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'calendar';
        let item;
        if (fmt === 'ics') item = { name: `${base}.ics`, blob: new Blob([writeIcs(events, { name: calName })], { type: 'text/calendar;charset=utf-8' }), note: `${events.length} event${events.length === 1 ? '' : 's'} · opens in Google Calendar, Outlook and Apple Calendar` };
        else {
          const rows = eventsToRows(events);
          if (fmt === 'csv') item = { name: `${base}.csv`, blob: new Blob(['﻿', toCsv(rows)], { type: 'text/csv;charset=utf-8' }), note: `${events.length} rows` };
          else { const XLSX = await getXLSX(); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Events'); item = { name: `${base}.xlsx`, blob: new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), note: `${events.length} rows` }; }
        }
        put(outBox, results([item], { title: 'Your calendar file is ready' }));
      } catch (e) { status.error(errorMessage(e)); }
    };
    const order = [outFmt, ...['ics', 'csv', 'xlsx'].filter((x) => x !== outFmt)];
    const LABEL = { ics: 'Download .ics', csv: 'Export CSV', xlsx: 'Export Excel' };
    put(listBox, 
      h('div', { class: 'fx-row' }, h('div', { class: 'fx-grow' }, tabs([['list', 'List', events.length], ['month', 'Month']], view, (v) => { view = v; paint(); })),
        button('Clear all', () => { events = []; calName = ''; editing = null; outBox.replaceChildren(); renderList(); renderForm(); }, { variant: 'ghost', iconName: 'Trash2' })),
      body,
      h('div', { class: 'fx-row', style: { marginTop: '12px' } }, order.map((fmt, i) => button(LABEL[fmt], () => exportTo(fmt), { variant: i ? 'secondary' : 'primary', iconName: fmt === 'ics' ? 'CalendarPlus' : 'FileSpreadsheet' }))));
    paint();
  }
  renderList(); renderForm();
}
