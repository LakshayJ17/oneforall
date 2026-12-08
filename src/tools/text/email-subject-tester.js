// Email Subject Line Tester: transparent rule-based score, inbox previews and A/B comparison. Runs entirely in the browser.
import { h, field, input, button, icon } from '../../ui.js';
import { card, debounce, load, store, msg, note } from './_email-common.js';
import { analyse, fillTokens, MOBILE_CHARS } from './_email-subject.js';

const KEY = 'ofa-email-subject';
const TAGS = ['A', 'B', 'C'];
const ORDER = { fail: 0, warn: 1, pass: 2, info: 3 };
const GRADE = { good: 'Good', fair: 'Needs work', poor: 'Poor' };

function highlighted(subject, r) {
  const marks = [...r.spam.map((x) => ({ ...x, cls: '' })), ...r.urgency.filter((u) => !r.spam.some((x) => u.start < x.end && x.start < u.end)).map((x) => ({ ...x, cls: 'w' }))].sort((a, b) => a.start - b.start);
  const out = []; let i = 0;
  for (const m of marks) { if (m.start < i) continue; out.push(subject.slice(i, m.start), h('mark', { class: m.cls, title: m.cls ? 'Urgency word' : 'Spam-like phrase' }, subject.slice(m.start, m.end))); i = m.end; }
  out.push(subject.slice(i));
  return h('div', { class: 'em-hl' }, ...out);
}

function resultCard(tag, v, r, multi) {
  if (r.grade === 'empty') return card(h('div', { class: 'em-row' }, multi ? h('span', { class: 'em-variant-tag', style: { marginTop: 0 } }, tag) : null, h('span', { class: 'em-muted' }, 'Type a subject line to see its score.')));
  const cls = r.grade === 'good' ? 'ok' : r.grade === 'fair' ? 'warn' : 'bad';
  const checks = [...r.checks].sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
  const row = (c) => { const m = msg(c.kind, c.title, c.detail, c.pts ? h('span', { class: 'em-pts', title: 'Points taken off' }, `−${c.pts}`) : null); m.dataset.check = c.id; m.dataset.kind = c.kind; return m; };
  return h('section', { class: 'dv-card', 'data-variant': tag, 'data-score': r.score },
    h('div', { class: 'em-score' }, multi ? h('span', { class: 'em-variant-tag', style: { marginTop: 0 } }, tag) : null,
      h('div', { class: `em-score-num ${cls}` }, String(r.score)),
      h('div', { class: 'em-grow' }, h('div', { style: { fontWeight: 700 } }, `${GRADE[r.grade]} · out of 100`), h('div', { class: `em-meter ${cls === 'ok' ? '' : cls}` }, h('div', { style: { width: `${r.score}%` } })))),
    highlighted(v.subject.trim(), r),
    h('div', { class: 'em-stats' }, h('span', {}, `${r.stats.chars} characters`), h('span', {}, `${r.stats.words} words`), h('span', {}, `${r.stats.emoji} emoji`), h('span', {}, `${r.spam.length} spam-like phrase${r.spam.length === 1 ? '' : 's'}`)),
    h('div', { class: 'em-msgs' }, checks.filter((c) => c.kind === 'fail' || c.kind === 'warn').map(row)),
    h('details', { class: 'em-details' }, h('summary', {}, `${checks.filter((c) => c.kind === 'pass' || c.kind === 'info').length} checks passed or optional`),
      h('div', { class: 'em-msgs' }, checks.filter((c) => c.kind === 'pass' || c.kind === 'info').map(row))));
}

function previews(variants, sender) {
  const from = sender.trim() || 'Your Company';
  const rows = variants.filter((v) => v.subject.trim()).map((v, i) => ({ tag: variants.length > 1 ? TAGS[variants.indexOf(v)] : '', subject: fillTokens(v.subject.trim()), pre: fillTokens(v.preheader.trim()) || 'View this email in your browser', time: ['9:41 AM', '9:38 AM', '9:30 AM'][i] || '9:30 AM' }));
  if (!rows.length) return null;
  const filler = [{ from: 'Team calendar', subject: 'Weekly planning moved to Thursday', pre: 'The room is booked from 10 to 11.', time: '8:12 AM' }, { from: 'Jordan Lee', subject: 'Photos from Saturday', pre: 'Here are the ones I promised, enjoy!', time: 'Yesterday' }];
  const desk = h('div', { class: 'em-pv-desk', 'aria-label': 'Desktop inbox preview' },
    rows.map((r) => h('div', { class: 'em-pv-drow' }, h('span', { class: 'em-pv-box' }), h('span', { class: 'em-pv-from' }, from),
      h('span', { class: 'em-pv-line' }, r.tag ? h('span', { class: 'em-pv-tag' }, r.tag) : null, h('b', {}, r.subject), ` – ${r.pre}`), h('span', { class: 'em-pv-time' }, r.time))),
    filler.map((f) => h('div', { class: 'em-pv-drow dim' }, h('span', { class: 'em-pv-box' }), h('span', { class: 'em-pv-from' }, f.from), h('span', { class: 'em-pv-line' }, h('b', {}, f.subject), ` – ${f.pre}`), h('span', { class: 'em-pv-time' }, f.time))));
  const ios = h('div', { class: 'em-pv-phone ios', 'aria-label': 'iPhone-style inbox preview' }, h('div', { class: 'em-pv-bar' }, 'Inbox'),
    rows.map((r) => h('div', { class: 'em-pv-irow' }, h('div', { class: 'em-pv-ihead' }, h('span', { class: 'em-pv-ifrom' }, r.tag ? h('span', { class: 'em-pv-tag' }, r.tag) : null, from), h('span', { class: 'em-pv-itime' }, r.time)),
      h('div', { class: 'em-pv-isubj' }, r.subject), h('div', { class: 'em-pv-ipre' }, r.pre))),
    filler.map((f) => h('div', { class: 'em-pv-irow dim' }, h('div', { class: 'em-pv-ihead' }, h('span', { class: 'em-pv-ifrom', style: { fontWeight: 600 } }, f.from), h('span', { class: 'em-pv-itime' }, f.time)), h('div', { class: 'em-pv-isubj' }, f.subject), h('div', { class: 'em-pv-ipre' }, f.pre))));
  const initial = (s) => (s.match(/\p{L}|\p{N}/u) || ['?'])[0].toUpperCase();
  const android = h('div', { class: 'em-pv-phone android', 'aria-label': 'Android-style inbox preview' }, h('div', { class: 'em-pv-bar' }, 'Primary'),
    rows.map((r) => h('div', { class: 'em-pv-arow' }, h('span', { class: 'em-pv-av' }, initial(from)),
      h('div', { style: { minWidth: 0 } }, h('div', { class: 'em-pv-afrom' }, r.tag ? h('span', { class: 'em-pv-tag' }, r.tag) : null, from), h('div', { class: 'em-pv-asubj' }, r.subject), h('div', { class: 'em-pv-apre' }, r.pre)),
      h('span', { class: 'em-pv-atime' }, r.time))),
    filler.map((f) => h('div', { class: 'em-pv-arow dim' }, h('span', { class: 'em-pv-av' }, initial(f.from)), h('div', { style: { minWidth: 0 } }, h('div', { class: 'em-pv-afrom' }, f.from), h('div', { class: 'em-pv-asubj' }, f.subject), h('div', { class: 'em-pv-apre' }, f.pre)), h('span', { class: 'em-pv-atime' }, f.time))));
  return card(h('h3', { class: 'em-h' }, 'Inbox previews'),
    note(`Generic mock-ups of a desktop list and two phone styles. Real apps vary with screen size and font settings; phones typically show about ${MOBILE_CHARS} characters of a subject.`),
    h('div', { class: 'em-previews' }, h('div', {}, h('div', { class: 'em-pv-label' }, 'Desktop'), desk),
      h('div', { class: 'em-pv-phones' }, h('div', {}, h('div', { class: 'em-pv-label' }, 'iPhone style'), ios), h('div', {}, h('div', { class: 'em-pv-label' }, 'Android style'), android))));
}

export async function mount(root) {
  const st = load(KEY, { sender: '', variants: [{ subject: '', preheader: '' }] });
  if (!Array.isArray(st.variants) || !st.variants.length) st.variants = [{ subject: '', preheader: '' }];
  st.variants = st.variants.slice(0, 3).map((v) => ({ subject: String(v.subject || ''), preheader: String(v.preheader || '') }));
  const listBox = h('div', { class: 'em-variants' });
  const resultsBox = h('div', { class: 'em-results' });
  const summary = h('div', { class: 'tx-msg', role: 'status' });
  const previewBox = h('div');
  const addBtn = button('Add a version to compare', () => { if (st.variants.length < 3) { st.variants.push({ subject: '', preheader: '' }); renderInputs(); update(); listBox.querySelectorAll('input[data-field=subject]')[st.variants.length - 1]?.focus(); } }, { variant: 'secondary', iconName: 'Plus', 'data-action': 'add' });

  const update = debounce(() => {
    store(KEY, st);
    const multi = st.variants.length > 1;
    const res = st.variants.map((v) => analyse(v.subject, { preheader: v.preheader, sender: st.sender }));
    resultsBox.replaceChildren(...res.map((r, i) => resultCard(TAGS[i], st.variants[i], r, multi)));
    const scored = res.map((r, i) => [r, i]).filter(([r]) => r.grade !== 'empty');
    if (multi && scored.length > 1) {
      const best = Math.max(...scored.map(([r]) => r.score));
      const top = scored.filter(([r]) => r.score === best).map(([, i]) => TAGS[i]);
      summary.textContent = top.length > 1 ? `Versions ${top.join(' and ')} tie with ${best}. The score only covers good practice; a real A/B test with your audience is the final word.` : `Version ${top[0]} scores highest (${best}). The score only covers good practice; a real A/B test with your audience is the final word.`;
    } else summary.textContent = '';
    previewBox.replaceChildren(...[previews(st.variants, st.sender)].filter(Boolean));
    addBtn.hidden = st.variants.length >= 3;
  }, 120);

  function renderInputs() {
    const multi = st.variants.length > 1;
    listBox.replaceChildren(...st.variants.map((v, i) => {
      const count = h('span', { class: 'em-count' });
      const setCount = () => { count.textContent = `${[...v.subject.trim()].length} characters`; };
      setCount();
      const subj = input({ value: v.subject, placeholder: i === 0 ? 'e.g. Your March invoice is ready' : 'Another version of the subject', 'data-field': 'subject', 'aria-label': `Subject ${TAGS[i]}`, oninput: (e) => { v.subject = e.target.value; setCount(); update(); } });
      const pre = input({ value: v.preheader, placeholder: 'e.g. Paid automatically on the 5th — nothing to do', 'data-field': 'preheader', 'aria-label': `Preview text ${TAGS[i]}`, oninput: (e) => { v.preheader = e.target.value; update(); } });
      return h('div', { class: 'em-variant' }, h('span', { class: 'em-variant-tag' }, TAGS[i]),
        h('div', { class: 'em-variant-fields' }, field(h('span', {}, 'Subject line ', count), subj), field('Preview text (optional)', pre)),
        multi ? h('button', { type: 'button', class: 'icon-btn danger', title: 'Remove this version', 'aria-label': `Remove version ${TAGS[i]}`, style: { marginTop: '24px' }, onclick: () => { st.variants.splice(i, 1); renderInputs(); update(); } }, icon('X', 16)) : h('span'));
    }));
  }

  const senderIn = input({ value: st.sender, placeholder: 'e.g. Northwind Coffee', 'data-field': 'sender', oninput: (e) => { st.sender = e.target.value; update(); } });
  renderInputs();
  root.append(h('div', { class: 'em' },
    card(h('div', { class: 'em-grid' }, field('Sender name (optional)', senderIn, 'Shown in the previews.')), listBox, h('div', { class: 'em-row' }, addBtn)),
    note('The score adds up simple, visible checks: length, capitals, punctuation, spam-like phrases, emoji and more. It cannot predict your open rate, and spam filters also look at your sending reputation and the email itself.'),
    summary, resultsBox, previewBox));
  update();
}
