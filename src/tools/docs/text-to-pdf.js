import './_docs.css';
import { h, field, select, segmented, slider, checkbox, button, createStatus, errorMessage, results, dropzone, baseName, input } from '../../ui.js';
import { PAGE_SIZES, winAnsi, newCharStats } from './_docs-htmlpdf.js';
import { decodeText } from './_docs-sheet.js';

export async function mount(root) {
  const o = { font: 'helvetica', size: 11, lh: 1.4, margin: 20, page: 'a4', orient: 'portrait', numbers: true, name: 'document' };
  const status = createStatus();
  const area = h('textarea', { class: 'textarea prose', style: { minHeight: '360px' }, placeholder: 'Paste or type your text here, or open a .txt file...', 'aria-label': 'Text', spellcheck: 'true' });
  const stats = h('span', { class: 'small muted' }, '0 characters');
  area.addEventListener('input', () => { stats.textContent = `${area.value.length.toLocaleString()} characters · ${(area.value.match(/\S+/g) || []).length.toLocaleString()} words`; });
  const nameInput = input({ value: o.name, oninput: (e) => { o.name = e.target.value; }, 'aria-label': 'File name' });
  const picker = dropzone({
    accept: '.txt,.text,.log,.csv,.md,.json,.xml,.ini,.cfg,.yaml,.yml,text/*', compact: true, label: 'Open a text file',
    onFiles: async ([f]) => {
      area.value = decodeText(new Uint8Array(await f.arrayBuffer()));
      o.name = baseName(f.name); nameInput.value = o.name;
      area.dispatchEvent(new Event('input'));
    },
  });
  picker.style.marginTop = '0';
  const out = h('div', { style: { marginTop: '20px' } });
  const runBtn = button('Create PDF', run, { iconName: 'Zap', class: 'btn btn-primary btn-lg' });

  root.append(h('div', { class: 'work-grid' },
    h('div', { class: 'panel stack' },
      h('div', { class: 'dx-bar' }, picker, stats),
      area),
    h('div', { class: 'work-side' },
      h('div', { class: 'opts' }, h('div', {},
        field('File name', nameInput),
        h('div', { class: 'grid2' },
          field('Font', select([['helvetica', 'Helvetica (sans)'], ['times', 'Times (serif)'], ['courier', 'Courier (monospace)']], o.font, (v) => { o.font = v; })),
          field('Font size', select([8, 9, 10, 11, 12, 14, 16, 18, 24].map((n) => [n, `${n} pt`]), o.size, (v) => { o.size = +v; }))),
        h('div', { class: 'grid2' },
          field('Page size', select(Object.entries(PAGE_SIZES).map(([k, v]) => [k, v.label]), o.page, (v) => { o.page = v; })),
          field('Orientation', segmented([['portrait', 'Portrait'], ['landscape', 'Landscape']], o.orient, (v) => { o.orient = v; }))),
        field('Line spacing', slider(o.lh, { min: 1, max: 2, step: 0.05, format: (v) => `${v.toFixed(2)}×`, onChange: (v) => { o.lh = v; } })),
        field('Margins', slider(o.margin, { min: 5, max: 40, format: (v) => `${v} mm`, onChange: (v) => { o.margin = v; } })),
        checkbox('Add page numbers', o.numbers, (v) => { o.numbers = v; }),
        h('p', { class: 'note' }, 'Uses the standard PDF fonts, which cover English and Western European languages. For other scripts, open the text in Markdown to HTML / PDF and use Print / Save as PDF.'))),
      h('div', { class: 'run-row' }, runBtn),
      status.el)),
  out);

  async function run() {
    const text = area.value.replace(/\r\n?/g, '\n');
    if (!text.trim()) { status.error('Enter or open some text first.'); return; }
    runBtn.disabled = true;
    status.busy('Creating PDF...');
    try {
      const { jsPDF } = await import('jspdf');
      const size = PAGE_SIZES[o.page];
      const land = o.orient === 'landscape';
      const doc = new jsPDF({ unit: 'pt', format: [size.w, size.h], orientation: land ? 'landscape' : 'portrait', compress: true });
      const pw = doc.internal.pageSize.getWidth();
      const ph = doc.internal.pageSize.getHeight();
      const m = (o.margin / 25.4) * 72;
      const footer = o.numbers ? 18 : 0;
      const width = pw - m * 2;
      const lineH = o.size * o.lh;
      const maxY = ph - m - footer;
      doc.setFont(o.font, 'normal');
      doc.setFontSize(o.size);
      doc.setTextColor(20, 20, 25);
      doc.setProperties({ title: o.name || 'document', creator: 'OneForAll' });
      const st = newCharStats();
      const safe = winAnsi(text.replace(/\t/g, '    '), st);
      // Wrap each source line; splitTextToSize also breaks words longer than the line.
      const lines = [];
      for (const para of safe.split('\n')) {
        if (para === '') { lines.push(''); continue; }
        // Keep leading indentation (important for code/logs in Courier).
        const indent = para.match(/^ */)[0];
        const wrapped = doc.splitTextToSize(para, width);
        wrapped.forEach((l, i) => lines.push(i === 0 ? l : (o.font === 'courier' ? indent : '') + l));
      }
      while (lines.length && lines[lines.length - 1] === '') lines.pop();
      if (lines.length > 200000) throw new Error('This text is too long to convert in the browser. Split it into smaller parts.');
      let y = m + o.size; // first baseline
      for (let i = 0; i < lines.length; i++) {
        if (y > maxY + 0.01) { doc.addPage([size.w, size.h], land ? 'landscape' : 'portrait'); y = m + o.size; }
        if (lines[i]) doc.text(lines[i], m, y, { baseline: 'alphabetic' });
        y += lineH;
        if (i % 2000 === 1999) { status.progress(i / lines.length); await new Promise((r) => setTimeout(r, 0)); }
      }
      const pages = doc.getNumberOfPages();
      if (o.numbers) {
        for (let p = 1; p <= pages; p++) {
          doc.setPage(p);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9);
          doc.setTextColor(120, 120, 130);
          doc.text(`${p} / ${pages}`, pw / 2, ph - m + 4, { align: 'center' });
        }
      }
      const blob = new Blob([doc.output('blob')], { type: 'application/pdf' });
      const name = (o.name || 'document').replace(/[\\/:*?"<>|]+/g, '').trim() || 'document';
      status.clear();
      if (st.unsupported) status.info(`${st.unsupported} character(s) like "${[...st.samples].join(' ')}" are not available in the standard PDF fonts and were replaced with "?".`);
      out.replaceChildren(results([{ name: `${name}.pdf`, blob, note: `${pages} page${pages > 1 ? 's' : ''}` }], {}));
      out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) {
      console.error(e);
      status.error(errorMessage(e));
    } finally { runBtn.disabled = false; }
  }
}
