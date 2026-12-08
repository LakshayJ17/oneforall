// README generator: section builder with live GitHub-flavoured preview. Runs entirely in the browser;
// the only network call is the user-clicked "Fill from GitHub" (api.github.com).
import './_readme.css';
import DOMPurify from 'dompurify';
import { h, icon, button, field, select, segmented, checkbox, createStatus, errorMessage, download } from '../../ui.js';
import { copyText } from './_dev-common.js';
import { SECTIONS, SECTION_IDS, TEMPLATES, LICENSES, PRESETS, defaultState, buildMarkdown, installCommands, slugger } from './_readme-md.js';
import { fromPackageJson, fromPyproject, fromCargo, fetchGithub } from './_readme-prefill.js';

const STORE = 'ofa-readme-generator-v1';
const ACCEPT = '.json,.toml,.md,.markdown,.txt,application/json,text/markdown';
const CODE_LANGS = [['bash', 'Shell (bash)'], ['javascript', 'JavaScript'], ['typescript', 'TypeScript'], ['python', 'Python'], ['rust', 'Rust'], ['go', 'Go'], ['java', 'Java'], ['csharp', 'C#'], ['cpp', 'C++'], ['c', 'C'], ['ruby', 'Ruby'], ['php', 'PHP'], ['kotlin', 'Kotlin'], ['swift', 'Swift'], ['json', 'JSON'], ['yaml', 'YAML'], ['toml', 'TOML'], ['html', 'HTML'], ['css', 'CSS'], ['sql', 'SQL'], ['dockerfile', 'Dockerfile'], ['text', 'Plain text']];

// Private DOMPurify instance so these hooks never affect other tools.
const purify = DOMPurify(window);
purify.addHook('uponSanitizeElement', (node, data) => {
  if (data.tagName === 'input' && (node.getAttribute('type') || '').toLowerCase() !== 'checkbox') node.remove();
});
purify.addHook('uponSanitizeAttribute', (node, data) => {
  if (data.attrName === 'class') data.keepAttr = node.tagName === 'CODE' && /^language-[\w#+.-]+$/.test(data.attrValue);
});
purify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    const href = node.getAttribute('href') || '';
    if (href && !href.startsWith('#')) { node.setAttribute('target', '_blank'); node.setAttribute('rel', 'noopener noreferrer'); }
  }
  if (node.tagName === 'INPUT') node.setAttribute('disabled', '');
  if (node.tagName === 'IMG') { node.setAttribute('loading', 'lazy'); node.setAttribute('referrerpolicy', 'no-referrer'); }
});
const sanitize = (html) => purify.sanitize(html, {
  USE_PROFILES: { html: true },
  FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'option', 'iframe', 'frame', 'object', 'embed', 'link', 'meta', 'base', 'script', 'template', 'svg', 'math', 'video', 'audio'],
  FORBID_ATTR: ['style', 'id', 'name', 'srcset', 'autofocus', 'formaction'],
});

let hljsP;
function loadHljs() {
  hljsP ||= (async () => {
    const { default: hljs } = await import('highlight.js/lib/core');
    const langs = {
      bash: import('highlight.js/lib/languages/bash'), shell: import('highlight.js/lib/languages/shell'), javascript: import('highlight.js/lib/languages/javascript'),
      typescript: import('highlight.js/lib/languages/typescript'), python: import('highlight.js/lib/languages/python'), json: import('highlight.js/lib/languages/json'),
      yaml: import('highlight.js/lib/languages/yaml'), rust: import('highlight.js/lib/languages/rust'), go: import('highlight.js/lib/languages/go'),
      dockerfile: import('highlight.js/lib/languages/dockerfile'), ini: import('highlight.js/lib/languages/ini'), xml: import('highlight.js/lib/languages/xml'),
      css: import('highlight.js/lib/languages/css'), java: import('highlight.js/lib/languages/java'), ruby: import('highlight.js/lib/languages/ruby'),
      php: import('highlight.js/lib/languages/php'), csharp: import('highlight.js/lib/languages/csharp'), cpp: import('highlight.js/lib/languages/cpp'),
      c: import('highlight.js/lib/languages/c'), sql: import('highlight.js/lib/languages/sql'), kotlin: import('highlight.js/lib/languages/kotlin'),
      swift: import('highlight.js/lib/languages/swift'), diff: import('highlight.js/lib/languages/diff'), markdown: import('highlight.js/lib/languages/markdown'),
    };
    for (const [name, p] of Object.entries(langs)) hljs.registerLanguage(name, (await p).default);
    hljs.registerAliases(['toml'], { languageName: 'ini' });
    hljs.registerAliases(['html', 'svg'], { languageName: 'xml' });
    hljs.registerAliases(['sh', 'zsh', 'console'], { languageName: 'bash' });
    return hljs;
  })();
  return hljsP;
}

/* ------------------------------------------------------------------ */
/* State load / save                                                   */
/* ------------------------------------------------------------------ */

function _merge(base, saved) {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return base;
  for (const [k, v] of Object.entries(saved)) {
    if (!(k in base)) { if (k === 'head') base[k] = v; continue; }
    const b = base[k];
    if (Array.isArray(b)) { if (Array.isArray(v)) base[k] = v.filter((x) => x && typeof x === 'object'); }
    else if (b && typeof b === 'object') _merge(b, v);
    else if (typeof v === typeof b) base[k] = v;
  }
  return base;
}

function _load() {
  try {
    const j = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (!j || j.v !== 1) return null;
    const s = defaultState();
    if (Array.isArray(j.order)) s.order = [...j.order.filter((x) => SECTION_IDS.includes(x)), ...SECTION_IDS.filter((x) => !j.order.includes(x))].filter((x, i, a) => a.indexOf(x) === i);
    if (j.on && typeof j.on === 'object') for (const id of SECTION_IDS) if (typeof j.on[id] === 'boolean') s.on[id] = j.on[id];
    if (typeof j.mode === 'string' && ['builder', 'raw'].includes(j.mode)) s.mode = j.mode;
    if (typeof j.raw === 'string') s.raw = j.raw;
    if (typeof j.template === 'string' && TEMPLATES[j.template]) s.template = j.template;
    _merge(s.opts, j.opts);
    _merge(s.d, j.d);
    if (!s.d.head || typeof s.d.head !== 'object') s.d.head = {};
    return s;
  } catch { return null; }
}

/* ------------------------------------------------------------------ */
/* Mount                                                               */
/* ------------------------------------------------------------------ */

export async function mount(root) {
  const [{ marked }] = await Promise.all([import('marked')]);
  let state = _load() || defaultState();
  const status = createStatus();
  const open = new Set(['title']);
  let renderTimer = 0, saveTimer = 0, ghAbort = null, overTimer = 0;
  let lastMd = '';

  /* ---------------- persistence ---------------- */
  const saved = h('span', { class: 'rm-saved' });
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    try { localStorage.setItem(STORE, JSON.stringify(state)); saved.replaceChildren(icon('Check', 14), 'Draft saved in this browser'); }
    catch { saved.replaceChildren(icon('TriangleAlert', 14), 'Draft could not be saved (browser storage is blocked or full)'); }
  }
  function changed() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(renderPreview, 140);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 400);
  }

  /* ---------------- bound controls ---------------- */
  const tin = (label, obj, key, { placeholder = '', hint, type = 'text', mono = false, cls = '', after } = {}) => {
    const el = h('input', { class: 'input' + (mono ? ' rm-mono' : ''), type, value: obj[key] ?? '', placeholder, spellcheck: mono ? 'false' : null,
      oninput: (e) => { obj[key] = e.target.value; changed(); after && after(); } });
    const f = field(label, el, hint);
    if (cls) f.classList.add(cls);
    return f;
  };
  const tarea = (label, obj, key, { placeholder = '', hint, rows = 4, mono = false, after } = {}) => {
    const el = h('textarea', { class: 'textarea rm-ta' + (mono ? ' rm-mono' : ' rm-prose'), rows, placeholder, spellcheck: mono ? 'false' : 'true',
      oninput: (e) => { obj[key] = e.target.value; changed(); after && after(); } });
    el.value = obj[key] ?? '';
    return field(label, el, hint);
  };
  const chk = (label, obj, key, after) => checkbox(label, !!obj[key], (v) => { obj[key] = v; changed(); after && after(); });
  const sel = (label, options, obj, key, after) => field(label, select(options, obj[key], (v) => { obj[key] = v; changed(); after && after(); }));
  const note = (...t) => h('p', { class: 'rm-note' }, ...t);
  const grid = (...c) => h('div', { class: 'rm-fields' }, ...c.filter(Boolean));

  /** Editable rows (tables, lists). cols: [{ key, label, type: 'text'|'check'|'area', placeholder, mono }] */
  function rowsEditor(arr, cols, addLabel, blank) {
    const wrap = h('div', { class: 'rm-rows' });
    const render = () => {
      const items = arr.map((row, i) => h('div', { class: 'rm-row' },
        h('div', { class: 'rm-row-cells', style: { '--rm-cols': cols.filter((c) => c.type !== 'check' && c.type !== 'area').length } },
          cols.map((c) => {
            if (c.type === 'check') return checkbox(c.label, !!row[c.key], (v) => { row[c.key] = v; changed(); });
            const attrs = { class: (c.type === 'area' ? 'textarea rm-ta rm-row-area' : 'input') + (c.mono ? ' rm-mono' : ''), placeholder: c.placeholder || c.label, 'aria-label': c.label,
              oninput: (e) => { row[c.key] = e.target.value; changed(); } };
            const el = c.type === 'area' ? h('textarea', { ...attrs, rows: 2 }) : h('input', { ...attrs, type: 'text', value: row[c.key] ?? '' });
            if (c.type === 'area') el.value = row[c.key] ?? '';
            return el;
          })),
        h('div', { class: 'rm-row-act' },
          h('button', { type: 'button', class: 'icon-btn', title: 'Move up', 'aria-label': 'Move up', disabled: i === 0, onclick: () => { arr.splice(i - 1, 0, arr.splice(i, 1)[0]); render(); changed(); } }, icon('ChevronUp', 16)),
          h('button', { type: 'button', class: 'icon-btn', title: 'Move down', 'aria-label': 'Move down', disabled: i === arr.length - 1, onclick: () => { arr.splice(i + 1, 0, arr.splice(i, 1)[0]); render(); changed(); } }, icon('ChevronDown', 16)),
          h('button', { type: 'button', class: 'icon-btn danger', title: 'Remove', 'aria-label': 'Remove row', onclick: () => { arr.splice(i, 1); render(); changed(); } }, icon('X', 16)))));
      wrap.replaceChildren(...items,
        button(addLabel, () => { arr.push({ ...blank }); render(); changed(); const ins = wrap.querySelectorAll('.rm-row:last-of-type input[type=text], .rm-row:last-of-type textarea'); if (ins[0]) ins[0].focus(); },
          { variant: 'secondary', iconName: 'Plus', class: 'btn btn-secondary btn-sm rm-add' }));
    };
    render();
    return wrap;
  }

  const headingField = (id) => (SECTIONS[id][1]
    ? tin('Heading', state.d.head, id, { placeholder: SECTIONS[id][1], hint: 'Leave empty to use the default heading.' })
    : null);

  /* ---------------- section bodies ---------------- */
  function body(id) {
    const d = state.d;
    switch (id) {
      case 'title': return grid(
        tin('Project name', d, 'title', { placeholder: 'my-project' }),
        tin('Tagline', d, 'tagline', { placeholder: 'One sentence about what it does' }),
        tin('Logo URL (optional)', d, 'logo', { placeholder: 'https://example.com/logo.png', type: 'url' }),
        tin('Logo width in pixels (optional)', d, 'logoWidth', { placeholder: 'Original size', type: 'number' }));
      case 'badges': {
        const b = d.badges;
        return h('div', { class: 'rm-stack' },
          h('div', { class: 'rm-checks' },
            chk('Licence (from the Licence section)', b, 'license'), chk('npm version', b, 'npmVersion'), chk('npm downloads', b, 'npmDownloads'),
            chk('PyPI version', b, 'pypi'), chk('GitHub stars', b, 'stars'), chk('Last commit', b, 'lastCommit'), chk('Build status (GitHub Actions)', b, 'build')),
          grid(tin('Workflow file (for build status)', d, 'workflow', { placeholder: 'ci.yml', mono: true }),
            sel('Badge style', [['flat', 'Flat'], ['flat-square', 'Flat square'], ['for-the-badge', 'For the badge'], ['plastic', 'Plastic']], d, 'badgeStyle')),
          note('npm and PyPI badges use the package name, GitHub badges use the owner and repository from Project details.'),
          h('div', { class: 'rm-sub' }, 'Custom badges'),
          rowsEditor(d.custom, [{ key: 'label', label: 'Label' }, { key: 'message', label: 'Message' }, { key: 'color', label: 'Colour (e.g. green or 2ea44f)' }, { key: 'link', label: 'Link (optional)' }], 'Add badge', { label: '', message: '', color: 'blue', link: '' }));
      }
      case 'description': return tarea('Description (Markdown allowed)', d, 'description', { rows: 5, placeholder: 'What the project does, who it is for and why it exists.' });
      case 'demo': return h('div', { class: 'rm-stack' }, headingField(id),
        tin('Live demo or homepage URL', d, 'demoUrl', { placeholder: 'https://example.com', type: 'url' }),
        h('div', { class: 'rm-sub' }, 'Screenshots'),
        rowsEditor(d.shots, [{ key: 'url', label: 'Image URL or path (e.g. docs/screenshot.png)' }, { key: 'alt', label: 'Alt text (describe the image)' }], 'Add screenshot', { url: '', alt: '' }),
        note('Relative paths work on GitHub but cannot be shown in this preview.'));
      case 'features': return h('div', { class: 'rm-stack' }, headingField(id), tarea('Features (one per line)', d, 'features', { rows: 5, placeholder: 'Fast startup\nWorks offline\nNo account needed' }));
      case 'tech': {
        const area = tarea('Technologies (one per line)', d, 'tech', { rows: 4, placeholder: 'TypeScript\nReact\nVite', after: () => drawChips() });
        const chips = h('div', { class: 'rm-chips' });
        const drawChips = () => {
          const have = new Set(d.tech.split('\n').map((x) => x.trim().toLowerCase()));
          const left = (d.techSuggest || []).filter((x) => !have.has(String(x).toLowerCase()));
          chips.replaceChildren(...(left.length ? [h('span', { class: 'rm-note' }, 'Suggestions:'), ...left.map((x) => h('button', { type: 'button', class: 'rm-chip', title: `Add ${x}`,
            onclick: () => { d.tech = `${d.tech.replace(/\s+$/, '')}${d.tech.trim() ? '\n' : ''}${x}`; area.querySelector('textarea').value = d.tech; drawChips(); changed(); } }, icon('Plus', 13), x))] : []));
        };
        drawChips();
        return h('div', { class: 'rm-stack' }, headingField(id), area, chips, chk('Show as badges (shields.io, for-the-badge style)', d, 'techBadges'));
      }
      case 'start': {
        const cmdBox = h('pre', { class: 'rm-cmd' });
        const custom = tarea('Install commands', d, 'installCustom', { rows: 4, mono: true, placeholder: 'make install' });
        const upd = () => {
          const isCustom = d.installPreset === 'custom';
          custom.hidden = !isCustom;
          cmdWrap.hidden = isCustom;
          kindSeg.hidden = isCustom;
          cmdBox.textContent = isCustom ? '' : installCommands(d);
        };
        const kindSeg = field('Install', segmented([['source', 'From source'], ['package', 'As a package']], d.installKind, (v) => { d.installKind = v; changed(); upd(); }));
        const cmdWrap = h('div', { class: 'rm-cmd-wrap' },
          h('div', { class: 'rm-cmd-head' }, h('span', {}, 'Install commands'),
            button('Copy', async (e) => { const btn = e.currentTarget; const ok = await copyText(cmdBox.textContent); flash(btn, ok ? 'Copied' : 'Copy failed'); }, { variant: 'ghost', iconName: 'Copy', class: 'btn btn-ghost btn-sm' })),
          cmdBox);
        const wrap = h('div', { class: 'rm-stack' }, headingField(id),
          tarea('Prerequisites (one per line)', d, 'prereq', { rows: 3, placeholder: 'Node.js 20 or later' }),
          grid(sel('Package manager', PRESETS, d, 'installPreset', upd), kindSeg),
          cmdWrap, custom,
          grid(sel('Usage code language', CODE_LANGS, d, 'usageLang')),
          tarea('Usage example', d, 'usage', { rows: 5, mono: true, placeholder: 'npm run dev' }));
        // keep the command preview in sync with Project details
        wrap.addEventListener('rm-refresh', upd);
        upd();
        return wrap;
      }
      case 'config': return h('div', { class: 'rm-stack' }, headingField(id),
        rowsEditor(d.env, [{ key: 'name', label: 'Name', mono: true, placeholder: 'API_KEY' }, { key: 'def', label: 'Default', mono: true }, { key: 'desc', label: 'Description' }, { key: 'req', label: 'Required', type: 'check' }], 'Add variable', { name: '', desc: '', def: '', req: false }));
      case 'api': return h('div', { class: 'rm-stack' }, headingField(id),
        rowsEditor(d.scripts, [{ key: 'cmd', label: 'Command or function', mono: true, placeholder: 'npm run build' }, { key: 'desc', label: 'Description' }], 'Add row', { cmd: '', desc: '' }),
        note('Rename the heading to "API" to document functions instead of scripts.'));
      case 'structure': return h('div', { class: 'rm-stack' }, headingField(id),
        tarea('Folder tree', d, 'structure', { rows: 7, mono: true, placeholder: '.\n├── src/\n│   └── index.ts\n├── tests/\n└── package.json' }));
      case 'roadmap': return h('div', { class: 'rm-stack' }, headingField(id),
        rowsEditor(d.roadmap, [{ key: 'text', label: 'Item' }, { key: 'done', label: 'Done', type: 'check' }], 'Add item', { text: '', done: false }));
      case 'faq': return h('div', { class: 'rm-stack' }, headingField(id),
        rowsEditor(d.faq, [{ key: 'q', label: 'Question' }, { key: 'a', label: 'Answer (Markdown allowed)', type: 'area' }], 'Add question', { q: '', a: '' }));
      case 'contributing': return h('div', { class: 'rm-stack' }, headingField(id),
        note('Adds a short welcome and the fork, branch, commit, push and pull request steps.'),
        chk('Link to CONTRIBUTING.md', d, 'contribFile'),
        tarea('Extra notes (optional)', d, 'contribNotes', { rows: 3, placeholder: 'Run the tests before you open a pull request.' }));
      case 'license': {
        const other = grid(tin('Licence name', d, 'licenseName', { placeholder: 'Proprietary' }), tin('Licence URL (optional)', d, 'licenseUrl', { placeholder: 'LICENSE', type: 'url' }));
        const upd = () => { other.hidden = d.license !== 'other'; };
        upd();
        return h('div', { class: 'rm-stack' }, headingField(id),
          grid(sel('Licence', Object.entries(LICENSES).map(([k, v]) => [k, k === 'other' ? 'Other' : `${k} (${v})`]), d, 'license', upd),
            tin('Copyright holder (optional)', d, 'licenseHolder', { placeholder: 'Your name' }), tin('Year (optional)', d, 'licenseYear', { placeholder: String(new Date().getFullYear()) })),
          other, note('Remember to add the matching LICENSE file to your repository.'));
      }
      case 'authors': return h('div', { class: 'rm-stack' }, headingField(id),
        rowsEditor(d.authors, [{ key: 'name', label: 'Name' }, { key: 'url', label: 'Profile URL (optional)' }, { key: 'role', label: 'Role (optional)' }], 'Add author', { name: '', url: '', role: '' }),
        tarea('Acknowledgements (one per line)', d, 'thanks', { rows: 3, placeholder: 'Thanks to everyone who reported bugs' }));
      case 'contact': return h('div', { class: 'rm-stack' }, headingField(id),
        grid(tin('Name', d.contact, 'name'), tin('Email', d.contact, 'email', { type: 'email' }), tin('Website', d.contact, 'url', { type: 'url' }), tin('Social profile URL', d.contact, 'social', { type: 'url' })));
      default: return h('div');
    }
  }

  function flash(btn, text) {
    const t = [...btn.childNodes].find((n) => n.nodeType === 3);
    if (!t) return;
    const old = t.textContent;
    t.textContent = text;
    setTimeout(() => { t.textContent = old; }, 1400);
  }

  /* ---------------- section list ---------------- */
  const list = h('div', { class: 'rm-secs' });
  function renderSections() {
    list.replaceChildren(...state.order.map((id, i) => {
      const isOpen = open.has(id);
      const bodyEl = h('div', { class: 'rm-sec-body', id: `rm-b-${id}`, hidden: !isOpen }, isOpen ? body(id) : null);
      const toggle = h('input', { type: 'checkbox', checked: !!state.on[id], 'aria-label': `Include ${SECTIONS[id][0]}`,
        onchange: (e) => { state.on[id] = e.target.checked; sec.classList.toggle('off', !e.target.checked); changed(); } });
      const sec = h('section', { class: 'rm-sec' + (state.on[id] ? '' : ' off'), 'data-id': id },
        h('div', { class: 'rm-sec-head' },
          h('label', { class: 'rm-sec-on', title: 'Include this section' }, toggle),
          h('button', { type: 'button', class: 'rm-sec-title', 'aria-expanded': String(isOpen), 'aria-controls': `rm-b-${id}`,
            onclick: () => {
              if (open.has(id)) { open.delete(id); bodyEl.hidden = true; bodyEl.replaceChildren(); }
              else { open.add(id); bodyEl.replaceChildren(body(id)); bodyEl.hidden = false; }
              sec.querySelector('.rm-sec-title').setAttribute('aria-expanded', String(open.has(id)));
            } }, icon('ChevronRight', 16, 'rm-chev'), h('span', {}, SECTIONS[id][0])),
          h('button', { type: 'button', class: 'icon-btn', title: 'Move up', 'aria-label': `Move ${SECTIONS[id][0]} up`, disabled: i === 0, onclick: () => move(i, -1) }, icon('ArrowUp', 16)),
          h('button', { type: 'button', class: 'icon-btn', title: 'Move down', 'aria-label': `Move ${SECTIONS[id][0]} down`, disabled: i === state.order.length - 1, onclick: () => move(i, 1) }, icon('ArrowDown', 16))),
        bodyEl);
      return sec;
    }));
  }
  function move(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= state.order.length) return;
    const o = state.order;
    [o[i], o[j]] = [o[j], o[i]];
    renderSections();
    list.querySelector(`[data-id="${o[j]}"] .icon-btn[title="${dir < 0 ? 'Move up' : 'Move down'}"]`)?.focus();
    changed();
  }

  /* ---------------- project details ---------------- */
  const refreshDeps = () => list.querySelectorAll('.rm-sec-body > .rm-stack').forEach((x) => x.dispatchEvent(new Event('rm-refresh')));
  function projectCard() {
    const d = state.d;
    return h('div', { class: 'rm-card' },
      h('div', { class: 'rm-sub' }, 'Project details'),
      grid(tin('GitHub owner', d, 'owner', { placeholder: 'your-username', mono: true, after: refreshDeps }),
        tin('Repository', d, 'repo', { placeholder: 'your-repo', mono: true, after: refreshDeps }),
        tin('Package name (npm, PyPI, crate)', d, 'pkg', { placeholder: 'my-package', mono: true, after: refreshDeps }),
        tin('Default branch', d, 'branch', { placeholder: 'main', mono: true })),
      note('Used by badges, install commands and links.'));
  }

  /* ---------------- top bar ---------------- */
  const fileInput = h('input', { type: 'file', accept: ACCEPT, hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); } });
  const tplSelect = select(Object.entries(TEMPLATES).map(([k, t]) => [k, t.label]), state.template, (v) => applyTemplate(v));
  tplSelect.setAttribute('aria-label', 'Starter template');
  const ghInput = h('input', { class: 'input rm-mono', type: 'text', placeholder: 'owner/repo or https://github.com/owner/repo', 'aria-label': 'GitHub repository',
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); fillGithub(); } } });
  const ghBtn = button('Fill from GitHub', () => fillGithub(), { variant: 'secondary', iconName: 'CloudDownload' });
  let modeSeg;
  const modeHolder = h('div', { class: 'rm-mode' });
  const drawMode = () => {
    modeSeg = segmented([['builder', 'Builder'], ['raw', 'Raw Markdown']], state.mode, (v) => setMode(v));
    modeSeg.setAttribute('aria-label', 'Editing mode');
    modeHolder.replaceChildren(modeSeg);
  };
  const tocBox = h('div', { class: 'rm-opts' });
  const drawOpts = () => {
    tocBox.replaceChildren(
      checkbox('Table of contents', state.opts.toc, (v) => { state.opts.toc = v; changed(); }),
      field('Contents depth', select([[2, 'Sections only'], [3, 'Sections and sub-headings']], state.opts.tocDepth, (v) => { state.opts.tocDepth = Number(v); changed(); })),
      checkbox('Emoji in headings', state.opts.emoji, (v) => { state.opts.emoji = v; changed(); }));
  };

  const overBtn = button('Start over', () => startOver(), { variant: 'ghost', iconName: 'RotateCcw' });
  const top = h('div', { class: 'rm-top' },
    h('div', { class: 'rm-top-row' },
      field('Starter template', tplSelect),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Mode'), modeHolder),
      h('div', { class: 'rm-push' }),
      button('Copy Markdown', async (e) => { const btn = e.currentTarget; const ok = await copyText(currentMd()); flash(btn, ok ? 'Copied' : 'Copy failed'); }, { variant: 'secondary', iconName: 'Copy' }),
      button('Download README.md', () => download(new Blob([currentMd()], { type: 'text/markdown;charset=utf-8' }), 'README.md'), { iconName: 'Download' })),
    h('div', { class: 'rm-top-row rm-import' },
      h('div', { class: 'rm-imp' },
        button('Import file', () => fileInput.click(), { variant: 'secondary', iconName: 'FileUp' }), fileInput,
        h('span', { class: 'rm-note' }, 'package.json, pyproject.toml or Cargo.toml fill the fields. A README.md opens in Raw Markdown mode.')),
      h('div', { class: 'rm-gh' },
        h('div', { class: 'rm-gh-row' }, ghInput, ghBtn),
        h('span', { class: 'rm-note' }, 'Contacts GitHub\'s public API (api.github.com) with the repository name you enter. Nothing else leaves your device.'))),
    tocBox);

  /* ---------------- editor + preview ---------------- */
  const rawTa = h('textarea', { class: 'textarea rm-raw rm-mono', spellcheck: 'false', 'aria-label': 'README Markdown', placeholder: '# My project',
    oninput: (e) => { state.raw = e.target.value; changed(); } });
  const builderPane = h('div', { class: 'rm-stack' });
  const rawPane = h('div', { class: 'rm-stack' },
    h('div', { class: 'rm-raw-head' }, note('Edit the Markdown directly. Your builder fields are kept; switch back to Builder at any time.'),
      button('Replace with builder output', () => { state.raw = buildMarkdown({ ...state, mode: 'builder' }); rawTa.value = state.raw; changed(); }, { variant: 'ghost', iconName: 'RefreshCw', class: 'btn btn-ghost btn-sm' })),
    rawTa);
  const edit = h('div', { class: 'rm-edit' });
  const article = h('article', { class: 'rm-md' });
  const prevBox = h('div', { class: 'rm-prev', tabindex: 0, 'aria-label': 'README preview' }, article);
  const side = h('div', { class: 'rm-side' },
    h('div', { class: 'rm-prev-head' }, h('span', {}, 'Preview'), h('span', { class: 'rm-count' })),
    prevBox,
    note('Badge images load from img.shields.io (and your logo or screenshot URLs from their sites), because the README links to them.'));
  const gridEl = h('div', { class: 'rm-grid' }, edit, side);
  const tabs = segmented([['edit', 'Edit'], ['preview', 'Preview']], 'edit', (v) => gridEl.classList.toggle('rm-show-prev', v === 'preview'));
  tabs.classList.add('rm-tabs');
  tabs.setAttribute('aria-label', 'Show');

  const wrap = h('div', { class: 'rm' }, top, status.el, tabs, gridEl,
    h('div', { class: 'rm-foot' }, saved, overBtn));
  root.append(wrap);

  function drawEditor() {
    builderPane.replaceChildren(projectCard(), list);
    renderSections();
    rawTa.value = state.raw;
    edit.replaceChildren(state.mode === 'raw' ? rawPane : builderPane);
    tplSelect.value = state.template;
    drawMode();
    drawOpts();
    tocBox.hidden = state.mode === 'raw';
  }

  function setMode(m) {
    if (m === state.mode) return;
    if (m === 'raw' && !state.raw.trim()) state.raw = buildMarkdown({ ...state, mode: 'builder' });
    state.mode = m;
    drawEditor();
    changed();
  }

  function applyTemplate(key) {
    const t = TEMPLATES[key];
    if (!t) return;
    state.template = key;
    for (const id of SECTION_IDS) state.on[id] = t.on.includes(id);
    state.opts.toc = t.toc;
    state.d.installKind = t.installKind;
    if (key === 'library') Object.assign(state.d.badges, { license: true, npmVersion: true, npmDownloads: true });
    if (state.mode === 'raw') state.mode = 'builder';
    drawEditor();
    changed();
    status.info(`${t.label} template applied. Your text is kept; only the selected sections changed.`);
  }

  /* ---------------- preview ---------------- */
  const currentMd = () => buildMarkdown(state);
  let hl = null;
  async function renderPreview() {
    clearTimeout(renderTimer);
    renderTimer = 0;
    let md;
    try { md = currentMd(); } catch (e) { console.error(e); status.error(errorMessage(e)); return; }
    lastMd = md;
    try {
      article.innerHTML = sanitize(marked.parse(md, { gfm: true, breaks: false }));
    } catch (e) { console.error(e); article.textContent = `Preview error: ${errorMessage(e)}`; return; }
    const slug = slugger();
    for (const el of article.querySelectorAll('h1, h2, h3, h4, h5, h6')) el.id = `rm-a-${slug(el.textContent.trim())}`;
    side.querySelector('.rm-count').textContent = `${md.split('\n').length - 1} lines`;
    const codes = article.querySelectorAll('pre > code');
    if (!codes.length) return;
    hl = hl || await loadHljs().catch(() => null);
    if (!hl || md !== lastMd) return;
    for (const code of article.querySelectorAll('pre > code')) {
      const lang = (/language-([\w#+.-]+)/.exec(code.className) || [])[1];
      if (!lang || !hl.getLanguage(lang)) continue;
      try { code.innerHTML = hl.highlight(code.textContent, { language: lang, ignoreIllegals: true }).value; code.classList.add('hljs'); } catch { /* leave plain */ }
    }
  }
  prevBox.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    e.preventDefault();
    let id = a.getAttribute('href').slice(1);
    try { id = decodeURIComponent(id); } catch { /* keep */ }
    const t = article.querySelector(`#${CSS.escape(`rm-a-${id}`)}`);
    if (t) prevBox.scrollTo({ top: t.getBoundingClientRect().top - prevBox.getBoundingClientRect().top + prevBox.scrollTop - 8, behavior: 'smooth' });
  });

  /* ---------------- import / prefill ---------------- */
  function applyPatch(p, source) {
    const d = state.d;
    let n = 0;
    for (const [k, v] of Object.entries(p.d || {})) {
      if (k === 'badges' || k === 'head') Object.assign(d[k], v);
      else d[k] = v;
      n++;
    }
    for (const id of p.on || []) state.on[id] = true;
    const sug = (p.suggest || []).filter(Boolean);
    if (sug.length) {
      if (!d.tech.trim()) d.tech = sug.slice(0, 8).join('\n');
    }
    // Repository topics are only offered as suggestions; they are often not technologies.
    const more = [...sug, ...(p.topics || [])].filter((x) => typeof x === 'string' && x);
    if (more.length) d.techSuggest = [...new Set([...(d.techSuggest || []), ...more])];
    state.mode = 'builder';
    drawEditor();
    renderPreview();
    persist();
    status.success(`Filled ${n} field${n === 1 ? '' : 's'} from ${source}. Check the sections and adjust anything that needs it.`);
  }

  async function importFile(f) {
    try {
      if (f.size > 2 * 1024 * 1024) throw new Error('This file is larger than 2 MB, which is too big for a project file or README.');
      const text = (await f.text()).replace(/^﻿/, '');
      const name = f.name.toLowerCase();
      if (/\.(md|markdown|txt)$/.test(name) || /markdown/.test(f.type)) {
        state.raw = text.replace(/\r\n?/g, '\n');
        state.mode = 'raw';
        drawEditor();
        renderPreview();
        persist();
        status.success(`Opened ${f.name} in Raw Markdown mode. It is shown exactly as written.`);
        return;
      }
      if (name.endsWith('.json') || /json/.test(f.type)) {
        let j;
        try { j = JSON.parse(text); } catch (e) { throw new Error(`This is not valid JSON: ${e.message}`); }
        return applyPatch(fromPackageJson(j), f.name);
      }
      if (name.endsWith('.toml')) {
        const { parse } = await import('smol-toml');
        let t;
        try { t = parse(text); } catch (e) { throw new Error(`This TOML file could not be read: ${String(e.message || e).split('\n')[0]}`); }
        if (t.package || t.workspace?.package) return applyPatch(fromCargo(t), f.name);
        if (t.project || t.tool?.poetry) return applyPatch(fromPyproject(t), f.name);
        throw new Error('This TOML file has no [project], [tool.poetry] or [package] table, so it does not look like pyproject.toml or Cargo.toml.');
      }
      throw new Error('Choose a package.json, pyproject.toml, Cargo.toml or README.md file.');
    } catch (e) { status.error(errorMessage(e)); }
  }

  async function fillGithub() {
    const v = ghInput.value.trim();
    if (!v) { status.error('Enter a GitHub repository first, for example vitejs/vite.'); ghInput.focus(); return; }
    ghAbort?.abort();
    ghAbort = new AbortController();
    ghBtn.disabled = true;
    status.busy('Asking GitHub for the repository details...');
    try {
      const p = await fetchGithub(v, { signal: ghAbort.signal });
      applyPatch(p, 'GitHub');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      status.error(errorMessage(e));
    } finally { ghBtn.disabled = false; }
  }

  /* ---------------- start over ---------------- */
  function startOver() {
    const label = [...overBtn.childNodes].find((n) => n.nodeType === 3);
    if (!overBtn.classList.contains('rm-confirm')) {
      overBtn.classList.add('rm-confirm');
      label.textContent = 'Click again to clear everything';
      clearTimeout(overTimer);
      overTimer = setTimeout(() => { overBtn.classList.remove('rm-confirm'); label.textContent = 'Start over'; }, 4000);
      return;
    }
    clearTimeout(overTimer);
    overBtn.classList.remove('rm-confirm');
    label.textContent = 'Start over';
    try { localStorage.removeItem(STORE); } catch { /* ignore */ }
    state = defaultState();
    open.clear();
    open.add('title');
    ghInput.value = '';
    drawEditor();
    renderPreview();
    clearTimeout(saveTimer);
    saved.textContent = '';
    status.info('Started over with an empty draft.');
  }

  /* ---------------- drag & drop ---------------- */
  wrap.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); wrap.classList.add('rm-drop'); } });
  wrap.addEventListener('dragleave', (e) => { if (!wrap.contains(e.relatedTarget)) wrap.classList.remove('rm-drop'); });
  wrap.addEventListener('drop', (e) => {
    wrap.classList.remove('rm-drop');
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    e.preventDefault();
    importFile(f);
  });

  drawEditor();
  await renderPreview();

  const flush = () => { if (saveTimer) persist(); };
  window.addEventListener('pagehide', flush);
  return () => {
    flush();
    clearTimeout(renderTimer);
    clearTimeout(overTimer);
    ghAbort?.abort();
    window.removeEventListener('pagehide', flush);
  };
}
