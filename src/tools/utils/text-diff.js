import { h, segmented, download, errorMessage } from '../../ui.js';
import { textarea, stat, toolbar, loadTextFile } from './_utils-common.js';
import { diff, wordTokens, splitLines } from './_utils-diff.js';

/** Group line ops into hunks of equal lines and change blocks (dels + adds). */
function blocks(ops) {
  const out = [];
  for (const o of ops) {
    if (o.t === 'eq') {
      const last = out[out.length - 1];
      if (last && last.t === 'eq') last.items.push(o); else out.push({ t: 'eq', items: [o] });
    } else {
      let last = out[out.length - 1];
      if (!last || last.t !== 'chg') { last = { t: 'chg', dels: [], adds: [] }; out.push(last); }
      (o.t === 'del' ? last.dels : last.adds).push(o);
    }
  }
  return out;
}

/** Append a token, merging it into the previous <del>/<ins> (or text) of the same kind. */
function pushTok(arr, tag, text) {
  const last = arr[arr.length - 1];
  if (tag) {
    if (last instanceof Element && last.tagName.toLowerCase() === tag) last.append(text);
    else arr.push(h(tag, {}, text));
  } else if (typeof last === 'string') arr[arr.length - 1] = last + text;
  else arr.push(text);
}

/** Inline word-level highlighting between two lines. Returns [leftNodes, rightNodes]. */
function inline(a, b) {
  const ta = wordTokens(a);
  const tb = wordTokens(b);
  if (ta.length * tb.length > 4e6) return [[a], [b]];
  let ops;
  try { ops = diff(ta, tb, (x) => x, 2000); } catch { return [[a], [b]]; }
  const L = [];
  const R = [];
  for (const o of ops) {
    if (o.t === 'eq') { pushTok(L, null, ta[o.a]); pushTok(R, null, tb[o.b]); }
    else if (o.t === 'del') pushTok(L, 'del', ta[o.a]);
    else pushTok(R, 'ins', tb[o.b]);
  }
  return [L, R];
}

export async function mount(root) {
  const st = { mode: 'line', view: 'split', ignoreWs: false, ignoreCase: false };
  const left = textarea({ class: 'textarea ut-textarea-tall', placeholder: 'Original text...', 'aria-label': 'Original text' });
  const right = textarea({ class: 'textarea ut-textarea-tall', placeholder: 'Changed text...', 'aria-label': 'Changed text' });
  const statsEl = h('div', { class: 'stat-grid' });
  const out = h('div', {});
  const viewCtl = segmented([['split', 'Side by side'], ['unified', 'Unified']], st.view, (v) => { st.view = v; run(); });

  const lineKey = (s) => {
    let k = s;
    if (st.ignoreWs) k = k.replace(/\s+/g, ' ').trim();
    if (st.ignoreCase) k = k.toLowerCase();
    return k;
  };

  function run() {
    const A = left.value;
    const B = right.value;
    statsEl.replaceChildren();
    if (!A && !B) { out.replaceChildren(h('p', { class: 'muted' }, 'Paste two texts and press Compare.')); return; }
    try {
      if (st.mode === 'word') return runWords(A, B);
      const la = splitLines(A);
      const lb = splitLines(B);
      const ops = diff(la, lb, lineKey);
      const added = ops.filter((o) => o.t === 'add').length;
      const removed = ops.filter((o) => o.t === 'del').length;
      const same = ops.length - added - removed;
      statsEl.replaceChildren(stat('Lines added', `+${added}`), stat('Lines removed', `−${removed}`), stat('Unchanged', same),
        stat('Similarity', `${(la.length + lb.length ? (200 * same) / (la.length + lb.length) : 100).toFixed(1)}%`));
      if (!added && !removed) { out.replaceChildren(h('div', { class: 'ut-result' }, h('strong', {}, '✓ The texts are identical'), st.ignoreWs || st.ignoreCase ? h('span', { class: 'muted small' }, '(with the selected ignore options)') : null)); return; }
      const rows = [];
      const tr = (...cells) => rows.push(h('tr', {}, ...cells));
      for (const blk of blocks(ops)) {
        if (blk.t === 'eq') {
          for (const o of blk.items) {
            if (st.view === 'split') tr(h('td', { class: 'ut-ln' }, o.a + 1), h('td', {}, la[o.a]), h('td', { class: 'ut-ln' }, o.b + 1), h('td', {}, lb[o.b]));
            else tr(h('td', { class: 'ut-ln' }, o.a + 1), h('td', { class: 'ut-ln' }, o.b + 1), h('td', { class: 'ut-sign' }, ' '), h('td', {}, la[o.a]));
          }
          continue;
        }
        const n = Math.max(blk.dels.length, blk.adds.length);
        const pairs = [];
        for (let i = 0; i < n; i++) {
          const d = blk.dels[i];
          const a = blk.adds[i];
          pairs.push(d && a ? inline(la[d.a], lb[a.b]) : [d ? [la[d.a]] : null, a ? [lb[a.b]] : null]);
        }
        if (st.view === 'split') {
          for (let i = 0; i < n; i++) {
            const d = blk.dels[i];
            const a = blk.adds[i];
            tr(h('td', { class: 'ut-ln' + (d ? '' : ' ut-empty') }, d ? d.a + 1 : ''), h('td', { class: d ? 'ut-del' : 'ut-empty' }, d ? pairs[i][0] : ''),
              h('td', { class: 'ut-ln' + (a ? '' : ' ut-empty') }, a ? a.b + 1 : ''), h('td', { class: a ? 'ut-add' : 'ut-empty' }, a ? pairs[i][1] : ''));
          }
        } else {
          blk.dels.forEach((d, i) => tr(h('td', { class: 'ut-ln' }, d.a + 1), h('td', { class: 'ut-ln' }), h('td', { class: 'ut-sign ut-del' }, '−'), h('td', { class: 'ut-del' }, pairs[i][0])));
          blk.adds.forEach((a, i) => tr(h('td', { class: 'ut-ln' }), h('td', { class: 'ut-ln' }, a.b + 1), h('td', { class: 'ut-sign ut-add' }, '+'), h('td', { class: 'ut-add' }, pairs[i][1])));
        }
      }
      const cols = st.view === 'split'
        ? [h('col', { style: { width: '48px' } }), h('col', {}), h('col', { style: { width: '48px' } }), h('col', {})]
        : [h('col', { style: { width: '48px' } }), h('col', { style: { width: '48px' } }), h('col', { style: { width: '22px' } }), h('col', {})];
      out.replaceChildren(h('div', { class: 'ut-diff' }, h('table', {}, h('colgroup', {}, cols), h('tbody', {}, rows))));
      lastUnified = unifiedText(ops, la, lb);
    } catch (e) {
      out.replaceChildren(h('div', { class: 'status', 'data-kind': 'error' }, errorMessage(e)));
    }
  }

  let lastUnified = '';
  function unifiedText(ops, la, lb) {
    return ['--- original', '+++ changed', ...ops.map((o) => (o.t === 'eq' ? ` ${la[o.a]}` : o.t === 'del' ? `-${la[o.a]}` : `+${lb[o.b]}`))].join('\n') + '\n';
  }

  function runWords(A, B) {
    const ta = wordTokens(A);
    const tb = wordTokens(B);
    const key = (x) => { let k = x; if (st.ignoreWs && /^\s+$/.test(k)) k = ' '; if (st.ignoreCase) k = k.toLowerCase(); return k; };
    const ops = diff(ta, tb, key);
    const nodes = [];
    let added = 0;
    let removed = 0;
    for (const o of ops) {
      if (o.t === 'eq') pushTok(nodes, null, tb[o.b]);
      else if (o.t === 'del') { pushTok(nodes, 'del', ta[o.a]); if (/\S/.test(ta[o.a])) removed++; }
      else { pushTok(nodes, 'ins', tb[o.b]); if (/\S/.test(tb[o.b])) added++; }
    }
    const wa = ta.filter((t) => /\S/.test(t)).length;
    const wb = tb.filter((t) => /\S/.test(t)).length;
    statsEl.replaceChildren(stat('Words added', `+${added}`), stat('Words removed', `−${removed}`), stat('Words before', wa), stat('Words after', wb));
    out.replaceChildren(h('div', { class: 'ut-diff' }, h('div', { class: 'ut-words' }, nodes)));
    lastUnified = '';
  }

  const diffBtn = h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => { if (!lastUnified) run(); if (lastUnified) download(new Blob([lastUnified], { type: 'text/plain' }), 'changes.diff'); } }, 'Download .diff');
  const swap = () => { const t = left.value; left.value = right.value; right.value = t; run(); };

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'card stack' },
      toolbar(
        segmented([['line', 'Compare lines'], ['word', 'Compare words']], st.mode, (v) => { st.mode = v; viewCtl.hidden = v === 'word'; diffBtn.hidden = v === 'word'; run(); }),
        viewCtl,
        h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { st.ignoreWs = e.target.checked; run(); } }), 'Ignore whitespace'),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { st.ignoreCase = e.target.checked; run(); } }), 'Ignore case')),
      h('div', { class: 'ut-split' },
        h('div', { class: 'ut-col' }, toolbar(h('span', { class: 'field-label' }, 'Original'), h('span', { class: 'ut-spacer' }), loadTextFile('text/*,.txt,.md,.csv,.json,.js,.ts,.py,.html,.css,.xml,.yml,.yaml', (t) => { left.value = t; run(); }, 'Open')), left),
        h('div', { class: 'ut-col' }, toolbar(h('span', { class: 'field-label' }, 'Changed'), h('span', { class: 'ut-spacer' }), loadTextFile('text/*,.txt,.md,.csv,.json,.js,.ts,.py,.html,.css,.xml,.yml,.yaml', (t) => { right.value = t; run(); }, 'Open')), right)),
      toolbar(
        h('button', { type: 'button', class: 'btn btn-primary btn-lg', onclick: run }, 'Compare'),
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: swap }, '⇄ Swap'),
        h('span', { class: 'ut-spacer' }),
        diffBtn)),
    statsEl,
    out));
  out.replaceChildren(h('p', { class: 'muted' }, 'Paste two texts and press Compare.'));
}
