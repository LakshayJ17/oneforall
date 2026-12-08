import { h, field, button, icon, dropzone, createStatus, results, errorMessage, extOf, baseName, formatBytes, formatTime, uniqueNamer, loadImage, makeCanvas, canvasToBlob, input } from '../../ui.js';
import { runFFmpeg, getFFmpeg, MIME } from '../../lib/ffmpeg.js';
import { inName, runJob } from '../video/_media-common.js';
import { parseReport } from '../video/media-info.js';
import './_media3-common.js';
import { FIELDS, FIELD_KEYS, parseFFMeta, normalizeTags, tagsFromName, nameFromTags, flacPictureBlock, capabilities, PATTERN_HELP, id3CommentFix } from './_media3-tags.mjs';

const ACCEPT = '.mp3,.m4a,.m4b,.mp4,.flac,.ogg,.oga,.opus,.wav,audio/mpeg,audio/mp4,audio/flac,audio/ogg,audio/wav';
const MIXED = '\u0000mixed';

/** Read tags, stream info and the embedded cover of one file. */
export async function readTrack(file, onStatus) {
  const ext = extOf(file.name);
  const caps = capabilities(ext);
  if (!caps) throw new Error(`${file.name}: this format is not supported. Use MP3, M4A, FLAC, OGG, Opus or WAV.`);
  const name = inName(file);
  const lines = [];
  let res = [];
  try {
    res = await runFFmpeg({
      inputs: [{ name, file }],
      args: ['-hide_banner', '-i', name, '-map_metadata', '0', '-f', 'ffmetadata', 'tags.txt'],
      output: ['tags.txt'], allowNonZero: true,
      onStatus: (s) => onStatus && /Loading/.test(s) && onStatus(s),
      onLog: (l) => lines.push(l),
    });
  } catch (e) { if (!lines.some((l) => /Stream #/.test(l))) throw new Error(`${file.name}: could not be read as audio.`); }
  const cut = lines.findIndex((l) => /^Output #0/.test(l.trim()));
  const info = parseReport(cut > 0 ? lines.slice(0, cut) : lines);
  const audio = info.streams.find((s) => s.type === 'audio');
  if (!audio) throw new Error(`${file.name}: no audio track found.`);
  const metaFile = res.find((r) => r.name === 'tags.txt');
  const global = metaFile ? parseFFMeta(new TextDecoder().decode(metaFile.data)) : info.metadata;
  const { tags, keys } = normalizeTags(global, audio.metadata);
  let cover = null;
  if (info.streams.some((s) => s.type === 'video')) {
    const pic = await runFFmpeg({ inputs: [{ name, file }], args: ['-hide_banner', '-i', name, '-map', '0:v:0', '-c', 'copy', '-frames:v', '1', '-f', 'data', 'cover.bin'], output: 'cover.bin', allowNonZero: true }).catch(() => []);
    const d = pic[0] && pic[0].data;
    if (d && d.length > 16) cover = new Blob([d], { type: d[0] === 0x89 && d[1] === 0x50 ? 'image/png' : 'image/jpeg' });
  }
  for (const k of FIELD_KEYS) if (tags[k] == null) tags[k] = '';
  return { file, ext, caps, tags, orig: { ...tags }, keys, cover, coverState: 'keep', newCover: null, audio, duration: info.duration, outName: null };
}

/** ffmpeg arguments that rewrite the tags of a track without touching the audio. */
export async function buildArgs(t, inFile, coverFile, opts = {}) {
  const { caps } = t;
  const args = ['-i', inFile];
  const useNew = t.coverState === 'new' && t.newCover && caps.cover;
  if (useNew && caps.cover === 'stream') args.push('-i', coverFile);
  args.push('-map', '0:a');
  if (caps.cover === 'stream') {
    if (useNew) args.push('-map', '1:v:0');
    else if (t.coverState === 'keep' && t.cover) args.push('-map', '0:v?');
  }
  args.push('-map_metadata', '0', '-c', 'copy');
  if (caps.cover === 'stream' && (useNew || (t.coverState === 'keep' && t.cover))) args.push('-disposition:v:0', 'attached_pic', '-metadata:s:v:0', 'title=Album cover', '-metadata:s:v:0', 'comment=Cover (front)');
  const set = (k, v) => { args.push('-metadata', `${k}=${v}`); if (caps.where === 'stream') args.push('-metadata:s:a:0', `${k}=${v}`); };
  for (const f of FIELD_KEYS) {
    const v = (t.tags[f] || '').trim();
    if (v === (t.orig[f] || '').trim() && !opts.force) continue;
    if (caps.limited && !caps.limited.includes(f)) continue;
    if (f === 'lyrics') {
      // Remove whatever lyric frames existed, then write the container's native one.
      for (const k of t.keys.lyrics || []) set(k, '');
      if (caps.lyricsKey) set(caps.lyricsKey, v);
    } else {
      // Drop differently-named originals (e.g. TYER vs date) so only one value remains.
      for (const k of t.keys[f] || []) if (k.toLowerCase() !== f) set(k, '');
      set(f, v);
    }
  }
  if (caps.cover === 'block') {
    const src = useNew ? t.newCover : t.coverState === 'keep' ? t.cover : null;
    if (src) {
      let w = 0, hh = 0;
      try { const bmp = await createImageBitmap(src); w = bmp.width; hh = bmp.height; bmp.close && bmp.close(); } catch { /* dimensions are optional */ }
      args.push('-metadata:s:a:0', `METADATA_BLOCK_PICTURE=${flacPictureBlock(new Uint8Array(await src.arrayBuffer()), src.type || 'image/jpeg', w, hh)}`);
    } else args.push('-metadata:s:a:0', 'METADATA_BLOCK_PICTURE=');
  }
  if (t.ext === 'mp3') args.push('-id3v2_version', opts.id3v24 ? '4' : '3', '-write_id3v1', '1');
  if (['m4a', 'm4b', 'mp4'].includes(t.ext)) args.push('-movflags', '+faststart');
  return args;
}

/** JPEG/PNG covers are embedded as they are; anything else (WebP, HEIC, huge images) is converted to JPEG. */
async function prepareCover(file) {
  const type = file.type || '';
  if ((type === 'image/jpeg' || type === 'image/png') && file.size < 3 * 1024 * 1024) return file;
  const img = await loadImage(file);
  const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = makeCanvas(img.naturalWidth * scale, img.naturalHeight * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return canvasToBlob(c, 'image/jpeg', 0.9);
}

export async function mount(root) {
  const tracks = [];
  const selected = new Set();
  const s = { fromPattern: '%artist% - %title%', toPattern: '%track% - %artist% - %title%', rename: false, id3v24: false };
  const status = createStatus();
  const work = h('div', {});
  const out = h('div', {});
  const urls = new Set();
  const mkUrl = (b) => { const u = URL.createObjectURL(b); urls.add(u); return u; };
  const dz = dropzone({ accept: ACCEPT, multiple: true, label: 'Choose audio files', hint: 'MP3, M4A, FLAC, OGG, Opus or WAV. Add a whole album to edit it in one go.', onFiles: (f) => add(f) });
  root.append(h('div', { class: 'tool-work' }, dz, work, status.el, out));
  setTimeout(() => { getFFmpeg().catch(() => {}); }, 1200);

  async function add(files) {
    const errs = [];
    for (let i = 0; i < files.length; i++) {
      status.busy(`Reading tags... ${i + 1}/${files.length}`, i / files.length);
      try { const t = await readTrack(files[i], (x) => status.busy(x)); tracks.push(t); if (selected.size === 0) selected.add(t); } catch (e) { errs.push(errorMessage(e)); }
    }
    if (errs.length) status.error(errs.join(' ')); else status.clear();
    render();
  }

  const sel = () => tracks.filter((t) => selected.has(t));
  const common = (f) => { const list = sel(); if (!list.length) return ''; const v = list[0].tags[f]; return list.every((t) => t.tags[f] === v) ? v : MIXED; };
  const changed = (t) => FIELD_KEYS.some((f) => (t.tags[f] || '').trim() !== (t.orig[f] || '').trim()) || t.coverState !== 'keep';

  function render() {
    out.replaceChildren();
    if (!tracks.length) { dz.hidden = false; work.replaceChildren(); return; }
    dz.hidden = true;
    const rows = h('tbody', {});
    const drawRows = () => rows.replaceChildren(...tracks.map((t) => h('tr', { class: selected.has(t) ? 'sel' : '' },
      h('td', {}, h('input', { type: 'checkbox', checked: selected.has(t), 'aria-label': `Select ${t.file.name}`, onchange: (e) => { if (e.target.checked) selected.add(t); else selected.delete(t); drawRows(); drawForm(); } })),
      h('td', { style: { cursor: 'pointer' }, onclick: () => { selected.clear(); selected.add(t); drawRows(); drawForm(); } },
        h('div', { style: { fontWeight: '600', wordBreak: 'break-all' } }, t.file.name, changed(t) ? h('span', { class: 'pill', style: { marginLeft: '6px' } }, 'edited') : null),
        h('div', { class: 'field-hint' }, [t.tags.track && `#${t.tags.track}`, t.tags.artist, t.tags.title].filter(Boolean).join(' · ') || 'No tags', ` · ${formatTime(t.duration || 0)} · ${formatBytes(t.file.size)}`)),
      h('td', {}, h('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: 'Remove from the list', 'aria-label': `Remove ${t.file.name}`, onclick: () => { tracks.splice(tracks.indexOf(t), 1); selected.delete(t); if (!selected.size && tracks[0]) selected.add(tracks[0]); render(); } }, icon('X', 16))))));

    const form = h('div', { class: 'stack' });
    function drawForm() {
      const list = sel();
      if (!list.length) { form.replaceChildren(h('p', { class: 'note' }, 'Select one or more files on the left to edit their tags.')); return; }
      const caps = list[0].caps;
      const mk = (f, label) => {
        const v = common(f);
        const limited = list.some((t) => t.caps.limited && !t.caps.limited.includes(f));
        const attrs = { value: v === MIXED ? '' : v, placeholder: v === MIXED ? '‹different values: type to replace all›' : '', disabled: limited, 'data-field': f,
          oninput: (e) => { for (const t of list) t.tags[f] = e.target.value; drawRows(); } };
        const ctl = f === 'lyrics' || f === 'comment' ? h('textarea', { class: 'input textarea prose', rows: f === 'lyrics' ? 5 : 2, style: { minHeight: '0' }, ...attrs }, attrs.value) : input(attrs);
        return field(label, ctl, limited ? 'WAV files cannot store this field.' : null);
      };
      // Cover
      const covers = list.map((t) => (t.coverState === 'new' ? t.newCover : t.coverState === 'keep' ? t.cover : null));
      const sameCover = covers.every((c) => c === covers[0]);
      const noCover = list.some((t) => !t.caps.cover);
      const coverBox = h('div', { class: 'm3-cover', 'data-cover': covers[0] ? 'yes' : 'no' }, !sameCover ? 'Different covers' : covers[0] ? h('img', { src: mkUrl(covers[0]), alt: 'Cover art' }) : 'No cover');
      const coverIn = h('input', { type: 'file', accept: 'image/*', hidden: true, 'data-cover-input': '1', onchange: async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        try { const c = await prepareCover(f); for (const t of list) if (t.caps.cover) { t.newCover = c; t.coverState = 'new'; } drawRows(); drawForm(); } catch (err) { status.error(errorMessage(err)); }
      } });
      form.replaceChildren(
        h('div', { class: 'panel-head' }, h('h3', {}, list.length === 1 ? 'Edit tags' : `Edit ${list.length} files together`), h('span', { class: 'pill' }, caps.label)),
        list.length > 1 ? h('p', { class: 'field-hint' }, 'A field you type in is written to every selected file; fields you leave alone keep each file\'s own value.') : '',
        h('div', { class: 'm3-row', style: { alignItems: 'flex-start' } }, coverBox,
          h('div', { class: 'stack m3-grow' },
            h('div', { class: 'm3-row' },
              button(covers[0] ? 'Replace cover' : 'Add cover', () => coverIn.click(), { variant: 'secondary', iconName: 'ImagePlus', disabled: noCover }),
              button('Remove', () => { for (const t of list) { t.coverState = 'remove'; t.newCover = null; } drawRows(); drawForm(); }, { variant: 'ghost', iconName: 'Trash2', disabled: noCover || !covers.some(Boolean) })),
            coverIn,
            h('p', { class: 'field-hint' }, noCover ? 'WAV files cannot hold cover art.' : 'JPEG or PNG is embedded as it is; other image types are converted to JPEG.'))),
        mk('title', 'Title'), mk('artist', 'Artist'),
        h('div', { class: 'grid2' }, mk('album', 'Album'), mk('album_artist', 'Album artist')),
        h('div', { class: 'grid3' }, mk('date', 'Year'), mk('track', 'Track'), mk('disc', 'Disc')),
        h('div', { class: 'grid2' }, mk('genre', 'Genre'), mk('composer', 'Composer')),
        mk('comment', 'Comment'), mk('lyrics', 'Lyrics'));
    }

    const fromIn = input({ value: s.fromPattern, 'aria-label': 'File name pattern', oninput: (e) => { s.fromPattern = e.target.value; } });
    const toIn = input({ value: s.toPattern, 'aria-label': 'New file name pattern', oninput: (e) => { s.toPattern = e.target.value; s.rename = true; renameChk.checked = true; drawPreview(); } });
    const renameChk = h('input', { type: 'checkbox', checked: s.rename, onchange: (e) => { s.rename = e.target.checked; drawPreview(); } });
    const preview = h('div', { class: 'field-hint' });
    const toolMsg = h('div', { class: 'field-hint' });
    const drawPreview = () => { const t = sel()[0] || tracks[0]; preview.textContent = s.rename && t ? `Example: ${nameFromTags(s.toPattern, t.tags, baseName(t.file.name))}.${t.ext}` : ''; };
    drawPreview();
    const tools = h('details', { class: 'card' }, h('summary', { style: { cursor: 'pointer', fontWeight: '600' } }, 'File name tools & numbering'),
      h('div', { class: 'stack', style: { marginTop: '12px' } },
        field('Fill tags from the file name', h('div', { class: 'm3-row' }, h('div', { class: 'm3-grow' }, fromIn), button('Apply to selected', () => {
          let hit = 0;
          for (const t of sel()) { const r = tagsFromName(s.fromPattern, baseName(t.file.name)); if (r) { Object.assign(t.tags, r); hit++; } }
          toolMsg.textContent = hit ? `Filled tags for ${hit} of ${sel().length} file${sel().length > 1 ? 's' : ''}.` : 'No file name matched this pattern.';
          drawRows(); drawForm();
        }, { variant: 'secondary' })), `Placeholders: ${PATTERN_HELP}`),
        field('Number tracks', h('div', { class: 'm3-row' }, button('1, 2, 3... in list order', () => { const l = sel().length > 1 ? sel() : tracks; l.forEach((t, i) => { t.tags.track = `${i + 1}/${l.length}`; }); toolMsg.textContent = `Numbered ${l.length} tracks.`; drawRows(); drawForm(); }, { variant: 'secondary', iconName: 'ListOrdered' }))),
        h('label', { class: 'check' }, renameChk, h('span', {}, 'Rename the files from their tags')),
        toIn, preview, toolMsg,
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: s.id3v24, onchange: (e) => { s.id3v24 = e.target.checked; } }), h('span', {}, 'Write ID3v2.4 for MP3 (default is v2.3, which every player and car stereo reads)'))));

    const saveBtn = button(`Save ${tracks.length} file${tracks.length > 1 ? 's' : ''}`, save, { iconName: 'Save', class: 'btn btn-primary btn-lg' });
    const addMore = dropzone({ accept: ACCEPT, multiple: true, compact: true, label: 'Add more files', onFiles: (f) => add(f) });
    drawRows(); drawForm();
    work.replaceChildren(h('div', { class: 'work-grid' },
      h('div', { class: 'stack' },
        h('div', { class: 'panel-head' }, h('h3', {}, `Files (${tracks.length})`),
          h('div', { class: 'm3-row' },
            button('Select all', () => { tracks.forEach((t) => selected.add(t)); drawRows(); drawForm(); }, { variant: 'ghost' }),
            button('Clear', () => { tracks.length = 0; selected.clear(); render(); status.clear(); }, { variant: 'ghost', iconName: 'Trash2' }))),
        h('div', { class: 'm3-scroll' }, h('table', { class: 'm3-table' }, rows)),
        addMore, tools),
      h('div', { class: 'card stack' }, form, h('div', { class: 'run-row' }, saveBtn),
        h('p', { class: 'field-hint' }, 'Only the tags are rewritten. The audio itself is copied bit for bit, so there is no quality loss.'))));

    async function save() {
      saveBtn.disabled = true;
      out.replaceChildren();
      const t0 = performance.now();
      const unique = uniqueNamer();
      const items = [];
      try {
        for (let i = 0; i < tracks.length; i++) {
          const t = tracks[i];
          const base = s.rename ? nameFromTags(s.toPattern, t.tags, baseName(t.file.name)) : baseName(t.file.name);
          const outFile = unique(`${base}.${t.ext}`);
          if (!changed(t)) { items.push({ name: outFile, blob: t.file, note: 'unchanged' }); continue; }
          if (t.caps.readOnly) throw new Error(`${t.file.name}: raw .aac files cannot store tags. Convert it to M4A first.`);
          const name = inName(t.file);
          const coverName = t.newCover && t.newCover.type === 'image/png' ? 'cover.png' : 'cover.jpg';
          const args = await buildArgs(t, name, coverName, { id3v24: s.id3v24 });
          const o = `tagged.${t.ext}`;
          const inputs = [{ name, file: t.file }];
          if (args.includes(coverName)) inputs.push({ name: coverName, file: t.newCover });
          const [res] = await runJob(status, { inputs, args: [...args, o], output: o, duration: t.duration, label: `Writing tags ${i + 1}/${tracks.length}` });
          const n = FIELD_KEYS.filter((f) => (t.tags[f] || '').trim() !== (t.orig[f] || '').trim()).length;
          const data = t.ext === 'mp3' ? id3CommentFix(res.data) : res.data;
          items.push({ name: outFile, blob: new Blob([data], { type: MIME[t.ext] || t.file.type || 'audio/mpeg' }), preview: false,
            note: [n ? `${n} tag${n > 1 ? 's' : ''} changed` : '', t.coverState === 'new' ? 'new cover' : t.coverState === 'remove' ? 'cover removed' : ''].filter(Boolean).join(' · ') });
        }
        status.clear();
        const el = results(items, { zipName: 'tagged-audio.zip', title: items.length > 1 ? `${items.length} files tagged` : 'Your file is tagged' });
        el.append(h('p', { class: 'res-time' }, `Done in ${((performance.now() - t0) / 1000).toFixed(1)}s. Processed entirely on your device.`));
        out.replaceChildren(el);
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (e) { console.warn(e); status.error(errorMessage(e)); } finally { saveBtn.disabled = false; }
    }
  }

  return () => { urls.forEach((u) => URL.revokeObjectURL(u)); };
}
