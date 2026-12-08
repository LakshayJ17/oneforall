// Shared crypto + UI helpers for the Security & Privacy tools.
// All cryptography is WebCrypto or audited libraries (@noble/*); nothing here invents a primitive.
import { h, icon, button } from '../../ui.js';
import './_security.css';

export * from './_security-core.js';
import { randomBytes } from './_security-core.js';
import { generatePassword } from './_security-core.js';

let zx;
/** zxcvbn (lazy). Returns the full result object. */
export async function strength(password, userInputs = []) {
  if (!zx) {
    zx = (async () => {
      const [{ ZxcvbnFactory }, common, en] = await Promise.all([import('@zxcvbn-ts/core'), import('@zxcvbn-ts/language-common'), import('@zxcvbn-ts/language-en')]);
      return new ZxcvbnFactory({ dictionary: { ...common.dictionary, ...en.dictionary }, graphs: common.adjacencyGraphs, translations: en.translations });
    })();
  }
  return (await zx).check(password.slice(0, 256), userInputs);
}

export const SCORE_LABEL = ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'];

/**
 * Password input with show/hide, optional generator and optional strength meter.
 * Returns { el, input, get value() }.
 */
export function passwordField({ placeholder = 'Password', meter = false, generate = false, onInput, autocomplete = 'off', label = 'Password' } = {}) {
  const input = h('input', { class: 'input', type: 'password', placeholder, autocomplete, spellcheck: 'false', autocapitalize: 'off', 'aria-label': label });
  const eye = h('button', { type: 'button', class: 'btn btn-ghost sec-eye', title: 'Show or hide', 'aria-label': 'Show or hide password', onclick: () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    eye.replaceChildren(icon(show ? 'EyeOff' : 'Eye', 18));
  } }, icon('Eye', 18));
  const bar = h('div', { class: 'sec-meter-bar' });
  const txt = h('span', { class: 'sec-meter-text' });
  const meterEl = meter ? h('div', { class: 'sec-meter', hidden: true }, h('div', { class: 'sec-meter-track' }, bar), txt) : null;
  let seq = 0;
  const update = async () => {
    if (onInput) onInput(input.value);
    if (!meter) return;
    const my = ++seq;
    if (!input.value) { meterEl.hidden = true; return; }
    const r = await strength(input.value);
    if (my !== seq) return;
    meterEl.hidden = false;
    meterEl.dataset.score = r.score;
    bar.style.width = `${(r.score + 1) * 20}%`;
    txt.textContent = `${SCORE_LABEL[r.score]} · cracked offline in about ${r.crackTimes.offlineSlowHashingXPerSecond.display}`;
  };
  input.addEventListener('input', update);
  const gen = generate ? button('Generate', () => { input.value = generatePassword(); input.type = 'text'; eye.replaceChildren(icon('EyeOff', 18)); update(); }, { variant: 'secondary', iconName: 'Dices' }) : null;
  const el = h('div', { class: 'sec-pw' }, h('div', { class: 'sec-pw-row' }, [input, eye, gen].filter(Boolean)), meterEl);
  return { el, input, get value() { return input.value; }, set value(v) { input.value = v; update(); } };
}

/** key → value list. rows: [[label, value|Node]] (falsy values skipped). */
export function kv(rows) {
  return h('dl', { class: 'ut-kv' }, rows.filter((r) => r && r[1] != null && r[1] !== '').map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
}

/** Read-only output box with a monospace value. */
export function outBox(text, { rows } = {}) {
  return h('textarea', { class: 'textarea sec-out', readOnly: true, rows: rows || Math.min(14, Math.max(2, String(text).split('\n').length + 1)), spellcheck: 'false', value: text });
}

export const panel = (title, ...children) => h('section', { class: 'panel stack' }, title ? h('h3', { class: 'sec-h' }, title) : null, children);
