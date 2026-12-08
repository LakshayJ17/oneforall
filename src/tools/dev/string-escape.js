import { h, field, select, segmented, checkbox, button } from '../../ui.js';
import { codeInput, codeOutput, card, muted, errorBox } from './_dev2-common.js';
import { MODES, modeById } from './_dev2-escape.js';

const SAMPLE = `She said: "It's 100% done", path C:\\temp\\new\n\tTab & <b>bold</b> ✓ 日本語 😀`;

export async function mount(root) {
  const st = { mode: 'json', dir: 'escape', wrap: false, ascii: false, all: false };
  const err = errorBox();
  const hint = muted('');
  const out = codeOutput({ label: 'Result', getName: () => 'escaped.txt', rows: 'dv-ta-sm' });
  const inp = codeInput({ label: 'Text', sample: SAMPLE, rows: 'dv-ta-sm', onInput: run, placeholder: 'Type or paste text...' });
  const wrapBox = checkbox('Include the surrounding quotes', st.wrap, (v) => { st.wrap = v; run(); });
  const asciiBox = checkbox('Escape non-ASCII characters (é → \\u00e9)', st.ascii, (v) => { st.ascii = v; run(); });
  const allBox = checkbox('Escape every character', st.all, (v) => { st.all = v; run(); });

  function run() {
    const m = modeById[st.mode];
    hint.textContent = m.hint;
    wrapBox.hidden = !['json', 'js', 'sql', 'mysql', 'python', 'java', 'csharp', 'csv'].includes(st.mode);
    asciiBox.hidden = !['json', 'js', 'html', 'xml', 'python', 'java', 'csharp'].includes(st.mode);
    allBox.hidden = st.mode !== 'unicode' || st.dir !== 'escape';
    try {
      err.clear();
      out.set(st.dir === 'escape' ? m.escape(inp.get(), st) : m.unescape(inp.get(), st));
    } catch (e) { out.set(''); err.show(`Could not ${st.dir} this text: ${e.message}`); }
  }
  const swap = button('Use result as input', () => { const v = out.get(); st.dir = st.dir === 'escape' ? 'unescape' : 'escape'; dirSeg.replaceWith(dirSeg = mkSeg()); inp.set(v); }, { variant: 'ghost', iconName: 'ArrowLeftRight' });
  const mkSeg = () => segmented([['escape', 'Escape'], ['unescape', 'Unescape']], st.dir, (v) => { st.dir = v; run(); });
  let dirSeg = mkSeg();

  root.append(h('div', { class: 'd2-stack' },
    card(h('div', { class: 'd2-fields' }, field('Format', select(MODES.map((m) => [m.id, m.name]), st.mode, (v) => { st.mode = v; run(); })), field('Direction', dirSeg)),
      hint, h('div', { class: 'd2-row' }, wrapBox, asciiBox, allBox)),
    h('div', { class: 'dv-split' }, inp.el, h('div', { class: 'dv-col' }, out.el, err.el, h('div', {}, swap)))));
  inp.set(SAMPLE);
}
