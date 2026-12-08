import { h, select, field, segmented, button, input } from '../../ui.js';
import { head, textarea, copyButton, debounce, kids } from './_dev-common.js';

export function encode(text, mode) {
  if (mode === 'component') return encodeURIComponent(text);
  if (mode === 'uri') return encodeURI(text);
  // application/x-www-form-urlencoded: like URLSearchParams (space → +, and !'()~ encoded too).
  return new URLSearchParams([['', text]]).toString().slice(1);
}

export function decode(text, mode) {
  const s = mode === 'form' ? text.replace(/\+/g, ' ') : text;
  try {
    return mode === 'uri' ? decodeURI(s) : decodeURIComponent(s);
  } catch {
    // Decode what we can; leave malformed sequences untouched.
    return s.replace(/(%[0-9a-f]{2})+/gi, (m) => { try { return decodeURIComponent(m); } catch { return m; } });
  }
}

export async function mount(root) {
  const st = { op: 'encode', mode: 'component' };
  const inTa = textarea({ class: 'textarea dv-ta-sm', placeholder: 'Text or URL...', 'aria-label': 'Input' });
  const outTa = textarea({ class: 'textarea dv-ta-sm', readonly: true, 'aria-label': 'Output' });
  const note = h('div', { class: 'dv-muted' });

  const NOTES = {
    component: 'encodeURIComponent: encodes everything except A-Z a-z 0-9 - _ . ! ~ * \' ( ). Use for a single query value or path segment.',
    uri: 'encodeURI: keeps URL structure characters (: / ? # & = etc.). Use for a whole URL.',
    form: 'Form encoding (application/x-www-form-urlencoded): spaces become +. Used by HTML forms and URLSearchParams.',
  };
  function run() {
    outTa.value = st.op === 'encode' ? encode(inTa.value, st.mode) : decode(inTa.value, st.mode);
    note.textContent = NOTES[st.mode];
  }
  inTa.addEventListener('input', run);

  // ---- URL parser ----
  const urlIn = input({ placeholder: 'https://user:pass@example.com:8080/path/to/page?q=hello%20world&lang=en#section', style: { fontFamily: 'var(--mono)' }, 'aria-label': 'URL to parse' });
  const parsed = h('div', {});
  let params = [];
  let url = null;

  function parse() {
    const v = urlIn.value.trim();
    if (!v) { parsed.replaceChildren(); return; }
    try { url = new URL(v); } catch {
      try { url = new URL(`https://${v}`); } catch { parsed.replaceChildren(h('div', { class: 'dv-err' }, '✗ Not a valid URL.')); url = null; return; }
    }
    params = [...url.searchParams.entries()].map(([k, val]) => ({ k, v: val }));
    renderParsed();
  }

  function rebuild() {
    if (!url) return;
    const u = new URL(url.href);
    u.search = '';
    for (const p of params) if (p.k !== '' || p.v !== '') u.searchParams.append(p.k, p.v);
    url = u;
    urlIn.value = u.href;
    renderParsed(false);
  }

  function renderParsed() {
    const parts = [['Protocol', url.protocol], ['Username', url.username], ['Password', url.password], ['Host name', url.hostname], ['Port', url.port || '(default)'], ['Origin', url.origin], ['Path', decode(url.pathname, 'component')], ['Query string', url.search], ['Hash', url.hash]];
    const tbl = h('table', { class: 'dv-table' }, h('tbody', {}, parts.filter(([, v]) => v !== '').map(([k, v]) => h('tr', {}, h('th', {}, k), h('td', { class: 'dv-mono' }, v)))));
    const ptbl = h('table', { class: 'dv-table' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Key'), h('th', {}, 'Value (decoded)'), h('th', {}))),
      h('tbody', {}, params.map((p, i) => h('tr', {},
        h('td', {}, input({ value: p.k, oninput: (e) => { p.k = e.target.value; }, onchange: rebuild, 'aria-label': 'Parameter name' })),
        h('td', {}, input({ value: p.v, oninput: (e) => { p.v = e.target.value; }, onchange: rebuild, 'aria-label': 'Parameter value' })),
        h('td', {}, h('button', { type: 'button', class: 'icon-btn danger', title: 'Remove', onclick: () => { params.splice(i, 1); rebuild(); } }, '✕'))))));
    parsed.replaceChildren(...kids(tbl,
      h('div', { class: 'dv-head', style: { marginTop: '8px' } }, h('h3', {}, `Query parameters (${params.length})`),
        button('Add parameter', () => { params.push({ k: 'key', v: 'value' }); rebuild(); }, { variant: 'ghost', iconName: 'Plus' }),
        copyButton(() => urlIn.value, { label: 'Copy URL' })),
      params.length ? ptbl : h('div', { class: 'dv-muted' }, 'No query parameters.')));
  }
  urlIn.addEventListener('input', debounce(parse, 200));

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'dv-card' },
      h('div', { class: 'dv-opts' },
        segmented([['encode', 'Encode'], ['decode', 'Decode']], st.op, (v) => { st.op = v; run(); }),
        field('Method', select([['component', 'encodeURIComponent'], ['uri', 'encodeURI (full URL)'], ['form', 'Form (+ for spaces)']], st.mode, (v) => { st.mode = v; run(); })),
        button('Swap', () => { inTa.value = outTa.value; st.op = st.op === 'encode' ? 'decode' : 'encode'; root.querySelectorAll('.seg').forEach((b) => b.classList.toggle('active', b.textContent.toLowerCase() === st.op)); run(); }, { variant: 'secondary', iconName: 'ArrowLeftRight' })),
      note,
      h('div', { class: 'dv-split' },
        h('div', { class: 'dv-col' }, head('Input'), inTa),
        h('div', { class: 'dv-col' }, head('Output', copyButton(() => outTa.value)), outTa))),
    h('div', { class: 'dv-card' }, h('h3', { style: { fontSize: '16px' } }, 'URL parser & query editor'), urlIn, parsed)));
  run();
}
