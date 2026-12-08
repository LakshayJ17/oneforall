// Text layout for the Text to Image tool (pure: takes a measure(text) → width callback).

let wordSeg = null;
/** Break opportunities: words keep their trailing spaces; scripts without spaces (CJK, Thai) break per segment. */
export function breakUnits(line) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter && /[฀-๿⺀-鿿가-힯぀-ヿ＀-￯]/.test(line)) {
    wordSeg ||= new Intl.Segmenter(undefined, { granularity: 'word' });
    const units = [];
    for (const s of wordSeg.segment(line)) {
      // Glue closing punctuation and spaces to the previous unit so lines never start with them.
      if (units.length && /^[\s\p{Pe}\p{Pf}\p{Po}]+$/u.test(s.segment) && !/^[\p{Ps}\p{Pi}]/u.test(s.segment)) units[units.length - 1] += s.segment; else units.push(s.segment);
    }
    return units;
  }
  return line.match(/\S+\s*|\s+/g) || [];
}

let graphSeg = null;
const graphemes = (s) => { if (typeof Intl !== 'undefined' && Intl.Segmenter) { graphSeg ||= new Intl.Segmenter(undefined, { granularity: 'grapheme' }); return [...graphSeg.segment(s)].map((x) => x.segment); } return [...s]; };

/** Wrap text to maxWidth. Explicit line breaks are kept; words wider than the box are split at grapheme boundaries. */
export function wrapText(measure, text, maxWidth) {
  const out = [];
  for (const para of String(text).replace(/\r\n?/g, '\n').split('\n')) {
    if (para.trim() === '') { out.push(''); continue; }
    let cur = '';
    for (let unit of breakUnits(para)) {
      if (measure((cur + unit).trimEnd()) <= maxWidth) { cur += unit; continue; }
      if (cur.trim() !== '') { out.push(cur.trimEnd()); cur = ''; }
      unit = unit.replace(/^\s+/, '');
      if (measure(unit.trimEnd()) <= maxWidth) { cur = unit; continue; }
      // A single unit wider than the box: split by grapheme.
      let piece = '';
      for (const g of graphemes(unit)) { if (piece && measure(piece + g) > maxWidth) { out.push(piece); piece = g; } else piece += g; }
      cur = piece;
    }
    if (cur.trim() !== '' || !out.length) out.push(cur.trimEnd());
  }
  return out;
}

/** Largest font size (px, between min and max) at which the wrapped text fits in the box. measureAt(size) → measure fn. */
export function fitFontSize(measureAt, text, boxW, boxH, lineHeight, { min = 12, max = 400 } = {}) {
  let lo = min, hi = max, best = min;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const lines = wrapText(measureAt(mid), text, boxW);
    const widest = Math.max(0, ...lines.map((l) => measureAt(mid)(l)));
    if (lines.length * mid * lineHeight <= boxH && widest <= boxW) { best = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return best;
}

/** First strongly-directional character decides the paragraph direction. */
export const isRtl = (s) => { const m = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]|[A-Za-zÀ-ɏͰ-ϿЀ-ӿ]/u.exec(s); return !!m && /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u.test(m[0]); };
