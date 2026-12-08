// robots.txt Generator + Tester (RFC 9309 longest-match rules).
import { h, field, select, input, checkbox, button, icon } from '../../ui.js';
import { card, tabs, codeBox, textarea, debounce, saved, save, badge } from './_web-common.js';
import { buildRobots, parseRobots, testRobots, PRESETS, AI_BOTS, SEARCH_BOTS } from './_web-robots.mjs';

const KEY = 'ofa-web-robots';

export async function mount(root) {
  const st = saved(KEY, { groups: PRESETS['allow-all'].groups(), sitemaps: '', comment: '', test: '', testUrl: '/', testAgent: 'Googlebot' });
  if (!Array.isArray(st.groups) || !st.groups.length) st.groups = PRESETS['allow-all'].groups();
  const out = codeBox('robots.txt', { filename: 'robots.txt' });
  const groupsEl = h('div', { class: 'wb-list' });
  const warnEl = h('div', { class: 'wb-msgs' });
  const dl = h('datalist', { id: 'wb-agents' }, ['*', ...SEARCH_BOTS, ...AI_BOTS.map((b) => b[0])].map((a) => h('option', { value: a })));

  const text = () => buildRobots({ groups: st.groups, sitemaps: st.sitemaps.split(/\r?\n/), comment: st.comment });
  const update = debounce(() => {
    save(KEY, st);
    const t = text(); out.set(t);
    const w = [];
    const all = st.groups.flatMap((g) => g.agents.map((a) => a.trim().toLowerCase()).filter(Boolean));
    const dup = all.filter((a, i) => all.indexOf(a) !== i);
    if (dup.length) w.push(`"${[...new Set(dup)].join(', ')}" appears in more than one group. Crawlers merge the groups, which is easy to misread: keep one group per crawler.`);
    if (st.groups.some((g) => g.agents.includes('*') && g.rules.some((r) => r.type === 'disallow' && r.path.trim() === '/'))) w.push('This blocks the whole site for every crawler not named in another group. Pages can still appear in search results (without a description) if other sites link to them; use a noindex tag to keep pages out.');
    for (const s of st.sitemaps.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) if (!/^https?:\/\//i.test(s)) w.push(`Sitemap "${s}" must be a full URL starting with https://`);
    if (st.groups.some((g) => Number(g.crawlDelay) > 0)) w.push('Crawl-delay is ignored by Google. Bing and Yandex respect it.');
    warnEl.replaceChildren(...w.map((m) => h('div', { class: 'wb-msg warn' }, icon('TriangleAlert', 16), h('span', {}, m))));
  }, 100);

  function renderGroups() {
    groupsEl.replaceChildren(...st.groups.map((g, gi) => {
      const rules = h('div', { class: 'wb-list' }, g.rules.map((r, ri) => h('div', { class: 'wb-row' },
        select([['disallow', 'Disallow'], ['allow', 'Allow']], r.type, (v) => { r.type = v; update(); }),
        input({ value: r.path, placeholder: r.type === 'disallow' ? '/private/  (empty = allow everything)' : '/public/', 'aria-label': 'Path', style: { fontFamily: 'var(--mono)' }, oninput: (e) => { r.path = e.target.value; update(); } }),
        h('button', { type: 'button', class: 'icon-btn', title: 'Remove rule', 'aria-label': 'Remove rule', onclick: () => { g.rules.splice(ri, 1); renderGroups(); update(); } }, icon('X', 16)))));
      return h('div', { class: 'wb-group' },
        h('div', { class: 'wb-group-head' }, h('span', {}, `Group ${gi + 1}`), st.groups.length > 1 ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { st.groups.splice(gi, 1); renderGroups(); update(); } }, icon('Trash2', 14), 'Remove group') : null),
        field('Crawlers (one per line, * = all others)', h('textarea', { class: 'textarea', rows: Math.min(6, Math.max(2, g.agents.length)), style: { minHeight: '60px' }, value: g.agents.join('\n'), 'aria-label': `Crawlers for group ${gi + 1}`, oninput: (e) => { g.agents = e.target.value.split(/\r?\n/); update(); } })),
        rules,
        h('div', { class: 'wb-row' },
          button('Add rule', () => { g.rules.push({ type: 'disallow', path: '' }); renderGroups(); update(); }, { variant: 'secondary', iconName: 'Plus', class: 'btn btn-secondary btn-sm' }),
          h('label', { class: 'check' }, h('span', {}, 'Crawl-delay (s)'), h('input', { class: 'input', type: 'number', min: 0, step: 1, value: g.crawlDelay, style: { width: '80px', height: '32px' }, 'aria-label': 'Crawl delay in seconds', oninput: (e) => { g.crawlDelay = e.target.value; update(); } }))));
    }));
  }

  const applyPreset = (k) => { st.groups = PRESETS[k].groups(); renderGroups(); renderAi(); update(); };
  // AI crawler checklist: toggles membership of a dedicated "Disallow: /" group.
  const aiEl = h('div', { class: 'wb-checks' });
  const aiGroup = () => st.groups.find((g) => g.rules.length === 1 && g.rules[0].type === 'disallow' && g.rules[0].path.trim() === '/' && !g.agents.includes('*'));
  function renderAi() {
    const g = aiGroup(); const blocked = new Set(g ? g.agents.map((a) => a.trim().toLowerCase()) : []);
    aiEl.replaceChildren(...AI_BOTS.map(([name, who]) => { const c = checkbox(name, blocked.has(name.toLowerCase()), (on) => toggleAi(name, on)); c.title = who; return c; }));
  }
  function toggleAi(name, on) {
    let g = aiGroup();
    if (on) { if (!g) { g = { agents: [], rules: [{ type: 'disallow', path: '/' }], crawlDelay: '' }; st.groups.push(g); } if (!g.agents.some((a) => a.trim().toLowerCase() === name.toLowerCase())) g.agents.push(name); }
    else if (g) { g.agents = g.agents.filter((a) => a.trim().toLowerCase() !== name.toLowerCase()); if (!g.agents.length) st.groups.splice(st.groups.indexOf(g), 1); }
    renderGroups(); update();
  }

  const openIn = h('input', { type: 'file', accept: '.txt,text/plain', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const p = parseRobots(await f.text());
    if (p.groups.length) { st.groups = p.groups.map((g) => ({ ...g, crawlDelay: g.crawlDelay || '' })); st.sitemaps = p.sitemaps.join('\n'); smTa.value = st.sitemaps; renderGroups(); renderAi(); update(); }
  } });
  const smTa = h('textarea', { class: 'textarea', rows: 2, style: { minHeight: '60px' }, placeholder: 'https://example.com/sitemap.xml', value: st.sitemaps, oninput: (e) => { st.sitemaps = e.target.value; update(); } });

  // ---------- tester
  const tTa = textarea({ class: 'textarea dv-ta', 'aria-label': 'robots.txt to test', placeholder: 'Paste a robots.txt here...' }); tTa.value = st.test;
  const tUrl = input({ value: st.testUrl, placeholder: '/path/page.html or a full URL', 'aria-label': 'URL or path to test', style: { fontFamily: 'var(--mono)' } });
  const tAgent = input({ value: st.testAgent, list: 'wb-agents', placeholder: 'Googlebot', 'aria-label': 'Crawler name' });
  const tOut = h('div', { class: 'wb-stack' });
  const tBulk = h('textarea', { class: 'textarea', rows: 4, style: { minHeight: '90px' }, placeholder: 'Optional: more URLs or paths, one per line', 'aria-label': 'More URLs to test' });
  const runTest = () => {
    st.test = tTa.value; st.testUrl = tUrl.value; st.testAgent = tAgent.value; save(KEY, st);
    if (!tTa.value.trim()) { tOut.replaceChildren(h('p', { class: 'dv-muted' }, 'Paste a robots.txt, or use "Test my generated file".')); return; }
    const parsed = parseRobots(tTa.value);
    const agent = tAgent.value.trim() || '*';
    const one = (u) => ({ u, ...testRobots(parsed, u, agent) });
    const main = one(tUrl.value.trim() || '/');
    const more = tBulk.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).map(one);
    tOut.replaceChildren(
      h('div', { class: 'wb-row' }, badge(main.allowed ? 'ok' : 'bad', main.allowed ? 'ALLOWED' : 'BLOCKED'), h('strong', { 'data-result': main.allowed ? 'allowed' : 'blocked' }, `${agent} ${main.allowed ? 'may' : 'may not'} crawl this URL`)),
      h('p', { class: 'dv-muted' }, main.reason),
      more.length ? h('div', { class: 'wb-scroll' }, h('table', { class: 'dv-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'URL'), h('th', {}, 'Result'), h('th', {}, 'Deciding rule'))),
        h('tbody', {}, more.map((r) => h('tr', {}, h('td', { class: 'dv-mono' }, r.u), h('td', {}, badge(r.allowed ? 'ok' : 'bad', r.allowed ? 'Allowed' : 'Blocked')), h('td', { class: 'dv-mono' }, r.rule ? `${r.rule.type === 'allow' ? 'Allow' : 'Disallow'}: ${r.rule.path}` : '-')))))) : null,
      parsed.warnings.length ? h('div', { class: 'wb-msgs' }, parsed.warnings.slice(0, 30).map((w) => h('div', { class: 'wb-msg warn' }, icon('TriangleAlert', 16), h('span', {}, `Line ${w.line}: ${w.msg}`)))) : h('div', { class: 'wb-msg ok' }, icon('CircleCheck', 16), h('span', {}, `Syntax looks fine: ${parsed.groups.length} group${parsed.groups.length === 1 ? '' : 's'}, ${parsed.sitemaps.length} sitemap${parsed.sitemaps.length === 1 ? '' : 's'}.`)));
  };
  const deb = debounce(runTest, 150);
  [tTa, tUrl, tAgent, tBulk].forEach((el) => el.addEventListener('input', deb));

  const ui = tabs([
    ['gen', 'Generate', () => h('div', { class: 'wb-two' },
      h('div', { class: 'wb-stack' },
        card('Start from a preset', h('div', { class: 'wb-row' }, Object.entries(PRESETS).map(([k, p]) => button(p.label, () => applyPreset(k), { variant: 'secondary', class: 'btn btn-secondary btn-sm' })), button('Open robots.txt', () => openIn.click(), { variant: 'ghost', iconName: 'FolderOpen', class: 'btn btn-ghost btn-sm' }), openIn)),
        card('Rules', groupsEl, h('div', {}, button('Add crawler group', () => { st.groups.push({ agents: ['Googlebot'], rules: [{ type: 'disallow', path: '' }], crawlDelay: '' }); renderGroups(); update(); }, { variant: 'secondary', iconName: 'Plus' })), dl),
        card('Block AI crawlers', h('p', { class: 'dv-muted' }, 'Tick the AI crawlers to shut out completely. Well-behaved bots obey robots.txt; it is a request, not a lock.'), aiEl,
          h('div', { class: 'wb-row' }, button('Block all', () => { AI_BOTS.forEach(([n]) => toggleAiQuiet(n, true)); renderGroups(); renderAi(); update(); }, { variant: 'secondary', class: 'btn btn-secondary btn-sm' }), button('Clear', () => { AI_BOTS.forEach(([n]) => toggleAiQuiet(n, false)); renderGroups(); renderAi(); update(); }, { variant: 'ghost', class: 'btn btn-ghost btn-sm' }))),
        card('Sitemaps', field('Sitemap URLs (one per line)', smTa))),
      h('div', { class: 'wb-stack' }, card(null, out.el, warnEl, h('div', { class: 'wb-row' }, button('Test this file', () => { tTa.value = text(); ui.show('test'); runTest(); }, { variant: 'secondary', iconName: 'FlaskConical' })), h('p', { class: 'dv-muted' }, 'Upload the file to the root of your site so it opens at https://your-site/robots.txt.'))))],
    ['test', 'Test', () => h('div', { class: 'wb-two' },
      card('robots.txt', tTa, h('div', { class: 'wb-row' }, button('Use my generated file', () => { tTa.value = text(); runTest(); }, { variant: 'ghost', iconName: 'ArrowDownToLine' }))),
      card('Check a URL', h('div', { class: 'wb-grid' }, field('URL or path', tUrl), field('Crawler', tAgent)), field('More URLs', tBulk), tOut,
        h('p', { class: 'dv-muted' }, 'Follows RFC 9309: the group naming the crawler is used (otherwise *), the longest matching rule wins, and Allow wins a tie. * matches any characters and $ marks the end of the URL.')))],
  ]);
  function toggleAiQuiet(name, on) {
    let g = aiGroup();
    if (on) { if (!g) { g = { agents: [], rules: [{ type: 'disallow', path: '/' }], crawlDelay: '' }; st.groups.push(g); } if (!g.agents.some((a) => a.trim().toLowerCase() === name.toLowerCase())) g.agents.push(name); }
    else if (g) { g.agents = g.agents.filter((a) => a.trim().toLowerCase() !== name.toLowerCase()); if (!g.agents.length) st.groups.splice(st.groups.indexOf(g), 1); }
  }
  root.append(ui);
  renderGroups(); renderAi(); update(); runTest();
}
