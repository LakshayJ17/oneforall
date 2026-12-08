import { pageTool, buildFromItems, pdfBlob } from './_pdf1-pages.js';
import { h, baseName } from '../../ui.js';

export async function mount(root) {
  return pageTool(root, {
    mode: 'select',
    removeStyle: true,
    rangeLabel: 'Pages to remove',
    rangeHint: 'Click the pages to delete, or type numbers and ranges like 2, 5-7.',
    actionLabel: 'Remove pages',
    options: (ctx) => h('p', { class: 'note' }, 'Pages marked in red will be deleted. Everything else is kept in its original order.'),
    validate(ctx) {
      const n = ctx.items.filter((it) => it.sel).length;
      if (!n) return 'Select at least one page to remove.';
      if (n === ctx.items.length) return 'You can\'t remove every page.';
      return null;
    },
    async run(ctx, status) {
      const keep = ctx.items.filter((it) => !it.sel);
      const bytes = await buildFromItems(ctx, keep, status);
      const removed = ctx.items.length - keep.length;
      return [{ name: `${baseName(ctx.file.name)}_removed.pdf`, blob: pdfBlob(bytes), note: `${keep.length} pages · ${removed} removed` }];
    },
  });
}
