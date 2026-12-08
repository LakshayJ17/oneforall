import './_docs.css';
import './_docs2.css';
import { h, icon, button, dropzone, createStatus, errorMessage, download, formatBytes } from '../../ui.js';
import { sniffBlob, hexDump } from '../utils/_utils-sniff.js';
import { decodeBytes } from './_docs2-common.js';

const TEXT_EXT = new Set('txt text log md markdown mdx json jsonl ndjson geojson ipynb xml xsd xsl svg html htm xhtml css scss sass less js mjs cjs jsx ts tsx vue svelte py rb php java kt kts scala go rs c h cc cpp hpp cs swift m mm sh bash zsh fish ps1 bat cmd ini cfg conf toml yaml yml env properties sql graphql gql r jl lua pl pm dart ex exs erl hs clj elm tex bib csv tsv srt vtt ass ssa sbv lrc sub ttml dfxp gitignore dockerfile makefile cmake gradle rst adoc org nfo diff patch'.split(' '));
const IMG_NATIVE = new Set(['png', 'jpg', 'gif', 'webp', 'avif', 'bmp', 'ico', 'svg', 'apng', 'jxl']);
const AUDIO_EXT = new Set(['mp3', 'wav', 'ogg', 'oga', 'opus', 'm4a', 'aac', 'flac', 'weba', 'aif', 'aiff', 'amr', 'mid', 'midi', 'wma']);
const VIDEO_EXT = new Set(['mp4', 'm4v', 'webm', 'mov', 'mkv', 'ogv', 'avi', 'wmv', 'flv', '3gp', 'ts', 'mts', 'm2ts', 'mpg', 'mpeg']);
const SHEET_EXT = new Set(['xlsx', 'xlsm', 'xlsb', 'xls', 'ods', 'fods', 'csv', 'tsv', 'numbers']);
const ARCHIVE_EXT = new Set(['rar', '7z', 'tar', 'tgz', 'gz', 'bz2', 'tbz2', 'xz', 'txz', 'iso', 'cab', 'cpio', 'deb', 'rpm', 'xar', 'pkg', 'lzh', 'lha', 'cbr', 'cb7']);
const ZIP_EXT = new Set(['zip', 'jar', 'apk', 'xpi', 'cbz', 'nupkg', 'whl', 'aar', 'ipa', 'vsix', 'war']);
const FONT_EXT = new Set(['ttf', 'otf', 'woff', 'woff2', 'ttc', 'otc']);
const MAX_TEXT = 5 * 1024 * 1024;
const MAX_LINES = 50000;

const extOf = (n) => (/\.([^./\\]+)$/.exec(n || '') || [])[1]?.toLowerCase() || (/^(dockerfile|makefile)$/i.test(n) ? n.toLowerCase() : '');

/** Is this probably text? (no NUL bytes; few control characters in the first 8 KB) */
function looksText(b) {
  if (!b.length) return true;
  let ctrl = 0;
  for (let i = 0; i < b.length; i++) {
    const c = b[i];
    if (c === 0) return (b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff); // UTF-16 with BOM
    if (c < 9 || (c > 13 && c < 32 && c !== 27)) ctrl++;
  }
  return ctrl / b.length < 0.02;
}

function decodeAny(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  return decodeBytes(bytes);
}

/** Decide how to show a file. */
function classify(file, type, head) {
  const ext = extOf(file.name);
  const t = type ? type.ext : '';
  if (t === 'pdf') return 'pdf';
  if (looksText(head)) {
    if (['md', 'markdown', 'mdx'].includes(ext)) return 'markdown';
    if (['json', 'geojson', 'ipynb', 'jsonl', 'ndjson', 'webmanifest'].includes(ext)) return 'json';
    if (['html', 'htm', 'xhtml'].includes(ext)) return 'html';
  }
  if (t === 'sqlite') return 'sqlite';
  if (t === 'docx' || (ext === 'docx' && t === 'zip')) return 'docx';
  if (t === 'pptx' || (ext === 'pptx' && t === 'zip')) return 'pptx';
  if (t === 'xlsx' || t === 'ods' || (SHEET_EXT.has(ext) && (t === 'zip' || t === 'doc' || !t || ['csv', 'tsv'].includes(ext)))) return 'sheet';
  if (t === 'odt') return 'odt';
  if (t === 'epub') return 'epub';
  if (t === 'rtf' || ext === 'rtf') return 'rtf';
  if (t === 'doc') return 'legacy';
  if ((type && type.kind === 'font') || FONT_EXT.has(ext)) return 'font';
  if (t === 'tiff' || ext === 'tif' || ext === 'tiff') return 'tiff';
  if (t === 'psd' || ext === 'psd') return 'psd';
  if (t === 'heic' || t === 'heif' || ext === 'heic' || ext === 'heif') return 'heic';
  if (ext === 'svg' || (type && type.ext === 'svg')) return 'image';
  if ((type && type.kind === 'image') || IMG_NATIVE.has(ext)) return 'image';
  if ((type && type.kind === 'audio') || AUDIO_EXT.has(ext)) return 'audio';
  if ((type && type.kind === 'video') || VIDEO_EXT.has(ext)) return 'video';
  if (t === 'zip' || ZIP_EXT.has(ext) || (type && type.kind === 'archive' && ['jar', 'apk', 'ipa', 'xpi'].includes(t))) return 'zip';
  if ((type && type.kind === 'archive') || ARCHIVE_EXT.has(ext)) return 'archive';
  if (looksText(head)) {
    if (ext === 'md' || ext === 'markdown' || ext === 'mdx') return 'markdown';
    if (['json', 'geojson', 'ipynb', 'jsonl', 'ndjson', 'webmanifest'].includes(ext)) return 'json';
    if (['html', 'htm', 'xhtml'].includes(ext)) return 'html';
    if (!ext && /^\s*[{[]/.test(decodeBytes(head.subarray(0, 200)))) return 'json';
    return 'text';
  }
  return 'hex';
}

const KIND_LABEL = { pdf: 'PDF document', sqlite: 'SQLite database', docx: 'Word document', pptx: 'PowerPoint presentation', sheet: 'Spreadsheet', odt: 'OpenDocument text', epub: 'EPUB e-book', rtf: 'Rich Text', legacy: 'Legacy Office file', font: 'Font', tiff: 'TIFF image', psd: 'Photoshop document', heic: 'HEIC image', image: 'Image', audio: 'Audio', video: 'Video', zip: 'ZIP archive', archive: 'Archive', markdown: 'Markdown', json: 'JSON', html: 'HTML', text: 'Text', hex: 'Binary file' };

/* ------------------------------------------------------------------ */
/* Small UI pieces                                                     */
/* ------------------------------------------------------------------ */
function tabs(list, onPick, active = 0) {
  const bar = h('div', { class: 'd2-tabs', role: 'tablist' });
  const btns = list.map((label, i) => h('button', { type: 'button', role: 'tab', class: `d2-tab${i === active ? ' active' : ''}`, 'aria-selected': String(i === active), onclick: () => { btns.forEach((b, j) => { b.classList.toggle('active', j === i); b.setAttribute('aria-selected', String(j === i)); }); onPick(i); } }, label));
  bar.append(...btns);
  return bar;
}

function codeView(text, { wrap = false } = {}) {
  let lines = text.split(/\r\n|\r|\n/);
  let note = null;
  if (lines.length > MAX_LINES) { note = h('p', { class: 'dx-preview-note' }, `Showing the first ${MAX_LINES.toLocaleString()} of ${lines.length.toLocaleString()} lines.`); lines = lines.slice(0, MAX_LINES); }
  const ln = h('div', { class: 'd2-ln', 'aria-hidden': 'true' }, lines.map((_, i) => i + 1).join('\n'));
  const src = h('pre', { class: 'd2-src' }, lines.join('\n'));
  const box = h('div', { class: `d2-code${wrap ? ' d2-wraptext' : ''}` }, ln, src);
  const toggle = button(wrap ? 'No wrap' : 'Wrap lines', () => { box.classList.toggle('d2-wraptext'); toggle.lastChild.textContent = box.classList.contains('d2-wraptext') ? 'No wrap' : 'Wrap lines'; }, { variant: 'ghost', iconName: 'WrapText' });
  return h('div', { class: 'stack' }, h('div', { class: 'd2-actions' }, toggle), box, note);
}

const paper = (html) => h('div', { class: 'dx-paper' }, h('div', { class: 'ofa-doc', html }));
const metaList = (pairs) => h('dl', { class: 'd2-meta' }, pairs.filter(([, v]) => v != null && v !== '').flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))]));

function simpleTable(columns, rows) {
  return h('div', { class: 'table-wrap' }, h('table', { class: 'data' },
    h('thead', {}, h('tr', {}, columns.map((c) => h('th', {}, c)))),
    h('tbody', {}, rows.map((r) => h('tr', {}, r.map((v) => h('td', {}, v == null ? '' : String(v).length > 200 ? `${String(v).slice(0, 200)}...` : String(v))))))));
}

/* ------------------------------------------------------------------ */
/* Viewers: each returns { node, cleanup? }                            */
/* ------------------------------------------------------------------ */
const VIEW = {
  async pdf(file, ctx) {
    const { openPdfjs, renderPage } = await import('../../lib/pdf.js');
    const doc = await openPdfjs(file);
    const pages = h('div', { class: 'd2-pages' });
    const more = h('div', { class: 'd2-actions' });
    let next = 1;
    let stopped = false;
    const BATCH = 10;
    const renderMore = async () => {
      more.replaceChildren();
      const end = Math.min(doc.numPages, next + BATCH - 1);
      for (; next <= end && !stopped; next++) {
        ctx.status.busy(`Rendering page ${next} of ${doc.numPages}...`, next / doc.numPages);
        const page = await doc.getPage(next);
        const c = await renderPage(page, 1.5);
        c.setAttribute('aria-label', `Page ${next}`);
        c.dataset.page = String(next);
        pages.append(c);
        page.cleanup();
      }
      ctx.status.clear();
      if (next <= doc.numPages && !stopped) more.append(button(`Show more pages (${next}-${Math.min(doc.numPages, next + BATCH - 1)} of ${doc.numPages})`, renderMore, { variant: 'secondary', iconName: 'ChevronDown' }));
    };
    let info = {};
    try { info = (await doc.getMetadata()).info || {}; } catch { /* none */ }
    await renderMore();
    return {
      node: h('div', { class: 'stack' }, metaList([['Pages', doc.numPages], ['Title', info.Title], ['Author', info.Author], ['Created with', info.Creator || info.Producer]]), pages, more),
      cleanup: () => { stopped = true; doc.destroy(); },
    };
  },

  async docx(file) {
    const { docxToHtml } = await import('./_docs-word.js');
    const { html } = await docxToHtml(file);
    return { node: paper(html) };
  },
  async odt(file) {
    const { parseOdt } = await import('./_docs2-odt.js');
    const d = await parseOdt(file);
    return { node: paper(d.html) };
  },
  async rtf(file) {
    const { parseRtf } = await import('./_docs2-rtf.js');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const d = parseRtf(new TextDecoder('windows-1252').decode(bytes));
    return { node: paper(d.html) };
  },
  async epub(file, ctx) {
    const { parseEpub } = await import('./_docs2-epub.js');
    const d = await parseEpub(file, { onProgress: (p, m) => ctx.status.progress(p, m || 'Reading e-book...') });
    ctx.status.clear();
    return { node: h('div', { class: 'stack' }, d.meta ? metaList(d.meta) : null, paper(d.html)) };
  },
  legacy(file) {
    return { node: h('div', { class: 'stack' }, h('p', { class: 'note warn' }, `"${file.name}" is an old Microsoft Office 97-2003 file (.doc, .ppt or similar). These can't be previewed in the browser; open and re-save it as .docx/.pptx, or use Excel files (.xls) which are supported.`), hexView(file)) };
  },

  async sheet(file) {
    const { readWorkbook, getXLSX, sheetToRows, previewTable } = await import('./_docs-sheet.js');
    const XLSX = await getXLSX();
    const wb = await readWorkbook(file);
    const body = h('div', {});
    const show = (i) => {
      const rows = sheetToRows(XLSX, wb.Sheets[wb.SheetNames[i]]);
      body.replaceChildren(h('p', { class: 'muted small' }, `${rows.length.toLocaleString()} rows × ${(rows[0] || []).length} columns`), previewTable(rows, { maxRows: 500, maxCols: 60 }));
    };
    show(0);
    return { node: h('div', { class: 'stack' }, wb.SheetNames.length > 1 ? tabs(wb.SheetNames, show) : null, body) };
  },

  async pptx(file, ctx) {
    const { loadPptx, renderSlide, closeDeck } = await import('./_docs2-pptx.js');
    const deck = await loadPptx(file);
    const grid = h('div', { class: 'd2-pages' });
    const more = h('div', { class: 'd2-actions' });
    let next = 0; let stopped = false;
    const renderMore = async () => {
      more.replaceChildren();
      const end = Math.min(deck.slides.length, next + 10);
      for (; next < end && !stopped; next++) {
        ctx.status.busy(`Rendering slide ${next + 1} of ${deck.slides.length}...`, (next + 1) / deck.slides.length);
        try {
          const { canvas: c } = await renderSlide(deck, next, { widthPx: 1200 });
          c.setAttribute('aria-label', `Slide ${next + 1}`);
          grid.append(c);
        } catch (e) { grid.append(h('p', { class: 'note warn' }, `Slide ${next + 1} could not be drawn: ${errorMessage(e)}`)); }
      }
      ctx.status.clear();
      if (next < deck.slides.length && !stopped) more.append(button('Show more slides', renderMore, { variant: 'secondary', iconName: 'ChevronDown' }));
    };
    await renderMore();
    return { node: h('div', { class: 'stack' }, h('p', { class: 'muted small' }, `${deck.slides.length} slide${deck.slides.length === 1 ? '' : 's'}. Charts and some effects are simplified in this preview.`), grid, more), cleanup: () => { stopped = true; closeDeck(deck); } };
  },

  image(file) {
    const url = URL.createObjectURL(file.type || !/\.svg$/i.test(file.name) ? file : new Blob([file], { type: 'image/svg+xml' }));
    const img = h('img', { src: url, alt: file.name });
    const dims = h('p', { class: 'muted small' });
    img.onload = () => { dims.textContent = `${img.naturalWidth} × ${img.naturalHeight} px`; };
    img.onerror = () => { dims.textContent = 'Your browser can\'t display this image format.'; };
    return { node: h('div', { class: 'stack' }, dims, h('div', { class: 'd2-imgview' }, img)), cleanup: () => URL.revokeObjectURL(url) };
  },
  async tiff(file) {
    const { decodeTiff } = await import('../image/_image2-formats.js');
    const pages = await decodeTiff(await file.arrayBuffer());
    return { node: h('div', { class: 'stack' }, h('p', { class: 'muted small' }, `${pages.length} page${pages.length === 1 ? '' : 's'} · ${pages[0].w} × ${pages[0].h} px`), h('div', { class: 'd2-pages' }, pages.map((p) => p.canvas))) };
  },
  async psd(file) {
    const { decodePsd } = await import('../image/_image2-formats.js');
    const d = await decodePsd(await file.arrayBuffer());
    return { node: h('div', { class: 'stack' }, h('p', { class: 'muted small' }, `${d.w} × ${d.h} px · ${d.layers ? d.layers.length : 0} layers`), h('div', { class: 'd2-imgview' }, d.composite)) };
  },
  async heic(file) {
    const { heicToBlob } = await import('../image/_image-lib.js');
    const blob = await heicToBlob(file, 'image/png');
    return VIEW.image(new File([blob], file.name.replace(/\.[^.]+$/, '.png'), { type: 'image/png' }));
  },

  audio(file) { return media(file, 'audio'); },
  video(file) { return media(file, 'video'); },

  async zip(file) {
    const { readZip } = await import('../archive/_archive-unzip.js');
    const { entries, comment } = await readZip(file);
    const files = entries.filter((e) => !e.dir && e.path);
    return { node: listing(files.map((e) => [e.path, e.usize, e.date ? e.date.toLocaleString() : '', e.encrypted ? 'encrypted' : '']), ['Path', 'Size', 'Modified', ''], comment) };
  },
  async archive(file, ctx) {
    const { openArchive, closeArchive } = await import('./_docs2-archive.js');
    const o = await openArchive(file, { onProgress: (p) => ctx.status.progress(p, 'Decompressing...') });
    ctx.status.clear();
    await closeArchive(o);
    return { node: h('div', { class: 'stack' }, h('p', { class: 'muted small' }, o.kind), o.note ? h('p', { class: 'note warn' }, o.note) : null, listing(o.entries.map((e) => [e.path, e.size, e.lastModified ? new Date(e.lastModified).toLocaleString() : '', '']), ['Path', 'Size', 'Modified', ''])) };
  },

  async font(file) {
    const { toSfnt, fontInfo } = await import('./_docs2-font.js');
    const d = await toSfnt(new Uint8Array(await file.arrayBuffer()));
    const m = await fontInfo(d.sfnt);
    const fam = `ofa-view-${Math.random().toString(36).slice(2)}`;
    let face = null;
    try { face = new FontFace(fam, d.sfnt); await face.load(); document.fonts.add(face); } catch { face = null; }
    const ff = face ? `'${fam}', sans-serif` : 'sans-serif';
    return {
      node: h('div', { class: 'd2-grid' },
        h('div', { class: 'd2-panel' },
          h('div', { class: 'd2-tester', contenteditable: 'true', spellcheck: 'false', style: { fontFamily: ff } }, 'The quick brown fox jumps over the lazy dog'),
          h('div', { class: 'd2-waterfall', style: { fontFamily: ff } }, [14, 20, 32, 48].map((s) => h('div', { style: { fontSize: `${s}px` } }, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789'))),
          face ? null : h('p', { class: 'note' }, 'The browser refused to load this font for preview.')),
        h('div', { class: 'd2-panel' }, metaList(m.info))),
      cleanup: () => { if (face) document.fonts.delete(face); },
    };
  },

  async sqlite(file) {
    const [m, w] = await Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm-browser.wasm?url')]);
    const SQL = await (m.default || m)({ locateFile: () => w.default });
    const db = new SQL.Database(new Uint8Array(await file.arrayBuffer()));
    const q = (n) => `"${String(n).replace(/"/g, '""')}"`;
    const objs = db.exec("SELECT name, type FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY type, name")[0];
    const names = objs ? objs.values.map((r) => r[0]) : [];
    const body = h('div', {});
    const show = (i) => {
      const n = names[i];
      try {
        const cnt = db.exec(`SELECT COUNT(*) FROM ${q(n)}`)[0].values[0][0];
        const r = db.exec(`SELECT * FROM ${q(n)} LIMIT 200`)[0];
        const cell = (v) => (v instanceof Uint8Array ? `[BLOB ${formatBytes(v.length)}]` : v);
        body.replaceChildren(h('p', { class: 'muted small' }, `${Number(cnt).toLocaleString()} rows${cnt > 200 ? ' (first 200 shown; use the SQLite Viewer tool to browse, search and query)' : ''}`),
          r ? simpleTable(r.columns, r.values.map((row) => row.map(cell))) : h('p', { class: 'muted' }, 'No rows.'));
      } catch (e) { body.replaceChildren(h('p', { class: 'dz-error' }, errorMessage(e))); }
    };
    if (names.length) show(0); else body.append(h('p', { class: 'muted' }, 'This database has no tables.'));
    return { node: h('div', { class: 'stack' }, names.length > 1 ? tabs(names, show) : null, body), cleanup: () => db.close() };
  },

  async markdown(file) {
    const text = await readText(file);
    const [{ marked }, { default: DOMPurify }] = await Promise.all([import('marked'), import('dompurify')]);
    const html = DOMPurify.sanitize(marked.parse(text.text));
    const body = h('div', {}, paper(html));
    return { node: h('div', { class: 'stack' }, text.note, tabs(['Rendered', 'Source'], (i) => body.replaceChildren(i ? codeView(text.text, { wrap: true }) : paper(html))), body) };
  },
  async json(file) {
    const text = await readText(file);
    let pretty; let err = '';
    const ext = extOf(file.name);
    try {
      if (ext === 'jsonl' || ext === 'ndjson') pretty = text.text.split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.stringify(JSON.parse(l), null, 2)).join('\n\n');
      else pretty = JSON.stringify(JSON.parse(text.text.replace(/^﻿/, '')), null, 2);
    } catch (e) { err = e.message; }
    return { node: h('div', { class: 'stack' }, text.note, err ? h('p', { class: 'note warn' }, `Not valid JSON: ${err}. Showing the raw text.`) : null, codeView(err ? text.text : pretty)) };
  },
  async html(file) {
    const text = await readText(file);
    const { default: DOMPurify } = await import('dompurify');
    const clean = DOMPurify.sanitize(text.text, { WHOLE_DOCUMENT: true, FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'base', 'meta'] });
    // Scripts never run: the frame is fully sandboxed and the markup is sanitized.
    const frame = () => h('iframe', { sandbox: '', srcdoc: `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">${clean}`, title: 'HTML preview', style: { width: '100%', height: '640px', border: '1px solid var(--border)', borderRadius: '10px', background: '#fff' } });
    const body = h('div', {}, frame());
    return { node: h('div', { class: 'stack' }, text.note, tabs(['Rendered (scripts off)', 'Source'], (i) => body.replaceChildren(i ? codeView(text.text) : frame())), body) };
  },
  async text(file) {
    const text = await readText(file);
    return { node: h('div', { class: 'stack' }, text.note, codeView(text.text)) };
  },
  hex(file) { return { node: hexView(file) }; },
};

async function readText(file) {
  const big = file.size > MAX_TEXT;
  const bytes = new Uint8Array(await (big ? file.slice(0, MAX_TEXT) : file).arrayBuffer());
  return { text: decodeAny(bytes), note: big ? h('p', { class: 'note' }, `This file is ${formatBytes(file.size)}; the first ${formatBytes(MAX_TEXT)} are shown.`) : null };
}

function hexView(file) {
  const PAGE = 64 * 1024;
  const pre = h('pre', { class: 'd2-hex' });
  const nav = h('div', { class: 'd2-actions' });
  let off = 0;
  const show = async () => {
    const bytes = new Uint8Array(await file.slice(off, off + PAGE).arrayBuffer());
    pre.textContent = hexDump(bytes, off);
    nav.replaceChildren(
      button('Previous', () => { off = Math.max(0, off - PAGE); show(); }, { variant: 'ghost', iconName: 'ChevronLeft', disabled: off === 0 }),
      h('span', { class: 'muted small' }, `Bytes ${off.toLocaleString()}-${Math.min(file.size, off + PAGE).toLocaleString()} of ${file.size.toLocaleString()}`),
      button('Next', () => { off += PAGE; show(); }, { variant: 'ghost', iconName: 'ChevronRight', disabled: off + PAGE >= file.size }));
  };
  show();
  return h('div', { class: 'stack' }, h('p', { class: 'muted small' }, 'No built-in preview for this type; showing its raw bytes.'), nav, pre);
}

function media(file, kind) {
  const url = URL.createObjectURL(file);
  const el = h(kind, { src: url, controls: true, class: 'd2-media', preload: 'metadata', style: kind === 'audio' ? { background: 'transparent', height: '54px' } : null });
  const info = h('p', { class: 'muted small' });
  el.addEventListener('loadedmetadata', () => {
    const d = el.duration;
    const t = Number.isFinite(d) ? `${Math.floor(d / 60)}:${String(Math.floor(d % 60)).padStart(2, '0')}` : '';
    info.textContent = [t && `Duration ${t}`, kind === 'video' && el.videoWidth ? `${el.videoWidth} × ${el.videoHeight}` : ''].filter(Boolean).join(' · ');
  });
  el.addEventListener('error', () => { info.replaceChildren(h('span', { class: 'note warn' }, `Your browser can't play this ${kind} format. Convert it to ${kind === 'video' ? 'MP4 (H.264) or WebM' : 'MP3, M4A or WAV'} with the converter tools.`)); });
  return { node: h('div', { class: 'stack' }, info, el), cleanup: () => { el.pause(); el.removeAttribute('src'); el.load(); URL.revokeObjectURL(url); } };
}

function listing(rows, cols, comment) {
  const total = rows.reduce((s, r) => s + (r[1] || 0), 0);
  const shown = rows.slice(0, 2000);
  return h('div', { class: 'stack' },
    h('p', { class: 'muted small' }, `${rows.length.toLocaleString()} file${rows.length === 1 ? '' : 's'} · ${formatBytes(total)} unpacked${rows.length > shown.length ? ' · first 2,000 shown' : ''}. Use the Extract tools to get files out.`),
    comment && comment.trim() ? h('p', { class: 'note' }, comment.slice(0, 500)) : null,
    simpleTable(cols, shown.map((r) => [r[0], formatBytes(r[1] || 0), r[2], r[3]])));
}

export async function mount(root) {
  const status = createStatus();
  const wrap = h('div', { class: 'dx-wrap' });
  root.append(wrap);
  const drop = dropzone({ label: 'Open any file', hint: 'PDF, Word, Excel, PowerPoint, OpenDocument, RTF, EPUB, images (incl. TIFF, PSD, HEIC), audio, video, code and text, Markdown, JSON, HTML, ZIP/RAR/7Z, fonts, SQLite... Anything else opens as hex. Nothing is uploaded.', onFiles: ([f]) => show(f) });
  wrap.append(drop, status.el);
  let cleanup = null;
  let token = 0;

  const dispose = () => { if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; } };

  async function show(file) {
    dispose();
    const my = ++token;
    status.busy(`Opening ${file.name}...`);
    let kind = 'hex';
    let type = null;
    try {
      const head = new Uint8Array(await file.slice(0, 8192).arrayBuffer());
      type = (await sniffBlob(file)).type;
      kind = classify(file, type, head);
    } catch (e) { console.warn(e); }
    const body = h('div', {});
    const typeName = type ? type.name : KIND_LABEL[kind];
    wrap.replaceChildren(
      h('div', { class: 'dx-bar' },
        h('div', { class: 'dx-file' }, icon('File', 20), h('span', { class: 'dx-fname', title: file.name }, file.name), h('span', { class: 'dx-fmeta' }, `${typeName} · ${formatBytes(file.size)}`)),
        h('div', { class: 'dx-bar-right' },
          kind !== 'hex' ? button('Raw bytes', () => { dispose(); body.replaceChildren(hexView(file)); }, { variant: 'ghost', iconName: 'Binary' }) : null,
          button('Download', () => download(file, file.name), { variant: 'ghost', iconName: 'Download' }),
          button('Open another', () => { dispose(); token++; status.clear(); wrap.replaceChildren(drop, status.el); }, { variant: 'ghost', iconName: 'RefreshCw' }))),
      status.el, body);
    body.dataset.view = kind;
    try {
      const res = await VIEW[kind](file, { status });
      if (my !== token) { if (res.cleanup) res.cleanup(); return; }
      cleanup = res.cleanup || null;
      status.clear();
      body.replaceChildren(res.node);
    } catch (e) {
      if (my !== token) return;
      console.warn(e);
      status.error(`${KIND_LABEL[kind]} preview failed: ${errorMessage(e)}`);
      body.replaceChildren(hexView(file));
    }
  }

  return () => { token++; dispose(); };
}

