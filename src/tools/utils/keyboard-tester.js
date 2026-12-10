import { h, button, icon } from '../../ui.js';
import { stat } from './_utils-common.js';
import { BLOCKS, ALL_CODES, shouldSuppress, LOCATIONS, modifiers, keyText } from './_ref-keyboard.js';
import '../dev/_dev.css';
import './_ref-utils.css';

export async function mount(root) {
  const keyEls = new Map();
  const tested = new Set();
  const held = new Set();
  const others = new Set();
  let maxHeld = 0;
  let events = 0;

  const board = h('div', { class: 'rk-board', 'aria-hidden': 'true' }, Object.entries(BLOCKS).map(([name, b]) => h('div', { class: `rk-block ${name}`, style: { '--bw': b.w, '--bh': b.h } },
    b.keys.map((k) => {
      const el = h('div', { class: 'rk-key', 'data-code': k.code, title: k.code, style: { '--x': k.x, '--y': k.y, '--w': k.w, '--h': k.h } }, k.shift ? h('small', {}, k.shift) : null, k.label);
      keyEls.set(k.code, el);
      return el;
    }))));
  const hint = h('div', { class: 'rk-hint' });
  const area = h('div', { class: 'rk-area', tabindex: 0, role: 'application', 'aria-label': 'Keyboard test area. Press keys to test them.', 'aria-describedby': 'rk-live' }, hint, board);
  const live = h('div', { id: 'rk-live', class: 'sr-only', 'aria-live': 'polite', style: { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' } });

  const countVal = h('span');
  const heldVal = h('span');
  const maxVal = h('span');
  const evVal = h('span');
  const heldList = h('div', { class: 'rk-held' });
  const lastEl = h('dl', { class: 'rk-kv' });
  const othersEl = h('div', { class: 'rk-held' });
  const startBtn = button('Start test', null, { iconName: 'Play' });
  const resetBtn = button('Reset', () => { reset(); area.focus(); }, { variant: 'secondary', iconName: 'RotateCcw' });

  const visibleTotal = () => [...keyEls.values()].filter((el) => el.offsetParent !== null).length || ALL_CODES.size;
  function renderStats() {
    const vis = [...tested].filter((c) => keyEls.get(c)?.offsetParent !== null).length;
    countVal.textContent = `${vis} / ${visibleTotal()}`;
    heldVal.textContent = String(held.size);
    maxVal.textContent = String(maxHeld);
    evVal.textContent = String(events);
    heldList.replaceChildren(...(held.size ? [...held].map((c) => h('span', { class: 'rk-chip' }, c)) : [h('span', { class: 'dv-muted' }, 'None')]));
    othersEl.replaceChildren(...(others.size ? [...others].map((c) => h('span', { class: 'rk-chip' }, c)) : [h('span', { class: 'dv-muted' }, 'None yet. Media, Fn-layer and international keys appear here.')]));
  }
  function setActive() {
    const on = document.activeElement === area;
    area.classList.toggle('active', on);
    hint.replaceChildren(icon(on ? 'Keyboard' : 'MousePointerClick', 16), on ? 'Testing: press any key. Click outside or press Stop to release the keyboard.' : 'Click here or press Start test, then press keys. Keys are only captured while this box is focused.');
    startBtn.lastChild.textContent = on ? 'Stop test' : 'Start test';
  }
  startBtn.addEventListener('click', () => { if (document.activeElement === area) area.blur(); else area.focus(); });
  // Clicking Stop moves focus to the button, which would blur the area anyway; keep the button from stealing focus first.
  startBtn.addEventListener('mousedown', (e) => { if (document.activeElement === area) { e.preventDefault(); } });

  function showEvent(e) {
    lastEl.replaceChildren(...[
      ['Event', e.type], ['key', keyText(e.key)], ['code', e.code || '(empty)'], ['keyCode', `${e.keyCode} (deprecated)`], ['which', String(e.which)],
      ['location', LOCATIONS[e.location] || String(e.location)], ['Modifiers', modifiers(e).join(', ') || 'None'], ['repeat', String(e.repeat)],
    ].flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
  }

  const active = () => document.activeElement === area;
  function onDown(e) {
    if (!active()) return;
    if (shouldSuppress(e)) e.preventDefault();
    events++;
    const code = e.code || `key:${e.key}`;
    held.add(code);
    maxHeld = Math.max(maxHeld, held.size);
    mark(code);
    showEvent(e);
    if (!e.repeat) live.textContent = `${e.code || e.key} pressed`;
    renderStats();
  }
  function onUp(e) {
    const code = e.code || `key:${e.key}`;
    if (!held.has(code) && !active()) return;
    if (active() && shouldSuppress(e)) e.preventDefault();
    if (active()) { events++; showEvent(e); mark(code); } // PrintScreen on Windows only sends keyup
    held.delete(code);
    // On macOS, holding Meta swallows other keys' keyup events: clear them when Meta is released.
    if (/^Meta/.test(code)) held.clear();
    keyEls.get(code)?.classList.remove('down');
    if (!held.size) keyEls.forEach((el) => el.classList.remove('down'));
    renderStats();
  }
  function mark(code) {
    const el = keyEls.get(code);
    if (el) { el.classList.add('done'); if (held.has(code)) el.classList.add('down'); } else others.add(code);
    tested.add(code);
  }
  function releaseAll() { held.clear(); keyEls.forEach((el) => el.classList.remove('down')); renderStats(); }
  function reset() {
    tested.clear(); others.clear(); held.clear(); maxHeld = 0; events = 0;
    keyEls.forEach((el) => el.classList.remove('done', 'down'));
    lastEl.replaceChildren(h('dt', {}, 'Event'), h('dd', {}, 'Press a key'));
    renderStats();
  }
  const onFocus = () => setActive();
  const onBlur = () => { setActive(); releaseAll(); };
  const onWinBlur = () => releaseAll();
  const onResize = () => renderStats();
  window.addEventListener('keydown', onDown, true);
  window.addEventListener('keyup', onUp, true);
  window.addEventListener('blur', onWinBlur);
  window.addEventListener('resize', onResize);
  area.addEventListener('focus', onFocus);
  area.addEventListener('blur', onBlur);

  root.append(h('div', { class: 'rk-stack' },
    h('div', { class: 'ut-toolbar' }, startBtn, resetBtn, h('span', { class: 'ut-spacer' }),
      h('span', { class: 'dv-muted', style: { fontSize: '13px', color: 'var(--text-2)' } }, h('span', { class: 'rk-chip', style: { background: 'var(--brand)', color: '#fff', borderColor: 'var(--brand)' } }, 'held'), ' ', h('span', { class: 'rk-chip', style: { background: 'var(--ok-soft)', color: 'var(--ok)' } }, 'tested'))),
    area, live,
    h('div', { class: 'rk-stats' }, stat('Keys tested', countVal), stat('Held now', heldVal), stat('Most held at once', maxVal), stat('Key events', evVal)),
    h('div', { class: 'ut-split' },
      h('div', { class: 'dv-card' }, h('h3', {}, 'Last key event'), lastEl),
      h('div', { class: 'dv-card' }, h('h3', {}, 'Rollover test'),
        h('div', { style: { fontSize: '14px', color: 'var(--text-2)' } }, 'Hold down as many keys as you can. "Most held at once" shows how many your keyboard reported together. Many keyboards stop at 6 keys (6KRO) or block some combinations (ghosting).'),
        h('div', { class: 'field-label' }, 'Held now'), heldList,
        h('div', { class: 'field-label' }, 'Keys not on this layout'), othersEl))));
  reset(); setActive();
  return () => {
    window.removeEventListener('keydown', onDown, true);
    window.removeEventListener('keyup', onUp, true);
    window.removeEventListener('blur', onWinBlur);
    window.removeEventListener('resize', onResize);
  };
}
