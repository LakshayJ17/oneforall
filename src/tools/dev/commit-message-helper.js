import { h, input, field, select, checkbox } from '../../ui.js';
import { card, muted, textarea, copyButton, debounce } from './_dev2-common.js';
import { msg } from './_ref-ui.js';
import { TYPES, bumpFor, BUMP_TEXT, buildMessage, gitCommand, branchName, subjectChecks, validateMessage } from './_ref-commit.js';

const mono = { fontFamily: 'var(--mono)' };
const BUMP_KIND = { major: 'bad', minor: 'info', patch: 'ok', none: 'warn' };

export async function mount(root) {
  const st = { type: 'feat', scope: '', breaking: false, subject: '', body: '', breakingText: '', closes: '', coauthors: '' };
  const typeHelp = h('div', { class: 'dv-muted' });
  const typeSel = select(TYPES.map(([t, d]) => [t, `${t}: ${d}`]), st.type, (v) => { st.type = v; render(); });
  typeSel.setAttribute('aria-label', 'Type');
  const scopeIn = input({ placeholder: 'e.g. auth, parser, api', 'aria-label': 'Scope', spellcheck: 'false', oninput: (e) => { st.scope = e.target.value.trim(); render(); } });
  const subjIn = input({ placeholder: 'add rate limit to login', 'aria-label': 'Subject', maxlength: 200, autocomplete: 'off', oninput: (e) => { st.subject = e.target.value; render(); } });
  const counter = h('span', { class: 'rf-counter', 'aria-live': 'polite' });
  const checksEl = h('div', { class: 'rf-msgs' });
  const bodyIn = textarea({ class: 'textarea', rows: 5, 'aria-label': 'Body', placeholder: 'Explain what and why (not how). Wrapped at 72 characters.', style: { minHeight: '110px' } });
  bodyIn.addEventListener('input', debounce(() => { st.body = bodyIn.value; render(); }, 120));
  const breakIn = input({ 'aria-label': 'Breaking change description', placeholder: 'What breaks and how to migrate', oninput: (e) => { st.breakingText = e.target.value; render(); } });
  const breakField = field('BREAKING CHANGE footer', breakIn);
  const closesIn = input({ 'aria-label': 'Closes issues', placeholder: '123, 456', oninput: (e) => { st.closes = e.target.value; render(); } });
  const coIn = textarea({ class: 'textarea', rows: 2, 'aria-label': 'Co-authors', placeholder: 'Jane Doe <jane@example.com>', style: { minHeight: '60px' } });
  coIn.addEventListener('input', debounce(() => { st.coauthors = coIn.value; render(); }, 120));
  const breakChk = checkbox('Breaking change (adds ! and a BREAKING CHANGE footer)', false, (v) => { st.breaking = v; render(); });

  const outMsg = h('pre', { class: 'rf-pre', 'aria-label': 'Commit message' });
  const outCmd = h('pre', { class: 'rf-pre', 'aria-label': 'git commit command' });
  const outBranch = h('code', { class: 'rf-mono', 'aria-label': 'Branch name', style: { fontSize: '14px' } });
  const bumpEl = h('div', { class: 'rf-row' });
  let cur = { message: '', parts: [] };

  function render() {
    typeHelp.textContent = TYPES.find((t) => t[0] === st.type)[1];
    breakField.hidden = !st.breaking;
    const checks = subjectChecks(st);
    cur = buildMessage(st);
    const len = cur.parts[0].length;
    counter.textContent = `${len}/72`;
    counter.classList.toggle('bad', len > 72);
    checksEl.replaceChildren(...checks.map((c) => msg(c.kind === 'ok' ? 'ok' : c.kind, c.text)));
    outMsg.textContent = cur.message;
    outCmd.textContent = gitCommand(cur.parts);
    outBranch.textContent = branchName(st.type, st.scope, st.subject || 'short description');
    const b = bumpFor(st.type, st.breaking);
    bumpEl.replaceChildren(h('span', { class: 'dv-muted' }, 'SemVer bump:'), h('span', { class: `dv-badge ${BUMP_KIND[b]}`, 'data-bump': b }, BUMP_TEXT[b]));
  }

  // ---- check an existing message ----
  const checkIn = textarea({ class: 'textarea', rows: 6, 'aria-label': 'Message to check', placeholder: 'Paste a commit message, e.g.\nfix(parser): handle empty input\n\nCloses #42', style: { minHeight: '130px', ...mono } });
  const checkOut = h('div', { class: 'rf-msgs', 'aria-live': 'polite' });
  function check() {
    if (!checkIn.value.trim()) { checkOut.replaceChildren(muted('Paste a message to check it against Conventional Commits 1.0.0.')); return; }
    const r = validateMessage(checkIn.value);
    const items = [r.valid ? msg('ok', 'Valid Conventional Commit.') : msg('err', `Not a valid Conventional Commit (${r.errors.length} problem${r.errors.length === 1 ? '' : 's'}).`)];
    items.push(...r.errors.map((e) => msg('err', e)), ...r.warnings.map((w) => msg('warn', w)));
    if (r.info) {
      const parts = [`type: ${r.info.type}`, r.info.scope ? `scope: ${r.info.scope}` : null, r.info.breaking || r.bump === 'major' ? 'breaking change' : null, r.info.footers.length ? `${r.info.footers.length} footer${r.info.footers.length === 1 ? '' : 's'}` : null].filter(Boolean);
      items.push(msg('info', `${parts.join(', ')}. Implies a ${BUMP_TEXT[r.bump]} release.`));
    }
    checkOut.replaceChildren(...items);
  }
  checkIn.addEventListener('input', debounce(check, 150));

  root.append(h('div', { class: 'rf-stack' },
    h('div', { class: 'dv-split' },
      card(h('h3', {}, 'Compose'),
        h('div', { class: 'd2-fields' }, field('Type', typeSel), field('Scope (optional)', scopeIn)), typeHelp, breakChk,
        h('label', { class: 'field' }, h('span', { class: 'field-label rf-row' }, h('span', { class: 'rf-grow' }, 'Subject'), counter), subjIn),
        checksEl, field('Body (optional)', bodyIn), breakField,
        h('div', { class: 'd2-fields' }, field('Closes issues', closesIn, 'Numbers, comma separated'), field('Co-authored-by (one per line)', coIn))),
      card(h('div', { class: 'dv-head' }, h('h3', {}, 'Commit message'), copyButton(() => cur.message, { class: 'btn btn-secondary btn-sm' })), outMsg, bumpEl,
        h('div', { class: 'dv-head' }, h('h3', {}, 'Command (bash, zsh)'), copyButton(() => outCmd.textContent, { class: 'btn btn-ghost btn-sm', variant: 'ghost' })), outCmd,
        muted('Each -m becomes its own paragraph. Quotes are escaped for bash and zsh.'),
        h('div', { class: 'dv-head' }, h('h3', {}, 'Branch name'), copyButton(() => outBranch.textContent, { class: 'btn btn-ghost btn-sm', variant: 'ghost' })), outBranch)),
    card(h('h3', {}, 'Check a message'), checkIn, checkOut)));
  render(); check();
}
