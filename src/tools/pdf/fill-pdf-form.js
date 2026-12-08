// Fill PDF Form: lists every AcroForm field with an input, prefilled; optional flatten.
import { h, icon, dropzone, button, createStatus, errorMessage, results, checkbox, baseName, readArrayBuffer, hooks } from '../../ui.js';
import { loadPdfLib, getPdfLib, pdfBlob } from '../../lib/pdf.js';
import { canEncode, nn } from './_pdf3-common.js';

export async function mount(root) {
  const wrap = h('div', { class: 'tool-work' });
  root.append(wrap);
  const reset = () => wrap.replaceChildren(dropzone({ accept: '.pdf,application/pdf', label: 'Choose a PDF form', hint: 'Fill in text boxes, checkboxes, radio buttons and lists.', onFiles: ([f]) => start(f) }));

  async function start(file) {
    const status = createStatus();
    wrap.replaceChildren(status.el);
    status.busy('Reading form...');
    try {
      const bytes = await readArrayBuffer(file);
      const lib = await getPdfLib();
      const pdf = await loadPdfLib(bytes);
      const fields = describeFields(lib, pdf);
      render(file, bytes, fields, status);
    } catch (e) {
      console.warn(e);
      status.error(errorMessage(e));
      wrap.append(button('Choose another file', reset, { variant: 'secondary', iconName: 'RefreshCw' }));
    }
  }

  function render(file, bytes, fields, status) {
    const values = new Map(fields.map((f) => [f.name, f.value]));
    const opts = { flatten: false };
    const out = h('div', {});
    const bar = h('div', { class: 'p3-bar' }, icon('FileText', 18), h('span', { class: 'p3-fname', title: file.name }, file.name),
      h('span', { class: 'pill' }, `${fields.length} field${fields.length === 1 ? '' : 's'}`),
      button('Change file', reset, { variant: 'ghost', iconName: 'RefreshCw' }));
    if (!fields.length) {
      wrap.replaceChildren(bar, h('div', { class: 'note warn' }, 'This PDF has no fillable form fields. To write on it anyway, use the Edit PDF tool.'),
        h('a', { class: 'btn btn-secondary', href: '#/edit-pdf', style: { alignSelf: 'flex-start' }, onclick: (e) => { if (hooks.openIn) { e.preventDefault(); hooks.openIn('edit-pdf', [file]); } } }, 'Open Edit PDF'));
      return;
    }
    const list = h('div', { class: 'p3-form-list' }, fields.map((f) => fieldRow(f, values)));
    const saveBtn = button('Save filled PDF', save, { variant: 'primary', iconName: 'Download', class: 'btn btn-primary btn-lg' });
    wrap.replaceChildren(bar,
      h('div', { class: 'work-grid' },
        h('div', { class: 'work-files' }, h('div', { class: 'panel-head' }, h('h3', {}, 'Form fields')), list),
        h('div', { class: 'work-side' },
          h('div', { class: 'opts' }, h('div', {},
            checkbox('Flatten (make fields non-editable)', opts.flatten, (v) => { opts.flatten = v; }),
            h('p', { class: 'note' }, 'Flattening turns the filled fields into ordinary page content, so the values can no longer be changed, and the result looks the same in every viewer.'),
            button('Reset to original values', () => { fields.forEach((f) => values.set(f.name, f.value)); list.replaceChildren(...fields.map((f) => fieldRow(f, values))); }, { variant: 'ghost', iconName: 'RotateCcw' }))),
          h('div', { class: 'run-row' }, saveBtn),
          status.el)),
      out);
    status.clear();

    async function save() {
      saveBtn.disabled = true;
      out.replaceChildren();
      status.busy('Filling form...');
      try {
        const lib = await getPdfLib();
        const pdf = await loadPdfLib(bytes);
        const form = pdf.getForm();
        const helv = await pdf.embedFont(lib.StandardFonts.Helvetica);
        let imaged = 0;
        for (const f of fields) {
          if (f.readOnly) continue;
          const fld = form.getField(f.name);
          const v = values.get(f.name);
          if (sameValue(v, f.value)) continue;
          switch (f.kind) {
            case 'text': {
              const t = String(v ?? '');
              if (f.maxLength && t.length > f.maxLength) throw new Error(`"${f.label}" allows at most ${f.maxLength} characters.`);
              if (f.multiline && t) {
                // pdf-lib's auto-size grows multi-line text until one line fills the box, and some forms store a
                // size too big for their box; pick a readable size that fits the lines instead.
                const w = fld.acroField.getWidgets()[0];
                const r = w ? w.getRectangle() : { width: 300, height: 100 };
                const lines = t.split('\n').length;
                const fit = (r.height - 4) / (lines * 1.2);
                if (!f.fontSize || f.fontSize > fit) {
                  const size = Math.max(6, Math.min(12, fit));
                  try { fld.setFontSize(Math.round(size * 10) / 10); } catch { /* field has no default appearance */ }
                }
              }
              fld.setText(t || undefined);
              if (t && !canEncode(helv, t.replace(/[\r\n\t]/g, ''))) {
                // Standard fonts can't show this script: give the field an image appearance with the text.
                await imageAppearance(pdf, fld, t, f);
                imaged++;
              }
              break;
            }
            case 'checkbox': if (v) fld.check(); else fld.uncheck(); break;
            case 'radio': if (v) fld.select(v); else fld.clear(); break;
            case 'dropdown': if (v != null && v !== '') { if (!f.options.includes(v) && f.editable) fld.addOptions([v]); fld.select(v); } else fld.clear(); break;
            case 'list': if (v && v.length) fld.select(v.length === 1 ? v[0] : v); else fld.clear(); break;
            default:
          }
        }
        if (opts.flatten) form.flatten();
        const outBytes = await pdf.save();
        status.clear();
        const note = imaged ? `${imaged} non-Latin value(s) drawn as images so they display correctly` : (opts.flatten ? 'flattened' : 'still editable');
        out.replaceChildren(results([{ name: `${baseName(file.name)}-filled.pdf`, blob: pdfBlob(outBytes), note }], { title: 'Your filled PDF is ready' }));
        out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (e) {
        console.warn(e);
        status.error(errorMessage(e));
      } finally {
        saveBtn.disabled = false;
      }
    }
  }

  reset();
}

function sameValue(a, b) {
  if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a || []) === JSON.stringify(b || []);
  return (a ?? '') === (b ?? '');
}

/** Read every field into a plain description. */
function describeFields(lib, pdf) {
  const { PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList } = lib;
  let form;
  try { form = pdf.getForm(); } catch { return []; }
  const pageOf = new Map();
  pdf.getPages().forEach((p, i) => {
    const annots = p.node.Annots && p.node.Annots();
    if (!annots) return;
    for (let k = 0; k < annots.size(); k++) { const r = annots.get(k); if (r && r.toString) pageOf.set(r.toString(), i + 1); }
  });
  const out = [];
  for (const fld of form.getFields()) {
    const name = fld.getName();
    let page = null;
    try {
      for (const w of fld.acroField.getWidgets()) {
        const ref = pdf.context.getObjectRef(w.dict);
        if (ref && pageOf.has(ref.toString())) { page = pageOf.get(ref.toString()); break; }
      }
    } catch { /* ignore */ }
    let tooltip = '';
    try { const tu = fld.acroField.dict.lookup(lib.PDFName.of('TU')); if (tu && tu.decodeText) tooltip = tu.decodeText(); } catch { /* ignore */ }
    const base = { name, label: tooltip || name, page, readOnly: safe(() => fld.isReadOnly()), required: safe(() => fld.isRequired()) };
    if (fld instanceof PDFTextField) {
      let size = 0;
      try { const da = fld.acroField.getDefaultAppearance() || ''; const m = /([\d.]+)\s+Tf/.exec(da); if (m) size = parseFloat(m[1]); } catch { /* ignore */ }
      out.push({ ...base, kind: 'text', value: safe(() => fld.getText()) || '', multiline: safe(() => fld.isMultiline()), maxLength: safe(() => fld.getMaxLength()), fontSize: size, align: safe(() => fld.getAlignment()) });
    } else if (fld instanceof PDFCheckBox) out.push({ ...base, kind: 'checkbox', value: !!safe(() => fld.isChecked()) });
    else if (fld instanceof PDFRadioGroup) out.push({ ...base, kind: 'radio', value: safe(() => fld.getSelected()) || '', options: safe(() => fld.getOptions()) || [] });
    else if (fld instanceof PDFDropdown) out.push({ ...base, kind: 'dropdown', value: (safe(() => fld.getSelected()) || [])[0] || '', options: safe(() => fld.getOptions()) || [], editable: safe(() => fld.isEditable()) });
    else if (fld instanceof PDFOptionList) out.push({ ...base, kind: 'list', value: safe(() => fld.getSelected()) || [], options: safe(() => fld.getOptions()) || [], multi: safe(() => fld.isMultiselect()) });
    // Buttons and signature fields are not fillable here.
  }
  return out;
}

const safe = (fn) => { try { return fn(); } catch { return undefined; } };

function fieldRow(f, values) {
  const set = (v) => values.set(f.name, v);
  const v = values.get(f.name);
  let control;
  const dis = !!f.readOnly;
  switch (f.kind) {
    case 'text':
      control = f.multiline
        ? h('textarea', { class: 'textarea', maxlength: f.maxLength || null, disabled: dis, oninput: (e) => set(e.target.value), 'aria-label': f.label })
        : h('input', { class: 'input', type: 'text', maxlength: f.maxLength || null, disabled: dis, oninput: (e) => set(e.target.value), 'aria-label': f.label });
      control.value = v || '';
      break;
    case 'checkbox':
      control = h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!v, disabled: dis, onchange: (e) => set(e.target.checked) }), h('span', {}, 'Checked'));
      break;
    case 'radio':
      control = h('div', { class: 'p3-radio-list', role: 'radiogroup', 'aria-label': f.label },
        [...f.options.map((o) => h('label', { class: 'check' }, h('input', { type: 'radio', name: `p3r-${f.name}`, value: o, checked: v === o, disabled: dis, onchange: () => set(o) }), h('span', {}, o))),
          h('label', { class: 'check' }, h('input', { type: 'radio', name: `p3r-${f.name}`, value: '', checked: !v, disabled: dis, onchange: () => set('') }), h('span', { class: 'muted' }, 'None'))]);
      break;
    case 'dropdown':
      control = h('select', { class: 'input', disabled: dis, onchange: (e) => set(e.target.value), 'aria-label': f.label },
        h('option', { value: '' }, '(none)'), f.options.map((o) => h('option', { value: o, selected: o === v }, o)));
      break;
    case 'list':
      control = h('select', { class: 'input', multiple: !!f.multi, size: Math.min(6, Math.max(2, f.options.length)), style: { height: 'auto' }, disabled: dis, 'aria-label': f.label,
        onchange: (e) => set([...e.target.selectedOptions].map((o) => o.value)) },
      f.options.map((o) => h('option', { value: o, selected: (v || []).includes(o) }, o)));
      break;
    default: control = h('span', {}, '');
  }
  const meta = nn(
    f.page ? `page ${f.page}` : null,
    { text: f.multiline ? 'multi-line text' : 'text', checkbox: 'checkbox', radio: 'choice', dropdown: 'dropdown', list: f.multi ? 'multi-select list' : 'list' }[f.kind],
    f.required ? 'required' : null,
    f.readOnly ? 'read-only' : null,
    f.maxLength ? `max ${f.maxLength} chars` : null).join(' · ');
  return h('div', { class: 'p3-form-row' },
    h('div', {}, h('div', { class: 'p3-form-name' }, f.label, f.required ? h('span', { style: { color: 'var(--err)' } }, ' *') : null),
      f.label !== f.name ? h('div', { class: 'p3-form-meta mono' }, f.name) : null,
      h('div', { class: 'p3-form-meta' }, meta)),
    control);
}

/** Give a text field an image appearance showing `text` (for scripts the standard fonts can't encode). */
async function imageAppearance(pdf, fld, text, f) {
  const w = fld.acroField.getWidgets()[0];
  if (!w) return;
  const r = w.getRectangle();
  const W = Math.max(4, r.width);
  const H = Math.max(4, r.height);
  const multiline = !!f.multiline;
  const pad = 2;
  let size = f.fontSize || (multiline ? 12 : Math.max(6, Math.min(14, H * 0.65)));
  const lines = multiline ? wrapLines(text, W - pad * 2, size) : [text.replace(/\s*\n\s*/g, ' ')];
  // Shrink to fit width (single line) when auto-sized.
  const scale = 4;
  const c = document.createElement('canvas');
  c.width = Math.ceil(W * scale);
  c.height = Math.ceil(H * scale);
  const ctx = c.getContext('2d');
  const font = (s) => `${s * scale}px Helvetica, Arial, sans-serif`;
  ctx.font = font(size);
  if (!multiline && !f.fontSize) {
    const tw = ctx.measureText(lines[0]).width / scale;
    if (tw > W - pad * 2) { size = Math.max(4, (size * (W - pad * 2)) / tw); ctx.font = font(size); }
  }
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'alphabetic';
  const align = f.align === 1 ? 'center' : f.align === 2 ? 'right' : 'left';
  lines.forEach((l, i) => {
    const lw = ctx.measureText(l).width / scale;
    const x = align === 'center' ? (W - lw) / 2 : align === 'right' ? W - pad - lw : pad;
    const y = multiline ? pad + size * (0.85 + i * 1.15) : H / 2 + size * 0.35;
    ctx.fillText(l, x * scale, y * scale);
  });
  const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
  const img = await pdf.embedPng(new Uint8Array(await blob.arrayBuffer()));
  fld.setImage(img);
}

function wrapLines(text, maxW, size) {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = `${size}px Helvetica, Arial, sans-serif`;
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/(\s+)/)) {
      const test = line + word;
      if (ctx.measureText(test).width > maxW && line.trim()) { out.push(line.trimEnd()); line = word.trimStart(); } else line = test;
    }
    out.push(line);
  }
  return out;
}
