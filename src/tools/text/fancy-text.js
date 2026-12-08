import { h, slider, input } from '../../ui.js';
import { textInput, card, copyButton, note, debounce } from './_text-common.js';
import { STYLES, applyStyle, coverage } from './_text-fancy.js';

export async function mount(root) {
  let intensity = 3; let filter = '';
  const grid = h('div', { class: 'tx' });
  const render = () => {
    const text = inp.value || 'Your text here';
    const groups = new Map();
    for (const st of STYLES) { if (filter && !st.name.toLowerCase().includes(filter)) continue; if (!groups.has(st.group)) groups.set(st.group, []); groups.get(st.group).push(st); }
    const sample = text.length > 2000 ? text.slice(0, 2000) : text;
    grid.replaceChildren(...[...groups].flatMap(([g, list]) => [h('div', { class: 'tx-group-title' }, g), h('div', { class: 'tx-grid' }, list.map((st) => {
      const styled = applyStyle(sample, st, { intensity });
      const cov = st.map ? coverage(sample, st) : null;
      const partial = cov && cov.total && cov.mapped < cov.total;
      return h('div', { class: 'tx-item', 'data-style': st.id },
        h('div', { class: 'tx-item-head' }, h('span', { class: 'tx-item-name' }, st.name + (partial ? ` · ${cov.mapped}/${cov.total} characters` : '')),
          copyButton(() => applyStyle(inp.value || 'Your text here', st, { intensity }), { label: 'Copy', variant: 'ghost' })),
        h('div', { class: 'tx-item-out', lang: 'und' }, styled));
    }))]));
    if (!groups.size) grid.replaceChildren(h('div', { class: 'dv-muted' }, 'No style matches that search.'));
  };
  const inp = textInput({ label: 'Your text', prose: true, short: true, value: 'Hello World 123', onChange: debounce(render, 60), stats: false, placeholder: 'Type something...' });
  root.append(h('div', { class: 'tx' },
    inp.el,
    card(h('div', { class: 'dv-opts' },
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Search styles'), input({ type: 'search', placeholder: 'bold, script, bubbles...', oninput: (e) => { filter = e.target.value.trim().toLowerCase(); render(); } })),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Glitch intensity'), slider(intensity, { min: 1, max: 10, onChange: (v) => { intensity = v; render(); } })))),
    note('These are look-alike Unicode symbols, not real fonts. They work in bios, posts and chats, but screen readers may skip them or read them letter by letter, and search will not find the words. Avoid them for anything important. Styles only exist for A-Z and 0-9; other letters stay as they are.'),
    grid));
  render();
}
