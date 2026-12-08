import { h } from '../../ui.js';
import { fxTool, note } from './_audio2-common.js';

export async function mount(root) {
  return fxTool(root, {
    actionLabel: 'Reverse audio',
    label: 'Reversing',
    suffix: '-reversed',
    previewable: false,
    controls: () => h('div', { class: 'stack' },
      note('The whole track is played backwards. Long files (over ~20 minutes) need a lot of memory, because the entire audio must be held at once.')),
    filter: () => 'areverse',
  });
}
