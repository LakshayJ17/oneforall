import * as Z from './_calc-tz.js';
import * as P from './_mp-plan.js';
import { h, icon, field, card, outBox, note, heading, prefs, button, download, copyText } from './_calc-ui.js';

const MAX = 10;
const KIND_TEXT = { work: 'working hours', edge: 'early or late', night: 'night', off: 'weekend' };

/** Search box with a dropdown of matching zones (same pattern as the Time Zone Converter). */
function zonePicker(zones, placeholder, onPick) {
  const list = h('div', { class: 'tz-results', hidden: true, role: 'listbox' });
  const input = h('input', { class: 'input', type: 'text', role: 'combobox', 'aria-expanded': 'false', placeholder, autocomplete: 'off', 'aria-label': placeholder,
    oninput: () => render(), onfocus: () => render(),
    onkeydown: (e) => {
      if (e.key === 'Enter') { const b = list.querySelector('button:not(:disabled)'); if (b) { e.preventDefault(); b.click(); } }
      else if (e.key === 'Escape') close();
      else if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('button')?.focus(); }
    } });
  function close() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); }
  function render() {
    const hits = Z.searchZones(input.value, zones, 40);
    const now = Date.now();
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    list.replaceChildren(...(hits.length ? hits.map((z) => h('button', { type: 'button', role: 'option',
      onkeydown: (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); e.target.nextElementSibling?.focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); (e.target.previousElementSibling || input).focus(); } else if (e.key === 'Escape') { close(); input.focus(); } },
      onclick: () => { close(); input.value = ''; onPick(z); } },
    h('span', {}, Z.zoneLabel(z), ' ', h('small', {}, z.includes('/') ? z.split('/')[0].replace(/_/g, ' ') : '')), h('small', {}, P.offsetText(Z.offsetAt(now, z))))) : [h('button', { type: 'button', disabled: true }, 'No matching city or zone')]));
  }
  const wrap = h('div', { class: 'tz-search' }, input, list);
  const away = (e) => { if (!wrap.contains(e.target)) close(); };
  document.addEventListener('pointerdown', away);
  return { el: wrap, input, destroy: () => document.removeEventListener('pointerdown', away) };
}

export async function mount(root) {
  const zones = Z.allZones();
  const resolved = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return 'UTC'; } })();
  const local = zones.includes(resolved) ? resolved : (Z.searchZones(Z.zoneLabel(resolved), zones)[0] || 'UTC');
  const defaults = [...new Set([local, 'Europe/London', 'America/New_York', 'Asia/Kolkata'])].slice(0, 3);
  let saved = prefs.get('mp-zones', null);
  saved = Array.isArray(saved) ? [...new Set(saved.filter((z) => typeof z === 'string' && Z.isValidZone(z)))].slice(0, MAX) : [];
  const hoursSaved = prefs.get('mp-hours', null);
  const st = {
    zones: saved.length ? saved : defaults,
    work: hoursSaved && hoursSaved.end > hoursSaved.start ? { start: hoursSaved.start, end: hoursSaved.end } : { start: 9 * 60, end: 18 * 60 },
    sel: null,
    dur: 60,
  };
  const save = () => prefs.set('mp-zones', st.zones);

  const today = Z.wallTime(Date.now(), st.zones[0]);
  const pad = (n) => String(n).padStart(2, '0');
  const dateIn = h('input', { class: 'input', type: 'date', value: `${String(today.y).padStart(4, '0')}-${pad(today.m)}-${pad(today.d)}`, oninput: () => { st.sel = null; render(); }, onchange: () => { st.sel = null; render(); } });
  const startIn = h('input', { class: 'input', type: 'time', step: 900, value: P.minToHM(st.work.start), onchange: hoursChanged });
  const endIn = h('input', { class: 'input', type: 'time', step: 900, value: P.minToHM(st.work.end), onchange: hoursChanged });
  const hoursMsg = h('div', { class: 'calc-sub', role: 'status' });
  function hoursChanged() {
    const s = P.parseHM(startIn.value), e = P.parseHM(endIn.value);
    if (!(s >= 0) || !(e > s)) { hoursMsg.textContent = 'The end of the working day must be after the start.'; return; }
    hoursMsg.textContent = '';
    st.work = { start: s, end: e };
    prefs.set('mp-hours', st.work);
    render();
  }

  const listBox = h('div', { class: 'mp-list' });
  const addPick = zonePicker(zones, 'Add a city or time zone...', (z) => {
    if (st.zones.includes(z) || st.zones.length >= MAX) return;
    st.zones.push(z); save(); render();
  });
  const addMsg = h('div', { class: 'calc-sub' });
  const out = outBox();
  const summary = outBox();

  function move(i, d) {
    const j = i + d;
    if (j < 0 || j >= st.zones.length) return;
    [st.zones[i], st.zones[j]] = [st.zones[j], st.zones[i]];
    save(); render();
    listBox.querySelectorAll('.mp-loc')[j]?.querySelector(d < 0 ? '[data-act="up"]' : '[data-act="down"]')?.focus();
  }

  function renderList() {
    const now = Date.now();
    const n = st.zones.length;
    listBox.replaceChildren(...st.zones.map((z, i) => h('div', { class: 'mp-loc' },
      h('div', { class: 'mp-loc-name' }, h('strong', {}, Z.zoneLabel(z)), i === 0 ? h('span', { class: 'mp-tag' }, 'Base') : null,
        h('div', { class: 'calc-sub' }, `${z} - ${P.offsetText(Z.offsetAt(now, z))}`)),
      h('button', { type: 'button', class: 'icon-btn', 'data-act': 'up', title: `Move ${Z.zoneLabel(z)} up`, 'aria-label': `Move ${Z.zoneLabel(z)} up`, disabled: i === 0, onclick: () => move(i, -1) }, icon('ChevronUp', 16)),
      h('button', { type: 'button', class: 'icon-btn', 'data-act': 'down', title: `Move ${Z.zoneLabel(z)} down`, 'aria-label': `Move ${Z.zoneLabel(z)} down`, disabled: i === n - 1, onclick: () => move(i, 1) }, icon('ChevronDown', 16)),
      h('button', { type: 'button', class: 'icon-btn danger', title: `Remove ${Z.zoneLabel(z)}`, 'aria-label': `Remove ${Z.zoneLabel(z)}`, disabled: n <= 1, onclick: () => { st.zones.splice(i, 1); save(); render(); } }, icon('X', 16)))));
    addPick.input.disabled = n >= MAX;
    addMsg.textContent = n >= MAX ? `You can compare up to ${MAX} locations. Remove one to add another.` : n < 2 ? 'Add at least one more location to compare.' : '';
  }

  function render() {
    renderList();
    const res = P.buildColumns(dateIn.value, st.zones, st.work);
    if (!res) { out.set(h('p', { class: 'calc-sub' }, 'Choose a date.')); summary.set(); return; }
    const { cols } = res;
    if (st.sel != null && !cols.some((c) => c.ms === st.sel)) st.sel = null;
    const best = P.bestRuns(cols, st.zones.length);
    const bestSet = new Set();
    for (const [i, j] of best.runs) for (let k = i; k <= j; k++) bestSet.add(k);

    let bestText;
    if (st.zones.length < 2) bestText = 'Add another location to find a shared time.';
    else if (!best.count) bestText = 'No location is in working hours on this date.';
    else if (best.full) bestText = `Best overlap: ${best.runs.map((r) => P.runText(cols, r, st.zones)).join('; ')}`;
    else bestText = `No time on this date is in working hours for all ${st.zones.length} locations. Best: ${best.runs.map((r) => P.runText(cols, r, st.zones)).join('; ')}, when ${best.count} of ${st.zones.length} are in working hours.`;

    const names = h('div', { class: 'mp-names' }, st.zones.map((z) => {
      const off = Z.offsetAt(cols[0].ms, z);
      return h('div', { class: 'mp-name', 'data-zone': z, title: z }, h('strong', {}, Z.zoneLabel(z)), h('small', {}, `${P.shortName(cols[0].ms, z)} ${P.offsetText(off)}`));
    }));
    const colEls = cols.map((c, i) => {
      const label = c.cells.map((x) => `${P.hm(x.w)} ${Z.zoneLabel(x.zone)}${x.rel ? ` (${P.shortDate(x.w)})` : ''}, ${KIND_TEXT[x.kind]}`).join('; ');
      return h('button', { type: 'button', class: `mp-colbtn${bestSet.has(i) ? ' best' : ''}${best.full && bestSet.has(i) ? ' full' : ''}${st.sel === c.ms ? ' sel' : ''}`,
        'data-col': i, 'data-ms': c.ms, 'aria-pressed': st.sel === c.ms ? 'true' : 'false', 'aria-label': `Select ${label}`,
        onclick: () => { st.sel = c.ms; render(); out.el.querySelector(`.mp-colbtn[data-col="${i}"]`)?.focus(); },
        onkeydown: (e) => {
          const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
          if (k) { e.preventDefault(); e.currentTarget.parentElement.querySelector(`.mp-colbtn[data-col="${i + k}"]`)?.focus(); }
        } },
      c.cells.map((x, r) => {
        const prev = i > 0 ? cols[i - 1].cells[r].w : null;
        const showDay = i === 0 || (prev && P.dayNum(prev) !== P.dayNum(x.w));
        return h('span', { class: `mp-cell ${x.kind}`, 'data-zone': x.zone, 'data-time': P.hm(x.w), 'data-rel': x.rel },
          h('span', { class: 'mp-t' }, P.hm(x.w)), h('span', { class: 'mp-d' }, showDay ? P.shortDate(x.w).replace(/ \w+$/, '') : x.rel ? (x.rel > 0 ? '+1d' : '-1d') : ''));
      }));
    });

    out.set(
      h('div', { class: 'mp-best', role: 'status' }, bestText),
      h('div', { class: 'mp-scroll', tabindex: -1 }, h('div', { class: 'mp-grid' }, names, colEls)),
      h('div', { class: 'calc-legend mp-legend' },
        h('span', {}, h('i', { class: 'work' }), `Working (${P.minToHM(st.work.start)}-${P.minToHM(st.work.end)})`),
        h('span', {}, h('i', { class: 'edge' }), 'Early or late'), h('span', {}, h('i', { class: 'night' }), 'Night'),
        h('span', {}, h('i', { class: 'off' }), 'Weekend'), h('span', {}, h('i', { class: 'bestk' }), best.full ? 'Works for everyone' : 'Best available')),
      h('p', { class: 'calc-sub' }, 'Columns follow the hours of the first location. Select a column to plan a meeting at that time.'));
    renderSummary();
  }

  function renderSummary() {
    if (st.sel == null) { summary.set(heading('Meeting time'), h('p', { class: 'calc-sub' }, 'Select a time column in the grid above to see each location\'s local time.')); return; }
    const lines = P.meetingLines(st.sel, st.dur, st.zones);
    const durSel = h('select', { class: 'input', 'aria-label': 'Meeting length', onchange: (e) => { st.dur = +e.target.value; renderSummary(); } },
      [[30, '30 min'], [60, '1 h'], [90, '1.5 h'], [120, '2 h']].map(([v, l]) => h('option', { value: v, selected: v === st.dur }, l)));
    const copyLabel = h('span', {}, 'Copy text');
    const copyBtn = h('button', { type: 'button', class: 'btn btn-secondary', onclick: async () => {
      const ok = await copyText(P.meetingText(st.sel, st.dur, st.zones));
      copyLabel.textContent = ok ? 'Copied' : 'Copy failed';
      setTimeout(() => { copyLabel.textContent = 'Copy text'; }, 1400);
    } }, icon('Copy', 18), copyLabel);
    const w0 = lines[0].s;
    summary.set(
      heading('Meeting time'),
      h('div', { class: 'mp-sum' }, lines.map((l) => h('div', { class: 'tz-row mp-sum-row', 'data-zone': l.zone },
        h('div', {}, h('strong', {}, Z.zoneLabel(l.zone)), h('div', { class: 'calc-sub' }, `${l.abbr} ${P.offsetText(Z.offsetAt(st.sel, l.zone))}`)),
        h('div', { class: 'mp-sum-time' }, h('div', { class: 'tz-time' }, `${P.hm(l.s)}-${P.hm(l.e)}`),
          h('div', { class: 'calc-sub', style: { textAlign: 'right' } }, `${P.longDate(l.s)}${l.rel ? ` (${l.rel})` : ''}`))))),
      h('div', { class: 'calc-actions' }, field('Meeting length', durSel),
        copyBtn,
        button('Download .ics', () => {
          const name = `meeting-${w0.y}${pad(w0.m)}${pad(w0.d)}-${pad(w0.h)}${pad(w0.mi)}.ics`;
          download(new Blob([P.buildIcs(st.sel, st.dur, st.zones)], { type: 'text/calendar' }), name);
        }, { variant: 'primary', iconName: 'Download' })));
  }

  root.append(h('div', { class: 'calc mp' },
    card(heading('Locations'), listBox, addPick.el, addMsg,
      h('div', { class: 'calc-fields' }, field('Date', dateIn), field('Working day starts', startIn), field('Working day ends', endIn)), hoursMsg),
    out.el, summary.el,
    note('Daylight saving time is applied for the date you choose, using the time zone database built into your browser. Saturdays and Sundays are marked as weekend.')));
  render();
  return () => { addPick.destroy(); };
}
