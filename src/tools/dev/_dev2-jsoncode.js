// JSON → types / schema / code generators. Pure functions.
// Type model ("M"): { prims:Set<'string'|'int'|'float'|'bool'>, arr:M|null, obj:Map<key,{m:M, optional:boolean}>|null, nullable:boolean, name?:string, count }

const emptyM = () => ({ prims: new Set(), arr: null, obj: null, nullable: false, count: 0, formats: null });

function strFormat(s) {
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/.test(s)) return 'date-time';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return 'date';
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s)) return 'uuid';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) return 'email';
  if (/^https?:\/\/[^\s]+$/.test(s)) return 'uri';
  return '';
}

export function infer(v) {
  const m = emptyM(); m.count = 1;
  if (v === null) m.nullable = true;
  else if (typeof v === 'string') { m.prims.add('string'); m.formats = new Set([strFormat(v)]); } else if (typeof v === 'boolean') m.prims.add('bool');
  else if (typeof v === 'number') m.prims.add(Number.isInteger(v) && Math.abs(v) <= Number.MAX_SAFE_INTEGER ? 'int' : 'float');
  else if (Array.isArray(v)) { let el = emptyM(); for (const x of v) el = merge(el, infer(x)); m.arr = el; } else if (typeof v === 'object') {
    m.obj = new Map();
    for (const k of Object.keys(v)) m.obj.set(k, { m: infer(v[k]), optional: false });
  }
  return m;
}

export function merge(a, b) {
  if (a.count === 0 && !a.nullable && !a.arr && !a.obj && !a.prims.size) return b;
  if (b.count === 0 && !b.nullable && !b.arr && !b.obj && !b.prims.size) return a;
  const m = emptyM();
  m.count = a.count + b.count;
  m.nullable = a.nullable || b.nullable;
  for (const p of a.prims) m.prims.add(p);
  for (const p of b.prims) m.prims.add(p);
  if (m.prims.has('int') && m.prims.has('float')) m.prims.delete('int');
  if (a.formats || b.formats) m.formats = new Set([...(a.formats || []), ...(b.formats || [])]);
  m.arr = a.arr && b.arr ? merge(a.arr, b.arr) : a.arr || b.arr;
  if (a.obj && b.obj) {
    m.obj = new Map();
    for (const [k, f] of a.obj) { const g = b.obj.get(k); m.obj.set(k, g ? { m: merge(f.m, g.m), optional: f.optional || g.optional } : { m: f.m, optional: true }); }
    for (const [k, g] of b.obj) if (!a.obj.has(k)) m.obj.set(k, { m: g.m, optional: true });
  } else m.obj = a.obj || b.obj;
  return m;
}

// ---------- naming ----------
const words = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean);
export const pascal = (s) => { const w = words(s).map((x) => x[0].toUpperCase() + x.slice(1).toLowerCase().replace(/^(.)(.*)$/, (m0, a, b) => a + b)); let r = w.join(''); if (!r) r = 'Field'; if (/^\d/.test(r)) r = `N${r}`; return r; };
export const camel = (s) => { const p = pascal(s); return p[0].toLowerCase() + p.slice(1); };
export const snake = (s) => { let r = words(s).map((x) => x.toLowerCase()).join('_'); if (!r) r = 'field'; if (/^\d/.test(r)) r = `n${r}`; return r; };
const singular = (s) => (/ies$/i.test(s) ? s.replace(/ies$/i, 'y') : /(ss|us|is)$/i.test(s) ? s : /(ch|sh|x|z|s)es$/i.test(s) ? s.replace(/es$/i, '') : /s$/i.test(s) ? s.replace(/s$/i, '') : s);

/** Assign unique type names to every object shape. Returns ordered list of named object types (dependencies first is not required). */
export function nameTypes(root, rootName = 'Root') {
  const list = []; const used = new Map(); const bySig = new Map();
  const sig = (m) => {
    const parts = [];
    if (m.prims.size) parts.push([...m.prims].sort().join('|'));
    if (m.arr) parts.push(`[${sig(m.arr)}]`);
    if (m.obj) parts.push(`{${[...m.obj].map(([k, f]) => `${JSON.stringify(k)}${f.optional ? '?' : ''}:${sig(f.m)}`).join(',')}}`);
    if (m.nullable) parts.push('null');
    return parts.join('|') || 'any';
  };
  const visit = (m, hint) => {
    if (m.obj) {
      const s = sig(m);
      const prev = bySig.get(s);
      if (prev && m.obj.size) { m.name = prev; } else {
        let base = pascal(hint) || 'Item'; let name = base; let i = 2;
        while (used.has(name)) name = `${base}${i++}`;
        used.set(name, true); m.name = name; if (m.obj.size) bySig.set(s, name);
        list.push(m);
        for (const [k, f] of m.obj) visit(f.m, k);
      }
    }
    if (m.arr) { const one = singular(hint); visit(m.arr, one === hint ? `${hint} Item` : one); }
  };
  visit(root, rootName);
  return list;
}

/** Order named types so that every type comes after the types it uses. */
export function topo(types) {
  const byName = new Map(types.map((t) => [t.name, t]));
  const deps = (m, acc) => { if (m.obj && m.name) acc.add(m.name); else if (m.obj) for (const f of m.obj.values()) deps(f.m, acc); if (m.arr) deps(m.arr, acc); return acc; };
  const out = []; const done = new Set();
  const go = (t) => {
    if (done.has(t.name)) return; done.add(t.name);
    for (const f of t.obj.values()) for (const d of deps(f.m, new Set())) if (byName.has(d)) go(byName.get(d));
    out.push(t);
  };
  types.forEach(go);
  return out;
}

/** Unique identifiers for the fields of an object in a target naming style. */
function fieldNames(obj, style, reserved) {
  const seen = new Set(); const out = new Map();
  for (const k of obj.keys()) {
    let n = style(k);
    if (reserved.has(n)) n = `${n}_`;
    let u = n; let i = 2;
    while (seen.has(u)) u = `${n}${i++}`;
    seen.add(u); out.set(k, u);
  }
  return out;
}
const alts = (m) => m.prims.size + (m.arr ? 1 : 0) + (m.obj ? 1 : 0);
const isAny = (m) => alts(m) === 0;
const isIdent = (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k);

// ---------- TypeScript ----------
function tsType(m, opt = {}) {
  const a = [];
  for (const p of m.prims) a.push(p === 'int' || p === 'float' ? 'number' : p === 'bool' ? 'boolean' : 'string');
  if (m.obj) a.push(m.name);
  if (m.arr) { const el = tsType(m.arr, opt); a.push(/[|& ]/.test(el) ? `(${el})[]` : `${el}[]`); }
  const uniq = [...new Set(a)];
  if (!uniq.length) uniq.push(m.nullable ? 'null' : 'unknown'); else if (m.nullable) uniq.push('null');
  return uniq.join(' | ');
}
export function toTypeScript(value, { rootName = 'Root', style = 'interface', optionalAsUndefined = false } = {}) {
  const root = infer(value);
  const types = nameTypes(root, rootName);
  const out = [];
  for (const t of types) {
    const body = [...t.obj].map(([k, f]) => `  ${isIdent(k) ? k : JSON.stringify(k)}${f.optional ? '?' : ''}: ${tsType(f.m)}${f.optional && optionalAsUndefined ? ' | undefined' : ''};`).join('\n');
    out.push(style === 'interface' ? `export interface ${t.name} {\n${body}${body ? '\n' : ''}}` : `export type ${t.name} = {\n${body}${body ? '\n' : ''}};`);
  }
  if (!root.obj) out.unshift(`export type ${pascal(rootName)} = ${tsType(root)};`);
  return out.join('\n\n') + '\n';
}

// ---------- Zod ----------
function zodType(m) {
  const a = [];
  for (const p of m.prims) a.push(p === 'int' ? 'z.number().int()' : p === 'float' ? 'z.number()' : p === 'bool' ? 'z.boolean()' : 'z.string()');
  if (m.obj) a.push(`${m.name}Schema`);
  if (m.arr) a.push(`z.array(${zodType(m.arr)})`);
  let s = a.length === 0 ? (m.nullable ? 'z.null()' : 'z.unknown()') : a.length === 1 ? a[0] : `z.union([${a.join(', ')}])`;
  if (m.nullable && a.length) s += '.nullable()';
  return s;
}
export function toZod(value, { rootName = 'Root' } = {}) {
  const root = infer(value); const types = nameTypes(root, rootName);
  const out = ["import { z } from 'zod';"];
  for (const t of topo(types)) {
    out.push(`export const ${t.name}Schema = z.object({\n${[...t.obj].map(([k, f]) => `  ${isIdent(k) ? k : JSON.stringify(k)}: ${zodType(f.m)}${f.optional ? '.optional()' : ''},`).join('\n')}\n});\nexport type ${t.name} = z.infer<typeof ${t.name}Schema>;`);
  }
  if (!root.obj) out.push(`export const ${pascal(rootName)}Schema = ${zodType(root)};\nexport type ${pascal(rootName)} = z.infer<typeof ${pascal(rootName)}Schema>;`);
  return out.join('\n\n') + '\n';
}

// ---------- JSON Schema ----------
function schemaOf(m, opt) {
  const variants = [];
  for (const p of m.prims) {
    const s = { type: p === 'int' ? 'integer' : p === 'float' ? 'number' : p === 'bool' ? 'boolean' : 'string' };
    if (p === 'string' && opt.formats && m.formats && m.formats.size === 1) { const f = [...m.formats][0]; if (f) s.format = f; }
    variants.push(s);
  }
  if (m.arr) variants.push({ type: 'array', items: isAny(m.arr) && !m.arr.nullable ? {} : schemaOf(m.arr, opt) });
  if (m.obj) {
    const props = {}; const req = [];
    for (const [k, f] of m.obj) { props[k] = schemaOf(f.m, opt); if (!f.optional) req.push(k); }
    const s = { type: 'object', properties: props };
    if (req.length) s.required = req;
    if (opt.strict) s.additionalProperties = false;
    variants.push(s);
  }
  if (m.nullable) variants.push({ type: 'null' });
  if (!variants.length) return {};
  if (variants.length === 1) return variants[0];
  if (variants.every((v) => Object.keys(v).length === 1)) return { type: variants.map((v) => v.type) };
  if (variants.length === 2 && variants[1].type === 'null' && typeof variants[0].type === 'string') return { ...variants[0], type: [variants[0].type, 'null'] };
  return { anyOf: variants };
}
export function toJsonSchema(value, { rootName = 'Root', draft = '2020-12', strict = false, formats = true } = {}) {
  const root = infer(value);
  const id = draft === '2020-12' ? 'https://json-schema.org/draft/2020-12/schema' : 'http://json-schema.org/draft-07/schema#';
  return `${JSON.stringify({ $schema: id, title: pascal(rootName), ...schemaOf(root, { strict, formats }) }, null, 2)}\n`;
}

// ---------- Go ----------
const GO_RES = new Set();
const goName = (k) => pascal(k).replace(/(Id|Url|Api|Http|Json|Uuid|Html|Ip|Sql)(?=[A-Z]|$)/g, (x) => x.toUpperCase());
function goType(m, ptrNull = true) {
  let t;
  if (alts(m) !== 1) t = 'any';
  else if (m.obj) t = m.name;
  else if (m.arr) return `[]${goType(m.arr)}`;
  else { const p = [...m.prims][0]; t = p === 'int' ? 'int64' : p === 'float' ? 'float64' : p === 'bool' ? 'bool' : 'string'; }
  return m.nullable && ptrNull && t !== 'any' ? `*${t}` : t;
}
export function toGo(value, { rootName = 'Root' } = {}) {
  const root = infer(value); const types = nameTypes(root, rootName);
  const out = [];
  for (const t of types) {
    const names = fieldNames(t.obj, goName, GO_RES);
    const rows = [...t.obj].map(([k, f]) => [names.get(k), f.optional && !f.m.nullable && alts(f.m) === 1 && !f.m.arr ? `*${goType(f.m)}` : goType(f.m), `\`json:"${k.replace(/[`"\\]/g, '')}${f.optional ? ',omitempty' : ''}"\``]);
    const w0 = Math.max(0, ...rows.map((r) => r[0].length)); const w1 = Math.max(0, ...rows.map((r) => r[1].length));
    out.push(`type ${t.name} struct {\n${rows.map((r) => `\t${r[0].padEnd(w0)} ${r[1].padEnd(w1)} ${r[2]}`).join('\n')}${rows.length ? '\n' : ''}}`);
  }
  if (!root.obj) out.unshift(`type ${pascal(rootName)} ${goType(root)}`);
  return `package main\n\n${out.join('\n\n')}\n`;
}

// ---------- Python ----------
const PY_RES = new Set(['False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield', 'match', 'case', 'type', 'id', 'list', 'dict', 'str', 'int', 'float', 'bool', 'object', 'self']);
function pyType(m, fwd = true) {
  const a = [];
  for (const p of m.prims) a.push(p === 'int' ? 'int' : p === 'float' ? 'float' : p === 'bool' ? 'bool' : 'str');
  if (m.obj) a.push(fwd ? `"${m.name}"` : m.name);
  if (m.arr) a.push(`list[${pyType(m.arr, fwd)}]`);
  if (!a.length) return m.nullable ? 'None' : 'Any';
  if (m.nullable) a.push('None');
  return a.join(' | ');
}
const pyOrdered = topo;
export function toPython(value, { rootName = 'Root', flavor = 'dataclass' } = {}) {
  const root = infer(value); const types = nameTypes(root, rootName);
  const out = []; let needAny = false; let needField = false; let needNR = false;
  const mark = (s) => { if (/\bAny\b/.test(s)) needAny = true; return s; };
  for (const t of pyOrdered(types)) {
    const names = fieldNames(t.obj, flavor === 'typeddict' ? (k) => k : snake, flavor === 'typeddict' ? new Set() : PY_RES);
    const entries = [...t.obj];
    if (flavor === 'typeddict') {
      const allIdent = entries.every(([k]) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(k) && !PY_RES.has(k) || ['id', 'type', 'list', 'dict', 'str', 'int', 'float', 'bool', 'object', 'match', 'case', 'self'].includes(k));
      if (allIdent) {
        const rows = entries.map(([k, f]) => { const ty = mark(pyType(f.m, false)); if (f.optional) needNR = true; return `    ${k}: ${f.optional ? `NotRequired[${ty}]` : ty}`; });
        out.push(`class ${t.name}(TypedDict):\n${rows.join('\n') || '    pass'}`);
      } else {
        const rows = entries.map(([k, f]) => { const ty = mark(pyType(f.m, false)); if (f.optional) needNR = true; return `    ${JSON.stringify(k)}: ${f.optional ? `NotRequired[${ty}]` : ty},`; });
        out.push(`${t.name} = TypedDict(${JSON.stringify(t.name)}, {\n${rows.join('\n')}\n})`);
      }
    } else if (flavor === 'pydantic') {
      const rows = entries.map(([k, f]) => {
        const n = names.get(k); const ty = mark(pyType(f.m, false)); const aliased = n !== k;
        if (aliased) needField = true;
        const def = f.optional ? (aliased ? `Field(default=None, alias=${JSON.stringify(k)})` : 'None') : (aliased ? `Field(alias=${JSON.stringify(k)})` : '');
        return `    ${n}: ${f.optional && !f.m.nullable ? `${ty} | None` : ty}${def ? ` = ${def}` : ''}`;
      });
      out.push(`class ${t.name}(BaseModel):\n${rows.join('\n') || '    pass'}`);
    } else {
      // dataclass: required fields first
      const req = entries.filter(([, f]) => !f.optional); const optl = entries.filter(([, f]) => f.optional);
      const rows = [...req.map(([k, f]) => `    ${names.get(k)}: ${mark(pyType(f.m, false))}${names.get(k) !== k ? `  # JSON key: ${JSON.stringify(k)}` : ''}`),
        ...optl.map(([k, f]) => `    ${names.get(k)}: ${mark(pyType(f.m, false))}${f.m.nullable ? '' : ' | None'} = None${names.get(k) !== k ? `  # JSON key: ${JSON.stringify(k)}` : ''}`)];
      out.push(`@dataclass\nclass ${t.name}:\n${rows.join('\n') || '    pass'}`);
    }
  }
  if (!root.obj) out.push(`${pascal(rootName)} = ${mark(pyType(root, false))}`);
  const imp = ['from __future__ import annotations', ''];
  if (flavor === 'dataclass') imp.push('from dataclasses import dataclass');
  const typing = [needAny ? 'Any' : '', flavor === 'typeddict' && needNR ? 'NotRequired' : '', flavor === 'typeddict' ? 'TypedDict' : ''].filter(Boolean);
  if (typing.length) imp.push(`from typing import ${typing.join(', ')}`);
  if (flavor === 'pydantic') imp.push(`from pydantic import BaseModel${needField ? ', Field' : ''}`);
  return `${imp.join('\n')}\n\n\n${out.join('\n\n\n')}\n`;
}

// ---------- Java ----------
const JAVA_RES = new Set('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null record var yield'.split(' '));
function javaType(m, boxed = false) {
  if (alts(m) !== 1) return 'Object';
  if (m.obj) return m.name;
  if (m.arr) return `List<${javaType(m.arr, true)}>`;
  const p = [...m.prims][0]; const nul = boxed || m.nullable;
  return p === 'int' ? (nul ? 'Long' : 'long') : p === 'float' ? (nul ? 'Double' : 'double') : p === 'bool' ? (nul ? 'Boolean' : 'boolean') : 'String';
}
export function toJava(value, { rootName = 'Root' } = {}) {
  const root = infer(value); const types = nameTypes(root, rootName);
  const out = []; let list = false;
  for (const t of types) {
    const names = fieldNames(t.obj, camel, JAVA_RES);
    const rows = [...t.obj].map(([k, f]) => { const ty = javaType(f.m, f.optional); if (ty.includes('List<')) list = true; return `        @JsonProperty(${JSON.stringify(k)}) ${ty} ${names.get(k)}`; });
    out.push(`    @JsonIgnoreProperties(ignoreUnknown = true)\n    public record ${t.name}(\n${rows.join(',\n')}\n    ) {}`);
  }
  const rootT = javaType(root); if (rootT.includes('List<')) list = true;
  return `import com.fasterxml.jackson.annotation.JsonIgnoreProperties;\nimport com.fasterxml.jackson.annotation.JsonProperty;\n${list ? 'import java.util.List;\n' : ''}\npublic class Models {\n${!root.obj ? `    // Root value: ${rootT}\n\n` : ''}${out.join('\n\n')}\n}\n`;
}

// ---------- C# ----------
const CS_RES = new Set('abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while'.split(' '));
function csType(m, optional = false) {
  let t;
  if (alts(m) !== 1) t = 'JsonElement';
  else if (m.obj) t = m.name;
  else if (m.arr) t = `List<${csType(m.arr)}>`;
  else { const p = [...m.prims][0]; t = p === 'int' ? 'long' : p === 'float' ? 'double' : p === 'bool' ? 'bool' : 'string'; }
  return (m.nullable || optional) ? `${t}?` : t;
}
export function toCSharp(value, { rootName = 'Root' } = {}) {
  const root = infer(value); const types = nameTypes(root, rootName);
  const out = [];
  for (const t of types) {
    const names = fieldNames(t.obj, (k) => { const n = pascal(k); return n === t.name ? `${n}Value` : n; }, CS_RES);
    const rows = [...t.obj].map(([k, f]) => {
      const ty = csType(f.m, f.optional);
      const needsInit = !ty.endsWith('?') && (ty === 'string' || ty.startsWith('List<') || f.m.obj);
      return `    [JsonPropertyName(${JSON.stringify(k)})]\n    public ${ty} ${names.get(k)} { get; set; }${needsInit ? (ty === 'string' ? ' = "";' : ' = new();') : ''}`;
    });
    out.push(`public class ${t.name}\n{\n${rows.join('\n\n')}\n}`);
  }
  if (!root.obj) out.unshift(`// Root value: ${csType(root)}`);
  return `using System.Collections.Generic;\nusing System.Text.Json;\nusing System.Text.Json.Serialization;\n\n${out.join('\n\n')}\n`;
}

// ---------- Rust ----------
const RUST_RES = new Set('as break const continue crate else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while async await dyn abstract become box do final macro override priv typeof unsized virtual yield try'.split(' '));
function rustType(m, optional = false) {
  let t;
  if (alts(m) !== 1) t = 'serde_json::Value';
  else if (m.obj) t = m.name;
  else if (m.arr) t = `Vec<${rustType(m.arr)}>`;
  else { const p = [...m.prims][0]; t = p === 'int' ? 'i64' : p === 'float' ? 'f64' : p === 'bool' ? 'bool' : 'String'; }
  return (m.nullable || optional) && t !== 'serde_json::Value' ? `Option<${t}>` : t;
}
export function toRust(value, { rootName = 'Root' } = {}) {
  const root = infer(value); const types = nameTypes(root, rootName);
  const out = [];
  for (const t of types) {
    const names = fieldNames(t.obj, snake, new Set());
    const rows = [...t.obj].map(([k, f]) => {
      let n = names.get(k); const ty = rustType(f.m, f.optional);
      const attrs = [];
      const raw = RUST_RES.has(n);
      if (n !== k) attrs.push(`rename = ${JSON.stringify(k)}`);
      if (raw) n = ['self', 'Self', 'super', 'crate'].includes(n) ? `${n}_` : `r#${n}`;
      if (raw && n.endsWith('_') && !attrs.length) attrs.push(`rename = ${JSON.stringify(k)}`);
      if (f.optional && ty.startsWith('Option<')) attrs.push('default', 'skip_serializing_if = "Option::is_none"');
      return `${attrs.length ? `    #[serde(${attrs.join(', ')})]\n` : ''}    pub ${n}: ${ty},`;
    });
    out.push(`#[derive(Debug, Clone, Serialize, Deserialize)]\npub struct ${t.name} {\n${rows.join('\n')}\n}`);
  }
  if (!root.obj) out.unshift(`pub type ${pascal(rootName)} = ${rustType(root)};`);
  return `use serde::{Deserialize, Serialize};\n\n${out.join('\n\n')}\n`;
}

// ---------- Kotlin ----------
const KT_RES = new Set('as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while'.split(' '));
function ktType(m, optional = false) {
  let t;
  if (alts(m) !== 1) t = 'JsonElement';
  else if (m.obj) t = m.name;
  else if (m.arr) t = `List<${ktType(m.arr)}>`;
  else { const p = [...m.prims][0]; t = p === 'int' ? 'Long' : p === 'float' ? 'Double' : p === 'bool' ? 'Boolean' : 'String'; }
  return (m.nullable || optional) ? `${t}?` : t;
}
export function toKotlin(value, { rootName = 'Root' } = {}) {
  const root = infer(value); const types = nameTypes(root, rootName);
  const out = []; let je = false;
  for (const t of types) {
    const names = fieldNames(t.obj, camel, new Set());
    const rows = [...t.obj].map(([k, f]) => {
      const n = names.get(k); const ty = ktType(f.m, f.optional); if (ty.includes('JsonElement')) je = true;
      return `    ${n !== k ? `@SerialName(${JSON.stringify(k).replace(/\$/g, '\\$')}) ` : ''}val ${KT_RES.has(n) ? `\`${n}\`` : n}: ${ty}${f.optional ? ' = null' : ''},`;
    });
    out.push(rows.length ? `@Serializable\ndata class ${t.name}(\n${rows.join('\n')}\n)` : `@Serializable\nclass ${t.name}`);
  }
  const rt = ktType(root); if (rt.includes('JsonElement')) je = true;
  if (!root.obj) out.unshift(`typealias ${pascal(rootName)} = ${rt}`);
  return `import kotlinx.serialization.SerialName\nimport kotlinx.serialization.Serializable\n${je ? 'import kotlinx.serialization.json.JsonElement\n' : ''}\n${out.join('\n\n')}\n`;
}

// ---------- Swift ----------
const SWIFT_RES = new Set('associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as Any catch false is nil super self Self throw throws true try'.split(' '));
function swiftType(m, optional = false) {
  let t;
  if (alts(m) !== 1) t = 'JSONValue';
  else if (m.obj) t = m.name;
  else if (m.arr) t = `[${swiftType(m.arr)}]`;
  else { const p = [...m.prims][0]; t = p === 'int' ? 'Int' : p === 'float' ? 'Double' : p === 'bool' ? 'Bool' : 'String'; }
  return (m.nullable || optional) ? `${t}?` : t;
}
const SWIFT_JSONVALUE = `/// A value of any JSON type (used where the sample had mixed or unknown types).
enum JSONValue: Codable {
    case string(String), number(Double), bool(Bool), object([String: JSONValue]), array([JSONValue]), null

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .null }
        else if let v = try? c.decode(Bool.self) { self = .bool(v) }
        else if let v = try? c.decode(Double.self) { self = .number(v) }
        else if let v = try? c.decode(String.self) { self = .string(v) }
        else if let v = try? c.decode([JSONValue].self) { self = .array(v) }
        else { self = .object(try c.decode([String: JSONValue].self)) }
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .string(let v): try c.encode(v)
        case .number(let v): try c.encode(v)
        case .bool(let v): try c.encode(v)
        case .object(let v): try c.encode(v)
        case .array(let v): try c.encode(v)
        case .null: try c.encodeNil()
        }
    }
}`;
export function toSwift(value, { rootName = 'Root' } = {}) {
  const root = infer(value); const types = nameTypes(root, rootName);
  const out = []; let jv = false;
  for (const t of types) {
    const names = fieldNames(t.obj, camel, new Set());
    const q = (n) => (SWIFT_RES.has(n) ? `\`${n}\`` : n);
    const rows = [...t.obj].map(([k, f]) => { const ty = swiftType(f.m, f.optional); if (ty.includes('JSONValue')) jv = true; return `    let ${q(names.get(k))}: ${ty}`; });
    const needKeys = [...t.obj.keys()].some((k) => names.get(k) !== k);
    const keys = needKeys ? `\n\n    enum CodingKeys: String, CodingKey {\n${[...t.obj.keys()].map((k) => `        case ${q(names.get(k))}${names.get(k) !== k ? ` = ${JSON.stringify(k)}` : ''}`).join('\n')}\n    }` : '';
    out.push(`struct ${t.name}: Codable {\n${rows.join('\n')}${keys}\n}`);
  }
  const rt = swiftType(root); if (rt.includes('JSONValue')) jv = true;
  if (!root.obj) out.unshift(`typealias ${pascal(rootName)} = ${rt}`);
  if (jv) out.push(SWIFT_JSONVALUE);
  return `import Foundation\n\n${out.join('\n\n')}\n`;
}

export const LANGS = [
  ['ts-interface', 'TypeScript (interfaces)', 'ts', (v, o) => toTypeScript(v, { ...o, style: 'interface' })],
  ['ts-type', 'TypeScript (type aliases)', 'ts', (v, o) => toTypeScript(v, { ...o, style: 'type' })],
  ['zod', 'Zod schema', 'ts', toZod],
  ['json-schema', 'JSON Schema', 'json', toJsonSchema],
  ['go', 'Go structs', 'go', toGo],
  ['py-dataclass', 'Python (dataclass)', 'py', (v, o) => toPython(v, { ...o, flavor: 'dataclass' })],
  ['py-pydantic', 'Python (Pydantic v2)', 'py', (v, o) => toPython(v, { ...o, flavor: 'pydantic' })],
  ['py-typeddict', 'Python (TypedDict)', 'py', (v, o) => toPython(v, { ...o, flavor: 'typeddict' })],
  ['java', 'Java (records + Jackson)', 'java', toJava],
  ['csharp', 'C# (System.Text.Json)', 'cs', toCSharp],
  ['rust', 'Rust (serde)', 'rs', toRust],
  ['kotlin', 'Kotlin (kotlinx.serialization)', 'kt', toKotlin],
  ['swift', 'Swift (Codable)', 'swift', toSwift],
];
