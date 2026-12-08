// Font Viewer & Inspector: preview (type tester, waterfall, variable axes, OpenType features), every glyph, Unicode
// coverage by script, metadata incl. embedding permissions, and subsetting (HarfBuzz) to TTF/OTF, WOFF2 or WOFF.
import { h, field, select, input, checkbox, slider, button, dropzone, results, createStatus, errorMessage, formatBytes } from '../../ui.js';
import { baseOf, safeName, tabs, metaList, statGrid, put, esc } from './_files-common.js';
import { toSfnt, fontInfo, sfntToWoff, sfntToWoff2, readSfntTables, readNames } from './_docs2-font.js';
import { coverage, featureName, DEFAULT_ON, fsTypeFlags, parseChars, PRESETS, subsetFont, rawFacts } from './_files-font.js';

const SAMPLE = 'The quick brown fox jumps over the lazy dog 0123456789';
const PER_PAGE = 240;
let seq = 0;

export async function mount(root) {
  const status = createStatus();
  const main = h('div', { class: 'fx-wrap' }); const out = h('div', {});
  let st = null; // current font state
  const ui = { tab: 'preview', text: SAMPLE, size: 48, axes: {}, feats: {}, page: 0, q: '', sel: null, preset: 'latin1', chars: PRESETS[1][2], keepFeat: true, freeze: false, fmts: { woff2: true, woff: false, sfnt: false, css: true }, rights: false };

  const open = async (file, ttcIndex = 0) => {
    status.busy('Reading font...');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { sfnt, kind, source, ttcFonts } = await toSfnt(bytes, { ttcIndex });
      const meta = await fontInfo(sfnt);
      const family = `ofa-font-${++seq}`;
      const face = new FontFace(family, sfnt.slice().buffer);
      await face.load(); document.fonts.add(face);
      if (st && st.face) document.fonts.delete(st.face);
      const f = meta.font;
      // counts come from the tables themselves so they are right even when opentype.js cannot parse the font
      const raw = rawFacts(sfnt, readSfntTables);
      const names = readNames(sfnt) || {};
      const cps = [...raw.cps];
      const feats = raw.feats;
      const fvar = raw.axes.length ? { axes: raw.axes.map((a) => ({ tag: a.tag, minValue: a.min, defaultValue: a.def, maxValue: a.max, name: names[a.nameId] || a.tag })), instances: raw.instances.map((i) => ({ name: names[i.nameId] || '', coordinates: i.coords })) } : null;
      ui.axes = {}; if (fvar) for (const a of fvar.axes) ui.axes[a.tag] = a.defaultValue;
      ui.feats = {}; ui.page = 0; ui.sel = null; ui.q = '';
      st = { file, sfnt, kind, source, ttcFonts, ttcIndex, meta, font: f, family, face, cps: new Set(cps), feats, fvar, numGlyphs: raw.numGlyphs, fsType: raw.fsType };
      status.clear(); render();
    } catch (e) { status.error(errorMessage(e)); }
  };
  const dz = dropzone({ accept: '.ttf,.otf,.woff,.woff2,.ttc,.otc,font/ttf,font/otf,font/woff,font/woff2,font/collection', multiple: false, label: 'Drop a font file', hint: 'TTF, OTF, WOFF, WOFF2 or a TTC collection. The font is only loaded into this page; it is not installed.', onFiles: ([f]) => open(f) });

  const style = () => ({ fontFamily: `'${st.family}', var(--font-fallback, sans-serif)`,
    fontVariationSettings: Object.keys(ui.axes).length ? Object.entries(ui.axes).map(([t, v]) => `'${t}' ${v}`).join(', ') : 'normal',
    fontFeatureSettings: Object.keys(ui.feats).length ? Object.entries(ui.feats).map(([t, on]) => `'${t}' ${on ? 1 : 0}`).join(', ') : 'normal' });

  function previewTab() {
    const text = h('div', { class: 'fx-preview-text', contenteditable: 'plaintext-only', spellcheck: 'false', 'aria-label': 'Preview text (editable)', style: { ...style(), fontSize: `${ui.size}px`, lineHeight: 1.25 } }, ui.text);
    const fall = h('div', { class: 'fx-waterfall' });
    const paintFall = () => put(fall, [12, 14, 16, 20, 24, 32, 40, 56, 72, 96].map((s) => h('div', { style: { ...style(), fontSize: `${s}px` } }, h('small', { style: { fontFamily: 'var(--mono)' } }, `${s}px`), ui.text)));
    const apply = () => { Object.assign(text.style, style()); paintFall(); };
    text.addEventListener('input', () => { ui.text = text.textContent; paintFall(); });
    paintFall();
    const axes = st.fvar ? h('div', { class: 'fx-panel' }, h('h3', {}, 'Variable axes'),
      st.fvar.instances && st.fvar.instances.length ? field('Named style', select([['', 'Custom'], ...st.fvar.instances.map((ins, i) => [String(i), nameOf(ins.name) || `Instance ${i + 1}`])], '', (v) => { if (v === '') return; Object.assign(ui.axes, st.fvar.instances[+v].coordinates); render(); })) : null,
      st.fvar.axes.map((a) => field(`${nameOf(a.name) || a.tag} (${a.tag})`, slider(ui.axes[a.tag], { min: a.minValue, max: a.maxValue, step: a.maxValue - a.minValue > 20 ? 1 : 0.1, onChange: (v) => { ui.axes[a.tag] = +v; apply(); }, format: (v) => String(Math.round(v * 10) / 10) })))) : null;
    const feats = st.feats.length ? h('div', { class: 'fx-panel' }, h('h3', {}, `OpenType features (${st.feats.length})`),
      h('div', { class: 'fx-feats' }, st.feats.map((t) => checkbox(`${featureName(t)} (${t})`, t in ui.feats ? ui.feats[t] : DEFAULT_ON.has(t), (v) => { if (v === DEFAULT_ON.has(t)) delete ui.feats[t]; else ui.feats[t] = v; apply(); })))) : null;
    return h('div', { class: 'stack' },
      h('div', { class: 'fx-row' }, h('div', { class: 'fx-grow', style: { minWidth: '200px' } }, field('Size', slider(ui.size, { min: 8, max: 200, step: 1, onChange: (v) => { ui.size = +v; text.style.fontSize = `${v}px`; }, format: (v) => `${v}px` }))),
        button('Reset text', () => { ui.text = SAMPLE; render(); }, { variant: 'ghost', iconName: 'RotateCcw' })),
      text, axes, feats, h('h3', {}, 'Waterfall'), fall);
  }

  function glyphsTab() {
    const f = st.font;
    if (!f) return h('div', { class: 'note warn' }, 'The glyph list is not available for this font (its outlines could not be read), but the preview works.');
    let ids = [];
    const q = ui.q.trim();
    if (q) {
      const set = parseChars(q);
      const byName = /^[a-z][\w.-]*$/i.test(q) && q.length > 1;
      for (let i = 0; i < f.numGlyphs; i++) { const g = f.glyphs.get(i); if ((g.unicodes || []).some((u) => set.has(u)) || (byName && g.name && g.name.toLowerCase().includes(q.toLowerCase()))) ids.push(i); }
    } else ids = Array.from({ length: f.numGlyphs }, (_, i) => i);
    const pages = Math.max(1, Math.ceil(ids.length / PER_PAGE)); ui.page = Math.min(ui.page, pages - 1);
    const slice = ids.slice(ui.page * PER_PAGE, (ui.page + 1) * PER_PAGE);
    const upm = f.unitsPerEm; const asc = f.ascender; const desc = f.descender;
    const detail = h('div', {});
    const showDetail = (i) => {
      const g = f.glyphs.get(i); ui.sel = i;
      const box = asc - desc; const w = Math.max(g.advanceWidth || upm / 2, upm * 0.3);
      const path = g.getPath(0, asc, box).toPathData(2);
      put(detail, h('div', { class: 'fx-panel fx-row', style: { alignItems: 'flex-start' } },
        svg(`<svg viewBox="${-box * 0.05} 0 ${(w / upm) * box * 1.1} ${box}" width="180" height="180" aria-hidden="true"><line x1="-1000" x2="9999" y1="${asc}" y2="${asc}" stroke="currentColor" stroke-opacity=".15"/><line x1="-1000" x2="9999" y1="${box - (0 - desc)}" y2="${box - (0 - desc)}" stroke="currentColor" stroke-opacity=".3"/><path d="${path}" fill="currentColor"/></svg>`),
        metaList([['Glyph', `#${i}`], ['Name', g.name || ''], ['Unicode', (g.unicodes || []).map((u) => `U+${u.toString(16).toUpperCase().padStart(4, '0')} ${esc(String.fromCodePoint(u))}`).join(', ') || 'none (reached through features)'], ['Advance width', `${g.advanceWidth} units`], ['Contours / points', g.points ? `${g.points.filter((pt) => pt.lastPointOfContour).length} / ${g.points.length}` : '']])));
    };
    const cells = slice.map((i) => {
      const g = f.glyphs.get(i); const box = asc - desc; const w = Math.max(g.advanceWidth || upm / 2, 1);
      let d = '';
      try { d = g.getPath(0, asc, box).toPathData(1); } catch { d = ''; }
      return h('button', { type: 'button', class: `fx-glyph${ui.sel === i ? ' sel' : ''}`, title: g.name || `glyph ${i}`, onclick: () => showDetail(i) },
        svg(`<svg viewBox="0 0 ${(w / upm) * box} ${box}" height="36" style="max-width:100%" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`),
        h('small', {}, g.unicode != null ? `U+${g.unicode.toString(16).toUpperCase().padStart(4, '0')}` : g.name || `#${i}`));
    });
    const search = input({ type: 'search', placeholder: 'Find a character, U+00E9 or a glyph name', value: ui.q });
    search.addEventListener('change', () => { ui.q = search.value; ui.page = 0; render(); });
    return h('div', { class: 'stack' },
      h('div', { class: 'fx-row' }, h('div', { class: 'fx-grow', style: { minWidth: '200px' } }, search),
        pages > 1 ? h('div', { class: 'fx-row' }, button('', () => { ui.page = Math.max(0, ui.page - 1); render(); }, { variant: 'ghost', iconName: 'ChevronLeft', 'aria-label': 'Previous glyphs' }), h('span', { class: 'small muted' }, `${ui.page + 1} / ${pages}`), button('', () => { ui.page = Math.min(pages - 1, ui.page + 1); render(); }, { variant: 'ghost', iconName: 'ChevronRight', 'aria-label': 'Next glyphs' })) : null),
      h('p', { class: 'small muted' }, `${ids.length.toLocaleString()} glyph${ids.length === 1 ? '' : 's'}${q ? ' found' : ''}. Click one for details.`),
      h('div', { class: 'fx-glyphs' }, cells), detail);
  }

  function coverageTab() {
    const rows = coverage(st.cps);
    return h('div', { class: 'stack' },
      h('p', { class: 'small muted' }, `${st.cps.size.toLocaleString()} characters are mapped in this font.`),
      rows.length ? h('div', { class: 'fx-bars' }, rows.map((r) => h('div', { class: 'fx-bar' }, h('span', { class: 'fx-bname', title: r.label }, r.label), h('div', { class: 'fx-btrack' }, h('div', { class: 'fx-bfill', style: { width: `${Math.max(2, (r.have / r.total) * 100)}%` } })), h('span', { class: 'fx-bval' }, `${r.have.toLocaleString()} / ${r.total.toLocaleString()}`)))) : h('p', { class: 'note' }, 'No character map was found.'));
  }

  function detailsTab() {
    const fl = fsTypeFlags(st.fsType);
    return h('div', { class: 'stack' }, metaList([...st.meta.info.filter(([k]) => k !== 'Embedding'), ['Embedding permission', fl.text], ['File', `${st.source.toUpperCase()}${st.ttcFonts ? ` (font ${st.ttcIndex + 1} of ${st.ttcFonts} in the collection)` : ''} · ${formatBytes(st.file.size)}`], ['Uncompressed size', formatBytes(st.sfnt.byteLength)]]),
      st.fvar && st.fvar.instances && st.fvar.instances.length ? h('div', {}, h('h3', {}, 'Named instances'), h('p', { class: 'small' }, st.fvar.instances.map((i) => nameOf(i.name)).filter(Boolean).join(' · '))) : null);
  }

  function subsetTab() {
    const fl = fsTypeFlags(st.fsType);
    const chars = parseChars(ui.chars); const inFont = [...chars].filter((c) => st.cps.has(c)).length;
    const count = h('p', { class: 'small muted' }, `${chars.size.toLocaleString()} characters chosen, ${inFont.toLocaleString()} of them are in this font.`);
    const ta = h('textarea', { class: 'input mono', rows: 3, spellcheck: 'false', 'aria-label': 'Characters to keep' }, ui.chars);
    ta.addEventListener('input', () => { ui.chars = ta.value; const c = parseChars(ui.chars); count.textContent = `${c.size.toLocaleString()} characters chosen, ${[...c].filter((x) => st.cps.has(x)).length.toLocaleString()} of them are in this font.`; });
    const blocked = !fl.canSubset || fl.restricted;
    const run = async () => {
      try {
        if (blocked && !ui.rights) throw new Error('This font\'s licence flags do not allow subsetting or embedding. Tick the box to confirm you have the rights.');
        const set = parseChars(ui.chars); if (!set.size) throw new Error('Choose some characters to keep.');
        status.busy('Subsetting with HarfBuzz...');
        const sub = await subsetFont(st.sfnt, set, { keepAllFeatures: ui.keepFeat, pin: ui.freeze && st.fvar ? { ...ui.axes } : null });
        const base = `${safeName(baseOf(st.file.name), 'font')}-subset`; const ext = st.kind === 'otf' ? 'otf' : 'ttf';
        const items = [];
        if (ui.fmts.woff2) { status.busy('Compressing to WOFF2...'); items.push({ name: `${base}.woff2`, blob: new Blob([await sfntToWoff2(sub)], { type: 'font/woff2' }) }); }
        if (ui.fmts.woff) items.push({ name: `${base}.woff`, blob: new Blob([await sfntToWoff(sub)], { type: 'font/woff' }) });
        if (ui.fmts.sfnt || !items.length) items.push({ name: `${base}.${ext}`, blob: new Blob([sub], { type: `font/${ext}` }) });
        if (ui.fmts.css) items.push({ name: `${base}.css`, blob: new Blob([fontCss(st, base, items, set, ui.freeze && st.fvar ? ui.axes : null)], { type: 'text/css' }) });
        const pct = Math.round((1 - sub.byteLength / st.sfnt.byteLength) * 100);
        items[0].note = `${pct > 0 ? `${pct}% smaller than the full font` : 'same size'} · ${set.size} characters`;
        status.clear(); put(out, results(items, { title: 'Subset ready', zipName: `${base}.zip` }));
        out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } catch (e) { status.error(errorMessage(e)); }
    };
    return h('div', { class: 'stack' },
      h('p', { class: 'small muted' }, 'Keep only the characters you need, for a much smaller web font. Hinting, kerning and other features of the kept characters are preserved.'),
      blocked ? h('div', { class: 'note warn' }, `Licence flags: ${fl.text}.`, h('div', { style: { marginTop: '6px' } }, checkbox('I have the rights to subset and embed this font', ui.rights, (v) => { ui.rights = v; }))) : null,
      field('Start from', select([...PRESETS.map((p) => [p[0], p[1]]), ['preview', 'The preview text'], ['all', 'Every character in the font']], ui.preset, (v) => { ui.preset = v; ui.chars = v === 'preview' ? ui.text : v === 'all' ? rangesOf(st.cps) : PRESETS.find((p) => p[0] === v)[2]; render(); })),
      field('Characters to keep (type them, or ranges like U+0041-005A)', ta), count,
      checkbox('Keep all OpenType features (ligatures, small caps, alternates...)', ui.keepFeat, (v) => { ui.keepFeat = v; }),
      st.fvar ? checkbox(`Freeze the variable axes at the preview settings (${Object.entries(ui.axes).map(([t, v]) => `${t} ${Math.round(v * 10) / 10}`).join(', ')}) for a smaller static font`, ui.freeze, (v) => { ui.freeze = v; }) : null,
      h('div', { class: 'fx-row' }, h('span', {}, 'Save as:'), checkbox('WOFF2', ui.fmts.woff2, (v) => { ui.fmts.woff2 = v; }), checkbox('WOFF', ui.fmts.woff, (v) => { ui.fmts.woff = v; }), checkbox(st.kind === 'otf' ? 'OTF' : 'TTF', ui.fmts.sfnt, (v) => { ui.fmts.sfnt = v; }), checkbox('CSS @font-face', ui.fmts.css, (v) => { ui.fmts.css = v; })),
      h('div', {}, button('Make subset', run, { variant: 'primary', iconName: 'Scissors' })));
  }

  function render() {
    const m = st.meta;
    const tabList = [['preview', 'Preview'], ['glyphs', 'Glyphs', st.numGlyphs], ['coverage', 'Coverage'], ['details', 'Details'], ['subset', 'Subset']];
    const body = ui.tab === 'preview' ? previewTab() : ui.tab === 'glyphs' ? glyphsTab() : ui.tab === 'coverage' ? coverageTab() : ui.tab === 'details' ? detailsTab() : subsetTab();
    put(main,
      h('div', { class: 'fx-panel fx-row' },
        h('div', { class: 'fx-grow', style: { minWidth: '0' } }, h('div', { class: 'fx-font-title', style: style() }, `${m.family} ${m.style}`), h('div', { class: 'small muted', style: { overflowWrap: 'anywhere' } }, `${st.file.name} · ${formatBytes(st.file.size)}`)),
        st.ttcFonts > 1 ? select(Array.from({ length: st.ttcFonts }, (_, i) => [String(i), `Font ${i + 1} of ${st.ttcFonts}`]), String(st.ttcIndex), (v) => open(st.file, +v)) : null,
        button('Open another', () => { if (st && st.face) document.fonts.delete(st.face); st = null; out.replaceChildren(); status.clear(); put(main, dz); }, { variant: 'ghost', iconName: 'RotateCcw' })),
      statGrid([['Glyphs', st.numGlyphs.toLocaleString()], ['Characters', st.cps.size.toLocaleString()], ['Format', `${st.source.toUpperCase()}${st.fvar ? ' · variable' : ''}`], ['Features', String(st.feats.length)]]),
      tabs(tabList, ui.tab, (v) => { ui.tab = v; out.replaceChildren(); render(); }),
      h('div', { class: 'fx-panel' }, body));
  }
  main.append(dz);
  root.append(main, status.el, out);
}

const nameOf = (n) => (!n ? '' : typeof n === 'string' ? n : n.en || n['en-US'] || Object.values(n)[0] || '');
function svg(markup) { const d = document.createElement('span'); d.className = 'fx-svg'; d.innerHTML = markup; return d; }
function rangesOf(set) {
  const a = [...set].sort((x, y) => x - y); const out = []; let s = a[0]; let p = a[0];
  for (let i = 1; i <= a.length; i++) { if (a[i] === p + 1) { p = a[i]; continue; } out.push(s === p ? `U+${s.toString(16).toUpperCase()}` : `U+${s.toString(16).toUpperCase()}-${p.toString(16).toUpperCase()}`); s = p = a[i]; }
  return out.join(', ');
}
function unicodeRange(set) { return rangesOf(set); }
function fontCss(st, base, items, set, frozen) {
  const srcs = items.filter((i) => /\.(woff2|woff|ttf|otf)$/.test(i.name)).map((i) => `url('${i.name}') format('${/woff2$/.test(i.name) ? 'woff2' : /woff$/.test(i.name) ? 'woff' : /otf$/.test(i.name) ? 'opentype' : 'truetype'}')`).join(',\n       ');
  const w = !frozen && st.fvar && st.fvar.axes.find((a) => a.tag === 'wght');
  return `/* ${st.meta.family} ${st.meta.style}, subset to ${set.size} characters */\n@font-face {\n  font-family: '${st.meta.family.replace(/'/g, '')}';\n  src: ${srcs};\n  font-weight: ${w ? `${w.minValue} ${w.maxValue}` : Math.round(frozen && frozen.wght ? frozen.wght : st.meta.weight)};\n  font-style: ${st.meta.italic ? 'italic' : 'normal'};\n  font-display: swap;\n  unicode-range: ${unicodeRange(set)};\n}\n`;
}
