// Resignation Letter Generator logic with no DOM: dates, notice period, letter wording and the email version.
// Dates are ISO strings (YYYY-MM-DD) and all date maths is done in UTC so time zones never shift a day.

export const TEMPLATES = [['classic', 'Classic serif'], ['modern', 'Modern'], ['formal', 'Formal letter']];
export const UNITS = [['days', 'days'], ['weeks', 'weeks'], ['months', 'months']];
export const LETTER_TYPES = [
  ['standard', 'Standard (formal, with notice)', 'A formal resignation that confirms your notice period and last working day.'],
  ['short', 'Short and simple', 'A brief, polite letter with just the essentials.'],
  ['reason', 'With a reason', 'Adds a short paragraph explaining why you are leaving.'],
  ['immediate', 'Immediate / shorter notice request', 'Asks to be relieved earlier than the notice period and offers to discuss a notice buyout or leave adjustment.'],
  ['retirement', 'Retirement', 'Announces your retirement and thanks the company.'],
];
export const SIGNOFFS = ['Yours sincerely,', 'Sincerely,', 'Kind regards,', 'Best regards,', 'With gratitude,', 'Respectfully,', 'Yours faithfully,'];

export const blank = () => ({
  template: 'classic', accent: '#1f3a5f', page: 'a4', type: 'standard',
  name: '', title: '', empId: '', dept: '', email: '', phone: '',
  manager: '', managerTitle: '', company: '', address: '',
  date: '', noticeN: 30, noticeUnit: 'days', lastDay: '', earlyDay: '',
  opening: '', reason: '', gratitude: '', handover: '', closing: '', signoff: 'Yours sincerely,',
  useGratitude: true, useHandover: true,
});
export const SAMPLE = {
  ...blank(), name: 'Aarav Mehta', title: 'Senior Data Analyst', empId: 'NW-20417', dept: 'Analytics', email: 'aarav.mehta@example.com', phone: '+91 98765 43210',
  manager: 'Priya Nair', managerTitle: 'Head of Analytics', company: 'Northwind Labs Pvt Ltd', address: '12 MG Road\nBengaluru 560001',
  noticeN: 30, noticeUnit: 'days',
  gratitude: 'Thank you for the support and guidance you have given me over the past four years. I have especially valued leading the customer insights project, and I have learned a great deal from you and the team.',
};

// Starter paragraphs. {company}, {title}, {manager}, {email}, {phone} are filled in from the form; [brackets] are for the user to edit.
export const STARTERS = {
  reason: [
    ['New opportunity', 'I have accepted an offer for a [new role] position elsewhere, and I feel it is the right next step for my career.'],
    ['Higher studies', 'I have been admitted to [course] at [university], starting in [month and year], and I have decided to study full time.'],
    ['Relocation', 'My family and I are moving to [city or country], so I am no longer able to continue in this role.'],
    ['Personal or family reasons', 'I need to step away for personal and family reasons that need my full attention at this time. [Add more only if you are comfortable sharing it.]'],
    ['Health', 'For health reasons, I need to take time away from work to focus on my recovery. [Add more only if you are comfortable sharing it.]'],
  ],
  gratitude: [
    ['Thank the team', 'Thank you for the support and guidance you have given me over the past [number] years. I have especially valued [a project, skill or experience].'],
    ['Thank my manager', 'I want to thank you personally for [what your manager did for you]. Working with you has helped me grow as a [profession].'],
    ['Brief thanks', 'Thank you for the opportunities I have had at {company}.'],
  ],
  handover: [
    ['Complete current work', 'Before I leave, I will complete [project or task] and bring all my open work to a clear stopping point.'],
    ['Train a replacement', 'I am happy to help find and train my replacement, and to answer questions for the first [number] weeks after I leave.'],
    ['Document my work', 'I will prepare a handover document covering my responsibilities, ongoing work, key contacts and the accounts or access that need to be transferred.'],
  ],
  closing: [
    ['Next steps', 'Please let me know the next steps, including any formalities I need to complete. I wish you and {company} continued success.'],
    ['Stay in touch', 'I hope we can stay in touch. You can reach me at {email} after I leave.'],
    ['Return of company property', 'Please let me know when and where I should return my laptop, ID card and any other company property.'],
  ],
};

/* ---------------- Dates ---------------- */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n) => String(n).padStart(2, '0');

/** Parse 'YYYY-MM-DD' into a UTC Date, or null. */
export function parseIso(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d : null;
}
export const toIso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
/** Today's date on this device as 'YYYY-MM-DD'. */
export function todayIso(now = new Date()) { return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`; }

export function addDays(iso, n) {
  const d = parseIso(iso); if (!d) return '';
  d.setUTCDate(d.getUTCDate() + Math.trunc(n));
  return toIso(d);
}
/** Same day of the month, n months later; clamped to the last day of a shorter month (31 Dec + 2 months = 28 Feb). */
export function addMonths(iso, n) {
  const d = parseIso(iso); if (!d) return '';
  const total = d.getUTCFullYear() * 12 + d.getUTCMonth() + Math.trunc(n);
  const y = Math.floor(total / 12); const mo = total - y * 12;
  const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  return toIso(new Date(Date.UTC(y, mo, Math.min(d.getUTCDate(), last))));
}
/** Notice length as a whole number from 0 to 999. */
export function noticeNum(n) { const v = Math.trunc(Number(n)); return Number.isFinite(v) && v > 0 ? Math.min(v, 999) : 0; }
/** Last working day counted from the letter date: days and weeks are added as calendar days, months keep the day of the month. */
export function lastWorkingDay(iso, n, unit) {
  const k = noticeNum(n);
  if (unit === 'months') return addMonths(iso, k);
  return addDays(iso, unit === 'weeks' ? k * 7 : k);
}
/** '10 December 2026' (A4 / British) or 'December 10, 2026' (US Letter). */
export function formatDate(iso, page = 'a4') {
  const d = parseIso(iso); if (!d) return '';
  const day = d.getUTCDate(); const mon = MONTHS[d.getUTCMonth()]; const y = d.getUTCFullYear();
  return page === 'letter' ? `${mon} ${day}, ${y}` : `${day} ${mon} ${y}`;
}
/** '30 days', '1 month', '2 weeks'. */
export function noticeText(n, unit) {
  const k = noticeNum(n); const u = ['days', 'weeks', 'months'].includes(unit) ? unit : 'days';
  return `${k} ${k === 1 ? u.slice(0, -1) : u}`;
}

/* ---------------- Letter ---------------- */

const t = (x) => String(x ?? '').trim();
export const paras = (x) => String(x || '').replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
export const placeholdersIn = (text) => String(text || '').match(/\[[^\]\n]{1,80}\]/g) || [];

/** Dates used by the letter: letter date, calculated and effective last working day. */
export function datesOf(s, now) {
  const date = parseIso(s.date) ? s.date : todayIso(now);
  const auto = lastWorkingDay(date, s.noticeN, s.noticeUnit);
  const last = parseIso(s.lastDay) ? s.lastDay : auto;
  return { date, auto, last, overridden: last !== auto };
}

/** Fill {tokens} from the form, falling back to [placeholders]. */
export function fillTokens(text, s) {
  const fb = { company: '[company]', title: '[job title]', manager: '[manager name]', email: '[email]', phone: '[phone]', name: '[your name]' };
  return String(text || '').replace(/\{(company|title|manager|email|phone|name)\}/g, (_, k) => t(s[k]) || fb[k]);
}

/** The automatic wording for each paragraph of the chosen letter type. */
export function autoParas(s, now) {
  const { last } = datesOf(s, now);
  const company = t(s.company) || '[company]'; const title = t(s.title) || '[job title]';
  const lastDay = formatDate(last, s.page);
  const k = noticeNum(s.noticeN); const notice = noticeText(s.noticeN, s.noticeUnit);
  const pos = `my position as ${title} at ${company}`;
  const type = LETTER_TYPES.some(([v]) => v === s.type) ? s.type : 'standard';
  const noticeLine = k ? `In line with my notice period of ${notice}, my last working day will be ${lastDay}.` : `My resignation takes effect immediately, and my last working day will be ${lastDay}.`;
  const out = { type, opening: '', reason: '', early: '', gratitude: '', handover: '', closing: '' };
  if (type === 'short') {
    out.opening = `I am writing to resign from ${pos}. My last working day will be ${lastDay}.`;
    out.gratitude = 'Thank you for the opportunities and support I have had during my time here.';
    out.handover = 'I will make sure my work is handed over smoothly before I leave.';
    out.closing = 'I wish you and the team all the best.';
    return out;
  }
  if (type === 'retirement') {
    out.opening = `Please accept this letter as formal notice of my retirement from ${pos}. ${noticeLine}`;
    out.gratitude = `Working at ${company} has been a highlight of my career. I am grateful for the support, trust and friendship I have found here, and for everything I have learned along the way.`;
    out.handover = 'Before I leave, I will document my work and help prepare whoever takes over my responsibilities, so that the transition is as smooth as possible.';
    out.closing = `I look forward to keeping in touch, and I wish everyone at ${company} every success in the years ahead.`;
    return out;
  }
  out.opening = `Please accept this letter as formal notice of my resignation from ${pos}. ${noticeLine}`;
  if (type === 'reason') out.reason = '[Your reason for leaving, in one or two sentences.]';
  if (type === 'immediate') {
    out.opening = k
      ? `Please accept this letter as formal notice of my resignation from ${pos}. Under my notice period of ${notice}, my last working day would be ${lastDay}.`
      : `Please accept this letter as formal notice of my resignation from ${pos}, with my last working day on ${lastDay}.`;
    const early = parseIso(s.earlyDay) ? formatDate(s.earlyDay, s.page) : '[preferred last day]';
    out.early = `I would like to request an earlier release, with ${early} as my last working day, if this can be arranged. I understand this depends on the needs of the team, and I am happy to discuss options such as a notice period buyout or adjusting the remaining days against my leave balance. I will make sure all my work is handed over properly before I go.`;
  }
  out.gratitude = `I am grateful for the opportunities I have had during my time at ${company}. Thank you for your support and guidance; I have learned a great deal from you and the team.`;
  out.handover = type === 'immediate'
    ? 'Until my last day, I will complete my current work, document my responsibilities and help train my replacement, so that my early departure causes as little disruption as possible.'
    : 'During my notice period, I will do everything I can to ensure a smooth handover. I am happy to complete my current work, document my responsibilities and help train my replacement.';
  out.closing = `Please let me know the next steps, including any formalities I need to complete. I wish you and ${company} continued success.`;
  return out;
}

/** Everything the letter shows, as plain strings. */
export function letterParts(s, now) {
  const a = autoParas(s, now);
  const { date, last } = datesOf(s, now);
  const own = (key) => (t(s[key]) ? fillTokens(s[key], s) : '');
  const body = [
    ...paras(own('opening') || a.opening),
    ...(a.type === 'reason' ? paras(own('reason') || a.reason) : []),
    ...paras(a.early),
    ...(s.useGratitude !== false ? paras(own('gratitude') || a.gratitude) : []),
    ...(s.useHandover !== false ? paras(own('handover') || a.handover) : []),
    ...paras(own('closing') || a.closing),
  ];
  const name = t(s.name);
  const role = [t(s.title), t(s.dept)].filter(Boolean).join(', ');
  const word = a.type === 'retirement' ? 'Retirement' : 'Resignation';
  return {
    name: name || 'Your Name',
    role,
    empId: t(s.empId) ? `Employee ID: ${t(s.empId)}` : '',
    contact: [t(s.email), t(s.phone)].filter(Boolean),
    date: formatDate(date, s.page),
    lastDay: formatDate(last, s.page),
    recipient: [s.manager, s.managerTitle, s.company, ...String(s.address || '').split('\n')].map(t).filter(Boolean),
    subject: `Subject: ${word}${t(s.title) ? ` from the position of ${t(s.title)}` : ''}`,
    greeting: t(s.manager) ? `Dear ${t(s.manager)},` : 'Dear [manager name],',
    body,
    signoff: t(s.signoff) || 'Yours sincerely,',
    sign: [name || 'Your Name', t(s.title), t(s.empId) ? `Employee ID: ${t(s.empId)}` : ''].filter(Boolean),
    emailSubject: `${word} - ${[name || '[your name]', t(s.title)].filter(Boolean).join(', ')}`,
  };
}

/** Placeholders left in the letter text. */
export function placeholders(s, now) {
  const p = letterParts(s, now);
  return placeholdersIn([p.greeting, p.subject, ...p.body].join('\n'));
}

/** Plain-text email: subject line plus body. */
export function emailText(s, now) {
  const p = letterParts(s, now);
  const sig = [p.name, [t(s.title), t(s.dept)].filter(Boolean).join(', '), p.empId, t(s.phone), t(s.email)].filter(Boolean);
  const body = [p.greeting, ...p.body, `${p.signoff}\n${sig.join('\n')}`].join('\n\n');
  return { subject: p.emailSubject, body, text: `Subject: ${p.emailSubject}\n\n${body}\n` };
}
