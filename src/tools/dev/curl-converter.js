import { h, field, select } from '../../ui.js';
import { codeInput, codeOutput, card, errorBox, muted, kids } from './_dev2-common.js';
import { TARGETS, parseCurl } from './_dev2-curl.js';

const SAMPLE = `curl -X POST 'https://api.example.com/v1/users?notify=true' \\
  -H 'Authorization: Bearer YOUR_TOKEN' \\
  -H 'Content-Type: application/json' \\
  -d '{"name":"Ada Lovelace","email":"ada@example.com","roles":["admin","dev"]}'`;

export async function mount(root) {
  const st = { target: 'fetch' };
  const err = errorBox();
  const warn = h('div', { class: 'dv-list' });
  const summary = h('div', {});
  const out = codeOutput({ label: 'Code', getName: () => `request.${TARGETS.find((t) => t[0] === st.target)[2]}` });
  const inp = codeInput({ label: 'curl command', accept: '.sh,.txt,text/plain', sample: SAMPLE, onInput: run, placeholder: "curl https://api.example.com -H 'Accept: application/json'", rows: 'dv-ta-sm' });
  function run() {
    const src = inp.get();
    err.clear(); warn.replaceChildren(); summary.replaceChildren();
    if (!src.trim()) { out.set(''); return; }
    try {
      const r = parseCurl(src);
      const t = TARGETS.find((x) => x[0] === st.target);
      out.set(t[3](r));
      warn.replaceChildren(...r.warnings.map((w) => h('div', { class: 'note warn' }, w)));
      const bodyDesc = { none: '-', json: 'JSON', raw: 'Raw text', multipart: `Multipart form (${r.form.length} field${r.form.length === 1 ? '' : 's'})`, file: `File: ${r.bodyFile}` }[r.bodyType];
      summary.replaceChildren(h('dl', { class: 'd2-kv' }, kids(
        h('dt', {}, 'Method'), h('dd', {}, r.method), h('dt', {}, 'URL'), h('dd', {}, r.url),
        h('dt', {}, 'Headers'), h('dd', {}, r.headers.length ? r.headers.map(([k, v]) => `${k}: ${v}`).join('\n') : '-'),
        h('dt', {}, 'Body'), h('dd', {}, bodyDesc),
        r.auth ? [h('dt', {}, 'Basic auth'), h('dd', {}, `${r.auth.user}:${'•'.repeat(Math.min(8, r.auth.pass.length))}`)] : null,
        (r.follow || r.insecure || r.compressed || r.timeout) ? [h('dt', {}, 'Options'), h('dd', {}, [r.follow && 'follow redirects', r.insecure && 'skip TLS verification', r.compressed && 'compressed', r.timeout && `timeout ${r.timeout}s`].filter(Boolean).join(', '))] : null)));
    } catch (e) { out.set(''); err.show(e.message); }
  }
  root.append(h('div', { class: 'd2-stack' },
    card(inp.el, h('div', { class: 'd2-fields' }, field('Convert to', select(TARGETS.map((t) => [t[0], t[1]]), st.target, (v) => { st.target = v; run(); }))),
      muted('Tip: in your browser\'s developer tools, right-click a request in the Network tab and choose "Copy as cURL".')),
    err.el, warn,
    h('div', { class: 'dv-split' }, out.el, card(h('h3', {}, 'What the command sends'), summary))));
  summary.style.whiteSpace = 'pre-wrap';
  inp.set(SAMPLE);
}
