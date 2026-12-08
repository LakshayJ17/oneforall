// LaTeX table code generation (pure functions, no DOM).

const ESC = { '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '&': '\\&', '%': '\\%', '$': '\\$', '#': '\\#', '_': '\\_', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}' };

/** Escape LaTeX special characters: & % $ # _ { } ~ ^ \ */
export function escapeLatex(s) {
  return String(s ?? '').replace(/[\\{}&%$#_~^]/g, (c) => ESC[c]);
}

/** One cell's text as LaTeX: line breaks become spaces, specials escaped when asked. */
function cellTex(text, escape) {
  const t = String(text ?? '').replace(/\s*\r?\n\s*/g, ' ').trim();
  return escape ? escapeLatex(t) : t;
}

export const POSITIONS = [['h', 'h (here)'], ['t', 't (top)'], ['b', 'b (bottom)'], ['p', 'p (own page)'], ['H', 'H (exactly here)'], ['htbp', 'htbp (best fit)']];
export const FONT_SIZES = [['', 'Normal'], ['\\small', 'Small'], ['\\footnotesize', 'Footnote'], ['\\scriptsize', 'Script'], ['\\tiny', 'Tiny'], ['\\large', 'Large']];

/** Column spec letter for a column definition. */
function colSpec(col) {
  if (col.align === 'p') {
    const w = String(col.width || '').trim() || '3cm';
    return `p{${/^[\d.]+$/.test(w) ? `${w}cm` : w}}`;
  }
  return ['l', 'c', 'r'].includes(col.align) ? col.align : 'l';
}

/**
 * Build the table.
 * model = { data: string[][], cols: [{align, width}], merges: [{r, c, span}], opts }
 * opts = { borders: 'booktabs'|'all'|'horizontal'|'none', header, boldHeader, caption, label, position, float, centering, fontSize, escape }
 * Returns { code, packages: string[], rows, cols }
 */
export function generateTable(model) {
  const o = model.opts;
  const nCols = Math.max(1, model.cols.length);
  const data = model.data.map((row) => Array.from({ length: nCols }, (_, i) => row[i] ?? ''));
  const nRows = data.length;
  const all = o.borders === 'all';
  const booktabs = o.borders === 'booktabs';
  const lines = o.borders !== 'none';
  const specs = model.cols.map(colSpec);
  const spec = all ? `|${specs.join('|')}|` : specs.join('');
  const mergeAt = new Map();
  for (const m of model.merges || []) {
    if (m.span > 1 && m.r < nRows && m.c < nCols) mergeAt.set(`${m.r}:${m.c}`, Math.min(m.span, nCols - m.c));
  }

  const rule = (kind) => (booktabs ? `\\${kind}rule` : '\\hline');
  const ind = o.float ? '    ' : '  ';
  const body = [];
  if (lines) body.push(`${ind}${rule('top')}`);
  for (let r = 0; r < nRows; r++) {
    const cells = [];
    const isHead = o.header && r === 0;
    for (let c = 0; c < nCols;) {
      const span = mergeAt.get(`${r}:${c}`) || 1;
      let t = cellTex(data[r][c], o.escape);
      if (isHead && o.boldHeader && t) t = `\\textbf{${t}}`;
      if (span > 1) {
        const left = all && c === 0 ? '|' : '';
        const right = all ? '|' : '';
        cells.push(`\\multicolumn{${span}}{${left}c${right}}{${t}}`);
      } else cells.push(t);
      c += span;
    }
    body.push(`${ind}${cells.join(' & ')} \\\\`);
    const last = r === nRows - 1;
    if (last) { if (lines) body.push(`${ind}${rule('bottom')}`); }
    else if (isHead && lines) body.push(`${ind}${rule('mid')}`);
    else if (all) body.push(`${ind}\\hline`);
  }

  const out = [];
  const tab = [`${o.float ? '  ' : ''}\\begin{tabular}{${spec}}`, ...body, `${o.float ? '  ' : ''}\\end{tabular}`];
  if (o.float) {
    out.push(`\\begin{table}[${o.position || 'h'}]`);
    if (o.centering) out.push('  \\centering');
    if (o.fontSize) out.push(`  ${o.fontSize}`);
    if (o.caption && o.caption.trim()) out.push(`  \\caption{${o.escape ? escapeLatex(o.caption.trim()) : o.caption.trim()}}`);
    if (o.label && o.label.trim()) out.push(`  \\label{${o.label.trim().replace(/[{}\\%#\s]/g, '')}}`);
    out.push(...tab, '\\end{table}');
  } else {
    if (o.centering) out.push('\\begin{center}');
    if (o.fontSize) out.push(`{${o.fontSize}`);
    out.push(...tab);
    if (o.fontSize) out.push('}');
    if (o.centering) out.push('\\end{center}');
  }
  const packages = [];
  if (booktabs) packages.push('booktabs');
  if (o.float && o.position === 'H') packages.push('float');
  return { code: `${out.join('\n')}\n`, packages, rows: nRows, cols: nCols };
}

/**
 * Parse tab-separated text as copied from Excel / Google Sheets (quoted cells may contain tabs, newlines and "").
 */
export function parseTsv(text) {
  const rows = [];
  let row = [], cell = '', i = 0, quoted = false;
  text = String(text).replace(/\r\n?/g, '\n');
  if (text.endsWith('\n')) text = text.slice(0, -1);
  while (i < text.length) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i += 2; continue; } quoted = false; i++; continue; }
      cell += ch; i++; continue;
    }
    if (ch === '"' && cell === '') { quoted = true; i++; continue; }
    if (ch === '\t') { row.push(cell); cell = ''; i++; continue; }
    if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; continue; }
    cell += ch; i++;
  }
  row.push(cell);
  rows.push(row);
  return rows;
}
