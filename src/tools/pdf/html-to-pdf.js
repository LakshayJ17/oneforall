// HTML to PDF: paste HTML or open an .html file; rendered with the shared HTML→PDF engine (selectable text).
import DOMPurify from 'dompurify';
import { h, button, createStatus, errorMessage, results, field, select, segmented, baseName } from '../../ui.js';
import { htmlToPdf, printHtml, PAGE_SIZES } from '../docs/_docs-htmlpdf.js';
import { group } from './_pdf1-place.js';
import { nn } from './_pdf3-common.js';

const SAMPLE = `<h1>Quarterly report</h1>
<p>This is <strong>HTML</strong> converted to a <em>PDF</em> right in your browser.</p>
<style>
  .box { border: 1px solid #c7c7d1; background: #f4f4fb; padding: 10px 14px; border-radius: 6px; }
  table { width: 100%; }
</style>
<div class="box">Inline &lt;style&gt; blocks and style="" attributes are supported.</div>
<h2>Results</h2>
<table>
  <tr><th>Region</th><th>Revenue</th></tr>
  <tr><td>North</td><td>$12,400</td></tr>
  <tr><td>South</td><td>$9,850</td></tr>
</table>
<ul><li>Lists</li><li>Links: <a href="https://example.com">example.com</a></li></ul>`;

export async function mount(root) {
  const opts = { page: 'a4', landscape: false, margin: 15, font: 'sans' };
  const status = createStatus();
  const out = h('div', {});
  const editor = h('textarea', { class: 'textarea', spellcheck: 'false', 'aria-label': 'HTML code', placeholder: '<h1>Hello</h1>\n<p>Paste HTML here...</p>' });
  const saved = sessionStorage.getItem('ofa-html2pdf');
  editor.value = saved ?? SAMPLE;
  const frame = h('iframe', { class: 'p3-html-preview', title: 'Preview', sandbox: '' });
  let timer = 0;
  const refresh = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      sessionStorage.setItem('ofa-html2pdf', editor.value);
      const { html, css } = prepare(editor.value);
      frame.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{font-family:${opts.font === 'serif' ? "'Times New Roman',serif" : 'Helvetica,Arial,sans-serif'};margin:16px;color:#111} img{max-width:100%} table{border-collapse:collapse} th,td{border:1px solid #9a9aa6;padding:4px 8px}</style><style>${css}</style></head><body>${html}</body></html>`;
    }, 250);
  };
  editor.addEventListener('input', refresh);

  const fileInput = h('input', { type: 'file', accept: '.html,.htm,text/html', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    editor.value = await f.text();
    nameBase = baseName(f.name);
    refresh();
  } });
  let nameBase = 'document';

  const makeBtn = button('Convert to PDF', convert, { variant: 'primary', iconName: 'FileDown', class: 'btn btn-primary btn-lg' });
  root.append(h('div', { class: 'tool-work' },
    h('div', { class: 'p3-bar' },
      button('Open .html file', () => fileInput.click(), { variant: 'secondary', iconName: 'FolderOpen' }),
      button('Load example', () => { editor.value = SAMPLE; refresh(); }, { variant: 'ghost', iconName: 'Sparkles' }),
      button('Clear', () => { editor.value = ''; refresh(); }, { variant: 'ghost', iconName: 'Trash2' }),
      fileInput),
    h('p', { class: 'note' }, 'Paste HTML or open a saved .html file. Inline styles and <style> blocks are applied. Web addresses can\'t be converted directly: browsers block pages from reading other websites (CORS). To convert a live page, open it and use your browser\'s "Save page as... HTML", then open the file here. Scripts are removed, and external images may not load for the same reason.'),
    h('div', { class: 'p3-html-grid' },
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'HTML'), editor),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Preview'), frame)),
    h('div', { class: 'work-grid' },
      h('div', { class: 'opts work-files' }, h('div', {},
        h('div', { class: 'grid2' },
          field('Page size', select(Object.entries(PAGE_SIZES).map(([k, v]) => [k, v.label]), opts.page, (v) => { opts.page = v; })),
          field('Margins', select([[10, 'Narrow (10 mm)'], [15, 'Normal (15 mm)'], [25, 'Wide (25 mm)']], opts.margin, (v) => { opts.margin = +v; }))),
        h('div', { class: 'grid2' },
          group('Orientation', segmented([['p', 'Portrait'], ['l', 'Landscape']], 'p', (v) => { opts.landscape = v === 'l'; })),
          group('Default font', segmented([['sans', 'Sans-serif'], ['serif', 'Serif']], opts.font, (v) => { opts.font = v; refresh(); }))))),
      h('div', { class: 'work-side' },
        h('div', { class: 'run-row' }, makeBtn),
        button('Print / Save as PDF instead', () => { const { html, css } = prepare(editor.value); printHtml(`<style>${scopeCss(css)}</style>${html}`, { page: pageOf(opts), marginMm: opts.margin, font: opts.font }); }, { variant: 'ghost', iconName: 'Printer' }),
        h('p', { class: 'muted small' }, 'Use Print if your page uses non-Latin scripts, web fonts or complex layouts.'),
        status.el)),
    out));
  refresh();

  async function convert() {
    out.replaceChildren();
    const { html, css } = prepare(editor.value);
    if (!html.trim() && !css.trim()) { status.error('Paste some HTML first.'); return; }
    makeBtn.disabled = true;
    status.busy('Laying out pages...');
    try {
      const body = `${css ? `<style>${scopeCss(css)}</style>` : ''}${html}`;
      const res = await htmlToPdf(body, { page: pageOf(opts), landscape: opts.landscape, marginMm: opts.margin, font: opts.font, title: nameBase, onProgress: (f) => status.progress(f, 'Building PDF...') });
      status.clear();
      out.replaceChildren(...nn(
        res.unsupported ? h('p', { class: 'note warn' }, `${res.unsupported} character(s) such as "${res.samples.join(' ')}" can't be shown with standard PDF fonts and appear as "?". Use "Print / Save as PDF" to keep them.`) : null,
        results([{ name: `${nameBase}.pdf`, blob: res.blob, note: `${res.pages} page${res.pages === 1 ? '' : 's'}` }], { title: 'Your PDF is ready' })));
      out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) {
      console.warn(e);
      status.error(errorMessage(e));
    } finally {
      makeBtn.disabled = false;
    }
  }
}

const pageOf = (o) => PAGE_SIZES[o.page] || PAGE_SIZES.a4;

/** Split <style> blocks from the markup and sanitize the markup (style attributes allowed, scripts removed). */
function prepare(src) {
  const css = [];
  const withoutStyles = String(src).replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_, c) => { css.push(c); return ''; });
  const html = DOMPurify.sanitize(withoutStyles, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['form', 'input', 'button', 'textarea', 'select', 'iframe', 'object', 'embed', 'video', 'audio', 'source', 'link', 'meta', 'base', 'script', 'noscript'],
    WHOLE_DOCUMENT: false,
  });
  // Drop @import and external url() references (they can't be fetched, and shouldn't leak requests).
  const cleanCss = css.join('\n').replace(/@import[^;]*;/gi, '').replace(/url\(\s*(['"]?)(?!data:)[^)]*\1\s*\)/gi, 'none').replace(/<\/?\s*style/gi, '');
  return { html, css: cleanCss };
}

/** Scope user CSS to the document container so it can't restyle the app; html/body selectors map to the container. */
function scopeCss(css) {
  const out = [];
  // Handle top-level rules and @media blocks (one level deep).
  const scopeSelectors = (sel) => sel.split(',').map((s) => {
    const t = s.trim();
    if (!t) return '';
    if (/^(html|body|:root)$/i.test(t)) return '.ofa-doc';
    return `.ofa-doc ${t.replace(/^(html|body|:root)\s+/i, '')}`;
  }).filter(Boolean).join(', ');
  const re = /([^{}]+)\{([^{}]*)\}|(@media[^{]+)\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g;
  let m;
  while ((m = re.exec(css))) {
    if (m[1] != null) {
      const sel = m[1].trim();
      if (sel.startsWith('@')) continue; // @font-face, @page, etc.
      out.push(`${scopeSelectors(sel)} {${m[2]}}`);
    } else if (/print/i.test(m[3]) || /screen/i.test(m[3]) === false) {
      out.push(scopeCss(m[4]));
    }
  }
  return out.join('\n');
}
