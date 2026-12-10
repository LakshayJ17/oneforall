// Social Media Character Counter: live counts against the limits of each platform, with a preview of where the text gets cut.
import { h } from '../../ui.js';
import { textInput, card, note, fmt, stat, debounce } from './_text-common.js';
import { countText, cutIndex, graphemes, graphemeCount, hashtags, mentions, findUrls, wordCount, smsInfo } from './_social.mjs';
import './_social.css';

const SAMPLE = `Our spring collection is here! \u{1F338}

Every piece is made from recycled cotton and built to last for years, not one season.

Shop now at https://example.com/spring and tell us your favourite.

#SpringCollection #SlowFashion @ourstudio`;

// [group, rows]. Row: { name, limit, counter, soft (a guideline, not a hard limit), fold (text shown before "more"), kind, hint }
const GROUPS = [
  ['X (Twitter)', [{ name: 'Post', limit: 280, counter: 'x', hint: 'weighted, links count 23' }, { name: 'Premium post', limit: 25000, counter: 'x' }]],
  ['Instagram', [{ name: 'Caption', limit: 2200, fold: 125, foldName: 'more' }, { name: 'Hashtags', limit: 30, kind: 'tags' }, { name: '@mentions', limit: 20, kind: 'mentions' }]],
  ['Facebook', [{ name: 'Post', limit: 63206 }, { name: 'Recommended length', limit: 80, soft: true, hint: 'short posts get more engagement' }]],
  ['LinkedIn', [{ name: 'Post', limit: 3000, fold: 210, foldName: 'see more' }, { name: 'Headline', limit: 220 }, { name: 'About section', limit: 2600 }]],
  ['Threads', [{ name: 'Post', limit: 500 }]],
  ['Bluesky', [{ name: 'Post', limit: 300, hint: 'graphemes' }]],
  ['Mastodon', [{ name: 'Post', limit: 500, counter: 'mastodon', hint: 'links count 23' }]],
  ['TikTok', [{ name: 'Caption', limit: 4000 }]],
  ['YouTube', [{ name: 'Title', limit: 100 }, { name: 'Description', limit: 5000 }]],
  ['Pinterest', [{ name: 'Pin title', limit: 100 }, { name: 'Pin description', limit: 500 }]],
  ['Google search', [{ name: 'Meta title', limit: 60, soft: true, hint: 'about 60, Google cuts by pixel width' }, { name: 'Meta description', limit: 160, soft: true, hint: 'about 160 on desktop' }]],
];

const flat = (s) => s.replace(/\s*\n\s*/g, ' ');
const tail = (s, n) => { s = flat(s); const g = graphemes(s); return g.length > n ? `...${g.slice(-n).map((x) => x.s).join('')}` : s; };
const head = (s, n) => { s = flat(s); const g = graphemes(s); return g.length > n ? `${g.slice(0, n).map((x) => x.s).join('')}...` : s; };

function meter(count, limit, cls) {
  return h('div', { class: `so-meter ${cls}`, role: 'meter', 'aria-valuenow': count, 'aria-valuemin': 0, 'aria-valuemax': limit }, h('div', { style: { width: `${Math.min(100, limit ? (count / limit) * 100 : 0)}%` } }));
}

function rowEl(text, r, found) {
  let count;
  if (r.kind === 'tags') count = found.tags.length;
  else if (r.kind === 'mentions') count = found.mentions.length;
  else count = r.counter ? countText(text, r.counter) : found.chars;
  const over = count > r.limit;
  const cls = over ? (r.soft ? 'warn' : 'bad') : count > r.limit * 0.9 ? 'warn' : '';
  const kids = [
    h('div', { class: 'so-row-name' }, r.name, r.hint ? h('small', {}, r.hint) : null),
    h('span', { class: `so-num ${over ? (r.soft ? 'warn' : 'bad') : ''}` }, `${fmt(count)} / ${fmt(r.limit)}`),
    meter(count, r.limit, cls),
  ];
  if (!r.kind && over) {
    const t = r.counter === 'x' ? text.normalize('NFC') : text;
    const at = cutIndex(t, r.limit, r.counter || 'graphemes');
    kids.push(h('div', { class: 'so-cut', 'data-cut': at }, tail(t.slice(0, at), 60), h('span', { class: 'so-mark', title: 'Cut here' }), h('span', { class: 'so-lost' }, head(t.slice(at), 60)),
      h('span', { class: 'so-fold' }, `  ${fmt(count - r.limit)} over`)));
  } else if (!r.kind && r.fold && found.chars > r.fold) {
    const at = cutIndex(text, r.fold);
    kids.push(h('div', { class: 'so-cut' }, h('span', { class: 'so-fold' }, `Shown before "${r.foldName}": `), tail(text.slice(0, at), 80), h('span', { class: 'so-mark fold', title: `"${r.foldName}" fold` }), h('span', { class: 'so-fold' }, `${r.foldName}`)));
  } else if (r.kind && over) kids.push(h('div', { class: 'so-row-note', style: { color: 'var(--err)' } }, `Remove ${count - r.limit}. Instagram may not post a caption with more than ${r.limit}.`));
  return h('div', { class: 'so-row', 'data-row': r.name, 'data-count': count, 'data-over': over ? '1' : '0' }, ...kids);
}

function smsGroup(text) {
  const s = smsInfo(text);
  const over = s.segments > 1;
  const cap = s.segments > 1 ? s.segments * s.part : s.single;
  const kids = [
    h('div', { class: 'so-row', 'data-row': 'SMS', 'data-count': s.units, 'data-over': over ? '1' : '0' },
      h('div', { class: 'so-row-name' }, `Text message (${s.encoding})`, h('small', {}, `${s.single} per message, ${s.part} per part when longer`)),
      h('span', { class: `so-num ${over ? 'warn' : ''}` }, `${fmt(s.units)} / ${fmt(cap)}`),
      meter(s.units, cap, over ? 'warn' : ''),
      h('div', { class: 'so-row-note', 'data-segments': s.segments }, s.segments === 0 ? 'Empty message.' : s.segments === 1 ? `Fits in 1 message, ${fmt(s.remaining)} left.` : `Sent as ${s.segments} messages joined together (billed as ${s.segments}).`)),
  ];
  if (s.encoding === 'UCS-2') {
    kids.push(h('div', { class: 'so-row-note' }, 'These characters are not in the GSM-7 alphabet, so the whole message uses UCS-2 (70 per message):'),
      h('div', { class: 'so-chips' }, s.nonGsm.slice(0, 40).map((c) => h('span', { class: 'so-chip', title: `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}` }, /\s/.test(c) ? `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}` : c))));
  } else if (s.units > s.single || /[\^{}\\[\]~|\u20AC\f]/.test(text)) kids.push(h('div', { class: 'so-row-note' }, 'Note: ^ { } [ ] ~ \\ | and the euro sign count as 2 in GSM-7.'));
  return h('section', { class: 'so-group', 'data-group': 'SMS' }, h('h4', {}, 'SMS'), ...kids);
}

export async function mount(root) {
  const stats = h('div', { class: 'stat-grid' });
  const found = h('div', { class: 'dv-col' });
  const groups = h('div', { class: 'so-groups' });
  const foundCard = card(found);
  const render = () => {
    const text = inp.value;
    const f = { chars: graphemeCount(text), tags: hashtags(text), mentions: mentions(text) };
    const urls = findUrls(text);
    stats.replaceChildren(stat('Characters', fmt(f.chars)), stat('X weighted', fmt(countText(text, 'x'))), stat('Words', fmt(wordCount(text))),
      stat('Hashtags', fmt(f.tags.length)), stat('Mentions', fmt(f.mentions.length)), stat('Links', fmt(urls.length)), stat('Lines', fmt(text ? text.split('\n').length : 0)));
    const chipRow = (label, items) => (items.length ? h('div', { class: 'dv-col', style: { gap: '6px' } }, h('div', { class: 'so-muted' }, label), h('div', { class: 'so-chips' }, items.map((x) => h('span', { class: 'so-chip' }, x)))) : null);
    const uniq = (a) => [...new Set(a)];
    found.replaceChildren(...[chipRow('Hashtags found', uniq(f.tags.map((x) => x.tag))), chipRow('Mentions found', uniq(f.mentions.map((x) => x.name))), chipRow('Links found', uniq(urls.map((x) => x.url)))].filter(Boolean));
    foundCard.hidden = !found.childElementCount;
    groups.replaceChildren(...GROUPS.map(([g, rows]) => h('section', { class: 'so-group', 'data-group': g }, h('h4', {}, g), rows.map((r) => rowEl(text, r, f)))), smsGroup(text));
  };
  const inp = textInput({ label: 'Your text', prose: true, short: true, value: SAMPLE, sample: SAMPLE, stats: false, onChange: debounce(render, 60), placeholder: 'Type or paste a post, caption, title or description...' });
  root.append(h('div', { class: 'tx' }, inp.el, stats, foundCard, groups,
    note('Limits change from time to time; these are the published limits at the time of writing. Most rows count characters as you see them (an emoji is 1). X uses its own weighted count, Mastodon counts every link as 23, and SMS counts GSM-7 or UCS-2 units. Your text never leaves your browser.')));
  render();
}
