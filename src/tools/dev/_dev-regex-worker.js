// Runs a regex in a worker so a catastrophic-backtracking pattern can be killed by the page.
self.onmessage = (e) => {
  const { id, pattern, flags, text, replacement, doReplace, max = 5000 } = e.data;
  try {
    const re = new RegExp(pattern, flags);
    const matches = [];
    const global = re.global || re.sticky;
    if (global) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text)) && matches.length < max) {
        matches.push(pack(m));
        if (m[0] === '') re.lastIndex += re.unicode && text.codePointAt(re.lastIndex) > 0xffff ? 2 : 1;
        if (!re.global && re.sticky && m[0] === '') break;
      }
    } else {
      const m = re.exec(text);
      if (m) matches.push(pack(m));
    }
    let replaced = null;
    if (doReplace) replaced = text.replace(new RegExp(pattern, flags), replacement);
    self.postMessage({ id, matches, truncated: matches.length >= max, replaced });
  } catch (err) {
    self.postMessage({ id, error: err.message });
  }
};
function pack(m) {
  return {
    index: m.index,
    end: m.index + m[0].length,
    text: m[0],
    groups: m.slice(1).map((g) => (g === undefined ? null : g)),
    named: m.groups ? { ...m.groups } : null,
    indices: m.indices ? m.indices.map((x) => x || null) : null,
  };
}
