// Shared UI + file helpers used by every tool.
import { createElement as lucideEl, icons } from 'lucide';

/* ------------------------------------------------------------------ */
/* DOM                                                                 */
/* ------------------------------------------------------------------ */

/**
 * Hyperscript helper.
 * h('div', { class: 'x', onclick: fn, style: { color: 'red' } }, 'text', otherNode, [nodes])
 * Attributes: `class`, `style` (object or string), `on<event>` handlers, `html` (innerHTML, trusted only),
 * boolean attributes (true → present, false/null → absent), anything else → setAttribute.
 * Properties `value`, `checked`, `selected`, `disabled` are set as DOM properties.
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') {
        for (const [sk, sv] of Object.entries(v)) {
          if (sk.startsWith('--')) el.style.setProperty(sk, sv);
          else el.style[sk] = sv;
        }
      }
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (['value', 'checked', 'selected', 'disabled', 'multiple', 'indeterminate'].includes(k)) el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** Lucide icon by PascalCase name, e.g. icon('FileStack'). */
export function icon(name, size = 20, extraClass = '') {
  const def = icons[name] || icons.File;
  const el = lucideEl(def);
  el.setAttribute('width', size);
  el.setAttribute('height', size);
  el.setAttribute('aria-hidden', 'true');
  el.classList.add('icon');
  if (extraClass) el.classList.add(...extraClass.split(' '));
  return el;
}

/* ------------------------------------------------------------------ */
/* Formatting / names                                                  */
/* ------------------------------------------------------------------ */

export function formatBytes(n) {
  if (!Number.isFinite(n)) return '-';
  if (n < 1024) return `${n} B`;
  const u = ['KB', 'MB', 'GB', 'TB'];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
  return `${n.toFixed(n >= 100 ? 0 : n >= 10 ? 1 : 2)} ${u[i]}`;
}

export function formatTime(sec) {
  if (!Number.isFinite(sec)) return '0:00';
  sec = Math.max(0, sec);
  const hh = Math.floor(sec / 3600);
  const mm = Math.floor((sec % 3600) / 60);
  const ss = (sec % 60).toFixed(1).padStart(4, '0');
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

/** "report.final.pdf" → "report.final" */
export function baseName(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(0, i) : name;
}

/** "report.PDF" → "pdf" */
export function extOf(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i + 1).toLowerCase() : '';
}

/** Ensure unique names inside a zip / list. */
export function uniqueNamer() {
  const seen = new Map();
  return (name) => {
    if (!seen.has(name)) { seen.set(name, 1); return name; }
    const n = seen.get(name) + 1;
    seen.set(name, n);
    const ext = extOf(name);
    const b = baseName(name);
    return ext ? `${b} (${n}).${ext}` : `${name} (${n})`;
  };
}

/* ------------------------------------------------------------------ */
/* File reading / blobs                                                */
/* ------------------------------------------------------------------ */

export const readArrayBuffer = (file) => file.arrayBuffer();
export const readText = (file) => file.text();
export function readDataURL(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

export function toBlob(data, type = 'application/octet-stream') {
  if (data instanceof Blob) return data;
  return new Blob([data], { type });
}

/** Trigger a browser download. */
export function download(data, filename, type) {
  const blob = toBlob(data, type);
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename, style: { display: 'none' } });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Load an image (File/Blob/URL) into an HTMLImageElement. Rejects with a friendly error. */
export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let url = src;
    let revoke = false;
    if (src instanceof Blob) { url = URL.createObjectURL(src); revoke = true; }
    img.onload = () => { if (revoke) setTimeout(() => URL.revokeObjectURL(url), 1000); resolve(img); };
    img.onerror = () => { if (revoke) URL.revokeObjectURL(url); reject(new Error(`Could not read image${src.name ? ` "${src.name}"` : ''}. The format may not be supported by your browser.`)); };
    img.decoding = 'async';
    img.src = url;
  });
}

export function canvasToBlob(canvas, type = 'image/png', quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode image (canvas may be too large).'))), type, quality);
  });
}

/** Create a canvas; caps at browser-safe size. */
export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Zip a list of {name, blob} into one Blob. */
export async function zipFiles(files, onProgress) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const uniq = uniqueNamer();
  for (const f of files) zip.file(uniq(f.name), f.blob);
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
    (m) => onProgress && onProgress(m.percent / 100));
}

/** Check a file against an accept string like ".pdf,image/*". */
export function matchesAccept(file, accept) {
  if (!accept || accept === '*') return true;
  const name = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();
  return accept.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).some((a) => {
    if (a.startsWith('.')) return name.endsWith(a);
    if (a.endsWith('/*')) return type.startsWith(a.slice(0, -1));
    return type === a;
  });
}

/** Parse "1-3, 5, 8-" into sorted unique 0-based indices for a document of `total` pages. Throws on bad input. */
export function parseRanges(input, total, { keepOrder = false } = {}) {
  const out = [];
  const parts = String(input).split(',').map((s) => s.trim()).filter(Boolean);
  if (!parts.length) throw new Error('Enter at least one page number or range.');
  for (const p of parts) {
    const m = p.match(/^(\d*)\s*-\s*(\d*)$/);
    let a, b;
    if (m) {
      a = m[1] ? parseInt(m[1], 10) : 1;
      b = m[2] ? parseInt(m[2], 10) : total;
    } else if (/^\d+$/.test(p)) {
      a = b = parseInt(p, 10);
    } else {
      throw new Error(`"${p}" is not a valid page or range.`);
    }
    if (a < 1 || b < 1 || a > total || b > total) throw new Error(`"${p}" is outside 1-${total}.`);
    if (a <= b) for (let i = a; i <= b; i++) out.push(i - 1);
    else for (let i = a; i >= b; i--) out.push(i - 1);
  }
  if (keepOrder) return out;
  return [...new Set(out)].sort((x, y) => x - y);
}

/** Parse "1-3, 4-6" into groups (arrays of 0-based indices), keeping each group. */
export function parseRangeGroups(input, total) {
  return String(input).split(',').map((s) => s.trim()).filter(Boolean).map((p) => parseRanges(p, total, { keepOrder: true }));
}

/* ------------------------------------------------------------------ */
/* Form controls                                                       */
/* ------------------------------------------------------------------ */

/** Labeled field wrapper. */
export function field(label, control, hint) {
  // Only wrap native form controls in <label>; a label around button groups would forward clicks to the first button.
  const native = control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement;
  return h(native ? 'label' : 'div', { class: 'field' },
    h('span', { class: 'field-label' }, label),
    control,
    hint ? h('span', { class: 'field-hint' }, hint) : null);
}

/** <select> from [[value,label], ...] or ['a','b']. */
export function select(options, value, onChange) {
  const s = h('select', { class: 'input', onchange: (e) => onChange && onChange(e.target.value) },
    options.map((o) => {
      const [v, l] = Array.isArray(o) ? o : [o, o];
      return h('option', { value: v, selected: String(v) === String(value) }, l);
    }));
  return s;
}

export function input(attrs = {}) {
  return h('input', { class: 'input', type: 'text', ...attrs });
}

export function numberInput(value, { min, max, step = 1, onChange, ...rest } = {}) {
  return h('input', { class: 'input', type: 'number', value, min, max, step, oninput: (e) => onChange && onChange(e.target.valueAsNumber), ...rest });
}

export function checkbox(label, checked, onChange) {
  return h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked, onchange: (e) => onChange && onChange(e.target.checked) }),
    h('span', {}, label));
}

/** Range slider with live value readout. format(v) → string */
export function slider(value, { min = 0, max = 100, step = 1, onChange, format = (v) => v } = {}) {
  const out = h('output', { class: 'slider-val' }, format(value));
  const r = h('input', {
    type: 'range', class: 'slider', min, max, step, value,
    oninput: (e) => { const v = e.target.valueAsNumber; out.textContent = format(v); onChange && onChange(v); },
  });
  return h('div', { class: 'slider-wrap' }, r, out);
}

/** Segmented control. options [[value,label],...] */
export function segmented(options, value, onChange) {
  const wrap = h('div', { class: 'segmented', role: 'radiogroup' });
  const btns = options.map(([v, l]) => {
    const b = h('button', { type: 'button', class: 'seg' + (v === value ? ' active' : ''), role: 'radio', 'aria-checked': String(v === value),
      onclick: () => {
        btns.forEach((x) => { x.classList.remove('active'); x.setAttribute('aria-checked', 'false'); });
        b.classList.add('active'); b.setAttribute('aria-checked', 'true');
        onChange && onChange(v);
      } }, l);
    return b;
  });
  wrap.append(...btns);
  return wrap;
}

export function button(label, onClick, { variant = 'primary', iconName, ...rest } = {}) {
  return h('button', { type: 'button', class: `btn btn-${variant}`, onclick: onClick, ...rest },
    iconName ? icon(iconName, 18) : null, label);
}

/** Color input */
export function colorInput(value, onChange) {
  return h('input', { type: 'color', class: 'input color', value, oninput: (e) => onChange && onChange(e.target.value) });
}

/* ------------------------------------------------------------------ */
/* Status / progress                                                   */
/* ------------------------------------------------------------------ */

export function createStatus() {
  const bar = h('div', { class: 'progress-bar' });
  const msg = h('div', { class: 'status-msg' });
  const el = h('div', { class: 'status', hidden: true }, msg, h('div', { class: 'progress' }, bar));
  const set = (kind, text, frac) => {
    el.hidden = false;
    el.dataset.kind = kind;
    msg.textContent = text || '';
    if (frac == null) { el.classList.toggle('indeterminate', kind === 'busy'); bar.style.width = kind === 'busy' ? '' : '0'; }
    else { el.classList.remove('indeterminate'); bar.style.width = `${Math.round(Math.min(1, Math.max(0, frac)) * 100)}%`; }
    el.querySelector('.progress').hidden = kind !== 'busy';
  };
  return {
    el,
    busy: (text, frac) => set('busy', text, frac),
    progress: (frac, text) => set('busy', text ?? msg.textContent, frac),
    error: (text) => set('error', text),
    success: (text) => set('success', text),
    info: (text) => set('info', text),
    clear: () => { el.hidden = true; },
  };
}

/** Turn any thrown value into a user-facing sentence. */
export function errorMessage(e) {
  if (!e) return 'Something went wrong.';
  const m = e.message || String(e);
  if (/password/i.test(m) && /encrypt/i.test(m)) return 'This PDF is password-protected. Unlock it first with the Unlock PDF tool.';
  if (/Invalid PDF|Failed to parse|No PDF header/i.test(m)) return 'This file does not look like a valid PDF.';
  return m;
}

/* ------------------------------------------------------------------ */
/* Drop zone                                                           */
/* ------------------------------------------------------------------ */

/**
 * File picker + drag/drop + paste.
 * opts: { accept, multiple, label, hint, onFiles(files[]) , compact }
 */
export function dropzone({ accept = '*', multiple = false, label, hint, onFiles, compact = false }) {
  const inputEl = h('input', { type: 'file', accept: accept === '*' ? null : accept, multiple, hidden: true,
    onchange: (e) => { handle([...e.target.files]); e.target.value = ''; } });
  const errEl = h('div', { class: 'dz-error', hidden: true });
  const zone = h('div', { class: 'dropzone' + (compact ? ' compact' : ''), tabindex: 0, role: 'button',
    'aria-label': label || 'Choose files',
    onclick: () => inputEl.click(),
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputEl.click(); } },
    ondragover: (e) => { e.preventDefault(); zone.classList.add('over'); },
    ondragleave: () => zone.classList.remove('over'),
    ondrop: (e) => { e.preventDefault(); zone.classList.remove('over'); handle([...e.dataTransfer.files]); },
  },
  h('div', { class: 'dz-icon' }, icon(compact ? 'Plus' : 'Upload', compact ? 20 : 32)),
  h('div', { class: 'dz-label' }, label || (multiple ? 'Choose files' : 'Choose a file')),
  compact ? null : h('div', { class: 'dz-sub' }, 'or drop ', multiple ? 'them' : 'it', ' here', canPaste() ? ` or paste (${pasteKeys()})` : ''),
  compact ? null : h('span', { class: 'btn btn-primary dz-btn', 'aria-hidden': 'true' }, icon('FolderOpen', 18), multiple ? 'Browse files' : 'Browse'),
  hint ? h('div', { class: 'dz-hint' }, hint) : null,
  inputEl, errEl);

  function handle(files) {
    if (!files.length) return;
    const ok = files.filter((f) => matchesAccept(f, accept));
    const bad = files.length - ok.length;
    errEl.hidden = !bad;
    if (bad) errEl.textContent = `${bad} file${bad > 1 ? 's were' : ' was'} skipped (wrong type).`;
    if (!ok.length) return;
    onFiles(multiple ? ok : [ok[0]]);
  }
  zone.handleFiles = handle;
  zone.open = () => inputEl.click();
  pasteTarget(zone);
  return zone;
}

/* Paste (Ctrl/Cmd+V) adds copied files or screenshots to the upload box on the page.
   One listener for the whole app; tools with their own paste handling call preventDefault and win. */
let pasteReady = false, lastZone = null;
const canPaste = () => typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;
const pasteKeys = () => (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? 'Cmd+V' : 'Ctrl+V');
function pastedName(f) {
  if (f.name && !/^image\.(png|jpe?g|gif|webp|bmp|tiff?)$/i.test(f.name)) return f;
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  const ext = (f.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace(/\+.*/, '');
  return new File([f], `pasted-image-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${ext}`, { type: f.type, lastModified: Date.now() });
}
/** Register an element with a handleFiles(files[]) method as a paste target. */
export function pasteTarget(zone) {
  const mark = () => { lastZone = zone; };
  zone.addEventListener('pointerenter', mark);
  zone.addEventListener('focusin', mark);
  if (pasteReady || typeof window === 'undefined') return;
  pasteReady = true;
  window.addEventListener('paste', (e) => {
    if (e.defaultPrevented) return;
    const el = e.target instanceof Element ? e.target : document.activeElement;
    // In a text field, text on the clipboard (including a copied file's name) stays a normal paste.
    const typing = el?.closest?.('input:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]), textarea, select, [contenteditable]:not([contenteditable="false"])');
    if (typing && (e.clipboardData?.types || []).some((t) => t === 'text/plain' || t === 'text/html')) return;
    let files = [...(e.clipboardData?.files || [])];
    if (!files.length) files = [...(e.clipboardData?.items || [])].filter((i) => i.kind === 'file').map((i) => i.getAsFile()).filter(Boolean);
    if (!files.length) return;
    const zones = [...document.querySelectorAll('.dropzone, .smart-drop')].filter((z) => z.handleFiles && z.getClientRects().length && !z.closest('[hidden], [inert]'));
    if (!zones.length) return;
    const zone = zones.find((z) => z.contains(document.activeElement)) || (zones.includes(lastZone) ? lastZone : zones[0]);
    e.preventDefault();
    zone.classList.add('over');
    setTimeout(() => zone.classList.remove('over'), 350);
    zone.handleFiles(files.map(pastedName));
  });
}

/* ------------------------------------------------------------------ */
/* File list (with optional drag reorder)                              */
/* ------------------------------------------------------------------ */

/**
 * Renders a list of files. `state.files` is mutated on reorder/remove; onChange called afterwards.
 * opts: { reorder, onChange, describe(file) → string|Promise<string> }
 */
export function fileList(state, { reorder = true, onChange, describe } = {}) {
  const ul = h('ul', { class: 'file-list' });
  let dragIdx = null;
  function render() {
    ul.replaceChildren(...state.files.map((f, i) => {
      const meta = h('span', { class: 'fl-meta' }, formatBytes(f.size));
      if (describe) Promise.resolve(describe(f)).then((d) => { if (d) meta.textContent = `${formatBytes(f.size)} · ${d}`; }).catch(() => {});
      const li = h('li', { class: 'fl-item', draggable: reorder && state.files.length > 1 ? 'true' : null },
        reorder && state.files.length > 1 ? h('span', { class: 'fl-grip', title: 'Drag to reorder' }, icon('GripVertical', 16)) : null,
        h('span', { class: 'fl-idx' }, i + 1),
        h('span', { class: 'fl-name', title: f.name }, f.name),
        meta,
        reorder && state.files.length > 1 ? h('span', { class: 'fl-moves' },
          h('button', { type: 'button', class: 'icon-btn', title: 'Move up', disabled: i === 0, onclick: () => move(i, i - 1) }, icon('ChevronUp', 16)),
          h('button', { type: 'button', class: 'icon-btn', title: 'Move down', disabled: i === state.files.length - 1, onclick: () => move(i, i + 1) }, icon('ChevronDown', 16))) : null,
        h('button', { type: 'button', class: 'icon-btn danger', title: 'Remove', onclick: () => { state.files.splice(i, 1); render(); onChange && onChange(); } }, icon('X', 16)));
      if (reorder) {
        li.addEventListener('dragstart', (e) => { dragIdx = i; li.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
        li.addEventListener('dragend', () => { li.classList.remove('dragging'); dragIdx = null; });
        li.addEventListener('dragover', (e) => { if (dragIdx != null) { e.preventDefault(); li.classList.add('drop-target'); } });
        li.addEventListener('dragleave', () => li.classList.remove('drop-target'));
        li.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); li.classList.remove('drop-target'); if (dragIdx != null && dragIdx !== i) move(dragIdx, i); });
      }
      return li;
    }));
  }
  function move(from, to) {
    const [f] = state.files.splice(from, 1);
    state.files.splice(to, 0, f);
    render();
    onChange && onChange();
  }
  render();
  ul.render = render;
  return ul;
}

/* ------------------------------------------------------------------ */
/* Results                                                             */
/* ------------------------------------------------------------------ */

function previewFor(item) {
  const t = item.blob.type || '';
  if (item.preview === false) return null;
  if (t.startsWith('image/')) {
    const url = URL.createObjectURL(item.blob);
    return h('img', { class: 'res-preview', src: url, alt: item.name, loading: 'lazy' });
  }
  if (t.startsWith('video/')) return h('video', { class: 'res-preview', src: URL.createObjectURL(item.blob), controls: true, preload: 'metadata' });
  if (t.startsWith('audio/')) return h('audio', { class: 'res-audio', src: URL.createObjectURL(item.blob), controls: true, preload: 'metadata' });
  return null;
}

/**
 * Render result files with download buttons.
 * items: [{ name, blob, note?, preview? }]
 * opts: { zipName, originalSize, onReset }
 */
export function results(items, { zipName = 'files.zip', originalSize, onReset, title } = {}) {
  const total = items.reduce((s, i) => s + i.blob.size, 0);
  let summary = null;
  if (originalSize != null && items.length) {
    const pct = ((1 - total / originalSize) * 100);
    summary = h('div', { class: 'res-summary ' + (pct > 0 ? 'good' : 'neutral') },
      `${formatBytes(originalSize)} → ${formatBytes(total)} `,
      h('strong', {}, pct > 0 ? `(${pct.toFixed(1)}% smaller)` : pct < 0 ? `(${Math.abs(pct).toFixed(1)}% larger)` : '(same size)'));
  }
  const list = h('div', { class: 'res-list' + (items.length > 1 ? ' multi' : '') }, items.map((it) =>
    h('div', { class: 'res-item' },
      previewFor(it),
      h('div', { class: 'res-info' },
        h('div', { class: 'res-name', title: it.name }, it.name),
        h('div', { class: 'res-size' }, formatBytes(it.blob.size), it.note ? ` · ${it.note}` : '')),
      button('Download', () => download(it.blob, it.name), { variant: items.length > 1 ? 'secondary' : 'primary', iconName: 'Download' }))));
  const actions = h('div', { class: 'res-actions' },
    items.length > 1 ? button(`Download all (.zip)`, async (e) => {
      const b = e.currentTarget; b.disabled = true; const old = b.lastChild.textContent; b.lastChild.textContent = 'Zipping...';
      try { download(await zipFiles(items), zipName); } finally { b.disabled = false; b.lastChild.textContent = old; }
    }, { iconName: 'FileArchive' }) : null,
    onReset ? button('Start over', onReset, { variant: 'ghost', iconName: 'RotateCcw' }) : null);
  let extra = null;
  try { extra = hooks.resultsExtra ? hooks.resultsExtra(items) : null; } catch (e) { console.warn(e); }
  return h('section', { class: 'results' },
    h('h3', { class: 'res-title' }, icon('CircleCheck', 22, 'ok'), title || (items.length > 1 ? `${items.length} files ready` : 'Your file is ready')),
    summary, list, actions, extra);
}

/* ------------------------------------------------------------------ */
/* High-level tool scaffold                                            */
/* ------------------------------------------------------------------ */

/**
 * Standard "pick files → set options → run → download" workflow.
 *
 * cfg = {
 *   accept: '.pdf',                // accept string for the picker
 *   multiple: false,               // allow many files
 *   minFiles: 1,                   // required number of files before running
 *   reorder: true,                 // show reorder controls for multiple files
 *   dropLabel, dropHint,
 *   describe(file) → string        // optional per-file meta (e.g. "12 pages")
 *   options(state) → Node|null     // builds options panel; re-called when files change. state = { files, opts }
 *   defaults: {}                   // initial state.opts
 *   actionLabel: 'Merge PDF',
 *   run: async (state, status) → items[] | {items, originalSize, zipName, title}
 *   onFiles(state)                 // optional hook after files change (may be async)
 *   showOriginalSize: false        // show "X → Y (N% smaller)"
 * }
 */
export function simpleTool(root, cfg) {
  const state = { files: [], opts: { ...(cfg.defaults || {}), ...(presetStore.current || {}) } };
  const status = createStatus();
  const wrap = h('div', { class: 'tool-work' });
  root.append(wrap);

  const startDrop = dropzone({ accept: cfg.accept, multiple: cfg.multiple, label: cfg.dropLabel, hint: cfg.dropHint, onFiles: addFiles });

  async function addFiles(files) {
    state.files = cfg.multiple ? [...state.files, ...files] : files.slice(0, 1);
    if (cfg.onFiles) {
      try { await cfg.onFiles(state); } catch (e) { status.error(errorMessage(e)); }
    }
    renderWork();
  }

  function renderStart() {
    status.clear();
    wrap.replaceChildren(startDrop);
  }

  function renderWork() {
    if (!state.files.length) return renderStart();
    const min = cfg.minFiles || 1;
    const listEl = fileList(state, { reorder: cfg.multiple && cfg.reorder !== false, describe: cfg.describe, onChange: () => { if (!state.files.length) renderStart(); else { refreshOpts(); updateBtn(); } } });
    const optsBox = h('div', { class: 'opts' });
    const refreshOpts = () => {
      let node = null;
      try { node = cfg.options ? cfg.options(state) : null; } catch (e) { node = h('div', { class: 'dz-error' }, errorMessage(e)); }
      optsBox.replaceChildren(...(node ? [node] : []));
      optsBox.hidden = !node;
    };
    refreshOpts();
    const runBtn = button(cfg.actionLabel || 'Convert', run, { variant: 'primary', iconName: 'Zap', class: 'btn btn-primary btn-lg' });
    const minNote = h('span', { class: 'min-note' });
    const updateBtn = () => {
      const ok = state.files.length >= min;
      runBtn.disabled = !ok;
      minNote.textContent = ok ? '' : `Add at least ${min} files.`;
    };
    updateBtn();
    const addMore = cfg.multiple ? dropzone({ accept: cfg.accept, multiple: true, compact: true, label: 'Add more files', onFiles: (f) => addFiles(f) }) : null;
    wrap.replaceChildren(
      h('div', { class: 'work-grid' },
        h('div', { class: 'work-files' },
          h('div', { class: 'panel-head' }, h('h3', {}, cfg.multiple ? `Files (${state.files.length})` : 'File'),
            button(cfg.multiple ? 'Clear all' : 'Change file', () => { state.files = []; renderStart(); }, { variant: 'ghost', iconName: cfg.multiple ? 'Trash2' : 'RefreshCw' })),
          listEl, addMore),
        h('div', { class: 'work-side' },
          optsBox,
          h('div', { class: 'run-row' }, runBtn, minNote),
          status.el)));

    async function run() {
      runBtn.disabled = true;
      status.busy('Working...');
      const t0 = performance.now();
      try {
        let res = await cfg.run(state, status);
        if (Array.isArray(res)) res = { items: res };
        if (!res || !res.items || !res.items.length) throw new Error('Nothing was produced. Check your options and try again.');
        const secs = ((performance.now() - t0) / 1000).toFixed(1);
        status.clear();
        const origSize = cfg.showOriginalSize ? (res.originalSize ?? state.files.reduce((s, f) => s + f.size, 0)) : undefined;
        const resEl = results(res.items, { zipName: res.zipName, title: res.title, originalSize: origSize,
          onReset: () => { state.files = []; renderStart(); } });
        resEl.append(h('p', { class: 'res-time' }, `Done in ${secs}s. Processed entirely on your device.`));
        // Keep the work area so the user can tweak options and re-run.
        wrap.querySelector('.results')?.remove();
        wrap.append(resEl);
        resEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (e) {
        console.warn(e);
        status.error(errorMessage(e));
      } finally {
        runBtn.disabled = state.files.length < min;
      }
    }
  }

  renderStart();
  return { state, status, addFiles, rerender: renderWork };
}

/**
 * App-level extension points, set by main.js:
 *  - presetStore.current: options merged into the next simpleTool's defaults (conversion landing pages).
 *  - hooks.resultsExtra(items): extra UI appended under results (e.g. "Continue with another tool").
 */
export const presetStore = { current: null };
// resultsExtra(items): the "Continue with" block. openIn(toolId, files): open another tool with these files.
export const hooks = { resultsExtra: null, openIn: null };

/** Yield to the browser so progress paints. */
export const tick = () => new Promise((r) => setTimeout(r, 0));
