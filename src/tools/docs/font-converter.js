import './_docs2.css';
import { h, field, checkbox, select, slider, simpleTool, uniqueNamer, button } from '../../ui.js';
import { toSfnt, sfntToWoff, sfntToWoff2, fontInfo } from './_docs2-font.js';

const ACCEPT = '.ttf,.otf,.woff,.woff2,.ttc,.otc,font/ttf,font/otf,font/woff,font/woff2,font/collection,application/font-woff,application/x-font-ttf';
const MIME = { ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };
const SAMPLE = 'The quick brown fox jumps over the lazy dog. 0123456789 ÀÉÎÕÜ ß & @ € ?!';

export async function mount(root) {
  const cache = new WeakMap(); // File → { sfnt, kind, source, ttcFonts, meta }
  const faces = [];
  const load = async (f) => {
    if (cache.has(f)) return cache.get(f);
    const bytes = new Uint8Array(await f.arrayBuffer());
    const res = await toSfnt(bytes);
    res.meta = await fontInfo(res.sfnt);
    cache.set(f, res);
    return res;
  };

  const preview = h('section', { class: 'd2-wrap' });
  let fontIdx = 0;
  let cleanupPreview = () => {};

  async function renderPreview(state) {
    cleanupPreview();
    const files = state.files;
    if (!files.length) { preview.replaceChildren(); return; }
    fontIdx = Math.min(fontIdx, files.length - 1);
    const f = files[fontIdx];
    if (!cache.has(f)) { preview.replaceChildren(); return; }
    let d;
    try { d = await load(f); } catch (e) { preview.replaceChildren(h('p', { class: 'dz-error' }, e.message)); return; }
    const fam = `ofa-preview-${Math.random().toString(36).slice(2)}`;
    let face = null;
    try {
      face = new FontFace(fam, d.sfnt);
      await face.load();
      document.fonts.add(face);
      faces.push(face);
    } catch (e) { console.warn('FontFace failed', e); face = null; }
    const ff = face ? `'${fam}', 'Adobe NotDef', sans-serif` : 'sans-serif';
    const tester = h('div', { class: 'd2-tester', contenteditable: 'true', spellcheck: 'false', style: { fontFamily: ff, fontSize: '48px' } }, SAMPLE);
    const waterfall = h('div', { class: 'd2-waterfall', style: { fontFamily: ff } }, [12, 16, 24, 36, 56].map((s) => h('div', { style: { fontSize: `${s}px` } }, h('span', { class: 'muted small' }, `${s}px`), ' ', 'Sphinx of black quartz, judge my vow.')));
    const grid = h('div', { class: 'd2-glyphs' });
    const pager = h('div', { class: 'd2-pager' });
    const font = d.meta.font;
    const PER = 160;
    let page = 0;
    const drawPage = () => {
      grid.replaceChildren();
      if (!font) { grid.append(h('p', { class: 'muted small' }, 'Glyph outlines could not be read for this font.')); return; }
      const n = font.numGlyphs;
      const from = page * PER;
      const to = Math.min(n, from + PER);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      for (let i = from; i < to; i++) {
        let g;
        try { g = font.glyphs.get(i); } catch { continue; }
        const c = document.createElement('canvas');
        c.width = 64 * dpr; c.height = 64 * dpr;
        c.style.width = '64px'; c.style.height = '64px';
        const ctx = c.getContext('2d');
        ctx.scale(dpr, dpr);
        ctx.fillStyle = getComputedStyle(document.body).color || '#111';
        try {
          const size = 40;
          const scale = size / font.unitsPerEm;
          const adv = (g.advanceWidth || font.unitsPerEm * 0.6) * scale;
          const p = g.getPath(Math.max(2, (64 - adv) / 2), 46, size);
          p.fill = ctx.fillStyle;
          p.draw(ctx);
        } catch { /* skip broken glyph */ }
        const cp = g.unicode != null ? `U+${g.unicode.toString(16).toUpperCase().padStart(4, '0')}` : (g.name || `#${i}`);
        grid.append(h('div', { class: 'd2-glyph', title: `${g.name || ''} ${cp}`.trim() }, c, h('span', {}, cp)));
      }
      const pages = Math.ceil(n / PER);
      pager.replaceChildren(
        button('Previous', () => { page = Math.max(0, page - 1); drawPage(); }, { variant: 'ghost', iconName: 'ChevronLeft', disabled: page === 0 }),
        h('span', { class: 'muted small' }, `Glyphs ${from + 1}-${to} of ${n}`),
        button('Next', () => { page = Math.min(pages - 1, page + 1); drawPage(); }, { variant: 'ghost', iconName: 'ChevronRight', disabled: page >= pages - 1 }));
    };
    drawPage();
    const picker = files.length > 1 ? field('Preview font', select(files.map((x, i) => [i, x.name]), fontIdx, (v) => { fontIdx = +v; renderPreview(state); })) : null;
    preview.replaceChildren(
      h('div', { class: 'd2-grid' },
        h('div', { class: 'd2-panel' },
          picker,
          h('h3', {}, 'Type tester'),
          field('Size', slider(48, { min: 8, max: 160, step: 1, format: (v) => `${v}px`, onChange: (v) => { tester.style.fontSize = `${v}px`; } })),
          tester,
          waterfall,
          face ? null : h('p', { class: 'note' }, 'Your browser refused to load this font for preview (it may be damaged or use unsupported tables). Conversion may still work.')),
        h('div', { class: 'd2-panel' },
          h('h3', {}, 'Font details'),
          h('dl', { class: 'd2-meta' }, d.meta.info.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
          d.ttcFonts ? h('p', { class: 'note' }, `This collection contains ${d.ttcFonts} fonts; the first one is used.`) : null)),
      h('div', { class: 'd2-panel' }, h('h3', {}, 'Glyphs'), grid, pager));
    cleanupPreview = () => { if (face) { document.fonts.delete(face); } };
  }

  simpleTool(root, {
    accept: ACCEPT,
    multiple: true,
    dropLabel: 'Drop font files',
    dropHint: 'TTF, OTF, WOFF, WOFF2 and TTC collections → TTF/OTF, WOFF or WOFF2, plus @font-face CSS. Preview glyphs and test text.',
    defaults: { sfnt: true, woff: true, woff2: true, css: true },
    describe: (f) => { const d = cache.get(f); return d ? `${d.source.toUpperCase()} · ${d.meta.family} ${d.meta.style}` : ''; },
    onFiles: async (state) => {
      const bad = [];
      for (const f of state.files) { try { await load(f); } catch (e) { bad.push(`${f.name}: ${e.message}`); } }
      // Keep unreadable files out of the list, but leave the error visible when nothing is usable.
      if (state.files.some((f) => cache.has(f))) state.files = state.files.filter((f) => cache.has(f));
      fontIdx = 0;
      renderPreview(state);
      if (bad.length) throw new Error(bad.join(' '));
    },
    options: (state) => {
      const o = state.opts;
      const kinds = [...new Set(state.files.map((f) => cache.get(f)).filter(Boolean).map((d) => d.kind.toUpperCase()))].join('/') || 'TTF/OTF';
      return h('div', { class: 'stack' },
        h('h3', {}, 'Convert to'),
        checkbox(`${kinds} (desktop font)`, o.sfnt, (v) => { o.sfnt = v; }),
        checkbox('WOFF (web font, all browsers)', o.woff, (v) => { o.woff = v; }),
        checkbox('WOFF2 (web font, smallest)', o.woff2, (v) => { o.woff2 = v; }),
        checkbox('Include @font-face CSS', o.css, (v) => { o.css = v; }),
        h('p', { class: 'note' }, 'Outlines are kept exactly as they are: TrueType fonts stay TrueType (.ttf) and PostScript/CFF fonts stay OpenType (.otf). Converting CFF outlines into TrueType curves is not done. Check the font\'s license before using it on the web.'));
    },
    actionLabel: 'Convert fonts',
    run: async (state, status) => {
      const o = state.opts;
      if (!o.sfnt && !o.woff && !o.woff2) throw new Error('Pick at least one output format.');
      const uniq = uniqueNamer();
      const items = [];
      const css = [];
      let i = 0;
      for (const f of state.files) {
        const d = await load(f).catch((e) => { throw new Error(`${f.name}: ${e.message}`); });
        const base = f.name.replace(/\.[^.]+$/, '');
        const srcs = [];
        const push = (ext, bytes, note) => { const name = uniq(`${base}.${ext}`); items.push({ name, blob: new Blob([bytes], { type: MIME[ext] }), note }); return name; };
        status.progress(i / state.files.length, `Converting ${f.name}...`);
        if (o.woff2) {
          const w2 = d.source === 'woff2' ? new Uint8Array(await f.arrayBuffer()) : await sfntToWoff2(d.sfnt);
          srcs.push(`url('${push('woff2', w2, 'WOFF2')}') format('woff2')`);
        }
        if (o.woff) {
          const w1 = d.source === 'woff' ? new Uint8Array(await f.arrayBuffer()) : await sfntToWoff(d.sfnt);
          srcs.push(`url('${push('woff', w1, 'WOFF')}') format('woff')`);
        }
        if (o.sfnt) {
          const ext = d.kind;
          srcs.push(`url('${push(ext, d.sfnt, ext === 'otf' ? 'OpenType (CFF)' : 'TrueType')}') format('${ext === 'otf' ? 'opentype' : 'truetype'}')`);
        }
        const m = d.meta;
        css.push(`@font-face {\n  font-family: '${m.family.replace(/'/g, "\\'")}';\n  src: ${srcs.join(',\n       ')};\n  font-weight: ${m.tables.includes('fvar') ? '100 900' : m.weight};\n  font-style: ${m.italic ? 'italic' : 'normal'};\n  font-display: swap;\n}`);
        i++;
      }
      if (o.css) items.push({ name: 'fonts.css', blob: new Blob([`${css.join('\n\n')}\n`], { type: 'text/css' }), note: '@font-face rules' });
      return { items, zipName: 'fonts.zip' };
    },
  });
  root.append(preview);
  return () => { cleanupPreview(); for (const f of faces) document.fonts.delete(f); };
}
