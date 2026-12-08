import { h, select, field, checkbox, segmented, input, button, formatBytes } from '../../ui.js';
import { head, textarea, copyButton, downloadButton, loadTextFile, debounce, kids } from './_dev-common.js';
import { XMLValidator } from 'fast-xml-parser';

const TOKEN = /<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE(?:[^[>]|\[[\s\S]*?\])*>|<\/?[A-Za-z_][^>]*>|[^<]+|</g;

export function tokenize(xml) { return xml.match(TOKEN) || []; }

const kindOf = (t) => {
  if (t.startsWith('<![CDATA[')) return 'cdata';
  if (t.startsWith('<!--')) return 'comment';
  if (t.startsWith('<?')) return 'pi';
  if (t.startsWith('<!')) return 'doctype';
  if (t.startsWith('</')) return 'close';
  if (t.startsWith('<') && t.length > 1) return /\/\s*>$/.test(t) ? 'empty' : 'open';
  return 'text';
};

/** Pretty-print XML. Elements containing only text/CDATA stay on one line; comments, CDATA, PIs and DOCTYPE are preserved. */
export function prettyXML(xml, indent = '  ') {
  const toks = tokenize(xml.replace(/^﻿/, '')).map((t) => ({ t, k: kindOf(t) }));
  const out = [];
  let depth = 0;
  for (let i = 0; i < toks.length; i++) {
    const { t, k } = toks[i];
    const pad = indent.repeat(depth);
    if (k === 'text') {
      if (!t.trim()) continue;
      out.push(pad + t.trim());
    } else if (k === 'open' && isMixed(toks, i)) {
      // Mixed content (text next to child elements): keep it on one line so no whitespace is added inside it.
      const end = matchClose(toks, i);
      out.push(pad + toks.slice(i, end + 1).map((x) => (x.k === 'text' ? x.t.replace(/\s+/g, ' ') : x.t)).join(''));
      i = end;
    } else if (k === 'open') {
      // Inline: <a>text</a> or <a><![CDATA[..]]></a> or <a></a>
      const n1 = toks[i + 1];
      const n2 = toks[i + 2];
      if (n1 && n1.k === 'close') { out.push(pad + t + n1.t); i += 1; continue; }
      if (n1 && (n1.k === 'text' || n1.k === 'cdata') && n2 && n2.k === 'close' && !/\n/.test(n1.k === 'text' ? n1.t.trim() : '')) {
        out.push(pad + t + (n1.k === 'text' ? n1.t.trim() : n1.t) + n2.t);
        i += 2;
        continue;
      }
      out.push(pad + t);
      depth++;
    } else if (k === 'close') {
      depth = Math.max(0, depth - 1);
      out.push(indent.repeat(depth) + t);
    } else {
      out.push(pad + t);
    }
  }
  return out.join('\n') + '\n';
}

function matchClose(toks, i) {
  let d = 0;
  for (let j = i; j < toks.length; j++) {
    if (toks[j].k === 'open') d++;
    else if (toks[j].k === 'close') { d--; if (d === 0) return j; }
  }
  return toks.length - 1;
}
/** True if the element opened at i directly contains both non-blank text and child elements. */
function isMixed(toks, i) {
  const end = matchClose(toks, i);
  let d = 0; let text = false; let el = false;
  for (let j = i + 1; j < end; j++) {
    const k = toks[j].k;
    if (d === 0 && k === 'text' && toks[j].t.trim()) text = true;
    if (d === 0 && (k === 'open' || k === 'empty')) el = true;
    if (k === 'open') d++; else if (k === 'close') d--;
  }
  return text && el;
}

export function minifyXML(xml, { removeComments = true } = {}) {
  return tokenize(xml.replace(/^﻿/, '')).filter((t) => {
    const k = kindOf(t);
    if (k === 'text') return t.trim() !== '';
    if (k === 'comment') return !removeComments;
    return true;
  }).map((t) => {
    const k = kindOf(t);
    if (k === 'text') return t.replace(/\s+/g, ' '); // keep single spaces: they matter in mixed content
    if (k === 'open' || k === 'empty' || k === 'close') return collapseTag(t);
    return t; // CDATA, comments, PIs and DOCTYPE are kept verbatim
  }).join('');
}

/** Collapse whitespace between attributes of a tag, leaving quoted attribute values untouched. */
function collapseTag(t) {
  let out = '';
  let q = null;
  let ws = false;
  for (const c of t) {
    if (q) { out += c; if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { if (ws && !out.endsWith('=')) out += ' '; ws = false; q = c; out += c; continue; }
    if (/\s/.test(c)) { ws = true; continue; }
    if (ws) { if (c !== '>' && c !== '/' && c !== '=' && !out.endsWith('=')) out += ' '; ws = false; }
    out += c;
  }
  return out;
}

export function validateXML(xml) {
  const r = XMLValidator.validate(xml.replace(/^﻿/, ''), { allowBooleanAttributes: true });
  if (r === true) return null;
  return { msg: r.err.msg, line: r.err.line, col: r.err.col };
}

/** Run an XPath expression. Returns { type, items: string[] }. */
export function runXPath(xml, expr) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const perr = doc.querySelector('parsererror');
  if (perr) throw new Error('XML could not be parsed.');
  const nsMap = {};
  // Collect namespace prefixes declared anywhere so expressions like //x:item work.
  for (const el of doc.getElementsByTagName('*')) for (const a of el.attributes) if (a.name.startsWith('xmlns:')) nsMap[a.name.slice(6)] = a.value;
  const defaultNs = doc.documentElement.namespaceURI;
  const resolver = (p) => nsMap[p] || (p === 'd' || p === 'default' ? defaultNs : null);
  const res = doc.evaluate(expr, doc, resolver, XPathResult.ANY_TYPE, null);
  const ser = new XMLSerializer();
  switch (res.resultType) {
    case XPathResult.NUMBER_TYPE: return { type: 'number', items: [String(res.numberValue)] };
    case XPathResult.STRING_TYPE: return { type: 'string', items: [res.stringValue] };
    case XPathResult.BOOLEAN_TYPE: return { type: 'boolean', items: [String(res.booleanValue)] };
    default: {
      const items = [];
      let n;
      while ((n = res.iterateNext()) && items.length < 1000) {
        if (n.nodeType === 2) items.push(`${n.name}="${n.value}"`);
        else if (n.nodeType === 3 || n.nodeType === 4) items.push(n.nodeValue);
        else items.push(ser.serializeToString(n).replace(/ xmlns(:\w+)?="[^"]*"/g, ''));
      }
      return { type: 'nodes', items };
    }
  }
}

export async function mount(root) {
  const st = { mode: 'format', indent: '  ', removeComments: true, fileName: 'document' };
  const inTa = textarea({ class: 'textarea dv-ta', placeholder: 'Paste XML here...', 'aria-label': 'XML input' });
  const outTa = textarea({ class: 'textarea dv-ta', readonly: true, 'aria-label': 'Result' });
  const msg = h('div', {});
  const xpIn = input({ placeholder: 'XPath, e.g. //book[@lang="en"]/title', 'aria-label': 'XPath expression', style: { fontFamily: 'var(--mono)' } });
  const xpOut = h('div', {});
  const optsBox = h('div', { class: 'dv-opts' });

  function renderOpts() {
    optsBox.replaceChildren(...kids(
      st.mode === 'format'
        ? field('Indent', select([['  ', '2 spaces'], ['    ', '4 spaces'], ['\t', 'Tab']], st.indent, (v) => { st.indent = v; run(); }))
        : checkbox('Remove comments', st.removeComments, (v) => { st.removeComments = v; run(); })));
  }

  function run() {
    const x = inTa.value;
    if (!x.trim()) { outTa.value = ''; msg.replaceChildren(); return; }
    const err = validateXML(x);
    if (err) {
      outTa.value = '';
      msg.replaceChildren(h('div', { class: 'dv-err' }, `✗ Invalid XML: ${err.msg} (line ${err.line}, column ${err.col})`));
      return;
    }
    const res = st.mode === 'format' ? prettyXML(x, st.indent) : minifyXML(x, st);
    outTa.value = res;
    msg.replaceChildren(h('div', { class: 'dv-ok' }, `✓ Valid XML · ${formatBytes(new Blob([x]).size)} → ${formatBytes(new Blob([res]).size)}`));
    runXp();
  }
  function runXp() {
    const e = xpIn.value.trim();
    if (!e || !inTa.value.trim()) { xpOut.replaceChildren(); return; }
    try {
      const r = runXPath(inTa.value, e);
      xpOut.replaceChildren(
        h('div', { class: 'dv-muted' }, r.type === 'nodes' ? `${r.items.length} match${r.items.length === 1 ? '' : 'es'}` : `Result (${r.type})`),
        h('div', { class: 'dv-out' }, r.items.join('\n') || '(no matches)'));
    } catch (er) {
      xpOut.replaceChildren(h('div', { class: 'dv-err' }, `✗ ${er.message.split('\n')[0]}`));
    }
  }
  inTa.addEventListener('input', debounce(run, 200));
  xpIn.addEventListener('input', debounce(runXp, 250));
  renderOpts();

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'dv-card' }, h('div', { class: 'dv-opts' }, segmented([['format', 'Format'], ['minify', 'Minify']], st.mode, (m) => { st.mode = m; renderOpts(); run(); }), optsBox)),
    h('div', { class: 'dv-split' },
      h('div', { class: 'dv-col' },
        head('XML input',
          loadTextFile('.xml,.svg,.xsd,.xsl,.xslt,.rss,.atom,.plist,.kml,.gpx,.config,text/xml,application/xml', (t, f) => { inTa.value = t; st.fileName = f.name.replace(/\.[^.]+$/, ''); run(); }),
          button('Sample', () => { inTa.value = '<?xml version="1.0"?><!-- catalog --><catalog><book id="1" lang="en"><title>XML Basics</title><price>9.99</price></book><book id="2" lang="fr"><title><![CDATA[Le <XML> & moi]]></title><price>12.50</price></book></catalog>'; run(); }, { variant: 'ghost', iconName: 'Sparkles' })),
        inTa, msg),
      h('div', { class: 'dv-col' },
        head('Result', copyButton(() => outTa.value), downloadButton(() => outTa.value, () => `${st.fileName}${st.mode === 'minify' ? '.min' : ''}.xml`, 'application/xml')),
        outTa)),
    h('div', { class: 'dv-card' }, h('h3', { style: { fontSize: '15px' } }, 'XPath query'), xpIn, xpOut,
      h('div', { class: 'dv-muted' }, 'Namespaced documents: use the declared prefixes, or d: for the default namespace (e.g. //d:item).'))));
}
