import { h, checkbox, button } from '../../ui.js';
import { textInput, card, fmt, stat, table, copyButton, kids, note, downloadText } from './_text-common.js';
import { scan, clean, hiddenPayload, KINDS, nameOf, loadNames, categoryOf, scriptOf, encodings, glyph, uplus, confusableOf } from './_text-unicode.js';
import namesUrl from './_text-uninames.bin?url';

const MAX_ROWS = 1500;
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const SAMPLE = 'Visit pаypal.com today​​ for a free gift.‮ Soft­hyphen, 𝐛𝐨𝐥𝐝 text, flag 🏴\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}, family 👨‍👩‍👧 and a hidden\u{E0068}\u{E0069} note.';

export async function mount(root) {
  let names = null; let res = null; let onlyFlagged = false;
  const o = { invisible: true, spaces: true, controls: true, confusables: false, styled: false, typography: false, nfc: false };
  const summary = h('div', { class: 'stat-grid' });
  const issuesBox = h('div', { class: 'dv-col' });
  const marked = h('div', { class: 'tx-preview', 'aria-label': 'Text with hidden characters marked' });
  const tableBox = h('div', {});
  const cleanOut = h('textarea', { class: 'textarea tx-ta tx-short', readOnly: true, 'aria-label': 'Cleaned text', placeholder: 'The cleaned text appears here.' });
  const cleanMsg = h('div', { class: 'tx-msg', role: 'status' });
  let cleaned = '';

  const render = () => {
    const text = inp.value;
    if (!text) { res = null; summary.replaceChildren(); issuesBox.replaceChildren(); marked.textContent = ''; tableBox.replaceChildren(); cleanOut.value = ''; cleanMsg.textContent = ''; cleaned = ''; return; }
    const big = text.length > 400000;
    res = scan(text, { withChars: !big });
    const kindsFound = Object.entries(res.counts).sort((a, b) => b[1] - a[1]);
    const serious = kindsFound.filter(([k]) => KINDS[k].severity !== 'low').reduce((s, [, n]) => s + n, 0);
    summary.replaceChildren(stat('Characters', fmt(res.total)), stat('Flagged', fmt(res.flagged)), stat('Hidden / risky', fmt(serious)), stat('Look-alike words', fmt(res.mixedWords.length)));
    const payload = hiddenPayload(text);
    issuesBox.replaceChildren(...kids(
      !kindsFound.length && !res.mixedWords.length ? h('p', { class: 'note' }, 'Nothing unusual found: no hidden, invisible or look-alike characters.') : null,
      kindsFound.length ? table([{ label: 'Found' }, { label: 'Count', num: true }, { label: 'Why it matters' }], kindsFound.map(([k, n]) => [KINDS[k].label, fmt(n), KINDS[k].why]), { rowClass: (r, i) => `tx-flag${KINDS[kindsFound[i][0]].severity === 'high' ? ' high' : ''}` }) : null,
      res.mixedWords.length ? h('div', { class: 'note warn' }, `Words mixing alphabets (possible spoofing): ${res.mixedWords.slice(0, 12).map((w) => `"${w.word}"${w.latin ? ` (reads like "${w.latin}")` : ` (${w.scripts.join(' + ')})`}`).join(', ')}${res.mixedWords.length > 12 ? '...' : ''}`) : null,
      payload.tags ? h('div', { class: 'note warn' }, `Hidden text stored in invisible tag characters: "${payload.tags.slice(0, 300)}"`) : null,
      payload.variationSelectors ? h('div', { class: 'note warn' }, `Hidden data stored in variation selectors decodes to: "${payload.variationSelectors.slice(0, 300)}"`) : null));

    // Marked view + per-character table (first part of large texts)
    if (res.chars) {
      const chars = res.chars; let html = '';
      const lim = Math.min(chars.length, 20000);
      for (let i = 0; i < lim; i++) {
        const c = chars[i];
        if (!c.kind) { html += esc(c.ch); continue; }
        const sev = KINDS[c.kind].severity;
        const vis = glyph(c.ch, c.kind);
        html += `<mark class="${sev === 'high' ? 'tx-bad' : sev === 'low' ? 'tx-soft' : ''}" title="${uplus(c.cp)} ${esc(KINDS[c.kind].label)}">${vis ? esc(vis) : `[${uplus(c.cp)}]`}</mark>`;
      }
      marked.innerHTML = html + (chars.length > lim ? '...' : ''); // escaped text + <mark> only
      const list = (onlyFlagged ? chars.filter((c) => c.kind) : chars).slice(0, MAX_ROWS);
      tableBox.replaceChildren(...kids(table([{ label: '#', num: true }, { label: 'Char' }, { label: 'Code point', mono: true }, { label: 'Name' }, { label: 'Category' }, { label: 'Script' }, { label: 'UTF-8', mono: true }, { label: 'UTF-16', mono: true }, { label: 'Note' }],
        list.map((c) => { const e = encodings(c.cp); const conf = c.kind === 'confusable' ? ` → looks like "${confusableOf(c.ch)}"` : ''; return [String(c.i + 1), h('span', { class: 'tx-glyph' }, glyph(c.ch, c.kind) || '∅'), uplus(c.cp), names ? nameOf(c.cp, names) : nameOf(c.cp, null) || '...', categoryOf(c.ch).label, scriptOf(c.ch), e.utf8, e.utf16, c.kind ? KINDS[c.kind].label + conf : '']; }),
        { rowClass: (r, i) => (list[i].kind ? `tx-flag${KINDS[list[i].kind].severity === 'high' ? ' high' : ''}` : '') }),
      (onlyFlagged ? res.flagged : chars.length) > MAX_ROWS ? h('div', { class: 'dv-muted' }, `Showing the first ${fmt(MAX_ROWS)} rows.`) : null));
    } else { marked.textContent = 'Large text: the summary above covers everything; the character table is shown for texts under 400,000 characters.'; tableBox.replaceChildren(); }

    const c = clean(text, o); cleaned = c.text;
    cleanOut.value = cleaned.length > 400000 ? `${cleaned.slice(0, 400000)}\n...` : cleaned;
    cleanMsg.textContent = c.removed || c.replaced ? `${fmt(c.removed)} removed, ${fmt(c.replaced)} replaced.` : 'Nothing to clean with these settings.';
  };
  const inp = textInput({ label: 'Text to inspect', short: true, prose: true, sample: SAMPLE, onChange: render, placeholder: 'Paste text to reveal hidden and look-alike characters...' });
  const set = (k) => (v) => { o[k] = v; render(); };
  root.append(h('div', { class: 'tx' }, inp.el, summary, issuesBox,
    card(h('div', { class: 'dv-head' }, h('h3', {}, 'Where they are')), marked),
    card(h('div', { class: 'dv-head' }, h('h3', {}, 'Clean copy'), copyButton(() => cleaned), button('Download', () => { if (cleaned) downloadText(cleaned, 'cleaned.txt'); }, { variant: 'ghost', iconName: 'Download' })),
      h('div', { class: 'dv-opts' }, checkbox('Remove invisible characters', o.invisible, set('invisible')), checkbox('Turn special spaces into normal spaces', o.spaces, set('spaces')), checkbox('Remove control characters', o.controls, set('controls')),
        checkbox('Replace look-alike letters with Latin', o.confusables, set('confusables')), checkbox('Turn styled letters (𝐛𝐨𝐥𝐝, ｗｉｄｅ) into plain ones', o.styled, set('styled')), checkbox('Straighten curly quotes and long dashes', o.typography, set('typography')), checkbox('Normalize (NFC)', o.nfc, set('nfc'))),
      cleanOut, cleanMsg),
    card(h('div', { class: 'dv-head' }, h('h3', {}, 'Every character'), checkbox('Only flagged', onlyFlagged, (v) => { onlyFlagged = v; render(); })), tableBox),
    note('Joiners inside emoji (👨‍👩‍👧) and in scripts that need them, such as Persian and Hindi, are left alone. Invisible characters can come from many places: web pages, PDFs, chat apps, word processors and text generators. Finding them does not show who or what wrote a text.')));
  loadNames(namesUrl).then((m) => { names = m; if (res) render(); }).catch(() => { /* names stay blank; everything else works */ });
}
