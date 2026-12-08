import { docConverter } from './_docs2-docui.js';
import { parseEpub } from './_docs2-epub.js';

export async function mount(root) {
  docConverter(root, {
    accept: '.epub,application/epub+zip',
    dropLabel: 'Drop an EPUB ebook',
    dropHint: 'DRM-free EPUB 2 or 3 → PDF, Word, text, Markdown or a single HTML file. Nothing is uploaded.',
    parse: (file, status) => parseEpub(file, { onProgress: (p) => status.progress(p, 'Reading chapters...') }),
    outputs: ['pdf', 'docx', 'txt', 'html', 'md'],
  });
}
