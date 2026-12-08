# OneForAll

300+ free tools in one website: PDF, images, video, audio, Office documents, archives, 3D, text, calculators, design, security, web and developer utilities. Every tool runs **entirely in the browser**, so files are never uploaded to a server.

For the full picture (every tool, features, libraries and licences, privacy, testing, limits), see **[PROJECT.md](PROJECT.md)**.

## Run it

Requires Node.js 20 or newer.

```bash
npm install
npm run dev          # http://localhost:5173
npm run dev:lan      # same, reachable from your phone on the same Wi-Fi (for QR File Transfer)
```

Production build:

```bash
npm run build        # static site in dist/
npm run preview      # serve dist/ at http://localhost:4173
```

## Deploy it

`dist/` is plain static files; upload it to any static host (Netlify, Vercel, Cloudflare Pages, GitHub Pages, S3, nginx).

```bash
SITE_URL=https://your-domain.example npm run build      # adds sitemap.xml, canonical and Open Graph URLs
BASE_PATH=/tools/ npm run build                          # only if the site lives in a sub-folder
```

Every tool, category and conversion page is pre-generated as its own HTML file, so deep links work on any host and each page can be indexed. The build also writes a service worker so the site can be installed and used offline.

## Project layout

```
src/main.js          pages, search, routing, install/offline
src/registry.js      every tool and category
src/conversions.js   "X to Y" landing pages and their presets
src/filetypes.js     which file types each tool accepts
src/i18n/            translations (en, hi, es, fr, de, pt, id)
src/ui.js            shared UI kit
src/styles.css       design system (light/dark)
src/lib/             PDF and ffmpeg helpers
src/tools/<folder>/<tool-id>.js   one lazy-loaded module per tool
build/               build-time page generation, service worker, PROJECT.md generator
```

To add a tool: add it to `src/registry.js` and `src/filetypes.js`, create `src/tools/<folder>/<id>.js` exporting `async function mount(root, tool)`, and add its name to the files in `src/i18n/`. Then run `node build/gen-project-md.mjs` to refresh the catalogue in PROJECT.md.

## Licence

MIT. See [LICENSE](LICENSE). Bundled fonts are under the SIL Open Font License, and third-party libraries keep their own licences (listed in PROJECT.md).
