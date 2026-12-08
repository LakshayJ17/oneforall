import { h, icon, button, results, createStatus, baseName, errorMessage } from '../../ui.js';
import { openPdfjs, loadPdfLib, getPdfLib, renderPage, pdfBlob } from '../../lib/pdf.js';
import { singleFileFlow, pageRotation, visibleToUser, visibleSize } from './_pdf2-common.js';
import { signatureCreator } from './_sign-pad.js';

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
        status.busy('Signing...');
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
