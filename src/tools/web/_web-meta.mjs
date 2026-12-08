// Meta tag generation + audit rules. Pure (no DOM), Node-testable. Extraction from pasted HTML happens in the tool with DOMParser.

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const LIMITS = { titlePx: 580, titleChars: [30, 60], descPxDesktop: 920, descPxMobile: 680, descChars: [70, 160] };

export const DEFAULT_META = {
  title: '', description: '', canonical: '', lang: 'en', charset: true, viewport: true, index: true, follow: true, robotsExtra: [], themeColor: '', author: '', keywords: '',
  ogType: 'website', siteName: '', image: '', imageAlt: '', imageW: '', imageH: '', locale: '', ogTitle: '', ogDescription: '',
  twCard: 'summary_large_image', twSite: '', twCreator: '',
  favIco: '', favSvg: '', favApple: '', manifest: '',
  hreflang: [], // [{lang, url}]
  articleAuthor: '', published: '', modified: '',
};

const handle = (s) => { const t = String(s || '').trim(); return t ? (t.startsWith('@') ? t : `@${t}`) : ''; };

/** Build the <head> snippet. */
export function buildMeta(m0) {
  const m = { ...DEFAULT_META, ...m0 };
  const L = [];
  const meta = (name, content) => { if (String(content ?? '').trim() !== '') L.push(`<meta name="${name}" content="${esc(String(content).trim())}">`); };
  const prop = (p, content) => { if (String(content ?? '').trim() !== '') L.push(`<meta property="${p}" content="${esc(String(content).trim())}">`); };
  const link = (rel, href, extra = '') => { if (String(href ?? '').trim() !== '') L.push(`<link rel="${rel}" href="${esc(String(href).trim())}"${extra}>`); };
  if (m.charset) L.push('<meta charset="utf-8">');
  if (m.viewport) L.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  if (m.title.trim()) L.push(`<title>${esc(m.title.trim())}</title>`);
  meta('description', m.description);
  meta('keywords', m.keywords);
  meta('author', m.author);
  const robots = [m.index ? 'index' : 'noindex', m.follow ? 'follow' : 'nofollow', ...m.robotsExtra];
  if (!m.index || !m.follow || m.robotsExtra.length) meta('robots', robots.join(', '));
  link('canonical', m.canonical);
  meta('theme-color', m.themeColor);
  for (const a of m.hreflang) if (a.lang && a.url) L.push(`<link rel="alternate" hreflang="${esc(a.lang.trim())}" href="${esc(a.url.trim())}">`);
  const og = [];
  const before = L.length;
  prop('og:type', m.ogType);
  prop('og:title', m.ogTitle || m.title);
  prop('og:description', m.ogDescription || m.description);
  prop('og:url', m.canonical);
  prop('og:site_name', m.siteName);
  prop('og:image', m.image);
  if (m.image) { prop('og:image:alt', m.imageAlt); prop('og:image:width', m.imageW); prop('og:image:height', m.imageH); }
  prop('og:locale', m.locale);
  if (m.ogType === 'article') { prop('article:author', m.articleAuthor); prop('article:published_time', m.published); prop('article:modified_time', m.modified); }
  if (L.length > before) { L.splice(before, 0, '', '<!-- Open Graph (Facebook, LinkedIn, WhatsApp, iMessage, Slack...) -->'); }
  void og;
  const b2 = L.length;
  meta('twitter:card', m.twCard);
  meta('twitter:site', handle(m.twSite));
  meta('twitter:creator', handle(m.twCreator));
  meta('twitter:title', m.ogTitle || m.title);
  meta('twitter:description', m.ogDescription || m.description);
  meta('twitter:image', m.image);
  if (m.image) meta('twitter:image:alt', m.imageAlt);
  if (L.length > b2) L.splice(b2, 0, '', '<!-- X / Twitter -->');
  const b3 = L.length;
  link('icon', m.favIco, ' sizes="32x32"');
  link('icon', m.favSvg, ' type="image/svg+xml"');
  link('apple-touch-icon', m.favApple);
  link('manifest', m.manifest);
  if (L.length > b3) L.splice(b3, 0, '', '<!-- Icons -->');
  return L.join('\n').trim() + '\n';
}

/**
 * Audit extracted tags. x = { titles:[], descriptions:[], canonicals:[], robots, viewport, charset, lang, og:{}, twitter:{}, hreflang:[{lang,url}], h1Count }
 * Returns [{ level:'error'|'warn'|'ok', msg }].
 */
export function audit(x) {
  const out = []; const E = (msg) => out.push({ level: 'error', msg }); const W = (msg) => out.push({ level: 'warn', msg }); const OK = (msg) => out.push({ level: 'ok', msg });
  const abs = (u) => /^https?:\/\//i.test(u || '');
  if (!x.titles.length || !x.titles[0].trim()) E('No <title>. Search engines need one to show the page.');
  else {
    if (x.titles.length > 1) E(`${x.titles.length} <title> tags found. Keep exactly one.`);
    const n = [...x.titles[0].trim()].length;
    if (n < LIMITS.titleChars[0]) W(`Title is short (${n} characters). Aim for ${LIMITS.titleChars[0]}-${LIMITS.titleChars[1]}.`);
    else if (n > LIMITS.titleChars[1]) W(`Title is long (${n} characters) and will probably be cut off. Aim for ${LIMITS.titleChars[0]}-${LIMITS.titleChars[1]}.`);
    else OK(`Title length is good (${n} characters).`);
  }
  if (!x.descriptions.length || !x.descriptions[0].trim()) E('No meta description. Google will pick text from the page instead.');
  else {
    if (x.descriptions.length > 1) E(`${x.descriptions.length} meta descriptions found. Keep exactly one.`);
    const n = [...x.descriptions[0].trim()].length;
    if (n < LIMITS.descChars[0]) W(`Description is short (${n} characters). Aim for ${LIMITS.descChars[0]}-${LIMITS.descChars[1]}.`);
    else if (n > LIMITS.descChars[1]) W(`Description is long (${n} characters) and will be cut off. Aim for ${LIMITS.descChars[0]}-${LIMITS.descChars[1]}.`);
    else OK(`Description length is good (${n} characters).`);
  }
  if (!x.canonicals.length) W('No canonical link. Add one to avoid duplicate-content problems.');
  else { if (x.canonicals.length > 1) E(`${x.canonicals.length} canonical links found. Keep exactly one.`); if (!abs(x.canonicals[0])) E('Canonical URL should be absolute (start with https://).'); else OK('Canonical URL is set.'); }
  if (x.robots && /noindex/i.test(x.robots)) W(`robots is "${x.robots}": this page will NOT appear in search results.`);
  if (!x.viewport) E('No viewport meta tag. The page will not be mobile-friendly.'); else if (!/width\s*=\s*device-width/i.test(x.viewport)) W('Viewport does not include width=device-width.'); else if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/i.test(x.viewport)) W('Viewport blocks zooming (user-scalable=no / maximum-scale=1), which hurts accessibility.');
  if (!x.charset) W('No charset declared. Add <meta charset="utf-8"> first in <head>.');
  if (!x.lang) W('No lang attribute on <html>. Add e.g. <html lang="en">.');
  const og = x.og || {};
  for (const k of ['og:title', 'og:type', 'og:image', 'og:url']) if (!og[k]) W(`Missing ${k} (needed for good link previews).`);
  if (og['og:image'] && !abs(og['og:image'])) E('og:image must be an absolute URL: relative paths are ignored by Facebook, LinkedIn and WhatsApp.');
  if (og['og:image'] && !og['og:image:alt']) W('Add og:image:alt so screen-reader users know what the image shows.');
  if (og['og:url'] && x.canonicals[0] && og['og:url'].replace(/\/$/, '') !== x.canonicals[0].replace(/\/$/, '')) W('og:url and the canonical URL are different.');
  const tw = x.twitter || {};
  if (!tw['twitter:card']) W('Missing twitter:card. X will show a plain link (it falls back to Open Graph for title and image only when a card type is set).');
  else if (!['summary', 'summary_large_image', 'app', 'player'].includes(tw['twitter:card'])) E(`twitter:card "${tw['twitter:card']}" is not a valid card type.`);
  const hl = x.hreflang || [];
  if (hl.length) {
    const langs = hl.map((a) => a.lang.toLowerCase());
    if (new Set(langs).size !== langs.length) E('The same hreflang value is used more than once.');
    if (hl.some((a) => !abs(a.url))) E('hreflang URLs must be absolute.');
    if (hl.some((a) => !/^(x-default|[a-z]{2,3}(-[a-z0-9]{2,8})*)$/i.test(a.lang))) E('An hreflang value is not a valid language code (use e.g. en, en-GB, pt-BR, x-default).');
    if (!langs.includes('x-default')) W('hreflang set has no x-default fallback.');
    if (x.canonicals[0] && !hl.some((a) => a.url.replace(/\/$/, '') === x.canonicals[0].replace(/\/$/, ''))) W('hreflang links should include this page itself (a self-reference).');
  }
  if (x.h1Count != null && x.hasBody) { if (x.h1Count === 0) W('No <h1> heading on the page.'); else if (x.h1Count > 1) W(`${x.h1Count} <h1> headings. One main heading is clearer.`); }
  return out;
}
