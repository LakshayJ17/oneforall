// Redirect rule generator: one rule list → Apache, Nginx, Netlify, Vercel, Cloudflare, IIS. Pure logic, Node-testable.
// rule = { from, to, code: 301|302|307|308, match: 'exact'|'prefix'|'regex' }
// site = { https: bool, www: 'none'|'add'|'remove', slash: 'none'|'add'|'remove', domain: 'example.com' }

export const CODES = [[301, '301 — Moved permanently'], [302, '302 — Found (temporary)'], [307, '307 — Temporary, keeps method'], [308, '308 — Permanent, keeps method']];

const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Split "/path?query" (or a full URL) into { path, query, origin }. */
export function splitSource(from) {
  let s = String(from).trim(); let origin = '';
  if (/^https?:\/\//i.test(s)) { try { const u = new URL(s); origin = u.origin; s = decodeSafe(u.pathname) + u.search; } catch { /* keep */ } }
  if (!s.startsWith('/')) s = `/${s}`;
  const q = s.indexOf('?');
  return q < 0 ? { path: s, query: '', origin } : { path: s.slice(0, q), query: s.slice(q + 1), origin };
}
function decodeSafe(p) { try { return decodeURI(p); } catch { return p; } }
/** Percent-encode a path/URL for output where raw spaces and non-ASCII are not allowed. */
export function encPath(p) { try { return encodeURI(decodeSafe(p)); } catch { return p.replace(/ /g, '%20'); } }

/** Parse pasted rules: "from to [code]" separated by spaces, tabs, commas or "->". */
export function parseRules(text, defaults = { code: 301, match: 'exact' }) {
  const rules = []; const errors = []; let first = true;
  String(text).split(/\r\n|\r|\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const isFirst = first; first = false;
    let cells;
    if (line.includes('\t')) cells = line.split('\t');
    else if (/\s(->|=>|→)\s/.test(line)) cells = line.split(/\s+(?:->|=>|→)\s+|\s+(?=\d{3}$)/);
    else if (line.includes(',') && !/\s/.test(line.replace(/,\s+/g, ','))) cells = line.split(',');
    else cells = (line.match(/"[^"]*"|\S+/g) || []);
    cells = cells.map((c) => c.trim().replace(/^"(.*)"$/, '$1')).filter((c) => c !== '');
    if (isFirst && /^(from|source|old|old url)$/i.test(cells[0])) return;
    if (cells.length < 2) { errors.push({ line: i + 1, msg: 'Needs a source and a target.' }); return; }
    const [from, to, c3, c4] = cells;
    let code = defaults.code; let match = defaults.match;
    for (const c of [c3, c4]) {
      if (!c) continue;
      if (/^30[1278]$/.test(c)) code = +c;
      else if (/^(exact|prefix|regex)$/i.test(c)) match = c.toLowerCase();
      else errors.push({ line: i + 1, msg: `Ignored "${c}" (expected 301/302/307/308 or exact/prefix/regex).` });
    }
    if (match === 'exact' && /\/\*$/.test(from)) match = 'prefix';
    rules.push({ from, to, code, match });
  });
  return { rules, errors };
}

/** Normalise a rule for generators. */
function prep(r) {
  const src = r.match === 'regex' ? { path: r.from.trim(), query: '', origin: '' } : splitSource(r.from.replace(/\/\*$/, '/'));
  let to = r.to.trim();
  if (r.match === 'prefix') to = to.replace(/\/\*$/, '/').replace(/:splat$/, '').replace(/\$1$/, '');
  if (!/^https?:\/\//i.test(to) && !to.startsWith('/')) to = `/${to}`;
  // Apache, Nginx locations and IIS match the percent-DECODED path, so /caf%C3%A9 must be written as /café there.
  src.dpath = r.match === 'regex' ? src.path : decodeSafe(src.path);
  return { ...r, src, to, code: +r.code || 301 };
}

/** Regex (as string, anchored, with leading slash) that a rule matches against the path. */
export function ruleRegex(r) {
  const p = r.src ? r : prep(r);
  if (p.match === 'regex') { let s = p.src.path; if (!s.startsWith('^')) s = `^${s}`; return s; }
  if (p.match === 'prefix') return `^${reEsc(p.src.path.replace(/\/$/, ''))}(?:/(.*))?$`;
  return `^${reEsc(p.src.path)}$`;
}

/** Apply the rule list to a request path (+query) once; used for the built-in tester and loop detection. */
export function applyRules(rules, reqPath) {
  const q = reqPath.indexOf('?');
  const path = q < 0 ? reqPath : reqPath.slice(0, q); const query = q < 0 ? '' : reqPath.slice(q + 1);
  for (let i = 0; i < rules.length; i++) {
    const p = prep(rules[i]);
    if (p.src.query && p.src.query !== query) continue;
    let m;
    try { m = new RegExp(ruleRegex(p)).exec(path); } catch { continue; }
    if (!m) continue;
    let target = p.to;
    if (p.match === 'prefix') target = target.replace(/\/$/, '') + (m[1] ? `/${m[1]}` : (p.to.endsWith('/') || path.endsWith('/') ? '/' : ''));
    else if (p.match === 'regex') target = target.replace(/\$(\d)/g, (_, n) => m[+n] ?? '');
    if (!p.src.query && query && !target.includes('?')) target += `?${query}`;
    return { index: i, target, code: p.code };
  }
  return null;
}

/** Find duplicates, self-redirects, loops and chains. Returns [{level:'error'|'warn', msg, rules:[i]}]. */
export function analyse(rules) {
  const out = []; const seen = new Map();
  rules.forEach((r, i) => {
    if (!r.from.trim() || !r.to.trim()) { out.push({ level: 'error', msg: `Rule ${i + 1}: source and target are both required.`, rules: [i] }); return; }
    const key = `${r.match}|${r.from.trim()}`;
    if (seen.has(key)) out.push({ level: 'error', msg: `Rule ${i + 1} has the same source as rule ${seen.get(key) + 1} (${r.from.trim()}); only the first one will ever run.`, rules: [seen.get(key), i] });
    else seen.set(key, i);
    if (r.match === 'regex') { try { new RegExp(ruleRegex(r)); } catch (e) { out.push({ level: 'error', msg: `Rule ${i + 1}: invalid regular expression (${e.message}).`, rules: [i] }); } }
  });
  const local = (t) => { if (!/^https?:\/\//i.test(t)) return t; return null; };
  rules.forEach((r, i) => {
    if (r.match === 'regex' || !r.from.trim() || !r.to.trim()) return;
    const start = splitSource(r.from.replace(/\/\*$/, '/'));
    let cur = start.path + (start.query ? `?${start.query}` : ''); const path = [cur]; const used = [];
    for (let hop = 0; hop < 12; hop++) {
      const res = applyRules(rules, cur);
      if (!res) break;
      used.push(res.index);
      const next = local(res.target);
      if (next == null) break;
      if (path.includes(next)) {
        if (Math.min(...used) === i) out.push({ level: 'error', msg: next === path[0] && used.length === 1 ? `Rule ${i + 1} redirects ${path[0]} to itself (infinite loop).` : `Redirect loop: ${[...path, next].join(' → ')}`, rules: [...new Set(used)] });
        return;
      }
      path.push(next); cur = next;
    }
    if (used.length > 1 && used[0] === i) out.push({ level: 'warn', msg: `Redirect chain (${used.length} hops): ${path.join(' → ')}. Point rule ${i + 1} straight at ${path[path.length - 1]}.`, rules: [...new Set(used)] });
  });
  return out;
}

// ---------------------------------------------------------------- Apache
const apFlag = (code, extra = []) => `[${[`R=${code}`, 'L', ...extra].join(',')}]`;
const apTarget = (t) => t.replace(/\\/g, '\\\\').replace(/ /g, '%20').replace(/%/g, '\\%');
const apPat = (s) => s.replace(/ /g, '\\ ');
export function toApache(rules, site = {}) {
  const L = ['# Generated by OneForAll — place in .htaccess at the site root (needs mod_rewrite)', 'RewriteEngine On', ''];
  const host = (site.domain || '').replace(/^www\./, '');
  if (site.https && site.www === 'add') L.push('# Force HTTPS and www in one hop', 'RewriteCond %{HTTPS} off [OR]', 'RewriteCond %{HTTP_HOST} !^www\\. [NC]', 'RewriteCond %{HTTP_HOST} ^(?:www\\.)?(.+)$ [NC]', 'RewriteRule ^ https://www.%1%{REQUEST_URI} [R=301,L,NE]', '');
  else if (site.https && site.www === 'remove') L.push('# Force HTTPS and remove www in one hop', 'RewriteCond %{HTTPS} off [OR]', 'RewriteCond %{HTTP_HOST} ^www\\. [NC]', 'RewriteCond %{HTTP_HOST} ^(?:www\\.)?(.+)$ [NC]', 'RewriteRule ^ https://%1%{REQUEST_URI} [R=301,L,NE]', '');
  else {
    if (site.https) L.push('# Force HTTPS', 'RewriteCond %{HTTPS} off', 'RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [R=301,L,NE]', '');
    if (site.www === 'add') L.push('# Add www', 'RewriteCond %{HTTP_HOST} !^www\\. [NC]', 'RewriteRule ^ %{REQUEST_SCHEME}://www.%{HTTP_HOST}%{REQUEST_URI} [R=301,L,NE]', '');
    if (site.www === 'remove') L.push('# Remove www', 'RewriteCond %{HTTP_HOST} ^www\\.(.+)$ [NC]', 'RewriteRule ^ %{REQUEST_SCHEME}://%1%{REQUEST_URI} [R=301,L,NE]', '');
  }
  if (site.slash === 'remove') L.push('# Remove trailing slash (except for real folders)', 'RewriteCond %{REQUEST_FILENAME} !-d', 'RewriteRule ^(.+)/$ /$1 [R=301,L,NE]', '');
  if (site.slash === 'add') L.push('# Add trailing slash (except for real files)', 'RewriteCond %{REQUEST_FILENAME} !-f', 'RewriteRule ^(.*[^/])$ /$1/ [R=301,L,NE]', '');
  if (rules.length) L.push('# Redirects');
  for (const r0 of rules) {
    const r = prep(r0);
    const flags = [];
    if (/%[0-9a-f]{2}/i.test(r.to) || /[# ]/.test(r.to)) flags.push('NE');
    let pat; let target = apTarget(r.to);
    if (r.match === 'regex') {
      pat = r.src.path.replace(/^\^?\/?/, '^'); // per-directory context: no leading slash
      target = r.to.replace(/ /g, '%20').replace(/%(?=[0-9a-fA-F]{2})/g, '\\%');
    } else if (r.match === 'prefix') {
      const base = reEsc(r.src.dpath.replace(/^\/|\/$/g, ''));
      pat = base ? `^${base}(?:/(.*))?$` : '^(.*)$';
      target = `${apTarget(r.to.replace(/\/$/, ''))}/$1`;
    } else pat = `^${reEsc(r.src.dpath.replace(/^\//, ''))}$`;
    if (r.src.query) { L.push(`RewriteCond %{QUERY_STRING} ^${apPat(reEsc(r.src.query))}$`); flags.push('QSD'); }
    L.push(`RewriteRule ${apPat(pat)} ${target} ${apFlag(r.code, flags)}`);
  }
  void host;
  return L.join('\n').trim() + '\n';
}

// ---------------------------------------------------------------- Nginx
const ngQuote = (s) => (/[\s{};"']/.test(s) ? `"${s.replace(/(["\\])/g, '\\$1')}"` : s);
export function toNginx(rules, site = {}) {
  const L = ['# Generated by OneForAll — put inside the server { } block of your site'];
  const d = (site.domain || 'example.com').replace(/^www\./, '');
  if (site.https || site.www !== 'none') {
    const canon = `${site.https ? 'https' : '$scheme'}://${site.www === 'add' ? 'www.' : ''}${site.www === 'none' ? '$host' : d}`;
    L.push('', '# Canonical host / HTTPS: add these as separate server blocks', '#');
    if (site.https) L.push(`# server { listen 80; server_name ${d} www.${d}; return 301 ${canon}$request_uri; }`);
    if (site.www === 'add') L.push(`# server { listen 443 ssl; server_name ${d}; return 301 ${canon}$request_uri; }`);
    if (site.www === 'remove') L.push(`# server { listen 443 ssl; server_name www.${d}; return 301 ${canon}$request_uri; }`);
  }
  if (site.slash === 'remove') L.push('', '# Remove trailing slash', 'rewrite ^/(.+)/$ /$1 permanent;');
  if (site.slash === 'add') L.push('', '# Add trailing slash (paths without a file extension)', 'rewrite ^([^.]*[^/])$ $1/ permanent;');
  if (rules.length) L.push('', '# Redirects');
  for (const r0 of rules) {
    const r = prep(r0);
    const to = encPath(r.to);
    if (r.src.query) {
      L.push(`if ($request_uri = ${ngQuote(encPath(r.src.path) + '?' + r.src.query)}) { return ${r.code} ${ngQuote(to)}; }`);
    } else if (r.match === 'exact') {
      L.push(`location = ${ngQuote(encPath(r.src.dpath) === r.src.dpath ? r.src.dpath : r.src.dpath)} { return ${r.code} ${ngQuote(to)}; }`);
    } else if (r.match === 'prefix') {
      const base = reEsc(r.src.dpath.replace(/\/$/, ''));
      L.push(`location ~ ${ngQuote(`^${base}(?:/(.*))?$`)} { return ${r.code} ${ngQuote(`${to.replace(/\/$/, '')}/$1$is_args$args`)}; }`);
    } else {
      let pat = r.src.path; if (!pat.startsWith('^')) pat = `^${pat}`;
      L.push(`location ~ ${ngQuote(pat)} { return ${r.code} ${ngQuote(r.to.replace(/ /g, '%20'))}; }`);
    }
  }
  return L.join('\n').trim() + '\n';
}

// ---------------------------------------------------------------- Netlify / Cloudflare Pages (_redirects)
function redirectsFile(rules, site, kind) {
  const L = [`# Generated by OneForAll — save as "_redirects" in your publish folder (${kind})`];
  const notes = [];
  if (site.https) notes.push('HTTPS is enforced automatically by the platform.');
  if (site.www !== 'none') notes.push(`www handling: set the primary domain in the ${kind} dashboard; the other one redirects automatically.`);
  if (site.slash !== 'none') notes.push(kind === 'Netlify' ? 'Trailing slashes: use Site settings → Build & deploy → Post processing → Pretty URLs.' : 'Trailing slashes: Cloudflare Pages normalises them automatically.');
  notes.forEach((n) => L.push(`# ${n}`));
  for (const r0 of rules) {
    const r = prep(r0);
    const to = encPath(r.to);
    if (r.match === 'regex') { L.push(`# NOT SUPPORTED (regular expressions): ${r0.from} → ${r0.to} — rewrite it as a prefix rule with /*`); continue; }
    if (r.src.query) {
      if (kind !== 'Netlify') { L.push(`# NOT SUPPORTED (query string match): ${r0.from} → ${r0.to}`); continue; }
      const pairs = r.src.query.split('&').map((kv) => kv.split('=')[0]).filter(Boolean);
      L.push(`# Netlify matches query parameter names, not values: this fires for any value of ${pairs.join(', ')}`);
      L.push(`${encPath(r.src.path)} ${pairs.map((k) => `${k}=:${k.replace(/\W/g, '')}`).join(' ')} ${to} ${r.code}${kind === 'Netlify' ? '!' : ''}`);
      continue;
    }
    if (r.match === 'prefix') L.push(`${encPath(r.src.path.replace(/\/$/, ''))}/* ${to.replace(/\/$/, '')}/:splat ${r.code}${kind === 'Netlify' ? '!' : ''}`);
    else L.push(`${encPath(r.src.path)} ${to} ${r.code}${kind === 'Netlify' ? '!' : ''}`);
  }
  return L.join('\n').trim() + '\n';
}
export const toNetlify = (rules, site = {}) => redirectsFile(rules, site, 'Netlify');
export const toCloudflare = (rules, site = {}) => redirectsFile(rules, site, 'Cloudflare Pages');

/** Cloudflare Bulk Redirects CSV (needs absolute URLs, so a domain is required). */
export function toCloudflareBulk(rules, site = {}) {
  const origin = `https://${site.www === 'add' ? 'www.' : ''}${(site.domain || 'example.com').replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')}`;
  const rows = ['source_url,target_url,status_code,preserve_query_string,include_subdomains,subpath_matching,preserve_path_suffix'];
  const cell = (s) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  for (const r0 of rules) {
    const r = prep(r0);
    if (r.match === 'regex' || r.src.query) continue;
    const src = (r.src.origin || origin) + encPath(r.src.path);
    const to = /^https?:\/\//i.test(r.to) ? encPath(r.to) : origin + encPath(r.to);
    const pre = r.match === 'prefix';
    rows.push([cell(src), cell(to), r.code, 'true', 'false', pre ? 'true' : 'false', pre ? 'true' : 'false'].join(','));
  }
  return rows.join('\n') + '\n';
}

// ---------------------------------------------------------------- Vercel
export function toVercel(rules, site = {}) {
  const redirects = []; const skipped = [];
  for (const r0 of rules) {
    const r = prep(r0);
    const o = {};
    if (r.match === 'regex') {
      // path-to-regexp: a regex goes inside ( ), groups are referenced as $1…
      const body = r.src.path.replace(/^\^/, '').replace(/\$$/, '');
      if (/\(\?[=!<]/.test(body)) { skipped.push(r0.from); continue; }
      o.source = body.startsWith('/') ? body : `/${body}`;
      o.destination = r.to;
    } else if (r.match === 'prefix') {
      o.source = `${encPath(r.src.path.replace(/\/$/, ''))}/:path*`;
      o.destination = `${encPath(r.to).replace(/\/$/, '')}/:path*`;
    } else {
      o.source = encPath(r.src.path).replace(/([():*+?])/g, '\\$1');
      o.destination = encPath(r.to);
    }
    if (r.src.query) o.has = r.src.query.split('&').filter(Boolean).map((kv) => { const [k, ...v] = kv.split('='); return v.length ? { type: 'query', key: k, value: v.join('=') } : { type: 'query', key: k }; });
    o.statusCode = r.code;
    redirects.push(o);
  }
  const host = (site.domain || 'example.com').replace(/^www\./, '');
  if (site.www === 'add') redirects.unshift({ source: '/:path*', has: [{ type: 'host', value: host }], destination: `https://www.${host}/:path*`, statusCode: 301 });
  if (site.www === 'remove') redirects.unshift({ source: '/:path*', has: [{ type: 'host', value: `www.${host}` }], destination: `https://${host}/:path*`, statusCode: 301 });
  const cfg = { redirects };
  if (site.slash === 'add') cfg.trailingSlash = true;
  if (site.slash === 'remove') cfg.trailingSlash = false;
  return { text: JSON.stringify(cfg, null, 2) + '\n', skipped };
}

// ---------------------------------------------------------------- IIS
const xa = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const IIS_TYPE = { 301: 'Permanent', 302: 'Found', 307: 'Temporary', 308: 'Permanent' };
export function toIIS(rules, site = {}) {
  const R = [];
  const rule = (name, match, conds, action) => R.push(`        <rule name="${xa(name)}" stopProcessing="true">\n          <match url="${xa(match)}" />\n${conds.length ? `          <conditions>\n${conds.map((c) => `            <add input="${xa(c[0])}" pattern="${xa(c[1])}"${c[2] ? ' negate="true"' : ''} />`).join('\n')}\n          </conditions>\n` : ''}          <action type="Redirect" url="${xa(action[0])}" redirectType="${action[1]}"${action[2] === false ? ' appendQueryString="false"' : ''} />\n        </rule>`);
  if (site.https) rule('Force HTTPS', '(.*)', [['{HTTPS}', '^OFF$']], ['https://{HTTP_HOST}/{R:1}', 'Permanent']);
  if (site.www === 'add') rule('Add www', '(.*)', [['{HTTP_HOST}', '^www\\.', true]], ['https://www.{HTTP_HOST}/{R:1}', 'Permanent']);
  if (site.www === 'remove') rule('Remove www', '(.*)', [['{HTTP_HOST}', '^www\\.(.+)$']], ['https://{C:1}/{R:1}', 'Permanent']);
  if (site.slash === 'remove') rule('Remove trailing slash', '(.+)/$', [['{REQUEST_FILENAME}', '', false]].slice(0, 0), ['/{R:1}', 'Permanent']);
  if (site.slash === 'add') rule('Add trailing slash', '(.*[^/])$', [], ['/{R:1}/', 'Permanent']);
  rules.forEach((r0, i) => {
    const r = prep(r0);
    let pat; let to = r.to;
    if (r.match === 'regex') { pat = r.src.path.replace(/^\^?\/?/, '^'); to = r.to.replace(/\$(\d)/g, '{R:$1}'); }
    else if (r.match === 'prefix') { const b = reEsc(r.src.dpath.replace(/^\/|\/$/g, '')); pat = b ? `^${b}(?:/(.*))?$` : '^(.*)$'; to = `${r.to.replace(/\/$/, '')}/{R:1}`; }
    else pat = `^${reEsc(r.src.dpath.replace(/^\//, ''))}$`;
    const conds = r.src.query ? [['{QUERY_STRING}', `^${reEsc(r.src.query)}$`]] : [];
    rule(`Redirect ${i + 1}`, pat, conds, [encPath(to).replace(/%7B/g, '{').replace(/%7D/g, '}'), IIS_TYPE[r.code] || 'Permanent', r.src.query ? false : undefined]);
  });
  const note308 = rules.some((r) => +r.code === 308) ? '<!-- IIS URL Rewrite has no 308 redirect type; 308 rules are written as 301 (Permanent). -->\n' : '';
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!-- Generated by OneForAll — merge into web.config (needs the IIS URL Rewrite module) -->\n${note308}<configuration>\n  <system.webServer>\n    <rewrite>\n      <rules>\n${R.join('\n')}\n      </rules>\n    </rewrite>\n  </system.webServer>\n</configuration>\n`;
}
