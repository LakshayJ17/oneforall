// File Splitter & Joiner. Parts are Blob slices of the original file (nothing is copied into memory),
// so files larger than 4 GB work. A JSON manifest with SHA-256 checksums lets the joiner verify the result.
import { h, field, select, numberInput, checkbox, segmented, dropzone, results, createStatus, errorMessage, formatBytes, button } from '../../ui.js';
import { sha256Blob, natCompare, table, put } from '../docs/_files-common.js';

const UNITS = { KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3 };
export const MAX_PARTS = 5000;

/** Plan part boundaries. Returns [{ start, end }]. */
export function planParts(size, { mode, partSize, count }) {
  if (!(size > 0)) throw new Error('The file is empty, so there is nothing to split.');
  let step;
  if (mode === 'count') {
    if (!Number.isInteger(count) || count < 2) throw new Error('Enter a number of parts (2 or more).');
    if (count > size) throw new Error(`A ${size}-byte file cannot be split into ${count} parts.`);
    step = Math.ceil(size / count);
  } else {
    if (!(partSize >= 1)) throw new Error('Enter a part size greater than zero.');
    step = Math.floor(partSize);
    if (step >= size) throw new Error(`The part size (${formatBytes(step)}) is not smaller than the file (${formatBytes(size)}).`);
  }
  const parts = [];
  for (let o = 0; o < size; o += step) parts.push({ start: o, end: Math.min(size, o + step) });
  if (parts.length > MAX_PARTS) throw new Error(`That would create ${parts.length.toLocaleString()} parts. Choose a larger part size (limit ${MAX_PARTS.toLocaleString()} parts).`);
  return parts;
}
export const partName = (name, i, total) => `${name}.${String(i + 1).padStart(Math.max(3, String(total).length), '0')}`;

/** Order parts by their numeric suffix; returns { ordered, base, missing[], dupes[] }. */
export function orderParts(files) {
  const info = files.map((f) => { const m = /^(.*)\.(\d{2,6})$/.exec(f.name) || /^(.*?)[._-]?part[._-]?(\d+)(\.[^.]*)?$/i.exec(f.name); return { f, base: m ? m[1] + (m[3] || '') : null, n: m ? parseInt(m[2], 10) : null }; });
  const numbered = info.filter((x) => x.n != null);
  if (numbered.length !== info.length) {
    return { ordered: [...files].sort((a, b) => natCompare(a.name, b.name)), base: null, missing: [], dupes: [], numbered: false };
  }
  numbered.sort((a, b) => a.n - b.n);
  const bases = [...new Set(numbered.map((x) => x.base))];
  const missing = []; const dupes = [];
  const first = numbered[0].n;
  const seen = new Set();
  for (const x of numbered) { if (seen.has(x.n)) dupes.push(x.n); seen.add(x.n); }
  for (let n = first; n <= numbered[numbered.length - 1].n; n++) if (!seen.has(n)) missing.push(n);
  if (first > 1) for (let n = 1; n < first; n++) missing.unshift(n);
  return { ordered: numbered.map((x) => x.f), base: bases.length === 1 ? bases[0] : null, missing: [...new Set(missing)].sort((a, b) => a - b), dupes, numbered: true, mixed: bases.length > 1 };
}

export async function mount(root) {
  let mode = 'split';
  const body = h('div', {});
  const head = h('div', { class: 'fx-row' }, segmented([['split', 'Split a file'], ['join', 'Join parts']], mode, (v) => { mode = v; render(); }));
  root.append(h('div', { class: 'fx-wrap' }, head, body));

  function render() { if (mode === 'split') renderSplit(); else renderJoin(); }

  /* ---------------- Split ---------------- */
  function renderSplit() {
    const status = createStatus();
    const o = { by: 'size', size: 100, unit: 'MB', count: 4, hash: true };
    let file = null;
    const work = h('div', {});
    const drop = dropzone({ label: 'Choose a file to split', hint: 'Any file type and size. Parts are created on your device, nothing is uploaded.', onFiles: ([f]) => { file = f; show(); } });
    const show = () => {
      if (!file) { put(work, drop); return; }
      const plan = h('p', { class: 'note' });
      const upd = () => {
        try {
          const parts = planParts(file.size, { mode: o.by, partSize: o.size * UNITS[o.unit], count: Math.floor(o.count) });
          plan.className = 'note';
          plan.textContent = `${parts.length.toLocaleString()} parts of up to ${formatBytes(parts[0].end - parts[0].start)} each (last part ${formatBytes(parts[parts.length - 1].end - parts[parts.length - 1].start)}).`;
          runBtn.disabled = false;
        } catch (e) { plan.className = 'note warn'; plan.textContent = e.message; runBtn.disabled = true; }
      };
      const sizeRow = h('div', { class: 'row' },
        field('Part size', numberInput(o.size, { min: 1, step: 1, onChange: (v) => { o.size = v; upd(); } })),
        field('Unit', select(Object.keys(UNITS), o.unit, (v) => { o.unit = v; upd(); })));
      const countRow = field('Number of parts', numberInput(o.count, { min: 2, max: MAX_PARTS, step: 1, onChange: (v) => { o.count = v; upd(); } }));
      const optBox = h('div', { class: 'stack' });
      const paint = () => put(optBox, o.by === 'size' ? sizeRow : countRow);
      const runBtn = button('Split file', run, { iconName: 'Scissors' });
      const out = h('div', {});
      put(work, h('div', { class: 'fx-cols' },
        h('div', { class: 'fx-panel' }, h('h3', {}, 'File'), h('p', {}, h('strong', {}, file.name), ` · ${formatBytes(file.size)}`),
          button('Change file', () => { file = null; show(); }, { variant: 'ghost', iconName: 'RefreshCw' })),
        h('div', { class: 'fx-panel stack' },
          field('Split by', segmented([['size', 'Part size'], ['count', 'Number of parts']], o.by, (v) => { o.by = v; paint(); upd(); })),
          optBox,
          checkbox('Add a checksum manifest (SHA-256) so the parts can be verified when joined', o.hash, (v) => { o.hash = v; }),
          plan, h('div', { class: 'run-row' }, runBtn), status.el)), out);
      paint(); upd();

      async function run() {
        runBtn.disabled = true; out.replaceChildren();
        try {
          const parts = planParts(file.size, { mode: o.by, partSize: o.size * UNITS[o.unit], count: Math.floor(o.count) });
          const items = parts.map((p, i) => ({ name: partName(file.name, i, parts.length), blob: file.slice(p.start, p.end, 'application/octet-stream'), preview: false }));
          if (o.hash) {
            const manifest = { format: 'oneforall-split/1', name: file.name, size: file.size, type: file.type || '', created: new Date().toISOString(), sha256: '', parts: [] };
            let done = 0;
            for (const it of items) {
              status.busy(`Computing checksums... part ${manifest.parts.length + 1} of ${items.length}`, done / (file.size * 2));
              const hx = await sha256Blob(it.blob, (p) => status.progress((done + it.blob.size * p) / (file.size * 2)));
              manifest.parts.push({ name: it.name, size: it.blob.size, sha256: hx });
              done += it.blob.size;
            }
            status.busy('Computing checksum of the whole file...', 0.5);
            manifest.sha256 = await sha256Blob(file, (p) => status.progress(0.5 + p / 2));
            items.push({ name: `${file.name}.manifest.json`, blob: new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' }), note: 'checksums for the joiner', preview: false });
          }
          status.clear();
          put(out, results(items, { zipName: `${file.name}-parts.zip`, title: `${parts.length} parts ready` }),
            h('p', { class: 'note' }, 'To rebuild the file, use "Join parts" here, or on a computer: ', h('code', {}, `cat "${file.name}".0* > "${file.name}"`), ' (macOS/Linux) or ', h('code', {}, `copy /b "${file.name}.001"+"${file.name}.002"+... "${file.name}"`), ' (Windows).'));
        } catch (e) { status.error(errorMessage(e)); } finally { runBtn.disabled = false; }
      }
    };
    put(body, work);
    show();
  }

  /* ---------------- Join ---------------- */
  function renderJoin() {
    const status = createStatus();
    let files = [];
    const work = h('div', {});
    const drop = dropzone({ multiple: true, label: 'Choose all the parts', hint: 'Select every part (.001, .002, ...) and the .manifest.json file if you have it.', onFiles: (fs) => { files = [...files, ...fs]; show(); } });
    const show = async () => {
      if (!files.length) { put(work, drop); return; }
      const manifestFile = files.find((f) => /\.manifest\.json$/i.test(f.name));
      let manifest = null; let manifestErr = '';
      if (manifestFile) { try { manifest = JSON.parse(await manifestFile.text()); if (!manifest || !Array.isArray(manifest.parts)) throw new Error('not a split manifest'); } catch (e) { manifest = null; manifestErr = `The manifest could not be read (${e.message}).`; } }
      const partsOnly = files.filter((f) => f !== manifestFile);
      let ord = orderParts(partsOnly);
      const problems = [];
      if (manifest) {
        const byName = new Map(partsOnly.map((f) => [f.name, f]));
        const absent = manifest.parts.filter((p) => !byName.has(p.name)).map((p) => p.name);
        if (absent.length) problems.push(`Missing part${absent.length > 1 ? 's' : ''}: ${absent.slice(0, 6).join(', ')}${absent.length > 6 ? '...' : ''}`);
        else ord = { ...ord, ordered: manifest.parts.map((p) => byName.get(p.name)), base: manifest.name, missing: [], dupes: [] };
        const extra = partsOnly.filter((f) => !manifest.parts.some((p) => p.name === f.name));
        if (extra.length && !absent.length) problems.push(`Ignored ${extra.length} file(s) that are not listed in the manifest.`);
      } else {
        if (!partsOnly.length) problems.push('Only a manifest was selected. Add the part files too.');
        if (ord.missing.length) problems.push(`Missing part number${ord.missing.length > 1 ? 's' : ''}: ${ord.missing.slice(0, 12).join(', ')}${ord.missing.length > 12 ? '...' : ''}`);
        if (ord.dupes.length) problems.push(`Part number ${ord.dupes[0]} appears more than once.`);
        if (ord.mixed) problems.push('The parts seem to belong to different files (different base names).');
        if (!ord.numbered && partsOnly.length > 1) problems.push('The files have no part numbers (.001, .002 ...); they will be joined in name order. Check the order below.');
      }
      const total = ord.ordered.reduce((s, f) => s + f.size, 0);
      const outName = (manifest && manifest.name) || ord.base || 'joined-file';
      const blocking = problems.some((p) => /^Missing|more than once|Only a manifest/.test(p));
      const out = h('div', {});
      const runBtn = button('Join parts', run, { iconName: 'Combine', disabled: blocking });
      put(work, 
        h('div', { class: 'fx-panel stack' },
          h('div', { class: 'panel-head' }, h('h3', {}, `Parts (${ord.ordered.length})`), button('Clear', () => { files = []; show(); }, { variant: 'ghost', iconName: 'Trash2' })),
          table(['#', 'Part', { label: 'Size', cls: 'num' }], ord.ordered.map((f, i) => [i + 1, f.name, formatBytes(f.size)])),
          h('p', { class: 'note' }, `Result: ${outName} · ${formatBytes(total)}`, manifest ? ' · checksums will be verified against the manifest' : ' · no manifest, so checksums cannot be verified'),
          manifestErr ? h('p', { class: 'note warn' }, manifestErr) : null,
          problems.map((p) => h('p', { class: 'note warn' }, p)),
          dropzone({ multiple: true, compact: true, label: 'Add more parts', onFiles: (fs) => { files = [...files, ...fs]; show(); } }),
          h('div', { class: 'run-row' }, runBtn), status.el), out);

      async function run() {
        runBtn.disabled = true; out.replaceChildren();
        try {
          let note = `${ord.ordered.length} parts joined`;
          if (manifest) {
            let done = 0;
            for (let i = 0; i < ord.ordered.length; i++) {
              const f = ord.ordered[i]; const p = manifest.parts[i];
              status.busy(`Verifying part ${i + 1} of ${ord.ordered.length}...`, done / (total * 2));
              if (f.size !== p.size) throw new Error(`${f.name} is ${formatBytes(f.size)} but the manifest expects ${formatBytes(p.size)}. The part is incomplete or damaged.`);
              const hx = await sha256Blob(f, (q) => status.progress((done + f.size * q) / (total * 2)));
              if (p.sha256 && hx !== p.sha256) throw new Error(`${f.name} is damaged: its checksum does not match the manifest.`);
              done += f.size;
            }
          }
          const joined = new File(ord.ordered, outName, { type: (manifest && manifest.type) || 'application/octet-stream' });
          if (manifest) {
            if (manifest.size !== joined.size) throw new Error(`The joined file is ${formatBytes(joined.size)} but should be ${formatBytes(manifest.size)}.`);
            status.busy('Verifying the joined file...', 0.5);
            const hx = await sha256Blob(joined, (q) => status.progress(0.5 + q / 2));
            if (manifest.sha256 && hx !== manifest.sha256) throw new Error('The joined file does not match the original checksum.');
            note = 'verified: identical to the original (SHA-256)';
          }
          status.clear();
          put(out, results([{ name: outName, blob: joined, note }], { title: 'File rebuilt' }));
        } catch (e) { status.error(errorMessage(e)); } finally { runBtn.disabled = blocking; }
      }
    };
    put(body, work);
    show();
  }
  render();
}
