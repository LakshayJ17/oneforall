// DOCX → sanitized HTML via mammoth (images embedded as data URIs).
import { sanitize } from './_docs-htmlpdf.js';

let mammothP;
export function getMammoth() {
  if (!mammothP) mammothP = import('mammoth/mammoth.browser.js').then((m) => m.default || m);
  return mammothP;
}

/** Throws a friendly error for files that are not DOCX (e.g. legacy .doc). */
export async function assertDocx(file) {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0) {
    throw new Error(`"${file.name}" is an old Word 97-2003 (.doc) file. Open it in Word, LibreOffice or Google Docs and save it as .docx first.`);
  }
  if (!(head[0] === 0x50 && head[1] === 0x4b)) throw new Error(`"${file.name}" is not a valid .docx file.`);
}

/** Returns { html (sanitized), messages } */
export async function docxToHtml(file) {
  await assertDocx(file);
  const mammoth = await getMammoth();
  const arrayBuffer = await file.arrayBuffer();
  let res;
  try {
    res = await mammoth.convertToHtml({ arrayBuffer }, {
      includeDefaultStyleMap: true,
      styleMap: ['p[style-name=\'Title\'] => h1:fresh', 'p[style-name=\'Subtitle\'] => h2:fresh', 'p[style-name=\'Quote\'] => blockquote:fresh', 'p[style-name=\'Intense Quote\'] => blockquote:fresh'],
    });
  } catch (e) {
    throw new Error(`Could not read "${file.name}": ${e.message || e}. The file may be damaged or not a Word document.`);
  }
  let html = res.value;
  try { html = await applyImageSizes(arrayBuffer, html); } catch (e) { console.warn("Could not restore image sizes", e); }
  return { html: sanitize(html), messages: res.messages || [] };
}

export async function docxToText(file) {
  await assertDocx(file);
  const mammoth = await getMammoth();
  const res = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return res.value;
}

/** mammoth drops image dimensions; restore them from the <wp:extent> of each drawing (in document order). */
async function applyImageSizes(arrayBuffer, html) {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(arrayBuffer);
  const xml = await zip.file('word/document.xml')?.async('string');
  if (!xml) return html;
  const sizes = [];
  const re = /<w:drawing>[\s\S]*?<\/w:drawing>/g;
  let m;
  while ((m = re.exec(xml))) {
    const ext = /<wp:extent\s+cx="(\d+)"\s+cy="(\d+)"/.exec(m[0]);
    if (ext && /<a:blip\b/.test(m[0])) sizes.push([Math.round(+ext[1] / 9525), Math.round(+ext[2] / 9525)]);
  }
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const imgs = tpl.content.querySelectorAll('img');
  if (!sizes.length || imgs.length !== sizes.length) return html;
  imgs.forEach((img, i) => {
    const [w, h] = sizes[i];
    if (w > 0 && h > 0) { img.setAttribute('width', w); img.setAttribute('height', h); }
  });
  return tpl.innerHTML;
}
