// Word frequency, phrases, keyword density and readability scores (pure).

export const STOPWORDS = {
  en: 'a about above after again against all am an and any are aren as at be because been before being below between both but by can cannot could couldn did didn do does doesn doing don down during each few for from further had hadn has hasn have haven having he her here hers herself him himself his how i if in into is isn it its itself just let ll me more most mustn my myself no nor not now of off on once only or other ought our ours ourselves out over own re s same shan she should shouldn so some such t than that the their theirs them themselves then there these they this those through to too under until up ve very was wasn we were weren what when where which while who whom why will with won would wouldn you your yours yourself yourselves also d m o y ain',
  es: 'a al algo algunas algunos ante antes como con contra cual cuando de del desde donde durante e el ella ellas ellos en entre era eran es esa esas ese eso esos esta estaba estado estar estas este esto estos fue fueron ha han hasta hay la las le les lo los mas más me mi mis mucho muy nada ni no nos nosotros o os otra otro para pero poco por porque que qué quien se sea ser si sí sin sobre son su sus también te tiene todo todos tu tus un una uno unos y ya yo él',
  fr: 'à au aux avec ce ces cette dans de des du elle elles en et est été être eu il ils je la le les leur leurs lui ma mais me même mes moi mon ne nos notre nous on ont ou où par pas pour qu que qui sa se ses si son sont sur ta te tes toi ton tu un une vos votre vous y c d j l m n s t a ai as avait avoir ça cela comme donc plus sans tout tous très',
  de: 'aber alle als also am an auch auf aus bei bin bis bist da damit dann das dass dem den der des die dies diese dieser dieses doch dort du durch ein eine einem einen einer eines er es für hat hatte hatten hier ich ihm ihn ihr ihre im in ist ja kann kein keine man mehr mein mich mir mit nach nicht noch nun nur ob oder ohne sehr sein seine sich sie sind so über um und uns unser unter vom von vor war waren was wenn wer werden wie wieder wir wird zu zum zur',
  pt: 'a ao aos as à às com como da das de dela dele deles depois do dos e é ela elas ele eles em entre era essa esse esta está estão este eu foi foram há isso isto já lhe mais mas me mesmo meu minha muito na não nas nem no nos nós o os ou para pela pelas pelo pelos por qual quando que quem se sem ser seu seus só sua suas também te tem têm tu um uma você vocês',
  id: 'ada adalah agar akan aku anda antara apa atau bagi bahwa banyak beberapa belum bisa dalam dan dapat dari dengan di dia harus hingga ia ini itu jika juga kami kamu karena ke kepada kita lagi lain lebih maka mereka oleh pada para saat saja sangat saya sebagai sebuah sedang sehingga semua seperti serta sudah tapi telah tersebut tetapi tidak untuk yaitu yang',
  hi: 'और का की के को में से है हैं था थी थे पर यह वह ये वे एक ने कि भी तो ही हो इस उस जो कर या लिए साथ नहीं अपने कुछ जब तक तथा किया गया गई होता होती हुआ हुई रहा रही रहे सकता कोई अब मैं हम तुम आप',
};
const stopSets = {};
export function stopSet(langs = ['en']) {
  const key = langs.join(',');
  if (!stopSets[key]) stopSets[key] = new Set(langs.flatMap((l) => (STOPWORDS[l] || '').split(' ')));
  return stopSets[key];
}

const WORD_RE = /[\p{L}\p{N}\p{M}]+(?:['’\-‑][\p{L}\p{N}\p{M}]+)*/gu;
const NO_SPACE_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

/** Words in order. Uses Intl.Segmenter only where spaces do not separate words (Chinese, Japanese, Thai...). */
export function tokenize(text) {
  if (NO_SPACE_SCRIPT.test(text) && typeof Intl !== 'undefined' && Intl.Segmenter) {
    const seg = new Intl.Segmenter(undefined, { granularity: 'word' });
    const out = [];
    for (const s of seg.segment(text)) if (s.isWordLike) out.push(s.segment);
    return out;
  }
  return text.match(WORD_RE) || [];
}

/** Sentences (text only). Abbreviations like "Dr." or "e.g." and decimals do not end a sentence. */
const ABBR = /(?:\b(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|inc|ltd|co|no|fig|eq|approx|dept|est|gen|gov|capt|col|lt|sgt|rev|hon|mt|ave|blvd|rd|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|e\.g|i\.e|a\.m|p\.m|u\.s|u\.k)|\b[A-Za-z])\.$/i;
export function sentences(text) {
  const out = [];
  let buf = '';
  const parts = text.replace(/\r\n?/g, '\n').split(/(?<=[.!?…。！？]["'”’)\]]*)(?=\s)|\n{2,}|(?<=[。！？])/u);
  for (const p of parts) {
    if (p == null) continue;
    buf += p;
    const t = buf.trim();
    if (!t) { buf = ''; continue; }
    if (ABBR.test(t.replace(/["'”’)\]]+$/, '')) && !/\n\s*$/.test(buf)) continue; // keep going after an abbreviation
    if (/[\p{L}\p{N}]/u.test(t)) out.push(t);
    buf = '';
  }
  if (/[\p{L}\p{N}]/u.test(buf)) out.push(buf.trim());
  return out;
}

/* ------------------------------ syllables (English) ------------------------------ */

const SYL_FIX = { the: 1, people: 2, business: 2, every: 2, different: 3, evening: 2, area: 3, idea: 3, ideas: 3, real: 1, create: 2, created: 3, creates: 2, creating: 3, creation: 3, creative: 3, science: 2, sciences: 3, quiet: 2, poem: 2, poet: 2, poetry: 3, lion: 2, riot: 2, fuel: 2, cruel: 2, giant: 2, dial: 2, trial: 2, via: 2, video: 3, radio: 3, studio: 3, audio: 3, museum: 3, theater: 3, theatre: 3, reality: 4, really: 2, usually: 4, beautiful: 3, family: 3, average: 3, several: 3, interesting: 3, interest: 2, camera: 3, chocolate: 3, vegetable: 4, comfortable: 4, temperature: 4, something: 2, sometimes: 2, somewhere: 2, someone: 2, somewhat: 2, everyone: 3, everything: 3, everywhere: 3, everybody: 4, anyone: 3, anything: 3, anywhere: 3, therefore: 2, queue: 1, simile: 3, recipe: 3, apostrophe: 4, catastrophe: 4, hyperbole: 4, karaoke: 4, acne: 2, cafe: 2, fiance: 3, maybe: 2, forever: 3, whatever: 3, however: 3, whenever: 3, wherever: 3, moreover: 3, iron: 2, hour: 1, hours: 1, fire: 1, hire: 1, tired: 1, wednesday: 2, hundred: 2, sacred: 2, naked: 2, wicked: 2, hatred: 2, beloved: 3, ruin: 2, fluid: 2, genuine: 3, being: 2, italian: 3, million: 2, onion: 2, union: 2, opinion: 3, friend: 1, soldier: 2, soldiers: 2, friends: 1, friendly: 2, homework: 2, lifetime: 2, baseball: 2, software: 2, hardware: 2, statement: 2, sure: 1, pure: 1, cure: 1, were: 1, where: 1, there: 1, here: 1, are: 1, one: 1, once: 1, done: 1, gone: 1, none: 1, come: 1, some: 1, have: 1, give: 1, live: 1, love: 1, move: 1, eye: 1, eyes: 1, does: 1, goes: 1, shoes: 1, whole: 1, college: 2, knowledge: 2, language: 2, languages: 3, message: 2, village: 2, image: 2, images: 3, usage: 2, courage: 2, ocean: 2, special: 2, especially: 4, national: 3, natural: 3, general: 3, generally: 4, memory: 3, history: 3, factory: 3, victory: 3, category: 4, necessary: 4, library: 3, primary: 3, secondary: 4, military: 4, ordinary: 4, dictionary: 4, vocabulary: 5, january: 4, february: 4, restaurant: 3, favorite: 3, favourite: 3, separate: 3, desperate: 3, corporate: 3, accurate: 3, private: 2, climate: 2, senate: 2, pirate: 2, chocolates: 3, doing: 2, going: 2, poems: 2, lions: 2, fuels: 2, trials: 2, giants: 2, ideal: 3, cereal: 3, serial: 3, material: 4, materials: 4, period: 3, periods: 3, serious: 3, previous: 3, various: 3, curious: 3, obvious: 3, experience: 4, experienced: 4, society: 4, variety: 4, anxiety: 4, piano: 3, violin: 3, violence: 3, violent: 3, diamond: 2, diary: 3, quietly: 3, usual: 3, actual: 3, actually: 4, manual: 3, annual: 3, casual: 3, visual: 3, gradual: 3, situation: 4, influence: 3, fluent: 2, client: 2, clients: 2, audience: 3, convenient: 3, ingredient: 4, ingredients: 4, obedient: 4, orient: 3, neon: 2, theory: 3, theories: 3, geography: 4, geometry: 4, biology: 4, biography: 4, ok: 2, tv: 2, usa: 3, ie: 2, eg: 2, mr: 2, mrs: 2, dr: 2, vs: 2, etc: 4 };
export const SYL_FIX_KEYS = new Set(Object.keys(SYL_FIX));
const CONTRACTED = new Set(['didnt', 'couldnt', 'wouldnt', 'shouldnt', 'isnt', 'wasnt', 'doesnt', 'hasnt', 'hadnt', 'havent', 'neednt', 'mustnt', 'mightnt']);

/** Heuristic English syllable count (always ≥ 1 for a word with letters). About 9 in 10 dictionary words are exact. */
export function syllables(word) {
  let w = word.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (SYL_FIX[w] != null) return SYL_FIX[w];
  if (w.length <= 3) return 1;
  let n = 0;
  if (CONTRACTED.has(w)) { n += 1; w = w.slice(0, -2); }
  // Plural / possessive of a word we know.
  if (w.endsWith('s') && SYL_FIX[w.slice(0, -1)] != null && !/(?:[sxz]|[cs]h)es$/.test(w)) return SYL_FIX[w.slice(0, -1)];
  w = w.replace(/qu/g, 'q');
  // Silent "e" before a suffix: care-ful, hope-less, love-ly, move-ment.
  w = w.replace(/([^aeiou])e(ful|fully|less|lessly|ness)$/, '$1$2');
  if (w.length > 5) w = w.replace(/([^aeiou])ely$/, '$1ly');
  if (w.length > 6) w = w.replace(/([vtgcsz])e(ments?)$/, '$1$2');
  // Endings.
  if (/[aeiouy]les?$/.test(w)) w = w.replace(/es?$/, ''); // whale(s), mile(s), style(s)
  else if (/[^laeiouysxzcgh]es$/.test(w) || /(?<![sc])hes$/.test(w)) w = w.slice(0, -2); // makes, clothes (not boxes, wishes, ages)
  else if (/(?:[^aeiouytd]|[aeiou]y)ed$/.test(w)) w = w.slice(0, -2); // jumped, called (not wanted, needed)
  else if (/[^laeiouy]e$/.test(w)) w = w.slice(0, -1); // make, hope, office
  w = w.replace(/^y/, '');
  n += (w.match(/[aeiouy]{1,2}/g) || []).length;
  // Vowel pairs that are usually two syllables.
  if (/[^cts]ia/.test(w)) n += 1; // media, India, librarian (not special, initial, Asia)
  if (/[^tsgcnlx]io(?!u)/.test(w)) n += 1; // period, violin, biology (not nation, region, million, curious)
  if (/(?<!g)eo(?!u|n$|ns$)/.test(w)) n += 1; // neon, theory, geography handled via "g" exception below
  if (/geo(?:g|m|l|t)/.test(w)) n += 1; // geography, geometry, geology
  if (/[^gq]ua(?!r)/.test(w)) n += 1; // actual, manual, situation (not language, guard)
  if (/[^gq]uen/.test(w)) n += 1; // fluent, influence
  if (/iet/.test(w)) n += 1; // diet, society, variety
  if (/[^ctr]ien|[^f]rien/.test(w)) n += 1; // client, audience, orient (not ancient, patient, friend)
  if (/[^aeiou]ie(?:r|st)$/.test(w) && w.length > 5) n += 1; // happier, easiest
  if (/[^aeiou][eoyu]ing/.test(w)) n += 1; // being, going, flying, arguing
  if (/[cgtx]ious|[cg]eous/.test(w)) n -= 1; // delicious, gorgeous
  if (/(?:sm|thm)s?$/.test(w)) n += 1; // prism, tourism
  if (/^mc/.test(w)) n += 1;
  return Math.max(1, n);
}

/* ------------------------------ readability ------------------------------ */

const round = (x, d = 1) => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : 0);

/** Raw counts used by every formula (exported so tests can check them against hand counts). */
export function textCounts(text) {
  const words = tokenize(text);
  const sents = sentences(text);
  let syl = 0, complex = 0, poly = 0, letters = 0, chars = 0, longWords = 0;
  for (const w of words) {
    const s = syllables(w);
    syl += s;
    if (s >= 3) { poly++; // Gunning: ignore proper nouns, hyphenated compounds and -es/-ed/-ing endings that only reach 3 by suffix
      const stem = w.toLowerCase().replace(/(?:es|ed|ing)$/, '');
      if (!w.includes('-') && !/^\p{Lu}/u.test(w) && syllables(stem) >= 3) complex++; else if (!w.includes('-') && /^\p{Lu}/u.test(w) && false) complex++;
    }
    const l = (w.match(/\p{L}/gu) || []).length; letters += l;
    chars += (w.match(/[\p{L}\p{N}]/gu) || []).length;
    if (l > 6) longWords++;
  }
  return { words: words.length, sentences: Math.max(sents.length, words.length ? 1 : 0), syllables: syl, complexWords: complex, polysyllables: poly, letters, chars, longWords };
}

export function readability(text) {
  const c = textCounts(text);
  if (!c.words) return null;
  const W = c.words, S = c.sentences;
  const wps = W / S, spw = c.syllables / W;
  const fre = 206.835 - 1.015 * wps - 84.6 * spw;
  const fk = 0.39 * wps + 11.8 * spw - 15.59;
  const fog = 0.4 * (wps + 100 * (c.complexWords / W));
  const smog = 1.043 * Math.sqrt(c.polysyllables * (30 / S)) + 3.1291;
  const cli = 0.0588 * ((c.letters / W) * 100) - 0.296 * ((S / W) * 100) - 15.8;
  const ari = 4.71 * (c.chars / W) + 0.5 * wps - 21.43;
  const lix = wps + (c.longWords * 100) / W;
  const level = fre >= 90 ? 'Very easy (age 11)' : fre >= 80 ? 'Easy' : fre >= 70 ? 'Fairly easy' : fre >= 60 ? 'Plain English (age 13-15)' : fre >= 50 ? 'Fairly difficult' : fre >= 30 ? 'Difficult (college level)' : 'Very difficult (graduate level)';
  return { counts: c, fleschReadingEase: round(fre), fleschKincaidGrade: round(fk), gunningFog: round(fog), smog: round(smog), colemanLiau: round(cli), ari: round(ari), lix: round(lix), level,
    wordsPerSentence: round(wps), syllablesPerWord: round(spw, 2), averageGrade: round((fk + fog + smog + cli + ari) / 5) };
}

/* ------------------------------ frequency ------------------------------ */

/**
 * opts: { ignoreCase (default true), stopLangs: string[] | null, minLength, phraseSizes: [2,3], top, numbers (include number-only tokens) }
 * Returns { totalWords, uniqueWords, words: [{ term, count, pct }], phrases: { 2: [...], 3: [...] }, chars, charsNoSpaces, sentences, paragraphs, readingMinutes, speakingMinutes, longestWord, avgWordLength }
 */
export function analyze(text, o = {}) {
  const ignoreCase = o.ignoreCase !== false;
  const stops = o.stopLangs && o.stopLangs.length ? stopSet(o.stopLangs) : null;
  const minLen = Math.max(1, o.minLength | 0);
  const sizes = o.phraseSizes || [2, 3];
  const sentList = sentences(text);
  const counts = new Map();
  const phraseCounts = Object.fromEntries(sizes.map((n) => [n, new Map()]));
  let total = 0, letterSum = 0, longest = '';
  const distinct = new Set(); // every different word, stop words included (matches the Words total)
  const norm = (w) => { let k = w.normalize('NFC').replace(/’/g, "'"); if (ignoreCase) k = k.toLocaleLowerCase(); return k; };
  // Phrases never cross sentence boundaries.
  const units = sentList.length ? sentList : [text];
  for (const s of units) {
    const toks = tokenize(s).map(norm);
    for (const t of toks) {
      total++;
      const len = [...t].length; letterSum += len;
      if (len > [...longest].length) longest = t;
      distinct.add(t);
      if (len < minLen || (stops && stops.has(t.toLowerCase())) || (o.numbers === false && /^[\p{N}.,]+$/u.test(t))) continue;
      counts.set(t, (counts.get(t) || 0) + 1);
    }
    for (const n of sizes) {
      const m = phraseCounts[n];
      for (let i = 0; i + n <= toks.length; i++) {
        const gram = toks.slice(i, i + n);
        // Skip phrases that start or end with a stop word (they are rarely meaningful keywords).
        if (stops && (stops.has(gram[0].toLowerCase()) || stops.has(gram[n - 1].toLowerCase()))) continue;
        const key = gram.join(' ');
        m.set(key, (m.get(key) || 0) + 1);
      }
    }
  }
  const top = o.top || 0;
  const rank = (m, min = 1) => { let a = [...m].filter(([, c]) => c >= min).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)); if (top) a = a.slice(0, top); return a.map(([term, count]) => ({ term, count, pct: total ? Math.round((count / total) * 10000) / 100 : 0 })); };
  const paragraphs = text.split(/\n\s*\n+/).filter((p) => p.trim()).length;
  return {
    totalWords: total, uniqueWords: distinct.size, words: rank(counts),
    phrases: Object.fromEntries(sizes.map((n) => [n, rank(phraseCounts[n], 2)])),
    chars: [...text].length, charsNoSpaces: [...text.replace(/\s+/g, '')].length, sentences: sentList.length, paragraphs,
    readingMinutes: total / 238, speakingMinutes: total / 150, longestWord: longest, avgWordLength: total ? Math.round((letterSum / total) * 10) / 10 : 0,
  };
}

export function freqCsv(rows) {
  const cell = (s) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return `term,count,percent\r\n${rows.map((r) => `${cell(r.term)},${r.count},${r.pct}`).join('\r\n')}\r\n`;
}
