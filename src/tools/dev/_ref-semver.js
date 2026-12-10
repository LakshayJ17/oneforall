// Semantic Versioning 2.0.0 maths, following npm's node-semver behaviour (strict mode). Pure functions, no DOM.

const NUM = '0|[1-9]\\d*';
const PRE_ID = `(?:${NUM}|\\d*[A-Za-z-][0-9A-Za-z-]*)`;
const BUILD_ID = '[0-9A-Za-z-]+';
const MAIN = `(${NUM})\\.(${NUM})\\.(${NUM})`;
const PRE = `(?:-(${PRE_ID}(?:\\.${PRE_ID})*))`;
const BUILD = `(?:\\+(${BUILD_ID}(?:\\.${BUILD_ID})*))`;
const FULL_PLAIN = `v?${MAIN}${PRE}?${BUILD}?`;
const FULL_RE = new RegExp(`^${FULL_PLAIN}$`);

/** Parse a version string. Returns null when it is not valid SemVer. */
export function parse(v) {
  if (v && typeof v === 'object' && 'major' in v) return v;
  if (typeof v !== 'string' || v.length > 256) return null;
  const m = v.trim().match(FULL_RE);
  if (!m) return null;
  const [major, minor, patch] = [m[1], m[2], m[3]].map(Number);
  if ([major, minor, patch].some((n) => n > Number.MAX_SAFE_INTEGER)) return null;
  const prerelease = m[4] ? m[4].split('.').map((id) => (/^\d+$/.test(id) ? (Number(id) <= Number.MAX_SAFE_INTEGER ? Number(id) : id) : id)) : [];
  const build = m[5] ? m[5].split('.') : [];
  return { major, minor, patch, prerelease, build, raw: v.trim() };
}

export const valid = (v) => { const p = parse(v); return p ? format(p) : null; };

/** Canonical string without build metadata (as npm prints it). */
export function format(p) {
  return `${p.major}.${p.minor}.${p.patch}${p.prerelease.length ? `-${p.prerelease.join('.')}` : ''}`;
}
export const formatFull = (p) => format(p) + (p.build.length ? `+${p.build.join('.')}` : '');

function compareIds(a, b) {
  const an = typeof a === 'number' || /^\d+$/.test(a);
  const bn = typeof b === 'number' || /^\d+$/.test(b);
  if (an && bn) { a = Number(a); b = Number(b); }
  if (a === b) return 0;
  if (an && !bn) return -1;
  if (bn && !an) return 1;
  return a < b ? -1 : 1;
}

function comparePre(a, b) {
  if (a.prerelease.length && !b.prerelease.length) return -1;
  if (!a.prerelease.length && b.prerelease.length) return 1;
  for (let i = 0; ; i++) {
    const x = a.prerelease[i], y = b.prerelease[i];
    if (x === undefined && y === undefined) return 0;
    if (y === undefined) return 1;
    if (x === undefined) return -1;
    const c = compareIds(x, y);
    if (c) return c;
  }
}

/** -1, 0 or 1. Build metadata is ignored, as SemVer requires. Throws on invalid input. */
export function compare(a, b) {
  const pa = need(a), pb = need(b);
  return compareIds(pa.major, pb.major) || compareIds(pa.minor, pb.minor) || compareIds(pa.patch, pb.patch) || comparePre(pa, pb);
}

/** Like compare, but breaks ties by build metadata (used for sorting, as npm does). */
export function compareBuild(a, b) {
  const c = compare(a, b);
  if (c) return c;
  const pa = need(a), pb = need(b);
  for (let i = 0; ; i++) {
    const x = pa.build[i], y = pb.build[i];
    if (x === undefined && y === undefined) return 0;
    if (y === undefined) return 1;
    if (x === undefined) return -1;
    const d = compareIds(x, y);
    if (d) return d;
  }
}

function need(v) {
  const p = parse(v);
  if (!p) throw new TypeError(`Invalid version: ${v}`);
  return p;
}

/** Sort valid versions (ascending); returns { sorted, invalid }. */
export function sortVersions(list, desc = false) {
  const ok = [], invalid = [];
  for (const s of list.map((x) => x.trim()).filter(Boolean)) (parse(s) ? ok : invalid).push(s);
  ok.sort((a, b) => (desc ? compareBuild(b, a) : compareBuild(a, b)));
  return { sorted: ok, invalid };
}

/**
 * Increment like npm semver.inc(v, release, identifier).
 * release: major | minor | patch | premajor | preminor | prepatch | prerelease. Returns a string or null.
 */
export function inc(v, release, identifier) {
  const p0 = parse(v);
  if (!p0) return null;
  const p = { ...p0, prerelease: [...p0.prerelease], build: [] };
  identifier = (identifier || '').trim();
  if (identifier && !new RegExp(`^${PRE_ID}(?:\\.${PRE_ID})*$`).test(identifier)) return null;
  const pre = () => {
    if (!p.prerelease.length) p.prerelease = [0];
    else {
      let i = p.prerelease.length;
      while (--i >= 0) if (typeof p.prerelease[i] === 'number') { p.prerelease[i]++; i = -2; }
      if (i === -1) p.prerelease.push(0);
    }
    if (identifier) {
      if (compareIds(p.prerelease[0], identifier) === 0) {
        if (typeof p.prerelease[1] !== 'number') p.prerelease = [identifier, 0];
      } else p.prerelease = [identifier, 0];
    }
  };
  switch (release) {
    case 'premajor': p.prerelease = []; p.patch = 0; p.minor = 0; p.major++; pre(); break;
    case 'preminor': p.prerelease = []; p.patch = 0; p.minor++; pre(); break;
    case 'prepatch': p.prerelease = []; p.patch++; pre(); break;
    case 'prerelease': if (!p.prerelease.length) p.patch++; pre(); break;
    case 'major': if (p.minor !== 0 || p.patch !== 0 || !p.prerelease.length) p.major++; p.minor = 0; p.patch = 0; p.prerelease = []; break;
    case 'minor': if (p.patch !== 0 || !p.prerelease.length) p.minor++; p.patch = 0; p.prerelease = []; break;
    case 'patch': if (!p.prerelease.length) p.patch++; p.prerelease = []; break;
    default: return null;
  }
  return format(p);
}

/** Human explanation of a parsed version: list of [label, text]. */
export function explain(v) {
  const p = parse(v);
  if (!p) return null;
  const rows = [
    ['Major', `${p.major}: incompatible API changes bump this.${p.major === 0 ? ' Major 0 means initial development: anything may change at any time.' : ''}`],
    ['Minor', `${p.minor}: new features that stay backward compatible.`],
    ['Patch', `${p.patch}: backward compatible bug fixes.`],
  ];
  if (p.prerelease.length) rows.push(['Pre-release', `${p.prerelease.join('.')}: an unstable version that sorts before ${p.major}.${p.minor}.${p.patch}. Identifiers: ${p.prerelease.map((x) => (typeof x === 'number' ? `${x} (number)` : `${x} (text)`)).join(', ')}.`]);
  else rows.push(['Pre-release', 'none: this is a normal release.']);
  rows.push(['Build metadata', p.build.length ? `${p.build.join('.')}: ignored when comparing versions.` : 'none']);
  if (/^v/.test(p.raw)) rows.push(['Note', 'The leading "v" is a common tag prefix and is not part of the version.']);
  return rows;
}

/** Why a string is not a valid version (best effort). */
export function whyInvalid(s) {
  s = String(s).trim();
  if (!s) return 'Enter a version such as 1.4.2.';
  const core = s.replace(/^v/, '').split(/[-+]/)[0];
  const parts = core.split('.');
  if (parts.length !== 3) return `A version needs exactly three numbers (major.minor.patch); "${core}" has ${parts.length}.`;
  if (parts.some((x) => !/^\d+$/.test(x))) return 'Major, minor and patch must be whole numbers.';
  if (parts.some((x) => /^0\d/.test(x))) return 'Numbers must not have leading zeros (01 is not allowed).';
  const pre = s.match(/^[^-+]*-([^+]*)/);
  if (pre) {
    const ids = pre[1].split('.');
    if (ids.some((x) => !x)) return 'Pre-release identifiers must not be empty.';
    if (ids.some((x) => /^0\d+$/.test(x))) return 'Numeric pre-release identifiers must not have leading zeros.';
    if (ids.some((x) => !/^[0-9A-Za-z-]+$/.test(x))) return 'Pre-release identifiers may only contain letters, digits and hyphens.';
  }
  if (/\+/.test(s) && !/\+[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*$/.test(s)) return 'Build metadata may only contain letters, digits, hyphens and dots.';
  return 'This is not a valid SemVer 2.0.0 version.';
}

/* ---------------- ranges (npm syntax) ---------------- */
const XID = `${NUM}|x|X|\\*`;
const XPLAIN = `[v=\\s]*(${XID})(?:\\.(${XID})(?:\\.(${XID})(?:${PRE})?${BUILD}?)?)?`;
const isX = (id) => !id || id.toLowerCase() === 'x' || id === '*';

function caret(comp) {
  return comp.replace(new RegExp(`^\\^${XPLAIN}$`), (_, M, m, p, pr) => {
    if (isX(M)) return '';
    if (isX(m)) return `>=${M}.0.0 <${+M + 1}.0.0-0`;
    if (isX(p)) return M === '0' ? `>=${M}.${m}.0 <${M}.${+m + 1}.0-0` : `>=${M}.${m}.0 <${+M + 1}.0.0-0`;
    const lo = `>=${M}.${m}.${p}${pr ? `-${pr}` : ''}`;
    if (M === '0') return m === '0' ? `${lo} <${M}.${m}.${+p + 1}-0` : `${lo} <${M}.${+m + 1}.0-0`;
    return `${lo} <${+M + 1}.0.0-0`;
  });
}
function tilde(comp) {
  return comp.replace(new RegExp(`^~>?${XPLAIN}$`), (_, M, m, p, pr) => {
    if (isX(M)) return '';
    if (isX(m)) return `>=${M}.0.0 <${+M + 1}.0.0-0`;
    if (isX(p)) return `>=${M}.${m}.0 <${M}.${+m + 1}.0-0`;
    return `>=${M}.${m}.${p}${pr ? `-${pr}` : ''} <${M}.${+m + 1}.0-0`;
  });
}
function xrange(comp) {
  return comp.replace(new RegExp(`^((?:<|>)?=?)\\s*${XPLAIN}$`), (ret, op, M, m, p) => {
    const xM = isX(M), xm = xM || isX(m), xp = xm || isX(p);
    if (op === '=' && xp) op = '';
    let pr = '';
    if (xM) return op === '>' || op === '<' ? '<0.0.0-0' : '*';
    if (op && xp) {
      if (xm) m = 0;
      p = 0;
      if (op === '>') { op = '>='; if (xm) { M = +M + 1; m = 0; } else m = +m + 1; }
      else if (op === '<=') { op = '<'; if (xm) M = +M + 1; else m = +m + 1; }
      if (op === '<') pr = '-0';
      return `${op}${M}.${m}.${p}${pr}`;
    }
    if (xm) return `>=${M}.0.0 <${+M + 1}.0.0-0`;
    if (xp) return `>=${M}.${m}.0 <${M}.${+m + 1}.0-0`;
    return ret;
  });
}
function hyphen(set) {
  return set.replace(new RegExp(`^\\s*(${XPLAIN})\\s+-\\s+(${XPLAIN})\\s*$`), (_, from, fM, fm, fp, fpr, fb, to, tM, tm, tp, tpr) => {
    if (isX(fM)) from = '';
    else if (isX(fm)) from = `>=${fM}.0.0`;
    else if (isX(fp)) from = `>=${fM}.${fm}.0`;
    else from = `>=${from.replace(/^[v=\s]+/, '')}`;
    if (isX(tM)) to = '';
    else if (isX(tm)) to = `<${+tM + 1}.0.0-0`;
    else if (isX(tp)) to = `<${tM}.${+tm + 1}.0-0`;
    else if (tpr) to = `<=${tM}.${tm}.${tp}-${tpr}`;
    else to = `<=${to.replace(/^[v=\s]+/, '')}`;
    return `${from} ${to}`.trim();
  });
}

const COMP_RE = new RegExp(`^((?:<|>)?=?)\\s*(${FULL_PLAIN})$`);
function comparator(s) {
  if (s === '' || s === '*') return { op: '', any: true, text: '' };
  const m = s.match(COMP_RE);
  if (!m) throw new TypeError(`Invalid comparator: ${s}`);
  const v = parse(m[2]);
  if (!v) throw new TypeError(`Invalid comparator: ${s}`);
  return { op: m[1] === '=' ? '' : m[1], v, text: `${m[1] === '=' ? '' : m[1]}${format(v)}` };
}

/** Parse an npm range into sets of comparators (outer = OR, inner = AND). Throws TypeError on bad syntax. */
export function parseRange(range) {
  const r = String(range).trim().split(/\s+/).join(' ');
  return r.split(/\s*\|\|\s*/).map((setRaw) => {
    let set = hyphen(setRaw.trim());
    set = set.replace(/(\s*)((?:<|>)?=?)\s*(?=[v=\d*xX])/g, '$1$2').replace(/(\s*)~>?\s+/g, '$1~').replace(/(\s*)\^\s+/g, '$1^');
    const comps = set.split(' ').filter((x) => x !== '').map((c) => xrange(tilde(caret(c))).trim().replace(/^(?:<|>)?=?\s*\*$/, ''))
      .flatMap((c) => c.split(' ')).map(comparator);
    // npm drops ">=0.0.0" (it adds nothing) and "*" when other comparators are present.
    const real = comps.filter((c) => !c.any && !(c.op === '>=' && c.text === '>=0.0.0'));
    return real.length ? real : [{ op: '', any: true, text: '' }];
  });
}

export function validRange(range) {
  try { return parseRange(range).map((s) => s.map((c) => c.text).join(' ') || '*').join('||'); } catch { return null; }
}

function testComp(c, v) {
  if (c.any) return true;
  const d = compare(v, c.v);
  switch (c.op) {
    case '': return d === 0;
    case '<': return d < 0;
    case '<=': return d <= 0;
    case '>': return d > 0;
    case '>=': return d >= 0;
    default: return false;
  }
}
function testSet(set, v) {
  if (!set.every((c) => testComp(c, v))) return false;
  if (v.prerelease.length) {
    return set.some((c) => !c.any && c.v.prerelease.length && c.v.major === v.major && c.v.minor === v.minor && c.v.patch === v.patch);
  }
  return true;
}

/** npm semver.satisfies(version, range). Invalid input returns false. */
export function satisfies(version, range) {
  const v = parse(version);
  if (!v) return false;
  let sets;
  try { sets = parseRange(range); } catch { return false; }
  return sets.some((s) => testSet(s, v));
}

/** Highest version in list that satisfies range, or null. */
export function maxSatisfying(list, range) {
  return list.filter((x) => satisfies(x, range)).sort(compareBuild).pop() || null;
}

const OP_WORDS = { '>=': 'at least', '>': 'above', '<': 'below', '<=': 'at most', '': 'exactly' };
// For reading, drop npm's internal "-0" on upper bounds (<2.0.0-0 means "below 2.0.0, and no 2.0.0 pre-releases").
const shown = (c) => (c.any ? '*' : `${c.op}${format(c.v).replace(/-0$/, '')}`);

/**
 * Explain a range. Returns { normalized, sets: [{ text, words }], notes[] } or throws TypeError.
 * normalized looks like ">=1.2.3 <2.0.0".
 */
export function explainRange(range) {
  const sets = parseRange(range);
  const out = sets.map((s) => {
    if (s.length === 1 && s[0].any) return { text: '*', words: 'any version (pre-releases excluded)' };
    const text = s.map(shown).join(' ');
    const words = s.map((c) => `${OP_WORDS[c.op]} ${format(c.v).replace(/-0$/, '')}`).join(' and ');
    return { text, words };
  });
  const notes = [];
  const r = String(range).trim();
  if (/\^\s*0\./.test(r)) notes.push('For 0.x versions, ^ is stricter: ^0.2.3 allows only 0.2.x, and ^0.0.3 allows only 0.0.3.');
  if (/\^/.test(r)) notes.push('^ (caret) allows changes that do not modify the left-most non-zero number.');
  if (/~/.test(r)) notes.push('~ (tilde) allows patch changes when a minor version is given, and minor changes when only a major is given.');
  if (/\s-\s/.test(r)) notes.push('A hyphen range includes both ends. A partial upper end such as "- 2.3" means below 2.4.0.');
  if (/\|\|/.test(r)) notes.push('|| means "or": a version matches if it satisfies any of the sets.');
  const hasPre = sets.some((s) => s.some((c) => !c.any && c.v.prerelease.length && !(c.v.prerelease.length === 1 && c.v.prerelease[0] === 0)));
  notes.push(hasPre
    ? 'Pre-release versions match only when a comparator in the same set has a pre-release on the same major.minor.patch.'
    : 'Pre-release versions (such as 1.3.0-beta.1) never match this range, as in npm without --include-prerelease.');
  return { normalized: out.map((s) => s.text).join(' || '), sets: out, notes };
}
