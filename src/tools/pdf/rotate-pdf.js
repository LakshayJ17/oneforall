import { pageTool, buildFromItems, pdfBlob, normRot } from './_pdf1-pages.js';
import { h, baseName, button, field, parseRanges } from '../../ui.js';

export async function mount(root) {
  return pageTool(root, {
    mode: 'rotate',
    rangeLabel: 'Rotate specific pages (optional)',
    rangeHint: 'Type pages like 1, 3-5 and use the buttons below, or rotate each page with its own buttons.',
    actionLabel: 'Apply rotation',
    options(ctx, api) {
      const rotateRange = (d) => {
        let idx;
        try { idx = parseRanges(api.rangeText(), ctx.items.length); } catch { api.markRange(true); return; }
        api.markRange(false);
        idx.forEach((i) => { ctx.items[i].rot = normRot(ctx.items[i].rot + d); });
        api.refreshThumbs();
      };
      return h('div', { class: 'stack' },
        h('div', { class: 'row' },
          button('Left 90°', () => rotateRange(-90), { variant: 'secondary', iconName: 'RotateCcw' }),
          button('Right 90°', () => rotateRange(90), { variant: 'secondary', iconName: 'RotateCw' }),
          button('180°', () => rotateRange(180), { variant: 'secondary', iconName: 'Repeat' })),
        h('p', { class: 'note' }, 'Rotation is lossless: pages keep their quality and selectable text.'));
    },
    validate: (ctx) => (ctx.items.some((it) => it.rot) ? null : 'Rotate at least one page first.'),
    async run(ctx, status) {
      const bytes = await buildFromItems(ctx, ctx.items, status);
      const n = ctx.items.filter((it) => it.rot).length;
      return [{ name: `${baseName(ctx.file.name)}_rotated.pdf`, blob: pdfBlob(bytes), note: `${n} page${n > 1 ? 's' : ''} rotated` }];
    },
  });
}
