// Prefill helpers: map package.json, pyproject.toml, Cargo.toml and GitHub API data onto README fields. No DOM access.
import { LICENSES, codeSpan } from './_readme-md.js';

const str = (v) => (typeof v === 'string' ? v.trim() : '');

/** "owner/repo", "github:owner/repo", "https://github.com/owner/repo(.git)", "git@github.com:owner/repo.git" → { owner, repo } */
export function parseRepo(input) {
  let s = str(typeof input === 'object' && input ? input.url : input);
  if (!s) return null;
  s = s.replace(/^git\+/, '').replace(/\.git$/, '').replace(/\/+$/, '');
  let m = /^(?:github:)?([\w.-]+)\/([\w.-]+)$/.exec(s);
  if (m) return { owner: m[1], repo: m[2] };
  m = /github\.com[/:]([\w.-]+)\/([\w.-]+)(?:[/#?].*)?$/i.exec(s);
  if (m) return { owner: m[1], repo: m[2] };
  return null;
}

/** Map an SPDX expression to one of our licence choices. */
export function mapLicense(spdx) {
  const s = str(spdx);
  if (!s) return null;
  const norm = s.replace(/-(only|or-later)$/i, '').replace(/\+$/, '');
  const hit = Object.keys(LICENSES).find((k) => k !== 'other' && k.toLowerCase() === norm.toLowerCase());
  if (hit) return { license: hit };
  if (/^unlicen[sc]ed$/i.test(s) || /^see license/i.test(s) || s === 'NOASSERTION') return { license: 'other', licenseName: s === 'NOASSERTION' ? '' : s };
  return { license: 'other', licenseName: s };
}

const NPM_TECH = {
  react: 'React', vue: 'Vue.js', svelte: 'Svelte', next: 'Next.js', nuxt: 'Nuxt', '@angular/core': 'Angular', 'solid-js': 'Solid', preact: 'Preact', lit: 'Lit', astro: 'Astro',
  express: 'Express', fastify: 'Fastify', koa: 'Koa', '@nestjs/core': 'NestJS', hono: 'Hono', vite: 'Vite', webpack: 'webpack', typescript: 'TypeScript',
  tailwindcss: 'Tailwind CSS', bootstrap: 'Bootstrap', sass: 'Sass', electron: 'Electron', prisma: 'Prisma', '@prisma/client': 'Prisma', mongoose: 'MongoDB',
  pg: 'PostgreSQL', mysql2: 'MySQL', redis: 'Redis', ioredis: 'Redis', graphql: 'GraphQL', jest: 'Jest', vitest: 'Vitest', '@playwright/test': 'Playwright',
  three: 'Three.js', d3: 'D3.js', 'socket.io': 'Socket.IO', jquery: 'jQuery', eslint: 'ESLint', 'react-native': 'React Native', expo: 'Expo', '@sveltejs/kit': 'SvelteKit',
};
const PY_TECH = {
  django: 'Django', flask: 'Flask', fastapi: 'FastAPI', numpy: 'NumPy', pandas: 'pandas', torch: 'PyTorch', tensorflow: 'TensorFlow', 'scikit-learn': 'scikit-learn',
  requests: 'Requests', httpx: 'HTTPX', sqlalchemy: 'SQLAlchemy', pydantic: 'Pydantic', pytest: 'pytest', click: 'Click', typer: 'Typer', celery: 'Celery', matplotlib: 'Matplotlib', streamlit: 'Streamlit',
};
const RS_TECH = { tokio: 'Tokio', serde: 'Serde', 'actix-web': 'Actix Web', axum: 'Axum', clap: 'clap', reqwest: 'reqwest', bevy: 'Bevy', sqlx: 'SQLx', diesel: 'Diesel', rocket: 'Rocket', 'wasm-bindgen': 'wasm-bindgen' };
const uniq = (a) => [...new Set(a.filter(Boolean))];

const SCRIPT_DESC = {
  dev: 'Start the development server', start: 'Start the app', build: 'Build for production', preview: 'Preview the production build', test: 'Run the tests',
  lint: 'Check the code with the linter', format: 'Format the code', typecheck: 'Check types', serve: 'Serve the app', watch: 'Rebuild on changes',
};

/**
 * Each mapper returns { d: partial data, on: [sections to enable], suggest: [tech names], note }.
 * Only fields with a value are included, so applying a patch never blanks out what the user typed.
 */
export function fromPackageJson(pkg) {
  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) throw new Error('This package.json is not a JSON object.');
  const d = {};
  const on = [];
  const name = str(pkg.name);
  if (name) { d.title = name.replace(/^@[^/]+\//, ''); d.pkg = name; }
  if (str(pkg.description)) d.description = str(pkg.description);
  const lic = typeof pkg.license === 'object' ? pkg.license?.type : pkg.license;
  Object.assign(d, mapLicense(lic) || {});
  const repo = parseRepo(pkg.repository);
  if (repo) Object.assign(d, repo);
  if (str(pkg.homepage) && !/github\.com\/[^/]+\/[^/]+(#readme)?$/i.test(pkg.homepage)) { d.demoUrl = str(pkg.homepage); on.push('demo'); }
  if (!repo && str(pkg.homepage)) { const r = parseRepo(pkg.homepage); if (r) Object.assign(d, r); }
  const pm = /^(npm|yarn|pnpm|bun)@/.exec(str(pkg.packageManager));
  d.installPreset = pm ? pm[1] : 'npm';
  d.installKind = pkg.private ? 'source' : 'package';
  if (!pkg.private && name) d.badges = { npmVersion: true };
  const run = d.installPreset === 'npm' ? 'npm run' : d.installPreset === 'bun' ? 'bun run' : d.installPreset;
  if (pkg.scripts && typeof pkg.scripts === 'object') {
    const sc = pkg.scripts;
    const hook = (k) => { const m = /^(pre|post)(.+)$/.exec(k); return !!(m && typeof sc[m[2]] === 'string') || ['prepare', 'prepublishOnly', 'install', 'postinstall', 'preinstall'].includes(k); };
    d.scripts = Object.entries(sc).filter(([k, v]) => typeof v === 'string' && !hook(k))
      .map(([k, v]) => ({ cmd: `${run} ${k}`, desc: SCRIPT_DESC[k] ? `${SCRIPT_DESC[k]} (${codeSpan(v)})` : `Runs ${codeSpan(v)}` }));
    if (d.scripts.length) { on.push('api'); d.head = { api: 'Scripts' }; } else delete d.scripts;
    if (pkg.scripts.dev || pkg.scripts.start) d.usage = `${run} ${pkg.scripts.dev ? 'dev' : 'start'}`;
  }
  if (pkg.engines && typeof pkg.engines === 'object') {
    const label = { node: 'Node.js', npm: 'npm', yarn: 'Yarn', pnpm: 'pnpm', bun: 'Bun' };
    const pre = Object.entries(pkg.engines).filter(([, v]) => typeof v === 'string').map(([k, v]) => `${label[k] || k} ${v.trim()}`);
    if (pre.length) d.prereq = pre.join('\n');
  }
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}), ...(pkg.peerDependencies || {}) };
  const suggest = uniq([...Object.keys(deps).map((k) => NPM_TECH[k]), deps.typescript ? null : 'JavaScript', 'Node.js']);
  if (suggest.length) on.push('tech');
  return { d, on, suggest };
}

const pep508Name = (s) => (/^\s*([A-Za-z0-9][A-Za-z0-9._-]*)/.exec(String(s)) || [])[1]?.toLowerCase().replace(/_/g, '-');

export function fromPyproject(t) {
  const p = t.project || {};
  const po = t.tool?.poetry || {};
  const d = {};
  const on = [];
  const name = str(p.name) || str(po.name);
  if (name) { d.title = name; d.pkg = name; }
  const desc = str(p.description) || str(po.description);
  if (desc) d.description = desc;
  const lic = typeof p.license === 'string' ? p.license : p.license?.text || str(po.license);
  Object.assign(d, mapLicense(lic) || {});
  if (!lic) for (const c of p.classifiers || []) { const m = /License :: OSI Approved :: (.+)$/.exec(c); if (m) { const l = { 'MIT License': 'MIT', 'Apache Software License': 'Apache-2.0', 'BSD License': 'BSD-3-Clause', 'ISC License (ISCL)': 'ISC' }[m[1]]; if (l) d.license = l; } }
  const urls = { ...(po.urls || {}), ...(p.urls || {}) };
  const repoUrl = str(po.repository) || Object.entries(urls).find(([k]) => /^(repository|source|source code|code|github)$/i.test(k))?.[1];
  const repo = parseRepo(repoUrl) || parseRepo(str(po.homepage) || urls.Homepage || urls.homepage);
  if (repo) Object.assign(d, repo);
  const home = str(po.homepage) || str(urls.Homepage || urls.homepage || urls.Documentation);
  if (home && !parseRepo(home)) { d.demoUrl = home; on.push('demo'); }
  const isPoetry = !!t.tool?.poetry;
  d.installPreset = isPoetry ? 'poetry' : 'pip';
  d.installKind = 'package';
  d.badges = { pypi: true };
  const py = str(p['requires-python']) || str(po.dependencies?.python);
  d.prereq = py ? `Python ${py}` : 'Python 3';
  if (isPoetry) d.prereq += '\nPoetry';
  d.usageLang = 'python';
  const scripts = { ...(po.scripts || {}), ...(p.scripts || {}) };
  const rows = Object.entries(scripts).filter(([, v]) => typeof v === 'string').map(([k, v]) => ({ cmd: k, desc: `Runs ${codeSpan(v)}` }));
  if (rows.length) { d.scripts = rows; d.head = { api: 'Commands' }; on.push('api'); d.usage = `${rows[0].cmd} --help`; d.usageLang = 'bash'; }
  const authors = [...(p.authors || []), ...(po.authors || [])].map((a) => {
    if (typeof a === 'string') { const m = /^([^<]+?)\s*(?:<([^>]+)>)?$/.exec(a); return m ? { name: m[1].trim(), url: m[2] ? `mailto:${m[2]}` : '', role: '' } : null; }
    return a && a.name ? { name: str(a.name), url: a.email ? `mailto:${str(a.email)}` : '', role: '' } : null;
  }).filter(Boolean);
  if (authors.length) { d.authors = authors; on.push('authors'); }
  const depNames = [...(p.dependencies || []).map(pep508Name), ...Object.keys(po.dependencies || {}).filter((k) => k !== 'python').map((k) => k.toLowerCase())];
  for (const g of Object.values(p['optional-dependencies'] || {})) depNames.push(...g.map(pep508Name));
  const suggest = uniq(['Python', ...depNames.map((n) => PY_TECH[n])]);
  on.push('tech');
  return { d, on, suggest };
}

export function fromCargo(t) {
  const p = t.package || t.workspace?.package || {};
  const d = {};
  const on = [];
  const name = str(p.name);
  if (name) { d.title = name; d.pkg = name; }
  if (str(p.description)) d.description = str(p.description);
  const lic = str(p.license);
  if (lic) Object.assign(d, /\s(OR|AND)\s|\//.test(lic) ? { license: 'other', licenseName: lic } : mapLicense(lic));
  const repo = parseRepo(str(p.repository)) || parseRepo(str(p.homepage));
  if (repo) Object.assign(d, repo);
  if (str(p.homepage) && !parseRepo(p.homepage)) { d.demoUrl = str(p.homepage); on.push('demo'); }
  d.installPreset = 'cargo';
  d.installKind = t.bin || !t.lib ? 'source' : 'package';
  d.prereq = str(p['rust-version']) ? `Rust ${str(p['rust-version'])} or later` : 'Rust (stable) and Cargo';
  d.usageLang = 'rust';
  const authors = (Array.isArray(p.authors) ? p.authors : []).map((a) => { const m = /^([^<]+?)\s*(?:<([^>]+)>)?$/.exec(String(a)); return m ? { name: m[1].trim(), url: m[2] ? `mailto:${m[2]}` : '', role: '' } : null; }).filter(Boolean);
  if (authors.length) { d.authors = authors; on.push('authors'); }
  const deps = Object.keys({ ...(t.dependencies || {}), ...(t['dev-dependencies'] || {}) });
  const suggest = uniq(['Rust', ...deps.map((k) => RS_TECH[k])]);
  on.push('tech');
  return { d, on, suggest };
}

const LANG_PRESET = { JavaScript: 'npm', TypeScript: 'npm', Python: 'pip', Rust: 'cargo', Go: 'go', Dockerfile: 'docker' };
const LANG_CODE = { JavaScript: 'javascript', TypeScript: 'typescript', Python: 'python', Rust: 'rust', Go: 'go', Ruby: 'ruby', Java: 'java', 'C#': 'csharp', 'C++': 'cpp', C: 'c', PHP: 'php', Shell: 'bash', Kotlin: 'kotlin', Swift: 'swift' };

/** Map a GitHub REST "get a repository" response. */
export function fromGithub(r) {
  const d = {};
  const on = [];
  if (str(r.name)) { d.title = r.name; d.repo = r.name; }
  if (str(r.owner?.login)) d.owner = r.owner.login;
  if (str(r.description)) d.description = str(r.description);
  if (r.license && r.license.spdx_id && r.license.spdx_id !== 'NOASSERTION') Object.assign(d, mapLicense(r.license.spdx_id));
  else if (r.license && str(r.license.name)) Object.assign(d, { license: 'other', licenseName: str(r.license.name) });
  if (str(r.homepage)) { d.demoUrl = str(r.homepage); on.push('demo'); }
  if (str(r.default_branch)) d.branch = r.default_branch;
  const lang = str(r.language);
  if (LANG_PRESET[lang]) d.installPreset = LANG_PRESET[lang];
  if (LANG_CODE[lang]) d.usageLang = LANG_CODE[lang];
  d.installKind = 'source';
  d.badges = { stars: true, lastCommit: true };
  const topics = Array.isArray(r.topics) ? r.topics.filter((x) => typeof x === 'string') : [];
  const suggest = uniq([lang]);
  return { d, on, suggest, topics };
}

/** Fetch repository info from GitHub's public API with friendly errors. */
export async function fetchGithub(input, { signal } = {}) {
  const r = parseRepo(input);
  if (!r) throw new Error('Enter a GitHub repository as owner/repo or https://github.com/owner/repo.');
  let res;
  try {
    res = await fetch(`https://api.github.com/repos/${encodeURIComponent(r.owner)}/${encodeURIComponent(r.repo)}`, { headers: { Accept: 'application/vnd.github+json' }, signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch (e) {
    if (e && e.name === 'AbortError') throw e;
    throw new Error('Could not reach GitHub. Check your internet connection and try again.');
  }
  if (res.status === 404) throw new Error(`Repository ${r.owner}/${r.repo} was not found. Check the name; private repositories cannot be read without signing in.`);
  if (res.status === 403 || res.status === 429) {
    const left = res.headers.get('x-ratelimit-remaining');
    const reset = Number(res.headers.get('x-ratelimit-reset'));
    if (res.status === 429 || left === '0') {
      const when = Number.isFinite(reset) && reset > 0 ? ` Try again after ${new Date(reset * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` : ' Try again later.';
      throw new Error(`GitHub's limit for requests without signing in (60 per hour) has been reached.${when}`);
    }
    throw new Error('GitHub refused the request (403). Try again later.');
  }
  if (!res.ok) throw new Error(`GitHub answered with an error (${res.status}). Try again later.`);
  let json;
  try { json = await res.json(); } catch { throw new Error('GitHub sent a response that could not be read.'); }
  return fromGithub(json);
}
