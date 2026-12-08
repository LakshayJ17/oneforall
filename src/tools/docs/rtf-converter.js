import { button, download, errorMessage } from '../../ui.js';
import { docConverter, sanitizeKeepStyle } from './_docs2-docui.js';
import { parseRtf, htmlToRtf } from './_docs2-rtf.js';
import { readTextFile } from './_docs2-common.js';
import { textToHtml } from './_docs2-html2docx.js';

async function parseAny(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const headStr = String.fromCharCode(...head);
  if (ext === 'rtf' || headStr.startsWith('{\\rtf')) {
    // RTF is 7-bit; stray 8-bit bytes are read as Windows-1252.
    const text = new TextDecoder('windows-1252').decode(await file.arrayBuffer());
    return parseRtf(text);
  }
  if (ext === 'docx' || ext === 'docm' || ext === 'dotx') {
    const { docxToHtml } = await import('./_docs-word.js');
    const { html } = await docxToHtml(file);
    return { html, title: '', notes: [] };
  }
  if (ext === 'odt' || ext === 'fodt' || ext === 'ott') {
    const { parseOdt } = await import('./_docs2-odt.js');
    return parseOdt(file);
  }
  const text = await readTextFile(file);
  if (ext === 'md' || ext === 'markdown' || ext === 'mdown') {
    const { marked } = await import('marked');
    return { html: sanitizeKeepStyle(marked.parse(text, { gfm: true })), title: '' };
  }
  if (ext === 'html' || ext === 'htm' || ext === 'xhtml') {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    return { html: sanitizeKeepStyle(doc.body ? doc.body.innerHTML : text), title: (doc.title || '').trim() };
  }
  return { html: textToHtml(text), title: '' };
}

export async function mount(root) {
  docConverter(root, {
    accept: '.rtf,application/rtf,text/rtf,.docx,.docm,.odt,.fodt,.md,.markdown,.html,.htm,.txt,.text',
    dropLabel: 'Drop an RTF file, or a Word, ODT, Markdown, HTML or text file to turn into RTF',
    dropHint: 'RTF → Word, PDF, HTML, Markdown or text. Anything → RTF. Files never leave your device.',
    parse: (file) => parseAny(file),
    outputs: ['docx', 'pdf', 'html', 'txt', 'md'],
    extraOutputs: (doc, file, status) => button('Rich Text (.rtf)', async () => {
      status.busy('Writing RTF...');
      try {
        const base = file.name.replace(/\.[^.]+$/, '') || 'document';
        const rtf = await htmlToRtf(doc.html, { title: doc.title || base });
        const name = /\.rtf$/i.test(file.name) ? `${base}-converted.rtf` : `${base}.rtf`;
        download(new Blob([rtf], { type: 'application/rtf' }), name);
        status.success(`Saved ${name}`);
      } catch (e) { console.warn(e); status.error(errorMessage(e)); }
    }, { iconName: 'FileText', variant: 'secondary' }),
  });
}
