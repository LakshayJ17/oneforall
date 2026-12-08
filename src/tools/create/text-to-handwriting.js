// Text to Handwriting: typed text → handwritten-looking pages (real text in the PDF) on lined, grid or plain paper.
import { h } from '../../ui.js';
import { PAGES, PX, loadFonts, stack, ensureDocCss, opsToPdf, collectOps, pdfToPngs, previewBox, pageEl, FONT_LABELS } from './_create-doc.js';
import { draft, pick, toggle, section, grid, grid3, field, exportBar, editorLayout, pdfItem, debounce, num } from './_create-ui.js';

const FONTS = ['caveat', 'kalam', 'patrick-hand', 'indie-flower', 'shadows-into-light', 'homemade-apple', 'dancing-script'];
const INKS = { blue: '#1f3fae', navy: '#14245c', black: '#1b1b1f', red: '#b3261e', green: '#1d6b3a' };
const SAMPLE = 'Dear Asha,\n\nThank you for the notes you sent last week. I read them twice on the train and they made the whole chapter much easier to follow.\n\nI have copied the main formulas here so we can go through them together on Friday:\n1. Speed = distance / time\n2. Density = mass / volume\n\nSee you soon, शुक्रिया!\nRohan';

/** Deterministic PRNG so the same text always gives the same "handwriting". */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/**
 * Lay the text out on an off-screen stage and return finished page elements (absolute-positioned lines, so they can be re-attached anywhere).
 */
export async function buildPages(s) {
  ensureDocCss();
  const page = PAGES[s.page] || PAGES.a4;
  const W = page.w / PX; const H = page.h / PX;
  const size = Math.min(60, Math.max(10, Number(s.size) || 22));
  const L = Math.round(size * (s.paper === 'grid' ? 1.5 : 1.55) * (Number(s.spacing) || 1));
  const marginLeft = s.paper === 'margin' ? 92 : 62; const marginRight = 54; const top = 64; const bottomPad = 54;
  const contentW = W - marginLeft - marginRight;
  const perPage = Math.max(1, Math.floor((H - top - bottomPad) / L));
  const ink = INKS[s.ink] || INKS.blue;
  const fam = stack(s.font);
  const rnd = rng(1234567 + size + s.font.length * 31);
  const jit = s.jitter ? 1 : 0;

  // 1. measure: every word is a span; the browser decides the line breaks
  const flow = h('div', { class: 'cdoc', style: { width: `${contentW}px`, height: 'auto', fontFamily: fam, fontSize: `${size}px`, lineHeight: `${L}px`, whiteSpace: 'pre-wrap', overflow: 'visible' } });
  const words = [];
  const paras = String(s.text || '').replace(/\r\n?/g, '\n').split('\n');
  paras.forEach((p, pi) => {
    for (const tok of p.split(/(\s+)/)) {
      if (!tok) continue;
      if (/^\s+$/.test(tok)) { flow.append(document.createTextNode(tok)); continue; }
      // a zero-size baseline marker inside each (unbreakable) word tells us exactly which line it landed on,
      // whatever fallback font (₹, Devanagari...) makes its box taller
      const mark = h('span', { style: { display: 'inline-block', width: '0', height: '0' } });
      const sp = h('span', { style: { display: 'inline-block', verticalAlign: 'top', height: `${L}px`, whiteSpace: 'nowrap', fontSize: `${(size * (1 + jit * (rnd() - 0.5) * 0.07)).toFixed(2)}px`, marginRight: `${(jit * rnd() * 2.2).toFixed(2)}px` } }, mark, tok);
      words.push({ el: sp, mark, text: tok, dy: jit * (rnd() - 0.5) * 2.6 });
      flow.append(sp);
    }
    if (pi < paras.length - 1) flow.append(document.createTextNode('\n'));
  });
  const probe = h('span', { style: { display: 'inline-block', width: '0', height: '0' } });
  flow.prepend(probe);
  const host = h('div', { class: 'cdoc-stage' }, flow);
  document.body.append(host);
  let lines; let base;
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const fr = flow.getBoundingClientRect();
    base = probe.getBoundingClientRect().bottom - fr.top; // baseline of line 1 from the top of the block
    lines = new Map();
    for (const w of words) {
      const r = w.mark.getBoundingClientRect();
      const li = Math.max(0, Math.round((r.bottom - fr.top - base) / L));
      if (!lines.has(li)) lines.set(li, []);
      lines.get(li).push({ text: w.text, x: r.left - fr.left, fs: w.el.style.fontSize, dy: w.dy });
    }
  } finally { host.remove(); }
  const lastLine = Math.max(0, ...lines.keys());
  const nPages = Math.max(1, Math.ceil((lastLine + 1) / perPage));
  if (nPages > 200) throw new Error('That would be more than 200 pages. Please use less text or a smaller size.');

  // 2. build pages
  const pages = [];
  const ruleColor = '#b9c6dc';
  for (let p = 0; p < nPages; p++) {
    const el = pageEl(W, H, { style: { background: s.tint ? '#fffdf6' : '#ffffff', fontFamily: fam, color: ink } });
    const kids = [];
    const rule = (st) => kids.push(h('div', { style: { position: 'absolute', ...st } }));
    if (s.paper === 'lined' || s.paper === 'margin') {
      for (let k = 0; k < perPage; k++) rule({ left: '0', width: `${W}px`, top: `${top + k * L + base + 3}px`, height: '1px', background: ruleColor });
      if (s.paper === 'margin') rule({ left: `${marginLeft - 16}px`, top: '0', width: '1.2px', height: `${H}px`, background: '#e9a3a3' });
    } else if (s.paper === 'grid') {
      const g = L / 2;
      for (let y = (top + base + 3) % g; y < H; y += g) rule({ left: '0', width: `${W}px`, top: `${y}px`, height: '1px', background: '#d3dbe9' });
      for (let x = marginLeft % g; x < W; x += g) rule({ top: '0', height: `${H}px`, left: `${x}px`, width: '1px', background: '#d3dbe9' });
    }
    let drift = 0;
    for (let k = 0; k < perPage; k++) {
      const ws = lines.get(p * perPage + k);
      if (!ws) continue;
      drift = Math.max(-3, Math.min(3, drift + jit * (rnd() - 0.5) * 2.4));
      for (const w of ws) kids.push(h('span', { style: { position: 'absolute', left: `${marginLeft + w.x + drift}px`, top: `${top + k * L + w.dy}px`, fontSize: w.fs, lineHeight: `${L}px`, whiteSpace: 'nowrap' } }, w.text));
    }
    el.append(...kids);
    pages.push(el);
  }
  return pages;
}

export async function mount(root) {
  ensureDocCss();
  const d = draft('handwriting', { text: SAMPLE, font: 'caveat', size: 24, spacing: 1, ink: 'blue', paper: 'lined', page: 'a4', jitter: true, tint: false });
  const s = d.data;
  if (!FONTS.includes(s.font)) s.font = 'caveat';
  const preview = previewBox({ maxHeight: 700 });
  const info = h('div', { class: 'cr-meta' });
  let token = 0;
  const render = async () => {
    const my = ++token;
    try {
      await loadFonts([s.font]);
      const pages = await buildPages(s);
      if (my !== token) return;
      preview.set(pages.slice(0, 2));
      info.textContent = `${pages.length} page${pages.length > 1 ? 's' : ''}${pages.length > 2 ? ' (first 2 shown)' : ''}${/[ऀ-ॿ]/.test(s.text) && s.font !== 'kalam' ? ' · tip: the Kalam font also writes Hindi by hand' : ''}`;
    } catch (e) { if (my === token) info.textContent = e.message; }
  };
  const change = debounce(() => { d.data = s; render(); }, 220);
  const ta = h('textarea', { class: 'textarea prose', rows: 12, 'aria-label': 'Text to write', placeholder: 'Type or paste your text...', oninput: (e) => { s.text = e.target.value; change(); } }, s.text);
  const fileIn = h('input', { type: 'file', accept: '.txt,text/plain', hidden: true, onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; s.text = (await f.text()).slice(0, 200000); ta.value = s.text; change(); } });
  const form = [
    section('Text', [ta, h('div', { class: 'cr-row' }, h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => fileIn.click() }, 'Open a .txt file'), fileIn)]),
    section('Handwriting', [
      grid(field('Style', pick(s, 'font', FONTS.map((f) => [f, FONT_LABELS[f] + (f === 'kalam' ? ' (also Hindi)' : '')]), change)), field('Ink', pick(s, 'ink', [['blue', 'Blue'], ['navy', 'Dark blue'], ['black', 'Black'], ['red', 'Red'], ['green', 'Green']], change))),
      grid3(field('Size', num(s, 'size', change, { min: 10, max: 60, step: 1 })), field('Line spacing', pick(s, 'spacing', [['0.9', 'Tight'], ['1', 'Normal'], ['1.2', 'Loose']], change)), field('Paper', pick(s, 'paper', [['lined', 'Lined'], ['margin', 'Lined with margin'], ['grid', 'Grid'], ['plain', 'Plain']], change))),
      grid(field('Page size', pick(s, 'page', [['a4', 'A4'], ['letter', 'US Letter']], change)), h('div', { class: 'cr-list-body' }, toggle(s, 'jitter', 'Natural variation', change), toggle(s, 'tint', 'Cream paper', change))),
    ]),
  ];
  const makePdf = async () => { await loadFonts([s.font]); const pages = await buildPages(s); const host = h('div', { class: 'cdoc-stage' }, pages); document.body.append(host); try { return await opsToPdf(pages.map((p) => collectOps(p)), { title: 'Handwritten note' }); } finally { host.remove(); } };
  const bar = exportBar([
    { label: 'Download PDF', primary: true, icon: 'FileDown', busy: 'Writing', run: async () => { if (!s.text.trim()) throw new Error('Type some text first.'); return [pdfItem(await makePdf(), 'handwriting.pdf')]; } },
    { label: 'PNG images', icon: 'Images', busy: 'Writing', run: async () => { if (!s.text.trim()) throw new Error('Type some text first.'); const pngs = await pdfToPngs(await makePdf(), { scale: 2 }); return { items: pngs.map((b, i) => ({ name: pngs.length > 1 ? `handwriting-${i + 1}.png` : 'handwriting.png', blob: b })), zipName: 'handwriting.zip' }; } },
  ]);
  root.append(editorLayout(form, [preview.el, info, bar]));
  render();
  return () => preview.destroy();
}
