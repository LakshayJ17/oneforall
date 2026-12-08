import { h, field, segmented, select, colorInput, input, dropzone, loadImage, canvasToBlob } from '../../ui.js';
import { mediaTool, MEDIA_ACCEPT, inName, runJob, getDuration, outName } from '../video/_media-common.js';
import { outBlob } from '../../lib/ffmpeg.js';
import { note } from './_audio2-common.js';

/** A finished MP4 has a 'moov' box (at the start with +faststart); truncated output doesn't. */
function hasMoov(d) {
  const scan = (a, b) => { for (let i = a; i < b - 4; i++) if (d[i] === 0x6d && d[i + 1] === 0x6f && d[i + 2] === 0x6f && d[i + 3] === 0x76) return true; return false; };
  return scan(0, Math.min(d.length, 4 << 20)) || scan(Math.max(0, d.length - (4 << 20)), d.length);
}

const SIZES = { '720p': [1280, 720], '1080p': [1920, 1080], square: [1080, 1080], vertical: [1080, 1920] };

/** Paint the still background frame (image / color / gradient + title text). */
async function renderBackground(s, W, H, bandH) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  if (s.bg === 'image' && s.image) {
    const img = await loadImage(s.image);
    const iw = img.naturalWidth, ih = img.naturalHeight;
    // Blurred "cover" fill behind a centered "contain" copy, like music videos/podcasts.
    const cover = Math.max(W / iw, H / ih);
    ctx.filter = 'blur(40px) brightness(0.55)';
    ctx.drawImage(img, (W - iw * cover) / 2, (H - ih * cover) / 2, iw * cover, ih * cover);
    ctx.filter = 'none';
    if (s.fit === 'cover') {
      ctx.drawImage(img, (W - iw * cover) / 2, (H - ih * cover) / 2, iw * cover, ih * cover);
    } else {
      const textSpace = s.title || s.subtitle ? H * 0.16 : 0;
      const availH = H - bandH - textSpace - H * 0.08;
      const k = Math.min((W * 0.9) / iw, availH / ih);
      const dw = iw * k, dh = ih * k;
      ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 40;
      ctx.drawImage(img, (W - dw) / 2, H * 0.04 + (availH - dh) / 2, dw, dh);
      ctx.shadowBlur = 0;
    }
  } else if (s.bg === 'gradient') {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, s.color1); g.addColorStop(1, s.color2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = s.color1; ctx.fillRect(0, 0, W, H);
  }
  // Title + subtitle above the visualizer band.
  const base = H - bandH - H * 0.05;
  ctx.textAlign = 'center';
  ctx.fillStyle = s.textColor;
  ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 12;
  const fit = (text, size, weight) => {
    let sz = size;
    ctx.font = `${weight} ${sz}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
    while (ctx.measureText(text).width > W * 0.9 && sz > 12) { sz -= 2; ctx.font = `${weight} ${sz}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`; }
    return sz;
  };
  const short = Math.min(W, H);
  if (s.subtitle) { fit(s.subtitle, Math.round(short * 0.04), 500); ctx.fillText(s.subtitle, W / 2, base); }
  if (s.title) { fit(s.title, Math.round(short * 0.065), 800); ctx.fillText(s.title, W / 2, s.subtitle ? base - short * 0.06 : base); }
  return canvasToBlob(c, 'image/png');
}

export async function mount(root) {
  return mediaTool(root, {
    accept: MEDIA_ACCEPT,
    audioOnly: true,
    dropLabel: 'Choose an audio file',
    dropHint: 'MP3, WAV, M4A, FLAC... Turn music or podcasts into an MP4 for YouTube or social media.',
    defaults: { size: '720p', bg: 'gradient', fit: 'contain', image: null, color1: '#4f46e5', color2: '#db2777', textColor: '#ffffff', title: '', subtitle: '', visual: 'waveform', waveColor: '#ffffff', fps: 24 },
    actionLabel: 'Create video',
    options(state, ctx) {
      const s = state.opts;
      const f = state.files[0];
      if (s.forFile !== f) { s.forFile = f; s.title = f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' '); }
      const preview = h('img', { class: 'a2-thumb', alt: 'Video frame preview' });
      let url = null;
      ctx.bag.push(() => { if (url) URL.revokeObjectURL(url); });
      let t = 0;
      const refresh = () => {
        clearTimeout(t);
        t = setTimeout(async () => {
          const [W, H] = SIZES[s.size];
          const bandH = s.visual === 'static' ? 0 : Math.round(H * 0.22);
          try {
            const b = await renderBackground(s, Math.round(W / 2), Math.round(H / 2), Math.round(bandH / 2));
            if (url) URL.revokeObjectURL(url);
            url = URL.createObjectURL(b);
            preview.src = url;
          } catch { /* ignore preview errors */ }
        }, 120);
      };
      const imgName = h('span', { class: 'muted small' }, s.image ? s.image.name : 'No image chosen');
      const imgDz = dropzone({ accept: 'image/*', compact: true, label: 'Choose cover image', onFiles: ([img]) => { s.image = img; imgName.textContent = img.name; refresh(); } });
      const imgBox = h('div', { class: 'stack' }, imgDz, imgName,
        field('Image fit', segmented([['contain', 'Centered (album art)'], ['cover', 'Fill frame']], s.fit, (v) => { s.fit = v; refresh(); })));
      const colorBox = h('div', { class: 'a2-row' }, field('Color', colorInput(s.color1, (v) => { s.color1 = v; refresh(); })),
        h('div', { class: 'grad2' }, field('Second color', colorInput(s.color2, (v) => { s.color2 = v; refresh(); }))));
      const syncBg = () => { imgBox.hidden = s.bg !== 'image'; colorBox.hidden = s.bg === 'image'; colorBox.querySelector('.grad2').hidden = s.bg !== 'gradient'; };
      syncBg();
      refresh();
      return h('div', { class: 'stack' },
        preview,
        field('Background', segmented([['gradient', 'Gradient'], ['color', 'Solid color'], ['image', 'Image']], s.bg, (v) => { s.bg = v; syncBg(); refresh(); })),
        imgBox, colorBox,
        field('Title', input({ value: s.title, placeholder: 'Song or episode title', oninput: (e) => { s.title = e.target.value; refresh(); } })),
        field('Subtitle', input({ value: s.subtitle, placeholder: 'Artist, show name...', oninput: (e) => { s.subtitle = e.target.value; refresh(); } })),
        h('div', { class: 'a2-row' }, field('Text color', colorInput(s.textColor, (v) => { s.textColor = v; refresh(); }))),
        field('Visualizer', segmented([['waveform', 'Waveform'], ['bars', 'Frequency bars'], ['spectrum', 'Spectrum'], ['static', 'None (fastest)']], s.visual, (v) => { s.visual = v; refresh(); })),
        h('div', { class: 'grid2' },
          field('Video size', select([['720p', '1280×720 (HD)'], ['1080p', '1920×1080 (Full HD)'], ['square', '1080×1080 (square)'], ['vertical', '1080×1920 (vertical / Stories)']], s.size, (v) => { s.size = v; refresh(); })),
          field('Visualizer color', colorInput(s.waveColor, (v) => { s.waveColor = v; }))),
        note('A still image renders very quickly. Animated visualizers render every frame on your device, so allow roughly real-time or slower for long tracks.'));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      if (s.bg === 'image' && !s.image) throw new Error('Choose a cover image, or switch the background to a color.');
      const duration = await getDuration(f, (x) => status.busy(x));
      if (!Number.isFinite(duration) || duration <= 0) throw new Error('Could not read the audio length.');
      const [W, H] = SIZES[s.size];
      const bandH = s.visual === 'static' ? 0 : Math.round(H * 0.22 / 2) * 2;
      status.busy('Drawing background...');
      const bg = await renderBackground(s, W, H, bandH);
      const an = inName(f, 1);
      const col = s.waveColor.replace('#', '0x');
      const fps = s.visual === 'static' ? 2 : s.fps;
      const args = ['-loop', '1', '-framerate', String(fps), '-i', 'bg.png', '-i', an];
      const y = H - bandH - Math.round(H * 0.02);
      if (s.visual === 'static') {
        args.push('-map', '0:v', '-map', '1:a:0', '-vf', 'format=yuv420p', '-tune', 'stillimage');
      } else {
        let vis;
        if (s.visual === 'waveform') vis = `showwaves=s=${W}x${bandH}:mode=cline:rate=${fps}:colors=${col}:scale=sqrt:draw=full`;
        else if (s.visual === 'bars') vis = `showfreqs=s=${W}x${bandH}:mode=bar:ascale=sqrt:fscale=log:win_size=2048:colors=${col}:rate=${fps}`;
        else vis = `showspectrum=s=${W}x${bandH}:slide=scroll:mode=combined:color=intensity:scale=log:fscale=log,fps=${fps}`;
        const graph = `[1:a:0]aformat=channel_layouts=mono,${vis},format=rgba[w];[0:v][w]overlay=0:${y}:shortest=1:format=auto,format=yuv420p[v]`;
        args.push('-filter_complex', graph, '-map', '[v]', '-map', '1:a:0');
      }
      args.push('-t', duration.toFixed(3), '-c:v', 'libx264', '-preset', s.visual === 'static' ? 'veryfast' : 'ultrafast', '-crf', '23', '-r', String(fps),
        '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-movflags', '+faststart', 'out.mp4');
      const [res] = await runJob(status, { inputs: [{ name: 'bg.png', file: bg }, { name: an, file: f }], args, output: 'out.mp4', duration, label: 'Rendering video' });
      if (!hasMoov(res.data)) throw new Error('Rendering stopped before the video was finished. Try the "None" visualizer or a smaller video size.');
      return [{ name: outName(f, '', 'mp4'), blob: outBlob(res.data, 'video/mp4'), note: `${W}×${H}` }];
    },
  });
}

