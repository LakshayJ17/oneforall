// XML Sitemap Generator + validator/inspector.
import { h, field, select, input, button, icon, results, formatBytes, download, createStatus } from '../../ui.js';
import { card, tabs, textarea, debounce, badge, fmt, kids, localToday } from './_web-common.js';
import { parseUrlList, buildSitemaps, validLastmod, FREQS, MAX_URLS, MAX_BYTES } from './_web-sitemap.mjs';

const NS = 'http://www.sitemaps.org/schemas/sitemap/0.9';

/** Inspect a sitemap document. Returns { kind, count, urls, problems:[{level,msg}], stats }. */
export function inspectSitemap(text, byteSize) {
  const problems = []; const P = (level, msg) => problems.push({ level, msg });
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const perr = doc.querySelector('parsererror');
  if (perr) { P('error', `Not well-formed XML: ${(perr.textContent || '').replace(/\s+/g, ' ').replace(/^This page contains the following errors:/, '').replace(/Below is a rendering.*$/, '').trim().slice(0, 200)}`); return { kind: 'invalid', count: 0, urls: [], problems, stats: {} }; }
  const rootEl = doc.documentElement; const name = rootEl.localName;
  if (name !== 'urlset' && name !== 'sitemapindex') { P('error', `Root element is <${rootEl.nodeName}>; a sitemap needs <urlset> or <sitemapindex>.`); return { kind: 'invalid', count: 0, urls: [], problems, stats: {} }; }
  if (rootEl.namespaceURI !== NS) P('error', `Missing or wrong namespace on <${name}>. It must be xmlns="${NS}"${rootEl.namespaceURI ? ` (found "${rootEl.namespaceURI}")` : ''}.`);
  if (!/^\s*<\?xml[^>]*encoding\s*=\s*["']utf-8["']/i.test(text.replace(/^﻿/, ''))) P('warn', 'No <?xml version="1.0" encoding="UTF-8"?> declaration. Sitemaps must be UTF-8.');
  const isIndex = name === 'sitemapindex';
  const items = [...rootEl.children].filter((c) => c.localName === (isIndex ? 'sitemap' : 'url'));
  const stray = [...rootEl.children].filter((c) => c.localName !== (isIndex ? 'sitemap' : 'url'));
  if (stray.length) P('error', `${stray.length} unexpected <${stray[0].nodeName}> element(s) directly inside <${name}>.`);
  const urls = []; const seen = new Map(); let dups = 0; let badLoc = 0; let badMod = 0; let badFreq = 0; let badPr = 0; let noLoc = 0; let withMod = 0; let images = 0; let alts = 0; let longUrl = 0;
  const hosts = new Map(); const firstBad = [];
  for (const it of items) {
    const get = (n) => { const el = [...it.children].find((c) => c.localName === n && c.namespaceURI === rootEl.namespaceURI); return el ? (el.textContent || '').trim() : null; };
    const loc = get('loc');
    if (!loc) { noLoc++; continue; }
    let ok = true;
    try { const u = new URL(loc); if (!/^https?:$/.test(u.protocol)) ok = false; else hosts.set(u.protocol + '//' + u.host, (hosts.get(u.protocol + '//' + u.host) || 0) + 1); } catch { ok = false; }
    if (!ok) { badLoc++; if (firstBad.length < 5) firstBad.push(loc.slice(0, 100)); }
    if (loc.length > 2048) longUrl++;
    if (seen.has(loc)) dups++; else seen.set(loc, 1);
    const lm = get('lastmod'); if (lm != null) { withMod++; if (!validLastmod(lm)) badMod++; }
    const cf = get('changefreq'); if (cf != null && !FREQS.includes(cf)) badFreq++;
    const pr = get('priority'); if (pr != null && !(/^\d(\.\d+)?$/.test(pr) && +pr >= 0 && +pr <= 1)) badPr++;
    images += [...it.children].filter((c) => c.localName === 'image').length;
    alts += [...it.children].filter((c) => c.localName === 'link' && c.getAttribute('hreflang')).length;
    urls.push({ loc, lastmod: lm || '', changefreq: cf || '', priority: pr || '' });
  }
  const what = isIndex ? 'sitemap' : 'URL';
  if (!items.length) P('error', `No <${isIndex ? 'sitemap' : 'url'}> entries found.`);
  if (noLoc) P('error', `${fmt(noLoc)} entr${noLoc === 1 ? 'y has' : 'ies have'} no <loc>.`);
  if (badLoc) P('error', `${fmt(badLoc)} ${what}${badLoc === 1 ? ' is' : 's are'} not a valid absolute http(s) URL, e.g. ${firstBad.map((s) => `"${s}"`).join(', ')}`);
  if (longUrl) P('error', `${fmt(longUrl)} URL(s) are longer than 2,048 characters.`);
  if (dups) P('warn', `${fmt(dups)} duplicate ${what}${dups === 1 ? '' : 's'}.`);
  if (badMod) P('error', `${fmt(badMod)} <lastmod> value(s) are not valid W3C dates (use YYYY-MM-DD or YYYY-MM-DDThh:mm:ss+00:00).`);
  if (badFreq) P('error', `${fmt(badFreq)} <changefreq> value(s) are not one of: ${FREQS.join(', ')}.`);
  if (badPr) P('error', `${fmt(badPr)} <priority> value(s) are outside 0.0-1.0.`);
  if (items.length > MAX_URLS) P('error', `${fmt(items.length)} entries: the limit is ${fmt(MAX_URLS)} per file. Split it and use a sitemap index.`);
  if (byteSize > MAX_BYTES) P('error', `File is ${formatBytes(byteSize)}: the limit is 50 MB uncompressed.`);
  if (hosts.size > 1) P('warn', `URLs point to ${hosts.size} different hosts (${[...hosts.keys()].slice(0, 4).join(', ')}). A sitemap should normally list one host, with one protocol.`);
  if (!isIndex && items.length && !withMod) P('warn', 'No <lastmod> dates. Google uses lastmod (when it is accurate) to decide what to re-crawl.');
  if (!problems.some((p) => p.level === 'error')) P('ok', `Valid ${isIndex ? 'sitemap index' : 'sitemap'}.`);
  return { kind: isIndex ? 'index' : 'urlset', count: items.length, urls, problems, stats: { unique: seen.size, withMod, images, alts, hosts: [...hosts.entries()] } };
}

export async function mount(root) {
  const today = localToday();
  const st = { text: '', base: '', lastmod: 'none', lastmodDate: today, changefreq: '', priority: 'none', images: '', alternates: '' };
  const ta = textarea({ class: 'textarea dv-ta', placeholder: 'https://example.com/\nhttps://example.com/about\nhttps://example.com/blog/post, 2026-01-15, weekly, 0.8', 'aria-label': 'URLs, one per line', oninput: (e) => { st.text = e.target.value; live(); } });
  const info = h('div', { class: 'wb-msgs' });
  const resEl = h('div', {});
  const status = createStatus();
  const live = debounce(() => {
    const n = st.text.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#')).length;
    info.replaceChildren(...kids(n ? h('span', { class: 'dv-muted' }, `${fmt(n)} line${n === 1 ? '' : 's'}`) : null));
  }, 150);
  const openIn = h('input', { type: 'file', accept: '.txt,.csv,.tsv,text/plain,text/csv', hidden: true, onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { ta.value = st.text = await f.text(); live(); } } });
  const dateIn = input({ type: 'date', value: st.lastmodDate, 'aria-label': 'Last modified date', hidden: true, oninput: (e) => { st.lastmodDate = e.target.value; } });

  function parseExtra(entries) {
    const by = new Map(entries.map((e) => [e.loc, e])); const errs = [];
    const norm = (u) => { try { return new URL(u.trim()).href; } catch { return null; } };
    st.images.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((l, i) => {
      const [p, img] = l.split(/\s*\|\s*|\t/); const e = by.get(norm(p || '') || ''); const iu = norm(img || '');
      if (!e) errs.push(`Images line ${i + 1}: page URL is not in the list above.`); else if (!iu) errs.push(`Images line ${i + 1}: image URL is not valid.`); else (e.images ||= []).push(iu);
    });
    st.alternates.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((l, i) => {
      const [p, lang, alt] = l.split(/\s*\|\s*|\t/); const e = by.get(norm(p || '') || ''); const au = norm(alt || '');
      if (!e) errs.push(`Languages line ${i + 1}: page URL is not in the list above.`); else if (!lang || !au) errs.push(`Languages line ${i + 1}: expected "page URL | language | alternate URL".`); else (e.alternates ||= []).push({ lang, href: au });
    });
    return errs;
  }

  async function run() {
    resEl.replaceChildren(); status.clear();
    const { entries, errors, duplicates } = parseUrlList(st.text, { base: st.base });
    if (!entries.length) { status.error(errors.length ? `No valid URLs. First problem: line ${errors[0].line}: "${errors[0].text}" ${errors[0].msg}.` : 'Add at least one URL.'); return; }
    const extraErrs = parseExtra(entries);
    const lm = st.lastmod === 'today' ? today : st.lastmod === 'date' ? st.lastmodDate : '';
    const { files, index } = buildSitemaps(entries, { lastmod: lm, changefreq: st.changefreq, priority: st.priority, baseUrl: st.base, indexLastmod: today });
    const items = [...(index ? [{ name: index.name, blob: new Blob([index.xml], { type: 'application/xml' }), note: `index of ${files.length} files` }] : []),
      ...files.map((f) => ({ name: f.name, blob: new Blob([f.xml], { type: 'application/xml' }), note: `${fmt(f.urls)} URLs` }))];
    const msgs = [];
    if (duplicates) msgs.push(['warn', `${fmt(duplicates)} duplicate URL${duplicates === 1 ? '' : 's'} removed.`]);
    if (errors.length) msgs.push(['err', `${fmt(errors.length)} problem${errors.length === 1 ? '' : 's'} in your list: ${errors.slice(0, 5).map((e) => `line ${e.line} "${e.text}" (${e.msg})`).join('; ')}${errors.length > 5 ? '...' : ''}`]);
    extraErrs.slice(0, 5).forEach((m) => msgs.push(['err', m]));
    if (index) msgs.push(['ok', `Split into ${files.length} files (limit: ${fmt(MAX_URLS)} URLs or 50 MB each). Upload them all, and submit ${index.name} to search engines.`]);
    resEl.replaceChildren(...kids(
      h('div', { class: 'wb-msgs', style: { marginBottom: '12px' } }, msgs.map(([k, m]) => h('div', { class: `wb-msg ${k}` }, icon(k === 'ok' ? 'CircleCheck' : 'TriangleAlert', 16), h('span', {}, m)))),
      results(items, { zipName: 'sitemaps.zip', title: `${fmt(entries.length)} URL${entries.length === 1 ? '' : 's'} in ${items.length === 1 ? 'sitemap.xml' : `${items.length} files`}`, onReset: () => { resEl.replaceChildren(); } }),
      files.length === 1 && files[0].bytes < 200000 ? h('pre', { class: 'dv-out wb-code', style: { marginTop: '12px' } }, files[0].xml) : null));
  }

  // ---------- validator
  const vOut = h('div', { class: 'wb-stack' });
  const vTa = textarea({ class: 'textarea dv-ta', placeholder: 'Paste sitemap XML here, or open a .xml / .xml.gz file...', 'aria-label': 'Sitemap XML' });
  let vUrls = [];
  const validate = (text, size, fname) => {
    if (!text.trim()) { vOut.replaceChildren(); return; }
    const r = inspectSitemap(text, size ?? new Blob([text]).size);
    vUrls = r.urls;
    const errN = r.problems.filter((p) => p.level === 'error').length;
    vOut.replaceChildren(...kids(
      h('div', { class: 'wb-row' }, badge(errN ? 'bad' : 'ok', errN ? `${errN} error${errN === 1 ? '' : 's'}` : 'Valid'), h('strong', { 'data-kind': r.kind, 'data-count': r.count }, r.kind === 'invalid' ? 'Not a sitemap' : `${r.kind === 'index' ? 'Sitemap index' : 'Sitemap'} · ${fmt(r.count)} ${r.kind === 'index' ? 'sitemaps' : 'URLs'}${fname ? ` · ${fname}` : ''} · ${formatBytes(size ?? new Blob([text]).size)}`)),
      h('div', { class: 'wb-msgs' }, r.problems.map((p) => h('div', { class: `wb-msg ${p.level === 'error' ? 'err' : p.level}` }, icon(p.level === 'ok' ? 'CircleCheck' : p.level === 'warn' ? 'TriangleAlert' : 'CircleX', 16), h('span', {}, p.msg)))),
      r.count ? h('div', { class: 'wb-row' }, h('span', { class: 'dv-muted' }, `${fmt(r.stats.unique)} unique · ${fmt(r.stats.withMod)} with lastmod${r.stats.images ? ` · ${fmt(r.stats.images)} images` : ''}${r.stats.alts ? ` · ${fmt(r.stats.alts)} hreflang links` : ''}`),
        button('Export URL list (.txt)', () => download(new Blob([vUrls.map((u) => u.loc).join('\n') + '\n'], { type: 'text/plain' }), 'urls.txt'), { variant: 'secondary', iconName: 'Download', class: 'btn btn-secondary btn-sm' }),
        button('Export CSV', () => download(new Blob(['url,lastmod,changefreq,priority\n' + vUrls.map((u) => [u.loc, u.lastmod, u.changefreq, u.priority].map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n') + '\n'], { type: 'text/csv' }), 'sitemap-urls.csv'), { variant: 'ghost', iconName: 'Download', class: 'btn btn-ghost btn-sm' })) : null,
      r.count ? h('div', { class: 'wb-scroll', style: { maxHeight: '320px', overflowY: 'auto' } }, h('table', { class: 'dv-table' }, h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'URL'), h('th', {}, 'lastmod'))), h('tbody', {}, r.urls.slice(0, 200).map((u, i) => h('tr', {}, h('td', {}, String(i + 1)), h('td', { class: 'dv-mono' }, u.loc), h('td', {}, u.lastmod)))))) : null,
      r.count > 200 ? h('p', { class: 'dv-muted' }, `Showing the first 200 of ${fmt(r.count)}.`) : null));
  };
  vTa.addEventListener('input', debounce(() => validate(vTa.value), 250));
  const vOpen = h('input', { type: 'file', accept: '.xml,.gz,application/xml,text/xml,application/gzip', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      let text; let size = f.size;
      const head = new Uint8Array(await f.slice(0, 2).arrayBuffer());
      if (head[0] === 0x1f && head[1] === 0x8b) { const buf = await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); size = buf.byteLength; text = new TextDecoder().decode(buf); } else text = await f.text();
      vTa.value = text.length > 400000 ? `${text.slice(0, 400000)}\n... (file too large to show in full; the whole file was checked)` : text;
      validate(text, size, f.name);
    } catch (err) { vOut.replaceChildren(h('div', { class: 'wb-msg err' }, icon('CircleX', 16), h('span', {}, `Could not read the file: ${err.message}`))); }
  } });

  root.append(tabs([
    ['gen', 'Generate', () => h('div', { class: 'wb-stack' }, h('div', { class: 'wb-two' },
      card('URLs', ta, h('div', { class: 'wb-row' }, button('Open .txt / .csv', () => openIn.click(), { variant: 'ghost', iconName: 'FolderOpen' }), openIn, info),
        h('p', { class: 'dv-muted' }, 'One URL per line. Optionally add a date, change frequency and priority after a comma. Nothing is crawled: only the URLs you list are included.')),
      card('Options',
        field('Site address (for paths like /about and for the index file)', input({ type: 'url', placeholder: 'https://example.com', oninput: (e) => { st.base = e.target.value; } })),
        h('div', { class: 'wb-grid' },
          field('Last modified', select([['none', 'Leave out'], ['today', 'Today'], ['date', 'Pick a date']], st.lastmod, (v) => { st.lastmod = v; dateIn.hidden = v !== 'date'; })),
          field('Change frequency', select([['', 'Leave out'], ...FREQS.map((f) => [f, f])], st.changefreq, (v) => { st.changefreq = v; })),
          field('Priority', select([['none', 'Leave out'], ['auto', 'Auto (by URL depth)'], ['1.0', '1.0'], ['0.8', '0.8'], ['0.5', '0.5'], ['0.3', '0.3']], st.priority, (v) => { st.priority = v; }))),
        dateIn,
        h('p', { class: 'dv-muted' }, 'Per-line values win over these defaults. Google ignores changefreq and priority; lastmod is used when it is accurate.'),
        h('details', {}, h('summary', { class: 'field-label' }, 'Images and language versions (optional)'),
          h('div', { class: 'wb-stack', style: { marginTop: '10px' } },
            field('Images: "page URL | image URL" per line', h('textarea', { class: 'textarea', rows: 3, style: { minHeight: '70px' }, placeholder: 'https://example.com/ | https://example.com/hero.jpg', oninput: (e) => { st.images = e.target.value; } })),
            field('Languages: "page URL | language | alternate URL" per line', h('textarea', { class: 'textarea', rows: 3, style: { minHeight: '70px' }, placeholder: 'https://example.com/ | de | https://example.com/de/', oninput: (e) => { st.alternates = e.target.value; } })))))),
    h('div', { class: 'run-row' }, button('Create sitemap', run, { iconName: 'Map' })), status.el, resEl)],
    ['check', 'Validate', () => h('div', { class: 'wb-two' }, card('Sitemap', vTa, h('div', { class: 'wb-row' }, button('Open .xml or .xml.gz', () => vOpen.click(), { variant: 'secondary', iconName: 'FolderOpen' }), vOpen)), card('Report', vOut, h('p', { class: 'dv-muted' }, 'Checks XML well-formedness, the sitemap namespace, URL validity, duplicates, dates, and the 50,000-URL / 50 MB limits.')))],
  ]));
}
