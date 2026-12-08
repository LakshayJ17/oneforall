import './_pdf4.css';
import { simpleTool, h, field, segmented, checkbox, input, parseRanges, baseName, canvasToBlob, readDataURL } from '../../ui.js';
import { getPdfjs, renderPage, pageCount } from '../../lib/pdf.js';
import { group } from './_pdf1-place.js';
import { pageParagraphs } from './pdf-to-word.js';
import { openPdfjsExtra, escHtml } from './_pdf4-common.js';

const BULLET = /^\s*([•▪◦●■□➢►‣⁃\-–—*·])\s+/;
const NUMBERED = /^\s*((\d{1,3}|[a-zA-Z])[.)])\s+/;

/** Classify paragraphs into blocks: { type: 'h1'..'h4' | 'p' | 'li', ordered?, align, runs }. */
export function classify(paras, bodySize) {
  return paras.map((p) => {
    const text = p.runs.map((r) => r.text).join('').trim();
    const ratio = p.size / bodySize;
    const allBold = p.runs.every((r) => r.bold || !r.text.trim());
    let type = 'p';
    let ordered = false;
    let runs = p.runs;
    if (BULLET.test(text) || NUMBERED.test(text)) {
      type = 'li';
      ordered = !BULLET.test(text);
      const re = ordered ? NUMBERED : BULLET;
      runs = stripPrefix(runs, re);
    } else if (text.length < 200) {
      if (ratio >= 1.7) type = 'h1';
      else if (ratio >= 1.35) type = 'h2';
      else if (ratio >= 1.15) type = 'h3';
      else if (allBold && text.length < 100 && !/[.,;:]$/.test(text) && ratio >= 0.95) type = 'h4';
    }
    return { type, ordered, align: p.align, runs, text };
  }).filter((b) => b.text);
}

function stripPrefix(runs, re) {
  const out = runs.map((r) => ({ ...r }));
  for (const r of out) {
    if (!r.text.trim()) { r.text = ''; continue; }
    r.text = r.text.replace(re, '');
    break;
  }
  return out.filter((r) => r.text);
}

/** Most common font size, weighted by characters. */
export function bodySizeOf(paras) {
  const tally = new Map();
  for (const p of paras) for (const r of p.runs) { const k = Math.round(r.size * 2) / 2; tally.set(k, (tally.get(k) || 0) + r.text.length); }
  return [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 12;
}

function runsHtml(runs, inHeading) {
  return runs.map((r) => {
    if (!r.text.trim()) return r.text;
    // Keep surrounding spaces outside the tags: "<strong>bold</strong> text", not "<strong>bold </strong>text".
    const lead = r.text.match(/^\s*/)[0], trail = r.text.match(/\s*$/)[0];
    let t = escHtml(r.text.trim());
    if (r.italic) t = `<em>${t}</em>`;
    if (r.bold && !inHeading) t = `<strong>${t}</strong>`;
    return lead + t + trail;
  }).join('').replace(/\s+/g, ' ').trim();
}

const mdEsc = (s) => s.replace(/([\\`*_[\]<>])/g, '\\$1');
function runsMd(runs, inHeading) {
  let out = '';
  for (const r of runs) {
    const raw = r.text;
    if (!raw.trim()) { out += raw; continue; }
    const lead = raw.match(/^\s*/)[0], trail = raw.match(/\s*$/)[0];
    let t = mdEsc(raw.trim());
    if (r.bold && !inHeading) t = `**${t}**`;
    if (r.italic) t = `*${t}*`;
    out += lead + t + trail;
  }
  return out.replace(/\*\*\s*\*\*/g, ' ').replace(/\s+/g, ' ').trim();
}

function blocksToHtml(blocks) {
  const out = [];
  let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const b of blocks) {
    const style = b.align === 'center' ? ' style="text-align:center"' : '';
    if (b.type === 'li') {
      const tag = b.ordered ? 'ol' : 'ul';
      if (list !== tag) { close(); out.push(`<${tag}>`); list = tag; }
      out.push(`  <li>${runsHtml(b.runs)}</li>`);
      continue;
    }
    close();
    const tag = b.type;
    out.push(`<${tag}${style}>${runsHtml(b.runs, tag !== 'p')}</${tag}>`);
  }
  close();
  return out.join('\n');
}

function blocksToMd(blocks) {
  const out = [];
  let prevLi = false;
  for (const b of blocks) {
    if (b.type === 'li') {
      out.push(`${b.ordered ? '1.' : '-'} ${runsMd(b.runs)}`);
      prevLi = true;
      continue;
    }
    if (prevLi) out.push('');
    prevLi = false;
    let line = runsMd(b.runs, b.type !== 'p');
    if (b.type === 'p') line = line.replace(/^(#{1,6}\s|[-+]\s|\d+[.)]\s|>)/, '\\$1');
    const prefix = { h1: '# ', h2: '## ', h3: '### ', h4: '#### ' }[b.type] || '';
    out.push(prefix + line, '');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

const PAGE_CSS = `body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;line-height:1.6;max-width:820px;margin:40px auto;padding:0 20px;color:#1d1d1f}
h1,h2,h3,h4{line-height:1.25}img.page{max-width:100%;border:1px solid #ddd;margin:12px 0}hr.page-break{border:0;border-top:1px dashed #bbb;margin:32px 0}`;

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    dropLabel: 'Choose a PDF file',
    dropHint: 'Rebuilds headings, paragraphs, lists, bold and italics from the PDF text.',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    defaults: { format: 'html', breaks: true, images: false, pages: '' },
    actionLabel: 'Convert',
    options(state) {
      const o = state.opts;
      const img = checkbox('Also embed an image of each page (keeps the exact look)', o.images, (v) => { o.images = v; });
      img.hidden = o.format === 'md';
      return h('div', {},
        group('Output', segmented([['html', 'HTML'], ['md', 'Markdown'], ['both', 'Both']], o.format, (v) => { o.format = v; img.hidden = v === 'md'; })),
        checkbox('Mark page breaks', o.breaks, (v) => { o.breaks = v; }),
        img,
        field('Pages', input({ value: o.pages, placeholder: 'All pages', oninput: (e) => { o.pages = e.target.value; } }), 'Leave empty for all pages, or e.g. 1-5.'),
        h('p', { class: 'note' }, 'Text-based PDFs only. Tables become plain paragraphs. Use PDF to Excel for tables, and OCR PDF for scans.'));
    },
    async run(state, status) {
      const o = state.opts;
      const f = state.files[0];
      const { Util } = await getPdfjs();
      status.busy('Opening PDF...');
      const doc = await openPdfjsExtra(f);
      const pages = [];
      try {
        const idx = o.pages.trim() ? parseRanges(o.pages, doc.numPages) : [...Array(doc.numPages).keys()];
        for (let k = 0; k < idx.length; k++) {
          status.progress(k / idx.length, `Reading page ${idx[k] + 1} (${k + 1} of ${idx.length})...`);
          const page = await doc.getPage(idx[k] + 1);
          const paras = await pageParagraphs(page, Util);
          let image = null;
          if (o.images && o.format !== 'md') {
            const c = await renderPage(page, 110 / 72);
            image = await readDataURL(await canvasToBlob(c, 'image/jpeg', 0.82));
          }
          page.cleanup();
          pages.push({ no: idx[k] + 1, paras, image });
        }
      } finally { doc.destroy(); }
      const allParas = pages.flatMap((p) => p.paras);
      if (!allParas.length && !o.images) throw new Error('No text found in this PDF. If it is a scan, run OCR PDF first.');
      const body = bodySizeOf(allParas);
      const title = (await (async () => { const first = classify(pages[0]?.paras || [], body).find((b) => /^h[1-3]$/.test(b.type)); return first ? first.text : baseName(f.name); })());

      const htmlParts = [], mdParts = [];
      pages.forEach((p, i) => {
        const blocks = classify(p.paras, body);
        if (i && o.breaks) { htmlParts.push(`<hr class="page-break" data-page="${p.no}">`); mdParts.push('\n---\n'); }
        if (p.image) htmlParts.push(`<img class="page" alt="Page ${p.no}" src="${p.image}">`);
        htmlParts.push(blocksToHtml(blocks));
        mdParts.push(blocksToMd(blocks));
      });
      const html = `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escHtml(title)}</title>\n<style>${PAGE_CSS}</style>\n</head>\n<body>\n${htmlParts.join('\n')}\n</body>\n</html>\n`;
      const md = `${mdParts.join('\n\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
      const base = baseName(f.name);
      const items = [];
      if (o.format !== 'md') items.push({ name: `${base}.html`, blob: new Blob([html], { type: 'text/html' }) });
      if (o.format !== 'html') items.push({ name: `${base}.md`, blob: new Blob([md], { type: 'text/markdown' }) });

      setTimeout(() => {
        const r = root.querySelector('.results');
        if (!r) return;
        const prev = h('div', { class: 'p4-preview' }, h('h4', {}, 'Preview'));
        if (o.format !== 'md') prev.append(h('iframe', { class: 'p4-iframe', sandbox: '', title: 'HTML preview', srcdoc: html }));
        if (o.format !== 'html') prev.append(h('pre', { class: 'output-box p4-code' }, md.slice(0, 20000)));
        r.append(prev);
      }, 0);
      return { items, zipName: `${base}-converted.zip` };
    },
  });
}
