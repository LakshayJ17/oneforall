import { health } from './_calc-finance.js';
import { h, num, fmt, card, row, rows, outBox, grid, note, heading, pick } from './_calc-ui.js';
import { segmented } from '../../ui.js';

const LB = 0.45359237, IN = 2.54;

export async function mount(root) {
  let units = 'metric', sex = 'male';
  try { if (['US', 'LR', 'MM'].includes(new Intl.Locale(navigator.language).maximize().region)) units = 'imperial'; } catch { /* keep metric */ }
  const out = outBox(), more = outBox();
  const age = num('Age (years)', 30, { onInput: calc, min: 2, max: 120, step: 1 });
  const cm = num('Height (cm)', 175, { onInput: calc, min: 0 }), kg = num('Weight (kg)', 70, { onInput: calc, min: 0 });
  const ft = num('Height (ft)', 5, { onInput: calc, min: 0, step: 1 }), inch = num('and inches', 9, { onInput: calc, min: 0 }), lb = num('Weight (lb)', 154, { onInput: calc, min: 0 });
  const activity = pick('Activity level', [[1.2, 'Little or no exercise'], [1.375, 'Light: 1 to 3 days a week'], [1.55, 'Moderate: 3 to 5 days a week'], [1.725, 'Hard: 6 to 7 days a week'], [1.9, 'Very hard or physical job']], 1.375, calc);
  const neck = num('Neck', '', { onInput: calc, min: 0 }), waist = num('Waist', '', { onInput: calc, min: 0 }), hip = num('Hips', '', { onInput: calc, min: 0 });
  const metricBox = h('div', { class: 'calc-fields two' }, cm.el, kg.el), impBox = h('div', { class: 'calc-fields three' }, ft.el, inch.el, lb.el);
  const bodyLabel = h('span', { class: 'field-hint' });
  const w = (kgv) => (units === 'metric' ? `${fmt(kgv, 1)} kg` : `${fmt(kgv / LB, 1)} lb`);
  function show() { metricBox.hidden = units !== 'metric'; impBox.hidden = units === 'metric'; hip.el.hidden = sex === 'male'; bodyLabel.textContent = `Optional, for a body-fat estimate. Measure in ${units === 'metric' ? 'centimetres' : 'inches'}.`; }
  function calc() {
    const heightCm = units === 'metric' ? cm.value : ((ft.value || 0) * 12 + (inch.value || 0)) * IN;
    const weightKg = units === 'metric' ? kg.value : lb.value * LB;
    const k = units === 'metric' ? 1 : IN;
    if (!(heightCm > 0) || !(weightKg > 0)) { out.set(h('p', { class: 'calc-sub' }, 'Enter your height and weight.')); more.set(); return; }
    if (heightCm < 50 || heightCm > 272 || weightKg < 2 || weightKg > 650) { out.set(note('Check the height and weight: these values are outside the human range.', true)); more.set(); return; }
    const r = health({ sex, age: age.value, heightCm, weightKg, activity: +activity.value, neckCm: neck.value * k, waistCm: waist.value * k, hipCm: hip.value * k });
    const pos = Math.max(0, Math.min(100, ((r.bmi - 15) / 25) * 100));
    out.set(h('div', { class: 'calc-sub' }, 'Body mass index (BMI)'), h('div', { class: 'calc-hero' }, `${fmt(r.bmi, 1)}`, h('span', { class: 'calc-sub' }, `  ${r.category}`)),
      h('div', { class: 'calc-bar', role: 'img', 'aria-label': `BMI ${fmt(r.bmi, 1)} on a scale from 15 to 40` }, h('span', { class: 'k2', style: { width: `${pos}%` } })),
      h('div', { class: 'calc-legend' }, h('span', {}, 'Under 18.5 underweight'), h('span', {}, '18.5 to 24.9 healthy'), h('span', {}, '25 to 29.9 overweight'), h('span', {}, '30+ obesity')),
      rows(row('Healthy weight for your height', `${w(r.healthyRange[0])} to ${w(r.healthyRange[1])}`),
        r.bmi < 18.5 ? row('To reach a healthy BMI', `gain ${w(r.healthyRange[0] - weightKg)}`) : r.bmi >= 25 ? row('To reach a healthy BMI', `lose ${w(weightKg - r.healthyRange[1])}`) : null,
        row('BMI prime', fmt(r.bmiPrime, 2)), row('Ponderal index', `${fmt(r.ponderal, 1)} kg/m³`)),
      age.value < 20 ? note('For children and teenagers BMI is judged with age-and-sex growth charts, so the adult categories above do not apply.', true) : null);
    const cal = r.tdee;
    more.set(heading('Energy and body composition'),
      Number.isFinite(r.bmr) ? rows(row('Basal metabolic rate (BMR)', `${fmt(r.bmr, 0)} kcal/day`), row('Calories to maintain weight', `${fmt(cal, 0)} kcal/day`),
        row('Slow loss (about 0.25 kg / 0.5 lb a week)', `${fmt(cal - 250, 0)} kcal/day`), row('Loss (about 0.5 kg / 1 lb a week)', `${fmt(Math.max(cal - 500, 1200), 0)} kcal/day`), row('Gain (about 0.25 kg / 0.5 lb a week)', `${fmt(cal + 250, 0)} kcal/day`)) : h('p', { class: 'calc-sub' }, 'Enter your age to see calorie needs.'),
      rows(row('Ideal weight (Devine)', w(r.ideal.devine)), row('Ideal weight (Robinson)', w(r.ideal.robinson)), row('Ideal weight (Miller)', w(r.ideal.miller)), row('Ideal weight (Hamwi)', w(r.ideal.hamwi)),
        Number.isFinite(r.bodyFatNavy) ? row('Body fat (US Navy method)', `${fmt(r.bodyFatNavy, 1)}%`) : null, Number.isFinite(r.bodyFatBmi) ? row('Body fat (estimated from BMI)', `${fmt(r.bodyFatBmi, 1)}%`) : null),
      h('div', { class: 'calc-formula' }, `BMI = kg ÷ m². BMR (Mifflin-St Jeor) = 10 × kg + 6.25 × cm − 5 × age ${sex === 'male' ? '+ 5' : '− 161'}`));
  }
  root.append(h('div', { class: 'calc' }, grid(card(
    h('div', { class: 'calc-actions' }, segmented([['metric', 'Metric'], ['imperial', 'US / Imperial']], units, (v) => { units = v; show(); calc(); }), segmented([['male', 'Male'], ['female', 'Female']], sex, (v) => { sex = v; show(); calc(); })),
    age.el, metricBox, impBox, activity.el, heading('Body measurements'), bodyLabel, h('div', { class: 'calc-fields three' }, neck.el, waist.el, hip.el)), out.el), more.el,
  note('These figures are general estimates from standard formulas. They do not account for muscle, build, pregnancy or medical conditions and are not medical advice.')));
  show(); calc();
}
