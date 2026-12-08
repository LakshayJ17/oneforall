// XML sitemap builder (sitemaps.org 0.9) with automatic splitting. Pure logic, Node-testable.

export const MAX_URLS = 50000;
export const MAX_BYTES = 52428800; // 50 MiB uncompressed
export const FREQS = ['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never'];

export const xmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const byteLen = (s) => new TextEncoder().encode(s).length;

/** Validate + normalise one URL. Returns { url } or { error }. */
export function normalizeUrl(raw, base = '') {
  let s = String(raw).trim();
  if (!s) return { error: 'empty' };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    if (/\s/.test(s) && !s.startsWith('/')) return { error: 'not a valid URL' };
    if (base && (s.startsWith('/') || !/^[\w-]+(\.[\w-]+)+/.test(s))) s = base.replace(/\/+$/, '') + (s.startsWith('/') ? s : `/${s}`);
    else s = `https://${s}`;
  }
  let u;
  try { u = new URL(s); } catch { return { error: 'not a valid URL' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { error: 'must be http or https' };
  u.hash = '';
  const href = u.href;
  if (href.length > 2048) return { error: 'longer than 2,048 characters' };
  return { url: href };
}

/** W3C datetime check used by sitemaps: YYYY, YYYY-MM, YYYY-MM-DD or full timestamp with zone. */
export function validLastmod(s) {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?)?)?$/.exec(s);
  if (!m) return false;
  const [, y, mo, d, hh, mm, ss] = m;
  if (mo && (+mo < 1 || +mo > 12)) return false;
  if (d) { const dim = new Date(Date.UTC(+y, +mo, 0)).getUTCDate(); if (+d < 1 || +d > dim) return false; }
  if (hh && (+hh > 23 || +mm > 59 || (ss && +ss > 59))) return false;
  return true;
}

/**
 * Parse pasted text: one URL per line, optionally "url, lastmod, changefreq, priority" (comma or tab separated).
 * Returns { entries:[{loc,lastmod,changefreq,priority}], errors:[{line,text,msg}], duplicates }.
 */
export function parseUrlList(text, { base = '' } = {}) {
  const entries = []; const errors = []; const seen = new Set(); let duplicates = 0; let firstLine = true;
  String(text).split(/\r\n|\r|\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const isFirst = firstLine; firstLine = false;
    if (isFirst && /^"?(url|loc|address|link)"?\s*([,;\t]|$)/i.test(line)) return; // header row
    const cells = line.includes('\t') ? line.split('\t') : line.split(/\s*,\s*(?=(?:\d{4}[\d\-T:.+Z]*|always|hourly|daily|weekly|monthly|yearly|never|[01](?:\.\d+)?)\s*(?:,|$))/i);
    const first = cells[0].trim().replace(/^"|"$/g, '');
    const n = normalizeUrl(first, base);
    if (n.error) { errors.push({ line: i + 1, text: first.slice(0, 80), msg: n.error }); return; }
    if (seen.has(n.url)) { duplicates++; return; }
    seen.add(n.url);
    const e = { loc: n.url };
    for (const c of cells.slice(1).map((x) => x.trim()).filter(Boolean)) {
      if (FREQS.includes(c.toLowerCase())) e.changefreq = c.toLowerCase();
      else if (/^[01](\.\d+)?$/.test(c) && +c <= 1) e.priority = c;
      else if (validLastmod(c)) e.lastmod = c;
      else errors.push({ line: i + 1, text: c.slice(0, 40), msg: 'unrecognised value (expected a date, a change frequency or a priority 0-1)' });
    }
    entries.push(e);
  });
  return { entries, errors, duplicates };
}

function urlXml(e, opts) {
  const lastmod = e.lastmod || opts.lastmod || '';
  const freq = e.changefreq || opts.changefreq || '';
  let pr = e.priority ?? '';
  if (pr === '' && opts.priority === 'auto') {
    const depth = new URL(e.loc).pathname.split('/').filter(Boolean).length;
    pr = Math.max(0.3, 1 - depth * 0.2).toFixed(1);
  } else if (pr === '' && opts.priority && opts.priority !== 'none') pr = opts.priority;
  let s = `  <url>\n    <loc>${xmlEsc(e.loc)}</loc>\n`;
  if (lastmod) s += `    <lastmod>${xmlEsc(lastmod)}</lastmod>\n`;
  if (freq) s += `    <changefreq>${freq}</changefreq>\n`;
  if (pr !== '') s += `    <priority>${Number(pr).toFixed(1)}</priority>\n`;
  for (const a of e.alternates || []) s += `    <xhtml:link rel="alternate" hreflang="${xmlEsc(a.lang)}" href="${xmlEsc(a.href)}" />\n`;
  for (const img of e.images || []) s += `    <image:image>\n      <image:loc>${xmlEsc(img)}</image:loc>\n    </image:image>\n`;
  return s + '  </url>\n';
}

/**
 * Build sitemap file(s). opts: { lastmod, changefreq, priority ('none'|'auto'|'0.5'), baseUrl (for the index), maxUrls, maxBytes, indexLastmod }
 * Returns { files:[{name, xml, urls, bytes}], index:{name, xml}|null }.
 */
export function buildSitemaps(entries, opts = {}) {
  const maxUrls = opts.maxUrls || MAX_URLS; const maxBytes = opts.maxBytes || MAX_BYTES;
  const hasAlt = entries.some((e) => e.alternates && e.alternates.length);
  const hasImg = entries.some((e) => e.images && e.images.length);
  const head = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${hasAlt ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : ''}${hasImg ? ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"' : ''}>\n`;
  const tail = '</urlset>\n';
  const overhead = byteLen(head) + byteLen(tail);
  const chunks = []; let cur = []; let bytes = overhead; let count = 0;
  for (const e of entries) {
    const x = urlXml(e, opts); const b = byteLen(x);
    if (count && (count + 1 > maxUrls || bytes + b > maxBytes)) { chunks.push({ parts: cur, urls: count, bytes }); cur = []; bytes = overhead; count = 0; }
    cur.push(x); bytes += b; count++;
  }
  if (count || !chunks.length) chunks.push({ parts: cur, urls: count, bytes });
  const multi = chunks.length > 1;
  const files = chunks.map((c, i) => ({ name: multi ? `sitemap-${i + 1}.xml` : 'sitemap.xml', xml: head + c.parts.join('') + tail, urls: c.urls, bytes: c.bytes }));
  let index = null;
  if (multi) {
    const base = (opts.baseUrl || '').trim().replace(/\/+$/, '') || guessOrigin(entries);
    const lm = opts.indexLastmod || '';
    index = { name: 'sitemap-index.xml', xml: `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files.map((f) => `  <sitemap>\n    <loc>${xmlEsc(`${base}/${f.name}`)}</loc>\n${lm ? `    <lastmod>${xmlEsc(lm)}</lastmod>\n` : ''}  </sitemap>\n`).join('')}</sitemapindex>\n` };
  }
  return { files, index };
}

function guessOrigin(entries) { try { return new URL(entries[0].loc).origin; } catch { return 'https://example.com'; } }
