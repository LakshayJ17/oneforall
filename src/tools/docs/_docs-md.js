// Small HTML → Markdown (GFM) converter for document HTML (headings, inline styles, lists, tables, images, code).

const escMd = (s) => s.replace(/([\\`*_[\]#|<>])/g, '\\$1');

/**
 * Convert sanitized HTML to Markdown.
 * opts.image(img, index) → string url to use for the image (default: its src).
 */
export function htmlToMarkdown(html, { image } = {}) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  let imgIndex = 0;

  function inline(node) {
    let out = '';
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { out += escMd(c.data.replace(/\s+/g, ' ')); continue; }
      if (c.nodeType !== 1) continue;
      const tag = c.tagName;
      const inner = () => inline(c);
      switch (tag) {
        case 'STRONG': case 'B': { const t = inner(); out += t.trim() ? wrap(t, '**') : t; break; }
        case 'EM': case 'I': { const t = inner(); out += t.trim() ? wrap(t, '*') : t; break; }
        case 'S': case 'DEL': case 'STRIKE': { const t = inner(); out += t.trim() ? wrap(t, '~~') : t; break; }
        case 'CODE': { const t = c.textContent; const fence = t.includes('`') ? '``' : '`'; out += `${fence}${t}${fence}`; break; }
        case 'A': {
          const href = c.getAttribute('href');
          const t = inner();
          out += href && !href.startsWith('#') ? `[${t || href}](${href.replace(/\)/g, '%29').replace(/ /g, '%20')})` : t;
          break;
        }
        case 'IMG': {
          const src = image ? image(c, imgIndex++) : c.getAttribute('src');
          out += `![${escMd(c.getAttribute('alt') || '')}](${src})`;
          break;
        }
        case 'BR': out += '  \n'; break;
        case 'SUP': out += `<sup>${inner()}</sup>`; break;
        case 'SUB': out += `<sub>${inner()}</sub>`; break;
        default: out += inner();
      }
    }
    return out;
  }

  function wrap(t, m) {
    // Keep surrounding whitespace outside of the markers so they parse.
    const lead = t.match(/^\s*/)[0];
    const trail = t.match(/\s*$/)[0];
    return `${lead}${m}${t.trim()}${m}${trail}`;
  }

  function block(node, indent = '') {
    const parts = [];
    let buf = '';
    const flushInline = () => { if (buf.trim()) parts.push(indent + buf.trim().replace(/\n/g, `\n${indent}`)); buf = ''; };
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { buf += escMd(c.data.replace(/\s+/g, ' ')); continue; }
      if (c.nodeType !== 1) continue;
      const tag = c.tagName;
      if (/^H[1-6]$/.test(tag)) { flushInline(); const t = inline(c).trim(); if (t) parts.push(`${indent}${'#'.repeat(+tag[1])} ${t}`); }
      else if (tag === 'P' || tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE') {
        flushInline();
        if (c.querySelector(':scope > p, :scope > div, :scope > ul, :scope > ol, :scope > table, :scope > h1, :scope > h2, :scope > h3, :scope > pre, :scope > blockquote')) parts.push(block(c, indent));
        else { const t = inline(c).trim(); if (t) parts.push(indent + t.replace(/\n/g, `\n${indent}`)); }
      } else if (tag === 'UL' || tag === 'OL') { flushInline(); parts.push(list(c, indent)); }
      else if (tag === 'BLOCKQUOTE') { flushInline(); parts.push(block(c, '').split('\n').map((l) => `${indent}> ${l}`.trimEnd()).join('\n')); }
      else if (tag === 'PRE') { flushInline(); const t = c.textContent.replace(/\n$/, ''); parts.push(`${indent}\`\`\`\n${t.split('\n').map((l) => indent + l).join('\n')}\n${indent}\`\`\``); }
      else if (tag === 'HR') { flushInline(); parts.push(`${indent}---`); }
      else if (tag === 'TABLE') { flushInline(); parts.push(table(c, indent)); }
      else buf += inline({ childNodes: [c] });
    }
    flushInline();
    return parts.filter(Boolean).join('\n\n');
  }

  function list(el, indent) {
    const ordered = el.tagName === 'OL';
    let n = parseInt(el.getAttribute('start') || '1', 10) || 1;
    const lines = [];
    for (const li of el.children) {
      if (li.tagName !== 'LI') continue;
      const marker = ordered ? `${n++}.` : '-';
      const pad = ' '.repeat(marker.length + 1);
      // Inline content first, nested lists after.
      const nested = [...li.children].filter((x) => x.tagName === 'UL' || x.tagName === 'OL');
      const clone = li.cloneNode(true);
      clone.querySelectorAll(':scope > ul, :scope > ol').forEach((x) => x.remove());
      const text = block(clone, '').replace(/\n\n+/g, '\n').split('\n').map((l, i) => (i ? indent + pad + l : l)).join('\n');
      lines.push(`${indent}${marker} ${text}`);
      for (const sub of nested) lines.push(list(sub, indent + pad));
    }
    return lines.join('\n');
  }

  function table(el, indent) {
    const rows = [...el.querySelectorAll('tr')].filter((tr) => tr.closest('table') === el);
    if (!rows.length) return '';
    const grid = rows.map((tr) => [...tr.children].filter((c) => /^T[HD]$/.test(c.tagName)).flatMap((c) => {
      const t = inline(c).replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim();
      const span = Math.max(1, parseInt(c.getAttribute('colspan') || '1', 10) || 1);
      return [t, ...Array(span - 1).fill('')];
    }));
    const cols = Math.max(...grid.map((r) => r.length));
    const norm = grid.map((r) => [...r, ...Array(cols - r.length).fill('')]);
    const line = (r) => `${indent}| ${r.join(' | ')} |`;
    return [line(norm[0]), `${indent}|${' --- |'.repeat(cols)}`, ...norm.slice(1).map(line)].join('\n');
  }

  return block(tpl.content).replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** Decode a data: URI into { blob, ext }. */
export function dataUriToBlob(uri) {
  const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(uri);
  if (!m) return null;
  const mime = m[1];
  const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/bmp': 'bmp', 'image/svg+xml': 'svg', 'image/tiff': 'tiff', 'image/x-emf': 'emf', 'image/x-wmf': 'wmf' })[mime] || 'bin';
  return { blob: new Blob([bytes], { type: mime }), ext };
}
