import { h, input, checkbox, button, icon, zipFiles, download, formatBytes } from '../../ui.js';
import { textInput, textOutput, split, card, job, fmt, kids, note } from './_text-common.js';
import { buildRegex } from './_text-replace.js';

const STORE = 'ofa-text-replace-rules';
const newRule = (r = {}) => ({ find: '', replace: '', regex: false, matchCase: false, wholeWord: false, dotAll: false, enabled: true, ...r });
const loadSaved = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export async function mount(root) {
  let rules = [newRule()];
  let files = []; // multi-file mode: [{ name, text }]
  const out = textOutput({ label: 'Result', filename: 'replaced.txt' });
  const preview = h('div', { class: 'tx-preview', 'aria-label': 'Matches in the original text' });
  const previewNote = h('div', { class: 'dv-muted' });
  const rulesBox = h('div', { class: 'dv-list' });
  const fileBox = h('div', { class: 'dv-col' });
  const countEls = [];

  const validate = () => { for (const [i, r] of rules.entries()) { if (r.enabled === false || !r.find) continue; try { buildRegex(r); } catch (e) { return `Rule ${i + 1}: ${e.message}`; } } return ''; };

  const run = async () => {
    const text = inp.value;
    const err = validate();
    if (err) { out.setMessage(err, 'err'); return; }
    if (files.length) return; // file mode runs on demand
    if (!text) { out.set(''); out.setMessage(''); preview.textContent = ''; previewNote.textContent = ''; countEls.forEach((c) => { c.textContent = ''; }); return; }
    const opts = { channel: 'fr', timeout: 8000 };
    const r = await job('applyRules', [text, rules], opts, (e) => out.setMessage(e.message, 'err'));
    if (!r) return;
    out.set(r.text);
    out.setMessage(r.total ? `${fmt(r.total)} replacement${r.total === 1 ? '' : 's'} made.` : 'No matches found.', r.total ? 'ok' : '');
    r.counts.forEach((n, i) => { if (countEls[i]) countEls[i].textContent = rules[i].find && rules[i].enabled !== false ? `${fmt(n)} match${n === 1 ? '' : 'es'}` : ''; });
    // Preview: matches of the first active rule in the original text.
    const first = rules.find((x) => x.enabled !== false && x.find);
    if (!first) { preview.textContent = text.slice(0, 20000); previewNote.textContent = ''; return; }
    const shown = text.slice(0, 60000);
    const m = await job('findMatches', [shown, first, 3000], { channel: 'frp', timeout: 8000 }, () => {});
    if (!m) return;
    let html = ''; let pos = 0;
    for (const [a, b] of m.ranges) { html += `${esc(shown.slice(pos, a))}<mark>${esc(shown.slice(a, b))}</mark>`; pos = b; }
    html += esc(shown.slice(pos));
    preview.innerHTML = html; // built only from escaped text + <mark>
    previewNote.textContent = kids(rules.filter((x) => x.enabled !== false && x.find).length > 1 && 'Highlights show the first rule; later rules run on its result.', text.length > shown.length && `Preview shows the first ${fmt(shown.length)} characters.`).join(' ');
  };

  const inp = textInput({ label: 'Text', onChange: run, sample: () => { if (rules.length === 1 && !rules[0].find) { rules = [newRule({ find: 'colour', replace: 'color' })]; renderRules(); } return 'The colour of the centre is grey.\nColour codes: #333, #777.\nCall 555-0101 or 555-0188 today.'; } });

  function renderRules() {
    countEls.length = 0;
    rulesBox.replaceChildren(...rules.map((r, i) => {
      const count = h('span', { class: 'tx-count' }); countEls[i] = count;
      const set = (k) => (v) => { r[k] = v; run(); };
      return h('div', { class: 'tx-rule' },
        h('input', { type: 'checkbox', checked: r.enabled !== false, title: 'Use this rule', 'aria-label': `Use rule ${i + 1}`, onchange: (e) => set('enabled')(e.target.checked) }),
        input({ value: r.find, placeholder: 'Find...', 'aria-label': `Find (rule ${i + 1})`, spellcheck: 'false', oninput: (e) => set('find')(e.target.value) }),
        input({ value: r.replace, class: 'input tx-rule-repl', placeholder: 'Replace with... (empty = delete)', 'aria-label': `Replace with (rule ${i + 1})`, spellcheck: 'false', oninput: (e) => set('replace')(e.target.value) }),
        h('button', { type: 'button', class: 'icon-btn', title: 'Remove rule', 'aria-label': `Remove rule ${i + 1}`, disabled: rules.length === 1, onclick: () => { rules.splice(i, 1); renderRules(); run(); } }, icon('X', 16)),
        h('div', { class: 'tx-rule-opts' }, checkbox('Regular expression', r.regex, set('regex')), checkbox('Match case', r.matchCase, set('matchCase')), checkbox('Whole words', r.wholeWord, set('wholeWord')), checkbox('. matches line breaks', r.dotAll, set('dotAll')), count));
    }));
  }

  // Saved rule sets
  const savedSel = h('select', { class: 'input', 'aria-label': 'Saved rule sets', style: { maxWidth: '220px' }, onchange: (e) => { const s = loadSaved()[e.target.value]; if (s) { rules = s.map((x) => newRule(x)); renderRules(); run(); } } });
  const refreshSaved = () => { const s = loadSaved(); savedSel.replaceChildren(h('option', { value: '' }, Object.keys(s).length ? 'Load saved rules...' : 'No saved rules yet'), ...Object.keys(s).map((k) => h('option', { value: k }, k))); };
  const saveBtn = button('Save rules', () => {
    const name = prompt('Name for this set of rules:'); if (!name) return;
    const s = loadSaved(); s[name.slice(0, 60)] = rules; try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* storage full or blocked */ } refreshSaved();
  }, { variant: 'ghost', iconName: 'Save' });
  const delBtn = button('Delete set', () => { const k = savedSel.value; if (!k) return; const s = loadSaved(); delete s[k]; localStorage.setItem(STORE, JSON.stringify(s)); refreshSaved(); }, { variant: 'ghost', iconName: 'Trash2' });

  // Multi-file mode
  const fileIn = h('input', { type: 'file', multiple: true, hidden: true, onchange: async (e) => {
    const picked = [...e.target.files]; e.target.value = '';
    const loaded = [];
    for (const f of picked) { if (f.size > 20 * 1024 * 1024) continue; const buf = new Uint8Array(await f.arrayBuffer()); if (buf.subarray(0, 8000).includes(0)) continue; loaded.push({ name: f.name, text: new TextDecoder().decode(buf) }); }
    files = loaded; renderFiles(picked.length - loaded.length);
  } });
  function renderFiles(skipped = 0) {
    if (!files.length) { fileBox.replaceChildren(...kids(skipped ? note(`${skipped} file(s) skipped: not text, or larger than 20 MB.`, true) : null)); single.hidden = false; return; }
    single.hidden = true;
    const status = h('div', { class: 'tx-msg', role: 'status' });
    fileBox.replaceChildren(...kids(
      h('div', { class: 'dv-muted' }, `${files.length} file${files.length === 1 ? '' : 's'} loaded (${formatBytes(files.reduce((s, f) => s + f.text.length, 0))}): ${files.slice(0, 6).map((f) => f.name).join(', ')}${files.length > 6 ? '...' : ''}`),
      skipped ? note(`${skipped} file(s) skipped: not text, or larger than 20 MB.`, true) : null,
      h('div', { class: 'tx-row' },
        button('Replace in all files', async () => {
          const err = validate(); if (err) { status.textContent = err; status.className = 'tx-msg err'; return; }
          status.className = 'tx-msg'; status.textContent = 'Working...';
          const r = await job('replaceFiles', [files, rules], { channel: 'frf', timeout: 60000 }, (e) => { status.textContent = e.message; status.className = 'tx-msg err'; });
          if (!r) return;
          const total = r.reduce((s, f) => s + f.total, 0); const changed = r.filter((f) => f.total).length;
          status.className = 'tx-msg ok'; status.textContent = `${fmt(total)} replacement${total === 1 ? '' : 's'} in ${changed} of ${r.length} files.`;
          if (r.length === 1) download(new Blob([r[0].text], { type: 'text/plain;charset=utf-8' }), r[0].name);
          else download(await zipFiles(r.map((f) => ({ name: f.name, blob: new Blob([f.text], { type: 'text/plain;charset=utf-8' }) }))), 'replaced-files.zip');
        }, { iconName: 'Replace' }),
        button('Back to single text', () => { files = []; renderFiles(); run(); }, { variant: 'ghost' })),
      status));
  }

  const single = h('div', { class: 'tx' }, split(inp.el, out.el), card(h('div', { class: 'dv-head' }, h('h3', {}, 'Matches in your text')), preview, previewNote));
  renderRules(); refreshSaved();
  root.append(h('div', { class: 'tx' },
    card(h('div', { class: 'dv-head' }, h('h3', {}, 'Rules (applied top to bottom)'), savedSel, saveBtn, delBtn),
      rulesBox,
      h('div', { class: 'tx-row' }, button('Add rule', () => { rules.push(newRule()); renderRules(); }, { variant: 'secondary', iconName: 'Plus' }),
        h('span', {}, button('Replace in several files...', () => fileIn.click(), { variant: 'ghost', iconName: 'Files' }), fileIn)),
      h('div', { class: 'dv-muted' }, 'In the replacement, \\n is a line break and \\t a tab. With "Regular expression" on, $1 inserts the first (group) and $& the whole match.')),
    fileBox, single));
}
