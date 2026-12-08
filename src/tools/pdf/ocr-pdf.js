// OCR PDF: make scanned PDFs searchable. The original pages are kept as they are and an invisible,
// selectable text layer is added on top (for Latin scripts). For other scripts, Tesseract's own
// image + text page replaces the scanned page.
import { h, simpleTool, field, select, checkbox, baseName } from '../../ui.js';
import { openPdfjs, loadPdfLib, getPdfLib, pdfBlob, pageCount } from '../../lib/pdf.js';
import { drawInVisibleFrame, renderPdfjsPage, canEncode } from './_pdf3-common.js';
import { LANGS, LATIN, createOcrWorker } from './_pdf3-ocr.js';

export async function mount(root) {
  let worker = null;
  let workerLangs = '';
  let logger = () => {};

  simpleTool(root, {
    accept: '.pdf,application/pdf',
    multiple: true,
    reorder: false,
    dropLabel: 'Choose scanned PDF files',
    dropHint: 'Adds a searchable, copyable text layer. Recognition runs on your device.',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    defaults: { lang: 'eng', lang2: '', dpi: 300, skipText: true, txt: true },
    actionLabel: 'Make searchable',
    options: (state) => h('div', {},
      field('Document language', select(LANGS, state.opts.lang, (v) => { state.opts.lang = v; })),
      field('Second language (optional)', select([['', 'None'], ...LANGS], state.opts.lang2, (v) => { state.opts.lang2 = v; })),
      field('Recognition quality', select([[200, '200 DPI (faster)'], [300, '300 DPI (recommended)'], [400, '400 DPI (small print)']], state.opts.dpi, (v) => { state.opts.dpi = +v; })),
      checkbox('Skip pages that already have text', state.opts.skipText, (v) => { state.opts.skipText = v; }),
      checkbox('Also download the recognized text (.txt)', state.opts.txt, (v) => { state.opts.txt = v; }),
      h('p', { class: 'note' }, 'Your pages stay exactly as they are; invisible text is placed over the words so you can search, select and copy. The language model (2-15 MB) downloads from the jsDelivr CDN the first time and is then cached. Your files are never uploaded.')),
    async run(state, status) {
      const o = state.opts;
      const langs = [o.lang, o.lang2].filter((x, i, a) => x && a.indexOf(x) === i);
      const langStr = langs.join('+');
      const latinOnly = langs.every((l) => LATIN.has(l));
      if (!worker || workerLangs !== langStr) {
        if (worker) await worker.terminate().catch(() => {});
        worker = null;
        status.busy('Loading OCR engine and language data...');
        try { worker = await createOcrWorker(langStr, (m) => logger(m)); } catch (e) {
          throw new Error(`Could not load the OCR engine or language data. Check your internet connection (language models download from the CDN). ${e && e.message ? e.message : e}`);
        }
        workerLangs = langStr;
      }
      const lib = await getPdfLib();
      const items = [];
      for (let fi = 0; fi < state.files.length; fi++) {
        const file = state.files[fi];
        const pdf = await loadPdfLib(file).catch((e) => { throw new Error(`${file.name}: ${e.message}`); });
        const doc = await openPdfjs(file);
        const font = await pdf.embedFont(lib.StandardFonts.Helvetica);
        const texts = [];
        let ocred = 0;
        let skipped = 0;
        let replaced = 0;
        try {
          for (let i = 1; i <= doc.numPages; i++) {
            const label = `${state.files.length > 1 ? `${file.name}, ` : ''}page ${i} of ${doc.numPages}`;
            const p = await doc.getPage(i);
            if (o.skipText) {
              const tc = await p.getTextContent();
              const existing = tc.items.map((it) => it.str || '').join('').replace(/\s+/g, '');
              if (existing.length > 25) { skipped++; texts.push(tc.items.map((it) => (it.str || '') + (it.hasEOL ? '\n' : '')).join('').trim()); continue; }
            }
            status.busy(`Reading ${label}...`, (fi + (i - 1) / doc.numPages) / state.files.length);
            logger = (m) => { if (m.status === 'recognizing text') status.progress((fi + (i - 1 + m.progress) / doc.numPages) / state.files.length, `Reading ${label}: ${Math.round(m.progress * 100)}%`); };
            const canvas = await renderPdfjsPage(p, o.dpi / 72);
            const s = canvas.width / p.getViewport({ scale: 1 }).width; // px per pt (exact)
            await worker.setParameters({ user_defined_dpi: String(Math.round(s * 72)) });
            const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true, pdf: !latinOnly });
            canvas.width = canvas.height = 0;
            p.cleanup();
            texts.push((data.text || '').trim());
            const words = collectWords(data.blocks);
            if (!words.length) continue;
            ocred++;
            const encodable = words.every((w) => canEncode(font, w.text));
            const page = pdf.getPage(i - 1);
            if (encodable) {
              await addTextLayer(lib, page, font, words, s);
            } else if (data.pdf) {
              // Tesseract's page = scan image + its own invisible text in a Unicode-capable font.
              const tp = await lib.PDFDocument.load(new Uint8Array(data.pdf));
              const [copied] = await pdf.copyPages(tp, [0]);
              const { width, height } = page.getSize();
              const vis = page.getRotation().angle % 180 ? { w: height, h: width } : { w: width, h: height };
              copied.scale(vis.w / copied.getWidth(), vis.h / copied.getHeight());
              pdf.removePage(i - 1);
              pdf.insertPage(i - 1, copied);
              replaced++;
            }
          }
        } finally {
          doc.destroy();
        }
        status.busy('Saving...', (fi + 1) / state.files.length);
        const bytes = await pdf.save();
        const note = [`${ocred} page${ocred === 1 ? '' : 's'} recognized`, skipped ? `${skipped} already had text` : null, replaced ? `${replaced} rebuilt for non-Latin text` : null].filter(Boolean).join(', ');
        items.push({ name: `${baseName(file.name)}-searchable.pdf`, blob: pdfBlob(bytes), note });
        if (o.txt) items.push({ name: `${baseName(file.name)}.txt`, blob: new Blob([texts.map((t, k) => (texts.length > 1 ? `--- Page ${k + 1} ---\n${t}` : t)).join('\n\n')], { type: 'text/plain;charset=utf-8' }) });
      }
      return { items, zipName: 'searchable-pdfs.zip', title: 'Your searchable PDF is ready' };
    },
  });

  return () => { if (worker) worker.terminate().catch(() => {}); worker = null; };
}

/** Flatten Tesseract blocks → words with their line baseline. */
function collectWords(blocks) {
  const out = [];
  for (const b of blocks || []) {
    for (const par of b.paragraphs || []) {
      for (const line of par.lines || []) {
        const bl = line.baseline;
        const rowH = (line.rowAttributes && line.rowAttributes.row_height) || (line.bbox.y1 - line.bbox.y0);
        for (const w of line.words || []) {
          const text = (w.text || '').trim();
          if (!text || w.confidence < 20) continue;
          const { x0, x1, y1 } = w.bbox;
          // Baseline y at the word's center (lines can be slightly skewed).
          let by = y1;
          if (bl && bl.x1 !== bl.x0) {
            const cx = (x0 + x1) / 2;
            by = bl.y0 + ((bl.y1 - bl.y0) * (cx - bl.x0)) / (bl.x1 - bl.x0);
          }
          out.push({ text, x0, x1, base: Math.min(by, y1 + 2), size: Math.max(4, rowH * 0.8) });
        }
      }
    }
  }
  return out;
}

/** Draw words as invisible text (render mode 3), stretched to their boxes. s = image px per PDF point. */
async function addTextLayer(lib, page, font, words, s) {
  const { setTextRenderingMode, setCharacterSqueeze, TextRenderingMode } = lib;
  await drawInVisibleFrame(lib, page, ({ H }) => {
    page.pushOperators(setTextRenderingMode(TextRenderingMode ? TextRenderingMode.Invisible : 3));
    for (const w of words) {
      const size = w.size / s;
      const natural = font.widthOfTextAtSize(w.text, size);
      const target = (w.x1 - w.x0) / s;
      if (natural <= 0 || target <= 0) continue;
      page.pushOperators(setCharacterSqueeze(Math.max(1, Math.min(1000, (100 * target) / natural))));
      page.drawText(w.text, { x: w.x0 / s, y: H - w.base / s, size, font });
    }
    page.pushOperators(setCharacterSqueeze(100), setTextRenderingMode(0));
  });
}
