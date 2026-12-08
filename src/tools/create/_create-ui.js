// Small shared UI helpers for the Create & Design tools.
import { h, icon, button, field, results, createStatus, errorMessage } from '../../ui.js';
import './_create.css';

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const uid = () => { const a = new Uint32Array(2); crypto.getRandomValues(a); return a[0].toString(36) + a[1].toString(36); };

/** localStorage-backed draft. */
export function draft(key, initial) {
  const k = `ofa-create-${key}`;
  let data = initial;
  try { const raw = localStorage.getItem(k); if (raw) data = { ...structuredClone(initial), ...JSON.parse(raw) }; } catch { /* ignore */ }
  const save = debounce(() => { try { localStorage.setItem(k, JSON.stringify(data)); } catch { /* quota / private mode */ } }, 400);
  return { get data() { return data; }, set data(v) { data = v; save(); }, save, clear() { try { localStorage.removeItem(k); } catch { /* ignore */ } } };
}

/** Text input bound to obj[key]. */
export function txt(obj, key, onChange, attrs = {}) {
  return h('input', { class: 'input', type: 'text', value: obj[key] ?? '', oninput: (e) => { obj[key] = e.target.value; onChange(); }, ...attrs });
}
export function num(obj, key, onChange, attrs = {}) {
  return h('input', { class: 'input', type: 'number', value: obj[key] ?? '', oninput: (e) => { const v = e.target.value === '' ? 0 : Number(e.target.value); obj[key] = Number.isFinite(v) ? v : 0; onChange(); }, ...attrs });
}
export function area(obj, key, onChange, attrs = {}) {
  return h('textarea', { class: 'textarea prose cr-area', rows: 3, oninput: (e) => { obj[key] = e.target.value; onChange(); }, ...attrs }, obj[key] ?? '');
}
export function pick(obj, key, options, onChange) {
  return h('select', { class: 'input', onchange: (e) => { obj[key] = e.target.value; onChange(); } },
    options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: String(v) === String(obj[key]) }, l); }));
}
export function color(obj, key, onChange) {
  return h('input', { type: 'color', class: 'input color', value: obj[key], oninput: (e) => { obj[key] = e.target.value; onChange(); } });
}
export function toggle(obj, key, label, onChange) {
  return h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!obj[key], onchange: (e) => { obj[key] = e.target.checked; onChange(); } }), h('span', {}, label));
}

/** Collapsible form section. */
export function section(title, body, { open = true, actions } = {}) {
  return h('details', { class: 'panel cr-sec', open },
    h('summary', { class: 'cr-sum' }, h('span', { class: 'cr-sum-t' }, title), actions || null, icon('ChevronDown', 18, 'cr-chev')),
    h('div', { class: 'cr-sec-body' }, body));
}
export const grid = (...kids) => h('div', { class: 'cr-grid' }, ...kids);
export const grid3 = (...kids) => h('div', { class: 'cr-grid cr-grid3' }, ...kids);
export { field };

/** Read an image file as a data URL, downscaled so documents stay small. */
export async function imageDataUrl(file, { max = 1400, type } = {}) {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file (PNG, JPG, WebP or SVG).');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('This image could not be read.')); img.src = url; });
    const w0 = img.naturalWidth || 600; const h0 = img.naturalHeight || 600;
    const k = Math.min(1, max / Math.max(w0, h0));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const out = type || (file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png');
    return c.toDataURL(out, 0.9);
  } finally { URL.revokeObjectURL(url); }
}

/** Image upload control bound to obj[key] (data URL). */
export function imageField(obj, key, onChange, { label = 'Choose image', max } = {}) {
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try { obj[key] = await imageDataUrl(f, { max }); err.hidden = true; render(); onChange(); } catch (ex) { err.textContent = errorMessage(ex); err.hidden = false; }
  } });
  const err = h('div', { class: 'dz-error', hidden: true });
  const wrap = h('div', { class: 'cr-img' });
  function render() {
    wrap.replaceChildren(...[
      obj[key] ? h('img', { class: 'cr-img-thumb', src: obj[key], alt: '' }) : null,
      button(obj[key] ? 'Replace' : label, () => input.click(), { variant: 'secondary', iconName: 'ImageUp' }),
      obj[key] ? button('Remove', () => { obj[key] = ''; render(); onChange(); }, { variant: 'ghost', iconName: 'X' }) : null,
      input, err].filter(Boolean));
  }
  render();
  return wrap;
}

/**
 * Export bar: buttons that build files and show them with results().
 * actions: [{ label, icon, primary, run: async (status) => items[] | {items, zipName, title} }]
 */
export function exportBar(actions, { note } = {}) {
  const status = createStatus();
  const out = h('div', { class: 'cr-out' });
  const btns = actions.map((a) => button(a.label, async () => {
    btns.forEach((b) => { b.disabled = true; });
    out.replaceChildren();
    status.clear();
    status.busy(`${a.busy || 'Preparing'}...`);
    try {
      const r = await a.run(status);
      const o = Array.isArray(r) ? { items: r } : r;
      status.clear();
      if (o && o.items && o.items.length) { out.replaceChildren(results(o.items, { zipName: o.zipName, title: o.title })); out.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
    } catch (e) { console.warn(e); status.error(errorMessage(e)); } finally { btns.forEach((b) => { b.disabled = false; }); }
  }, { variant: a.primary ? 'primary' : 'secondary', iconName: a.icon || 'Download' }));
  return h('div', { class: 'cr-export' }, h('div', { class: 'cr-export-btns' }, btns), note ? h('p', { class: 'field-hint' }, note) : null, status.el, out);
}

/** Two-column editor layout: form on the left, sticky preview + export on the right. */
export function editorLayout(form, side) {
  return h('div', { class: 'cr-layout' }, h('div', { class: 'cr-form' }, form), h('div', { class: 'cr-side' }, side));
}

export const pdfItem = (bytes, name, note) => ({ name, blob: new Blob([bytes], { type: 'application/pdf' }), note });
export const safeName = (s, fallback = 'document') => (String(s || '').trim().replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').slice(0, 80).trim() || fallback);

/** Reorderable list editor: items array, render(item, index) → Node, add() → item. */
export function listEditor(items, { render, add, addLabel = 'Add', onChange, min = 0 }) {
  const wrap = h('div', { class: 'cr-list' });
  function draw() {
    wrap.replaceChildren(...items.map((it, i) => h('div', { class: 'cr-list-item' },
      h('div', { class: 'cr-list-body' }, render(it, i)),
      h('div', { class: 'cr-list-tools' },
        h('button', { type: 'button', class: 'icon-btn', title: 'Move up', 'aria-label': 'Move up', disabled: i === 0, onclick: () => { [items[i - 1], items[i]] = [items[i], items[i - 1]]; draw(); onChange(); } }, icon('ArrowUp', 16)),
        h('button', { type: 'button', class: 'icon-btn', title: 'Move down', 'aria-label': 'Move down', disabled: i === items.length - 1, onclick: () => { [items[i + 1], items[i]] = [items[i], items[i + 1]]; draw(); onChange(); } }, icon('ArrowDown', 16)),
        h('button', { type: 'button', class: 'icon-btn', title: 'Remove', 'aria-label': 'Remove', disabled: items.length <= min, onclick: () => { items.splice(i, 1); draw(); onChange(); } }, icon('Trash2', 16))))),
    button(addLabel, () => { items.push(add()); draw(); onChange(); }, { variant: 'secondary', iconName: 'Plus' }));
  }
  draw();
  return wrap;
}
