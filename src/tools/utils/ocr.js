import { h, simpleTool, field, select, checkbox, loadImage, makeCanvas, baseName, download } from '../../ui.js';
import { copyButton, toolbar } from './_utils-common.js';
// Tesseract worker + engine are served from our own bundle; only the language model is fetched from the CDN.
import workerUrl from 'tesseract.js/dist/worker.min.js?url';
import coreLstm from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url';
import coreSimdLstm from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url';
import coreRelaxedLstm from 'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js?url';

const LANGS = [
  ['eng', 'English'], ['spa', 'Spanish'], ['fra', 'French'], ['deu', 'German'], ['ita', 'Italian'], ['por', 'Portuguese'],
  ['nld', 'Dutch'], ['pol', 'Polish'], ['tur', 'Turkish'], ['swe', 'Swedish'], ['dan', 'Danish'], ['nor', 'Norwegian'], ['fin', 'Finnish'],
  ['ces', 'Czech'], ['ron', 'Romanian'], ['hun', 'Hungarian'], ['ell', 'Greek'], ['rus', 'Russian'], ['ukr', 'Ukrainian'],
  ['ara', 'Arabic'], ['heb', 'Hebrew'], ['fas', 'Persian'], ['hin', 'Hindi'], ['ben', 'Bengali'], ['tam', 'Tamil'], ['tel', 'Telugu'],
  ['mar', 'Marathi'], ['guj', 'Gujarati'], ['pan', 'Punjabi'], ['urd', 'Urdu'], ['tha', 'Thai'], ['vie', 'Vietnamese'], ['ind', 'Indonesian'],
  ['msa', 'Malay'], ['chi_sim', 'Chinese (Simplified)'], ['chi_tra', 'Chinese (Traditional)'], ['jpn', 'Japanese'], ['kor', 'Korean'],
];

const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
const RELAXED = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 15, 1, 13, 0, 65, 1, 253, 15, 65, 2, 253, 15, 253, 128, 2, 11]);

function pickCore() {
  const v = (b) => { try { return WebAssembly.validate(b); } catch { return false; } };
  const url = v(RELAXED) ? coreRelaxedLstm : v(SIMD) ? coreSimdLstm : coreLstm;
  return new URL(url, location.href).href;
}

const abs = (u) => new URL(u, location.href).href;

/** Create a Tesseract worker for the given language string (e.g. "eng+fra"). */
async function createOcrWorker(langs, logger) {
  const { createWorker } = await import('tesseract.js');
  return createWorker(langs, 1 /* LSTM only */, { workerPath: abs(workerUrl), corePath: pickCore(), logger });
}

/** Render a source image/blob to a canvas (applies EXIF orientation via the browser). */
async function imageToCanvas(file) {
  const img = await loadImage(file);
  const c = makeCanvas(img.naturalWidth, img.naturalHeight);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0);
  return c;
}

export async function mount(root) {
  let worker = null;
  let workerLangs = '';
  const textPanel = h('div', {});

  const tool = simpleTool(root, {
    accept: 'image/*,.pdf,application/pdf',
    multiple: true,
    reorder: true,
    dropLabel: 'Choose images or PDFs',
    dropHint: 'JPG, PNG, WEBP, BMP, GIF or scanned PDFs. Recognition runs on your device.',
    defaults: { lang: 'eng', lang2: '', pdf: false, dpi: 200 },
    actionLabel: 'Recognize text',
    options: (state) => h('div', {},
      field('Language', select(LANGS, state.opts.lang, (v) => { state.opts.lang = v; })),
      field('Second language (optional)', select([['', 'None'], ...LANGS], state.opts.lang2, (v) => { state.opts.lang2 = v; }), 'For documents that mix two languages.'),
      state.files.some(isPdf) ? field('PDF render quality', select([[150, '150 DPI (faster)'], [200, '200 DPI (recommended)'], [300, '300 DPI (small text)']], state.opts.dpi, (v) => { state.opts.dpi = +v; })) : null,
      checkbox('Also create a searchable PDF', state.opts.pdf, (v) => { state.opts.pdf = v; }),
      h('p', { class: 'note' }, 'The first time you use a language, its model (about 2-15 MB) is downloaded from the jsDelivr CDN and cached by your browser. Your files are never uploaded.')),
    async run(state, status) {
      textPanel.replaceChildren();
      const langs = [state.opts.lang, state.opts.lang2].filter((x, i, a) => x && a.indexOf(x) === i).join('+');
      let phase = '';
      const logger = (m) => {
        if (m.status === 'recognizing text') status.progress(m.progress, `${phase} (${Math.round(m.progress * 100)}%)`);
        else if (/loading|initializ/i.test(m.status)) status.busy(`${m.status[0].toUpperCase()}${m.status.slice(1)}...`, m.progress);
      };
      if (!worker || workerLangs !== langs) {
        if (worker) await worker.terminate().catch(() => {});
        worker = null;
        status.busy('Loading OCR engine and language data...');
        try {
          worker = await createOcrWorker(langs, (m) => currentLogger(m));
        } catch (e) {
          throw new Error(`Could not load the OCR engine or language data. Check your internet connection (language models download from the CDN). ${e && e.message ? e.message : e}`);
        }
        workerLangs = langs;
      }
      currentLogger = logger;

      // Collect pages: [{ label, getCanvas }]
      const pages = [];
      for (const f of state.files) {
        if (isPdf(f)) {
          const { openPdfjs, renderPage } = await import('../../lib/pdf.js');
          const doc = await openPdfjs(f).catch((e) => { throw new Error(`${f.name}: ${e.message}`); });
          for (let i = 1; i <= doc.numPages; i++) {
            pages.push({ file: f, label: `${f.name}, page ${i}`, doc, last: i === doc.numPages, getCanvas: async () => {
              const p = await doc.getPage(i);
              const c = await renderPage(p, state.opts.dpi / 72, { maxPixels: 30e6 });
              // Real DPI (renderPage may lower the scale for huge pages) so the searchable PDF keeps the original page size.
              c.dpi = (c.width / p.getViewport({ scale: 1 }).width) * 72;
              p.cleanup();
              return c;
            } });
          }
        } else {
          pages.push({ file: f, label: f.name, getCanvas: () => imageToCanvas(f), last: true });
        }
      }

      const texts = [];
      const pdfParts = [];
      let confSum = 0;
      for (let i = 0; i < pages.length; i++) {
        const pg = pages[i];
        phase = `Reading ${pages.length > 1 ? `${i + 1}/${pages.length}: ` : ''}${pg.label}`;
        status.busy(phase, i / pages.length);
        const canvas = await pg.getCanvas();
        // Images carry no reliable DPI: size the PDF page so its long side is about 11.7 in (A4), at least 72 DPI.
        const dpi = canvas.dpi || Math.max(72, Math.max(canvas.width, canvas.height) / 11.69);
        await worker.setParameters({ user_defined_dpi: String(Math.round(dpi)) });
        const { data } = await worker.recognize(canvas, { pdfTitle: baseName(pg.file.name) }, { text: true, pdf: state.opts.pdf });
        texts.push({ label: pg.label, text: (data.text || '').trim(), conf: data.confidence });
        confSum += data.confidence || 0;
        if (state.opts.pdf && data.pdf) pdfParts.push(new Uint8Array(data.pdf));
        canvas.width = canvas.height = 0;
        if (pg.doc && pg.last) pg.doc.destroy();
      }

      const multi = texts.length > 1;
      const full = texts.map((t) => (multi ? `--- ${t.label} ---\n${t.text}` : t.text)).join('\n\n');
      const name = state.files.length === 1 ? baseName(state.files[0].name) : 'ocr';
      const items = [{ name: `${name}.txt`, blob: new Blob([full], { type: 'text/plain;charset=utf-8' }), note: `${texts.length} page${multi ? 's' : ''}` }];

      if (pdfParts.length) {
        status.busy('Building searchable PDF...', 1);
        const { getPdfLib } = await import('../../lib/pdf.js');
        const { PDFDocument } = await getPdfLib();
        const out = await PDFDocument.create();
        for (const part of pdfParts) {
          const src = await PDFDocument.load(part);
          const copied = await out.copyPages(src, src.getPageIndices());
          copied.forEach((p) => out.addPage(p));
        }
        items.push({ name: `${name}-searchable.pdf`, blob: new Blob([await out.save()], { type: 'application/pdf' }), note: 'image + selectable text' });
      }

      const avg = confSum / texts.length;
      const ta = h('textarea', { class: 'textarea prose ut-textarea-tall', 'aria-label': 'Recognized text' });
      ta.value = full;
      textPanel.replaceChildren(h('div', { class: 'card stack' },
        toolbar(h('h3', {}, 'Recognized text'), h('span', { class: 'pill' }, `${full.split(/\s+/).filter(Boolean).length} words · ${Math.round(avg)}% confidence`), h('span', { class: 'ut-spacer' }),
          copyButton(() => ta.value),
          h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => download(new Blob([ta.value], { type: 'text/plain;charset=utf-8' }), `${name}.txt`) }, 'Download edited text')),
        !full.trim() ? h('div', { class: 'note warn' }, 'No text was recognized. Check the language setting, or try a sharper or higher-resolution image.') : avg < 60 ? h('div', { class: 'note warn' }, 'Low confidence. The result may contain errors. A sharper, straight, well-lit scan helps.') : null,
        ta));
      return { items, title: 'Text recognized' };
    },
  });
  let currentLogger = () => {};
  root.append(textPanel);
  // Reset the text panel when files are cleared.
  const obs = new MutationObserver(() => { if (!tool.state.files.length) textPanel.replaceChildren(); });
  obs.observe(root.querySelector('.tool-work'), { childList: true });

  return () => { obs.disconnect(); if (worker) worker.terminate().catch(() => {}); worker = null; };
}

function isPdf(f) {
  return f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
}
