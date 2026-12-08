import { evaluate, formatResult } from './_calc-expr.js';
import { h, card, outBox, grid, note, heading, copyIcon, prefs } from './_calc-ui.js';
import { segmented } from '../../ui.js';

export async function mount(root) {
  const st = { angle: prefs.get('sci-angle', 'deg'), ans: 0, mem: 0, history: prefs.get('sci-history', []).slice(0, 50), justEvaluated: false };
  const expr = h('input', { class: 'input calc-mono', type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', inputmode: 'text', 'aria-label': 'Expression', placeholder: 'Type or tap, e.g. 2(3+4)^2 or sin(30)' });
  const result = h('div', { class: 'sci-result', 'aria-live': 'polite' }, '0');
  const hint = h('div', { class: 'calc-sub', style: { textAlign: 'right', minHeight: '20px' } });
  const histBox = outBox('calc-col');
  const memFlag = h('span', { class: 'calc-sub' });

  const opts = () => ({ angle: st.angle, ans: st.ans });
  function preview() {
    st.justEvaluated = false;
    const s = expr.value.trim();
    if (!s) { result.textContent = '0'; hint.textContent = ''; return; }
    try { result.textContent = formatResult(evaluate(s, opts())); hint.textContent = ''; } catch (e) { hint.textContent = ''; result.textContent = '...'; result.title = e.message; }
  }
  function equals() {
    const s = expr.value.trim();
    if (!s) return;
    try {
      const v = evaluate(s, opts());
      const shown = formatResult(v);
      st.ans = v; result.textContent = shown; hint.textContent = `${s} =`;
      st.history.unshift({ e: s, r: shown }); st.history = st.history.slice(0, 50); prefs.set('sci-history', st.history);
      expr.value = Number.isFinite(v) ? shown : ''; st.justEvaluated = true;
      renderHistory();
    } catch (e) { hint.textContent = e.message; result.textContent = 'Error'; }
  }
  function insert(t) {
    // After "=", typing a number starts fresh; typing an operator continues from the answer.
    if (st.justEvaluated && /^[0-9.(a-zπ√]/i.test(t)) expr.value = '';
    st.justEvaluated = false;
    const a = expr.selectionStart ?? expr.value.length, b = expr.selectionEnd ?? expr.value.length;
    expr.value = expr.value.slice(0, a) + t + expr.value.slice(b);
    const pos = a + t.length; expr.setSelectionRange(pos, pos);
    preview();
  }
  const actions = {
    '=': equals, AC: () => { expr.value = ''; hint.textContent = ''; preview(); },
    '⌫': () => { const a = expr.selectionStart ?? expr.value.length, b = expr.selectionEnd ?? a; if (a !== b) expr.value = expr.value.slice(0, a) + expr.value.slice(b); else if (a > 0) { expr.value = expr.value.slice(0, a - 1) + expr.value.slice(a); expr.setSelectionRange(a - 1, a - 1); } preview(); },
    '±': () => { expr.value = expr.value.trim() ? `-(${expr.value})` : '-'; preview(); },
    MC: () => { st.mem = 0; mem(); }, MR: () => insert(formatResult(st.mem)), 'M+': () => memOp(1), 'M−': () => memOp(-1),
  };
  const mem = () => { memFlag.textContent = st.mem ? `M = ${formatResult(st.mem)}` : ''; };
  function memOp(sign) { try { const v = expr.value.trim() ? evaluate(expr.value, opts()) : st.ans; if (Number.isFinite(v)) st.mem += sign * v; mem(); } catch { hint.textContent = 'Nothing valid to store'; } }

  // [label, text to insert | action, style, aria-label]
  const KEYS = [
    ['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['π', 'π'], ['e', 'e'], ['AC', 'AC', 'ghost', 'Clear all'],
    ['sin⁻¹', 'asin('], ['cos⁻¹', 'acos('], ['tan⁻¹', 'atan('], ['(', '('], [')', ')'], ['⌫', '⌫', 'ghost', 'Backspace'],
    ['x²', '^2'], ['xʸ', '^'], ['√', 'sqrt('], ['7', '7', 'num'], ['8', '8', 'num'], ['9', '9', 'num'],
    ['ln', 'ln('], ['log', 'log('], ['1/x', '^-1'], ['4', '4', 'num'], ['5', '5', 'num'], ['6', '6', 'num'],
    ['n!', '!'], ['%', '%'], ['|x|', 'abs('], ['1', '1', 'num'], ['2', '2', 'num'], ['3', '3', 'num'],
    ['EXP', 'e', '', 'Times ten to the power'], ['Ans', 'ans'], ['±', '±', '', 'Change sign'], ['0', '0', 'num'], ['.', '.', 'num'], ['=', '=', 'primary', 'Equals'],
    ['MC', 'MC', 'ghost', 'Memory clear'], ['MR', 'MR', 'ghost', 'Memory recall'], ['M+', 'M+', 'ghost', 'Memory add'], ['M−', 'M−', 'ghost', 'Memory subtract'],
    ['÷', '÷', '', 'Divide'], ['×', '×', '', 'Multiply'], ['−', '−', '', 'Minus'], ['+', '+', '', 'Plus'], ['nCr', 'ncr('], ['mod', ' mod '], [',', ','], ['∛', 'cbrt('],
  ];
  const keypad = h('div', { class: 'sci-keys' }, KEYS.map(([label, ins, style, aria]) => h('button', {
    type: 'button', class: `btn btn-${style === 'primary' ? 'primary' : style === 'ghost' ? 'ghost' : 'secondary'}`, 'aria-label': aria || label, 'data-key': label,
    onclick: () => { if (actions[ins]) actions[ins](); else if (label === 'EXP') insert('e'); else insert(ins); expr.focus({ preventScroll: true }); },
  }, label)));

  function renderHistory() {
    histBox.set(h('div', { class: 'panel-head' }, heading('History'), st.history.length ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { st.history = []; prefs.set('sci-history', []); renderHistory(); } }, 'Clear') : null),
      st.history.length ? h('div', { class: 'sci-history' }, st.history.map((x) => h('button', { type: 'button', title: 'Use this expression', onclick: () => { expr.value = x.e; preview(); expr.focus(); } }, h('span', {}, `${x.e} =`), h('strong', {}, x.r))))
        : h('p', { class: 'calc-sub' }, 'Your calculations appear here. Click one to use it again.'));
  }
  expr.addEventListener('input', preview);
  expr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); equals(); } else if (e.key === 'Escape') { e.preventDefault(); actions.AC(); } });

  root.append(h('div', { class: 'calc' }, grid(
    card(h('div', { class: 'calc-actions', style: { justifyContent: 'space-between' } }, segmented([['deg', 'Degrees'], ['rad', 'Radians'], ['grad', 'Gradians']], st.angle, (v) => { st.angle = v; prefs.set('sci-angle', v); preview(); }), memFlag),
      h('div', { class: 'sci-display' }, hint, expr, h('div', { class: 'calc-actions', style: { justifyContent: 'flex-end' } }, result, copyIcon(() => result.textContent, 'Copy result'))), keypad),
    h('div', { class: 'card calc-col' }, histBox.el,
      note('Type with your keyboard or tap the keys. Enter calculates, Esc clears. You can write 2π, 3(4+5), sin 30, 5!, 10 mod 3, ncr(5,2), root(27,3), log(8,2) and Ans for the last answer. In "200 + 10%" the percent is taken of the first number (220).')), true)));
  histBox.el.className = 'calc-col';
  renderHistory(); mem();
  setTimeout(() => { if (matchMedia('(pointer: fine)').matches) expr.focus({ preventScroll: true }); }, 0);
}
