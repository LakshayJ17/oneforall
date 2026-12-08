import { simpleTool, h, field, slider, select, colorInput, checkbox, numberInput, segmented } from '../../ui.js';
import { IMAGE_ACCEPT, decode, encodeGIF, describeDims } from './_image-lib.js';

function frameCanvas(dec, W, H, o) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!o.transparent) { ctx.fillStyle = o.bg; ctx.fillRect(0, 0, W, H); }
  const s = o.fit === 'cover' ? Math.max(W / dec.width, H / dec.height) : Math.min(W / dec.width, H / dec.height);
  const w = dec.width * s, hh = dec.height * s;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(dec.src, (W - w) / 2, (H - hh) / 2, w, hh);
  return c;
}

export async function mount(root) {
  const cache = new Map();
  const getDec = async (f) => { if (!cache.has(f)) cache.set(f, await decode(f)); return cache.get(f); };
  const stage = h('div', { class: 'ofa-img-stage', style: { minHeight: '160px' } });
  let timer = 0, tok = 0;

  async function preview(state) {
    clearTimeout(timer);
    const t = ++tok;
    if (!state.files.length) return;
    const decs = await Promise.all(state.files.map(getDec)).catch(() => null);
    if (!decs || t !== tok) return;
    const o = state.opts;
    const [W, H] = dims(decs, o);
    const s = Math.min(1, 320 / Math.max(W, H));
    const frames = order(decs, o).map((d) => frameCanvas(d, Math.max(1, Math.round(W * s)), Math.max(1, Math.round(H * s)), o));
    let i = 0;
    const cv = document.createElement('canvas');
    cv.width = frames[0].width; cv.height = frames[0].height;
    const ctx = cv.getContext('2d');
    stage.replaceChildren(cv);
    const step = () => {
      if (t !== tok) return;
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(frames[i], 0, 0);
      i = (i + 1) % frames.length;
      timer = setTimeout(step, Math.max(20, o.delay));
    };
    step();
  }

  function dims(decs, o) {
    const first = decs[0];
    const ratio = o.ratio === 'first' ? first.width / first.height : o.ratio === '1:1' ? 1 : o.ratio === '16:9' ? 16 / 9 : o.ratio === '4:3' ? 4 / 3 : 9 / 16;
    const W = Math.max(16, Math.min(2000, Math.round(o.width || 480)));
    return [W, Math.max(16, Math.round(W / ratio))];
  }
  function order(decs, o) {
    return o.boomerang && decs.length > 2 ? [...decs, ...decs.slice(1, -1).reverse()] : decs;
  }

  simpleTool(root, {
    accept: IMAGE_ACCEPT,
    multiple: true,
    minFiles: 2,
    dropLabel: 'Choose frames (images)',
    dropHint: 'Each image becomes one frame. Drag to reorder.',
    describe: describeDims,
    actionLabel: 'Create GIF',
    defaults: { delay: 500, width: 480, ratio: 'first', fit: 'contain', bg: '#ffffff', transparent: false, loop: 0, loopCount: 3, boomerang: false },
    options: (state) => {
      const o = state.opts;
      const re = () => preview(state);
      const fpsText = () => `${(1000 / o.delay).toFixed(1)} frames per second. GIF timing has 10 ms resolution.`;
      const fps = h('span', { class: 'field-hint', style: { marginTop: '-8px' } }, fpsText());
      const loopN = field('Repeat count', numberInput(o.loopCount, { min: 1, max: 100, onChange: (v) => { o.loopCount = v || 1; } }));
      const bgField = field('Background', colorInput(o.bg, (v) => { o.bg = v; re(); }));
      const sync = () => { loopN.hidden = o.loop !== 'n'; bgField.hidden = o.transparent; };
      sync();
      setTimeout(re, 0);
      return h('div', {},
        stage,
        field('Frame duration', slider(o.delay, { min: 20, max: 3000, step: 10, onChange: (v) => { o.delay = v; fps.textContent = fpsText(); re(); }, format: (v) => `${(v / 1000).toFixed(2)}s` })),
        fps,
        h('div', { class: 'grid2' },
          field('Width (px)', numberInput(o.width, { min: 16, max: 2000, onChange: (v) => { if (v >= 16) { o.width = v; re(); } } })),
          field('Aspect ratio', select([['first', 'Same as first image'], ['1:1', 'Square 1:1'], ['16:9', '16:9'], ['4:3', '4:3'], ['9:16', '9:16 (vertical)']], o.ratio, (v) => { o.ratio = v; re(); }))),
        field('Fit', segmented([['contain', 'Fit (letterbox)'], ['cover', 'Fill (crop)']], o.fit, (v) => { o.fit = v; re(); })),
        field('Loop', select([[0, 'Forever'], [-1, 'Play once'], ['n', 'Repeat N times']], o.loop, (v) => { o.loop = v === 'n' ? 'n' : +v; sync(); })),
        loopN,
        checkbox('Boomerang (play forward, then backward)', o.boomerang, (v) => { o.boomerang = v; re(); }),
        checkbox('Transparent background', o.transparent, (v) => { o.transparent = v; sync(); re(); }),
        bgField);
    },
    async run(state, status) {
      const o = state.opts;
      status.busy('Loading frames...');
      const decs = [];
      for (const f of state.files) decs.push(await getDec(f));
      const [W, H] = dims(decs, o);
      const frames = order(decs, o).map((d) => ({ canvas: frameCanvas(d, W, H, o), delay: o.delay }));
      status.busy('Encoding GIF...', 0);
      // NETSCAPE loop count: 0 = forever; n = play n+1 times in most viewers → use n-1 for "repeat N".
      const loop = o.loop === 'n' ? Math.max(0, (o.loopCount || 1) - 1) || -1 : o.loop;
      const blob = await encodeGIF(frames, { loop, onProgress: (p) => status.progress(p, `Encoding frame ${Math.round(p * frames.length)}/${frames.length}...`) });
      return [{ name: 'animation.gif', blob, note: `${W}×${H} · ${frames.length} frames` }];
    },
  });
  return () => { tok++; clearTimeout(timer); for (const d of cache.values()) d.close(); };
}
