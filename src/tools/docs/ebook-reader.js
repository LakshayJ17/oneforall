// E-book Reader: EPUB 2/3, MOBI, AZW3 (KF8) and FB2 in the browser, with themes, font settings, pages or scrolling,
// search, a table of contents, bookmarks and reading position remembered per book (by its SHA-256), all on this device.
import { h, icon, button, slider, segmented, checkbox, select, dropzone, createStatus, errorMessage, formatBytes } from '../../ui.js';
import { sha256Blob, put, metaList, warnNote, extOf } from './_files-common.js';
import { openBook, secureBook, bookMeta, authorLine, FORMAT_LABEL, BOOK_ACCEPT } from './_files-ebook.js';

const LS_SETTINGS = 'ofa-ebook-settings';
const LS_BOOK = (hash) => `ofa-ebook-book:${hash}`;
const LS_LIBRARY = 'ofa-ebook-library';
const THEMES = {
  light: { bg: '#ffffff', fg: '#1b1b1b', link: '#1a55c4', label: 'Light' },
  sepia: { bg: '#f4ecd8', fg: '#4a3b2a', link: '#8a4b14', label: 'Sepia' },
  dark: { bg: '#141414', fg: '#dcdcdc', link: '#8ab4f8', label: 'Dark' },
  night: { bg: '#000000', fg: '#b8b0a2', link: '#c9a86a', label: 'Black' },
};
const FONTS = [['publisher', 'Book\'s own'], ['serif', 'Serif'], ['sans', 'Sans-serif'], ['mono', 'Monospace']];
const STACK = { serif: "Georgia, 'Iowan Old Style', 'Palatino Linotype', 'Times New Roman', serif", sans: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', sans-serif", mono: "ui-monospace, Menlo, Consolas, monospace" };
const DEFAULTS = { theme: 'auto', font: 'publisher', size: 100, lineHeight: 1.5, margin: 6, width: 720, flow: 'paginated', columns: 2, justify: true, hyphenate: true, publisherColors: false };

const loadJson = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch { return d; } };
const saveJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };
const pct = (f) => `${Math.round((f || 0) * 100)}%`;
const siteDark = () => { const t = document.documentElement.dataset.theme; if (t === 'dark') return true; if (t === 'light') return false; return matchMedia('(prefers-color-scheme: dark)').matches; };

export async function mount(root) {
  const status = createStatus();
  const settings = { ...DEFAULTS, ...loadJson(LS_SETTINGS, {}) };
  let view = null; let book = null; let hash = null; let meta = null; let state = null; let file = null; let sec = null;
  let loc = null; let panel = null; let allowRemote = false; let searchRun = 0;
  const intro = h('div', { class: 'stack' });
  const readerWrap = h('div', { class: 'fx-ebook', hidden: true });

  /* ---------------- library (recent books) ---------------- */
  const renderLibrary = () => {
    const lib = loadJson(LS_LIBRARY, []);
    put(intro,
      dropzone({ accept: BOOK_ACCEPT, label: 'Open an e-book', hint: 'EPUB, MOBI, AZW3 or FB2. The book stays on your device; your place and bookmarks are remembered in this browser.', onFiles: (fs) => open(fs[0]) }),
      lib.length ? h('div', { class: 'fx-panel' },
        h('div', { class: 'fx-row' }, h('h3', { class: 'fx-grow' }, 'Recently read'), button('Forget all', () => { for (const b of lib) localStorage.removeItem(LS_BOOK(b.hash)); saveJson(LS_LIBRARY, []); renderLibrary(); }, { variant: 'ghost', iconName: 'Trash2' })),
        h('p', { class: 'small muted' }, 'Open the same file again to continue where you stopped. Only the title, position and bookmarks are kept, never the book itself.'),
        h('ul', { class: 'fx-ebook-lib' }, lib.map((b) => h('li', {},
          h('div', { class: 'fx-grow' }, h('strong', {}, b.title || b.name), h('div', { class: 'small muted' }, [b.author, b.format, `${pct(b.fraction)} read`, new Date(b.ts).toLocaleDateString()].filter(Boolean).join(' · ')),
            h('div', { class: 'fx-ebook-bar', 'aria-hidden': 'true' }, h('span', { style: { width: pct(b.fraction) } }))),
          button('', () => { localStorage.removeItem(LS_BOOK(b.hash)); saveJson(LS_LIBRARY, loadJson(LS_LIBRARY, []).filter((x) => x.hash !== b.hash)); renderLibrary(); }, { variant: 'ghost', iconName: 'X', 'aria-label': `Forget ${b.title || b.name}`, title: 'Forget' }))))) : null);
  };

  /* ---------------- styles for the book ---------------- */
  const themeKey = () => (settings.theme === 'auto' ? (siteDark() ? 'dark' : 'light') : settings.theme);
  const bookCss = () => {
    const t = THEMES[themeKey()];
    const force = !settings.publisherColors || themeKey() !== 'light';
    return `
    html { color-scheme: ${themeKey() === 'light' || themeKey() === 'sepia' ? 'light' : 'dark'}; }
    html, body { background: ${t.bg} !important; color: ${t.fg} !important; }
    ${force ? `body *:not(a):not(svg):not(svg *):not(img) { color: inherit !important; background-color: transparent !important; border-color: ${t.fg}44 !important; }` : ''}
    a:link, a:visited { color: ${t.link} !important; }
    body { font-size: ${settings.size}% !important; }
    ${settings.font !== 'publisher' ? `body, body *:not(pre):not(code):not(kbd):not(samp):not(svg *) { font-family: ${STACK[settings.font]} !important; }` : ''}
    p, li, blockquote, dd, div { line-height: ${settings.lineHeight} !important; }
    p, li, blockquote, dd { text-align: ${settings.justify ? 'justify' : 'start'}; -webkit-hyphens: ${settings.hyphenate ? 'auto' : 'manual'}; hyphens: ${settings.hyphenate ? 'auto' : 'manual'}; }
    [align="center"] { text-align: center; } [align="right"] { text-align: right; }
    pre { white-space: pre-wrap !important; }
    img, svg { max-width: 100%; }
    ${themeKey() === 'dark' || themeKey() === 'night' ? 'img { filter: brightness(.9); }' : ''}
    aside[epub|type~="footnote"], aside[epub|type~="endnote"], aside[epub|type~="rearnote"] { display: none; }
    @namespace epub "http://www.idpf.org/2007/ops";`;
  };
  const applyStyles = () => {
    if (!view?.renderer) return;
    const r = view.renderer;
    r.setAttribute('flow', settings.flow);
    r.setAttribute('gap', `${settings.margin}%`);
    r.setAttribute('max-inline-size', `${settings.width}px`);
    r.setAttribute('max-column-count', String(settings.columns));
    r.setAttribute('margin', '44px');
    r.setStyles?.(['@namespace epub "http://www.idpf.org/2007/ops";', bookCss().replace('@namespace epub "http://www.idpf.org/2007/ops";', '')]);
    const t = THEMES[themeKey()];
    readerWrap.style.setProperty('--book-bg', t.bg); readerWrap.style.setProperty('--book-fg', t.fg);
    readerWrap.dataset.bookTheme = themeKey();
  };
  const saveSettings = () => { saveJson(LS_SETTINGS, settings); applyStyles(); };
  const themeWatch = new MutationObserver(() => { if (settings.theme === 'auto') applyStyles(); });
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  /* ---------------- per-book state ---------------- */
  const persist = () => {
    if (!hash || !state) return;
    saveJson(LS_BOOK(hash), state);
    const lib = loadJson(LS_LIBRARY, []).filter((b) => b.hash !== hash);
    lib.unshift({ hash, title: meta.title, author: authorLine(meta), name: file.name, format: FORMAT_LABEL[book.ofaFormat] || '', fraction: state.fraction || 0, ts: Date.now() });
    saveJson(LS_LIBRARY, lib.slice(0, 30));
  };
  let persistTimer = 0;
  const persistSoon = () => { clearTimeout(persistTimer); persistTimer = setTimeout(persist, 400); };

  /* ---------------- reader chrome ---------------- */
  const titleEl = h('div', { class: 'fx-ebook-title' });
  const host = h('div', { class: 'fx-ebook-host' });
  const panelBox = h('div', { class: 'fx-ebook-panel', hidden: true, role: 'dialog', 'aria-modal': 'false' });
  const progress = h('input', { type: 'range', min: 0, max: 1, step: 0.0005, value: 0, class: 'fx-ebook-range', 'aria-label': 'Position in book' });
  const locLabel = h('div', { class: 'fx-ebook-loc small muted', 'aria-live': 'polite' });
  const markBtn = button('', () => toggleBookmark(), { variant: 'ghost', iconName: 'Bookmark', 'aria-label': 'Bookmark this page', title: 'Bookmark this page (B)', 'aria-pressed': 'false' });
  const remoteNote = h('div', {});
  const tbtn = (label, ic, fn, key) => button('', fn, { variant: 'ghost', iconName: ic, 'aria-label': label, title: key ? `${label} (${key})` : label, class: 'btn btn-ghost fx-ebook-tb' });
  const fsBtn = tbtn('Full screen', 'Maximize', () => toggleFull(), 'F');
  const toolbar = h('div', { class: 'fx-ebook-toolbar' },
    tbtn('Contents', 'ListTree', () => showPanel('toc'), 'T'), tbtn('Search', 'Search', () => showPanel('search'), '/'), tbtn('Bookmarks', 'BookMarked', () => showPanel('marks')),
    tbtn('Text and layout', 'Type', () => showPanel('settings'), 'A'), tbtn('About this book', 'Info', () => showPanel('info')),
    titleEl, markBtn, fsBtn, tbtn('Close book', 'X', () => close()));
  const nav = h('div', { class: 'fx-ebook-nav' },
    button('', () => view?.goLeft(), { variant: 'ghost', iconName: 'ChevronLeft', 'aria-label': 'Previous page', title: 'Previous page (←)' }),
    h('div', { class: 'fx-grow fx-ebook-progress' }, progress, locLabel),
    button('', () => view?.goRight(), { variant: 'ghost', iconName: 'ChevronRight', 'aria-label': 'Next page', title: 'Next page (→)' }));
  const stage = h('div', { class: 'fx-ebook-stage' }, host, panelBox);
  put(readerWrap, toolbar, remoteNote, stage, nav);
  progress.addEventListener('change', () => view?.goToFraction(parseFloat(progress.value)));
  progress.addEventListener('input', () => { locLabel.textContent = `Go to ${pct(parseFloat(progress.value))}`; });

  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await readerWrap.requestFullscreen();
    } catch { readerWrap.classList.toggle('fx-ebook-max'); }
  };
  document.addEventListener('fullscreenchange', () => { put(fsBtn, icon(document.fullscreenElement ? 'Minimize' : 'Maximize', 18)); });

  /* ---------------- keyboard and touch ---------------- */
  const onKey = (e) => {
    if (!view || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target; if (t && (t.closest?.('input,textarea,select,[contenteditable="true"]'))) { if (e.key === 'Escape' && panel) { hidePanel(); e.preventDefault(); } return; }
    const k = e.key;
    if (k === 'ArrowLeft') view.goLeft();
    else if (k === 'ArrowRight') view.goRight();
    else if (k === 'PageUp' || (k === ' ' && e.shiftKey) || (k === 'ArrowUp' && settings.flow === 'paginated')) view.prev();
    else if (k === 'PageDown' || k === ' ' || (k === 'ArrowDown' && settings.flow === 'paginated')) view.next();
    else if (k === 'Home') view.goToFraction(0);
    else if (k === 'End') view.goToFraction(1);
    else if (k === 'b' || k === 'B') toggleBookmark();
    else if (k === 'f' || k === 'F') toggleFull();
    else if (k === 't' || k === 'T') showPanel('toc');
    else if (k === 'a' || k === 'A') showPanel('settings');
    else if (k === '/') showPanel('search');
    else if (k === 'Escape' && panel) hidePanel();
    else return;
    e.preventDefault();
  };
  readerWrap.addEventListener('keydown', onKey);
  const onDocLoad = ({ detail: { doc } }) => {
    doc.addEventListener('keydown', onKey);
    // tap on the outer thirds of a page turns it (paginated only); links and text selection are left alone
    doc.addEventListener('click', (e) => {
      if (settings.flow !== 'paginated' || e.defaultPrevented || e.target.closest?.('a[href]') || !doc.getSelection()?.isCollapsed) return;
      const fr = doc.defaultView?.frameElement?.getBoundingClientRect(); const hr = host.getBoundingClientRect();
      const rel = ((fr ? fr.left : hr.left) + e.clientX - hr.left) / (hr.width || 1);
      if (rel < 0.28) view.goLeft(); else if (rel > 0.72) view.goRight();
    });
  };

  /* ---------------- relocation ---------------- */
  const onRelocate = ({ detail }) => {
    loc = detail;
    progress.value = String(detail.fraction ?? 0);
    const parts = [detail.tocItem?.label, pct(detail.fraction), detail.location ? `${detail.location.current + 1} of ${detail.location.total}` : null].filter(Boolean);
    locLabel.textContent = parts.join(' · ');
    state.cfi = detail.cfi; state.fraction = detail.fraction; persistSoon();
    const marked = state.bookmarks.some((b) => b.cfi === detail.cfi);
    markBtn.setAttribute('aria-pressed', String(marked)); markBtn.classList.toggle('fx-on', marked);
    if (panel === 'toc') highlightToc();
  };

  /* ---------------- bookmarks ---------------- */
  const excerptAt = () => { try { return (loc?.range?.toString() || '').replace(/\s+/g, ' ').trim().slice(0, 90); } catch { return ''; } };
  const toggleBookmark = () => {
    if (!loc) return;
    const i = state.bookmarks.findIndex((b) => b.cfi === loc.cfi);
    if (i >= 0) state.bookmarks.splice(i, 1);
    else state.bookmarks.push({ cfi: loc.cfi, fraction: loc.fraction, label: loc.tocItem?.label || '', text: excerptAt(), ts: Date.now() });
    state.bookmarks.sort((a, b) => a.fraction - b.fraction);
    persist(); onRelocate({ detail: loc });
    if (panel === 'marks') showPanel('marks');
  };

  /* ---------------- panels ---------------- */
  const hidePanel = () => { panel = null; panelBox.hidden = true; put(panelBox); host.focus?.(); };
  const panelHead = (title) => h('div', { class: 'fx-row fx-ebook-phead' }, h('h3', { class: 'fx-grow' }, title), button('', hidePanel, { variant: 'ghost', iconName: 'X', 'aria-label': 'Close panel' }));
  const goAndMaybeClose = async (target) => { try { await view.goTo(target); } catch (e) { status.error(errorMessage(e)); } if (host.getBoundingClientRect().width < 700) hidePanel(); };
  const highlightToc = () => {
    const href = loc?.tocItem?.href;
    for (const b of panelBox.querySelectorAll('.fx-toc-item')) { const on = b.dataset.href === href; b.classList.toggle('fx-on', on); if (on) b.setAttribute('aria-current', 'location'); else b.removeAttribute('aria-current'); }
  };
  const tocTree = (items, depth = 0) => h('ul', { class: 'fx-toc' }, items.map((t) => h('li', {},
    h('button', { type: 'button', class: 'fx-toc-item', 'data-href': t.href || '', style: { paddingLeft: `${8 + depth * 14}px` }, onclick: () => t.href && goAndMaybeClose(t.href) }, String(t.label || '').trim() || 'Untitled'),
    t.subitems?.length ? tocTree(t.subitems, depth + 1) : null)));
  function showPanel(which) {
    if (!view) return;
    if (panel === which && which !== 'marks') { hidePanel(); return; }
    panel = which; panelBox.hidden = false;
    if (which === 'toc') {
      put(panelBox, panelHead('Contents'), book.toc?.length ? tocTree(book.toc) : h('p', { class: 'small muted' }, 'This book has no table of contents. Use the slider or search to move around.'));
      highlightToc();
      (panelBox.querySelector('.fx-toc-item.fx-on') || panelBox.querySelector('.fx-toc-item'))?.focus();
    } else if (which === 'search') {
      const q = h('input', { type: 'search', class: 'input', placeholder: 'Search the book', 'aria-label': 'Search the book', enterkeyhint: 'search' });
      const opts = { matchCase: false, wholeWords: false };
      const out = h('div', { class: 'fx-search-out', 'aria-live': 'polite' });
      const run = async () => {
        const query = q.value.trim(); const my = ++searchRun;
        view.clearSearch();
        if (!query) { put(out); return; }
        const list = h('ol', { class: 'fx-search-list' }); const info = h('p', { class: 'small muted' }, 'Searching...');
        put(out, info, list); let n = 0;
        try {
          for await (const r of view.search({ query, matchCase: opts.matchCase, matchDiacritics: false, matchWholeWords: opts.wholeWords })) {
            if (my !== searchRun) return;
            if (r === 'done') break;
            if (r.progress != null) { info.textContent = `Searching... ${pct(r.progress)} · ${n} found`; continue; }
            for (const s of r.subitems || []) {
              n++;
              if (n > 500) continue;
              list.append(h('li', {}, h('button', { type: 'button', class: 'fx-search-hit', onclick: () => goAndMaybeClose(s.cfi) },
                r.label ? h('span', { class: 'small muted' }, r.label) : null,
                h('span', {}, s.excerpt.pre, h('mark', {}, s.excerpt.match), s.excerpt.post))));
            }
          }
          info.textContent = n ? `${n} match${n === 1 ? '' : 'es'}${n > 500 ? ' (first 500 shown)' : ''}` : `No matches for "${query}".`;
        } catch (e) { info.textContent = `Search failed: ${errorMessage(e)}`; }
      };
      q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
      put(panelBox, panelHead('Search'),
        h('div', { class: 'fx-row' }, h('div', { class: 'fx-grow' }, q), button('Find', run, { variant: 'secondary', iconName: 'Search' })),
        h('div', { class: 'fx-row' }, checkbox('Match case', false, (v) => { opts.matchCase = v; }), checkbox('Whole words', false, (v) => { opts.wholeWords = v; })),
        out);
      q.focus();
    } else if (which === 'marks') {
      put(panelBox, panelHead('Bookmarks'),
        button(state.bookmarks.some((b) => b.cfi === loc?.cfi) ? 'Remove bookmark here' : 'Bookmark this page', () => toggleBookmark(), { variant: 'secondary', iconName: 'BookmarkPlus' }),
        state.bookmarks.length ? h('ul', { class: 'fx-marks' }, state.bookmarks.map((b, i) => h('li', {},
          h('button', { type: 'button', class: 'fx-search-hit', onclick: () => goAndMaybeClose(b.cfi) }, h('span', { class: 'small muted' }, [b.label, pct(b.fraction)].filter(Boolean).join(' · ')), h('span', {}, b.text || 'Bookmark')),
          button('', () => { state.bookmarks.splice(i, 1); persist(); showPanel('marks'); if (loc) onRelocate({ detail: loc }); }, { variant: 'ghost', iconName: 'Trash2', 'aria-label': `Delete bookmark ${i + 1}` }))))
          : h('p', { class: 'small muted' }, 'No bookmarks yet. Press B or the bookmark button to mark a page.'));
    } else if (which === 'settings') {
      const row = (label, control) => h('div', { class: 'fx-ebook-set' }, h('div', { class: 'small' }, label), control);
      put(panelBox, panelHead('Text and layout'),
        row('Theme', segmented([['auto', 'Auto'], ...Object.entries(THEMES).map(([k, v]) => [k, v.label])], settings.theme, (v) => { settings.theme = v; saveSettings(); })),
        row('Font', select(FONTS, settings.font, (v) => { settings.font = v; saveSettings(); })),
        row('Text size', slider(settings.size, { min: 60, max: 220, step: 5, format: (v) => `${v}%`, onChange: (v) => { settings.size = +v; saveSettings(); } })),
        row('Line spacing', slider(settings.lineHeight, { min: 1, max: 2.4, step: 0.1, format: (v) => (+v).toFixed(1), onChange: (v) => { settings.lineHeight = +v; saveSettings(); } })),
        row('Side margins', slider(settings.margin, { min: 0, max: 20, step: 1, format: (v) => `${v}%`, onChange: (v) => { settings.margin = +v; saveSettings(); } })),
        row('Line length', slider(settings.width, { min: 400, max: 1400, step: 20, format: (v) => `${v}px`, onChange: (v) => { settings.width = +v; saveSettings(); } })),
        row('Layout', segmented([['paginated', 'Pages'], ['scrolled', 'Scroll']], settings.flow, (v) => { settings.flow = v; saveSettings(); })),
        row('Columns on wide screens', segmented([['2', 'Up to 2'], ['1', 'One']], String(settings.columns), (v) => { settings.columns = +v; saveSettings(); })),
        checkbox('Justify text', settings.justify, (v) => { settings.justify = v; saveSettings(); }),
        checkbox('Hyphenate', settings.hyphenate, (v) => { settings.hyphenate = v; saveSettings(); }),
        checkbox('Keep the book\'s own colours (light theme)', settings.publisherColors, (v) => { settings.publisherColors = v; saveSettings(); }),
        button('Reset to defaults', () => { Object.assign(settings, DEFAULTS); saveSettings(); showPanel('settings'); }, { variant: 'ghost', iconName: 'RotateCcw' }));
    } else if (which === 'info') {
      const coverBox = h('div', { class: 'fx-ebook-cover' });
      Promise.resolve(book.getCover?.()).then((b) => { if (b && b.size) { const u = URL.createObjectURL(b); const img = h('img', { src: u, alt: 'Cover' }); img.onload = img.onerror = () => setTimeout(() => URL.revokeObjectURL(u), 1000); put(coverBox, img); } }).catch(() => {});
      put(panelBox, panelHead('About this book'), coverBox,
        metaList([['Title', meta.title], ['Author', authorLine(meta)], ['Translator', meta.translators.map((t) => t.name).join(', ')], ['Publisher', meta.publisher], ['Published', meta.published], ['Language', meta.language], ['Subjects', meta.subjects.join(', ')], ['Identifier', meta.identifier], ['Rights', meta.rights],
          ['Format', `${FORMAT_LABEL[book.ofaFormat] || extOf(file.name).toUpperCase()}${book.ofaVersion && book.ofaFormat === 'epub' ? ` ${book.ofaVersion}` : ''}`], ['File', `${file.name} · ${formatBytes(file.size)}`], ['Sections', String(book.sections.length)], ['Fixed layout', view.isFixedLayout ? 'Yes' : null]]),
        meta.description ? h('p', { class: 'small' }, meta.description) : null,
        checkbox('Load pictures and fonts from the web for this book', allowRemote, (v) => { allowRemote = v; reopen(); }),
        h('p', { class: 'small muted' }, 'Off by default: a book could use remote pictures to tell a server that it is being read.'));
    }
  }

  /* ---------------- open / close ---------------- */
  async function open(f, { keepRemote = false } = {}) {
    if (!f) return;
    if (!keepRemote) allowRemote = false;
    status.busy(`Opening ${f.name}...`);
    try {
      const b = await openBook(f);
      const hsh = await sha256Blob(f);
      close(true);
      file = f; book = b; hash = hsh; meta = bookMeta(b);
      state = { cfi: null, fraction: 0, bookmarks: [], ...loadJson(LS_BOOK(hash), {}) };
      sec = secureBook(book, { remote: allowRemote });
      put(remoteNote);
      book.onSecurity = (st) => {
        const bits = [];
        if (st.remote && !allowRemote) bits.push(`${st.remote} picture${st.remote === 1 ? '' : 's'} or style${st.remote === 1 ? '' : 's'} from the web blocked`);
        if (st.removed) bits.push(`${st.removed} script${st.removed === 1 ? '' : 's'} or active element${st.removed === 1 ? '' : 's'} removed`);
        put(remoteNote, bits.length ? h('div', { class: 'fx-ebook-note small' }, icon('ShieldCheck', 16), ' ', `${bits.join(' · ')}.`, st.remote && !allowRemote ? button('Load them', () => { allowRemote = true; reopen(); }, { variant: 'ghost' }) : null) : null);
      };
      await import('foliate-js/view.js');
      view = document.createElement('foliate-view');
      view.className = 'fx-ebook-view';
      put(host, view);
      intro.hidden = true; readerWrap.hidden = false;
      view.addEventListener('load', onDocLoad);
      view.addEventListener('relocate', onRelocate);
      view.addEventListener('external-link', (e) => { e.preventDefault(); const href = e.detail.href; if (/^(https?:|mailto:)/i.test(href)) window.open(href, '_blank', 'noopener,noreferrer'); });
      await view.open(book);
      // foliate's paginator re-lays out on every resize; while a page is still loading (or the book is being closed)
      // its document can be momentarily empty, which throws inside foliate. Skip that layout pass: the page lays
      // itself out again as soon as it has loaded.
      const r = view.renderer; const rawRender = r.render?.bind(r);
      if (rawRender) r.render = (...a) => { try { return rawRender(...a); } catch (e) { if (!/style|getComputedStyle|null/.test(String(e?.message))) throw e; return undefined; } };
      applyStyles();
      put(titleEl, h('strong', {}, meta.title || file.name), authorLine(meta) ? h('span', { class: 'muted' }, ` · ${authorLine(meta)}`) : null);
      titleEl.title = [meta.title, authorLine(meta)].filter(Boolean).join(', ');
      progress.dir = book.dir === 'rtl' ? 'rtl' : 'ltr';
      const resumeAt = state.cfi; const resumeFrac = state.fraction;
      if (resumeAt) await view.init({ lastLocation: resumeAt }); else await view.init({ showTextStart: false });
      status.clear();
      if (resumeAt && !keepRemote && resumeFrac > 0.005) status.info(`Welcome back: opened where you stopped (${pct(resumeFrac)}).`);
      persist();
      readerWrap.focus?.();
    } catch (e) {
      status.error(errorMessage(e));
      if (!view) { intro.hidden = false; readerWrap.hidden = true; }
    }
  }
  const reopen = async () => { const f = file; const at = loc?.cfi; if (at) { state.cfi = at; persist(); } await open(f, { keepRemote: true }); };
  function close(silent) {
    if (view) { try { view.close(); } catch { /* ignore */ } view.remove(); }
    try { book?.destroy?.(); } catch { /* ignore */ }
    view = null; loc = null; panel = null; panelBox.hidden = true; put(panelBox); searchRun++;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (!silent) { persist(); book = null; hash = null; readerWrap.hidden = true; intro.hidden = false; renderLibrary(); status.clear(); }
  }

  readerWrap.tabIndex = -1;
  renderLibrary();
  put(root, h('div', { class: 'fx-wrap' }, intro, status.el, readerWrap));
  void sec;
  // Leaving the page or the tool: stop the renderer first so it does not lay out a document that is going away.
  const onHide = () => { persist(); if (view) { try { view.close(); } catch { /* ignore */ } } };
  window.addEventListener('pagehide', onHide);
  return () => { window.removeEventListener('pagehide', onHide); themeWatch.disconnect(); clearTimeout(persistTimer); persist(); close(true); };
}
