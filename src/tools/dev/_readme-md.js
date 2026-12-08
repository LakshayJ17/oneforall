// README builder: turns the generator state into clean GitHub-flavoured Markdown. No DOM access.
import { Lexer } from 'marked';

/* ------------------------------------------------------------------ */
/* Sections                                                            */
/* ------------------------------------------------------------------ */

// id → [label in the editor, default heading (null = no heading), emoji used when "emoji in headings" is on]
export const SECTIONS = {
  title: ['Title', null, ''],
  badges: ['Badges', null, ''],
  description: ['Description', null, ''],
  demo: ['Demo and screenshots', 'Demo', '📸'],
  features: ['Features', 'Features', '✨'],
  tech: ['Tech stack', 'Built with', '🧰'],
  start: ['Getting started', 'Getting started', '🚀'],
  config: ['Configuration', 'Configuration', '🔧'],
  api: ['API / scripts', 'Scripts', '📜'],
  structure: ['Project structure', 'Project structure', '📁'],
  roadmap: ['Roadmap', 'Roadmap', '🧭'],
  faq: ['FAQ', 'FAQ', '❓'],
  contributing: ['Contributing', 'Contributing', '🤝'],
  license: ['Licence', 'License', '📄'],
  authors: ['Authors and acknowledgements', 'Authors', '👥'],
  contact: ['Contact', 'Contact', '📬'],
};
export const SECTION_IDS = Object.keys(SECTIONS);

export const TEMPLATES = {
  minimal: { label: 'Minimal', on: ['title', 'description', 'start', 'license'], toc: false, installKind: 'source' },
  standard: { label: 'Standard open-source', on: ['title', 'badges', 'description', 'features', 'start', 'roadmap', 'contributing', 'license', 'contact'], toc: true, installKind: 'source' },
  library: { label: 'Library / package', on: ['title', 'badges', 'description', 'features', 'start', 'api', 'faq', 'contributing', 'license'], toc: true, installKind: 'package' },
  webapp: { label: 'Web app', on: ['title', 'badges', 'description', 'demo', 'features', 'tech', 'start', 'config', 'structure', 'roadmap', 'contributing', 'license', 'authors'], toc: true, installKind: 'source' },
};

export const LICENSES = {
  MIT: 'MIT License',
  'Apache-2.0': 'Apache License 2.0',
  'GPL-3.0': 'GNU General Public License v3.0',
  'BSD-3-Clause': 'BSD 3-Clause License',
  ISC: 'ISC License',
  'MPL-2.0': 'Mozilla Public License 2.0',
  Unlicense: 'The Unlicense',
  other: 'Other',
};

export const PRESETS = [['npm', 'npm'], ['yarn', 'Yarn'], ['pnpm', 'pnpm'], ['bun', 'Bun'], ['pip', 'pip'], ['poetry', 'Poetry'], ['cargo', 'Cargo'], ['go', 'Go'], ['docker', 'Docker'], ['custom', 'Custom']];

export function defaultState() {
  return {
    v: 1,
    mode: 'builder',
    raw: '',
    template: 'standard',
    order: [...SECTION_IDS],
    on: Object.fromEntries(SECTION_IDS.map((id) => [id, TEMPLATES.standard.on.includes(id)])),
    opts: { toc: true, tocDepth: 2, emoji: false },
    d: {
      title: '', tagline: '', logo: '', logoWidth: '',
      owner: '', repo: '', branch: 'main', pkg: '', workflow: 'ci.yml', badgeStyle: 'flat',
      badges: { license: true, npmVersion: false, npmDownloads: false, stars: false, lastCommit: false, build: false, pypi: false },
      custom: [],
      description: '',
      demoUrl: '', shots: [],
      features: '',
      tech: '', techBadges: false, techSuggest: [],
      prereq: '', installPreset: 'npm', installKind: 'source', installCustom: '', usage: '', usageLang: 'bash',
      env: [], scripts: [], structure: '', roadmap: [], faq: [],
      contribFile: false, contribNotes: '',
      license: 'MIT', licenseName: '', licenseUrl: '', licenseHolder: '', licenseYear: '',
      authors: [], thanks: '',
      contact: { name: '', email: '', url: '', social: '' },
      head: {},
    },
  };
}

/* ------------------------------------------------------------------ */
/* Escaping helpers                                                    */
/* ------------------------------------------------------------------ */

const oneLine = (s) => String(s ?? '').replace(/\s*\r?\n\s*/g, ' ').trim();
const lines = (s) => String(s ?? '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
const block = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/^\n+|\n+$/g, '');

/** Inline code span that survives backticks in the content. */
export function codeSpan(s) {
  s = oneLine(s);
  const runs = s.match(/`+/g) || [];
  const n = runs.reduce((m, r) => Math.max(m, r.length), 0) + 1;
  const tick = '`'.repeat(n);
  const pad = /^`|`$/.test(s) || n > 1 ? ' ' : '';
  return `${tick}${pad}${s}${pad}${tick}`;
}

/** Fenced code block; the fence is longer than any backtick run inside. */
export function fence(code, lang = '') {
  const body = block(code);
  const runs = body.match(/^`{3,}/gm) || [];
  const n = Math.max(3, ...runs.map((r) => r.length + 1));
  const f = '`'.repeat(n);
  return `${f}${String(lang || 'text').trim().replace(/\s+/g, '')}\n${body}\n${f}`;
}

/** Escape a table cell: pipes become \|, line breaks become <br>. */
export function cell(s) {
  return String(s ?? '').replace(/\r\n?/g, '\n').trim().replace(/\n/g, '<br>').replace(/\\*\|/g, '\\|');
}

export function table(head, rows) {
  const r = (cells) => `| ${cells.join(' | ')} |`;
  return [r(head), r(head.map(() => '---')), ...rows.map((x) => r(x.map((c) => c === '' ? ' ' : c)))].join('\n').replace(/ {2,}\|/g, ' |');
}

/** Text for link labels / image alt text. */
const label = (s) => oneLine(s).replace(/([\\[\]])/g, '\\$1');
/** URL safe to put inside Markdown (...). */
export const mdUrl = (u) => oneLine(u).replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/</g, '%3C').replace(/>/g, '%3E');
const htmlAttr = (s) => oneLine(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Heading text on one line; a trailing " #" would be read as a closing sequence, so escape it. */
function headText(s) {
  return oneLine(s).replace(/(\s)(#+)$/, (m, sp, hs) => sp + hs.replace(/#/g, '\\#'));
}

/** A list item from a line of user text, without the user's own bullet. */
function item(s) {
  return s.replace(/^[-*+]\s+/, '').replace(/^(\d+)([.)])(\s)/, '$1\\$2$3').replace(/^([#>])/, '\\$1');
}

/* ------------------------------------------------------------------ */
/* shields.io                                                          */
/* ------------------------------------------------------------------ */

/** Escape one part of a static shields.io badge path: '-' → '--', '_' → '__', ' ' → '_', then URL-encode. */
export function shieldsPart(s) {
  return encodeURIComponent(oneLine(s).replace(/-/g, '--').replace(/_/g, '__').replace(/ /g, '_')).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}
const seg = (s) => encodeURIComponent(oneLine(s)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
/** npm package path keeps the scope slash: @scope/name → @scope/name (each part encoded). */
const npmPath = (p) => oneLine(p).split('/').map((x) => (x.startsWith('@') ? '@' + seg(x.slice(1)) : seg(x))).join('/');

export function colour(c, fallback = 'blue') {
  const v = oneLine(c).replace(/^#/, '');
  if (/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v) || /^[a-z]+$/i.test(v)) return v.toLowerCase();
  return fallback;
}

function withQuery(url, params) {
  const q = Object.entries(params).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  return q ? `${url}${url.includes('?') ? '&' : '?'}${q}` : url;
}

export function staticBadge(labelText, message, color, style) {
  const parts = [labelText, message].map(oneLine).filter(Boolean).map(shieldsPart);
  if (!parts.length) return '';
  return withQuery(`https://img.shields.io/badge/${parts.join('-')}-${colour(color)}`, { style: style && style !== 'flat' ? style : '' });
}

const badgeMd = (alt, img, link) => (link ? `[![${label(alt)}](${img})](${mdUrl(link)})` : `![${label(alt)}](${img})`);

export function licenseId(d) {
  return d.license === 'other' ? oneLine(d.licenseName) : d.license;
}
function licenseBadge(d) {
  const id = licenseId(d);
  if (!id) return '';
  return badgeMd(`License: ${id}`, staticBadge('license', id, 'blue', d.badgeStyle), 'LICENSE');
}

/** All badges of the Badges section, in a fixed order. */
export function badgeList(d) {
  const st = d.badgeStyle && d.badgeStyle !== 'flat' ? d.badgeStyle : '';
  const b = d.badges || {};
  const out = [];
  const gh = d.owner && d.repo ? `${seg(d.owner)}/${seg(d.repo)}` : '';
  const ghUrl = gh ? `https://github.com/${gh}` : '';
  if (b.license) { const l = licenseBadge(d); if (l) out.push(l); }
  if (b.npmVersion && d.pkg) out.push(badgeMd('npm version', withQuery(`https://img.shields.io/npm/v/${npmPath(d.pkg)}`, { style: st }), `https://www.npmjs.com/package/${npmPath(d.pkg)}`));
  if (b.npmDownloads && d.pkg) out.push(badgeMd('npm downloads', withQuery(`https://img.shields.io/npm/dm/${npmPath(d.pkg)}`, { style: st }), `https://www.npmjs.com/package/${npmPath(d.pkg)}`));
  if (b.pypi && d.pkg) out.push(badgeMd('PyPI version', withQuery(`https://img.shields.io/pypi/v/${seg(d.pkg)}`, { style: st }), `https://pypi.org/project/${seg(d.pkg)}/`));
  if (b.build && gh) {
    const wf = oneLine(d.workflow) || 'ci.yml';
    out.push(badgeMd('Build status', withQuery(`https://img.shields.io/github/actions/workflow/status/${gh}/${seg(wf)}`, { branch: oneLine(d.branch), style: st }), `${ghUrl}/actions/workflows/${seg(wf)}`));
  }
  if (b.stars && gh) out.push(badgeMd('GitHub stars', withQuery(`https://img.shields.io/github/stars/${gh}`, { style: st }), `${ghUrl}/stargazers`));
  if (b.lastCommit && gh) out.push(badgeMd('Last commit', withQuery(`https://img.shields.io/github/last-commit/${gh}`, { style: st }), `${ghUrl}/commits`));
  for (const c of d.custom || []) {
    const img = staticBadge(c.label, c.message, c.color, d.badgeStyle);
    if (img) out.push(badgeMd([c.label, c.message].map(oneLine).filter(Boolean).join(': '), img, c.link));
  }
  return out;
}

/** simple-icons style logo slug: "Node.js" → "nodedotjs". */
const logoSlug = (s) => oneLine(s).toLowerCase().replace(/\+/g, 'plus').replace(/#/g, 'sharp').replace(/\./g, 'dot').replace(/[^a-z0-9]/g, '');

/* ------------------------------------------------------------------ */
/* GitHub heading anchors                                              */
/* ------------------------------------------------------------------ */

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
  return ENT[e.toLowerCase()] ?? m;
});

/** Visible text of inline Markdown tokens (what GitHub slugs). */
function tokText(tokens) {
  let s = '';
  for (const t of tokens || []) {
    if (t.type === 'image' || t.type === 'html' || t.type === 'br') continue;
    if (t.type === 'codespan') s += decode(t.text);
    else if (t.tokens && t.tokens.length) s += tokText(t.tokens);
    else s += decode(t.text ?? '');
  }
  return s;
}
export const headingText = (md) => tokText(Lexer.lexInline(md)).trim();

/** GitHub's slug: lowercase, drop everything but letters, marks, numbers, '_', '-' and spaces, spaces → '-'. */
export function slugify(text) {
  return String(text).toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replace(/ /g, '-');
}
/** Slugger with GitHub's de-duplication (-1, -2, ...). */
export function slugger() {
  const seen = new Map();
  return (text) => {
    const base = slugify(text);
    let s = base;
    if (seen.has(base)) {
      let n = seen.get(base);
      do { n++; s = `${base}-${n}`; } while (seen.has(s));
      seen.set(base, n);
    }
    seen.set(s, 0);
    return s;
  };
}

/** All headings of a Markdown document with their GitHub anchors. */
export function headingsOf(md) {
  const slug = slugger();
  const out = [];
  const walk = (tokens) => {
    for (const t of tokens) {
      if (t.type === 'heading') { const text = tokText(t.tokens).trim(); out.push({ depth: t.depth, text, slug: slug(text) }); }
      else if (t.type === 'blockquote' && t.tokens) walk(t.tokens);
      else if (t.type === 'list') for (const it of t.items) walk(it.tokens || []);
    }
  };
  walk(new Lexer({ gfm: true }).lex(md));
  return out;
}

/* ------------------------------------------------------------------ */
/* Install commands                                                    */
/* ------------------------------------------------------------------ */

export function installCommands(d) {
  const owner = oneLine(d.owner) || 'your-username';
  const repo = oneLine(d.repo) || 'your-repo';
  const pkg = oneLine(d.pkg) || oneLine(d.repo) || 'your-package';
  const p = d.installPreset;
  if (p === 'custom') return block(d.installCustom);
  if (d.installKind === 'package') {
    return {
      npm: `npm install ${pkg}`, yarn: `yarn add ${pkg}`, pnpm: `pnpm add ${pkg}`, bun: `bun add ${pkg}`,
      pip: `pip install ${pkg}`, poetry: `poetry add ${pkg}`, cargo: `cargo add ${pkg}`,
      go: `go get github.com/${owner}/${repo}`, docker: `docker pull ${oneLine(d.pkg) || `${owner}/${repo}`}`,
    }[p] || '';
  }
  const clone = `git clone https://github.com/${owner}/${repo}.git\ncd ${repo}`;
  const img = repo.toLowerCase().replace(/[^a-z0-9._-]/g, '-');
  const rest = {
    npm: 'npm install', yarn: 'yarn install', pnpm: 'pnpm install', bun: 'bun install',
    pip: 'python -m venv .venv\nsource .venv/bin/activate\npip install -e .', poetry: 'poetry install',
    cargo: 'cargo build --release', go: 'go build ./...', docker: `docker build -t ${img} .\ndocker run --rm -it ${img}`,
  }[p];
  return rest ? `${clone}\n${rest}` : clone;
}

/* ------------------------------------------------------------------ */
/* Builder                                                             */
/* ------------------------------------------------------------------ */

const TOC_MARK = '@@RM-TOC@@';

/** Build README.md from the state. Returns clean Markdown ending in one newline. */
export function buildMarkdown(state) {
  if (state.mode === 'raw') return state.raw;
  const { d, opts } = state;
  const emoji = !!opts.emoji;
  const blocks = [];
  const H = (id, level = 2) => {
    const def = SECTIONS[id][1];
    const custom = d.head && d.head[id] != null && oneLine(d.head[id]) ? d.head[id] : def;
    const e = emoji && SECTIONS[id][2] ? `${SECTIONS[id][2]} ` : '';
    return `${'#'.repeat(level)} ${e}${headText(custom)}`;
  };
  const sub = (text) => `### ${headText(text)}`;
  let tocPlaced = false;
  const placeToc = () => {
    if (tocPlaced || !opts.toc) return;
    tocPlaced = true;
    blocks.push(`## ${emoji ? '📑 ' : ''}Table of contents`, TOC_MARK);
  };

  for (const id of state.order) {
    if (!state.on[id]) continue;
    const before = blocks.length;
    const out = [];
    switch (id) {
      case 'title': {
        if (oneLine(d.logo)) {
          const w = parseInt(d.logoWidth, 10);
          out.push(w > 0 ? `<img src="${htmlAttr(d.logo)}" alt="${htmlAttr(d.title ? `${oneLine(d.title)} logo` : 'Logo')}" width="${Math.min(w, 2000)}">`
            : `![${label(d.title ? `${oneLine(d.title)} logo` : 'Logo')}](${mdUrl(d.logo)})`);
        }
        out.push(`# ${headText(d.title) || 'Project name'}`);
        if (oneLine(d.tagline)) out.push(oneLine(d.tagline));
        break;
      }
      case 'badges': {
        const list = badgeList(d);
        if (list.length) out.push(list.join('\n'));
        break;
      }
      case 'description':
        if (block(d.description)) out.push(block(d.description));
        break;
      case 'demo': {
        const shots = (d.shots || []).filter((s) => oneLine(s.url));
        if (!oneLine(d.demoUrl) && !shots.length) break;
        out.push(H(id));
        if (oneLine(d.demoUrl)) out.push(`Live demo: [${label(d.demoUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''))}](${mdUrl(d.demoUrl)})`);
        for (const s of shots) out.push(`![${label(s.alt || 'Screenshot')}](${mdUrl(s.url)})`);
        break;
      }
      case 'features': {
        const l = lines(d.features);
        if (l.length) out.push(H(id), l.map((x) => `- ${item(x)}`).join('\n'));
        break;
      }
      case 'tech': {
        const l = lines(d.tech).map((x) => x.replace(/^[-*+]\s+/, ''));
        if (!l.length) break;
        out.push(H(id));
        if (d.techBadges) out.push(l.map((x) => `![${label(x)}](${withQuery(`https://img.shields.io/badge/${shieldsPart(x)}-20232a`, { style: 'for-the-badge', logo: logoSlug(x), logoColor: 'white' })})`).join('\n'));
        else out.push(l.map((x) => `- ${item(x)}`).join('\n'));
        break;
      }
      case 'start': {
        const pre = lines(d.prereq);
        const cmds = installCommands(d);
        const usage = block(d.usage);
        if (!pre.length && !cmds && !usage) break;
        out.push(H(id));
        if (pre.length) out.push(sub('Prerequisites'), pre.map((x) => `- ${item(x)}`).join('\n'));
        if (cmds) out.push(sub('Installation'), fence(cmds, 'bash'));
        if (usage) out.push(sub('Usage'), fence(usage, d.usageLang || 'text'));
        break;
      }
      case 'config': {
        const rows = (d.env || []).filter((r) => oneLine(r.name));
        if (!rows.length) break;
        out.push(H(id), 'Set these environment variables, for example in a `.env` file:');
        out.push(table(['Variable', 'Description', 'Default', 'Required'],
          rows.map((r) => [cell(codeSpan(r.name)), cell(r.desc), oneLine(r.def) ? cell(codeSpan(r.def)) : '', r.req ? 'Yes' : 'No'])));
        break;
      }
      case 'api': {
        const rows = (d.scripts || []).filter((r) => oneLine(r.cmd));
        if (!rows.length) break;
        out.push(H(id), table(['Command', 'Description'], rows.map((r) => [cell(codeSpan(r.cmd)), cell(r.desc)])));
        break;
      }
      case 'structure':
        if (block(d.structure)) out.push(H(id), fence(d.structure, 'text'));
        break;
      case 'roadmap': {
        const rows = (d.roadmap || []).filter((r) => oneLine(r.text));
        if (rows.length) out.push(H(id), rows.map((r) => `- [${r.done ? 'x' : ' '}] ${item(oneLine(r.text))}`).join('\n'));
        break;
      }
      case 'faq': {
        const rows = (d.faq || []).filter((r) => oneLine(r.q));
        if (!rows.length) break;
        out.push(H(id));
        for (const r of rows) { out.push(sub(r.q)); if (block(r.a)) out.push(block(r.a)); }
        break;
      }
      case 'contributing': {
        const gh = d.owner && d.repo ? `https://github.com/${seg(d.owner)}/${seg(d.repo)}` : '';
        out.push(H(id));
        out.push(`Contributions are welcome. If you have an idea or found a bug, please ${gh ? `[open an issue](${gh}/issues)` : 'open an issue'} first so we can discuss it.`);
        if (d.contribFile) out.push('Please read [CONTRIBUTING.md](CONTRIBUTING.md) before you start.');
        out.push([
          '1. Fork the repository',
          `2. Create a branch: ${codeSpan('git checkout -b feature/my-change')}`,
          `3. Commit your changes: ${codeSpan('git commit -m "Describe your change"')}`,
          `4. Push the branch: ${codeSpan('git push origin feature/my-change')}`,
          '5. Open a pull request',
        ].join('\n'));
        if (block(d.contribNotes)) out.push(block(d.contribNotes));
        break;
      }
      case 'license': {
        const id2 = licenseId(d);
        if (!id2) break;
        out.push(H(id));
        if (d.badges?.license && !(state.on.badges)) out.push(licenseBadge(d));
        const year = oneLine(d.licenseYear);
        const holder = oneLine(d.licenseHolder);
        const name = d.license === 'other' ? id2 : LICENSES[d.license];
        const link = d.license === 'other' && oneLine(d.licenseUrl) ? mdUrl(d.licenseUrl) : 'LICENSE';
        out.push(d.license === 'Unlicense'
          ? `This project is released into the public domain under [The Unlicense](${link}).`
          : `Distributed under the ${d.license === 'other' ? `[${label(name)}](${link})` : `${name}`}. See [LICENSE](LICENSE) for the full text.`);
        if (holder && d.license !== 'Unlicense') out.push(`Copyright (c) ${year ? `${year} ` : ''}${holder}`);
        break;
      }
      case 'authors': {
        const rows = (d.authors || []).filter((r) => oneLine(r.name));
        const thanks = lines(d.thanks);
        if (!rows.length && !thanks.length) break;
        out.push(H(id));
        if (rows.length) out.push(rows.map((r) => `- ${oneLine(r.url) ? `[${label(r.name)}](${mdUrl(r.url)})` : `**${oneLine(r.name)}**`}${oneLine(r.role) ? ` - ${oneLine(r.role)}` : ''}`).join('\n'));
        if (thanks.length) out.push(sub('Acknowledgements'), thanks.map((x) => `- ${item(x)}`).join('\n'));
        break;
      }
      case 'contact': {
        const c = d.contact || {};
        const l = [];
        if (oneLine(c.name)) l.push(`- ${oneLine(c.name)}`);
        if (oneLine(c.email)) l.push(`- Email: [${label(c.email)}](mailto:${mdUrl(c.email)})`);
        if (oneLine(c.url)) l.push(`- Website: [${label(c.url.replace(/^https?:\/\//, '').replace(/\/$/, ''))}](${mdUrl(c.url)})`);
        if (oneLine(c.social)) l.push(`- Social: [${label(c.social.replace(/^https?:\/\//, '').replace(/\/$/, ''))}](${mdUrl(c.social)})`);
        if (d.owner && d.repo) l.push(`- Project: [github.com/${d.owner}/${d.repo}](https://github.com/${seg(d.owner)}/${seg(d.repo)})`);
        if (l.length) out.push(H(id), l.join('\n'));
        break;
      }
      default: break;
    }
    if (out.length && SECTIONS[id][1] && blocks.length === before) placeToc();
    blocks.push(...out);
  }
  if (opts.toc && !tocPlaced) placeToc();

  let md = blocks.join('\n\n');
  if (md.includes(TOC_MARK)) {
    const depth = opts.tocDepth === 3 ? 3 : 2;
    const hs = headingsOf(md.replace(TOC_MARK, ''));
    const tocText = `${emoji ? '📑 ' : ''}Table of contents`;
    const tocIdx = hs.findIndex((x) => x.depth === 2 && x.text === tocText);
    const entries = hs.filter((x, i) => i !== tocIdx && x.depth >= 2 && x.depth <= depth)
      .map((x) => `${x.depth === 3 ? '  ' : ''}- [${x.text.replace(/([\\[\]`*_<>])/g, '\\$1')}](#${x.slug})`);
    md = entries.length ? md.replace(TOC_MARK, entries.join('\n')) : md.replace(`## ${tocText}\n\n${TOC_MARK}`, '');
  }
  return tidy(md);
}

/** No trailing spaces, at most one blank line between blocks outside code fences, one final newline. */
export function tidy(md) {
  const out = [];
  let fenceCh = null;
  for (const raw of md.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/[ \t]+$/, '');
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (!fenceCh) fenceCh = f[1];
      else if (f[1][0] === fenceCh[0] && f[1].length >= fenceCh.length && /^ {0,3}[`~]+$/.test(line)) fenceCh = null;
    }
    if (!fenceCh && line === '' && (out.length === 0 || out[out.length - 1] === '')) continue;
    out.push(line);
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  return out.length ? `${out.join('\n')}\n` : '';
}
