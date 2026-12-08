// MBOX Viewer & Extractor: index a mailbox export of any size by streaming it in slices, then browse, search and export.
import { h, button, select, input, checkbox, dropzone, results, createStatus, errorMessage, formatBytes, uniqueNamer, download } from '../../ui.js';
import { safeName, yieldUI, virtualList, toCsv, fmtInt, statGrid, put } from './_files-common.js';
import { parseEml, mailView, mailExports, fmtAddr } from './_files-mail.js';

const CHUNK = 8 * 1024 * 1024;
const HEAD_MAX = 48 * 1024;
const td = (enc) => { try { return new TextDecoder(enc); } catch { return new TextDecoder('windows-1252'); } };

/** Decode RFC 2047 encoded words (=?charset?B/Q?...?=). */
export function decodeWords(s) {
  return s.replace(/(=\?[^?\s]+\?[bBqQ]\?[^?\s]*\?=)(\s+(?==\?[^?\s]+\?[bBqQ]\?))?/g, (m, w) => {
    const p = w.split('?'); const cs = p[1].split('*')[0]; let bytes;
    try {
      if (p[2].toUpperCase() === 'B') { const b = atob(p[3].replace(/[^A-Za-z0-9+/=]/g, '')); bytes = Uint8Array.from(b, (c) => c.charCodeAt(0)); } else { const q = p[3].replace(/_/g, ' ').replace(/=([0-9A-Fa-f]{2})/g, (x, hx) => String.fromCharCode(parseInt(hx, 16))); bytes = Uint8Array.from(q, (c) => c.charCodeAt(0)); }
      return td(cs).decode(bytes);
    } catch { return w; }
  });
}
function headerText(bytes) { try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); } }
/** Parse a raw header block into the fields the list needs. */
export function quickHeaders(bytes) {
  let end = bytes.length;
  for (let i = 0; i < bytes.length - 1; i++) { if (bytes[i] === 10 && (bytes[i + 1] === 10 || (bytes[i + 1] === 13 && bytes[i + 2] === 10))) { end = i; break; } }
  const txt = headerText(bytes.subarray(0, end)).replace(/\r?\n[ \t]+/g, ' ');
  const get = (k) => { const m = txt.match(new RegExp(`^${k}:[ \\t]*(.*)$`, 'mi')); return m ? decodeWords(m[1].trim()) : ''; };
  const d = get('Date'); let date = d ? new Date(d.replace(/\s*\([^)]*\)\s*$/, '')) : null; if (date && Number.isNaN(+date)) date = null;
  const ct = get('Content-Type');
  return { subject: get('Subject'), from: get('From'), to: get('To'), date, labels: get('X-Gmail-Labels'), att: /multipart\/mixed/i.test(ct), id: get('Message-ID') };
}

const isFromLine = (line, strict) => (strict ? /^From \S+.*\d{1,2}:\d{2}/.test(line) || /^From \S+\s*$/.test(line) || /^From \S+ +\w{3} \w{3}/.test(line) : /^From /.test(line));

/** Stream the file and return message boundaries: [{ start, bodyStart, end }]. */
export async function indexMbox(file, { onProgress, signal, strict = true } = {}) {
  const starts = []; let pos = 0; let prevBlank = true; let carry = new Uint8Array(0); let carryPos = 0;
  while (pos < file.size) {
    if (signal && signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    const buf = new Uint8Array(await file.slice(pos, pos + CHUNK).arrayBuffer());
    let data = buf; let base = pos;
    if (carry.length) { data = new Uint8Array(carry.length + buf.length); data.set(carry); data.set(buf, carry.length); base = carryPos; }
    let ls = 0; const last = pos + buf.length >= file.size;
    while (ls < data.length) {
      let le = data.indexOf(10, ls);
      if (le === -1) { if (!last) break; le = data.length; }
      // line = data[ls, le)
      const blank = le === ls || (le === ls + 1 && data[ls] === 13);
      if (prevBlank && data[ls] === 70 && data[ls + 1] === 114 && data[ls + 2] === 111 && data[ls + 3] === 109 && data[ls + 4] === 32) {
        let s = ''; for (let k = ls; k < Math.min(le, ls + 200); k++) s += String.fromCharCode(data[k]);
        if (isFromLine(s.replace(/\r$/, ''), strict)) starts.push({ start: base + ls, bodyStart: base + Math.min(le + 1, data.length) });
      }
      prevBlank = blank; ls = le + 1;
    }
    if (ls < data.length) { carry = data.slice(ls); carryPos = base + ls; } else carry = new Uint8Array(0);
    pos += buf.length;
    if (onProgress) onProgress(pos / file.size, starts.length);
    await yieldUI();
  }
  for (let i = 0; i < starts.length; i++) starts[i].end = i + 1 < starts.length ? starts[i + 1].start : file.size;
  return starts;
}

/** Bytes of one message without the "From " separator line and with ">From " un-escaped. */
export async function messageBytes(file, m) {
  const u8 = new Uint8Array(await file.slice(m.bodyStart, m.end).arrayBuffer());
  // un-escape lines that begin with ">From " (mboxrd also uses ">>From ")
  let hits = 0;
  for (let i = 0; i < u8.length - 6; i++) if ((i === 0 || u8[i - 1] === 10) && u8[i] === 62) { let j = i; while (u8[j] === 62) j++; if (u8[j] === 70 && u8[j + 1] === 114 && u8[j + 2] === 111 && u8[j + 3] === 109 && u8[j + 4] === 32) hits++; }
  let endTrim = u8.length; while (endTrim > 0 && (u8[endTrim - 1] === 10 || u8[endTrim - 1] === 13)) endTrim--;
  if (!hits) return u8.subarray(0, Math.min(u8.length, endTrim + 2));
  const out = new Uint8Array(u8.length); let o = 0;
  for (let i = 0; i < endTrim; i++) {
    if ((i === 0 || u8[i - 1] === 10) && u8[i] === 62) { let j = i; while (u8[j] === 62) j++; if (u8[j] === 70 && u8[j + 1] === 114 && u8[j + 2] === 111 && u8[j + 3] === 109 && u8[j + 4] === 32) continue; }
    out[o++] = u8[i];
  }
  out[o++] = 13; out[o++] = 10;
  return out.subarray(0, o);
}

async function readHeaders(file, idx, { onProgress, signal }) {
  // read header blocks in large slices so a mailbox with 100,000 messages needs only a few hundred reads
  let i = 0;
  while (i < idx.length) {
    if (signal && signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    const base = idx[i].bodyStart; const buf = new Uint8Array(await file.slice(base, base + CHUNK).arrayBuffer());
    let n = 0;
    while (i < idx.length && idx[i].bodyStart >= base && (idx[i].bodyStart - base + Math.min(HEAD_MAX, idx[i].end - idx[i].bodyStart) <= buf.length)) {
      const m = idx[i]; const o = m.bodyStart - base;
      Object.assign(m, quickHeaders(buf.subarray(o, o + Math.min(HEAD_MAX, m.end - m.bodyStart)))); m.size = m.end - m.bodyStart; i++; n++;
    }
    if (!n) { const m = idx[i]; Object.assign(m, quickHeaders(new Uint8Array(await file.slice(m.bodyStart, m.bodyStart + Math.min(HEAD_MAX, m.end - m.bodyStart)).arrayBuffer()))); m.size = m.end - m.bodyStart; i++; }
    if (onProgress) onProgress(i / idx.length);
    await yieldUI();
  }
}

const shortDate = (d) => (d ? d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const fromName = (s) => (s.match(/^\s*"?([^"<]+?)"?\s*</) || [])[1] || s.replace(/[<>]/g, '');

export async function mount(root) {
  const status = createStatus();
  const main = h('div', { class: 'fx-wrap' }); const out = h('div', {});
  let file = null; let idx = []; let view = []; let sel = -1; let ctl = null;
  const f = { q: '', body: false, label: '', att: false, sort: 'new' };
  let bodyHits = null; // Set of indexes matched by a body search

  // accept anything: Thunderbird and Apple Mail mailboxes often have no file extension
  const dz = dropzone({ accept: '*', multiple: false, label: 'Drop an MBOX mailbox file', hint: 'Google Takeout, Thunderbird and Apple Mail exports. Large mailboxes are read in slices, so files of several GB work.', onFiles: ([x]) => open(x) });
  const reset = () => { if (ctl) ctl.abort(); file = null; idx = []; view = []; sel = -1; bodyHits = null; out.replaceChildren(); status.clear(); put(main, dz); };

  async function open(x) {
    file = x; ctl = new AbortController(); out.replaceChildren();
    const cancel = button('Cancel', () => ctl.abort(), { variant: 'ghost' });
    put(main, h('div', { class: 'fx-panel fx-row' }, h('strong', { class: 'fx-grow' }, `${x.name} · ${formatBytes(x.size)}`), cancel));
    try {
      const t0 = performance.now();
      idx = await indexMbox(x, { signal: ctl.signal, onProgress: (p, n) => status.progress(p * 0.7, `Scanning mailbox... ${fmtInt(n)} messages found`) });
      if (!idx.length) idx = await indexMbox(x, { signal: ctl.signal, strict: false, onProgress: (p, n) => status.progress(p * 0.7, `Scanning mailbox... ${fmtInt(n)} messages found`) });
      if (!idx.length) throw new Error('No messages were found. An MBOX file is a text file in which every message starts with a line beginning "From ". For a single saved e-mail use the Email Viewer.');
      await readHeaders(x, idx, { signal: ctl.signal, onProgress: (p) => status.progress(0.7 + p * 0.3, `Reading headers... ${Math.round(p * 100)}%`) });
      idx.forEach((m, i) => { m.n = i; m.hay = `${m.subject}\n${m.from}\n${m.to}`.toLowerCase(); });
      status.success(`Indexed ${fmtInt(idx.length)} messages in ${((performance.now() - t0) / 1000).toFixed(1)} s.`);
      render();
    } catch (e) { if (e.name === 'AbortError') reset(); else { status.error(errorMessage(e)); put(main, dz); } }
  }

  const applyFilter = () => {
    const q = f.q.trim().toLowerCase(); const terms = q.split(/\s+/).filter(Boolean);
    view = idx.filter((m) => (!f.att || m.att) && (!f.label || m.labels.split(',').map((s) => s.trim()).includes(f.label)) && (f.body && bodyHits ? bodyHits.has(m.n) : terms.every((t) => m.hay.includes(t))));
    const key = (m) => (m.date ? +m.date : 0);
    if (f.sort === 'new') view.sort((a, b) => key(b) - key(a)); else if (f.sort === 'old') view.sort((a, b) => key(a) - key(b)); else if (f.sort === 'big') view.sort((a, b) => b.size - a.size);
  };

  async function searchBodies() {
    const q = f.q.trim().toLowerCase(); if (!q) { bodyHits = null; return; }
    ctl = new AbortController(); const hits = new Set(); const terms = q.split(/\s+/);
    const cancel = button('Stop', () => ctl.abort(), { variant: 'ghost' });
    status.el.after(cancel);
    try {
      for (const [i, m] of idx.entries()) {
        if (ctl.signal.aborted) break;
        let hay = m.hay;
        if (!terms.every((t) => hay.includes(t))) { try { const mail = await parseEml(await messageBytes(file, m)); hay += `\n${(mail.text || '').toLowerCase()}\n${(mail.html || '').replace(/<[^>]+>/g, ' ').toLowerCase()}\n${mail.attachments.map((a) => a.name.toLowerCase()).join('\n')}`; } catch { /* unreadable message: headers only */ } }
        if (terms.every((t) => hay.includes(t))) hits.add(m.n);
        if (i % 25 === 0) { status.progress(i / idx.length, `Searching message text... ${fmtInt(i)} of ${fmtInt(idx.length)} (${fmtInt(hits.size)} found)`); await yieldUI(); }
      }
      bodyHits = hits; status.success(`${fmtInt(hits.size)} message${hits.size === 1 ? '' : 's'} contain "${f.q.trim()}"${ctl.signal.aborted ? ' (search stopped early)' : ''}.`);
    } finally { cancel.remove(); }
  }

  function render() {
    const labels = [...new Set(idx.flatMap((m) => (m.labels ? m.labels.split(',').map((s) => s.trim()).filter(Boolean) : [])))].sort();
    const pane = h('div', { class: 'fx-panel', style: { minWidth: '0' } }, h('p', { class: 'muted' }, 'Select a message to read it.'));
    const count = h('span', { class: 'small muted' });
    let list;
    const show = async (i) => {
      sel = i; list.refresh();
      const m = view[i]; if (!m) return;
      put(pane, h('p', { class: 'muted' }, 'Opening...'));
      try {
        const mail = await parseEml(await messageBytes(file, m));
        const stack = [{ mail, name: m.subject || 'message' }];
        const paint = () => {
          const top = stack[stack.length - 1]; const base = safeName(top.mail.subject || `message-${m.n + 1}`, 'message').slice(0, 80);
          const exp = async (kinds) => { try { status.busy('Converting...'); const r = await mailExports(top.mail, base, kinds); status.clear(); put(out, results(r, { title: 'Your file is ready' })); } catch (e) { status.error(errorMessage(e)); } };
          put(pane, 
            stack.length > 1 ? button('Back', () => { stack.pop(); paint(); }, { variant: 'ghost', iconName: 'ArrowLeft' }) : null,
            mailView(top.mail, { onOpen: (ml, name) => { stack.push({ mail: ml, name }); paint(); } }),
            h('div', { class: 'fx-row', style: { marginTop: '12px' } }, h('span', { class: 'small muted' }, 'Save this message:'),
              button('PDF', () => exp(['pdf']), { variant: 'secondary', iconName: 'FileText' }), button('EML', () => exp(['eml']), { variant: 'secondary', iconName: 'Mail' }), button('HTML', () => exp(['html']), { variant: 'secondary', iconName: 'FileCode' }), button('Text', () => exp(['txt']), { variant: 'secondary', iconName: 'FileType' })));
        };
        paint();
        if (matchMedia('(max-width: 760px)').matches) pane.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (e) { put(pane, h('div', { class: 'note warn' }, `This message could not be opened: ${errorMessage(e)}`)); }
    };
    const row = (i) => {
      const m = view[i];
      return h('button', { type: 'button', class: `fx-msg${i === sel ? ' active' : ''}`, onclick: () => show(i) },
        h('b', {}, `${m.att ? '📎 ' : ''}${m.subject || '(no subject)'}`), h('span', {}, `${fromName(m.from) || '(unknown sender)'} · ${shortDate(m.date)} · ${formatBytes(m.size)}`));
    };
    applyFilter();
    list = virtualList({ count: view.length, rowHeight: 50, height: 520, renderRow: row });
    const refresh = () => { applyFilter(); sel = -1; list.refresh(view.length); list.scrollTo(0); count.textContent = `${fmtInt(view.length)} of ${fmtInt(idx.length)} messages`; expLabel.textContent = `Export ${fmtInt(view.length)} listed message${view.length === 1 ? '' : 's'} as`; };
    let timer; const q = input({ type: 'search', placeholder: 'Search subject, sender, recipient...', value: f.q, oninput: (e) => { f.q = e.target.value; bodyHits = null; if (f.body) return; clearTimeout(timer); timer = setTimeout(refresh, 120); } });
    q.addEventListener('keydown', async (e) => { if (e.key === 'Enter' && f.body) { await searchBodies(); refresh(); } });
    const expLabel = h('span', {}); let expTo = 'eml';
    const dates = idx.filter((m) => m.date).map((m) => +m.date);
    const doExport = async () => {
      try {
        if (!view.length) throw new Error('No messages are listed. Clear the search first.');
        const base = safeName(file.name.replace(/\.[^.]+$/, ''), 'mailbox');
        if (expTo === 'csv') {
          const rows = [['Date', 'From', 'To', 'Subject', 'Labels', 'Size (bytes)', 'Has attachments', 'Message-ID'], ...view.map((m) => [m.date ? m.date.toISOString() : '', m.from, m.to, m.subject, m.labels, m.size, m.att ? 'yes' : 'no', m.id])];
          put(out, results([{ name: `${base}-messages.csv`, blob: new Blob(['﻿', toCsv(rows)], { type: 'text/csv;charset=utf-8' }), note: `${fmtInt(view.length)} rows` }], { title: 'Message list ready' })); return;
        }
        const total = view.reduce((s, m) => s + m.size, 0);
        if (expTo !== 'eml' && view.length > 500) throw new Error(`Converting ${fmtInt(view.length)} messages at once would take very long. Narrow the list to 500 or fewer with the search, or export them as EML.`);
        if (total > 1.5 * 1024 ** 3) throw new Error(`The listed messages are ${formatBytes(total)} in total, which is more than a browser can pack into one ZIP. Narrow the list with the search or a label and export in parts.`);
        ctl = new AbortController(); const { default: JSZip } = await import('jszip'); const zip = new JSZip(); const uniq = uniqueNamer(); let n = 0; let skipped = 0;
        for (const [i, m] of view.entries()) {
          if (ctl.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
          const stamp = m.date ? m.date.toISOString().slice(0, 10) : 'undated'; const nm = `${stamp} ${safeName(m.subject || 'no subject', 'message').slice(0, 70)}`;
          const bytes = await messageBytes(file, m);
          if (expTo === 'eml') { zip.file(uniq(`${nm}.eml`), bytes, { date: m.date || new Date(), compression: 'STORE' }); n++; } else {
            try {
              const mail = await parseEml(bytes);
              if (expTo === 'att') { for (const a of mail.attachments) if (a.bytes && !(a.inline && a.cid)) { zip.file(uniq(`${nm}/${safeName(a.name, 'attachment')}`), a.bytes, { date: m.date || new Date() }); n++; } } else { const [r] = await mailExports(mail, nm, [expTo]); zip.file(uniq(r.name), r.blob, { date: m.date || new Date() }); n++; }
            } catch { skipped++; }
          }
          if (i % 10 === 0) { status.progress((i / view.length) * 0.8, `Exporting ${fmtInt(i + 1)} of ${fmtInt(view.length)}...`); await yieldUI(); }
        }
        if (!n) throw new Error(expTo === 'att' ? 'None of the listed messages has an attachment.' : 'Nothing could be exported.');
        const blob = await zip.generateAsync({ type: 'blob', streamFiles: true, compression: expTo === 'eml' ? 'STORE' : 'DEFLATE' }, (p) => status.progress(0.8 + p.percent / 500, 'Packing ZIP...'));
        status.clear();
        const zname = `${base}-${expTo === 'att' ? 'attachments' : expTo}.zip`;
        put(out, results([{ name: zname, blob, note: `${fmtInt(n)} ${expTo === 'att' ? 'attachments' : 'messages'}${skipped ? ` · ${skipped} unreadable skipped` : ''}` }], { title: 'Export ready' }));
        out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } catch (e) { if (e.name === 'AbortError') status.info('Export cancelled.'); else status.error(errorMessage(e)); }
    };
    put(main, 
      h('div', { class: 'fx-panel fx-row' }, h('strong', { class: 'fx-grow', style: { overflowWrap: 'anywhere' } }, `${file.name} · ${formatBytes(file.size)}`), button('Open another', reset, { variant: 'ghost', iconName: 'RotateCcw' })),
      statGrid([['Messages', fmtInt(idx.length)], ['With attachments', fmtInt(idx.filter((m) => m.att).length)], ['Date range', dates.length ? `${shortDate(new Date(dates.reduce((a, b) => Math.min(a, b))))} - ${shortDate(new Date(dates.reduce((a, b) => Math.max(a, b))))}` : '-'], ...(labels.length ? [['Gmail labels', String(labels.length)]] : [])]),
      h('div', { class: 'fx-panel' },
        h('div', { class: 'fx-row' }, h('div', { class: 'fx-grow', style: { minWidth: '180px' } }, q),
          labels.length ? select([['', 'All labels'], ...labels.map((l) => [l, l])], f.label, (v) => { f.label = v; refresh(); }) : null,
          select([['new', 'Newest first'], ['old', 'Oldest first'], ['big', 'Largest first'], ['file', 'Order in file']], f.sort, (v) => { f.sort = v; refresh(); })),
        h('div', { class: 'fx-row', style: { margin: '8px 0' } }, checkbox('Only with attachments', f.att, (v) => { f.att = v; refresh(); }), checkbox('Also search message text (press Enter to search)', f.body, (v) => { f.body = v; bodyHits = null; refresh(); }), h('span', { class: 'fx-grow' }), count),
        h('div', { class: 'fx-split' }, h('div', { class: 'fx-msglist' }, list.el), pane)),
      h('div', { class: 'fx-panel fx-row' }, expLabel, select([['eml', 'EML files (ZIP)'], ['csv', 'CSV list (date, from, subject...)'], ['pdf', 'PDF files (ZIP)'], ['html', 'HTML files (ZIP)'], ['txt', 'Text files (ZIP)'], ['att', 'Attachments only (ZIP)']], expTo, (v) => { expTo = v; }), button('Export', doExport, { variant: 'primary', iconName: 'Download' })));
    refresh();
  }
  main.append(dz);
  root.append(main, status.el, out);
  root._ofa = { indexMbox, quickHeaders, download };
}
