// vCard / Contacts Converter: VCF ⇄ CSV ⇄ Excel, merge duplicates, split a multi-contact file, preview cards.
import { h, field, select, checkbox, simpleTool, presetStore, uniqueNamer, createStatus } from '../../ui.js';
import { parseVcards, writeVcards, writeVcard, contactsToRows, rowsToContacts, mergeDuplicates } from './_files-vcard.js';
import { detectEncoding, parseCsv, toCsv, safeName, presetTo, put } from './_files-common.js';
import { getXLSX } from './_docs-sheet.js';

const ACCEPT = '.vcf,.vcard,.csv,.tsv,.xlsx,.xls,.ods,text/vcard,text/x-vcard,text/csv';

async function readContacts(file) {
  const name = file.name.toLowerCase();
  if (/\.(xlsx|xls|ods)$/.test(name)) {
    const XLSX = await getXLSX();
    const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array', cellDates: false });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
    return { contacts: rowsToContacts(rows), kind: 'Excel' };
  }
  const { text } = detectEncoding(new Uint8Array(await file.arrayBuffer()));
  if (/BEGIN:VCARD/i.test(text.slice(0, 2000)) || /\.(vcf|vcard)$/.test(name)) {
    const contacts = parseVcards(text);
    if (!contacts.length) throw new Error(`"${file.name}" has no vCard contacts (no BEGIN:VCARD block found).`);
    return { contacts, kind: 'vCard' };
  }
  const contacts = rowsToContacts(parseCsv(text));
  if (!contacts.length) throw new Error(`No contacts were recognised in "${file.name}". The first row must contain column names such as Name, Email or Phone.`);
  return { contacts, kind: 'CSV' };
}

function card(c) {
  const initials = (c.fn || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const line = (x) => (x ? h('div', {}, x) : null);
  return h('div', { class: 'fx-card' },
    c.photo && c.photo.dataUrl ? h('img', { src: c.photo.dataUrl, alt: '' }) : h('div', { class: 'fx-avatar', 'aria-hidden': 'true' }, initials),
    h('div', { class: 'fx-cbody' }, h('strong', {}, c.fn || '(no name)'),
      line([c.title, c.org].filter(Boolean).join(' · ')),
      c.tels.slice(0, 2).map((t) => line(`${t.value}${t.types[0] ? ` (${t.types[0]})` : ''}`)),
      c.emails.slice(0, 2).map((e) => line(e.value)),
      line(c.adrs[0] ? [c.adrs[0].city, c.adrs[0].country].filter(Boolean).join(', ') : '')));
}

export async function mount(root) {
  const cache = new WeakMap();
  const load = async (f) => { if (!cache.has(f)) cache.set(f, await readContacts(f)); return cache.get(f); };
  const preset = presetTo(presetStore, ['csv', 'vcf', 'xlsx'], null);

  const own = createStatus();
  simpleTool(root, {
    accept: ACCEPT,
    multiple: true,
    reorder: false,
    dropLabel: 'Drop contact files',
    dropHint: 'vCard (.vcf) from phones, iCloud or Outlook, or CSV / Excel exports from Google Contacts and Outlook.',
    defaults: { to: preset || '', version: '3.0', layout: 'generic', merge: false, split: false },
    actionLabel: 'Convert contacts',
    describe: (f) => { const c = cache.get(f); return c ? `${c.contacts.length} contact${c.contacts.length === 1 ? '' : 's'}` : ''; },
    onFiles: async (state) => {
      const bad = [];
      for (const f of [...state.files]) { try { await load(f); } catch (e) { bad.push(e.message); state.files.splice(state.files.indexOf(f), 1); } }
      if (!state.opts.to && state.files.length) state.opts.to = cache.get(state.files[0]).kind === 'vCard' ? 'csv' : 'vcf';
      own.clear();
      // simpleTool clears its own status when no file is left, so show the reason below the drop zone ourselves
      if (bad.length && !state.files.length) setTimeout(() => own.error(bad.join(' ')), 0);
      else if (bad.length) throw new Error(bad.join(' '));
    },
    options: (state) => {
      const o = state.opts;
      const all = state.files.flatMap((f) => (cache.get(f) ? cache.get(f).contacts : []));
      const box = h('div', { class: 'stack' });
      const paint = () => {
        const dup = mergeDuplicates(all).merged;
        put(box, 
          field('Convert to', select([['vcf', 'vCard (.vcf)'], ['csv', 'CSV'], ['xlsx', 'Excel (.xlsx)']], o.to, (v) => { o.to = v; paint(); })),
          o.to === 'vcf'
            ? h('div', { class: 'stack' }, field('vCard version', select([['3.0', '3.0 (works everywhere)'], ['4.0', '4.0'], ['2.1', '2.1 (old phones)']], o.version, (v) => { o.version = v; })),
              checkbox('Split into one .vcf file per contact', o.split, (v) => { o.split = v; }))
            : field('Column layout', select([['generic', 'Simple (one column per field)'], ['google', 'Google Contacts import'], ['outlook', 'Outlook import']], o.layout, (v) => { o.layout = v; })),
          checkbox(`Merge duplicate contacts${dup ? ` (${dup} found)` : ''}`, o.merge, (v) => { o.merge = v; }),
          h('h3', {}, `Preview (${all.length} contact${all.length === 1 ? '' : 's'})`),
          h('div', { class: 'fx-cards' }, all.slice(0, 8).map(card)),
          all.length > 8 ? h('p', { class: 'small muted' }, `...and ${all.length - 8} more.`) : null);
      };
      paint();
      return box;
    },
    run: async (state) => {
      const o = state.opts;
      let contacts = [];
      for (const f of state.files) contacts.push(...(await load(f)).contacts);
      let note = `${contacts.length} contacts`;
      if (o.merge) { const m = mergeDuplicates(contacts); contacts = m.contacts; note = `${contacts.length} contacts (${m.merged} duplicate${m.merged === 1 ? '' : 's'} merged)`; }
      if (!contacts.length) throw new Error('There are no contacts to convert.');
      const base = state.files.length === 1 ? state.files[0].name.replace(/\.[^.]+$/, '') : 'contacts';
      if (o.to === 'vcf') {
        const ver = o.version === '2.1' ? '3.0' : o.version; // written as 3.0 syntax, which 2.1 readers accept for plain fields
        if (o.split) {
          const uniq = uniqueNamer();
          return { items: contacts.map((c) => ({ name: uniq(`${safeName(c.fn, 'contact')}.vcf`), blob: new Blob([writeVcard(c, ver)], { type: 'text/vcard;charset=utf-8' }) })), zipName: `${base}-contacts.zip`, title: `${contacts.length} vCard files ready` };
        }
        let text = writeVcards(contacts, ver);
        if (o.version === '2.1') text = text.replace(/VERSION:3\.0/g, 'VERSION:2.1').replace(/;TYPE=([A-Z,]+)/g, (m, t) => `;${t.replace(/,/g, ';')}`).replace(/PHOTO;ENCODING=b/g, 'PHOTO;ENCODING=BASE64').replace(/^(N|FN|ORG|TITLE|NOTE|ADR[^:]*):/gm, '$1;CHARSET=UTF-8:');
        return [{ name: `${base}.vcf`, blob: new Blob([text], { type: 'text/vcard;charset=utf-8' }), note }];
      }
      const rows = contactsToRows(contacts, o.layout);
      if (o.to === 'csv') return [{ name: `${base}.csv`, blob: new Blob(['﻿', toCsv(rows)], { type: 'text/csv;charset=utf-8' }), note }];
      const XLSX = await getXLSX();
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws['!cols'] = rows[0].map((hd, i) => ({ wch: Math.min(40, Math.max(hd.length, ...rows.slice(1, 200).map((r) => String(r[i] || '').length)) + 2) }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Contacts');
      return [{ name: `${base}.xlsx`, blob: new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), note }];
    },
  });
  root.append(own.el);
}
