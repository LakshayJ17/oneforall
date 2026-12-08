// Flashcard Maker: list / CSV → study mode (flip, shuffle, know / don't know) → printable double-sided PDF, CSV / JSON export.
import { h, button, icon, download, errorMessage } from '../../ui.js';
import { parseCsv } from '../docs/_docs-sheet.js';
import { PAGES, PX, loadFonts, ensureDocCss, stagedPdf, shrinkToFit, previewBox, pageEl } from './_create-doc.js';
import { esc, draft, pick, toggle, section, grid, field, exportBar, pdfItem, debounce } from './_create-ui.js';

const SAMPLE = 'Capital of Japan,Tokyo\nH₂O,Water\nनमस्ते,Hello (Hindi)\n7 × 8,56\nLargest planet,Jupiter\nAuthor of "Pride and Prejudice",Jane Austen';

/** "question, answer" per line (comma, tab or semicolon separated; "|" and " - " also work; quotes allowed). */
export function parseCards(text) {
  const t = String(text || '').replace(/\r\n?/g, '\n').trim();
  if (!t) return [];
  const delim = t.includes('\t') ? '\t' : (!t.includes(',') && t.includes(';') ? ';' : ',');
  const norm = t.split('\n').map((l) => (l.includes(delim) || l.startsWith('"') ? l : l.replace(/\s*\|\s*|\s+[-–—]\s+/, delim))).join('\n');
  const out = [];
  for (const r of parseCsv(norm, delim)) {
    const front = (r[0] || '').trim(); const back = r.slice(1).map((x) => x.trim()).filter(Boolean).join(', ');
    if (front || back) out.push({ front, back });
  }
  if (out.length > 1 && /^(front|question|term|q)$/i.test(out[0].front) && /^(back|answer|definition|a)$/i.test(out[0].back)) out.shift();
  return out;
}
const csvCell = (s) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  document.head.append(h('style', {}, `
  .fcs .fc { position: absolute; display: flex; align-items: center; justify-content: center; text-align: center; padding: 14px 18px; overflow: hidden; border: 0.6px dashed #aab0bb; white-space: pre-wrap; line-height: 1.3; }
  .fcs .fc.f { font-weight: 600; } .fcs .tag { position: absolute; left: 8px; top: 5px; font-size: 8px; color: #9aa1ad; font-weight: 400; }
  .fc-study { display: flex; flex-direction: column; gap: 14px; align-items: center; }
  .fc-card { width: min(100%, 560px); min-height: 260px; display: flex; align-items: center; justify-content: center; text-align: center; padding: 28px; font-size: 24px; line-height: 1.35; cursor: pointer; white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; font-size: 24px; color: var(--text); }
  .fc-card.back { background: var(--bg-sunk); } .fc-side { font-size: 12px; color: var(--text-3); text-transform: uppercase; letter-spacing: .06em; }
  `));
}

/** Print pages. duplex: fronts page then backs page (columns mirrored). fold: front and back side by side, fold down the middle. */
export function buildPages(cards, s) {
  css();
  const page = PAGES[s.page] || PAGES.a4;
  const W = page.w / PX; const H = page.h / PX; const m = 36;
  const cols = 2; const rows = s.perPage === '10' ? 5 : s.perPage === '6' ? 3 : 4;
  const cw = (W - m * 2) / cols; const ch = (H - m * 2) / rows;
  const per = s.layout === 'fold' ? rows : cols * rows;
  const pages = [];
  const fsz = `${(s.perPage === '10' ? 15 : s.perPage === '6' ? 22 : 18)}px`;
  const mk = (card, side, col, row, n) => { const el = h('div', { class: `fc ${side}`, style: { left: `${m + col * cw}px`, top: `${m + row * ch}px`, width: `${cw}px`, height: `${ch}px`, fontSize: fsz } }); el.innerHTML = `${s.numbers ? `<span class="tag">${n}${side === 'f' ? '' : ' · answer'}</span>` : ''}${esc(side === 'f' ? card.front : card.back)}`; return el; };
  for (let i = 0; i < cards.length; i += per) {
    const chunk = cards.slice(i, i + per);
    if (s.layout === 'fold') {
      const p = pageEl(W, H, { class: 'fcs' });
      chunk.forEach((c, k) => p.append(mk(c, 'f', 0, k, i + k + 1), mk(c, 'b', 1, k, i + k + 1)));
      pages.push(p);
    } else {
      const f = pageEl(W, H, { class: 'fcs' }); const b = pageEl(W, H, { class: 'fcs' });
      chunk.forEach((c, k) => { const col = k % cols; const row = Math.floor(k / cols); f.append(mk(c, 'f', col, row, i + k + 1)); b.append(mk(c, 'b', cols - 1 - col, row, i + k + 1)); });
      pages.push(f, b);
    }
  }
  return pages;
}

export async function mount(root) {
  ensureDocCss(); css();
  const d = draft('flashcards', { text: SAMPLE, page: 'a4', perPage: '8', layout: 'duplex', numbers: true });
  const s = d.data;
  const fontsReady = loadFonts(['inter']);
  const preview = previewBox({ maxHeight: 520 });
  const info = h('div', { class: 'cr-meta' });
  const err = h('div', { class: 'dz-error', hidden: true });
  let cards = parseCards(s.text);

  // ---------- study mode ----------
  const study = { deck: [], i: 0, flipped: false, known: new Set(), unknown: new Set() };
  const studyEl = h('div', { class: 'fc-study' });
  function startStudy(subset) { study.deck = (subset || cards.map((_, i) => i)).slice(); study.i = 0; study.flipped = false; if (!subset) { study.known.clear(); study.unknown.clear(); } drawStudy(); }
  function shuffle() { for (let i = study.deck.length - 1; i > 0; i--) { const r = new Uint32Array(1); crypto.getRandomValues(r); const j = r[0] % (i + 1); [study.deck[i], study.deck[j]] = [study.deck[j], study.deck[i]]; } study.i = 0; study.flipped = false; drawStudy(); }
  function drawStudy() {
    if (!cards.length) { studyEl.replaceChildren(h('p', { class: 'cr-meta' }, 'Add some cards first.')); return; }
    if (study.i >= study.deck.length) {
      const again = [...study.unknown];
      studyEl.replaceChildren(h('div', { class: 'card', style: { textAlign: 'center' } }, h('h3', {}, 'Deck finished'), h('p', {}, `You knew ${study.known.size} of ${study.known.size + study.unknown.size} cards.`)),
        h('div', { class: 'cr-row' }, ...[again.length ? button(`Review the ${again.length} you missed`, () => { study.unknown.clear(); startStudy(again); }, { iconName: 'RotateCcw' }) : null, button('Start over', () => startStudy(), { variant: 'secondary', iconName: 'Play' })].filter(Boolean)));
      return;
    }
    const c = cards[study.deck[study.i]];
    const mark = (set) => { set.add(study.deck[study.i]); study.i++; study.flipped = false; drawStudy(); };
    const cardBtn = h('button', { type: 'button', class: `card fc-card ${study.flipped ? 'back' : ''}`, 'aria-label': study.flipped ? 'Answer. Press to show the question' : 'Question. Press to show the answer', onclick: () => { study.flipped = !study.flipped; drawStudy(); cardBtnFocus(); } }, study.flipped ? c.back || '-' : c.front || '-');
    studyEl.replaceChildren(
      h('div', { class: 'fc-side' }, `Card ${study.i + 1} of ${study.deck.length} · ${study.flipped ? 'answer' : 'question'}`), cardBtn,
      h('div', { class: 'cr-row' },
        h('button', { type: 'button', class: 'btn btn-secondary', disabled: study.i === 0, onclick: () => { study.i--; study.flipped = false; drawStudy(); } }, icon('ArrowLeft', 18), 'Back'),
        button('Flip', () => { study.flipped = !study.flipped; drawStudy(); }, { variant: 'secondary', iconName: 'RefreshCw' }),
        button('Didn\'t know', () => mark(study.unknown), { variant: 'secondary', iconName: 'X' }),
        button('Knew it', () => mark(study.known), { iconName: 'Check' }),
        button('Shuffle', shuffle, { variant: 'ghost', iconName: 'Shuffle' })),
      h('p', { class: 'field-hint' }, 'Keyboard: Space flips, → knew it, ← didn\'t know.'));
  }
  const cardBtnFocus = () => studyEl.querySelector('.fc-card')?.focus();
  const onKey = (e) => {
    if (!studyEl.isConnected || !studyEl.offsetParent || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || study.i >= study.deck.length) return;
    if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); study.flipped = !study.flipped; drawStudy(); }
    else if (e.key === 'ArrowRight') { study.known.add(study.deck[study.i]); study.i++; study.flipped = false; drawStudy(); }
    else if (e.key === 'ArrowLeft') { study.unknown.add(study.deck[study.i]); study.i++; study.flipped = false; drawStudy(); }
  };
  document.addEventListener('keydown', onKey);

  const render = () => {
    cards = parseCards(s.text);
    const pages = buildPages(cards.slice(0, 16), s);
    preview.set(pages.slice(0, 2));
    shrinkToFit(pages.slice(0, 2).flatMap((p) => [...p.querySelectorAll('.fc')]));
    const empty = cards.filter((c) => !c.back).length;
    info.textContent = `${cards.length} card${cards.length === 1 ? '' : 's'}${empty ? ` · ${empty} without an answer` : ''}`;
    startStudy();
  };
  const change = debounce(() => { d.data = s; render(); }, 250);
  const ta = h('textarea', { class: 'textarea prose', rows: 9, spellcheck: false, 'aria-label': 'Cards', placeholder: 'question, answer\none card per line', oninput: (e) => { s.text = e.target.value; change(); } }, s.text);
  const fileIn = h('input', { type: 'file', accept: '.csv,.tsv,.txt,text/csv,text/plain', hidden: true, onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const t = await f.text(); if (!parseCards(t).length) throw new Error('No cards were found in that file. Use one "question, answer" pair per line.'); s.text = t.trim(); ta.value = s.text; err.hidden = true; change(); } catch (ex) { err.textContent = errorMessage(ex); err.hidden = false; } } });

  const bar = exportBar([
    { label: 'Print PDF', primary: true, icon: 'Printer', busy: 'Laying out cards', run: async () => {
      if (!cards.length) throw new Error('Add some cards first.');
      if (cards.length > 2000) throw new Error('That is more than 2,000 cards. Please split the deck.');
      await fontsReady;
      const pages = buildPages(cards, s);
      const bytes = await stagedPdf(pages, { title: 'Flashcards' }, (pg) => shrinkToFit(pg.flatMap((p) => [...p.querySelectorAll('.fc')])));
      return [pdfItem(bytes, 'flashcards.pdf', `${cards.length} cards · ${pages.length} pages`)];
    } },
    { label: 'CSV', icon: 'FileSpreadsheet', run: async () => [{ name: 'flashcards.csv', blob: new Blob([`﻿front,back\n${cards.map((c) => `${csvCell(c.front)},${csvCell(c.back)}`).join('\n')}\n`], { type: 'text/csv' }) }] },
    { label: 'JSON', icon: 'Braces', run: async () => [{ name: 'flashcards.json', blob: new Blob([JSON.stringify(cards, null, 2)], { type: 'application/json' }) }] },
  ], { note: s.layout === 'fold' ? 'Fold each sheet down the middle, then cut along the dashed lines.' : 'Print on both sides, flipping on the long edge, then cut along the dashed lines. Questions and answers line up back to back.' });

  root.append(h('div', { class: 'cr-layout' },
    h('div', { class: 'cr-form' },
      section('Cards', [ta, h('div', { class: 'cr-row' }, button('Open CSV / text file', () => fileIn.click(), { variant: 'secondary', iconName: 'FileUp' }), fileIn, button('Example', () => { s.text = SAMPLE; ta.value = SAMPLE; change(); }, { variant: 'ghost', iconName: 'Sparkles' }), info), err,
        h('p', { class: 'field-hint' }, 'One card per line: question, then answer. Separate with a comma, tab, "|" or " - ". Pasting two columns from a spreadsheet works too.')]),
      section('Study', studyEl)),
    h('div', { class: 'cr-side' },
      section('Print', [grid(field('Cards per page', pick(s, 'perPage', [['6', '6 (large)'], ['8', '8'], ['10', '10 (small)']], change)), field('Paper', pick(s, 'page', [['a4', 'A4'], ['letter', 'US Letter']], change))),
        field('Layout', pick(s, 'layout', [['duplex', 'Double-sided (answers on the back)'], ['fold', 'Fold in half (question | answer)']], change)), toggle(s, 'numbers', 'Number the cards', change), preview.el, bar]))));
  await fontsReady.catch(() => {});
  render();
  return () => { document.removeEventListener('keydown', onKey); preview.destroy(); };
}
