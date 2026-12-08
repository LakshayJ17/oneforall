// Color Contrast Checker: WCAG 2.x ratio, AA/AAA verdicts, APCA (draft), nearest passing colours, colour-vision simulation, palette matrix.
import { h, field, input, button, icon, checkbox } from '../../ui.js';
import { card, tabs, debounce, saved, save, badge, copyText, kids } from './_web-common.js';
import { parseHex, toHex, ratio, wcag, apca, suggest, simulate, CVD_TYPES } from './_web-contrast.mjs';
import { parseColor } from '../dev/_dev-color.js';

const KEY = 'ofa-web-contrast';
/** Accept #hex, rgb(), hsl(), named colours. Returns {r,g,b} or null. */
export function readColor(s) {
  const hx = parseHex(s);
  if (hx) return hx;
  try { const c = parseColor(s); return { r: Math.round(c.r), g: Math.round(c.g), b: Math.round(c.b) }; } catch { return null; }
}
const fmtRatio = (r) => `${(Math.floor(r * 100) / 100).toFixed(2)}:1`;

export async function mount(root) {
  const st = saved(KEY, { fg: '#1f2937', bg: '#ffffff', matrix: '#ffffff\n#f3f4f6\n#1f2937\n#2563eb\n#dc2626\n#16a34a', apca: false });
  const out = h('div', { class: 'wb-stack' });
  const sample = h('div', { class: 'wb-sample' });
  const fixEl = h('div', { class: 'wb-stack' });
  const cvdEl = h('div', { class: 'wb-grid' });
  const ctl = {};

  function colorField(k, label) {
    const text = input({ value: st[k], 'aria-label': `${label} value`, spellcheck: 'false', style: { fontFamily: 'var(--mono)' }, oninput: (e) => { st[k] = e.target.value; const c = readColor(st[k]); if (c) pick.value = toHex(c); update(); } });
    const pick = h('input', { type: 'color', class: 'input color', value: toHex(readColor(st[k]) || { r: 0, g: 0, b: 0 }), 'aria-label': `Pick ${label.toLowerCase()}`, oninput: (e) => { st[k] = e.target.value; text.value = e.target.value; update(); } });
    const drop = window.EyeDropper ? h('button', { type: 'button', class: 'icon-btn', title: 'Pick a colour from the screen', 'aria-label': `Pick ${label.toLowerCase()} from the screen`, onclick: async () => { try { const r = await new window.EyeDropper().open(); st[k] = r.sRGBHex; text.value = r.sRGBHex; pick.value = r.sRGBHex; update(); } catch { /* cancelled */ } } }, icon('Pipette', 16)) : null;
    ctl[k] = { text, pick };
    return field(label, h('div', { class: 'wb-row' }, pick, text, drop));
  }
  const setColor = (k, hex) => { st[k] = hex; ctl[k].text.value = hex; ctl[k].pick.value = hex; update(); };

  const verdict = (ok, label, need) => h('div', { class: `wb-msg ${ok ? 'ok' : 'err'}`, 'data-check': label, 'data-pass': String(ok) }, icon(ok ? 'CircleCheck' : 'CircleX', 16), h('span', {}, h('strong', {}, label), ` — ${ok ? 'pass' : 'fail'} (needs ${need}:1)`));

  const update = debounce(() => {
    save(KEY, st);
    const fg = readColor(st.fg); const bg = readColor(st.bg);
    if (!fg || !bg) { out.replaceChildren(h('div', { class: 'wb-msg err' }, icon('CircleX', 16), h('span', {}, `${!fg ? 'Text' : 'Background'} colour is not valid. Use #rrggbb, rgb(), hsl() or a colour name.`))); sample.hidden = true; fixEl.replaceChildren(); cvdEl.replaceChildren(); return; }
    sample.hidden = false;
    const r = ratio(fg, bg); const w = wcag(r);
    const lc = apca(fg, bg);
    out.replaceChildren(...kids(
      h('div', { class: 'wb-row' }, h('div', { class: 'wb-big', 'data-ratio': r.toFixed(4) }, fmtRatio(r)), badge(w.aaaNormal ? 'ok' : w.aaNormal ? 'ok' : w.aaLarge ? 'warn' : 'bad', w.aaaNormal ? 'AAA' : w.aaNormal ? 'AA' : w.aaLarge ? 'AA large text only' : 'Fails')),
      h('div', { class: 'wb-msgs' },
        verdict(w.aaNormal, 'AA · normal text', 4.5), verdict(w.aaLarge, 'AA · large text (18pt+, or 14pt+ bold)', 3), verdict(w.ui, 'AA · icons, borders and form controls', 3),
        verdict(w.aaaNormal, 'AAA · normal text', 7), verdict(w.aaaLarge, 'AAA · large text', 4.5)),
      st.apca ? h('div', { class: 'note', 'data-apca': lc.toFixed(1) }, h('strong', {}, `APCA Lc ${lc.toFixed(1)}`), ` — draft method being developed for WCAG 3; not a legal standard. Rough guide: |Lc| 90 preferred for body text, 75 minimum for body text, 60 for large text, 45 for headlines, 30 for placeholders. ${Math.abs(lc) >= 75 ? 'OK for body text.' : Math.abs(lc) >= 60 ? 'OK for large text only.' : Math.abs(lc) >= 45 ? 'Headlines only.' : 'Too low for text.'}`) : null));
    const fx = toHex(fg); const bx = toHex(bg);
    sample.style.background = bx; sample.style.color = fx;
    sample.replaceChildren(h('div', { class: 'lg' }, 'Large heading text'), h('div', {}, 'Normal body text. The quick brown fox jumps over the lazy dog.'), h('div', { style: { fontSize: '12px' } }, 'Small print: terms and conditions apply.'), h('div', { class: 'ui' }, h('span', {}, 'Button'), icon('Search', 20), icon('Heart', 20), icon('Settings', 20)));
    // nearest passing colours
    const rows = [];
    for (const [target, name] of [[4.5, 'AA'], [7, 'AAA']]) {
      if (r >= target) continue;
      const nf = suggest(fg, bg, target); const nb = suggest(bg, fg, target);
      const opt = (c, k, what) => (c ? h('button', { type: 'button', class: 'btn btn-secondary btn-sm', 'data-suggest': `${name}-${k}`, onclick: () => setColor(k, toHex(c)), title: 'Use this colour' }, h('span', { class: 'wb-swatch', style: { background: toHex(c), width: '18px', height: '18px' } }), `${what} ${toHex(c)} (${fmtRatio(ratio(k === 'fg' ? c : fg, k === 'bg' ? c : bg))})`) : h('span', { class: 'dv-muted' }, `No ${what.toLowerCase()} of this hue reaches ${target}:1`));
      rows.push(h('div', { class: 'wb-row' }, h('strong', {}, `To pass ${name}:`), opt(nf, 'fg', 'Text'), opt(nb, 'bg', 'Background')));
    }
    fixEl.replaceChildren(...(rows.length ? rows : [h('p', { class: 'dv-muted' }, 'Nothing to fix: this pair passes AAA for all text sizes.')]));
    cvdEl.replaceChildren(...CVD_TYPES.map(([type, label]) => {
      const f2 = simulate(fg, type); const b2 = simulate(bg, type); const r2 = ratio(f2, b2);
      return h('div', { class: 'wb-sample', style: { background: toHex(b2), color: toHex(f2) }, 'data-cvd': type }, h('strong', {}, label), h('span', {}, `Sample text · ${fmtRatio(r2)}`));
    }));
  }, 60);

  // ---------- matrix
  const mTa = h('textarea', { class: 'textarea', rows: 7, style: { minHeight: '150px' }, 'aria-label': 'Palette colours, one per line', spellcheck: 'false' }); mTa.value = st.matrix;
  const mOut = h('div', { class: 'wb-scroll' });
  let mMin = 4.5;
  const matrix = () => {
    st.matrix = mTa.value; save(KEY, st);
    const cols = mTa.value.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean).map((s) => ({ s, c: readColor(s) }));
    const bad = cols.filter((c) => !c.c); const ok = cols.filter((c) => c.c).slice(0, 16);
    if (ok.length < 2) { mOut.replaceChildren(h('p', { class: 'dv-muted' }, 'Enter at least two colours.')); return; }
    const cell = (a, b) => { const r = ratio(a.c, b.c); const pass = r >= mMin; return h('td', { style: pass ? { background: toHex(b.c), color: toHex(a.c) } : { opacity: '0.45' }, title: `${a.s} on ${b.s}`, 'data-r': r.toFixed(2) }, a === b ? '—' : (Math.floor(r * 10) / 10).toFixed(1)); };
    mOut.replaceChildren(h('table', { class: 'wb-matrix' },
      h('thead', {}, h('tr', {}, h('th', {}, 'text ↓ / background →'), ok.map((b) => h('th', {}, h('span', { class: 'wb-swatch', style: { display: 'inline-block', background: toHex(b.c), verticalAlign: 'middle' } }), h('div', {}, toHex(b.c)))))),
      h('tbody', {}, ok.map((a) => h('tr', {}, h('th', {}, h('span', { class: 'wb-swatch', style: { display: 'inline-block', background: toHex(a.c), verticalAlign: 'middle' } }), ` ${toHex(a.c)}`), ok.map((b) => cell(a, b)))))),
      bad.length ? h('p', { class: 'dv-err' }, `Not recognised: ${bad.map((b) => b.s).join(', ')}`) : null,
      h('p', { class: 'dv-muted' }, `Coloured cells pass ${mMin}:1 and show the real combination; faded cells fail. Up to 16 colours.`));
  };
  mTa.addEventListener('input', debounce(matrix, 150));

  root.append(tabs([
    ['pair', 'Check a pair', () => h('div', { class: 'wb-two' },
      h('div', { class: 'wb-stack' },
        card('Colours', h('div', { class: 'wb-grid' }, colorField('fg', 'Text colour'), colorField('bg', 'Background colour')),
          h('div', { class: 'wb-row' }, button('Swap', () => { const a = st.fg; setColor('fg', st.bg); setColor('bg', a); }, { variant: 'secondary', iconName: 'ArrowLeftRight' }),
            button('Copy result', () => { const f = readColor(st.fg); const b = readColor(st.bg); if (f && b) copyText(`${toHex(f)} on ${toHex(b)} — contrast ${fmtRatio(ratio(f, b))}`); }, { variant: 'ghost', iconName: 'Copy' }),
            checkbox('Show APCA (draft)', st.apca, (v) => { st.apca = v; update(); }))),
        sample, card('Closest colours that pass', fixEl)),
      h('div', { class: 'wb-stack' }, card('WCAG 2.2 contrast', out), card('Colour-vision simulation', cvdEl, h('p', { class: 'dv-muted' }, 'Approximate simulation of how the pair looks with each type of colour blindness, with the contrast ratio that results.'))))],
    ['matrix', 'Palette matrix', () => h('div', { class: 'wb-stack' },
      card('Palette', field('Colours (one per line)', mTa), h('div', { class: 'wb-row' }, h('span', { class: 'field-label' }, 'Highlight pairs that reach'), ...[[3, '3:1'], [4.5, '4.5:1 (AA)'], [7, '7:1 (AAA)']].map(([v, l]) => button(l, () => { mMin = v; matrix(); }, { variant: 'secondary', class: 'btn btn-secondary btn-sm' })))),
      card('Every combination', mOut))],
  ], 'pair', (id) => { if (id === 'matrix') matrix(); }));
  update();
}
