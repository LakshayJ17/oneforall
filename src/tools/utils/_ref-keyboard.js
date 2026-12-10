// US ANSI keyboard layout (KeyboardEvent.code values) and key-event helpers. Pure data, no DOM.
// Positions are in key units: x, y from the top left of each block; w, h default to 1.

const row = (y, keys, x0 = 0) => {
  let x = x0;
  return keys.map((k) => {
    if (typeof k === 'number') { x += k; return null; } // gap
    const [code, label, w = 1, shift] = k;
    const key = { code, label, shift, x, y, w, h: 1 };
    x += w;
    return key;
  }).filter(Boolean);
};
const letters = (s) => [...s].map((c) => [`Key${c}`, c]);
const F = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => [`F${a + i}`, `F${a + i}`]);

export const MAIN = [
  ...row(0, [['Escape', 'Esc'], 1, ...F(1, 4), 0.5, ...F(5, 8), 0.5, ...F(9, 12)]),
  ...row(1.25, [['Backquote', '`', 1, '~'], ['Digit1', '1', 1, '!'], ['Digit2', '2', 1, '@'], ['Digit3', '3', 1, '#'], ['Digit4', '4', 1, '$'], ['Digit5', '5', 1, '%'],
    ['Digit6', '6', 1, '^'], ['Digit7', '7', 1, '&'], ['Digit8', '8', 1, '*'], ['Digit9', '9', 1, '('], ['Digit0', '0', 1, ')'], ['Minus', '-', 1, '_'], ['Equal', '=', 1, '+'], ['Backspace', 'Backspace', 2]]),
  ...row(2.25, [['Tab', 'Tab', 1.5], ...letters('QWERTYUIOP'), ['BracketLeft', '[', 1, '{'], ['BracketRight', ']', 1, '}'], ['Backslash', '\\', 1.5, '|']]),
  ...row(3.25, [['CapsLock', 'Caps Lock', 1.75], ...letters('ASDFGHJKL'), ['Semicolon', ';', 1, ':'], ['Quote', "'", 1, '"'], ['Enter', 'Enter', 2.25]]),
  ...row(4.25, [['ShiftLeft', 'Shift', 2.25], ...letters('ZXCVBNM'), ['Comma', ',', 1, '<'], ['Period', '.', 1, '>'], ['Slash', '/', 1, '?'], ['ShiftRight', 'Shift', 2.75]]),
  ...row(5.25, [['ControlLeft', 'Ctrl', 1.25], ['MetaLeft', 'Meta', 1.25], ['AltLeft', 'Alt', 1.25], ['Space', 'Space', 6.25], ['AltRight', 'Alt', 1.25], ['MetaRight', 'Meta', 1.25], ['ContextMenu', 'Menu', 1.25], ['ControlRight', 'Ctrl', 1.25]]),
];
export const NAV = [
  ...row(0, [['PrintScreen', 'PrtSc'], ['ScrollLock', 'ScrLk'], ['Pause', 'Pause']]),
  ...row(1.25, [['Insert', 'Ins'], ['Home', 'Home'], ['PageUp', 'PgUp']]),
  ...row(2.25, [['Delete', 'Del'], ['End', 'End'], ['PageDown', 'PgDn']]),
  ...row(4.25, [1, ['ArrowUp', '↑']]),
  ...row(5.25, [['ArrowLeft', '←'], ['ArrowDown', '↓'], ['ArrowRight', '→']]),
];
export const NUMPAD = [
  ...row(1.25, [['NumLock', 'Num'], ['NumpadDivide', '/'], ['NumpadMultiply', '*'], ['NumpadSubtract', '-']]),
  ...row(2.25, [['Numpad7', '7'], ['Numpad8', '8'], ['Numpad9', '9']]),
  ...row(3.25, [['Numpad4', '4'], ['Numpad5', '5'], ['Numpad6', '6']]),
  ...row(4.25, [['Numpad1', '1'], ['Numpad2', '2'], ['Numpad3', '3']]),
  ...row(5.25, [['Numpad0', '0', 2], ['NumpadDecimal', '.']]),
  { code: 'NumpadAdd', label: '+', x: 3, y: 2.25, w: 1, h: 2 },
  { code: 'NumpadEnter', label: 'Enter', x: 3, y: 4.25, w: 1, h: 2 },
];
export const BLOCKS = { main: { keys: MAIN, w: 15, h: 6.25 }, nav: { keys: NAV, w: 3, h: 6.25 }, numpad: { keys: NUMPAD, w: 4, h: 6.25 } };
export const ALL_CODES = new Set([...MAIN, ...NAV, ...NUMPAD].map((k) => k.code));

/** Keys whose default action scrolls, moves focus or opens browser UI; the test suppresses these while it is active. */
export const SUPPRESS = new Set(['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', 'Backspace',
  'Quote', 'Slash', 'F1', 'F3', 'F5', 'F6', 'F7', 'F10', 'AltLeft', 'AltRight', 'ContextMenu', 'Enter', 'NumpadEnter']);
export const shouldSuppress = (e) => SUPPRESS.has(e.code) && !e.ctrlKey && !e.metaKey;

export const LOCATIONS = ['Standard (0)', 'Left (1)', 'Right (2)', 'Numpad (3)'];
/** Modifiers held during an event, as a readable list. */
export function modifiers(e) {
  const m = [];
  if (e.shiftKey) m.push('Shift');
  if (e.ctrlKey) m.push('Ctrl');
  if (e.altKey) m.push('Alt');
  if (e.metaKey) m.push('Meta');
  for (const s of ['CapsLock', 'NumLock', 'AltGraph']) { try { if (e.getModifierState && e.getModifierState(s)) m.push(s === 'AltGraph' ? 'AltGr' : `${s} on`); } catch { /* old browsers */ } }
  return m;
}
/** Visible text for e.key (space and empty keys get a name). */
export const keyText = (k) => (k === ' ' ? '" " (Space)' : k === '' ? '(empty)' : k);
