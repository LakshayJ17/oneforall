// LaTeX editor: CodeMirror source, live latex.js preview in a sandboxed iframe, .tex/HTML/PDF export.
import './_latex.css';
import { h, button, icon, select, createStatus, errorMessage, download, baseName } from '../../ui.js';
import { loadCM } from './_latex-cm.js';
import { renderLatex, documentHtml, rawSheets, usedFontKeys, inlineFonts, printHtml, pageGeometry, PAGE_CHOICES } from './_latex-render.js';
import { TEMPLATES, ARTICLE } from './_latex-templates.js';

const STORE = 'ofa-latex-editor-v1';
const ACCEPT = '.tex,.ltx,.latex,text/x-tex,text/plain';
const safeFile = (s) => String(s || 'document').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 80) || 'document';

function loadSaved() {
  try {
    const j = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (j && typeof j.text === 'string') return j;
  } catch { /* unavailable */ }
  return null;
}

const SUPPORTED = [
  'Document classes article, report and book (other classes use the article layout)',
  '\\section to \\subparagraph, \\maketitle, abstract, \\tableofcontents',
  'itemize, enumerate, description, quote, center, flushleft/right, multicols',
  'Bold, italic, small caps, sizes, \\textcolor, \\colorbox, \\underline, \\url, \\href',
  'Math with $...$, \\[...\\], equation, align, gather, multline (numbered, with \\eqref)',
  'tabular with l/c/r/p{} columns, | rules, \\hline, \\cline, booktabs rules, \\multicolumn, \\multirow',
  'table and figure floats with \\caption, \\label and \\ref',
  '\\footnote, verbatim, \\verb, lstlisting',
  '\\newcommand, \\renewcommand, \\newenvironment, \\newtheorem and proof',
  'thebibliography with \\cite',
];
const UNSUPPORTED = [
  'TikZ, PGFPlots and other drawing packages (shown as placeholders)',
  'BibTeX and biblatex (\\bibliography, \\printbibliography)',
  'Images from files (\\includegraphics shows a placeholder), \\input and \\include',
  'Arbitrary packages, page headers and footers, exact TeX line and page breaking',
];

export async function mount(root) {
  const cm = await loadCM();
  const saved = loadSaved();
  let fileName = saved?.name || '';
  let pageChoice = saved?.page || 'auto';
  const status = createStatus();

  /* ---------------- DOM ---------------- */
  const fileInput = h('input', { type: 'file', accept: ACCEPT, hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); } });
  const nameEl = h('span', { class: 'lx-docname' });
  const tplSelect = select([['', 'New from template...'], ...TEMPLATES.map(([k, l]) => [k, l])], '', (v) => {
    const t = TEMPLATES.find((x) => x[0] === v);
    tplSelect.value = '';
    if (!t) return;
    setText(t[2], true);
    fileName = '';
    updateName();
    status.info(`Loaded the ${t[1].toLowerCase()} template. Press Ctrl+Z to undo.`);
    setTimeout(() => status.clear(), 3000);
  });
  tplSelect.classList.add('lx-select');
  tplSelect.setAttribute('aria-label', 'Start from a template');
  const pageSelect = select(PAGE_CHOICES, pageChoice, (v) => { pageChoice = v; persist(); scheduleRender(0); });
  pageSelect.classList.add('lx-select');
  pageSelect.setAttribute('aria-label', 'Page size for preview, HTML and PDF');

  const bar = h('div', { class: 'lx-bar' },
    h('div', { class: 'lx-title' }, icon('FileCode', 18), nameEl),
    h('div', { class: 'lx-bar-group' },
      button('Open .tex', () => fileInput.click(), { variant: 'secondary', iconName: 'FolderOpen', class: 'btn btn-secondary btn-sm' }),
      tplSelect, pageSelect),
    h('span', { class: 'lx-push' }),
    h('div', { class: 'lx-bar-group' },
      button('Save .tex', () => saveTex(), { variant: 'secondary', iconName: 'Save', class: 'btn btn-secondary btn-sm', title: 'Download the LaTeX source' }),
      button('HTML', (e) => exportHtml(e.currentTarget), { variant: 'secondary', iconName: 'FileCode', class: 'btn btn-secondary btn-sm', title: 'Download a standalone HTML page that works offline' }),
      button('PDF', (e) => exportPdf(e.currentTarget), { iconName: 'Printer', class: 'btn btn-primary btn-sm', title: 'Open the print dialog and choose "Save as PDF"' })),
    fileInput);

  const errorBox = h('div', { class: 'lx-error', hidden: true, role: 'alert' });
  const notices = h('ul', { class: 'lx-notices', hidden: true, 'aria-live': 'polite' });
  const edHost = h('div', { class: 'lx-cm' });
  const stats = h('span', {});
  const prevState = h('span', { class: 'lx-prevstate' });
  const frame = h('iframe', { class: 'lx-frame', title: 'Preview', sandbox: 'allow-same-origin allow-popups allow-popups-to-escape-sandbox', referrerpolicy: 'no-referrer' });
  const split = h('div', { class: 'lx-split' },
    h('div', { class: 'lx-pane' }, h('div', { class: 'lx-pane-head' }, h('span', {}, 'LaTeX'), stats), edHost),
    h('div', { class: 'lx-pane' }, h('div', { class: 'lx-pane-head' }, h('span', {}, 'Preview'), prevState), h('div', { class: 'lx-frame-wrap' }, frame)));

  const support = h('details', { class: 'lx-support' },
    h('summary', {}, 'What the preview supports'),
    h('p', { class: 'lx-support-intro' }, 'The preview is produced in your browser by latex.js, a JavaScript reimplementation of LaTeX, not a full TeX engine. Output is close to, but not identical with, pdfLaTeX.'),
    h('div', { class: 'lx-support-cols' },
      h('div', {}, h('h4', {}, 'Supported'), h('ul', {}, SUPPORTED.map((s) => h('li', {}, s)))),
      h('div', {}, h('h4', {}, 'Not supported'), h('ul', {}, UNSUPPORTED.map((s) => h('li', {}, s))))),
    h('p', { class: 'lx-support-intro' }, 'Unsupported \\usepackage lines are listed above the editor and skipped instead of stopping the preview. Unknown commands are skipped and listed with their line numbers.'));

  const wrap = h('div', { class: 'lx-wrap' }, bar, status.el, errorBox, notices, split,
    h('div', { class: 'lx-foot' }, h('span', {}, 'Your document is kept in this browser only. Save the .tex file to keep a copy.'), h('span', { class: 'lx-saved' })),
    support);
  root.append(wrap);
  const savedEl = wrap.querySelector('.lx-saved');

  /* ---------------- editor ---------------- */
  const { EditorView, EditorState, basicSetup, setDiagnostics, lintGutter, keymap } = cm;
  const view = new EditorView({
    parent: edHost,
    state: EditorState.create({
      doc: saved?.text ?? ARTICLE,
      extensions: [basicSetup, EditorView.lineWrapping, lintGutter(), ...cm.extensions,
        keymap.of([{ key: 'Mod-s', preventDefault: true, run: () => { saveTex(); return true; } }]),
        EditorView.updateListener.of((u) => { if (u.docChanged) { scheduleRender(); schedulePersist(); updateStats(); } }),
        EditorView.contentAttributes.of({ 'aria-label': 'LaTeX source' })],
    }),
  });
  const getText = () => view.state.doc.toString();
  function setText(text, keepHistory) {
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor: 0 }, scrollIntoView: true, userEvent: keepHistory ? 'input.replace' : undefined });
  }
  function goToLine(n) {
    const line = view.state.doc.line(Math.max(1, Math.min(n, view.state.doc.lines)));
    view.dispatch({ selection: { anchor: line.from, head: line.to }, scrollIntoView: true });
    view.focus();
  }
  function updateStats() {
    const d = view.state.doc;
    stats.textContent = `${d.lines.toLocaleString()} line${d.lines === 1 ? '' : 's'} · ${d.length.toLocaleString()} chars`;
  }
  function updateName() { nameEl.textContent = fileName || 'Untitled.tex'; }

  /* ---------------- persistence ---------------- */
  let persistTimer = 0;
  function persist() {
    clearTimeout(persistTimer);
    persistTimer = 0;
    try { localStorage.setItem(STORE, JSON.stringify({ text: getText(), name: fileName, page: pageChoice })); savedEl.textContent = 'Saved in this browser'; }
    catch { savedEl.textContent = 'Not saved (browser storage unavailable or full)'; }
  }
  function schedulePersist() { savedEl.textContent = 'Saving...'; clearTimeout(persistTimer); persistTimer = setTimeout(persist, 500); }

  /* ---------------- preview ---------------- */
  let renderTimer = 0, seq = 0, frameKey = '', lastGood = null, destroyed = false;
  function scheduleRender(delay) {
    clearTimeout(renderTimer);
    const len = view.state.doc.length;
    renderTimer = setTimeout(render, delay ?? (len > 60000 ? 900 : 350));
  }
  async function render() {
    const my = ++seq;
    const src = getText();
    prevState.textContent = 'Rendering...';
    const t0 = performance.now();
    let res;
    try { res = await renderLatex(src); } catch (e) { console.error(e); res = { ok: false, error: { message: errorMessage(e) }, notices: [] }; }
    if (my !== seq || destroyed) return;
    showNotices(res.notices || []);
    if (!res.ok) {
      showError(res.error);
      prevState.textContent = lastGood ? 'Showing last good version' : 'Not rendered';
      return;
    }
    showError(null);
    lastGood = res;
    await paint(res);
    if (my !== seq) return;
    prevState.textContent = `Rendered in ${Math.max(1, Math.round(performance.now() - t0))} ms`;
  }

  function showError(err) {
    if (!err) {
      errorBox.hidden = true;
      view.dispatch(setDiagnostics(view.state, []));
      return;
    }
    const line = err.line;
    errorBox.replaceChildren(icon('CircleAlert', 18),
      h('div', { class: 'lx-error-msg' }, h('strong', {}, line ? `Line ${line}: ` : 'Error: '), err.message),
      line ? button('Go to line', () => goToLine(line), { variant: 'secondary', class: 'btn btn-secondary btn-sm' }) : null);
    errorBox.hidden = false;
    if (line && line <= view.state.doc.lines) {
      const l = view.state.doc.line(line);
      const from = Math.min(l.to, l.from + Math.max(0, (err.column || 1) - 1));
      view.dispatch(setDiagnostics(view.state, [{ from, to: Math.max(from, l.to), severity: 'error', message: err.message }]));
    }
  }

  function showNotices(list) {
    notices.replaceChildren(...list.map((n) => h('li', { class: `lx-notice ${n.kind === 'warn' ? 'warn' : ''}` }, icon(n.kind === 'warn' ? 'TriangleAlert' : 'Info', 15), h('span', {}, n.text))));
    notices.hidden = !list.length;
  }

  function fitFrame() {
    const d = frame.contentDocument;
    if (!d || !d.body || !lastGood) return;
    const geo = pageGeometry(lastGood, pageChoice);
    const pxW = (geo.w * 96) / 25.4 + 48;
    const scale = Math.min(1, frame.clientWidth / pxW);
    const s = d.body.style;
    if (scale < 0.6) {
      // Too narrow for a readable page (phones): reflow the text to the frame width instead of shrinking it.
      s.zoom = '';
      Object.entries({ '--paperwidth': '100%', '--marginleftwidth': '5%', '--marginrightwidth': '5%', '--textwidth': '90%' }).forEach(([k, v]) => s.setProperty(k, v));
      s.margin = '0'; s.padding = '20px 0'; s.minHeight = '100vh'; s.boxSizing = 'border-box';
    } else {
      ['--paperwidth', '--marginleftwidth', '--marginrightwidth', '--textwidth', 'margin', 'padding', 'min-height'].forEach((k) => s.removeProperty(k));
      s.zoom = scale < 0.999 ? String(scale) : '';
    }
  }

  async function paint(res) {
    const geo = pageGeometry(res, pageChoice);
    const key = JSON.stringify([res.cssClass, geo]);
    const d = frame.contentDocument;
    if (key === frameKey && d && d.body && d.readyState === 'complete') {
      d.documentElement.setAttribute('style', res.htmlStyle);
      const box = d.body.querySelector(':scope > .body');
      const next = d.importNode(res.body, true);
      if (box) box.replaceChildren(...next.childNodes); else d.body.replaceChildren(next);
      d.title = res.title || 'Document';
      fitFrame();
      return;
    }
    frameKey = key;
    const html = await documentHtml(res, { mode: 'preview', page: pageChoice });
    const y = d && d.scrollingElement ? d.scrollingElement.scrollTop : 0;
    await new Promise((resolve) => {
      frame.onload = () => { frame.onload = null; resolve(); };
      frame.srcdoc = html;
    });
    fitFrame();
    if (y && frame.contentDocument.scrollingElement) frame.contentDocument.scrollingElement.scrollTop = y;
  }
  const ro = new ResizeObserver(() => fitFrame());
  ro.observe(frame);

  /* ---------------- files ---------------- */
  async function openFile(f) {
    try {
      if (f.size > 5 * 1024 * 1024) throw new Error(`"${f.name}" is larger than 5 MB.`);
      const text = (await f.text()).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
      if (/\x00/.test(text.slice(0, 2000))) throw new Error(`"${f.name}" is not a text file.`);
      setText(text, true);
      fileName = f.name;
      updateName();
      persist();
      scheduleRender(0);
      status.success(`Opened ${f.name}.`);
      setTimeout(() => status.clear(), 2500);
    } catch (e) { status.error(errorMessage(e)); }
  }
  let dragDepth = 0;
  wrap.addEventListener('dragenter', (e) => { if (e.dataTransfer?.types?.includes('Files')) { dragDepth++; split.classList.add('lx-drop'); } });
  wrap.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; split.classList.remove('lx-drop'); } });
  wrap.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
  wrap.addEventListener('drop', (e) => {
    dragDepth = 0;
    split.classList.remove('lx-drop');
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    e.preventDefault();
    if (!/\.(tex|ltx|latex|txt)$/i.test(f.name)) { status.error('Only .tex, .ltx or plain-text files can be opened.'); return; }
    openFile(f);
  });

  /* ---------------- export ---------------- */
  const base = () => safeFile(fileName ? baseName(fileName) : (lastGood?.title || 'document'));
  function ensureText() { if (!getText().trim()) throw new Error('The document is empty.'); }
  async function freshRender() {
    ensureText();
    const res = await renderLatex(getText());
    if (!res.ok) throw new Error(`Fix the error first${res.error.line ? ` (line ${res.error.line})` : ''}: ${res.error.message}`);
    return res;
  }
  function saveTex() {
    try { ensureText(); download(new Blob([getText()], { type: 'text/x-tex;charset=utf-8' }), `${base()}.tex`); persist(); }
    catch (e) { status.error(errorMessage(e)); }
  }
  async function exportHtml(btn) {
    btn.disabled = true;
    try {
      status.busy('Creating HTML...');
      const res = await freshRender();
      if (!lastGood || frameKey === '') await paint(res);
      const keys = await usedFontKeys(frame.contentDocument);
      const sheets = await rawSheets(res);
      const css = { katex: await inlineFonts(sheets.katex, keys), cls: await inlineFonts(sheets.cls, keys) };
      const html = await documentHtml(res, { mode: 'export', page: pageChoice, css });
      download(new Blob([html], { type: 'text/html;charset=utf-8' }), `${base()}.html`);
      status.success('HTML saved. Fonts are embedded, so it opens offline.');
    } catch (e) { console.error(e); status.error(errorMessage(e)); } finally { btn.disabled = false; }
  }
  async function exportPdf(btn) {
    btn.disabled = true;
    try {
      status.busy('Preparing to print...');
      const res = await freshRender();
      const html = await documentHtml(res, { mode: 'print', page: pageChoice, title: base() });
      await printHtml(html, base());
      status.info('In the print dialog choose "Save as PDF" as the destination. Turn off "Headers and footers" for clean pages. The text in the PDF stays selectable.');
    } catch (e) { console.error(e); status.error(errorMessage(e)); } finally { btn.disabled = false; }
  }

  /* ---------------- start ---------------- */
  updateName();
  updateStats();
  render();
  const onHide = () => { if (persistTimer) persist(); };
  window.addEventListener('pagehide', onHide);

  return () => {
    destroyed = true;
    if (persistTimer) persist();
    clearTimeout(renderTimer);
    ro.disconnect();
    view.destroy();
    window.removeEventListener('pagehide', onHide);
    document.querySelectorAll('iframe.lx-print-frame').forEach((f) => f.remove());
  };
}
