// cURL command parser + code generators. Pure functions (tested against real curl with a local echo server).

/** Shell-like tokenizer: bash quotes, $'..' ANSI-C quotes, backslash continuations, and Windows cmd "^" escapes. */
export function tokenize(src) {
  let s = src.replace(/\r\n?/g, '\n').trim();
  // Windows cmd style (Chrome "Copy as cURL (cmd)"): ^ escapes and ^\n continuations.
  if (/\^\n/.test(s) || /\^"/.test(s)) s = s.replace(/\^\n\s*/g, ' ').replace(/\^([\s\S])/g, '$1');
  // PowerShell backtick continuation
  s = s.replace(/`\n\s*/g, ' ');
  const out = [];
  let cur = ''; let has = false; let i = 0; const n = s.length;
  const ansi = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v', e: '\x1b', '\\': '\\', "'": "'", '"': '"', '?': '?' };
  while (i < n) {
    const c = s[i];
    if (c === '\\') {
      if (s[i + 1] === '\n') { i += 2; continue; }
      if (i + 1 < n) { cur += s[i + 1]; has = true; i += 2; continue; }
      i++; continue;
    }
    if (c === "'") {
      const j = s.indexOf("'", i + 1);
      if (j < 0) throw new Error('Unterminated single quote in the command.');
      cur += s.slice(i + 1, j); has = true; i = j + 1; continue;
    }
    if (c === '$' && s[i + 1] === "'") {
      i += 2;
      let raw = []; // \xHH and octal escapes are bytes: decode runs of them as UTF-8
      const flush = () => { if (!raw.length) return; const u8 = new Uint8Array(raw); raw = []; try { cur += new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch { cur += String.fromCharCode(...u8); } };
      for (;;) {
        if (i >= n) throw new Error("Unterminated $'...' string in the command.");
        const d = s[i];
        if (d === "'") { flush(); i++; break; }
        if (d === '\\') {
          const e = s[i + 1];
          if (e === 'x') { const m = /^[0-9a-fA-F]{1,2}/.exec(s.slice(i + 2)); if (m) { raw.push(parseInt(m[0], 16)); i += 2 + m[0].length; continue; } }
          if (/[0-7]/.test(e || '')) { const m = /^[0-7]{1,3}/.exec(s.slice(i + 1)); raw.push(parseInt(m[0], 8) & 255); i += 1 + m[0].length; continue; }
          flush();
          if (e === 'u') { const m = /^[0-9a-fA-F]{1,4}/.exec(s.slice(i + 2)); if (m) { cur += String.fromCharCode(parseInt(m[0], 16)); i += 2 + m[0].length; continue; } }
          if (e === 'U') { const m = /^[0-9a-fA-F]{1,8}/.exec(s.slice(i + 2)); if (m) { cur += String.fromCodePoint(parseInt(m[0], 16)); i += 2 + m[0].length; continue; } }
          if (e in ansi) { cur += ansi[e]; i += 2; continue; }
          cur += `\\${e ?? ''}`; i += 2; continue;
        }
        flush();
        cur += d; i++;
      }
      has = true; continue;
    }
    if (c === '"') {
      i++;
      for (;;) {
        if (i >= n) throw new Error('Unterminated double quote in the command.');
        const d = s[i];
        if (d === '"') { i++; break; }
        if (d === '\\') {
          const e = s[i + 1];
          if (e === '\n') { i += 2; continue; }
          if (e === '"' || e === '\\' || e === '$' || e === '`') { cur += e; i += 2; continue; }
          cur += '\\'; i++; continue;
        }
        cur += d; i++;
      }
      has = true; continue;
    }
    if (/\s/.test(c)) { if (has) { out.push(cur); cur = ''; has = false; } i++; continue; }
    if (c === '#' && !has) { while (i < n && s[i] !== '\n') i++; continue; }
    if ((c === '|' || c === ';' || c === '&' || c === '>') && !has) { // stop at shell operators (pipes, redirects)
      if (c === '&' && s[i + 1] !== '&' && out.length === 0) { i++; continue; }
      break;
    }
    cur += c; has = true; i++;
  }
  if (has) out.push(cur);
  return out;
}

const WITH_ARG = {
  '-X': 'request', '--request': 'request', '-H': 'header', '--header': 'header', '-d': 'data', '--data': 'data', '--data-ascii': 'data',
  '--data-raw': 'data-raw', '--data-binary': 'data-binary', '--data-urlencode': 'data-urlencode', '--json': 'json', '-F': 'form', '--form': 'form',
  '--form-string': 'form-string', '-u': 'user', '--user': 'user', '-A': 'user-agent', '--user-agent': 'user-agent', '-e': 'referer', '--referer': 'referer',
  '-b': 'cookie', '--cookie': 'cookie', '-o': 'output', '--output': 'output', '-x': 'proxy', '--proxy': 'proxy', '-m': 'max-time', '--max-time': 'max-time',
  '--connect-timeout': 'connect-timeout', '-T': 'upload-file', '--upload-file': 'upload-file', '--url': 'url', '--oauth2-bearer': 'bearer',
  '-c': 'ignore', '--cookie-jar': 'ignore', '-w': 'ignore', '--write-out': 'ignore', '--retry': 'ignore', '--cacert': 'ignore', '--cert': 'ignore', '--key': 'ignore',
  '-E': 'ignore', '--resolve': 'ignore', '--max-redirs': 'ignore', '-r': 'range', '--range': 'range', '--limit-rate': 'ignore', '-D': 'ignore', '--dump-header': 'ignore',
  '--retry-delay': 'ignore', '--retry-max-time': 'ignore', '-K': 'ignore', '--config': 'ignore', '--interface': 'ignore', '--ciphers': 'ignore',
  '--tls-max': 'ignore', '--proxy-user': 'ignore', '-U': 'ignore', '--unix-socket': 'ignore', '--request-target': 'ignore', '-z': 'ignore', '--time-cond': 'ignore',
  '--aws-sigv4': 'ignore', '--trace': 'ignore', '--trace-ascii': 'ignore', '--stderr': 'ignore', '-C': 'ignore', '--continue-at': 'ignore',
};
const FLAGS = { '-G': 'get', '--get': 'get', '-I': 'head', '--head': 'head', '-L': 'location', '--location': 'location', '-k': 'insecure', '--insecure': 'insecure',
  '--compressed': 'compressed', '--digest': 'digest', '--basic': 'basic', '--location-trusted': 'location' };

/** Parse a curl command into a request description. */
export function parseCurl(command) {
  const tokens = tokenize(command);
  if (!tokens.length) throw new Error('Paste a curl command to convert.');
  let i = 0;
  while (i < tokens.length && /^(sudo|time|command|env)$/.test(tokens[i])) i++;
  if (!/(^|[\\/])curl(\.exe)?$/i.test(tokens[i] || '')) throw new Error('The command should start with "curl".');
  i++;
  const req = { url: '', method: '', headers: [], dataParts: [], form: [], auth: null, insecure: false, follow: false, compressed: false, get: false, head: false,
    proxy: '', timeout: null, connectTimeout: null, output: '', uploadFile: '', cookies: '', digest: false, warnings: [], json: false, urls: [] };
  const take = (name, kind, value) => {
    switch (kind) {
      case 'request': req.method = value.toUpperCase(); break;
      case 'header': {
        const idx = value.indexOf(':');
        if (idx < 0) { if (value.endsWith(';')) req.headers.push([value.slice(0, -1).trim(), '']); else req.warnings.push(`Ignored header without a colon: ${value}`); } else if (value.slice(idx + 1).trim() === '') { /* "Name:" removes a default header */ } else req.headers.push([value.slice(0, idx).trim(), value.slice(idx + 1).trim()]);
        break;
      }
      case 'data': case 'data-raw': case 'data-binary': case 'data-urlencode': req.dataParts.push({ kind, value }); break;
      case 'json': req.dataParts.push({ kind: 'data-raw', value }); req.json = true; break;
      case 'form': case 'form-string': {
        const idx = value.indexOf('=');
        if (idx < 0) { req.warnings.push(`Ignored malformed form field: ${value}`); break; }
        const nameF = value.slice(0, idx); let v = value.slice(idx + 1);
        if (kind === 'form' && (v[0] === '@' || v[0] === '<')) {
          const isFile = v[0] === '@';
          const segs = v.slice(1).split(';');
          const f = { name: nameF, file: segs[0].replace(/^"|"$/g, ''), isFile };
          for (const sgm of segs.slice(1)) { const [k, val] = sgm.split('='); if (k === 'type') f.type = val; if (k === 'filename') f.filename = (val || '').replace(/^"|"$/g, ''); }
          req.form.push(f);
        } else {
          if (kind === 'form') { const m = /^(.*?);type=([^;]+)$/.exec(v); if (m) { req.form.push({ name: nameF, value: m[1], type: m[2] }); break; } }
          req.form.push({ name: nameF, value: v });
        }
        break;
      }
      case 'user': { const idx = value.indexOf(':'); req.auth = idx < 0 ? { user: value, pass: '' } : { user: value.slice(0, idx), pass: value.slice(idx + 1) }; break; }
      case 'user-agent': req.headers.push(['User-Agent', value]); break;
      case 'referer': req.headers.push(['Referer', value.replace(/;auto$/, '')]); break;
      case 'cookie': if (value.includes('=')) req.cookies = req.cookies ? `${req.cookies}; ${value}` : value; else req.warnings.push(`Cookie file "${value}" is not read; add the cookies yourself.`); break;
      case 'output': req.output = value; break;
      case 'proxy': req.proxy = value; break;
      case 'max-time': req.timeout = Number(value); break;
      case 'connect-timeout': req.connectTimeout = Number(value); break;
      case 'upload-file': req.uploadFile = value; break;
      case 'url': req.urls.push(value); break;
      case 'bearer': req.headers.push(['Authorization', `Bearer ${value}`]); break;
      case 'range': req.headers.push(['Range', `bytes=${value}`]); break;
      case 'ignore': req.warnings.push(`Option ${name} ${value} has no equivalent in the generated code and was skipped.`); break;
      default:
    }
  };
  for (; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === '--') { for (i++; i < tokens.length; i++) req.urls.push(tokens[i]); break; }
    if (t.startsWith('--')) {
      const eq = t.indexOf('=');
      const name = eq > 0 ? t.slice(0, eq) : t;
      if (WITH_ARG[name]) {
        let v;
        if (eq > 0) v = t.slice(eq + 1); else { i++; if (i >= tokens.length) throw new Error(`Option ${name} needs a value.`); v = tokens[i]; }
        take(name, WITH_ARG[name], v);
      } else if (FLAGS[name]) req[FLAGS[name] === 'location' ? 'follow' : FLAGS[name]] = true;
      // other long flags (--silent, --http2, --fail, ...) do not change the request
      continue;
    }
    if (t.startsWith('-') && t.length > 1) {
      // short options, possibly combined (-sSL) or with attached value (-XPOST)
      for (let k = 1; k < t.length; k++) {
        const name = `-${t[k]}`;
        if (WITH_ARG[name]) {
          let v = t.slice(k + 1);
          if (v === '') { i++; if (i >= tokens.length) throw new Error(`Option ${name} needs a value.`); v = tokens[i]; }
          take(name, WITH_ARG[name], v);
          break;
        }
        if (FLAGS[name]) req[FLAGS[name] === 'location' ? 'follow' : FLAGS[name]] = true;
      }
      continue;
    }
    req.urls.push(t);
  }
  if (!req.urls.length) throw new Error('No URL found in the command.');
  if (req.urls.length > 1) req.warnings.push(`The command has ${req.urls.length} URLs; only the first is converted.`);
  let url = req.urls[0];
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = `http://${url}`;

  // Body
  const enc = (v) => encodeURIComponent(v).replace(/%20/g, '+').replace(/[!'()*~]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);
  let body = null; let bodyFile = null;
  if (req.dataParts.length) {
    const pieces = [];
    for (const p of req.dataParts) {
      if (p.kind === 'data-urlencode') {
        const v = p.value; const eq = v.indexOf('='); const at = v.indexOf('@');
        if (eq >= 0 && (at < 0 || eq < at)) pieces.push(eq === 0 ? enc(v.slice(1)) : `${v.slice(0, eq)}=${enc(v.slice(eq + 1))}`);
        else if (at >= 0) { req.warnings.push(`--data-urlencode from file "${v.slice(at + 1)}" is not read; the file name was kept as a placeholder.`); pieces.push(`${at > 0 ? `${v.slice(0, at)}=` : ''}<contents of ${v.slice(at + 1)}>`); } else pieces.push(enc(v));
      } else if ((p.kind === 'data' || p.kind === 'data-binary') && p.value.startsWith('@')) {
        if (req.dataParts.length === 1) bodyFile = p.value.slice(1); else { req.warnings.push(`Data file "${p.value.slice(1)}" is not read; a placeholder was inserted.`); pieces.push(`<contents of ${p.value.slice(1)}>`); }
      } else pieces.push(p.kind === 'data' ? p.value.replace(/[\r\n]/g, '') : p.value);
    }
    if (bodyFile == null) body = pieces.join('&');
  }
  if (req.get && body != null) { url += (url.includes('?') ? '&' : '?') + body; body = null; }
  if (req.uploadFile) bodyFile = req.uploadFile;

  const headers = req.headers.slice();
  const hasHeader = (n) => headers.some(([k]) => k.toLowerCase() === n);
  if (req.json) { if (!hasHeader('content-type')) headers.push(['Content-Type', 'application/json']); if (!hasHeader('accept')) headers.push(['Accept', 'application/json']); }
  if (req.cookies) { if (hasHeader('cookie')) { const h0 = headers.find(([k]) => k.toLowerCase() === 'cookie'); h0[1] = `${h0[1]}; ${req.cookies}`; } else headers.push(['Cookie', req.cookies]); }
  let method = req.method;
  if (!method) method = req.head ? 'HEAD' : req.uploadFile ? 'PUT' : (body != null || bodyFile != null || req.form.length) && !req.get ? 'POST' : 'GET';
  let bodyType = 'none';
  if (req.form.length) bodyType = 'multipart';
  else if (bodyFile != null) bodyType = 'file';
  else if (body != null) {
    bodyType = 'raw';
    const ct = (headers.find(([k]) => k.toLowerCase() === 'content-type') || [])[1] || '';
    if (!ct && !req.uploadFile) headers.push(['Content-Type', 'application/x-www-form-urlencoded']);
    if (/json/i.test(ct) || req.json) { try { JSON.parse(body); bodyType = 'json'; } catch { /* keep raw */ } }
  }
  if (bodyFile != null && !hasHeader('content-type') && !req.uploadFile) headers.push(['Content-Type', 'application/x-www-form-urlencoded']);
  // user:pass in URL
  let auth = req.auth;
  try {
    const u = new URL(url);
    if (u.username && !auth) { auth = { user: decodeURIComponent(u.username), pass: decodeURIComponent(u.password) }; u.username = ''; u.password = ''; }
    if (u.username && auth) { u.username = ''; u.password = ''; }
    const hadPath = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]+[/]/i.test(url);
    url = u.href;
    if (!hadPath && u.pathname === '/' && !u.search && !u.hash) url = url.replace(/\/$/, '');
  } catch { throw new Error(`"${url}" is not a valid URL.`); }
  if (req.digest) req.warnings.push('Digest authentication needs library-specific handling; Basic auth is generated instead where digest is not available.');
  return { url, method, headers, body, bodyType, bodyFile, form: req.form, auth, insecure: req.insecure, follow: req.follow, compressed: req.compressed,
    cookies: req.cookies, upload: !!req.uploadFile, proxy: req.proxy, timeout: req.timeout, connectTimeout: req.connectTimeout, output: req.output, digest: req.digest, warnings: req.warnings };
}

// ---------- string literal helpers ----------
const jsStr = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/[\u2028\u2029\u0000-\u001f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}'`;
const dq = (s, extra = '') => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(new RegExp(`[${extra}]`, 'g'), (c) => (extra ? `\\${c}` : c)).replace(/[\u0000-\u001f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}"`;
const dqPlain = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/[\u0000-\u001f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}"`;
const pyStr = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/[\u0000-\u001f]/g, (c) => `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`)}'`;
const phpStr = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const rbStr = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const shStr = (s) => (/^[A-Za-z0-9_@%+=:,./-]+$/.test(s) ? s : `'${String(s).replace(/'/g, "'\\''")}'`);
const goStr = (s) => (/[`\n]/.test(s) || !/["\\]/.test(s) ? dqPlain(s) : `\`${s}\``);
const rustStr = (s) => dqPlain(s);
const b64 = (s) => (typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(s))) : Buffer.from(s, 'utf8').toString('base64'));
const basic = (r) => `Basic ${b64(`${r.auth.user}:${r.auth.pass}`)}`;
const jsonPretty = (body, indent) => JSON.stringify(JSON.parse(body), null, indent);
const hdr = (r, name) => (r.headers.find(([k]) => k.toLowerCase() === name) || [])[1];
const noCT = (r) => r.headers.filter(([k]) => k.toLowerCase() !== 'content-type');
const todo = (r) => r.warnings.length ? r.warnings.map((w) => w) : [];

// These clients add their own default type to raw bodies; state a neutral one for file uploads without a Content-Type.
const octet = (r) => (r.bodyType === 'file' && !hdr(r, 'content-type') ? { ...r, headers: [...r.headers, ['Content-Type', 'application/octet-stream']] } : r);

function jsHeaders(r, { dropCT = false, pad = '  ' } = {}) {
  const hs = dropCT ? noCT(r) : r.headers;
  if (!hs.length) return null;
  return `{\n${hs.map(([k, v]) => `${pad}  ${jsStr(k)}: ${jsStr(v)},`).join('\n')}\n${pad}}`;
}
function jsFormData(r, node) {
  const lines = ['const form = new FormData();'];
  for (const f of r.form) {
    if (f.file != null && f.isFile) lines.push(node
      ? `form.append(${jsStr(f.name)}, new Blob([await readFile(${jsStr(f.file)})]${f.type ? `, { type: ${jsStr(f.type)} }` : ''}), ${jsStr(f.filename || f.file.split('/').pop())});`
      : `form.append(${jsStr(f.name)}, fileInput.files[0]${f.filename ? `, ${jsStr(f.filename)}` : ''}); // ${f.file}`);
    else if (f.file != null) lines.push(node ? `form.append(${jsStr(f.name)}, await readFile(${jsStr(f.file)}, 'utf8'));` : `form.append(${jsStr(f.name)}, /* contents of ${f.file} */ '');`);
    else lines.push(`form.append(${jsStr(f.name)}, ${jsStr(f.value)});`);
  }
  return lines;
}

function genFetch(r, node = false) {
  const L = [];
  const needsFs = node && (r.bodyType === 'file' || r.form.some((f) => f.file != null));
  if (needsFs) L.push("import { readFile } from 'node:fs/promises';", '');
  if (r.bodyType === 'multipart') L.push(...jsFormData(r, node), '');
  const opt = [];
  if (r.method !== 'GET') opt.push(`  method: ${jsStr(r.method)},`);
  const hs = r.headers.slice();
  if (r.auth) hs.push(['Authorization', basic(r)]);
  const rr = { ...r, headers: hs };
  const hText = jsHeaders(rr, { dropCT: r.bodyType === 'multipart' });
  if (hText) opt.push(`  headers: ${hText},`);
  if (r.bodyType === 'json') opt.push(`  body: JSON.stringify(${jsonPretty(r.body, 2).replace(/\n/g, '\n  ')}),`);
  else if (r.bodyType === 'raw') opt.push(`  body: ${jsStr(r.body)},`);
  else if (r.bodyType === 'multipart') opt.push('  body: form,');
  else if (r.bodyType === 'file') opt.push(node ? `  body: await readFile(${jsStr(r.bodyFile)}),` : `  body: file, // ${r.bodyFile}`);
  if (r.follow === false && node) opt.push("  redirect: 'manual',");
  if (r.timeout) opt.push(`  signal: AbortSignal.timeout(${Math.round(r.timeout * 1000)}),`);
  L.push(opt.length ? `const response = await fetch(${jsStr(r.url)}, {\n${opt.join('\n')}\n});` : `const response = await fetch(${jsStr(r.url)});`);
  L.push('', 'if (!response.ok) throw new Error(`HTTP ${response.status}`);');
  L.push(/json/i.test(hdr(r, 'accept') || '') || r.bodyType === 'json' ? 'const data = await response.json();' : 'const data = await response.text();', 'console.log(data);');
  if (r.insecure) L.unshift(node ? "// curl -k: set NODE_TLS_REJECT_UNAUTHORIZED=0 to skip certificate checks (not for production)." : '// curl -k has no browser equivalent: browsers always verify certificates.');
  if (r.proxy) L.unshift(`// curl -x ${r.proxy}: fetch() does not take a proxy option; configure it in the environment.`);
  return L.join('\n');
}

function genAxios(r) {
  r = octet(r);
  const L = ["import axios from 'axios';"];
  const fs = r.bodyType === 'file' || r.form.some((f) => f.file != null);
  if (fs) L.push("import { readFile } from 'node:fs/promises';");
  if (r.insecure) L.push("import https from 'node:https';");
  L.push('');
  if (r.bodyType === 'multipart') L.push(...jsFormData(r, true), '');
  const opt = [`  method: ${jsStr(r.method.toLowerCase())},`, `  url: ${jsStr(r.url)},`];
  const hText = jsHeaders(r, { dropCT: r.bodyType === 'multipart' });
  if (hText) opt.push(`  headers: ${hText},`);
  if (r.auth) opt.push(`  auth: { username: ${jsStr(r.auth.user)}, password: ${jsStr(r.auth.pass)} },`);
  if (r.bodyType === 'json') opt.push(`  data: ${jsonPretty(r.body, 2).replace(/\n/g, '\n  ')},`);
  else if (r.bodyType === 'raw') opt.push(`  data: ${jsStr(r.body)},`);
  else if (r.bodyType === 'multipart') opt.push('  data: form,');
  else if (r.bodyType === 'file') opt.push(`  data: await readFile(${jsStr(r.bodyFile)}),`);
  if (r.timeout) opt.push(`  timeout: ${Math.round(r.timeout * 1000)},`);
  if (!r.follow) opt.push('  maxRedirects: 0,');
  if (r.insecure) opt.push('  httpsAgent: new https.Agent({ rejectUnauthorized: false }),');
  if (r.proxy) { try { const p = new URL(/^[a-z]+:\/\//i.test(r.proxy) ? r.proxy : `http://${r.proxy}`); opt.push(`  proxy: { protocol: ${jsStr(p.protocol.replace(':', ''))}, host: ${jsStr(p.hostname)}, port: ${p.port || 80} },`); } catch { /* ignore */ } }
  L.push(`const response = await axios({\n${opt.join('\n')}\n});`, '', 'console.log(response.data);');
  return L.join('\n');
}

function genNode(r) {
  const u = new URL(r.url);
  const mod = u.protocol === 'https:' ? 'https' : 'http';
  const L = [`import ${mod} from 'node:${mod}';`];
  if (r.bodyType === 'file' || r.form.some((f) => f.file != null)) L.push("import { readFile } from 'node:fs/promises';");
  L.push('');
  const hs = r.headers.slice();
  let bodyExpr = null;
  if (r.bodyType === 'json') { L.push(`const body = JSON.stringify(${jsonPretty(r.body, 2)});`, ''); bodyExpr = 'body'; } else if (r.bodyType === 'raw') { L.push(`const body = ${jsStr(r.body)};`, ''); bodyExpr = 'body'; } else if (r.bodyType === 'file') { L.push(`const body = await readFile(${jsStr(r.bodyFile)});`, ''); bodyExpr = 'body'; } else if (r.bodyType === 'multipart') {
    L.push(...jsFormData(r, true), '// Serialise the form with the built-in Response helper.', 'const encoded = new Response(form);', 'const body = Buffer.from(await encoded.arrayBuffer());', '');
    bodyExpr = 'body';
  }
  const opt = [`  method: ${jsStr(r.method)},`];
  const hLines = (r.bodyType === 'multipart' ? hs.filter(([k]) => k.toLowerCase() !== 'content-type') : hs).map(([k, v]) => `    ${jsStr(k)}: ${jsStr(v)},`);
  if (r.bodyType === 'multipart') hLines.push("    'Content-Type': encoded.headers.get('content-type'),");
  if (bodyExpr) hLines.push("    'Content-Length': Buffer.byteLength(body),");
  if (hLines.length) opt.push(`  headers: {\n${hLines.join('\n')}\n  },`);
  if (r.auth) opt.push(`  auth: ${jsStr(`${r.auth.user}:${r.auth.pass}`)},`);
  if (r.insecure && mod === 'https') opt.push('  rejectUnauthorized: false,');
  if (r.timeout) opt.push(`  timeout: ${Math.round(r.timeout * 1000)},`);
  L.push(`const req = ${mod}.request(${jsStr(r.url)}, {\n${opt.join('\n')}\n}, (res) => {`, '  const chunks = [];', "  res.on('data', (c) => chunks.push(c));",
    "  res.on('end', () => {", '    console.log(res.statusCode);', '    console.log(Buffer.concat(chunks).toString());', '  });', '});', '', "req.on('error', console.error);");
  if (r.timeout) L.push("req.on('timeout', () => req.destroy(new Error('Request timed out')));");
  if (bodyExpr) L.push(`req.write(${bodyExpr});`);
  L.push('req.end();');
  if (r.follow) L.push('', '// Note: node:http does not follow redirects (curl -L); handle 3xx responses or use fetch().');
  return L.join('\n');
}

function pyDict(pairs, indent = '    ') {
  return `{\n${pairs.map(([k, v]) => `${indent}${pyStr(k)}: ${pyStr(v)},`).join('\n')}\n}`;
}
const pyJson = (v, ind = 0) => {
  const pad = '    '.repeat(ind + 1); const end = '    '.repeat(ind);
  if (v === null) return 'None'; if (v === true) return 'True'; if (v === false) return 'False';
  if (typeof v === 'number') return String(v); if (typeof v === 'string') return pyStr(v);
  if (Array.isArray(v)) return v.length ? `[\n${v.map((x) => `${pad}${pyJson(x, ind + 1)},`).join('\n')}\n${end}]` : '[]';
  const ks = Object.keys(v);
  return ks.length ? `{\n${ks.map((k) => `${pad}${pyStr(k)}: ${pyJson(v[k], ind + 1)},`).join('\n')}\n${end}}` : '{}';
};
function genPython(r) {
  const L = ['import requests'];
  if (r.digest && r.auth) L.push('from requests.auth import HTTPDigestAuth');
  L.push('');
  const args = [pyStr(r.url)];
  const jsonBody = r.bodyType === 'json';
  // requests sets its own JSON content type; keep the user's header only if it differs.
  // Cookies given with -b go in `cookies=` so they are also sent after redirects, as curl does.
  const cookiePairs = r.cookies && !r.headers.some(([k, v]) => k.toLowerCase() === 'cookie' && v !== r.cookies) ? r.cookies.split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf('='); return i < 0 ? [c, ''] : [c.slice(0, i), c.slice(i + 1)]; }) : null;
  const hs = (r.bodyType === 'multipart' ? noCT(r) : r.headers).filter(([k, v]) => !(jsonBody && k.toLowerCase() === 'content-type' && /^application\/json$/i.test(v)) && !(cookiePairs && k.toLowerCase() === 'cookie'));
  if (cookiePairs) { L.push(`cookies = ${pyDict(cookiePairs)}`, ''); }
  if (hs.length) { L.push(`headers = ${pyDict(hs)}`, ''); args.push('headers=headers'); }
  if (cookiePairs) args.push('cookies=cookies');
  if (jsonBody) { L.push(`json_data = ${pyJson(JSON.parse(r.body))}`, ''); args.push('json=json_data'); } else if (r.bodyType === 'raw') {
    L.push(`data = ${pyStr(r.body)}${/[^\x00-\x7f]/.test(r.body) ? ".encode('utf-8')" : ''}`, ''); args.push('data=data');
  } else if (r.bodyType === 'file') { L.push(`with open(${pyStr(r.bodyFile)}, 'rb') as f:`, '    data = f.read()', ''); args.push('data=data'); } else if (r.bodyType === 'multipart') {
    const items = r.form.map((f) => (f.file != null && f.isFile
      ? `    (${pyStr(f.name)}, (${pyStr(f.filename || f.file.split('/').pop())}, open(${pyStr(f.file)}, 'rb')${f.type ? `, ${pyStr(f.type)}` : ''})),`
      : f.file != null ? `    (${pyStr(f.name)}, (None, open(${pyStr(f.file)}).read())),` : `    (${pyStr(f.name)}, (None, ${pyStr(f.value)}${f.type ? `, ${pyStr(f.type)}` : ''})),`));
    L.push(`files = [\n${items.join('\n')}\n]`, ''); args.push('files=files');
  }
  if (r.auth) args.push(r.digest ? `auth=HTTPDigestAuth(${pyStr(r.auth.user)}, ${pyStr(r.auth.pass)})` : `auth=(${pyStr(r.auth.user)}, ${pyStr(r.auth.pass)})`);
  if (r.insecure) args.push('verify=False');
  if (!r.follow && r.method !== 'HEAD') args.push('allow_redirects=False');
  if (r.follow && r.method === 'HEAD') args.push('allow_redirects=True');
  if (r.timeout || r.connectTimeout) args.push(`timeout=${r.connectTimeout && r.timeout ? `(${r.connectTimeout}, ${r.timeout})` : r.timeout || r.connectTimeout}`);
  if (r.proxy) { L.push(`proxies = {'http': ${pyStr(r.proxy)}, 'https': ${pyStr(r.proxy)}}`, ''); args.push('proxies=proxies'); }
  const known = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'].includes(r.method);
  const call = known ? `requests.${r.method.toLowerCase()}(` : `requests.request(${pyStr(r.method)}, `;
  const flat = `response = ${call}${args.join(', ')})`;
  L.push(flat.length > 100 ? `response = ${call}\n${args.map((a) => `    ${a},`).join('\n')}\n)` : flat);
  if (r.output) L.push('', `with open(${pyStr(r.output)}, 'wb') as f:`, '    f.write(response.content)'); else L.push('', 'print(response.status_code)', 'print(response.text)');
  return L.join('\n');
}

function genPhp(r) {
  const L = ['<?php', '', '$ch = curl_init();', '', `curl_setopt($ch, CURLOPT_URL, ${phpStr(r.url)});`, 'curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);'];
  if (r.method === 'HEAD') L.push('curl_setopt($ch, CURLOPT_NOBODY, true);'); else if (r.method !== 'GET') L.push(`curl_setopt($ch, CURLOPT_CUSTOMREQUEST, ${phpStr(r.method)});`);
  const hs = r.bodyType === 'multipart' ? noCT(r) : r.headers;
  if (hs.length) L.push(`curl_setopt($ch, CURLOPT_HTTPHEADER, [\n${hs.map(([k, v]) => `    ${phpStr(`${k}: ${v}`)},`).join('\n')}\n]);`);
  if (r.bodyType === 'json' || r.bodyType === 'raw') L.push(`curl_setopt($ch, CURLOPT_POSTFIELDS, ${phpStr(r.body)});`);
  else if (r.bodyType === 'file') L.push(`curl_setopt($ch, CURLOPT_POSTFIELDS, file_get_contents(${phpStr(r.bodyFile)}));`);
  else if (r.bodyType === 'multipart') L.push(`curl_setopt($ch, CURLOPT_POSTFIELDS, [\n${r.form.map((f) => (f.file != null && f.isFile ? `    ${phpStr(f.name)} => new CURLFile(${phpStr(f.file)}${f.type ? `, ${phpStr(f.type)}` : f.filename ? ', null' : ''}${f.filename ? `, ${phpStr(f.filename)}` : ''}),` : f.file != null ? `    ${phpStr(f.name)} => file_get_contents(${phpStr(f.file)}),` : `    ${phpStr(f.name)} => ${phpStr(f.value)},`)).join('\n')}\n]);`);
  if (r.auth) { L.push(`curl_setopt($ch, CURLOPT_USERPWD, ${phpStr(`${r.auth.user}:${r.auth.pass}`)});`); if (r.digest) L.push('curl_setopt($ch, CURLOPT_HTTPAUTH, CURLAUTH_DIGEST);'); }
  if (r.follow) L.push('curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);');
  if (r.insecure) L.push('curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);', 'curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);');
  if (r.compressed) L.push("curl_setopt($ch, CURLOPT_ENCODING, '');");
  if (r.timeout) L.push(`curl_setopt($ch, CURLOPT_TIMEOUT, ${Math.ceil(r.timeout)});`);
  if (r.connectTimeout) L.push(`curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, ${Math.ceil(r.connectTimeout)});`);
  if (r.proxy) L.push(`curl_setopt($ch, CURLOPT_PROXY, ${phpStr(r.proxy)});`);
  L.push('', '$response = curl_exec($ch);', 'if ($response === false) {', "    throw new RuntimeException(curl_error($ch));", '}', '$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);', 'curl_close($ch);', '', 'echo $status . PHP_EOL;', 'echo $response;');
  return L.join('\n');
}

function genGo(r) {
  const imp = new Set(['fmt', 'io', 'net/http']);
  const B = [];
  let bodyVar = 'nil';
  if (r.bodyType === 'json' || r.bodyType === 'raw') { imp.add('strings'); B.push(`\tbody := strings.NewReader(${goStr(r.body)})`); bodyVar = 'body'; } else if (r.bodyType === 'file') {
    imp.add('os'); B.push(`\tbody, err := os.Open(${goStr(r.bodyFile)})`, '\tif err != nil {', '\t\tpanic(err)', '\t}', '\tdefer body.Close()'); bodyVar = 'body';
  } else if (r.bodyType === 'multipart') {
    imp.add('bytes'); imp.add('mime/multipart');
    B.push('\tbody := &bytes.Buffer{}', '\twriter := multipart.NewWriter(body)');
    for (const f of r.form) {
      if (f.file != null && f.isFile) { imp.add('os'); imp.add('path/filepath'); B.push('\t{', `\t\tfile, err := os.Open(${goStr(f.file)})`, '\t\tif err != nil {', '\t\t\tpanic(err)', '\t\t}', `\t\tpart, _ := writer.CreateFormFile(${goStr(f.name)}, ${f.filename ? goStr(f.filename) : `filepath.Base(${goStr(f.file)})`})`, '\t\tio.Copy(part, file)', '\t\tfile.Close()', '\t}'); } else if (f.file != null) { imp.add('os'); B.push('\t{', `\t\tdata, _ := os.ReadFile(${goStr(f.file)})`, `\t\twriter.WriteField(${goStr(f.name)}, string(data))`, '\t}'); } else B.push(`\twriter.WriteField(${goStr(f.name)}, ${goStr(f.value)})`);
    }
    B.push('\twriter.Close()'); bodyVar = 'body';
  }
  const hasErr = r.bodyType === 'file';
  B.push('', `\treq, err ${hasErr ? '=' : ':='} http.NewRequest(${goStr(r.method)}, ${goStr(r.url)}, ${bodyVar})`, '\tif err != nil {', '\t\tpanic(err)', '\t}');
  for (const [k, v] of (r.bodyType === 'multipart' ? noCT(r) : r.headers)) B.push(k.toLowerCase() === 'host' ? `\treq.Host = ${goStr(v)}` : `\treq.Header.Set(${goStr(k)}, ${goStr(v)})`);
  if (r.bodyType === 'multipart') B.push('\treq.Header.Set("Content-Type", writer.FormDataContentType())');
  if (r.auth) B.push(`\treq.SetBasicAuth(${goStr(r.auth.user)}, ${goStr(r.auth.pass)})`);
  const cl = [];
  if (r.timeout) { imp.add('time'); cl.push(`\t\tTimeout: ${Math.round(r.timeout * 1000)} * time.Millisecond,`); }
  if (!r.follow) cl.push('\t\tCheckRedirect: func(req *http.Request, via []*http.Request) error {', '\t\t\treturn http.ErrUseLastResponse', '\t\t},');
  const tr = [];
  if (r.insecure) { imp.add('crypto/tls'); tr.push('\t\t\tTLSClientConfig: &tls.Config{InsecureSkipVerify: true},'); }
  if (r.proxy) { imp.add('net/url'); B.push(`\tproxyURL, _ := url.Parse(${goStr(/^[a-z]+:\/\//i.test(r.proxy) ? r.proxy : `http://${r.proxy}`)})`); tr.push('\t\t\tProxy: http.ProxyURL(proxyURL),'); }
  if (tr.length) cl.push('\t\tTransport: &http.Transport{', ...tr, '\t\t},');
  B.push('', cl.length ? `\tclient := &http.Client{\n${cl.join('\n')}\n\t}` : '\tclient := &http.Client{}', '\tresp, err := client.Do(req)', '\tif err != nil {', '\t\tpanic(err)', '\t}', '\tdefer resp.Body.Close()', '',
    '\tdata, err := io.ReadAll(resp.Body)', '\tif err != nil {', '\t\tpanic(err)', '\t}', '\tfmt.Println(resp.StatusCode)', '\tfmt.Println(string(data))');
  return `package main\n\nimport (\n${[...imp].sort().map((x) => `\t"${x}"`).join('\n')}\n)\n\nfunc main() {\n${B.join('\n')}\n}`;
}

function genJava(r) {
  const L = ['import java.net.URI;', 'import java.net.http.HttpClient;', 'import java.net.http.HttpRequest;', 'import java.net.http.HttpResponse;'];
  if (r.bodyType === 'file') L.push('import java.nio.file.Path;');
  if (r.timeout) L.push('import java.time.Duration;');
  if (r.auth) L.push('import java.nio.charset.StandardCharsets;', 'import java.util.Base64;');
  L.push('', 'public class Main {', '    public static void main(String[] args) throws Exception {');
  L.push(`        HttpClient client = HttpClient.newBuilder()${r.follow ? '\n                .followRedirects(HttpClient.Redirect.NORMAL)' : ''}${r.connectTimeout ? `\n                .connectTimeout(Duration.ofMillis(${Math.round(r.connectTimeout * 1000)}))` : ''}\n                .build();`, '');
  let pub = 'HttpRequest.BodyPublishers.noBody()';
  if (r.bodyType === 'json' || r.bodyType === 'raw') pub = `HttpRequest.BodyPublishers.ofString(${dqPlain(r.body)})`;
  else if (r.bodyType === 'file') pub = `HttpRequest.BodyPublishers.ofFile(Path.of(${dqPlain(r.bodyFile)}))`;
  else if (r.bodyType === 'multipart') {
    const bnd = '----OneForAllBoundary7MA4YWxk';
    const parts = r.form.map((f) => (f.file != null ? `                + "--${bnd}\\r\\nContent-Disposition: form-data; name=\\"${f.name}\\"${f.isFile ? `; filename=\\"${f.filename || f.file.split('/').pop()}\\"` : ''}\\r\\n${f.isFile ? `Content-Type: ${f.type || 'application/octet-stream'}\\r\\n` : ''}\\r\\n" + java.nio.file.Files.readString(java.nio.file.Path.of(${dqPlain(f.file)})) + "\\r\\n"` : `                + "--${bnd}\\r\\nContent-Disposition: form-data; name=\\"${f.name}\\"\\r\\n\\r\\n" + ${dqPlain(f.value)} + "\\r\\n"`));
    L.push(`        String boundary = "${bnd}";`, `        String body = ""\n${parts.join('\n')}\n                + "--${bnd}--\\r\\n";`, '');
    pub = 'HttpRequest.BodyPublishers.ofString(body)';
  }
  const b = [`        HttpRequest request = HttpRequest.newBuilder()`, `                .uri(URI.create(${dqPlain(r.url.replace(/[\[\]{}|\\^`]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`))}))`];
  for (const [k, v] of (r.bodyType === 'multipart' ? noCT(r) : r.headers)) if (!/^(host|content-length|connection|expect|upgrade)$/i.test(k)) b.push(`                .header(${dqPlain(k)}, ${dqPlain(v)})`);
  if (r.bodyType === 'multipart') b.push('                .header("Content-Type", "multipart/form-data; boundary=" + boundary)');
  if (r.auth) b.push(`                .header("Authorization", "Basic " + Base64.getEncoder().encodeToString(${dqPlain(`${r.auth.user}:${r.auth.pass}`)}.getBytes(StandardCharsets.UTF_8)))`);
  if (r.timeout) b.push(`                .timeout(Duration.ofMillis(${Math.round(r.timeout * 1000)}))`);
  b.push(r.method === 'GET' && r.bodyType === 'none' ? '                .GET()' : `                .method(${dqPlain(r.method)}, ${pub})`, '                .build();');
  L.push(b.join('\n'), '', '        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());', '        System.out.println(response.statusCode());', '        System.out.println(response.body());', '    }', '}');
  if (r.insecure) L.unshift('// curl -k: Java needs a custom SSLContext with a trust-all TrustManager to skip certificate checks.');
  return L.join('\n');
}

function genCsharp(r) {
  const L = ['using System.Net.Http;', 'using System.Text;'];
  if (r.auth) L.push('using System.Net.Http.Headers;');
  L.push('');
  const hOpts = [];
  if (!r.follow) hOpts.push('    AllowAutoRedirect = false,');
  if (r.insecure) hOpts.push('    ServerCertificateCustomValidationCallback = HttpClientHandler.DangerousAcceptAnyServerCertificateValidator,');
  if (r.compressed) hOpts.push('    AutomaticDecompression = System.Net.DecompressionMethods.All,');
  if (r.proxy) hOpts.push(`    Proxy = new System.Net.WebProxy(${dqPlain(r.proxy)}),`);
  L.push(hOpts.length ? `using var handler = new HttpClientHandler\n{\n${hOpts.join('\n')}\n};` : 'using var handler = new HttpClientHandler();', 'using var client = new HttpClient(handler);');
  if (r.timeout) L.push(`client.Timeout = TimeSpan.FromMilliseconds(${Math.round(r.timeout * 1000)});`);
  const m = { GET: 'HttpMethod.Get', POST: 'HttpMethod.Post', PUT: 'HttpMethod.Put', DELETE: 'HttpMethod.Delete', HEAD: 'HttpMethod.Head', PATCH: 'HttpMethod.Patch', OPTIONS: 'HttpMethod.Options' }[r.method] || `new HttpMethod(${dqPlain(r.method)})`;
  L.push('', `using var request = new HttpRequestMessage(${m}, ${dqPlain(r.url)});`);
  const contentH = /^(content-type|content-length|content-encoding|content-language|content-disposition|expires|last-modified)$/i;
  for (const [k, v] of r.headers) if (!contentH.test(k)) L.push(`request.Headers.TryAddWithoutValidation(${dqPlain(k)}, ${dqPlain(v)});`);
  if (r.auth) L.push(`request.Headers.Authorization = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes(${dqPlain(`${r.auth.user}:${r.auth.pass}`)})));`);
  const ct = hdr(r, 'content-type');
  if (r.bodyType === 'json' || r.bodyType === 'raw') {
    L.push(`request.Content = new StringContent(${dqPlain(r.body)});`);
    L.push(ct ? `request.Content.Headers.ContentType = System.Net.Http.Headers.MediaTypeHeaderValue.Parse(${dqPlain(ct)});` : 'request.Content.Headers.ContentType = null;');
  } else if (r.bodyType === 'file') { L.push(`request.Content = new ByteArrayContent(File.ReadAllBytes(${dqPlain(r.bodyFile)}));`); if (ct) L.push(`request.Content.Headers.ContentType = System.Net.Http.Headers.MediaTypeHeaderValue.Parse(${dqPlain(ct)});`); } else if (r.bodyType === 'multipart') {
    L.push('var form = new MultipartFormDataContent();');
    for (const f of r.form) L.push(f.file != null ? `form.Add(new ByteArrayContent(File.ReadAllBytes(${dqPlain(f.file)})), ${dqPlain(f.name)}, ${dqPlain(f.filename || f.file.split('/').pop())});` : `form.Add(new StringContent(${dqPlain(f.value)}), ${dqPlain(f.name)});`);
    L.push('request.Content = form;');
  }
  L.push('', 'using var response = await client.SendAsync(request);', 'Console.WriteLine((int)response.StatusCode);', 'Console.WriteLine(await response.Content.ReadAsStringAsync());');
  return L.join('\n');
}

function genRuby(r) {
  r = octet(r);
  const L = ["require 'net/http'", "require 'uri'"];
  if (r.insecure) L.push("require 'openssl'");
  L.push('', `uri = URI.parse(${rbStr(r.url)})`);
  const cls = { GET: 'Get', POST: 'Post', PUT: 'Put', DELETE: 'Delete', HEAD: 'Head', PATCH: 'Patch', OPTIONS: 'Options' }[r.method];
  if (cls) L.push(`request = Net::HTTP::${cls}.new(uri)`); else L.push(`request = Net::HTTPGenericRequest.new(${rbStr(r.method)}, ${r.bodyType !== 'none'}, true, uri)`);
  for (const [k, v] of (r.bodyType === 'multipart' ? noCT(r) : r.headers)) L.push(`request[${rbStr(k)}] = ${rbStr(v)}`);
  if (r.auth) L.push(`request.basic_auth(${rbStr(r.auth.user)}, ${rbStr(r.auth.pass)})`);
  if (r.bodyType === 'json' || r.bodyType === 'raw') L.push(`request.body = ${/[\n\r\t]/.test(r.body) ? dqPlain(r.body).replace(/#/g, '\\#') : rbStr(r.body)}`);
  else if (r.bodyType === 'file') L.push(`request.body = File.binread(${rbStr(r.bodyFile)})`);
  else if (r.bodyType === 'multipart') L.push(`request.set_form([\n${r.form.map((f) => (f.file != null && !f.isFile ? `  [${rbStr(f.name)}, File.read(${rbStr(f.file)})],` : f.file != null ? `  [${rbStr(f.name)}, File.open(${rbStr(f.file)})${f.filename || f.type ? `, { ${[f.filename ? `filename: ${rbStr(f.filename)}` : '', f.type ? `content_type: ${rbStr(f.type)}` : ''].filter(Boolean).join(', ')} }` : ''}],` : `  [${rbStr(f.name)}, ${rbStr(f.value)}],`)).join('\n')}\n], 'multipart/form-data')`);
  const o = ["use_ssl: uri.scheme == 'https'"];
  if (r.insecure) o.push('verify_mode: OpenSSL::SSL::VERIFY_NONE');
  if (r.timeout) o.push(`read_timeout: ${r.timeout}`);
  if (r.connectTimeout) o.push(`open_timeout: ${r.connectTimeout}`);
  L.push('', `response = Net::HTTP.start(uri.hostname, uri.port, ${o.join(', ')}) do |http|`, '  http.request(request)', 'end', '', 'puts response.code', 'puts response.body');
  if (r.follow) L.push('', '# Note: Net::HTTP does not follow redirects (curl -L); check for Net::HTTPRedirection and repeat with response["location"].');
  return L.join('\n');
}

function genRust(r) {
  const L = ['// Cargo.toml: reqwest = { version = "0.12", features = ["blocking"' + (r.bodyType === 'multipart' ? ', "multipart"' : '') + (r.compressed ? ', "gzip", "brotli"' : '') + '] }', '', 'fn main() -> Result<(), Box<dyn std::error::Error>> {'];
  const cb = [];
  if (!r.follow) cb.push('        .redirect(reqwest::redirect::Policy::none())');
  if (r.insecure) cb.push('        .danger_accept_invalid_certs(true)');
  if (r.timeout) cb.push(`        .timeout(std::time::Duration::from_millis(${Math.round(r.timeout * 1000)}))`);
  if (r.proxy) cb.push(`        .proxy(reqwest::Proxy::all(${rustStr(r.proxy)})?)`);
  L.push(cb.length ? `    let client = reqwest::blocking::Client::builder()\n${cb.join('\n')}\n        .build()?;` : '    let client = reqwest::blocking::Client::new();');
  if (r.bodyType === 'multipart') {
    L.push('    let form = reqwest::blocking::multipart::Form::new()');
    r.form.forEach((f, idx) => L.push(`        ${f.file != null ? `.file(${rustStr(f.name)}, ${rustStr(f.file)})?` : `.text(${rustStr(f.name)}, ${rustStr(f.value)})`}${idx === r.form.length - 1 ? ';' : ''}`));
  }
  const known = { GET: 'GET', POST: 'POST', PUT: 'PUT', DELETE: 'DELETE', HEAD: 'HEAD', PATCH: 'PATCH', OPTIONS: 'OPTIONS' }[r.method];
  L.push('', '    let response = client', `        .request(${known ? `reqwest::Method::${known}` : `reqwest::Method::from_bytes(b${rustStr(r.method)})?`}, ${rustStr(r.url)})`);
  for (const [k, v] of (r.bodyType === 'multipart' ? noCT(r) : r.headers)) L.push(`        .header(${rustStr(k)}, ${rustStr(v)})`);
  if (r.auth) L.push(`        .basic_auth(${rustStr(r.auth.user)}, Some(${rustStr(r.auth.pass)}))`);
  if (r.bodyType === 'json' || r.bodyType === 'raw') L.push(`        .body(${rustStr(r.body)})`);
  else if (r.bodyType === 'file') L.push(`        .body(std::fs::read(${rustStr(r.bodyFile)})?)`);
  else if (r.bodyType === 'multipart') L.push('        .multipart(form)');
  L.push('        .send()?;', '', '    println!("{}", response.status());', '    println!("{}", response.text()?);', '    Ok(())', '}');
  return L.join('\n');
}

function genHttpie(r) {
  r = octet(r);
  const a = ['http'];
  if (r.bodyType !== 'file') a.push('--ignore-stdin');
  if (r.bodyType === 'multipart') a.push('--multipart');
  if (r.follow) a.push('--follow');
  if (r.insecure) a.push('--verify=no');
  if (r.auth) a.push('--auth', shStr(`${r.auth.user}:${r.auth.pass}`));
  if (r.digest) a.push('--auth-type=digest');
  if (r.timeout) a.push(`--timeout=${r.timeout}`);
  if (r.proxy) a.push(`--proxy=http:${r.proxy}`, `--proxy=https:${r.proxy}`);
  if (r.output) a.push('--output', shStr(r.output));
  if (r.bodyType === 'json' || r.bodyType === 'raw') a.push('--raw', shStr(r.body));
  a.push(r.method, shStr(r.url));
  // HTTPie adds a JSON content type to --raw bodies; always state the real one.
  for (const [k, v] of (r.bodyType === 'multipart' ? noCT(r) : r.headers)) a.push(shStr(`${k}:${v}`));
  if (r.bodyType === 'multipart') for (const f of r.form) a.push(f.file != null && f.isFile ? shStr(`${f.name}@${f.file}`) : f.file != null ? shStr(`${f.name}=@${f.file}`) : shStr(`${f.name}=${f.value}`));
  let s = a.join(' ');
  if (r.bodyType === 'file') s += ` < ${shStr(r.bodyFile)}`;
  return wrapShell(s);
}

function wrapShell(s) {
  if (s.length < 90) return s;
  // break before options/items, respecting quotes
  const parts = []; let cur = ''; let q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && !q) { cur += c + (s[i + 1] ?? ''); i++; continue; }
    if (c === "'") q = !q;
    if (c === ' ' && !q) { parts.push(cur); cur = ''; } else cur += c;
  }
  parts.push(cur);
  const lines = []; let line = parts[0];
  for (let i = 1; i < parts.length; i++) {
    const p = parts[i];
    const prev = parts[i - 1];
    const attach = !p.startsWith('-') && prev.startsWith('-') && !prev.includes('=') && !/^--(follow|multipart|ignore-stdin|compression|no-check-certificate|quiet)$/.test(prev) && !/^-[qO]$/.test(prev);
    if (attach) line += ` ${p}`; else { lines.push(line); line = p; }
  }
  lines.push(line);
  return lines.join(' \\\n  ');
}

function genWget(r) {
  const a = ['wget', '--quiet'];
  a.push(r.output ? `--output-document=${shStr(r.output)}` : '--output-document=-');
  if (r.method === 'HEAD') a.push('--spider', '--server-response');
  else if (r.method !== 'GET' || r.bodyType !== 'none') a.push(`--method=${r.method}`);
  for (const [k, v] of r.headers) a.push(`--header=${shStr(`${k}: ${v}`)}`);
  if (r.auth) a.push(`--user=${shStr(r.auth.user)}`, `--password=${shStr(r.auth.pass)}`, '--auth-no-challenge');
  if (r.bodyType === 'json' || r.bodyType === 'raw') a.push(`--body-data=${shStr(r.body)}`);
  else if (r.bodyType === 'file') a.push(`--body-file=${shStr(r.bodyFile)}`);
  if (r.insecure) a.push('--no-check-certificate');
  if (!r.follow) a.push('--max-redirect=0');
  if (r.timeout) a.push(`--timeout=${r.timeout}`);
  if (r.compressed) a.push('--compression=auto');
  a.push(shStr(r.url));
  let s = wrapShell(a.join(' '));
  if (r.bodyType === 'multipart') s = `# wget cannot build multipart/form-data bodies (curl -F). Use curl or HTTPie for file uploads.\n${s}`;
  if (r.proxy) s = `# Proxy: set http_proxy / https_proxy=${r.proxy} in the environment.\n${s}`;
  return s;
}

export const TARGETS = [
  ['fetch', 'JavaScript (fetch)', 'js', (r) => genFetch(r, false)],
  ['node-fetch', 'Node.js (fetch)', 'mjs', (r) => genFetch(r, true)],
  ['axios', 'Node.js (axios)', 'mjs', genAxios],
  ['node', 'Node.js (http)', 'mjs', genNode],
  ['python', 'Python (requests)', 'py', genPython],
  ['php', 'PHP (cURL)', 'php', genPhp],
  ['go', 'Go', 'go', genGo],
  ['java', 'Java (HttpClient)', 'java', genJava],
  ['csharp', 'C# (HttpClient)', 'cs', genCsharp],
  ['ruby', 'Ruby (Net::HTTP)', 'rb', genRuby],
  ['rust', 'Rust (reqwest)', 'rs', genRust],
  ['httpie', 'HTTPie', 'sh', genHttpie],
  ['wget', 'Wget', 'sh', genWget],
];

export function convert(command, target) {
  const r = parseCurl(command);
  const t = TARGETS.find((x) => x[0] === target);
  if (!t) throw new Error(`Unknown target ${target}`);
  return { code: t[3](r), request: r, ext: t[2] };
}
void todo; void dq;
