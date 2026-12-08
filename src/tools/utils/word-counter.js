import { h, field, select } from '../../ui.js';
import { textarea, stat, copyButton, loadTextFile, toolbar, debounce } from './_utils-common.js';

const STOP = new Set(('a an and are as at be but by for from has have he her his i if in into is it its me my no not of on or our she so than that the their them then there these they this to too us was we were what when where which who will with you your yours been being do does did done can could would should may might must shall just also about over under up down out more most some such only own same very s t don now any each few both all other off again further once here why how am').split(' '));

/** Count stats for a piece of text. Exported for tests. */
export function analyze(text) {
  const charsWithSpaces = [...text].length;
  const charsNoSpaces = [...text.replace(/\s/g, '')].length;
  let words = [];
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const seg = new Intl.Segmenter(undefined, { granularity: 'word' });
    for (const s of seg.segment(text)) if (s.isWordLike) words.push(s.segment);
  } else {
    words = text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || [];
  }
  let sentences = 0;
  if (text.trim()) {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      const seg = new Intl.Segmenter(undefined, { granularity: 'sentence' });
      for (const s of seg.segment(text)) if (/[\p{L}\p{N}]/u.test(s.segment)) sentences++;
    } else {
      sentences = (text.match(/[^.!?。！？]+[.!?。！？]+|[^.!?。！？]+$/g) || []).filter((s) => /[\p{L}\p{N}]/u.test(s)).length;
    }
  }
  const paragraphs = text.split(/\n\s*\n/).filter((p) => /\S/.test(p)).length;
  const lines = text ? text.split(/\r\n|\r|\n/).length : 0;
  const freq = new Map();
  for (const w of words) {
    const k = w.toLowerCase();
    if (k.length < 3 || STOP.has(k) || /^\d+$/.test(k)) continue;
    freq.set(k, (freq.get(k) || 0) + 1);
  }
  const keywords = [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12);
  const avgWord = words.length ? words.reduce((s, w) => s + [...w].length, 0) / words.length : 0;
  return {
    words: words.length,
    charsWithSpaces,
    charsNoSpaces,
    sentences,
    paragraphs,
    lines,
    keywords,
    avgWord,
    readingMin: words.length / 238, // average silent reading speed (wpm)
    speakingMin: words.length / 140, // average speaking pace (wpm)
  };
}

function fmtMinutes(m) {
  if (m <= 0) return '0 sec';
  const secs = Math.max(1, Math.round(m * 60));
  if (secs < 60) return `${secs} sec`;
  const mins = Math.floor(secs / 60);
  const rest = secs % 60;
  if (mins < 60) return rest ? `${mins} min ${rest} s` : `${mins} min`;
  return `${Math.floor(mins / 60)} h ${mins % 60} min`;
}

export async function mount(root) {
  const nf = new Intl.NumberFormat();
  const ta = textarea({ class: 'textarea prose ut-textarea-tall', placeholder: 'Type or paste your text here...', 'aria-label': 'Text to count' });
  const stats = h('div', { class: 'stat-grid' });
  const extra = h('div', { class: 'stack' });

  const update = () => {
    const r = analyze(ta.value);
    stats.replaceChildren(
      stat('Words', nf.format(r.words)),
      stat('Characters', nf.format(r.charsWithSpaces)),
      stat('Chars (no spaces)', nf.format(r.charsNoSpaces)),
      stat('Sentences', nf.format(r.sentences)),
      stat('Paragraphs', nf.format(r.paragraphs)),
      stat('Lines', nf.format(r.lines)),
      stat('Reading time', fmtMinutes(r.readingMin)),
      stat('Speaking time', fmtMinutes(r.speakingMin)),
    );
    extra.replaceChildren(
      h('div', { class: 'muted small' }, `Average word length: ${r.avgWord.toFixed(1)} characters · Reading time at 238 wpm, speaking at 140 wpm.`),
      h('div', { class: 'field-label' }, 'Top keywords'),
      r.keywords.length
        ? h('div', { class: 'ut-kw-list' }, r.keywords.map(([w, n]) => h('span', { class: 'pill' }, `${w} `, h('strong', {}, n), ` · ${((n / r.words) * 100).toFixed(1)}%`)))
        : h('div', { class: 'muted small' }, 'Keywords appear here as you type.'),
    );
  };
  ta.addEventListener('input', debounce(update, 80));
  update();

  root.append(h('div', { class: 'stack' },
    stats,
    h('div', { class: 'card stack' },
      toolbar(
        loadTextFile('.txt,.md,.csv,.html,.json,text/*', (t) => { ta.value = t; update(); }, 'Open text file'),
        copyButton(() => ta.value),
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { ta.value = ''; update(); ta.focus(); } }, 'Clear')),
      ta,
      extra)));
  ta.focus();
}
