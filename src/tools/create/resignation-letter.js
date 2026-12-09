// Resignation Letter Generator: form + letter types -> PDF (real text, same engine as the Cover Letter Builder), DOCX and a plain-text email.
import { h, button } from '../../ui.js';
import { PAGES, PX, loadFonts, stack, ensureDocCss, flowToPdf, previewBox } from './_create-doc.js';
import { esc, draft, txt, area, pick, color, toggle, section, grid, field, exportBar, editorLayout, pdfItem, safeName, debounce } from './_create-ui.js';
import { TEMPLATES, UNITS, LETTER_TYPES, SIGNOFFS, STARTERS, blank, SAMPLE, datesOf, formatDate, autoParas, letterParts, placeholders, emailText, fillTokens, parseIso, todayIso } from './_resign.mjs';
import './_resume.css';

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  document.head.append(h('style', {}, `
  .rl-letter { --a: #1f3a5f; padding: 0 64px; font-size: 13px; line-height: 1.6; color: #1c1f26; }
  .rl-letter h1 { font-size: 26px; line-height: 1.15; font-weight: 700; }
  .rl-letter .rl-l-role { font-size: 14px; color: #4a5160; margin-top: 3px; }
  .rl-letter .rl-l-contact { display: flex; flex-wrap: wrap; gap: 2px 14px; margin-top: 8px; color: #3a404c; font-size: 12px; }
  .rl-letter .rl-l-rule { height: 1px; background: #c9ced8; margin-top: 16px; }
  .rl-letter .rl-l-date { margin-top: 28px; }
  .rl-letter .rl-l-to { margin-top: 18px; white-space: pre-wrap; }
  .rl-letter .rl-l-subj { margin-top: 18px; font-weight: 600; }
  .rl-letter .rl-l-greet { margin-top: 18px; }
  .rl-letter .rl-l-p { margin-top: 12px; white-space: pre-wrap; }
  .rl-letter .rl-l-sign { margin-top: 22px; }
  .rl-letter .rl-l-signname { margin-top: 34px; font-weight: 600; }
  .rl-letter .rl-l-signsub { color: #4a5160; }
  .rl-letter.rl-t-classic { font-family: ${stack('source-serif-4')}; font-size: 13.5px; }
  .rl-letter.rl-t-classic .rl-l-top { text-align: center; } .rl-letter.rl-t-classic .rl-l-contact { justify-content: center; }
  .rl-letter.rl-t-classic h1 { font-weight: 600; font-size: 28px; } .rl-letter.rl-t-classic .rl-l-rule { background: #1c1f26; }
  .rl-letter.rl-t-modern { font-family: ${stack('inter')}; } .rl-letter.rl-t-modern h1 { color: var(--a); }
  .rl-letter.rl-t-modern .rl-l-rule { height: 3px; width: 44px; background: var(--a); margin-top: 14px; }
  .rl-letter.rl-t-modern .rl-l-subj { color: var(--a); }
  .rl-letter.rl-t-formal { font-family: ${stack('source-serif-4')}; font-size: 13.5px; }
  .rl-letter.rl-t-formal .rl-l-from { text-align: right; white-space: pre-wrap; }
  .rl-letter.rl-t-formal .rl-l-from b { font-weight: 600; }
  .rl-letter.rl-t-formal .rl-l-date { text-align: right; margin-top: 18px; }
  `));
}

function buildLetter(s) {
  css();
  const page = PAGES[s.page] || PAGES.a4;
  const p = letterParts(s);
  const el = h('div', { class: `cdoc rl-letter rl-t-${s.template}`, style: { width: `${page.w / PX}px`, height: 'auto', '--a': s.accent } });
  const contact = [p.empId, ...p.contact].filter(Boolean);
  const head = s.template === 'formal'
    ? `<div class="rl-l-from"><b>${esc(p.name)}</b>${[p.role, ...contact].filter(Boolean).map((x) => `<br>${esc(x)}`).join('')}</div>`
    : `<div class="rl-l-top"><h1>${esc(p.name)}</h1>${p.role ? `<div class="rl-l-role">${esc(p.role)}</div>` : ''}<div class="rl-l-contact">${contact.map((c) => `<span>${esc(c)}</span>`).join('')}</div></div><div class="rl-l-rule"></div>`;
  el.innerHTML = `${head}<div class="rl-l-date">${esc(p.date)}</div>${p.recipient.length ? `<div class="rl-l-to">${p.recipient.map(esc).join('\n')}</div>` : ''}<div class="rl-l-subj">${esc(p.subject)}</div><div class="rl-l-greet">${esc(p.greeting)}</div>${p.body.map((x) => `<p class="rl-l-p">${esc(x)}</p>`).join('')}<div class="rl-l-sign" data-keep><div>${esc(p.signoff)}</div><div class="rl-l-signname">${esc(p.sign[0])}</div>${p.sign.slice(1).map((x) => `<div class="rl-l-signsub">${esc(x)}</div>`).join('')}</div>`;
  return { el, page };
}

async function buildLetterDocx(s) {
  const { Document, Packer, Paragraph, TextRun, AlignmentType, BorderStyle, convertMillimetersToTwip } = await import('docx');
  const p = letterParts(s);
  const serif = s.template !== 'modern';
  const font = serif ? 'Georgia' : 'Calibri';
  const accent = s.template === 'modern' ? s.accent.replace('#', '') : '1C1F26';
  const center = s.template === 'classic'; const formal = s.template === 'formal';
  const pageW = s.page === 'letter' ? 215.9 : 210; const pageHmm = s.page === 'letter' ? 279.4 : 297;
  const size = 22;
  const out = [];
  const R = (text, o = {}) => new TextRun({ text, font, size, ...o });
  const lines = (arr, o) => arr.flatMap((l, i) => (i ? [new TextRun({ break: 1 }), R(l, o)] : [R(l, o)]));
  const P = (children, opts = {}) => out.push(new Paragraph({ children, spacing: { after: 0, line: 300 }, ...opts }));
  const contact = [p.empId, ...p.contact].filter(Boolean);
  if (formal) {
    P([R(p.name, { bold: true }), ...[p.role, ...contact].filter(Boolean).flatMap((l) => [new TextRun({ break: 1 }), R(l)])], { alignment: AlignmentType.RIGHT });
    P([R(p.date)], { alignment: AlignmentType.RIGHT, spacing: { before: 280 } });
  } else {
    const al = center ? AlignmentType.CENTER : AlignmentType.LEFT;
    P([R(p.name, { bold: true, size: 48, color: accent })], { alignment: al, spacing: { after: 40 } });
    if (p.role) P([R(p.role, { size: 24, color: '4A5160' })], { alignment: al });
    P(contact.length ? [R(contact.join('  |  '), { size: 19, color: '3A404C' })] : [], { alignment: al, spacing: { before: 60, after: 120 }, border: { bottom: { style: BorderStyle.SINGLE, size: s.template === 'modern' ? 12 : 6, color: s.template === 'modern' ? accent : '1C1F26', space: 6 } } });
    P([R(p.date)], { spacing: { before: 360 } });
  }
  if (p.recipient.length) P(lines(p.recipient), { spacing: { before: 240 } });
  P([R(p.subject, { bold: true, color: s.template === 'modern' ? accent : undefined })], { spacing: { before: 240 } });
  P([R(p.greeting)], { spacing: { before: 240 } });
  for (const x of p.body) P(lines(x.split('\n')), { spacing: { before: 160, line: 300 } });
  P([R(p.signoff)], { spacing: { before: 280 }, keepNext: true, keepLines: true });
  P([R(p.sign[0], { bold: true }), ...p.sign.slice(1).flatMap((l) => [new TextRun({ break: 1 }), R(l, { color: '4A5160' })])], { spacing: { before: 480 } });
  const m = convertMillimetersToTwip(22);
  const doc = new Document({ creator: s.name || 'OneForAll', title: `${s.name || 'Resignation letter'}: Resignation letter`, sections: [{ properties: { page: { size: { width: convertMillimetersToTwip(pageW), height: convertMillimetersToTwip(pageHmm) }, margin: { top: m, bottom: m, left: m, right: m } } }, children: out }] });
  return Packer.toBlob(doc);
}

/** Make an old or hand-edited draft safe to use. */
function normalise(s) {
  const b = blank();
  for (const k of Object.keys(b)) if (typeof s[k] !== typeof b[k]) s[k] = b[k];
  if (!TEMPLATES.some(([v]) => v === s.template)) s.template = 'classic';
  if (!LETTER_TYPES.some(([v]) => v === s.type)) s.type = 'standard';
  if (!UNITS.some(([v]) => v === s.noticeUnit)) s.noticeUnit = 'days';
  if (!parseIso(s.date)) s.date = todayIso();
  return s;
}

export async function mount(root) {
  ensureDocCss();
  const d = draft('resignation-letter', blank());
  let s = normalise(d.data);
  const preview = previewBox({ maxHeight: 780 });
  const fontsReady = loadFonts(['inter', 'source-serif-4']);
  const info = h('div', { class: 'cr-meta' });
  const emailBox = h('textarea', { class: 'textarea rl-email-text', rows: 10, readonly: true, 'aria-label': 'Resignation email text', spellcheck: 'false' });
  const autoRefs = {}; // paragraph key -> textarea, so its placeholder can show the current automatic wording
  let lastRef = null; let lastHint = null;

  const render = () => {
    const { el, page } = buildLetter(s);
    el.style.minHeight = `${page.h / PX}px`; el.style.paddingTop = '56px'; el.style.paddingBottom = '56px';
    preview.set([el]);
    emailBox.value = emailText(s).text;
    const a = autoParas(s);
    for (const [k, ta] of Object.entries(autoRefs)) ta.placeholder = a[k] || '';
    const dt = datesOf(s);
    if (lastRef && document.activeElement !== lastRef) lastRef.value = dt.last;
    if (lastHint) lastHint.textContent = dt.overridden ? `Set by you. Calculated from your notice period: ${formatDate(dt.auto, s.page)}.` : `Calculated: ${formatDate(dt.auto, s.page)}.`;
    requestAnimationFrame(() => {
      const n = Math.max(1, Math.ceil((el.offsetHeight - 112) / (page.h / PX - 112) - 0.02));
      const ph = placeholders(s);
      info.textContent = [n > 1 ? `About ${n} pages. A resignation letter should fit on one.` : 'Fits on one page.', ph.length ? `${ph.length} placeholder${ph.length > 1 ? 's' : ''} in [brackets] still to replace.` : ''].filter(Boolean).join(' ');
    });
  };
  const change = debounce(() => { d.data = s; render(); }, 150);
  const formHost = h('div', { class: 'cr-form' });

  /** Paragraph text area: empty uses the automatic wording for the letter type; a starter picker and an "edit the automatic wording" button sit above it. */
  function paraField(key, label, { rows = 3, hint, auto = true, use } = {}) {
    const ta = area(s, key, change, { rows });
    if (auto) autoRefs[key] = ta;
    const sel = STARTERS[key] ? h('select', { class: 'input rs-starter', 'aria-label': `Insert a starter ${label.toLowerCase()}`, onchange: () => {
      const i = sel.value; sel.value = '';
      if (i === '') return;
      const text = fillTokens(STARTERS[key][+i][1], s);
      s[key] = s[key].trim() ? `${s[key].replace(/\s+$/, '')}\n\n${text}` : text;
      ta.value = s[key]; change(); ta.focus();
    } }, h('option', { value: '' }, 'Insert a starter...'), STARTERS[key].map(([l], i) => h('option', { value: String(i) }, l))) : null;
    const edit = auto ? button('Edit the automatic wording', () => { s[key] = autoParas(s)[key] || ''; ta.value = s[key]; change(); ta.focus(); }, { variant: 'ghost', iconName: 'PencilLine' }) : null;
    return h('div', { class: 'field rl-para' },
      h('div', { class: 'rs-para-head' }, h('span', { class: 'field-label' }, label), h('div', { class: 'rl-para-tools' }, edit, sel)),
      ta, use ? toggle(s, use, 'Include this paragraph', change) : null,
      h('span', { class: 'field-hint' }, hint || (auto ? 'Leave empty to use the wording for the chosen letter type (shown in grey).' : '')));
  }

  function buildForm() {
    for (const k of Object.keys(autoRefs)) delete autoRefs[k];
    const signList = h('datalist', { id: 'rl-signoffs' }, SIGNOFFS.map((x) => h('option', { value: x })));
    const dt = datesOf(s);
    lastRef = h('input', { class: 'input', type: 'date', value: dt.last, 'aria-label': 'Last working day', oninput: (e) => {
      const v = e.target.value;
      s.lastDay = parseIso(v) && v !== datesOf({ ...s, lastDay: '' }).auto ? v : '';
      change();
    } });
    lastHint = h('span', { class: 'field-hint' });
    const typeInfo = LETTER_TYPES.find(([v]) => v === s.type) || LETTER_TYPES[0];
    const typeSel = pick(s, 'type', LETTER_TYPES.map(([v, l]) => [v, l]), () => rebuild());
    return [
      section('Letter type', [
        field('Type of letter', typeSel, typeInfo[2]),
      ]),
      section('Design', [
        grid(field('Template', pick(s, 'template', TEMPLATES, change)), field('Paper', pick(s, 'page', [['a4', 'A4'], ['letter', 'US Letter']], change))),
        field('Accent colour (Modern)', color(s, 'accent', change)),
      ]),
      section('Your details', [
        grid(field('Full name', txt(s, 'name', change, { autocomplete: 'name' })), field('Job title', txt(s, 'title', change, { autocomplete: 'organization-title' })),
          field('Employee ID (optional)', txt(s, 'empId', change)), field('Department (optional)', txt(s, 'dept', change)),
          field('Email (optional)', txt(s, 'email', change, { type: 'email', autocomplete: 'email' })), field('Phone (optional)', txt(s, 'phone', change, { type: 'tel', autocomplete: 'tel' }))),
      ]),
      section('Addressed to', [
        grid(field('Manager or HR name', txt(s, 'manager', change, { placeholder: 'Priya Nair' })), field('Their job title', txt(s, 'managerTitle', change, { placeholder: 'Head of Analytics' }))),
        field('Company name', txt(s, 'company', change)),
        field('Company address (optional)', area(s, 'address', change, { rows: 2 })),
      ]),
      section('Dates and notice', [
        field('Date of letter', h('input', { class: 'input', type: 'date', value: s.date, oninput: (e) => { if (parseIso(e.target.value)) { s.date = e.target.value; change(); } } })),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Notice period'),
          h('div', { class: 'rl-notice' },
            h('input', { class: 'input', type: 'number', min: 0, max: 999, step: 1, value: s.noticeN, 'aria-label': 'Notice period length', oninput: (e) => { s.noticeN = Math.max(0, Math.min(999, Math.trunc(Number(e.target.value) || 0))); change(); } }),
            (() => { const u = pick(s, 'noticeUnit', UNITS, change); u.setAttribute('aria-label', 'Notice period unit'); return u; })()),
          h('span', { class: 'field-hint' }, 'Counted from the date of the letter. Check your contract: some companies count differently.')),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Last working day'),
          h('div', { class: 'rl-notice' }, lastRef, button('Use calculated date', () => { s.lastDay = ''; lastRef.value = datesOf(s).auto; change(); }, { variant: 'ghost', iconName: 'RotateCcw' })),
          lastHint),
        s.type === 'immediate' ? field('Requested earlier last day (optional)', h('input', { class: 'input', type: 'date', value: s.earlyDay, oninput: (e) => { s.earlyDay = e.target.value; change(); } }), 'The date you would like to leave instead.') : null,
      ]),
      section('Letter', [
        paraField('opening', 'Opening paragraph', { hint: 'Leave empty to use the wording for the chosen letter type. It includes your notice period and last working day and updates with them.' }),
        s.type === 'reason' ? paraField('reason', 'Reason for leaving', { auto: false, hint: 'Keep it short and positive. Pick a starter and replace the [brackets].' }) : null,
        paraField('gratitude', 'Thank-you paragraph', { use: 'useGratitude' }),
        paraField('handover', 'Handover paragraph', { use: 'useHandover' }),
        paraField('closing', 'Closing paragraph'),
        field('Sign-off', h('input', { class: 'input', type: 'text', list: 'rl-signoffs', value: s.signoff, oninput: (e) => { s.signoff = e.target.value; change(); } })), signList,
        h('p', { class: 'field-hint' }, 'Starters fill in the company and your details from the form. Replace everything in [brackets] with your own words.'),
      ]),
    ];
  }
  const rebuild = () => { formHost.replaceChildren(...buildForm()); change(); };

  const makePdf = async () => { await fontsReady; const { el, page } = buildLetter(s); return flowToPdf(el, { pageH: page.h / PX, top: 56, bottom: 56, title: `${s.name || 'Resignation letter'}: Resignation letter`, author: s.name, subject: letterParts(s).emailSubject }); };
  const base = () => safeName(`${s.name || 'resignation'} resignation letter${s.company ? ` ${s.company}` : ''}`).replace(/\s+/g, '-');
  const bar = exportBar([
    { label: 'Download PDF', primary: true, icon: 'FileDown', run: async () => [pdfItem(await makePdf(), `${base()}.pdf`)] },
    { label: 'Word (.docx)', icon: 'FileText', run: async () => [{ name: `${base()}.docx`, blob: await buildLetterDocx(s) }] },
  ]);
  const copyBtn = button('Copy as email', async () => {
    const text = emailText(s).text; emailBox.value = text;
    let done = false;
    try { await navigator.clipboard.writeText(text); done = true; } catch { emailBox.focus(); emailBox.select(); try { done = document.execCommand('copy'); } catch { /* ignore */ } }
    copyBtn.lastChild.textContent = done ? 'Copied' : 'Select the text below to copy';
    setTimeout(() => { copyBtn.lastChild.textContent = 'Copy as email'; }, 1600);
  }, { variant: 'secondary', iconName: 'Mail' });
  const email = h('div', { class: 'rl-email' },
    h('div', { class: 'cr-row' }, copyBtn),
    field('Email version (subject and body)', emailBox, 'Paste into your email app. The first line is the subject.'));
  const tools = h('div', { class: 'cr-row' },
    button('Load example', () => { if ((s.name || s.company) && !confirm('Replace what you have with the example?')) return; s = normalise({ ...structuredClone(SAMPLE), date: todayIso() }); d.data = s; rebuild(); }, { variant: 'ghost', iconName: 'Sparkles' }),
    button('Clear', () => { if (!confirm('Clear everything?')) return; s = normalise(blank()); d.data = s; rebuild(); }, { variant: 'ghost', iconName: 'Trash2' }));

  root.append(editorLayout(formHost, [preview.el, info, bar, email, tools, h('p', { class: 'field-hint' }, 'Your draft is saved automatically on this device. Nothing is uploaded.')]));
  formHost.replaceChildren(...buildForm());
  await fontsReady.catch(() => {});
  render();
  return () => preview.destroy();
}
