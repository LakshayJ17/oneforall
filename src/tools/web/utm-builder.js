// UTM Link Builder: single, bulk (CSV in/out) and parser.
import QRCode from 'qrcode';
import { h, field, select, input, checkbox, button, icon, download } from '../../ui.js';
import { card, tabs, textarea, debounce, copyButton, saved, save, kids, fmt } from './_web-common.js';
import { buildUtm, parseUtm, stripTracking, lint, cleanValue, CHANNEL_PRESETS, UTM_KEYS } from './_web-utm.mjs';
import { parseCSV, detectDelimiter, escapeCell } from '../utils/_utils-csv.js';

const KEY = 'ofa-web-utm';
const LABELS = { utm_source: ['Source', 'google, newsletter, facebook'], utm_medium: ['Medium', 'cpc, email, social'], utm_campaign: ['Campaign', 'spring_sale'], utm_term: ['Term (paid keywords)', 'running shoes'], utm_content: ['Content (which ad or link)', 'header_banner'], utm_id: ['Campaign ID', 'abc123'] };

export async function mount(root) {
  const st = saved(KEY, { url: '', p: {}, lowercase: true, spaces: 'underscore' });
  const opts = () => ({ lowercase: st.lowercase, spaces: st.spaces });
  // ---------- single
  const outIn = h('textarea', { class: 'textarea', readonly: true, rows: 3, style: { minHeight: '84px' }, 'aria-label': 'Tagged URL' });
  const msgs = h('div', { class: 'wb-msgs' });
  const qrBox = h('div', { class: 'wb-row' });
  let current = '';
  const fields = {};
  const update = debounce(() => {
    save(KEY, st);
    qrBox.replaceChildren();
    const cleaned = Object.fromEntries(UTM_KEYS.map((k) => [k, cleanValue(st.p[k] || '', opts())]));
    if (!st.url.trim()) { current = ''; outIn.value = ''; msgs.replaceChildren(); return; }
    try {
      current = buildUtm(st.url, st.p, opts()); outIn.value = current;
      const w = lint(cleaned);
      msgs.replaceChildren(...w.map((m) => h('div', { class: 'wb-msg warn' }, icon('TriangleAlert', 16), h('span', {}, m))), ...(current.length > 2000 ? [h('div', { class: 'wb-msg warn' }, icon('TriangleAlert', 16), h('span', {}, `The link is ${current.length} characters long; some tools cut links at about 2,000.`))] : []));
    } catch (e) { current = ''; outIn.value = ''; msgs.replaceChildren(h('div', { class: 'wb-msg err' }, icon('CircleX', 16), h('span', {}, e.message))); }
  }, 100);
  const showQr = async () => {
    if (!current) return;
    const canvas = h('canvas', { 'aria-label': 'QR code for the tagged link' });
    await QRCode.toCanvas(canvas, current, { width: 220, margin: 2, errorCorrectionLevel: 'M' });
    qrBox.replaceChildren(canvas, button('Download PNG', () => canvas.toBlob((b) => download(b, 'utm-link-qr.png')), { variant: 'secondary', iconName: 'Download' }));
  };
  const single = () => h('div', { class: 'wb-two' },
    card('Link',
      field('Page URL', input({ type: 'url', value: st.url, placeholder: 'https://example.com/landing-page', oninput: (e) => { st.url = e.target.value; update(); } })),
      field('Channel preset', select([['', 'Choose...'], ...Object.keys(CHANNEL_PRESETS).map((k) => [k, k])], '', (k) => { if (!k) return; Object.assign(st.p, CHANNEL_PRESETS[k]); for (const [f, v] of Object.entries(CHANNEL_PRESETS[k])) fields[f].value = v; update(); })),
      h('div', { class: 'wb-grid' }, UTM_KEYS.map((k) => { fields[k] = input({ value: st.p[k] || '', placeholder: LABELS[k][1], oninput: (e) => { st.p[k] = e.target.value; update(); } }); return field(h('span', {}, LABELS[k][0], k === 'utm_source' ? h('span', { class: 'wb-req' }, ' *') : null, h('span', { class: 'field-hint' }, `  ${k}`)), fields[k]); })),
      h('div', { class: 'wb-row' }, checkbox('Lowercase values', st.lowercase, (v) => { st.lowercase = v; update(); }),
        h('label', { class: 'check' }, h('span', {}, 'Spaces become'), select([['underscore', '_ underscore'], ['dash', '- dash'], ['plus', '+ plus'], ['encode', '%20']], st.spaces, (v) => { st.spaces = v; update(); })))),
    card('Tagged link', outIn, h('div', { class: 'wb-row' }, copyButton(() => current, { label: 'Copy link', variant: 'primary' }), button('QR code', showQr, { variant: 'secondary', iconName: 'QrCode' }), button('Clear', () => { st.url = ''; st.p = {}; save(KEY, st); root.replaceChildren(); mount(root); }, { variant: 'ghost', iconName: 'RotateCcw' })), qrBox, msgs,
      h('p', { class: 'dv-muted' }, 'Parameters already on the URL are kept, existing UTM values are replaced, and everything goes before any #fragment.')));

  // ---------- bulk
  const bTa = textarea({ class: 'textarea dv-ta', placeholder: 'url,source,medium,campaign,term,content\nhttps://example.com/a,newsletter,email,spring sale,,header\nhttps://example.com/b,facebook,social,spring sale', 'aria-label': 'Bulk rows' });
  const bOut = h('div', { class: 'wb-stack' });
  let bCsv = '';
  const runBulk = () => {
    const text = bTa.value.trim();
    if (!text) { bOut.replaceChildren(); return; }
    const delim = detectDelimiter(text); const rows = parseCSV(text, delim);
    const first = rows[0].map((c) => c.trim().toLowerCase().replace(/^utm_/, ''));
    const hasHead = first.includes('url') || first.includes('source');
    const cols = hasHead ? first : ['url', 'source', 'medium', 'campaign', 'term', 'content', 'id'];
    const map = { url: 'url', link: 'url', source: 'utm_source', medium: 'utm_medium', campaign: 'utm_campaign', name: 'utm_campaign', term: 'utm_term', content: 'utm_content', id: 'utm_id' };
    const res = []; let bad = 0;
    for (const r of rows.slice(hasHead ? 1 : 0)) {
      if (!r.some((c) => c.trim())) continue;
      const o = {}; cols.forEach((c, i) => { if (map[c]) o[map[c]] = (r[i] || '').trim(); });
      const { url, ...p } = o;
      try { res.push({ url, out: buildUtm(url || '', p, opts()), err: '' }); } catch (e) { bad++; res.push({ url, out: '', err: e.message }); }
    }
    bCsv = 'url,tagged_url\r\n' + res.map((r) => `${escapeCell(r.url || '', ',')},${escapeCell(r.out || `ERROR: ${r.err}`, ',')}`).join('\r\n') + '\r\n';
    bOut.replaceChildren(
      h('div', { class: 'wb-row' }, h('strong', { 'data-bulk': res.length - bad }, `${fmt(res.length - bad)} link${res.length - bad === 1 ? '' : 's'} built${bad ? `, ${bad} failed` : ''}`),
        button('Download CSV', () => download(new Blob([bCsv], { type: 'text/csv' }), 'utm-links.csv'), { variant: 'primary', iconName: 'Download' }), copyButton(() => res.filter((r) => r.out).map((r) => r.out).join('\n'), { label: 'Copy links' })),
      h('div', { class: 'wb-scroll', style: { maxHeight: '360px', overflowY: 'auto' } }, h('table', { class: 'dv-table' }, h('tbody', {}, res.slice(0, 300).map((r) => h('tr', {}, h('td', { class: 'dv-mono' }, r.out || h('span', { class: 'dv-err' }, `${r.url || '(empty)'}: ${r.err}`))))))));
  };
  bTa.addEventListener('input', debounce(runBulk, 250));
  const bOpen = h('input', { type: 'file', accept: '.csv,.tsv,.txt,text/csv', hidden: true, onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { bTa.value = await f.text(); runBulk(); } } });

  // ---------- parse
  const pIn = h('textarea', { class: 'textarea', rows: 3, style: { minHeight: '84px' }, placeholder: 'Paste a link with tracking parameters...', 'aria-label': 'URL to parse' });
  const pOut = h('div', { class: 'wb-stack' });
  const runParse = () => {
    const v = pIn.value.trim();
    if (!v) { pOut.replaceChildren(); return; }
    try {
      const r = parseUtm(v); const clean = stripTracking(v);
      const row = (k, val, kind) => h('tr', {}, h('td', { class: 'dv-mono' }, k), h('td', {}, val), h('td', {}, kind));
      pOut.replaceChildren(...kids(
        h('div', { class: 'wb-scroll' }, h('table', { class: 'dv-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Parameter'), h('th', {}, 'Value'), h('th', {}, 'Kind'))),
          h('tbody', {}, row('(page)', r.base, ''), ...Object.entries(r.utm).map(([k, x]) => row(k, x, 'UTM')), ...Object.entries(r.tracking).map(([k, x]) => row(k, x, 'Click / tracking ID')), ...r.other.map(([k, x]) => row(k, x, 'Other')), r.hash ? row('#', r.hash.slice(1), 'Fragment') : null))),
        field('Clean link (tracking removed)', h('textarea', { class: 'textarea', readonly: true, rows: 2, style: { minHeight: '60px' }, value: clean, 'data-clean': '1' })),
        h('div', { class: 'wb-row' }, copyButton(() => clean, { label: 'Copy clean link' }), button('Edit in builder', () => { st.url = clean; st.p = { ...r.utm }; save(KEY, st); root.replaceChildren(); mount(root); }, { variant: 'ghost', iconName: 'Pencil' }))));
    } catch (e) { pOut.replaceChildren(h('div', { class: 'wb-msg err' }, icon('CircleX', 16), h('span', {}, e.message))); }
  };
  pIn.addEventListener('input', debounce(runParse, 150));

  root.append(tabs([
    ['one', 'Build a link', single],
    ['bulk', 'Bulk', () => h('div', { class: 'wb-two' }, card('Rows (CSV or pasted from a spreadsheet)', bTa, h('div', { class: 'wb-row' }, button('Open CSV', () => bOpen.click(), { variant: 'ghost', iconName: 'FolderOpen' }), bOpen), h('p', { class: 'dv-muted' }, 'Columns: url, source, medium, campaign, term, content, id. A header row is optional. The lowercase and space settings from the first tab apply.')), card('Result', bOut))],
    ['parse', 'Parse & clean', () => h('div', { class: 'wb-stack' }, card('Link', pIn), card('Breakdown', pOut))],
  ]));
  update();
}
