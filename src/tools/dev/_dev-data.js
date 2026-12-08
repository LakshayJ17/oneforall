// Parse / stringify JSON, YAML, XML, TOML and CSV (pure logic, no DOM except DOMParser-free libs).
import { load as yamlLoad, dump as yamlDump, CORE_SCHEMA, mergeTag } from 'js-yaml';
import { XMLParser, XMLBuilder, XMLValidator } from 'fast-xml-parser';
import { parse as tomlParse, stringify as tomlStringify } from 'smol-toml';
import { parseCSV, detectDelimiter, rowsToJSON, jsonToCSV } from '../utils/_utils-csv.js';
import { errorLocation } from '../utils/json-formatter.js';

export const FORMATS = [['json', 'JSON'], ['yaml', 'YAML'], ['xml', 'XML'], ['toml', 'TOML'], ['csv', 'CSV']];
export const EXT = { json: 'json', yaml: 'yaml', xml: 'xml', toml: 'toml', csv: 'csv' };
const YAML_SCHEMA = CORE_SCHEMA.withTags(mergeTag);

export class DataError extends Error {
  constructor(message, line, col) { super(message); this.line = line; this.col = col; }
}

/** Best-guess format of a text. */
export function detectFormat(text, fileName = '') {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  if (['json', 'yaml', 'yml', 'xml', 'toml', 'csv', 'tsv'].includes(ext) && fileName.includes('.')) {
    return ext === 'yml' ? 'yaml' : ext === 'tsv' ? 'csv' : ext;
  }
  const t = text.replace(/^﻿/, '').trim();
  if (!t) return null;
  if (t.startsWith('<')) return 'xml';
  if (t.startsWith('{') || t.startsWith('[')) {
    try { JSON.parse(t); return 'json'; } catch { /* could be TOML table header or YAML flow */ }
    if (/^\[[\w."' -]+\]\s*$/m.test(t.split('\n')[0]) && /^\s*[\w."-]+\s*=/m.test(t)) return 'toml';
    return 'json';
  }
  const lines = t.split(/\r?\n/).filter((l) => l.trim() && !/^\s*#/.test(l));
  if (lines.length && lines.every((l) => /^\s*(\[\[?[^\]]+\]\]?|[\w."'-]+\s*=\s*.+|[\]}"'\w,\s-]*)$/.test(l)) && lines.some((l) => /^\s*[\w."'-]+\s*=/.test(l))) return 'toml';
  if (/^---/.test(t) || lines.some((l) => /^\s*[^,"]+:\s/.test(l) || /^\s*[^,"]+:$/.test(l) || /^\s*- /.test(l))) return 'yaml';
  if (lines.length >= 1) {
    const d = detectDelimiter(t);
    const counts = lines.slice(0, 20).map((l) => l.split(d).length);
    if (counts[0] > 1 && counts.every((c) => c === counts[0])) return 'csv';
  }
  return 'yaml';
}

function xmlParserOpts(o) {
  return {
    ignoreAttributes: false,
    attributeNamePrefix: o.attrPrefix ?? '@_',
    textNodeName: '#text',
    parseTagValue: o.inferTypes !== false,
    parseAttributeValue: o.inferTypes !== false,
    trimValues: true,
    allowBooleanAttributes: true,
    commentPropName: false,
    cdataPropName: false,
    processEntities: true,
    htmlEntities: true,
  };
}

/** Parse text in `fmt` into a JS value. Throws DataError with line/col when possible. */
export function parseData(fmt, text, o = {}) {
  text = text.replace(/^﻿/, '');
  if (!text.trim()) throw new DataError('Input is empty.');
  switch (fmt) {
    case 'json': {
      try { return JSON.parse(text); } catch (e) {
        const loc = errorLocation(text, e);
        throw new DataError(`Invalid JSON: ${e.message.replace(/, ".*" is not valid JSON$/s, '').replace(/ in JSON at position \d+.*$/s, '')}`, loc?.line, loc?.col);
      }
    }
    case 'yaml': {
      try {
        const v = yamlLoad(text, { schema: YAML_SCHEMA });
        return v === undefined ? null : v;
      } catch (e) {
        const m = e.mark;
        throw new DataError(`Invalid YAML: ${(e.reason || e.message).split('\n')[0]}`, m ? m.line + 1 : undefined, m ? m.column + 1 : undefined);
      }
    }
    case 'xml': {
      const res = XMLValidator.validate(text, { allowBooleanAttributes: true });
      if (res !== true) throw new DataError(`Invalid XML: ${res.err.msg}`, res.err.line, res.err.col);
      const parser = new XMLParser(xmlParserOpts(o));
      const v = parser.parse(text);
      // Drop the XML declaration node from the data.
      if (v && typeof v === 'object') delete v['?xml'];
      return v;
    }
    case 'toml': {
      try { return toPlain(tomlParse(text)); } catch (e) {
        throw new DataError(`Invalid TOML: ${String(e.message).split('\n')[0].replace(/^Invalid TOML document: /, '')}`, e.line, e.column);
      }
    }
    case 'csv': {
      const delim = o.delimiter && o.delimiter !== 'auto' ? o.delimiter : detectDelimiter(text);
      const rows = parseCSV(text, delim);
      return rowsToJSON(rows, { header: o.header !== false, infer: o.inferTypes !== false });
    }
    default: throw new DataError(`Unknown format ${fmt}`);
  }
}

/** TOML dates → ISO strings (local dates/times keep their TOML text); null-prototype objects → plain. */
function toPlain(v) {
  if (v instanceof Date) return typeof v.toJSON === 'function' ? v.toJSON() : v.toISOString();
  if (Array.isArray(v)) return v.map(toPlain);
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = toPlain(x);
    return o;
  }
  return v;
}

const XML_NAME = /^[A-Za-z_][\w.-]*$/;
function xmlSafeKey(k, prefix) {
  if (k === '#text' || (prefix && k.startsWith(prefix))) return k;
  if (XML_NAME.test(k) && !/^xml/i.test(k)) return k;
  let s = String(k).replace(/[^\w.-]/g, '_');
  if (!/^[A-Za-z_]/.test(s) || /^xml/i.test(s)) s = `_${s}`;
  return s || '_';
}
function xmlPrepare(v, prefix) {
  if (Array.isArray(v)) return v.map((x) => xmlPrepare(x, prefix));
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) {
      if (x === null || x === undefined) { o[xmlSafeKey(k, prefix)] = ''; continue; }
      o[xmlSafeKey(k, prefix)] = xmlPrepare(x, prefix);
    }
    return o;
  }
  return v;
}

/** Stringify value as `fmt`. Returns { text, warnings[] }. */
export function stringifyData(fmt, value, o = {}) {
  const indent = o.indent ?? 2;
  const warnings = [];
  switch (fmt) {
    case 'json':
      return { text: JSON.stringify(value, null, indent === 0 ? undefined : indent === 'tab' ? '\t' : indent) ?? 'null', warnings };
    case 'yaml':
      return { text: yamlDump(value, { indent: indent === 'tab' || !indent ? 2 : indent, noRefs: true, lineWidth: -1, sortKeys: !!o.sortKeys }), warnings };
    case 'xml': {
      const prefix = o.attrPrefix ?? '@_';
      let v = xmlPrepare(value, prefix);
      const root = xmlSafeKey(o.root || 'root', prefix);
      const isObj = v && typeof v === 'object' && !Array.isArray(v);
      const keys = isObj ? Object.keys(v).filter((k) => !k.startsWith('?')) : [];
      if (!isObj) v = { [root]: Array.isArray(v) ? { [o.itemName || 'item']: v } : { '#text': v } };
      else if (keys.length !== 1 || Array.isArray(v[keys[0]]) || keys[0].startsWith(prefix) || keys[0] === '#text') v = { [root]: v };
      const builder = new XMLBuilder({
        ignoreAttributes: false, attributeNamePrefix: prefix, textNodeName: '#text',
        format: indent !== 0, indentBy: indent === 'tab' ? '\t' : ' '.repeat(indent || 2), suppressEmptyNode: true,
        processEntities: true,
      });
      const body = builder.build(v);
      return { text: `<?xml version="1.0" encoding="UTF-8"?>\n${body.trim()}\n`, warnings };
    }
    case 'toml': {
      let v = value;
      if (!v || typeof v !== 'object' || Array.isArray(v)) {
        warnings.push('TOML needs a table at the top level, so the data was wrapped in a "data" key.');
        v = { data: v };
      }
      let dropped = 0;
      const clean = (x) => {
        if (Array.isArray(x)) return x.filter((y) => { if (y === null || y === undefined) { dropped++; return false; } return true; }).map(clean);
        if (x && typeof x === 'object') {
          const out = {};
          for (const [k, y] of Object.entries(x)) {
            if (y === null || y === undefined) { dropped++; continue; }
            out[k] = clean(y);
          }
          return out;
        }
        return x;
      };
      v = clean(v);
      if (dropped) warnings.push(`TOML has no null value, so ${dropped} null value${dropped > 1 ? 's were' : ' was'} left out.`);
      try {
        return { text: tomlStringify(v), warnings };
      } catch (e) {
        throw new DataError(`Can't express this data in TOML: ${e.message}`);
      }
    }
    case 'csv': {
      const delimiter = o.delimiter && o.delimiter !== 'auto' ? o.delimiter : ',';
      return { text: jsonToCSV(value, { delimiter, header: o.header !== false, eol: '\n' }), warnings };
    }
    default: throw new DataError(`Unknown format ${fmt}`);
  }
}

export function convert(text, from, to, o = {}) {
  const value = parseData(from, text, o);
  return stringifyData(to, value, o);
}
