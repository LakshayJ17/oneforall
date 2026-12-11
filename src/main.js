import './styles.css';
import { watchReminders } from './lib/reminders.js';
import { h, icon, errorMessage, formatBytes, presetStore, hooks, results, pasteTarget } from './ui.js';
import { CATEGORIES, TOOLS, toolById, catById } from './registry.js';
import { CONVERSIONS, conversionBySlug } from './conversions.js';
import { toolsForFile, TOOL_INPUTS, extOfName } from './filetypes.js';
import { initLang, setLang, getLang, LANGS, t, tTool, tCat } from './i18n.js';
import { phoneDropCard } from './lib/phone-drop.js';
import { seoFor } from './seo/index.js';
import { HOME, CATEGORY, CONVERSIONS_PAGE, ABOUT } from './seo/site.js';
import { toolInfoHtml, faqHtml, aboutHtml, fillN } from './seo/render.js';

// Tool modules (helpers/workers start with "_" and are not tools).
const modules = import.meta.glob(['./tools/*/*.js', '!./tools/*/_*.js']);
const loaderById = Object.fromEntries(Object.entries(modules).map(([path, load]) => [path.split('/').pop().replace(/\.js$/, ''), load]));
const BASE = import.meta.env.BASE_URL; // '/' unless deployed under a sub-path
const app = document.getElementById('app');

/* ------------------------------ Storage helpers ------------------------------ */

const store = {
  get(key, def) { try { return JSON.parse(localStorage.getItem(key)) ?? def; } catch { return def; } },
  set(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ } },
};
const favs = () => store.get('ofa-fav', []).filter((id) => toolById[id]);
const recents = () => store.get('ofa-recent', []).filter((id) => toolById[id]);
function toggleFav(id) {
  const f = favs();
  const i = f.indexOf(id);
  if (i >= 0) f.splice(i, 1); else f.unshift(id);
  store.set('ofa-fav', f);
  return i < 0;
}
function pushRecent(id) {
  store.set('ofa-recent', [id, ...recents().filter((x) => x !== id)].slice(0, 8));
}

/* ------------------------------ Navigation ------------------------------ */

const href = (path = '') => BASE + path;

function navigate(path, { replace = false } = {}) {
  const url = href(path);
  if (replace) history.replaceState(null, '', url); else history.pushState(null, '', url);
  route();
}

// Intercept same-origin links inside the app for client-side routing.
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest('a[href]');
  if (!a || a.target || a.hasAttribute('download') || a.dataset.external != null) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith(BASE)) return;
  if (url.protocol === 'blob:' || url.protocol === 'data:') return;
  if (url.hash && url.pathname === location.pathname && !url.hash.startsWith('#/')) return; // in-page anchor
  e.preventDefault();
  // Old-style "#/tool-id" links mean the tool at that path.
  history.pushState(null, '', url.hash.startsWith('#/') ? href(url.hash.slice(2)) : url.pathname + url.search);
  route();
});
window.addEventListener('popstate', route);

/* ------------------------------ Handoff (Continue with...) ------------------------------ */

let pendingFiles = null; // Files to feed into the next tool page.
let pendingFrom = null; // id of the tool those files came from
// Results passed between tools during this visit, so Back and Forward can bring them back.
// Each history entry stores a key: `result` on the tool that made the files, `input` on the tool that received them.
const trail = new Map(); // key → { files, tool }
const remember = (files, tool) => {
  const key = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  trail.set(key, { files, tool });
  while (trail.size > 20) trail.delete(trail.keys().next().value);
  return key;
};
const setEntry = (patch) => { try { history.replaceState({ ...(history.state || {}), ...patch }, ''); } catch { /* ignore */ } };

function toFile(it) {
  return it.blob instanceof File ? it.blob : new File([it.blob], it.name, { type: it.blob.type || '' });
}

// Most common "next steps", tried first when suggesting where to send a result.
const NEXT_PRIORITY = ['compress-pdf', 'merge-pdf', 'protect-pdf', 'sign-pdf', 'edit-pdf', 'pdf-to-word', 'pdf-to-image', 'split-pdf',
  'watermark-pdf', 'pdf-page-numbers', 'organize-pdf', 'compress-image', 'resize-image', 'convert-image', 'crop-image', 'remove-background',
  'image-to-pdf', 'watermark-image', 'compress-video', 'trim-video', 'convert-video', 'video-to-audio', 'video-to-gif', 'merge-videos',
  'convert-audio', 'trim-audio', 'audio-volume', 'merge-audio', 'transcribe-audio', 'word-to-pdf', 'excel-to-pdf', 'spreadsheet-editor',
  'markdown-editor', 'extract-archive', '3d-viewer', '3d-converter'];
const prio = (id) => { const i = NEXT_PRIORITY.indexOf(id); return i < 0 ? 999 : i; };

hooks.resultsExtra = (items) => {
  if (!items || !items.length) return null;
  const files = items.map(toFile);
  const current = currentToolId;
  const exts = [...new Set(files.map((f) => extOfName(f.name)))];
  // Tools that accept every produced file type, excluding the current tool and "any file" utilities.
  const ok = TOOLS.filter((x) => {
    const acc = TOOL_INPUTS[x.id];
    return x.id !== current && Array.isArray(acc) && exts.every((e) => acc.includes(e));
  }).sort((a, b) => prio(a.id) - prio(b.id));
  const send = (x) => {
    setEntry({ result: remember(files, current) }); // Back to this tool shows these files again
    pendingFiles = files; pendingFrom = current; navigate(x.id);
  };
  // Always offer "send to phone" (QR File Transfer accepts any file).
  const xfer = toolById['qr-file-transfer'];
  const phoneBtn = xfer && current !== xfer.id ? h('button', { type: 'button', class: 'handoff-btn', style: { '--cat': catById[xfer.cat].color }, onclick: () => send(xfer) },
    icon('Smartphone', 16), t('sendToPhone')) : null;
  if (!ok.length && !phoneBtn) return null;
  const top = ok.slice(0, 8);
  const rest = ok.slice(8).sort((a, b) => tTool(a).name.localeCompare(tTool(b).name));
  const label = files.length > 1 ? t('continueAll', { count: files.length }) : t('continueHint', { name: files[0].name });
  const more = rest.length ? h('select', { class: 'input handoff-more', 'aria-label': t('continueWith'),
    onchange: (e) => { const x = toolById[e.target.value]; if (x) send(x); } },
  h('option', { value: '' }, `+ ${rest.length} more...`), rest.map((x) => h('option', { value: x.id }, tTool(x).name))) : null;
  return h('div', { class: 'handoff' },
    h('div', { class: 'handoff-head' }, icon('ArrowRightLeft', 18), h('strong', {}, t('continueWith'))),
    h('p', { class: 'handoff-hint' }, label),
    h('div', { class: 'handoff-list' }, top.map((x) => h('button', {
      type: 'button', class: 'handoff-btn', style: { '--cat': catById[x.cat].color }, onclick: () => send(x),
    }, icon(x.icon, 16), tTool(x).name)), phoneBtn, more));
};

hooks.openIn = (toolId, files) => {
  if (!toolById[toolId]) return;
  pendingFiles = files; pendingFrom = currentToolId; navigate(toolId);
};

/** Feed pending files into a freshly mounted tool by simulating a file pick. */
function deliverPending(body) {
  if (!pendingFiles) return;
  const files = pendingFiles;
  pendingFiles = null;
  pendingFrom = null;
  const input = [...body.querySelectorAll('input[type=file]')].find((i) => !i.webkitdirectory && !i.hasAttribute('capture'));
  if (!input) return;
  const dt = new DataTransfer();
  (input.multiple ? files : files.slice(0, 1)).forEach((f) => dt.items.add(f));
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

/** "Your result from before": shown when the user comes back to a tool after sending its result on. */
function restoredCard(files) {
  const card = h('div', { class: 'restored' },
    h('p', { class: 'restored-hint' }, icon('History', 16), t('restoredHint')),
    results(files.map((f) => ({ name: f.name, blob: f })), { title: t('restoredTitle') }),
    h('button', { type: 'button', class: 'btn btn-ghost btn-sm restored-close', onclick: () => { card.remove(); setEntry({ result: null }); } }, icon('X', 14), t('restoredDismiss')));
  return card;
}

/** "Opened with x.png from Crop Image · Back": shown on a tool that was handed files by another tool. */
function fromNote(files, from) {
  const name = files.length > 1 ? t('nFiles', { n: files.length }) : files[0].name;
  return h('p', { class: 'from-note' }, icon('CornerDownRight', 14),
    t('openedFrom', { name, tool: tTool(from).name }), ' ',
    h('a', { href: href(from.id), onclick: (e) => { if (history.length > 1) { e.preventDefault(); history.back(); } } }, icon('ArrowLeft', 14), t('backTo', { tool: tTool(from).name })));
}

/* ------------------------------ Shell ------------------------------ */

function toggleTheme() {
  const root = document.documentElement;
  const cur = root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const next = cur === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  localStorage.setItem('ofa-theme', next);
}

let header, main, footer, installBtn;
// Sticky panels in tools sit below the header: publish its height as --head-h.
const headObserver = new ResizeObserver(([e]) => document.documentElement.style.setProperty('--head-h', `${Math.round(e.target.getBoundingClientRect().height)}px`));
let pendingQuery = ''; // typed in the header search while on another page
let deferredInstall = null;

function buildShell() {
  const langSel = h('select', { class: 'lang-select', 'aria-label': t('language'), title: t('language'),
    onchange: async (e) => { await setLang(e.target.value); buildShell(); route(); } },
  LANGS.map(([k, label]) => h('option', { value: k, selected: k === getLang() }, label)));
  installBtn = h('button', { type: 'button', class: 'btn btn-secondary btn-sm install-btn', hidden: !deferredInstall,
    onclick: async () => { if (!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice.catch(() => {}); deferredInstall = null; installBtn.hidden = true; } },
  icon('Download', 16), t('installApp'));
  const headSearch = h('input', { type: 'search', class: 'head-search-input', placeholder: t('searchLabel'), 'aria-label': t('searchLabel'),
    oninput: (e) => { pendingQuery = e.target.value; navigate(''); } });
  const newHeader = h('header', { class: 'site-header' },
    h('div', { class: 'container header-inner' },
      h('a', { href: href(), class: 'brand', 'aria-label': 'OneForAll' },
        h('span', { class: 'brand-mark', 'aria-hidden': 'true' }, h('i', {}), h('i', {}), h('i', {})),
        h('span', { class: 'brand-name' }, 'OneForAll')),
      h('label', { class: 'head-search' }, icon('Search', 16), headSearch, h('kbd', {}, '/')),
      h('div', { class: 'header-actions' },
        installBtn,
        langSel,
        h('button', { class: 'icon-btn theme-btn', type: 'button', title: t('toggleTheme'), 'aria-label': t('toggleTheme'), onclick: toggleTheme },
          icon('Moon', 18, 'moon'), icon('Sun', 18, 'sun')))),
    h('div', { class: 'cat-bar' },
      h('nav', { class: 'container cat-nav', 'aria-label': t('categories') },
        h('a', { href: href(), 'data-cat': 'all' }, t('allTools')),
        CATEGORIES.map((c) => h('a', { href: href(`category/${c.id}`), 'data-cat': c.id, style: { '--cat': c.color } }, tCat(c).name)))));
  const newFooter = h('footer', { class: 'site-footer' },
    h('div', { class: 'container footer-grid' },
      h('div', { class: 'footer-about' },
        h('a', { href: href(), class: 'brand' }, h('span', { class: 'brand-mark', 'aria-hidden': 'true' }, h('i', {}), h('i', {}), h('i', {})), h('span', { class: 'brand-name' }, 'OneForAll')),
        h('p', {}, t('footer', { n: TOOLS.length })),
        h('p', { class: 'footer-links' }, h('a', { href: href('conversions') }, t('popular')), h('a', { href: href('about') }, t('aboutLink')))),
      h('nav', { class: 'footer-cats', 'aria-label': t('categories') },
        h('h2', {}, t('categories')),
        h('ul', {}, CATEGORIES.map((c) => h('li', {}, h('a', { href: href(`category/${c.id}`) }, tCat(c).name, h('span', {}, TOOLS.filter((x) => x.cat === c.id).length))))))));
  if (!main) main = h('main', { id: 'main' });
  if (header) header.replaceWith(newHeader); else app.append(newHeader);
  header = newHeader;
  headObserver.disconnect(); headObserver.observe(header);
  if (!main.isConnected) header.after(main);
  if (footer) footer.replaceWith(newFooter); else app.append(newFooter);
  footer = newFooter;
}

/* ------------------------------ Pages ------------------------------ */

function toolCard(tool) {
  const c = catById[tool.cat];
  const l = tTool(tool);
  return h('a', { class: 'tool-card', href: href(tool.id), style: { '--cat': c.color } },
    h('span', { class: 'tool-icon' }, icon(tool.icon, 22)),
    h('span', { class: 'tool-text' },
      h('span', { class: 'tool-name' }, l.name),
      h('span', { class: 'tool-desc' }, l.desc)));
}

const STOP = new Set(['to', 'and', 'a', 'an', 'the', 'in', 'into', 'from', 'of', 'for', 'my', 'convert', 'converter', 'online', 'free', 'file', 'files']);

// Case-, accent- and Unicode-form-insensitive text for matching ("compresion" finds "compresión"; both spellings of ड़ match).
const fold = (x) => String(x).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function search(q) {
  const terms = fold(q).split(/[\s,]+/).filter((w) => w && !STOP.has(w));
  if (!terms.length) return TOOLS;
  const phrase = fold(q).trim().replace(/\s+/g, ' ');
  return TOOLS.map((tool) => {
    const l = tTool(tool);
    const name = fold(`${tool.name} ${l.name}`);
    const kw = fold(l.kw);
    const hay = fold(`${name} ${tool.desc} ${l.desc} ${kw} ${catById[tool.cat].name} ${tCat(catById[tool.cat]).name}`);
    if (!terms.every((w) => hay.includes(w))) return null;
    // Whole words count more than parts of words ("nda" should find NDA Generator before "calendar").
    const words = new Set(`${name} ${kw}`.split(/[^\p{L}\p{N}]+/u));
    let score = terms.reduce((s, w) => s + (name.includes(w) ? 2 : 0) + (kw.includes(w) ? 1 : 0) + (words.has(w) ? 3 : 0), 0);
    if (`${name} ${kw}`.includes(phrase)) score += 10;
    return { tool, score };
  }).filter(Boolean).sort((a, b) => b.score - a.score).map((x) => x.tool);
}

const convLabel = (c) => t('convName', { from: c.from, to: c.to });

/** "Drop any file" panel for the home page. */
function smartDrop() {
  const out = h('div', { class: 'smart-out', hidden: true });
  const input = h('input', { type: 'file', hidden: true, multiple: true, onchange: (e) => { show([...e.target.files]); e.target.value = ''; } });
  const zone = h('div', { class: 'smart-drop', tabindex: 0, role: 'button',
    onclick: (e) => { if (e.target !== input) input.click(); },
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } },
    ondragover: (e) => { e.preventDefault(); zone.classList.add('over'); },
    ondragleave: () => zone.classList.remove('over'),
    ondrop: (e) => { e.preventDefault(); zone.classList.remove('over'); show([...e.dataTransfer.files]); } },
  h('div', { class: 'smart-types', 'aria-hidden': 'true' }, ['PDF', 'JPG', 'PNG', 'HEIC', 'MP4', 'MOV', 'MP3', 'WAV', 'DOCX', 'XLSX', 'PPTX', 'ZIP', 'RAR', 'EPUB', 'CSV', 'JSON', 'SVG', 'STL'].map((x) => h('span', {}, x))),
  icon('FileUp', 26, 'smart-ico'),
  h('div', { class: 'smart-text' }, h('strong', {}, t('dropAnyTitle')), h('span', {}, t('dropAnySub'))),
  h('span', { class: 'btn btn-secondary btn-sm' }, icon('Upload', 16), t('dropAnyButton')),
  input);

  zone.handleFiles = (files) => show(files);
  pasteTarget(zone);
  function show(files) {
    if (!files.length) return;
    const f = files[0];
    // With several files, only suggest tools that accept all of their types.
    const sets = files.map((x) => toolsForFile(x, TOOLS));
    const { specific: first, generic } = sets[0];
    const specific = first.filter((tool) => sets.every((s) => s.specific.includes(tool)));
    const name = files.length > 1 ? `${files.length} files` : `${f.name} (${formatBytes(f.size)})`;
    out.hidden = false;
    const pick = (tool) => { pendingFiles = files; navigate(tool.id); };
    const card = (tool) => h('button', { type: 'button', class: 'tool-card as-btn', style: { '--cat': catById[tool.cat].color }, onclick: () => pick(tool) },
      h('span', { class: 'tool-icon' }, icon(tool.icon, 22)),
      h('span', { class: 'tool-text' }, h('span', { class: 'tool-name' }, tTool(tool).name), h('span', { class: 'tool-desc' }, tTool(tool).desc)));
    out.replaceChildren(...[
      h('div', { class: 'smart-head' },
        h('h3', {}, specific.length ? t('dropAnyResult', { count: specific.length, name }) : name),
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { out.hidden = true; out.replaceChildren(); } }, icon('X', 16), t('dropAnyClear'))),
      specific.length ? null : h('p', { class: 'note' }, t('dropAnyNone')),
      h('div', { class: 'tool-grid-inner' }, [...specific, ...generic].map(card)),
    ].filter(Boolean));
    out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  const phoneCard = phoneDropCard({ onFiles: show, joinBase: new URL(href('qr-file-transfer'), location.href).href, t });
  const phone = h('a', { class: 'smart-phone', href: href('qr-file-transfer') }, icon('QrCode', 16), t(phoneCard.hidden ? 'phoneTransfer' : 'phoneMore'));
  return h('div', { class: 'smart' }, h('div', { class: 'smart-panel' }, zone, phoneCard, phone), out);
}

function searchConversions(q) {
  const terms = q.toLowerCase().split(/[\s,]+/).filter((w) => w && !STOP.has(w));
  if (!terms.length) return [];
  return CONVERSIONS.filter((c) => {
    const hay = `${c.slug.replace(/-/g, ' ')} ${c.from} ${c.to}`.toLowerCase();
    return terms.every((w) => hay.includes(w));
  }).slice(0, 12);
}

const chips = (list, big) => h('div', { class: 'conv-chips' + (big ? ' big' : '') }, list.map((c) => h('a', { class: 'chip', href: href(c.slug) }, convLabel(c))));

function popularStrip(limit) {
  const list = limit ? CONVERSIONS.slice(0, limit) : CONVERSIONS;
  return h('section', { class: 'cat-section conv-strip' },
    h('div', { class: 'cat-head' }, h('h2', {}, t('popular')),
      limit && CONVERSIONS.length > limit ? h('a', { class: 'cat-more', href: href('conversions') }, t('viewAll', { n: CONVERSIONS.length }), icon('ArrowRight', 14)) : null),
    chips(list));
}

const HOME_PREVIEW = 8; // tools shown per category on the home page

function homePage(activeCat = 'all') {
  let cat = activeCat;
  let query = pendingQuery.trim();
  const en = getLang() === 'en';
  const grid = h('div', { class: 'tool-grid' });
  const empty = h('p', { class: 'empty', hidden: true }, t('noMatch'));
  const personal = h('div', { class: 'personal' });
  const count = (id) => (id === 'all' ? TOOLS.length : TOOLS.filter((x) => x.cat === id).length);
  const tabs = h('div', { class: 'cat-tabs', role: 'tablist', 'aria-label': t('categories') },
    [['all', t('allTools'), 'LayoutGrid', 'var(--text)'], ...CATEGORIES.map((c) => [c.id, tCat(c).name, c.icon, c.color])].map(([id, name, ic, color]) =>
      h('button', { type: 'button', role: 'tab', class: 'cat-tab', 'data-id': id, style: { '--cat': color }, onclick: () => { cat = id; history.replaceState(null, '', href(id === 'all' ? '' : `category/${id}`)); draw(); syncNav(); } },
        icon(ic, 18), h('span', { class: 'cat-tab-name' }, name), h('span', { class: 'count' }, count(id)))));
  const catTitle = h('div', { class: 'cat-title', hidden: true });
  const seoBox = h('div', { class: 'seo-info' });
  const syncNav = () => header.querySelectorAll('.cat-nav a').forEach((a) => a.classList.toggle('active', a.dataset.cat === cat));

  function drawPersonal() {
    const f = favs();
    const r = recents().filter((id) => !f.includes(id) && toolById[id]).slice(0, 4);
    const rows = [];
    if (f.length) rows.push(h('section', { class: 'cat-section' }, h('div', { class: 'cat-head' }, h('span', { class: 'cat-badge fav' }, icon('Star', 16)), h('h2', {}, t('favorites'))),
      h('div', { class: 'tool-grid-inner' }, f.filter((id) => toolById[id]).map((id) => toolCard(toolById[id])))));
    if (r.length) rows.push(h('section', { class: 'cat-section' }, h('div', { class: 'cat-head' }, h('span', { class: 'cat-badge' }, icon('History', 16)), h('h2', {}, t('recent')),
      h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { store.set('ofa-recent', []); drawPersonal(); } }, t('clearRecent'))),
      h('div', { class: 'tool-grid-inner' }, r.map((id) => toolCard(toolById[id])))));
    personal.replaceChildren(...rows);
  }

  function draw() {
    tabs.querySelectorAll('.cat-tab').forEach((b) => { const on = b.dataset.id === cat; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
    const list = search(query).filter((x) => query || cat === 'all' || x.cat === cat);
    const browsing = !query && cat === 'all';
    const faq = !en || query ? null : cat === 'all' ? HOME.faq : CATEGORY[cat]?.faq;
    seoBox.innerHTML = faq ? faqHtml(faq, count(cat)) : '';
    seoBox.hidden = !faq;
    page.classList.toggle('compact', !browsing);
    personal.hidden = !browsing;
    tabs.hidden = !browsing;
    catTitle.hidden = !!query || cat === 'all';
    if (!query && cat !== 'all') {
      const c = catById[cat];
      catTitle.style.setProperty('--cat', c.color);
      catTitle.replaceChildren(
        h('nav', { class: 'crumbs' }, h('a', { href: href() }, t('allTools')), icon('ChevronRight', 14), h('span', {}, tCat(c).name)),
        h('h1', {}, icon(c.icon, 28), en && CATEGORY[cat] ? CATEGORY[cat].h1 : t('catTools', { name: tCat(c).name }), h('span', { class: 'count' }, count(cat))),
        h('p', {}, en && CATEGORY[cat] ? fillN(CATEGORY[cat].intro, count(cat)) : tCat(c).blurb));
    }
    if (!browsing) {
      const convs = query ? searchConversions(query) : [];
      grid.replaceChildren(...[
        h('div', { class: 'tool-grid-inner' }, list.map(toolCard)),
        convs.length ? h('div', { class: 'conv-strip' }, h('h3', {}, t('popular')), chips(convs)) : null,
      ].filter(Boolean));
      empty.hidden = list.length > 0 || convs.length > 0;
    } else {
      grid.replaceChildren(...CATEGORIES.map((c) => {
        const all = TOOLS.filter((x) => x.cat === c.id);
        return h('section', { class: 'cat-section', id: `cat-${c.id}`, style: { '--cat': c.color } },
          h('div', { class: 'cat-head' },
            h('span', { class: 'cat-badge' }, icon(c.icon, 16)),
            h('h2', {}, h('a', { href: href(`category/${c.id}`) }, tCat(c).name)),
            h('p', {}, tCat(c).blurb),
            all.length > HOME_PREVIEW ? h('a', { class: 'cat-more', href: href(`category/${c.id}`) }, t('viewAll', { n: all.length }), icon('ArrowRight', 14)) : null),
          h('div', { class: 'tool-grid-inner' }, all.slice(0, HOME_PREVIEW).map(toolCard)));
      }), popularStrip(24));
      empty.hidden = true;
    }
  }

  const searchInput = h('input', { type: 'search', class: 'search-input', placeholder: t('searchPlaceholder'), 'aria-label': t('searchLabel'), value: query,
    oninput: (e) => { query = e.target.value.trim(); draw(); } });

  const page = h('div', { class: 'home' },
    h('section', { class: 'hero' },
      h('div', { class: 'container hero-grid' },
        h('div', { class: 'hero-copy' },
          h('h1', {}, t('heroTitleA'), ' ', h('span', { class: 'grad' }, t('heroTitleB'))),
          h('p', { class: 'lead' }, t('lead', { n: TOOLS.length })),
          h('div', { class: 'search-wrap' }, icon('Search', 20, 'search-ico'), searchInput),
          h('div', { class: 'trust' },
            h('span', {}, icon('ShieldCheck', 16), t('trustPrivate')),
            h('span', {}, icon('Zap', 16), t('trustFast')),
            h('span', {}, icon('BadgeCheck', 16), t('trustFree')),
            h('span', {}, icon('Infinity', 16), t('trustNoLimits')))),
        smartDrop())),
    h('div', { class: 'container home-body' }, catTitle, tabs, personal, grid, empty, seoBox));
  drawPersonal();
  draw();
  const typed = !!pendingQuery;
  pendingQuery = '';
  setTimeout(() => {
    if (typed) { searchInput.focus({ preventScroll: true }); searchInput.setSelectionRange(searchInput.value.length, searchInput.value.length); }
    else if (activeCat === 'all' && matchMedia('(pointer: fine)').matches) searchInput.focus({ preventScroll: true });
  }, 0);
  return page;
}

function conversionsPage() {
  const en = getLang() === 'en';
  return h('div', { class: 'container conv-page' }, h('nav', { class: 'crumbs' }, h('a', { href: href() }, t('allTools')), icon('ChevronRight', 14), h('span', {}, t('popular'))),
    h('h1', {}, en ? CONVERSIONS_PAGE.h1 : t('popular')), en ? h('p', { class: 'seo-lead' }, fillN(CONVERSIONS_PAGE.intro, CONVERSIONS.length)) : null, chips(CONVERSIONS, true));
}

function aboutPage() {
  const body = h('div', { class: 'seo-info about-body' });
  body.innerHTML = aboutHtml(ABOUT, TOOLS.length);
  return h('div', { class: 'container about-page' }, h('nav', { class: 'crumbs' }, h('a', { href: href() }, t('allTools')), icon('ChevronRight', 14), h('span', {}, t('aboutLink'))),
    h('h1', {}, ABOUT.h1), body);
}

let cleanup = null;
let renderToken = 0;
let currentToolId = null;

async function toolPage(tool, conv) {
  const token = ++renderToken;
  currentToolId = tool.id;
  pushRecent(tool.id);
  const c = catById[tool.cat];
  const l = tTool(tool);
  const title = conv ? convLabel(conv) : l.name;
  const desc = conv ? t('convDesc', { from: conv.from, to: conv.to }) : l.desc;
  // English search copy (summary, how-to, FAQ) goes under the tool once its chunk has loaded, so nothing above it moves.
  const info = h('div', { class: 'seo-slot' });
  if (getLang() === 'en') {
    seoFor(tool, conv).then((s) => {
      if (!s || token !== renderToken) return;
      setMeta(s.title + SUFFIX, s.desc);
      info.innerHTML = toolInfoHtml(s, title, conv);
    });
  }
  const body = h('div', { class: 'tool-body' }, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), t('loadingTool')));
  const related = TOOLS.filter((x) => x.cat === tool.cat && x.id !== tool.id).slice(0, 8);
  const isFav = favs().includes(tool.id);
  const favBtn = h('button', { type: 'button', class: 'icon-btn fav-btn' + (isFav ? ' on' : ''),
    title: isFav ? t('removeFav') : t('addFav'), 'aria-label': t('addFav'), 'aria-pressed': String(isFav),
    onclick: () => { const on = toggleFav(tool.id); favBtn.classList.toggle('on', on); favBtn.title = on ? t('removeFav') : t('addFav'); favBtn.setAttribute('aria-pressed', String(on)); } },
  icon('Star', 20));
  const sameTool = CONVERSIONS.filter((x) => x.tool === tool.id && (!conv || x.slug !== conv.slug));
  const page = h('div', { class: 'tool-page', style: { '--cat': c.color } },
    h('div', { class: 'container' },
      h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' },
        h('a', { href: href() }, t('allTools')), icon('ChevronRight', 14), h('a', { href: href(`category/${c.id}`) }, tCat(c).name), icon('ChevronRight', 14),
        conv ? [h('a', { href: href(tool.id) }, l.name), icon('ChevronRight', 14)] : null, h('span', {}, title)),
      h('div', { class: 'tool-hero' },
        h('span', { class: 'tool-icon big' }, icon(tool.icon, 30)),
        h('div', { class: 'tool-hero-text' }, h('h1', {}, title), h('p', {}, desc),
          h('p', { class: 'tool-private' }, icon('ShieldCheck', 14), t('trustPrivate'))),
        favBtn),
      getLang() !== 'en' ? h('p', { class: 'lang-note' }, icon('Languages', 14), t('toolsLanguageNote')) : null,
      body,
      sameTool.length ? h('div', { class: 'conv-strip' }, chips(sameTool)) : null,
      info,
      h('section', { class: 'related' }, h('h2', {}, t('moreTools', { name: tCat(c).name })), h('div', { class: 'tool-grid-inner' }, related.map(toolCard)))));
  main.replaceChildren(page);
  // Came back (Back/Forward) to a tool whose result was sent on: show that result again.
  const st = history.state || {};
  const made = st.result && trail.get(st.result);
  if (made && made.tool === tool.id && !pendingFiles) body.before(restoredCard(made.files));
  // Came forward again to a tool that was given files: give them again.
  const given = st.input && trail.get(st.input);
  if (given && !pendingFiles) { pendingFiles = given.files; pendingFrom = given.tool; }
  if (pendingFiles && pendingFrom && toolById[pendingFrom] && pendingFrom !== tool.id) body.before(fromNote(pendingFiles, toolById[pendingFrom]));
  if (pendingFiles && !st.input) setEntry({ input: remember(pendingFiles, pendingFrom) });
  const loader = loaderById[tool.id];
  if (!loader) {
    body.replaceChildren(h('div', { class: 'status', 'data-kind': 'error' }, t('toolUnavailable')));
    return;
  }
  try {
    const mod = await loader();
    if (token !== renderToken) return;
    body.replaceChildren();
    presetStore.current = conv && Object.keys(conv.preset).length ? conv.preset : null;
    let ret;
    try { ret = await mod.mount(body, tool); } finally { presetStore.current = null; }
    if (token !== renderToken) { if (typeof ret === 'function') ret(); return; }
    cleanup = typeof ret === 'function' ? ret : null;
    deliverPending(body);
  } catch (e) {
    console.error(e);
    if (token === renderToken) body.replaceChildren(h('div', { class: 'status', 'data-kind': 'error' }, `${t('failedLoad')} ${errorMessage(e)}`));
  }
}

function notFound() {
  return h('div', { class: 'container notfound' }, h('h1', {}, t('notFound')), h('p', {}, h('a', { href: href() }, t('backHome'))));
}

/* ------------------------------ Router ------------------------------ */

const SUFFIX = ' | OneForAll';

function setMeta(title, desc) {
  document.title = title;
  const put = (sel, attrs, val) => {
    let m = document.head.querySelector(sel);
    if (!m) { m = h('meta', attrs); document.head.append(m); }
    m.setAttribute('content', val);
  };
  put('meta[name="description"]', { name: 'description' }, desc);
  put('meta[property="og:title"]', { property: 'og:title' }, title);
  put('meta[property="og:description"]', { property: 'og:description' }, desc);
  // Prerendered pages carry absolute canonical / og:url values: keep them pointing at the current path.
  const url = (u) => { try { const x = new URL(u); x.pathname = location.pathname.replace(/\/+$/, '') || '/'; x.search = ''; return x.href; } catch { return u; } };
  const c = document.head.querySelector('link[rel="canonical"]'); if (c) c.href = url(c.href);
  const o = document.head.querySelector('meta[property="og:url"]'); if (o) o.content = url(o.content);
}

function route() {
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  renderToken++;
  currentToolId = null;
  // Legacy hash URLs (#/merge-pdf) → real paths.
  if (location.hash.startsWith('#/')) {
    history.replaceState(null, '', href(location.hash.slice(2)) + location.search);
  }
  let path = decodeURIComponent(location.pathname.slice(BASE.length)).replace(/\/index\.html$/, '').replace(/\/+$/, '');
  if (path === 'index.html') path = '';
  const [seg, arg] = path.split('/');
  const conv = conversionBySlug[seg] && toolById[conversionBySlug[seg].tool] ? conversionBySlug[seg] : null;
  header.querySelectorAll('.cat-nav a').forEach((a) => {
    const tool = toolById[seg] || (conv && toolById[conv.tool]);
    a.classList.toggle('active', !!((seg === 'category' && a.dataset.cat === arg) || (tool && tool.cat === a.dataset.cat) || (!seg && a.dataset.cat === 'all')));
  });
  document.body.classList.toggle('is-home', !seg || seg === 'category');
  const hs = header.querySelector('.head-search-input'); if (hs && seg) hs.value = '';
  const suffix = SUFFIX;
  const en = getLang() === 'en';
  if (!seg) {
    main.replaceChildren(homePage());
    if (en) setMeta(HOME.title + suffix, fillN(HOME.desc, TOOLS.length));
    else setMeta(`OneForAll | ${t('heroTitleA')} ${t('heroTitleB')}`, t('lead', { n: TOOLS.length }));
  } else if (seg === 'category' && catById[arg]) {
    main.replaceChildren(homePage(arg));
    const c = tCat(catById[arg]);
    const s = en && CATEGORY[arg];
    setMeta(s ? s.title + suffix : t('catTools', { name: c.name }) + suffix, s ? s.desc : c.blurb);
  } else if (seg === 'conversions') {
    main.replaceChildren(conversionsPage());
    if (en) setMeta(CONVERSIONS_PAGE.title + suffix, CONVERSIONS_PAGE.desc);
    else setMeta(t('popular') + suffix, t('lead', { n: TOOLS.length }));
  } else if (seg === 'about') {
    main.replaceChildren(aboutPage());
    setMeta(ABOUT.title + suffix, ABOUT.desc);
  } else if (toolById[seg]) {
    const l = tTool(toolById[seg]);
    setMeta(l.name + suffix, l.desc);
    toolPage(toolById[seg]);
  } else if (conv) {
    setMeta(convLabel(conv) + suffix, t('convDesc', { from: conv.from, to: conv.to }));
    toolPage(toolById[conv.tool], conv);
  } else {
    main.replaceChildren(notFound());
    setMeta('Not found' + suffix, '');
  }
  window.scrollTo(0, 0);
}

document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
  const el = document.activeElement;
  if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
  const target = document.querySelector('.is-home .search-input') || document.querySelector('.head-search-input');
  if (target) { e.preventDefault(); target.focus(); }
});

/* ------------------------------ PWA ------------------------------ */

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstall = e;
  if (installBtn) installBtn.hidden = false;
});
window.addEventListener('appinstalled', () => { deferredInstall = null; if (installBtn) installBtn.hidden = true; toast(t('offlineReady')); });

function toast(text, action) {
  const el = h('div', { class: 'toast', role: 'status' }, h('span', {}, text),
    action ? h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: action.run }, action.label) : null,
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', onclick: () => el.remove() }, icon('X', 16)));
  document.body.append(el);
  if (!action) setTimeout(() => el.remove(), 6000);
  return el;
}

function registerSW() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE }).then((reg) => {
    const ask = (w) => toast(t('updateAvailable'), { label: t('reload'), run: () => w.postMessage('skipWaiting') });
    if (reg.waiting && navigator.serviceWorker.controller) ask(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); });
    });
  }).catch((e) => console.warn('SW registration failed', e));
  // Reload only when an *update* takes over (not on the very first install).
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloading) { reloading = true; location.reload(); } });
}

/* ------------------------------ Boot ------------------------------ */

(async () => {
  await initLang();
  app.replaceChildren(); // drop the pre-rendered (SEO) content
  buildShell();
  route();
  registerSW();
  let reminderToast;
  watchReminders((due) => {
    reminderToast?.remove();
    if (!due.length) return;
    const title = due.length === 1 ? due[0].title : t('remindersDue', { n: due.length });
    reminderToast = toast(title, { label: tTool(toolById.reminders).name, run: () => { reminderToast.remove(); navigate('reminders'); } });
  });
})();
