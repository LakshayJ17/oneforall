// LaTeX equation editor: KaTeX live render, symbol palette, export as PNG / SVG / MathML.
import './_latex.css';
import { h, button, field, segmented, slider, colorInput, checkbox, createStatus, errorMessage, download } from '../../ui.js';
import { loadCM } from './_latex-cm.js';
import { PALETTE, EXAMPLES, previewOf, katexErrorText, mathml, equationSvg, equationPng, packagesFor } from './_latex-eq.js';

const STORE = 'ofa-latex-eq-v1';

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return; } catch { /* fall back */ }
  const ta = h('textarea', { style: { position: 'fixed', left: '-9999px', top: '0' } });
  ta.value = text;
  document.body.append(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  if (!ok) throw new Error('Copying is blocked by this browser. Select the text and copy it manually.');
}

export async function mount(root) {
  const [{ default: katex }, cm] = await Promise.all([import('katex'), loadCM(), import('katex/dist/katex.min.css')]);
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch { /* ignore */ }
  const o = {
    display: saved.display ?? true, size: saved.size || 40, color: saved.color || '#000000', scale: saved.scale || 2, transparent: saved.transparent ?? true,
  };
  const status = createStatus();
  const out = h('div', { class: 'lx-eq-out', 'aria-live': 'polite' });
  const render = h('div', { class: 'lx-eq-render' }, out);
  const edHost = h('div', { class: 'lx-eq-input' });
  const persist = () => { try { localStorage.setItem(STORE, JSON.stringify({ ...o, tex: getTex() })); } catch { /* ignore */ } };

  /* ---------------- editor ---------------- */
  const { EditorView, EditorState, minimalSetup, keymap } = cm;
  let timer = 0;
  const view = new EditorView({
    parent: edHost,
    state: EditorState.create({
      doc: typeof saved.tex === 'string' ? saved.tex : EXAMPLES[0][1],
      extensions: [minimalSetup, EditorView.lineWrapping, ...cm.extensions,
        EditorView.updateListener.of((u) => { if (u.docChanged) { clearTimeout(timer); timer = setTimeout(() => { update(); persist(); }, 120); } }),
        EditorView.contentAttributes.of({ 'aria-label': 'LaTeX math input' }),
        keymap.of([])],
    }),
  });
  const getTex = () => view.state.doc.toString();
  const setTex = (t) => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: t }, selection: { anchor: t.length } });

  /** Insert a palette snippet at the cursor; the selection goes into the first {} slot, else the cursor does. */
  function insert(snippet) {
    const sel = view.state.selection.main;
    const selected = view.state.sliceDoc(sel.from, sel.to);
    let text = snippet, caret;
    const slot = text.indexOf('{}');
    if (slot >= 0) {
      text = text.slice(0, slot + 1) + selected + text.slice(slot + 1);
      caret = selected ? text.indexOf('{}', slot + selected.length + 2) : slot + 1;
      if (caret < 0) caret = text.length; else if (selected) caret += 1;
    } else {
      caret = text.length;
    }
    const next = view.state.sliceDoc(sel.to, sel.to + 1);
    if (/^\\[a-zA-Z]+$/.test(text) && /[a-zA-Z]/.test(next)) { text += ' '; caret = text.length; }
    view.dispatch({ changes: { from: sel.from, to: sel.to, insert: text }, selection: { anchor: sel.from + caret } });
    view.focus();
  }

  /* ---------------- render ---------------- */
  let lastError = null;
  const needs = h('p', { class: 'lx-note', hidden: true });
  function update() {
    const tex = getTex();
    const pk = packagesFor(tex);
    needs.hidden = !pk.length;
    needs.textContent = pk.length ? `In a LaTeX document this needs \\usepackage{${pk.join(',')}} in the preamble.` : '';
    render.classList.toggle('lx-checker', o.transparent);
    out.style.fontSize = `${o.size}px`;
    out.style.color = o.color;
    if (!tex.trim()) { lastError = null; out.replaceChildren(h('span', { class: 'lx-eq-empty' }, 'Type LaTeX above or pick a symbol below.')); return; }
    try {
      out.innerHTML = katex.renderToString(tex, { displayMode: o.display, throwOnError: true, strict: 'ignore', output: 'htmlAndMathml' });
      lastError = null;
    } catch (e) {
      const { message, position } = katexErrorText(e);
      lastError = message;
      out.replaceChildren(h('div', { class: 'lx-eq-err', role: 'alert' }, h('strong', {}, 'Invalid LaTeX: '), message, position != null ? ` (character ${position})` : ''));
    }
  }

  /* ---------------- palette ---------------- */
  const pal = h('div', { class: 'lx-palette', role: 'group', 'aria-label': 'Symbols' });
  const tabs = h('div', { class: 'lx-tabs', role: 'tablist' });
  function showGroup(idx) {
    [...tabs.children].forEach((t, i) => { t.classList.toggle('on', i === idx); t.setAttribute('aria-selected', String(i === idx)); });
    const [label, items] = PALETTE[idx];
    pal.classList.toggle('wide', /Matrices|Brackets|Fractions|Sums|Accents/.test(label));
    pal.replaceChildren(...items.map((item) => {
      const b = h('button', { type: 'button', class: 'lx-sym', title: item[0], 'aria-label': `Insert ${item[0]}`, onmousedown: (e) => e.preventDefault(), onclick: () => insert(item[0]) });
      try { b.innerHTML = katex.renderToString(previewOf(item), { throwOnError: true, strict: 'ignore', output: 'html' }); } catch { b.textContent = item[0]; }
      return b;
    }));
  }
  PALETTE.forEach(([label], i) => tabs.append(h('button', { type: 'button', class: 'lx-tab', role: 'tab', onclick: () => showGroup(i) }, label)));
  showGroup(0);

  const examples = h('div', { class: 'lx-examples' }, EXAMPLES.map(([name, tex]) => h('button', { type: 'button', class: 'chip', onclick: () => { setTex(tex); view.focus(); } }, name)));

  /* ---------------- outputs ---------------- */
  const opts = () => ({ display: o.display, size: o.size, color: o.color, scale: o.scale, transparent: o.transparent });
  const ensure = () => {
    const tex = getTex().trim();
    if (!tex) throw new Error('Type an equation first.');
    if (lastError) throw new Error(`Fix the LaTeX first: ${lastError}`);
    return tex;
  };
  const act = (fn) => async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    try { await fn(); } catch (err) { status.error(errorMessage(err)); } finally { b.disabled = false; }
  };
  const flash = (msg) => { status.success(msg); setTimeout(() => status.clear(), 2200); };

  const copyTex = act(async () => { await copyText(ensure()); flash('LaTeX copied.'); });
  const copyMathml = act(async () => { await copyText(mathml(katex, ensure(), o.display)); flash('MathML copied. In Word, paste it into the document (Ctrl+V) to get an equation.'); });
  const dlMathml = act(async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n${mathml(katex, ensure(), o.display)}\n`;
    download(new Blob([xml], { type: 'application/mathml+xml' }), 'equation.mml');
  });
  const dlSvg = act(async () => {
    status.busy('Creating SVG...');
    const { svg, width, height } = await equationSvg(katex, ensure(), opts());
    download(new Blob([svg], { type: 'image/svg+xml' }), 'equation.svg');
    flash(`SVG saved (${width} × ${height}, fonts embedded).`);
  });
  const dlPng = act(async () => {
    status.busy('Creating PNG...');
    const blob = await equationPng(katex, ensure(), opts());
    const bmp = await createImageBitmap(blob);
    download(blob, 'equation.png');
    flash(`PNG saved (${bmp.width} × ${bmp.height} px).`);
    bmp.close();
  });

  const side = h('div', { class: 'lx-side' },
    h('div', { class: 'card' },
      h('h3', {}, 'Appearance'),
      field('Mode', segmented([['display', 'Display'], ['inline', 'Inline']], o.display ? 'display' : 'inline', (v) => { o.display = v === 'display'; update(); persist(); })),
      field('Font size', slider(o.size, { min: 12, max: 120, step: 1, format: (v) => `${v} px`, onChange: (v) => { o.size = v; update(); persist(); } })),
      field('Colour', colorInput(o.color, (v) => { o.color = v; update(); persist(); }))),
    h('div', { class: 'card' },
      h('h3', {}, 'Copy'),
      h('div', { class: 'lx-row' },
        button('LaTeX', copyTex, { variant: 'secondary', iconName: 'Copy', class: 'btn btn-secondary btn-sm' }),
        button('MathML', copyMathml, { variant: 'secondary', iconName: 'Copy', class: 'btn btn-secondary btn-sm' })),
      needs,
      h('p', { class: 'lx-note' }, 'MathML pastes into Microsoft Word as an editable equation.')),
    h('div', { class: 'card' },
      h('h3', {}, 'Download'),
      field('PNG scale', segmented([[1, '1×'], [2, '2×'], [3, '3×'], [4, '4×']], o.scale, (v) => { o.scale = v; persist(); })),
      checkbox('Transparent background', o.transparent, (v) => { o.transparent = v; update(); persist(); }),
      h('div', { class: 'lx-row' },
        button('PNG', dlPng, { iconName: 'Image', class: 'btn btn-primary btn-sm' }),
        button('SVG', dlSvg, { variant: 'secondary', iconName: 'FileImage', class: 'btn btn-secondary btn-sm' }),
        button('MathML', dlMathml, { variant: 'secondary', iconName: 'FileCode', class: 'btn btn-secondary btn-sm' })),
      h('p', { class: 'lx-note' }, 'SVG and PNG include the math fonts, so they look the same everywhere.')),
    status.el);

  root.append(h('div', { class: 'lx-eq' },
    h('div', { class: 'lx-eq-main' }, edHost, render, tabs, pal, h('div', {}, h('div', { class: 'field-label', style: { marginBottom: '6px' } }, 'Examples'), examples)),
    side));
  update();

  return () => { clearTimeout(timer); persist(); view.destroy(); };
}
