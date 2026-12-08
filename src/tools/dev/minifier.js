import { h, field, select, checkbox } from '../../ui.js';
import { codeInput, codeOutput, card, errorBox, utf8Size, formatBytes, gzipSize, muted } from './_dev2-common.js';
import { minifyHTML, minifyJSON } from './_dev-minify.js';

const SAMPLES = {
  js: `// Greets a list of people\nfunction greetAll(people, greeting = 'Hello') {\n  const results = [];\n  for (const person of people) {\n    if (!person.name) {\n      continue;\n    }\n    results.push(\`\${greeting}, \${person.name}!\`);\n  }\n  return results;\n}\n\nconsole.log(greetAll([{ name: 'Ada' }, { name: 'Linus' }]).join('\\n'));\n`,
  css: `/* Card component */\n.card {\n  margin: 0px 0px 0px 0px;\n  padding: 16px 16px;\n  color: #ffffff;\n  background-color: #336699;\n}\n\n.card .title {\n  font-weight: bold;\n  color: #ffffff;\n}\n\n.card:hover {\n  background-color: #336699;\n  transform: translate(0px, -2px);\n}\n`,
  html: `<!DOCTYPE html>\n<html>\n  <head>\n    <!-- page title -->\n    <title>Example page</title>\n    <style>\n      body { margin: 0px; font-family: sans-serif; }\n    </style>\n  </head>\n  <body>\n    <h1>   Hello,   world!   </h1>\n    <p>\n      Some <b>bold</b> text.\n    </p>\n    <script>\n      const message = 'loaded';\n      console.log(message);\n    </script>\n  </body>\n</html>\n`,
  json: `{\n  "name": "example",\n  "version": "1.0.0",\n  "tags": ["a", "b", "c"],\n  "big": 12345678901234567890,\n  "nested": { "ok": true, "none": null }\n}\n`,
  svg: `<?xml version="1.0" encoding="UTF-8"?>\n<!-- Created with a drawing app -->\n<svg xmlns="http://www.w3.org/2000/svg" width="120px" height="120px" viewBox="0 0 120 120">\n  <metadata>editor data</metadata>\n  <g id="layer1" fill="#ff0000">\n    <rect x="10.000000" y="10.000000" width="100.000000" height="100.000000" rx="0" />\n    <circle cx="60" cy="60" r="30.0000" fill="#ffffff" stroke="none" />\n  </g>\n</svg>\n`,
};
const EXT = { js: 'js', mjs: 'js', cjs: 'js', css: 'css', html: 'html', htm: 'html', json: 'json', svg: 'svg', map: 'json', webmanifest: 'json' };

export function detectLang(text) {
  const t = text.trim().replace(/^(\/\*[\s\S]*?\*\/\s*|<!--[\s\S]*?-->\s*)+/, ''); // leading comments say nothing about the language
  if (!t) return text.trim() ? 'js' : null;
  if (/^<svg[\s>]|^<\?xml[\s\S]{0,400}<svg[\s>]/i.test(t)) return 'svg';
  if (/^<!doctype html|^<html[\s>]|^<(head|body|div|p|section|main|nav|span|h[1-6]|script|style|link|meta)[\s>]/i.test(t)) return 'html';
  if (/^[[{]/.test(t)) { try { JSON.parse(t); return 'json'; } catch { /* not json */ } }
  if (/^(@charset|@import|@media|@font-face|:root|[.#*a-zA-Z][^{}();=]*\{[^{}]*:[^{}]*\})/.test(t) && !/\b(function|const|let|var|=>|return)\b/.test(t.slice(0, 400))) return 'css';
  return 'js';
}

async function minifyJS(code, o) {
  const { minify } = await import('terser');
  const r = await minify(code, { module: o.module, mangle: o.mangle ? { toplevel: o.module } : false, compress: o.compress ? { passes: 2, drop_console: o.dropConsole, drop_debugger: true } : false,
    format: { comments: o.keepLicense ? /^!|@license|@preserve|@cc_on/i : false } });
  return r.code ?? '';
}
async function minifyCss(code, o) {
  const { minify } = await import('csso/dist/csso.esm');
  return minify(code, { restructure: o.restructure, comments: o.keepLicense ? 'exclamation' : false }).css;
}
async function minifySvg(code, o) {
  const { optimize } = await import('svgo/browser');
  return optimize(code, { multipass: true, floatPrecision: o.precision, plugins: [{ name: 'preset-default', params: { overrides: { removeViewBox: false, cleanupIds: o.cleanIds } } }, ...(o.removeDimensions ? ['removeDimensions'] : [])] }).data;
}

/** Minify source text. lang: js | css | html | json | svg. */
export async function minifyText(code, lang, o = {}) {
  const opt = { mangle: true, compress: true, module: false, dropConsole: false, keepLicense: true, restructure: true, inline: true, precision: 3, cleanIds: true, removeDimensions: false, ...o };
  if (lang === 'js') return minifyJS(code, opt);
  if (lang === 'css') return minifyCss(code, opt);
  if (lang === 'json') return minifyJSON(code);
  if (lang === 'svg') return minifySvg(code, opt);
  if (lang === 'html') {
    let html = await minifyHTML(code, { minifyScript: opt.inline ? (c, mod) => minifyJS(c, { ...opt, module: mod, mangle: opt.mangle && mod }) : null });
    if (opt.inline) {
      // minifyHTML uses a light CSS pass; run csso on <style> blocks for the same savings as CSS files.
      const blocks = [...html.matchAll(/(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi)];
      for (const b of blocks) { try { html = html.replace(b[0], b[1] + (await minifyCss(b[2], opt)) + b[3]); } catch { /* keep */ } }
    }
    return html;
  }
  throw new Error(`Unknown language ${lang}`);
}

export async function mount(root) {
  const st = { lang: 'auto', mangle: true, compress: true, module: false, dropConsole: false, keepLicense: true, restructure: true, inline: true, precision: 3, cleanIds: true, removeDimensions: false };
  let fileName = '';
  let seq = 0;
  const err = errorBox();
  const stats = h('div', { class: 'd2-savings', 'aria-live': 'polite' });
  const detected = muted('');
  const extOf = (lang) => ({ js: 'js', css: 'css', html: 'html', json: 'json', svg: 'svg' }[lang] || 'txt');
  let lastLang = 'js';
  const out = codeOutput({ label: 'Minified', getName: () => { const base = (fileName || `code.${extOf(lastLang)}`).replace(/\.([^.]+)$/, ''); return lastLang === 'json' || lastLang === 'svg' ? `${base}.min.${extOf(lastLang)}` : `${base}.min.${extOf(lastLang)}`; } });
  const inp = codeInput({ label: 'Code', accept: '.js,.mjs,.cjs,.css,.html,.htm,.json,.svg,.txt,text/*,application/json,image/svg+xml', placeholder: 'Paste JavaScript, CSS, HTML, JSON or SVG...',
    onInput: run, onFile: (f) => { fileName = f.name; const e = EXT[(f.name.split('.').pop() || '').toLowerCase()]; if (e) { st.lang = e; langSel.value = e; renderOpts(); } } });
  const langSel = select([['auto', 'Detect automatically'], ['js', 'JavaScript'], ['css', 'CSS'], ['html', 'HTML'], ['json', 'JSON'], ['svg', 'SVG']], st.lang, (v) => { st.lang = v; renderOpts(); run(); });
  const optBox = h('div', { class: 'd2-row' });
  const cb = (label, key) => checkbox(label, st[key], (v) => { st[key] = v; run(); });
  function renderOpts() {
    const lang = st.lang === 'auto' ? lastLang : st.lang;
    const o = [];
    if (lang === 'js' || lang === 'html') o.push(cb('Shorten variable names', 'mangle'), cb('Optimise code', 'compress'), cb('Remove console.* calls', 'dropConsole'));
    if (lang === 'js') o.push(cb('ES module (import/export)', 'module'));
    if (lang === 'css' || lang === 'html') o.push(cb('Merge and restructure rules', 'restructure'));
    if (lang === 'html') o.push(cb('Minify inline <script> and <style>', 'inline'));
    if (lang === 'js' || lang === 'css') o.push(cb('Keep licence comments (/*! ... */)', 'keepLicense'));
    if (lang === 'svg') o.push(cb('Shorten ids', 'cleanIds'), cb('Remove width/height (keep viewBox)', 'removeDimensions'));
    optBox.replaceChildren(...o);
  }
  async function run() {
    const src = inp.get();
    const mine = ++seq;
    err.clear();
    if (!src.trim()) { out.set(''); stats.textContent = ''; detected.textContent = ''; return; }
    const lang = st.lang === 'auto' ? detectLang(src) : st.lang;
    if (lang !== lastLang) { lastLang = lang; if (st.lang === 'auto') renderOpts(); }
    detected.textContent = st.lang === 'auto' ? `Detected: ${{ js: 'JavaScript', css: 'CSS', html: 'HTML', json: 'JSON', svg: 'SVG' }[lang]}` : '';
    try {
      const res = await minifyText(src, lang, st);
      if (mine !== seq) return;
      out.set(res);
      const a = utf8Size(src); const b = utf8Size(res);
      const [ga, gb] = await Promise.all([gzipSize(src), gzipSize(res)]);
      if (mine !== seq) return;
      const pct = a ? ((1 - b / a) * 100) : 0;
      stats.className = `d2-savings${pct > 0 ? ' good' : ''}`;
      stats.textContent = `${formatBytes(a)} → ${formatBytes(b)} (${pct >= 0 ? `${pct.toFixed(1)}% smaller` : `${(-pct).toFixed(1)}% larger`})${ga != null ? ` · gzipped: ${formatBytes(ga)} → ${formatBytes(gb)}` : ''}`;
      stats.dataset.before = a; stats.dataset.after = b;
    } catch (e) {
      if (mine !== seq) return;
      out.set(''); stats.textContent = '';
      const pos = e.line ? ` (line ${e.line}${e.col != null ? `, column ${e.col + 1}` : ''})` : '';
      err.show(`${{ js: 'JavaScript', css: 'CSS', html: 'HTML', json: 'JSON', svg: 'SVG' }[lang]} error${pos}: ${String(e.message || e).split('\n')[0]}`);
    }
  }
  root.append(h('div', { class: 'd2-stack' },
    card(h('div', { class: 'd2-fields' }, field('Language', langSel)), detected, optBox,
      h('div', { class: 'd2-chips' }, Object.keys(SAMPLES).map((k) => h('button', { type: 'button', class: 'd2-chip', onclick: () => { fileName = ''; if (st.lang !== 'auto') { st.lang = k; langSel.value = k; } inp.set(SAMPLES[k]); } }, `${k.toUpperCase()} sample`)))),
    h('div', { class: 'dv-split' }, inp.el, h('div', { class: 'dv-col' }, out.el, stats, err.el))));
  renderOpts();
}
