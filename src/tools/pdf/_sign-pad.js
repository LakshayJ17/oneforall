// Signature creator (Draw / Type / Upload) shared by Sign PDF and Edit PDF.
import { h, button, field, segmented, slider, checkbox, input, dropzone, loadImage, canvasToBlob, makeCanvas, errorMessage } from '../../ui.js';
import { contentBounds } from './_pdf2-common.js';

const COLORS = [['#111111', 'Black'], ['#1a3fb8', 'Blue'], ['#b3261e', 'Red'], ['#0b7a3e', 'Green']];
const FONTS = [
  ['Elegant', "'Snell Roundhand', 'Segoe Script', 'Apple Chancery', cursive"],
  ['Brush', "'Brush Script MT', 'Brush Script Std', 'Segoe Script', cursive"],
  ['Handwritten', "'Bradley Hand', 'Segoe Print', 'Comic Sans MS', cursive"],
  ['Formal', "'Savoye LET', 'Lucida Handwriting', 'Apple Chancery', cursive"],
  ['Casual', "'Noteworthy', 'Chalkboard SE', 'Comic Sans MS', cursive"],
  ['Classic', "Georgia, 'Times New Roman', serif"],
];

let sigSeq = 0;

/** Crop a transparent canvas to its ink, with padding. Returns a signature object or null. */
async function canvasToSignature(canvas, pad = 6) {
  const b = contentBounds(canvas, { alphaOnly: true });
  if (!b) return null;
  const x = Math.max(0, b.x - pad), y = Math.max(0, b.y - pad);
  const w = Math.min(canvas.width - x, b.w + pad * 2), hgt = Math.min(canvas.height - y, b.h + pad * 2);
  const out = makeCanvas(w, hgt);
  out.getContext('2d').drawImage(canvas, x, y, w, hgt, 0, 0, w, hgt);
  const blob = await canvasToBlob(out, 'image/png');
  return { id: ++sigSeq, url: URL.createObjectURL(blob), png: new Uint8Array(await blob.arrayBuffer()), w, h: hgt };
}

/** Render text to a transparent canvas → signature. */
function textSignature(text, fontFamily, color, { italic = false, size = 120 } = {}) {
  const c = makeCanvas(10, 10);
  let ctx = c.getContext('2d');
  const font = `${italic ? 'italic ' : ''}${size}px ${fontFamily}`;
  ctx.font = font;
  const m = ctx.measureText(text);
  c.width = Math.ceil(m.width + size);
  c.height = Math.ceil(size * 1.9);
  ctx = c.getContext('2d');
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, size / 2, c.height / 2);
  return canvasToSignature(c);
}

/* ------------------------------------------------------------------ */
/* Signature creator (Draw / Type / Upload)                            */
/* ------------------------------------------------------------------ */

export function signatureCreator(onCreate, { dateButton = true } = {}) {
  const st = { tab: 'draw', color: COLORS[0][0], width: 3, text: '', font: 0, removeBg: true, upload: null };

  // --- Draw
  const pad = h('canvas', { class: 'p2-pad' });
  let drawing = false, pts = [], hasInk = false;
  const sizePad = () => {
    const r = pad.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const w = Math.round(r.width * dpr), hh = Math.round(r.height * dpr);
    if (pad.width !== w || pad.height !== hh) {
      const old = hasInk ? pad.toDataURL() : null;
      pad.width = w; pad.height = hh;
      if (old) loadImage(old).then((img) => pad.getContext('2d').drawImage(img, 0, 0, w, hh));
    }
  };
  const ro = new ResizeObserver(sizePad);
  ro.observe(pad);
  const pos = (e) => { const r = pad.getBoundingClientRect(); return { x: (e.clientX - r.left) * (pad.width / r.width), y: (e.clientY - r.top) * (pad.height / r.height) }; };
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sizePad();
    pad.setPointerCapture(e.pointerId);
    drawing = true;
    pts = [pos(e)];
    const ctx = pad.getContext('2d');
    const dpr = pad.width / pad.getBoundingClientRect().width;
    ctx.fillStyle = st.color;
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, (st.width * dpr) / 2, 0, Math.PI * 2);
    ctx.fill();
    hasInk = true;
  });
  pad.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    const ctx = pad.getContext('2d');
    const dpr = pad.width / pad.getBoundingClientRect().width;
    ctx.strokeStyle = st.color;
    ctx.lineWidth = st.width * dpr;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const ev of evs) {
      const p = pos(ev);
      pts.push(p);
      const n = pts.length;
      if (n < 3) continue;
      // Smooth: quadratic curve through midpoints
      const a = pts[n - 3], b = pts[n - 2], c = pts[n - 1];
      ctx.beginPath();
      ctx.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
      ctx.quadraticCurveTo(b.x, b.y, (b.x + c.x) / 2, (b.y + c.y) / 2);
      ctx.stroke();
    }
  });
  const end = () => { drawing = false; pts = []; };
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
  const clearPad = () => { pad.getContext('2d').clearRect(0, 0, pad.width, pad.height); hasInk = false; };

  const allColorBtns = []; // swatches in every pane share one selection
  const colorRow = () => {
    const wrap = h('div', { class: 'p2-colors' });
    const btns = COLORS.map(([c, name]) => {
      const b = h('button', { type: 'button', class: 'p2-color' + (c === st.color ? ' active' : ''), title: name, 'aria-label': name, style: { background: c }, 'data-color': c,
        onclick: () => { st.color = c; allColorBtns.forEach((x) => x.classList.toggle('active', x.dataset.color === c)); updateType(); } });
      allColorBtns.push(b);
      return b;
    });
    wrap.append(...btns);
    return wrap;
  };

  const drawPane = h('div', { class: 'stack' },
    h('div', { class: 'p2-pad-wrap' }, pad, h('div', { class: 'p2-pad-line' })),
    h('div', { class: 'row', style: { alignItems: 'center', justifyContent: 'space-between' } },
      colorRow(),
      button('Clear', clearPad, { variant: 'ghost', iconName: 'Eraser', class: 'btn btn-ghost btn-sm' })),
    field('Pen thickness', slider(st.width, { min: 1, max: 8, step: 0.5, onChange: (v) => { st.width = v; }, format: (v) => `${v}px` })));

  // --- Type
  const typePrev = h('div', { class: 'p2-type-preview' }, 'Your name');
  const fontBtns = FONTS.map(([label, fam], i) => h('button', { type: 'button', class: 'p2-font' + (i === st.font ? ' active' : ''), style: { fontFamily: fam }, title: label,
    onclick: () => { st.font = i; fontBtns.forEach((b, k) => b.classList.toggle('active', k === i)); updateType(); } }, label));
  function updateType() {
    typePrev.textContent = st.text || 'Your name';
    typePrev.style.fontFamily = FONTS[st.font][1];
    typePrev.style.fontStyle = st.font === 5 ? 'italic' : 'normal';
    typePrev.style.color = st.color;
    typePrev.style.opacity = st.text ? '1' : '.35';
    fontBtns.forEach((b) => { b.textContent = st.text || b.title; });
  }
  const typeIn = input({ placeholder: 'Type your name', maxlength: 80, oninput: (e) => { st.text = e.target.value; updateType(); } });
  const typePane = h('div', { class: 'stack' }, typeIn, typePrev, h('div', { class: 'p2-fonts' }, fontBtns), colorRow());
  updateType();

  // --- Upload
  const upPrev = h('img', { class: 'p2-upload-prev', alt: 'Uploaded signature', hidden: true });
  let upSig = null;
  async function processUpload() {
    if (!st.upload) return;
    const img = await loadImage(st.upload);
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = makeCanvas(img.naturalWidth * scale, img.naturalHeight * scale);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, c.width, c.height);
    if (st.removeBg) {
      const d = ctx.getImageData(0, 0, c.width, c.height);
      const px = d.data;
      for (let i = 0; i < px.length; i += 4) {
        const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
        // fade near-white pixels to transparent (soft edge between 200 and 240)
        if (lum >= 240) px[i + 3] = 0;
        else if (lum > 200) px[i + 3] = Math.round(px[i + 3] * (240 - lum) / 40);
      }
      ctx.putImageData(d, 0, 0);
    }
    upSig = await canvasToSignature(c, 2);
    if (upSig) { upPrev.src = upSig.url; upPrev.hidden = false; }
  }
  const upDrop = dropzone({ accept: 'image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp', compact: true, label: 'Choose signature image',
    onFiles: async ([f]) => { st.upload = f; try { await processUpload(); } catch (e) { alert(errorMessage(e)); } } });
  const uploadPane = h('div', { class: 'stack' }, upDrop, upPrev,
    checkbox('Remove white background', st.removeBg, async (v) => { st.removeBg = v; await processUpload(); }),
    h('p', { class: 'field-hint' }, 'Tip: a photo of your signature on white paper works well.'));

  const panes = { draw: drawPane, type: typePane, upload: uploadPane };
  const paneBox = h('div', {}, drawPane);
  const tabs = segmented([['draw', 'Draw'], ['type', 'Type'], ['upload', 'Upload']], st.tab, (v) => { st.tab = v; paneBox.replaceChildren(panes[v]); if (v === 'draw') requestAnimationFrame(sizePad); if (v === 'type') typeIn.focus(); });

  const msg = h('div', { class: 'dz-error', hidden: true });
  const addBtn = button('Place signature', async () => {
    msg.hidden = true;
    let sig = null;
    try {
      if (st.tab === 'draw') sig = hasInk ? await canvasToSignature(pad) : null;
      else if (st.tab === 'type') sig = st.text.trim() ? await textSignature(st.text.trim(), FONTS[st.font][1], st.color, { italic: st.font === 5 }) : null;
      else sig = upSig;
    } catch (e) { msg.textContent = errorMessage(e); msg.hidden = false; return; }
    if (!sig) {
      msg.textContent = st.tab === 'draw' ? 'Draw your signature first.' : st.tab === 'type' ? 'Type your name first.' : 'Choose an image first.';
      msg.hidden = false;
      return;
    }
    onCreate(sig);
  }, { iconName: 'PenTool', class: 'btn btn-primary' });

  const dateBtn = button('Add today\'s date', async () => {
    const d = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    const sig = await textSignature(d, "Helvetica, Arial, sans-serif", st.color, { size: 90 });
    if (sig) onCreate(sig, { width: 0.22 });
  }, { variant: 'secondary', iconName: 'CalendarDays', class: 'btn btn-secondary btn-sm' });

  const el = h('div', { class: 'card stack' },
    h('h3', {}, 'Create your signature'),
    tabs, paneBox, msg,
    h('div', { class: 'row', style: { alignItems: 'center' } }, addBtn, dateButton ? dateBtn : null));
  return { el, destroy: () => ro.disconnect() };
}
