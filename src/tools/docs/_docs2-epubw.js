// EPUB 3 writer (with EPUB 2 NCX fallback): chapters of sanitized HTML → valid .epub Blob.
import { getJSZip, esc } from './_docs2-common.js';

const XHTML_NS = 'http://www.w3.org/1999/xhtml';
const CORE_IMG = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/svg+xml': 'svg' };

export const EPUB_LANGS = [['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['it', 'Italian'], ['pt', 'Portuguese'], ['nl', 'Dutch'], ['ru', 'Russian'], ['pl', 'Polish'], ['tr', 'Turkish'], ['ar', 'Arabic'], ['he', 'Hebrew'], ['hi', 'Hindi'], ['bn', 'Bengali'], ['ur', 'Urdu'], ['zh', 'Chinese'], ['ja', 'Japanese'], ['ko', 'Korean'], ['id', 'Indonesian'], ['vi', 'Vietnamese'], ['th', 'Thai'], ['sv', 'Swedish'], ['da', 'Danish'], ['no', 'Norwegian'], ['fi', 'Finnish'], ['el', 'Greek'], ['uk', 'Ukrainian'], ['cs', 'Czech'], ['ro', 'Romanian'], ['hu', 'Hungarian']];
const RTL = new Set(['ar', 'he', 'ur', 'fa']);

const BOOK_CSS = `body { font-family: serif; line-height: 1.5; margin: 0 5%; }
h1, h2, h3, h4, h5, h6 { font-family: sans-serif; line-height: 1.25; page-break-after: avoid; break-after: avoid; }
h1 { font-size: 1.8em; margin: 1.5em 0 0.8em; text-align: center; }
h2 { font-size: 1.4em; margin: 1.2em 0 0.6em; }
h3 { font-size: 1.2em; margin: 1em 0 0.5em; }
p { margin: 0 0 0.8em; text-align: justify; }
img { max-width: 100%; height: auto; }
figure, .center { text-align: center; }
blockquote { margin: 1em 1.5em; font-style: italic; }
pre, code { font-family: monospace; font-size: 0.9em; }
pre { white-space: pre-wrap; background: #f4f4f4; padding: 0.5em; }
table { border-collapse: collapse; margin: 1em 0; }
th, td { border: 1px solid #999; padding: 0.25em 0.5em; }
hr { border: 0; border-top: 1px solid #999; margin: 1.5em 20%; }
.cover { margin: 0; padding: 0; text-align: center; }
.cover img { max-width: 100%; max-height: 100%; }
nav ol { list-style: none; }
`;

/** Split HTML into chapters at H1 (level 1) or H1/H2 (level 2); level 0 keeps one chapter. */
export function splitChapters(html, level = 1) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const chapters = [];
  let cur = null;
  const isSplit = (n) => n.nodeType === 1 && level > 0 && (n.tagName === 'H1' || (level >= 2 && n.tagName === 'H2'));
  for (const n of [...tpl.content.childNodes]) {
    if (n.nodeType === 3 && !n.data.trim()) { if (cur) cur.nodes.push(n); continue; }
    if (n.nodeType === 1 && n.getAttribute('data-page-break') === '1') continue;
    if (isSplit(n) || !cur) {
      cur = { title: isSplit(n) ? n.textContent.replace(/\s+/g, ' ').trim() : '', nodes: [] };
      chapters.push(cur);
    }
    cur.nodes.push(n);
  }
  return chapters
    .map((c, i) => {
      const div = document.createElement('div');
      div.append(...c.nodes);
      const words = (div.textContent.match(/\S+/g) || []).length;
      const hasImg = !!div.querySelector('img');
      return { title: c.title || (i === 0 ? 'Introduction' : `Chapter ${i + 1}`), html: div.innerHTML, words, hasImg };
    })
    .filter((c) => c.words || c.hasImg);
}

async function toCoreImage(src) {
  const blob = await (await fetch(src)).blob();
  if (CORE_IMG[blob.type]) return { blob, type: blob.type, ext: CORE_IMG[blob.type] };
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  c.getContext('2d').drawImage(bmp, 0, 0);
  if (bmp.close) bmp.close();
  const png = await new Promise((r) => c.toBlob(r, 'image/png'));
  return { blob: png, type: 'image/png', ext: 'png' };
}

/** Draw a simple typographic cover (JPEG Blob). */
export async function generateCover(title, author, { hue = 222 } = {}) {
  const W = 1600; const H = 2560;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, `hsl(${hue} 55% 28%)`);
  grad.addColorStop(1, `hsl(${(hue + 40) % 360} 60% 16%)`);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 6; g.strokeRect(90, 90, W - 180, H - 180);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const wrap = (text, font, maxW) => {
    g.font = font;
    const words = text.split(/\s+/).filter(Boolean);
    const lines = []; let line = '';
    for (const w of words) {
      const t = line ? `${line} ${w}` : w;
      if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    return lines;
  };
  let size = 170;
  let lines = wrap(title || 'Untitled', `bold ${size}px Georgia, 'Times New Roman', serif`, W - 360);
  while ((lines.length > 5 || lines.some((l) => g.measureText(l).width > W - 360)) && size > 70) { size -= 10; lines = wrap(title || 'Untitled', `bold ${size}px Georgia, 'Times New Roman', serif`, W - 360); }
  let y = H * 0.36 - ((lines.length - 1) * size * 1.15) / 2;
  for (const l of lines) { g.fillText(l, W / 2, y); y += size * 1.15; }
  g.fillRect(W / 2 - 160, y + 10, 320, 6);
  if (author) {
    const al = wrap(author, `${Math.round(size * 0.5)}px Helvetica, Arial, sans-serif`, W - 360);
    let ay = H * 0.82;
    for (const l of al.slice(0, 3)) { g.fillText(l, W / 2, ay); ay += size * 0.6; }
  }
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
}

function toXhtmlBody(html, imageFor, chapterNo) {
  const doc = document.implementation.createHTMLDocument('');
  const body = doc.body;
  body.innerHTML = html.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '');
  for (const el of body.querySelectorAll('[data-page-break]')) el.removeAttribute('data-page-break');
  // Obsolete HTML that EPUB 3 validators reject.
  for (const el of body.querySelectorAll('center, font, big, tt, strike, acronym')) {
    const rep = doc.createElement({ CENTER: 'div', FONT: 'span', BIG: 'span', TT: 'code', STRIKE: 's', ACRONYM: 'abbr' }[el.tagName]);
    if (el.tagName === 'CENTER') rep.setAttribute('style', 'text-align:center');
    if (el.getAttribute('style') && el.tagName !== 'CENTER') rep.setAttribute('style', el.getAttribute('style'));
    rep.append(...el.childNodes);
    el.replaceWith(rep);
  }
  for (const el of body.querySelectorAll('*')) {
    for (const a of ['align', 'valign', 'bgcolor', 'cellpadding', 'cellspacing', 'face', 'size', 'color', 'nowrap', 'frame', 'rules', 'summary', 'charset', 'name']) if (el.hasAttribute(a)) el.removeAttribute(a);
    if (el.tagName !== 'IMG') { el.removeAttribute('width'); el.removeAttribute('height'); }
    if (el.tagName === 'TABLE' && el.hasAttribute('border') && !/^(1|)$/.test(el.getAttribute('border'))) el.setAttribute('border', '1');
    if (el.tagName === 'IMG') for (const a of ['width', 'height']) if (el.hasAttribute(a) && !/^\d+$/.test(el.getAttribute(a))) el.removeAttribute(a);
  }
  let hn = 0;
  const anchors = [];
  for (const hd of body.querySelectorAll('h1,h2,h3')) { hd.id = `c${chapterNo}-h${++hn}`; anchors.push({ id: hd.id, level: +hd.tagName[1], title: hd.textContent.replace(/\s+/g, ' ').trim() }); }
  for (const img of body.querySelectorAll('img')) {
    const ref = imageFor(img.getAttribute('src') || '');
    if (ref) { img.setAttribute('src', ref); if (!img.hasAttribute('alt')) img.setAttribute('alt', ''); } else img.remove();
  }
  for (const a of body.querySelectorAll('a')) { const href = a.getAttribute('href') || ''; if (!/^(https?:|mailto:)/i.test(href)) a.removeAttribute('href'); }
  // Inline-level content directly in <body> is invalid in XHTML strict-ish readers: wrap stray text/inline nodes.
  for (const n of [...body.childNodes]) {
    if (n.nodeType === 3 && n.data.trim()) { const p = doc.createElement('p'); n.replaceWith(p); p.append(n); }
    else if (n.nodeType === 1 && /^(A|SPAN|STRONG|EM|B|I|U|IMG|CODE|SUB|SUP|BR|SMALL|MARK|S)$/.test(n.tagName)) { const p = doc.createElement('p'); n.replaceWith(p); p.append(n); }
  }
  const xml = new XMLSerializer().serializeToString(body).replace(/^<body xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"[^>]*>/, '').replace(/<\/body>$/, '');
  return { xml, anchors };
}

const xhtmlDoc = (title, lang, bodyXml, { css = true, bodyClass = '' } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="${XHTML_NS}" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${esc(lang)}" lang="${esc(lang)}"${RTL.has(lang) ? ' dir="rtl"' : ''}>
<head>
<meta charset="UTF-8"/>
<title>${esc(title)}</title>
${css ? '<link rel="stylesheet" type="text/css" href="style.css"/>' : ''}
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
${bodyXml}
</body>
</html>
`;

/**
 * chapters: [{ title, html }]
 * meta: { title, author, language, publisher, description, subject, date (YYYY-MM-DD), cover: Blob|null }
 * Returns Blob (application/epub+zip).
 */
export async function buildEpub(chapters, meta, { onProgress } = {}) {
  const JSZip = await getJSZip();
  const zip0 = new JSZip();
  // No directory entries: only real files in the container.
  const zip = { file: (p, d, opts = {}) => zip0.file(p, d, { createFolders: false, ...opts }), generateAsync: (...a) => zip0.generateAsync(...a) };
  const lang = (meta.language || 'en').trim() || 'en';
  const title = (meta.title || 'Untitled').trim();
  const uuid = (crypto.randomUUID && crypto.randomUUID()) || '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
  const uid = `urn:uuid:${uuid}`;
  const modified = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file('META-INF/container.xml', `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`);
  zip.file('OEBPS/style.css', BOOK_CSS);

  const manifest = [];
  const spine = [];
  // Images (deduplicated by source)
  const imgMap = new Map();
  const pending = [];
  let imgN = 0;
  const imageFor = (src) => {
    if (!/^(data:image\/|blob:)/.test(src)) return null;
    if (!imgMap.has(src)) { const name = `images/img-${String(++imgN).padStart(3, '0')}`; imgMap.set(src, { name, ready: null }); pending.push(src); }
    return imgMap.get(src).name; // extension fixed below
  };

  // Cover
  let coverRef = null;
  if (meta.cover) {
    const ci = await toCoreImage(URL.createObjectURL(meta.cover));
    coverRef = `images/cover.${ci.ext}`;
    zip.file(`OEBPS/${coverRef}`, ci.blob);
    manifest.push(`<item id="cover-image" href="${coverRef}" media-type="${ci.type}" properties="cover-image"/>`);
    zip.file('OEBPS/cover.xhtml', xhtmlDoc('Cover', lang, `<section epub:type="cover" class="cover"><img src="${coverRef}" alt="${esc(title)}"/></section>`, { bodyClass: 'cover' }));
    manifest.push('<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>');
    spine.push('<itemref idref="cover" linear="yes"/>');
  }

  const navEntries = [];
  const files = [];
  chapters.forEach((ch, i) => {
    const no = i + 1;
    const fname = `chapter-${String(no).padStart(3, '0')}.xhtml`;
    const { xml, anchors } = toXhtmlBody(ch.html, imageFor, no);
    files.push({ fname, xml, title: ch.title || `Chapter ${no}` });
    const subs = anchors.filter((a) => a.level > Math.min(...anchors.map((x) => x.level))).filter((a, k, arr) => a.level === Math.min(...arr.map((x) => x.level)));
    navEntries.push({ title: ch.title || `Chapter ${no}`, href: fname, subs: subs.map((s) => ({ title: s.title, href: `${fname}#${s.id}` })) });
    if (onProgress) onProgress((no / chapters.length) * 0.6);
  });
  // Write images with proper extensions, then patch references.
  const extFix = new Map();
  let done = 0;
  for (const src of pending) {
    const entry = imgMap.get(src);
    try {
      const ci = await toCoreImage(src);
      const path = `${entry.name}.${ci.ext}`;
      zip.file(`OEBPS/${path}`, ci.blob);
      manifest.push(`<item id="img${String(manifest.length).padStart(3, '0')}" href="${path}" media-type="${ci.type}"/>`);
      extFix.set(entry.name, path);
    } catch (e) { console.warn('EPUB image skipped', e); extFix.set(entry.name, null); }
    if (onProgress) onProgress(0.6 + (++done / pending.length) * 0.3);
  }
  for (const f of files) {
    let xml = f.xml.replace(/src="(images\/img-\d{3})"/g, (m, name) => (extFix.get(name) ? `src="${extFix.get(name)}"` : 'src=""'));
    xml = xml.replace(/<img [^>]*src=""[^>]*\/>/g, '');
    const id = f.fname.replace('.xhtml', '');
    zip.file(`OEBPS/${f.fname}`, xhtmlDoc(f.title, lang, xml));
    manifest.push(`<item id="${id}" href="${f.fname}" media-type="application/xhtml+xml"/>`);
    spine.push(`<itemref idref="${id}"/>`);
  }

  // Navigation document (EPUB 3) and NCX (EPUB 2 readers)
  const navOl = `<ol>\n${navEntries.map((e) => `  <li><a href="${e.href}">${esc(e.title)}</a>${e.subs.length ? `\n    <ol>\n${e.subs.map((s) => `      <li><a href="${s.href}">${esc(s.title)}</a></li>`).join('\n')}\n    </ol>\n  ` : ''}</li>`).join('\n')}\n</ol>`;
  zip.file('OEBPS/nav.xhtml', xhtmlDoc('Contents', lang, `<nav epub:type="toc" id="toc">\n<h1>Contents</h1>\n${navOl}\n</nav>\n<nav epub:type="landmarks" hidden="hidden">\n<ol>\n${coverRef ? '<li><a epub:type="cover" href="cover.xhtml">Cover</a></li>\n' : ''}<li><a epub:type="bodymatter" href="${navEntries[0] ? navEntries[0].href : 'nav.xhtml'}">Start</a></li>\n</ol>\n</nav>`));
  manifest.unshift('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>');
  let order = 0;
  const navPoints = navEntries.map((e) => `    <navPoint id="np${++order}" playOrder="${order}"><navLabel><text>${esc(e.title)}</text></navLabel><content src="${e.href}"/>${e.subs.map((s) => `\n      <navPoint id="np${++order}" playOrder="${order}"><navLabel><text>${esc(s.title)}</text></navLabel><content src="${s.href}"/></navPoint>`).join('')}</navPoint>`).join('\n');
  zip.file('OEBPS/toc.ncx', `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="${esc(lang)}">
  <head>
    <meta name="dtb:uid" content="${uid}"/>
    <meta name="dtb:depth" content="${navEntries.some((e) => e.subs.length) ? 2 : 1}"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${esc(title)}</text></docTitle>
  <navMap>
${navPoints}
  </navMap>
</ncx>
`);
  manifest.push('<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>');
  manifest.push('<item id="css" href="style.css" media-type="text/css"/>');

  const opt = (tag, v) => (v && String(v).trim() ? `    <dc:${tag}>${esc(String(v).trim())}</dc:${tag}>\n` : '');
  const date = meta.date && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(meta.date) ? meta.date : modified.slice(0, 10);
  zip.file('OEBPS/content.opf', `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${esc(lang)}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${uid}</dc:identifier>
    <dc:title>${esc(title)}</dc:title>
    <dc:language>${esc(lang)}</dc:language>
${meta.author ? `    <dc:creator id="creator">${esc(meta.author.trim())}</dc:creator>\n    <meta refines="#creator" property="role" scheme="marc:relators">aut</meta>\n` : ''}${opt('publisher', meta.publisher)}${opt('description', meta.description)}${opt('subject', meta.subject)}    <dc:date>${date}</dc:date>
    <meta property="dcterms:modified">${modified}</meta>
${coverRef ? '    <meta name="cover" content="cover-image"/>\n' : ''}  </metadata>
  <manifest>
${manifest.map((m) => `    ${m}`).join('\n')}
  </manifest>
  <spine toc="ncx"${RTL.has(lang) ? ' page-progression-direction="rtl"' : ''}>
${spine.map((s) => `    ${s}`).join('\n')}
  </spine>
${coverRef ? '  <guide>\n    <reference type="cover" title="Cover" href="cover.xhtml"/>\n  </guide>\n' : ''}</package>
`);
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip', compression: 'DEFLATE', compressionOptions: { level: 9 } }, (m) => onProgress && onProgress(0.9 + m.percent / 1000));
  return blob;
}
