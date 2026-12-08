// Small helpers shared by the Utilities tools.
import { h, button } from '../../ui.js';
import './_utils.css';

/** Copy text to the clipboard (with a fallback for non-secure contexts). */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = h('textarea', { style: { position: 'fixed', opacity: '0', top: '0', left: '0' } });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

/** A "Copy" button that copies getText() and briefly shows "Copied!". */
export function copyButton(getText, { label = 'Copy', variant = 'secondary', ...rest } = {}) {
  const b = button(label, async () => {
    const text = typeof getText === 'function' ? getText() : getText;
    if (!text) return;
    const ok = await copyText(text);
    const span = b.lastChild;
    span.textContent = ok ? 'Copied!' : 'Copy failed';
    setTimeout(() => { span.textContent = label; }, 1400);
  }, { variant, iconName: 'Copy', ...rest });
  // Wrap the label in a span so we can swap its text without touching the icon.
  const txt = b.lastChild;
  const span = h('span', {}, txt.textContent);
  txt.replaceWith(span);
  return b;
}

export function textarea(attrs = {}) {
  return h('textarea', { class: 'textarea', spellcheck: 'false', ...attrs });
}

export function debounce(fn, ms = 150) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export function stat(label, value) {
  return h('div', { class: 'stat' }, h('div', { class: 'stat-val' }, value), h('div', { class: 'stat-label' }, label));
}

/** Read a picked/dropped text file into a textarea. */
export function loadTextFile(accept, onText, label = 'Open file') {
  const inp = h('input', { type: 'file', accept, hidden: true, onchange: async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) onText(await f.text(), f);
  } });
  const b = button(label, () => inp.click(), { variant: 'ghost', iconName: 'FolderOpen' });
  return h('span', {}, b, inp);
}

/** Toolbar row */
export function toolbar(...children) {
  return h('div', { class: 'ut-toolbar' }, ...children);
}
