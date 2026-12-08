// Sanitized HTML → DOCX (docx library). Used by Markdown/HTML/Text→Word, ODT and RTF converters.
// Handles headings, paragraphs (alignment), bold/italic/underline/strike/code/sup/sub/highlight/colour,
// links, nested ordered/unordered lists (restart per list), tables (colspan/rowspan, header shading),
// blockquotes, code blocks, horizontal rules, line breaks, page breaks and images (data:/blob: URLs).

export const DOCX_PAGES = {
  a4: { label: 'A4', w: 210, h: 297 },
  letter: { label: 'Letter', w: 215.9, h: 279.4 },
  legal: { label: 'Legal', w: 215.9, h: 355.6 },
  a5: { label: 'A5', w: 148, h: 210 },
};
export const DOCX_FONTS = ['Calibri', 'Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Cambria', 'Garamond', 'Verdana', 'Courier New'];

const MONO = 'Courier New';

function cssColorToHex(c) {
  if (!c) return null;
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  if (m) { let x = m[1]; if (x.length === 3) x = x.split('').map((ch) => ch + ch).join(''); return x.toUpperCase(); }
  const r = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(c);
  if (r) return [r[1], r[2], r[3]].map((v) => (+v).toString(16).padStart(2, '0')).join('').toUpperCase();
  return null;
}

/** Load an <img> source into {type, data, width, height}. Converts formats docx can't embed to PNG. */
async function imageData(src, maxWpx) {
  const img = new Image();
  img.decoding = 'async';
  const ok = await new Promise((res) => { img.onload = () => res(true); img.onerror = () => res(false); img.src = src; });
  if (!ok || !img.naturalWidth) return null;
  let type = null;
  let data = null;
  const m = /^data:image\/(png|jpe?g|gif|bmp)[;,]/i.exec(src);
  if (m) {
    type = m[1].toLowerCase().startsWith('jp') ? 'jpg' : m[1].toLowerCase();
    data = Uint8Array.from(atob(src.slice(src.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  } else if (/^blob:/.test(src)) {
    const blob = await (await fetch(src)).blob();
    const t = blob.type;
    if (/png|jpe?g|gif|bmp/.test(t)) { type = /jpe?g/.test(t) ? 'jpg' : t.split('/')[1]; data = new Uint8Array(await blob.arrayBuffer()); }
  }
  if (!data) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    const b = await new Promise((r) => c.toBlob(r, 'image/png'));
    if (!b) return null;
    type = 'png'; data = new Uint8Array(await b.arrayBuffer());
  }
  return { type, data, width: img.naturalWidth, height: img.naturalHeight };
}

/**
 * Convert sanitized HTML into a DOCX Blob.
 * opts: { page: 'a4'|'letter'|..., landscape, marginMm, font, sizePt, title, author }
 */
export async function htmlToDocx(html, { page = 'a4', landscape = false, marginMm = 25, font = 'Calibri', sizePt = 11, title = 'Document', author = '' } = {}) {
  const docx = await import('docx');
  const { Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, ExternalHyperlink, HeadingLevel, AlignmentType, LevelFormat, BorderStyle, ShadingType, WidthType, PageOrientation, convertMillimetersToTwip, PageBreak, VerticalAlign } = docx;
  const pg = DOCX_PAGES[page] || DOCX_PAGES.a4;
  const pw = landscape ? Math.max(pg.w, pg.h) : Math.min(pg.w, pg.h);
  const ph = landscape ? Math.min(pg.w, pg.h) : Math.max(pg.w, pg.h);
  const contentWmm = pw - marginMm * 2;
  const contentWpx = (contentWmm / 25.4) * 96;

  const tpl = document.createElement('template');
  tpl.innerHTML = html;

  let listInstance = 0;
  const HEAD = { H1: HeadingLevel.HEADING_1, H2: HeadingLevel.HEADING_2, H3: HeadingLevel.HEADING_3, H4: HeadingLevel.HEADING_4, H5: HeadingLevel.HEADING_5, H6: HeadingLevel.HEADING_6 };
  const ALIGN = { center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED, left: AlignmentType.LEFT };
  const alignOf = (el) => {
    const a = (el.getAttribute && (el.getAttribute('align') || (el.style && el.style.textAlign))) || '';
    return ALIGN[a.toLowerCase()] || undefined;
  };

  // ---- inline content → runs ----
  async function inlines(node, fmt, out, pre) {
    for (const c of node.childNodes) {
      if (c.nodeType === 3) {
        let t = c.data;
        if (!pre) t = t.replace(/[\s ]+/g, (m) => (m.includes(' ') && !/\s/.test(m.replace(/ /g, '')) ? m : ' '));
        if (!t) continue;
        if (pre) {
          const lines = t.split('\n');
          lines.forEach((ln, i) => { out.push(new TextRun({ text: ln, ...fmt, break: i > 0 ? 1 : undefined })); });
        } else out.push(new TextRun({ text: t, ...fmt }));
        continue;
      }
      if (c.nodeType !== 1) continue;
      const tag = c.tagName;
      const f = { ...fmt };
      if (tag === 'STRONG' || tag === 'B') f.bold = true;
      else if (tag === 'EM' || tag === 'I' || tag === 'CITE' || tag === 'DFN') f.italics = true;
      else if (tag === 'U' || tag === 'INS') f.underline = {};
      else if (tag === 'S' || tag === 'DEL' || tag === 'STRIKE') f.strike = true;
      else if (tag === 'SUP') f.superScript = true;
      else if (tag === 'SUB') f.subScript = true;
      else if (tag === 'MARK') f.highlight = 'yellow';
      else if (tag === 'CODE' || tag === 'KBD' || tag === 'SAMP' || tag === 'TT') { f.font = MONO; if (!pre) f.shading = { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F1F5' }; }
      else if (tag === 'SMALL') f.size = Math.round(sizePt * 2 * 0.85);
      if (c.style) {
        const col = cssColorToHex(c.style.color);
        if (col) f.color = col;
        if (/bold|[6-9]00/.test(c.style.fontWeight || '')) f.bold = true;
        if (c.style.fontStyle === 'italic') f.italics = true;
        if (/underline/.test(c.style.textDecoration || '')) f.underline = {};
        if (/line-through/.test(c.style.textDecoration || '')) f.strike = true;
        if (c.style.fontSize && /pt$/.test(c.style.fontSize)) f.size = Math.round(parseFloat(c.style.fontSize) * 2);
        else if (c.style.fontSize && /(%|em)$/.test(c.style.fontSize)) f.size = Math.round((fmt.size || sizePt * 2) * parseFloat(c.style.fontSize) / (/%$/.test(c.style.fontSize) ? 100 : 1));
      }
      if (tag === 'BR') { out.push(new TextRun({ text: '', break: 1, ...fmt })); continue; }
      if (tag === 'IMG') {
        const im = await imageData(c.getAttribute('src') || '', contentWpx).catch(() => null);
        if (im) {
          let w = +c.getAttribute('width') || im.width;
          let hgt = +c.getAttribute('height') || Math.round(im.height * (w / im.width));
          if (w > contentWpx) { hgt = Math.round(hgt * (contentWpx / w)); w = Math.round(contentWpx); }
          out.push(new ImageRun({ type: im.type, data: im.data, transformation: { width: w, height: hgt }, altText: { name: 'image', description: c.getAttribute('alt') || '', title: c.getAttribute('title') || '' } }));
        } else if (c.getAttribute('alt')) out.push(new TextRun({ text: `[${c.getAttribute('alt')}]`, ...fmt }));
        continue;
      }
      if (tag === 'A' && /^(https?:|mailto:)/i.test(c.getAttribute('href') || '')) {
        const kids = [];
        await inlines(c, { ...f, style: 'Hyperlink' }, kids, pre);
        if (kids.length) out.push(new ExternalHyperlink({ link: c.getAttribute('href'), children: kids }));
        continue;
      }
      if (tag === 'INPUT' && c.type === 'checkbox') { out.push(new TextRun({ text: c.checked ? '☑ ' : '☐ ', ...fmt })); continue; }
      await inlines(c, f, out, pre);
    }
    return out;
  }

  const BLOCK = /^(P|DIV|H[1-6]|UL|OL|LI|TABLE|BLOCKQUOTE|PRE|HR|SECTION|ARTICLE|HEADER|FOOTER|MAIN|ASIDE|NAV|FIGURE|FIGCAPTION|DL|DT|DD|ADDRESS|DETAILS|SUMMARY|CENTER)$/;
  const isBlock = (n) => n.nodeType === 1 && BLOCK.test(n.tagName);

  // ---- blocks ----
  async function blocks(node, ctx, out) {
    let pending = null; // loose inline content between blocks
    const flushPending = async () => {
      if (!pending) return;
      const runs = await inlines(pending, {}, [], ctx.pre);
      pending = null;
      if (runs.length) out.push(new Paragraph({ children: runs, ...paraCtx(ctx) }));
    };
    for (const c of node.childNodes) {
      if (!isBlock(c)) {
        if (c.nodeType === 3 && !c.data.trim() && !pending) continue;
        if (!pending) pending = document.createElement('span');
        pending.append(c.cloneNode(true));
        continue;
      }
      await flushPending();
      await block(c, ctx, out);
    }
    await flushPending();
    return out;
  }

  function paraCtx(ctx, extra = {}) {
    const o = { ...extra };
    if (ctx.quote) { o.indent = { left: 567 * ctx.quote }; o.border = { left: { style: BorderStyle.SINGLE, size: 12, color: 'C8C8D4', space: 8 } }; }
    if (ctx.list) { o.numbering = { reference: ctx.list.ordered ? 'ofa-ol' : 'ofa-ul', level: Math.min(8, ctx.list.level), instance: ctx.list.instance }; }
    if (ctx.align) o.alignment = ctx.align;
    return o;
  }

  async function block(el, ctx, out) {
    const tag = el.tagName;
    if (HEAD[tag]) {
      const runs = await inlines(el, {}, [], false);
      out.push(new Paragraph({ heading: HEAD[tag], children: runs, alignment: alignOf(el), keepNext: true }));
      return;
    }
    if (tag === 'P' || tag === 'ADDRESS' || tag === 'DT' || tag === 'SUMMARY' || tag === 'FIGCAPTION') {
      if (el.getAttribute('data-page-break') === '1') { out.push(new Paragraph({ children: [new PageBreak()] })); return; }
      const runs = await inlines(el, tag === 'DT' ? { bold: true } : tag === 'FIGCAPTION' ? { italics: true } : {}, [], false);
      if (!runs.length && !ctx.list) { out.push(new Paragraph({ children: [] })); return; }
      out.push(new Paragraph({ children: runs, ...paraCtx(ctx, { alignment: alignOf(el) || ctx.align }) }));
      return;
    }
    if (tag === 'DD') { const sub = []; await blocks(el, { ...ctx, quote: (ctx.quote || 0) + 1 }, sub); out.push(...sub); return; }
    if (tag === 'HR') { out.push(new Paragraph({ children: [], border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'B4B4C0', space: 1 } } })); return; }
    if (tag === 'PRE') {
      const runs = await inlines(el, { font: MONO, size: Math.round(sizePt * 2 * 0.9) }, [], true);
      out.push(new Paragraph({ children: runs, shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F4F4F7' }, border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'E0E0E8', space: 4 }, bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E0E0E8', space: 4 }, left: { style: BorderStyle.SINGLE, size: 4, color: 'E0E0E8', space: 4 }, right: { style: BorderStyle.SINGLE, size: 4, color: 'E0E0E8', space: 4 } }, ...paraCtx(ctx) }));
      return;
    }
    if (tag === 'BLOCKQUOTE') { await blocks(el, { ...ctx, quote: (ctx.quote || 0) + 1 }, out); return; }
    if (tag === 'CENTER') { await blocks(el, { ...ctx, align: AlignmentType.CENTER }, out); return; }
    if (tag === 'UL' || tag === 'OL') {
      const level = ctx.list ? ctx.list.level + 1 : 0;
      const instance = ++listInstance;
      const lctx = { ...ctx, list: { ordered: tag === 'OL', level, instance } };
      for (const li of el.children) {
        if (li.tagName !== 'LI') { await block(li, lctx, out); continue; }
        // First paragraph of the item carries the number/bullet; nested blocks follow.
        const inlinePart = document.createElement('span');
        const rest = [];
        let seenBlock = false;
        for (const n of li.childNodes) {
          if (!seenBlock && !isBlock(n)) inlinePart.append(n.cloneNode(true));
          else { seenBlock = true; rest.push(n); }
        }
        let firstDone = false;
        if (inlinePart.textContent.trim() || inlinePart.querySelector('img')) {
          out.push(new Paragraph({ children: await inlines(inlinePart, {}, [], false), ...paraCtx(lctx) }));
          firstDone = true;
        }
        for (const n of rest) {
          if (n.nodeType !== 1) continue;
          if (!firstDone && (n.tagName === 'P' || HEAD[n.tagName])) {
            out.push(new Paragraph({ children: await inlines(n, {}, [], false), ...paraCtx(lctx) }));
            firstDone = true;
          } else if (n.tagName === 'UL' || n.tagName === 'OL') await block(n, lctx, out);
          else {
            const sub = [];
            await block(n, { ...ctx, quote: ((ctx.quote || 0) + level + 1) }, sub);
            out.push(...sub);
          }
        }
        if (!firstDone) out.push(new Paragraph({ children: [], ...paraCtx(lctx) }));
      }
      return;
    }
    if (tag === 'TABLE') { out.push(await table(el, ctx)); out.push(new Paragraph({ children: [] })); return; }
    // Generic containers.
    await blocks(el, { ...ctx, align: alignOf(el) || ctx.align }, out);
  }

  async function table(el, ctx) {
    const rows = [...el.querySelectorAll(':scope > tr, :scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr')];
    const maxCols = Math.max(1, ...rows.map((r) => [...r.children].reduce((s, c) => s + (+c.getAttribute('colspan') || 1), 0)));
    const border = { style: BorderStyle.SINGLE, size: 4, color: '9A9AA6' };
    const borders = { top: border, bottom: border, left: border, right: border };
    const tRows = [];
    for (const r of rows) {
      const cells = [];
      for (const cell of r.children) {
        if (!/^T[HD]$/.test(cell.tagName)) continue;
        const isHead = cell.tagName === 'TH' || r.parentElement.tagName === 'THEAD';
        const kids = [];
        const hasBlocks = [...cell.childNodes].some(isBlock);
        if (hasBlocks) await blocks(cell, { align: alignOf(cell) }, kids);
        else {
          const runs = await inlines(cell, isHead ? { bold: true } : {}, [], false);
          kids.push(new Paragraph({ children: runs, alignment: alignOf(cell) }));
        }
        if (!kids.length) kids.push(new Paragraph({ children: [] }));
        cells.push(new TableCell({
          children: kids, borders,
          columnSpan: +cell.getAttribute('colspan') > 1 ? +cell.getAttribute('colspan') : undefined,
          rowSpan: +cell.getAttribute('rowspan') > 1 ? +cell.getAttribute('rowspan') : undefined,
          shading: isHead ? { type: ShadingType.CLEAR, color: 'auto', fill: 'EEEEF3' } : undefined,
          margins: { top: 60, bottom: 60, left: 100, right: 100 },
          verticalAlign: VerticalAlign.TOP,
        }));
      }
      if (cells.length) tRows.push(new TableRow(r.parentElement.tagName === 'THEAD' ? { children: cells, tableHeader: true } : { children: cells }));
    }
    if (!tRows.length) return new Paragraph({ children: [] });
    const tw = convertMillimetersToTwip(contentWmm) - (ctx.quote ? 567 * ctx.quote : 0);
    return new Table({ rows: tRows, width: { size: tw, type: WidthType.DXA }, columnWidths: Array.from({ length: maxCols }, () => Math.floor(tw / maxCols)), indent: ctx.quote ? { size: 567 * ctx.quote, type: WidthType.DXA } : undefined });
  }

  const children = await blocks(tpl.content, {}, []);
  if (!children.length) children.push(new Paragraph({ children: [] }));

  const bulletChars = ['•', '◦', '▪', '•', '◦', '▪', '•', '◦', '▪'];
  const olFormats = [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN, LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN, LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN];
  const doc = new Document({
    creator: author || 'OneForAll', title, description: 'Created with OneForAll',
    styles: {
      default: { document: { run: { font, size: Math.round(sizePt * 2) }, paragraph: { spacing: { after: 120, line: 276 } } } },
      paragraphStyles: [
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: Math.round(sizePt * 2 * 2), bold: true, font }, paragraph: { spacing: { before: 360, after: 120 } } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: Math.round(sizePt * 2 * 1.6), bold: true, font }, paragraph: { spacing: { before: 300, after: 100 } } },
        { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: Math.round(sizePt * 2 * 1.35), bold: true, font }, paragraph: { spacing: { before: 240, after: 80 } } },
        { id: 'Heading4', name: 'Heading 4', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: Math.round(sizePt * 2 * 1.15), bold: true, font }, paragraph: { spacing: { before: 200, after: 80 } } },
        { id: 'Heading5', name: 'Heading 5', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: Math.round(sizePt * 2), bold: true, font }, paragraph: { spacing: { before: 160, after: 60 } } },
        { id: 'Heading6', name: 'Heading 6', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: Math.round(sizePt * 2), bold: true, italics: true, font }, paragraph: { spacing: { before: 160, after: 60 } } },
      ],
      characterStyles: [{ id: 'Hyperlink', name: 'Hyperlink', basedOn: 'DefaultParagraphFont', run: { color: '1A56DB', underline: {} } }],
    },
    numbering: {
      config: [
        { reference: 'ofa-ul', levels: bulletChars.map((ch, i) => ({ level: i, format: LevelFormat.BULLET, text: ch, alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720 * (i + 1), hanging: 360 } } } })) },
        { reference: 'ofa-ol', levels: olFormats.map((fmt, i) => ({ level: i, format: fmt, text: `%${i + 1}.`, alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720 * (i + 1), hanging: 360 } } } })) },
      ],
    },
    sections: [{
      properties: {
        page: {
          size: { width: convertMillimetersToTwip(pw), height: convertMillimetersToTwip(ph), orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
          margin: { top: convertMillimetersToTwip(marginMm), bottom: convertMillimetersToTwip(marginMm), left: convertMillimetersToTwip(marginMm), right: convertMillimetersToTwip(marginMm) },
        },
      },
      children,
    }],
  });
  const blob = await Packer.toBlob(doc);
  return new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

/** Plain text → simple HTML (blank lines separate paragraphs, single newlines become <br>). */
export function textToHtml(text) {
  const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  return text.replace(/\r\n?/g, '\n').split(/\n{2,}/).map((p) => p.trim() ? `<p>${esc(p).replace(/\n/g, '<br>')}</p>` : '').join('\n');
}
