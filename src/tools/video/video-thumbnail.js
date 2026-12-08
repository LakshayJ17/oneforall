import { h, field, select, segmented, numberInput, checkbox, button, dropzone, createStatus, results, errorMessage, baseName, formatBytes, formatTime, makeCanvas, canvasToBlob } from '../../ui.js';
import { VIDEO_ACCEPT, SIZE_HINT, elementInfo, ffProbe, timeStr, parseTime } from './_media-common.js';
import { grabFrame } from './_video2-common.js';
import '../audio/_media3-common.js';

const MIMES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const stampName = (t) => timeStr(t).replace(/[:.]/g, '-');
const clock = (t) => { const s = Math.floor(t); const hh = Math.floor(s / 3600); const mm = Math.floor((s % 3600) / 60); const ss = s % 60; return `${hh ? `${hh}:` : ''}${hh ? String(mm).padStart(2, '0') : mm}:${String(ss).padStart(2, '0')}`; };

/** Times of n evenly spaced frames (centre of each of n equal parts). */
export const evenTimes = (duration, n) => Array.from({ length: n }, (_, i) => (duration * (i + 0.5)) / n);

/** Grid geometry of a contact sheet. Exported for tests. */
export function sheetLayout(n, cols, thumbW, aspect, { gap = 10, margin = 20, header = 0, caption = 0 } = {}) {
  const rows = Math.ceil(n / cols);
  const thumbH = Math.round(thumbW / aspect);
  const width = margin * 2 + cols * thumbW + (cols - 1) * gap;
  const height = margin * 2 + header + rows * (thumbH + caption) + (rows - 1) * gap;
  const cells = Array.from({ length: n }, (_, i) => ({ x: margin + (i % cols) * (thumbW + gap), y: margin + header + Math.floor(i / cols) * (thumbH + caption + gap) }));
  return { rows, thumbH, width, height, cells };
}

export async function mount(root) {
  const s = { fmt: 'jpg', count: 12, cols: 4, thumbW: 320, stamps: true, header: true, dark: true };
  const status = createStatus();
  const work = h('div', {});
  const out = h('div', {});
  let cur = null; // { file, url, duration, width, height, playable, grabber }
  const dz = dropzone({ accept: VIDEO_ACCEPT, label: 'Choose a video', hint: SIZE_HINT, onFiles: ([f]) => load(f) });
  root.append(h('div', { class: 'tool-work' }, dz, work, status.el, out));

  function dispose() { if (cur) { URL.revokeObjectURL(cur.url); if (cur.grabber) { cur.grabber.removeAttribute('src'); cur.grabber.load(); } } cur = null; }

  async function load(file) {
    dispose();
    out.replaceChildren(); status.busy('Reading video...');
    try {
      const e = await elementInfo(file);
      let info = { duration: e.duration, width: e.width, height: e.height, playable: !!e.width };
      if (!info.playable) { const p = await ffProbe(file, (x) => status.busy(x)); if (!p.hasVideo) throw new Error('No video picture was found in this file.'); info = { duration: p.duration, width: p.width, height: p.height, playable: false }; }
      if (!(info.duration > 0)) throw new Error('Could not read the length of this video.');
      cur = { file, url: URL.createObjectURL(file), ...info };
      status.clear();
      render();
    } catch (err) { status.error(errorMessage(err)); }
  }

  /** Full-resolution canvas of the frame at time t. Uses the browser decoder when it can play the file, the media engine otherwise. */
  async function frameAt(t) {
    t = Math.max(0, Math.min(cur.duration - 0.01, t));
    if (cur.playable) {
      if (!cur.grabber) {
        cur.grabber = h('video', { muted: true, preload: 'auto', playsinline: true, src: cur.url });
        await new Promise((res, rej) => { cur.grabber.addEventListener('loadeddata', res, { once: true }); cur.grabber.addEventListener('error', () => rej(new Error('The browser could not decode this video.')), { once: true }); });
      }
      const v = cur.grabber;
      if (Math.abs(v.currentTime - t) > 1e-4) {
        await new Promise((res) => { const done = () => { v.removeEventListener('seeked', done); res(); }; v.addEventListener('seeked', done); v.currentTime = t; setTimeout(done, 8000); });
      }
      const c = makeCanvas(v.videoWidth, v.videoHeight);
      c.getContext('2d').drawImage(v, 0, 0);
      return c;
    }
    const png = await grabFrame(cur.file, t);
    const bmp = await createImageBitmap(png);
    const c = makeCanvas(bmp.width, bmp.height);
    c.getContext('2d').drawImage(bmp, 0, 0);
    return c;
  }
  const encode = (canvas) => canvasToBlob(canvas, MIMES[s.fmt], s.fmt === 'png' ? undefined : 0.92);

  function show(items, title, t0) {
    const el = results(items, { zipName: `${baseName(cur.file.name)}-frames.zip`, title });
    el.append(h('p', { class: 'res-time' }, `Done in ${((performance.now() - t0) / 1000).toFixed(1)}s. Processed entirely on your device.`));
    out.replaceChildren(el);
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  async function guard(btn, fn) {
    btn.disabled = true;
    out.replaceChildren();
    try { await fn(); status.clear(); } catch (e) { console.warn(e); status.error(errorMessage(e)); } finally { btn.disabled = false; }
  }

  function render() {
    dz.hidden = true;
    const player = cur.playable ? h('video', { class: 'm3-video', controls: true, src: cur.url, preload: 'metadata', playsinline: true }) : h('div', { class: 'mt-noplay' }, 'Your browser can\'t play this format, but frames can still be extracted. Type the time you want below.');
    const timeIn = h('input', { class: 'input mono', value: '0:00', 'aria-label': 'Time of the frame', 'data-time': '1' });
    if (cur.playable) {
      player.addEventListener('timeupdate', () => { if (document.activeElement !== timeIn) timeIn.value = timeStr(player.currentTime); });
      player.addEventListener('seeked', () => { if (document.activeElement !== timeIn) timeIn.value = timeStr(player.currentTime); });
      timeIn.addEventListener('change', () => { const t = parseTime(timeIn.value); if (Number.isFinite(t)) player.currentTime = Math.min(cur.duration, t); });
    }
    const step = (d) => button(d > 0 ? 'Next frame' : 'Previous frame', () => { if (cur.playable) { player.pause(); player.currentTime = Math.max(0, Math.min(cur.duration, player.currentTime + d)); } }, { variant: 'secondary', class: 'btn btn-secondary btn-sm', iconName: d > 0 ? 'ChevronRight' : 'ChevronLeft', disabled: !cur.playable });
    const oneBtn = button('Save this frame', () => guard(oneBtn, async () => {
      const t0 = performance.now();
      const t = parseTime(timeIn.value);
      if (!Number.isFinite(t) || t > cur.duration) throw new Error(`Enter a time between 0:00 and ${timeStr(cur.duration)}.`);
      status.busy('Grabbing the frame...');
      let c;
      // When the player is paused on this moment, save exactly the picture on screen.
      if (cur.playable && player.readyState >= 2 && Math.abs(player.currentTime - t) < 0.011) { c = makeCanvas(player.videoWidth, player.videoHeight); c.getContext('2d').drawImage(player, 0, 0); } else c = await frameAt(t);
      show([{ name: `${baseName(cur.file.name)}-${stampName(t)}.${s.fmt}`, blob: await encode(c), note: `${c.width}×${c.height} · at ${timeStr(t)}` }], 'Your frame is ready', t0);
    }), { iconName: 'Camera' });
    const manyBtn = button('Save evenly spaced frames', () => guard(manyBtn, async () => {
      const t0 = performance.now();
      const n = Math.round(s.count);
      if (!(n >= 1 && n <= 200)) throw new Error('Choose between 1 and 200 frames.');
      const items = [];
      const times = evenTimes(cur.duration, n);
      for (let i = 0; i < n; i++) {
        status.busy(`Grabbing frame ${i + 1} of ${n}...`, i / n);
        const c = await frameAt(times[i]);
        items.push({ name: `${baseName(cur.file.name)}-${String(i + 1).padStart(String(n).length, '0')}-${stampName(times[i])}.${s.fmt}`, blob: await encode(c), note: `at ${timeStr(times[i])}`, preview: n <= 24 ? undefined : false });
      }
      show(items, `${n} frames ready`, t0);
    }), { variant: 'secondary', iconName: 'Images' });
    const sheetBtn = button('Make contact sheet', () => guard(sheetBtn, async () => {
      const t0 = performance.now();
      const n = Math.round(s.count), cols = Math.max(1, Math.min(Math.round(s.cols), n));
      if (!(n >= 1 && n <= 200)) throw new Error('Choose between 1 and 200 frames.');
      const aspect = cur.width / cur.height;
      const cap = s.stamps ? 22 : 0, head = s.header ? 64 : 0;
      const fine = cur.duration / n < 2; // frames closer than ~1 s apart: show tenths so captions differ
      const L = sheetLayout(n, cols, s.thumbW, aspect, { header: head, caption: cap });
      if (L.width * L.height > 80e6) throw new Error('This sheet would be too large. Use fewer or smaller thumbnails.');
      const sheet = makeCanvas(L.width, L.height);
      const g = sheet.getContext('2d');
      const bg = s.dark ? '#111114' : '#ffffff', fg = s.dark ? '#f0f0f4' : '#17171c', dim = s.dark ? '#9a9aa8' : '#666672';
      g.fillStyle = bg; g.fillRect(0, 0, L.width, L.height);
      if (head) {
        g.fillStyle = fg; g.font = '600 18px system-ui, -apple-system, Segoe UI, sans-serif'; g.textBaseline = 'top';
        let title = cur.file.name;
        while (g.measureText(title).width > L.width - 40 && title.length > 8) title = `${title.slice(0, -2)}`;
        g.fillText(title === cur.file.name ? title : `${title}...`, 20, 18);
        g.fillStyle = dim; g.font = '13px system-ui, -apple-system, Segoe UI, sans-serif';
        g.fillText(`${cur.width}×${cur.height}  ·  ${clock(cur.duration)}  ·  ${formatBytes(cur.file.size)}`, 20, 44);
      }
      const times = evenTimes(cur.duration, n);
      for (let i = 0; i < n; i++) {
        status.busy(`Grabbing frame ${i + 1} of ${n}...`, i / n);
        const c = await frameAt(times[i]);
        const { x, y } = L.cells[i];
        g.drawImage(c, x, y, s.thumbW, L.thumbH);
        if (cap) { g.fillStyle = dim; g.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace'; g.textBaseline = 'top'; g.textAlign = 'center'; g.fillText(fine ? `${clock(times[i])}.${Math.floor((times[i] % 1) * 10)}` : clock(times[i]), x + s.thumbW / 2, y + L.thumbH + 5); g.textAlign = 'left'; }
      }
      show([{ name: `${baseName(cur.file.name)}-contact-sheet.${s.fmt}`, blob: await encode(sheet), note: `${n} frames · ${L.width}×${L.height}` }], 'Your contact sheet is ready', t0);
    }), { variant: 'secondary', iconName: 'LayoutGrid' });

    work.replaceChildren(h('div', { class: 'work-grid' },
      h('div', { class: 'card stack' },
        h('div', { class: 'panel-head' }, h('h3', {}, cur.file.name), button('Change video', () => { dispose(); work.replaceChildren(); out.replaceChildren(); status.clear(); dz.hidden = false; }, { variant: 'ghost', iconName: 'RefreshCw' })),
        player,
        h('div', { class: 'mt-info' }, `${formatTime(cur.duration)} · ${cur.width}×${cur.height} · ${formatBytes(cur.file.size)}`),
        h('div', { class: 'm3-row' }, step(-1 / 30), h('div', { class: 'm3-grow' }, timeIn), step(1 / 30)),
        h('p', { class: 'field-hint' }, 'Pause on the moment you want (or type a time), then save it. The image has the video\'s full resolution.'),
        h('div', { class: 'run-row' }, oneBtn)),
      h('div', { class: 'card stack' },
        field('Image format', segmented([['jpg', 'JPG'], ['png', 'PNG'], ['webp', 'WebP']], s.fmt, (v) => { s.fmt = v; })),
        h('h3', {}, 'Whole video'),
        field('Number of frames', numberInput(s.count, { min: 1, max: 200, step: 1, onChange: (v) => { s.count = v; } }), 'Spread evenly from start to end.'),
        h('div', { class: 'run-row' }, manyBtn),
        h('div', { class: 'grid2' },
          field('Sheet columns', numberInput(s.cols, { min: 1, max: 12, step: 1, onChange: (v) => { s.cols = v; } })),
          field('Thumbnail width', select([[160, '160 px'], [240, '240 px'], [320, '320 px'], [480, '480 px'], [640, '640 px']], s.thumbW, (v) => { s.thumbW = +v; }))),
        checkbox('Show the time under each thumbnail', s.stamps, (v) => { s.stamps = v; }),
        checkbox('Add a header with the file name and details', s.header, (v) => { s.header = v; }),
        checkbox('Dark background', s.dark, (v) => { s.dark = v; }),
        h('div', { class: 'run-row' }, sheetBtn))));
  }

  return () => dispose();
}
