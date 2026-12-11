import { h, num, fmt, field, card, grid, heading, live, outBox, empty } from './_calc-ui.js';
import { copyButton } from '../utils/_utils-common.js';

const fractions = { '¼': '1/4', '½': '1/2', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
const glyph = '[' + Object.keys(fractions).join('') + ']';
const amount = '(?:' + '(?:\\d+\\s*)?' + glyph + '|\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d*\\.\\d+|\\d+)';
const prefix = new RegExp('^(' + amount + ')(?:\\s*(?:[-–—]|to)\\s*(' + amount + '))?\\s+([^\\d\\s/–—-].*)$', 'i');

function readAmount(value) {
  const normalized = value.replace(/[¼½¾⅓⅔⅛⅜⅝⅞]/g, (fraction) => ' ' + fractions[fraction]).trim();
  return normalized.split(/\s+/).reduce((sum, part) => {
    const [n, d = 1] = part.split('/');
    return sum + Number(n) / Number(d);
  }, 0);
}

function displayAmount(value) {
  const whole = Math.floor(value);
  for (const d of [1, 2, 3, 4, 6, 8, 12, 16]) {
    const n = Math.round((value - whole) * d);
    if (Math.abs(whole + n / d - value) < 1e-9 && (whole || n || value === 0)) {
      if (n === d) return String(whole + 1);
      if (!n) return String(whole);
      return (whole ? whole + ' ' : '') + n + '/' + d;
    }
  }
  return Number(value.toPrecision(5)).toString();
}

function scaleLine(original, factor) {
  const match = prefix.exec(original);
  if (!match) return null;
  const values = match.slice(1, 3).filter(Boolean).map((v) => readAmount(v) * factor);
  if (values.some((v) => !Number.isFinite(v))) return null;
  return values.map(displayAmount).join('–') + ' ' + match[3];
}

export async function mount(root) {
  const original = num('Original servings', 4, { min: 0 });
  const target = num('Servings needed', 6, { min: 0 });
  const ingredients = h('textarea', { class: 'textarea prose', rows: 7, value: '1 ½ cups rice\n2 cups stock\n1–2 tsp lemon juice\nSalt to taste' });
  const inputs = card(h('div', { class: 'calc-fields two' }, original.el, target.el),
    field('Ingredients', ingredients, 'Enter one ingredient per line, with a space after the amount.'));
  const output = outBox();
  function calculate() {
    const factor = target.value / original.value;
    if (!(original.value > 0 && target.value > 0 && Number.isFinite(factor))) {
      output.set(empty('Enter two serving counts above zero.'));
      return;
    }
    const lines = ingredients.value.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!lines.length) { output.set(empty('Enter ingredients to scale.')); return; }
    const unchanged = [];
    const scaled = lines.map((line, index) => {
      const result = scaleLine(line, factor);
      if (result === null) unchanged.push(index + 1);
      return result ?? line;
    });
    output.set(heading('Ingredients for ' + fmt(target.value, 4) + ' servings'),
      h('ul', { class: 'recipe-ingredients' }, scaled.map((line) => h('li', {}, line))),
      unchanged.length ? empty('Kept as written (check quantities on ' + (unchanged.length === 1 ? 'line ' : 'lines ') + unchanged.join(', ') + ').') : null,
      copyButton(() => scaled.join('\n'), { label: 'Copy ingredients' }));
  }
  root.append(h('div', { class: 'calc' }, grid(inputs, output.el)));
  live(inputs, calculate);
}
