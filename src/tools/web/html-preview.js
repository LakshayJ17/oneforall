// HTML / CSS / JS Playground: three editors, live result in a sandboxed iframe, console panel, device widths, autosave, export.
import { h, select, checkbox, button, download, zipFiles } from '../../ui.js';
import { card, debounce, saved, save, toolbar } from './_web-common.js';

const KEY = 'ofa-web-playground';
const SAMPLE = {
  html: '<main>\n  <h1>Hello, world</h1>\n  <p>Edit the HTML, CSS and JavaScript. The result updates as you type.</p>\n  <button id="btn">Click me</button>\n  <p id="out"></p>\n</main>\n',
  css: 'body {\n  font-family: system-ui, sans-serif;\n  margin: 2rem;\n  line-height: 1.5;\n}\n\nbutton {\n  padding: 0.5rem 1rem;\n  border-radius: 8px;\n  border: 1px solid #888;\n  cursor: pointer;\n}\n',
  js: "let count = 0;\ndocument.getElementById('btn').addEventListener('click', () => {\n  count += 1;\n  document.getElementById('out').textContent = `Clicked ${count} time${count === 1 ? '' : 's'}`;\n  console.log('clicked', count);\n});\n",
};
const DEVICES = [['100%', 'Full width'], ['375', 'Phone · 375'], ['414', 'Large phone · 414'], ['768', 'Tablet · 768'], ['1024', 'Laptop · 1024'], ['1280', 'Desktop · 1280']];

/** Is this a complete HTML document (rather than a body fragment)? */
export const isFullDoc = (html) => /<html[\s>]|<!doctype/i.test(html);

/** One self-contained HTML file from the three sources. */
export function composeDoc({ html, css, js }, { title = 'Playground' } = {}) {
  const safeJs = js.replace(/<\/script/gi, '<\\/script');
  const safeCss = css.replace(/<\/style/gi, '<\\/style');
  if (isFullDoc(html)) {
    let out = html;
    if (css.trim()) out = /<\/head>/i.test(out) ? out.replace(/<\/head>/i, `<style>\n${safeCss}\n</style>\n</head>`) : out.replace(/<html[^>]*>/i, (m) => `${m}\n<head><style>\n${safeCss}\n</style></head>`);
    if (js.trim()) out = /<\/body>/i.test(out) ? out.replace(/<\/body>(?![\s\S]*<\/body>)/i, `<script>\n${safeJs}\n</script>\n</body>`) : `${out}\n<script>\n${safeJs}\n</script>`;
    return out;
  }
  return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${title.replace(/</g, '&lt;')}</title>\n${css.trim() ? `<style>\n${safeCss}\n</style>\n` : ''}</head>\n<body>\n${html}\n${js.trim() ? `<script>\n${safeJs}\n</script>\n` : ''}</body>\n</html>\n`;
}

// Runs inside the sandboxed frame: forwards console output and errors to the parent page.
const BRIDGE = (token) => `<script>(function(){var T=${JSON.stringify(token)};function fmt(a){try{if(a instanceof Error)return a.stack||a.message;if(typeof a==='object'&&a!==null)return JSON.stringify(a,function(k,v){return typeof v==='function'?'[Function]':v===undefined?'undefined':v},2);return String(a)}catch(e){return String(a)}}
function send(l,args){try{parent.postMessage({__pg:T,level:l,text:[].map.call(args,fmt).join(' ')},'*')}catch(e){}}
['log','info','warn','error','debug'].forEach(function(l){var o=console[l];console[l]=function(){send(l,arguments);try{o.apply(console,arguments)}catch(e){}}});
window.addEventListener('error',function(e){send('error',[(e.message||'Error')+(e.lineno?' (line '+e.lineno+')':'')])});
window.addEventListener('unhandledrejection',function(e){send('error',['Unhandled promise rejection: '+fmt(e.reason)])});})();</script>`;

function withBridge(doc, token) {
  const b = BRIDGE(token);
  if (/<head[^>]*>/i.test(doc)) return doc.replace(/<head[^>]*>/i, (m) => `${m}\n${b}`);
  if (/<html[^>]*>/i.test(doc)) return doc.replace(/<html[^>]*>/i, (m) => `${m}\n${b}`);
  return b + doc;
}

async function loadCM() {
  const [{ EditorView, basicSetup }, { EditorState }, { html }, { css }, { javascript }, { HighlightStyle, syntaxHighlighting }, { tags: t }] = await Promise.all([
    import('codemirror'), import('@codemirror/state'), import('@codemirror/lang-html'), import('@codemirror/lang-css'), import('@codemirror/lang-javascript'), import('@codemirror/language'), import('@lezer/highlight')]);
  // Theme built from the site's CSS variables so it follows light/dark automatically.
  const theme = EditorView.theme({
    '&': { color: 'var(--text)', backgroundColor: 'var(--bg-elev)' }, '.cm-content': { caretColor: 'var(--text)' }, '.cm-cursor': { borderLeftColor: 'var(--text)' },
    '.cm-gutters': { backgroundColor: 'var(--bg-sunk)', color: 'var(--text-3)', border: 'none' }, '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--brand) 6%, transparent)' },
    '.cm-activeLineGutter': { backgroundColor: 'color-mix(in srgb, var(--brand) 10%, transparent)' }, '&.cm-focused': { outline: 'none' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'color-mix(in srgb, var(--brand) 25%, transparent)' },
    '.cm-tooltip': { backgroundColor: 'var(--bg-elev)', border: '1px solid var(--border)', color: 'var(--text)' }, '.cm-panels': { backgroundColor: 'var(--bg-sunk)', color: 'var(--text)' },
  });
  const hl = HighlightStyle.define([
    { tag: [t.keyword, t.operatorKeyword, t.modifier], color: 'var(--brand)' }, { tag: [t.string, t.special(t.string), t.attributeValue], color: 'var(--ok)' },
    { tag: [t.comment], color: 'var(--text-3)', fontStyle: 'italic' }, { tag: [t.number, t.bool, t.null, t.atom, t.unit], color: 'var(--warn)' },
    { tag: [t.tagName, t.typeName, t.className], color: 'var(--err)' }, { tag: [t.attributeName, t.propertyName], color: 'var(--brand-2, var(--brand))' },
    { tag: [t.function(t.variableName), t.definition(t.variableName)], color: 'var(--text)', fontWeight: '600' },
  ]);
  return { EditorView, EditorState, basicSetup, langs: { html, css, js: javascript }, extra: [theme, syntaxHighlighting(hl)] };
}

export async function mount(root) {
  const st = saved(KEY, { ...SAMPLE, auto: true, device: '100%', tab: 'html' });
  for (const k of ['html', 'css', 'js']) if (typeof st[k] !== 'string') st[k] = SAMPLE[k];
  const token = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  const frame = h('iframe', { class: 'wb-frame', sandbox: 'allow-scripts', title: 'Result', referrerpolicy: 'no-referrer' });
  const frameWrap = h('div', { class: 'wb-frame-wrap' }, frame);
  const consoleEl = h('div', { class: 'wb-console', role: 'log', 'aria-label': 'Console output' });
  const editorHost = h('div', { class: 'wb-editor' });
  const editors = {}; let cm = null; let destroyed = false;

  const get = (k) => (editors[k] && editors[k].getValue ? editors[k].getValue() : st[k]);
  let jsStart = 0; // line in the frame document where the JavaScript panel's code begins
  const run = () => {
    consoleEl.replaceChildren();
    const doc = withBridge(composeDoc({ html: st.html, css: st.css, js: st.js }), token);
    const safeJs = st.js.replace(/<\/script/gi, '<\\/script');
    const at = st.js.trim() ? doc.lastIndexOf(`<script>\n${safeJs}`) : -1;
    jsStart = at < 0 ? 0 : doc.slice(0, at).split('\n').length + 1;
    frame.srcdoc = doc;
  };
  // Error line numbers count from the top of the combined document; translate them to the JavaScript panel or the HTML.
  const mapLine = (text) => String(text).replace(/ \(line (\d+)\)$/, (m, n) => (jsStart && +n >= jsStart ? ` (JavaScript line ${+n - jsStart + 1})` : ''));
  const changed = debounce(() => { save(KEY, st); if (st.auto) run(); }, 350);
  const onMsg = (e) => {
    if (e.source !== frame.contentWindow || !e.data || e.data.__pg !== token) return;
    if (consoleEl.childNodes.length > 500) consoleEl.firstChild.remove();
    consoleEl.append(h('div', { class: e.data.level === 'error' ? 'e' : e.data.level === 'warn' ? 'w' : '' }, mapLine(e.data.text).slice(0, 5000)));
    consoleEl.scrollTop = consoleEl.scrollHeight;
  };
  window.addEventListener('message', onMsg);

  function makeTextarea(k) {
    const ta = h('textarea', { class: 'textarea', spellcheck: 'false', 'aria-label': `${k.toUpperCase()} code`, 'data-editor': k, oninput: (e) => { st[k] = e.target.value; changed(); },
      onkeydown: (e) => { if (e.key === 'Tab' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); st[k] = ta.value; changed(); } } });
    ta.value = st[k];
    return { el: ta, getValue: () => ta.value, setValue: (v) => { ta.value = v; }, focus: () => ta.focus() };
  }
  function makeCM(k) {
    const view = new cm.EditorView({
      state: cm.EditorState.create({ doc: st[k], extensions: [cm.basicSetup, cm.langs[k](), ...cm.extra, cm.EditorView.lineWrapping,
        cm.EditorView.contentAttributes.of({ 'aria-label': `${k.toUpperCase()} code`, 'data-editor': k }),
        cm.EditorView.updateListener.of((u) => { if (u.docChanged) { st[k] = u.state.doc.toString(); changed(); } })] }),
    });
    return { el: view.dom, getValue: () => view.state.doc.toString(), setValue: (v) => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: v } }), focus: () => view.focus(), destroy: () => view.destroy() };
  }
  function showEditor(k) {
    st.tab = k; save(KEY, st);
    editors[k] ||= cm ? makeCM(k) : makeTextarea(k);
    editorHost.replaceChildren(editors[k].el);
    [...tabBar.children].forEach((b) => { const on = b.dataset.tab === k; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
  }
  const tabBar = h('div', { class: 'segmented', role: 'tablist' }, [['html', 'HTML'], ['css', 'CSS'], ['js', 'JavaScript']].map(([k, l]) => h('button', { type: 'button', class: 'seg', role: 'tab', 'data-tab': k, onclick: () => showEditor(k) }, l)));

  const setAll = (v) => { for (const k of ['html', 'css', 'js']) { st[k] = v[k] ?? ''; if (editors[k]) editors[k].setValue(st[k]); } save(KEY, st); run(); };
  const openIn = h('input', { type: 'file', accept: '.html,.htm,.css,.js,.mjs,.svg,text/html,text/css,text/javascript', hidden: true, 'data-open': '1', onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const text = await f.text(); const ext = f.name.split('.').pop().toLowerCase();
    if (ext === 'css') { setAll({ ...st, css: text }); showEditor('css'); } else if (ext === 'js' || ext === 'mjs') { setAll({ ...st, js: text }); showEditor('js'); } else { setAll({ html: text, css: '', js: '' }); showEditor('html'); }
  } });
  const setDevice = (v) => { st.device = v; save(KEY, st); frame.style.width = v === '100%' ? '100%' : `${v}px`; };

  root.append(h('div', { class: 'wb-stack' },
    toolbar(tabBar, h('span', { class: 'ut-spacer' }),
      checkbox('Run automatically', st.auto, (v) => { st.auto = v; save(KEY, st); if (v) run(); }),
      button('Run', run, { iconName: 'Play' }),
      button('Open file', () => openIn.click(), { variant: 'ghost', iconName: 'FolderOpen' }), openIn,
      button('Reset', () => { setAll(SAMPLE); showEditor('html'); }, { variant: 'ghost', iconName: 'RotateCcw' })),
    h('div', { class: 'wb-pg' },
      h('div', { class: 'dv-col' }, editorHost),
      h('div', { class: 'dv-col' },
        h('div', { class: 'wb-row' }, h('label', { class: 'check' }, h('span', {}, 'Preview size'), select(DEVICES, st.device, setDevice))),
        frameWrap)),
    card('Console', consoleEl, h('div', { class: 'wb-row' }, button('Clear', () => consoleEl.replaceChildren(), { variant: 'ghost', class: 'btn btn-ghost btn-sm' }))),
    h('div', { class: 'wb-row' },
      button('Download single .html', () => download(new Blob([composeDoc(st)], { type: 'text/html;charset=utf-8' }), 'playground.html'), { iconName: 'Download' }),
      button('Download .zip (3 files)', async () => {
        const index = isFullDoc(st.html) ? st.html : `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Playground</title>\n<link rel="stylesheet" href="style.css">\n</head>\n<body>\n${st.html}\n<script src="script.js"></script>\n</body>\n</html>\n`;
        download(await zipFiles([{ name: 'index.html', blob: new Blob([index]) }, { name: 'style.css', blob: new Blob([st.css]) }, { name: 'script.js', blob: new Blob([st.js]) }]), 'playground.zip');
      }, { variant: 'secondary', iconName: 'FileArchive' })),
    h('p', { class: 'dv-muted' }, 'Your code is saved on this device as you type. The preview runs in a locked-down frame: it cannot read this site\'s data, and it has no access to cookies or storage. Code that loads files from the internet will do so from your browser.')));

  setDevice(st.device);
  // Start with plain textareas so the tool is usable at once; upgrade to CodeMirror when it has loaded.
  showEditor(['html', 'css', 'js'].includes(st.tab) ? st.tab : 'html');
  run();
  loadCM().then((mod) => {
    if (destroyed) return;
    cm = mod;
    for (const k of Object.keys(editors)) { st[k] = editors[k].getValue(); delete editors[k]; }
    showEditor(st.tab);
    editorHost.dataset.cm = '1';
  }).catch((e) => { console.warn('Code editor failed to load; using plain text areas.', e); editorHost.dataset.cm = '0'; });
  void get;
  return () => { destroyed = true; window.removeEventListener('message', onMsg); for (const e of Object.values(editors)) e.destroy && e.destroy(); };
}
