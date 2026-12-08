import { GPA_SCALES, gpa, cumulative, weighted, finalNeeded, cgpaToPercent } from './_calc-finance.js';
import { h, icon, num, fmt, card, row, rows, outBox, grid, note, heading, pick, button } from './_calc-ui.js';
import { segmented } from '../../ui.js';

const del = (fn) => h('button', { type: 'button', class: 'icon-btn', title: 'Remove', 'aria-label': 'Remove row', onclick: fn }, icon('X', 16));

function gpaView() {
  const out = outBox();
  let scale = 'us4';
  const courses = [{ name: '', grade: 'A', credits: 3 }, { name: '', grade: 'B+', credits: 3 }, { name: '', grade: 'A-', credits: 4 }, { name: '', grade: 'B', credits: 3 }];
  const list = h('div', { class: 'calc-list-rows' });
  const prevG = num('Current cumulative GPA (optional)', '', { onInput: calc, min: 0 }), prevC = num('Credits completed so far', '', { onInput: calc, min: 0 });
  function render() {
    const sc = GPA_SCALES[scale];
    list.replaceChildren(h('div', { class: 'calc-list-row field-label' }, h('span', {}, 'Course (optional)'), h('span', {}, sc.grades ? 'Grade' : 'Points'), h('span', {}, 'Credits'), h('span', {})),
      ...courses.map((c, i) => h('div', { class: 'calc-list-row' },
        h('input', { class: 'input', type: 'text', value: c.name, placeholder: `Course ${i + 1}`, 'aria-label': `Course ${i + 1} name`, oninput: (e) => { c.name = e.target.value; } }),
        sc.grades ? h('select', { class: 'input', 'aria-label': `Course ${i + 1} grade`, onchange: (e) => { c.grade = e.target.value; calc(); } }, sc.grades.map(([g, p]) => h('option', { value: g, selected: g === c.grade }, `${g} (${p})`)))
          : h('input', { class: 'input', type: 'number', step: 'any', min: 0, value: c.points ?? '', 'aria-label': `Course ${i + 1} grade points`, oninput: (e) => { c.points = e.target.valueAsNumber; calc(); } }),
        h('input', { class: 'input', type: 'number', step: 'any', min: 0, value: c.credits, 'aria-label': `Course ${i + 1} credits`, oninput: (e) => { c.credits = e.target.valueAsNumber; calc(); } }),
        del(() => { courses.splice(i, 1); render(); calc(); }))));
  }
  function calc() {
    const sc = GPA_SCALES[scale];
    const pts = (c) => (sc.grades ? (sc.grades.find(([g]) => g === c.grade) || [0, NaN])[1] : c.points);
    const r = gpa(courses.map((c) => ({ points: pts(c), credits: c.credits })));
    if (!r.credits) { out.set(h('p', { class: 'calc-sub' }, 'Add at least one course with credits.')); return; }
    const cum = prevG.value >= 0 && prevC.value > 0 ? cumulative(prevG.value, prevC.value, r.gpa, r.credits) : NaN;
    out.set(h('div', { class: 'calc-sub' }, 'GPA for these courses'), h('div', { class: 'calc-hero' }, fmt(r.gpa, 2), sc.max ? h('span', { class: 'calc-sub' }, `  out of ${sc.max}`) : null),
      rows(row('Credits', fmt(r.credits, 2)), row('Courses counted', r.courses), row('Grade points earned', fmt(r.gpa * r.credits, 2)),
        Number.isFinite(cum) ? row('New cumulative GPA', fmt(cum, 2), { big: true }) : null, Number.isFinite(cum) ? row('Total credits', fmt(prevC.value + r.credits, 2)) : null),
      h('div', { class: 'calc-formula' }, 'GPA = Σ(grade points × credits) ÷ Σ credits'));
  }
  const el = grid(card(pick('Grading scale', Object.entries(GPA_SCALES).map(([k, v]) => [k, v.name]), scale, (v) => { scale = v; for (const c of courses) if (GPA_SCALES[v].grades && !GPA_SCALES[v].grades.some(([g]) => g === c.grade)) c.grade = GPA_SCALES[v].grades[0][0]; render(); calc(); }).el,
    list, h('div', { class: 'calc-actions' }, button('Add course', () => { courses.push({ name: '', grade: GPA_SCALES[scale].grades?.[0][0], credits: 3 }); render(); calc(); }, { variant: 'secondary', iconName: 'Plus' })),
    h('div', { class: 'calc-fields two' }, prevG.el, prevC.el)), out.el, false);
  render(); calc();
  return el;
}

function weightedView() {
  const out = outBox();
  const items = [{ name: 'Homework', score: 92, weight: 20 }, { name: 'Midterm', score: 81, weight: 30 }, { name: 'Project', score: 88, weight: 20 }];
  const list = h('div', { class: 'calc-list-rows' });
  const target = num('Grade I want overall (%)', 85, { onInput: calc });
  function render() {
    list.replaceChildren(h('div', { class: 'calc-list-row field-label' }, h('span', {}, 'Item'), h('span', {}, 'Score (%)'), h('span', {}, 'Weight (%)'), h('span', {})),
      ...items.map((c, i) => h('div', { class: 'calc-list-row' },
        h('input', { class: 'input', type: 'text', value: c.name, placeholder: `Item ${i + 1}`, 'aria-label': `Item ${i + 1} name`, oninput: (e) => { c.name = e.target.value; } }),
        h('input', { class: 'input', type: 'number', step: 'any', value: c.score, 'aria-label': `Item ${i + 1} score`, oninput: (e) => { c.score = e.target.valueAsNumber; calc(); } }),
        h('input', { class: 'input', type: 'number', step: 'any', min: 0, value: c.weight, 'aria-label': `Item ${i + 1} weight`, oninput: (e) => { c.weight = e.target.valueAsNumber; calc(); } }),
        del(() => { items.splice(i, 1); render(); calc(); }))));
  }
  function calc() {
    const r = weighted(items);
    if (!r.weight) { out.set(h('p', { class: 'calc-sub' }, 'Add scores and their weights.')); return; }
    const left = 100 - r.weight;
    const need = left > 0.0001 && Number.isFinite(target.value) ? finalNeeded(r.average, target.value, left) : NaN;
    out.set(h('div', { class: 'calc-sub' }, `Grade so far (${fmt(r.weight, 2)}% of the course graded)`), h('div', { class: 'calc-hero' }, `${fmt(r.average, 2)}%`),
      r.weight > 100.0001 ? note('The weights add up to more than 100%.', true) : null,
      rows(left > 0.0001 ? row('Weight still to come', `${fmt(left, 2)}%`) : null,
        Number.isFinite(need) ? row(`Needed on the rest for ${fmt(target.value, 2)}%`, `${fmt(need, 2)}%`, { big: true }) : null,
        left > 0.0001 ? row('If you score 100% on the rest', `${fmt((r.average * r.weight + 100 * left) / 100, 2)}%`) : null,
        left > 0.0001 ? row('If you score 0% on the rest', `${fmt((r.average * r.weight) / 100, 2)}%`) : null),
      Number.isFinite(need) && need > 100 ? note(`You would need more than 100% on the remaining work, so ${fmt(target.value, 2)}% is out of reach without extra credit.`, true) : null,
      Number.isFinite(need) && need <= 0 ? note('You have already secured this grade, whatever you score on the rest.') : null,
      h('div', { class: 'calc-formula' }, 'needed = (target − current × graded weight) ÷ remaining weight'));
  }
  const el = grid(card(list, h('div', { class: 'calc-actions' }, button('Add item', () => { items.push({ name: '', score: NaN, weight: 10 }); render(); calc(); }, { variant: 'secondary', iconName: 'Plus' })), target.el), out.el);
  render(); calc();
  return el;
}

function convertView() {
  const out = outBox();
  const c = num('CGPA', 8.2, { onInput: calc, min: 0 }), mult = num('Multiplier', 9.5, { onInput: calc, hint: 'CBSE uses 9.5. Many universities use 10, or their own formula: check your marksheet.' });
  const got = num('Marks obtained', 437, { onInput: calc, min: 0 }), tot = num('Total marks', 500, { onInput: calc, min: 0 });
  function calc() {
    out.set(Number.isFinite(c.value) && Number.isFinite(mult.value) ? rows(row('CGPA as a percentage', `${fmt(cgpaToPercent(c.value, mult.value), 2)}%`, { big: true }), row('Formula', `${c.value} × ${mult.value}`)) : null,
      got.value >= 0 && tot.value > 0 ? rows(row('Marks as a percentage', `${fmt((got.value / tot.value) * 100, 2)}%`, { big: true }), row('Equivalent CGPA at this multiplier', Number.isFinite(mult.value) && mult.value ? fmt((got.value / tot.value) * 100 / mult.value, 2) : '—')) : null);
  }
  const el = grid(card(heading('CGPA to percentage'), h('div', { class: 'calc-fields two' }, c.el, mult.el), heading('Marks to percentage'), h('div', { class: 'calc-fields two' }, got.el, tot.el)), out.el);
  calc();
  return el;
}

export async function mount(root) {
  const body = h('div', {});
  const show = (k) => body.replaceChildren({ gpa: gpaView, weighted: weightedView, convert: convertView }[k]());
  root.append(h('div', { class: 'calc' }, segmented([['gpa', 'GPA / CGPA'], ['weighted', 'Weighted grade & final exam'], ['convert', 'Percentage']], 'gpa', show), body));
  show('gpa');
}
