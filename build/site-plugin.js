// Build-time site generation:
//  • one static HTML entry per tool / conversion / category (correct <title>, description, canonical, Open Graph,
//    plus crawlable fallback content) so every page is indexable and deep links work on any static host;
//  • 404.html SPA fallback, sitemap.xml, robots.txt, llms.txt and llms-full.txt (for AI assistants), JSON-LD;
//  • sw.js service worker (offline support) with a versioned precache of the app shell.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export default function sitePlugin({ siteUrl = '' } = {}) {
  let config;
  return {
    name: 'oneforall-site',
    apply: 'build',
    configResolved(c) { config = c; },
    async closeBundle(error) {
      if (error) return; // bundling failed: let Vite report the real error
      const root = config.root;
      const out = path.resolve(root, config.build.outDir);
      if (!fs.existsSync(path.join(out, 'index.html'))) return;
      const base = config.base.endsWith('/') ? config.base : `${config.base}/`;
      const imp = (p) => import(pathToFileURL(path.join(root, p)).href + `?t=${Date.now()}`);
      const { CATEGORIES, TOOLS, catById } = await imp('src/registry.js');
      const { CONVERSIONS } = await imp('src/conversions.js');
      const en = (await imp('src/i18n/en.js')).default;
      const template = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
      const site = siteUrl.replace(/\/+$/, '');
      const abs = (p) => `${site}${base}${p}`;

      const seoSite = await imp('src/seo/site.js');
      const { fillN, toolInfoHtml, faqHtml, aboutHtml, infoHeads } = await imp('src/seo/render.js');
      const seoFiles = {};
      for (const f of fs.readdirSync(path.join(root, 'src/seo'))) {
        const n = f.replace(/\.js$/, '');
        if (!['index', 'site', 'render'].includes(n)) seoFiles[n] = (await imp(`src/seo/${f}`)).default;
      }
      const SUFFIX = ' | OneForAll';
      const N = TOOLS.length;
      const convName = (x) => en.ui.convName.replace('{from}', x.from).replace('{to}', x.to);
      const missing = [];
      const ORG = { '@type': 'Organization', '@id': abs('#org'), name: 'OneForAll', url: abs(''), logo: abs('icon-512.png') };
      const crumbs = (list) => ({ '@type': 'BreadcrumbList', itemListElement: list.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(p) })) });
      const faqLd = (faq, n) => (faq && faq.length ? { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: fillN(q, n), acceptedAnswer: { '@type': 'Answer', text: fillN(a, n) } })) } : null);
      const APP_CAT = { image: 'MultimediaApplication', video: 'MultimediaApplication', audio: 'MultimediaApplication', '3d': 'DesignApplication', create: 'DesignApplication', dev: 'DeveloperApplication', web: 'DeveloperApplication', security: 'SecurityApplication', pdf: 'BusinessApplication', docs: 'BusinessApplication', calc: 'UtilitiesApplication' };
      const appLd = (name, p, s, cat) => ({
        '@type': 'WebApplication', name, url: abs(p), description: s.desc, applicationCategory: APP_CAT[cat] || 'UtilitiesApplication',
        operatingSystem: 'Any', browserRequirements: 'Requires a modern web browser with JavaScript', isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, publisher: { '@id': ORG['@id'] },
      });
      const howLd = (name, s, conv) => ({ '@type': 'HowTo', name: infoHeads(name, conv).how, step: s.steps.map((x, i) => ({ '@type': 'HowToStep', position: i + 1, text: x })) });
      const linkGroups = (groups) => groups.map(([hd, links]) => `${hd ? `<h2>${esc(hd)}</h2>` : ''}<ul>${links.map(([href, name]) => `<li><a href="${base}${href}">${esc(name)}</a></li>`).join('')}</ul>`).join('');

      const pages = [];
      const H = seoSite.HOME;
      const home = { path: '', title: H.title + SUFFIX, desc: fillN(H.desc, N), h1: `${en.ui.heroTitleA} ${en.ui.heroTitleB}`, intro: fillN(H.intro, N),
        groups: CATEGORIES.map((c) => [`${c.name} tools`, TOOLS.filter((t) => t.cat === c.id).map((t) => [t.id, t.name])]),
        extra: faqHtml(H.faq, N),
        ld: [{ '@type': 'WebSite', '@id': abs('#site'), name: 'OneForAll', url: abs(''), description: fillN(H.desc, N), inLanguage: 'en', publisher: { '@id': ORG['@id'] } }, ORG, faqLd(H.faq, N)],
        md: { intro: fillN(H.intro, N), faq: H.faq } };
      pages.push(home);
      for (const c of CATEGORIES) {
        const s = seoSite.CATEGORY[c.id];
        const n = TOOLS.filter((t) => t.cat === c.id).length;
        if (!s) missing.push(`category/${c.id}`);
        const tools = TOOLS.filter((t) => t.cat === c.id);
        pages.push({ path: `category/${c.id}`, title: (s ? s.title : `${c.name} tools`) + SUFFIX, desc: s ? s.desc : c.blurb, h1: s ? s.h1 : `${c.name} tools`, intro: s ? fillN(s.intro, n) : c.blurb,
          groups: [['', tools.map((t) => [t.id, t.name])]], extra: s ? faqHtml(s.faq, n) : '', crumb: null,
          ld: [{ '@type': 'CollectionPage', name: s ? s.h1 : c.name, url: abs(`category/${c.id}`), description: s ? s.desc : c.blurb, isPartOf: { '@id': abs('#site') },
            mainEntity: { '@type': 'ItemList', itemListElement: tools.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: abs(t.id) })) } },
          crumbs([['OneForAll', ''], [`${c.name} tools`, `category/${c.id}`]]), s && faqLd(s.faq, n)] });
      }
      for (const t of TOOLS) {
        const c = catById[t.cat];
        const s = seoFiles[t.cat]?.[t.id];
        if (!s) missing.push(t.id);
        const related = TOOLS.filter((x) => x.cat === t.cat && x.id !== t.id).slice(0, 8).map((x) => [x.id, x.name]);
        const convs = CONVERSIONS.filter((x) => x.tool === t.id).map((x) => [x.slug, convName(x)]);
        pages.push({ path: t.id, title: (s ? s.title : `${t.name}: Free online tool`) + SUFFIX,
          desc: s ? s.desc : `${t.desc} Free, no sign-up. Runs in your browser, files never uploaded.`, h1: t.name, intro: t.desc,
          extra: s ? toolInfoHtml(s, t.name) : '', groups: [convs.length ? ['Popular conversions', convs] : null, [`More ${c.name} tools`, related]].filter(Boolean),
          crumb: [`category/${c.id}`, c.name],
          ld: s ? [appLd(t.name, t.id, s, t.cat), crumbs([['OneForAll', ''], [`${c.name} tools`, `category/${c.id}`], [t.name, t.id]]), howLd(t.name, s), faqLd(s.faq)] : [],
          md: s && { name: t.name, cat: c.name, s } });
      }
      for (const cv of CONVERSIONS) {
        const name = convName(cv);
        const tool = TOOLS.find((x) => x.id === cv.tool);
        const s = seoFiles.conversions?.[cv.slug];
        if (!s) missing.push(cv.slug);
        const desc = en.ui.convDesc.replace('{from}', cv.from).replace('{to}', cv.to);
        pages.push({ path: cv.slug, title: (s ? s.title : `${name}: Free online converter`) + SUFFIX, desc: s ? s.desc : desc, h1: name, intro: desc,
          extra: s ? toolInfoHtml(s, name, cv) : '',
          groups: [['More conversions', CONVERSIONS.filter((x) => x.tool === cv.tool && x.slug !== cv.slug).map((x) => [x.slug, convName(x)])]],
          crumb: tool ? [tool.id, tool.name] : null,
          ld: s ? [appLd(name, cv.slug, s, tool?.cat), crumbs([['OneForAll', ''], ...(tool ? [[tool.name, tool.id]] : []), [name, cv.slug]]), howLd(name, s, cv), faqLd(s.faq)] : [],
          md: s && { name, cat: 'Conversions', s, conv: cv } });
      }
      const CP = seoSite.CONVERSIONS_PAGE;
      pages.push({ path: 'conversions', title: CP.title + SUFFIX, desc: CP.desc, h1: CP.h1, intro: fillN(CP.intro, CONVERSIONS.length),
        groups: [['', CONVERSIONS.map((x) => [x.slug, convName(x)])]],
        ld: [crumbs([['OneForAll', ''], [CP.h1, 'conversions']])] });
      const AB = seoSite.ABOUT;
      pages.push({ path: 'about', title: AB.title + SUFFIX, desc: AB.desc, h1: AB.h1, intro: '', extra: aboutHtml(AB, N), groups: [],
        ld: [{ '@type': 'AboutPage', name: AB.h1, url: abs('about'), description: AB.desc, about: { '@id': ORG['@id'] } }, ORG] });
      if (missing.length) this.warn(`SEO copy missing for ${missing.length} page(s): ${missing.slice(0, 12).join(', ')}${missing.length > 12 ? ', ...' : ''}`);

      const render = (p, { noindex = false } = {}) => {
        const canonical = site ? `<link rel="canonical" href="${esc(abs(p.path))}" />` : '';
        const ld = site && p.ld && p.ld.filter(Boolean).length
          ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': p.ld.filter(Boolean) }).replace(/</g, '\\u003c')}</script>` : '';
        const meta = [
          `<title>${esc(p.title)}</title>`,
          `<meta name="description" content="${esc(p.desc)}" />`,
          `<meta name="robots" content="${noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1'}" />`,
          canonical,
          `<meta property="og:type" content="website" />`,
          `<meta property="og:site_name" content="OneForAll" />`,
          `<meta property="og:title" content="${esc(p.title)}" />`,
          `<meta property="og:description" content="${esc(p.desc)}" />`,
          site ? `<meta property="og:url" content="${esc(abs(p.path))}" />` : '',
          site ? `<meta property="og:image" content="${esc(abs('og.png'))}" />` : '',
          site ? '<meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" />' : '',
          `<meta name="twitter:card" content="${site ? 'summary_large_image' : 'summary'}" />`,
          ld,
        ].filter(Boolean).join('\n  ');
        // Crawlable content; replaced by the app on load (which shows the same text).
        const body = `<div class="prerender container"><nav><a href="${base}">OneForAll</a>${p.crumb ? ` › <a href="${base}${p.crumb[0]}">${esc(p.crumb[1])}</a>` : ''}</nav>`
          + `<h1>${esc(p.h1)}</h1>${p.intro ? `<p>${esc(p.intro)}</p>` : ''}${p.extra || ''}${linkGroups(p.groups || [])}`
          + `<p><a href="${base}about">About OneForAll</a> | <a href="${base}conversions">Popular conversions</a></p></div>`;
        return template
          .replace(/<title>[\s\S]*?<\/title>/, '')
          .replace(/<meta name="description"[^>]*>/, '')
          .replace('</head>', `  ${meta}\n</head>`)
          .replace('<div id="app"></div>', `<div id="app">${body}</div>`);
      };

      for (const p of pages) {
        const dir = path.join(out, p.path);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'index.html'), render(p));
      }
      // SPA fallback for hosts that serve 404.html for unknown paths (GitHub Pages, Netlify, Cloudflare Pages...).
      fs.writeFileSync(path.join(out, '404.html'), render({ ...home, title: 'Page not found | OneForAll', ld: [], extra: '' }, { noindex: true }));

      // ---------- llms.txt (https://llmstxt.org): a plain index for AI assistants and answer engines ----------
      const line = (p, name, d) => `- [${name}](${abs(p)}): ${d}`;
      const llms = [
        '# OneForAll', '',
        `> ${fillN(H.intro, N)}`, '',
        'Every tool runs locally in the browser (JavaScript and WebAssembly). Files are not uploaded to a server, there is no account, no watermark and no daily limit. A few tools download a program or AI model on first use and cache it; QR File Transfer sends files peer to peer to a device you connect; Currency Converter fetches daily exchange rates; Text to Speech voices marked (online) use the browser speech service.', '',
        ...CATEGORIES.flatMap((c) => [`## ${c.name} tools`, '', ...TOOLS.filter((t) => t.cat === c.id).map((t) => line(t.id, t.name, seoFiles[t.cat]?.[t.id]?.desc || t.desc)), '']),
        '## Popular conversions', '', ...CONVERSIONS.map((x) => line(x.slug, convName(x), seoFiles.conversions?.[x.slug]?.desc || en.ui.convDesc.replace('{from}', x.from).replace('{to}', x.to))), '',
        '## Optional', '', line('about', 'About OneForAll', AB.desc), site ? `- [Full text for every tool](${abs('llms-full.txt')}): how to use each tool, details and FAQ in one file` : '', '',
      ].join('\n');
      fs.writeFileSync(path.join(out, 'llms.txt'), llms);
      const mdPage = (p) => {
        const { name, cat, s, conv } = p.md;
        return [`## ${name}`, '', `URL: ${abs(p.path)}`, `Category: ${cat}`, '', s.intro, '', `### ${infoHeads(name, conv).how}`, '', ...s.steps.map((x, i) => `${i + 1}. ${x}`), '',
          ...s.about.flatMap((x) => [x, '']), '### FAQ', '', ...s.faq.flatMap(([q, a]) => [`**${q}**`, a, '']), ''].join('\n');
      };
      const full = ['# OneForAll: full tool reference', '', `> ${fillN(H.intro, N)}`, '',
        aboutHtml(AB, N).replace(/<h2>/g, '\n## ').replace(/<\/h2>/g, '\n').replace(/<p[^>]*>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").trim(), '',
        '## Questions about OneForAll', '', ...H.faq.flatMap(([q, a]) => [`**${fillN(q, N)}**`, fillN(a, N), '']),
        ...pages.filter((p) => p.md && p.md.s).map(mdPage)].join('\n');
      fs.writeFileSync(path.join(out, 'llms-full.txt'), full);

      const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Bingbot', 'DuckAssistBot', 'meta-externalagent', 'MistralAI-User', 'CCBot'];
      const robots = `# Search engines and AI assistants are welcome to read and cite every page.\nUser-agent: *\nAllow: /\n\n${AI_BOTS.map((b) => `User-agent: ${b}`).join('\n')}\nAllow: /\n`;
      if (site) {
        const today = new Date().toISOString().slice(0, 10);
        const urls = pages.map((p) => `  <url><loc>${esc(abs(p.path))}</loc><lastmod>${today}</lastmod></url>`).join('\n');
        fs.writeFileSync(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
        fs.writeFileSync(path.join(out, 'robots.txt'), `${robots}\nSitemap: ${abs('sitemap.xml')}\n`);
      } else {
        fs.writeFileSync(path.join(out, 'robots.txt'), robots);
      }

      // ---------- Service worker ----------
      // Precache the app shell: entry HTML + the JS/CSS it references directly (small). Everything else
      // (tool chunks, wasm, models) is cached on first use, so tools you've opened keep working offline.
      const shell = new Set([`${base}`, `${base}index.html`, `${base}manifest.webmanifest`, `${base}icon.svg`, `${base}icon-192.png`]);
      for (const m of template.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)) shell.add(m[1]);
      const hash = crypto.createHash('sha256');
      for (const f of shell) {
        const rel = f.startsWith(base) ? f.slice(base.length) : f;
        const fp = path.join(out, rel || 'index.html');
        if (fs.existsSync(fp) && fs.statSync(fp).isFile()) hash.update(fs.readFileSync(fp));
      }
      const version = hash.digest('hex').slice(0, 12);
      const sw = fs.readFileSync(path.join(root, 'build/sw-template.js'), 'utf8')
        .replace('__VERSION__', version)
        .replace('__BASE__', base)
        .replace('__PRECACHE__', JSON.stringify([...shell]));
      fs.writeFileSync(path.join(out, 'sw.js'), sw);
      console.log(`\n[oneforall-site] ${pages.length} pages, 404.html, ${site ? 'sitemap.xml, ' : ''}robots.txt, llms.txt, llms-full.txt, sw.js (v${version})`);
    },
  };
}
