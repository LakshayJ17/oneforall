import { h, input, button, field, select, formatBytes, segmented, checkbox, download, dropzone } from '../../ui.js';
import { card, muted, errorBox, kids } from './_dev2-common.js';
import { copyText } from './_dev-common.js';
import { HexDoc, parseHex, inspect, selectionAs, sniff } from './_dev2-hex.js';

const ROW = 22;

export async function mount(root) {
  let doc = null; let perRow = window.innerWidth < 640 ? 8 : 16; /* 16 columns do not fit a phone screen */ let sel = { a: -1, b: -1 }; let little = true; let editing = false; let nibble = 0; let found = { at: -1, len: 0 };
  let renderSeq = 0; let controller = null;
  const err = errorBox();
  const info = muted('');
  const drop = dropzone({ multiple: false, label: 'Choose any file to inspect', hint: 'Any size, including multi-GB files. Only the part you are looking at is read.', onFiles: (files) => files[0] && load(files[0]) });

  const virt = h('div', { class: 'd2-virt', tabindex: 0, 'aria-label': 'Hex view. Arrow keys move, type hex digits to edit when editing is on.' });
  const inner = h('div', { class: 'd2-virt-inner' });
  virt.append(inner);
  const inspEl = h('dl', { class: 'd2-kv' });
  const selInfo = h('div', { class: 'dv-mono' });
  const gotoIn = input({ placeholder: 'e.g. 0x1F40 or 8000', 'aria-label': 'Go to offset', style: { fontFamily: 'var(--mono)', maxWidth: '220px' } });
  const findIn = input({ placeholder: 'Text or hex bytes', 'aria-label': 'Search', style: { maxWidth: '240px' } });
  let findMode = 'text'; let caseless = true;
  const findInfo = h('span', { class: 'dv-muted' });
  const saveBtn = button('Save edited file', async () => { if (doc) download(await doc.toBlob(), doc.name.replace(/(\.[^.]*)?$/, (m) => `-edited${m}`)); }, { iconName: 'Download', disabled: true });
  const editBox = checkbox('Edit bytes (type hex digits over the selected byte)', false, (v) => { editing = v; virt.focus(); });
  const work = h('div', { class: 'd2-stack', hidden: true });

  async function load(f) {
    doc = new HexDoc(f, f.name); sel = { a: 0, b: 0 }; found = { at: -1, len: 0 }; err.clear(); saveBtn.disabled = true;
    const head = await doc.read(0, 32);
    const kind = sniff(head);
    info.textContent = `${f.name} · ${formatBytes(f.size)} (${f.size.toLocaleString()} bytes)${kind ? ` · looks like: ${kind}` : ''}`;
    work.hidden = false; virt.scrollTop = 0; layout(); render(); updateSide();
  }
  const rows = () => (doc ? Math.ceil(doc.size / perRow) || 1 : 0);
  const MAXH = 8e6; // browsers cap element height; scale very large files
  let scale = 1;
  function layout() { const full = rows() * ROW; scale = full > MAXH ? full / MAXH : 1; inner.style.height = `${Math.min(full, MAXH)}px`; }
  // With scaling, map the scroll range linearly onto [0, last page] so the final rows stay reachable.
  const viewRows = () => Math.max(1, Math.floor((virt.clientHeight || 560) / ROW));
  const span = () => Math.max(1, rows() - viewRows());
  const maxScroll = () => Math.max(1, Math.min(rows() * ROW, MAXH) - (virt.clientHeight || 560));
  const firstRow = () => (scale === 1 ? Math.floor(virt.scrollTop / ROW) : Math.min(span(), Math.round((virt.scrollTop / maxScroll()) * span())));
  const topForRow = (r) => (scale === 1 ? r * ROW : (Math.max(0, r) / span()) * maxScroll());
  const hex2 = (x) => x.toString(16).padStart(2, '0').toUpperCase();
  const offW = () => Math.max(8, doc.size.toString(16).length);
  const lo = () => Math.min(sel.a, sel.b); const hi = () => Math.max(sel.a, sel.b);

  async function render() {
    if (!doc) return;
    const mine = ++renderSeq;
    const n = Math.ceil((virt.clientHeight || 560) / ROW) + 2;
    const r0 = firstRow();
    const start = r0 * perRow;
    const bytes = await doc.read(start, n * perRow);
    if (mine !== renderSeq) return;
    const out = [];
    for (let r = 0; r < n; r++) {
      const off = start + r * perRow;
      if (off >= doc.size) break;
      const hx = []; const as = [];
      for (let c = 0; c < perRow; c++) {
        const o = off + c; const i = r * perRow + c;
        if (o >= doc.size) { hx.push('   '); continue; }
        const v = bytes[i];
        const cls = ['d2-hex-b', o >= lo() && o <= hi() ? 'sel' : '', doc.isModified(o) ? 'mod' : '', found.at >= 0 && o >= found.at && o < found.at + found.len ? 'found' : ''].filter(Boolean).join(' ');
        hx.push(h('span', { class: cls, 'data-o': o }, hex2(v)), c === 7 && perRow === 16 ? '  ' : ' ');
        as.push(h('span', { class: `d2-hex-a${o >= lo() && o <= hi() ? ' sel' : ''}`, 'data-o': o }, v >= 32 && v < 127 ? String.fromCharCode(v) : '.'));
      }
      out.push(h('div', { class: 'd2-virt-row' }, h('span', { class: 'd2-hex-off' }, off.toString(16).toUpperCase().padStart(offW(), '0')), '  ', ...hx, ' ', ...as));
    }
    // rows are positioned relative to the current scroll position so scaling never misplaces them
    out.forEach((row, k) => { row.style.top = `${virt.scrollTop + k * ROW - (scale === 1 ? virt.scrollTop % ROW : 0)}px`; });
    inner.replaceChildren(...out);
  }
  virt.addEventListener('scroll', () => requestAnimationFrame(render));
  let dragging = false;
  virt.addEventListener('mousedown', (e) => { const t = e.target.closest('[data-o]'); if (!t) return; const o = Number(t.dataset.o); if (e.shiftKey && sel.a >= 0) sel.b = o; else sel = { a: o, b: o }; dragging = true; nibble = 0; render(); updateSide(); });
  virt.addEventListener('mouseover', (e) => { if (!dragging) return; const t = e.target.closest('[data-o]'); if (t) { sel.b = Number(t.dataset.o); render(); updateSide(); } });
  window.addEventListener('mouseup', () => { dragging = false; });
  function moveTo(o, extend) {
    o = Math.max(0, Math.min(doc.size - 1, o));
    if (extend) sel.b = o; else sel = { a: o, b: o };
    nibble = 0;
    const row = Math.floor(o / perRow); const f = firstRow();
    if (row < f) virt.scrollTop = topForRow(row); else if (row > f + viewRows() - 2) virt.scrollTop = topForRow(row - viewRows() + 2);
    render(); updateSide();
  }
  virt.addEventListener('keydown', (e) => {
    if (!doc) return;
    const cur = sel.b;
    const mv = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: perRow, ArrowUp: -perRow, PageDown: perRow * 20, PageUp: -perRow * 20 }[e.key];
    if (mv) { e.preventDefault(); moveTo(cur + mv, e.shiftKey); return; }
    if (e.key === 'Home') { e.preventDefault(); moveTo(e.ctrlKey || e.metaKey ? 0 : cur - (cur % perRow), e.shiftKey); return; }
    if (e.key === 'End') { e.preventDefault(); moveTo(e.ctrlKey || e.metaKey ? doc.size - 1 : cur - (cur % perRow) + perRow - 1, e.shiftKey); return; }
    if (editing && /^[0-9a-fA-F]$/.test(e.key) && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      doc.read(cur, 1).then(([v]) => {
        const d = parseInt(e.key, 16);
        doc.setByte(cur, nibble === 0 ? (d << 4) | (v & 0x0f) : (v & 0xf0) | d);
        saveBtn.disabled = false;
        if (nibble === 0) { nibble = 1; render(); updateSide(); } else moveTo(cur + 1);
      });
    }
  });
  async function updateSide() {
    if (!doc || sel.a < 0) return;
    const a = lo(); const b = hi(); const len = b - a + 1;
    selInfo.textContent = `Offset 0x${a.toString(16).toUpperCase()} (${a.toLocaleString()})${len > 1 ? ` · ${len.toLocaleString()} bytes selected (to 0x${b.toString(16).toUpperCase()})` : ''}${doc.patches.size ? ` · ${doc.patches.size.toLocaleString()} byte${doc.patches.size > 1 ? 's' : ''} edited` : ''}`;
    const bytes = await doc.read(a, 8);
    inspEl.replaceChildren(...inspect(bytes, little).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
  }
  function gotoOffset() {
    if (!doc) return;
    const t = gotoIn.value.trim();
    let o = /^0x/i.test(t) || /[a-f]/i.test(t) ? parseInt(t.replace(/^0x/i, ''), 16) : Number(t.replace(/[,_\s]/g, ''));
    if (!Number.isFinite(o) || o < 0) { err.show('Enter an offset like 8000 or 0x1F40.'); return; }
    if (o >= doc.size) { err.show(`The file is only ${doc.size.toLocaleString()} bytes long.`); return; }
    err.clear(); virt.scrollTop = topForRow(Math.floor(o / perRow)); moveTo(o);
  }
  gotoIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') gotoOffset(); });
  async function find(dir = 1) {
    if (!doc) return;
    let needle;
    try { needle = findMode === 'hex' ? parseHex(findIn.value) : new TextEncoder().encode(findIn.value); } catch (e) { err.show(e.message); return; }
    if (!needle.length) return;
    err.clear(); if (controller) controller.abort(); controller = new AbortController();
    findInfo.textContent = 'Searching...';
    try {
      const from = found.at >= 0 ? found.at + dir : (sel.a >= 0 ? lo() : 0);
      const at = await doc.find(needle, Math.max(0, from), { signal: controller.signal, caseless: findMode === 'text' && caseless, onProgress: (p) => { findInfo.textContent = `Searching... ${Math.round(p * 100)}%`; } });
      if (at < 0) { findInfo.textContent = 'Not found'; found = { at: -1, len: 0 }; render(); return; }
      found = { at, len: needle.length }; findInfo.textContent = `Found at 0x${at.toString(16).toUpperCase()} (${at.toLocaleString()})`;
      virt.scrollTop = topForRow(Math.floor(at / perRow) - 3); sel = { a: at, b: at + needle.length - 1 }; render(); updateSide();
    } catch (e) { if (e.name !== 'AbortError') err.show(e.message); }
  }
  findIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') find(1); });
  const copyAs = async (kind, btn) => {
    if (!doc || sel.a < 0) return;
    const len = hi() - lo() + 1;
    if (len > 16 * 1024 * 1024) { err.show('Select at most 16 MB to copy.'); return; }
    await copyText(selectionAs(await doc.read(lo(), len), kind));
    const t = btn.lastChild.textContent; btn.lastChild.textContent = 'Copied!'; setTimeout(() => { btn.lastChild.textContent = t; }, 1200);
  };
  const exportSel = async () => { if (!doc || sel.a < 0) return; download(new Blob([(await doc.toBlob()).slice(lo(), hi() + 1)]), `${doc.name}-0x${lo().toString(16)}-${hi() - lo() + 1}bytes.bin`); };

  work.append(
    card(h('div', { class: 'd2-row' }, field('Go to offset', gotoIn), button('Go', gotoOffset, { variant: 'secondary' }),
      field('Bytes per row', select([['8', '8'], ['16', '16'], ['24', '24'], ['32', '32']], String(perRow), (v) => { const top = firstRow() * perRow; perRow = Number(v); layout(); virt.scrollTop = topForRow(Math.floor(top / perRow)); render(); }))),
    h('div', { class: 'd2-row' }, findIn, segmented([['text', 'Text'], ['hex', 'Hex']], 'text', (v) => { findMode = v; }), checkbox('Ignore case', true, (v) => { caseless = v; }),
      button('Find next', () => find(1), { variant: 'secondary', iconName: 'Search' }), findInfo), err.el),
    virt, selInfo,
    h('div', { class: 'dv-split' },
      card(h('div', { class: 'd2-row' }, h('h3', { class: 'd2-grow' }, 'Data inspector'), segmented([['le', 'Little-endian'], ['be', 'Big-endian']], 'le', (v) => { little = v === 'le'; updateSide(); })), inspEl),
      card(h('h3', {}, 'Selection'), h('div', { class: 'd2-row' }, ...['hex', 'c', 'base64', 'text'].map((k) => { const b = button({ hex: 'Copy as hex', c: 'Copy as C array', base64: 'Copy as Base64', text: 'Copy as text' }[k], () => copyAs(k, b), { variant: 'ghost', iconName: 'Copy' }); return b; }),
        button('Save selection', exportSel, { variant: 'ghost', iconName: 'Scissors' })),
      editBox, h('div', { class: 'd2-row' }, saveBtn, button('Undo all edits', () => { if (doc) { doc.patches.clear(); saveBtn.disabled = true; render(); updateSide(); } }, { variant: 'ghost', iconName: 'Undo2' })))));
  root.append(h('div', { class: 'd2-stack' }, drop, info, work));
  const ro = new ResizeObserver(() => render()); ro.observe(virt);
  void kids;
  return () => { ro.disconnect(); if (controller) controller.abort(); };
}
