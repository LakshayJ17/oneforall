import '../docs/_docs2.css';
import { h, field, select, checkbox, input, simpleTool, baseName } from '../../ui.js';
import { openArchive, extractAll, closeArchive, buildTar, gzipBlob, safeArchivePath, isJunkPath } from '../docs/_docs2-archive.js';

const ACCEPT = '.rar,.7z,.zip,.zipx,.tar,.tgz,.gz,.tbz,.tbz2,.bz2,.txz,.xz,.iso,.cab,.cpio,.deb,.rpm,.xar,.pkg,.lha,.lzh,.cbr,.cb7,.cbz,.cbt,.jar,.apk';
const zipDate = (t) => new Date(t - new Date(t).getTimezoneOffset() * 60000);
const OUT = { zip: 'ZIP (.zip)', tgz: 'TAR.GZ (.tar.gz)', tar: 'TAR (.tar)', cbz: 'Comic book ZIP (.cbz)' };

export async function mount(root) {
  simpleTool(root, {
    accept: ACCEPT,
    multiple: true,
    dropLabel: 'Drop archives to convert',
    dropHint: 'RAR, 7Z, TAR, TAR.GZ/BZ2/XZ, GZ, BZ2, XZ, ISO, CAB, CPIO, DEB, RPM, CBR/CB7 → ZIP, TAR.GZ or TAR. Folder structure is kept.',
    defaults: { format: 'zip', level: 6, skipJunk: true, password: '' },
    options: (state) => {
      const o = state.opts;
      const lvl = field('ZIP compression', select([[0, 'None (store only)'], [1, 'Fast'], [6, 'Normal'], [9, 'Maximum']], o.level, (v) => { o.level = +v; }));
      lvl.hidden = !['zip', 'cbz'].includes(o.format);
      return h('div', { class: 'stack' },
        field('Convert to', select(Object.entries(OUT), o.format, (v) => { o.format = v; lvl.hidden = !['zip', 'cbz'].includes(v); })),
        lvl,
        checkbox('Leave out system files (__MACOSX, ._*, .DS_Store, Thumbs.db)', o.skipJunk, (v) => { o.skipJunk = v; }),
        field('Password (only for encrypted ZIP files)', input({ type: 'password', value: o.password, autocomplete: 'off', oninput: (e) => { o.password = e.target.value; } })),
        h('p', { class: 'note' }, 'Encrypted RAR and 7Z archives can\'t be decrypted in the browser. Zstandard (.zst) is not supported.'));
    },
    actionLabel: 'Convert archives',
    run: async (state, status) => {
      const o = state.opts;
      const usedNames = new Map();
      const uniq = (b) => { const n = (usedNames.get(b) || 0) + 1; usedNames.set(b, n); return n > 1 ? `${b} (${n})` : b; };
      const items = [];
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        const span = 1 / state.files.length;
        status.progress(i * span, `Reading ${f.name}...`);
        let opened = null;
        let entries;
        try {
          opened = await openArchive(f, { password: o.password });
          entries = await extractAll(opened);
        } catch (e) {
          if (e.needsPassword || (opened && opened.encrypted && !o.password)) throw new Error(`"${f.name}" is password-protected. Enter its password in the options.`);
          if (opened && opened.noDecrypt) throw new Error(opened.note);
          throw new Error(`${f.name}: ${e.message}`);
        } finally { await closeArchive(opened); }
        const used = new Set();
        const list = [];
        for (const { path, file } of entries) {
          let p = safeArchivePath(path) || file.name || 'file';
          if (o.skipJunk && isJunkPath(p)) continue;
          if (used.has(p)) { let k = 2; while (used.has(`${p} (${k})`)) k++; p = `${p} (${k})`; }
          used.add(p);
          list.push({ path: p, file });
        }
        if (!list.length) throw new Error(`"${f.name}" has no files to convert.`);
        const base = baseName(f.name).replace(/\.tar$/i, '');
        const total = list.reduce((s, x) => s + x.file.size, 0);
        let blob; let ext;
        if (o.format === 'zip' || o.format === 'cbz') {
          const { default: JSZip } = await import('jszip');
          const z = new JSZip();
          for (const x of list) z.file(x.path, x.file, { date: zipDate(x.file.lastModified || Date.now()) });
          blob = await z.generateAsync({ type: 'blob', compression: o.level ? 'DEFLATE' : 'STORE', compressionOptions: { level: o.level || 1 } },
            (m) => status.progress(i * span + (m.percent / 100) * span, `Zipping ${f.name}...`));
          blob = new Blob([blob], { type: o.format === 'cbz' ? 'application/vnd.comicbook+zip' : 'application/zip' });
          ext = o.format;
        } else {
          status.progress(i * span + span / 2, `Building TAR for ${f.name}...`);
          blob = buildTar(list.map((x) => ({ path: x.path, file: x.file, mtime: x.file.lastModified })));
          ext = 'tar';
          if (o.format === 'tgz') { blob = await gzipBlob(blob); ext = 'tar.gz'; }
        }
        items.push({ name: `${uniq(base)}.${ext}`, blob, note: `${list.length} file${list.length === 1 ? '' : 's'} from ${opened.kind}`, originalSize: total });
      }
      return { items, zipName: 'converted-archives.zip' };
    },
  });
}
