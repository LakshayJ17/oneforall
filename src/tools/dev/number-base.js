import { h, select, field, input, numberInput, segmented } from '../../ui.js';
import { head, textarea, copyButton, kvRow, debounce } from './_dev-common.js';

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

/** Parse a string in `base` (2-36) into a BigInt. Accepts sign, 0x/0b/0o prefixes (matching base), underscores and spaces. */
export function parseBig(str, base) {
  let s = String(str).trim().toLowerCase().replace(/[_\s]/g, '');
  if (!s) throw new Error('Enter a number.');
  let neg = false;
  if (s[0] === '-' || s[0] === '+') { neg = s[0] === '-'; s = s.slice(1); }
  const pre = { 16: '0x', 2: '0b', 8: '0o' }[base];
  if (pre && s.startsWith(pre)) s = s.slice(2);
  if (!s) throw new Error('Enter a number.');
  const B = BigInt(base);
  let v = 0n;
  for (const c of s) {
    const d = DIGITS.indexOf(c);
    if (d < 0 || d >= base) throw new Error(`"${c}" is not a valid base-${base} digit.`);
    v = v * B + BigInt(d);
  }
  return neg ? -v : v;
}

export function toBase(v, base) {
  return v < 0n ? `-${(-v).toString(base)}` : v.toString(base);
}

/** Two's complement representation in `bits` (8/16/32/64). Returns null if out of range. */
export function twosComplement(v, bits) {
  const B = BigInt(bits);
  const min = -(1n << (B - 1n));
  const maxU = (1n << B) - 1n;
  if (v < min || v > maxU) return null;
  const u = v < 0n ? (1n << B) + v : v;
  const signed = u >= (1n << (B - 1n)) ? u - (1n << B) : u;
  return { unsigned: u, signed, bin: u.toString(2).padStart(bits, '0').replace(/(.{4})(?=.)/g, '$1 '), hex: u.toString(16).toUpperCase().padStart(bits / 4, '0') };
}

export function textToCodes(text, base, sep = ' ') {
  const bytes = new TextEncoder().encode(text);
  const width = { 2: 8, 8: 3, 16: 2, 10: 0 }[base] ?? 0;
  return Array.from(bytes, (b) => b.toString(base).padStart(width, '0')).join(sep);
}
export function codesToText(codes, base) {
  const toks = codes.trim().split(/[\s,;]+/).filter(Boolean);
  let parts = toks;
  // Allow unseparated hex/binary strings.
  if (toks.length === 1 && base === 16 && toks[0].length > 2) parts = toks[0].replace(/^0x/i, '').match(/.{1,2}/g);
  if (toks.length === 1 && base === 2 && toks[0].length > 8) parts = toks[0].match(/.{1,8}/g);
  const bytes = parts.map((t) => {
    const v = parseInt(t.replace(/^(0x|0b|0o)/i, ''), base);
    if (Number.isNaN(v) || v < 0 || v > 255) throw new Error(`"${t}" is not a byte in base ${base}.`);
    return v;
  });
  return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
}

export async function mount(root) {
  const st = { base: 10, custom: 36 };
  const valIn = input({ value: '255', style: { fontFamily: 'var(--mono)', fontSize: '16px' }, 'aria-label': 'Number' });
  const out = h('div', { class: 'dv-list' });
  const twos = h('div', {});
  const err = h('div', { class: 'dv-err' });

  function run() {
    err.textContent = '';
    let v;
    try { v = parseBig(valIn.value, st.base); } catch (e) { err.textContent = `✗ ${e.message}`; out.replaceChildren(); twos.replaceChildren(); return; }
    out.replaceChildren(
      kvRow('Binary (2)', toBase(v, 2)),
      kvRow('Octal (8)', toBase(v, 8)),
      kvRow('Decimal (10)', toBase(v, 10)),
      kvRow('Hexadecimal (16)', toBase(v, 16).toUpperCase()),
      kvRow(`Base ${st.custom}`, toBase(v, st.custom)),
      kvRow('Bit length', String(v < 0n ? (-v).toString(2).length : v === 0n ? 1 : v.toString(2).length), { copy: false }));
    const rows = [8, 16, 32, 64].map((b) => {
      const t = twosComplement(v, b);
      return h('tr', {}, h('th', {}, `${b}-bit`), t ? [h('td', { class: 'dv-mono' }, t.bin), h('td', { class: 'dv-mono' }, `0x${t.hex}`), h('td', { class: 'dv-mono' }, `${t.signed} / ${t.unsigned}`)] : h('td', { colspan: 3, class: 'dv-muted' }, 'Out of range'));
    });
    twos.replaceChildren(h('div', { class: 'table-scroll' }, h('table', { class: 'dv-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Width'), h('th', {}, 'Binary (two\'s complement)'), h('th', {}, 'Hex'), h('th', {}, 'Signed / unsigned'))), h('tbody', {}, rows))));
  }
  valIn.addEventListener('input', debounce(run, 100));

  // Text ↔ codes
  const tIn = textarea({ class: 'textarea dv-ta-sm', placeholder: 'Text or byte codes...', 'aria-label': 'Text input' });
  const tOut = textarea({ class: 'textarea dv-ta-sm', readonly: true, 'aria-label': 'Text output' });
  const tErr = h('div', { class: 'dv-err' });
  const tst = { dir: 'enc', base: 16 };
  function trun() {
    tErr.textContent = '';
    if (!tIn.value) { tOut.value = ''; return; }
    try { tOut.value = tst.dir === 'enc' ? textToCodes(tIn.value, tst.base) : codesToText(tIn.value, tst.base); } catch (e) { tOut.value = ''; tErr.textContent = `✗ ${e.message}`; }
  }
  tIn.addEventListener('input', debounce(trun, 100));

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'dv-card' },
      h('div', { class: 'dv-opts' },
        h('div', { style: { flex: '1', minWidth: '240px' } }, field('Number', valIn)),
        field('Input base', select([[2, 'Binary (2)'], [8, 'Octal (8)'], [10, 'Decimal (10)'], [16, 'Hex (16)'], ...Array.from({ length: 35 }, (_, i) => i + 2).filter((b) => ![2, 8, 10, 16].includes(b)).map((b) => [b, `Base ${b}`])], st.base, (v) => { st.base = +v; run(); })),
        field('Also show base', numberInput(st.custom, { min: 2, max: 36, onChange: (v) => { if (v >= 2 && v <= 36) { st.custom = v; run(); } }, style: { width: '90px' } }))),
      err, out),
    h('div', { class: 'dv-card' }, head("Two's complement"), twos),
    h('div', { class: 'dv-card' },
      head('Text ⇄ bytes (UTF-8)'),
      h('div', { class: 'dv-opts' },
        segmented([['enc', 'Text → codes'], ['dec', 'Codes → text']], tst.dir, (v) => { tst.dir = v; trun(); }),
        field('Code base', select([[16, 'Hex'], [2, 'Binary'], [10, 'Decimal'], [8, 'Octal']], tst.base, (v) => { tst.base = +v; trun(); }))),
      h('div', { class: 'dv-split' }, tIn, h('div', { class: 'dv-col' }, tOut, h('div', {}, copyButton(() => tOut.value)))), tErr)));
  run();
}
