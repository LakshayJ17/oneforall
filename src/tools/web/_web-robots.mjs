// robots.txt: builder, parser and RFC 9309 matcher. Pure logic (no DOM) so it can be unit-tested in Node.

/** Crawlers used to train or power AI products (product tokens as published by their operators). */
export const AI_BOTS = [
  ['GPTBot', 'OpenAI — model training'],
  ['ChatGPT-User', 'OpenAI — browsing on behalf of a ChatGPT user'],
  ['OAI-SearchBot', 'OpenAI — ChatGPT search index'],
  ['ClaudeBot', 'Anthropic — model training'],
  ['Claude-User', 'Anthropic — fetches on behalf of a Claude user'],
  ['Claude-SearchBot', 'Anthropic — search index'],
  ['anthropic-ai', 'Anthropic — legacy token'],
  ['Google-Extended', 'Google — Gemini training control (does not affect Search)'],
  ['Applebot-Extended', 'Apple — AI training control (does not affect Siri/Spotlight search)'],
  ['CCBot', 'Common Crawl — open dataset widely used for AI training'],
  ['PerplexityBot', 'Perplexity — answer engine index'],
  ['Perplexity-User', 'Perplexity — fetches on behalf of a user'],
  ['Bytespider', 'ByteDance / TikTok — model training'],
  ['Amazonbot', 'Amazon — Alexa and AI'],
  ['meta-externalagent', 'Meta — AI training'],
  ['FacebookBot', 'Meta — speech/AI models'],
  ['cohere-ai', 'Cohere'],
  ['cohere-training-data-crawler', 'Cohere — model training'],
  ['Diffbot', 'Diffbot — knowledge graph / AI data'],
  ['ImagesiftBot', 'Hive — image models'],
  ['Omgilibot', 'Webz.io — data resold for AI training'],
  ['Timpibot', 'Timpi'],
  ['YouBot', 'You.com'],
  ['AI2Bot', 'Allen Institute for AI'],
  ['DuckAssistBot', 'DuckDuckGo — AI answers'],
  ['MistralAI-User', 'Mistral — fetches on behalf of a user'],
  ['PetalBot', 'Huawei — search and AI'],
];

export const SEARCH_BOTS = ['Googlebot', 'Bingbot', 'DuckDuckBot', 'Slurp', 'YandexBot', 'Baiduspider', 'Applebot', 'Googlebot-Image', 'Googlebot-News', 'AdsBot-Google', 'Twitterbot', 'facebookexternalhit', 'LinkedInBot'];

const group = (agents, rules = [], crawlDelay = '') => ({ agents, rules, crawlDelay });
const A = (path) => ({ type: 'allow', path });
const D = (path) => ({ type: 'disallow', path });

export const PRESETS = {
  'allow-all': { label: 'Allow everything', groups: () => [group(['*'], [D('')])] },
  'block-all': { label: 'Block everything', groups: () => [group(['*'], [D('/')])] },
  wordpress: { label: 'WordPress', groups: () => [group(['*'], [D('/wp-admin/'), A('/wp-admin/admin-ajax.php'), D('/wp-login.php'), D('/?s='), D('/search/'), D('/*?replytocom=')])] },
  'block-ai': { label: 'Block AI crawlers', groups: () => [group(['*'], [D('')]), group(AI_BOTS.map((b) => b[0]), [D('/')])] },
  shop: { label: 'Online shop', groups: () => [group(['*'], [D('/cart'), D('/checkout'), D('/account'), D('/search'), D('/*?sort='), D('/*?filter='), D('/*&sort='), D('/*&filter=')])] },
  'search-only': { label: 'Search engines only', groups: () => [group(['Googlebot', 'Bingbot', 'DuckDuckBot', 'Applebot', 'YandexBot', 'Baiduspider', 'Slurp'], [D('')]), group(['*'], [D('/')])] },
};

/** groups: [{agents:[], rules:[{type,path}], crawlDelay}] → robots.txt text. */
export function buildRobots({ groups = [], sitemaps = [], host = '', comment = '' } = {}) {
  const out = [];
  if (comment.trim()) out.push(...comment.trim().split(/\r?\n/).map((l) => `# ${l}`), '');
  for (const g of groups) {
    const agents = g.agents.map((a) => a.trim()).filter(Boolean);
    if (!agents.length) continue;
    for (const a of agents) out.push(`User-agent: ${a}`);
    const rules = g.rules.filter((r) => r.type === 'disallow' || r.path.trim() !== '');
    if (!rules.length) out.push('Disallow:');
    for (const r of rules) out.push(`${r.type === 'allow' ? 'Allow' : 'Disallow'}: ${cleanPath(r.path)}`);
    if (g.crawlDelay !== '' && g.crawlDelay != null && Number(g.crawlDelay) > 0) out.push(`Crawl-delay: ${Number(g.crawlDelay)}`);
    out.push('');
  }
  if (host.trim()) out.push(`Host: ${host.trim()}`, '');
  for (const s of sitemaps.map((x) => x.trim()).filter(Boolean)) out.push(`Sitemap: ${s}`);
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

function cleanPath(p) {
  let s = p.trim();
  if (!s) return '';
  // Accept a full URL pasted by mistake: keep path + query.
  if (/^https?:\/\//i.test(s)) { try { const u = new URL(s); s = u.pathname + u.search; } catch { /* keep */ } }
  if (!s.startsWith('/') && !s.startsWith('*')) s = `/${s}`;
  return s.replace(/\s/g, '%20');
}

/** Parse robots.txt → { groups, sitemaps, host, warnings:[{line,msg}] } following RFC 9309 grouping. */
export function parseRobots(text) {
  const groups = []; const sitemaps = []; const warnings = [];
  let host = '';
  let cur = null; let lastWasAgent = false;
  const lines = String(text).replace(/^﻿/, '').split(/\r\n|\r|\n/);
  lines.forEach((raw, i) => {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) return;
    const m = /^([A-Za-z][A-Za-z0-9_-]*)\s*:\s*(.*)$/.exec(line);
    if (!m) { warnings.push({ line: i + 1, msg: `Not a "field: value" line: ${raw.trim().slice(0, 60)}` }); return; }
    let key = m[1].toLowerCase(); const val = m[2].trim();
    if (key === 'useragent' || key === 'user agent') key = 'user-agent';
    if (key === 'dissallow' || key === 'dissalow' || key === 'disalow' || key === 'diasllow' || key === 'disallaw') { warnings.push({ line: i + 1, msg: `"${m[1]}" is a typo for Disallow (most crawlers accept it, but fix it).` }); key = 'disallow'; }
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [], crawlDelay: '' }; groups.push(cur); }
      cur.agents.push(val); lastWasAgent = true;
      if (!val) warnings.push({ line: i + 1, msg: 'Empty User-agent.' });
      return;
    }
    if (key === 'allow' || key === 'disallow') {
      lastWasAgent = false;
      if (!cur) { warnings.push({ line: i + 1, msg: `${m[1]} before any User-agent line is ignored.` }); return; }
      if (val && !val.startsWith('/') && !val.startsWith('*')) warnings.push({ line: i + 1, msg: `Path "${val}" should start with "/".` });
      cur.rules.push({ type: key, path: val });
      return;
    }
    if (key === 'crawl-delay') {
      lastWasAgent = false;
      if (cur) cur.crawlDelay = val; else warnings.push({ line: i + 1, msg: 'Crawl-delay before any User-agent line is ignored.' });
      if (cur && !/^\d+(\.\d+)?$/.test(val)) warnings.push({ line: i + 1, msg: `Crawl-delay "${val}" is not a number.` });
      return;
    }
    if (key === 'sitemap') { // independent of groups; does not end a group
      sitemaps.push(val);
      if (!/^https?:\/\//i.test(val)) warnings.push({ line: i + 1, msg: 'Sitemap must be a full URL (https://…).' });
      return;
    }
    if (key === 'host') { host = val; return; }
    if (key === 'clean-param' || key === 'request-rate' || key === 'visit-time' || key === 'noindex') {
      warnings.push({ line: i + 1, msg: `"${m[1]}" is non-standard${key === 'noindex' ? ' and ignored by Google since 2019' : ''}.` });
      return;
    }
    warnings.push({ line: i + 1, msg: `Unknown field "${m[1]}" (ignored by crawlers).` });
  });
  return { groups, sitemaps, host, warnings };
}

const UNRESERVED = /[A-Za-z0-9\-._~]/;
const enc = new TextEncoder();
/** Percent-encoding normalisation so equivalent paths compare equal (RFC 9309 §2.2.2). */
export function normalizePath(p) {
  let out = '';
  for (let i = 0; i < p.length; i++) {
    const ch = p[i];
    if (ch === '%' && /^[0-9a-fA-F]{2}$/.test(p.slice(i + 1, i + 3))) {
      const code = parseInt(p.slice(i + 1, i + 3), 16);
      const c = String.fromCharCode(code);
      out += code < 128 && UNRESERVED.test(c) ? c : `%${p.slice(i + 1, i + 3).toUpperCase()}`;
      i += 2;
    } else if (ch.charCodeAt(0) > 127) {
      // take the full code point
      const cp = p.codePointAt(i); const s = String.fromCodePoint(cp);
      for (const b of enc.encode(s)) out += `%${b.toString(16).toUpperCase().padStart(2, '0')}`;
      i += s.length - 1;
    } else out += ch;
  }
  return out;
}

/** Does a robots pattern (with * and trailing $) match the start of path? */
export function patternMatches(pattern, path) {
  const pat = normalizePath(pattern); const target = normalizePath(path);
  const anchored = pat.endsWith('$');
  const body = anchored ? pat.slice(0, -1) : pat;
  const parts = body.split('*');
  // Greedy-free wildcard matching: first part must be a prefix, the rest found in order.
  let pos = 0;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (i === 0) { if (!target.startsWith(part)) return false; pos = part.length; continue; }
    if (anchored && i === parts.length - 1) {
      // last part must match the end
      if (target.length - part.length < pos) return false;
      return target.endsWith(part);
    }
    const idx = target.indexOf(part, pos);
    if (idx < 0) return false;
    pos = idx + part.length;
  }
  return anchored ? pos === target.length : true;
}

/** Product token of a crawler name or full UA string, e.g. "Mozilla/5.0 (compatible; Googlebot/2.1…)" → googlebot. */
export function productToken(agent) {
  const s = String(agent).trim();
  const known = /(?:compatible;\s*)([A-Za-z][A-Za-z0-9_-]*)/.exec(s);
  if (/mozilla\//i.test(s) && known) return known[1].toLowerCase();
  const m = /^[A-Za-z_-][A-Za-z0-9_-]*/.exec(s);
  return (m ? m[0] : s).toLowerCase();
}

/**
 * RFC 9309 evaluation. Returns { allowed, reason, rule, group, agentsMatched }.
 * - Group choice: groups whose User-agent equals the crawler's product token (case-insensitive) are merged;
 *   otherwise the "*" groups; otherwise everything is allowed.
 * - Rule choice: the longest matching pattern wins; on a tie Allow wins. /robots.txt is always allowed.
 */
export function testRobots(text, url, agent = '*') {
  const { groups } = typeof text === 'string' ? parseRobots(text) : text;
  let path;
  try { const u = new URL(url, 'https://example.com'); path = (u.pathname || '/') + u.search; } catch { path = url.startsWith('/') ? url : `/${url}`; }
  if (path.split('?')[0] === '/robots.txt') return { allowed: true, reason: '/robots.txt is always crawlable.', rule: null, agents: [] };
  const token = productToken(agent);
  const tok = (a) => productToken(a);
  let chosen = groups.filter((g) => g.agents.some((a) => a.trim() !== '*' && tok(a) === token));
  let how = 'exact';
  if (!chosen.length) { chosen = groups.filter((g) => g.agents.some((a) => a.trim() === '*')); how = 'wildcard'; }
  if (!chosen.length) return { allowed: true, reason: `No group applies to "${agent}" and there is no "*" group, so everything is allowed.`, rule: null, agents: [] };
  let best = null;
  for (const g of chosen) for (const r of g.rules) {
    if (r.path === '') continue; // empty Disallow/Allow matches nothing
    if (!patternMatches(r.path, path)) continue;
    const len = normalizePath(r.path).length;
    if (!best || len > best.len || (len === best.len && r.type === 'allow' && best.rule.type !== 'allow')) best = { rule: r, len };
  }
  const agents = [...new Set(chosen.flatMap((g) => g.agents))];
  const grp = how === 'exact' ? `the group for ${agents.join(', ')}` : 'the "*" group';
  if (!best) return { allowed: true, reason: `No rule in ${grp} matches this path, so it is allowed.`, rule: null, agents, how };
  const allowed = best.rule.type === 'allow';
  return { allowed, rule: best.rule, agents, how,
    reason: `${allowed ? 'Allowed' : 'Blocked'} by "${allowed ? 'Allow' : 'Disallow'}: ${best.rule.path}" in ${grp} (longest matching rule).` };
}
