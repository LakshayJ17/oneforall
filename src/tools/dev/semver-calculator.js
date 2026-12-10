import { h, input, field, segmented } from '../../ui.js';
import { card, muted, textarea, copyButton, debounce } from './_dev2-common.js';
import { msg, kvList } from './_ref-ui.js';
import { parse, format, formatFull, explain, whyInvalid, inc, compare, satisfies, explainRange, sortVersions, maxSatisfying } from './_ref-semver.js';

const BUMPS = [['major', 'Major'], ['minor', 'Minor'], ['patch', 'Patch'], ['premajor', 'Pre-major'], ['preminor', 'Pre-minor'], ['prepatch', 'Pre-patch'], ['prerelease', 'Pre-release']];
const RANGE_EXAMPLES = ['^1.2.3', '~1.2.3', '^0.2.3', '>=1.0.0 <2.0.0', '1.x || >=2.5.0', '1.2.3 - 2.3', '*'];
const mono = { fontFamily: 'var(--mono)' };

export async function mount(root) {
  // ---- parse + bump ----
  const verIn = input({ value: '1.4.2-beta.3+build.77', 'aria-label': 'Version', spellcheck: 'false', autocomplete: 'off', style: { ...mono, fontSize: '17px', height: '46px' } });
  const idIn = input({ value: 'beta', 'aria-label': 'Pre-release identifier', spellcheck: 'false', style: { ...mono, maxWidth: '160px' } });
  const parseOut = h('div', { class: 'rf-stack', 'aria-live': 'polite' });
  const bumpOut = h('div', { class: 'rf-btns' });
  function renderParse() {
    const p = parse(verIn.value);
    if (!p) { parseOut.replaceChildren(msg('err', whyInvalid(verIn.value))); bumpOut.replaceChildren(); return; }
    parseOut.replaceChildren(
      h('div', { class: 'rf-row' }, h('span', { class: 'rf-big rf-grow' }, formatFull(p)), copyButton(() => formatFull(p), { class: 'btn btn-ghost btn-sm', variant: 'ghost' })),
      kvList(explain(p)));
    bumpOut.replaceChildren(...BUMPS.map(([k, l]) => {
      const next = inc(p, k, k.startsWith('pre') ? idIn.value : '');
      return h('button', { type: 'button', class: 'btn btn-secondary btn-sm', disabled: !next, title: next ? `Set version to ${next}` : 'Invalid identifier', 'data-bump': k,
        onclick: () => { verIn.value = next; renderParse(); } }, l, h('code', {}, next || '-'));
    }));
  }
  verIn.addEventListener('input', debounce(renderParse, 80));
  idIn.addEventListener('input', debounce(renderParse, 80));

  // ---- compare ----
  const aIn = input({ value: '1.0.0-beta.11', 'aria-label': 'Version A', spellcheck: 'false', style: mono });
  const bIn = input({ value: '1.0.0-rc.1', 'aria-label': 'Version B', spellcheck: 'false', style: mono });
  const cmpOut = h('div', { class: 'rf-stack', 'aria-live': 'polite' });
  function renderCompare() {
    const a = parse(aIn.value), b = parse(bIn.value);
    if (!a || !b) { cmpOut.replaceChildren(msg('err', !a ? `A: ${whyInvalid(aIn.value)}` : `B: ${whyInvalid(bIn.value)}`)); return; }
    const c = compare(a, b);
    const sym = c < 0 ? '<' : c > 0 ? '>' : '=';
    cmpOut.replaceChildren(h('div', { class: 'rf-big', 'data-cmp': String(c) }, `${format(a)} ${sym} ${format(b)}`), muted(reason(a, b, c)));
  }
  [aIn, bIn].forEach((el) => el.addEventListener('input', debounce(renderCompare, 80)));

  // ---- range checker ----
  const rangeIn = input({ value: '^1.2.3', 'aria-label': 'Range', spellcheck: 'false', autocomplete: 'off', style: { ...mono, fontSize: '16px' } });
  const listIn = textarea({ class: 'textarea', rows: 7, 'aria-label': 'Versions to test', style: { minHeight: '150px' } });
  listIn.value = ['1.2.2', '1.2.3', '1.5.0', '1.9.9', '1.10.0-beta.1', '2.0.0', '2.0.0-rc.1', '0.9.0'].join('\n');
  const rangeOut = h('div', { class: 'rf-stack', 'aria-live': 'polite' });
  const listOut = h('div', { class: 'rf-vlist' });
  function renderRange() {
    let ex;
    try { ex = explainRange(rangeIn.value); } catch (e) { rangeOut.replaceChildren(msg('err', `${e.message}. Use npm range syntax such as ^1.2.3, ~1.2, >=1.0.0 <2.0.0 or 1.x.`)); listOut.replaceChildren(); return; }
    const raw = rangeIn.value.trim() || '*';
    rangeOut.replaceChildren(
      h('div', { class: 'rf-mono', style: { fontSize: '15px' }, 'data-range': ex.normalized }, h('b', {}, raw), ' means ', h('b', {}, ex.normalized)),
      h('div', {}, ex.sets.map((s, i) => h('div', {}, i ? `or ${s.words}` : s.words[0].toUpperCase() + s.words.slice(1)))),
      h('div', { class: 'rf-msgs' }, ex.notes.map((n) => msg('info', n))));
    const lines = listIn.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const best = maxSatisfying(lines.filter((l) => parse(l)), raw);
    listOut.replaceChildren(...lines.map((l) => {
      const ok = !!parse(l) && satisfies(l, raw);
      const badge = !parse(l) ? h('span', { class: 'dv-badge warn' }, 'Not a version') : h('span', { class: `dv-badge ${ok ? 'ok' : 'bad'}` }, ok ? 'Satisfies' : 'No');
      return h('div', { class: 'rf-vitem', 'data-ok': String(ok) }, h('span', {}, l), l === best ? h('span', { class: 'dv-badge info' }, 'Highest match') : null, badge);
    }));
  }
  rangeIn.addEventListener('input', debounce(renderRange, 100));
  listIn.addEventListener('input', debounce(renderRange, 150));

  // ---- sort ----
  const sortIn = textarea({ class: 'textarea', rows: 6, 'aria-label': 'Versions to sort', style: { minHeight: '130px' } });
  sortIn.value = '1.10.0\n1.2.0\n1.2.0-rc.1\n2.0.0-alpha\n1.2.0-alpha\n0.9.12\n1.2.0-beta.11\n1.2.0-beta.2';
  let desc = false;
  const sortOut = h('pre', { class: 'rf-pre', 'aria-label': 'Sorted versions' });
  const sortErr = h('div', { class: 'rf-msgs' });
  function renderSort() {
    const r = sortVersions(sortIn.value.split(/[\r\n,]+/), desc);
    sortOut.textContent = r.sorted.join('\n');
    sortErr.replaceChildren(...(r.invalid.length ? [msg('warn', `Skipped ${r.invalid.length} invalid: ${r.invalid.slice(0, 8).join(', ')}${r.invalid.length > 8 ? ', and more' : ''}`)] : []));
  }
  sortIn.addEventListener('input', debounce(renderSort, 120));

  root.append(h('div', { class: 'rf-stack' },
    h('div', { class: 'dv-split' },
      card(h('h3', {}, 'Parse a version'), field('Version', verIn, 'major.minor.patch, optional -prerelease and +build'), parseOut),
      card(h('h3', {}, 'Bump'), field('Pre-release identifier', idIn, 'Used by the pre-* buttons, e.g. alpha, beta, rc'), bumpOut,
        muted('Bumps follow npm version rules: a pre-release of the next version bumps to that version (1.3.0-beta.2 + minor = 1.3.0). Build metadata is dropped.'))),
    card(h('h3', {}, 'Compare two versions'), h('div', { class: 'd2-fields' }, field('Version A', aIn), field('Version B', bIn)), cmpOut),
    h('div', { class: 'dv-split' },
      card(h('h3', {}, 'Range checker'), field('Range (npm syntax)', rangeIn),
        h('div', { class: 'rf-pills' }, RANGE_EXAMPLES.map((r) => h('button', { type: 'button', class: 'rf-pill code', onclick: () => { rangeIn.value = r; renderRange(); } }, r))),
        rangeOut),
      card(h('h3', {}, 'Versions to test'), field('One version per line', listIn), listOut)),
    card(h('div', { class: 'dv-head' }, h('h3', {}, 'Sort versions'), segmented([['asc', 'Oldest first'], ['desc', 'Newest first']], 'asc', (v) => { desc = v === 'desc'; renderSort(); }), copyButton(() => sortOut.textContent, { class: 'btn btn-ghost btn-sm', variant: 'ghost' })),
      h('div', { class: 'dv-split' }, field('Versions (one per line or comma separated)', sortIn), h('div', { class: 'dv-col' }, sortOut, sortErr)))));
  renderParse(); renderCompare(); renderRange(); renderSort();
}

/** One-sentence reason for a comparison result. */
function reason(a, b, c) {
  if (c === 0) return a.build.join('.') !== b.build.join('.') ? 'Equal: build metadata is ignored for precedence.' : 'The versions are equal.';
  for (const k of ['major', 'minor', 'patch']) if (a[k] !== b[k]) return `The ${k} numbers differ (${a[k]} vs ${b[k]}), so the ${k} decides.`;
  if (!a.prerelease.length || !b.prerelease.length) return 'Same major.minor.patch: a normal release is newer than any of its pre-releases.';
  for (let i = 0; ; i++) {
    const x = a.prerelease[i], y = b.prerelease[i];
    if (x === undefined || y === undefined) return 'All shared pre-release identifiers are equal, so the one with more identifiers is newer.';
    if (x === y) continue;
    if (typeof x === 'number' && typeof y === 'number') return `Pre-release identifier ${i + 1}: ${x} vs ${y} compare as numbers.`;
    if (typeof x === 'number' || typeof y === 'number') return `Pre-release identifier ${i + 1}: a number (${typeof x === 'number' ? x : y}) is always lower than text.`;
    return `Pre-release identifier ${i + 1}: "${x}" vs "${y}" compare as ASCII text.`;
  }
}
