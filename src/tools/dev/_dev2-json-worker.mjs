// Parses JSON off the main thread and builds a flat node table for the virtual tree.
// Node arrays (parallel): parent, depth, kind (0 null,1 bool,2 num,3 str,4 arr,5 obj), key (string|index), value preview, childCount, firstChild, end (exclusive subtree end).
self.onmessage = async (e) => {
  const { id, text, file } = e.data;
  try {
    let src = text;
    if (file) src = await file.text();
    const t0 = performance.now();
    let root;
    try { root = JSON.parse(src); } catch (err) {
      const m = /position (\d+)/.exec(err.message);
      let where = '';
      if (m) { const p = Number(m[1]); const before = src.slice(0, p); where = ` (line ${before.split('\n').length}, column ${p - before.lastIndexOf('\n')})`; }
      // NDJSON fallback
      const lines = src.split('\n').filter((l) => l.trim());
      if (lines.length > 1) { try { root = lines.map((l) => JSON.parse(l)); } catch { throw new Error(`Invalid JSON${where}: ${err.message}`); } } else throw new Error(`Invalid JSON${where}: ${err.message}`);
    }
    const parseMs = performance.now() - t0;
    const keys = []; const kinds = []; const vals = []; const depths = []; const counts = []; const ends = []; const parents = [];
    const stats = { nodes: 0, objects: 0, arrays: 0, strings: 0, numbers: 0, bools: 0, nulls: 0, maxDepth: 0, keys: 0 };
    // iterative DFS so deep files don't overflow the stack
    const stack = [[root, null, 0, -1]];
    const fix = [];
    while (stack.length) {
      const top = stack.pop();
      if (top === 'END') { const i = fix.pop(); ends[i] = keys.length; continue; }
      const [v, k, d, p] = top;
      const i = keys.length;
      keys.push(k); depths.push(d); parents.push(p);
      if (d > stats.maxDepth) stats.maxDepth = d;
      stats.nodes++;
      if (v === null) { kinds.push(0); vals.push('null'); counts.push(0); ends.push(i + 1); stats.nulls++; } else if (typeof v === 'boolean') { kinds.push(1); vals.push(String(v)); counts.push(0); ends.push(i + 1); stats.bools++; } else if (typeof v === 'number') { kinds.push(2); vals.push(String(v)); counts.push(0); ends.push(i + 1); stats.numbers++; } else if (typeof v === 'string') { kinds.push(3); vals.push(v.length > 2000 ? `${v.slice(0, 2000)}...` : v); counts.push(0); ends.push(i + 1); stats.strings++; } else if (Array.isArray(v)) {
        kinds.push(4); vals.push(''); counts.push(v.length); ends.push(0); stats.arrays++;
        fix.push(i); stack.push('END');
        for (let j = v.length - 1; j >= 0; j--) stack.push([v[j], j, d + 1, i]);
      } else {
        const ks = Object.keys(v);
        kinds.push(5); vals.push(''); counts.push(ks.length); ends.push(0); stats.objects++; stats.keys += ks.length;
        fix.push(i); stack.push('END');
        for (let j = ks.length - 1; j >= 0; j--) stack.push([v[ks[j]], ks[j], d + 1, i]);
      }
    }
    self.postMessage({ id, ok: true, keys, kinds: Int8Array.from(kinds), vals, depths: Int32Array.from(depths), counts: Int32Array.from(counts), ends: Int32Array.from(ends), parents: Int32Array.from(parents), stats, parseMs, size: src.length, root: src.length < 30e6 ? root : undefined });
  } catch (err) { self.postMessage({ id, ok: false, error: err.message }); }
};
