import { h, icon, button, field, segmented, slider, checkbox, input, results, dropzone, createStatus, loadImage, canvasToBlob, makeCanvas, baseName, errorMessage } from '../../ui.js';
import { openPdfjs, loadPdfLib, getPdfLib, renderPage, pdfBlob } from '../../lib/pdf.js';
import { singleFileFlow, contentBounds, pageRotation, visibleToUser, visibleSize } from './_pdf2-common.js';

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

function signatureCreator(onCreate) {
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
    h('div', { class: 'row', style: { alignItems: 'center' } }, addBtn, dateBtn));
  return { el, destroy: () => ro.disconnect() };
}

/* ------------------------------------------------------------------ */
/* Tool                                                                */
/* ------------------------------------------------------------------ */

export async function mount(root) {
  return singleFileFlow(root, {
    dropLabel: 'Choose a PDF to sign',
    dropHint: 'Your document and signature never leave your device.',
    async onFile(file, area) {
      const status = createStatus();
      const pdf = await openPdfjs(file);
      const n = pdf.numPages;
      const sizes = []; // visible size (pt) per page
      for (let i = 1; i <= n; i++) {
        const vp = (await pdf.getPage(i)).getViewport({ scale: 1 });
        sizes.push({ w: vp.width, h: vp.height });
      }
      let cur = 0;
      let token = 0;
      const placements = []; // { sig, page: idx|'all', fx, fy, fw, fh }

      const stage = h('div', { class: 'p2-stage' });
      const pageLabel = h('span', {});
      const prevBtn = h('button', { type: 'button', class: 'icon-btn', title: 'Previous page', 'aria-label': 'Previous page', onclick: () => go(cur - 1) }, icon('ChevronLeft', 18));
      const nextBtn = h('button', { type: 'button', class: 'icon-btn', title: 'Next page', 'aria-label': 'Next page', onclick: () => go(cur + 1) }, icon('ChevronRight', 18));
      const viewer = h('div', { class: 'p2-viewer' }, h('div', { class: 'p2-pager' }, prevBtn, pageLabel, nextBtn), stage,
        h('p', { class: 'field-hint', style: { textAlign: 'center' } }, 'Drag a signature to move it. Drag the round handle to resize.'));

      async function go(i) {
        if (i < 0 || i >= n) return;
        cur = i;
        const my = ++token;
        pageLabel.textContent = `Page ${cur + 1} of ${n}`;
        prevBtn.disabled = cur === 0;
        nextBtn.disabled = cur === n - 1;
        const avail = Math.min(820, Math.max(260, viewer.clientWidth - 30));
        const { w, h: hh } = sizes[cur];
        const maxH = Math.max(420, window.innerHeight - 150); // whole page visible without scrolling
        const cssW = Math.min(avail, (maxH * w) / hh); // keep tall pages from getting huge
        stage.style.width = `${cssW}px`;
        stage.style.aspectRatio = `${w} / ${hh}`;
        const page = await pdf.getPage(cur + 1);
        const canvas = await renderPage(page, (cssW / w) * Math.max(1, window.devicePixelRatio || 1));
        if (my !== token) return;
        stage.replaceChildren(canvas);
        drawPlacements();
      }

      function drawPlacements() {
        stage.querySelectorAll('.p2-sig').forEach((e) => e.remove());
        placements.forEach((p) => { if (p.page === 'all' || p.page === cur) stage.append(placementEl(p)); });
        renderList();
      }

      function aspectFrac(p, pageIdx) {
        // fh for a given fw so the image keeps its aspect ratio on this page
        const s = sizes[pageIdx];
        return p.fw * (s.w / s.h) * (p.sig.h / p.sig.w);
      }

      function placementEl(p) {
        const el = h('div', { class: 'p2-sig' + (p.page === 'all' ? ' all-pages' : ''), title: 'Drag to move' }, h('img', { src: p.sig.url, alt: 'Signature', draggable: 'false' }));
        const place = () => { el.style.left = `${p.fx * 100}%`; el.style.top = `${p.fy * 100}%`; el.style.width = `${p.fw * 100}%`; el.style.height = `${p.fh * 100}%`; };
        place();
        const handle = h('div', { class: 'p2-sig-handle', title: 'Resize' });
        const del = h('button', { type: 'button', class: 'p2-sig-del', title: 'Remove', 'aria-label': 'Remove signature', onclick: (e) => { e.stopPropagation(); remove(p); } }, icon('X', 14));
        el.append(handle, del);
        let mode = null, sx = 0, sy = 0, start = null;
        const down = (m) => (e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          e.preventDefault(); e.stopPropagation();
          mode = m; sx = e.clientX; sy = e.clientY; start = { ...p };
          el.setPointerCapture(e.pointerId);
        };
        el.addEventListener('pointerdown', down('move'));
        handle.addEventListener('pointerdown', (e) => { down('resize')(e); });
        el.addEventListener('pointermove', (e) => {
          if (!mode) return;
          const r = stage.getBoundingClientRect();
          const dx = (e.clientX - sx) / r.width, dy = (e.clientY - sy) / r.height;
          if (mode === 'move') {
            p.fx = Math.min(1 - p.fw, Math.max(0, start.fx + dx));
            p.fy = Math.min(1 - p.fh, Math.max(0, start.fy + dy));
          } else {
            let fw = Math.max(0.03, start.fw + dx);
            fw = Math.min(fw, 1 - p.fx);
            let fh = aspectFrac({ ...p, fw }, cur);
            if (p.fy + fh > 1) { fh = 1 - p.fy; fw = fh / aspectFrac({ ...p, fw: 1 }, cur); }
            p.fw = fw; p.fh = fh;
          }
          place();
        });
        const up = () => { mode = null; };
        el.addEventListener('pointerup', up);
        el.addEventListener('pointercancel', up);
        // keyboard nudging
        el.tabIndex = 0;
        el.addEventListener('keydown', (e) => {
          const step = e.shiftKey ? 0.02 : 0.005;
          const k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
          if (k) { e.preventDefault(); p.fx = Math.min(1 - p.fw, Math.max(0, p.fx + k[0])); p.fy = Math.min(1 - p.fh, Math.max(0, p.fy + k[1])); place(); }
          if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(p); }
        });
        return el;
      }

      function remove(p) {
        const i = placements.indexOf(p);
        if (i >= 0) placements.splice(i, 1);
        drawPlacements();
      }

      const list = h('ul', { class: 'p2-placed' });
      const emptyNote = h('p', { class: 'field-hint' }, 'No signatures placed yet.');
      function renderList() {
        emptyNote.hidden = placements.length > 0;
        list.replaceChildren(...placements.map((p, i) => h('li', {},
          h('img', { src: p.sig.url, alt: '' }),
          h('span', { class: 'grow' }, `#${i + 1} · `, p.page === 'all' ? 'every page' : h('a', { href: '#', onclick: (e) => { e.preventDefault(); go(p.page); } }, `page ${p.page + 1}`)),
          h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: p.page === 'all',
            onchange: (e) => {
              if (e.target.checked) p.page = 'all';
              else p.page = cur;
              drawPlacements();
            } }), 'All pages'),
          h('button', { type: 'button', class: 'icon-btn danger', title: 'Remove', onclick: () => remove(p) }, icon('Trash2', 16)))));
      }

      function addSignature(sig, { width } = {}) {
        const s = sizes[cur];
        let fw = width || 0.3;
        let fh = fw * (s.w / s.h) * (sig.h / sig.w);
        if (fh > 0.25) { fh = 0.25; fw = fh / ((s.w / s.h) * (sig.h / sig.w)); }
        // pick a free spot (prefer the lower right, where signatures usually go)
        const onPage = placements.filter((p) => p.page === cur || p.page === 'all');
        const overlaps = (x, y) => onPage.some((p) => x < p.fx + p.fw && x + fw > p.fx && y < p.fy + p.fh && y + fh > p.fy);
        const fx = Math.max(0, Math.min(1 - fw, 0.62 - fw / 2));
        let fy = null;
        for (const cy of [0.72, 0.84, 0.6, 0.48, 0.36, 0.24, 0.12, 0.02]) {
          const y = Math.min(1 - fh, cy);
          if (!overlaps(fx, y)) { fy = y; break; }
        }
        if (fy == null) fy = Math.min(1 - fh, 0.72 + 0.03 * onPage.length);
        const placement = { sig, page: cur, fx, fy: Math.max(0, fy), fw, fh };
        placements.push(placement);
        drawPlacements();
        stage.querySelectorAll('.p2-sig')[stage.querySelectorAll('.p2-sig').length - 1]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }

      const creator = signatureCreator(addSignature);
      const resultBox = h('div', {});
      const signBtn = button('Sign & download PDF', sign, { iconName: 'Download', class: 'btn btn-primary btn-lg' });

      async function sign() {
        if (!placements.length) { status.error('Place at least one signature on the document first.'); return; }
        signBtn.disabled = true;
        status.busy('Signing…');
        try {
          const { degrees } = await getPdfLib();
          const doc = await loadPdfLib(file);
          const pages = doc.getPages();
          const embedded = new Map();
          for (const p of placements) {
            if (!embedded.has(p.sig.id)) embedded.set(p.sig.id, await doc.embedPng(p.sig.png));
            const img = embedded.get(p.sig.id);
            const targets = p.page === 'all' ? pages.map((_, i) => i) : [p.page];
            for (const idx of targets) {
              const page = pages[idx];
              const rot = pageRotation(page);
              const box = page.getCropBox();
              const vis = visibleSize(box, rot);
              // keep aspect on pages of a different shape
              const fh = p.page === 'all' ? p.fw * (vis.w / vis.h) * (p.sig.h / p.sig.w) : p.fh;
              const fy = Math.min(p.fy, 1 - fh);
              const vw = p.fw * vis.w, vh = fh * vis.h;
              const anchor = visibleToUser(p.fx * vis.w, fy * vis.h + vh, box, rot);
              page.drawImage(img, { x: anchor.x, y: anchor.y, width: vw, height: vh, rotate: degrees(rot) });
            }
          }
          const bytes = await doc.save();
          status.clear();
          resultBox.replaceChildren(results([{ name: `${baseName(file.name)}-signed.pdf`, blob: pdfBlob(bytes), note: `${placements.length} signature${placements.length > 1 ? 's' : ''}` }]));
          resultBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } catch (e) {
          console.error(e);
          status.error(errorMessage(e));
        } finally {
          signBtn.disabled = false;
        }
      }

      area.append(h('div', { class: 'p2-layout' },
        viewer,
        h('div', { class: 'p2-side' },
          creator.el,
          h('div', { class: 'card stack' }, h('h3', {}, 'Placed signatures'), emptyNote, list),
          signBtn,
          status.el,
          resultBox)));

      const onResize = () => { clearTimeout(onResize.t); onResize.t = setTimeout(() => go(cur), 200); };
      window.addEventListener('resize', onResize);
      await go(0);
      return () => {
        window.removeEventListener('resize', onResize);
        creator.destroy();
        pdf.destroy();
        placements.forEach((p) => URL.revokeObjectURL(p.sig.url));
      };
    },
  });
}
