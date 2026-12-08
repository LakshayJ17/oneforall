import * as Z from './_calc-tz.js';
import { h, icon, field, card, outBox, note, heading, prefs, copyIcon, button } from './_calc-ui.js';

const pad = (n) => String(n).padStart(2, '0');

/** Search box with a dropdown of matching zones. */
function zonePicker(zones, placeholder, onPick) {
  const list = h('div', { class: 'tz-results', hidden: true, role: 'listbox' });
  const input = h('input', { class: 'input', type: 'text', role: 'combobox', 'aria-expanded': 'false', placeholder, autocomplete: 'off', 'aria-label': placeholder,
    oninput: () => render(), onfocus: () => render(), onkeydown: (e) => { if (e.key === 'Enter') { const b = list.querySelector('button'); if (b) { e.preventDefault(); b.click(); } } else if (e.key === 'Escape') list.hidden = true; else if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('button')?.focus(); } } });
  function render() {
    const hits = Z.searchZones(input.value, zones, 40);
    const now = Date.now();
    list.hidden = false;
    list.replaceChildren(...(hits.length ? hits.map((z) => h('button', { type: 'button', role: 'option',
      onkeydown: (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); e.target.nextElementSibling?.focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); (e.target.previousElementSibling || input).focus(); } },
      onclick: () => { list.hidden = true; input.value = ''; onPick(z); } },
    h('span', {}, Z.zoneLabel(z), ' ', h('small', {}, z.includes('/') ? z.split('/')[0].replace(/_/g, ' ') : '')), h('small', {}, Z.formatOffset(Z.offsetAt(now, z))))) : [h('button', { type: 'button', disabled: true }, 'No matching city or zone')]));
  }
  const wrap = h('div', { class: 'tz-search' }, input, list);
  const away = (e) => { if (!wrap.contains(e.target)) list.hidden = true; };
  document.addEventListener('pointerdown', away);
  return { el: wrap, destroy: () => document.removeEventListener('pointerdown', away) };
}

export async function mount(root) {
  const zones = Z.allZones();
  const resolved = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return 'UTC'; } })();
  const local = zones.includes(resolved) ? resolved : (Z.searchZones(Z.zoneLabel(resolved), zones)[0] || 'UTC');
  const st = { from: local, targets: prefs.get('tz-targets', null) || [...new Set([local, 'UTC', 'America/New_York', 'Europe/London', 'Asia/Kolkata', 'Asia/Tokyo'])].slice(0, 6) };
  st.targets = st.targets.filter((z) => Z.isValidZone(z));
  const now = Z.wallTime(Date.now(), st.from);
  const dateIn = h('input', { class: 'input', type: 'date', value: `${String(now.y).padStart(4, '0')}-${pad(now.m)}-${pad(now.d)}`, oninput: calc });
  const timeIn = h('input', { class: 'input', type: 'time', value: `${pad(now.h)}:${pad(now.mi)}`, oninput: calc });
  const fromLabel = h('strong', {});
  const fromPick = zonePicker(zones, 'Search a city or time zone...', (z) => { st.from = z; calc(); });
  const addPick = zonePicker(zones, 'Add a city or time zone...', (z) => { if (!st.targets.includes(z)) st.targets.push(z); save(); calc(); });
  const out = outBox();
  const planner = outBox();
  const save = () => prefs.set('tz-targets', st.targets);

  function calc() {
    fromLabel.textContent = `${Z.zoneLabel(st.from)} (${st.from})`;
    const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIn.value), tm = /^(\d{2}):(\d{2})/.exec(timeIn.value);
    if (!dm || !tm) { out.set(h('p', { class: 'calc-sub' }, 'Choose a date and time.')); planner.set(); return; }
    const src = { y: +dm[1], m: +dm[2], d: +dm[3], h: +tm[1], mi: +tm[2] };
    const inst = Z.zonedToInstant(src, st.from);
    const dayNum = (w) => Date.UTC(w.y, w.m - 1, w.d) / 86400000;
    const srcDay = dayNum(src);
    const fmtTime = (ms, z) => new Intl.DateTimeFormat(undefined, { timeZone: z, hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
    const fmtDate = (ms, z) => new Intl.DateTimeFormat(undefined, { timeZone: z, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ms));
    const line = (z) => { const w = Z.wallTime(inst.ms, z); const dd = dayNum(w) - srcDay; return { z, w, text: `${fmtTime(inst.ms, z)}, ${fmtDate(inst.ms, z)}`, rel: dd === 0 ? '' : dd > 0 ? `+${dd} day` : `${dd} day`, off: Z.offsetAt(inst.ms, z) }; };
    const lines = st.targets.map(line);
    const summary = `${fmtTime(inst.ms, st.from)} ${Z.zoneLabel(st.from)}\n` + lines.map((l) => `${Z.zoneLabel(l.z)}: ${l.text}`).join('\n');
    out.set(
      inst.gap ? note(`That time does not exist in ${Z.zoneLabel(st.from)} on this date (clocks jump forward for daylight saving). Showing the moment the clocks jump to.`, true) : null,
      inst.ambiguous ? note(`That time happens twice in ${Z.zoneLabel(st.from)} on this date (clocks go back). Showing the first occurrence.`, true) : null,
      h('div', { class: 'panel-head' }, heading(`${fmtTime(inst.ms, st.from)} in ${Z.zoneLabel(st.from)} is`), copyIcon(summary, 'Copy all times')),
      lines.length ? h('div', {}, lines.map((l) => h('div', { class: 'tz-row' },
        h('div', {}, h('strong', {}, Z.zoneLabel(l.z)), h('div', { class: 'calc-sub' }, [/^(GMT|UTC)/.test(Z.zoneAbbr(inst.ms, l.z)) ? null : Z.zoneAbbr(inst.ms, l.z), Z.formatOffset(l.off)].filter(Boolean).join(' · '))),
        h('div', {}, h('div', { class: 'tz-time' }, fmtTime(inst.ms, l.z)), h('div', { class: 'calc-sub', style: { textAlign: 'right' } }, `${fmtDate(inst.ms, l.z)}${l.rel ? ` (${l.rel})` : ''}`)),
        h('button', { type: 'button', class: 'icon-btn', title: `Remove ${Z.zoneLabel(l.z)}`, 'aria-label': `Remove ${Z.zoneLabel(l.z)}`, onclick: () => { st.targets = st.targets.filter((x) => x !== l.z); save(); calc(); } }, icon('X', 16))))) : h('p', { class: 'calc-sub' }, 'Add a city below to compare.'),
      addPick.el,
      h('div', { class: 'calc-sub' }, `UTC: ${new Date(inst.ms).toISOString().replace('.000Z', 'Z')}`));

    // Meeting planner: each hour of the chosen day in the source zone, across all zones; 9:00-17:59 counts as working time.
    const all = [...new Set([st.from, ...st.targets])];
    const day0 = Z.zonedToInstant({ ...src, h: 0, mi: 0 }, st.from).ms;
    const hours = Array.from({ length: 24 }, (_, i) => day0 + i * 3600000);
    const isWork = (ms, z) => { const w = Z.wallTime(ms, z); return w.h >= 9 && w.h < 18; };
    const good = hours.map((ms) => all.every((z) => isWork(ms, z)));
    const best = hours.filter((_, i) => good[i]);
    planner.set(heading('Meeting planner'),
      h('p', { class: 'calc-sub' }, best.length ? `Everyone is within 9 am to 6 pm for ${best.length} hour${best.length > 1 ? 's' : ''}: starting ${fmtTime(best[0], st.from)} ${Z.zoneLabel(st.from)} time.` : 'There is no hour on this day when every place is within 9 am to 6 pm. Shaded cells show working hours for each place.'),
      all.map((z) => h('div', { class: 'calc-col', style: { gap: '4px' } }, h('div', { class: 'calc-sub' }, Z.zoneLabel(z)),
        h('div', { class: 'tz-hours' }, hours.map((ms, i) => h('div', { class: `tz-hour${isWork(ms, z) ? ' work' : ''}${good[i] ? ' all' : ''}`, title: `${fmtTime(ms, z)} ${Z.zoneLabel(z)}` }, String(Z.wallTime(ms, z).h)))))));
  }

  root.append(h('div', { class: 'calc' },
    card(h('div', { class: 'calc-fields' }, field('Date', dateIn), field('Time', timeIn)),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'This time is in'), fromLabel, fromPick.el),
      h('div', { class: 'calc-actions' }, button('Use current time', () => { const w = Z.wallTime(Date.now(), st.from); dateIn.value = `${String(w.y).padStart(4, '0')}-${pad(w.m)}-${pad(w.d)}`; timeIn.value = `${pad(w.h)}:${pad(w.mi)}`; calc(); }, { variant: 'secondary', iconName: 'Clock' }))),
    out.el, planner.el,
    note('Daylight saving time is applied automatically for the date you choose, using the time zone database built into your browser.')));
  calc();
  return () => { fromPick.destroy(); addPick.destroy(); };
}
