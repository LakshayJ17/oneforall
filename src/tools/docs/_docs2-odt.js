// OpenDocument Text (ODT / flat FODT) → HTML with inline formatting.
import { openZip, parseXml, esc, mimeOf, blobToDataURL } from './_docs2-common.js';
import { sanitizeKeepStyle } from './_docs2-docui.js';

const NS = {
  office: 'urn:oasis:names:tc:opendocument:xmlns:office:1.0',
  style: 'urn:oasis:names:tc:opendocument:xmlns:style:1.0',
  text: 'urn:oasis:names:tc:opendocument:xmlns:text:1.0',
  table: 'urn:oasis:names:tc:opendocument:xmlns:table:1.0',
  draw: 'urn:oasis:names:tc:opendocument:xmlns:drawing:1.0',
  fo: 'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0',
  xlink: 'http://www.w3.org/1999/xlink',
  svg: 'urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0',
  dc: 'http://purl.org/dc/elements/1.1/',
  meta: 'urn:oasis:names:tc:opendocument:xmlns:meta:1.0',
};
const A = (el, ns, name) => (el ? el.getAttributeNS(NS[ns], name) || el.getAttribute(`${ns}:${name}`) || null : null);
const elsNS = (root, ns, name) => (root ? [...root.getElementsByTagNameNS(NS[ns], name)] : []);

/** Convert ODF lengths (cm/mm/in/pt/px) into CSS px. */
function toPx(v) {
  if (!v) return null;
  const m = /^(-?[\d.]+)\s*(cm|mm|in|pt|pc|px)?$/.exec(v.trim());
  if (!m) return null;
  const n = parseFloat(m[1]);
  return { cm: n * 37.795, mm: n * 3.7795, in: n * 96, pt: n * 1.3333, pc: n * 16, px: n }[m[2] || 'px'];
}

function collectStyles(docs) {
  const styles = new Map(); // name → {family, parent, text:{}, para:{}, listStyle}
  const lists = new Map(); // list style name → [{ordered, format}]
  for (const doc of docs) {
    if (!doc) continue;
    for (const st of elsNS(doc, 'style', 'style')) {
      const tp = elsNS(st, 'style', 'text-properties')[0];
      const pp = elsNS(st, 'style', 'paragraph-properties')[0];
      const text = {};
      if (tp) {
        const fw = A(tp, 'fo', 'font-weight'); if (fw) text.bold = fw === 'bold' || +fw >= 600;
        const fs = A(tp, 'fo', 'font-style'); if (fs) text.italic = fs === 'italic' || fs === 'oblique';
        const ul = A(tp, 'style', 'text-underline-style'); if (ul) text.underline = ul !== 'none';
        const lt = A(tp, 'style', 'text-line-through-style'); if (lt) text.strike = lt !== 'none';
        const col = A(tp, 'fo', 'color'); if (col) text.color = col;
        const bg = A(tp, 'fo', 'background-color'); if (bg && bg !== 'transparent') text.bg = bg;
        const size = A(tp, 'fo', 'font-size'); if (size && /pt$/.test(size)) text.size = size;
        const pos = A(tp, 'style', 'text-position'); if (pos) text.pos = /^super|^\d/.test(pos) && !/^-/.test(pos) ? (/^0/.test(pos) ? null : 'sup') : /^sub|^-/.test(pos) ? 'sub' : null;
        const fn = A(tp, 'style', 'font-name') || A(tp, 'fo', 'font-family'); if (fn) text.mono = /mono|courier|consol/i.test(fn);
      }
      const para = {};
      if (pp) {
        const al = A(pp, 'fo', 'text-align'); if (al) para.align = { start: 'left', end: 'right', left: 'left', right: 'right', center: 'center', justify: 'justify' }[al];
        if (A(pp, 'fo', 'break-before') === 'page') para.pageBreak = true;
        const ml = A(pp, 'fo', 'margin-left'); if (ml && toPx(ml) > 10) para.indent = toPx(ml);
      }
      styles.set(A(st, 'style', 'name'), { family: A(st, 'style', 'family'), parent: A(st, 'style', 'parent-style-name'), text, para, listStyle: A(st, 'style', 'list-style-name'), display: A(st, 'style', 'display-name') });
    }
    for (const ls of elsNS(doc, 'text', 'list-style')) {
      const levels = [];
      for (const c of ls.children) {
        const lvl = (+A(c, 'text', 'level') || 1) - 1;
        if (c.localName === 'list-level-style-number') levels[lvl] = { ordered: true, format: A(c, 'style', 'num-format') || '1' };
        else levels[lvl] = { ordered: false };
      }
      lists.set(A(ls, 'style', 'name'), levels);
    }
  }
  const resolved = new Map();
  const resolve = (name, depth = 0) => {
    if (!name || depth > 20) return { text: {}, para: {} };
    if (resolved.has(name)) return resolved.get(name);
    const s = styles.get(name);
    if (!s) return { text: {}, para: {} };
    const p = resolve(s.parent, depth + 1);
    const r = { text: { ...p.text, ...s.text }, para: { ...p.para, ...s.para }, listStyle: s.listStyle || p.listStyle, display: s.display || name, heading: /^Heading|^Title/i.test(s.display || name) ? (s.display || name) : p.heading };
    resolved.set(name, r);
    return r;
  };
  return { resolve, lists };
}

function inlineStyle(t) {
  const css = [];
  if (t.color && t.color !== '#000000') css.push(`color:${t.color}`);
  if (t.bg) css.push(`background-color:${t.bg}`);
  if (t.size) css.push(`font-size:${t.size}`);
  return css.join(';');
}

/** Parse an ODT/FODT file into { html, title, meta, notes } */
export async function parseOdt(file) {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  let content, styles, metaDoc, zip = null;
  if (head[0] === 0x50 && head[1] === 0x4b) {
    zip = await openZip(file, file.name);
    const mt = zip.file('mimetype') ? (await zip.file('mimetype').async('string')).trim() : '';
    if (mt && !/opendocument\.text/.test(mt)) {
      if (/spreadsheet/.test(mt)) throw new Error(`"${file.name}" is an OpenDocument spreadsheet (ODS). Use the Excel tools (e.g. Excel to PDF) instead.`);
      if (/presentation/.test(mt)) throw new Error(`"${file.name}" is an OpenDocument presentation (ODP), which isn't supported here.`);
    }
    if (!zip.file('content.xml')) throw new Error(`"${file.name}" is not an OpenDocument text file (content.xml is missing).`);
    content = parseXml(await zip.file('content.xml').async('string'), 'content.xml');
    styles = zip.file('styles.xml') ? parseXml(await zip.file('styles.xml').async('string'), 'styles.xml') : null;
    metaDoc = zip.file('meta.xml') ? parseXml(await zip.file('meta.xml').async('string'), 'meta.xml') : null;
  } else {
    const text = await file.text();
    if (!/office:document/.test(text.slice(0, 3000))) throw new Error(`"${file.name}" is not an OpenDocument text file.`);
    content = parseXml(text, file.name);
    styles = content;
    metaDoc = content;
  }
  const { resolve, lists } = collectStyles([styles, content]);
  const images = new Map();
  const notes = [];
  const footnotes = [];
  let warnedObjects = false;

  const imageSrc = async (href) => {
    if (!href) return null;
    if (/^data:image\//.test(href)) return href;
    if (!zip) return null;
    const p = href.replace(/^\.\//, '');
    if (images.has(p)) return images.get(p);
    const f = zip.file(p);
    if (!f) return null;
    const ext = (p.split('.').pop() || '').toLowerCase();
    if (/^(svm|wmf|emf)$/.test(ext)) { notes.push(`An image in ${ext.toUpperCase()} format was skipped (not viewable in browsers).`); return null; }
    const url = await blobToDataURL(new Blob([await f.async('uint8array')], { type: mimeOf(p) }));
    images.set(p, url);
    return url;
  };

  async function inline(node, out = []) {
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { out.push(esc(c.data.replace(/\s+/g, ' '))); continue; }
      if (c.nodeType !== 1) continue;
      const ln = c.localName;
      if (c.namespaceURI === NS.text || c.prefix === 'text') {
        if (ln === 's') { out.push('&nbsp;'.repeat(Math.max(1, +A(c, 'text', 'c') || 1)).replace(/&nbsp;$/, ' ')); continue; }
        if (ln === 'tab') { out.push('&emsp;'); continue; }
        if (ln === 'line-break') { out.push('<br>'); continue; }
        if (ln === 'soft-page-break' || ln === 'bookmark' || ln === 'bookmark-start' || ln === 'bookmark-end' || ln === 'reference-mark' || ln === 'alphabetical-index-mark') continue;
        if (ln === 'note') {
          const cit = elsNS(c, 'text', 'note-citation')[0];
          const body = elsNS(c, 'text', 'note-body')[0];
          const n = footnotes.length + 1;
          footnotes.push(body ? (await blocks(body)).join('') : '');
          out.push(`<sup>[${esc(cit ? cit.textContent : String(n))}]</sup>`);
          continue;
        }
        if (ln === 'span') {
          const st = resolve(A(c, 'text', 'style-name')).text;
          let inner = (await inline(c)).join('');
          if (!inner) continue;
          if (st.mono) inner = `<code>${inner}</code>`;
          if (st.bold) inner = `<strong>${inner}</strong>`;
          if (st.italic) inner = `<em>${inner}</em>`;
          if (st.underline) inner = `<u>${inner}</u>`;
          if (st.strike) inner = `<s>${inner}</s>`;
          if (st.pos === 'sup') inner = `<sup>${inner}</sup>`;
          if (st.pos === 'sub') inner = `<sub>${inner}</sub>`;
          const css = inlineStyle(st);
          out.push(css ? `<span style="${css}">${inner}</span>` : inner);
          continue;
        }
        if (ln === 'a') {
          const href = A(c, 'xlink', 'href') || '';
          const inner = (await inline(c)).join('');
          out.push(/^(https?:|mailto:)/i.test(href) ? `<a href="${esc(href)}">${inner}</a>` : inner);
          continue;
        }
      }
      if (ln === 'frame') {
        const img = elsNS(c, 'draw', 'image')[0];
        if (img) {
          const src = await imageSrc(A(img, 'xlink', 'href'));
          if (src) {
            const w = toPx(A(c, 'svg', 'width')), hh = toPx(A(c, 'svg', 'height'));
            const title = elsNS(c, 'svg', 'title')[0] || elsNS(c, 'svg', 'desc')[0];
            out.push(`<img src="${src}"${w ? ` width="${Math.round(w)}"` : ''}${hh ? ` height="${Math.round(hh)}"` : ''} alt="${esc(title ? title.textContent : '')}">`);
            continue;
          }
        }
        const tb = elsNS(c, 'draw', 'text-box')[0];
        if (tb) { out.push((await blocks(tb)).join('')); continue; }
        if (elsNS(c, 'draw', 'object')[0] && !warnedObjects) { notes.push('Embedded objects (charts/formulas) were skipped.'); warnedObjects = true; }
        continue;
      }
      if (ln === 'annotation' || ln === 'annotation-end' || ln === 'change' || ln === 'change-start' || ln === 'change-end') continue;
      await inline(c, out);
    }
    return out;
  }

  const pTag = async (el, tag, extra = '') => {
    const st = resolve(A(el, 'text', 'style-name'));
    const inner = (await inline(el)).join('');
    const css = [];
    if (st.para.align && st.para.align !== 'left') css.push(`text-align:${st.para.align}`);
    let body = inner;
    const t = st.text;
    if (t.bold && tag === 'p') body = `<strong>${body}</strong>`;
    if (t.italic) body = `<em>${body}</em>`;
    if (t.mono && tag === 'p') body = `<code>${body}</code>`;
    const ic = inlineStyle(t);
    if (ic && body) body = `<span style="${ic}">${body}</span>`;
    const brk = st.para.pageBreak ? '<p data-page-break="1"></p>' : '';
    return `${brk}<${tag}${css.length ? ` style="${css.join(';')}"` : ''}${extra}>${body || (tag === 'p' ? '' : '')}</${tag}>`;
  };

  async function list(el, level, inheritedStyle) {
    const styleName = A(el, 'text', 'style-name') || inheritedStyle;
    const levels = lists.get(styleName) || [];
    const ordered = !!(levels[level] && levels[level].ordered);
    const tag = ordered ? 'ol' : 'ul';
    const fmt = levels[level] && levels[level].format;
    const type = ordered && fmt && fmt !== '1' ? ` type="${esc(fmt)}"` : '';
    const items = [];
    for (const it of el.children) {
      if (it.localName !== 'list-item' && it.localName !== 'list-header') continue;
      const parts = [];
      for (const c of it.children) {
        if (c.localName === 'list') parts.push(await list(c, level + 1, styleName));
        else parts.push(...(await blocks({ childNodes: [c] })));
      }
      // Unwrap a single leading <p> so list text renders inline with the marker.
      const html = parts.join('').replace(/^<p>([\s\S]*?)<\/p>/, '$1');
      items.push(`<li>${html}</li>`);
    }
    return `<${tag}${type}>${items.join('')}</${tag}>`;
  }

  async function tableHtml(el) {
    const rows = [];
    const walkRows = async (node, head) => {
      for (const c of node.children) {
        if (c.localName === 'table-header-rows') await walkRows(c, true);
        else if (c.localName === 'table-rows' || c.localName === 'table-row-group') await walkRows(c, head);
        else if (c.localName === 'table-row') {
          const cells = [];
          for (const cell of c.children) {
            if (cell.localName === 'covered-table-cell') continue;
            if (cell.localName !== 'table-cell') continue;
            const cs = +A(cell, 'table', 'number-columns-spanned') || 1;
            const rs = +A(cell, 'table', 'number-rows-spanned') || 1;
            const tag = head ? 'th' : 'td';
            const inner = (await blocks(cell)).join('');
            const rep = Math.min(50, +A(cell, 'table', 'number-columns-repeated') || 1);
            for (let i = 0; i < rep; i++) cells.push(`<${tag}${cs > 1 ? ` colspan="${cs}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''}>${inner}</${tag}>`);
          }
          const rep = Math.min(1000, +A(c, 'table', 'number-rows-repeated') || 1);
          for (let i = 0; i < rep; i++) rows.push({ head, html: `<tr>${cells.join('')}</tr>` });
        }
      }
    };
    await walkRows(el, false);
    const head = rows.filter((r) => r.head).map((r) => r.html).join('');
    const body = rows.filter((r) => !r.head).map((r) => r.html).join('');
    return `<table>${head ? `<thead>${head}</thead>` : ''}<tbody>${body}</tbody></table>`;
  }

  async function blocks(node) {
    const out = [];
    for (const c of node.childNodes) {
      if (c.nodeType !== 1) continue;
      const ln = c.localName;
      if (ln === 'h') {
        const lvl = Math.min(6, Math.max(1, +A(c, 'text', 'outline-level') || 1));
        out.push(await pTag(c, `h${lvl}`));
      } else if (ln === 'p') {
        const st = resolve(A(c, 'text', 'style-name'));
        const m = st.heading && /Heading[ _]?(\d)/i.exec(st.heading);
        if (m) out.push(await pTag(c, `h${Math.min(6, +m[1])}`));
        else if (st.heading && /^Title/i.test(st.heading)) out.push(await pTag(c, 'h1'));
        else if (/Preformatted|Source/i.test(st.display || '')) out.push(`<pre>${(await inline(c)).join('')}</pre>`);
        else if (/Quot/i.test(st.display || '')) out.push(`<blockquote>${await pTag(c, 'p')}</blockquote>`);
        else out.push(await pTag(c, 'p'));
      } else if (ln === 'list') out.push(await list(c, 0, null));
      else if (ln === 'table') out.push(await tableHtml(c));
      else if (ln === 'section' || ln === 'index-body' || ln === 'table-of-content' || ln === 'illustration-index' || ln === 'alphabetical-index' || ln === 'bibliography' || ln === 'deletion' || ln === 'text-box') {
        if (ln === 'deletion') continue;
        out.push(...(await blocks(c)));
      } else if (ln === 'frame' || ln === 'a') out.push(`<p>${(await inline({ childNodes: [c] })).join('')}</p>`);
      else if (ln === 'index-title' || ln === 'sequence-decls' || ln === 'variable-decls' || ln === 'user-field-decls' || ln === 'tracked-changes' || ln === 'forms' || ln === 'index-source' || ln === 'table-of-content-source') {
        if (ln === 'index-title') out.push(...(await blocks(c)));
      } else out.push(...(await blocks(c)));
    }
    return out;
  }

  const body = elsNS(content, 'office', 'text')[0];
  if (!body) throw new Error(`"${file.name}" has no text body.`);
  let html = (await blocks(body)).join('\n');
  if (footnotes.length) html += `<hr><ol>${footnotes.map((f) => `<li>${f.replace(/^<p>([\s\S]*)<\/p>$/, '$1')}</li>`).join('')}</ol>`;

  const meta = [];
  let title = '';
  if (metaDoc) {
    const get = (ns, n) => { const e = elsNS(metaDoc, ns, n)[0]; return e ? e.textContent.trim() : ''; };
    title = get('dc', 'title');
    const add = (k, v) => { if (v) meta.push([k, v]); };
    add('Title', title); add('Subject', get('dc', 'subject')); add('Author', get('meta', 'initial-creator') || get('dc', 'creator'));
    add('Created', get('meta', 'creation-date').replace('T', ' ').slice(0, 16)); add('Modified', get('dc', 'date').replace('T', ' ').slice(0, 16));
    const stat = elsNS(metaDoc, 'meta', 'document-statistic')[0];
    if (stat) add('Statistics', [['page-count', 'pages'], ['word-count', 'words'], ['table-count', 'tables'], ['image-count', 'images']].map(([a, l]) => A(stat, 'meta', a) ? `${A(stat, 'meta', a)} ${l}` : '').filter(Boolean).join(' · '));
  }
  return { html: sanitizeKeepStyle(html), title, meta, notes };
}
