import { simpleTool, h, field, segmented, checkbox, select, baseName, errorMessage } from '../../ui.js';
import { loadPptx, renderSlide, deckToPdf, closeDeck } from './_docs2-pptx.js';
import './_docs2.css';

export async function mount(root) {
  const decks = new Map(); // File → Promise<deck>
  const getDeck = (f) => { if (!decks.has(f)) decks.set(f, loadPptx(f)); return decks.get(f); };
  let previewToken = 0;

  const tool = simpleTool(root, {
    accept: '.pptx,.ppsx,.potx,.pptm,application/vnd.openxmlformats-officedocument.presentationml.presentation',
    multiple: true,
    reorder: false,
    dropLabel: 'Choose PowerPoint files',
    dropHint: '.pptx files (also .ppsx/.potx). Convert one or many at once.',
    defaults: { mode: 'text', quality: 'high', skipHidden: true },
    actionLabel: 'Convert to PDF',
    options(state) {
      const o = state.opts;
      const preview = h('div', { class: 'd2-slides' }, h('div', { class: 'd2-muted' }, h('span', { class: 'spinner' }), ' Rendering preview...'));
      const info = h('div', { class: 'd2-muted' });
      const token = ++previewToken;
      const f = state.files[0];
      (async () => {
        try {
          const deck = await getDeck(f);
          if (token !== previewToken) return;
          info.textContent = `${f.name}: ${deck.slides.length} slide${deck.slides.length > 1 ? 's' : ''}${deck.slides.some((s) => s.hidden) ? ` (${deck.slides.filter((s) => s.hidden).length} hidden)` : ''}${state.files.length > 1 ? ` · previewing the first of ${state.files.length} files` : ''}`;
          preview.replaceChildren();
          const max = Math.min(deck.slides.length, 24);
          for (let i = 0; i < max; i++) {
            if (token !== previewToken) return;
            const r = await renderSlide(deck, i, { widthPx: 320 });
            r.canvas.className = 'd2-slide-canvas';
            preview.append(h('figure', { class: 'd2-slide' + (deck.slides[i].hidden ? ' d2-hidden' : '') }, r.canvas,
              h('figcaption', {}, `${i + 1}${deck.slides[i].hidden ? ' · hidden' : ''}${deck.slides[i].title ? ` · ${deck.slides[i].title}` : ''}`)));
          }
          if (deck.slides.length > max) preview.append(h('div', { class: 'd2-muted' }, `+ ${deck.slides.length - max} more slides`));
          if (deck.warnings.size) preview.append(h('p', { class: 'note warn d2-span' }, `Not fully supported in this file: ${[...deck.warnings].join(', ')}.`));
        } catch (e) {
          preview.replaceChildren(h('div', { class: 'status', 'data-kind': 'error' }, errorMessage(e)));
        }
      })();
      return h('div', {},
        field('Output', segmented([['text', 'Selectable text'], ['image', 'Exact image']], o.mode, (v) => { o.mode = v; })),
        field('Quality', select([['normal', 'Normal (smaller file)'], ['high', 'High'], ['max', 'Maximum']], o.quality, (v) => { o.quality = v; })),
        checkbox('Skip hidden slides', o.skipHidden, (v) => { o.skipHidden = v; }),
        h('p', { class: 'note' }, 'Slides are rendered in your browser. Text, shapes, pictures, tables, themes, layouts and SmartArt previews are supported; charts, animations, video and 3D/shadow effects are not. Fonts that are not installed on your device are substituted.'),
        info,
        h('div', { class: 'd2-preview-wrap' }, preview));
    },
    async run(state, status) {
      const items = [];
      const notes = [];
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        const pre = state.files.length > 1 ? `(${i + 1}/${state.files.length}) ` : '';
        status.busy(`${pre}Opening ${f.name}...`, i / state.files.length);
        const deck = await getDeck(f).catch((e) => { decks.delete(f); throw e; });
        const out = await deckToPdf(deck, {
          mode: state.opts.mode, quality: state.opts.quality, skipHidden: state.opts.skipHidden,
          onProgress: (p) => status.progress((i + p) / state.files.length, `${pre}Rendering slides... ${Math.round(p * 100)}%`),
        });
        if (out.warnings.length) notes.push(`${f.name}: not supported (${out.warnings.join(', ')}).`);
        items.push({ name: `${baseName(f.name)}.pdf`, blob: out.blob, note: `${out.pages} page${out.pages > 1 ? 's' : ''}` });
      }
      if (notes.length) setTimeout(() => tool.status.info(notes.join(' ')), 0);
      return { items, zipName: 'powerpoint-to-pdf.zip' };
    },
  });
  return () => { previewToken++; for (const p of decks.values()) p.then(closeDeck, () => {}); };
}
