// Subject line analysis for the Email Subject Line Tester. Pure functions, every rule visible here.
import { SPAM_TERMS, URGENCY_TERMS } from './_email-data.js';

const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('en', { granularity: 'grapheme' }) : null;
export const graphemes = (s) => (seg ? [...seg.segment(s)].map((x) => x.segment) : [...s]);
const isEmoji = (g) => /\p{Extended_Pictographic}/u.test(g) || /\p{Regional_Indicator}/u.test(g);
export const MOBILE_CHARS = 38;
export const DESKTOP_CHARS = 65;

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const termRx = (t) => new RegExp(`(?<![\\p{L}\\p{N}])${esc(t).replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, 'giu');
const SPAM_RX = SPAM_TERMS.map((t) => [t, termRx(t)]);
const URG_RX = URGENCY_TERMS.map((t) => [t, termRx(t)]);

/** Find terms in text: longest non-overlapping matches. Returns [{ term, start, end, text }]. */
export function findTerms(text, list) {
  const hits = [];
  for (const [term, rx] of list) { rx.lastIndex = 0; let m; while ((m = rx.exec(text))) hits.push({ term, start: m.index, end: m.index + m[0].length, text: m[0] }); }
  hits.sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start);
  const kept = [];
  for (const x of hits) if (!kept.some((k) => x.start < k.end && k.start < x.end)) kept.push(x);
  return kept.sort((a, b) => a.start - b.start);
}
export const spamHits = (t) => findTerms(t, SPAM_RX);
export const urgencyHits = (t) => findTerms(t, URG_RX);

const TOKEN_RX = /\{\{\s*[\w.]+\s*\}\}|\{\s*[\w.]+\s*\}|\*\|[A-Z0-9_]+\|\*|%%?[A-Z][A-Z0-9_]*%%?|\[\s*(?:first[ _]?name|last[ _]?name|name|fname|company)\s*\]/gi;
export const tokens = (s) => s.match(TOKEN_RX) || [];
export const fillTokens = (s, name = 'Alex') => s.replace(TOKEN_RX, (t) => (/company/i.test(t) ? 'Acme' : /last/i.test(t) ? 'Morgan' : name));

/**
 * Analyse one subject. Returns { score, grade, checks, stats, spam, urgency, caps }.
 * check: { id, kind: pass|warn|fail|info, title, detail, pts (points taken off) }
 */
export function analyse(subject, { preheader = '', sender = '' } = {}) {
  const s = String(subject || '');
  const trimmed = s.trim();
  const checks = [];
  const add = (id, kind, title, detail, pts = 0) => checks.push({ id, kind, title, detail, pts });
  const g = graphemes(trimmed);
  const chars = g.length;
  const words = (trimmed.match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu) || []);
  const emoji = g.filter(isEmoji).length;
  const letters = trimmed.replace(/[^\p{L}]/gu, '');
  const stats = { chars, words: words.length, emoji };
  if (!trimmed) return { score: 0, grade: 'empty', checks: [], stats, spam: [], urgency: [], caps: [] };

  // 1. Length
  if (chars < 10) add('length', 'fail', `Very short (${chars} characters)`, 'Under 10 characters rarely tells readers enough to open. Aim for about 30–50.', 12);
  else if (chars < 20) add('length', 'warn', `Short (${chars} characters)`, 'Short subjects can work, but 30–50 characters usually gives enough context.', 4);
  else if (chars <= 50) add('length', 'pass', `Good length (${chars} characters)`, 'Within the 20–50 character range that suits most inboxes.');
  else add('length', 'warn', `Long (${chars} characters)`, 'Over 50 characters. Put the most important words first.', 3);

  // 2. Words
  const wc = words.length;
  if (wc >= 3 && wc <= 9) add('words', 'pass', `${wc} words`, 'Three to nine words is easy to take in at a glance.');
  else if (wc >= 15) add('words', 'fail', `${wc} words`, 'Fifteen or more words is a sentence, not a subject line. Cut it down.', 8);
  else add('words', 'warn', `${wc} word${wc === 1 ? '' : 's'}`, wc < 3 ? 'One or two words may not say enough about the email.' : 'Ten or more words is getting long; try to trim.', 3);

  // 3. Mobile / desktop truncation
  const mobileCut = g.slice(0, MOBILE_CHARS).join('');
  if (chars <= MOBILE_CHARS) add('mobile', 'pass', 'Fits on phones', `Phones show roughly the first ${MOBILE_CHARS} characters, so the whole subject is visible.`);
  else add('mobile', 'warn', 'Cut off on phones', `Phones show roughly the first ${MOBILE_CHARS} characters: "${mobileCut.trim()}…"`, chars > 50 ? 5 : 3);
  if (chars <= 60) add('desktop', 'pass', 'Fits on desktop', 'Desktop inboxes show about 60–70 characters, depending on window width.');
  else if (chars <= 70) add('desktop', 'warn', 'May be cut off on desktop', 'Desktop inboxes show about 60–70 characters; the end may be hidden in narrower windows.', 4);
  else add('desktop', 'fail', 'Cut off on desktop', `Desktop inboxes show about 60–70 characters. Everything after "${g.slice(0, DESKTOP_CHARS).join('').trim()}" is likely hidden.`, 10);

  // 4. ALL CAPS
  const capsWords = words.filter((w) => { const l = w.replace(/[^\p{L}]/gu, ''); return l.length >= 4 && l === l.toUpperCase() && l !== l.toLowerCase(); });
  const allCaps = letters.length >= 6 && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
  if (allCaps) add('caps', 'fail', 'Written in capitals', 'A subject in ALL CAPS reads as shouting and is a classic spam signal.', 20);
  else if (capsWords.length >= 2) add('caps', 'fail', `${capsWords.length} words in capitals`, `${capsWords.join(', ')}: more than one shouted word looks like spam.`, 15);
  else if (capsWords.length === 1) add('caps', 'warn', 'One word in capitals', `"${capsWords[0]}" stands out. Fine for an acronym; otherwise use normal case.`, 5);
  else add('caps', 'pass', 'No shouting', 'No words in ALL CAPS (short acronyms like FAQ are ignored).');

  // 5. Punctuation
  const bangs = (trimmed.match(/!/g) || []).length;
  const qs = (trimmed.match(/\?/g) || []).length;
  const repeated = /[!?]{2,}/.test(trimmed);
  const symbols = /([*#$€£%~^])\1{1,}|[*#~^]{2,}/.test(trimmed);
  if (repeated) add('punct', 'fail', 'Repeated punctuation', 'Marks like "!!", "???" or "?!" look pushy and are a common spam signal.', 12);
  else if (bangs >= 2) add('punct', 'warn', `${bangs} exclamation marks`, 'More than one exclamation mark feels pushy. Keep it to one at most.', 5);
  else if (symbols) add('punct', 'warn', 'Repeated symbols', 'Runs of symbols such as "***" or "$$" look like spam.', 5);
  else if (bangs === 1) add('punct', 'pass', 'One exclamation mark', 'One is fine; more starts to feel pushy.');
  else add('punct', 'pass', 'Calm punctuation', 'No repeated or excessive punctuation.');

  // 6. Spam words (subject + preview text)
  const spam = spamHits(trimmed);
  const preSpam = spamHits(String(preheader || ''));
  const allSpam = [...spam, ...preSpam];
  const spamList = [...new Set(allSpam.map((x) => x.text.toLowerCase()))];
  if (!allSpam.length) add('spam', 'pass', 'No common spam phrases', 'None of the ~190 phrases on our list were found.');
  else if (allSpam.length === 1) add('spam', 'warn', `1 spam-like phrase: "${spamList[0]}"`, 'One phrase on its own rarely sends an email to spam, but it adds to the filter score. Consider rewording.', 10);
  else add('spam', 'fail', `${allSpam.length} spam-like phrases`, `${spamList.map((x) => `"${x}"`).join(', ')}. Several of these together raise spam-filter scores.`, Math.min(30, 12 + 6 * (allSpam.length - 1)));

  // 7. Urgency (not counted again if the same words were already counted as spam)
  const urg = urgencyHits(trimmed);
  const urgExtra = urg.filter((u) => !spam.some((x) => u.start < x.end && x.start < u.end));
  if (urg.length >= 2) add('urgency', 'fail', `${urg.length} urgency words`, `${[...new Set(urg.map((x) => x.text.toLowerCase()))].join(', ')}. Piling on pressure makes readers suspicious.`, urgExtra.length ? 10 : 4);
  else if (urg.length === 1) add('urgency', 'warn', `Urgency word: "${urg[0].text}"`, 'A real deadline is fine; use urgency sparingly so it stays believable.', urgExtra.length ? 3 : 0);
  else add('urgency', 'pass', 'No pressure words', 'No urgency words like "now", "hurry" or "last chance".');

  // 8. Emoji
  if (emoji === 0) add('emoji', 'info', 'No emoji', 'Optional. One relevant emoji can help a subject stand out; many look spammy.');
  else if (emoji === 1) add('emoji', 'pass', '1 emoji', 'One emoji is fine. Check it is not the only thing that carries the meaning, since some apps show it as a box.');
  else if (emoji === 2) add('emoji', 'warn', '2 emoji', 'Two is starting to look busy. Consider keeping one.', 4);
  else add('emoji', 'fail', `${emoji} emoji`, 'Three or more emoji look like spam and some apps show them as empty boxes.', 10);

  // 9. Personalisation tokens
  const tks = tokens(trimmed);
  const broken = /[{}]|\*\||\|\*/.test(trimmed.replace(TOKEN_RX, ''));
  if (broken) add('tokens', 'fail', 'Broken merge tag', 'There is an unmatched {, }, *| or % — readers may see the raw tag instead of their name.', 10);
  else if (tks.length) add('tokens', 'pass', `Personalised (${tks.join(', ')})`, 'Make sure your email tool fills this in, and has a fallback for contacts without a name. The previews show "Alex".');
  else add('tokens', 'info', 'Not personalised', 'Optional. A merge tag like {first_name} can lift opens when your list has good name data.');

  // 10. Numbers and question form (informational)
  if (/\p{N}/u.test(trimmed)) add('numbers', 'pass', 'Contains a number', 'Specific numbers ("5 tips", "20% off", "3 days") catch the eye.');
  else add('numbers', 'info', 'No numbers', 'Optional. A specific number can make a subject more concrete.');
  if (/\?\s*$/.test(trimmed) && !repeated) add('question', 'pass', 'Asked as a question', 'Questions can invite curiosity — make sure the email answers it.');
  else add('question', 'info', 'Not a question', 'Optional. Questions can work well for some messages.');

  // 11. Fake reply / forward
  if (/^(re|fw|fwd|aw|sv|wg|tr|rv)\s*(\[\d+\])?\s*:/i.test(trimmed)) add('fake', 'fail', 'Looks like a reply or forward', 'Starting with "RE:" or "FWD:" when the email is not a reply misleads readers; filters and laws like CAN-SPAM treat misleading subjects as deceptive.', 20);
  else add('fake', 'pass', 'No fake RE:/FWD:', 'The subject does not pretend to be a reply or forward.');

  // 12. Spacing
  if (s !== trimmed || /\s{2,}/.test(trimmed)) add('spacing', 'warn', 'Extra spaces', 'Leading, trailing or double spaces look careless.', 2);

  // 13. Preview text
  const pre = String(preheader || '').trim();
  if (!pre) add('preheader', 'info', 'No preview text', 'Without it, inboxes show the first line of your email (often "View in browser"). Add 40–100 characters that build on the subject.');
  else {
    const pl = graphemes(pre).length;
    if (pre.toLowerCase() === trimmed.toLowerCase()) add('preheader', 'warn', 'Preview text repeats the subject', 'Use the preview text to add something new rather than repeat the subject.', 3);
    else if (pl < 30) add('preheader', 'warn', `Short preview text (${pl} characters)`, 'Inboxes will fill the rest with the start of the email. Aim for 40–100 characters.', 2);
    else if (pl > 140) add('preheader', 'warn', `Long preview text (${pl} characters)`, 'Most inboxes show 40–140 characters of preview text; the rest is hidden.', 1);
    else add('preheader', 'pass', `Preview text: ${pl} characters`, 'A good length to complement the subject.');
  }

  // 14. Sender name
  const snd = String(sender || '').trim();
  if (snd) {
    const sl = graphemes(snd).length;
    if (/no-?reply|do-?not-?reply/i.test(snd)) add('sender', 'warn', 'Sender name says "no reply"', 'People are more likely to open mail from a person or a brand they recognise, and to trust one they can reply to.', 4);
    else if (sl > 25) add('sender', 'warn', `Long sender name (${sl} characters)`, 'Phones show about 20–25 characters of the sender name.', 2);
    else if (snd.length >= 6 && snd === snd.toUpperCase() && snd !== snd.toLowerCase()) add('sender', 'warn', 'Sender name in capitals', 'Use normal capitalisation for the sender name.', 2);
    else add('sender', 'pass', 'Sender name looks fine', `"${snd}" fits in inbox lists.`);
  }

  const score = Math.max(0, Math.min(100, 100 - checks.reduce((n, c) => n + c.pts, 0)));
  const failed = checks.some((c) => c.kind === 'fail');
  const grade = score >= 80 && !failed ? 'good' : score >= 60 ? 'fair' : 'poor';
  return { score, grade, checks, stats, spam, urgency: urg, caps: capsWords };
}
