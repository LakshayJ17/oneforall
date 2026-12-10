import { h, input, field, segmented, dropzone, formatBytes } from '../../ui.js';
import { card, muted, copyButton, debounce } from './_dev2-common.js';
import { msg, kvList } from './_ref-ui.js';
import { CATEGORIES, STATUS, searchStatus, statusByCode } from './_ref-http-status.js';
import { MIME_CATS, searchMime, typeForExt, extsForType, sniff, hexHead } from './_ref-mime.js';

const CAT_CLASS = { 1: 'info', 2: 'ok', 3: 'info', 4: 'warn', 5: 'bad' };

export async function mount(root) {
  // ---------------- status codes ----------------
  let cat = '';
  let current = statusByCode(404);
  const qIn = input({ type: 'search', placeholder: 'Search: 404, 4xx, redirect, rate limit', 'aria-label': 'Search status codes', autocomplete: 'off' });
  const catSel = segmented([['', 'All'], ...CATEGORIES.map(([c]) => [c, `${c}xx`])], '', (v) => { cat = v; renderList(); });
  catSel.classList.add('rf-seg');
  const listEl = h('div', { class: 'rf-codes', role: 'list' });
  const detailEl = h('div', { class: 'dv-card rf-detail', 'aria-live': 'polite' });
  const countEl = h('div', { class: 'dv-muted' });

  function renderList() {
    const hits = searchStatus(qIn.value, cat);
    countEl.textContent = `${hits.length} of ${STATUS.length} codes`;
    listEl.replaceChildren(...(hits.length ? hits.map((s) => h('button', { type: 'button', role: 'listitem', class: `rf-code${current && current.code === s.code ? ' on' : ''}`, 'data-code': s.code, onclick: () => { current = s; renderList(); renderDetail(true); } },
      h('span', { class: `dv-badge ${CAT_CLASS[s.cat]}` }, String(s.code)), h('span', { class: 'rf-code-name' }, s.name))) : [muted('No status code matches.')]));
  }
  function renderDetail(scroll) {
    if (!current) { detailEl.replaceChildren(muted('Pick a code to see details.')); return; }
    const s = current;
    const catInfo = CATEGORIES.find((c) => c[0] === s.cat);
    detailEl.replaceChildren(
      h('div', { class: 'rf-row' }, h('span', { class: `dv-badge ${CAT_CLASS[s.cat]}`, style: { fontSize: '15px' } }, String(s.code)), h('h3', { class: 'rf-grow', style: { margin: 0 } }, s.name),
        copyButton(() => `${s.code} ${s.name}`, { class: 'btn btn-ghost btn-sm', variant: 'ghost' })),
      kvList([['Meaning', s.meaning], ['When to use', s.use], s.notes ? ['Caching and retries', s.notes] : null, ['Class', `${catInfo[1]}: ${catInfo[2]}`], ['Defined in', s.spec]]));
    if (scroll && matchMedia('(max-width: 900px)').matches) detailEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  qIn.addEventListener('input', debounce(() => {
    renderList();
    const exact = statusByCode(qIn.value.trim());
    if (exact) {
      current = exact;
      if (cat && cat !== exact.cat) catSel.querySelector('.seg').click(); // back to All so the code is listed
      renderDetail(); renderList();
    }
  }, 80));

  const statusPane = h('div', { class: 'rf-stack' },
    card(h('div', { class: 'rf-row' }, h('div', { class: 'rf-grow', style: { minWidth: '220px' } }, field('Search', qIn)), catSel), countEl),
    h('div', { class: 'rf-http' }, listEl, detailEl));

  // ---------------- MIME types ----------------
  let mcat = '';
  const mIn = input({ type: 'search', placeholder: '.webp or image/webp', 'aria-label': 'Search MIME types', autocomplete: 'off', spellcheck: 'false' });
  const mCatSel = h('select', { class: 'input', 'aria-label': 'MIME category', onchange: (e) => { mcat = e.target.value; renderMime(); } },
    h('option', { value: '' }, 'All categories'), MIME_CATS.map(([v, l]) => h('option', { value: v }, l)));
  const mBody = h('tbody');
  const mCount = h('div', { class: 'dv-muted' });
  const catName = Object.fromEntries(MIME_CATS);
  function renderMime() {
    const hits = searchMime(mIn.value, mcat);
    mCount.textContent = `${hits.length} entr${hits.length === 1 ? 'y' : 'ies'}`;
    mBody.replaceChildren(...(hits.length ? hits.map((m) => h('tr', { 'data-ext': m.ext }, h('td', { class: 'dv-mono' }, `.${m.ext}`), h('td', { class: 'dv-mono' }, m.type), h('td', { class: 'rf-hide-sm' }, catName[m.cat])))
      : [h('tr', {}, h('td', { colspan: 3 }, muted('No match. Try an extension like .heic or a type like video/.')))]));
  }
  mIn.addEventListener('input', debounce(renderMime, 80));

  const fileOut = h('div', { class: 'rf-stack' });
  async function checkFile(f) {
    const head = new Uint8Array(await f.slice(0, 64).arrayBuffer());
    const byExt = typeForExt(f.name.includes('.') ? f.name : '');
    const magic = sniff(head);
    const items = [];
    const extOk = magic && byExt && (magic.type === byExt.type || extsForType(magic.type).includes(byExt.ext) || (magic.type === 'application/zip' && ['docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'epub', 'jar', 'apk', 'kmz', 'usdz', 'xpi', 'zip', 'pages', 'numbers', 'key'].includes(byExt.ext)) || (magic.type === 'video/webm' && ['mkv', 'weba'].includes(byExt.ext)) || (magic.type === 'audio/ogg' && ['ogv', 'opus', 'oga'].includes(byExt.ext)) || (magic.type === 'video/mp4' && ['m4v', 'm4a', 'mov'].includes(byExt.ext)) || (magic.type === 'application/gzip' && byExt.ext === 'tgz'));
    if (magic && byExt && !extOk) items.push(msg('warn', `The extension says ${byExt.type}, but the content looks like ${magic.name}. The file may be misnamed.`));
    else if (magic && byExt) items.push(msg('ok', 'The extension matches the file content.'));
    else if (!magic) items.push(msg('info', 'The first bytes do not match any signature this tool knows. Text formats (CSV, JSON, HTML, SVG) have no magic bytes.'));
    fileOut.replaceChildren(kvList([
      ['File', `${f.name} (${formatBytes(f.size)})`],
      ['Browser reports', f.type || '(empty: the browser did not recognise the extension)'],
      ['By extension', byExt ? `${byExt.type} (.${byExt.ext})` : 'Unknown extension'],
      ['By magic bytes', magic ? `${magic.type}: ${magic.name}` : 'No known signature'],
      ['First bytes', h('span', { class: 'rf-mono' }, hexHead(head, 16) || '(empty file)')],
    ]), ...items);
    fileOut.dataset.magic = magic ? magic.type : '';
  }
  const dz = dropzone({ label: 'Check a file', hint: 'Reads only the first 64 bytes, on your device.', onFiles: ([f]) => checkFile(f), compact: false });

  const mimePane = h('div', { class: 'rf-stack' },
    h('div', { class: 'dv-split' },
      card(h('h3', {}, 'Look up'), h('div', { class: 'd2-fields' }, field('Extension or MIME type', mIn), field('Category', mCatSel)), mCount,
        h('div', { class: 'rf-table-wrap rf-mime-wrap' }, h('table', { class: 'dv-table rf-mime' }, h('thead', {}, h('tr', {}, h('th', {}, 'Extension'), h('th', {}, 'MIME type'), h('th', { class: 'rf-hide-sm' }, 'Category'))), mBody))),
      card(h('h3', {}, 'Check a file'), muted('Compare the type your browser reports, the type implied by the extension, and the type found in the first bytes (magic number).'), dz, fileOut)));

  // ---------------- tabs ----------------
  const panes = { status: statusPane, mime: mimePane };
  const host = h('div');
  const tabs = segmented([['status', 'Status codes'], ['mime', 'MIME types']], 'status', (v) => { host.replaceChildren(panes[v]); });
  tabs.classList.add('rf-tabs');
  host.append(statusPane);
  root.append(h('div', { class: 'rf-stack' }, tabs, host));
  renderList(); renderDetail(); renderMime();
}
