import './_docs.css';
import { simpleTool, h, field, segmented, checkbox, baseName, zipFiles } from '../../ui.js';

const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const parseXml = (s) => new DOMParser().parseFromString(s, 'application/xml');

/** Resolve a relationship target relative to the part that references it. */
function resolvePath(fromPart, target) {
  if (target.startsWith('/')) return target.slice(1);
  const parts = fromPart.split('/');
  parts.pop();
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg && seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

async function rels(zip, part) {
  const dir = part.split('/');
  const file = dir.pop();
  const relPath = [...dir, '_rels', `${file}.rels`].join('/');
  const xml = await zip.file(relPath)?.async('string');
  const map = new Map();
  if (!xml) return map;
  for (const r of parseXml(xml).getElementsByTagName('Relationship')) {
    map.set(r.getAttribute('Id'), { type: r.getAttribute('Type') || '', target: resolvePath(part, r.getAttribute('Target') || ''), external: r.getAttribute('TargetMode') === 'External' });
  }
  return map;
}

/** Paragraph texts of a slide / notes part, skipping slide-number/date/footer placeholders. */
function paragraphs(doc, { skipPlaceholders = [] } = {}) {
  const out = [];
  for (const p of doc.getElementsByTagNameNS(NS_A, 'p')) {
    // Skip placeholders like slide numbers.
    let sp = p.parentNode;
    while (sp && !(sp.namespaceURI === NS_P && (sp.localName === 'sp' || sp.localName === 'graphicFrame'))) sp = sp.parentNode;
    if (sp && skipPlaceholders.length) {
      const ph = sp.getElementsByTagNameNS(NS_P, 'ph')[0];
      if (ph && skipPlaceholders.includes(ph.getAttribute('type'))) continue;
    }
    let text = '';
    for (const n of p.childNodes) {
      if (n.namespaceURI !== NS_A) continue;
      if (n.localName === 'r' || n.localName === 'fld') text += [...n.getElementsByTagNameNS(NS_A, 't')].map((t) => t.textContent).join('');
      else if (n.localName === 'br') text += '\n';
    }
    if (text.trim()) {
      const lvl = parseInt(p.getElementsByTagNameNS(NS_A, 'pPr')[0]?.getAttribute('lvl') || '0', 10) || 0;
      const bullet = !!p.getElementsByTagNameNS(NS_A, 'buChar')[0] || !!p.getElementsByTagNameNS(NS_A, 'buAutoNum')[0];
      out.push({ text: text.replace(/\u000b/g, '\n'), lvl, bullet });
    }
  }
  return out;
}

/** Extract { slides: [{ index, title, paras, notes }], media: [{ name, blob }] } from a PPTX. */
async function extractPptx(file) {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (head[0] === 0xd0 && head[1] === 0xcf) throw new Error(`"${file.name}" is an old PowerPoint 97-2003 (.ppt) file. Save it as .pptx first.`);
  const { default: JSZip } = await import('jszip');
  let zip;
  try { zip = await JSZip.loadAsync(file); } catch { throw new Error(`"${file.name}" is not a valid .pptx file.`); }
  if (!zip.file('ppt/presentation.xml')) throw new Error(`"${file.name}" does not look like a PowerPoint presentation.`);

  // Slide order comes from presentation.xml (p:sldIdLst), not from file names.
  const pres = parseXml(await zip.file('ppt/presentation.xml').async('string'));
  const presRels = await rels(zip, 'ppt/presentation.xml');
  let slidePaths = [...pres.getElementsByTagNameNS(NS_P, 'sldId')].map((s) => presRels.get(s.getAttributeNS(NS_R, 'id'))?.target).filter((p) => p && zip.file(p));
  if (!slidePaths.length) {
    slidePaths = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
      .sort((a, b) => parseInt(a.match(/(\d+)\.xml$/)[1], 10) - parseInt(b.match(/(\d+)\.xml$/)[1], 10));
  }

  const slides = [];
  for (let i = 0; i < slidePaths.length; i++) {
    const path = slidePaths[i];
    const doc = parseXml(await zip.file(path).async('string'));
    const paras = paragraphs(doc, { skipPlaceholders: ['sldNum', 'dt', 'ftr'] });
    // Title = text of the title placeholder, if any.
    let title = '';
    for (const sp of doc.getElementsByTagNameNS(NS_P, 'sp')) {
      const ph = sp.getElementsByTagNameNS(NS_P, 'ph')[0];
      if (ph && /^(title|ctrTitle)$/.test(ph.getAttribute('type') || '')) {
        title = [...sp.getElementsByTagNameNS(NS_A, 't')].map((t) => t.textContent).join('').trim();
        break;
      }
    }
    let notes = [];
    const r = await rels(zip, path);
    for (const rel of r.values()) {
      if (/\/notesSlide$/.test(rel.type) && zip.file(rel.target)) {
        notes = paragraphs(parseXml(await zip.file(rel.target).async('string')), { skipPlaceholders: ['sldNum', 'sldImg', 'dt', 'ftr', 'hdr'] });
      }
    }
    slides.push({ index: i + 1, title, paras, notes });
  }

  const media = [];
  const mediaFiles = Object.keys(zip.files).filter((n) => /^ppt\/media\//.test(n) && !zip.files[n].dir)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  for (const n of mediaFiles) media.push({ name: n.replace(/^ppt\/media\//, ''), blob: await zip.file(n).async('blob') });
  return { slides, media };
}

function toText(slides, notes) {
  return slides.map((s) => {
    const lines = [`Slide ${s.index}${s.title ? `: ${s.title}` : ''}`, '-'.repeat(40)];
    for (const p of s.paras.filter((x, i) => !(i === 0 && s.title && x.text.trim() === s.title))) lines.push(`${'  '.repeat(p.lvl)}${p.bullet ? '• ' : ''}${p.text}`);
    if (notes && s.notes.length) { lines.push('', 'Notes:'); for (const p of s.notes) lines.push(p.text); }
    return lines.join('\n');
  }).join('\n\n') + '\n';
}

function toMarkdown(slides, notes, title) {
  const esc = (t) => t.replace(/([\\`*_[\]#<>])/g, '\\$1');
  const out = [`# ${esc(title)}`];
  for (const s of slides) {
    out.push(`## Slide ${s.index}${s.title ? `: ${esc(s.title)}` : ''}`);
    const body = s.paras.filter((p, i) => !(i === 0 && s.title && p.text.trim() === s.title));
    if (body.length) out.push(body.map((p) => (p.bullet || p.lvl ? `${'  '.repeat(p.lvl)}- ${esc(p.text)}` : esc(p.text))).join('\n'));
    if (notes && s.notes.length) out.push(`> **Notes:** ${s.notes.map((p) => esc(p.text)).join('  \n> ')}`);
  }
  return out.join('\n\n') + '\n';
}

export async function mount(root) {
  simpleTool(root, {
    accept: '.pptx,.ppsx,.potx,application/vnd.openxmlformats-officedocument.presentationml.presentation',
    dropLabel: 'Choose a PowerPoint file',
    dropHint: '.pptx files',
    defaults: { format: 'txt', notes: true, text: true, images: true },
    options(state) {
      const o = state.opts;
      return h('div', {},
        checkbox('Extract text', o.text, (v) => { o.text = v; }),
        field('Text format', segmented([['txt', 'Plain text (.txt)'], ['md', 'Markdown (.md)']], o.format, (v) => { o.format = v; })),
        checkbox('Include speaker notes', o.notes, (v) => { o.notes = v; }),
        checkbox('Extract images and media (as .zip)', o.images, (v) => { o.images = v; }));
    },
    actionLabel: 'Extract',
    async run(state, status) {
      const o = state.opts;
      if (!o.text && !o.images) throw new Error('Choose text, images, or both.');
      const f = state.files[0];
      status.busy('Reading slides...');
      const { slides, media } = await extractPptx(f);
      const name = baseName(f.name);
      const items = [];
      if (o.text) {
        const text = o.format === 'md' ? toMarkdown(slides, o.notes, name) : toText(slides, o.notes);
        items.push({ name: `${name}.${o.format}`, blob: new Blob([text], { type: o.format === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8' }), note: `${slides.length} slides` });
      }
      if (o.images) {
        if (!media.length) {
          if (!items.length) throw new Error('This presentation has no images or media.');
        } else {
          status.busy(`Zipping ${media.length} media files...`);
          items.push({ name: `${name}-media.zip`, blob: await zipFiles(media), note: `${media.length} file${media.length > 1 ? 's' : ''}` });
        }
      }
      return { items, zipName: `${name}-extracted.zip`, title: `Extracted from ${slides.length} slide${slides.length === 1 ? '' : 's'}` };
    },
  });
}
