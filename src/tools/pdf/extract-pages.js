import { pageTool, buildFromItems, pdfBlob, toRangeString } from './_pdf1-pages.js';
import { h, baseName, segmented, field } from '../../ui.js';
import { group } from './_pdf1-place.js';

export async function mount(root) {
  return pageTool(root, {
    mode: 'select',
    rangeLabel: 'Pages to extract',
    rangeHint: 'Click pages or type numbers and ranges like 1-3, 8.',
    actionLabel: 'Extract pages',
    options: (ctx) => {
      ctx.opts.split ??= 'one';
      return h('div', { class: 'stack' },
        group('Output', segmented([['one', 'One PDF'], ['each', 'A PDF per page']], ctx.opts.split, (v) => { ctx.opts.split = v; })));
    },
    validate: (ctx) => (ctx.items.some((it) => it.sel) ? null : 'Select at least one page to extract.'),
    async run(ctx, status) {
      const sel = ctx.items.filter((it) => it.sel);
      const base = baseName(ctx.file.name);
      if (ctx.opts.split === 'each') {
        const out = [];
        for (let i = 0; i < sel.length; i++) {
          status.progress(i / sel.length, `Extracting page ${sel[i].page + 1}...`);
          const bytes = await buildFromItems(ctx, [sel[i]], null);
          out.push({ name: `${base}_page-${sel[i].page + 1}.pdf`, blob: pdfBlob(bytes), note: '1 page' });
        }
        return out;
      }
      const bytes = await buildFromItems(ctx, sel, status);
      const label = toRangeString(sel.map((it) => it.page)).replace(/\s/g, '').replace(/,/g, '_');
      return [{ name: `${base}_pages-${label.length > 40 ? 'selected' : label}.pdf`, blob: pdfBlob(bytes), note: `${sel.length} page${sel.length > 1 ? 's' : ''}` }];
    },
  });
}
