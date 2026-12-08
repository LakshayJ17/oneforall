import { docConverter } from './_docs2-docui.js';
import { parseOdt } from './_docs2-odt.js';

export async function mount(root) {
  docConverter(root, {
    accept: '.odt,.fodt,.ott,application/vnd.oasis.opendocument.text',
    dropLabel: 'Choose an ODT document',
    dropHint: 'OpenDocument Text from LibreOffice, OpenOffice or Google Docs (.odt, .fodt).',
    parse: (f) => parseOdt(f),
    outputs: ['docx', 'pdf', 'html', 'txt', 'md'],
  });
}
