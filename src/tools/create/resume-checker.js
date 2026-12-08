// Resume ATS Checker: reads a resume (PDF via pdf.js, DOCX via mammoth, TXT/MD or pasted text) and
// a job description, then reports a keyword match score and heuristic format checks. All on the device.
import { h, icon, button, field, segmented, dropzone, createStatus, errorMessage, formatBytes } from '../../ui.js';
import { getPdfjs, openPdfjs } from '../../lib/pdf.js';
import { analyze, extractKeywords, matchKeywords, unitsFromText, headingKind } from './_resume-ats.mjs';
import './_resume.css';

const ACCEPT = '.pdf,.docx,.txt,.md,.markdown,application/pdf,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const PUA_BULLET = /^[-•●▪◦‣⁃∙·■►➢–—*-]\s*/;
const DATEISH = /^[\p{L}\s.,'’–—\-/]*\b(19|20)\d{2}\b[\p{L}\s.,'’–—\-/\d]*$/u;

/* ------------------------------------------------------------------ */
/* Readers                                                             */
/* ------------------------------------------------------------------ */

async function readPdf(file) {
  const pdfjs = await getPdfjs();
  const doc = await openPdfjs(file);
  const imgOps = new Set([pdfjs.OPS.paintImageXObject, pdfjs.OPS.paintInlineImageXObject, pdfjs.OPS.paintImageXObjectRepeat, pdfjs.OPS.paintImageMaskXObject, pdfjs.OPS.paintInlineImageXObjectGroup].filter((x) => x != null));
  const units = []; let textChars = 0; let bad = 0; let images = 0; let multiColumn = 0;
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      try { const ops = await page.getOperatorList(); for (const fn of ops.fnArray) if (imgOps.has(fn)) images++; } catch { /* ignore */ }
      const items = [];
      for (const it of tc.items) {
        if (!it.str || !it.str.trim()) continue;
        const [a, b, c, d, e, f] = it.transform;
        const fs = Math.hypot(c, d) || Math.hypot(a, b) || it.height || 10;
        items.push({ str: it.str, x: e, y: vp.height - f, w: it.width || it.str.length * fs * 0.5, fs });
        for (const ch of it.str) { if (/\s/.test(ch)) continue; textChars++; const cp = ch.codePointAt(0); if (cp === 0xfffd || (cp >= 0xe000 && cp <= 0xf8ff && !/^[-]$/.test(ch)) || cp < 0x20) bad++; }
      }
      items.sort((m, n) => m.y - n.y || m.x - n.x);
      // Lines: items whose baselines are close.
      const lines = [];
      for (const it of items) {
        const L = lines[lines.length - 1];
        if (L && Math.abs(it.y - L.y) < Math.max(2, Math.min(it.fs, L.fs) * 0.45)) L.items.push(it); else lines.push({ y: it.y, fs: it.fs, items: [it] });
      }
      // Segments: pieces of a line separated by a wide gap (right-aligned dates, or a second column).
      const segs = [];
      for (const L of lines) {
        L.items.sort((m, n) => m.x - n.x);
        let seg = null;
        for (const it of L.items) {
          const gap = seg ? it.x - seg.x1 : 0;
          if (!seg || gap > Math.max(it.fs * 2.2, 18)) {
            seg = { text: it.str, x0: it.x, x1: it.x + it.w, y: L.y, fs: it.fs, textX0: it.x, line: L, parts: 1 };
            segs.push(seg);
          } else {
            // Wider gaps get two spaces so letter-spaced headings ("W O R K  E X P") can be rebuilt below.
            const join = gap > it.fs * 0.15 && !/\s$/.test(seg.text) && !/^\s/.test(it.str) ? (gap > it.fs * 0.45 ? '  ' : ' ') : '';
            if (seg.parts === 1 && PUA_BULLET.test(seg.text) && seg.text.trim().length <= 1) seg.textX0 = it.x;
            seg.text += join + it.str; seg.x1 = Math.max(seg.x1, it.x + it.w); seg.parts++;
          }
        }
      }
      if (!segs.length) continue;
      const xs = segs.map((s) => s.x0).sort((m, n) => m - n);
      const left = xs[Math.floor(xs.length * 0.05)];
      const right = Math.max(...segs.map((s) => s.x1));
      const width = Math.max(1, right - left);
      if (isMultiColumn(segs, left, width)) multiColumn++;
      let prev = null;
      for (const sg of segs) {
        let text = sg.text.replace(/(^|\s)((?:\p{Lu} ){2,}\p{Lu})(?=\s|$)/gu, (m, a, b) => a + b.replace(/ /g, '')).replace(/\s+/g, ' ').trim();
        const marker = PUA_BULLET.test(text) && !/^[-–—]\s*\d/.test(text) && text.length > 2 && /^\S\s/.test(text) || /^[-•●▪◦‣⁃∙■►➢]/.test(text);
        if (marker) text = `• ${text.replace(PUA_BULLET, '').trim()}`;
        const wrapped = prev && !marker && !headingKind(text) && !prev.heading && prev.page === p
          && Math.abs(sg.x0 - prev.textX0) <= 4 && prev.x1 >= right - width * 0.14 && sg.y - prev.y < prev.fs * 2.2 && sg.y > prev.y
          && (!/[.!?:]$/.test(prev.text) || /^\p{Ll}/u.test(text));
        if (wrapped) { prev.text += ` ${text}`; prev.x1 = sg.x1; prev.y = sg.y; continue; }
        prev = { text, marker, indent: sg.x0 > left + 6, x1: sg.x1, y: sg.y, fs: sg.fs, textX0: marker ? sg.textX0 : sg.x0, page: p, heading: !!headingKind(text) };
        units.push(prev);
      }
    }
    const pages = doc.numPages;
    return { units: units.map(({ text, marker, indent }) => ({ text, marker, indent })), kind: 'pdf', pages, pdf: { pages, textChars, images, multiColumn, garbled: textChars ? bad / textChars : 0, scanned: textChars < 40 * pages && images > 0 } };
  } finally { doc.destroy(); }
}

/** Two or more text columns: many substantial text pieces starting at the same x well right of the left margin. */
function isMultiColumn(segs, left, width) {
  if (segs.length < 12 || width < 200) return false;
  const far = segs.filter((s) => s.x0 > left + width * 0.25 && s.text.trim().length >= 12 && !DATEISH.test(s.text.trim()));
  const buckets = new Map();
  for (const s of far) { const b = Math.round(s.x0 / 6); buckets.set(b, (buckets.get(b) || 0) + 1); }
  let best = 0;
  for (const [b, n] of buckets) best = Math.max(best, n + (buckets.get(b - 1) || 0) + (buckets.get(b + 1) || 0));
  const byLine = new Map();
  for (const s of segs) if (s.text.trim().length >= 25 && !DATEISH.test(s.text.trim())) byLine.set(s.line, (byLine.get(s.line) || 0) + 1);
  const pairLines = [...byLine.values()].filter((n) => n >= 2).length;
  return (best >= 8 && best >= segs.length * 0.2) || pairLines >= 6;
}

async function readDocx(file) {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (head[0] === 0xd0 && head[1] === 0xcf) throw new Error('This is an old Word 97-2003 (.doc) file. Save it as .docx or PDF first.');
  if (!(head[0] === 0x50 && head[1] === 0x4b)) throw new Error('This file is not a valid .docx document.');
  const buf = await file.arrayBuffer();
  const mammoth = await import('mammoth/mammoth.browser.js').then((m) => m.default || m);
  let html;
  try { html = (await mammoth.convertToHtml({ arrayBuffer: buf.slice(0) }, { convertImage: mammoth.images.imgElement(() => Promise.resolve({ src: '' })) })).value; } catch (e) { throw new Error(`Could not read this Word file: ${e.message || e}`); }
  const dom = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const units = [];
  const walk = (el) => {
    for (const c of el.children) {
      const tag = c.tagName.toLowerCase();
      if (tag === 'ul' || tag === 'ol' || tag === 'table' || tag === 'tbody' || tag === 'thead' || tag === 'tr' || tag === 'td' || tag === 'th') { walk(c); continue; }
      if (tag === 'li') {
        const own = [...c.childNodes].filter((n) => !(n.nodeType === 1 && /^(ul|ol)$/i.test(n.tagName))).map((n) => n.textContent).join('').trim();
        if (own) units.push({ text: `• ${own}`, marker: true, indent: true });
        for (const sub of c.querySelectorAll(':scope > ul, :scope > ol')) walk(sub);
        continue;
      }
      const t = c.textContent.replace(/\s+/g, ' ').trim();
      if (t) units.push({ text: t, marker: false, indent: false });
    }
  };
  walk(dom.body);
  const tables = dom.querySelectorAll('table').length;
  const images = dom.querySelectorAll('img').length;
  // Headers/footers and page count come straight from the package.
  let headerText = ''; let pages = 0;
  try {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(buf);
    for (const name of Object.keys(zip.files).filter((n) => /^word\/(header|footer)\d*\.xml$/.test(n))) {
      const xml = await zip.file(name).async('string');
      headerText += ` ${[...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(' ')}`;
    }
    const app = zip.file('docProps/app.xml');
    if (app) { const m = (await app.async('string')).match(/<Pages>(\d+)<\/Pages>/); if (m) pages = +m[1]; }
  } catch { /* optional */ }
  headerText = headerText.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
  const headerContact = /[\w.+-]+@[\w-]+\.[\w.-]+|\+?\d[\d ()-]{8,}\d/.test(headerText);
  if (headerText) units.unshift(...headerText.split(/\s{2,}/).map((t) => ({ text: t.trim(), marker: false, indent: false })).filter((u) => u.text));
  return { units, kind: 'docx', pages, docx: { tables, images, headerContact } };
}

async function readResume(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf' || file.type === 'application/pdf') return readPdf(file);
  if (ext === 'docx') return readDocx(file);
  if (ext === 'doc') throw new Error('Old .doc files are not supported. Save it as .docx or PDF first.');
  const text = await file.text();
  if (/\u0000/.test(text.slice(0, 2000))) throw new Error('This file does not look like text. Use a PDF, Word (.docx), .txt or .md file.');
  return { units: unitsFromText(text), kind: 'text' };
}

/* ------------------------------------------------------------------ */
/* UI                                                                  */
/* ------------------------------------------------------------------ */

const LEVEL_ICON = { pass: 'CircleCheck', warn: 'TriangleAlert', fail: 'CircleX', info: 'Info' };
const LEVEL_LABEL = { pass: 'Pass', warn: 'Improve', fail: 'Problem', info: 'Note' };

export async function mount(root) {
  const st = { mode: 'file', file: null, paste: '', jd: '' };
  const status = createStatus();
  const report = h('div', { class: 'rs-report' });

  const fileBox = h('div', { class: 'rs-filebox' });
  const dz = dropzone({ accept: ACCEPT, label: 'Choose your resume', hint: 'PDF, Word (.docx), .txt or .md', onFiles: ([f]) => { st.file = f; drawFile(); report.replaceChildren(); status.clear(); } });
  function drawFile() {
    if (!st.file) { fileBox.replaceChildren(dz); return; }
    fileBox.replaceChildren(h('div', { class: 'rs-file' }, icon('FileText', 20), h('span', { class: 'rs-file-name', title: st.file.name }, st.file.name), h('span', { class: 'rs-file-size' }, formatBytes(st.file.size)),
      button('Change file', () => { st.file = null; drawFile(); report.replaceChildren(); dz.open(); }, { variant: 'ghost', iconName: 'RefreshCw' })));
    // Keep the file input in the page so files handed over from other tools still arrive.
    fileBox.append(h('div', { hidden: true }, dz));
  }
  drawFile();
  const pasteBox = h('textarea', { class: 'textarea prose rs-text', rows: 12, placeholder: 'Paste the full text of your resume here.', 'aria-label': 'Resume text', oninput: (e) => { st.paste = e.target.value; } });
  const resumeBody = h('div', { class: 'rs-panel-body' }, fileBox);
  const modeSeg = segmented([['file', 'Upload file'], ['paste', 'Paste text']], st.mode, (v) => { st.mode = v; resumeBody.replaceChildren(v === 'file' ? fileBox : pasteBox); });
  const jdBox = h('textarea', { class: 'textarea prose rs-text', rows: 12, placeholder: 'Paste the job advert here to get a match score and see which keywords your resume is missing.', 'aria-label': 'Job description', oninput: (e) => { st.jd = e.target.value; } });

  const runBtn = button('Check resume', run, { variant: 'primary', iconName: 'ScanSearch', class: 'btn btn-primary btn-lg' });
  root.append(h('div', { class: 'rs-check' },
    h('div', { class: 'rs-inputs' },
      h('section', { class: 'panel rs-panel' }, h('div', { class: 'panel-head' }, h('h3', {}, 'Your resume'), modeSeg), resumeBody),
      h('section', { class: 'panel rs-panel' }, h('div', { class: 'panel-head' }, h('h3', {}, 'Job description'), h('span', { class: 'pill' }, 'Optional')), jdBox,
        h('p', { class: 'field-hint' }, 'Without a job description, only the general checks run.'))),
    h('div', { class: 'run-row' }, runBtn),
    status.el, report,
    h('p', { class: 'field-hint rs-disclaimer' }, 'This is a heuristic check that imitates how applicant tracking systems read resumes. Real ATS products differ and none of them publish their rules, so treat the score as a guide, not a prediction. Your files are read on this device and never uploaded.')));

  async function run() {
    runBtn.disabled = true; report.replaceChildren(); status.busy('Reading your resume...');
    try {
      let doc;
      if (st.mode === 'file') {
        if (!st.file) throw new Error('Choose a resume file first, or switch to "Paste text".');
        doc = await readResume(st.file);
        doc.fileName = st.file.name;
      } else {
        if (st.paste.trim().split(/\s+/).length < 20) throw new Error('Paste the full text of your resume first.');
        doc = { units: unitsFromText(st.paste), kind: 'text' };
      }
      status.busy('Checking...');
      const res = analyze(doc);
      const text = doc.units.map((u) => u.text).join('\n');
      const jd = st.jd.trim();
      const kw = jd && jd.split(/\s+/).length >= 5 ? extractKeywords(jd) : null;
      const match = kw && kw.length && text.trim() ? matchKeywords(kw, text) : null;
      status.clear();
      report.replaceChildren(renderReport(res, match, kw, text, doc));
      report.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) { console.warn(e); status.error(errorMessage(e)); } finally { runBtn.disabled = false; }
  }
}

function renderReport(res, match, kw, text, doc) {
  const counts = { pass: 0, warn: 0, fail: 0, info: 0 };
  for (const c of res.checks) counts[c.level]++;
  const scanned = doc.kind === 'pdf' && res.checks.some((c) => c.id === 'pdf-text' && c.level === 'fail');
  const cards = [];
  if (match && !scanned) {
    const lvl = match.score >= 75 ? 'pass' : match.score >= 50 ? 'warn' : 'fail';
    cards.push(h('div', { class: `rs-card rs-score rs-${lvl}` },
      h('div', { class: 'rs-card-label' }, 'Keyword match'),
      h('div', { class: 'rs-big' }, String(match.score), h('span', { class: 'rs-of' }, '/100')),
      h('div', { class: 'rs-meter', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(match.score), 'aria-label': 'Keyword match score' }, h('div', { style: { width: `${match.score}%` } })),
      h('div', { class: 'rs-card-sub' }, `${lvl === 'pass' ? 'Strong match' : lvl === 'warn' ? 'Fair match' : 'Weak match'} · ${match.matched.length} of ${match.total} terms found`)));
  } else if (!scanned) {
    cards.push(h('div', { class: 'rs-card' }, h('div', { class: 'rs-card-label' }, 'Keyword match'), h('div', { class: 'rs-card-sub' }, 'Paste a job description to get a match score and the keywords you are missing.')));
  }
  cards.push(h('div', { class: 'rs-card' },
    h('div', { class: 'rs-card-label' }, 'Format and content checks'),
    h('div', { class: 'rs-tally' },
      h('span', { class: `rs-tl${counts.pass ? ' rs-pass' : ''}` }, icon('CircleCheck', 16), `${counts.pass} passed`),
      h('span', { class: `rs-tl${counts.warn ? ' rs-warn' : ''}` }, icon('TriangleAlert', 16), `${counts.warn} to improve`),
      h('span', { class: `rs-tl${counts.fail ? ' rs-fail' : ''}` }, icon('CircleX', 16), `${counts.fail} problem${counts.fail === 1 ? '' : 's'}`)),
    h('div', { class: 'rs-card-sub' }, [`${res.stats.words.toLocaleString('en')} words`, res.stats.pages ? `${res.stats.pages} page${res.stats.pages > 1 ? 's' : ''}` : '', `${res.stats.bullets} bullet point${res.stats.bullets === 1 ? '' : 's'}`].filter(Boolean).join(' · '))));

  const parts = [h('div', { class: 'rs-cards' }, cards)];

  if (match && !scanned) {
    const pill = (k, found) => h('span', { class: `rs-kw ${found ? 'rs-kw-yes' : 'rs-kw-no'}`, title: `${k.count}× in the job description${found ? `, ${k.found}× in your resume` : ''}` },
      k.label, k.count > 1 ? h('span', { class: 'rs-kw-n' }, `×${k.count}`) : null);
    parts.push(h('section', { class: 'panel rs-sec' },
      h('h3', { class: 'rs-h' }, 'Keywords from the job description'),
      h('div', { class: 'rs-kw-cols' },
        h('div', {}, h('div', { class: 'rs-kw-head' }, icon('CircleX', 16), `Missing (${match.missing.length})`),
          match.missing.length ? h('div', { class: 'rs-kws' }, match.missing.map((k) => pill(k, false))) : h('p', { class: 'field-hint' }, 'None. Every term was found.')),
        h('div', {}, h('div', { class: 'rs-kw-head' }, icon('CircleCheck', 16), `Found (${match.matched.length})`),
          match.matched.length ? h('div', { class: 'rs-kws' }, match.matched.map((k) => pill(k, true))) : h('p', { class: 'field-hint' }, 'None of the terms were found.'))),
      h('p', { class: 'field-hint' }, 'Most important first. ×2 means the term appears twice in the job description. Only add terms that are true for you, ideally in context ("Built REST APIs in Go") rather than as a list.'),
      h('details', { class: 'rs-how' }, h('summary', {}, 'How the score is calculated'),
        h('p', {}, `The checker picks the ${match.total} most important terms in the job description: single words and two- or three-word phrases, ignoring common words and job-advert filler ("team", "strong", "experience"...). Each term gets a weight: the number of times it appears, doubled for recognised skills and tools, ×1.5 for names written with capitals or symbols (AWS, C++, Node.js), and ×1.2 for phrases. Plurals, letter case and common spellings (JS/JavaScript, k8s/Kubernetes, ML/machine learning) are treated as the same term.`),
        h('p', {}, 'The score is the share of total weight whose terms appear somewhere in your resume. It does not judge context, seniority or how well you write. A human reader will.'))));
  }

  const groups = ['File', 'Contact', 'Structure', 'Content'];
  const order = { fail: 0, warn: 1, info: 2, pass: 3 };
  for (const g of groups) {
    const list = res.checks.filter((c) => c.group === g).sort((a, b) => order[a.level] - order[b.level]);
    if (!list.length) continue;
    parts.push(h('section', { class: 'panel rs-sec' }, h('h3', { class: 'rs-h' }, g),
      h('ul', { class: 'rs-checks' }, list.map((c) => h('li', { class: `rs-chk rs-${c.level}`, 'data-id': c.id },
        h('span', { class: 'rs-chk-ic', title: LEVEL_LABEL[c.level] }, icon(LEVEL_ICON[c.level], 18)),
        h('div', { class: 'rs-chk-body' },
          h('div', { class: 'rs-chk-title' }, h('span', { class: 'rs-sr' }, `${LEVEL_LABEL[c.level]}: `), c.title),
          c.why ? h('div', { class: 'rs-chk-why' }, c.why) : null,
          c.fix ? h('div', { class: 'rs-chk-fix' }, h('strong', {}, 'How to fix: '), c.fix) : null))))));
  }

  parts.push(h('details', { class: 'panel rs-sec rs-raw' }, h('summary', {}, 'Text the checker extracted'),
    h('p', { class: 'field-hint' }, 'This is roughly what a parser sees, in reading order. If words are jumbled or missing here, an ATS will struggle too.'),
    h('pre', { class: 'rs-pre' }, text || '(no text)')));
  return h('div', { class: 'rs-report-inner' }, parts);
}
