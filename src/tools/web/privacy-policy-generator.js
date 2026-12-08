// Privacy Policy & Terms Generator: questionnaire → privacy policy, terms, cookie notice, disclaimer, refund policy.
import { h, field, select, input, checkbox, button, icon, download, createStatus, errorMessage } from '../../ui.js';
import { card, tabs, debounce, saved, save, copyText, fmt, localToday } from './_web-common.js';
import { DOCS, DEFAULTS, DATA_TYPES, ANALYTICS, AD_NETWORKS, PROCESSORS, DISCLAIMERS, PROFESSIONS, toHtml, toMarkdown, toText, wordCount } from './_web-policy.mjs';

const KEY = 'ofa-web-policy';
const EU = ['austria', 'belgium', 'bulgaria', 'croatia', 'cyprus', 'czech', 'denmark', 'estonia', 'finland', 'france', 'germany', 'greece', 'hungary', 'ireland', 'italy', 'latvia', 'lithuania', 'luxembourg', 'malta', 'netherlands', 'poland', 'portugal', 'romania', 'slovakia', 'slovenia', 'spain', 'sweden', 'uk', 'united kingdom', 'england', 'scotland', 'wales', 'switzerland', 'norway', 'iceland'];

export async function mount(root) {
  const a = saved(KEY, { ...DEFAULTS, effective: localToday(), doc: 'privacy' });
  for (const k of ['data', 'cookies', 'analytics', 'ads', 'processors', 'disc']) if (!Array.isArray(a[k])) a[k] = [...DEFAULTS[k]];
  if (!DOCS[a.doc]) a.doc = 'privacy';
  const paper = h('div', { class: 'wb-paper doc', 'aria-label': 'Document preview', tabindex: 0 });
  const meta = h('span', { class: 'dv-muted' });
  const status = createStatus();
  const missing = h('div', { class: 'wb-msgs' });
  let doc = null;

  const update = debounce(() => {
    save(KEY, a);
    doc = DOCS[a.doc][1](a);
    paper.innerHTML = toHtml(doc); // every answer is HTML-escaped by toHtml
    meta.textContent = `${fmt(wordCount(doc))} words`;
    const need = [];
    if (!a.name.trim()) need.push('website or app name');
    if (!a.email.trim()) need.push('contact email');
    if (a.doc === 'terms' && !a.country.trim()) need.push('country (for governing law)');
    missing.replaceChildren(...(need.length ? [h('div', { class: 'wb-msg warn' }, icon('TriangleAlert', 16), h('span', {}, `Still to fill in: ${need.join(', ')}. Placeholders in [brackets] mark the gaps.`))] : []));
  }, 120);

  const bind = (k, attrs = {}) => input({ value: a[k] ?? '', ...attrs, oninput: (e) => { a[k] = e.target.value; if (k === 'country') hintRegion(); update(); } });
  const multi = (k, options) => h('div', { class: 'wb-checks' }, options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return checkbox(l, a[k].includes(v), (on) => { a[k] = on ? [...new Set([...a[k], v])] : a[k].filter((x) => x !== v); update(); }); }));
  const yes = (k, label, after) => checkbox(label, !!a[k], (v) => { a[k] = v; if (after) after(v); update(); });
  const area = (k, attrs = {}) => { const t = h('textarea', { class: 'textarea prose', rows: 2, style: { minHeight: '60px' }, ...attrs, oninput: (e) => { a[k] = e.target.value; update(); } }); t.value = a[k] ?? ''; return t; };
  const regionHint = h('span', { class: 'field-hint' });
  const hintRegion = () => { const c = a.country.trim().toLowerCase(); regionHint.textContent = c && EU.some((e) => c.includes(e)) && !a.gdpr ? 'Based in Europe: tick the GDPR box below.' : /united states|usa|^us$|california/.test(c) && !a.ccpa ? 'If you have users in California, consider ticking the CCPA box below.' : ''; };

  const general = () => card('About you',
    h('div', { class: 'wb-grid' },
      field('This is for a', select([['website', 'Website'], ['app', 'Mobile app'], ['both', 'Website and app']], a.kind, (v) => { a.kind = v; update(); })),
      field('Website or app name', bind('name', { placeholder: 'Acme Store' })), field('Website address', bind('url', { type: 'url', placeholder: 'https://acme.example' })),
      field('Company or owner (legal name)', bind('company', { placeholder: 'Acme Ltd' })), field('Contact email', bind('email', { type: 'email', placeholder: 'privacy@acme.example' })),
      field('Country', bind('country', { placeholder: 'United States' }), regionHint), field('State / region (optional)', bind('region', { placeholder: 'California' })),
      field('Effective date', bind('effective', { type: 'date' })),
      h('div', { class: 'wb-wide' }, field('Postal address (optional)', area('address')))));
  const privacyQs = () => h('div', { class: 'wb-stack' },
    card('What you collect', h('p', { class: 'dv-muted' }, 'Tick everything your site or app collects, directly or through tools you have installed.'), multi('data', DATA_TYPES),
      h('div', { class: 'wb-checks' }, yes('accounts', 'People can create accounts'), yes('ugc', 'People can post or upload content'), yes('socialLogin', 'Sign in with Google / Apple / Facebook'), yes('newsletter', 'You send newsletters or marketing email'), yes('payments', 'You take payments')),
      field('Email service you use (optional)', bind('newsletterProvider', { placeholder: 'Mailchimp' }))),
    card('Cookies, analytics and ads',
      field('Cookie types', multi('cookies', [['essential', 'Essential'], ['preferences', 'Preferences'], ['analytics', 'Analytics'], ['advertising', 'Advertising']])),
      field('Analytics tools', multi('analytics', ANALYTICS)), field('Other analytics (comma separated)', bind('analyticsOther')),
      field('Advertising and tracking', multi('ads', AD_NETWORKS)), field('Other ad partners (comma separated)', bind('adsOther')),
      h('div', { class: 'wb-checks' }, yes('personalisedAds', 'Ads are personalised (interest-based)'), yes('sells', 'You sell personal data or share it for ad targeting'))),
    card('Payments', field('Payment providers', multi('processors', PROCESSORS)), field('Other providers (comma separated)', bind('processorOther'))),
    card('Laws and audience',
      h('div', { class: 'wb-checks' }, yes('gdpr', 'Include GDPR sections (visitors from the EU, UK or Switzerland)', hintRegion), yes('ccpa', 'Include CCPA/CPRA section (California)', hintRegion)),
      h('div', { class: 'wb-grid' },
        field('Is it aimed at children?', select([['no', 'No'], ['yes', 'Yes, children may use it']], a.children, (v) => { a.children = v; update(); })),
        field('Minimum age', select([[13, '13'], [16, '16'], [18, '18']], a.minAge, (v) => { a.minAge = +v; update(); })),
        field('Data protection officer contact (optional)', bind('dpo')), field('EU representative (optional)', bind('euRep'))),
      field('How long you keep data (optional; leave blank for standard wording)', area('retention'))));
  const termsQs = () => card('Terms options',
    h('div', { class: 'wb-checks' }, yes('accounts', 'People can create accounts'), yes('ugc', 'People can post or upload content'), yes('paid', 'You sell something'), yes('subscription', 'Subscriptions that renew automatically'), yes('trial', 'Free trial'), yes('arbitration', 'Disputes go to arbitration (US-style)')),
    h('div', { class: 'wb-grid' },
      field('Minimum age', select([[13, '13'], [16, '16'], [18, '18']], a.minAge, (v) => { a.minAge = +v; update(); })),
      field('Liability limit', select([['fees', 'Fees paid in the last 12 months'], ['fixed', 'US$100']], a.liabilityCap, (v) => { a.liabilityCap = v; update(); })),
      field('Courts located in (optional)', bind('venue', { placeholder: 'San Francisco, California' }))),
    field('Payment providers', multi('processors', PROCESSORS)));
  const cookieQs = () => card('Cookies',
    field('Cookie types', multi('cookies', [['essential', 'Essential'], ['preferences', 'Preferences'], ['analytics', 'Analytics'], ['advertising', 'Advertising']])),
    field('Analytics tools', multi('analytics', ANALYTICS)), field('Advertising and tracking', multi('ads', AD_NETWORKS)),
    h('div', { class: 'wb-checks' }, yes('personalisedAds', 'Ads are personalised'), yes('gdpr', 'Visitors from the EU / UK (consent banner)')));
  const discQs = () => card('Disclaimer sections', multi('disc', DISCLAIMERS), field('Subject area', select(PROFESSIONS, a.profession, (v) => { a.profession = v; update(); })));
  const refundQs = () => card('Refund terms',
    h('div', { class: 'wb-grid' },
      field('You sell', select([['physical', 'Physical products'], ['digital', 'Digital products'], ['services', 'Services'], ['subscription', 'Subscriptions']], a.refundType, (v) => { a.refundType = v; redraw(); })),
      field('Refund window (days)', input({ type: 'number', min: 0, max: 365, value: a.refundDays, oninput: (e) => { a.refundDays = +e.target.value; update(); } })),
      field('Refund paid within (business days)', input({ type: 'number', min: 1, max: 60, value: a.refundTime, oninput: (e) => { a.refundTime = +e.target.value; update(); } })),
      field('Refund paid as', select([['original', 'Original payment method'], ['credit', 'Store credit']], a.refundMethod, (v) => { a.refundMethod = v; update(); })),
      a.refundType === 'physical' ? field('Item condition', select([['unused', 'Unused, as received'], ['any', 'Any reasonable condition']], a.refundCondition, (v) => { a.refundCondition = v; update(); })) : null,
      a.refundType === 'physical' ? field('Return shipping paid by', select([['customer', 'Customer'], ['seller', 'You (prepaid label)']], a.returnShipping, (v) => { a.returnShipping = v; update(); })) : null,
      a.refundType === 'physical' ? field('Restocking fee (%)', input({ type: 'number', min: 0, max: 50, value: a.restocking, oninput: (e) => { a.restocking = +e.target.value; update(); } })) : null),
    h('div', { class: 'wb-checks' }, yes('refundNone', 'All sales final (no refunds except where the law requires)'), a.refundType === 'subscription' ? yes('trial', 'Free trial offered') : null),
    field('Items that cannot be refunded (one per line, optional)', area('exceptions', { rows: 3 })));

  const qHost = h('div', { class: 'wb-stack' });
  const QS = { privacy: privacyQs, terms: termsQs, cookies: cookieQs, disclaimer: discQs, refund: refundQs };
  function redraw() { qHost.replaceChildren(general(), QS[a.doc]()); hintRegion(); update(); }

  const fileBase = () => `${DOCS[a.doc][0].toLowerCase().replace(/\s+/g, '-')}${a.name.trim() ? `-${a.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}` : ''}`;
  const save_ = (text, ext, type) => download(new Blob([text], { type: `${type};charset=utf-8` }), `${fileBase()}.${ext}`);
  async function exportBin(kind) {
    status.busy(kind === 'pdf' ? 'Creating PDF...' : 'Creating Word document...');
    try {
      const html = toHtml(doc); const title = `${doc.title}: ${doc.subtitle}`;
      if (kind === 'pdf') { const { htmlToPdf, PAGE_SIZES } = await import('../docs/_docs-htmlpdf.js'); const out = await htmlToPdf(html, { page: PAGE_SIZES.a4, marginMm: 20, font: 'serif', fontSizePt: 11, title }); download(out.blob, `${fileBase()}.pdf`); if (out.unsupported) { status.info(`PDF saved. ${out.unsupported} character(s) outside the Latin alphabet could not be drawn in the PDF; use the Word or HTML download for those.`); return; } }
      else { const { htmlToDocx } = await import('../docs/_docs2-html2docx.js'); const out = await htmlToDocx(html, { page: 'a4', font: 'Calibri', sizePt: 11, title }); download(out instanceof Blob ? out : (out.blob || new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })), `${fileBase()}.docx`); }
      status.clear();
    } catch (e) { status.error(errorMessage(e)); }
  }
  const copied = h('span', { class: 'dv-muted', role: 'status' });
  const flash = (ok) => { copied.textContent = ok ? 'Copied.' : 'Copy failed.'; setTimeout(() => { copied.textContent = ''; }, 1500); };

  const docTabs = tabs(Object.entries(DOCS).map(([k, [label]]) => [k, label, () => h('span', { hidden: true })]), a.doc, (id) => { if (a.doc !== id || !qHost.childNodes.length) { a.doc = id; redraw(); } });
  root.append(h('div', { class: 'wb-stack' },
    h('div', { class: 'note warn', role: 'note' }, h('strong', {}, 'This is a general template, not legal advice. '), 'It gives you a sensible starting point written in plain language, but it cannot know every law that applies to you. Read every line, make sure it matches what you really do, and have a qualified lawyer review it before you rely on it.'),
    docTabs,
    h('div', { class: 'wb-two' }, qHost,
      h('div', { class: 'wb-stack' }, card(null, h('div', { class: 'wb-row' }, h('strong', {}, 'Preview'), meta), missing, paper,
        h('div', { class: 'wb-row' },
          button('Copy text', async () => flash(await copyText(toText(doc))), { iconName: 'Copy' }),
          button('Copy HTML', async () => flash(await copyText(toHtml(doc))), { variant: 'secondary', iconName: 'Code' }), copied),
        h('div', { class: 'wb-row' },
          button('HTML', () => save_(toHtml(doc, { fragment: false }), 'html', 'text/html'), { variant: 'secondary', iconName: 'Download', 'data-dl': 'html' }),
          button('Markdown', () => save_(toMarkdown(doc), 'md', 'text/markdown'), { variant: 'secondary', iconName: 'Download', 'data-dl': 'md' }),
          button('Text', () => save_(toText(doc), 'txt', 'text/plain'), { variant: 'secondary', iconName: 'Download', 'data-dl': 'txt' }),
          button('Word', () => exportBin('docx'), { variant: 'secondary', iconName: 'Download', 'data-dl': 'docx' }),
          button('PDF', () => exportBin('pdf'), { variant: 'secondary', iconName: 'Download', 'data-dl': 'pdf' })),
        status.el,
        h('div', { class: 'wb-row' }, button('Start over', () => { save(KEY, { ...DEFAULTS, effective: localToday(), doc: a.doc }); root.replaceChildren(); mount(root); }, { variant: 'ghost', iconName: 'RotateCcw' })))))));
  redraw();
}
