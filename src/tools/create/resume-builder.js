// Resume / CV Builder: structured form → ATS-friendly PDF (real text), DOCX and LaTeX, with JSON and JSON Resume import/export.
import { h, button, icon, download } from '../../ui.js';
import { toLatex, toJsonResume, fromJsonResume } from './_resume-export.mjs';
import { PAGES, PX, loadFonts, stack, ensureDocCss, flowToPdf, previewBox } from './_create-doc.js';
import { esc, draft, txt, area, pick, color, section, grid, field, imageField, exportBar, editorLayout, pdfItem, safeName, listEditor, debounce } from './_create-ui.js';

const SECTION_LABELS = { summary: 'Profile', experience: 'Experience', education: 'Education', skills: 'Skills', projects: 'Projects', custom: 'Additional' };
const blank = () => ({
  template: 'classic', accent: '#1f3a5f', page: 'a4', photo: '',
  name: '', title: '', email: '', phone: '', location: '', links: [],
  summary: '', experience: [], education: [], skills: [], projects: [], custom: [],
  order: ['summary', 'experience', 'education', 'skills', 'projects', 'custom'],
});
export const SAMPLE = {
  ...blank(), name: 'Aarav Mehta', title: 'Senior Product Designer', email: 'aarav@example.com', phone: '+91 98765 43210', location: 'Bengaluru, India',
  links: [{ label: 'Portfolio', url: 'aarav.design' }, { label: 'LinkedIn', url: 'linkedin.com/in/aaravmehta' }],
  summary: 'Product designer with 8 years of experience shipping consumer and B2B software. I lead discovery, turn research into clear product direction, and work closely with engineering to ship.',
  experience: [
    { role: 'Senior Product Designer', company: 'Northwind Labs', location: 'Bengaluru', start: 'Mar 2021', end: 'Present', bullets: 'Led the redesign of the onboarding flow, raising activation from 41% to 58%.\nBuilt and maintained a design system used by 6 product teams.\nMentored four designers; ran weekly critique.' },
    { role: 'Product Designer', company: 'Blue Harbor', location: 'Pune', start: 'Jun 2017', end: 'Feb 2021', bullets: 'Designed the mobile checkout used by 2M monthly customers.\nCut support tickets about billing by 30% with a clearer invoices page.' },
  ],
  education: [{ degree: 'B.Des, Interaction Design', school: 'National Institute of Design', location: 'Ahmedabad', start: '2013', end: '2017', details: '' }],
  skills: [{ name: 'Design', items: 'Interaction design, prototyping, design systems, user research' }, { name: 'Tools', items: 'Figma, Framer, HTML/CSS, SQL' }, { name: 'Languages', items: 'English, Hindi (हिन्दी), Kannada' }],
  projects: [{ name: 'Open Transit Maps', link: 'github.com/aarav/transit', desc: 'An open-source, accessible redesign of city bus maps used by two municipal apps.' }],
  custom: [],
};

const bulletsOf = (s) => String(s || '').split('\n').map((x) => x.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
const range = (a, b) => [a, b].filter(Boolean).join(' - ');

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  document.head.append(h('style', {}, `
  .res { --a: #1f3a5f; padding: 0 56px; font-size: 12.5px; line-height: 1.5; color: #1c1f26; }
  .res h1 { font-size: 27px; line-height: 1.15; font-weight: 700; } .res .role { font-size: 14px; color: #4a5160; margin-top: 3px; }
  .res .contact { display: flex; flex-wrap: wrap; gap: 2px 14px; margin-top: 8px; color: #3a404c; font-size: 12px; }
  .res h2 { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.2px; color: var(--a); margin: 20px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #c9ced8; }
  .res .entry { margin-bottom: 11px; } .res .entry:last-child { margin-bottom: 0; }
  .res .eh { display: flex; justify-content: space-between; gap: 16px; align-items: baseline; } .res .eh b { font-weight: 600; font-size: 13px; }
  .res .eh span { color: #4a5160; white-space: nowrap; font-size: 12px; } .res .sub { color: #4a5160; }
  .res ul { margin-top: 4px; } .res li { position: relative; padding-left: 14px; margin-top: 2px; }
  .res li i { position: absolute; left: 2px; top: 8px; width: 4px; height: 4px; border-radius: 2px; background: #4a5160; }
  .res p { white-space: pre-wrap; } .res .sk { display: flex; gap: 10px; margin-top: 3px; } .res .sk b { font-weight: 600; flex: none; width: 110px; }
  .res .top { display: flex; gap: 20px; align-items: center; } .res .top > div { flex: 1; min-width: 0; }
  .res .photo { width: 84px; height: 84px; border-radius: 42px; flex: none; }
  .res.t-classic { font-family: ${stack('source-serif-4')}; font-size: 13px; }
  .res.t-classic .top { text-align: center; } .res.t-classic .contact { justify-content: center; } .res.t-classic h1 { font-weight: 600; font-size: 29px; }
  .res.t-classic h2 { font-family: ${stack('inter')}; color: #1c1f26; border-bottom: 1px solid #1c1f26; }
  .res.t-modern { font-family: ${stack('inter')}; } .res.t-modern h1 { color: var(--a); }
  .res.t-modern h2 { border-bottom: 0; padding-bottom: 0; margin-bottom: 6px; } .res.t-modern .rule { height: 3px; width: 44px; background: var(--a); margin-top: 12px; }
  .res.t-compact { font-family: ${stack('inter')}; font-size: 11.5px; line-height: 1.42; padding: 0 46px; }
  .res.t-compact h1 { font-size: 22px; } .res.t-compact h2 { margin: 13px 0 6px; font-size: 10px; } .res.t-compact .entry { margin-bottom: 7px; }
  .res.t-compact .eh b { font-size: 12px; } .res.t-compact .eh span, .res.t-compact .contact { font-size: 11px; } .res.t-compact li i { top: 7px; }
  `));
}

function sectionHtml(s, key) {
  const head = (t) => `<h2>${esc(t)}</h2>`;
  const ul = (text) => { const b = bulletsOf(text); return b.length ? `<ul>${b.map((x) => `<li><i></i>${esc(x)}</li>`).join('')}</ul>` : ''; };
  if (key === 'summary') return s.summary.trim() ? `<section>${head(SECTION_LABELS.summary)}<p>${esc(s.summary.trim())}</p></section>` : '';
  if (key === 'experience') {
    const list = s.experience.filter((e) => e.role || e.company);
    return list.length ? `<section>${head(SECTION_LABELS.experience)}${list.map((e) => `<div class="entry"><div data-keep><div class="eh"><b>${esc(e.role)}</b><span>${esc(range(e.start, e.end))}</span></div><div class="sub">${esc([e.company, e.location].filter(Boolean).join(' · '))}</div></div>${ul(e.bullets)}</div>`).join('')}</section>` : '';
  }
  if (key === 'education') {
    const list = s.education.filter((e) => e.degree || e.school);
    return list.length ? `<section>${head(SECTION_LABELS.education)}${list.map((e) => `<div class="entry"><div data-keep><div class="eh"><b>${esc(e.degree)}</b><span>${esc(range(e.start, e.end))}</span></div><div class="sub">${esc([e.school, e.location].filter(Boolean).join(' · '))}</div></div>${e.details ? ul(e.details) : ''}</div>`).join('')}</section>` : '';
  }
  if (key === 'skills') {
    const list = s.skills.filter((e) => e.items);
    return list.length ? `<section>${head(SECTION_LABELS.skills)}${list.map((e) => (e.name ? `<div class="sk"><b>${esc(e.name)}</b><span>${esc(e.items)}</span></div>` : `<p>${esc(e.items)}</p>`)).join('')}</section>` : '';
  }
  if (key === 'projects') {
    const list = s.projects.filter((e) => e.name);
    return list.length ? `<section>${head(SECTION_LABELS.projects)}${list.map((e) => `<div class="entry"><div class="eh" data-keep><b>${esc(e.name)}</b><span>${esc(e.link || '')}</span></div>${e.desc ? `<p>${esc(e.desc)}</p>` : ''}</div>`).join('')}</section>` : '';
  }
  if (key === 'custom') return s.custom.filter((e) => e.title && e.body).map((e) => `<section>${head(e.title)}${/\n/.test(e.body.trim()) ? ul(e.body) : `<p>${esc(e.body.trim())}</p>`}</section>`).join('');
  return '';
}

export function buildResume(s) {
  css();
  const page = PAGES[s.page] || PAGES.a4;
  const contact = [s.email, s.phone, s.location, ...s.links.filter((l) => l.url).map((l) => (l.label ? `${l.label}: ${l.url}` : l.url))].filter(Boolean);
  const el = h('div', { class: `cdoc res t-${s.template}`, style: { width: `${page.w / PX}px`, height: 'auto', '--a': s.accent } });
  el.innerHTML = `<div class="top">${s.photo && s.template !== 'classic' ? `<img class="photo" src="${esc(s.photo)}" alt="">` : ''}<div><h1>${esc(s.name || 'Your Name')}</h1>${s.title ? `<div class="role">${esc(s.title)}</div>` : ''}<div class="contact">${contact.map((c) => `<span>${esc(c)}</span>`).join('')}</div></div></div>${s.template === 'modern' ? '<div class="rule"></div>' : ''}${s.order.map((k) => sectionHtml(s, k)).join('')}`;
  return { el, page };
}

/** Square-crop a photo to a round PNG so it renders identically everywhere. */
async function roundPhoto(dataUrl) {
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = dataUrl; });
  const n = Math.min(img.naturalWidth, img.naturalHeight, 400);
  const c = document.createElement('canvas'); c.width = c.height = n;
  const ctx = c.getContext('2d');
  ctx.beginPath(); ctx.arc(n / 2, n / 2, n / 2, 0, Math.PI * 2); ctx.clip();
  const m = Math.min(img.naturalWidth, img.naturalHeight);
  ctx.drawImage(img, (img.naturalWidth - m) / 2, (img.naturalHeight - m) / 2, m, m, 0, 0, n, n);
  return c.toDataURL('image/png');
}

export async function buildDocx(s) {
  const { Document, Packer, Paragraph, TextRun, AlignmentType, TabStopType, BorderStyle, convertMillimetersToTwip } = await import('docx');
  const font = s.template === 'classic' ? 'Georgia' : 'Calibri';
  const accent = s.template === 'classic' ? '1C1F26' : s.accent.replace('#', '');
  const center = s.template === 'classic';
  const pageW = s.page === 'letter' ? 215.9 : 210; const pageHmm = s.page === 'letter' ? 279.4 : 297; const margin = 18;
  const rightTab = convertMillimetersToTwip(pageW - margin * 2);
  const out = [];
  const P = (children, opts = {}) => out.push(new Paragraph({ children, spacing: { after: 40 }, ...opts }));
  const R = (text, o = {}) => new TextRun({ text, font, size: 21, ...o });
  P([R(s.name || 'Your Name', { bold: true, size: 44, color: center ? '1C1F26' : accent })], { alignment: center ? AlignmentType.CENTER : AlignmentType.LEFT, spacing: { after: 30 } });
  if (s.title) P([R(s.title, { size: 24, color: '4A5160' })], { alignment: center ? AlignmentType.CENTER : AlignmentType.LEFT });
  const contact = [s.email, s.phone, s.location, ...s.links.filter((l) => l.url).map((l) => (l.label ? `${l.label}: ${l.url}` : l.url))].filter(Boolean);
  if (contact.length) P([R(contact.join('  |  '), { size: 19, color: '3A404C' })], { alignment: center ? AlignmentType.CENTER : AlignmentType.LEFT, spacing: { after: 80 } });
  const H = (t) => P([R(t.toUpperCase(), { bold: true, size: 19, color: accent, characterSpacing: 20 })], { spacing: { before: 240, after: 90 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'C9CED8', space: 2 } }, keepNext: true });
  const two = (a, b) => P([R(a, { bold: true, size: 22 }), ...(b ? [R(`\t${b}`, { color: '4A5160', size: 20 })] : [])], { tabStops: [{ type: TabStopType.RIGHT, position: rightTab }], spacing: { after: 10 }, keepNext: true });
  const bullets = (text) => bulletsOf(text).forEach((b) => P([R(b)], { bullet: { level: 0 }, spacing: { after: 20 } }));
  for (const key of s.order) {
    if (key === 'summary' && s.summary.trim()) { H(SECTION_LABELS.summary); P([R(s.summary.trim())]); }
    if (key === 'experience' && s.experience.some((e) => e.role || e.company)) {
      H(SECTION_LABELS.experience);
      for (const e of s.experience.filter((x) => x.role || x.company)) { two(e.role, range(e.start, e.end)); P([R([e.company, e.location].filter(Boolean).join(' · '), { color: '4A5160' })]); bullets(e.bullets); P([], { spacing: { after: 60 } }); }
    }
    if (key === 'education' && s.education.some((e) => e.degree || e.school)) {
      H(SECTION_LABELS.education);
      for (const e of s.education.filter((x) => x.degree || x.school)) { two(e.degree, range(e.start, e.end)); P([R([e.school, e.location].filter(Boolean).join(' · '), { color: '4A5160' })]); if (e.details) bullets(e.details); }
    }
    if (key === 'skills' && s.skills.some((e) => e.items)) { H(SECTION_LABELS.skills); for (const e of s.skills.filter((x) => x.items)) P([...(e.name ? [R(`${e.name}: `, { bold: true })] : []), R(e.items)]); }
    if (key === 'projects' && s.projects.some((e) => e.name)) { H(SECTION_LABELS.projects); for (const e of s.projects.filter((x) => x.name)) { two(e.name, e.link); if (e.desc) P([R(e.desc)]); } }
    if (key === 'custom') for (const e of s.custom.filter((x) => x.title && x.body)) { H(e.title); if (/\n/.test(e.body.trim())) bullets(e.body); else P([R(e.body.trim())]); }
  }
  const m = convertMillimetersToTwip(margin);
  const doc = new Document({ creator: s.name || 'OneForAll', title: `${s.name || 'Resume'}: Resume`, sections: [{ properties: { page: { size: { width: convertMillimetersToTwip(pageW), height: convertMillimetersToTwip(pageHmm) }, margin: { top: m, bottom: m, left: m, right: m } } }, children: out }] });
  return Packer.toBlob(doc);
}

export async function mount(root) {
  ensureDocCss();
  const d = draft('resume', blank());
  let s = d.data;
  for (const k of ['links', 'experience', 'education', 'skills', 'projects', 'custom']) if (!Array.isArray(s[k])) s[k] = [];
  if (!Array.isArray(s.order) || s.order.length !== 6) s.order = blank().order;
  const preview = previewBox({ maxHeight: 780 });
  const fontsReady = loadFonts(['inter', 'source-serif-4']);
  const info = h('div', { class: 'cr-meta' });

  const render = () => {
    const { el, page } = buildResume(s);
    el.style.minHeight = `${page.h / PX}px`; el.style.paddingTop = '46px'; el.style.paddingBottom = '46px';
    preview.set([el]);
    requestAnimationFrame(() => { const n = Math.max(1, Math.ceil((el.offsetHeight - 92) / (page.h / PX - 92) - 0.02)); info.textContent = n > 1 ? `About ${n} pages. Most recruiters prefer one or two.` : 'Fits on one page.'; });
  };
  const change = debounce(() => { d.data = s; render(); }, 150);
  const formHost = h('div', { class: 'cr-form' });

  function orderEditor() {
    const wrap = h('div', { class: 'cr-list' });
    const draw = () => wrap.replaceChildren(...s.order.map((k, i) => h('div', { class: 'cr-row' }, h('span', { class: 'grow' }, SECTION_LABELS[k]),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move ${SECTION_LABELS[k]} up`, disabled: i === 0, onclick: () => { [s.order[i - 1], s.order[i]] = [s.order[i], s.order[i - 1]]; draw(); change(); } }, icon('ArrowUp', 16)),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move ${SECTION_LABELS[k]} down`, disabled: i === s.order.length - 1, onclick: () => { [s.order[i + 1], s.order[i]] = [s.order[i], s.order[i + 1]]; draw(); change(); } }, icon('ArrowDown', 16)))));
    draw();
    return wrap;
  }

  function buildForm() {
    return [
      section('Design', [
        grid(field('Template', pick(s, 'template', [['classic', 'Classic serif'], ['modern', 'Modern'], ['compact', 'Compact']], change)), field('Paper', pick(s, 'page', [['a4', 'A4'], ['letter', 'US Letter']], change))),
        grid(field('Accent colour', color(s, 'accent', change)), field('Photo (optional; Modern & Compact)', imageField(s, 'photo', async () => { if (s.photo && !s.photo.startsWith('data:image/png;round')) { try { s.photo = await roundPhoto(s.photo); } catch { /* keep */ } } change(); }, { label: 'Add photo', max: 500 }))),
        h('p', { class: 'field-hint' }, 'All templates are single-column with real text, so applicant tracking systems (ATS) can read them.'),
      ]),
      section('Your details', [
        grid(field('Full name', txt(s, 'name', change, { autocomplete: 'name' })), field('Job title', txt(s, 'title', change)),
          field('Email', txt(s, 'email', change, { type: 'email', autocomplete: 'email' })), field('Phone', txt(s, 'phone', change, { type: 'tel', autocomplete: 'tel' }))),
        field('Location', txt(s, 'location', change)),
        field('Links', listEditor(s.links, { render: (l) => grid(field('Label', txt(l, 'label', change, { placeholder: 'LinkedIn' })), field('URL', txt(l, 'url', change, { placeholder: 'linkedin.com/in/you' }))), add: () => ({ label: '', url: '' }), addLabel: 'Add link', onChange: change })),
      ]),
      section('Profile', field('Summary', area(s, 'summary', change, { rows: 4, placeholder: 'Two or three sentences about who you are and what you do best.' }))),
      section('Experience', listEditor(s.experience, { render: (e) => [grid(field('Job title', txt(e, 'role', change)), field('Company', txt(e, 'company', change)), field('Start', txt(e, 'start', change, { placeholder: 'Mar 2021' })), field('End', txt(e, 'end', change, { placeholder: 'Present' }))), field('Location', txt(e, 'location', change)), field('Achievements (one per line)', area(e, 'bullets', change, { rows: 4 }))], add: () => ({ role: '', company: '', location: '', start: '', end: '', bullets: '' }), addLabel: 'Add job', onChange: change })),
      section('Education', listEditor(s.education, { render: (e) => [grid(field('Degree / course', txt(e, 'degree', change)), field('School', txt(e, 'school', change)), field('Start', txt(e, 'start', change)), field('End', txt(e, 'end', change))), field('Location', txt(e, 'location', change)), field('Details (optional, one per line)', area(e, 'details', change, { rows: 2 }))], add: () => ({ degree: '', school: '', location: '', start: '', end: '', details: '' }), addLabel: 'Add education', onChange: change })),
      section('Skills', listEditor(s.skills, { render: (e) => grid(field('Group (optional)', txt(e, 'name', change, { placeholder: 'Tools' })), field('Skills', txt(e, 'items', change, { placeholder: 'Figma, SQL, ...' }))), add: () => ({ name: '', items: '' }), addLabel: 'Add skill group', onChange: change })),
      section('Projects', listEditor(s.projects, { render: (e) => [grid(field('Name', txt(e, 'name', change)), field('Link (optional)', txt(e, 'link', change))), field('Description', area(e, 'desc', change, { rows: 2 }))], add: () => ({ name: '', link: '', desc: '' }), addLabel: 'Add project', onChange: change }), { open: false }),
      section('Custom sections', listEditor(s.custom, { render: (e) => [field('Heading', txt(e, 'title', change, { placeholder: 'Certifications, Awards, Languages...' })), field('Content (several lines become a bullet list)', area(e, 'body', change, { rows: 3 }))], add: () => ({ title: '', body: '' }), addLabel: 'Add section', onChange: change }), { open: false }),
      section('Section order', orderEditor(), { open: false }),
    ];
  }
  const rebuild = () => { formHost.replaceChildren(...buildForm()); change(); };

  const makePdf = async () => { await fontsReady; const { el, page } = buildResume(s); return flowToPdf(el, { pageH: page.h / PX, top: 46, bottom: 46, title: `${s.name || 'Resume'}: Resume`, author: s.name, subject: s.title }); };
  const base = () => safeName(`${s.name || 'resume'} resume`).replace(/\s+/g, '-');
  const bar = exportBar([
    { label: 'Download PDF', primary: true, icon: 'FileDown', run: async () => [pdfItem(await makePdf(), `${base()}.pdf`)] },
    { label: 'Word (.docx)', icon: 'FileText', run: async () => [{ name: `${base()}.docx`, blob: await buildDocx(s) }] },
    { label: 'LaTeX (.tex)', icon: 'FileCode', run: async () => {
      const { tex, dropped } = toLatex(s);
      return [{ name: `${base()}.tex`, blob: new Blob([tex], { type: 'application/x-tex' }), note: dropped.length ? `${dropped.length} character${dropped.length > 1 ? 's' : ''} pdfLaTeX can't print were left out (${dropped.slice(0, 8).join(' ')})` : 'Compiles with pdfLaTeX on Overleaf or TeX Live' }];
    } },
    { label: 'JSON Resume', icon: 'Braces', run: async () => [{ name: `${base()}.resume.json`, blob: new Blob([JSON.stringify(toJsonResume(s), null, 2)], { type: 'application/json' }), note: 'jsonresume.org schema v1.0.0' }] },
  ]);
  const importErr = h('div', { class: 'dz-error', hidden: true });
  const importIn = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (typeof j !== 'object' || !j) throw new Error('x');
      if (j.basics && typeof j.basics === 'object') s = fromJsonResume(j, blank);
      else if ('name' in j) s = { ...blank(), ...j };
      else throw new Error('x');
      d.data = s; importErr.hidden = true; rebuild();
    } catch { importErr.textContent = 'That file is not resume data saved from this tool or a JSON Resume file (.json).'; importErr.hidden = false; }
  } });
  const tools = h('div', { class: 'cr-row' },
    button('Load example', () => { if (s.name && !confirm('Replace what you have with the example?')) return; s = structuredClone(SAMPLE); d.data = s; rebuild(); }, { variant: 'ghost', iconName: 'Sparkles' }),
    button('Save data (.json)', () => download(new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' }), `${base()}.json`), { variant: 'ghost', iconName: 'Save' }),
    button('Open data', () => importIn.click(), { variant: 'ghost', iconName: 'FolderOpen' }), importIn,
    button('Clear', () => { if (!confirm('Clear everything?')) return; s = blank(); d.data = s; rebuild(); }, { variant: 'ghost', iconName: 'Trash2' }));

  root.append(editorLayout(formHost, [preview.el, info, bar, tools, importErr, h('p', { class: 'field-hint' }, '"Open data" also reads JSON Resume files (jsonresume.org). Saved automatically on this device. Nothing is uploaded.')]));
  formHost.replaceChildren(...buildForm());
  await fontsReady.catch(() => {});
  render();
  return () => preview.destroy();
}
