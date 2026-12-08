// EPUB 2/3 reader: container.xml → OPF → spine → sanitized HTML with embedded images.
import { openZip, parseXml, kids, kid, desc, desc1, attr, resolvePath, dirOf, blobToDataURL, mimeOf } from './_docs2-common.js';
import { sanitizeKeepStyle } from './_docs2-docui.js';

const STYLE_PROPS = ['font-style', 'font-weight', 'text-align', 'text-decoration', 'text-decoration-line', 'font-variant'];

function zipPath(zip, p) {
  if (zip.file(p)) return p;
  try { const d = decodeURIComponent(p); if (zip.file(d)) return d; } catch { /* ignore */ }
  const lower = p.toLowerCase();
  const hit = Object.keys(zip.files).find((k) => k.toLowerCase() === lower);
  return hit || null;
}

/** Parse an EPUB file into { html, title, meta, toc, notes, cover, chapters }. */
export async function parseEpub(file, { onProgress } = {}) {
  const zip = await openZip(file, file.name);
  const enc = zip.file('META-INF/encryption.xml');
  if (enc) {
    // Font obfuscation (IDPF / Adobe) is harmless; any other encrypted content file means DRM.
    const x = parseXml(await enc.async('string'), 'encryption.xml');
    for (const ed of desc(x, 'EncryptedData')) {
      const algo = attr(desc1(ed, 'EncryptionMethod'), 'Algorithm') || '';
      const uri = attr(desc1(ed, 'CipherReference'), 'URI') || '';
      if (/idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/.test(algo)) continue;
      if (/\.(ttf|otf|woff2?)$/i.test(uri)) continue;
      throw new Error(`"${file.name}" is DRM-protected (encrypted). Only DRM-free EPUBs can be converted.`);
    }
  }
  const containerF = zip.file('META-INF/container.xml');
  let opfPath;
  if (containerF) {
    const c = parseXml(await containerF.async('string'), 'container.xml');
    opfPath = attr(desc1(c, 'rootfile'), 'full-path');
  }
  if (!opfPath || !zip.file(opfPath)) opfPath = Object.keys(zip.files).find((k) => /\.opf$/i.test(k));
  if (!opfPath) throw new Error(`"${file.name}" is not an EPUB (no package document found).`);
  const opf = parseXml(await zip.file(opfPath).async('string'), 'The package (OPF) file');
  const base = dirOf(opfPath);
  const metadata = desc1(opf, 'metadata');
  const dc = (name) => desc(metadata, name).map((e) => e.textContent.trim()).filter(Boolean);
  const manifest = new Map();
  for (const it of desc(desc1(opf, 'manifest'), 'item')) {
    manifest.set(attr(it, 'id'), { href: resolvePath(base, attr(it, 'href') || ''), type: attr(it, 'media-type') || '', props: attr(it, 'properties') || '' });
  }
  const spineEl = desc1(opf, 'spine');
  const spine = desc(spineEl, 'itemref').map((r) => ({ id: attr(r, 'idref'), linear: attr(r, 'linear') !== 'no' })).filter((r) => manifest.has(r.id));
  if (!spine.length) throw new Error(`"${file.name}" has an empty reading order (spine).`);

  // Cover image
  let coverItem = [...manifest.values()].find((m) => /\bcover-image\b/.test(m.props));
  if (!coverItem) {
    const metaCover = desc(metadata, 'meta').find((m) => attr(m, 'name') === 'cover');
    if (metaCover) coverItem = manifest.get(attr(metaCover, 'content'));
  }
  if (coverItem && !/^image\//.test(coverItem.type)) coverItem = null;

  const imgCache = new Map();
  let imageCount = 0;
  const imageUrl = async (p) => {
    const zp = zipPath(zip, p);
    if (!zp) return null;
    if (!imgCache.has(zp)) {
      const bytes = await zip.file(zp).async('uint8array');
      const m = [...manifest.values()].find((x) => x.href === zp);
      const type = (m && /^image\//.test(m.type) && m.type) || mimeOf(zp);
      imgCache.set(zp, await blobToDataURL(new Blob([bytes], { type })));
      imageCount++;
    }
    return imgCache.get(zp);
  };

  // TOC: EPUB 3 nav document, else NCX.
  const toc = [];
  const navItem = [...manifest.values()].find((m) => /\bnav\b/.test(m.props));
  if (navItem && zipPath(zip, navItem.href)) {
    try {
      const nd = new DOMParser().parseFromString(await zip.file(zipPath(zip, navItem.href)).async('string'), 'application/xhtml+xml');
      const nav = desc(nd, 'nav').find((n) => /toc/.test(attr(n, 'type') || '')) || desc1(nd, 'nav');
      const walk = (ol, level) => { for (const li of kids(ol, 'li')) { const a = kid(li, 'a') || kid(li, 'span'); if (a && a.textContent.trim()) toc.push({ title: a.textContent.replace(/\s+/g, ' ').trim(), level }); const sub = kid(li, 'ol'); if (sub) walk(sub, level + 1); } };
      if (nav) { const ol = kid(nav, 'ol'); if (ol) walk(ol, 0); }
    } catch (e) { console.warn('nav', e); }
  }
  if (!toc.length) {
    const ncxId = attr(spineEl, 'toc');
    const ncx = (ncxId && manifest.get(ncxId)) || [...manifest.values()].find((m) => m.type === 'application/x-dtbncx+xml');
    if (ncx && zipPath(zip, ncx.href)) {
      try {
        const nd = parseXml(await zip.file(zipPath(zip, ncx.href)).async('string'), 'toc.ncx');
        const walk = (el, level) => { for (const np of kids(el, 'navPoint')) { const t = desc1(kid(np, 'navLabel'), 'text'); if (t && t.textContent.trim()) toc.push({ title: t.textContent.replace(/\s+/g, ' ').trim(), level }); walk(np, level + 1); } };
        walk(desc1(nd, 'navMap'), 0);
      } catch (e) { console.warn('ncx', e); }
    }
  }

  const notes = new Set();
  const inert = document.implementation.createHTMLDocument('');
  const chapters = [];
  const parts = [];
  const items = spine.filter((s) => s.linear).concat(spine.filter((s) => !s.linear));
  let n = 0;
  for (const s of items) {
    n++;
    if (onProgress) onProgress(n / items.length);
    const m = manifest.get(s.id);
    const zp = zipPath(zip, m.href);
    if (!zp) { notes.add(`A chapter file is missing from the book (${m.href}).`); continue; }
    if (/^image\//.test(m.type)) { const u = await imageUrl(zp); if (u) parts.push(`<p style="text-align:center"><img src="${u}" alt=""></p>`); continue; }
    if (!/html|xml/.test(m.type) && !/\.x?html?$/i.test(zp)) continue;
    const src = await zip.file(zp).async('string');
    let doc = new DOMParser().parseFromString(src, 'application/xhtml+xml');
    if (doc.getElementsByTagName('parsererror').length || !doc.body) doc = new DOMParser().parseFromString(src, 'text/html');
    const body = doc.body || doc.documentElement;
    const dir = dirOf(zp);
    // Inline the rules of linked/embedded CSS that affect emphasis and alignment.
    const cssTexts = [];
    for (const l of desc(doc, 'link')) {
      if (!/stylesheet/i.test(attr(l, 'rel') || '')) continue;
      const cp = zipPath(zip, resolvePath(dir, (attr(l, 'href') || '').split('#')[0]));
      if (cp) cssTexts.push(await zip.file(cp).async('string'));
    }
    for (const st of desc(doc, 'style')) cssTexts.push(st.textContent);
    applyCss(body, cssTexts);
    // SVG cover wrappers → <img>
    for (const svg of [...desc(body, 'svg')]) {
      const im = desc1(svg, 'image');
      const href = im && (im.getAttribute('xlink:href') || attr(im, 'href'));
      if (href) {
        const img = doc.createElementNS('http://www.w3.org/1999/xhtml', 'img');
        img.setAttribute('src', href);
        img.setAttribute('alt', '');
        svg.replaceWith(img);
      } else svg.remove();
    }
    for (const img of [...desc(body, 'img')]) {
      const s2 = img.getAttribute('src') || '';
      if (/^(data:|https?:)/i.test(s2)) { if (/^https?:/i.test(s2)) img.removeAttribute('src'); continue; }
      const u = await imageUrl(resolvePath(dir, s2.split('#')[0]));
      if (u) img.setAttribute('src', u); else img.remove();
    }
    for (const a of desc(body, 'a')) {
      const href = a.getAttribute('href') || '';
      if (!/^(https?:|mailto:)/i.test(href)) a.replaceWith(...a.childNodes);
    }
    // Footnote back-references and empty anchors are noise in a linear document.
    for (const el of [...desc(body, 'a')]) if (!el.textContent.trim() && !desc(el, 'img').length) el.remove();
    // Move into an inert HTML document so the markup serializes as HTML (no xmlns, no self-closing tags).
    const holder = inert.createElement('div');
    for (const c of [...body.childNodes]) holder.append(inert.importNode(c, true));
    const clean = sanitizeKeepStyle(holder.innerHTML);
    if (!clean.replace(/<[^>]+>/g, '').trim() && !/<img/i.test(clean)) continue;
    const title = (desc1(body, 'h1') || desc1(body, 'h2') || {}).textContent;
    chapters.push({ path: zp, title: title ? title.replace(/\s+/g, ' ').trim() : '' });
    parts.push(clean);
  }
  if (!parts.length) throw new Error(`"${file.name}" has no readable chapters.`);
  let html = parts.join('\n<p data-page-break="1"></p>\n');
  // Put the cover first if the book does not show it already.
  if (coverItem) {
    const u = await imageUrl(coverItem.href);
    if (u && !html.slice(0, 4000).includes(u.slice(0, 200))) html = `<p style="text-align:center"><img src="${u}" alt="Cover"></p>\n<p data-page-break="1"></p>\n${html}`;
  }
  const title = dc('title')[0] || '';
  const meta = [];
  const add = (k, v) => { if (v) meta.push([k, v]); };
  add('Title', title);
  add('Author', dc('creator').join(', '));
  add('Language', dc('language').join(', '));
  add('Publisher', dc('publisher')[0]);
  add('Published', (dc('date')[0] || '').slice(0, 10));
  add('Identifier', dc('identifier')[0]);
  add('Subjects', dc('subject').slice(0, 6).join(', '));
  add('EPUB version', attr(opf.documentElement, 'version') || '');
  add('Chapters', String(chapters.length));
  add('Images', String(imageCount));
  const words = (html.replace(/<[^>]+>/g, ' ').match(/\S+/g) || []).length;
  add('Words', words.toLocaleString());
  const description = dc('description')[0];
  if (description) notes.add(`Description: ${description.replace(/<[^>]+>/g, '').slice(0, 400)}`);
  return { html, title, meta, toc, notes: [...notes], chapters };
}

/** Apply simple class/tag rules (emphasis, weight, alignment) from the book's CSS as inline styles. */
function applyCss(body, cssTexts) {
  if (!cssTexts.length || typeof CSSStyleSheet === 'undefined') return;
  for (const css of cssTexts) {
    let sheet;
    try { sheet = new CSSStyleSheet(); sheet.replaceSync(css.replace(/@import[^;]+;/g, '')); } catch { continue; }
    for (const rule of sheet.cssRules) {
      if (!rule.selectorText || /[:@]/.test(rule.selectorText)) continue;
      const decl = STYLE_PROPS.map((p) => [p, rule.style.getPropertyValue(p)]).filter(([, v]) => v && v !== 'normal' && v !== 'inherit' && v !== 'initial');
      if (!decl.length) continue;
      let els;
      try { els = body.querySelectorAll(rule.selectorText); } catch { continue; }
      for (const el of els) {
        if (!el.style) continue;
        for (const [p, v] of decl) {
          if (p === 'font-variant' && !/small-caps/.test(v)) continue;
          if (p === 'text-align' && /^(left|start|justify)$/.test(v)) continue;
          if (!el.style.getPropertyValue(p)) el.style.setProperty(p, v);
        }
      }
    }
  }
}
