import { h, input, field, button, download, icon } from '../../ui.js';
import { card, muted, textarea, copyButton, debounce } from './_dev2-common.js';
import { msg } from './_ref-ui.js';
import { TEMPLATES, GROUPS, searchTemplates, buildGitignore } from './_ref-gitignore.js';

const PRESETS = [['Node + macOS + VS Code', ['node', 'macos', 'vscode', 'env', 'logs']], ['Python + Jupyter', ['python', 'jupyter', 'env', 'macos', 'windows']], ['Next.js', ['node', 'nextjs', 'env', 'vscode', 'macos']], ['Android', ['android', 'gradle', 'jetbrains', 'macos']], ['Go', ['go', 'env', 'vscode', 'macos', 'linux']]];

export async function mount(root) {
  const chosen = [];
  const searchIn = input({ type: 'search', placeholder: 'Search templates, e.g. python, unity, mac', 'aria-label': 'Search templates', autocomplete: 'off' });
  const listEl = h('div', { class: 'rf-stack', style: { gap: '12px' } });
  const chosenEl = h('div', { class: 'rf-pills', 'aria-live': 'polite' });
  const customIn = textarea({ class: 'textarea', rows: 4, 'aria-label': 'Custom lines', placeholder: '# your own patterns\n/uploads/\n*.sqlite', style: { minHeight: '96px', fontFamily: 'var(--mono)' } });
  const outEl = h('pre', { class: 'rf-pre', 'aria-label': 'Generated .gitignore', style: { maxHeight: '560px', minHeight: '200px' } });
  const infoEl = h('div', { class: 'dv-muted' });

  const toggle = (id) => { const i = chosen.indexOf(id); if (i >= 0) chosen.splice(i, 1); else chosen.push(id); renderList(); render(); };
  function renderList() {
    const hits = new Set(searchTemplates(searchIn.value).map((t) => t.id));
    listEl.replaceChildren(...GROUPS.map(([g, label]) => {
      const ts = TEMPLATES.filter((t) => t.group === g && hits.has(t.id));
      if (!ts.length) return null;
      return h('div', {}, h('div', { class: 'field-label', style: { marginBottom: '6px' } }, label),
        h('div', { class: 'rf-pills' }, ts.map((t) => h('button', { type: 'button', class: `rf-pill${chosen.includes(t.id) ? ' on' : ''}`, 'aria-pressed': String(chosen.includes(t.id)), 'data-id': t.id, onclick: () => toggle(t.id) }, t.name))));
    }).filter(Boolean));
    if (!listEl.childElementCount) listEl.append(muted('No template matches. Add your own patterns under Custom lines.'));
  }
  function render() {
    chosenEl.replaceChildren(...(chosen.length ? chosen.map((id) => { const t = TEMPLATES.find((x) => x.id === id); return h('button', { type: 'button', class: 'rf-pill on', title: `Remove ${t.name}`, 'aria-label': `Remove ${t.name}`, style: { display: 'inline-flex', alignItems: 'center', gap: '4px' }, onclick: () => toggle(id) }, t.name, icon('X', 14)); }) : [muted('Nothing selected yet. Pick templates on the left or start from a preset.')]));
    const r = buildGitignore(chosen, customIn.value);
    outEl.textContent = r.text || '# Pick templates or add custom lines\n';
    const n = r.text.split('\n').filter((l) => l && !l.startsWith('#')).length;
    infoEl.textContent = `${n} pattern${n === 1 ? '' : 's'}${r.removed ? `, ${r.removed} duplicate${r.removed === 1 ? '' : 's'} removed` : ''}`;
  }
  searchIn.addEventListener('input', debounce(() => {
    renderList();
  }, 80));
  searchIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const first = listEl.querySelector('.rf-pill'); if (first) { e.preventDefault(); first.click(); searchIn.select(); } } });
  customIn.addEventListener('input', debounce(render, 150));
  const getText = () => buildGitignore(chosen, customIn.value).text;

  root.append(h('div', { class: 'dv-split' },
    card(h('h3', {}, 'Templates'), field('Search', searchIn, 'Press Enter to add the first match'),
      h('div', { class: 'rf-row' }, h('span', { class: 'dv-muted' }, 'Presets:'), PRESETS.map(([l, ids]) => h('button', { type: 'button', class: 'rf-pill', onclick: () => { chosen.splice(0, chosen.length, ...ids); renderList(); render(); } }, l))),
      listEl,
      field('Custom lines', customIn, 'Added at the end. Lines starting with ! re-include a file.')),
    card(h('div', { class: 'dv-head' }, h('h3', {}, '.gitignore'),
      copyButton(getText, { class: 'btn btn-secondary btn-sm' }),
      button('Download', () => { const t = getText(); if (t) download(new Blob([t], { type: 'application/octet-stream' }), '.gitignore'); }, { variant: 'ghost', iconName: 'Download', class: 'btn btn-ghost btn-sm' }),
      button('Clear', () => { chosen.length = 0; customIn.value = ''; renderList(); render(); }, { variant: 'ghost', class: 'btn btn-ghost btn-sm' })),
      chosenEl, infoEl, outEl,
      msg('info', 'Files Git already tracks stay tracked. To stop tracking one, run: git rm --cached <file>'))));
  renderList(); render();
}
