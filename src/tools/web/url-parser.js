// URL Parser & Query Editor: break a URL apart, edit parameters, rebuild, strip tracking, compare.
import { h, field, input, button, icon } from '../../ui.js';
import { card, tabs, debounce, copyButton, badge, kids, kvRow } from './_web-common.js';
import { parseLoose, parts, decodeLevels, sniff, compareUrls } from './_web-url.mjs';
import { stripTracking, TRACKING_PARAMS } from './_web-utm.mjs';

export async function mount(root) {
  let url = null; let params = [];
  const urlIn = h('textarea', { class: 'textarea', rows: 3, style: { minHeight: '84px' }, placeholder: 'https://user:pass@example.com:8080/path/to/page?q=hello%20world&redirect=https%3A%2F%2Fother.example%2Fa%3Fb%3D1#section', 'aria-label': 'URL to parse', spellcheck: 'false' });
  const partsEl = h('div', { class: 'dv-list' });
  const queryEl = h('div', { class: 'wb-stack' });
  const msg = h('div', {});
  const empty = () => h('p', { class: 'dv-muted' }, 'Paste a URL above to see it broken down.');

  function parse() {
    const v = urlIn.value.trim();
    if (!v) { url = null; partsEl.replaceChildren(empty()); queryEl.replaceChildren(empty()); msg.replaceChildren(); return; }
    url = parseLoose(v);
    if (!url) { partsEl.replaceChildren(); queryEl.replaceChildren(); msg.replaceChildren(h('div', { class: 'wb-msg err' }, icon('CircleX', 16), h('span', {}, 'Not a valid URL.'))); return; }
    msg.replaceChildren(...kids(!/^[a-z][a-z0-9+.-]*:/i.test(v) ? h('div', { class: 'wb-msg warn' }, icon('TriangleAlert', 16), h('span', {}, 'No scheme given, so https:// was assumed.')) : null));
    params = [...url.searchParams.entries()].map(([k, val]) => ({ k, v: val }));
    render();
  }

  function rebuild() {
    if (!url) return;
    const u = new URL(url.href); u.search = '';
    for (const p of params) if (p.k !== '' || p.v !== '') u.searchParams.append(p.k, p.v);
    url = u; urlIn.value = u.href; renderParts();
  }

  function renderParts() {
    const p = parts(url);
    const rows = [['Scheme', p.protocol.replace(/:$/, '')], ['Host', p.hostname]];
    if (p.unicodeHost !== p.hostname) rows.push(['Host (Unicode)', p.unicodeHost]);
    rows.push(['Port', p.port || `${p.effectivePort} (default)`]);
    if (p.username) rows.push(['Username', decodeURIComponent(p.username)]);
    if (p.password) rows.push(['Password', decodeURIComponent(p.password)]);
    rows.push(['Path', p.pathname]);
    if (p.segments.filter(Boolean).length && p.segments.join('/') !== p.pathname.slice(1)) rows.push(['Path (decoded)', `/${p.segments.join('/')}`]);
    if (p.search) rows.push(['Query', p.search]);
    if (p.hash) rows.push(['Fragment', p.hash]);
    rows.push(['Origin', p.origin]);
    partsEl.replaceChildren(...rows.map(([k, v]) => { const r = kvRow(k, v); r.dataset.part = k; return r; }));
  }

  function render() {
    renderParts();
    const tracked = params.filter((p) => TRACKING_PARAMS.includes(p.k) || /^utm_/i.test(p.k)).length;
    const rowsEl = h('div', { class: 'wb-list' }, params.map((p, i) => {
      const levels = decodeLevels(p.v); const kind = sniff(p.v) || (levels.length ? sniff(levels[levels.length - 1]) : '');
      const inner = levels.length ? levels[levels.length - 1] : p.v;
      const extra = [];
      if (levels.length) extra.push(button(`Decode again (${levels.length}×)`, () => { p.v = inner; rebuild(); render(); }, { variant: 'ghost', class: 'btn btn-ghost btn-sm', title: 'This value is percent-encoded more than once' }));
      if (kind === 'url') extra.push(button('Parse this URL', () => { urlIn.value = inner; parse(); urlIn.scrollIntoView({ block: 'nearest' }); }, { variant: 'ghost', iconName: 'CornerDownRight', class: 'btn btn-ghost btn-sm' }));
      let detail = null;
      if (kind === 'json') { try { detail = h('pre', { class: 'dv-out', style: { maxHeight: '160px' } }, JSON.stringify(JSON.parse(inner), null, 2)); } catch { /* ignore */ } }
      if (kind === 'base64') { try { detail = h('div', { class: 'dv-muted' }, 'Base64 → ', h('span', { class: 'dv-mono' }, atob(inner))); } catch { /* ignore */ } }
      if (kind === 'jwt') detail = h('div', { class: 'dv-muted' }, 'Looks like a JWT (use the JWT Decoder tool to read it).');
      return h('div', { class: 'wb-group' },
        h('div', { class: 'wb-row' },
          input({ value: p.k, placeholder: 'name', 'aria-label': `Parameter ${i + 1} name`, style: { fontFamily: 'var(--mono)', flex: '1 1 120px' }, oninput: (e) => { p.k = e.target.value; rebuild(); } }),
          input({ value: p.v, placeholder: 'value', 'aria-label': `Parameter ${i + 1} value`, style: { fontFamily: 'var(--mono)', flex: '3 1 200px' }, oninput: (e) => { p.v = e.target.value; rebuild(); } }),
          h('button', { type: 'button', class: 'icon-btn', title: 'Remove parameter', 'aria-label': 'Remove parameter', onclick: () => { params.splice(i, 1); rebuild(); render(); } }, icon('X', 16))),
        extra.length || kind ? h('div', { class: 'wb-row' }, kind ? badge('info', kind.toUpperCase()) : null, TRACKING_PARAMS.includes(p.k) || /^utm_/i.test(p.k) ? badge('warn', 'tracking') : null, ...extra) : (TRACKING_PARAMS.includes(p.k) || /^utm_/i.test(p.k) ? h('div', { class: 'wb-row' }, badge('warn', 'tracking')) : null),
        detail);
    }));
    queryEl.replaceChildren(...kids(
      params.length ? rowsEl : h('p', { class: 'dv-muted' }, 'No query parameters.'),
      h('div', { class: 'wb-row' },
        button('Add parameter', () => { params.push({ k: '', v: '' }); render(); }, { variant: 'secondary', iconName: 'Plus', class: 'btn btn-secondary btn-sm' }),
        params.length > 1 ? button('Sort A–Z', () => { params.sort((a, b) => a.k.localeCompare(b.k)); rebuild(); render(); }, { variant: 'ghost', class: 'btn btn-ghost btn-sm' }) : null,
        tracked ? button(`Strip ${tracked} tracking parameter${tracked === 1 ? '' : 's'}`, () => { urlIn.value = stripTracking(url.href); parse(); }, { variant: 'secondary', iconName: 'Eraser', class: 'btn btn-secondary btn-sm' }) : null,
        params.length ? button('Remove all', () => { params = []; rebuild(); render(); }, { variant: 'ghost', class: 'btn btn-ghost btn-sm' }) : null),
      h('p', { class: 'dv-muted' }, 'Values are shown decoded. Editing a name or value rebuilds the URL above with correct encoding.')));
  }
  urlIn.addEventListener('input', debounce(parse, 120));

  // ---------- compare
  const aIn = h('textarea', { class: 'textarea', rows: 2, style: { minHeight: '64px' }, placeholder: 'First URL', 'aria-label': 'First URL', spellcheck: 'false' });
  const bIn = h('textarea', { class: 'textarea', rows: 2, style: { minHeight: '64px' }, placeholder: 'Second URL', 'aria-label': 'Second URL', spellcheck: 'false' });
  const cmpOut = h('div', { class: 'wb-stack' });
  const compare = () => {
    if (!aIn.value.trim() || !bIn.value.trim()) { cmpOut.replaceChildren(); return; }
    const a = parseLoose(aIn.value); const b = parseLoose(bIn.value);
    if (!a || !b) { cmpOut.replaceChildren(h('div', { class: 'wb-msg err' }, icon('CircleX', 16), h('span', {}, `${!a ? 'The first' : 'The second'} URL is not valid.`))); return; }
    const r = compareUrls(a, b);
    const cell = (v) => h('td', { class: 'dv-mono' }, v === '' ? '—' : v);
    cmpOut.replaceChildren(
      h('div', { class: 'wb-row', 'data-same': String(r.same) }, badge(r.same ? 'ok' : 'bad', r.identical ? 'Identical' : r.same ? (r.orderOnly ? 'Same, parameters in a different order' : 'Equivalent') : 'Different')),
      h('div', { class: 'wb-scroll' }, h('table', { class: 'dv-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Part'), h('th', {}, 'First'), h('th', {}, 'Second'), h('th', {}, ''))),
        h('tbody', {}, r.rows.filter((x) => x.a || x.b).map((x) => h('tr', {}, h('td', {}, x.part), cell(x.a), cell(x.b), h('td', {}, x.same ? badge('ok', 'same') : badge('bad', 'differs')))),
          r.params.map((p) => h('tr', {}, h('td', { class: 'dv-mono' }, `?${p.k}`), cell(p.a), cell(p.b), h('td', {}, badge(p.status === 'same' ? 'ok' : p.status === 'changed' ? 'bad' : 'warn', p.status))))))));
  };
  [aIn, bIn].forEach((el) => el.addEventListener('input', debounce(compare, 150)));

  root.append(tabs([
    ['parse', 'Parse & edit', () => h('div', { class: 'wb-stack' },
      card('URL', urlIn, h('div', { class: 'wb-row' }, copyButton(() => urlIn.value.trim(), { label: 'Copy URL' }), button('Clear', () => { urlIn.value = ''; parse(); }, { variant: 'ghost', iconName: 'X' })), msg),
      h('div', { class: 'wb-two' }, card('Parts', partsEl), card('Query parameters', queryEl)))],
    ['compare', 'Compare two URLs', () => h('div', { class: 'wb-stack' }, card('URLs', field('First', aIn), field('Second', bIn)), card('Differences', cmpOut))],
  ]));
  parse();
}
