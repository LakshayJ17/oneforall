// Build-time site generation:
//  • one static HTML entry per tool / conversion / category (correct <title>, description, canonical, Open Graph,
//    plus crawlable fallback content) so every page is indexable and deep links work on any static host;
//  • 404.html SPA fallback, sitemap.xml, robots.txt;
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

      const pages = [];
      const home = { path: '', title: `OneForAll — ${en.ui.heroTitleA} ${en.ui.heroTitleB}`, desc: en.ui.lead.replace('{n}', TOOLS.length), h1: `${en.ui.heroTitleA} ${en.ui.heroTitleB}`, links: TOOLS.map((t) => [t.id, t.name]) };
      pages.push(home);
      for (const c of CATEGORIES) {
        pages.push({ path: `category/${c.id}`, title: `${c.name} tools — OneForAll`, desc: c.blurb, h1: `${c.name} tools`, links: TOOLS.filter((t) => t.cat === c.id).map((t) => [t.id, t.name]) });
      }
      for (const t of TOOLS) {
        const c = catById[t.cat];
        pages.push({ path: t.id, title: `${t.name} — Free & private | OneForAll`, desc: `${t.desc} Free, no sign-up — runs in your browser, files never uploaded.`, h1: t.name, intro: t.desc,
          links: TOOLS.filter((x) => x.cat === t.cat && x.id !== t.id).slice(0, 8).map((x) => [x.id, x.name]), crumb: [`category/${c.id}`, c.name] });
      }
      for (const cv of CONVERSIONS) {
        const name = en.ui.convName.replace('{from}', cv.from).replace('{to}', cv.to);
        const desc = en.ui.convDesc.replace('{from}', cv.from).replace('{to}', cv.to);
        pages.push({ path: cv.slug, title: `${name} — Free online converter | OneForAll`, desc, h1: name, intro: desc,
          links: CONVERSIONS.filter((x) => x.tool === cv.tool && x.slug !== cv.slug).map((x) => [x.slug, en.ui.convName.replace('{from}', x.from).replace('{to}', x.to)]) });
      }
      pages.push({ path: 'conversions', title: `${en.ui.popular} — OneForAll`, desc: en.ui.lead.replace('{n}', TOOLS.length), h1: en.ui.popular,
        links: CONVERSIONS.map((x) => [x.slug, en.ui.convName.replace('{from}', x.from).replace('{to}', x.to)]) });

      const render = (p) => {
        const canonical = site ? `<link rel="canonical" href="${esc(abs(p.path))}" />` : '';
        const meta = [
          `<title>${esc(p.title)}</title>`,
          `<meta name="description" content="${esc(p.desc)}" />`,
          canonical,
          `<meta property="og:type" content="website" />`,
          `<meta property="og:title" content="${esc(p.title)}" />`,
          `<meta property="og:description" content="${esc(p.desc)}" />`,
          site ? `<meta property="og:url" content="${esc(abs(p.path))}" />` : '',
          `<meta name="twitter:card" content="summary" />`,
        ].filter(Boolean).join('\n  ');
        // Crawlable content; replaced by the app on load.
        const body = `<div class="prerender container"><nav><a href="${base}">OneForAll</a>${p.crumb ? ` › <a href="${base}${p.crumb[0]}">${esc(p.crumb[1])}</a>` : ''}</nav>`
          + `<h1>${esc(p.h1)}</h1>${p.intro ? `<p>${esc(p.intro)}</p>` : ''}`
          + `<ul>${p.links.map(([href, name]) => `<li><a href="${base}${href}">${esc(name)}</a></li>`).join('')}</ul></div>`;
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
      // SPA fallback for hosts that serve 404.html for unknown paths (GitHub Pages, Netlify, Cloudflare Pages…).
      fs.writeFileSync(path.join(out, '404.html'), render({ ...home, title: 'OneForAll', h1: 'OneForAll' }));

      if (site) {
        const today = new Date().toISOString().slice(0, 10);
        const urls = pages.map((p) => `  <url><loc>${esc(abs(p.path))}</loc><lastmod>${today}</lastmod></url>`).join('\n');
        fs.writeFileSync(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
        fs.writeFileSync(path.join(out, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${abs('sitemap.xml')}\n`);
      } else {
        fs.writeFileSync(path.join(out, 'robots.txt'), 'User-agent: *\nAllow: /\n');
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
      console.log(`\n[oneforall-site] ${pages.length} pages, 404.html, ${site ? 'sitemap.xml, ' : ''}robots.txt, sw.js (v${version})`);
    },
  };
}
