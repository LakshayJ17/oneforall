// Markdown Table of Contents Generator: nested TOC with GitHub-style anchors, inserted between markers or at the top,
// plus a list of every link in the document.
import { h, field, select, checkbox, segmented } from '../../ui.js';
import { textInput, textOutput, card, fmt, table, copyButton, kids } from './_text-common.js';
import { buildToc, insertToc, extractLinks } from './_text-mdtoc.mjs';
import './_social.css';

const SAMPLE = `# Weather Station

A small project that logs temperature and humidity. See the [wiki][wiki] or <https://example.com/docs>.

<!-- toc -->
<!-- tocstop -->

## Getting started

### Install

\`\`\`bash
# This is a comment, not a heading
npm install weather-station
\`\`\`

### Configure

Edit \`config.json\`. Read [the config guide](https://example.com/config "Config").

## Usage

Run it and open http://localhost:8080 in your browser.

## FAQ

### Why are readings late?

Readings are sent every 5 minutes.

### Why are readings late?

Another question with the same title gets its own anchor.

Contributing
------------

Pull requests are welcome. ![badge](https://example.com/badge.svg)

[wiki]: https://example.com/wiki
`;

const LEVELS = [1, 2, 3, 4, 5, 6].map((n) => [n, `H${n}`]);

export async function mount(root) {
  const o = { minLevel: 1, maxLevel: 3, includeH1: false, bullet: '-', indent: 2, where: 'markers' };
  let links = [];
  let fileName = 'README.md';
  const tocOut = textOutput({ label: 'Table of contents', filename: 'toc.md', mime: 'text/markdown', short: true, stats: false, placeholder: 'The table of contents appears here.' });
  const docOut = textOutput({ label: 'Document with the TOC', filename: () => fileName, mime: 'text/markdown', placeholder: 'Your document with the table of contents inserted appears here.' });
  tocOut.ta.style.minHeight = '180px';
  const linkBox = h('div', { class: 'so-links' });
  const linkTitle = h('h3', {}, 'Links');

  const render = () => {
    const md = inp.value;
    if (!md.trim()) { tocOut.set(''); docOut.set(''); tocOut.setMessage(''); links = []; renderLinks(); return; }
    const r = buildToc(md, o);
    tocOut.set(r.toc);
    if (!r.items.length) {
      tocOut.setMessage(r.headings.length ? 'No headings in the chosen levels. Widen the levels or include H1.' : 'No headings found. Headings start with # or are underlined with === or ---.', 'err');
      docOut.set(md);
    } else {
      const ins = insertToc(md, r.toc, o.where);
      docOut.set(ins.doc);
      const where = { markers: 'between the <!-- toc --> markers', 'marker-open': 'after <!-- toc --> (a closing <!-- tocstop --> was added)', top: 'at the top, wrapped in <!-- toc --> markers so you can update it later', 'top-fallback': 'at the top, because no <!-- toc --> marker was found' }[ins.placed];
      tocOut.setMessage(`${r.items.length} of ${r.headings.length} heading${r.headings.length === 1 ? '' : 's'} listed. Inserted ${where}.`, 'ok');
    }
    links = extractLinks(md);
    renderLinks();
  };
  const renderLinks = () => {
    linkTitle.textContent = links.length ? `Links (${fmt(links.length)})` : 'Links';
    linkBox.replaceChildren(links.length ? table([{ label: 'Text' }, { label: 'URL', mono: true }, { label: 'Type' }, { label: 'Line', num: true }],
      links.map((l) => [l.text, l.url, h('span', { class: 'so-type' }, l.type), String(l.line)])) : h('div', { class: 'dv-muted' }, 'No links found.'));
  };
  const inp = textInput({ label: 'Markdown', value: SAMPLE, sample: SAMPLE, onChange: render, accept: '.md,.markdown,.mdx,.txt,text/markdown,text/plain', placeholder: 'Paste your Markdown (README, docs, notes) or drop a .md file...', onFile: (f) => { fileName = /\.(md|markdown|mdx)$/i.test(f.name) ? f.name : 'README.md'; } });
  const set = (k) => (v) => { o[k] = v; render(); };
  const opts = card(
    h('div', { class: 'dv-opts' },
      field('From', select(LEVELS, o.minLevel, (v) => set('minLevel')(+v))),
      field('To', select(LEVELS, o.maxLevel, (v) => set('maxLevel')(+v))),
      field('Bullets', segmented([['-', '-'], ['*', '*'], ['1.', '1.']], o.bullet, set('bullet'))),
      field('Indent', segmented([[2, '2 spaces'], [4, '4 spaces']], o.indent, set('indent'))),
      field('Insert', segmented([['markers', 'Between <!-- toc --> markers'], ['top', 'At the top']], o.where, set('where')))),
    h('div', { class: 'dv-opts' }, checkbox('Include H1 headings', o.includeH1, set('includeH1'))),
    h('p', { class: 'so-explain' }, 'Anchors follow GitHub rules: lowercase, punctuation removed, spaces become -, and repeated headings get -1, -2. Headings inside ``` code blocks are ignored. Numbered lists always nest by at least 3 spaces so they render correctly.'));
  root.append(h('div', { class: 'tx' }, opts,
    h('div', { class: 'dv-split' }, inp.el, h('div', { class: 'dv-col', style: { gap: '16px' } }, tocOut.el, docOut.el)),
    card(h('div', { class: 'dv-head' }, linkTitle, ...kids(
      copyButton(() => links.map((l) => l.url).join('\n'), { label: 'Copy URLs', variant: 'ghost' }),
      copyButton(() => links.map((l) => `- [${l.text.replace(/([[\]])/g, '\\$1')}](${l.url})`).join('\n'), { label: 'Copy as list', variant: 'ghost' }))),
    h('div', { class: 'so-muted' }, 'Inline links, images, <autolinks>, reference links and bare URLs. Links inside code are skipped.'), linkBox)));
  render();
}
