// Thread Splitter: break long text into numbered posts for X, Threads, Bluesky or Mastodon, counted the way each platform counts.
import { h, field, select, checkbox, segmented } from '../../ui.js';
import { textInput, card, copyButton, note, fmt } from './_text-common.js';
import { splitThread, PLATFORMS } from './_social.mjs';
import './_social.css';

const SAMPLE = `Most people think a good thread starts with a hook. It does, but the real work happens in the middle.

Here is what I learned after writing threads every week for a year, and what I would tell anyone starting today.

1. Write the whole thing first, then cut. A thread that reads well as one piece will read well as posts. Do not write post by post, or every post will try to be a hook.

2. One idea per post. If a post needs "and also", it is two posts.

3. Links go near the end. On X every link counts as 23 characters, no matter how long it is, so https://example.com/a-very-long-article-link-that-would-not-fit-otherwise is fine.

---

That is it. Save this for later and share it with someone who is starting out.`;

const NOTES = {
  x: 'X counts weighted characters: most Latin letters and punctuation count 1; Chinese, Japanese, Korean and most other scripts count 2; an emoji counts 2; every link counts 23. 280 is the limit without Premium.',
  threads: 'Threads allows 500 characters per post. Characters are counted as you see them, so an emoji counts as 1.',
  bluesky: 'Bluesky allows 300 graphemes per post: each visible character counts 1, including a whole emoji sequence. Links are counted in full here.',
  mastodon: 'Mastodon allows 500 characters by default (some servers allow more). Every link counts as 23 and a mention like @name@server.social counts only the @name part.',
};

export async function mount(root) {
  const o = { platform: 'x', numbering: 'end', numberStyle: 'total', keepParagraphs: false, markers: true };
  let posts = [];
  const list = h('div', { class: 'so-posts', 'aria-live': 'polite' });
  const title = h('h3', {}, 'Thread');
  const summary = h('div', { class: 'so-muted' });
  const pfNote = h('p', { class: 'so-explain' });

  const render = () => {
    const r = splitThread(inp.value, o);
    posts = r.posts;
    pfNote.textContent = NOTES[o.platform];
    title.textContent = posts.length ? `Thread: ${posts.length} post${posts.length === 1 ? '' : 's'}` : 'Thread';
    const over = posts.filter((p) => p.over).length;
    summary.textContent = !posts.length ? 'Paste or type your text to split it into posts.' : over ? `${over} post${over === 1 ? ' is' : 's are'} over the limit because a single link is longer than a whole post.` : `Every post fits in ${fmt(r.limit)} ${o.platform === 'x' ? 'weighted characters' : 'characters'}.`;
    summary.style.color = over ? 'var(--err)' : '';
    list.replaceChildren(...posts.map((p, i) => {
      const pctUsed = Math.min(100, (p.count / r.limit) * 100);
      return h('article', { class: `so-post${p.over ? ' over' : ''}`, 'data-count': p.count },
        h('div', { class: 'so-post-head' },
          h('span', { class: 'so-post-idx' }, String(i + 1)),
          h('div', { class: `so-meter${p.over ? ' bad' : pctUsed > 90 ? ' warn' : ''}` }, h('div', { style: { width: `${pctUsed}%` } })),
          h('span', { class: `so-num${p.over ? ' bad' : ''}` }, `${fmt(p.count)} / ${fmt(r.limit)}`),
          copyButton(() => p.text, { variant: 'ghost', 'aria-label': `Copy post ${i + 1}` })),
        h('div', { class: 'so-post-text' }, p.text));
    }));
  };

  const inp = textInput({ label: 'Your text', prose: true, value: SAMPLE, sample: SAMPLE, onChange: render, placeholder: 'Paste a long post, article or notes here. Put --- on its own line to force a new post.' });
  const set = (k) => (v) => { o[k] = v; render(); };
  const opts = card(
    h('div', { class: 'dv-opts' },
      field('Platform', segmented(Object.entries(PLATFORMS).map(([id, p]) => [id, `${p.name} (${p.limit})`]), o.platform, set('platform'))),
      field('Numbering', select([['none', 'No numbers'], ['start', 'At the start'], ['end', 'At the end']], o.numbering, set('numbering'))),
      field('Number style', select([['total', '1/7'], ['paren', '(1/7)'], ['slash', '1/'], ['emoji', '\u{1F9F5} 1/7']], o.numberStyle, set('numberStyle')))),
    h('div', { class: 'dv-opts' },
      checkbox('Start each paragraph in a new post', o.keepParagraphs, set('keepParagraphs')),
      checkbox('Split at lines with only --- or ===', o.markers, set('markers'))),
    pfNote);
  const out = h('div', { class: 'dv-col' },
    h('div', { class: 'dv-head' }, title, copyButton(() => posts.map((p) => p.text).join('\n\n---\n\n'), { label: 'Copy all', variant: 'secondary', title: 'Copies every post, separated by --- lines' })),
    summary, list);
  root.append(h('div', { class: 'tx' }, opts,
    h('div', { class: 'dv-split' }, inp.el, out),
    note('Text is split at paragraph breaks first, then between sentences, then between words. Links are never cut, and a word is only cut when it is longer than a whole post. The number label is counted inside the limit. Nothing is posted or sent anywhere.')));
  render();
}
