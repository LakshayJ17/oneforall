// Email Writer: a library of hand-written templates with tone and length options. No AI, nothing leaves the browser.
import { h, field, select, input, segmented, button, download, icon } from '../../ui.js';
import { card, copyButton, debounce, load, store, buildMailto, buildEml, splitAddrs, bareAddr, looksLikeEmail, MAILTO_WARN, note } from './_email-common.js';
import { GROUPS, FIELDS, TEMPLATES, GREETINGS, SIGNOFFS, render, fieldKey, isOptional, labelOf } from './_email-templates.js';

const KEY = 'ofa-email-writer';
const DEF = { tpl: 'follow-up', tone: 'neutral', length: 'standard', greeting: 'auto', signoff: 'auto', name: '', sigTitle: '', sigPhone: '', from: '' };
const slug = (s) => String(s || 'email').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'email';

export async function mount(root) {
  const st = load(KEY, DEF);
  if (!TEMPLATES.some((t) => t.id === st.tpl)) st.tpl = DEF.tpl;
  const vals = {}; // field values (kept when switching templates so shared fields carry over)
  let to = '';
  let subject = ''; let subjectTouched = false; let subjectIdx = 0;
  let generated = ''; let undoText = null;
  const persist = () => store(KEY, st);
  const tpl = () => TEMPLATES.find((t) => t.id === st.tpl);

  /* ---------- template library ---------- */
  const search = input({ type: 'search', placeholder: 'Search templates...', 'aria-label': 'Search templates', oninput: () => renderList() });
  const list = h('div', { class: 'em-lib-list', role: 'listbox', 'aria-label': 'Templates' });
  function renderList() {
    const q = search.value.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    const match = (t) => !words.length || words.every((w) => `${t.name} ${t.group} ${t.kw}`.toLowerCase().includes(w));
    const nodes = [];
    for (const g of GROUPS) {
      const items = TEMPLATES.filter((t) => t.group === g && match(t));
      if (!items.length) continue;
      nodes.push(h('div', { class: 'em-lib-group' }, g));
      for (const t of items) nodes.push(h('button', { type: 'button', class: `em-lib-item${t.id === st.tpl ? ' active' : ''}`, role: 'option', 'aria-selected': String(t.id === st.tpl), 'data-id': t.id, onclick: () => pick(t.id) }, t.name));
    }
    list.replaceChildren(...(nodes.length ? nodes : [h('div', { class: 'em-lib-empty' }, 'No template matches. Try "leave", "invoice" or "interview".')]));
  }
  function pick(id) {
    st.tpl = id; persist(); subjectTouched = false; subjectIdx = 0;
    renderList(); renderFields(); regenerate(true);
  }

  /* ---------- options ---------- */
  const title = h('h3', { class: 'em-h' });
  const groupLabel = h('span', { class: 'em-muted' });
  const toneSeg = segmented([['formal', 'Formal'], ['neutral', 'Neutral'], ['friendly', 'Friendly']], st.tone, (v) => { st.tone = v; persist(); regenerate(); });
  const lenSeg = segmented([['short', 'Short'], ['standard', 'Standard']], st.length, (v) => { st.length = v; persist(); regenerate(); });
  const greetSel = select(GREETINGS, st.greeting, (v) => { st.greeting = v; persist(); regenerate(); });
  const signSel = select(SIGNOFFS, st.signoff, (v) => { st.signoff = v; persist(); regenerate(); });
  toneSeg.setAttribute('aria-label', 'Tone'); lenSeg.setAttribute('aria-label', 'Length');

  /* ---------- fields ---------- */
  const fieldsBox = h('div', { class: 'em-grid' });
  const later = debounce(() => regenerate(), 140);
  function renderFields() {
    const t = tpl();
    title.textContent = t.name; groupLabel.textContent = t.group;
    fieldsBox.replaceChildren(...t.fields.map((f) => {
      const k = fieldKey(f); const def = FIELDS[k]; const opt = isOptional(f);
      const label = `${labelOf(t, k)}${opt && !/optional/i.test(labelOf(t, k)) ? ' (optional)' : ''}`;
      const attrs = { 'data-field': k, value: vals[k] || '', oninput: (e) => { vals[k] = e.target.value; later(); } };
      let ctl;
      if (def.type === 'area') ctl = h('textarea', { class: 'textarea', rows: 3, placeholder: def.ex || '', ...attrs });
      else if (def.type === 'date') ctl = input({ type: 'date', ...attrs, onchange: attrs.oninput });
      else ctl = input({ placeholder: def.ex ? `e.g. ${def.ex}` : '', ...attrs });
      const fl = field(label, ctl);
      if (def.type === 'area') fl.classList.add('em-wide');
      return fl;
    }));
  }
  const you = h('div', { class: 'em-grid' },
    field('Your name', input({ value: st.name, placeholder: 'e.g. Alex Morgan', 'data-field': 'name', oninput: (e) => { st.name = e.target.value; persist(); later(); } })),
    field('Your job title (optional)', input({ value: st.sigTitle, placeholder: 'e.g. Project Manager', 'data-field': 'sigTitle', oninput: (e) => { st.sigTitle = e.target.value; persist(); later(); } })),
    field('Your phone (optional)', input({ value: st.sigPhone, placeholder: 'e.g. +1 555 010 2345', 'data-field': 'sigPhone', oninput: (e) => { st.sigPhone = e.target.value; persist(); later(); } })));

  /* ---------- subject ---------- */
  const subjBox = h('div', { class: 'em-subjects', role: 'radiogroup', 'aria-label': 'Subject suggestions' });
  const subjIn = input({ 'aria-label': 'Subject', 'data-field': 'subject', oninput: (e) => { subject = e.target.value; subjectTouched = true; markSubj(); updateLinks(); } });
  function markSubj() { [...subjBox.children].forEach((b) => { const on = b.dataset.value === subject; b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on)); }); }

  /* ---------- output ---------- */
  const out = h('textarea', { class: 'textarea em-out', spellcheck: 'true', 'aria-label': 'Your email', 'data-field': 'output', oninput: () => { updateLinks(); } });
  const missingMsg = h('div', { class: 'tx-msg', role: 'status' });
  const editMsg = h('div', { class: 'em-row', hidden: true });
  const linkMsg = h('div', { class: 'tx-msg', role: 'status' });
  const toIn = input({ placeholder: 'name@example.com', 'aria-label': 'To', 'data-field': 'to', oninput: (e) => { to = e.target.value; updateLinks(); } });
  const fromIn = input({ type: 'email', value: st.from, placeholder: 'you@example.com', 'aria-label': 'Your email address', 'data-field': 'from', oninput: (e) => { st.from = e.target.value.trim(); persist(); } });
  const openLink = h('a', { class: 'btn btn-secondary', href: 'mailto:', 'data-action': 'open' }, icon('Mail', 18), 'Open in email app');

  function regenerate(force = false) {
    const t = tpl();
    const r = render(t, vals, st);
    // subject suggestions
    subjBox.replaceChildren(...r.subjects.map((s, i) => h('button', { type: 'button', class: 'em-subj', role: 'radio', 'data-value': s, onclick: () => { subject = s; subjectIdx = i; subjectTouched = false; subjIn.value = s; markSubj(); updateLinks(); } }, h('span', {}, s))));
    if (!subjectTouched) { subject = r.subjects[Math.min(subjectIdx, r.subjects.length - 1)] || ''; subjIn.value = subject; }
    markSubj();
    // body: if the person edited the text, keep a copy they can restore
    const edited = !force && out.value !== generated && out.value.trim() !== '';
    if (edited) {
      undoText = out.value;
      editMsg.replaceChildren(h('span', { class: 'tx-msg' }, 'The text was rebuilt from the template and your manual edits were replaced.'),
        button('Restore my edits', () => { out.value = undoText; editMsg.hidden = true; updateLinks(); }, { variant: 'ghost', iconName: 'Undo2', class: 'btn btn-ghost btn-sm' }));
      editMsg.hidden = false;
    } else editMsg.hidden = true;
    generated = r.body; out.value = r.body;
    missingMsg.textContent = r.missing.length ? `Still to fill in: ${r.missing.join(', ')}. These are shown in [brackets] in the text.` : '';
    updateLinks();
  }

  function addrs() { return splitAddrs(to).map(bareAddr); }
  function updateLinks() {
    const list = addrs();
    const url = buildMailto({ to: list, subject: subjIn.value, body: out.value });
    openLink.href = url;
    const bad = list.filter((a) => !looksLikeEmail(a));
    const msgs = [];
    if (bad.length) msgs.push(`Check the address${bad.length > 1 ? 'es' : ''}: ${bad.join(', ')}.`);
    if (url.length > MAILTO_WARN) msgs.push(`As a link this email is ${url.length.toLocaleString()} characters. Some mail apps cut links longer than about 2,000 characters, so the text may arrive incomplete: use Copy or the .eml file instead.`);
    linkMsg.textContent = msgs.join(' ');
    linkMsg.className = `tx-msg${msgs.length ? ' err' : ''}`;
  }
  function saveEml() {
    const eml = buildEml({ fromName: st.name, from: looksLikeEmail(st.from) ? st.from : '', to: splitAddrs(to), subject: subjIn.value, body: out.value });
    download(new Blob([eml], { type: 'message/rfc822' }), `${slug(subjIn.value)}.eml`);
  }

  /* ---------- layout ---------- */
  const optsRow = h('div', { class: 'dv-opts' }, field('Tone', toneSeg), field('Length', lenSeg), field('Greeting', greetSel), field('Sign-off', signSel));
  root.append(h('div', { class: 'em' },
    note('Templates, not AI. Edit the text to make it yours. Everything stays in your browser.'),
    h('div', { class: 'em-writer' },
      h('aside', { class: 'em-lib' }, search, list),
      h('div', { class: 'em' },
        card(h('div', { class: 'em-row' }, title, groupLabel), optsRow),
        card(h('h3', { class: 'em-sub' }, 'Details'), fieldsBox, h('h3', { class: 'em-sub' }, 'Signature'), you),
        card(h('h3', { class: 'em-sub' }, 'Subject line'), subjBox, field('Subject', subjIn)),
        card(h('div', { class: 'dv-head' }, h('h3', {}, 'Your email')),
          out, missingMsg, editMsg,
          h('div', { class: 'em-grid' }, field('To (optional)', toIn, 'Separate several addresses with commas.'), field('Your email address (optional, for the .eml file)', fromIn)),
          h('div', { class: 'em-actions' },
            copyButton(() => out.value, { label: 'Copy email', variant: 'primary', 'data-action': 'copy' }),
            copyButton(() => subjIn.value, { label: 'Copy subject', 'data-action': 'copy-subject' }),
            openLink,
            button('Download .eml', saveEml, { variant: 'ghost', iconName: 'Download', 'data-action': 'eml' })),
          linkMsg)))));

  renderList(); renderFields(); regenerate(true);
  // Bring the chosen template into view in the list.
  requestAnimationFrame(() => { const a = list.querySelector('.em-lib-item.active'); if (a) list.scrollTop = Math.max(0, a.offsetTop - list.offsetTop - 60); });
}
