// Meta Tag & Open Graph Generator: form → <head> snippet, live Google / social previews, import + audit of pasted HTML.
import { h, field, select, input, checkbox, button, icon } from '../../ui.js';
import { card, tabs, codeBox, textarea, debounce, saved, save, badge, kids } from './_web-common.js';
import { buildMeta, audit, DEFAULT_META, LIMITS } from './_web-meta.mjs';

const KEY = 'ofa-web-meta';
let measureCtx;
/** Text width in px for a given CSS font, as Google measures snippets. */
export function textWidth(text, font) {
  measureCtx ||= document.createElement('canvas').getContext('2d');
  measureCtx.font = font;
  return measureCtx.measureText(text).width;
}
/** Cut text to maxPx, adding an ellipsis, at a word boundary when possible. */
export function truncatePx(text, font, maxPx) {
  if (textWidth(text, font) <= maxPx) return text;
  let lo = 0; let hi = text.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (textWidth(`${text.slice(0, mid)} ...`, font) <= maxPx) lo = mid; else hi = mid - 1; }
  let cut = text.slice(0, lo);
  const sp = cut.lastIndexOf(' ');
  if (sp > lo * 0.6) cut = cut.slice(0, sp);
  return `${cut.replace(/[\s,;:.–-]+$/, '')} ...`;
}

/** Pull tags out of an HTML document string. */
export function extractMeta(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const metas = [...doc.querySelectorAll('meta')];
  const byName = (n) => metas.filter((m) => (m.getAttribute('name') || '').toLowerCase() === n).map((m) => m.getAttribute('content') || '');
  const og = {}; const twitter = {};
  for (const m of metas) {
    const p = (m.getAttribute('property') || m.getAttribute('name') || '').toLowerCase();
    const c = m.getAttribute('content') || '';
    if (/^(og|article|fb):/.test(p) && !(p in og)) og[p] = c;
    if (/^twitter:/.test(p) && !(p in twitter)) twitter[p] = c;
  }
  const links = [...doc.querySelectorAll('link')];
  const rel = (r) => links.filter((l) => (l.getAttribute('rel') || '').toLowerCase().split(/\s+/).includes(r));
  const hasHead = /<head[\s>]/i.test(html) || /<title[\s>]/i.test(html) || metas.length > 0;
  return {
    hasHead,
    titles: [...doc.querySelectorAll('head > title, body > title')].map((t) => t.textContent || ''),
    descriptions: byName('description'), keywords: byName('keywords')[0] || '', author: byName('author')[0] || '',
    canonicals: rel('canonical').map((l) => l.getAttribute('href') || ''),
    robots: byName('robots')[0] || '', viewport: byName('viewport')[0] || '', themeColor: byName('theme-color')[0] || '',
    charset: !!doc.querySelector('meta[charset]') || metas.some((m) => /content-type/i.test(m.getAttribute('http-equiv') || '')),
    lang: /<html[^>]*\slang\s*=/i.test(html) ? doc.documentElement.getAttribute('lang') || '' : '',
    og, twitter,
    hreflang: rel('alternate').filter((l) => l.hasAttribute('hreflang')).map((l) => ({ lang: l.getAttribute('hreflang') || '', url: l.getAttribute('href') || '' })),
    icons: { ico: (rel('icon').find((l) => !/svg/.test(l.getAttribute('type') || '')) || { getAttribute: () => '' }).getAttribute('href') || '', svg: (rel('icon').find((l) => /svg/.test(l.getAttribute('type') || '')) || { getAttribute: () => '' }).getAttribute('href') || '', apple: (rel('apple-touch-icon')[0] || { getAttribute: () => '' }).getAttribute('href') || '', manifest: (rel('manifest')[0] || { getAttribute: () => '' }).getAttribute('href') || '' },
    h1Count: doc.querySelectorAll('h1').length, hasBody: /<body[\s>]/i.test(html),
  };
}

export async function mount(root) {
  const m = saved(KEY, { ...DEFAULT_META });
  if (!Array.isArray(m.hreflang)) m.hreflang = [];
  if (!Array.isArray(m.robotsExtra)) m.robotsExtra = [];
  let remoteOk = ''; // the image URL the user agreed to load for the previews
  let localImage = ''; // object URL of an uploaded preview image (never leaves the page)
  const out = codeBox('HTML for your <head>', { filename: 'meta-tags.html', type: 'text/html' });
  const previews = h('div', { class: 'wb-stack' });
  const titleInfo = h('div', { class: 'wb-stack', style: { gap: '4px' } });
  const descInfo = h('div', { class: 'wb-stack', style: { gap: '4px' } });

  const meter = (px, max, label) => {
    const pct = Math.min(100, (px / max) * 100);
    const cls = px > max ? 'err' : px < max * 0.45 ? 'warn' : '';
    return h('div', {}, h('div', { class: `wb-meter ${cls}` }, h('div', { style: { width: `${pct}%` } })), h('span', { class: 'field-hint' }, label));
  };

  const update = debounce(() => {
    save(KEY, m);
    out.set(buildMeta(m));
    const tPx = Math.round(textWidth(m.title, '20px Arial')); const dPx = Math.round(textWidth(m.description, '14px Arial'));
    const tN = [...m.title].length; const dN = [...m.description].length;
    titleInfo.replaceChildren(meter(tPx, LIMITS.titlePx, `${tN} characters · ${tPx} of ${LIMITS.titlePx} px${tPx > LIMITS.titlePx ? ' — will be cut off in Google' : tN && tN < 30 ? ' — a bit short' : ''}`));
    descInfo.replaceChildren(meter(dPx, LIMITS.descPxDesktop, `${dN} characters · ${dPx} of ${LIMITS.descPxDesktop} px (desktop), ${LIMITS.descPxMobile} px (mobile)${dPx > LIMITS.descPxDesktop ? ' — will be cut off' : dN && dN < 70 ? ' — a bit short' : ''}`));
    renderPreviews();
  }, 120);

  const bind = (k, attrs = {}) => { const el = input({ value: m[k] ?? '', ...attrs, oninput: (e) => { m[k] = e.target.value; update(); } }); el.dataset.k = k; return el; };
  const area = (k, attrs = {}) => { const el = textarea({ class: 'textarea prose', value: m[k] ?? '', rows: 3, style: { minHeight: '84px' }, ...attrs, oninput: (e) => { m[k] = e.target.value; update(); } }); el.value = m[k] ?? ''; el.dataset.k = k; return el; };

  // ---------- hreflang rows
  const hlWrap = h('div', { class: 'wb-list' });
  const renderHl = () => hlWrap.replaceChildren(...m.hreflang.map((a, i) => h('div', { class: 'wb-row' },
    input({ value: a.lang, placeholder: 'en-GB', 'aria-label': 'Language code', style: { flex: '0 0 110px', minWidth: '90px' }, oninput: (e) => { a.lang = e.target.value; update(); } }),
    input({ value: a.url, placeholder: 'https://example.com/uk/', 'aria-label': 'URL for this language', oninput: (e) => { a.url = e.target.value; update(); } }),
    h('button', { type: 'button', class: 'icon-btn', title: 'Remove', 'aria-label': 'Remove language', onclick: () => { m.hreflang.splice(i, 1); renderHl(); update(); } }, icon('X', 16)))));

  // ---------- form
  const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (localImage) URL.revokeObjectURL(localImage);
    localImage = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => { m.imageW = String(im.naturalWidth); m.imageH = String(im.naturalHeight); form.querySelector('[data-k=imageW]').value = m.imageW; form.querySelector('[data-k=imageH]').value = m.imageH; imgNote.textContent = `${f.name} — ${im.naturalWidth}×${im.naturalHeight}px${im.naturalWidth < 1200 ? '. Recommended: at least 1200×630.' : ''} (preview only; upload it to your site and enter its URL above)`; update(); };
    im.src = localImage;
  } });
  const imgNote = h('span', { class: 'field-hint' }, 'Recommended 1200×630 px. The image you pick stays on your device and is only used for the previews.');
  const robotsExtras = [['noarchive', 'noarchive'], ['nosnippet', 'nosnippet'], ['noimageindex', 'noimageindex'], ['max-image-preview:large', 'max-image-preview:large'], ['max-snippet:-1', 'max-snippet:-1']];
  const form = h('div', { class: 'wb-stack' },
    card('Page basics',
      field('Page title', bind('title', { placeholder: 'Blue Widgets — Free Shipping | Acme', maxlength: 300 })), titleInfo,
      field('Meta description', area('description', { placeholder: 'One or two sentences that make people want to click.' })), descInfo,
      h('div', { class: 'wb-grid' },
        h('div', { class: 'wb-wide' }, field('Canonical URL', bind('canonical', { type: 'url', placeholder: 'https://example.com/page' }), 'The one true address of this page. Also used for og:url.')),
        field('Language', bind('lang', { placeholder: 'en' }), 'For <html lang="…"> (shown in the audit).'),
        field('Author', bind('author')),
        field('Theme colour', h('div', { class: 'wb-row' }, h('input', { type: 'color', class: 'input color', value: /^#[0-9a-f]{6}$/i.test(m.themeColor) ? m.themeColor : '#ffffff', 'aria-label': 'Pick theme colour', oninput: (e) => { m.themeColor = e.target.value; form.querySelector('[data-k=themeColor]').value = e.target.value; update(); } }), bind('themeColor', { placeholder: '#0f172a', 'aria-label': 'Theme colour value' })))),
      h('div', { class: 'wb-row' },
        checkbox('Allow indexing', m.index, (v) => { m.index = v; update(); }), checkbox('Follow links', m.follow, (v) => { m.follow = v; update(); }),
        checkbox('Viewport tag', m.viewport, (v) => { m.viewport = v; update(); }), checkbox('UTF-8 charset', m.charset, (v) => { m.charset = v; update(); })),
      h('details', {}, h('summary', { class: 'field-label' }, 'More robots directives and keywords'),
        h('div', { class: 'wb-stack', style: { marginTop: '10px' } },
          h('div', { class: 'wb-row' }, robotsExtras.map(([v, l]) => checkbox(l, m.robotsExtra.includes(v), (on) => { m.robotsExtra = on ? [...m.robotsExtra, v] : m.robotsExtra.filter((x) => x !== v); update(); }))),
          field('Keywords', bind('keywords', { placeholder: 'widgets, blue widgets' }), 'Ignored by Google; a few other engines still read it.')))),
    card('Social sharing (Open Graph + X)',
      h('div', { class: 'wb-grid' },
        field('Type', select([['website', 'Website'], ['article', 'Article'], ['product', 'Product'], ['profile', 'Profile'], ['video.other', 'Video'], ['book', 'Book']], m.ogType, (v) => { m.ogType = v; artBox.hidden = v !== 'article'; update(); })),
        field('Site name', bind('siteName', { placeholder: 'Acme' })),
        field('Locale', bind('locale', { placeholder: 'en_US' })),
        h('div', { class: 'wb-wide' }, field('Share title (optional)', bind('ogTitle', { placeholder: 'Defaults to the page title' }))),
        h('div', { class: 'wb-wide' }, field('Share description (optional)', bind('ogDescription', { placeholder: 'Defaults to the meta description' }))),
        h('div', { class: 'wb-wide' }, field('Image URL', bind('image', { type: 'url', placeholder: 'https://example.com/share.jpg' }), 'Must be an absolute https:// URL.')),
        h('div', { class: 'wb-wide wb-row' }, button('Preview with a local image', () => fileIn.click(), { variant: 'secondary', iconName: 'ImageUp' }), fileIn, imgNote),
        h('div', { class: 'wb-wide' }, field('Image description (alt)', bind('imageAlt'))),
        field('Image width', bind('imageW', { inputmode: 'numeric', placeholder: '1200' })), field('Image height', bind('imageH', { inputmode: 'numeric', placeholder: '630' })),
        field('X card', select([['summary_large_image', 'Large image'], ['summary', 'Small square image']], m.twCard, (v) => { m.twCard = v; update(); })),
        field('X site handle', bind('twSite', { placeholder: '@acme' })), field('X author handle', bind('twCreator', { placeholder: '@jane' })))),
    card('Icons',
      h('div', { class: 'wb-grid' }, field('favicon.ico', bind('favIco', { placeholder: '/favicon.ico' })), field('SVG icon', bind('favSvg', { placeholder: '/icon.svg' })), field('Apple touch icon (180×180)', bind('favApple', { placeholder: '/apple-touch-icon.png' })), field('Web manifest', bind('manifest', { placeholder: '/site.webmanifest' })))),
    card('Languages (hreflang)', h('p', { class: 'dv-muted' }, 'List every language version of this page, including this one, plus x-default for everyone else.'), hlWrap,
      h('div', { class: 'wb-row' }, button('Add language', () => { m.hreflang.push({ lang: '', url: '' }); renderHl(); }, { variant: 'secondary', iconName: 'Plus' }),
        button('Add x-default', () => { if (!m.hreflang.some((a) => a.lang === 'x-default')) { m.hreflang.push({ lang: 'x-default', url: m.canonical || '' }); renderHl(); update(); } }, { variant: 'ghost' }))));
  const artBox = h('div', { class: 'wb-grid', hidden: m.ogType !== 'article' }, field('Article author URL', bind('articleAuthor', { type: 'url' })), field('Published', bind('published', { type: 'datetime-local' })), field('Modified', bind('modified', { type: 'datetime-local' })));
  form.children[1].append(artBox);
  renderHl();

  // ---------- previews
  function renderPreviews() {
    let host = 'example.com'; let crumb = '';
    try { const u = new URL(m.canonical); host = u.hostname; crumb = u.pathname.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return s; } }).join(' › '); } catch { /* keep default */ }
    const site = m.siteName || host.replace(/^www\./, '');
    const title = m.title || 'Your page title';
    const desc = m.description || 'Your meta description appears here. Write one or two sentences that tell searchers what they will find.';
    const sTitle = m.ogTitle || title; const sDesc = m.ogDescription || desc;
    // A remote image is only fetched after the user asks for it: this tool makes no network requests on its own.
    const remote = /^https?:\/\//i.test(m.image) ? m.image : '';
    const img = localImage || (remote && remoteOk === remote ? remote : '');
    const imgEl = () => h('div', { class: 'wb-sc-img', style: img ? { backgroundImage: `url("${img.replace(/"/g, '%22')}")` } : {} }, img ? null
      : remote ? h('button', { type: 'button', class: 'btn btn-secondary btn-sm', title: 'Downloads the image from its address to show it here', onclick: () => { remoteOk = remote; renderPreviews(); } }, 'Load image') : 'No image');
    const google = (mobile) => h('div', { class: `wb-prev${mobile ? ' mobile' : ''}` },
      h('div', { class: 'wb-g-url' }, h('span', { class: 'wb-g-fav' }, site[0] ? site[0].toUpperCase() : '•'), h('span', {}, h('div', { class: 'wb-g-site' }, site), h('div', {}, `https://${host}${crumb ? ` › ${crumb}` : ''}`))),
      h('div', { class: 'wb-g-title' }, mobile ? title : truncatePx(title, '20px Arial', LIMITS.titlePx)),
      h('div', { class: 'wb-g-desc' }, truncatePx(desc, '14px Arial', mobile ? LIMITS.descPxMobile : LIMITS.descPxDesktop)));
    const fb = h('div', { class: 'wb-sc' }, imgEl(), h('div', { class: 'wb-sc-body' }, h('div', { class: 'wb-sc-dom' }, host), h('div', { class: 'wb-sc-title' }, sTitle), h('div', { class: 'wb-sc-desc' }, sDesc)));
    const x = m.twCard === 'summary'
      ? h('div', { class: 'wb-sc x summary' }, imgEl(), h('div', { class: 'wb-sc-body' }, h('div', { class: 'wb-sc-dom', style: { textTransform: 'none' } }, host), h('div', { class: 'wb-sc-title', style: { fontWeight: 400, fontSize: '15px' } }, sTitle), h('div', { class: 'wb-sc-desc', style: { whiteSpace: 'normal', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' } }, sDesc)))
      : h('div', { class: 'wb-sc x' }, imgEl(), h('div', { class: 'wb-sc-body' }, sTitle));
    const li = h('div', { class: 'wb-sc li' }, imgEl(), h('div', { class: 'wb-sc-body' }, h('div', { class: 'wb-sc-title' }, sTitle), h('div', { class: 'wb-sc-dom' }, host)));
    const wa = h('div', { class: 'wb-sc wa' }, imgEl(), h('div', { class: 'wb-sc-body' }, h('div', { class: 'wb-sc-title', style: { fontSize: '14px' } }, sTitle), h('div', { class: 'wb-sc-desc', style: { fontSize: '13px' } }, sDesc), h('div', { class: 'wb-sc-dom' }, host)));
    const block = (label, el) => h('div', { class: 'dv-col' }, h('div', { class: 'field-label' }, label), el);
    previews.replaceChildren(
      block('Google — desktop', google(false)), block('Google — mobile', google(true)),
      block('Facebook', fb), block(m.twCard === 'summary' ? 'X (Twitter) — summary card' : 'X (Twitter) — large image card', x), block('LinkedIn', li), block('WhatsApp / iMessage', wa),
      h('p', { class: 'dv-muted' }, 'Previews are close imitations. Each site crops and truncates slightly differently and changes its layout from time to time.'));
  }

  // ---------- import + audit
  const pasteTa = textarea({ class: 'textarea dv-ta', placeholder: 'Paste the HTML source of a page (or just its <head>) here…', 'aria-label': 'HTML to audit' });
  const auditOut = h('div', { class: 'wb-msgs' });
  const foundOut = h('div', {});
  let lastX = null;
  const runAudit = () => {
    const html = pasteTa.value;
    if (!html.trim()) { auditOut.replaceChildren(); foundOut.replaceChildren(); lastX = null; importBtn.disabled = true; return; }
    const x = extractMeta(html); lastX = x; importBtn.disabled = false;
    const res = audit(x);
    const order = { error: 0, warn: 1, ok: 2 };
    res.sort((a, b) => order[a.level] - order[b.level]);
    const nE = res.filter((r) => r.level === 'error').length; const nW = res.filter((r) => r.level === 'warn').length;
    auditOut.replaceChildren(h('div', { class: 'wb-row' }, badge(nE ? 'bad' : 'ok', `${nE} problem${nE === 1 ? '' : 's'}`), badge(nW ? 'warn' : 'ok', `${nW} warning${nW === 1 ? '' : 's'}`)),
      ...res.map((r) => h('div', { class: `wb-msg ${r.level === 'error' ? 'err' : r.level}` }, icon(r.level === 'ok' ? 'CircleCheck' : r.level === 'warn' ? 'TriangleAlert' : 'CircleX', 16), h('span', {}, r.msg))));
    const rows = [['Title', x.titles[0]], ['Description', x.descriptions[0]], ['Canonical', x.canonicals[0]], ['Robots', x.robots], ['Viewport', x.viewport], ['Language', x.lang],
      ...Object.entries(x.og), ...Object.entries(x.twitter), ...x.hreflang.map((a) => [`hreflang ${a.lang}`, a.url])].filter((r) => r[1]);
    foundOut.replaceChildren(...kids(rows.length ? h('div', { class: 'wb-scroll' }, h('table', { class: 'dv-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Tag'), h('th', {}, 'Value'))), h('tbody', {}, rows.map(([k, v]) => h('tr', {}, h('td', { class: 'dv-mono' }, k), h('td', {}, v)))))) : h('p', { class: 'dv-muted' }, 'No meta tags found in this HTML.')));
  };
  pasteTa.addEventListener('input', debounce(runAudit, 200));
  const importBtn = button('Load these tags into the generator', () => {
    const x = lastX; if (!x) return;
    Object.assign(m, { title: (x.titles[0] || '').trim(), description: x.descriptions[0] || '', canonical: x.canonicals[0] || '', lang: x.lang || m.lang, keywords: x.keywords, author: x.author, themeColor: x.themeColor,
      index: !/noindex/i.test(x.robots), follow: !/nofollow/i.test(x.robots), robotsExtra: robotsExtras.map((r) => r[0]).filter((r) => x.robots.toLowerCase().replace(/\s/g, '').includes(r)),
      viewport: !!x.viewport || !x.hasHead, charset: x.charset || !x.hasHead,
      ogType: x.og['og:type'] || 'website', siteName: x.og['og:site_name'] || '', image: x.og['og:image'] || x.twitter['twitter:image'] || '', imageAlt: x.og['og:image:alt'] || '', imageW: x.og['og:image:width'] || '', imageH: x.og['og:image:height'] || '', locale: x.og['og:locale'] || '',
      ogTitle: x.og['og:title'] && x.og['og:title'] !== (x.titles[0] || '').trim() ? x.og['og:title'] : '', ogDescription: x.og['og:description'] && x.og['og:description'] !== x.descriptions[0] ? x.og['og:description'] : '',
      twCard: x.twitter['twitter:card'] === 'summary' ? 'summary' : 'summary_large_image', twSite: x.twitter['twitter:site'] || '', twCreator: x.twitter['twitter:creator'] || '',
      favIco: x.icons.ico, favSvg: x.icons.svg, favApple: x.icons.apple, manifest: x.icons.manifest, hreflang: x.hreflang.map((a) => ({ ...a })) });
    save(KEY, m);
    root.replaceChildren(); mount(root);
  }, { variant: 'secondary', iconName: 'ArrowLeftRight', disabled: true });
  const fileOpen = h('input', { type: 'file', accept: '.html,.htm,text/html', hidden: true, onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { pasteTa.value = await f.text(); runAudit(); } } });

  const ui = tabs([
    ['build', 'Generate', () => h('div', { class: 'wb-two' }, form, h('div', { class: 'wb-stack' }, card(null, out.el, h('div', { class: 'wb-row' }, button('Reset', () => { save(KEY, { ...DEFAULT_META }); if (localImage) URL.revokeObjectURL(localImage); root.replaceChildren(); mount(root); }, { variant: 'ghost', iconName: 'RotateCcw' }))), card('Previews', previews)))],
    ['audit', 'Import & audit', () => h('div', { class: 'wb-two' }, card('Existing HTML', pasteTa, h('div', { class: 'wb-row' }, button('Open .html file', () => fileOpen.click(), { variant: 'ghost', iconName: 'FolderOpen' }), fileOpen, importBtn), h('p', { class: 'dv-muted' }, 'Nothing is fetched or uploaded: paste the source yourself (View source → copy).')), h('div', { class: 'wb-stack' }, card('Audit', auditOut, h('p', { class: 'dv-muted wb-empty' }, 'Checks titles, descriptions, canonical, robots, viewport, Open Graph, X cards and hreflang.')), card('Tags found', foundOut)))],
  ]);
  root.append(ui);
  update();
  return () => { if (localImage) URL.revokeObjectURL(localImage); };
}
