// Helpers to draw on a page in *visual* coordinates (as the page is displayed),
// correctly handling /Rotate and crop boxes that don't start at 0,0.
import { h } from '../../ui.js';

/**
 * Returns { W, H, draw: {text(...), image(...)} } where W,H are the displayed width/height and
 * coordinates are measured from the displayed bottom-left corner.
 */
export function visualFrame(page, degrees) {
  const box = page.getCropBox();
  const rot = ((page.getRotation().angle % 360) + 360) % 360;
  const w = box.width;
  const hh = box.height;
  const swap = rot === 90 || rot === 270;
  const W = swap ? hh : w;
  const H = swap ? w : hh;
  const toUser = (vx, vy) => {
    let x, y;
    if (rot === 90) { x = w - vy; y = vx; } else if (rot === 180) { x = w - vx; y = hh - vy; } else if (rot === 270) { x = vy; y = hh - vx; } else { x = vx; y = vy; }
    return { x: x + box.x, y: y + box.y };
  };
  /**
   * Place a box of size (bw, bh) whose visual center is at (cx, cy), rotated by `angle` degrees
   * (counter-clockwise, visual). Returns the user-space origin + rotation for pdf-lib draw calls.
   */
  const place = (cx, cy, bw, bh, angle = 0) => {
    const a = (angle * Math.PI) / 180;
    const ox = cx - (Math.cos(a) * bw / 2 - Math.sin(a) * bh / 2);
    const oy = cy - (Math.sin(a) * bw / 2 + Math.cos(a) * bh / 2);
    const p = toUser(ox, oy);
    return { x: p.x, y: p.y, rotate: degrees(rot + angle) };
  };
  return { W, H, rot, toUser, place };
}

/** Compute a visual center for a 3×3 position key like 'bottom-center'. */
export function anchorCenter(pos, W, H, bw, bh, margin, angle = 0) {
  const a = (Math.abs(angle) * Math.PI) / 180;
  // Bounding box of the rotated content, so it stays inside the margins.
  const ew = Math.abs(Math.cos(a)) * bw + Math.abs(Math.sin(a)) * bh;
  const eh = Math.abs(Math.sin(a)) * bw + Math.abs(Math.cos(a)) * bh;
  const [v, hz] = pos.split('-');
  const cx = hz === 'left' ? margin + ew / 2 : hz === 'right' ? W - margin - ew / 2 : W / 2;
  const cy = v === 'top' ? H - margin - eh / 2 : v === 'bottom' ? margin + eh / 2 : H / 2;
  return { cx, cy };
}

/** 3×3 position picker. positions: array of allowed keys (others disabled). */
export function positionGrid(value, onChange, allowed) {
  const keys = ['top-left', 'top-center', 'top-right', 'middle-left', 'middle-center', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right'];
  const grid = h('div', { class: 'p1-grid9', role: 'radiogroup' });
  const btns = keys.map((k) => {
    const ok = !allowed || allowed.includes(k);
    const b = h('button', { type: 'button', title: k.replace('-', ' '), 'aria-label': k.replace('-', ' '), class: k === value ? 'active' : '', disabled: !ok, style: ok ? null : { visibility: 'hidden' },
      onclick: () => { btns.forEach((x) => x.classList.remove('active')); b.classList.add('active'); onChange(k); } });
    return b;
  });
  grid.append(...btns);
  return grid;
}

/** "#ff0000" → pdf-lib rgb() */
export function hexToRgb(rgb, hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0;
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

export const FONTS = [
  ['Helvetica', 'Helvetica'],
  ['HelveticaBold', 'Helvetica Bold'],
  ['TimesRoman', 'Times'],
  ['TimesRomanBold', 'Times Bold'],
  ['Courier', 'Courier'],
  ['CourierBold', 'Courier Bold'],
];

/** Like field(), but a <div> - for button groups, which a <label> would hijack (clicking the label clicks the first button). */
export function group(label, control, hint) {
  return h('div', { class: 'field' },
    h('span', { class: 'field-label' }, label),
    control,
    hint ? h('span', { class: 'field-hint' }, hint) : null);
}

/** True if a pdf-lib standard font can show every character of `text` (pdf-lib silently swaps unknown chars for '?'). */
export function canEncode(font, text) {
  const set = new Set(font.getCharacterSet());
  for (const ch of text) if (!set.has(ch.codePointAt(0))) return false;
  return true;
}
