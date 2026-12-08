import QRCode from 'qrcode';
import { h, field, select, segmented, slider, colorInput, download, checkbox } from '../../ui.js';
import { textarea, toolbar, debounce } from './_utils-common.js';

/** Escape special characters for the WIFI: payload (backslash, semicolon, comma, colon, double quote). */
export const wifiEscape = (s) => s.replace(/([\\;,:"])/g, '\\$1');
/** Escape vCard 3.0 text values. */
const vEsc = (s) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');

export function buildPayload(type, d) {
  switch (type) {
    case 'url': {
      const u = (d.url || '').trim();
      if (!u) return '';
      return /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : `https://${u}`;
    }
    case 'text': return d.text || '';
    case 'wifi': {
      if (!d.ssid) return '';
      const t = d.enc === 'nopass' ? 'nopass' : d.enc;
      let s = `WIFI:T:${t};S:${wifiEscape(d.ssid)};`;
      if (t !== 'nopass' && d.pass) s += `P:${wifiEscape(d.pass)};`;
      if (d.hidden) s += 'H:true;';
      return s + ';';
    }
    case 'vcard': {
      if (!d.first && !d.last && !d.org) return '';
      const lines = ['BEGIN:VCARD', 'VERSION:3.0',
        `N:${vEsc(d.last || '')};${vEsc(d.first || '')};;;`,
        `FN:${vEsc([d.first, d.last].filter(Boolean).join(' ') || d.org || '')}`];
      if (d.org) lines.push(`ORG:${vEsc(d.org)}`);
      if (d.title) lines.push(`TITLE:${vEsc(d.title)}`);
      if (d.phone) lines.push(`TEL;TYPE=CELL:${vEsc(d.phone)}`);
      if (d.workPhone) lines.push(`TEL;TYPE=WORK,VOICE:${vEsc(d.workPhone)}`);
      if (d.email) lines.push(`EMAIL;TYPE=INTERNET:${vEsc(d.email)}`);
      if (d.website) lines.push(`URL:${vEsc(d.website)}`);
      if (d.street || d.city || d.region || d.zip || d.country) lines.push(`ADR;TYPE=WORK:;;${vEsc(d.street || '')};${vEsc(d.city || '')};${vEsc(d.region || '')};${vEsc(d.zip || '')};${vEsc(d.country || '')}`);
      if (d.note) lines.push(`NOTE:${vEsc(d.note)}`);
      lines.push('END:VCARD');
      return lines.join('\r\n');
    }
    case 'email': {
      if (!d.to) return '';
      const q = [];
      if (d.subject) q.push(`subject=${encodeURIComponent(d.subject)}`);
      if (d.body) q.push(`body=${encodeURIComponent(d.body)}`);
      return `mailto:${d.to.trim()}${q.length ? `?${q.join('&')}` : ''}`;
    }
    case 'sms': return d.number ? `SMSTO:${d.number.trim()}:${d.message || ''}` : '';
    case 'phone': return d.tel ? `tel:${d.tel.replace(/[^\d+*#]/g, '')}` : '';
    default: return '';
  }
}

const TYPES = [['url', 'URL'], ['text', 'Text'], ['wifi', 'Wi-Fi'], ['vcard', 'Contact'], ['email', 'Email'], ['sms', 'SMS'], ['phone', 'Phone']];

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

export async function mount(root) {
  const st = { type: 'url', data: { url: 'https://example.com', enc: 'WPA' }, size: 512, margin: 4, ecl: 'M', dark: '#000000', light: '#ffffff', transparent: false };
  const formBox = h('div', { class: 'stack' });
  const preview = h('div', { class: 'ut-qr-preview' });
  const info = h('div', { class: 'muted small' });
  const warn = h('div', {});
  const btnPng = h('button', { type: 'button', class: 'btn btn-primary', onclick: () => save('png') }, 'Download PNG');
  const btnSvg = h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => save('svg') }, 'Download SVG');
  const btnJpg = h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => save('jpg') }, 'JPG');

  const inp = (key, label, attrs = {}) => field(label, h('input', { class: 'input', value: st.data[key] ?? '', oninput: (e) => { st.data[key] = e.target.value; update(); }, ...attrs }));
  const area = (key, label, attrs = {}) => {
    const t = textarea({ class: 'textarea prose', style: { minHeight: '110px' }, oninput: (e) => { st.data[key] = e.target.value; update(); }, ...attrs });
    t.value = st.data[key] ?? '';
    return field(label, t);
  };

  function renderForm() {
    const d = st.data;
    const forms = {
      url: () => [inp('url', 'Website URL', { type: 'url', placeholder: 'https://example.com' })],
      text: () => [area('text', 'Text', { placeholder: 'Any text...' })],
      wifi: () => [
        inp('ssid', 'Network name (SSID)', { placeholder: 'MyWiFi', autocomplete: 'off' }),
        field('Security', select([['WPA', 'WPA / WPA2 / WPA3'], ['WEP', 'WEP'], ['nopass', 'None (open network)']], d.enc || 'WPA', (v) => { d.enc = v; renderForm(); update(); })),
        d.enc !== 'nopass' ? inp('pass', 'Password', { type: 'text', autocomplete: 'off', placeholder: 'Wi-Fi password' }) : null,
        checkbox('Hidden network', !!d.hidden, (v) => { d.hidden = v; update(); }),
      ],
      vcard: () => [
        h('div', { class: 'grid2' }, inp('first', 'First name'), inp('last', 'Last name')),
        h('div', { class: 'grid2' }, inp('org', 'Company'), inp('title', 'Job title')),
        h('div', { class: 'grid2' }, inp('phone', 'Mobile phone', { type: 'tel' }), inp('workPhone', 'Work phone', { type: 'tel' })),
        h('div', { class: 'grid2' }, inp('email', 'Email', { type: 'email' }), inp('website', 'Website', { type: 'url' })),
        inp('street', 'Street'),
        h('div', { class: 'grid2' }, inp('city', 'City'), inp('region', 'State / Region')),
        h('div', { class: 'grid2' }, inp('zip', 'Postal code'), inp('country', 'Country')),
      ],
      email: () => [inp('to', 'Email address', { type: 'email', placeholder: 'name@example.com' }), inp('subject', 'Subject'), area('body', 'Message')],
      sms: () => [inp('number', 'Phone number', { type: 'tel', placeholder: '+1 555 123 4567' }), area('message', 'Message')],
      phone: () => [inp('tel', 'Phone number', { type: 'tel', placeholder: '+1 555 123 4567' })],
    };
    formBox.replaceChildren(...forms[st.type]().filter(Boolean));
  }

  const opts = () => ({
    errorCorrectionLevel: st.ecl,
    margin: st.margin,
    width: st.size,
    color: { dark: st.dark + 'ff', light: st.transparent ? '#ffffff00' : st.light + 'ff' },
  });

  let payload = '';
  const update = debounce(async () => {
    payload = buildPayload(st.type, st.data);
    const ok = !!payload;
    [btnPng, btnSvg, btnJpg].forEach((b) => { b.disabled = !ok; });
    warn.replaceChildren();
    if (!ok) { preview.replaceChildren(h('span', { class: 'muted' }, 'Fill in the details to see your QR code.')); info.textContent = ''; return; }
    try {
      const canvas = document.createElement('canvas');
      await QRCode.toCanvas(canvas, payload, { ...opts(), width: Math.min(st.size, 360) });
      canvas.setAttribute('aria-label', 'QR code preview');
      preview.replaceChildren(canvas);
      const qr = QRCode.create(payload, { errorCorrectionLevel: st.ecl });
      info.textContent = `Version ${qr.version} · ${qr.modules.size}×${qr.modules.size} modules · ${new TextEncoder().encode(payload).length} bytes encoded`;
      if (!st.transparent && luminance(st.dark) > luminance(st.light)) warn.append(h('div', { class: 'note warn' }, 'The code is lighter than its background. Many scanners can\'t read inverted QR codes.'));
      else if (!st.transparent && (luminance(st.light) + 0.05) / (luminance(st.dark) + 0.05) < 3) warn.append(h('div', { class: 'note warn' }, 'Low contrast between colors. The code may be hard to scan.'));
    } catch (e) {
      preview.replaceChildren(h('div', { class: 'ut-err' }, /too big|amount of data/i.test(e.message) ? 'Too much data for a QR code. Shorten the content or lower the error correction level.' : e.message));
      [btnPng, btnSvg, btnJpg].forEach((b) => { b.disabled = true; });
    }
  }, 120);

  async function save(fmt) {
    if (!payload) return;
    const name = `qr-${st.type}`;
    if (fmt === 'svg') {
      const svg = await QRCode.toString(payload, { ...opts(), type: 'svg' });
      download(new Blob([svg], { type: 'image/svg+xml' }), `${name}.svg`);
      return;
    }
    const canvas = document.createElement('canvas');
    const o = opts();
    if (fmt === 'jpg') o.color.light = st.light + 'ff'; // JPG has no transparency
    await QRCode.toCanvas(canvas, payload, o);
    canvas.toBlob((b) => download(b, `${name}.${fmt}`), fmt === 'jpg' ? 'image/jpeg' : 'image/png', 0.95);
  }

  const lightCtl = colorInput(st.light, (v) => { st.light = v; update(); });
  root.append(h('div', { class: 'work-grid' },
    h('div', { class: 'stack' },
      h('div', { class: 'card stack' },
        segmented(TYPES, st.type, (t) => { st.type = t; if (t === 'wifi' && !st.data.enc) st.data.enc = 'WPA'; renderForm(); update(); }),
        formBox),
      h('div', { class: 'card stack' },
        h('div', { class: 'grid2' },
          field('Error correction', select([['L', 'Low (7%)'], ['M', 'Medium (15%)'], ['Q', 'Quartile (25%)'], ['H', 'High (30%)']], st.ecl, (v) => { st.ecl = v; update(); }), 'Higher survives damage but makes a denser code.'),
          field('Download size', slider(st.size, { min: 128, max: 2048, step: 32, format: (v) => `${v}px`, onChange: (v) => { st.size = v; update(); } }))),
        h('div', { class: 'grid2' },
          field('Quiet zone (margin)', slider(st.margin, { min: 0, max: 10, format: (v) => `${v}`, onChange: (v) => { st.margin = v; update(); } })),
          h('div', { class: 'row' },
            field('Foreground', colorInput(st.dark, (v) => { st.dark = v; update(); })),
            field('Background', lightCtl))),
        checkbox('Transparent background (PNG / SVG)', st.transparent, (v) => { st.transparent = v; lightCtl.disabled = v; update(); }))),
    h('div', { class: 'stack' },
      h('div', { class: 'card stack' }, preview, info, warn, toolbar(btnPng, btnSvg, btnJpg)))));
  renderForm();
  update();
}
