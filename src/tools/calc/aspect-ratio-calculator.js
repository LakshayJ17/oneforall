import { ratio, scaleHeight, scaleWidth, screen } from './_calc-finance.js';
import { h, num, fmt, card, row, rows, outBox, grid, heading, table, note } from './_calc-ui.js';

const PRESETS = [['16:9', 16, 9, 'HD video, YouTube, most screens'], ['9:16', 9, 16, 'Reels, Shorts, TikTok, Stories'], ['4:3', 4, 3, 'Classic photo and TV'], ['3:2', 3, 2, 'DSLR photos, 6×4 prints'],
  ['1:1', 1, 1, 'Square posts, profile pictures'], ['4:5', 4, 5, 'Instagram portrait post'], ['21:9', 21, 9, 'Ultrawide monitors, cinema'], ['1.91:1', 1.91, 1, 'Link previews, Facebook ads'],
  ['2:3', 2, 3, 'Portrait photo, Pinterest'], ['5:4', 5, 4, '10×8 prints'], ['2.39:1', 2.39, 1, 'Anamorphic widescreen film'], ['A4', 1, Math.SQRT2, 'ISO paper, portrait']];

export async function mount(root) {
  const out = outBox(), sizes = outBox();
  const w = num('Width', 1920, { onInput: () => calc('wh'), min: 0 }), ht = num('Height', 1080, { onInput: () => calc('wh'), min: 0 });
  const nw = num('New width', 1280, { onInput: () => calc('nw'), min: 0 }), nh = num('New height', 720, { onInput: () => calc('nh'), min: 0 });
  const diag = num('Screen diagonal (inches, optional)', '', { onInput: () => calc('wh'), min: 0 });
  function calc(src) {
    const r = ratio(w.value, ht.value);
    if (!r) { out.set(h('p', { class: 'calc-sub' }, 'Enter a width and a height.')); sizes.set(); return; }
    if (src === 'nw' && nw.value > 0) nh.value = Number(scaleHeight(r.w, r.h, nw.value).toFixed(2));
    else if (src === 'nh' && nh.value > 0) nw.value = Number(scaleWidth(r.w, r.h, nh.value).toFixed(2));
    else if (src === 'wh' && nw.value > 0) nh.value = Number(scaleHeight(r.w, r.h, nw.value).toFixed(2));
    const simple = r.w <= 1000 && r.h <= 1000;
    const near = PRESETS.map((p) => [p, Math.abs(p[1] / p[2] - r.decimal)]).sort((a, b) => a[1] - b[1])[0];
    const sc = screen(w.value, ht.value, diag.value);
    out.set(h('div', { class: 'calc-sub' }, 'Aspect ratio'), h('div', { class: 'calc-hero' }, simple ? `${fmt(r.w, 2)}:${fmt(r.h, 2)}` : `${fmt(r.decimal, 3)}:1`),
      rows(row('As a decimal', `${fmt(r.decimal, 4)}:1`, { copy: String(r.decimal) }), row('Orientation', r.orientation),
        row(near[1] < 0.005 ? 'Standard name' : 'Closest standard ratio', `${near[0][0]} (${near[0][3]})`), row('Pixels', `${fmt(w.value * ht.value, 0)} (${fmt(r.megapixels, 2)} MP)`),
        row('CSS', `aspect-ratio: ${simple ? `${r.w} / ${r.h}` : fmt(r.decimal, 4)};`, { copy: `aspect-ratio: ${simple ? `${r.w} / ${r.h}` : r.decimal};` }),
        sc ? [row('Pixel density', `${fmt(sc.ppi, 1)} PPI`), row('Physical size', `${fmt(sc.widthIn, 2)} × ${fmt(sc.heightIn, 2)} in (${fmt(sc.widthIn * 2.54, 1)} × ${fmt(sc.heightIn * 2.54, 1)} cm)`)] : null));
    const widths = [320, 480, 640, 854, 960, 1024, 1280, 1366, 1600, 1920, 2560, 3840, 7680];
    sizes.set(heading(`Sizes with the same ratio`), table(['Width', 'Height', 'Megapixels'], widths.map((x) => { const y = scaleHeight(r.w, r.h, x); return [fmt(x, 0), fmt(y, 2), fmt((x * y) / 1e6, 2)]; }), { numeric: true, maxHeight: 360 }));
  }
  root.append(h('div', { class: 'calc' }, grid(card(heading('Original size'), h('div', { class: 'calc-fields two' }, w.el, ht.el),
    h('div', { class: 'calc-actions' }, PRESETS.slice(0, 9).map((p) => h('button', { type: 'button', class: 'btn btn-secondary btn-sm', title: p[3], onclick: () => { const base = p[1] >= p[2] ? 1920 : 1080; w.value = base; ht.value = Number(scaleHeight(p[1], p[2], base).toFixed(2)); calc('wh'); } }, p[0]))),
    heading('Resize keeping the ratio'), h('div', { class: 'calc-fields two' }, nw.el, nh.el), h('span', { class: 'field-hint' }, 'Type either one: the other is filled in for you.'), diag.el), out.el), sizes.el,
  note('Fractional pixel values are shown to two decimals. Round to whole pixels (even numbers for video) when you export.')));
  calc('wh');
}
