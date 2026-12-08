import { h, select, field, checkbox, segmented, formatBytes } from '../../ui.js';
import { head, textarea, copyButton, downloadButton, loadTextFile, debounce, kids } from './_dev-common.js';
import { minifyCSS, minifyHTML, minifyJSON } from './_dev-minify.js';

// language → prettier parser + plugin loaders
const LANGS = {
  html: { label: 'HTML', parser: 'html', plugins: ['html', 'postcss', 'babel', 'estree'], ext: 'html', min: 'html' },
  css: { label: 'CSS', parser: 'css', plugins: ['postcss'], ext: 'css', min: 'css' },
  scss: { label: 'SCSS', parser: 'scss', plugins: ['postcss'], ext: 'scss', min: 'css' },
  less: { label: 'LESS', parser: 'less', plugins: ['postcss'], ext: 'less', min: 'css' },
  js: { label: 'JavaScript', parser: 'babel', plugins: ['babel', 'estree'], ext: 'js', min: 'js' },
  jsx: { label: 'JSX', parser: 'babel', plugins: ['babel', 'estree'], ext: 'jsx', min: 'js' },
  ts: { label: 'TypeScript', parser: 'typescript', plugins: ['typescript', 'estree'], ext: 'ts' },
  json: { label: 'JSON', parser: 'json', plugins: ['babel', 'estree'], ext: 'json', min: 'json' },
  markdown: { label: 'Markdown', parser: 'markdown', plugins: ['markdown', 'babel', 'estree', 'postcss', 'yaml', 'html'], ext: 'md' },
  yaml: { label: 'YAML', parser: 'yaml', plugins: ['yaml'], ext: 'yaml' },
  graphql: { label: 'GraphQL', parser: 'graphql', plugins: ['graphql'], ext: 'graphql' },
};
const PLUGIN_LOADERS = {
  html: () => import('prettier/plugins/html'),
  postcss: () => import('prettier/plugins/postcss'),
  babel: () => import('prettier/plugins/babel'),
  estree: () => import('prettier/plugins/estree'),
  typescript: () => import('prettier/plugins/typescript'),
  markdown: () => import('prettier/plugins/markdown'),
  yaml: () => import('prettier/plugins/yaml'),
  graphql: () => import('prettier/plugins/graphql'),
};
const pluginCache = {};
const loadPlugin = (n) => (pluginCache[n] ||= PLUGIN_LOADERS[n]().then((m) => m.default || m));

export async function formatCode(code, lang, o = {}) {
  const L = LANGS[lang];
  const [{ format }, ...plugins] = await Promise.all([import('prettier/standalone'), ...L.plugins.map(loadPlugin)]);
  return format(code, {
    parser: L.parser, plugins,
    tabWidth: o.tabWidth ?? 2, useTabs: !!o.useTabs, printWidth: o.printWidth ?? 80,
    singleQuote: !!o.singleQuote, semi: o.semi !== false, trailingComma: o.trailingComma ?? 'all',
    bracketSpacing: true, htmlWhitespaceSensitivity: 'css', proseWrap: 'preserve',
  });
}

export async function minifyJS(code, { module = false, mangle = true, compress = true } = {}) {
  const { minify } = await import('terser');
  const r = await minify(code, { module, mangle, compress: compress ? { passes: 2 } : false, format: { comments: /^!|@license|@preserve/i } });
  return r.code ?? '';
}

export async function minifyCode(code, lang, o = {}) {
  const kind = LANGS[lang].min;
  if (kind === 'css') return minifyCSS(code);
  if (kind === 'json') return minifyJSON(code);
  if (kind === 'js') {
    if (lang === 'jsx') throw new Error('JSX must be compiled before it can be minified. Minify the compiled JavaScript instead.');
    return minifyJS(code, o);
  }
  if (kind === 'html') return minifyHTML(code, { minifyScript: o.minifyInlineJs ? (c, mod) => minifyJS(c, { module: mod }) : null });
  throw new Error(`Minifying ${LANGS[lang].label} isn't supported.`);
}

function guessLang(text, name = '') {
  const ext = (name.split('.').pop() || '').toLowerCase();
  const map = { htm: 'html', html: 'html', css: 'css', scss: 'scss', less: 'less', js: 'js', mjs: 'js', cjs: 'js', jsx: 'jsx', ts: 'ts', tsx: 'ts', json: 'json', md: 'markdown', markdown: 'markdown', yml: 'yaml', yaml: 'yaml', graphql: 'graphql', gql: 'graphql' };
  if (map[ext]) return map[ext];
  const t = text.trim();
  if (/^<!doctype|^<html|^<[a-z]/i.test(t)) return 'html';
  if (/^[{[]/.test(t)) { try { JSON.parse(t); return 'json'; } catch { /* not json */ } }
  if (/^(query|mutation|fragment|type|schema)\b/.test(t)) return 'graphql';
  if (/^[.#@a-z*:[\]][^{]*\{[^}]*:[^}]*\}/is.test(t) && !/\b(function|const|let|var|=>|import)\b/.test(t)) return 'css';
  if (/\b(interface|type)\s+\w+\s*[={]|:\s*(string|number|boolean)\b/.test(t)) return 'ts';
  if (/^#{1,6}\s|^\* |^- /m.test(t) && !/[;{}]/.test(t)) return 'markdown';
  return 'js';
}

export async function mount(root) {
  const st = { lang: 'js', mode: 'format', tabWidth: 2, useTabs: false, printWidth: 80, singleQuote: false, semi: true, mangle: true, minifyInlineJs: true, auto: true, fileName: 'code' };
  const inTa = textarea({ class: 'textarea dv-ta', placeholder: 'Paste code here...', 'aria-label': 'Input code' });
  const outTa = textarea({ class: 'textarea dv-ta', readonly: true, 'aria-label': 'Result' });
  const msg = h('div', {});
  const langSel = select(Object.entries(LANGS).map(([k, v]) => [k, v.label]), st.lang, (v) => { st.lang = v; st.auto = false; renderOpts(); run(); });
  const optsBox = h('div', { class: 'dv-opts' });

  function renderOpts() {
    const L = LANGS[st.lang];
    const items = [];
    if (st.mode === 'format') {
      items.push(field('Indent', select([['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tabs']], st.useTabs ? 'tab' : String(st.tabWidth), (v) => { st.useTabs = v === 'tab'; st.tabWidth = v === 'tab' ? 2 : +v; run(); })));
      items.push(field('Print width', select([['60', '60'], ['80', '80'], ['100', '100'], ['120', '120']], String(st.printWidth), (v) => { st.printWidth = +v; run(); })));
      if (['js', 'jsx', 'ts'].includes(st.lang)) {
        items.push(h('div', { class: 'stack', style: { gap: '6px' } },
          checkbox('Single quotes', st.singleQuote, (v) => { st.singleQuote = v; run(); }),
          checkbox('Semicolons', st.semi, (v) => { st.semi = v; run(); })));
      }
    } else if (!L.min) {
      items.push(h('div', { class: 'note' }, `Minifying ${L.label} isn't supported. Choose Beautify, or pick JavaScript, CSS, HTML or JSON.`));
    } else if (L.min === 'js') {
      items.push(checkbox('Shorten variable names (mangle)', st.mangle, (v) => { st.mangle = v; run(); }));
    } else if (L.min === 'html') {
      items.push(checkbox('Also minify inline <script>', st.minifyInlineJs, (v) => { st.minifyInlineJs = v; run(); }));
    }
    optsBox.replaceChildren(...kids(items));
  }

  let seq = 0;
  async function run() {
    const code = inTa.value;
    const my = ++seq;
    if (!code.trim()) { outTa.value = ''; msg.replaceChildren(); return; }
    if (st.auto) {
      const g = guessLang(code, st.fileName);
      if (g !== st.lang) { st.lang = g; langSel.value = g; renderOpts(); }
    }
    msg.replaceChildren(h('div', { class: 'dv-muted' }, 'Working...'));
    try {
      const res = st.mode === 'format' ? await formatCode(code, st.lang, st) : await minifyCode(code, st.lang, { mangle: st.mangle, minifyInlineJs: st.minifyInlineJs });
      if (my !== seq) return;
      outTa.value = res;
      const a = new Blob([code]).size;
      const b = new Blob([res]).size;
      const pct = a ? ((1 - b / a) * 100) : 0;
      msg.replaceChildren(h('div', { class: 'dv-ok' }, `✓ ${st.mode === 'format' ? 'Formatted' : 'Minified'} ${LANGS[st.lang].label} · ${formatBytes(a)} → ${formatBytes(b)}${st.mode === 'minify' ? ` (${pct >= 0 ? `${pct.toFixed(1)}% smaller` : `${(-pct).toFixed(1)}% larger`})` : ''}`));
    } catch (e) {
      if (my !== seq) return;
      outTa.value = '';
      const loc = e.loc?.start ? ` (line ${e.loc.start.line}, column ${e.loc.start.column})` : e.line ? ` (line ${e.line}, column ${e.col})` : '';
      msg.replaceChildren(h('div', { class: 'dv-err' }, `✗ ${String(e.message || e).split('\n')[0]}${loc}`));
    }
  }
  const runD = debounce(run, 350);
  inTa.addEventListener('input', runD);

  renderOpts();
  root.append(h('div', { class: 'stack' },
    h('div', { class: 'dv-card' },
      h('div', { class: 'dv-opts' },
        segmented([['format', 'Beautify'], ['minify', 'Minify']], st.mode, (m) => { st.mode = m; renderOpts(); run(); }),
        field('Language', langSel),
        checkbox('Auto-detect language', st.auto, (v) => { st.auto = v; run(); })),
      optsBox),
    h('div', { class: 'dv-split' },
      h('div', { class: 'dv-col' },
        head('Input',
          loadTextFile('.html,.htm,.css,.scss,.less,.js,.mjs,.cjs,.jsx,.ts,.tsx,.json,.md,.yaml,.yml,.graphql,.gql,.txt', (t, f) => { inTa.value = t; st.fileName = f.name; st.auto = true; run(); }),
          ),
        inTa, msg),
      h('div', { class: 'dv-col' },
        head('Result', copyButton(() => outTa.value), downloadButton(() => outTa.value, () => {
          const base = st.fileName.replace(/\.[^.]+$/, '') || 'code';
          return `${base}${st.mode === 'minify' ? '.min' : ''}.${LANGS[st.lang].ext}`;
        })),
        outTa))));
}
