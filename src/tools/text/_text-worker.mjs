// Background worker for heavy text jobs, so typing never freezes on large inputs.
import { sortLines, compareLists, runLineOp, REVERSE_MODES, repeatText } from './_text-lines.js';
import { applyRules, findMatches } from './_text-replace.js';
import { analyze, readability } from './_text-freq.js';
import { EXTRACTORS, customExtract, findPhones, summarize } from './_text-extract.js';
import { scan, clean, hiddenPayload } from './_text-unicode.js';

const OPS = {
  sortLines, compareLists, runLineOp, applyRules, findMatches, repeatText,
  reverse: (text, mode) => REVERSE_MODES[mode].run(text),
  analyze: (text, opts) => ({ ...analyze(text, opts), readability: opts.readability === false ? null : readability(text) }),
  async extract(text, type, opts = {}) {
    let list;
    if (type === 'phones') list = await findPhones(text, opts.country, opts.phoneFormat);
    else if (type === 'custom') list = customExtract(text, opts.pattern, opts.flags, opts.group | 0);
    else list = EXTRACTORS[type].find(text);
    return summarize(list, opts);
  },
  scan(text, opts) { const r = scan(text, opts); delete r._cps; delete r._kinds; return { ...r, payload: hiddenPayload(text) }; },
  clean,
  /** Find & replace across many files: [{ name, text }] → [{ name, text, total }] */
  replaceFiles: (files, rules) => files.map((f) => { const r = applyRules(f.text, rules); return { name: f.name, text: r.text, total: r.total, counts: r.counts }; }),
};

self.onmessage = async ({ data }) => {
  const { id, op, args } = data;
  try { self.postMessage({ id, result: await OPS[op](...args) }); } catch (e) { self.postMessage({ id, error: e && e.message ? e.message : String(e) }); }
};
