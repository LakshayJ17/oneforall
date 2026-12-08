import { h, button, field, select, download, segmented } from '../../ui.js';
import { card, muted, errorBox, textarea, debounce, copyButton, loadTextFile } from './_dev2-common.js';

const T = {
  flowchart: ['Flowchart', `flowchart TD\n    A[Start] --> B{Is it working?}\n    B -->|Yes| C[Ship it]\n    B -->|No| D[Debug]\n    D --> E[Fix the bug]\n    E --> B\n    C --> F((Done))`],
  sequence: ['Sequence', `sequenceDiagram\n    autonumber\n    actor User\n    participant App\n    participant API\n    User->>App: Click "Pay"\n    App->>API: POST /payments\n    API-->>App: 201 Created\n    alt card declined\n        App-->>User: Show error\n    else success\n        App-->>User: Show receipt\n    end`],
  class: ['Class', `classDiagram\n    class Animal {\n        +String name\n        +int age\n        +makeSound() void\n    }\n    class Dog {\n        +fetch() void\n    }\n    class Cat {\n        +climb() void\n    }\n    Animal <|-- Dog\n    Animal <|-- Cat\n    Dog "1" --> "*" Toy : plays with`],
  state: ['State', `stateDiagram-v2\n    [*] --> Draft\n    Draft --> Review : submit\n    Review --> Draft : request changes\n    Review --> Published : approve\n    Published --> Archived\n    Archived --> [*]`],
  er: ['Entity relationship', `erDiagram\n    CUSTOMER ||--o{ ORDER : places\n    ORDER ||--|{ LINE_ITEM : contains\n    PRODUCT ||--o{ LINE_ITEM : "ordered in"\n    CUSTOMER {\n        int id PK\n        string name\n        string email\n    }\n    ORDER {\n        int id PK\n        int customer_id FK\n        date created\n    }`],
  gantt: ['Gantt chart', `gantt\n    title Website launch\n    dateFormat YYYY-MM-DD\n    section Design\n    Wireframes      :done, d1, 2026-01-05, 7d\n    Visual design   :active, d2, after d1, 10d\n    section Build\n    Frontend        :b1, after d2, 14d\n    Backend         :b2, after d2, 12d\n    section Launch\n    Testing         :t1, after b1, 5d\n    Go live         :milestone, after t1, 0d`],
  pie: ['Pie chart', `pie showData\n    title Where the time goes\n    "Meetings" : 30\n    "Coding" : 45\n    "Reviews" : 15\n    "Email" : 10`],
  journey: ['User journey', `journey\n    title Ordering coffee online\n    section Browse\n      Open the app: 5: Customer\n      Find a drink: 3: Customer\n    section Order\n      Pay: 2: Customer, Bank\n      Wait: 3: Customer\n    section Collect\n      Pick up: 5: Customer, Barista`],
  mindmap: ['Mind map', `mindmap\n  root((Project))\n    Goals\n      Faster\n      Cheaper\n    Team\n      Design\n      Engineering\n    Risks\n      Budget\n      Timeline`],
  timeline: ['Timeline', `timeline\n    title History of the web\n    1991 : First website\n    1995 : JavaScript\n         : Java applets\n    2004 : Web 2.0\n    2008 : Chrome\n    2014 : HTML5 standard`],
  git: ['Git graph', `gitGraph\n    commit\n    commit\n    branch feature\n    checkout feature\n    commit\n    commit\n    checkout main\n    merge feature\n    commit`],
  quadrant: ['Quadrant chart', `quadrantChart\n    title Feature priorities\n    x-axis Low effort --> High effort\n    y-axis Low impact --> High impact\n    quadrant-1 Plan carefully\n    quadrant-2 Do first\n    quadrant-3 Maybe later\n    quadrant-4 Avoid\n    Dark mode: [0.3, 0.6]\n    Search: [0.7, 0.9]\n    Export: [0.2, 0.3]`],
  xy: ['XY chart', `xychart-beta\n    title "Monthly sales"\n    x-axis [Jan, Feb, Mar, Apr, May, Jun]\n    y-axis "Revenue (k)" 0 --> 100\n    bar [42, 55, 61, 58, 72, 88]\n    line [42, 55, 61, 58, 72, 88]`],
};

let mermaidP;
const getMermaid = () => (mermaidP ||= import('mermaid').then((m) => m.default));

export async function mount(root) {
  const mermaid = await getMermaid();
  const st = { theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'default', look: 'classic', scale: 2, bg: 'white' };
  const err = errorBox();
  const ta = textarea({ class: 'textarea dv-ta', 'aria-label': 'Diagram code (Mermaid)', spellcheck: 'false' });
  const preview = h('div', { class: 'd2-preview', 'aria-live': 'polite' });
  let svgText = ''; let seq = 0; let n = 0;

  async function render() {
    const code = ta.value; const mine = ++seq;
    if (!code.trim()) { preview.replaceChildren(); svgText = ''; err.clear(); return; }
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: st.theme, look: st.look, htmlLabels: false, flowchart: { htmlLabels: false }, fontFamily: 'ui-sans-serif, system-ui, sans-serif' });
    try {
      await mermaid.parse(code);
      const { svg } = await mermaid.render(`d2m${++n}`, code);
      if (mine !== seq) return;
      err.clear(); svgText = svg;
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      preview.replaceChildren(document.importNode(doc.documentElement, true));
      preview.style.background = st.theme === 'dark' ? '#1e1e1e' : '#ffffff';
    } catch (e) {
      if (mine !== seq) return;
      const msg = String(e.message || e).replace(/\n\s*\n/g, '\n');
      const line = (e.hash && e.hash.loc && e.hash.loc.first_line) || (/line (\d+)/i.exec(msg) || [])[1];
      err.show(`${line ? `Line ${line}: ` : ''}${msg.split('\n').slice(0, 4).join('\n')}`);
      document.querySelectorAll('body > [id^="dd2m"], body > [id^="d2m"]').forEach((x) => x.remove()); // mermaid leaves an error svg in <body>; never touch the preview
    }
  }
  ta.addEventListener('input', debounce(render, 350));
  const svgBlob = () => new Blob([svgText.startsWith('<?xml') ? svgText : `<?xml version="1.0" encoding="UTF-8"?>\n${svgText}`], { type: 'image/svg+xml' });
  async function png() {
    if (!svgText) return;
    const el = preview.querySelector('svg');
    const vb = el.viewBox && el.viewBox.baseVal && el.viewBox.baseVal.width ? el.viewBox.baseVal : el.getBBox();
    const w = Math.ceil(vb.width); const hgt = Math.ceil(vb.height);
    const fixed = svgText.replace(/<svg([^>]*?)(\swidth="[^"]*")?([^>]*)>/, (m) => m.replace(/\s(width|height)="[^"]*"/g, '').replace('<svg', `<svg width="${w}" height="${hgt}"`)).replace(/max-width:\s*[\d.]+px;?/, '');
    const url = URL.createObjectURL(new Blob([fixed], { type: 'image/svg+xml' }));
    try {
      const img = new Image(); img.decoding = 'sync';
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Could not render the diagram as an image.')); img.src = url; });
      const c = document.createElement('canvas'); c.width = w * st.scale; c.height = hgt * st.scale;
      const g = c.getContext('2d');
      if (st.bg !== 'transparent') { g.fillStyle = st.theme === 'dark' && st.bg === 'theme' ? '#1e1e1e' : '#ffffff'; g.fillRect(0, 0, c.width, c.height); }
      g.scale(st.scale, st.scale); g.drawImage(img, 0, 0, w, hgt);
      const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
      download(blob, `diagram@${st.scale}x.png`);
    } catch (e) { err.show(`PNG export failed: ${e.message}`); } finally { URL.revokeObjectURL(url); }
  }
  const tplSel = select(Object.entries(T).map(([k, [l]]) => [k, l]), 'flowchart', (v) => { ta.value = T[v][1]; render(); });
  root.append(h('div', { class: 'd2-stack' },
    card(h('div', { class: 'd2-fields' }, field('Template', tplSel),
      field('Theme', select([['default', 'Default'], ['neutral', 'Neutral'], ['dark', 'Dark'], ['forest', 'Forest'], ['base', 'Base']], st.theme, (v) => { st.theme = v; render(); })),
      field('Style', select([['classic', 'Classic'], ['handDrawn', 'Hand-drawn']], st.look, (v) => { st.look = v; render(); })))),
    h('div', { class: 'dv-split' },
      h('div', { class: 'dv-col' }, h('div', { class: 'dv-head' }, h('h3', {}, 'Mermaid code'), loadTextFile('.mmd,.mermaid,.md,.txt', (t) => { ta.value = t.replace(/^[\s\S]*?```mermaid\n([\s\S]*?)```[\s\S]*$/, '$1'); render(); }), copyButton(() => ta.value, { variant: 'ghost', class: 'btn btn-ghost btn-sm' })), ta, err.el,
        muted('Syntax reference: mermaid.js.org. Rendering happens in your browser in strict mode: scripts and links inside diagrams are disabled.')),
      h('div', { class: 'dv-col' }, h('div', { class: 'dv-head' }, h('h3', {}, 'Preview')), preview,
        h('div', { class: 'd2-row' }, button('Download SVG', () => svgText && download(svgBlob(), 'diagram.svg'), { iconName: 'Download' }),
          button('Download PNG', png, { variant: 'secondary', iconName: 'Image' }),
          segmented([['1', '1×'], ['2', '2×'], ['4', '4×']], '2', (v) => { st.scale = Number(v); }),
          select([['white', 'White background'], ['transparent', 'Transparent'], ['theme', 'Theme background']], st.bg, (v) => { st.bg = v; }))))));
  ta.value = T.flowchart[1];
  render();
}
