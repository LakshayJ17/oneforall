import { h, input } from '../../ui.js';
import { head, kvRow, copyText, debounce } from './_dev-common.js';
import { parseColor, formats, toHex, nearestNamed, contrast, over, palettes, luminance } from './_dev-color.js';

function chip(c, onPick) {
  const hex = toHex({ ...c, a: 1 }).toUpperCase();
  return h('button', { type: 'button', class: 'dv-chip', title: `${hex} — click to use, double-click to copy`, onclick: () => onPick(hex), ondblclick: () => copyText(hex) },
    h('span', { style: { background: hex } }), h('span', {}, hex));
}

export async function mount(root) {
  const st = { color: '#4F46E5', fg: '#FFFFFF', bg: '#4F46E5' };
  const colIn = input({ value: st.color, style: { fontFamily: 'var(--mono)', fontSize: '16px' }, 'aria-label': 'Color' });
  const picker = h('input', { type: 'color', class: 'input color', value: '#4f46e5', 'aria-label': 'Pick a color', style: { width: '64px', height: '44px' } });
  const swatch = h('div', { class: 'dv-swatch-big' });
  const err = h('div', { class: 'dv-err' });
  const list = h('div', { class: 'dv-list' });
  const named = h('div', { class: 'dv-muted' });
  const pal = h('div', { class: 'stack' });

  function setColor(v, fromPicker = false) {
    st.color = v;
    if (!fromPicker) colIn.value = v;
    render();
  }

  function render() {
    let c;
    try { c = parseColor(colIn.value); err.textContent = ''; } catch (e) { err.textContent = `✗ ${e.message}`; return; }
    const hex = toHex({ ...c, a: 1 });
    picker.value = hex;
    const f = formats(c);
    swatch.style.background = f.RGB;
    const textOn = luminance(c) > 0.18 ? '#000' : '#fff';
    swatch.style.color = textOn;
    swatch.textContent = f.HEX;
    list.replaceChildren(...Object.entries(f).map(([k, v]) => kvRow(k, v)));
    const nn = nearestNamed(c);
    named.textContent = nn.exact ? `CSS name: ${nn.name}` : `Closest CSS named color: ${nn.name} (#${parseHexName(nn.name)})`;
    const P = palettes(c);
    pal.replaceChildren(...Object.entries(P).map(([name, cs]) => h('div', { class: 'stack', style: { gap: '6px' } },
      h('div', { class: 'field-label' }, name), h('div', { class: 'dv-palette' }, cs.map((x) => chip(x, (hx) => setColor(hx)))))));
  }
  const parseHexName = (n) => toHex(parseColor(n)).slice(1).toUpperCase();
  colIn.addEventListener('input', debounce(render, 120));
  picker.addEventListener('input', () => setColor(picker.value.toUpperCase(), false));

  // Contrast checker
  const fgIn = input({ value: st.fg, style: { fontFamily: 'var(--mono)' }, 'aria-label': 'Text color' });
  const bgIn = input({ value: st.bg, style: { fontFamily: 'var(--mono)' }, 'aria-label': 'Background color' });
  const fgPick = h('input', { type: 'color', class: 'input color', value: '#ffffff', 'aria-label': 'Pick text color' });
  const bgPick = h('input', { type: 'color', class: 'input color', value: '#4f46e5', 'aria-label': 'Pick background color' });
  const demo = h('div', { class: 'dv-contrast-demo' }, h('div', { class: 'big' }, 'Large text sample (24px)'), h('div', {}, 'Normal body text sample at 15px. The quick brown fox jumps over the lazy dog.'));
  const cOut = h('div', { class: 'stack' });
  function renderContrast() {
    let fg; let bg;
    try { fg = parseColor(fgIn.value); bg = parseColor(bgIn.value); } catch (e) { cOut.replaceChildren(h('div', { class: 'dv-err' }, `✗ ${e.message}`)); return; }
    const bgO = { ...bg, a: 1 };
    const fgO = over(fg, bgO);
    fgPick.value = toHex({ ...fg, a: 1 }); bgPick.value = toHex(bgO);
    demo.style.color = formats(fg).RGB; demo.style.background = formats(bgO).RGB;
    const r = contrast(fgO, bgO);
    const badge = (label, ok) => h('span', { class: `dv-badge ${ok ? 'ok' : 'bad'}` }, `${ok ? '✓' : '✗'} ${label}`);
    cOut.replaceChildren(
      h('div', { class: 'dv-now' }, `${(Math.floor(r * 100) / 100).toFixed(2)} : 1`),
      h('div', { class: 'dv-opts' },
        badge('AA normal text (4.5)', r >= 4.5), badge('AA large text (3)', r >= 3),
        badge('AAA normal text (7)', r >= 7), badge('AAA large text (4.5)', r >= 4.5), badge('UI components (3)', r >= 3)));
  }
  for (const el of [fgIn, bgIn]) el.addEventListener('input', debounce(renderContrast, 120));
  fgPick.addEventListener('input', () => { fgIn.value = fgPick.value.toUpperCase(); renderContrast(); });
  bgPick.addEventListener('input', () => { bgIn.value = bgPick.value.toUpperCase(); renderContrast(); });

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'dv-split' },
      h('div', { class: 'dv-card' },
        head('Color'),
        h('div', { class: 'dv-opts', style: { alignItems: 'center' } }, picker, h('div', { style: { flex: '1', minWidth: '200px' } }, colIn)),
        err, swatch, named),
      h('div', { class: 'dv-card' }, head('Formats'), list)),
    h('div', { class: 'dv-card' }, head('Palettes'), h('div', { class: 'dv-muted' }, 'Click a swatch to use it; double-click to copy its HEX.'), pal),
    h('div', { class: 'dv-card' },
      head('WCAG contrast checker'),
      h('div', { class: 'grid2' },
        h('div', { class: 'dv-opts', style: { alignItems: 'center' } }, fgPick, h('div', { style: { flex: 1 } }, h('div', { class: 'field-label' }, 'Text'), fgIn)),
        h('div', { class: 'dv-opts', style: { alignItems: 'center' } }, bgPick, h('div', { style: { flex: 1 } }, h('div', { class: 'field-label' }, 'Background'), bgIn))),
      demo, cOut)));
  render();
  renderContrast();
}
