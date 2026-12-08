// Certificate Maker: templates, editable fields, logo / signature, bulk generation from a list of names or CSV.
import { h } from '../../ui.js';
import { parseCsv, detectDelimiter } from '../docs/_docs-sheet.js';
import { PAGES, PX, loadFonts, stack, ensureDocCss, pagesToPdf, pdfToPngs, previewBox, pageEl } from './_create-doc.js';
import { esc, draft, txt, area, pick, color, section, grid, grid3, field, imageField, exportBar, editorLayout, pdfItem, safeName, debounce } from './_create-ui.js';

const blank = () => ({
  template: 'classic', accent: '#8a6a1f', page: 'a4', nameFont: 'script',
  title: 'Certificate of Achievement', intro: 'This certificate is proudly presented to', name: 'Recipient Name',
  body: 'in recognition of outstanding performance and dedication.', date: new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }),
  org: '', sign1: '', role1: 'Director', sign2: '', role2: '', logo: '', sigImg: '', names: '', bulkMode: 'combined',
});

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  document.head.append(h('style', {}, `
  .cert { --a: #8a6a1f; display: flex; align-items: stretch; justify-content: stretch; color: #23262d; }
  .cert .in { flex: 1; display: flex; flex-direction: column; align-items: center; text-align: center; min-width: 0; }
  .cert .mid { flex: 1; display: flex; flex-direction: column; align-items: inherit; justify-content: center; gap: 15px; padding-bottom: 18px; max-width: 100%; }
  .cert .logo { height: 62px; width: auto; max-width: 240px; object-fit: contain; }
  .cert .org { font-family: ${stack('inter')}; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 3px; color: #4a5160; }
  .cert .title { font-family: ${stack('playfair-display')}; font-weight: 700; font-size: 44px; line-height: 1.15; }
  .cert .intro { font-family: ${stack('source-serif-4')}; font-style: italic; font-size: 17px; color: #4a5160; }
  .cert .name { font-size: 58px; line-height: 1.2; color: var(--a); max-width: 100%; }
  .cert .name.script { font-family: ${stack('great-vibes')}; font-size: 72px; line-height: 1.15; }
  .cert .name.serif { font-family: ${stack('playfair-display')}; font-weight: 700; } .cert .name.sans { font-family: ${stack('inter')}; font-weight: 700; font-size: 50px; }
  .cert .rule { width: 340px; height: 1px; background: #23262d; opacity: .35; }
  .cert .body { font-family: ${stack('source-serif-4')}; font-size: 16.5px; line-height: 1.55; max-width: 640px; white-space: pre-wrap; }
  .cert .signs { display: flex; justify-content: space-between; align-items: flex-end; width: 100%; gap: 40px; margin-top: auto; }
  .cert .sg { width: 230px; text-align: center; font-family: ${stack('inter')}; font-size: 12px; }
  .cert .sg .line { border-top: 1px solid #23262d; padding-top: 7px; font-weight: 600; font-size: 13px; } .cert .sg .r { color: #4a5160; margin-top: 2px; }
  .cert .sg img { height: 54px; width: auto; max-width: 200px; object-fit: contain; margin: 0 auto 4px; }
  .cert .sg .sp { height: 58px; }
  /* classic: double frame */
  .cert.t-classic { padding: 30px; } .cert.t-classic .f1 { flex: 1; border: 3px solid var(--a); padding: 7px; display: flex; } .cert.t-classic .f2 { flex: 1; border: 1px solid var(--a); padding: 46px 70px 44px; display: flex; }
  /* modern: side band */
  .cert.t-modern .band { width: 96px; background: var(--a); flex: none; } .cert.t-modern .band2 { width: 10px; background: var(--a); opacity: .35; flex: none; margin-left: 8px; }
  .cert.t-modern .f2 { flex: 1; padding: 64px 84px 56px 70px; display: flex; } .cert.t-modern .in { align-items: flex-start; text-align: left; }
  .cert.t-modern .title { font-family: ${stack('inter')}; font-size: 40px; } .cert.t-modern .intro, .cert.t-modern .body { font-family: ${stack('inter')}; font-style: normal; }
  .cert.t-modern .rule { width: 90px; height: 4px; background: var(--a); opacity: 1; } .cert.t-modern .signs { justify-content: flex-start; } .cert.t-modern .sg { text-align: left; } .cert.t-modern .sg img { margin-left: 0; }
  /* elegant: thin frame + corner squares */
  .cert.t-elegant { padding: 38px; background: #fbfaf6; } .cert.t-elegant .f1 { flex: 1; border: 1px solid #23262d; display: flex; position: relative; padding: 54px 90px 46px; }
  .cert.t-elegant .c { position: absolute; width: 14px; height: 14px; background: var(--a); } .cert.t-elegant .c1 { left: -7px; top: -7px; } .cert.t-elegant .c2 { right: -7px; top: -7px; } .cert.t-elegant .c3 { left: -7px; bottom: -7px; } .cert.t-elegant .c4 { right: -7px; bottom: -7px; }
  .cert.t-elegant .title { font-weight: 400; font-size: 34px; text-transform: uppercase; letter-spacing: 6px; } .cert.t-elegant .rule { width: 60px; background: var(--a); opacity: 1; height: 2px; }
  `));
}

const fill = (text, row) => String(text || '').replace(/\{([^{}]+)\}/g, (m, k) => (row[k.trim().toLowerCase()] !== undefined ? row[k.trim().toLowerCase()] : m));

export function buildCertificate(s, row = { name: s.name }) {
  css();
  const base = PAGES[s.page] || PAGES.a4;
  const W = base.h / PX; const H = base.w / PX;
  const sign = (n, r, img) => (n || r ? `<div class="sg">${img ? `<img src="${esc(img)}" alt="">` : '<div class="sp"></div>'}<div class="line">${esc(fill(n, row)) || '&nbsp;'}</div><div class="r">${esc(fill(r, row))}</div></div>` : '');
  const inner = `<div class="in"><div class="mid">
    ${s.logo ? `<img class="logo" src="${esc(s.logo)}" alt="">` : ''}${s.org ? `<div class="org">${esc(fill(s.org, row))}</div>` : ''}
    <div class="title">${esc(fill(s.title, row))}</div><div class="rule"></div>
    <div class="intro">${esc(fill(s.intro, row))}</div>
    <div class="name ${s.nameFont}">${esc(row.name || '')}</div>
    <div class="body">${esc(fill(s.body, row))}</div></div>
    <div class="signs">${sign(s.sign1, s.role1, s.sigImg)}<div class="sg"><div class="sp"></div><div class="line">${esc(fill(s.date, row)) || '&nbsp;'}</div><div class="r">Date</div></div>${sign(s.sign2, s.role2, '')}</div>
  </div>`;
  const p = pageEl(W, H, { class: `cert t-${s.template}`, style: { '--a': s.accent } });
  p.innerHTML = s.template === 'classic' ? `<div class="f1"><div class="f2">${inner}</div></div>`
    : s.template === 'modern' ? `<div class="band"></div><div class="band2"></div><div class="f2">${inner}</div>`
      : `<div class="f1"><div class="c c1"></div><div class="c c2"></div><div class="c c3"></div><div class="c c4"></div>${inner}</div>`;
  return p;
}

/** Names list: one per line, or CSV with a header row containing "name" (other columns become {placeholders}). */
export function parseRecipients(text) {
  const t = String(text || '').replace(/\r\n?/g, '\n').trim();
  if (!t) return [];
  const delim = detectDelimiter(t);
  const rows = parseCsv(t, delim).filter((r) => r.some((c) => c.trim()));
  const head = rows[0].map((c) => c.trim().toLowerCase());
  const ni = head.indexOf('name');
  if (ni >= 0 && rows.length > 1) return rows.slice(1).map((r) => Object.fromEntries(head.map((k, i) => [k, (r[i] || '').trim()]))).filter((r) => r.name);
  return t.split('\n').map((l) => l.trim()).filter(Boolean).map((name) => ({ name }));
}

export async function mount(root) {
  ensureDocCss();
  const d = draft('certificate', blank());
  const s = d.data;
  const preview = previewBox({ maxHeight: 560 });
  const info = h('div', { class: 'cr-meta' });
  const fontsReady = loadFonts(['inter', 'source-serif-4', 'playfair-display', 'great-vibes']);
  const render = () => {
    const list = parseRecipients(s.names);
    preview.set([buildCertificate(s, list[0] || { name: s.name })]);
    info.textContent = list.length ? `${list.length} certificate${list.length > 1 ? 's' : ''} will be made from your list (showing the first).` : 'Add a list of names below to make many at once.';
  };
  const change = debounce(() => { d.data = s; render(); }, 150);
  const form = [
    section('Design', [grid3(field('Template', pick(s, 'template', [['classic', 'Classic frame'], ['modern', 'Modern band'], ['elegant', 'Elegant']], change)), field('Name style', pick(s, 'nameFont', [['script', 'Script'], ['serif', 'Serif'], ['sans', 'Sans-serif']], change)), field('Paper', pick(s, 'page', [['a4', 'A4 landscape'], ['letter', 'Letter landscape']], change))),
      field('Accent colour', color(s, 'accent', change))]),
    section('Text', [
      field('Title', txt(s, 'title', change)), field('Organisation (optional)', txt(s, 'org', change)), field('Line above the name', txt(s, 'intro', change)),
      field('Recipient name', txt(s, 'name', change)), field('Description', area(s, 'body', change, { rows: 3 })), field('Date', txt(s, 'date', change)),
    ]),
    section('Signatures & logo', [
      grid(field('Signer 1', txt(s, 'sign1', change, { placeholder: 'Name' })), field('Role', txt(s, 'role1', change)), field('Signer 2 (optional)', txt(s, 'sign2', change)), field('Role', txt(s, 'role2', change))),
      grid(field('Logo', imageField(s, 'logo', change, { label: 'Add logo', max: 700 })), field('Signature image (signer 1)', imageField(s, 'sigImg', change, { label: 'Add signature', max: 600 }))),
      h('p', { class: 'field-hint' }, 'Tip: make a transparent signature with the Signature Maker tool.'),
    ], { open: false }),
    section('Make many at once', [
      field('Names (one per line, or paste a table with a "name" column)', h('textarea', { class: 'textarea', rows: 6, spellcheck: false, placeholder: 'Priya Sharma\nJosé García\n...\n\nor:\nname,course,score\nPriya Sharma,Data Science,96', oninput: (e) => { s.names = e.target.value; change(); } }, s.names)),
      h('p', { class: 'field-hint' }, 'With a table, use other columns anywhere in the text as {course}, {score}...'),
      field('Output', pick(s, 'bulkMode', [['combined', 'One PDF, one page per person'], ['separate', 'A separate PDF for each person (ZIP)']], change)),
    ]),
  ];
  const rowsNow = () => { const l = parseRecipients(s.names); if (l.length > 1000) throw new Error('That is more than 1,000 names. Please split the list into smaller batches.'); return l.length ? l : [{ name: s.name }]; };
  const bar = exportBar([
    { label: 'Download PDF', primary: true, icon: 'FileDown', busy: 'Making certificates', run: async (status) => {
      await fontsReady;
      const list = rowsNow();
      if (s.bulkMode === 'separate' && list.length > 1) {
        const used = new Map(); const items = [];
        for (const [i, r] of list.entries()) {
          let n = safeName(r.name, 'certificate'); const c = (used.get(n) || 0) + 1; used.set(n, c); if (c > 1) n = `${n} (${c})`;
          items.push(pdfItem(await pagesToPdf([buildCertificate(s, r)], { title: `${s.title}: ${r.name}` }), `${n}.pdf`));
          status.progress((i + 1) / list.length, `Making certificates... ${i + 1} of ${list.length}`);
        }
        return { items, zipName: 'certificates.zip', title: `${items.length} certificates ready` };
      }
      const bytes = await pagesToPdf(list.map((r) => buildCertificate(s, r)), { title: s.title, onProgress: (f) => status.progress(f, 'Making certificates...') });
      return [pdfItem(bytes, list.length > 1 ? 'certificates.pdf' : `${safeName(list[0].name, 'certificate')}.pdf`, list.length > 1 ? `${list.length} pages` : undefined)];
    } },
    { label: 'PNG image', icon: 'Image', run: async () => { await fontsReady; const r = rowsNow()[0]; const [b] = await pdfToPngs(await pagesToPdf([buildCertificate(s, r)], {}), { scale: 2.5 }); return [{ name: `${safeName(r.name, 'certificate')}.png`, blob: b }]; } },
  ], { note: 'PNG exports the certificate shown in the preview.' });
  root.append(editorLayout(form, [preview.el, info, bar]));
  await fontsReady.catch(() => {});
  render();
  return () => preview.destroy();
}
