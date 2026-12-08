// Email Signature Generator: table-based, inline-styled HTML that survives Gmail, Outlook and Apple Mail.
import { h, field, select, input, button, icon, download, segmented } from '../../ui.js';
import { card, codeBox, debounce, saved, save, copyText } from './_web-common.js';

const KEY = 'ofa-web-signature';
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FONTS = [['Arial, Helvetica, sans-serif', 'Arial'], ['Verdana, Geneva, sans-serif', 'Verdana'], ['Tahoma, Geneva, sans-serif', 'Tahoma'], ["'Trebuchet MS', Helvetica, sans-serif", 'Trebuchet'], ["Georgia, 'Times New Roman', serif", 'Georgia'], ["'Times New Roman', Times, serif", 'Times New Roman'], ["'Courier New', Courier, monospace", 'Courier New']];
export const SOCIALS = [['linkedin', 'LinkedIn', 'linkedin.com/in/you'], ['x', 'X (Twitter)', 'x.com/you'], ['facebook', 'Facebook', 'facebook.com/you'], ['instagram', 'Instagram', 'instagram.com/you'], ['youtube', 'YouTube', 'youtube.com/@you'], ['github', 'GitHub', 'github.com/you'], ['whatsapp', 'WhatsApp', 'wa.me/15551234567'], ['website', 'Other link', 'example.com']];
const DEFAULTS = { template: 'side', name: '', title: '', company: '', phone: '', mobile: '', email: '', website: '', address: '', tagline: '', photo: '', photoUrl: '', photoShape: 'round', accent: '#1a56db', text: '#222222', font: FONTS[0][0], size: 14, disclaimer: '', social: {}, iconStyle: 'filled' };

const PLACEHOLDER = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84"><rect width="84" height="84" fill="#d9dce1"/><circle cx="42" cy="34" r="14" fill="#b4b9c2"/><path d="M14 80c4-16 16-24 28-24s24 8 28 24z" fill="#b4b9c2"/></svg>')}`;
const absUrl = (u) => { const s = String(u || '').trim(); if (!s) return ''; return /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`; };
const safeHref = (u) => { const a = absUrl(u); return /^(https?:|mailto:|tel:)/i.test(a) ? a : ''; };
const telHref = (p) => `tel:${String(p).replace(/[^\d+]/g, '')}`;

/** Simple glyphs drawn on a canvas → PNG data URI (email clients do not render SVG). */
export function socialIcon(kind, color, style = 'filled', px = 48) {
  const c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d'); const s = px / 24;
  g.scale(s, s);
  const fg = style === 'filled' ? '#ffffff' : color;
  if (style === 'filled') { g.fillStyle = color; g.beginPath(); g.arc(12, 12, 12, 0, Math.PI * 2); g.fill(); }
  else { g.strokeStyle = color; g.lineWidth = 1.5; g.beginPath(); g.arc(12, 12, 11.2, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = fg; g.strokeStyle = fg; g.lineWidth = 1.7; g.lineCap = 'round'; g.lineJoin = 'round';
  const text = (t, size, y = 12.6, weight = 700, font = 'Arial, Helvetica, sans-serif') => { g.font = `${weight} ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 12, y); };
  if (kind === 'linkedin') text('in', 11.5, 12.8);
  else if (kind === 'x') { g.lineWidth = 1.9; g.beginPath(); g.moveTo(7.5, 7); g.lineTo(16.5, 17); g.moveTo(16.5, 7); g.lineTo(7.5, 17); g.stroke(); }
  else if (kind === 'facebook') text('f', 15, 13.2, 700, "Georgia, 'Times New Roman', serif");
  else if (kind === 'instagram') { g.beginPath(); g.roundRect(6.5, 6.5, 11, 11, 3); g.stroke(); g.beginPath(); g.arc(12, 12, 2.6, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(15.3, 8.7, 0.8, 0, Math.PI * 2); g.fill(); }
  else if (kind === 'youtube') { g.beginPath(); g.moveTo(9.8, 8); g.lineTo(16.2, 12); g.lineTo(9.8, 16); g.closePath(); g.fill(); }
  else if (kind === 'github') text('</>', 8.5, 12.4, 700, "'Courier New', monospace");
  else if (kind === 'whatsapp') { g.beginPath(); g.arc(12, 11.6, 5.2, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(8.2, 15.2); g.lineTo(7, 18); g.lineTo(10, 16.6); g.stroke(); }
  else { g.beginPath(); g.arc(12, 12, 5.6, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.ellipse(12, 12, 2.4, 5.6, 0, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(6.4, 12); g.lineTo(17.6, 12); g.stroke(); }
  return c.toDataURL('image/png');
}

/** Build the signature HTML. icons: { kind: dataUri } */
export function buildSignature(s, icons = {}) {
  const f = `font-family:${s.font};`; const base = `${f}font-size:${s.size}px;line-height:1.45;color:${s.text};`;
  const img = s.photoUrl.trim() ? safeHref(s.photoUrl) : s.photo;
  const size = s.template === 'stacked' ? 72 : 84;
  const photo = img ? `<img src="${esc(img)}" width="${size}" height="${size}" alt="${esc(s.name || s.company || 'Photo')}" style="display:block;width:${size}px;height:${size}px;border-radius:${s.photoShape === 'round' ? '50%' : s.photoShape === 'rounded' ? '10px' : '0'};object-fit:cover;border:0;">` : '';
  const link = (href, label, color = s.accent) => `<a href="${esc(href)}" style="color:${color};text-decoration:none;">${esc(label)}</a>`;
  const contact = [];
  if (s.phone.trim()) contact.push(`<span style="color:${s.accent};font-weight:bold;">T</span>&nbsp;${link(telHref(s.phone), s.phone.trim(), s.text)}`);
  if (s.mobile.trim()) contact.push(`<span style="color:${s.accent};font-weight:bold;">M</span>&nbsp;${link(telHref(s.mobile), s.mobile.trim(), s.text)}`);
  if (s.email.trim()) contact.push(`<span style="color:${s.accent};font-weight:bold;">E</span>&nbsp;${link(`mailto:${s.email.trim()}`, s.email.trim(), s.text)}`);
  if (s.website.trim() && safeHref(s.website)) contact.push(`<span style="color:${s.accent};font-weight:bold;">W</span>&nbsp;${link(safeHref(s.website), s.website.trim().replace(/^https?:\/\//i, '').replace(/\/$/, ''))}`);
  const socials = SOCIALS.filter(([k]) => (s.social[k] || '').trim() && safeHref(s.social[k]) && icons[k]).map(([k, label]) => `<a href="${esc(safeHref(s.social[k]))}" style="text-decoration:none;"><img src="${icons[k]}" width="24" height="24" alt="${esc(label)}" style="display:inline-block;width:24px;height:24px;border:0;vertical-align:middle;"></a>`).join('&nbsp;');
  const nameRow = s.name.trim() ? `<div style="${f}font-size:${s.size + 4}px;font-weight:bold;color:${s.text};line-height:1.3;">${esc(s.name.trim())}</div>` : '';
  const role = [s.title.trim(), s.company.trim()].filter(Boolean);
  const roleRow = role.length ? `<div style="${f}font-size:${s.size}px;color:${s.accent};line-height:1.4;">${role.map(esc).join(s.template === 'minimal' ? ' · ' : ' | ')}</div>` : '';
  const tag = s.tagline.trim() ? `<div style="${f}font-size:${s.size - 1}px;color:${s.text};font-style:italic;line-height:1.4;padding-top:2px;">${esc(s.tagline.trim())}</div>` : '';
  const addr = s.address.trim() ? `<div style="${base}font-size:${s.size - 1}px;">${esc(s.address.trim()).replace(/\r?\n/g, '<br>')}</div>` : '';
  const sep = ' &nbsp;<span style="color:#bbbbbb;">|</span>&nbsp; ';
  const contactInline = contact.length ? `<div style="${base}font-size:${s.size - 1}px;">${contact.join(sep)}</div>` : '';
  const contactLines = contact.map((c) => `<div style="${base}font-size:${s.size - 1}px;">${c}</div>`).join('');
  const socialRow = socials ? `<div style="padding-top:8px;line-height:1;">${socials}</div>` : '';
  const disc = s.disclaimer.trim() ? `<tr><td colspan="3" style="padding-top:12px;${f}font-size:11px;line-height:1.4;color:#888888;">${esc(s.disclaimer.trim()).replace(/\r?\n/g, '<br>')}</td></tr>` : '';
  const T = (inner) => `<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;${base}">${inner}${disc}</table>`;
  if (s.template === 'stacked') return T(`<tr><td colspan="3" style="padding-bottom:10px;">${photo}</td></tr><tr><td colspan="3" style="border-top:3px solid ${s.accent};padding-top:10px;">${nameRow}${roleRow}${tag}<div style="height:6px;line-height:6px;font-size:6px;">&nbsp;</div>${contactLines}${addr}${socialRow}</td></tr>`);
  if (s.template === 'minimal') return T(`<tr><td colspan="3">${nameRow}${roleRow}${tag}<div style="height:4px;line-height:4px;font-size:4px;">&nbsp;</div>${contactInline}${addr}${socialRow}</td></tr>`);
  if (s.template === 'bar') return T(`<tr><td style="width:4px;background-color:${s.accent};font-size:1px;line-height:1px;" width="4">&nbsp;</td><td style="width:12px;" width="12">&nbsp;</td><td style="vertical-align:top;">${photo ? `<div style="padding-bottom:8px;">${photo}</div>` : ''}${nameRow}${roleRow}${tag}<div style="height:6px;line-height:6px;font-size:6px;">&nbsp;</div>${contactLines}${addr}${socialRow}</td></tr>`);
  // side by side
  return T(`<tr>${photo ? `<td style="vertical-align:top;padding-right:16px;">${photo}</td>` : ''}<td style="vertical-align:top;${photo ? `border-left:2px solid ${s.accent};padding-left:16px;` : ''}" colspan="${photo ? 2 : 3}">${nameRow}${roleRow}${tag}<div style="height:6px;line-height:6px;font-size:6px;">&nbsp;</div>${contactLines}${addr}${socialRow}</td></tr>`);
}

/** Plain-text version for the clipboard's text/plain flavour. */
export function plainSignature(s) {
  return [s.name, [s.title, s.company].filter((x) => x && x.trim()).join(' | '), s.tagline, s.phone && `T ${s.phone}`, s.mobile && `M ${s.mobile}`, s.email && `E ${s.email}`, s.website && `W ${s.website}`, s.address,
    ...SOCIALS.filter(([k]) => (s.social[k] || '').trim()).map(([k, l]) => `${l}: ${absUrl(s.social[k])}`), s.disclaimer].map((x) => (x || '').trim()).filter(Boolean).join('\n');
}

async function shrinkImage(file, max = 168) {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That file is not an image this browser can read.')); i.src = url; });
    const side = Math.min(im.naturalWidth, im.naturalHeight);
    const c = document.createElement('canvas'); c.width = c.height = Math.min(max, side);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    g.drawImage(im, (im.naturalWidth - side) / 2, (im.naturalHeight - side) / 2, side, side, 0, 0, c.width, c.height);
    const png = c.toDataURL('image/png'); const jpg = c.toDataURL('image/jpeg', 0.88);
    // keep transparency for logos; otherwise the smaller JPEG
    const hasAlpha = (() => { const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false; })();
    return hasAlpha ? png : jpg;
  } finally { URL.revokeObjectURL(url); }
}

export async function mount(root) {
  const s = saved(KEY, { ...DEFAULTS });
  if (!s.social || typeof s.social !== 'object') s.social = {};
  const preview = h('div', { class: 'wb-paper', 'aria-label': 'Signature preview' });
  const code = codeBox('HTML', { filename: 'email-signature.html', type: 'text/html' });
  const note = h('div', { class: 'dv-muted', role: 'status' });
  let html = '';
  let remoteOk = '';
  const photoNote = h('div', { class: 'wb-row', hidden: true }, h('span', { class: 'dv-muted' }, 'Your photo address is in the signature; the preview shows a placeholder until you load it.'),
    button('Load photo', () => { remoteOk = s.photoUrl.trim(); update(); }, { variant: 'secondary', class: 'btn btn-secondary btn-sm' }));
  const exampleNote = h('div', { class: 'dv-muted' }, 'Example shown. Fill in your details to see your own signature.');
  const update = debounce(() => {
    save(KEY, s);
    const icons = Object.fromEntries(SOCIALS.filter(([k]) => (s.social[k] || '').trim()).map(([k]) => [k, socialIcon(k, s.accent, s.iconStyle)]));
    html = buildSignature(s, icons);
    // Never fetch a remote photo on our own: the preview shows a placeholder until the user asks to load it.
    const remote = s.photoUrl.trim() && remoteOk !== s.photoUrl.trim();
    photoNote.hidden = !remote;
    const blank = !['name', 'title', 'company', 'phone', 'mobile', 'email', 'website', 'address', 'tagline'].some((k) => String(s[k] || '').trim());
    // Nothing typed yet: show an example so the layout choices are visible. Copy/export still use the real (empty) signature.
    preview.innerHTML = blank ? buildSignature({ ...s, ...(remote ? { photoUrl: '' } : {}), name: 'Jane Smith', title: 'Marketing Manager', company: 'Acme Inc.', phone: '+1 555 123 4567', email: 'jane@acme.example', website: 'acme.example' }, icons) : remote ? buildSignature({ ...s, photoUrl: '', photo: PLACEHOLDER }, icons) : html; // built from escaped fields only
    preview.dataset.example = blank ? '1' : '';
    exampleNote.hidden = !blank;
    code.set(html);
    const kb = new Blob([html]).size / 1024;
    sizeNote.textContent = `${kb.toFixed(1)} KB${kb > 10 ? '. Gmail allows 10,000 characters: use an image URL instead of an uploaded photo if Gmail rejects it.' : ''}`;
  }, 120);
  const sizeNote = h('span', { class: 'dv-muted' });
  const bind = (k, attrs = {}) => input({ value: s[k] ?? '', ...attrs, oninput: (e) => { s[k] = e.target.value; update(); } });
  const photoIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { s.photo = await shrinkImage(f); s.photoUrl = ''; urlIn.value = ''; update(); note.textContent = 'Photo added (resized to 168 px and embedded in the signature).'; } catch (err) { note.textContent = err.message; }
  } });
  const urlIn = bind('photoUrl', { type: 'url', placeholder: 'https://example.com/me.jpg' });

  async function copyRich() {
    let ok = false;
    try {
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plainSignature(s)], { type: 'text/plain' }) })]);
        ok = true;
      }
    } catch { ok = false; }
    if (!ok) { // fallback: select the rendered preview and copy it
      const r = document.createRange(); r.selectNodeContents(preview);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      sel.removeAllRanges();
    }
    note.textContent = ok ? 'Copied. Paste it into your mail app\'s signature box.' : 'Copy failed. Select the preview with your mouse and copy it manually.';
  }

  const GUIDE = {
    gmail: ['Click "Copy signature".', 'In Gmail open Settings (gear) → See all settings → General → Signature.', 'Create a signature, click in the box and paste.', 'Scroll down and click Save changes.'],
    outlook: ['Click "Copy signature".', 'New Outlook / Outlook.com: Settings → Accounts → Signatures. Classic Outlook for Windows: File → Options → Mail → Signatures.', 'Create a new signature and paste into the editor.', 'If the photo does not appear in classic Outlook, use an image URL instead of an uploaded photo.'],
    apple: ['Click "Copy signature".', 'Open Mail → Settings → Signatures and add a signature.', 'Untick "Always match my default message font", then paste.', 'Images show as placeholders in the settings window but appear in real messages.'],
    other: ['Most apps (Thunderbird, Yahoo, Proton, Zoho) accept a pasted signature the same way.', 'If an app asks for HTML, use "Copy HTML" or download the .html file.', 'Thunderbird: Account Settings → tick "Use HTML" and paste the HTML, or attach the downloaded file.'],
  };
  const guideEl = h('ol', { class: 'dv-muted', style: { paddingLeft: '20px', lineHeight: '1.6', margin: '0' } });
  const showGuide = (k) => guideEl.replaceChildren(...GUIDE[k].map((t) => h('li', {}, t)));
  showGuide('gmail');

  root.append(h('div', { class: 'wb-two' },
    h('div', { class: 'wb-stack' },
      card('Your details', h('div', { class: 'wb-grid' },
        field('Full name', bind('name', { placeholder: 'Jane Smith', autocomplete: 'name' })), field('Job title', bind('title', { placeholder: 'Marketing Manager' })), field('Company', bind('company', { placeholder: 'Acme Inc.' })),
        field('Phone', bind('phone', { type: 'tel', placeholder: '+1 555 123 4567' })), field('Mobile', bind('mobile', { type: 'tel' })), field('Email', bind('email', { type: 'email', placeholder: 'jane@acme.com' })),
        field('Website', bind('website', { placeholder: 'acme.com' })), field('Tagline (optional)', bind('tagline')),
        h('div', { class: 'wb-wide' }, field('Address (optional)', (() => { const t = h('textarea', { class: 'textarea prose', rows: 2, style: { minHeight: '60px' }, oninput: (e) => { s.address = e.target.value; update(); } }); t.value = s.address; return t; })())))),
      card('Photo or logo',
        h('div', { class: 'wb-row' }, button('Upload image', () => photoIn.click(), { variant: 'secondary', iconName: 'ImageUp' }), photoIn, button('Remove', () => { s.photo = ''; s.photoUrl = ''; urlIn.value = ''; update(); }, { variant: 'ghost', iconName: 'X' }),
          h('label', { class: 'check' }, h('span', {}, 'Shape'), select([['round', 'Circle'], ['rounded', 'Rounded'], ['square', 'Square']], s.photoShape, (v) => { s.photoShape = v; update(); }))),
        field('...or image URL (most reliable in every mail app)', urlIn), note),
      card('Social links', h('div', { class: 'wb-grid' }, SOCIALS.map(([k, label, ph]) => field(label, input({ value: s.social[k] || '', placeholder: ph, oninput: (e) => { s.social[k] = e.target.value; update(); } })))),
        field('Icon style', segmented([['filled', 'Filled'], ['outline', 'Outline']], s.iconStyle, (v) => { s.iconStyle = v; update(); }))),
      card('Design',
        field('Layout', segmented([['side', 'Side by side'], ['stacked', 'Stacked'], ['bar', 'Accent bar'], ['minimal', 'Minimal']], s.template, (v) => { s.template = v; update(); })),
        h('div', { class: 'wb-grid' },
          field('Accent colour', h('input', { type: 'color', class: 'input color', value: s.accent, oninput: (e) => { s.accent = e.target.value; update(); } })),
          field('Text colour', h('input', { type: 'color', class: 'input color', value: s.text, oninput: (e) => { s.text = e.target.value; update(); } })),
          field('Font', select(FONTS, s.font, (v) => { s.font = v; update(); })),
          field('Size', select([[12, 'Small'], [13, 'Medium'], [14, 'Normal'], [15, 'Large']], s.size, (v) => { s.size = +v; update(); }))),
        field('Legal note / disclaimer (optional)', (() => { const t = h('textarea', { class: 'textarea prose', rows: 2, style: { minHeight: '60px' }, oninput: (e) => { s.disclaimer = e.target.value; update(); } }); t.value = s.disclaimer; return t; })()))),
    h('div', { class: 'wb-stack' },
      card('Preview', preview, exampleNote, photoNote, h('div', { class: 'wb-row' },
        button('Copy signature', copyRich, { iconName: 'Copy' }),
        button('Copy HTML', async () => { note.textContent = (await copyText(html)) ? 'HTML copied.' : 'Copy failed.'; }, { variant: 'secondary', iconName: 'Code' }),
        button('Download .html', () => download(new Blob([`<!doctype html>\n<html><head><meta charset="utf-8"><title>Email signature</title></head><body>\n${html}\n</body></html>\n`], { type: 'text/html;charset=utf-8' }), 'email-signature.html'), { variant: 'ghost', iconName: 'Download' }),
        button('Reset', () => { save(KEY, { ...DEFAULTS }); root.replaceChildren(); mount(root); }, { variant: 'ghost', iconName: 'RotateCcw' })), sizeNote),
      card('How to add it', segmented([['gmail', 'Gmail'], ['outlook', 'Outlook'], ['apple', 'Apple Mail'], ['other', 'Other']], 'gmail', showGuide), guideEl),
      h('details', {}, h('summary', { class: 'field-label' }, 'Show HTML'), h('div', { style: { marginTop: '10px' } }, code.el)))));
  update();
  void icon;
}
