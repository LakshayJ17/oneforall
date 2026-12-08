import { h, field, segmented, checkbox, button, dropzone, createStatus, results, errorMessage, extOf, formatBytes, formatTime, input, loadImage, makeCanvas, canvasToBlob } from '../../ui.js';
import { VIDEO_ACCEPT, inName, runJob, outName } from './_media-common.js';
import { getFFmpeg, MIME } from '../../lib/ffmpeg.js';
import { probeReport, kv } from '../audio/_media3-common.js';

const FIELDS = [['title', 'Title'], ['artist', 'Artist / author'], ['album', 'Album / series'], ['date', 'Date'], ['genre', 'Genre'], ['comment', 'Comment'], ['description', 'Description'], ['copyright', 'Copyright']];
const SENSITIVE = /location|gps|make|model|software|creation_time|encoder|com\.apple|com\.android|xyz|device|lens|serial/i;
const COVER_EXT = new Set(['mp4', 'm4v']);
const COPY_EXT = new Set(['mp4', 'm4v', 'mov', 'mkv', 'webm', 'avi', 'ts', 'flv', '3gp']);

/** ffmpeg arguments for a metadata rewrite with stream copy. Exported for tests. */
export function buildArgs(s, info, inFile, ext, coverFile) {
  const args = ['-i', inFile];
  const addCover = s.mode === 'edit' && s.cover === 'new' && coverFile;
  if (addCover) args.push('-i', coverFile);
  const dropCover = s.mode === 'strip' ? s.stripCover : s.cover !== 'keep';
  // -map 0:V = real video streams only (no cover art); 0:v would keep attached pictures. Data tracks (GPS/telemetry) are never mapped.
  args.push('-map', dropCover ? '0:V?' : '0:v?', '-map', '0:a?', '-map', '0:s?');
  if (addCover) args.push('-map', '1:v:0');
  args.push('-c', 'copy');
  if (s.mode === 'strip') {
    args.push('-map_metadata', '-1', '-map_metadata:s:v', '-1', '-map_metadata:s:a', '-1', '-map_metadata:s:s', '-1');
    if (s.stripChapters) args.push('-map_chapters', '-1');
    // Keep the language of audio/subtitle tracks: it is needed by players and is not personal.
    const count = { audio: 0, subtitle: 0 };
    for (const st of info.streams) {
      if (st.type !== 'audio' && st.type !== 'subtitle') continue;
      const i = count[st.type]++;
      if (st.language && st.language !== 'und') args.push(`-metadata:s:${st.type === 'audio' ? 'a' : 's'}:${i}`, `language=${st.language}`);
    }
    args.push('-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact');
  } else {
    for (const [k] of FIELDS) {
      const v = (s.tags[k] || '').trim();
      if (v !== (s.orig[k] || '').trim()) args.push('-metadata', `${k}=${v}`);
    }
  }
  if (addCover) { const n = info.streams.filter((x) => x.type === 'video' && !(x.flags || []).includes('attached pic')).length; args.push(`-disposition:v:${n}`, 'attached_pic'); }
  if (['mp4', 'm4v', 'mov'].includes(ext)) args.push('-movflags', '+faststart');
  return args;
}

export async function mount(root) {
  const status = createStatus();
  const work = h('div', {});
  const out = h('div', {});
  const dz = dropzone({ accept: VIDEO_ACCEPT, label: 'Choose a video', hint: 'MP4, MOV, MKV, WEBM and more. The picture and sound are copied untouched.', onFiles: ([f]) => load(f) });
  root.append(h('div', { class: 'tool-work' }, dz, work, status.el, out));
  setTimeout(() => { getFFmpeg().catch(() => {}); }, 1200);
  let coverUrl = null;

  async function load(file) {
    out.replaceChildren(); work.replaceChildren();
    status.busy(`Reading ${file.name}...`);
    try {
      const info = await probeReport(file, (x) => status.busy(x));
      if (!info.streams.length) throw new Error('No video or audio streams were found.');
      status.clear();
      render(file, info);
    } catch (e) { status.error(`Could not read this file. ${errorMessage(e)}`); }
  }

  function render(file, info) {
    dz.hidden = true;
    const ext = extOf(file.name);
    const meta = info.metadata || {};
    const lower = Object.fromEntries(Object.entries(meta).map(([k, v]) => [k.toLowerCase(), v]));
    const s = { mode: 'strip', stripChapters: false, stripCover: false, cover: 'keep', newCover: null, tags: {}, orig: {} };
    for (const [k] of FIELDS) { s.orig[k] = lower[k] || ''; s.tags[k] = s.orig[k]; }
    const hasCover = info.streams.some((x) => x.type === 'video' && (x.flags || []).includes('attached pic'));
    const sens = Object.keys(meta).filter((k) => SENSITIVE.test(k));
    const streamTags = info.streams.flatMap((st) => Object.entries(st.metadata || {}).map(([k, v]) => [`${st.type} #${st.index} · ${k}`, v]));
    const rotated = info.lines.some((l) => /displaymatrix|rotate\s*:/.test(l));

    const table = h('div', { class: 'm3-scroll', style: { maxHeight: '260px', padding: '10px' }, 'data-tags': '1' },
      Object.keys(meta).length || streamTags.length ? kv([...Object.entries(meta), ...streamTags]) : h('span', { class: 'field-hint' }, 'This file has no metadata tags.'));
    const streams = kv(info.streams.map((st) => [`${st.type[0].toUpperCase()}${st.type.slice(1)} #${st.index}`, [st.codec, st.width ? `${st.width}×${st.height}` : '', st.fps ? `${st.fps} fps` : '', st.sampleRate ? `${st.sampleRate} Hz` : '', st.channels || '', st.language || '', (st.flags || []).join(', ')].filter(Boolean).join(' · ')]));

    const stripBox = h('div', { class: 'stack' },
      h('p', { class: 'note' }, 'Removes every tag: title, dates, GPS location, camera make and model, software and encoder names, plus hidden data tracks. Track languages are kept so players still label them.'),
      sens.length ? h('p', { class: 'note warn', 'data-sensitive': '1' }, `Found in this file: ${sens.slice(0, 8).join(', ')}${sens.length > 8 ? '...' : ''}`) : null,
      checkbox('Also remove chapter markers', s.stripChapters, (v) => { s.stripChapters = v; }),
      hasCover ? checkbox('Also remove the cover image', s.stripCover, (v) => { s.stripCover = v; }) : null,
      rotated ? h('p', { class: 'field-hint' }, 'The rotation flag is kept, otherwise the video would play sideways.') : null);

    const coverPrev = h('div', { class: 'm3-cover' }, hasCover ? 'Has a cover' : 'No cover');
    const coverIn = h('input', { type: 'file', accept: 'image/*', hidden: true, 'data-cover-input': '1', onchange: async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const img = await loadImage(f);
        const k = Math.min(1, 1920 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = makeCanvas(img.naturalWidth * k, img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        s.newCover = await canvasToBlob(c, 'image/jpeg', 0.9); s.cover = 'new';
        if (coverUrl) URL.revokeObjectURL(coverUrl);
        coverUrl = URL.createObjectURL(s.newCover);
        coverPrev.replaceChildren(h('img', { src: coverUrl, alt: 'New cover' }));
      } catch (err) { status.error(errorMessage(err)); }
    } });
    const canCover = COVER_EXT.has(ext);
    const editBox = h('div', { class: 'stack' },
      ...FIELDS.map(([k, label]) => field(label, k === 'description' || k === 'comment'
        ? h('textarea', { class: 'input textarea prose', rows: 2, style: { minHeight: '0' }, 'data-field': k, oninput: (e) => { s.tags[k] = e.target.value; } }, s.tags[k])
        : input({ value: s.tags[k], 'data-field': k, oninput: (e) => { s.tags[k] = e.target.value; } }))),
      h('div', { class: 'm3-row', style: { alignItems: 'flex-start' } }, coverPrev,
        h('div', { class: 'stack m3-grow' },
          h('div', { class: 'm3-row' },
            button(hasCover ? 'Replace cover image' : 'Add cover image', () => coverIn.click(), { variant: 'secondary', iconName: 'ImagePlus', disabled: !canCover }),
            button('Remove cover', () => { s.cover = 'remove'; s.newCover = null; coverPrev.replaceChildren('Cover removed'); }, { variant: 'ghost', iconName: 'Trash2', disabled: !hasCover })),
          coverIn,
          h('p', { class: 'field-hint' }, canCover ? 'The cover is the picture file managers and players show for the video.' : 'Cover images can be set on MP4 and M4V files.'))),
      h('p', { class: 'field-hint' }, 'Clear a field to delete that tag. Tags you do not see here are left as they are.'));
    const show = () => { stripBox.hidden = s.mode !== 'strip'; editBox.hidden = s.mode !== 'edit'; btn.lastChild.textContent = s.mode === 'strip' ? 'Remove metadata' : 'Save metadata'; };
    const btn = button('Remove metadata', run, { iconName: 'Zap', class: 'btn btn-primary btn-lg' });
    show();

    work.replaceChildren(h('div', { class: 'work-grid' },
      h('div', { class: 'card stack' },
        h('div', { class: 'panel-head' }, h('h3', {}, file.name), button('Change file', () => { dz.hidden = false; work.replaceChildren(); out.replaceChildren(); status.clear(); }, { variant: 'ghost', iconName: 'RefreshCw' })),
        h('div', { class: 'mt-info' }, `${formatBytes(file.size)}${info.duration ? ` · ${formatTime(info.duration)}` : ''} · ${info.format || ext}`),
        h('h4', {}, 'Tags in this file'), table,
        h('h4', {}, 'Streams'), streams),
      h('div', { class: 'card stack' },
        field('What to do', segmented([['strip', 'Remove all metadata'], ['edit', 'Edit tags']], s.mode, (v) => { s.mode = v; show(); })),
        stripBox, editBox,
        h('div', { class: 'run-row' }, btn),
        h('p', { class: 'field-hint' }, 'The video and audio are copied bit for bit: no re-encoding, no quality loss.'))));

    async function run() {
      btn.disabled = true;
      out.replaceChildren();
      const t0 = performance.now();
      try {
        if (s.mode === 'edit' && s.cover === 'keep' && !FIELDS.some(([k]) => (s.tags[k] || '').trim() !== (s.orig[k] || '').trim())) throw new Error('Nothing has been changed yet.');
        if (!COPY_EXT.has(ext)) throw new Error(`.${ext || 'this'} files are not supported here. Convert the video to MP4 or MKV first.`);
        const name = inName(file);
        const o = `meta_out.${ext}`;
        const inputs = [{ name, file }];
        const useCover = s.mode === 'edit' && s.cover === 'new' && s.newCover;
        if (useCover) inputs.push({ name: 'cover.jpg', file: s.newCover });
        const args = [...buildArgs(s, info, name, ext, useCover ? 'cover.jpg' : null), o];
        const [res] = await runJob(status, { inputs, args, output: o, duration: info.duration || undefined, label: s.mode === 'strip' ? 'Removing metadata' : 'Writing metadata' });
        status.clear();
        const blob = new Blob([res.data], { type: MIME[ext] || file.type || 'video/mp4' });
        const el = results([{ name: outName(file, s.mode === 'strip' ? '-clean' : '-tagged', ext), blob, preview: false, note: s.mode === 'strip' ? 'all tags and data tracks removed' : 'tags updated' }], {});
        el.append(h('p', { class: 'res-time' }, `Done in ${((performance.now() - t0) / 1000).toFixed(1)}s. Processed entirely on your device.`));
        out.replaceChildren(el);
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (e) { console.warn(e); status.error(errorMessage(e)); } finally { btn.disabled = false; }
    }
  }
  return () => { if (coverUrl) URL.revokeObjectURL(coverUrl); };
}
