// PDF → PDF/A (archival). Embeds fonts, adds an sRGB output intent + XMP, removes what PDF/A forbids,
// optionally rasterizes pages that cannot be fixed, then re-checks the result.
import { h, icon, button, field, segmented, checkbox, select, input, results, baseName, errorMessage } from '../../ui.js';
import { pdfBlob } from '../../lib/pdf.js';
import { singleFileFlow } from './_pdf2-common.js';
import { card, badge } from './_pdf5-ui.js';
import { analyze, convertToPdfA, checkPdfA } from './_pdf5-pdfa.js';

const LEVELS = [
  ['2', 'PDF/A-2b', 'Recommended. Allows transparency, layers and JPEG 2000 (ISO 19005-2).'],
  ['1', 'PDF/A-1b', 'Oldest, strictest level (ISO 19005-1). Required by some courts and archives. No transparency or layers.'],
  ['3', 'PDF/A-3b', 'Like PDF/A-2b, but may keep attached files (e.g. e-invoices such as ZUGFeRD/Factur-X).'],
];

export async function mount(root) {
  return singleFileFlow(root, {
    dropLabel: 'Choose a PDF to convert to PDF/A',
    dropHint: 'Long-term archiving format (ISO 19005). Converted in your browser. Nothing is uploaded.',
    onFile: (file, area, { reset, status }) => flow(file, area, reset, status),
  });
}

async function flow(file, area, reset, status) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  status.busy('Inspecting the PDF...');
  let an;
  try {
    an = await analyze(bytes);
  } catch (e) {
    if (e.code !== 'NEEDS_PASSWORD') throw e;
    status.clear();
    an = await askPassword(area, bytes, status);
  }
  status.clear();
  render(file, bytes, an, area, reset, status);
}

function askPassword(area, bytes, status) {
  return new Promise((resolve) => {
    const pw = input({ type: 'password', placeholder: 'PDF password', autocomplete: 'current-password' });
    const go = async () => {
      try { status.busy('Unlocking...'); resolve(await analyze(bytes, { password: pw.value })); } catch (e) { status.error(errorMessage(e)); }
    };
    pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    area.replaceChildren(card('This PDF is password-protected',
      h('p', { class: 'p5-note' }, 'PDF/A files cannot be encrypted. Enter the password to open it; the PDF/A copy will have no password.'),
      field('Password', pw), button('Unlock', go, { iconName: 'Unlock' })));
    pw.focus();
  });
}

function render(file, bytes, an, area, reset, status) {
  const opts = { part: 2, rasterize: true, dpi: 200 };
  const fontsEmb = an.fonts.filter((f) => f.embedded);
  const fontsSub = an.fonts.filter((f) => !f.embedded && f.substitute);
  const fontsBad = an.fonts.filter((f) => !f.fixable);
  const uniq = (arr) => [...new Set(arr)];
  const pagesTxt = (ps) => (ps.length > 12 ? `${ps.slice(0, 12).map((p) => p + 1).join(', ')}, ...` : ps.map((p) => p + 1).join(', '));

  const findings = h('ul', { class: 'p5-findings' });
  const transpItem = h('li', {});
  function fill() {
    const rows = [];
    if (an.existing) rows.push(['info', `Already declares ${an.existing}. It will be re-checked and re-written as the level you choose.`]);
    if (an.encrypted) rows.push(['warn', 'Password protection will be removed (not allowed in PDF/A).']);
    rows.push(fontsEmb.length || !an.fonts.length ? ['ok', an.fonts.length ? `${fontsEmb.length} font${fontsEmb.length > 1 ? 's' : ''} already embedded.` : 'No fonts (image-only pages).'] : null);
    if (fontsSub.length) rows.push(['warn', `${fontsSub.length} font${fontsSub.length > 1 ? 's are' : ' is'} not embedded: ${uniq(fontsSub.map((f) => f.name)).join(', ')}. ${fontsSub.length > 1 ? 'They' : 'It'} will be embedded with metric-compatible open fonts (${uniq(fontsSub.map((f) => f.substitute.replace(/-?(Regular)?$/, ''))).join(', ')}), so text keeps its exact position.`]);
    if (fontsBad.length) rows.push(['bad', `${fontsBad.length} font${fontsBad.length > 1 ? 's' : ''} cannot be embedded (${uniq(fontsBad.map((f) => f.name)).join(', ')}: the font program is not in the file and no free substitute exists). ${an.unfixableFontPages.length ? `Page${an.unfixableFontPages.length > 1 ? 's' : ''} ${pagesTxt(an.unfixableFontPages)} will be converted to images with an invisible text layer.` : ''}`]);
    if (an.js || an.actions) rows.push(['warn', `${an.js + an.actions} JavaScript or forbidden action${an.js + an.actions > 1 ? 's' : ''} will be removed.`]);
    if (an.hiddenAnnots || an.forbiddenAnnots) rows.push(['warn', `${an.hiddenAnnots + an.forbiddenAnnots} hidden or unsupported annotation${an.hiddenAnnots + an.forbiddenAnnots > 1 ? 's' : ''} (e.g. media) will be removed.`]);
    if (an.embeddedFiles) rows.push(['warn', 'File attachments: kept only for PDF/A-3b, removed otherwise.']);
    if (an.lzw) rows.push(['warn', `${an.lzw} LZW-compressed stream${an.lzw > 1 ? 's' : ''} will be re-compressed.`]);
    if (an.signatures) rows.push(['bad', `This PDF is digitally signed. Conversion invalidates the signature${an.signatures > 1 ? 's' : ''}; sign the PDF/A file afterwards.`]);
    findings.replaceChildren(...rows.filter(Boolean).map(([k, t]) => h('li', { class: `p5-${k}-row` }, icon({ ok: 'CircleCheck', warn: 'TriangleAlert', bad: 'CircleX', info: 'Info' }[k], 16), h('span', {}, t))), transpItem);
    updateTransp();
  }
  function updateTransp() {
    const t = an.transparency;
    transpItem.hidden = !t.length;
    if (!t.length) return;
    transpItem.className = opts.part === 1 ? 'p5-warn-row' : 'p5-ok-row';
    transpItem.replaceChildren(icon(opts.part === 1 ? 'TriangleAlert' : 'CircleCheck', 16), h('span', {},
      opts.part === 1
        ? (opts.rasterize ? `Page${t.length > 1 ? 's' : ''} ${pagesTxt(t.map((x) => x.page))} use transparency, which PDF/A-1 forbids, so ${t.length > 1 ? 'they' : 'it'} will be flattened into images (text stays searchable).` : `Page${t.length > 1 ? 's' : ''} ${pagesTxt(t.map((x) => x.page))} use transparency, which PDF/A-1 forbids. Enable rasterizing or choose PDF/A-2b.`)
        : `Transparency on ${t.length} page${t.length > 1 ? 's' : ''} is allowed in PDF/A-${opts.part}b and kept as is.`));
  }

  const levelHint = h('p', { class: 'p5-note' }, LEVELS[0][2]);
  const levelCard = card('Conformance level',
    segmented(LEVELS.map(([v, l]) => [v, l]), '2', (v) => { opts.part = +v; levelHint.textContent = LEVELS.find((x) => x[0] === v)[2]; updateTransp(); }),
    levelHint,
    checkbox('Convert pages that can\'t be made compliant into images (keeps text searchable)', opts.rasterize, (v) => { opts.rasterize = v; updateTransp(); }),
    field('Image resolution for converted pages', select([['150', '150 dpi (smaller)'], ['200', '200 dpi'], ['300', '300 dpi (sharper)']], '200', (v) => { opts.dpi = +v; })));

  const go = button('Convert to PDF/A', async () => {
    go.disabled = true;
    try {
      const r = await convertToPdfA(bytes, { part: opts.part, password: an.password, rasterize: opts.rasterize, dpi: opts.dpi, onStatus: (m) => status.busy(m) });
      status.busy('Checking the result...');
      const checks = await checkPdfA(r.bytes, opts.part);
      const failed = checks.filter((c) => !c.ok);
      status.clear();
      if (failed.length) status.error(`Converted, but ${failed.length} check${failed.length > 1 ? 's' : ''} failed. See below.`);
      else status.success(`Converted to PDF/A-${opts.part}b. All ${checks.length} checks passed.`);
      const name = `${baseName(file.name)}-pdfa${opts.part}b.pdf`;
      const res = results([{ blob: pdfBlob(r.bytes), name, note: `PDF/A-${opts.part}b` }], { onReset: reset, title: failed.length ? 'Converted, with issues' : 'Your PDF/A file is ready' });
      area.replaceChildren(res, reportView(r.report, checks, opts.part));
    } catch (e) {
      console.error(e);
      status.error(errorMessage(e));
      go.disabled = false;
    }
  }, { iconName: 'Archive' });

  fill();
  area.replaceChildren(h('div', { class: 'p5-stack' },
    card(`What needs fixing · ${an.pages} page${an.pages > 1 ? 's' : ''}`, findings),
    levelCard,
    h('div', { class: 'run-row' }, go)));
}

function reportView(report, checks, part) {
  const list = (items, kind) => h('ul', { class: 'p5-findings' }, items.map((t) => h('li', { class: `p5-${kind}-row` }, icon(kind === 'ok' ? 'Check' : 'TriangleAlert', 16), h('span', {}, t))));
  return h('div', { class: 'p5-stack' },
    report.warnings.length ? card('Warnings', list(report.warnings, 'warn')) : null,
    card('What was changed', list(report.done.length ? report.done : ['Nothing needed changing apart from metadata.'], 'ok')),
    card(`Compliance check (PDF/A-${part}b)`,
      h('ul', { class: 'p5-checks-list' }, checks.map((c) => h('li', { class: c.ok ? 'ok' : 'bad' },
        c.ok ? badge('ok', 'Pass') : badge('bad', 'Fail'), h('span', {}, c.label), c.detail ? h('span', { class: 'p5-muted' }, c.detail) : null))),
      h('p', { class: 'p5-note' }, icon('Info', 15), ' These checks cover the requirements that most often make files fail PDF/A validation (fonts, colour, metadata, encryption, actions, annotations, transparency). They are not a certified validation. If an archive or authority requires proof, run the file through veraPDF (free, open source), the industry-standard validator.')));
}
