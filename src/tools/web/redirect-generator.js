// Redirect Rule Generator: one rule list → Apache, Nginx, Netlify, Vercel, Cloudflare, IIS; with loop/duplicate detection and a tester.
import { h, field, select, input, checkbox, button, icon } from '../../ui.js';
import { card, tabs, codeBox, textarea, debounce, saved, save, badge } from './_web-common.js';
import { CODES, parseRules, analyse, applyRules, toApache, toNginx, toNetlify, toCloudflare, toCloudflareBulk, toVercel, toIIS } from './_web-redirect.mjs';

const KEY = 'ofa-web-redirects';
const TARGETS = [
  ['apache', 'Apache .htaccess', '.htaccess', (r, s) => toApache(r, s), 'Browsers will not save a file whose name starts with a dot: it downloads as "htaccess". Rename it to ".htaccess" after uploading.'],
  ['nginx', 'Nginx', 'redirects.conf', (r, s) => toNginx(r, s)],
  ['netlify', 'Netlify', '_redirects', (r, s) => toNetlify(r, s)],
  ['vercel', 'Vercel', 'vercel.json', (r, s) => toVercel(r, s).text],
  ['cloudflare', 'Cloudflare Pages', '_redirects', (r, s) => toCloudflare(r, s)],
  ['cfbulk', 'Cloudflare Bulk CSV', 'bulk-redirects.csv', (r, s) => toCloudflareBulk(r, s)],
  ['iis', 'IIS web.config', 'web.config', (r, s) => toIIS(r, s)],
];

export async function mount(root) {
  const st = saved(KEY, { rules: [{ from: '/old-page', to: '/new-page', code: 301, match: 'exact' }], site: { https: false, www: 'none', slash: 'none', domain: '' }, target: 'apache' });
  if (!Array.isArray(st.rules)) st.rules = [];
  const rulesEl = h('div', { class: 'wb-list' });
  const warnEl = h('div', { class: 'wb-msgs' });
  const outs = Object.fromEntries(TARGETS.map(([id, label, file, , hint]) => { const b = codeBox(label, { filename: file, type: /\./.test(file.slice(1)) ? 'text/plain' : 'application/octet-stream' }); if (hint) b.el.append(h('p', { class: 'dv-muted' }, hint)); return [id, b]; }));
  const testIn = input({ placeholder: '/old-page', 'aria-label': 'Path to test', style: { fontFamily: 'var(--mono)' } });
  const testOut = h('div', { class: 'dv-muted' });

  const valid = () => st.rules.filter((r) => r.from.trim() && r.to.trim());
  const update = debounce(() => {
    save(KEY, st);
    const rules = valid();
    for (const [id, , , gen] of TARGETS) { try { outs[id].set(gen(rules, st.site)); } catch (e) { outs[id].set(`# Could not generate: ${e.message}`); } }
    const issues = analyse(st.rules.filter((r) => r.from.trim() || r.to.trim()));
    const v = toVercel(rules, st.site);
    if (v.skipped.length) issues.push({ level: 'warn', msg: `Vercel: ${v.skipped.length} regex rule(s) use look-arounds, which Vercel does not support; they were left out of vercel.json.` });
    if (rules.some((r) => r.match === 'regex')) issues.push({ level: 'warn', msg: 'Regex rules cannot be expressed in Netlify or Cloudflare _redirects; they are written there as comments.' });
    if (st.target === 'cfbulk' && !st.site.domain.trim()) issues.push({ level: 'warn', msg: 'Cloudflare Bulk Redirects need full URLs: enter your domain under "Site-wide rules".' });
    warnEl.replaceChildren(...(issues.length ? issues.map((i) => h('div', { class: `wb-msg ${i.level === 'error' ? 'err' : 'warn'}` }, icon(i.level === 'error' ? 'CircleX' : 'TriangleAlert', 16), h('span', {}, i.msg)))
      : rules.length ? [h('div', { class: 'wb-msg ok' }, icon('CircleCheck', 16), h('span', {}, `${rules.length} rule${rules.length === 1 ? '' : 's'}: no duplicates, loops or chains found.`))] : []));
    runTest();
  }, 120);

  function runTest() {
    const p = testIn.value.trim();
    if (!p) { testOut.replaceChildren(); return; }
    const rules = valid(); let cur = p.startsWith('/') ? p : `/${p}`; const hops = [];
    for (let i = 0; i < 10; i++) { const r = applyRules(rules, cur); if (!r) break; hops.push(r); if (/^https?:\/\//i.test(r.target) || hops.filter((x) => x.target === r.target).length > 1) break; cur = r.target; }
    if (!hops.length) testOut.replaceChildren(badge('info', 'No rule matches'), ' This path is not redirected.');
    else testOut.replaceChildren(badge('ok', String(hops[0].code)), h('span', { class: 'dv-mono', 'data-target': hops[0].target }, ` ${p} → ${hops.map((x) => x.target).join(' → ')}`), h('span', {}, `  (rule ${hops[0].index + 1}${hops.length > 1 ? `, then ${hops.length - 1} more hop${hops.length > 2 ? 's' : ''}` : ''})`));
  }
  testIn.addEventListener('input', debounce(runTest, 120));

  function renderRules() {
    rulesEl.replaceChildren(...st.rules.map((r, i) => h('div', { class: 'wb-group' },
      h('div', { class: 'wb-row' },
        input({ value: r.from, placeholder: r.match === 'regex' ? '^/blog/(\\d+)/(.*)$' : r.match === 'prefix' ? '/old-folder' : '/old-page', 'aria-label': `Rule ${i + 1} source`, style: { fontFamily: 'var(--mono)' }, oninput: (e) => { r.from = e.target.value; update(); } }),
        icon('ArrowRight', 16),
        input({ value: r.to, placeholder: r.match === 'regex' ? '/articles/$2' : r.match === 'prefix' ? '/new-folder' : '/new-page or https://...', 'aria-label': `Rule ${i + 1} target`, style: { fontFamily: 'var(--mono)' }, oninput: (e) => { r.to = e.target.value; update(); } })),
      h('div', { class: 'wb-row' },
        select([['exact', 'Exact path'], ['prefix', 'Folder (and everything under it)'], ['regex', 'Regular expression']], r.match, (v) => { r.match = v; renderRules(); update(); }),
        select(CODES.map(([c, l]) => [c, l]), r.code, (v) => { r.code = +v; update(); }),
        h('button', { type: 'button', class: 'icon-btn', title: 'Move up', 'aria-label': 'Move rule up', disabled: i === 0, onclick: () => { st.rules.splice(i - 1, 0, st.rules.splice(i, 1)[0]); renderRules(); update(); } }, icon('ArrowUp', 16)),
        h('button', { type: 'button', class: 'icon-btn', title: 'Remove', 'aria-label': 'Remove rule', onclick: () => { st.rules.splice(i, 1); renderRules(); update(); } }, icon('X', 16))))));
  }

  const pasteTa = textarea({ class: 'textarea', rows: 5, style: { minHeight: '110px' }, placeholder: '/old /new\n/blog/* /articles/ 302\n/promo, https://example.com/sale, 307', 'aria-label': 'Paste rules' });
  const pasteMsg = h('div', { class: 'dv-muted' });
  const importPaste = (text, replace) => {
    const { rules, errors } = parseRules(text);
    if (rules.length) { st.rules = replace ? rules : [...st.rules.filter((r) => r.from.trim() || r.to.trim()), ...rules]; renderRules(); update(); pasteTa.value = ''; }
    pasteMsg.textContent = `${rules.length} rule${rules.length === 1 ? '' : 's'} added${errors.length ? `; ${errors.length} line(s) skipped (line ${errors[0].line}: ${errors[0].msg})` : ''}.`;
  };
  const openIn = h('input', { type: 'file', accept: '.csv,.tsv,.txt,text/csv,text/plain', hidden: true, onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importPaste(await f.text(), false); } });

  const outTabs = tabs(TARGETS.map(([id, label]) => [id, label, () => outs[id].el]), TARGETS.some((t) => t[0] === st.target) ? st.target : 'apache', (id) => { st.target = id; save(KEY, st); });
  root.append(h('div', { class: 'wb-two' },
    h('div', { class: 'wb-stack' },
      card('Redirects', rulesEl, h('div', { class: 'wb-row' }, button('Add redirect', () => { st.rules.push({ from: '', to: '', code: 301, match: 'exact' }); renderRules(); }, { variant: 'secondary', iconName: 'Plus' }), button('Clear all', () => { st.rules = []; renderRules(); update(); }, { variant: 'ghost', iconName: 'Trash2' })),
        h('details', {}, h('summary', { class: 'field-label' }, 'Paste or import many'), h('div', { class: 'wb-stack', style: { marginTop: '10px' } }, pasteTa,
          h('div', { class: 'wb-row' }, button('Add these', () => importPaste(pasteTa.value, false), { variant: 'secondary', class: 'btn btn-secondary btn-sm' }), button('Open CSV', () => openIn.click(), { variant: 'ghost', iconName: 'FolderOpen', class: 'btn btn-ghost btn-sm' }), openIn), pasteMsg,
          h('p', { class: 'dv-muted' }, 'One per line: source, target and optionally a code (301/302/307/308). Separate with spaces, tabs, commas or →. End the source with /* to redirect a whole folder.')))),
      card('Site-wide rules',
        field('Domain', input({ value: st.site.domain, placeholder: 'example.com', oninput: (e) => { st.site.domain = e.target.value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); update(); } }), 'Needed for www rules on Nginx/Vercel and for Cloudflare Bulk Redirects.'),
        checkbox('Force HTTPS', st.site.https, (v) => { st.site.https = v; update(); }),
        h('div', { class: 'wb-grid' },
          field('www', select([['none', 'Leave as is'], ['add', 'Always www.'], ['remove', 'Never www.']], st.site.www, (v) => { st.site.www = v; update(); })),
          field('Trailing slash', select([['none', 'Leave as is'], ['add', 'Always add /'], ['remove', 'Always remove /']], st.site.slash, (v) => { st.site.slash = v; update(); })))),
      card('Try a path', testIn, testOut)),
    h('div', { class: 'wb-stack' }, card(null, outTabs), card('Checks', warnEl, h('p', { class: 'dv-muted' }, 'Rules run top to bottom; the first match wins. Test on a staging site before going live, and keep a backup of your existing config.')))));
  renderRules(); update();
}
