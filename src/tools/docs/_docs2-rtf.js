// RTF reader (→ sanitized HTML) and writer (HTML → RTF).
import { esc } from './_docs2-common.js';
import { sanitizeKeepStyle } from './_docs2-docui.js';

const CHARSET_CP = { 77: 10000, 128: 'shift_jis', 129: 'euc-kr', 134: 'gbk', 136: 'big5', 161: 1253, 162: 1254, 163: 1258, 177: 1255, 178: 1256, 186: 1257, 204: 1251, 222: 874, 238: 1250, 255: 437 };
const decoders = new Map();
function decoderFor(cp) {
  const label = typeof cp === 'number' ? (cp === 10000 ? 'macintosh' : cp === 437 || cp === 850 ? 'ibm866' : cp === 932 ? 'shift_jis' : cp === 936 ? 'gbk' : cp === 949 ? 'euc-kr' : cp === 950 ? 'big5' : `windows-${cp}`) : cp;
  if (!decoders.has(label)) {
    let d;
    try { d = new TextDecoder(label); } catch { d = new TextDecoder('windows-1252'); }
    decoders.set(label, d);
  }
  return decoders.get(label);
}

// Destinations whose content is never shown.
const SKIP_DEST = new Set(['listtable', 'listoverridetable', 'rsidtbl', 'generator', 'themedata', 'colorschememapping', 'latentstyles', 'datastore', 'xmlnstbl', 'mmathPr', 'pgdsctbl', 'header', 'footer', 'headerl', 'headerr', 'headerf', 'footerl', 'footerr', 'footerf', 'nonshppict', 'objdata', 'fldtype', 'bkmkstart', 'bkmkend', 'revtbl', 'filetbl', 'protusertbl', 'wgrffmtfilter', 'xmlopen', 'xmlclose', 'pnseclvl', 'listpicture', 'docvar', 'template', 'expandedcolortbl', 'passwordhash', 'annotation', 'atnid', 'atnauthor', 'atrfstart', 'atrfend', 'shpinst', 'sp', 'userprops', 'blipuid', 'background', 'creatim', 'revtim', 'printim', 'buptim', 'pn', 'pntxta', 'pntxtb', 'tc', 'xe', 'private', 'ftnsep', 'ftnsepc', 'aftnsep', 'aftnsepc']);
// Starred destinations we do understand.
const KNOWN_STAR = new Set(['fldinst', 'shppict', 'listtext', 'pntext', 'footnote', 'company', 'title', 'author', 'subject', 'keywords']);
const SPECIAL = { emdash: '—', endash: '–', bullet: '•', lquote: '‘', rquote: '’', ldblquote: '“', rdblquote: '”', emspace: '\u2003', enspace: '\u2002', qmspace: '\u2005', zwj: '\u200d', zwnj: '\u200c', ltrmark: '\u200e', rtlmark: '\u200f', zwbo: '\u200b' };
const TEXT_DESTS = new Set(['body', 'fldrslt', 'footnote']);
const INFO_DESTS = new Set(['title', 'author', 'subject', 'keywords', 'company', 'operator', 'doccomm']);

export function bytesToB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function hexToBytes(hex) {
  const out = new Uint8Array(hex.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

/** Parse RTF text into { html, title, meta, notes }. */
export function parseRtf(src) {
  if (!/^\s*\{\\rtf/.test(src)) throw new Error('This file is not RTF (it should start with "{\\rtf").');
  const fonts = {};
  const colors = [];
  const styles = {};
  const info = {};
  const footnotes = [];
  const notes = new Set();
  let ansiCp = 1252;
  let defaultFont = 0;

  const blocks = []; // {type:'p', runs, pa, listText} | {type:'table', rows} | {type:'pagebreak'}
  let para = null;
  let table = null;
  let row = [];
  let cell = [];

  const baseChar = () => ({ b: false, i: false, ul: false, strike: false, fs: 24, cf: 0, hl: 0, f: defaultFont, sup: false, sub: false, hidden: false, caps: false, href: null });
  const basePara = () => ({ align: 'l', li: 0, fi: 0, ls: 0, ilvl: 0, intbl: false, style: 0, outline: null });
  let st = { dest: 'body', ch: baseChar(), pa: basePara(), uc: 1, ucSkip: 0, skip: false };
  const stack = [];
  let pendingBytes = [];
  let fontBuf = null;
  let colorBuf = null;
  let styleBuf = null;
  let pict = null;
  let field = null;
  let listText = null;

  const newPara = () => ({ runs: [], pa: { ...st.pa }, listText: '' });
  const commitFont = () => { if (fontBuf) { fonts[fontBuf.id] = { name: fontBuf.name.replace(/;\s*$/, '').trim(), charset: fontBuf.charset }; fontBuf = null; } };
  const commitStyle = () => { if (styleBuf) { styles[styleBuf.id] = styleBuf.name.replace(/;\s*$/, '').trim(); styleBuf = null; } };

  const flushBytes = () => {
    if (!pendingBytes.length) return;
    const font = fonts[st.ch.f];
    const cp = font && font.charset != null && CHARSET_CP[font.charset] ? CHARSET_CP[font.charset] : ansiCp;
    const bytes = new Uint8Array(pendingBytes);
    pendingBytes = [];
    emit(font && font.charset === 2 ? String.fromCharCode(...bytes) : decoderFor(cp).decode(bytes));
  };

  function emit(text) {
    if (!text || st.skip) return;
    const d = st.dest;
    if (TEXT_DESTS.has(d)) {
      if (st.ch.hidden) return;
      if (listText !== null) { listText += text; return; }
      if (d === 'footnote') { footnotes[footnotes.length - 1] += text; return; }
      if (!para) para = newPara();
      para.runs.push({ text, ch: { ...st.ch } });
      para.pa = { ...st.pa };
      return;
    }
    if (d === 'fonttbl') { if (fontBuf) fontBuf.name += text; return; }
    if (d === 'stylesheet') { if (!styleBuf) styleBuf = { id: 0, name: '' }; styleBuf.name += text; return; }
    if (INFO_DESTS.has(d)) { info[d] = (info[d] || '') + text; return; }
    if (d === 'fldinst') { if (field) field.inst += text; }
  }

  const pushTableIfAny = () => { if (table) { if (table.rows.length) blocks.push(table); table = null; } };
  const endPara = () => {
    flushBytes();
    if (!para) para = newPara();
    if (!para.runs.length) para.pa = { ...st.pa };
    if (para.pa.intbl || st.pa.intbl) { cell.push(para); para = null; return; }
    pushTableIfAny();
    blocks.push({ type: 'p', ...para });
    para = null;
  };

  function control(word, p) {
    if (st.skip) return;
    if (st.starDest) {
      st.starDest = false;
      if (!KNOWN_STAR.has(word)) { st.skip = true; st.dest = 'skip'; return; }
    }
    switch (word) {
      case 'ansi': ansiCp = 1252; return;
      case 'mac': ansiCp = 10000; return;
      case 'pc': ansiCp = 437; return;
      case 'pca': ansiCp = 850; return;
      case 'ansicpg': if (p) ansiCp = p; return;
      case 'deff': defaultFont = p || 0; st.ch.f = defaultFont; return;
      case 'fonttbl': st.dest = 'fonttbl'; return;
      case 'colortbl': st.dest = 'colortbl'; colorBuf = null; return;
      case 'stylesheet': st.dest = 'stylesheet'; return;
      case 'info': st.dest = 'info'; return;
      case 'title': case 'author': case 'subject': case 'keywords': case 'company': case 'operator': case 'doccomm':
        st.dest = word; return;
      case 'listtext': case 'pntext': listText = ''; st.listTextOwner = true; return;
      case 'shppict': return;
      case 'pict': st.dest = 'pict'; pict = { hex: '', type: null, w: 0, h: 0 }; st.pictOwner = true; return;
      case 'pngblip': if (pict) pict.type = 'png'; return;
      case 'jpegblip': if (pict) pict.type = 'jpeg'; return;
      case 'wmetafile': case 'emfblip': case 'macpict': case 'pmmetafile': case 'dibitmap': case 'wbitmap': if (pict) pict.unsupported = true; return;
      case 'picwgoal': if (pict) pict.w = Math.round(p / 15); return;
      case 'pichgoal': if (pict) pict.h = Math.round(p / 15); return;
      case 'picscalex': if (pict) pict.sx = p; return;
      case 'picscaley': if (pict) pict.sy = p; return;
      case 'field': field = { inst: '' }; st.fieldOwner = true; return;
      case 'fldinst': st.dest = 'fldinst'; return;
      case 'fldrslt': {
        st.dest = 'fldrslt';
        const m = field && /HYPERLINK\s+"([^"]+)"/i.exec(field.inst);
        if (m && /^(https?:|mailto:)/i.test(m[1].trim())) st.ch.href = m[1].trim();
        return;
      }
      case 'footnote': {
        flushBytes();
        footnotes.push('');
        if (!para) para = newPara();
        para.runs.push({ text: `[${footnotes.length}]`, ch: { ...st.ch, sup: true, hidden: false } });
        st.dest = 'footnote';
        return;
      }
      case 'chftn': return;
      case 'f':
        if (st.dest === 'fonttbl') { commitFont(); fontBuf = { id: p, name: '', charset: null }; } else st.ch.f = p;
        return;
      case 'fcharset': if (fontBuf) fontBuf.charset = p; return;
      case 'red': case 'green': case 'blue':
        if (st.dest === 'colortbl') colorBuf = { r: 0, g: 0, b: 0, ...(colorBuf || {}), [word[0]]: p };
        return;
      case 'uc': st.uc = p == null ? 1 : p; return;
      case 'u': {
        let code = p;
        if (code < 0) code += 65536;
        if (code >= 0xd800 && code <= 0xdbff) st.hi = code;
        else if (code >= 0xdc00 && code <= 0xdfff && st.hi) { emit(String.fromCharCode(st.hi, code)); st.hi = null; }
        else emit(String.fromCharCode(code));
        st.ucSkip = st.uc;
        return;
      }
      // Paragraphs
      case 'par': case 'sect':
        if (st.dest === 'footnote') { footnotes[footnotes.length - 1] += ' '; return; }
        if (TEXT_DESTS.has(st.dest)) endPara();
        return;
      case 'pard': st.pa = basePara(); return;
      case 'page': if (st.dest === 'body') { endPara(); blocks.push({ type: 'pagebreak' }); } return;
      case 'line': emit('\n'); return;
      case 'tab': emit('\t'); return;
      case 'ql': st.pa = { ...st.pa, align: 'l' }; return;
      case 'qc': st.pa = { ...st.pa, align: 'c' }; return;
      case 'qr': st.pa = { ...st.pa, align: 'r' }; return;
      case 'qj': st.pa = { ...st.pa, align: 'j' }; return;
      case 'li': st.pa = { ...st.pa, li: p || 0 }; return;
      case 'fi': st.pa = { ...st.pa, fi: p || 0 }; return;
      case 'ls': st.pa = { ...st.pa, ls: p || 0 }; return;
      case 'ilvl': st.pa = { ...st.pa, ilvl: p || 0 }; return;
      case 's':
        if (st.dest === 'stylesheet') { commitStyle(); styleBuf = { id: p || 0, name: '' }; }
        else st.pa = { ...st.pa, style: p || 0 };
        return;
      case 'outlinelevel': st.pa = { ...st.pa, outline: p }; return;
      case 'intbl': st.pa = { ...st.pa, intbl: true }; return;
      case 'cell': case 'nestcell':
        if (st.dest !== 'body') return;
        flushBytes();
        if (para && para.runs.length) cell.push(para);
        para = null;
        row.push(cell); cell = [];
        return;
      case 'row': case 'nestrow':
        if (st.dest !== 'body') return;
        if (cell.length) { row.push(cell); cell = []; }
        if (!table) table = { type: 'table', rows: [] };
        if (row.length) table.rows.push(row);
        row = [];
        return;
      // Characters
      case 'plain': st.ch = { ...baseChar(), href: st.ch.href }; return;
      case 'b': st.ch.b = p !== 0; return;
      case 'i': st.ch.i = p !== 0; return;
      case 'ul': case 'uld': case 'uldb': case 'ulw': case 'uldash': case 'ulth': case 'ulwave': case 'uldashd': case 'uldashdd': st.ch.ul = p !== 0; return;
      case 'ulnone': st.ch.ul = false; return;
      case 'strike': case 'striked': st.ch.strike = p !== 0; return;
      case 'fs': st.ch.fs = p || 24; return;
      case 'cf': st.ch.cf = p || 0; return;
      case 'highlight': case 'cb': case 'chcbpat': st.ch.hl = p || 0; return;
      case 'super': st.ch.sup = true; st.ch.sub = false; return;
      case 'sub': st.ch.sub = true; st.ch.sup = false; return;
      case 'nosupersub': st.ch.sup = false; st.ch.sub = false; return;
      case 'v': st.ch.hidden = p !== 0; return;
      case 'caps': st.ch.caps = p !== 0; return;
      default:
        if (SPECIAL[word]) { emit(SPECIAL[word]); return; }
        if (SKIP_DEST.has(word)) { st.skip = true; st.dest = 'skip'; }
    }
  }

  // ---- tokenizer ----
  const n = src.length;
  let i = 0;
  const isAlpha = (ch) => (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
  const isDigit = (ch) => ch >= '0' && ch <= '9';
  while (i < n) {
    const c = src[i];
    if (c === '{') {
      flushBytes();
      stack.push(st);
      st = { ...st, ch: { ...st.ch }, starDest: false, pictOwner: false, listTextOwner: false, fieldOwner: false, ucSkip: 0 };
      i++;
      continue;
    }
    if (c === '}') {
      flushBytes();
      const closing = st;
      if (closing.dest === 'fonttbl') commitFont();
      if (closing.dest === 'stylesheet') commitStyle();
      if (closing.pictOwner && pict) {
        if (pict.type && pict.hex.length > 16) {
          if (!para) para = newPara();
          let w = pict.w; let hh = pict.h;
          if (w && pict.sx) w = Math.round(w * pict.sx / 100);
          if (hh && pict.sy) hh = Math.round(hh * pict.sy / 100);
          para.runs.push({ img: `data:image/${pict.type};base64,${bytesToB64(hexToBytes(pict.hex))}`, w, h: hh, ch: { ...st.ch } });
        } else if (pict.unsupported) notes.add('Some pictures are Windows/Mac metafiles (WMF/EMF/PICT) or raw bitmaps and were skipped.');
        pict = null;
      }
      if (closing.listTextOwner && listText !== null) {
        if (!para) para = newPara();
        para.listText = listText;
        listText = null;
      }
      if (closing.fieldOwner) field = null;
      st = stack.pop() || st;
      i++;
      continue;
    }
    if (c === '\\') {
      const nx = src[i + 1];
      if (nx === undefined) break;
      if (isAlpha(nx)) {
        let j = i + 1;
        while (j < n && isAlpha(src[j])) j++;
        const word = src.slice(i + 1, j);
        let param = null;
        let k = j;
        if (src[k] === '-' || isDigit(src[k] || '')) {
          let m = k + 1;
          while (m < n && isDigit(src[m])) m++;
          param = parseInt(src.slice(k, m), 10);
          k = m;
        }
        if (src[k] === ' ') k++;
        i = k;
        if (word === 'bin') { i += Math.max(0, param || 0); continue; }
        if (st.ucSkip > 0 && word !== 'u') { st.ucSkip--; continue; }
        if (word !== 'u') flushBytes();
        control(word, param);
        continue;
      }
      if (nx === '\'') {
        const hex = src.substr(i + 2, 2);
        i += 4;
        if (!/^[0-9a-fA-F]{2}$/.test(hex)) continue;
        if (st.ucSkip > 0) { st.ucSkip--; continue; }
        if (st.dest !== 'pict') pendingBytes.push(parseInt(hex, 16));
        continue;
      }
      flushBytes();
      i += 2;
      if (nx === '*') { st.starDest = true; continue; }
      if (st.ucSkip > 0) { st.ucSkip--; continue; }
      if (nx === '\\' || nx === '{' || nx === '}') { emit(nx); continue; }
      if (nx === '~') { emit('\u00a0'); continue; }
      if (nx === '_') { emit('\u2011'); continue; }
      if (nx === '\n' || nx === '\r') { control('par', null); continue; }
      continue; // \- optional hyphen, \: index subentry, etc.
    }
    if (c === '\r' || c === '\n') { i++; continue; }
    let j = i;
    while (j < n && src[j] !== '\\' && src[j] !== '{' && src[j] !== '}' && src[j] !== '\r' && src[j] !== '\n') j++;
    let chunk = src.slice(i, j);
    i = j;
    if (st.skip) continue;
    if (st.dest === 'pict') { if (pict) pict.hex += chunk.replace(/[^0-9a-fA-F]/g, ''); continue; }
    if (st.ucSkip > 0) { const drop = Math.min(st.ucSkip, chunk.length); chunk = chunk.slice(drop); st.ucSkip -= drop; }
    flushBytes();
    if (st.dest === 'colortbl') {
      const semis = (chunk.match(/;/g) || []).length;
      for (let q = 0; q < semis; q++) { colors.push(colorBuf); colorBuf = null; }
      continue;
    }
    if (st.dest === 'fonttbl' || st.dest === 'stylesheet') {
      const segs = chunk.split(';');
      segs.forEach((s, idx) => {
        emit(s);
        if (idx < segs.length - 1) { if (st.dest === 'fonttbl') commitFont(); else commitStyle(); }
      });
      continue;
    }
    emit(chunk);
  }
  flushBytes();
  if (para && (para.runs.length || para.listText)) endPara();
  if (cell.length) { row.push(cell); cell = []; }
  if (row.length) { if (!table) table = { type: 'table', rows: [] }; table.rows.push(row); row = []; }
  pushTableIfAny();

  // ---- HTML ----
  // Most common font size (by characters) is the document's base size; only differences are kept.
  const fsCount = {};
  for (const b of blocks) if (b.runs) for (const r of b.runs) if (!r.img) fsCount[r.ch.fs] = (fsCount[r.ch.fs] || 0) + r.text.length;
  const baseFs = +(Object.entries(fsCount).sort((a, b) => b[1] - a[1])[0] || [24])[0];
  const colorCss = (idx) => { const c = colors[idx]; return c ? `rgb(${c.r},${c.g},${c.b})` : null; };
  const runHtml = (r) => {
    if (r.img) return `<img src="${r.img}"${r.w ? ` width="${r.w}"` : ''}${r.h ? ` height="${r.h}"` : ''} alt="">`;
    let t = esc(r.ch.caps ? r.text.toUpperCase() : r.text).replace(/\n/g, '<br>').replace(/\t/g, '&emsp;');
    if (!t) return '';
    const ch = r.ch;
    const css = [];
    const col = ch.cf ? colorCss(ch.cf) : null;
    if (col && col !== 'rgb(0,0,0)' && !ch.href) css.push(`color:${col}`);
    const hl = ch.hl ? colorCss(ch.hl) : null;
    if (hl && hl !== 'rgb(255,255,255)') css.push(`background-color:${hl}`);
    if (ch.fs && ch.fs !== baseFs) css.push(`font-size:${Math.round((ch.fs / baseFs) * 100)}%`);
    if (ch.b) t = `<strong>${t}</strong>`;
    if (ch.i) t = `<em>${t}</em>`;
    if (ch.ul && !ch.href) t = `<u>${t}</u>`;
    if (ch.strike) t = `<s>${t}</s>`;
    if (ch.sup) t = `<sup>${t}</sup>`;
    if (ch.sub) t = `<sub>${t}</sub>`;
    if (css.length) t = `<span style="${css.join(';')}">${t}</span>`;
    return t;
  };
  const mergeRuns = (runs) => {
    const merged = [];
    for (const r of runs) {
      const last = merged[merged.length - 1];
      if (last && !last.img && !r.img && JSON.stringify(last.ch) === JSON.stringify(r.ch)) last.text += r.text;
      else merged.push({ ...r });
    }
    return merged;
  };
  const paraInner = (runs, plain = false) => {
    const merged = mergeRuns(runs);
    const one = (r) => (plain && !r.img ? esc(r.text).replace(/\n/g, '<br>') : runHtml(r));
    let html = '';
    for (let k = 0; k < merged.length;) {
      const href = merged[k].img ? null : merged[k].ch.href;
      if (!href) { html += one(merged[k]); k++; continue; }
      let inner = '';
      while (k < merged.length && !merged[k].img && merged[k].ch.href === href) { inner += one(merged[k]); k++; }
      html += `<a href="${esc(href)}">${inner}</a>`;
    }
    return html;
  };
  const alignCss = (p) => ({ c: 'center', r: 'right', j: 'justify' }[p.pa.align] || null);
  const headingLevel = (p) => {
    const txt = p.runs.filter((r) => !r.img).map((r) => r.text).join('').trim();
    if (!txt || txt.length > 200) return 0;
    const sname = styles[p.pa.style] || '';
    const sm = /^(?:heading|überschrift|titre|título|titolo|kop)\s*(\d)/i.exec(sname);
    if (sm && +sm[1] >= 1 && +sm[1] <= 6) return +sm[1];
    if (/^title$/i.test(sname)) return 1;
    if (p.pa.outline != null && p.pa.outline >= 0 && p.pa.outline < 6) return p.pa.outline + 1;
    if (txt.length > 120) return 0;
    const textRuns = p.runs.filter((r) => !r.img && r.text.trim());
    if (!textRuns.length || !textRuns.every((r) => r.ch.b)) return 0;
    const fs = Math.max(...textRuns.map((r) => r.ch.fs)) / baseFs;
    return fs >= 1.6 ? 1 : fs >= 1.3 ? 2 : fs >= 1.15 ? 3 : 0;
  };
  const pStyle = (p, isList) => {
    const css = [];
    const al = alignCss(p);
    if (al) css.push(`text-align:${al}`);
    if (!isList && p.pa.li > 0) css.push(`margin-left:${Math.round(p.pa.li / 15)}px`);
    return css.length ? ` style="${css.join(';')}"` : '';
  };

  const out = [];
  const lists = []; // [{tag, level}]
  const closeTo = (level) => { while (lists.length && lists[lists.length - 1].level > level) out.push(`</li></${lists.pop().tag}>`); };
  for (const b of blocks) {
    if (b.type === 'pagebreak') { closeTo(-1); out.push('<p data-page-break="1"></p>'); continue; }
    if (b.type === 'table') {
      closeTo(-1);
      const rows = b.rows.map((r) => `<tr>${r.map((c) => `<td>${c.map((p) => `<p${pStyle(p)}>${paraInner(p.runs)}</p>`).join('')}</td>`).join('')}</tr>`);
      out.push(`<table><tbody>${rows.join('')}</tbody></table>`);
      continue;
    }
    let runs = mergeRuns(b.runs);
    let lt = (b.listText || '').replace(/\s+/g, ' ').trim();
    let level = b.pa.ilvl || 0;
    // Plain-text list markers ("•<tab>", "1.<tab>") as written by simple RTF writers.
    if (!lt && !b.pa.ls && runs.length && !runs[0].img) {
      const m = /^([•◦▪‣·]|\d{1,3}[.)])\t/.exec(runs[0].text);
      if (m) {
        lt = m[1];
        runs = [{ ...runs[0], text: runs[0].text.slice(m[0].length) }, ...runs.slice(1)];
        level = Math.max(0, Math.round((b.pa.li - 720) / 360));
      }
    }
    if (b.pa.ls > 0 || lt) {
      const inner = paraInner(runs);
      const ordered = /^\(?(\d{1,4}[.):]?|[A-Za-z]{1,5}[.):])$/.test(lt);
      const tag = ordered ? 'ol' : 'ul';
      closeTo(level);
      const top = lists[lists.length - 1];
      if (top && top.level === level) {
        if (top.tag === tag && top.ls === b.pa.ls) { out.push(`</li><li>${inner}`); continue; }
        out.push(`</li></${lists.pop().tag}>`);
      }
      const startNum = ordered && /^\d+/.test(lt) ? parseInt(lt, 10) : 1;
      out.push(`<${tag}${tag === 'ol' && startNum > 1 ? ` start="${startNum}"` : ''}><li>${inner}`);
      lists.push({ tag, level, ls: b.pa.ls });
      continue;
    }
    closeTo(-1);
    const hl = headingLevel(b);
    if (hl) out.push(`<h${hl}${pStyle(b)}>${paraInner(runs, true)}</h${hl}>`);
    else out.push(`<p${pStyle(b)}>${paraInner(runs)}</p>`);
  }
  closeTo(-1);
  let html = out.join('\n');
  if (footnotes.length) html += `\n<hr><ol>${footnotes.map((f) => `<li>${esc(f.replace(/\s+/g, ' ').trim())}</li>`).join('')}</ol>`;
  html = html.replace(/(\n<p>\s*<\/p>)+\s*$/, '');
  const meta = [];
  const add = (k, v) => { if (v && v.trim()) meta.push([k, v.trim()]); };
  add('Title', info.title); add('Subject', info.subject); add('Author', info.author); add('Company', info.company); add('Keywords', info.keywords);
  add('Code page', ansiCp === 10000 ? 'Mac Roman' : ansiCp === 437 ? 'DOS 437' : `Windows-${ansiCp}`);
  const fontNames = [...new Set(Object.values(fonts).map((f) => f.name).filter(Boolean))];
  if (fontNames.length) add('Fonts', fontNames.slice(0, 8).join(', '));
  return { html: sanitizeKeepStyle(html), title: (info.title || '').trim(), meta, notes: [...notes] };
}

/* ------------------------------------------------------------------ */
/* HTML → RTF                                                          */
/* ------------------------------------------------------------------ */

export function rtfEscape(s) {
  let out = '';
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (ch === '\\' || ch === '{' || ch === '}') out += `\\${ch}`;
    else if (ch === '\t') out += '\\tab ';
    else if (ch === '\n') out += '\\line ';
    else if (cp === 0xa0) out += '\\~';
    else if (cp < 128) out += ch;
    else if (cp <= 0xffff) out += `\\u${cp > 32767 ? cp - 65536 : cp}?`;
    else {
      const hi = Math.floor((cp - 0x10000) / 0x400) + 0xd800;
      const lo = ((cp - 0x10000) % 0x400) + 0xdc00;
      out += `\\u${hi - 65536}?\\u${lo - 65536}?`;
    }
  }
  return out;
}

async function imageToPict(src, attrW, maxW = 600) {
  try {
    const blob = await (await fetch(src)).blob();
    const bmp = await createImageBitmap(blob);
    const w = bmp.width; const hgt = bmp.height;
    let bytes; let kind;
    if (/^image\/(png|jpeg)$/.test(blob.type)) { bytes = new Uint8Array(await blob.arrayBuffer()); kind = blob.type === 'image/png' ? 'pngblip' : 'jpegblip'; }
    else {
      const c = document.createElement('canvas'); c.width = w; c.height = hgt;
      c.getContext('2d').drawImage(bmp, 0, 0);
      const png = await new Promise((r) => c.toBlob(r, 'image/png'));
      bytes = new Uint8Array(await png.arrayBuffer()); kind = 'pngblip';
    }
    if (bmp.close) bmp.close();
    let dw = attrW && attrW > 0 ? attrW : w;
    let dh = Math.round(hgt * (dw / w));
    if (dw > maxW) { dh = Math.round(dh * (maxW / dw)); dw = maxW; }
    const hexParts = [];
    for (let i = 0; i < bytes.length; i += 64) hexParts.push(Array.from(bytes.subarray(i, i + 64), (b) => (b < 16 ? '0' : '') + b.toString(16)).join(''));
    return `{\\*\\shppict{\\pict\\${kind}\\picw${w}\\pich${hgt}\\picwgoal${dw * 15}\\pichgoal${dh * 15}\n${hexParts.join('\n')}}}`;
  } catch (e) {
    console.warn('RTF image skipped', e);
    return '';
  }
}

const RTF_SIZES = { a4: [210, 297], letter: [215.9, 279.4], legal: [215.9, 355.6], a5: [148, 210], a3: [297, 420] };

/** Convert (sanitized) HTML into an RTF document string (Unicode-safe, with embedded PNG/JPEG images). */
export async function htmlToRtf(html, { font = 'Calibri', sizePt = 11, title = '', page = 'a4', landscape = false, marginMm = 25 } = {}) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  // Colour table: 1 = black, 2 = link blue, 3 = light grey (code/header shading); more are added on demand.
  const colors = ['000000', '0563C1', 'F2F2F2'];
  const colorIdx = (hex) => { let k = colors.indexOf(hex); if (k < 0) { colors.push(hex); k = colors.length - 1; } return k + 1; };
  const fs = Math.round(sizePt * 2);
  const images = new Map();
  for (const img of tpl.content.querySelectorAll('img')) {
    const s = img.getAttribute('src') || '';
    if (/^(data:image\/|blob:)/.test(s)) images.set(img, await imageToPict(s, +img.getAttribute('width') || 0));
  }
  const parts = [];
  const cssColor = (v) => {
    const m = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(v) || /#([0-9a-f]{6})\b/i.exec(v);
    if (!m) return null;
    return m.length === 4 ? [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase() : m[1].toUpperCase();
  };
  const inline = (node) => {
    let s = '';
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { s += rtfEscape(c.data.replace(/\s+/g, ' ')); continue; }
      if (c.nodeType !== 1) continue;
      const t = c.tagName;
      if (t === 'BR') { s += '\\line '; continue; }
      if (t === 'IMG') { s += images.get(c) || (c.getAttribute('alt') ? rtfEscape(`[${c.getAttribute('alt')}]`) : ''); continue; }
      let pre = '';
      if (t === 'STRONG' || t === 'B') pre += '\\b ';
      else if (t === 'EM' || t === 'I' || t === 'CITE' || t === 'DFN') pre += '\\i ';
      else if (t === 'U' || t === 'INS') pre += '\\ul ';
      else if (t === 'S' || t === 'DEL' || t === 'STRIKE') pre += '\\strike ';
      else if (t === 'SUP') pre += '\\super ';
      else if (t === 'SUB') pre += '\\sub ';
      else if (t === 'CODE' || t === 'KBD' || t === 'SAMP') pre += '\\f1 ';
      else if (t === 'MARK') pre += `\\highlight${colorIdx('FFFF00')} `;
      if (c.style) {
        const col = c.style.color && cssColor(c.style.color);
        if (col) pre += `\\cf${colorIdx(col)} `;
        if (c.style.fontWeight === 'bold' || +c.style.fontWeight >= 600) pre += '\\b ';
        if (c.style.fontStyle === 'italic') pre += '\\i ';
        if (/underline/.test(c.style.textDecoration || '')) pre += '\\ul ';
        const fsz = /^([\d.]+)(pt|%|em)$/.exec(c.style.fontSize || '');
        if (fsz) pre += `\\fs${Math.round(fsz[2] === 'pt' ? +fsz[1] * 2 : fs * +fsz[1] / (fsz[2] === '%' ? 100 : 1))} `;
      }
      if (t === 'A' && /^(https?:|mailto:)/i.test(c.getAttribute('href') || '')) {
        const href = c.getAttribute('href').replace(/["\\{}\s]/g, encodeURIComponent);
        s += `{\\field{\\*\\fldinst{HYPERLINK "${href}"}}{\\fldrslt{\\ul\\cf2 ${inline(c)}}}}`;
        continue;
      }
      s += `{${pre}${inline(c)}}`;
    }
    return s;
  };
  const HS = [2, 1.6, 1.35, 1.15, 1, 0.9];
  const para = (content, { align, heading, indent = 0, extra = '' } = {}) => {
    const q = { center: '\\qc', right: '\\qr', justify: '\\qj' }[align] || '\\ql';
    const hs = heading ? `\\b\\fs${Math.round(fs * HS[heading - 1])}` : `\\fs${fs}`;
    return `{\\pard\\plain${q}\\sa160${heading ? `\\sb240\\keepn\\s${heading}\\outlinelevel${heading - 1}` : ''}${indent ? `\\li${indent}` : ''}${extra} ${hs} ${content}\\par}`;
  };
  const walk = (node, depth = 0, quote = 0) => {
    const base = quote * 720;
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { if (c.data.trim()) parts.push(para(rtfEscape(c.data.trim()), { indent: base })); continue; }
      if (c.nodeType !== 1) continue;
      const t = c.tagName;
      const align = c.style ? c.style.textAlign : '';
      if (/^H[1-6]$/.test(t)) parts.push(para(inline(c), { align, heading: +t[1], indent: base }));
      else if (t === 'P' || t === 'FIGCAPTION' || t === 'DT' || t === 'ADDRESS') {
        if (c.getAttribute('data-page-break') === '1') parts.push('\\page');
        else parts.push(para(inline(c), { align, indent: base }));
      } else if (t === 'DD') parts.push(para(inline(c), { indent: base + 720 }));
      else if (t === 'PRE') parts.push(para(`{\\f1\\fs${Math.round(fs * 0.9)} ${rtfEscape(c.textContent.replace(/\n$/, ''))}}`, { indent: base, extra: '\\cbpat3' }));
      else if (t === 'BLOCKQUOTE') walk(c, depth, quote + 1);
      else if (t === 'UL' || t === 'OL') {
        let num = +c.getAttribute('start') || 1;
        for (const li of c.children) {
          if (li.tagName !== 'LI') continue;
          const marker = t === 'OL' ? `${num++}.` : (depth % 2 ? '\\u9702?' : '\\u8226?');
          const own = document.createElement('span');
          const nested = [];
          for (const k of li.childNodes) {
            if (k.nodeType === 1 && (k.tagName === 'UL' || k.tagName === 'OL')) nested.push(k);
            else if (k.nodeType === 1 && k.tagName === 'P') own.append(...[...k.childNodes].map((x) => x.cloneNode(true)), ' ');
            else own.append(k.cloneNode(true));
          }
          const ind = base + 360 * (depth + 1) + 360;
          parts.push(para(`${marker}\\tab ${inline(own)}`, { indent: ind, extra: `\\fi-360\\tx${ind}` }));
          for (const k of nested) walk({ childNodes: [k] }, depth + 1, quote);
        }
      } else if (t === 'TABLE') {
        const rows = [...c.querySelectorAll('tr')].filter((r) => r.closest('table') === c);
        const cols = Math.max(1, ...rows.map((r) => [...r.children].reduce((a, td) => a + (+td.getAttribute('colspan') || 1), 0)));
        const cw = Math.floor((9000 - base) / cols);
        for (const r of rows) {
          let def = `\\trowd\\trgaph108\\trleft${base}`;
          let x = base;
          const cells = [...r.children].filter((td) => /^T[HD]$/.test(td.tagName));
          for (const td of cells) {
            x += cw * (+td.getAttribute('colspan') || 1);
            def += `${td.tagName === 'TH' ? '\\clcbpat3' : ''}\\clbrdrt\\brdrs\\brdrw10\\clbrdrl\\brdrs\\brdrw10\\clbrdrb\\brdrs\\brdrw10\\clbrdrr\\brdrs\\brdrw10\\cellx${x}`;
          }
          const body = cells.map((td) => `\\pard\\plain\\intbl\\fs${fs} ${td.tagName === 'TH' ? '{\\b ' : '{'}${inline(td)}}\\cell`).join('');
          parts.push(`${def}\n${body}\\row`);
        }
        parts.push(`{\\pard\\plain\\fs${fs}\\par}`);
      } else if (t === 'HR') parts.push('{\\pard\\plain\\brdrb\\brdrs\\brdrw10\\brsp20\\sa160\\par}');
      else if (t === 'IMG') parts.push(para(images.get(c) || rtfEscape(c.getAttribute('alt') ? `[${c.getAttribute('alt')}]` : ''), { align: 'center', indent: base }));
      else walk(c, depth, quote);
    }
  };
  walk(tpl.content);
  let [pw, ph] = RTF_SIZES[page] || RTF_SIZES.a4;
  if (landscape) [pw, ph] = [ph, pw];
  const tw = (mm) => Math.round(mm * 56.6929);
  const colorTbl = `{\\colortbl;${colors.map((x) => `\\red${parseInt(x.slice(0, 2), 16)}\\green${parseInt(x.slice(2, 4), 16)}\\blue${parseInt(x.slice(4, 6), 16)};`).join('')}}`;
  const styleTbl = `{\\stylesheet{\\ql\\f0\\fs${fs} Normal;}${[1, 2, 3, 4, 5, 6].map((k) => `{\\s${k}\\ql\\sb240\\sa160\\keepn\\b\\f0\\fs${Math.round(fs * HS[k - 1])}\\sbasedon0\\snext0 heading ${k};}`).join('')}}`;
  return `{\\rtf1\\ansi\\ansicpg1252\\deff0\\uc1{\\fonttbl{\\f0\\fswiss\\fcharset0 ${rtfEscape(font)};}{\\f1\\fmodern\\fcharset0 Courier New;}}\n${colorTbl}\n${styleTbl}\n` +
    `{\\info{\\title ${rtfEscape(title)}}}\n\\paperw${tw(pw)}\\paperh${tw(ph)}\\margl${tw(marginMm)}\\margr${tw(marginMm)}\\margt${tw(marginMm)}\\margb${tw(marginMm)}${landscape ? '\\landscape' : ''}\\viewkind4\\f0\\fs${fs}\n${parts.join('\n')}\n}`;
}
