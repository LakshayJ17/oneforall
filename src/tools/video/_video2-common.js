// Helpers for the video tools. Selectors prefixed .v2-
import './_video2.css';
import { h, extOf } from '../../ui.js';
import { getFFmpeg, runFFmpeg } from '../../lib/ffmpeg.js';
import { inName } from './_media-common.js';
import fontUrl from 'pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf?url';
import fontBoldUrl from 'pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf?url';

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const even = (n) => Math.max(2, Math.floor(n / 2) * 2);

/* ------------------------------------------------------------------ */
/* Visual stage: a video (or image) with an overlay layer on top       */
/* ------------------------------------------------------------------ */

/**
 * Builds a stage for region / position editing over a media preview.
 * preview = result of mediaPreview() (from ctx.preview). If the browser can't play the file,
 * a still frame is extracted with ffmpeg instead.
 * Returns { el, ready: Promise<{ w, h, target }>, overlay, contentRect() }
 * contentRect() → {left, top, width, height} of the displayed picture inside `el` (CSS px).
 */
export function mediaStage(file, preview, bag) {
  const overlay = h('div', { class: 'v2-overlay' });
  const el = h('div', { class: 'v2-stage' });
  let target = null;
  let srcW = 0;
  let srcH = 0;
  const ready = (async () => {
    const info = await preview.ready;
    const media = preview.media;
    if (info.playable && media && !media.hidden && media.videoWidth) {
      // Move the player into our stage so the overlay sits exactly on the picture.
      media.classList.add('v2-media');
      el.append(media, overlay);
      preview.el.prepend(el);
      target = media;
      srcW = media.videoWidth; srcH = media.videoHeight;
    } else {
      const still = await grabFrame(file, Math.min(1, (info.duration || 2) / 2));
      const url = URL.createObjectURL(still);
      bag.push(() => URL.revokeObjectURL(url));
      const img = h('img', { class: 'v2-media', src: url, alt: 'Video frame' });
      await img.decode().catch(() => {});
      el.append(img, overlay);
      preview.el.prepend(el);
      target = img;
      srcW = img.naturalWidth || info.width; srcH = img.naturalHeight || info.height;
    }
    return { w: srcW, h: srcH, target };
  })();
  function contentRect() {
    if (!target) return { left: 0, top: 0, width: 1, height: 1 };
    const sr = el.getBoundingClientRect();
    const tr = target.getBoundingClientRect();
    // object-fit: contain inside the target box
    const scale = Math.min(tr.width / srcW, tr.height / srcH);
    const w = srcW * scale;
    const hh = srcH * scale;
    return { left: tr.left - sr.left + (tr.width - w) / 2, top: tr.top - sr.top + (tr.height - hh) / 2, width: w, height: hh };
  }
  return { el, overlay, ready, contentRect };
}

/** Extract one PNG frame with ffmpeg (for formats the browser can't play). */
export async function grabFrame(file, t = 0) {
  const name = inName(file);
  const [res] = await runFFmpeg({
    inputs: [{ name, file }],
    args: ['-ss', String(t), '-i', name, '-frames:v', '1', '-f', 'image2', 'still.png'],
    output: 'still.png',
  });
  return new Blob([res.data], { type: 'image/png' });
}

/**
 * Draggable/resizable rectangle in source-pixel coordinates over a mediaStage.
 * opts: { stage, srcW, srcH, rect:{x,y,w,h}, aspect (w/h in source px, or null), minSize, onChange(rect), label, resizable }
 * Returns { set(rect), get(), setAspect(a), layout(), destroy() }
 */
export function regionEditor({ stage, srcW, srcH, rect, aspect = null, minSize = 16, onChange, label = '', resizable = true }) {
  let r = { ...rect };
  let ar = aspect;
  const box = h('div', { class: 'v2-box' + (resizable ? '' : ' v2-move-only') }, label ? h('span', { class: 'v2-box-label' }, label) : null);
  const handles = resizable ? ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((d) => h('div', { class: `v2-h v2-h-${d}`, 'data-d': d })) : [];
  box.append(...handles);
  const shades = [0, 1, 2, 3].map(() => h('div', { class: 'v2-shade' }));
  stage.overlay.append(...shades, box);

  function normalize(n) {
    n.w = clamp(n.w, Math.min(minSize, srcW), srcW);
    n.h = clamp(n.h, Math.min(minSize, srcH), srcH);
    if (ar) {
      // Fit the aspect inside the requested box, respecting frame bounds.
      if (n.w / n.h > ar) n.w = n.h * ar; else n.h = n.w / ar;
      if (n.w > srcW) { n.w = srcW; n.h = n.w / ar; }
      if (n.h > srcH) { n.h = srcH; n.w = n.h * ar; }
    }
    n.x = clamp(n.x, 0, srcW - n.w);
    n.y = clamp(n.y, 0, srcH - n.h);
    return n;
  }

  function layout() {
    const c = stage.contentRect();
    const k = c.width / srcW;
    const L = c.left + r.x * k;
    const T = c.top + r.y * k;
    const W = r.w * k;
    const H = r.h * k;
    Object.assign(box.style, { left: `${L}px`, top: `${T}px`, width: `${W}px`, height: `${H}px` });
    const [a, b, cc, d] = shades;
    Object.assign(a.style, { left: `${c.left}px`, top: `${c.top}px`, width: `${c.width}px`, height: `${Math.max(0, T - c.top)}px` });
    Object.assign(b.style, { left: `${c.left}px`, top: `${T + H}px`, width: `${c.width}px`, height: `${Math.max(0, c.top + c.height - T - H)}px` });
    Object.assign(cc.style, { left: `${c.left}px`, top: `${T}px`, width: `${Math.max(0, L - c.left)}px`, height: `${H}px` });
    Object.assign(d.style, { left: `${L + W}px`, top: `${T}px`, width: `${Math.max(0, c.left + c.width - L - W)}px`, height: `${H}px` });
  }

  function emit() { layout(); onChange && onChange({ ...r }); }

  box.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const d = ev.target.dataset && ev.target.dataset.d;
    const c = stage.contentRect();
    const k = c.width / srcW;
    const sx = ev.clientX;
    const sy = ev.clientY;
    const o = { ...r };
    box.setPointerCapture(ev.pointerId);
    const move = (m) => {
      const dx = (m.clientX - sx) / k;
      const dy = (m.clientY - sy) / k;
      let n = { ...o };
      if (!d) { n.x = o.x + dx; n.y = o.y + dy; n = normalize(n); }
      else {
        if (d.includes('e')) n.w = clamp(o.w + dx, minSize, srcW - o.x);
        if (d.includes('s')) n.h = clamp(o.h + dy, minSize, srcH - o.y);
        if (d.includes('w')) { const nx = clamp(o.x + dx, 0, o.x + o.w - minSize); n.w = o.w + (o.x - nx); n.x = nx; }
        if (d.includes('n')) { const ny = clamp(o.y + dy, 0, o.y + o.h - minSize); n.h = o.h + (o.y - ny); n.y = ny; }
        if (ar) {
          if (d === 'n' || d === 's') n.w = Math.min(n.h * ar, srcW - n.x);
          else if (d === 'e' || d === 'w') n.h = Math.min(n.w / ar, srcH - n.y);
          // Keep the box inside the frame on the far side, then fit the aspect.
          n.w = Math.min(n.w, d.includes('w') ? o.x + o.w : srcW - n.x);
          n.h = Math.min(n.h, d.includes('n') ? o.y + o.h : srcH - n.y);
          if (n.w / n.h > ar) n.w = n.h * ar; else n.h = n.w / ar;
          if (d.includes('w')) n.x = o.x + o.w - n.w;
          if (d.includes('n')) n.y = o.y + o.h - n.h;
        }
        n = normalize(n);
      }
      r = n;
      emit();
    };
    const up = () => { box.removeEventListener('pointermove', move); box.removeEventListener('pointerup', up); box.removeEventListener('pointercancel', up); };
    box.addEventListener('pointermove', move);
    box.addEventListener('pointerup', up);
    box.addEventListener('pointercancel', up);
  });

  const ro = new ResizeObserver(() => layout());
  ro.observe(stage.el);
  const onResize = () => layout();
  window.addEventListener('resize', onResize);
  r = normalize(r);
  layout();
  return {
    get: () => ({ ...r }),
    set: (n) => { r = normalize({ ...r, ...n }); emit(); },
    setAspect: (a) => {
      ar = a;
      if (a) {
        // Largest centered box of this aspect inside the frame.
        let w = srcW;
        let hh = w / a;
        if (hh > srcH) { hh = srcH; w = hh * a; }
        r = normalize({ x: (srcW - w) / 2, y: (srcH - hh) / 2, w, h: hh });
      } else r = normalize(r);
      emit();
    },
    layout,
    destroy: () => { ro.disconnect(); window.removeEventListener('resize', onResize); box.remove(); shades.forEach((s) => s.remove()); },
  };
}

/** Numeric x/y/w/h inputs bound to a region editor. Returns { el, update(rect) } */
export function rectInputs(onInput) {
  const mk = (k) => h('input', { class: 'input mono', type: 'number', min: 0, step: 2, 'aria-label': k, oninput: () => onInput(read()) });
  const ins = { x: mk('X'), y: mk('Y'), w: mk('Width'), h: mk('Height') };
  const read = () => ({ x: +ins.x.value || 0, y: +ins.y.value || 0, w: +ins.w.value || 0, h: +ins.h.value || 0 });
  const lab = (t, i) => h('label', { class: 'field' }, h('span', { class: 'field-label' }, t), i);
  const el = h('div', { class: 'v2-rect' }, lab('X', ins.x), lab('Y', ins.y), lab('Width', ins.w), lab('Height', ins.h));
  return {
    el,
    update(r) { for (const k of ['x', 'y', 'w', 'h']) if (document.activeElement !== ins[k]) ins[k].value = Math.round(r[k]); },
  };
}

/* ------------------------------------------------------------------ */
/* Text rendering → transparent PNG                                    */
/* ------------------------------------------------------------------ */

/**
 * Render text to a PNG Blob (any script/emoji the browser can draw).
 * o: { text, size(px), font, bold, italic, color, opacity, bg (css color or ''), bgOpacity, pad, align, outline (css color or ''), lineHeight }
 * Returns { blob, w, h } (even dimensions).
 */
export async function textPng(o) {
  const size = Math.max(4, Math.round(o.size || 32));
  const fontCss = `${o.italic ? 'italic ' : ''}${o.bold ? '700 ' : '400 '}${size}px ${o.font || 'Inter, Arial, sans-serif'}`;
  const lines = String(o.text || '').split(/\r?\n/);
  const m = document.createElement('canvas').getContext('2d');
  m.font = fontCss;
  const lh = Math.round(size * (o.lineHeight || 1.25));
  const widths = lines.map((l) => m.measureText(l || ' ').width);
  const pad = o.bg ? Math.round(o.pad != null ? o.pad : size * 0.35) : Math.round(size * 0.12) + (o.outline ? Math.ceil(size / 12) : 0);
  const w = even(Math.ceil(Math.max(...widths, 1) + pad * 2));
  const hh = even(Math.ceil(lh * lines.length + pad * 2 - (lh - size) + size * 0.25));
  const c = document.createElement('canvas');
  c.width = w; c.height = hh;
  const ctx = c.getContext('2d');
  ctx.globalAlpha = o.opacity != null ? o.opacity : 1;
  if (o.bg) {
    ctx.save();
    ctx.globalAlpha *= o.bgOpacity != null ? o.bgOpacity : 0.6;
    ctx.fillStyle = o.bg;
    const rad = Math.min(size * 0.3, hh / 2);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(0, 0, w, hh, rad); else ctx.rect(0, 0, w, hh);
    ctx.fill();
    ctx.restore();
  }
  ctx.font = fontCss;
  ctx.textBaseline = 'top';
  ctx.fillStyle = o.color || '#ffffff';
  const align = o.align || 'center';
  lines.forEach((l, i) => {
    const x = align === 'left' ? pad : align === 'right' ? w - pad - widths[i] : (w - widths[i]) / 2;
    const y = pad + i * lh + size * 0.08;
    if (o.outline) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(2, size / 8);
      ctx.strokeStyle = o.outline;
      ctx.strokeText(l, x, y);
    }
    ctx.fillText(l, x, y);
  });
  const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not render text.'))), 'image/png'));
  return { blob, w, h: hh };
}

/* ------------------------------------------------------------------ */
/* Position presets                                                    */
/* ------------------------------------------------------------------ */

export const POSITIONS = [
  ['tl', 'Top left'], ['tc', 'Top center'], ['tr', 'Top right'],
  ['ml', 'Middle left'], ['mc', 'Center'], ['mr', 'Middle right'],
  ['bl', 'Bottom left'], ['bc', 'Bottom center'], ['br', 'Bottom right'],
];

/** Top-left of an item (iw×ih) inside a frame (W×H) for a preset + margin. */
export function placeAt(pos, W, H, iw, ih, margin) {
  const col = pos[1];
  const row = pos[0];
  const x = col === 'l' ? margin : col === 'r' ? W - iw - margin : (W - iw) / 2;
  const y = row === 't' ? margin : row === 'b' ? H - ih - margin : (H - ih) / 2;
  return { x: Math.round(clamp(x, 0, Math.max(0, W - iw))), y: Math.round(clamp(y, 0, Math.max(0, H - ih))) };
}

/** 3×3 position picker. */
export function positionPicker(value, onChange) {
  const wrap = h('div', { class: 'v2-pos', role: 'radiogroup', 'aria-label': 'Position' });
  const btns = POSITIONS.map(([v, l]) => h('button', { type: 'button', class: 'v2-pos-b' + (v === value ? ' on' : ''), title: l, 'aria-label': l, 'aria-checked': String(v === value), role: 'radio',
    onclick: () => { btns.forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-checked', 'false'); }); const b = btns[POSITIONS.findIndex((p) => p[0] === v)]; b.classList.add('on'); b.setAttribute('aria-checked', 'true'); onChange(v); } }, h('span')));
  wrap.append(...btns);
  wrap.clear = () => btns.forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-checked', 'false'); });
  return wrap;
}

/* ------------------------------------------------------------------ */
/* Subtitles                                                           */
/* ------------------------------------------------------------------ */

function tsToSec(t) {
  const m = /(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?/.exec(t.trim());
  if (!m) return NaN;
  return (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + (m[4] ? +m[4].padEnd(3, '0') / 1000 : 0);
}

/** Parse SRT / VTT / ASS / SSA text into [{start, end, text}] (text with \n line breaks). */
export function parseSubs(text, ext = '') {
  text = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const e = ext.toLowerCase();
  const cues = [];
  if (e === 'ass' || e === 'ssa' || /^\s*\[Script Info\]/i.test(text)) {
    let fmt = null;
    let inEvents = false;
    for (const line of text.split('\n')) {
      if (/^\[Events\]/i.test(line)) { inEvents = true; continue; }
      if (/^\[/.test(line)) { inEvents = false; continue; }
      if (!inEvents) continue;
      const fm = /^Format:\s*(.*)$/i.exec(line);
      if (fm) { fmt = fm[1].split(',').map((s) => s.trim().toLowerCase()); continue; }
      const dm = /^Dialogue:\s*(.*)$/i.exec(line);
      if (dm && fmt) {
        const parts = dm[1].split(',');
        const textIdx = fmt.indexOf('text');
        const fields = parts.slice(0, textIdx);
        const t = parts.slice(textIdx).join(',');
        const s = tsToSec(fields[fmt.indexOf('start')] || '');
        const en = tsToSec(fields[fmt.indexOf('end')] || '');
        const clean = t.replace(/\{[^}]*\}/g, '').replace(/\\N/gi, '\n').replace(/\\h/g, ' ').trim();
        if (Number.isFinite(s) && Number.isFinite(en) && clean) cues.push({ start: s, end: en, text: clean });
      }
    }
  } else {
    const blocks = text.split(/\n{2,}/);
    for (const b of blocks) {
      const lines = b.split('\n').filter((l, i) => !(i === 0 && /^WEBVTT/.test(l)));
      const ti = lines.findIndex((l) => /-->/.test(l));
      if (ti < 0) continue;
      const [a, rest] = lines[ti].split('-->');
      const s = tsToSec(a);
      const en = tsToSec(rest.trim().split(/\s+/)[0]);
      const body = lines.slice(ti + 1).join('\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').trim();
      if (Number.isFinite(s) && Number.isFinite(en) && body) cues.push({ start: s, end: en, text: body });
    }
  }
  cues.sort((x, y) => x.start - y.start);
  return cues.filter((c) => c.end > c.start);
}

const pad = (n, l = 2) => String(n).padStart(l, '0');
function fmtTs(sec, sep) {
  const ms = Math.round(sec * 1000);
  const hh = Math.floor(ms / 3600000);
  const mm = Math.floor((ms % 3600000) / 60000);
  const ss = Math.floor((ms % 60000) / 1000);
  return `${pad(hh)}:${pad(mm)}:${pad(ss)}${sep}${pad(ms % 1000, 3)}`;
}
export const toSrt = (cues) => cues.map((c, i) => `${i + 1}\n${fmtTs(c.start, ',')} --> ${fmtTs(c.end, ',')}\n${c.text}\n`).join('\n');
export const toVtt = (cues) => 'WEBVTT\n\n' + cues.map((c) => `${fmtTs(c.start, '.')} --> ${fmtTs(c.end, '.')}\n${c.text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}\n`).join('\n');

/* ------------------------------------------------------------------ */
/* Fonts for libass / drawtext                                         */
/* ------------------------------------------------------------------ */

/** Make sure /fonts exists in the engine FS with Liberation Sans (+ optional custom font). Returns the font family name to use. */
export async function ensureFonts(customFont) {
  const ff = await getFFmpeg();
  let have = [];
  try { have = (await ff.listDir('/fonts')).map((e) => e.name); } catch { await ff.createDir('/fonts'); }
  if (!have.includes('LiberationSans-Regular.ttf')) {
    await ff.writeFile('/fonts/LiberationSans-Regular.ttf', new Uint8Array(await (await fetch(fontUrl)).arrayBuffer()));
    await ff.writeFile('/fonts/LiberationSans-Bold.ttf', new Uint8Array(await (await fetch(fontBoldUrl)).arrayBuffer()));
  }
  // Remove a previously uploaded custom font so it doesn't take precedence unexpectedly.
  for (const n of have) if (n.startsWith('custom')) { try { await ff.deleteFile(`/fonts/${n}`); } catch { /* ignore */ } }
  if (customFont) {
    const e = extOf(customFont.name) || 'ttf';
    const bytes = new Uint8Array(await customFont.arrayBuffer());
    await ff.writeFile(`/fonts/custom.${e}`, bytes);
    return fontFamilyName(bytes) || 'Liberation Sans';
  }
  return 'Liberation Sans';
}

/** Read the family name (nameID 1) from a TTF/OTF `name` table. */
export function fontFamilyName(bytes) {
  try {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const numTables = dv.getUint16(4);
    for (let i = 0; i < numTables; i++) {
      const rec = 12 + i * 16;
      const tag = String.fromCharCode(bytes[rec], bytes[rec + 1], bytes[rec + 2], bytes[rec + 3]);
      if (tag !== 'name') continue;
      const off = dv.getUint32(rec + 8);
      const count = dv.getUint16(off + 2);
      const strOff = off + dv.getUint16(off + 4);
      let best = null;
      for (let j = 0; j < count; j++) {
        const r = off + 6 + j * 12;
        const platform = dv.getUint16(r);
        const nameId = dv.getUint16(r + 6);
        const len = dv.getUint16(r + 8);
        const o = strOff + dv.getUint16(r + 10);
        if (nameId !== 1) continue;
        if (platform === 3 || platform === 0) {
          let s = '';
          for (let k = 0; k < len; k += 2) s += String.fromCharCode(dv.getUint16(o + k));
          return s;
        }
        if (platform === 1 && !best) best = String.fromCharCode(...bytes.slice(o, o + len));
      }
      return best;
    }
  } catch { /* ignore */ }
  return null;
}

/* ------------------------------------------------------------------ */
/* GIF parsing (frame count, size, duration, loop)                     */
/* ------------------------------------------------------------------ */

/** → { width, height, frames, duration (s), loop (0=forever, n, or null=no loop ext) } or null */
export function gifInfo(buf) {
  const b = new Uint8Array(buf);
  if (b.length < 13 || String.fromCharCode(b[0], b[1], b[2]) !== 'GIF') return null;
  const width = b[6] | (b[7] << 8);
  const height = b[8] | (b[9] << 8);
  let p = 13;
  if (b[10] & 0x80) p += 3 * (1 << ((b[10] & 7) + 1));
  let frames = 0;
  let duration = 0;
  let delay = 0;
  let loop = null;
  const skipSub = () => { while (p < b.length) { const n = b[p++]; if (!n) break; p += n; } };
  while (p < b.length) {
    const t = b[p++];
    if (t === 0x3b) break;
    if (t === 0x21) {
      const label = b[p++];
      if (label === 0xf9 && b[p] >= 4) { delay = b[p + 2] | (b[p + 3] << 8); }
      if (label === 0xff && b[p] === 11 && String.fromCharCode(...b.slice(p + 1, p + 12)).startsWith('NETSCAPE2.0')) {
        const q = p + 12;
        if (b[q] >= 3 && b[q + 1] === 1) loop = b[q + 2] | (b[q + 3] << 8);
      }
      skipSub();
    } else if (t === 0x2c) {
      frames++;
      // Browsers treat delays < 2 (×10 ms) as 10 (100 ms).
      duration += (delay < 2 ? 10 : delay) / 100;
      delay = 0;
      const flags = b[p + 8];
      p += 9;
      if (flags & 0x80) p += 3 * (1 << ((flags & 7) + 1));
      p++; // LZW min code size
      skipSub();
    } else break;
  }
  return { width, height, frames, duration, loop };
}

/* ------------------------------------------------------------------ */
/* Misc                                                                */
/* ------------------------------------------------------------------ */

/** Audio codec args suited to a container. */
export function audioCodecFor(ext, bitrate = 192) {
  if (ext === 'webm') return ['-c:a', 'libopus', '-b:a', `${Math.min(bitrate, 256)}k`];
  if (ext === 'avi') return ['-c:a', 'libmp3lame', '-b:a', `${bitrate}k`];
  return ['-c:a', 'aac', '-b:a', `${bitrate}k`];
}

/** Container extension to keep for stream-copy outputs. */
export function copyExt(file) {
  const e = extOf(file.name);
  if (['mp4', 'mov', 'mkv', 'webm', 'avi', 'ts', 'flv'].includes(e)) return e;
  if (e === 'm4v') return 'mp4';
  return 'mkv';
}

/** Readable aspect label. */
export const ASPECTS = [['free', 'Free'], ['16:9', '16:9'], ['9:16', '9:16'], ['1:1', '1:1'], ['4:5', '4:5'], ['4:3', '4:3'], ['21:9', '21:9']];
export const aspectValue = (a) => { if (!a || a === 'free') return null; const [x, y] = a.split(':').map(Number); return x / y; };
