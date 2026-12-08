// Safe math expression evaluator (no eval / Function). Recursive-descent parser → AST → evaluate.
// Grammar (lowest → highest precedence):
//   expr    := term (('+' | '-') term)*
//   term    := unary (('*' | '/' | 'mod' | implicit-multiplication) unary)*
//   unary   := ('-' | '+') unary | power
//   power   := postfix ('^' unary)?            right-associative; -2^2 = -4, 2^-1 = 0.5
//   postfix := primary ('!' | '%')*
//   primary := number | constant | function '(' args ')' | '(' expr ')' | '|' expr '|'
// Percent: "x%" is x/100, except in "a + b%" / "a − b%" where it means b percent of a (like a pocket calculator).

const FUNCS = {
  sin: [1, (m, x) => Math.sin(m.toRad(x))], cos: [1, (m, x) => Math.cos(m.toRad(x))], tan: [1, (m, x) => tanSafe(m.toRad(x))],
  asin: [1, (m, x) => m.fromRad(Math.asin(x))], acos: [1, (m, x) => m.fromRad(Math.acos(x))], atan: [1, (m, x) => m.fromRad(Math.atan(x))],
  sinh: [1, (m, x) => Math.sinh(x)], cosh: [1, (m, x) => Math.cosh(x)], tanh: [1, (m, x) => Math.tanh(x)],
  asinh: [1, (m, x) => Math.asinh(x)], acosh: [1, (m, x) => Math.acosh(x)], atanh: [1, (m, x) => Math.atanh(x)],
  ln: [1, (m, x) => Math.log(x)], log: [-1, (m, x, b) => (b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b))], log10: [1, (m, x) => Math.log10(x)],
  log2: [1, (m, x) => Math.log2(x)], exp: [1, (m, x) => Math.exp(x)], sqrt: [1, (m, x) => Math.sqrt(x)], cbrt: [1, (m, x) => Math.cbrt(x)],
  root: [2, (m, x, n) => (x < 0 && Math.abs(n % 2) === 1 ? -((-x) ** (1 / n)) : x ** (1 / n))],
  abs: [1, (m, x) => Math.abs(x)], floor: [1, (m, x) => Math.floor(x)], ceil: [1, (m, x) => Math.ceil(x)], trunc: [1, (m, x) => Math.trunc(x)],
  round: [-1, (m, x, d = 0) => { const f = 10 ** d; return Math.round(tidy(x * f)) / f; }], sign: [1, (m, x) => Math.sign(x)],
  fact: [1, (m, x) => factorial(x)], ncr: [2, (m, n, r) => nCr(n, r)], npr: [2, (m, n, r) => nPr(n, r)],
  gcd: [0, (m, ...a) => a.reduce(gcd)], lcm: [0, (m, ...a) => a.reduce((x, y) => (x && y ? Math.abs(x * y) / gcd(x, y) : 0))],
  min: [0, (m, ...a) => Math.min(...a)], max: [0, (m, ...a) => Math.max(...a)], sum: [0, (m, ...a) => a.reduce((x, y) => x + y, 0)],
  avg: [0, (m, ...a) => a.reduce((x, y) => x + y, 0) / a.length], mod: [2, (m, a, b) => a - b * Math.floor(a / b)],
  rad: [1, (m, x) => (x * Math.PI) / 180], deg: [1, (m, x) => (x * 180) / Math.PI],
};
const CONSTS = { pi: Math.PI, 'π': Math.PI, e: Math.E, tau: 2 * Math.PI, phi: (1 + Math.sqrt(5)) / 2, inf: Infinity };

const tidy = (x) => (Number.isFinite(x) ? parseFloat(x.toPrecision(15)) : x);
function tanSafe(r) { const c = Math.cos(r); return Math.abs(c) < 1e-15 ? NaN : Math.sin(r) / c; }
function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); if (!Number.isInteger(a) || !Number.isInteger(b)) return NaN; while (b) [a, b] = [b, a % b]; return a; }
export function factorial(n) {
  if (n < 0 || !Number.isInteger(n)) return gamma(n + 1);
  if (n > 170) return Infinity;
  let r = 1; for (let i = 2; i <= n; i++) r *= i; return r;
}
// Lanczos approximation for non-integer factorials (x! = Γ(x+1))
function gamma(z) {
  if (Number.isInteger(z) && z <= 0) return NaN;
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  z -= 1;
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  let x = c[0]; for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return Math.sqrt(2 * Math.PI) * t ** (z + 0.5) * Math.exp(-t) * x;
}
function nCr(n, r) { if (!Number.isInteger(n) || !Number.isInteger(r) || r < 0 || n < 0 || r > n) return NaN; r = Math.min(r, n - r); let x = 1; for (let i = 1; i <= r; i++) x = (x * (n - r + i)) / i; return Math.round(x); }
function nPr(n, r) { if (!Number.isInteger(n) || !Number.isInteger(r) || r < 0 || n < 0 || r > n) return NaN; let x = 1; for (let i = 0; i < r; i++) x *= n - i; return x; }

export class CalcError extends Error {}

function tokenize(src) {
  const s = src.replace(/×|·|∙/g, '*').replace(/÷/g, '/').replace(/−|–/g, '-').replace(/√/g, ' sqrt ').replace(/\*\*/g, '^');
  const out = []; let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/[0-9.]/.test(ch)) {
      const m = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(s.slice(i));
      if (!m) throw new CalcError(`Unexpected "${ch}"`);
      // "2e" followed by a non-digit is 2 × e, handled because the exponent part is optional and needs digits
      out.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue;
    }
    if (/[a-zA-Zπ]/.test(ch)) { const m = /^[a-zA-Zπ][a-zA-Z0-9π]*/.exec(s.slice(i)); out.push({ t: 'id', v: m[0].toLowerCase() }); i += m[0].length; continue; }
    if ('+-*/^()!%,|'.includes(ch)) { out.push({ t: ch }); i++; continue; }
    throw new CalcError(`Unexpected "${ch}"`);
  }
  return out;
}

/** Evaluate an expression. opts: { angle: 'deg' | 'rad', ans: number, vars: {name: value} } */
export function evaluate(src, { angle = 'rad', ans = 0, vars = {} } = {}) {
  const toks = tokenize(String(src));
  if (!toks.length) throw new CalcError('Enter an expression');
  let p = 0;
  const mode = { toRad: (x) => (angle === 'deg' ? (x * Math.PI) / 180 : angle === 'grad' ? (x * Math.PI) / 200 : x), fromRad: (x) => (angle === 'deg' ? (x * 180) / Math.PI : angle === 'grad' ? (x * 200) / Math.PI : x) };
  const peek = () => toks[p];
  const eat = (t) => { if (toks[p] && toks[p].t === t) return toks[p++]; return null; };
  const need = (t) => { if (!eat(t)) throw new CalcError(toks[p] ? `Expected "${t}" before "${toks[p].v ?? toks[p].t}"` : `Missing "${t}"`); };
  let absDepth = 0;

  // Each parse fn returns { v, pct } where pct marks a trailing bare percent (for "a + b%").
  function expr() {
    let l = term();
    for (;;) {
      if (eat('+')) { const r = term(); l = { v: l.v + (r.pct ? (l.v * r.raw) / 100 : r.v) }; }
      else if (eat('-')) { const r = term(); l = { v: l.v - (r.pct ? (l.v * r.raw) / 100 : r.v) }; }
      else return l;
    }
  }
  const startsPrimary = (t) => t && (t.t === 'num' || t.t === 'id' || t.t === '(' || (t.t === '|' && absDepth === 0));
  function term() {
    let l = unary();
    for (;;) {
      if (eat('*')) { l = { v: l.v * unary().v }; }
      else if (eat('/')) { l = { v: l.v / unary().v }; }
      else if (peek() && peek().t === 'id' && peek().v === 'mod') { p++; const r = unary().v; l = { v: l.v - r * Math.floor(l.v / r) }; }
      else if (startsPrimary(peek())) { l = { v: l.v * unary().v }; } // implicit multiplication: 2pi, 3(4+1), (1+2)(3+4)
      else return l;
    }
  }
  function unary() {
    if (eat('-')) return { v: -unary().v };
    if (eat('+')) return { v: unary().v };
    return power();
  }
  function power() {
    const base = postfix();
    if (eat('^')) { const e = unary().v; return { v: base.v ** e }; }
    return base;
  }
  function postfix() {
    let x = primary();
    for (;;) {
      if (eat('!')) x = { v: factorial(x.v) };
      else if (eat('%')) x = { v: x.v / 100, pct: true, raw: x.v };
      else return x;
    }
  }
  function primary() {
    const t = toks[p];
    if (!t) throw new CalcError('The expression is incomplete');
    if (t.t === 'num') { p++; return { v: t.v }; }
    if (t.t === '(') { p++; const saved = absDepth; absDepth = 0; const v = expr().v; absDepth = saved; need(')'); return { v }; }
    if (t.t === '|') { p++; absDepth++; const v = expr().v; absDepth--; need('|'); return { v: Math.abs(v) }; }
    if (t.t === 'id') {
      p++;
      if (t.v === 'ans') return { v: ans };
      if (Object.hasOwn(vars, t.v)) return { v: vars[t.v] };
      if (Object.hasOwn(FUNCS, t.v)) {
        const [arity, fn] = FUNCS[t.v];
        let args = [];
        if (eat('(')) {
          const saved = absDepth; absDepth = 0;
          if (!eat(')')) { do args.push(expr().v); while (eat(',')); need(')'); }
          absDepth = saved;
        } else args = [unary().v]; // "sin 30", "sqrt 2"
        if ((arity > 0 && args.length !== arity) || (arity === -1 && (args.length < 1 || args.length > 2)) || (arity === 0 && args.length < 1)) {
          throw new CalcError(`${t.v}() takes ${arity > 0 ? arity : arity === -1 ? '1 or 2' : 'at least 1'} value${arity === 1 ? '' : 's'}`);
        }
        return { v: fn(mode, ...args) };
      }
      if (Object.hasOwn(CONSTS, t.v)) return { v: CONSTS[t.v] };
      throw new CalcError(`Unknown name "${t.v}"`);
    }
    throw new CalcError(`Unexpected "${t.t}"`);
  }

  const r = expr();
  if (p < toks.length) throw new CalcError(`Unexpected "${toks[p].v ?? toks[p].t}"`);
  if (Number.isNaN(r.v)) throw new CalcError('Not defined for these values');
  return r.v;
}

/** Display string: up to 12 significant digits, exponent form for very large/small values. */
export function formatResult(x, { sig = 12 } = {}) {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '-∞' : 'Error';
  if (x === 0) return '0';
  const a = Math.abs(x);
  // snap tiny trig residue: sin(π) → 0
  if (a < 1e-15) return '0';
  if (a >= 1e15 || a < 1e-9) {
    const [m, e] = x.toExponential(sig - 1).split('e');
    return `${parseFloat(m)}e${e.replace('+', '')}`;
  }
  return String(parseFloat(x.toPrecision(sig)));
}

export const FUNCTION_NAMES = Object.keys(FUNCS);
export const CONSTANT_NAMES = Object.keys(CONSTS);
