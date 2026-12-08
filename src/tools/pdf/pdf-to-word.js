import './_pdf2.css';
import { simpleTool, h, field, segmented, select, checkbox, baseName, canvasToBlob, tick } from '../../ui.js';
import { openPdfjs, getPdfjs, renderPage, pageCount } from '../../lib/pdf.js';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** Font style lookup for a pdf.js text item. */
function fontInfo(page, styles, fontName) {
  let bold = false, italic = false;
  try {
    const f = page.commonObjs.has?.(fontName) !== false ? page.commonObjs.get(fontName) : null;
    if (f) {
      bold = !!(f.bold || f.black);
      italic = !!f.italic;
      const real = `${f.name || ''} ${f.fallbackName || ''}`; // e.g. "BAAAAA+Georgia-BoldItalic"
      if (/bold|black|heavy|semibold|demi/i.test(real)) bold = true;
      if (/italic|oblique/i.test(real)) italic = true;
    }
  } catch { /* font not loaded: fall back to name */ }
  const fam = (styles[fontName] && styles[fontName].fontFamily) || '';
  if (/bold|black|heavy|semibold|demi/i.test(fontName + fam)) bold = true;
  if (/italic|oblique/i.test(fontName + fam)) italic = true;
  return { bold, italic };
}

/**
 * Turn one page's text content into paragraphs:
 * [{ align, size, runs: [{ text, bold, italic, size }] }]
 */
export async function pageParagraphs(page, Util) {
  await page.getOperatorList(); // loads fonts into commonObjs so bold/italic can be read
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const items = [];
  for (const it of tc.items) {
    if (!('str' in it) || !it.str) continue;
    const t = Util.transform(vp.transform, it.transform);
    const size = Math.hypot(t[2], t[3]) || Math.abs(it.height) || 10;
    const { bold, italic } = fontInfo(page, tc.styles, it.fontName);
    // width is in unscaled page units along the text direction
    items.push({ str: it.str, x: t[4], y: t[5], w: it.width, size, bold, italic });
  }
  if (!items.length) return [];

  // --- group into lines (top to bottom, then left to right)
  items.sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = [];
  for (const it of items) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(it.y - last.y) <= Math.max(2, 0.45 * Math.min(it.size, last.size))) last.items.push(it);
    else lines.push({ y: it.y, size: it.size, items: [it] });
  }
  for (const ln of lines) {
    ln.items.sort((a, b) => a.x - b.x);
    ln.x0 = ln.items[0].x;
    const lastIt = ln.items[ln.items.length - 1];
    ln.x1 = lastIt.x + lastIt.w;
    // dominant size = size covering the most characters
    const tally = new Map();
    for (const it of ln.items) tally.set(Math.round(it.size * 2) / 2, (tally.get(Math.round(it.size * 2) / 2) || 0) + it.str.length);
    ln.size = [...tally.entries()].sort((a, b) => b[1] - a[1])[0][0];
    // build runs with spaces where there are visual gaps
    ln.runs = [];
    let prev = null;
    for (const it of ln.items) {
      let text = it.str;
      if (prev) {
        const gap = it.x - (prev.x + prev.w);
        if (gap > 0.22 * Math.min(it.size, prev.size) && !/\s$/.test(prev.str) && !/^\s/.test(text)) text = ' ' + text;
      }
      pushRun(ln.runs, { text, bold: it.bold, italic: it.italic, size: it.size });
      prev = it;
    }
  }

  // --- group lines into paragraphs
  const pageW = vp.width;
  const widths = lines.map((l) => l.x1 - l.x0).sort((a, b) => a - b);
  const typicalW = widths[Math.floor(widths.length * 0.8)] || pageW; // a full line of body text
  const paras = [];
  let cur = null;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const prevLn = lines[i - 1];
    const lineText = ln.runs.map((r) => r.text).join('');
    const centered = Math.abs((ln.x0 + ln.x1) / 2 - pageW / 2) < pageW * 0.04 && (ln.x1 - ln.x0) < pageW * 0.7 && ln.x0 > pageW * 0.15;
    let newPara = !cur;
    if (cur && prevLn) {
      const gap = ln.y - prevLn.y;
      const sizeChange = Math.abs(ln.size - prevLn.size) > Math.max(1, 0.15 * prevLn.size);
      const bigGap = gap > 1.75 * Math.max(ln.size, prevLn.size);
      const indent = ln.x0 - cur.x0 > 1.5 * ln.size && ln.x0 > prevLn.x0 + ln.size; // first-line indent of next paragraph
      const prevW = prevLn.x1 - prevLn.x0;
      const prevShort = (prevW < (cur.maxW || 0) * 0.6 && /[.!?:;]["')\]]?$/.test(prevLn.text))
        || (prevW < typicalW * 0.7 && !/[-,]$/.test(prevLn.text) && ln.x0 <= prevLn.x0 + 2); // last line of a paragraph / list item
      const alignChange = centered !== cur.centered;
      newPara = sizeChange || bigGap || indent || prevShort || alignChange || /^\s*([•▪◦●\-–—*]|\d+[.)])\s/.test(lineText);
    }
    if (newPara) {
      cur = { runs: [], size: ln.size, x0: ln.x0, centered, maxW: 0 };
      paras.push(cur);
    } else {
      // join with previous line: de-hyphenate words split across lines
      const lastRun = cur.runs[cur.runs.length - 1];
      if (lastRun && /[A-Za-z]-$/.test(lastRun.text) && /^\p{Ll}/u.test(lineText)) lastRun.text = lastRun.text.slice(0, -1);
      else if (lastRun && !/\s$/.test(lastRun.text)) ln.runs[0] = { ...ln.runs[0], text: ' ' + ln.runs[0].text.replace(/^\s+/, '') };
    }
    ln.text = lineText;
    cur.maxW = Math.max(cur.maxW, ln.x1 - ln.x0);
    for (const r of ln.runs) pushRun(cur.runs, r);
  }
  return paras.map((p) => ({ align: p.centered ? 'center' : 'left', size: p.size, runs: p.runs.map((r) => ({ ...r, text: r.text.replace(/\s+/g, ' ') })) }));
}

function pushRun(runs, r) {
  const last = runs[runs.length - 1];
  if (last && last.bold === r.bold && last.italic === r.italic && Math.abs(last.size - r.size) < 0.6) last.text += r.text;
  else runs.push({ ...r });
}

function pageSizeProps(docx, wPt, hPt) {
  const { PageOrientation } = docx;
  const landscape = wPt > hPt;
  return {
    width: Math.round(Math.min(wPt, hPt) * 20),
    height: Math.round(Math.max(wPt, hPt) * 20),
    orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
  };
}

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    dropLabel: 'Choose a PDF file',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    actionLabel: 'Convert to Word',
    defaults: { mode: 'text', font: 'Calibri', keepSizes: true, dpi: 150 },
    options(state) {
      const o = state.opts;
      const textOpts = h('div', { class: 'stack' },
        field('Font', select(['Calibri', 'Arial', 'Times New Roman', 'Georgia', 'Cambria', 'Verdana'], o.font, (v) => { o.font = v; })),
        checkbox('Keep font sizes, bold and italic', o.keepSizes, (v) => { o.keepSizes = v; }),
        h('p', { class: 'note' }, 'Creates an editable document: text is rebuilt into paragraphs with headings, bold and italics where detected. Images, tables and exact layout are not kept.'));
      const imgOpts = h('div', { class: 'stack' },
        field('Image quality', select([[110, 'Standard'], [150, 'High'], [220, 'Very high (large file)']], o.dpi, (v) => { o.dpi = +v; })),
        h('p', { class: 'note' }, 'Each page is placed as a picture so it looks exactly like the PDF. The text cannot be edited.'));
      const both = h('p', { class: 'note' }, 'Editable text for every page, followed by an exact picture of the page, so nothing is lost.');
      const show = () => { textOpts.hidden = o.mode === 'image'; imgOpts.hidden = o.mode === 'text'; both.hidden = o.mode !== 'both'; };
      show();
      return h('div', {},
        field('Conversion mode', segmented([['text', 'Editable text'], ['image', 'Exact layout'], ['both', 'Both']], o.mode, (v) => { o.mode = v; show(); })),
        textOpts, imgOpts, both);
    },
    async run(state, status) {
      const f = state.files[0];
      const o = state.opts;
      status.busy('Loading Word engine...');
      const docx = await import('docx');
      const { Document, Packer, Paragraph, TextRun, ImageRun, AlignmentType, HorizontalPositionRelativeFrom, VerticalPositionRelativeFrom, TextWrappingType } = docx;
      const { Util } = await getPdfjs();
      // fontExtraProperties exposes real font names (used for bold/italic detection).
      let src;
      try {
        const pdfjs = await getPdfjs();
        src = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()), fontExtraProperties: true, isEvalSupported: false }).promise;
        if (typeof src.destroy !== 'function') { const task = src.loadingTask; src.destroy = () => task.destroy(); }
      } catch {
        src = await openPdfjs(f); // throws a friendly error (password, invalid file) or opens normally
      }
      const n = src.numPages;
      const sections = [];
      let textChars = 0;
      try {
        const first = (await src.getPage(1)).getViewport({ scale: 1 });
        const textChildren = [];
        for (let i = 1; i <= n; i++) {
          status.busy(`Converting page ${i} of ${n}...`, (i - 1) / n);
          const page = await src.getPage(i);
          const vp = page.getViewport({ scale: 1 });
          const wantText = o.mode !== 'image';
          const wantImage = o.mode !== 'text';
          if (wantText) {
            const paras = await pageParagraphs(page, Util);
            const children = paras.map((p, k) => new Paragraph({
              alignment: p.align === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT,
              pageBreakBefore: o.mode === 'text' && k === 0 && i > 1,
              spacing: { after: 120 },
              children: p.runs.map((r) => {
                textChars += r.text.length;
                return new TextRun({
                  text: r.text,
                  font: o.font,
                  ...(o.keepSizes ? { bold: r.bold, italics: r.italic, size: Math.max(12, Math.min(144, Math.round(r.size * 2))) } : { size: 22 }),
                });
              }),
            }));
            if (!children.length) children.push(new Paragraph({ pageBreakBefore: o.mode === 'text' && i > 1, children: [] }));
            if (o.mode === 'text') textChildren.push(...children);
            else sections.push({ properties: { page: { size: pageSizeProps(docx, vp.width, vp.height), margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children });
          }
          if (wantImage) {
            const canvas = await renderPage(page, o.dpi / 72);
            const blob = await canvasToBlob(canvas, 'image/jpeg', 0.88);
            const data = new Uint8Array(await blob.arrayBuffer());
            canvas.width = canvas.height = 0;
            const pxW = (vp.width * 96) / 72, pxH = (vp.height * 96) / 72;
            sections.push({
              properties: { page: { size: pageSizeProps(docx, vp.width, vp.height), margin: { top: 0, bottom: 0, left: 0, right: 0, header: 0, footer: 0 } } },
              children: [new Paragraph({
                children: [new ImageRun({
                  type: 'jpg', data,
                  transformation: { width: pxW, height: pxH },
                  altText: { name: `Page ${i}`, description: `Page ${i} of ${f.name}`, title: `Page ${i}` },
                  floating: {
                    horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: 0 },
                    verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: 0 },
                    wrap: { type: TextWrappingType.NONE },
                    behindDocument: true,
                  },
                })],
              })],
            });
          }
          page.cleanup();
          await tick();
        }
        if (o.mode === 'text') {
          sections.push({ properties: { page: { size: pageSizeProps(docx, first.width, first.height), margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children: textChildren });
        }
      } finally {
        src.destroy();
      }
      if (o.mode === 'text' && textChars === 0) throw new Error('No text was found in this PDF (it may be scanned). Use "Exact layout" mode, or run OCR first.');
      status.busy('Building DOCX...', 1);
      const doc = new Document({
        creator: 'OneForAll',
        title: baseName(f.name),
        styles: { default: { document: { run: { font: o.font } } } },
        sections,
      });
      const blob = await Packer.toBlob(doc);
      return [{ name: `${baseName(f.name)}.docx`, blob: new Blob([blob], { type: DOCX_MIME }), note: `${n} page${n > 1 ? 's' : ''}` }];
    },
  });
}
