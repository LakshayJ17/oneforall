// vCard 2.1 / 3.0 / 4.0 parser + writer, CSV/XLSX row mapping (generic, Google Contacts, Outlook), duplicate merging.
// No DOM dependencies: runs in the browser and in Node tests.

const latin1Bytes = (s) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xff; return b; };

function decodeQP(str, charset) {
  const s = str.replace(/=\r?\n/g, '');
  const bytes = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(s.substr(i + 1, 2))) { bytes.push(parseInt(s.substr(i + 1, 2), 16)); i += 2; } else {
      const c = s.charCodeAt(i);
      if (c < 0x80) bytes.push(c); else bytes.push(...new TextEncoder().encode(s[i]));
    }
  }
  const u8 = new Uint8Array(bytes);
  try { return new TextDecoder(charset || 'utf-8', { fatal: !charset }).decode(u8); } catch { try { return new TextDecoder('windows-1252').decode(u8); } catch { return str; } }
}

const unescapeText = (s) => s.replace(/\\([nN,;:\\])/g, (m, c) => (c === 'n' || c === 'N' ? '\n' : c));
/** Split on unescaped separators. */
function splitEsc(s, sep) {
  const out = []; let cur = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && i + 1 < s.length) { cur += s[i] + s[i + 1]; i++; } else if (s[i] === sep) { out.push(cur); cur = ''; } else cur += s[i];
  }
  out.push(cur);
  return out;
}

/** Parse one content line → { group, name, params: {KEY:[values]}, value }. */
function parseLine(line) {
  let i = 0; let inQ = false;
  for (; i < line.length; i++) { const c = line[i]; if (c === '"') inQ = !inQ; else if (c === ':' && !inQ) break; }
  if (i >= line.length) return null;
  const head = line.slice(0, i); const value = line.slice(i + 1);
  const parts = []; let cur = ''; inQ = false;
  for (const c of head) { if (c === '"') { inQ = !inQ; continue; } if (c === ';' && !inQ) { parts.push(cur); cur = ''; } else cur += c; }
  parts.push(cur);
  let name = parts[0]; let group = '';
  const dot = name.lastIndexOf('.');
  if (dot > 0) { group = name.slice(0, dot); name = name.slice(dot + 1); }
  const params = {};
  for (const p of parts.slice(1)) {
    const eq = p.indexOf('=');
    const k = (eq < 0 ? 'TYPE' : p.slice(0, eq)).toUpperCase(); // vCard 2.1 bare params are types
    const v = eq < 0 ? p : p.slice(eq + 1);
    (params[k] ||= []).push(...v.split(',').map((x) => x.trim()).filter(Boolean));
  }
  return { group, name: name.toUpperCase(), params, value };
}

const TYPE_SKIP = new Set(['PREF', 'VOICE', 'INTERNET', 'X400', 'CHARSET', 'ENCODING']);
const typesOf = (params) => [...new Set((params.TYPE || []).map((t) => t.toLowerCase()).filter((t) => !TYPE_SKIP.has(t.toUpperCase())))];
const isPref = (params) => (params.TYPE || []).some((t) => /^pref$/i.test(t)) || !!params.PREF;

/** Parse vCard text → array of contacts. */
export function parseVcards(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  // Quoted-printable soft breaks first, then RFC line unfolding.
  const rawLines = text.replace(/\r\n?/g, '\n').split('\n');
  const lines = [];
  for (let i = 0; i < rawLines.length; i++) {
    let l = rawLines[i];
    if (/ENCODING=QUOTED-PRINTABLE/i.test(l) || /;QUOTED-PRINTABLE[:;]/i.test(l)) { while (l.endsWith('=') && i + 1 < rawLines.length) l = l.slice(0, -1) + rawLines[++i]; }
    if ((l[0] === ' ' || l[0] === '\t') && lines.length) lines[lines.length - 1] += l.slice(1);
    else lines.push(l);
  }
  const contacts = []; let cur = null; let labels = null;
  for (const line of lines) {
    if (!line.trim()) continue;
    const p = parseLine(line);
    if (!p) continue;
    if (p.name === 'BEGIN' && /^vcard$/i.test(p.value.trim())) { cur = { version: '', fn: '', n: null, org: '', title: '', tels: [], emails: [], adrs: [], urls: [], bday: '', note: '', nickname: '', photo: null, categories: [], uid: '', role: '', anniversary: '', impp: [], other: [] }; labels = {}; cur._g = []; continue; }
    if (!cur) continue;
    if (p.name === 'END') {
      for (const g of cur._g) if (labels[g.group]) g.item.types = [labels[g.group].replace(/^_\$!<(.*)>!\$_$/, '$1').toLowerCase()];
      delete cur._g;
      if (!cur.fn && cur.n) cur.fn = [cur.n.prefix, cur.n.given, cur.n.additional, cur.n.family, cur.n.suffix].filter(Boolean).join(' ');
      if (!cur.fn) cur.fn = cur.org || (cur.emails[0] && cur.emails[0].value) || (cur.tels[0] && cur.tels[0].value) || '';
      contacts.push(cur); cur = null; continue;
    }
    let v = p.value;
    const enc = ((p.params.ENCODING || [])[0] || '').toUpperCase() || ((p.params.TYPE || []).find((t) => /^(QUOTED-PRINTABLE|BASE64|B)$/i.test(t)) || '').toUpperCase();
    const charset = (p.params.CHARSET || [])[0];
    if (enc === 'QUOTED-PRINTABLE') v = decodeQP(v, charset);
    else if (charset && !/^utf-?8$/i.test(charset) && /[\u0080-\u00ff]/.test(v)) { try { v = new TextDecoder(charset).decode(latin1Bytes(v)); } catch { /* keep */ } }
    const types = typesOf(p.params).filter((t) => !/^(quoted-printable|base64|b)$/.test(t));
    const pref = isPref(p.params);
    const track = (item) => { if (p.group) cur._g.push({ group: p.group, item }); return item; };
    switch (p.name) {
      case 'VERSION': cur.version = v.trim(); break;
      case 'FN': cur.fn = unescapeText(v).trim(); break;
      case 'N': { const [family = '', given = '', additional = '', prefix = '', suffix = ''] = splitEsc(v, ';').map((x) => unescapeText(x).trim()); cur.n = { family, given, additional, prefix, suffix }; break; }
      case 'NICKNAME': cur.nickname = unescapeText(v).trim(); break;
      case 'ORG': cur.org = splitEsc(v, ';').map((x) => unescapeText(x).trim()).filter(Boolean).join(', '); break;
      case 'TITLE': cur.title = unescapeText(v).trim(); break;
      case 'ROLE': cur.role = unescapeText(v).trim(); break;
      case 'TEL': { const val = unescapeText(v).trim().replace(/^tel:/i, ''); if (val) cur.tels.push(track({ value: val, types, pref })); break; }
      case 'EMAIL': { const val = unescapeText(v).trim(); if (val) cur.emails.push(track({ value: val, types, pref })); break; }
      case 'ADR': { const [pobox = '', ext = '', street = '', city = '', region = '', postal = '', country = ''] = splitEsc(v, ';').map((x) => unescapeText(x).trim()); if ([pobox, ext, street, city, region, postal, country].some(Boolean)) cur.adrs.push(track({ types, pobox, ext, street, city, region, postal, country })); break; }
      case 'URL': { const val = unescapeText(v).trim(); if (val) cur.urls.push(track({ value: val, types })); break; }
      case 'BDAY': cur.bday = normDate(v.trim()); break;
      case 'ANNIVERSARY': case 'X-ANNIVERSARY': cur.anniversary = normDate(v.trim()); break;
      case 'NOTE': cur.note = unescapeText(v); break;
      case 'CATEGORIES': cur.categories = splitEsc(v, ',').map((x) => unescapeText(x).trim()).filter(Boolean); break;
      case 'UID': cur.uid = v.trim(); break;
      case 'IMPP': cur.impp.push(v.trim()); break;
      case 'X-ABLABEL': if (p.group) labels[p.group] = unescapeText(v).trim(); break;
      case 'PHOTO': case 'LOGO': {
        if (p.name === 'LOGO' && cur.photo) break;
        const raw = v.replace(/\s+/g, '');
        if (/^data:/i.test(raw)) cur.photo = { dataUrl: raw };
        else if (enc === 'B' || enc === 'BASE64' || /^[A-Za-z0-9+/=]{200,}$/.test(raw)) {
          let mt = ((p.params.TYPE || []).find((t) => /^(jpe?g|png|gif|bmp|webp)$/i.test(t)) || (p.params.MEDIATYPE || [''])[0].replace(/^image\//, '') || '').toLowerCase();
          if (!mt) mt = raw.startsWith('iVBOR') ? 'png' : raw.startsWith('R0lG') ? 'gif' : 'jpeg';
          cur.photo = { dataUrl: `data:image/${mt === 'jpg' ? 'jpeg' : mt};base64,${raw}` };
        } else if (/^https?:/i.test(raw)) cur.photo = { url: raw };
        break;
      }
      case 'REV': case 'PRODID': case 'X-ABUID': case 'X-ABSHOWAS': case 'KIND': break;
      default: if (v.trim()) cur.other.push({ name: p.name, value: unescapeText(v) });
    }
  }
  return contacts;
}

function normDate(v) {
  let m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(v);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^--(\d{2})-?(\d{2})/.exec(v);
  if (m) return `--${m[1]}-${m[2]}`;
  return v;
}

/* ---------------- Writer ---------------- */
const escText = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
/** Fold a content line at 75 octets (UTF-8 safe). */
export function foldLine(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out = []; let cur = ''; let curLen = 0; let limit = 75;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (curLen + n > limit) { out.push(cur); cur = ' '; curLen = 1; limit = 75; }
    cur += ch; curLen += n;
  }
  out.push(cur);
  return out.join('\r\n');
}
const typeParam = (types, pref, v4) => {
  const t = [...(types || [])].map((x) => x.replace(/[^\w-]/g, '')).filter(Boolean);
  if (pref && !v4) t.push('pref');
  let s = t.length ? `;TYPE=${t.map((x) => (v4 ? x.toLowerCase() : x.toUpperCase())).join(',')}` : '';
  if (pref && v4) s += ';PREF=1';
  return s;
};

export function writeVcard(c, version = '3.0') {
  const v4 = version === '4.0';
  const L = ['BEGIN:VCARD', `VERSION:${version}`];
  const n = c.n || guessName(c.fn);
  L.push(`N:${[n.family, n.given, n.additional, n.prefix, n.suffix].map(escText).join(';')}`);
  L.push(`FN:${escText(c.fn || [n.given, n.family].filter(Boolean).join(' ') || c.org || 'Unnamed')}`);
  if (c.nickname) L.push(`NICKNAME:${escText(c.nickname)}`);
  if (c.org) L.push(`ORG:${escText(c.org)}`);
  if (c.title) L.push(`TITLE:${escText(c.title)}`);
  if (c.role) L.push(`ROLE:${escText(c.role)}`);
  for (const t of c.tels || []) L.push(`TEL${typeParam(t.types, t.pref, v4)}:${escText(t.value).replace(/\\,/g, ',')}`);
  for (const e of c.emails || []) L.push(`EMAIL${typeParam(v4 ? e.types : ['internet', ...(e.types || [])], e.pref, v4)}:${escText(e.value)}`);
  for (const a of c.adrs || []) L.push(`ADR${typeParam(a.types, false, v4)}:${[a.pobox, a.ext, a.street, a.city, a.region, a.postal, a.country].map(escText).join(';')}`);
  for (const u of c.urls || []) L.push(`URL${typeParam(u.types, false, v4)}:${v4 ? u.value : escText(u.value).replace(/\\,/g, ',')}`);
  if (c.bday) L.push(`BDAY:${v4 ? c.bday.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$1$2$3') : c.bday}`);
  if (c.anniversary) L.push(`${v4 ? 'ANNIVERSARY' : 'X-ANNIVERSARY'}:${c.anniversary}`);
  if (c.categories && c.categories.length) L.push(`CATEGORIES:${c.categories.map(escText).join(',')}`);
  if (c.note) L.push(`NOTE:${escText(c.note)}`);
  for (const i of c.impp || []) L.push(`IMPP:${i}`);
  if (c.photo && c.photo.dataUrl) {
    const m = /^data:image\/([\w+.-]+);base64,(.*)$/i.exec(c.photo.dataUrl);
    if (m) L.push(v4 ? `PHOTO:${c.photo.dataUrl}` : `PHOTO;ENCODING=b;TYPE=${m[1].toUpperCase().replace('JPG', 'JPEG')}:${m[2]}`);
  } else if (c.photo && c.photo.url) L.push(v4 ? `PHOTO:${c.photo.url}` : `PHOTO;VALUE=URI:${c.photo.url}`);
  if (c.uid) L.push(`UID:${c.uid}`);
  L.push('END:VCARD');
  return L.map(foldLine).join('\r\n') + '\r\n';
}
export const writeVcards = (contacts, version) => contacts.map((c) => writeVcard(c, version)).join('');

function guessName(fn) {
  const parts = String(fn || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { family: '', given: parts[0] || '', additional: '', prefix: '', suffix: '' };
  return { family: parts[parts.length - 1], given: parts[0], additional: parts.slice(1, -1).join(' '), prefix: '', suffix: '' };
}

/* ---------------- Rows (CSV / Excel) ---------------- */
const adrLine = (a) => [a.street, a.ext, a.pobox].filter(Boolean).join(', ');
const pick = (list, re, used) => { const i = list.findIndex((x, k) => !used.has(k) && (x.types || []).some((t) => re.test(t))); if (i >= 0) { used.add(i); return list[i]; } return null; };
const rest = (list, used) => list.filter((x, k) => !used.has(k));
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function contactsToRows(contacts, layout = 'generic') {
  if (layout === 'google') {
    const maxE = Math.max(1, ...contacts.map((c) => c.emails.length)); const maxT = Math.max(1, ...contacts.map((c) => c.tels.length)); const maxA = Math.max(1, ...contacts.map((c) => c.adrs.length));
    const head = ['Name', 'Given Name', 'Additional Name', 'Family Name', 'Name Prefix', 'Name Suffix', 'Nickname', 'Birthday', 'Notes', 'Group Membership', 'Organization 1 - Name', 'Organization 1 - Title'];
    for (let i = 1; i <= maxE; i++) head.push(`E-mail ${i} - Type`, `E-mail ${i} - Value`);
    for (let i = 1; i <= maxT; i++) head.push(`Phone ${i} - Type`, `Phone ${i} - Value`);
    for (let i = 1; i <= maxA; i++) head.push(`Address ${i} - Type`, `Address ${i} - Street`, `Address ${i} - City`, `Address ${i} - Region`, `Address ${i} - Postal Code`, `Address ${i} - Country`);
    head.push('Website 1 - Type', 'Website 1 - Value');
    const rows = contacts.map((c) => {
      const n = c.n || guessName(c.fn);
      const r = [c.fn, n.given, n.additional, n.family, n.prefix, n.suffix, c.nickname, c.bday, c.note, c.categories.join(' ::: '), c.org, c.title];
      for (let i = 0; i < maxE; i++) { const e = c.emails[i]; r.push(e ? cap(e.types[0] || 'other') : '', e ? e.value : ''); }
      for (let i = 0; i < maxT; i++) { const t = c.tels[i]; r.push(t ? cap(t.types.includes('cell') ? 'mobile' : t.types[0] || 'other') : '', t ? t.value : ''); }
      for (let i = 0; i < maxA; i++) { const a = c.adrs[i]; r.push(a ? cap(a.types[0] || 'other') : '', a ? adrLine(a) : '', a ? a.city : '', a ? a.region : '', a ? a.postal : '', a ? a.country : ''); }
      r.push(c.urls[0] ? cap(c.urls[0].types[0] || 'other') : '', c.urls[0] ? c.urls[0].value : '');
      return r;
    });
    return [head, ...rows];
  }
  if (layout === 'outlook') {
    const head = ['Title', 'First Name', 'Middle Name', 'Last Name', 'Suffix', 'Company', 'Job Title', 'Business Street', 'Business City', 'Business State', 'Business Postal Code', 'Business Country/Region', 'Home Street', 'Home City', 'Home State', 'Home Postal Code', 'Home Country/Region', 'Business Fax', 'Business Phone', 'Business Phone 2', 'Home Phone', 'Home Phone 2', 'Mobile Phone', 'Other Phone', 'Birthday', 'E-mail Address', 'E-mail 2 Address', 'E-mail 3 Address', 'Notes', 'Web Page', 'Categories'];
    const rows = contacts.map((c) => {
      const n = c.n || guessName(c.fn);
      const ua = new Set(); const work = pick(c.adrs, /work/, ua); const home = pick(c.adrs, /home/, ua) || (!work ? rest(c.adrs, ua)[0] : null) || null;
      const ut = new Set();
      const fax = pick(c.tels, /fax/, ut); const mob = pick(c.tels, /cell|mobile|iphone/, ut); const w1 = pick(c.tels, /work/, ut); const w2 = pick(c.tels, /work/, ut); const h1 = pick(c.tels, /home/, ut); const h2 = pick(c.tels, /home/, ut);
      const others = rest(c.tels, ut);
      const A = (a) => (a ? [adrLine(a), a.city, a.region, a.postal, a.country] : ['', '', '', '', '']);
      const bd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(c.bday);
      return [n.prefix, n.given || (!n.family ? c.fn : ''), n.additional, n.family, n.suffix, c.org, c.title, ...A(work), ...A(home), fax ? fax.value : '', w1 ? w1.value : '', w2 ? w2.value : '', h1 ? h1.value : '', h2 ? h2.value : '', mob ? mob.value : (others[0] && !w1 && !h1 ? others.shift().value : ''), others[0] ? others[0].value : '', bd ? `${+bd[2]}/${+bd[3]}/${bd[1]}` : '', (c.emails[0] || {}).value || '', (c.emails[1] || {}).value || '', (c.emails[2] || {}).value || '', c.note, (c.urls[0] || {}).value || '', c.categories.join(';')];
    });
    return [head, ...rows];
  }
  const head = ['Full Name', 'First Name', 'Middle Name', 'Last Name', 'Prefix', 'Suffix', 'Nickname', 'Organization', 'Job Title', 'Mobile Phone', 'Home Phone', 'Work Phone', 'Other Phones', 'Email', 'Email 2', 'Other Emails', 'Home Address', 'Work Address', 'Other Addresses', 'Website', 'Birthday', 'Anniversary', 'Categories', 'Notes'];
  const full = (a) => [adrLine(a), a.city, a.region, a.postal, a.country].filter(Boolean).join(', ');
  const rows = contacts.map((c) => {
    const n = c.n || guessName(c.fn);
    const ut = new Set(); const mob = pick(c.tels, /cell|mobile|iphone/, ut); const hm = pick(c.tels, /home/, ut); const wk = pick(c.tels, /work/, ut);
    const ua = new Set(); const ha = pick(c.adrs, /home/, ua); const wa = pick(c.adrs, /work/, ua);
    return [c.fn, n.given, n.additional, n.family, n.prefix, n.suffix, c.nickname, c.org, c.title, mob ? mob.value : '', hm ? hm.value : '', wk ? wk.value : '', rest(c.tels, ut).map((t) => (t.types[0] ? `${t.types[0]}: ${t.value}` : t.value)).join('; '),
      (c.emails[0] || {}).value || '', (c.emails[1] || {}).value || '', c.emails.slice(2).map((e) => e.value).join('; '), ha ? full(ha) : '', wa ? full(wa) : '', rest(c.adrs, ua).map(full).join(' | '), c.urls.map((u) => u.value).join('; '), c.bday, c.anniversary, c.categories.join('; '), c.note];
  });
  return [head, ...rows];
}

const blank = () => ({ version: '', fn: '', n: { family: '', given: '', additional: '', prefix: '', suffix: '' }, org: '', title: '', tels: [], emails: [], adrs: [], urls: [], bday: '', note: '', nickname: '', photo: null, categories: [], uid: '', role: '', anniversary: '', impp: [], other: [] });
function parseBirthday(v) {
  v = String(v || '').trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  return '';
}

/** Convert a header + rows table to contacts. Understands Google Contacts, Outlook and generic column names. */
export function rowsToContacts(rows) {
  if (!rows.length) return [];
  const head = rows[0].map((x) => String(x ?? '').trim());
  const H = head.map((x) => x.toLowerCase());
  const out = [];
  for (const row of rows.slice(1)) {
    const c = blank();
    const get = (i) => String(row[i] ?? '').trim();
    const typed = {}; // "e-mail 1" → { type, value }
    const adr = {};
    H.forEach((k, i) => {
      const v = get(i);
      if (!v) return;
      let m;
      if ((m = /^(e-?mail|phone|website|address|organization) (\d+) - (.+)$/.exec(k))) {
        const kind = m[1].replace('-', ''); const key = `${kind}${m[2]}`;
        if (kind === 'address') { (adr[key] ||= {})[m[3]] = v; return; }
        if (kind === 'organization') { if (m[3] === 'name') c.org = v; else if (m[3] === 'title') c.title = v; return; }
        (typed[key] ||= { kind })[/type|label/.test(m[3]) ? 'type' : 'value'] = v; return;
      }
      if ((m = /^(business|home|other) (street|city|state|postal code|country\/region|country)( \d)?$/.exec(k))) { (adr[m[1]] ||= { type: m[1] === 'business' ? 'work' : m[1] })[m[2]] = v; return; }
      if ((m = /^(home|work) address$/.exec(k))) { c.adrs.push({ types: [m[1]], pobox: '', ext: '', street: v, city: '', region: '', postal: '', country: '' }); return; }
      if (/^(full name|name|display name)$/.test(k)) c.fn = v;
      else if (/^(given name|first name)$/.test(k)) c.n.given = v;
      else if (/^(additional name|middle name)$/.test(k)) c.n.additional = v;
      else if (/^(family name|last name|surname)$/.test(k)) c.n.family = v;
      else if (/^(name prefix|prefix|title)$/.test(k) && !/job/.test(k)) c.n.prefix = v;
      else if (/^(name suffix|suffix)$/.test(k)) c.n.suffix = v;
      else if (k === 'nickname') c.nickname = v;
      else if (/^(company|organization|organisation|organization name)$/.test(k)) c.org = v;
      else if (/^(job title|organization title)$/.test(k)) c.title = v;
      else if (/^(mobile phone|mobile|cell phone|cell)$/.test(k)) c.tels.push({ value: v, types: ['cell'], pref: false });
      else if (/^home phone( 2)?$/.test(k)) c.tels.push({ value: v, types: ['home'], pref: false });
      else if (/^(business|work) phone( 2)?$/.test(k)) c.tels.push({ value: v, types: ['work'], pref: false });
      else if (/^(business|work) fax$/.test(k)) c.tels.push({ value: v, types: ['work', 'fax'], pref: false });
      else if (/^(other phone|phone|telephone|primary phone)$/.test(k)) c.tels.push({ value: v, types: [], pref: false });
      else if (k === 'other phones') v.split(/;\s*/).forEach((x) => { const mm = /^(\w+): (.+)$/.exec(x); c.tels.push({ value: mm ? mm[2] : x, types: mm ? [mm[1]] : [], pref: false }); });
      else if (/^(e-?mail( \d)?( address)?|e-?mail address|email 2)$/.test(k)) c.emails.push({ value: v, types: [], pref: false });
      else if (k === 'other emails') v.split(/;\s*/).forEach((x) => c.emails.push({ value: x, types: [], pref: false }));
      else if (/^(web ?page|website|url)$/.test(k)) v.split(/;\s*/).forEach((x) => c.urls.push({ value: x, types: [] }));
      else if (k === 'birthday') c.bday = parseBirthday(v);
      else if (k === 'anniversary') c.anniversary = parseBirthday(v);
      else if (/^(notes?)$/.test(k)) c.note = v;
      else if (/^(categories|group membership|labels)$/.test(k)) c.categories = v.split(/\s*(?::::|;)\s*/).map((x) => x.replace(/^\* /, '')).filter(Boolean);
    });
    for (const t of Object.values(typed)) {
      if (!t.value) continue;
      const type = (t.type || '').toLowerCase().replace(/^\* /, '').replace('mobile', 'cell');
      for (const val of t.value.split(/\s*:::\s*/)) {
        if (t.kind === 'email') c.emails.push({ value: val, types: type && type !== 'other' ? [type] : [], pref: false });
        else if (t.kind === 'phone') c.tels.push({ value: val, types: type && type !== 'other' ? [type] : [], pref: false });
        else if (t.kind === 'website') c.urls.push({ value: val, types: [] });
      }
    }
    for (const a of Object.values(adr)) {
      const type = (a.type || '').toLowerCase();
      const o = { types: type && type !== 'other' ? [type] : [], pobox: a['po box'] || '', ext: a['extended address'] || '', street: a.street || '', city: a.city || '', region: a.region || a.state || '', postal: a['postal code'] || '', country: a.country || a['country/region'] || '' };
      if ([o.street, o.city, o.region, o.postal, o.country, o.pobox].some(Boolean)) c.adrs.push(o);
    }
    if (!c.fn) c.fn = [c.n.prefix, c.n.given, c.n.additional, c.n.family, c.n.suffix].filter(Boolean).join(' ') || c.org || (c.emails[0] || {}).value || (c.tels[0] || {}).value || '';
    if (!c.n.given && !c.n.family && c.fn && c.fn !== c.org) c.n = guessName(c.fn);
    if (c.fn || c.emails.length || c.tels.length) out.push(c);
  }
  return out;
}

/* ---------------- Merge duplicates ---------------- */
const normPhone = (s) => { const d = s.replace(/\D/g, ''); return d.length >= 7 ? d.slice(-9) : ''; };
/** Merge contacts that share an email address, a phone number, or the exact same name. Returns { contacts, merged }. */
export function mergeDuplicates(contacts) {
  const parent = contacts.map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const seen = new Map();
  contacts.forEach((c, i) => {
    const keys = [...c.emails.map((e) => `e:${e.value.toLowerCase()}`), ...c.tels.map((t) => normPhone(t.value)).filter(Boolean).map((p) => `t:${p}`)];
    const nm = c.fn.trim().toLowerCase().replace(/\s+/g, ' ');
    if (nm && nm.includes(' ')) keys.push(`n:${nm}`);
    for (const k of keys) { if (seen.has(k)) parent[find(i)] = find(seen.get(k)); else seen.set(k, i); }
  });
  const groups = new Map();
  contacts.forEach((c, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(c); });
  const out = [];
  for (const g of groups.values()) {
    const base = JSON.parse(JSON.stringify(g[0]));
    for (const c of g.slice(1)) {
      for (const k of ['fn', 'org', 'title', 'bday', 'nickname', 'role', 'anniversary', 'uid']) if (!base[k] && c[k]) base[k] = c[k];
      if (c.n) { base.n ||= { family: '', given: '', additional: '', prefix: '', suffix: '' }; for (const k of Object.keys(c.n)) if (!base.n[k] && c.n[k]) base.n[k] = c.n[k]; }
      for (const e of c.emails) if (!base.emails.some((x) => x.value.toLowerCase() === e.value.toLowerCase())) base.emails.push(e);
      for (const t of c.tels) if (!base.tels.some((x) => (normPhone(x.value) || x.value) === (normPhone(t.value) || t.value))) base.tels.push(t);
      for (const a of c.adrs) if (!base.adrs.some((x) => JSON.stringify([x.street, x.city, x.postal]) === JSON.stringify([a.street, a.city, a.postal]))) base.adrs.push(a);
      for (const u of c.urls) if (!base.urls.some((x) => x.value === u.value)) base.urls.push(u);
      for (const k of c.categories) if (!base.categories.includes(k)) base.categories.push(k);
      if (c.note && !base.note.includes(c.note)) base.note = base.note ? `${base.note}\n${c.note}` : c.note;
      if (!base.photo && c.photo) base.photo = c.photo;
    }
    out.push(base);
  }
  return { contacts: out, merged: contacts.length - out.length };
}
