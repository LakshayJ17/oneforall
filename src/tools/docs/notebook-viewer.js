// Jupyter Notebook Viewer: render .ipynb (nbformat 3 and 4) with math and highlighted code, convert to HTML, PDF,
// Markdown or a script, or save a copy without outputs. Several notebooks can be converted in one go.
import { h, field, select, checkbox, button, dropzone, results, createStatus, errorMessage, presetStore, uniqueNamer } from '../../ui.js';
import { baseOf, safeName, presetTo, statGrid, yieldUI, put } from './_files-common.js';
import { parseNotebook, ensureLibs, renderNotebook, notebookHtml, notebookScript, notebookMarkdown, stripOutputs } from './_files-nb.js';

const FORMATS = [['html', 'HTML page'], ['pdf', 'PDF'], ['md', 'Markdown'], ['py', 'Script (.py / .r / ...)'], ['ipynb', 'Notebook without outputs (.ipynb)']];

export async function mount(root) {
  const status = createStatus();
  const main = h('div', { class: 'fx-wrap' }); const out = h('div', {});
  const o = { to: presetTo(presetStore, FORMATS.map((f) => f[0]), 'html'), code: true, outputs: true };
  let books = []; let cur = 0; let allowRemote = false;

  const add = async (files) => {
    status.busy('Opening...');
    const bad = [];
    try { await ensureLibs(); } catch (e) { status.error(errorMessage(e)); return; }
    for (const file of files) {
      try { const text = await file.text(); books.push({ file, nb: parseNotebook(text) }); } catch (e) { bad.push(`${file.name}: ${errorMessage(e)}`); }
    }
    if (bad.length) status.error(bad.join(' ')); else status.clear();
    if (books.length) render();
  };
  const dz = dropzone({ accept: '.ipynb,application/x-ipynb+json,application/json', multiple: true, label: 'Drop Jupyter notebooks (.ipynb)', hint: 'Notebooks from Jupyter, JupyterLab, Google Colab, Kaggle or VS Code. Nothing is run: outputs are shown as saved.', onFiles: add });

  const convert = async (list) => {
    try {
      const uniq = uniqueNamer(); const items = [];
      for (const [i, b] of list.entries()) {
        const base = safeName(baseOf(b.file.name), 'notebook'); const nb = b.nb;
        if (list.length > 1) status.progress(i / list.length, `Converting ${i + 1} of ${list.length}...`); else status.busy('Converting...');
        if (o.to === 'html') items.push({ name: uniq(`${base}.html`), blob: new Blob([notebookHtml(nb, base, o)], { type: 'text/html;charset=utf-8' }) });
        else if (o.to === 'md') items.push({ name: uniq(`${base}.md`), blob: new Blob([await notebookMarkdown(nb, o)], { type: 'text/markdown;charset=utf-8' }) });
        else if (o.to === 'py') items.push({ name: uniq(`${base}${nb.ext}`), blob: new Blob([notebookScript(nb)], { type: 'text/plain;charset=utf-8' }), note: `${nb.cells.filter((c) => c.type === 'code').length} code cells` });
        else if (o.to === 'ipynb') items.push({ name: uniq(`${base}${/clean|stripped/i.test(base) ? '' : '-clean'}.ipynb`), blob: new Blob([stripOutputs(nb)], { type: 'application/x-ipynb+json' }), note: `outputs removed${nb.major < 4 ? ' · upgraded to nbformat 4' : ''}` });
        else {
          const { bestPdf } = await import('./_files-pdf.js');
          const html = renderNotebook(nb, { ...o, mode: 'screen', stats: { allowRemote: false } });
          const hasMath = nb.cells.some((c) => /\$|\\\(|\\\[|\\begin\{/.test(c.source) || c.outputs.some((x) => x.data && x.data['text/latex']));
          const r = await bestPdf(html, { title: base, force: hasMath, css: NB_PDF_CSS, fontSizePt: 10, marginMm: 14, onProgress: list.length > 1 ? null : (f) => status.progress(f, 'Building PDF...') });
          items.push({ name: uniq(`${base}.pdf`), blob: r.blob, note: `${r.pages} page${r.pages === 1 ? '' : 's'}${r.raster ? ' · pages saved as images so math and every character show exactly' : ''}` });
        }
        await yieldUI();
      }
      status.clear();
      put(out, results(items, { title: items.length === 1 ? 'Your file is ready' : `${items.length} files ready`, zipName: `notebooks-${o.to}.zip` }));
      out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch (e) { status.error(errorMessage(e)); }
  };

  function render() {
    const b = books[cur]; const nb = b.nb;
    const stats = { allowRemote };
    const view = h('div', { class: 'fx-nb' });
    view.innerHTML = renderNotebook(nb, { code: o.code, outputs: o.outputs, mode: 'screen', stats });
    const nCode = nb.cells.filter((c) => c.type === 'code').length;
    const nOut = nb.cells.reduce((s, c) => s + c.outputs.length, 0);
    const errs = nb.cells.reduce((s, c) => s + c.outputs.filter((x) => x.output_type === 'error').length, 0);
    put(main, 
      h('div', { class: 'fx-panel fx-row' },
        books.length > 1 ? h('div', { class: 'fx-grow' }, select(books.map((x, i) => [String(i), x.file.name]), String(cur), (v) => { cur = +v; out.replaceChildren(); render(); })) : h('strong', { class: 'fx-grow', style: { overflowWrap: 'anywhere' } }, b.file.name),
        dropzone({ accept: '.ipynb,application/json', multiple: true, compact: true, label: 'Add notebooks', onFiles: add }),
        button('Start over', () => { books = []; cur = 0; out.replaceChildren(); status.clear(); put(main, dz); }, { variant: 'ghost', iconName: 'RotateCcw' })),
      statGrid([['Cells', String(nb.cells.length)], ['Code cells', String(nCode)], ['Outputs', String(nOut)], ['Kernel', nb.kernel], ['Format', `nbformat ${nb.nbformat}`], ...(errs ? [['Errors in outputs', String(errs)]] : [])]),
      h('div', { class: 'fx-panel' },
        h('div', { class: 'grid2' },
          field('Convert to', select(FORMATS, o.to, (v) => { o.to = v; render(); })),
          h('div', { class: 'stack' },
            o.to === 'py' || o.to === 'ipynb' ? h('p', { class: 'small muted' }, o.to === 'py' ? 'Cells are separated with "# %%" markers, which VS Code, Spyder, PyCharm and Jupytext understand. Markdown becomes comments; IPython magics are commented out.' : 'Outputs and execution counts are removed; code, markdown and metadata are kept. Handy before committing to Git or sharing.')
              : h('div', { class: 'stack' }, checkbox('Include code', o.code, (v) => { o.code = v; render(); }), checkbox('Include outputs', o.outputs, (v) => { o.outputs = v; render(); })))),
        h('div', { class: 'fx-row', style: { marginTop: '12px' } },
          button(books.length > 1 ? 'Convert this notebook' : 'Convert', () => convert([b]), { variant: 'primary', iconName: 'Zap' }),
          books.length > 1 ? button(`Convert all ${books.length}`, () => convert(books), { variant: 'secondary', iconName: 'Files' }) : null)),
      stats.blocked && !allowRemote ? h('div', { class: 'note' }, `${stats.blocked} image${stats.blocked === 1 ? '' : 's'} from the internet not loaded, to keep your notebook private. `, h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { allowRemote = true; render(); } }, 'Load them')) : null,
      view);
  }
  main.append(dz);
  root.append(main, status.el, out);
}

const NB_PDF_CSS = `.fx-raster .fx-cell{margin:0 0 12px}.fx-raster .fx-in{display:flex;gap:6px}.fx-raster .fx-prompt{color:#3a5ccc;font:11px/2 ui-monospace,Menlo,monospace;min-width:40px;text-align:right}
.fx-raster pre{margin:0;white-space:pre-wrap;font:12px/1.45 ui-monospace,Menlo,Consolas,monospace}.fx-raster .fx-code{flex:1;background:#f6f7f9;border:1px solid #e2e4e8;border-radius:5px;padding:8px 10px}
.fx-raster .fx-outs{margin:5px 0 0 46px}.fx-raster .fx-out-error{background:#fdf0f0;padding:6px 8px}.fx-raster table{font-size:12px}.fx-raster th,.fx-raster td{border:1px solid #d9dce1;padding:3px 6px;text-align:right}
.fx-raster .fx-math{margin:8px 0}.fx-raster .hljs-keyword,.fx-raster .hljs-built_in{color:#8a2bb3}.fx-raster .hljs-string{color:#1b7f3b}.fx-raster .hljs-number{color:#b35c00}.fx-raster .hljs-comment{color:#6b7280}.fx-raster .hljs-title{color:#1f5fbf}
.fx-raster .a-red{color:#c4262e}.fx-raster .a-green{color:#1b7f3b}.fx-raster .a-yellow{color:#9a6a00}.fx-raster .a-blue{color:#1f5fbf}.fx-raster .a-cyan{color:#0e7c86}.fx-raster .a-magenta{color:#a1339d}.fx-raster .a-bold{font-weight:700}`;
