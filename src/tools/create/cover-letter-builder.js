// Cover Letter Builder: form + starter paragraphs → PDF (real text, same engine as the Resume Builder) and DOCX.
import { h, button } from '../../ui.js';
import { PAGES, PX, loadFonts, stack, ensureDocCss, flowToPdf, previewBox } from './_create-doc.js';
import { esc, draft, txt, area, pick, color, section, grid, field, exportBar, editorLayout, pdfItem, safeName, debounce } from './_create-ui.js';
import './_resume.css';

const TEMPLATES = [['classic', 'Classic serif'], ['modern', 'Modern'], ['compact', 'Compact'], ['formal', 'Formal letter']];
const blank = () => ({
  template: 'modern', accent: '#1f3a5f', page: 'a4',
  name: '', title: '', email: '', phone: '', location: '', link: '',
  date: '', recipient: '', recipientTitle: '', company: '', address: '', role: '', subject: '',
  greeting: '', opening: '', body: '', closing: '', signoff: 'Kind regards,',
});
const SAMPLE = {
  ...blank(), name: 'Aarav Mehta', title: 'Senior Product Designer', email: 'aarav@example.com', phone: '+91 98765 43210', location: 'Bengaluru, India', link: 'linkedin.com/in/aaravmehta',
  recipient: 'Priya Nair', recipientTitle: 'Head of Design', company: 'Lumen Health', address: '12 MG Road\nBengaluru 560001', role: 'Lead Product Designer',
  opening: 'I am writing to apply for the Lead Product Designer role at Lumen Health. I have spent eight years designing consumer and B2B products, most recently leading onboarding and design-system work at Northwind Labs.',
  body: 'At Northwind, I led the redesign of our onboarding flow, which raised activation from 41% to 58% in two quarters. I did it by pairing weekly usability tests with tight collaboration with engineering, so we could ship and measure small changes quickly.\n\nI also built and maintained a design system now used by six product teams. Your posting mentions scaling design across a growing product line; that is exactly the work I enjoy most.',
  closing: 'Thank you for considering my application. I would welcome the chance to talk about how I can help Lumen Health make care easier to navigate.',
};

// Starter paragraphs. {role}, {company}, {name}, {email}, {phone} are filled in from the form; [brackets] are for the user to edit.
const STARTERS = {
  opening: [
    ['Applying for a role', 'I am writing to apply for the {role} position at {company}. With [number] years of experience in [your field], I am confident I can help your team [what the team needs].'],
    ['Referred by someone', '[Name], [their role] at {company}, suggested I get in touch about the {role} position. [One sentence on why they thought you would be a good fit.]'],
    ['Changing career', 'After [number] years in [previous field], I am moving into [new field], and the {role} position at {company} is exactly the kind of role I have been preparing for.'],
    ['Recent graduate', 'I recently graduated from [university] with a degree in [subject], and I am excited to apply for the {role} position at {company}.'],
  ],
  body: [
    ['A key achievement', 'In my current role at [company], I [achievement with a number, e.g. cut processing time by 30%]. I did this by [how you did it]. I would bring the same focus to {company}.'],
    ['Matching the job requirements', 'Your posting asks for [requirement 1] and [requirement 2]. At [company], I [evidence for requirement 1], and I [evidence for requirement 2].'],
    ['Why this company', 'I admire {company}’s [product, mission or recent news]. [One sentence on why it matters to you and how your work connects to it.]'],
  ],
  closing: [
    ['Thank you and next step', 'Thank you for considering my application. I would welcome the chance to discuss how I can contribute to {company}. You can reach me at {phone} or {email}.'],
    ['Short and polite', 'Thank you for your time. I look forward to hearing from you.'],
    ['I will follow up', 'I would love to talk about how my experience fits the {role} role. I will follow up next week, and I am happy to share work samples in the meantime.'],
  ],
};
const SIGNOFFS = ['Kind regards,', 'Best regards,', 'Sincerely,', 'Yours sincerely,', 'Yours faithfully,', 'Respectfully,', 'Thank you,'];

const paras = (t) => String(t || '').replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const todayStr = (page) => new Date().toLocaleDateString(page === 'letter' ? 'en-US' : 'en-GB', { year: 'numeric', month: 'long', day: 'numeric' });
const greetingOf = (s) => s.greeting.trim() || (s.recipient.trim() ? `Dear ${s.recipient.trim()},` : 'Dear Hiring Manager,');
const dateOf = (s) => s.date.trim() || todayStr(s.page);
const contactOf = (s) => [s.email, s.phone, s.location, s.link].map((x) => String(x || '').trim()).filter(Boolean);
const recipientLines = (s) => [s.recipient, s.recipientTitle, s.company, ...String(s.address || '').split('\n')].map((x) => String(x || '').trim()).filter(Boolean);
const placeholders = (s) => [s.opening, s.body, s.closing, s.greeting, s.subject].join('\n').match(/\[[^\]\n]{1,80}\]/g) || [];

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  document.head.append(h('style', {}, `
  .rs-letter { --a: #1f3a5f; padding: 0 64px; font-size: 13px; line-height: 1.6; color: #1c1f26; }
  .rs-letter h1 { font-size: 26px; line-height: 1.15; font-weight: 700; }
  .rs-letter .rs-l-role { font-size: 14px; color: #4a5160; margin-top: 3px; }
  .rs-letter .rs-l-contact { display: flex; flex-wrap: wrap; gap: 2px 14px; margin-top: 8px; color: #3a404c; font-size: 12px; }
  .rs-letter .rs-l-rule { height: 1px; background: #c9ced8; margin-top: 16px; }
  .rs-letter .rs-l-date { margin-top: 28px; }
  .rs-letter .rs-l-to { margin-top: 18px; white-space: pre-wrap; }
  .rs-letter .rs-l-subj { margin-top: 18px; font-weight: 600; }
  .rs-letter .rs-l-greet { margin-top: 18px; }
  .rs-letter .rs-l-p { margin-top: 12px; white-space: pre-wrap; }
  .rs-letter .rs-l-sign { margin-top: 22px; }
  .rs-letter .rs-l-signname { margin-top: 34px; font-weight: 600; }
  .rs-letter.rs-t-classic { font-family: ${stack('source-serif-4')}; font-size: 13.5px; }
  .rs-letter.rs-t-classic .rs-l-top { text-align: center; } .rs-letter.rs-t-classic .rs-l-contact { justify-content: center; }
  .rs-letter.rs-t-classic h1 { font-weight: 600; font-size: 28px; } .rs-letter.rs-t-classic .rs-l-rule { background: #1c1f26; }
  .rs-letter.rs-t-modern { font-family: ${stack('inter')}; } .rs-letter.rs-t-modern h1 { color: var(--a); }
  .rs-letter.rs-t-modern .rs-l-rule { height: 3px; width: 44px; background: var(--a); margin-top: 14px; }
  .rs-letter.rs-t-modern .rs-l-subj { color: var(--a); }
  .rs-letter.rs-t-compact { font-family: ${stack('inter')}; font-size: 12px; line-height: 1.5; padding: 0 52px; }
  .rs-letter.rs-t-compact h1 { font-size: 21px; } .rs-letter.rs-t-compact .rs-l-contact { font-size: 11px; }
  .rs-letter.rs-t-compact .rs-l-date { margin-top: 20px; } .rs-letter.rs-t-compact .rs-l-p { margin-top: 9px; }
  .rs-letter.rs-t-formal { font-family: ${stack('source-serif-4')}; font-size: 13.5px; }
  .rs-letter.rs-t-formal .rs-l-from { text-align: right; white-space: pre-wrap; }
  .rs-letter.rs-t-formal .rs-l-from b { font-weight: 600; }
  .rs-letter.rs-t-formal .rs-l-date { text-align: right; margin-top: 18px; }
  `));
}

export function buildLetter(s) {
  css();
  const page = PAGES[s.page] || PAGES.a4;
  const el = h('div', { class: `cdoc rs-letter rs-t-${s.template}`, style: { width: `${page.w / PX}px`, height: 'auto', '--a': s.accent } });
  const name = s.name.trim() || 'Your Name';
  const head = s.template === 'formal'
    ? `<div class="rs-l-from"><b>${esc(name)}</b>${[s.title, s.location, s.phone, s.email, s.link].map((x) => String(x || '').trim()).filter(Boolean).map((x) => `<br>${esc(x)}`).join('')}</div>`
    : `<div class="rs-l-top"><h1>${esc(name)}</h1>${s.title.trim() ? `<div class="rs-l-role">${esc(s.title.trim())}</div>` : ''}<div class="rs-l-contact">${contactOf(s).map((c) => `<span>${esc(c)}</span>`).join('')}</div></div><div class="rs-l-rule"></div>`;
  const to = recipientLines(s);
  el.innerHTML = `${head}<div class="rs-l-date">${esc(dateOf(s))}</div>${to.length ? `<div class="rs-l-to">${to.map(esc).join('\n')}</div>` : ''}${s.subject.trim() ? `<div class="rs-l-subj">${esc(s.subject.trim())}</div>` : ''}<div class="rs-l-greet">${esc(greetingOf(s))}</div>${[s.opening, s.body, s.closing].flatMap(paras).map((p) => `<p class="rs-l-p">${esc(p)}</p>`).join('')}<div class="rs-l-sign" data-keep><div>${esc(s.signoff.trim() || 'Kind regards,')}</div><div class="rs-l-signname">${esc(name)}</div></div>`;
  return { el, page };
}

export async function buildLetterDocx(s) {
  const { Document, Packer, Paragraph, TextRun, AlignmentType, BorderStyle, convertMillimetersToTwip } = await import('docx');
  const serif = s.template === 'classic' || s.template === 'formal';
  const font = serif ? 'Georgia' : 'Calibri';
  const accent = s.template === 'modern' ? s.accent.replace('#', '') : '1C1F26';
  const center = s.template === 'classic'; const formal = s.template === 'formal';
  const pageW = s.page === 'letter' ? 215.9 : 210; const pageHmm = s.page === 'letter' ? 279.4 : 297; const margin = s.template === 'compact' ? 18 : 22;
  const size = s.template === 'compact' ? 21 : 22;
  const out = [];
  const R = (text, o = {}) => new TextRun({ text, font, size, ...o });
  const P = (children, opts = {}) => out.push(new Paragraph({ children, spacing: { after: 0, line: 300 }, ...opts }));
  const name = s.name.trim() || 'Your Name';
  if (formal) {
    const lines = [s.title, s.location, s.phone, s.email, s.link].map((x) => String(x || '').trim()).filter(Boolean);
    P([R(name, { bold: true }), ...lines.flatMap((l) => [new TextRun({ break: 1 }), R(l)])], { alignment: AlignmentType.RIGHT });
    P([R(dateOf(s))], { alignment: AlignmentType.RIGHT, spacing: { before: 280 } });
  } else {
    const al = center ? AlignmentType.CENTER : AlignmentType.LEFT;
    P([R(name, { bold: true, size: s.template === 'compact' ? 40 : 48, color: accent })], { alignment: al, spacing: { after: 40 } });
    if (s.title.trim()) P([R(s.title.trim(), { size: 24, color: '4A5160' })], { alignment: al });
    const c = contactOf(s);
    P(c.length ? [R(c.join('  |  '), { size: 19, color: '3A404C' })] : [], { alignment: al, spacing: { before: 60, after: 120 }, border: { bottom: { style: BorderStyle.SINGLE, size: s.template === 'modern' ? 12 : 6, color: s.template === 'modern' ? accent : (center ? '1C1F26' : 'C9CED8'), space: 6 } } });
    P([R(dateOf(s))], { spacing: { before: 360 } });
  }
  const to = recipientLines(s);
  if (to.length) P(to.flatMap((l, i) => (i ? [new TextRun({ break: 1 }), R(l)] : [R(l)])), { spacing: { before: 240 } });
  if (s.subject.trim()) P([R(s.subject.trim(), { bold: true, color: s.template === 'modern' ? accent : undefined })], { spacing: { before: 240 } });
  P([R(greetingOf(s))], { spacing: { before: 240 } });
  for (const p of [s.opening, s.body, s.closing].flatMap(paras)) P(p.split('\n').flatMap((l, i) => (i ? [new TextRun({ break: 1 }), R(l)] : [R(l)])), { spacing: { before: 160, line: 300 } });
  P([R(s.signoff.trim() || 'Kind regards,')], { spacing: { before: 280 }, keepNext: true });
  P([R(name, { bold: true })], { spacing: { before: 480 } });
  const m = convertMillimetersToTwip(margin);
  const doc = new Document({ creator: s.name || 'OneForAll', title: `${s.name || 'Cover letter'} — Cover letter`, sections: [{ properties: { page: { size: { width: convertMillimetersToTwip(pageW), height: convertMillimetersToTwip(pageHmm) }, margin: { top: m, bottom: m, left: m, right: m } } }, children: out }] });
  return Packer.toBlob(doc);
}

/** Resume Builder draft, if there is one on this device. */
function resumeDraft() {
  try { const j = JSON.parse(localStorage.getItem('ofa-create-resume') || 'null'); return j && typeof j === 'object' && (j.name || j.email) ? j : null; } catch { return null; }
}

export async function mount(root) {
  ensureDocCss();
  const d = draft('cover-letter', blank());
  let s = d.data;
  for (const k of Object.keys(blank())) if (typeof s[k] !== 'string') s[k] = blank()[k];
  if (!TEMPLATES.some(([v]) => v === s.template)) s.template = 'modern';
  const preview = previewBox({ maxHeight: 780 });
  const fontsReady = loadFonts(['inter', 'source-serif-4']);
  const info = h('div', { class: 'cr-meta' });

  const render = () => {
    const { el, page } = buildLetter(s);
    el.style.minHeight = `${page.h / PX}px`; el.style.paddingTop = '56px'; el.style.paddingBottom = '56px';
    preview.set([el]);
    requestAnimationFrame(() => {
      const n = Math.max(1, Math.ceil((el.offsetHeight - 112) / (page.h / PX - 112) - 0.02));
      const ph = placeholders(s);
      info.textContent = [n > 1 ? `About ${n} pages — a cover letter should fit on one.` : 'Fits on one page.', ph.length ? `${ph.length} placeholder${ph.length > 1 ? 's' : ''} in [brackets] still to replace.` : ''].filter(Boolean).join(' ');
    });
  };
  const change = debounce(() => { d.data = s; render(); }, 150);
  const formHost = h('div', { class: 'cr-form' });

  const fill = (t) => t.replace(/\{(role|company|name|email|phone)\}/g, (_, k) => {
    const v = String(s[k] || '').trim();
    return v || { role: '[job title]', company: '[company]', name: '[your name]', email: '[email]', phone: '[phone]' }[k];
  });
  /** Paragraph text area with a "Insert a starter" picker above it. */
  function paraField(key, label, rows, hint) {
    const ta = area(s, key, change, { rows });
    const sel = h('select', { class: 'input rs-starter', 'aria-label': `Insert a starter ${label.toLowerCase()} paragraph`, onchange: () => {
      const i = sel.value; sel.value = '';
      if (i === '') return;
      const text = fill(STARTERS[key][+i][1]);
      s[key] = s[key].trim() ? `${s[key].replace(/\s+$/, '')}\n\n${text}` : text;
      ta.value = s[key]; change(); ta.focus();
    } }, h('option', { value: '' }, 'Insert a starter…'), STARTERS[key].map(([l], i) => h('option', { value: String(i) }, l)));
    return h('div', { class: 'field' }, h('div', { class: 'rs-para-head' }, h('span', { class: 'field-label' }, label), sel), ta, hint ? h('span', { class: 'field-hint' }, hint) : null);
  }

  function buildForm() {
    const rd = resumeDraft();
    const signList = h('datalist', { id: 'rs-signoffs' }, SIGNOFFS.map((x) => h('option', { value: x })));
    return [
      section('Design', [
        grid(field('Template', pick(s, 'template', TEMPLATES, change)), field('Paper', pick(s, 'page', [['a4', 'A4'], ['letter', 'US Letter']], change))),
        field('Accent colour (Modern)', color(s, 'accent', change)),
      ]),
      section('Your details', [
        rd ? h('div', { class: 'rs-note' }, h('span', {}, `Found Resume Builder details for ${rd.name || rd.email} on this device.`),
          button('Use my details from Resume Builder', () => {
            const links = Array.isArray(rd.links) ? rd.links.filter((l) => l && l.url) : [];
            Object.assign(s, { name: rd.name || '', title: rd.title || '', email: rd.email || '', phone: rd.phone || '', location: rd.location || '', link: (links.find((l) => /linkedin/i.test(`${l.label} ${l.url}`)) || links[0] || {}).url || '' });
            if (['classic', 'modern', 'compact'].includes(rd.template)) s.template = rd.template;
            if (/^#[0-9a-f]{6}$/i.test(rd.accent || '')) s.accent = rd.accent;
            if (rd.page === 'a4' || rd.page === 'letter') s.page = rd.page;
            rebuild();
          }, { variant: 'secondary', iconName: 'UserRound' })) : null,
        grid(field('Full name', txt(s, 'name', change, { autocomplete: 'name' })), field('Job title (optional)', txt(s, 'title', change)),
          field('Email', txt(s, 'email', change, { type: 'email', autocomplete: 'email' })), field('Phone', txt(s, 'phone', change, { type: 'tel', autocomplete: 'tel' })),
          field('Location or address', txt(s, 'location', change)), field('LinkedIn or website', txt(s, 'link', change, { placeholder: 'linkedin.com/in/you' }))),
      ]),
      section('Recipient', [
        grid(field('Date', txt(s, 'date', change, { placeholder: `Today (${todayStr(s.page)})` })), field('Job you are applying for', txt(s, 'role', change, { placeholder: 'Product Designer' })),
          field('Recipient name', txt(s, 'recipient', change, { placeholder: 'Leave empty if unknown' })), field('Recipient job title', txt(s, 'recipientTitle', change, { placeholder: 'Hiring Manager' }))),
        field('Company', txt(s, 'company', change)),
        field('Company address (optional)', area(s, 'address', change, { rows: 2 })),
        field('Subject line (optional)', txt(s, 'subject', change, { placeholder: 'Application for Product Designer' })),
      ]),
      section('Letter', [
        field('Greeting', txt(s, 'greeting', change, { placeholder: 'Dear Hiring Manager,' }), 'Leave empty to use “Dear [recipient name],” or “Dear Hiring Manager,”.'),
        paraField('opening', 'Opening paragraph', 3, 'Say which job you want and why you are a good fit, in two or three sentences.'),
        paraField('body', 'Main paragraphs', 7, 'One or two short paragraphs with evidence: achievements, numbers, and how they match the job. Leave a blank line between paragraphs.'),
        paraField('closing', 'Closing paragraph', 3),
        field('Sign-off', h('input', { class: 'input', type: 'text', list: 'rs-signoffs', value: s.signoff, oninput: (e) => { s.signoff = e.target.value; change(); } })), signList,
        h('p', { class: 'field-hint' }, 'Starters fill in the job and company from the Recipient section. Replace everything in [brackets] with your own words.'),
      ]),
    ];
  }
  const rebuild = () => { formHost.replaceChildren(...buildForm()); change(); };

  const makePdf = async () => { await fontsReady; const { el, page } = buildLetter(s); return flowToPdf(el, { pageH: page.h / PX, top: 56, bottom: 56, title: `${s.name || 'Cover letter'} — Cover letter`, author: s.name, subject: s.role ? `Application for ${s.role}` : 'Cover letter' }); };
  const base = () => safeName(`${s.name || 'cover'} cover letter${s.company ? ` ${s.company}` : ''}`).replace(/\s+/g, '-');
  const bar = exportBar([
    { label: 'Download PDF', primary: true, icon: 'FileDown', run: async () => [pdfItem(await makePdf(), `${base()}.pdf`)] },
    { label: 'Word (.docx)', icon: 'FileText', run: async () => [{ name: `${base()}.docx`, blob: await buildLetterDocx(s) }] },
  ]);
  const tools = h('div', { class: 'cr-row' },
    button('Load example', () => { if ((s.name || s.opening) && !confirm('Replace what you have with the example?')) return; s = structuredClone(SAMPLE); d.data = s; rebuild(); }, { variant: 'ghost', iconName: 'Sparkles' }),
    button('Clear', () => { if (!confirm('Clear everything?')) return; s = blank(); d.data = s; rebuild(); }, { variant: 'ghost', iconName: 'Trash2' }));

  root.append(editorLayout(formHost, [preview.el, info, bar, tools, h('p', { class: 'field-hint' }, 'Your draft is saved automatically on this device. Nothing is uploaded.')]));
  formHost.replaceChildren(...buildForm());
  await fontsReady.catch(() => {});
  render();
  return () => preview.destroy();
}
