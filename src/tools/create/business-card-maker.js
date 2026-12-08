// Business Card Maker: front/back design, vCard QR code, print sheet (10-up) with crop marks, single-card PDF and PNG.
import QRCode from 'qrcode';
import { h } from '../../ui.js';
import { PAGES, PX, loadFonts, stack, ensureDocCss, pagesToPdf, pdfToPngs, previewBox, pageEl, mmToPx } from './_create-doc.js';
import { esc, draft, txt, area, pick, color, section, grid, grid3, field, imageField, exportBar, editorLayout, pdfItem, safeName, debounce } from './_create-ui.js';
import { sheetLayout, vcard, CARD_SIZES } from './_create-layout.mjs';

const blank = () => ({
  template: 'left', size: 'us', page: 'a4', accent: '#1f3a5f', back: 'qr',
  name: 'Your Name', title: 'Job title', company: 'Company', phone: '', email: '', website: '', address: '', logo: '',
});

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  document.head.append(h('style', {}, `
  .bc { --a: #1f3a5f; font-size: 9.5px; line-height: 1.4; color: #1c1f26; display: flex; }
  .bc .nm { font-size: 17px; font-weight: 700; line-height: 1.15; } .bc .tt { font-size: 10px; color: #4a5160; margin-top: 2px; }
  .bc .co { font-size: 10.5px; font-weight: 600; } .bc .ct div { white-space: nowrap; } .bc .ct .ad { white-space: pre-wrap; }
  .bc .logo { object-fit: contain; }
  .bc.t-left { padding: 20px 22px; flex-direction: column; justify-content: space-between; }
  .bc.t-left .top { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; } .bc.t-left .logo { height: 34px; width: auto; max-width: 100px; }
  .bc.t-left .rule { width: 26px; height: 3px; background: var(--a); margin: 8px 0 0; } .bc.t-left .nm { color: var(--a); }
  .bc.t-center { padding: 18px 20px; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 3px; }
  .bc.t-center .logo { height: 32px; width: auto; max-width: 120px; margin-bottom: 6px; } .bc.t-center .nm { font-family: ${stack('source-serif-4')}; font-weight: 600; font-size: 18px; }
  .bc.t-center .line { width: 100%; height: 1px; background: #c9ced8; margin: 7px 0 5px; } .bc.t-center .ct { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 10px; color: #3a404c; font-size: 9px; }
  .bc.t-split .l { width: 38%; background: var(--a); color: #fff; padding: 16px 14px; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; gap: 8px; }
  .bc.t-split .l .logo { height: 40px; width: auto; max-width: 90px; } .bc.t-split .l .co { color: #fff; font-size: 11px; }
  .bc.t-split .r { flex: 1; padding: 16px 16px; display: flex; flex-direction: column; justify-content: center; gap: 8px; min-width: 0; }
  .bc.back { align-items: center; justify-content: center; flex-direction: column; gap: 8px; text-align: center; }
  .bc.back.solid { background: var(--a); color: #fff; } .bc.back.solid .co { color: #fff; font-size: 15px; } .bc.back .logo { height: 46%; width: auto; max-width: 60%; }
  .bc.back .qr { height: 58%; width: auto; } .bc.back .cap { font-size: 8.5px; color: #4a5160; }
  .bcs { background: #fff; } .bcs .slot { position: absolute; overflow: hidden; } .bcs .mk { position: absolute; background: #000; }
  `));
}

function cardHtml(s, side, qr) {
  const ct = [s.phone, s.email, s.website].filter(Boolean).map((x) => `<div>${esc(x)}</div>`).join('') + (s.address ? `<div class="ad">${esc(s.address)}</div>` : '');
  const logo = s.logo ? `<img class="logo" src="${esc(s.logo)}" alt="">` : '';
  if (side === 'back') {
    if (s.back === 'qr' && qr) return { cls: 'bc back', html: `<img class="qr" src="${qr}" alt=""><div class="cap">Scan to save contact</div>` };
    return { cls: 'bc back solid', html: `${logo}<div class="co">${esc(s.company)}</div>` };
  }
  if (s.template === 'center') return { cls: 'bc t-center', html: `${logo}<div class="nm">${esc(s.name)}</div><div class="tt">${esc([s.title, s.company].filter(Boolean).join(' · '))}</div><div class="line"></div><div class="ct">${ct}</div>` };
  if (s.template === 'split') return { cls: 'bc t-split', html: `<div class="l">${logo}<div class="co">${esc(s.company)}</div></div><div class="r"><div><div class="nm">${esc(s.name)}</div><div class="tt">${esc(s.title)}</div></div><div class="ct">${ct}</div></div>` };
  return { cls: 'bc t-left', html: `<div class="top"><div><div class="nm">${esc(s.name)}</div><div class="tt">${esc(s.title)}</div><div class="rule"></div></div>${logo}</div><div><div class="co">${esc(s.company)}</div><div class="ct">${ct}</div></div>` };
}

export function buildCard(s, side, qr) {
  css();
  const c = CARD_SIZES[s.size] || CARD_SIZES.us;
  const { cls, html } = cardHtml(s, side, qr);
  const el = pageEl(mmToPx(c.w), mmToPx(c.h), { class: cls, style: { '--a': s.accent } });
  el.innerHTML = html;
  return el;
}

export function buildSheet(s, side, qr) {
  css();
  const page = PAGES[s.page] || PAGES.a4;
  const c = CARD_SIZES[s.size] || CARD_SIZES.us;
  const L = sheetLayout({ pageW: page.w / 72 * 25.4, pageH: page.h / 72 * 25.4, cardW: c.w, cardH: c.h, cols: 2, rows: 5 });
  const el = pageEl(page.w / PX, page.h / PX, { class: 'bcs' });
  const kids = [];
  for (const slot of L.slots) {
    const col = side === 'back' ? L.cols - 1 - slot.col : slot.col; // mirror columns so both sides line up when printed double-sided
    const x = L.x0 + col * c.w; const y = slot.y;
    const card = buildCard(s, side, qr);
    kids.push(h('div', { class: 'slot', style: { left: `${mmToPx(x)}px`, top: `${mmToPx(y)}px`, width: `${mmToPx(c.w)}px`, height: `${mmToPx(c.h)}px` } }, card));
  }
  for (const m of L.marks) kids.push(h('div', { class: 'mk', style: { left: `${mmToPx(m.x)}px`, top: `${mmToPx(m.y)}px`, width: `${Math.max(0.5, mmToPx(m.w))}px`, height: `${Math.max(0.5, mmToPx(m.h))}px` } }));
  el.append(...kids);
  return el;
}

export async function qrFor(s) {
  if (s.back !== 'qr') return '';
  return QRCode.toDataURL(vcard(s), { errorCorrectionLevel: 'M', margin: 0, scale: 8 });
}

export async function mount(root) {
  ensureDocCss();
  const d = draft('bizcard', blank());
  const s = d.data;
  const preview = previewBox({ maxHeight: 620 });
  const fontsReady = loadFonts(['inter', 'source-serif-4']);
  let token = 0;
  const render = async () => {
    const my = ++token;
    const qr = await qrFor(s).catch(() => '');
    if (my !== token) return;
    const front = buildCard(s, 'front', qr); const els = [front];
    if (s.back !== 'none') els.push(buildCard(s, 'back', qr));
    // show cards at 1.6× for legibility
    const wrap = els.map((e) => { const w = parseFloat(e.style.width); const hh = parseFloat(e.style.height); const box = h('div', { style: { width: `${w * 1.6}px`, height: `${hh * 1.6}px` } }, e); e.style.transform = 'scale(1.6)'; e.style.transformOrigin = '0 0'; box.style.width = `${w * 1.6}px`; return box; });
    preview.set(wrap);
  };
  const change = debounce(() => { d.data = s; render(); }, 150);
  const form = [
    section('Design', [grid3(field('Layout', pick(s, 'template', [['left', 'Classic'], ['center', 'Centered'], ['split', 'Colour block']], change)), field('Card size', pick(s, 'size', Object.entries(CARD_SIZES).map(([k, v]) => [k, v.label]), change)), field('Back side', pick(s, 'back', [['qr', 'QR code (contact)'], ['solid', 'Logo on colour'], ['none', 'Blank']], change))),
      grid(field('Accent colour', color(s, 'accent', change)), field('Logo', imageField(s, 'logo', change, { label: 'Add logo', max: 600 })))]),
    section('Details', [grid(field('Name', txt(s, 'name', change)), field('Job title', txt(s, 'title', change)), field('Company', txt(s, 'company', change)), field('Phone', txt(s, 'phone', change, { type: 'tel' })), field('Email', txt(s, 'email', change, { type: 'email' })), field('Website', txt(s, 'website', change))),
      field('Address (optional)', area(s, 'address', change, { rows: 2 }))]),
    section('Print sheet', [field('Paper', pick(s, 'page', [['a4', 'A4'], ['letter', 'US Letter']], change)), h('p', { class: 'field-hint' }, 'The sheet has 10 cards with crop marks. Print at 100% (“actual size”), on both sides if you use a back, flipping on the long edge. Cut along the marks.')], { open: false }),
  ];
  const name = () => safeName(s.name, 'business-card').replace(/\s+/g, '-').toLowerCase();
  const bar = exportBar([
    { label: 'Print sheet (PDF)', primary: true, icon: 'Printer', run: async () => { await fontsReady; const qr = await qrFor(s); const pages = [buildSheet(s, 'front', qr)]; if (s.back !== 'none') pages.push(buildSheet(s, 'back', qr)); return [pdfItem(await pagesToPdf(pages, { title: `${s.name} — business cards` }), `${name()}-sheet.pdf`, `10 cards · ${pages.length} page${pages.length > 1 ? 's' : ''}`)]; } },
    { label: 'Single card (PDF)', icon: 'FileDown', run: async () => { await fontsReady; const qr = await qrFor(s); const pages = [buildCard(s, 'front', qr)]; if (s.back !== 'none') pages.push(buildCard(s, 'back', qr)); return [pdfItem(await pagesToPdf(pages, { title: `${s.name} — business card` }), `${name()}-card.pdf`, 'exact card size, for print shops')]; } },
    { label: 'PNG images', icon: 'Images', run: async () => { await fontsReady; const qr = await qrFor(s); const pages = [buildCard(s, 'front', qr)]; if (s.back !== 'none') pages.push(buildCard(s, 'back', qr)); const pngs = await pdfToPngs(await pagesToPdf(pages, {}), { scale: 600 / 72 }); return { items: pngs.map((b, i) => ({ name: `${name()}-${i ? 'back' : 'front'}.png`, blob: b, note: '600 dpi' })), zipName: `${name()}.zip` }; } },
  ]);
  root.append(editorLayout(form, [preview.el, bar]));
  await fontsReady.catch(() => {});
  render();
  return () => preview.destroy();
}
