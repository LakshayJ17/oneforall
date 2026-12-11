import { h, button, field, select } from '../../ui.js';
import { card, heading } from '../calc/_calc-ui.js';
import { randomInt } from '../calc/_calc-random.js';
import './_decision.css';

const colors = ['#8ed8c3', '#ffac98', '#ffd579', '#a9c8ff', '#c8b2ec', '#f6b7db', '#a6d2da', '#f6c18c', '#a4d99f', '#bcc3ee', '#daaeb0', '#bcd79a'];
const presets = { three: ['Yes', 'No', 'Maybe'], two: ['Yes', 'No'] };

export async function mount(root) {
  const mode = select([['three', 'Yes / No / Maybe'], ['two', 'Yes / No'], ['custom', 'Custom choices']], 'three', configure);
  const custom = h('textarea', { class: 'textarea prose', rows: 4, maxlength: 1200, oninput: configure, placeholder: 'One choice per line' });
  const customField = field('Choices', custom, 'Enter 2–12 distinct choices, one per line.');
  const disk = h('div', { class: 'choice-disk' });
  const labels = h('div', { class: 'choice-labels' });
  const wheel = h('div', { class: 'choice-wheel', 'aria-hidden': 'true' }, disk, labels, h('div', { class: 'choice-hub' }), h('div', { class: 'choice-pointer' }));
  const legend = h('ol', { class: 'choice-legend' });
  const result = h('output', { class: 'choice-result', role: 'status' });
  const history = h('ol', { class: 'choice-history', 'aria-label': 'Latest spins, newest first' });
  const spinButton = button('Spin wheel', spin, { iconName: 'RotateCw' });
  let options = [], angle = 0, animation = 0;
  function draw(rotation) {
    disk.style.transform = 'rotate(' + rotation + 'deg)';
    for (let i = 0; i < options.length; i++) {
      const radians = (rotation / 360 + (i + 0.5) / options.length) * Math.PI * 2;
      labels.children[i].style.left = (50 + 32 * Math.sin(radians)) + '%';
      labels.children[i].style.top = (50 - 32 * Math.cos(radians)) + '%';
    }
  }
  function configure() {
    const isCustom = mode.value === 'custom';
    customField.hidden = !isCustom;
    const list = isCustom ? custom.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean) : presets[mode.value];
    const valid = list.length >= 2 && list.length <= 12 && new Set(list.map((s) => s.toLowerCase())).size === list.length;
    options = valid ? list : [];
    spinButton.disabled = !valid;
    result.textContent = valid ? '' : 'Enter 2–12 different choices to spin.';
    history.replaceChildren();
    labels.replaceChildren();
    legend.replaceChildren();
    const numbered = list.length > 5 || list.some((s) => s.length > 8);
    for (const [i, name] of options.entries()) {
      labels.append(h('span', {}, numbered ? i + 1 : name));
      legend.append(h('li', {}, h('i', { style: { background: colors[i] } }), numbered ? (i + 1) + '. ' : '', name));
    }
    disk.style.background = valid ? 'conic-gradient(' + options.map((_, i) => colors[i] + ' ' + (100*i/options.length) + '% ' + (100*(i+1)/options.length) + '%').join(',') + ')' : 'var(--bg-sunk)';
    angle = 0; draw(angle);
  }
  function spin() {
    if (spinButton.disabled) return;
    const winner = randomInt(0, options.length - 1);
    const sector = 360 / options.length;
    // Land inside the chosen slice, away from either border of the fixed top pointer.
    const landing = 360 - (winner + randomInt(25, 75) / 100) * sector;
    const end = angle + 4 * 360 + (landing - angle + 360) % 360;
    const from = angle;
    spinButton.disabled = mode.disabled = custom.disabled = true;
    result.textContent = 'Spinning…';
    function finish() {
      angle = landing; draw(angle);
      result.textContent = options[winner];
      history.prepend(h('li', {}, options[winner]));
      if (history.children.length > 8) history.lastElementChild.remove();
      spinButton.disabled = mode.disabled = custom.disabled = false;
      animation = 0;
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
    const start = performance.now();
    function frame(now) {
      const progress = Math.min(1, (now - start) / 2400);
      draw(from + (end - from) * (1 - (1 - progress) ** 3));
      if (progress < 1) animation = requestAnimationFrame(frame); else finish();
    }
    animation = requestAnimationFrame(frame);
  }
  root.append(h('div', { class: 'calc choice-layout' },
    h('div', { class: 'card choice-stage' }, wheel, spinButton, result),
    card(field('Wheel options', mode), customField, legend, heading('Recent spins'), history)));
  configure();
  return () => cancelAnimationFrame(animation);
}
