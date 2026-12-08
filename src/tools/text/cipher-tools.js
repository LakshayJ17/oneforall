import { h, field, select, input, numberInput, segmented, icon } from '../../ui.js';
import { textInput, textOutput, split, card, kids } from './_text-common.js';
import { CIPHERS, caesarBruteForce, playfairSquare } from './_text-cipher.js';

export async function mount(root) {
  let id = 'rot13'; let decrypt = false;
  const params = {};
  const cur = () => CIPHERS.find((c) => c.id === id);
  const st = () => (params[id] ||= Object.fromEntries((cur().params || []).map((p) => [p.key, p.def])));
  const out = textOutput({ label: 'Result', filename: 'cipher.txt' });
  const extra = h('div', { class: 'dv-col' });
  const about = h('div', { class: 'dv-muted' });
  const paramBox = h('div', { class: 'dv-opts' });

  const run = () => {
    const c = cur(); const v = inp.value;
    about.textContent = c.about;
    extra.replaceChildren();
    if (!v) { out.set(''); out.setMessage(''); return; }
    try { out.set(c.run(v, st(), decrypt)); out.setMessage(''); } catch (e) { out.set(''); out.setMessage(e.message, 'err'); return; }
    if (id === 'caesar' && decrypt && v.length <= 200000) {
      const list = caesarBruteForce(v.slice(0, 5000)).slice(0, 25);
      extra.replaceChildren(h('div', { class: 'dv-head' }, h('h3', {}, 'All 25 shifts, most English-looking first')), h('div', { class: 'tx-brute' }, list.map((r) => h('button', { type: 'button', title: 'Use this shift', onclick: () => { st().shift = r.shift; renderParams(); run(); } }, h('span', {}, `Shift ${r.shift}`), h('span', {}, r.text.slice(0, 120))))));
    }
    if (id === 'playfair' || id === 'polybius') {
      const sq = playfairSquare(st().key || '');
      extra.replaceChildren(h('div', { class: 'dv-muted' }, 'Key square (I and J share a cell):'), h('pre', { class: 'dv-out', style: { minHeight: '0' } }, [0, 1, 2, 3, 4].map((r) => sq.slice(r * 5, r * 5 + 5).join(' ')).join('\n')));
    }
  };
  const inp = textInput({ label: 'Text', value: 'Meet me at the old bridge at noon.', onChange: run });
  function renderParams() {
    const c = cur(); const s = st();
    dirSeg.hidden = !!c.selfInverse;
    paramBox.replaceChildren(...kids((c.params || []).map((p) => {
      const set = (v) => { s[p.key] = v; run(); };
      if (p.type === 'number') return field(p.label, numberInput(s[p.key], { min: p.min, max: p.max, onChange: (v) => set(Number.isFinite(v) ? v : p.def) }));
      if (p.type === 'select') return field(p.label, select(p.options, s[p.key], set));
      return field(p.label, input({ value: s[p.key], spellcheck: 'false', oninput: (e) => set(e.target.value) }));
    })));
  }
  const dirSeg = segmented([['enc', 'Encode'], ['dec', 'Decode']], 'enc', (v) => { decrypt = v === 'dec'; run(); });
  const sel = select(CIPHERS.map((c) => [c.id, c.name]), id, (v) => { id = v; renderParams(); run(); });
  renderParams();
  root.append(h('div', { class: 'tx' },
    h('p', { class: 'note warn' }, icon('TriangleAlert', 16), ' These ciphers are for puzzles, games and learning. They are easy to break and do not protect anything. To really protect a message, use ', h('a', { href: `${import.meta.env.BASE_URL}text-encryption` }, 'Encrypt / Decrypt Text'), '.'),
    card(h('div', { class: 'dv-opts' }, field('Cipher', sel), h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Direction'), dirSeg)), paramBox, about),
    split(inp.el, out.el), extra));
  run();
}
