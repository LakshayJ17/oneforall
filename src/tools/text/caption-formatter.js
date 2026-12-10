// Instagram Caption & Line Break Formatter: keeps blank lines with an invisible character, tidies bullets and hashtags,
// and shows a phone-style preview with the "more" cut.
import { h, field, select, checkbox, segmented, numberInput, icon } from '../../ui.js';
import { textInput, textOutput, card, note, fmt } from './_text-common.js';
import { formatCaption, graphemes, graphemeCount } from './_social.mjs';
import './_social.css';

const SAMPLE = `Sunday reset routine \u2615

Nothing fancy, just the five things that make my week calmer:

- Clear the kitchen counter
- Plan three dinners
- Walk without my phone
- Write tomorrow's top task
- Bed before 11

Which one would you add? Tell me below!

#SundayReset #SlowLiving #Routine #selfcare #SundayReset
#morningroutine #CalmHome`;

const FOLD = { instagram: { chars: 125, lines: 2, more: 'more' }, linkedin: { chars: 210, lines: 3, more: 'see more' } };

function collapsed(text, f) {
  const lines = text.split('\n');
  let short = lines.slice(0, f.lines).join('\n');
  const g = graphemes(short);
  if (g.length > f.chars) short = g.slice(0, f.chars).map((x) => x.s).join('').replace(/\s+\S*$/, '');
  short = short.replace(/[\s\u2800\u200E]+$/u, '');
  return short.length < text.replace(/[\s\u2800\u200E]+$/u, '').length ? short : null;
}

export async function mount(root) {
  const o = { blank: 'braille', trimTrailing: true, bullets: 'none', hashtags: 'end', dedupe: true, lowercase: false, dots: 0 };
  let res = { caption: '', comment: '' };
  let pf = 'instagram'; let expanded = false; let user = 'your.account';
  const capOut = textOutput({ label: 'Formatted caption', filename: 'caption.txt', short: true, prose: true, placeholder: 'The formatted caption appears here.' });
  const comOut = textOutput({ label: 'First comment (hashtags)', filename: 'first-comment.txt', short: true, prose: true, stats: false, placeholder: 'Hashtags for the first comment appear here.' });
  comOut.ta.classList.add('tx-short');
  comOut.ta.style.minHeight = '80px';
  const phone = h('div');
  const counts = h('div', { class: 'so-chips' });

  const preview = () => {
    const cap = res.caption;
    const f = FOLD[pf];
    const short = expanded ? null : collapsed(cap, f);
    const more = short != null ? [short, ' ', h('button', { type: 'button', class: 'so-ph-more', onclick: () => { expanded = true; preview(); } }, `... ${f.more}`)] : [cap];
    if (pf === 'instagram') {
      phone.replaceChildren(h('div', { class: 'so-phone', 'aria-label': 'Instagram-style preview' },
        h('div', { class: 'so-ph-top' }, h('span', { class: 'so-ph-av' }), user),
        h('div', { class: 'so-ph-img' }, 'Your photo'),
        h('div', { class: 'so-ph-acts' }, icon('Heart', 22), icon('MessageCircle', 22), icon('Send', 22), h('span', { style: { marginLeft: 'auto' } }, icon('Bookmark', 22))),
        h('div', { class: 'so-ph-likes' }, '128 likes'),
        h('div', { class: 'so-ph-cap', 'data-collapsed': short != null ? '1' : '0' }, h('b', {}, user), ' ', ...more),
        res.comment ? h('div', { class: 'so-ph-comment' }, h('b', {}, user), ' ', res.comment) : null));
    } else {
      phone.replaceChildren(h('div', { class: 'so-phone', 'aria-label': 'LinkedIn-style preview' },
        h('div', { class: 'so-ph-top' }, h('span', { class: 'so-ph-av li' }), h('div', {}, h('div', {}, 'Your Name'), h('div', { class: 'so-ph-sub' }, 'Your headline'))),
        h('div', { class: 'so-ph-cap li', 'data-collapsed': short != null ? '1' : '0' }, ...more),
        h('div', { class: 'so-ph-img li' }, 'Your image'),
        res.comment ? h('div', { class: 'so-ph-comment' }, h('b', {}, 'Your Name'), ' ', res.comment) : null));
    }
  };
  const render = () => {
    res = formatCaption(inp.value, o);
    capOut.set(res.caption);
    comOut.set(res.comment);
    comOut.el.hidden = o.hashtags !== 'comment';
    const chars = graphemeCount(res.caption);
    const chip = (text, bad) => h('span', { class: 'so-chip', style: bad ? { color: 'var(--err)', borderColor: 'var(--err)' } : null }, text);
    counts.replaceChildren(chip(`${fmt(chars)} / 2,200 characters`, chars > 2200), chip(`${res.tags.caption} / 30 hashtags in caption`, res.tags.caption > 30),
      ...(o.hashtags === 'comment' ? [chip(`${res.tags.comment} / 30 hashtags in comment`, res.tags.comment > 30)] : []));
    expanded = false;
    preview();
  };
  const inp = textInput({ label: 'Your caption', prose: true, value: SAMPLE, sample: SAMPLE, onChange: render, placeholder: 'Paste your caption with its line breaks, emoji and hashtags...' });
  const set = (k) => (v) => { o[k] = v; render(); };
  const explain = h('p', { class: 'so-explain' });
  const explainBlank = () => {
    explain.textContent = o.blank === 'braille' ? 'Braille blank (U+2800) looks like an empty line and is rarely removed by apps. Screen readers may read it as "braille blank".'
      : o.blank === 'lrm' ? 'Left-to-right mark (U+200E) has no width at all, so the line looks truly empty. A few apps strip it, and then the blank line may collapse again.'
        : 'Empty lines are left empty. Instagram and LinkedIn may join paragraphs or drop extra blank lines.';
  };
  explainBlank();
  const dotsIn = numberInput(o.dots, { min: 0, max: 5, onChange: (v) => set('dots')(Number.isFinite(v) ? Math.max(0, Math.min(5, v)) : 0), style: { width: '90px' } });
  const opts = card(
    h('div', { class: 'dv-opts' },
      field('Fill empty lines with', segmented([['braille', 'Braille blank'], ['lrm', 'Left-to-right mark'], ['none', 'Nothing']], o.blank, (v) => { o.blank = v; explainBlank(); render(); })),
      field('Bullets', select([['none', 'Leave as typed'], ['dot', '\u2022 Dot'], ['square', '\u25AA\uFE0F Square'], ['arrow', '\u27A1\uFE0F Arrow'], ['check', '\u2705 Check'], ['dash', '- Dash']], o.bullets, set('bullets')))),
    explain,
    h('div', { class: 'dv-opts' },
      field('Hashtags', select([['keep', 'Leave where they are'], ['end', 'Move to the end'], ['comment', 'Move to a first comment']], o.hashtags, set('hashtags'))),
      field('Dot lines before hashtags', dotsIn)),
    h('div', { class: 'dv-opts' },
      checkbox('Remove spaces at line ends', o.trimTrailing, set('trimTrailing')),
      checkbox('Remove duplicate hashtags', o.dedupe, set('dedupe')),
      checkbox('Lowercase hashtags', o.lowercase, set('lowercase'))));
  const userIn = h('input', { class: 'input', value: user, 'aria-label': 'Account name for the preview', style: { maxWidth: '200px' }, oninput: (e) => { user = e.target.value.trim() || 'your.account'; preview(); } });
  const pvCard = card(h('div', { class: 'dv-head' }, h('h3', {}, 'Preview'), segmented([['instagram', 'Instagram'], ['linkedin', 'LinkedIn']], pf, (v) => { pf = v; expanded = false; preview(); })),
    field('Account name', userIn), phone,
    h('p', { class: 'so-explain' }, 'A generic mock-up. Instagram shows about 125 characters or 2 lines before "more"; LinkedIn about 210 characters or 3 lines before "see more". Real apps vary with screen size.'));
  root.append(h('div', { class: 'tx' }, opts,
    h('div', { class: 'so-cap' },
      h('div', { class: 'dv-col', style: { gap: '16px' } }, inp.el, capOut.el, counts, comOut.el),
      pvCard),
    note('Hashtags are moved when they sit on their own line or at the end of a line; hashtags inside a sentence stay where they are. Dot lines push the hashtag block below the "more" cut. Everything runs in your browser.')));
  render();
}
