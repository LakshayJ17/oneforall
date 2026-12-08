import { h, field, select, segmented, checkbox, button } from '../../ui.js';
import { codeInput, codeOutput, card, errorBox, muted } from './_dev2-common.js';

const SAMPLE_HTML = `<h1>Release notes</h1>
<p>Version <strong>2.0</strong> is <em>out now</em>. See the <a href="https://example.com/docs">documentation</a>.</p>
<ul><li>Faster startup</li><li>New <code>--watch</code> flag</li><li><del>Legacy mode</del> removed</li></ul>
<ul><li><input type="checkbox" checked> Write tests</li><li><input type="checkbox"> Ship it</li></ul>
<table><thead><tr><th>Platform</th><th align="right">Size</th></tr></thead><tbody><tr><td>macOS</td><td align="right">12 MB</td></tr><tr><td>Linux</td><td align="right">11 MB</td></tr></tbody></table>
<pre><code class="language-js">const answer = 42;
console.log(answer);</code></pre>
<blockquote><p>Simple things should be simple.</p></blockquote>
<p><img src="https://example.com/logo.png" alt="Logo"></p>`;
const SAMPLE_MD = `# Release notes\n\nVersion **2.0** is *out now*. See the [documentation](https://example.com/docs).\n\n- Faster startup\n- New \`--watch\` flag\n- ~~Legacy mode~~ removed\n\n| Platform | Size |\n| --- | ---: |\n| macOS | 12 MB |\n| Linux | 11 MB |\n\n\`\`\`js\nconst answer = 42;\n\`\`\`\n\n> Simple things should be simple.\n`;

let libs;
async function load() {
  if (!libs) libs = Promise.all([import('turndown'), import('turndown-plugin-gfm'), import('marked'), import('dompurify')]).then(([t, g, m, d]) => ({ Turndown: t.default, gfm: g.gfm || g.default?.gfm, marked: m.marked, purify: d.default }));
  return libs;
}

/** HTML → Markdown. Scripts/styles are dropped; GFM tables, strikethrough and task lists are supported. */
export async function htmlToMarkdown(html, o = {}) {
  const { Turndown, gfm, purify } = await load();
  // Sanitise first: removes scripts, styles, event handlers and comments before conversion.
  const clean = purify.sanitize(html, { WHOLE_DOCUMENT: false, FORBID_TAGS: ['style', 'script', 'noscript', 'template', 'svg', 'math'], ADD_ATTR: ['align', 'checked'] });
  const td = new Turndown({ headingStyle: o.heading || 'atx', bulletListMarker: o.bullet || '-', codeBlockStyle: o.code || 'fenced', emDelimiter: o.em || '*', strongDelimiter: '**', linkStyle: o.links || 'inlined', hr: '---', fence: '```' });
  td.use(gfm);
  td.addRule('fencedLang', { filter: (n) => n.nodeName === 'PRE' && n.firstChild && n.firstChild.nodeName === 'CODE' && (o.code || 'fenced') === 'fenced',
    replacement: (c, n) => { const code = n.firstChild; const lang = (/(?:language|lang)-([\w+#.-]+)/.exec(code.getAttribute('class') || '') || [])[1] || ''; const text = code.textContent.replace(/\n$/, ''); let fence = '```'; while (text.includes(fence)) fence += '`'; return `\n\n${fence}${lang}\n${text}\n${fence}\n\n`; } });
  if (o.stripLinks) td.addRule('plainLinks', { filter: 'a', replacement: (c) => c });
  if (o.stripImages) td.addRule('noImages', { filter: 'img', replacement: () => '' });
  return td.turndown(clean).replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export async function markdownToHtml(md, o = {}) {
  const { marked, purify } = await load();
  const html = marked.parse(md, { gfm: true, breaks: !!o.breaks, async: false });
  return purify.sanitize(html, { ADD_ATTR: ['align', 'checked', 'disabled'] }).trim() + '\n';
}

export async function mount(root) {
  const st = { dir: 'h2m', heading: 'atx', bullet: '-', code: 'fenced', em: '*', links: 'inlined', stripLinks: false, stripImages: false, breaks: false, view: 'code' };
  const err = errorBox();
  const preview = h('div', { class: 'd2-preview d2-md', hidden: true });
  const out = codeOutput({ label: 'Markdown', getName: () => (st.dir === 'h2m' ? 'converted.md' : 'converted.html'), type: 'text/plain' });
  const inp = codeInput({ label: 'HTML', accept: '.html,.htm,.md,.markdown,.txt,text/html,text/markdown,text/plain', onInput: run, placeholder: 'Paste HTML, or copy part of a web page and paste it here...',
    onFile: (f) => { const md = /\.(md|markdown)$/i.test(f.name); if (md !== (st.dir === 'm2h')) setDir(md ? 'm2h' : 'h2m'); } });
  // Pasting rich text (from a web page, Word, Google Docs) gives us its HTML.
  inp.ta.addEventListener('paste', (e) => {
    if (st.dir !== 'h2m') return;
    const html = e.clipboardData && e.clipboardData.getData('text/html');
    const plain = e.clipboardData && e.clipboardData.getData('text/plain');
    if (html && !/^\s*</.test(plain || '')) { e.preventDefault(); inp.set(html.replace(/<!--(Start|End)Fragment-->/g, '').replace(/^[\s\S]*?<body[^>]*>|<\/body>[\s\S]*$/gi, '').trim()); }
  });
  const optBox = h('div', { class: 'd2-stack' });
  const sel = (label, key, options) => field(label, select(options, st[key], (v) => { st[key] = v; run(); }));
  const cb = (label, key) => checkbox(label, st[key], (v) => { st[key] = v; run(); });
  function renderOpts() {
    optBox.replaceChildren(st.dir === 'h2m'
      ? h('div', { class: 'd2-stack' }, h('div', { class: 'd2-fields' }, sel('Headings', 'heading', [['atx', '# Heading'], ['setext', 'Underlined']]), sel('Bullets', 'bullet', [['-', '- item'], ['*', '* item'], ['+', '+ item']]),
        sel('Code blocks', 'code', [['fenced', '``` fenced'], ['indented', 'Indented']]), sel('Emphasis', 'em', [['*', '*italic*'], ['_', '_italic_']]), sel('Links', 'links', [['inlined', 'Inline'], ['referenced', 'Reference list']])),
      h('div', { class: 'd2-row' }, cb('Remove links (keep text)', 'stripLinks'), cb('Remove images', 'stripImages')))
      : h('div', { class: 'd2-row' }, cb('Treat single line breaks as <br>', 'breaks')));
  }
  let dirSeg;
  function setDir(d) {
    st.dir = d;
    inp.el.querySelector('h3').textContent = d === 'h2m' ? 'HTML' : 'Markdown';
    out.el.querySelector('h3').textContent = d === 'h2m' ? 'Markdown' : 'HTML';
    const fresh = mkSeg(); dirSeg.replaceWith(fresh); dirSeg = fresh;
    renderOpts(); run();
  }
  const mkSeg = () => segmented([['h2m', 'HTML → Markdown'], ['m2h', 'Markdown → HTML']], st.dir, (v) => setDir(v));
  dirSeg = mkSeg();
  let seq = 0;
  async function run() {
    const src = inp.get(); const mine = ++seq;
    err.clear();
    if (!src.trim()) { out.set(''); preview.replaceChildren(); return; }
    try {
      const res = st.dir === 'h2m' ? await htmlToMarkdown(src, st) : await markdownToHtml(src, st);
      if (mine !== seq) return;
      out.set(res);
      const html = st.dir === 'h2m' ? await markdownToHtml(res) : res; // already sanitised
      if (mine !== seq) return;
      preview.innerHTML = html;
      preview.querySelectorAll('a').forEach((a) => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
    } catch (e) { if (mine === seq) { out.set(''); err.show(`Conversion failed: ${e.message}`); } }
  }
  const viewSeg = segmented([['code', 'Source'], ['preview', 'Preview']], st.view, (v) => { st.view = v; out.ta.hidden = v !== 'code'; preview.hidden = v !== 'preview'; });
  out.el.append(preview);
  root.append(h('div', { class: 'd2-stack' },
    card(h('div', { class: 'd2-row' }, dirSeg, h('span', { class: 'd2-grow' }), viewSeg), optBox,
      h('div', { class: 'd2-row' }, button('Load sample', () => inp.set(st.dir === 'h2m' ? SAMPLE_HTML : SAMPLE_MD), { variant: 'ghost' }),
        muted('Scripts, styles and tracking attributes are removed. The preview is sanitised.'))),
    h('div', { class: 'dv-split' }, inp.el, h('div', { class: 'dv-col' }, out.el, err.el))));
  renderOpts();
  inp.set(SAMPLE_HTML);
}
