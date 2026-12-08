import { pct } from './_calc-finance.js';
import { h, num, fmt, card, heading, row, rows, outBox } from './_calc-ui.js';

const f = (x) => fmt(x, 6);

/** One self-contained mini calculator: fields + sentence result + formula. */
function block(title, labels, compute) {
  const out = outBox('calc-col');
  const update = () => {
    const vals = ins.map((i) => i.value);
    if (vals.some(Number.isNaN)) { out.set(h('p', { class: 'calc-sub' }, 'Fill in both numbers.')); return; }
    const r = compute(...vals);
    if (!r || (r.value !== undefined && !Number.isFinite(r.value))) { out.set(h('p', { class: 'calc-sub' }, r?.error || 'Not defined for these numbers (division by zero).')); return; }
    out.set(rows(row(r.label, r.text, { big: true, copy: r.copy }), ...(r.extra || []).map(([l, v]) => row(l, v))), h('div', { class: 'calc-formula' }, r.formula));
  };
  const ins = labels.map(([l, v]) => num(l, v, { onInput: update }));
  const el = card(heading(title), h('div', { class: 'calc-fields two' }, ins.map((i) => i.el)), out.el);
  update();
  return el;
}

export async function mount(root) {
  root.append(h('div', { class: 'calc' }, h('div', { class: 'calc-grid' },
    block('What is X% of Y?', [['Percent (X)', 15], ['Of (Y)', 80]], (p, y) => {
      const v = pct.of(p, y); return { value: v, label: `${f(p)}% of ${f(y)}`, text: f(v), copy: String(v), formula: `${p} ÷ 100 × ${y} = ${v}` };
    }),
    block('X is what percent of Y?', [['Value (X)', 30], ['Total (Y)', 120]], (x, y) => {
      const v = pct.isWhat(x, y); return { value: v, label: `${f(x)} is`, text: `${f(v)}% of ${f(y)}`, copy: String(v), formula: `${x} ÷ ${y} × 100 = ${v}%` };
    }),
    block('Percentage change', [['From', 50], ['To', 75]], (a, b) => {
      const v = pct.change(a, b); return { value: v, label: v >= 0 ? 'Increase' : 'Decrease', text: `${v > 0 ? '+' : ''}${f(v)}%`, copy: String(v), extra: [['Difference', f(b - a)]], formula: `(${b} − ${a}) ÷ |${a}| × 100 = ${v}%` };
    }),
    block('Increase or decrease by a percent', [['Number', 200], ['Percent (use − to decrease)', 15]], (x, p) => {
      const v = pct.increase(x, p); return { value: v, label: `${f(x)} ${p >= 0 ? '+' : '−'} ${f(Math.abs(p))}%`, text: f(v), copy: String(v), extra: [['Change', f(v - x)]], formula: `${x} × (1 ${p >= 0 ? '+' : '−'} ${Math.abs(p)} ÷ 100) = ${v}` };
    }),
    block('X is Y% of what?', [['Value (X)', 45], ['Percent (Y)', 15]], (x, p) => {
      const v = pct.wholeFromPart(x, p); return { value: v, label: `${f(x)} is ${f(p)}% of`, text: f(v), copy: String(v), formula: `${x} ÷ (${p} ÷ 100) = ${v}` };
    }),
    block('Original value before a change', [['Value after the change', 118], ['Percent change applied', 18]], (x, p) => {
      const v = pct.beforeChange(x, p); return { value: v, label: 'Original value', text: f(v), copy: String(v), extra: [['Amount of change', f(x - v)]], formula: `${x} ÷ (1 + ${p} ÷ 100) = ${v}` };
    }),
    block('Percentage difference between two numbers', [['First number', 40], ['Second number', 60]], (a, b) => {
      const v = pct.difference(a, b); return { value: v, label: 'Difference', text: `${f(v)}%`, copy: String(v), formula: `|${a} − ${b}| ÷ ((${a} + ${b}) ÷ 2) × 100 = ${v}%` };
    }),
    block('Fraction to percent', [['Numerator', 3], ['Denominator', 8]], (a, b) => {
      const v = pct.isWhat(a, b); return { value: v, label: `${f(a)} / ${f(b)}`, text: `${f(v)}%`, copy: String(v), extra: [['As a decimal', f(a / b, 8)]], formula: `${a} ÷ ${b} × 100 = ${v}%` };
    }))));
}
