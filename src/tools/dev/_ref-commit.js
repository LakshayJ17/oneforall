// Conventional Commits 1.0.0 helpers: build, check, wrap and quote commit messages. Pure functions, no DOM.

export const TYPES = [
  ['feat', 'A new feature', 'minor'],
  ['fix', 'A bug fix', 'patch'],
  ['docs', 'Documentation only', 'none'],
  ['style', 'Formatting, white space, semicolons; no code meaning changes', 'none'],
  ['refactor', 'Code change that neither fixes a bug nor adds a feature', 'none'],
  ['perf', 'A change that improves performance', 'patch'],
  ['test', 'Adding or fixing tests', 'none'],
  ['build', 'Build system or dependencies (npm, webpack, Maven)', 'none'],
  ['ci', 'CI configuration and scripts (GitHub Actions, CircleCI)', 'none'],
  ['chore', 'Other changes that do not touch src or test files', 'none'],
  ['revert', 'Reverts a previous commit', 'patch'],
];
const TYPE_IDS = TYPES.map((t) => t[0]);

/** SemVer bump implied by a commit: 'major' | 'minor' | 'patch' | 'none'. */
export function bumpFor(type, breaking) {
  if (breaking) return 'major';
  const t = TYPES.find((x) => x[0] === type);
  return t ? t[2] : 'none';
}
export const BUMP_TEXT = { major: 'major (breaking change)', minor: 'minor (new feature)', patch: 'patch (fix)', none: 'no release on its own' };

/** Wrap text at width, keeping blank lines, list markers and words longer than width. */
export function wrap(text, width = 72) {
  return String(text).replace(/\r\n?/g, '\n').split('\n').map((line) => {
    if (line.length <= width) return line;
    const m = line.match(/^(\s*(?:[-*+]|\d+[.)])?\s*)/);
    const lead = m ? m[1] : '';
    const indent = ' '.repeat(lead.length);
    const words = line.slice(lead.length).split(/\s+/).filter(Boolean);
    const out = [];
    let cur = lead;
    for (const w of words) {
      const base = out.length ? indent : lead;
      if (cur.length > base.length && cur.length + 1 + w.length > width) { out.push(cur); cur = indent + w; }
      else cur = cur.length > base.length ? `${cur} ${w}` : cur + w;
    }
    out.push(cur);
    return out.join('\n');
  }).join('\n');
}

export function header({ type, scope, breaking, subject }) {
  const sc = (scope || '').trim();
  return `${type}${sc ? `(${sc})` : ''}${breaking ? '!' : ''}: ${(subject || '').trim()}`;
}

/** Footer lines. breakingText goes into a BREAKING CHANGE footer when breaking is on. */
export function footerLines({ breaking, breakingText, closes, coauthors, extra }) {
  const out = [];
  if (breaking) out.push(`BREAKING CHANGE: ${(breakingText || '').trim() || 'see the description above'}`);
  const refs = String(closes || '').split(/[\s,]+/).map((s) => s.replace(/^#/, '')).filter(Boolean);
  for (const r of refs) out.push(/^\d+$/.test(r) ? `Closes #${r}` : `Refs: ${r}`);
  for (const c of String(coauthors || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) out.push(`Co-authored-by: ${c}`);
  for (const e of String(extra || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) out.push(e);
  return out;
}

/** Full message: header, blank line, wrapped body, blank line, footers. Returns { message, parts }. */
export function buildMessage(o) {
  const head = header(o);
  const body = wrap((o.body || '').trim(), 72);
  const foot = footerLines(o).join('\n'); // trailers stay on one line each
  const parts = [head, body, foot].filter(Boolean);
  return { message: parts.join('\n\n'), parts };
}

/** Quote a string for bash in single quotes ('it'\''s'). */
export const bashQuote = (s) => `'${String(s).replace(/'/g, "'\\''")}'`;

/** git commit command with one -m per paragraph block. */
export function gitCommand(parts) {
  return `git commit ${parts.map((p) => `-m ${bashQuote(p)}`).join(' ')}`;
}

/** Branch name like feat/auth-add-login-rate-limit (kebab case, at most max characters). */
export function branchName(type, scope, subject, max = 50) {
  const kebab = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const prefix = `${kebab(type) || 'feat'}/`;
  let slug = [kebab(scope), kebab(subject)].filter(Boolean).join('-');
  const room = max - prefix.length;
  if (slug.length > room) {
    slug = slug.slice(0, room + 1);
    const cut = slug.lastIndexOf('-');
    slug = (cut > room / 2 ? slug.slice(0, cut) : slug.slice(0, room)).replace(/-+$/, '');
  }
  return prefix + (slug || 'change');
}

const PAST = { added: 'add', fixed: 'fix', updated: 'update', removed: 'remove', changed: 'change', created: 'create', deleted: 'delete', improved: 'improve', renamed: 'rename', moved: 'move', refactored: 'refactor', implemented: 'implement', bumped: 'bump', upgraded: 'upgrade', made: 'make', wrote: 'write', merged: 'merge', reverted: 'revert', cleaned: 'clean', replaced: 'replace', converted: 'convert', allowed: 'allow', enabled: 'enable', disabled: 'disable', introduced: 'introduce', handled: 'handle', ensured: 'ensure', prevented: 'prevent', supported: 'support', optimized: 'optimize', simplified: 'simplify', documented: 'document', tested: 'test', used: 'use', set: 'set' };
const NOT_VERB_S = new Set(['access', 'address', 'process', 'focus', 'bypass', 'compress', 'express', 'pass', 'press', 'toss', 'dismiss', 'miss', 'cross', 'gas', 'alias', 'canvas', 'status', 'bus', 'redis', 'css', 'this', 'its', 'is', 'has', 'was', 'does', 'always', 'unless', 'perhaps', 'yes', 'docs', 'tests', 'deps', 'types', 'assets', 'settings', 'options', 'analytics']);
const NOT_VERB_ED = new Set(['need', 'speed', 'seed', 'feed', 'embed', 'bed', 'shed', 'proceed', 'succeed', 'exceed', 'red', 'bleed', 'breed', 'weed', 'shred']);

/** Imperative-mood hint for the first word of a subject, or null. */
export function imperativeHint(subject) {
  const w = (String(subject).trim().split(/\s+/)[0] || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return null;
  if (PAST[w] && PAST[w] !== w) return `Use the imperative mood: "${PAST[w]}" rather than "${w}" (the subject completes "If applied, this commit will ...").`;
  if (w.length > 4 && w.endsWith('ing')) return `"${w}" is not the imperative mood. Start with a command such as "add" or "fix" (not "adding").`;
  if (w.length > 3 && w.endsWith('ed') && !NOT_VERB_ED.has(w)) return `"${w}" looks like past tense. Use the imperative mood, as in "add" or "fix".`;
  if (w.length > 3 && /[^su]s$/.test(w) && !NOT_VERB_S.has(w)) return `Use the imperative mood: "${w.replace(/(ch|sh|x|ss)es$/, '$1').replace(/ies$/, 'y').replace(/s$/, '')}" rather than "${w}".`;
  return null;
}

/** Live checks for the subject. Returns [{ kind: 'ok'|'warn'|'err', text }]. */
export function subjectChecks({ type, scope, breaking, subject }) {
  const s = String(subject || '');
  const out = [];
  const len = header({ type, scope, breaking, subject }).length;
  if (!s.trim()) { out.push({ kind: 'err', text: 'Write a short description of the change.' }); return out; }
  if (/^\s|\s$/.test(s)) out.push({ kind: 'warn', text: 'Leading or trailing spaces are removed.' });
  if (len > 72) out.push({ kind: 'err', text: `The header is ${len} characters. Keep it at 72 or fewer (50 is ideal) so it is not cut off in git log and on GitHub.` });
  else if (len > 50) out.push({ kind: 'warn', text: `The header is ${len} characters: fine, but 50 or fewer reads best.` });
  if (/\.\s*$/.test(s)) out.push({ kind: 'err', text: 'Do not end the subject with a period.' });
  if (/^[A-Z][a-z]/.test(s.trim())) out.push({ kind: 'warn', text: 'Start the description with a lower-case letter (common convention, enforced by commitlint).' });
  const imp = imperativeHint(s);
  if (imp) out.push({ kind: 'warn', text: imp });
  if (/\n/.test(s)) out.push({ kind: 'err', text: 'The subject must be one line.' });
  if (!out.some((x) => x.kind !== 'ok')) out.push({ kind: 'ok', text: 'Looks good.' });
  return out;
}

const HEADER_RE = /^([A-Za-z][\w-]*)(?:\(([^()\r\n]*)\))?(!)?(:)?( ?)(.*)$/;
const FOOTER_RE = /^(BREAKING CHANGE|BREAKING-CHANGE|[A-Za-z][\w-]*)(: | #)(.*)$/;

/** Validate a commit message against Conventional Commits 1.0.0. Returns { valid, errors[], warnings[], info }. */
export function validateMessage(text) {
  const errors = [], warnings = [];
  const msg = String(text || '').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  const lines = msg.split('\n');
  const head = lines[0] || '';
  if (!msg.trim()) return { valid: false, errors: ['The message is empty.'], warnings, info: null };
  const m = head.match(HEADER_RE);
  let info = null;
  if (!m || !m[4]) {
    errors.push('The first line must look like "type(scope): description", for example "fix(api): handle empty token". A colon after the type (and optional scope) is required.');
  } else {
    const [, type, scope, bang, , space, desc] = m;
    info = { type, scope: scope ?? null, breaking: !!bang, description: desc };
    if (!TYPE_IDS.includes(type)) {
      if (TYPE_IDS.includes(type.toLowerCase())) warnings.push(`Write the type in lower case: "${type.toLowerCase()}". The spec treats types case-insensitively, but tools such as commitlint do not.`);
      else warnings.push(`"${type}" is not one of the common types (${TYPE_IDS.join(', ')}). The spec allows other types, but many tools reject them.`);
    }
    if (scope !== undefined && !scope.trim()) errors.push('The scope in parentheses is empty. Remove the parentheses or name the scope.');
    if (scope && /\s/.test(scope)) warnings.push('The scope should be a single noun without spaces, such as "parser" or "api".');
    if (!space) errors.push('Put a space after the colon: "type: description".');
    if (!desc.trim()) errors.push('A description must follow "type: ".');
    else if (/^\s/.test(desc)) errors.push('Use exactly one space between the colon and the description.');
    if (desc.trim()) {
      if (head.length > 72) warnings.push(`The first line is ${head.length} characters; keep it at 72 or fewer.`);
      if (/\.$/.test(desc.trim())) warnings.push('Do not end the description with a period.');
      if (/^[A-Z][a-z]/.test(desc.trim())) warnings.push('Start the description with a lower-case letter (common convention).');
      const imp = imperativeHint(desc);
      if (imp) warnings.push(imp);
    }
  }
  if (lines.length > 1 && lines[1].trim() !== '') errors.push('Leave a blank line between the first line and the body.');
  // Footer block: the last paragraph, if every line in it is a footer (or a continuation).
  const paras = msg.split(/\n\s*\n/);
  const last = paras.length > 1 ? paras[paras.length - 1].split('\n') : [];
  const isFooterBlock = last.length && FOOTER_RE.test(last[0]);
  const footers = [];
  if (isFooterBlock) for (const l of last) { const f = l.match(FOOTER_RE); if (f) footers.push({ token: f[1], value: f[3] }); else if (footers.length) footers[footers.length - 1].value += `\n${l}`; }
  for (const f of footers) {
    if (/^breaking[ -]change$/i.test(f.token) && !/^BREAKING[ -]CHANGE$/.test(f.token)) errors.push('Write BREAKING CHANGE in upper case.');
    if (/^BREAKING[ -]CHANGE$/.test(f.token) && !f.value.trim()) errors.push('A BREAKING CHANGE footer needs a description.');
  }
  for (const l of lines.slice(1)) if (/^breaking change:/i.test(l) && !/^BREAKING CHANGE:/.test(l) && !isFooterBlock) errors.push('Write BREAKING CHANGE in upper case.');
  if (lines.slice(2).some((l) => l.length > 100)) warnings.push('Some body lines are longer than 100 characters; wrap the body at 72.');
  const breaking = !!(info && info.breaking) || footers.some((f) => /^BREAKING[ -]CHANGE$/.test(f.token));
  if (info) info.footers = footers;
  return { valid: errors.length === 0, errors: [...new Set(errors)], warnings, info, bump: info ? bumpFor(info.type.toLowerCase(), breaking) : null };
}
