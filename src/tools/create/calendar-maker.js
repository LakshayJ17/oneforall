// Printable Calendar Maker: monthly pages or a year at a glance, any year, own events → PDF / PNG.
import { h, button, errorMessage } from '../../ui.js';
import { PAGES, PX, loadFonts, stack, ensureDocCss, pagesToPdf, pdfToPngs, previewBox, pageEl } from './_create-doc.js';
import { esc, draft, num, pick, color, toggle, section, grid, grid3, field, exportBar, editorLayout, pdfItem, debounce } from './_create-ui.js';
import { monthGrid, isoWeek, parseEvents, icsToLines, eventsFor } from './_create-cal.mjs';

const LOCALES = [['', 'My language'], ['en-US', 'English'], ['en-GB', 'English (UK)'], ['hi-IN', 'हिन्दी'], ['es-ES', 'Español'], ['fr-FR', 'Français'], ['de-DE', 'Deutsch'], ['pt-BR', 'Português'], ['id-ID', 'Indonesia'], ['it-IT', 'Italiano'], ['nl-NL', 'Nederlands'], ['pl-PL', 'Polski'], ['tr-TR', 'Türkçe']];

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  document.head.append(h('style', {}, `
  .cal { --a: #b5442e; padding: 44px 48px 40px; display: flex; flex-direction: column; }
  .cal.serif { font-family: ${stack('source-serif-4')}; }
  .cal .mh { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 14px; }
  .cal .mn { font-size: 44px; font-weight: 700; line-height: 1; } .cal .yr { font-size: 26px; font-weight: 400; color: var(--a); }
  .cal .wd { display: grid; grid-template-columns: var(--cols); border-bottom: 1.5px solid #1c1f26; }
  .cal .wd div { font-family: ${stack('inter')}; font-size: 10.5px; font-weight: 600; text-transform: uppercase; color: #4a5160; padding: 0 8px 6px; }
  .cal .wd div.we { color: var(--a); }
  .cal .grid { flex: 1; display: grid; grid-template-columns: var(--cols); grid-auto-rows: 1fr; border-left: 1px solid #cfd3da; }
  .cal .cell { border-right: 1px solid #cfd3da; border-bottom: 1px solid #cfd3da; padding: 6px 8px; overflow: hidden; min-height: 0; }
  .cal .cell.we { background: #f6f7f9; } .cal .cell.out { background: #fff; }
  .cal .dn { font-size: 17px; font-weight: 600; line-height: 1.1; } .cal .cell.we .dn { color: var(--a); }
  .cal .wk { font-family: ${stack('inter')}; font-size: 9.5px; color: #8a909c; padding: 8px 6px 0 0; text-align: right; border-right: 1px solid #cfd3da; border-bottom: 1px solid #cfd3da; }
  .cal .ev { font-family: ${stack('inter')}; font-size: 9.5px; line-height: 1.25; color: #1c1f26; margin-top: 3px; padding-left: 6px; border-left: 2px solid var(--a); overflow: hidden; }
  .cal .foot { font-family: ${stack('inter')}; font-size: 9px; color: #8a909c; margin-top: 8px; text-align: right; }
  .cal.year { padding: 44px 46px 36px; }
  .cal.year .yt { font-size: 50px; font-weight: 700; line-height: 1; margin-bottom: 22px; } .cal.year .yt span { color: var(--a); }
  .cal.year .months { flex: 1; display: grid; gap: 20px 26px; }
  .cal.year .m h3 { font-size: 14px; font-weight: 700; color: var(--a); margin-bottom: 6px; }
  .cal.year .mg { display: grid; grid-template-columns: repeat(7, 1fr); row-gap: 2px; font-family: ${stack('inter')}; font-size: 10.5px; text-align: center; }
  .cal.year .mg .h { font-weight: 600; color: #8a909c; font-size: 9px; padding-bottom: 3px; } .cal.year .mg .we { color: var(--a); }
  .cal.year .mg .d { height: 17px; line-height: 17px; } .cal.year .mg .d.e { background: var(--a); color: #fff; border-radius: 8.5px; font-weight: 600; }
  .cal.year .list { margin-top: 16px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px 20px; font-family: ${stack('inter')}; font-size: 9.5px; color: #3a404c; }
  `));
}

function names(locale, weekStart) {
  const loc = locale || undefined;
  const cap = (t) => t.charAt(0).toLocaleUpperCase(loc) + t.slice(1); // 'enero' → 'Enero' (titles)
  const month = (m, style = 'long') => cap(new Intl.DateTimeFormat(loc, { month: style, timeZone: 'UTC' }).format(new Date(Date.UTC(2024, m, 1))));
  const wd = (style) => Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(loc, { weekday: style, timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 7 + ((i + weekStart) % 7))))); // 7 Jan 2024 = Sunday
  const digits = (n) => new Intl.NumberFormat(loc, { useGrouping: false }).format(n);
  return { month, wd, digits };
}

export function buildCalendar(s) {
  css();
  const base = PAGES[s.page] || PAGES.a4;
  const land = s.layout === 'monthly' ? s.orient !== 'portrait' : s.orient === 'landscape';
  const W = (land ? base.h : base.w) / PX; const H = (land ? base.w : base.h) / PX;
  const ws = s.weekStart === 'sun' ? 0 : 1;
  const nm = names(s.locale, ws);
  const ev = parseEvents(s.events);
  const isWe = (col) => { const dow = (col + ws) % 7; return dow === 0 || dow === 6; };
  const y = Math.min(9999, Math.max(1, Math.round(Number(s.year)) || new Date().getFullYear()));
  const cls = `cal ${s.font === 'serif' ? 'serif' : ''}`;
  const pages = [];
  if (s.layout === 'year') {
    const cols = land ? 4 : 3;
    const wd = nm.wd('narrow');
    const listed = [];
    const months = Array.from({ length: 12 }, (_, m) => {
      const cells = monthGrid(y, m, ws).flat().map((d, i) => { if (!d) return '<div class="d"></div>'; const e = eventsFor(ev, y, m, d); if (e.length) listed.push(`${nm.month(m, 'short')} ${nm.digits(d)}: ${e.join(', ')}`); return `<div class="d${e.length ? ' e' : isWe(i % 7) && s.weekends ? ' we' : ''}">${nm.digits(d)}</div>`; }).join('');
      return `<div class="m"><h3>${esc(nm.month(m))}</h3><div class="mg">${wd.map((w, i) => `<div class="h${isWe(i) && s.weekends ? ' we' : ''}">${esc(w)}</div>`).join('')}${cells}</div></div>`;
    }).join('');
    const max = land ? 9 : 18;
    const p = pageEl(W, H, { class: `${cls} year`, lang: s.locale || navigator.language, style: { '--a': s.accent } });
    p.innerHTML = `<div class="yt">${esc(s.title || '')}${s.title ? ' ' : ''}<span>${nm.digits(y)}</span></div><div class="months" style="grid-template-columns:repeat(${cols},1fr)">${months}</div>${listed.length ? `<div class="list">${listed.slice(0, max).map((l) => `<div>${esc(l)}</div>`).join('')}${listed.length > max ? `<div>+ ${listed.length - max} more</div>` : ''}</div>` : ''}`;
    pages.push(p);
  } else {
    const from = Math.min(11, Math.max(0, (Number(s.startMonth) || 1) - 1));
    const count = Math.min(24, Math.max(1, Number(s.months) || 12));
    const wd = nm.wd(W > 900 ? 'long' : 'short');
    for (let k = 0; k < count; k++) {
      const yy = y + Math.floor((from + k) / 12); const m = (from + k) % 12;
      if (yy > 9999) break;
      const weeks = monthGrid(yy, m, ws);
      const cols = s.weekNumbers ? '30px repeat(7, 1fr)' : 'repeat(7, 1fr)';
      const body = weeks.map((wk) => {
        const firstDay = wk.find((d) => d);
        return (s.weekNumbers ? `<div class="wk">${isoWeek(yy, m, wk[ws === 1 ? 0 : 1] || firstDay)}</div>` : '') + wk.map((d, i) => {
          if (!d) return '<div class="cell out"></div>';
          const e = eventsFor(ev, yy, m, d);
          return `<div class="cell${isWe(i) && s.weekends ? ' we' : ''}"><div class="dn">${nm.digits(d)}</div>${e.slice(0, 3).map((t) => `<div class="ev">${esc(t.length > 42 ? `${t.slice(0, 39)}...` : t)}</div>`).join('')}${e.length > 3 ? `<div class="ev">+${e.length - 3} more</div>` : ''}</div>`;
        }).join('');
      }).join('');
      const p = pageEl(W, H, { class: cls, lang: s.locale || navigator.language, style: { '--a': s.accent, '--cols': cols } });
      p.innerHTML = `<div class="mh"><div class="mn">${esc(nm.month(m))}</div><div class="yr">${nm.digits(yy)}</div></div><div class="wd">${s.weekNumbers ? '<div></div>' : ''}${wd.map((w, i) => `<div class="${isWe(i) && s.weekends ? 'we' : ''}">${esc(w)}</div>`).join('')}</div><div class="grid">${body}</div>${s.title ? `<div class="foot">${esc(s.title)}</div>` : ''}`;
      pages.push(p);
    }
  }
  return { pages, bad: ev.bad, year: y };
}

export async function mount(root) {
  ensureDocCss();
  const now = new Date();
  const d = draft('calendar', { year: now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear(), layout: 'monthly', startMonth: 1, months: 12, weekStart: 'mon', locale: '', page: 'a4', orient: 'auto', font: 'sans', accent: '#b5442e', weekends: true, weekNumbers: false, title: '', events: '' });
  const s = d.data;
  const preview = previewBox({ maxHeight: 620 });
  const info = h('div', { class: 'cr-meta' });
  const fontsReady = loadFonts(['inter', 'source-serif-4']);
  const norm = () => ({ ...s, orient: s.orient === 'auto' ? (s.layout === 'monthly' ? 'landscape' : 'portrait') : s.orient });
  const render = () => {
    const { pages, bad } = buildCalendar(norm());
    preview.set(pages.slice(0, 3));
    info.textContent = `${pages.length} page${pages.length > 1 ? 's' : ''}${pages.length > 3 ? ' (first 3 shown)' : ''}${bad.length ? ` · ${bad.length} event line${bad.length > 1 ? 's' : ''} not understood: "${bad[0].slice(0, 30)}"` : ''}`;
  };
  const change = debounce(() => { d.data = s; render(); }, 150);
  const evTa = h('textarea', { class: 'textarea', rows: 6, spellcheck: false, placeholder: '2027-01-26 Republic Day\n14/02/2027 Anniversary dinner\n08-15 Mum\'s birthday   (month-day = every year)', oninput: (e) => { s.events = e.target.value; change(); } }, s.events);
  const err = h('div', { class: 'dz-error', hidden: true });
  const icsIn = h('input', { type: 'file', accept: '.ics,text/calendar', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const lines = icsToLines(await f.text()); if (!lines.length) throw new Error('No events were found in that calendar file.'); s.events = [s.events.trim(), ...lines].filter(Boolean).join('\n'); evTa.value = s.events; err.hidden = true; change(); } catch (ex) { err.textContent = errorMessage(ex); err.hidden = false; }
  } });
  const form = [
    section('Calendar', [
      grid(field('Year', num(s, 'year', change, { min: 1, max: 9999, step: 1 })), field('Layout', pick(s, 'layout', [['monthly', 'One month per page'], ['year', 'Whole year on one page']], change))),
      grid(field('First month', pick(s, 'startMonth', Array.from({ length: 12 }, (_, i) => [i + 1, new Intl.DateTimeFormat(undefined, { month: 'long' }).format(new Date(2024, i, 1))]), change)), field('Number of months', num(s, 'months', change, { min: 1, max: 24, step: 1 }))),
      grid(field('Week starts on', pick(s, 'weekStart', [['mon', 'Monday'], ['sun', 'Sunday']], change)), field('Language', pick(s, 'locale', LOCALES, change))),
      field('Title (optional)', h('input', { class: 'input', value: s.title, placeholder: 'Family planner', oninput: (e) => { s.title = e.target.value; change(); } })),
    ]),
    section('Style', [
      grid3(field('Paper', pick(s, 'page', [['a4', 'A4'], ['letter', 'US Letter']], change)), field('Orientation', pick(s, 'orient', [['auto', 'Automatic'], ['landscape', 'Landscape'], ['portrait', 'Portrait']], change)), field('Font', pick(s, 'font', [['sans', 'Sans-serif'], ['serif', 'Serif']], change))),
      field('Accent colour', color(s, 'accent', change)),
      h('div', { class: 'cr-row' }, toggle(s, 'weekends', 'Highlight weekends', change), toggle(s, 'weekNumbers', 'Week numbers (monthly)', change)),
    ]),
    section('Your events', [field('One per line: date, then the title', evTa), h('div', { class: 'cr-row' }, button('Import calendar file (.ics)', () => icsIn.click(), { variant: 'secondary', iconName: 'CalendarPlus' }), icsIn), err]),
  ];
  const makePdf = async () => { await fontsReady; const { pages, year } = buildCalendar(norm()); return { bytes: await pagesToPdf(pages, { title: `${s.title || 'Calendar'} ${year}` }), year }; };
  const bar = exportBar([
    { label: 'Download PDF', primary: true, icon: 'FileDown', run: async () => { const { bytes, year } = await makePdf(); return [pdfItem(bytes, `calendar-${year}.pdf`)]; } },
    { label: 'PNG images', icon: 'Images', run: async () => { const { bytes, year } = await makePdf(); const pngs = await pdfToPngs(bytes, { scale: 2 }); return { items: pngs.map((b, i) => ({ name: pngs.length > 1 ? `calendar-${year}-${String(i + 1).padStart(2, '0')}.png` : `calendar-${year}.png`, blob: b })), zipName: `calendar-${year}.zip` }; } },
  ]);
  root.append(editorLayout(form, [preview.el, info, bar]));
  await fontsReady.catch(() => {});
  render();
  return () => preview.destroy();
}
