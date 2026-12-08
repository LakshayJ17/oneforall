import { h, checkbox } from '../../ui.js';
import { head, textarea, copyButton, debounce } from './_dev-common.js';

const TIMEOUT_MS = 1500;

/** Run a regex in a disposable worker with a timeout. Resolves {matches, replaced, truncated} or {error} or {timeout:true}. */
export function createRunner() {
  let worker = null;
  let seq = 0;
  let pending = null;
  const spawn = () => {
    worker = new Worker(new URL('./_dev-regex-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      if (pending && e.data.id === pending.id) { clearTimeout(pending.timer); const p = pending; pending = null; p.resolve(e.data); }
    };
  };
  return {
    run(job) {
      if (!worker) spawn();
      if (pending) { clearTimeout(pending.timer); pending.resolve({ superseded: true }); pending = null; }
      const id = ++seq;
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          // Kill the stuck worker; a fresh one is created on the next run.
          worker.terminate(); worker = null; pending = null;
          resolve({ timeout: true });
        }, TIMEOUT_MS);
        pending = { id, resolve, timer };
        worker.postMessage({ ...job, id });
      });
    },
    dispose() { if (worker) worker.terminate(); worker = null; },
  };
}

const CHEAT = [
  ['.', 'any char except newline'], ['\\d \\w \\s', 'digit, word, space'], ['\\D \\W \\S', 'not digit/word/space'], ['[abc] [^abc]', 'any of / none of'],
  ['[a-z]', 'range'], ['^ $', 'start / end (line with m)'], ['\\b \\B', 'word boundary / not'], ['a* a+ a?', '0+, 1+, 0 or 1'],
  ['a{3} a{2,5}', 'exactly / between'], ['a*? a+?', 'lazy (as few as possible)'], ['(abc)', 'capture group'], ['(?<name>abc)', 'named group'],
  ['(?:abc)', 'non-capturing group'], ['a|b', 'a or b'], ['(?=a) (?!a)', 'lookahead / negative'], ['(?<=a) (?<!a)', 'lookbehind / negative'],
  ['\\1 \\k<name>', 'backreference'], ['\\p{L} \\p{N}', 'Unicode letter / number (u flag)'], ['\\t \\n \\r', 'tab, newline, return'], ['\\u{1F600}', 'code point (u flag)'],
  ['$1 $<name>', 'in replacement: group'], ['$& $` $\'', 'in replacement: match / before / after'],
];

export async function mount(root) {
  const runner = createRunner();
  const st = { flags: new Set(['g', 'm']) };
  const pat = h('input', { value: '(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})', spellcheck: 'false', 'aria-label': 'Regular expression' });
  const flagsShow = h('input', { class: 'dv-flags', readonly: true, tabindex: -1, 'aria-label': 'Flags' });
  const test = textarea({ class: 'textarea', style: { minHeight: '160px' }, 'aria-label': 'Test text' });
  test.value = 'Release dates: 2024-01-15, 2025-06-30 and 2026-12-07.\nInvalid: 2026-1-7';
  const hl = h('div', { class: 'dv-hl', 'aria-label': 'Highlighted matches' });
  const status = h('div', {});
  const list = h('div', {});
  const repl = h('input', { class: 'input', value: '$<day>/$<month>/$<year>', style: { fontFamily: 'var(--mono)' }, 'aria-label': 'Replacement' });
  const replOut = h('div', { class: 'dv-out' });

  const FLAGS = [['g', 'global'], ['i', 'ignore case'], ['m', 'multiline'], ['s', 'dotAll'], ['u', 'unicode'], ['y', 'sticky'], ['d', 'indices']];
  const flagBoxes = h('div', { class: 'dv-flaglist' }, FLAGS.map(([f, name]) => checkbox(`${f}: ${name}`, st.flags.has(f), (v) => { if (v) st.flags.add(f); else st.flags.delete(f); run(); })));

  async function run() {
    const flags = FLAGS.map(([f]) => f).filter((f) => st.flags.has(f)).join('');
    flagsShow.value = flags;
    const text = test.value;
    if (!pat.value) { hl.textContent = text; status.replaceChildren(); list.replaceChildren(); replOut.textContent = text; return; }
    try { new RegExp(pat.value, flags); } catch (e) {
      status.replaceChildren(h('div', { class: 'dv-err' }, `✗ ${e.message}`)); hl.textContent = text; list.replaceChildren(); replOut.textContent = ''; return;
    }
    status.replaceChildren(h('div', { class: 'dv-muted' }, 'Running...'));
    const r = await runner.run({ pattern: pat.value, flags, text, replacement: repl.value, doReplace: true });
    if (r.superseded) return;
    if (r.timeout) { status.replaceChildren(h('div', { class: 'dv-err' }, `✗ Stopped after ${TIMEOUT_MS / 1000}s. This pattern is likely to cause catastrophic backtracking (e.g. nested quantifiers like (a+)+). Simplify it.`)); return; }
    if (r.error) { status.replaceChildren(h('div', { class: 'dv-err' }, `✗ ${r.error}`)); return; }
    const ms = r.matches;
    status.replaceChildren(h('div', { class: ms.length ? 'dv-ok' : 'dv-muted' }, ms.length ? `✓ ${ms.length}${r.truncated ? '+' : ''} match${ms.length === 1 ? '' : 'es'}` : 'No matches'));
    // Highlight
    const frag = [];
    let pos = 0;
    ms.forEach((m, i) => {
      if (m.index < pos) return;
      frag.push(text.slice(pos, m.index));
      frag.push(m.text === '' ? h('mark', { class: 'empty', title: `Empty match at ${m.index}` }) : h('mark', { class: i % 2 ? 'alt' : '', title: `Match ${i + 1}: ${m.index}-${m.end}` }, m.text));
      pos = m.end;
    });
    frag.push(text.slice(pos));
    hl.replaceChildren(...frag);
    // Match table
    const maxG = Math.max(0, ...ms.map((m) => m.groups.length));
    const names = ms[0]?.named ? Object.keys(ms[0].named) : [];
    list.replaceChildren(ms.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'dv-table' },
      h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Match'), h('th', {}, 'Position'),
        Array.from({ length: maxG }, (_, g) => h('th', {}, names.length && ms[0].named ? (groupName(pat.value, g + 1) || `Group ${g + 1}`) : `Group ${g + 1}`)))),
      h('tbody', {}, ms.slice(0, 500).map((m, i) => h('tr', {}, h('td', {}, i + 1), h('td', { class: 'dv-mono' }, JSON.stringify(m.text)), h('td', { class: 'dv-mono' }, `${m.index}-${m.end}`),
        m.groups.map((g) => h('td', { class: 'dv-mono' }, g === null ? '-' : JSON.stringify(g)))))))) : '');
    replOut.textContent = r.replaced ?? '';
  }

  const runD = debounce(run, 200);
  for (const el of [pat, test, repl]) el.addEventListener('input', runD);

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'dv-card' },
      h('div', { class: 'dv-rx-input' }, h('span', { class: 'dv-slash' }, '/'), pat, h('span', { class: 'dv-slash' }, '/'), flagsShow),
      flagBoxes, status),
    h('div', { class: 'dv-split' },
      h('div', { class: 'dv-col' }, head('Test text'), test),
      h('div', { class: 'dv-col' }, head('Matches'), hl)),
    list,
    h('div', { class: 'dv-card' }, head('Replace', copyButton(() => replOut.textContent)), repl, replOut),
    h('details', { class: 'dv-card' }, h('summary', { style: { cursor: 'pointer', fontWeight: 650 } }, 'Cheat sheet'),
      h('div', { class: 'dv-cheat' }, CHEAT.map(([c, d]) => h('div', {}, h('code', {}, c), d))))));
  run();
  return () => runner.dispose();
}

/** Name of capture group #n in a pattern, if it is a named group. */
function groupName(pattern, n) {
  let count = 0;
  const re = /\\.|\[(?:\\.|[^\]])*\]|\((\?<([A-Za-z_$][\w$]*)>|\?[:=!]|\?<[=!])?/g;
  let m;
  while ((m = re.exec(pattern))) {
    if (!m[0].startsWith('(')) continue;
    if (m[1] && !m[2]) continue; // non-capturing / lookaround
    count++;
    if (count === n) return m[2] || null;
  }
  return null;
}

