import { h, field, select, segmented, checkbox } from '../../ui.js';
import { textInput, textOutput, split, card } from './_text-common.js';
import { ENCODINGS, FORMATS, encodeText, decodeText, detectFormat } from './_text-encode.js';

const SEPS = [[' ', 'Space'], ['', 'None'], [',', 'Comma'], [', ', 'Comma + space'], ['\n', 'New line'], ['-', 'Dash'], [':', 'Colon']];
const BYTE_FORMATS = new Set(['binary', 'hex', 'octal', 'decimal', 'base32', 'base58', 'ascii85', 'percent']);

export async function mount(root) {
  let dir = 'encode'; let format = 'binary'; let auto = true;
  const o = { encoding: 'utf-8', sep: ' ', upper: false, prefix: '', all: false, es6: false, pad: true, wrap: true };
  const out = textOutput({ label: 'Binary', filename: () => (dir === 'encode' ? `${format}.txt` : 'decoded.txt') });
  const label = (id) => FORMATS.find((f) => f[0] === id)[1];
  const run = () => {
    const v = inp.value;
    if (!v) { out.set(''); out.setMessage(''); return; }
    try {
      if (dir === 'encode') { out.set(encodeText(v, format, o)); out.setMessage(''); }
      else {
        let f = format;
        if (auto) { const d = detectFormat(v); if (d) { f = d; if (d !== format) { format = d; fmtSel.value = d; syncOpts(); } } }
        out.set(decodeText(v, f, o)); out.setMessage(auto ? `Read as ${label(f)}.` : '');
      }
    } catch (e) { out.set(''); out.setMessage(e.message, 'err'); }
  };
  const inp = textInput({ label: 'Text', value: 'Hello, 世界 👋', onChange: run, prose: false });
  const fmtSel = select(FORMATS, format, (v) => { format = v; auto = false; autoBox.querySelector('input').checked = false; syncOpts(); run(); });
  const encField = field('Text encoding', select(ENCODINGS, o.encoding, (v) => { o.encoding = v; run(); }), 'How characters become bytes');
  const sepField = field('Separator', select(SEPS, o.sep, (v) => { o.sep = v; run(); }));
  const prefixField = field('Prefix', select([['', 'None'], ['0x', '0x'], ['\\x', '\\x'], ['0b', '0b'], ['%', '%']], '', (v) => { o.prefix = v; run(); }));
  const upperBox = checkbox('Uppercase / hex form', o.upper, (v) => { o.upper = v; run(); });
  const allBox = checkbox('Encode every character', o.all, (v) => { o.all = v; run(); });
  const es6Box = checkbox('Use \\u{...} for emoji', o.es6, (v) => { o.es6 = v; run(); });
  const autoBox = checkbox('Detect the format automatically', auto, (v) => { auto = v; run(); });
  function syncOpts() {
    const enc = dir === 'encode';
    encField.hidden = !BYTE_FORMATS.has(format);
    sepField.hidden = !enc || !['binary', 'hex', 'octal', 'decimal', 'codepoints', 'codepoints-dec'].includes(format);
    prefixField.hidden = !enc || !['binary', 'hex', 'octal'].includes(format);
    upperBox.hidden = !enc || !['hex', 'entities'].includes(format);
    allBox.hidden = !enc || !['entities', 'js-escape', 'percent'].includes(format);
    es6Box.hidden = !enc || format !== 'js-escape';
    autoBox.hidden = enc;
    inp.el.querySelector('h3').textContent = enc ? 'Text' : 'Encoded input';
    out.el.querySelector('h3').textContent = enc ? label(format) : 'Text';
  }
  const seg = segmented([['encode', 'Text → code'], ['decode', 'Code → text']], dir, (v) => { if (v === dir) return; const prev = out.text; dir = v; if (v === 'decode') { auto = true; autoBox.querySelector('input').checked = true; } syncOpts(); if (prev) inp.set(prev); else run(); });
  syncOpts();
  root.append(h('div', { class: 'tx' }, seg, card(h('div', { class: 'dv-opts' }, field('Format', fmtSel), encField, sepField, prefixField), h('div', { class: 'dv-opts' }, upperBox, allBox, es6Box, autoBox)), split(inp.el, out.el),
    h('div', { class: 'dv-muted' }, 'Looking for Base64? Use the Base64 tool. Binary, hex, octal and decimal show the bytes of the text in the chosen encoding; code points show Unicode character numbers.')));
  run();
}
