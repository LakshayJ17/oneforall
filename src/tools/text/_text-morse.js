// Morse code (ITU-R M.1677-1) - pure logic: translate both ways, build a timing schedule, synthesise a WAV.

export const MORSE = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--',
  N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--', '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...',
  ':': '---...', ';': '-.-.-.', '=': '-...-', '+': '.-.-.', '-': '-....-', _: '..--.-', '"': '.-..-.', $: '...-..-', '@': '.--.-.',
  // Common accented letters (ITU / widely used extensions)
  'À': '.--.-', 'Å': '.--.-', 'Ä': '.-.-', 'Æ': '.-.-', 'Ç': '-.-..', 'É': '..-..', 'È': '.-..-', 'Ñ': '--.--', 'Ö': '---.', 'Ø': '---.', 'Ü': '..--', 'ß': '...--..', 'Š': '----',
};
/** Prosigns: sent as one character with no gaps between the letters. Written <AR> in text. */
export const PROSIGNS = { AR: '.-.-.', AS: '.-...', BK: '-...-.-', BT: '-...-', CL: '-.-..-..', CT: '-.-.-', KA: '-.-.-', KN: '-.--.', SK: '...-.-', VA: '...-.-', SN: '...-.', VE: '...-.', SOS: '...---...', HH: '........', DO: '-..---', NJ: '-..---' };

const DECODE = {};
for (const [k, v] of Object.entries(MORSE)) if (!(v in DECODE)) DECODE[v] = k;
// Codes that only exist as prosigns decode to <XX>.
const PRO_DECODE = {};
for (const [k, v] of Object.entries(PROSIGNS)) if (!(v in DECODE) && !(v in PRO_DECODE)) PRO_DECODE[v] = `<${k}>`;

/** Text → Morse. Letters separated by a space, words by " / ", lines kept. Returns { morse, unknown: string[] }. */
export function encodeMorse(text) {
  const unknown = new Set();
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n').map((line) => line.trim().split(/\s+/).filter(Boolean).map((word) => {
    const out = [];
    const re = /<([A-Za-z]{2,3})>|([\s\S])/gu;
    let m;
    while ((m = re.exec(word))) {
      if (m[1]) {
        const p = m[1].toUpperCase();
        if (PROSIGNS[p]) out.push(PROSIGNS[p]);
        else out.push(p.split('').map((c) => MORSE[c] || '').join('')); // any letter group run together
        continue;
      }
      const ch = m[2];
      let code = MORSE[ch] || MORSE[ch.toUpperCase()];
      if (!code) { // strip accents: "é" → É handled above; others fall back to the base letter
        const base = ch.normalize('NFD').replace(/\p{M}+/gu, '').toUpperCase();
        code = base.length === 1 ? MORSE[base] : base.split('').map((c) => MORSE[c]).every(Boolean) ? base.split('').map((c) => MORSE[c]).join(' ') : null;
      }
      if (code) out.push(code); else unknown.add(ch);
    }
    return out.join(' ');
  }).filter(Boolean).join(' / '));
  return { morse: lines.join('\n'), unknown: [...unknown] };
}

/** Morse → text. Accepts . · • * for dots, - - - _ for dashes, spaces between letters, "/" or "|" or 3+ spaces between words. */
export function decodeMorse(morse) {
  const unknown = [];
  const text = String(morse).replace(/\r\n?/g, '\n').split('\n').map((line) => {
    const norm = line.replace(/[·•*∙]/g, '.').replace(/[–—_−‐‑]/g, '-').replace(/\s*[/|\\]\s*/g, ' / ').replace(/ {3,}|\t+/g, ' / ');
    return norm.trim().split(/\s*\/\s*/).filter((w) => w !== '').map((word) => word.trim().split(/\s+/).map((code) => {
      if (!/^[.-]+$/.test(code)) { unknown.push(code); return '�'; }
      const ch = DECODE[code] || PRO_DECODE[code];
      if (!ch) { unknown.push(code); return '�'; }
      return ch;
    }).join('')).join(' ');
  }).join('\n');
  return { text, unknown };
}

/** True if the input looks like Morse rather than plain text. */
export const looksLikeMorse = (s) => /[.\-·•–—_]/.test(s) && /^[\s./|\\\-·•*∙–—_−]+$/.test(s.trim());

/**
 * Timing. Standard word PARIS = 50 units, so one unit = 1.2 / wpm seconds.
 * Farnsworth: characters are sent at `wpm`, but gaps are stretched so the overall speed is `farnsworth` wpm (ARRL formula).
 * Returns { unit, charGap, wordGap } in seconds.
 */
export function timing(wpm = 20, farnsworth = 0) {
  const c = Math.max(1, wpm);
  const unit = 1.2 / c;
  const s = farnsworth && farnsworth < c ? Math.max(1, farnsworth) : c;
  if (s >= c) return { unit, charGap: 3 * unit, wordGap: 7 * unit };
  const ta = (60 * c - 37.2 * s) / (s * c); // total gap time per PARIS word
  return { unit, charGap: (3 * ta) / 19, wordGap: (7 * ta) / 19 };
}

/** Schedule of tones for a Morse string: { tones: [{ t, d }], duration } (seconds). Line breaks count as word gaps. */
export function schedule(morse, { wpm = 20, farnsworth = 0 } = {}) {
  const { unit, charGap, wordGap } = timing(wpm, farnsworth);
  const tones = [];
  let t = 0;
  const words = String(morse).replace(/\n+/g, ' / ').split('/').map((w) => w.trim().split(/\s+/).filter((c) => /^[.-]+$/.test(c))).filter((w) => w.length);
  words.forEach((word, wi) => {
    if (wi) t += wordGap;
    word.forEach((code, ci) => {
      if (ci) t += charGap;
      [...code].forEach((sym, si) => {
        if (si) t += unit;
        const d = sym === '.' ? unit : 3 * unit;
        tones.push({ t, d });
        t += d;
      });
    });
  });
  return { tones, duration: t, unit };
}

/** 16-bit mono PCM WAV of a schedule. Tones get short raised-cosine ramps to avoid clicks. */
export function morseWav(morse, { wpm = 20, farnsworth = 0, freq = 600, volume = 0.8, sampleRate = 22050, tail = 0.15 } = {}) {
  const { tones, duration } = schedule(morse, { wpm, farnsworth });
  const n = Math.ceil((duration + tail) * sampleRate);
  const pcm = new Int16Array(n);
  const ramp = Math.min(0.005, (1.2 / wpm) / 4);
  const rs = Math.max(1, Math.round(ramp * sampleRate));
  const w = (2 * Math.PI * freq) / sampleRate;
  for (const { t, d } of tones) {
    const start = Math.round(t * sampleRate), len = Math.round(d * sampleRate);
    for (let i = 0; i < len && start + i < n; i++) {
      let env = 1;
      if (i < rs) env = 0.5 - 0.5 * Math.cos((Math.PI * i) / rs); else if (i >= len - rs) env = 0.5 - 0.5 * Math.cos((Math.PI * (len - i)) / rs);
      pcm[start + i] = Math.round(Math.sin(w * i) * env * volume * 32767);
    }
  }
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
  new Int16Array(buf, 44).set(pcm);
  return { bytes: new Uint8Array(buf), duration: duration + tail, toneDuration: duration };
}
