import { pageTool, buildFromItems, pdfBlob } from './_pdf1-pages.js';
import { h, baseName } from '../../ui.js';

export async function mount(root) {
  return pageTool(root, {
    mode: 'organize',
    multiSource: true,
    dropHint: 'Add one or more PDFs. You can drag pages between them.',
    actionLabel: 'Save PDF',
    options: () => h('div', { class: 'stack' },
      h('p', { class: 'note' }, 'Drag pages to reorder them. Use the buttons under each page to rotate, duplicate or delete it. Add more PDFs to combine pages from several files.')),
    validate: (ctx) => (ctx.items.length ? null : 'There are no pages left. Click Reset to restore them.'),
    async run(ctx, status) {
      const bytes = await buildFromItems(ctx, ctx.items, status);
      return [{ name: `${baseName(ctx.file.name)}_organized.pdf`, blob: pdfBlob(bytes), note: `${ctx.items.length} pages` }];
    },
  });
}
