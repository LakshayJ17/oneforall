// Mailto Link Generator: RFC 6068 mailto: URLs, HTML link and button snippets, and a QR code. Runs in the browser.
import QRCode from 'qrcode';
import { h, field, input, button, colorInput, download, icon } from '../../ui.js';
import { card, codeBox, debounce, saved, save } from './_web-common.js';
import { buildMailto, splitAddrs, bareAddr, looksLikeEmail, escHtml, MAILTO_WARN, msg, note } from '../text/_email-common.js';

const KEY = 'ofa-web-mailto';
const DEF = { to: '', cc: '', bcc: '', subject: '', body: '', linkText: 'Email us', btnBg: '#1a56db', btnFg: '#ffffff' };

export async function mount(root) {
  const s = saved(KEY, { ...DEF });
  let url = 'mailto:';
  const urlBox = codeBox('mailto: link', { filename: 'mailto-link.txt' });
  const linkBox = codeBox('HTML link', { filename: 'mailto-link.html', type: 'text/html' });
  const btnBox = codeBox('HTML button', { filename: 'mailto-button.html', type: 'text/html' });
  const msgs = h('div', { class: 'em-msgs' });
  const lenInfo = h('span', { class: 'em-count', 'data-out': 'length' });
  const testLink = h('a', { class: 'btn btn-primary', href: 'mailto:', 'data-action': 'test' }, icon('Send', 18), 'Test link');
  const btnPreview = h('div', { class: 'em-btn-preview' });
  const qrCanvas = h('canvas', { 'aria-label': 'QR code for the mailto link', 'data-out': 'qr' });
  const qrMsg = h('div', { class: 'tx-msg' });
  let svg = '';
  const qrActions = h('div', { class: 'em-row' },
    button('Download PNG', () => qrCanvas.toBlob((b) => b && download(b, 'mailto-qr.png')), { variant: 'secondary', iconName: 'Download', 'data-action': 'qr-png' }),
    button('Download SVG', () => { if (svg) download(new Blob([svg], { type: 'image/svg+xml' }), 'mailto-qr.svg'); }, { variant: 'ghost', iconName: 'Download', 'data-action': 'qr-svg' }));
  const qrBox = h('div', { class: 'em-qr-box' }, qrCanvas);

  const update = debounce(async () => {
    save(KEY, s);
    const lists = { to: splitAddrs(s.to), cc: splitAddrs(s.cc), bcc: splitAddrs(s.bcc) };
    url = buildMailto({ to: lists.to.map(bareAddr), cc: lists.cc.map(bareAddr), bcc: lists.bcc.map(bareAddr), subject: s.subject, body: s.body });
    urlBox.set(url); testLink.href = url;
    lenInfo.textContent = `${url.length.toLocaleString()} characters`;
    linkBox.set(`<a href="${escHtml(url)}">${escHtml(s.linkText || 'Email us')}</a>`);
    const btnHtml = `<a href="${escHtml(url)}" style="display:inline-block;padding:12px 24px;background-color:${s.btnBg};color:${s.btnFg};font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;line-height:1.2;text-decoration:none;border-radius:6px;">${escHtml(s.linkText || 'Email us')}</a>`;
    btnBox.set(btnHtml);
    btnPreview.innerHTML = btnHtml; // built from escaped values only
    btnPreview.firstChild.addEventListener('click', (e) => e.preventDefault());
    const notes = [];
    const bad = Object.entries(lists).flatMap(([k, l]) => l.filter((a) => !looksLikeEmail(a)).map((a) => `${a} (${k === 'to' ? 'To' : k === 'cc' ? 'Cc' : 'Bcc'})`));
    if (bad.length) notes.push(msg('warn', 'Check these addresses', bad.join(', ')));
    if (!lists.to.length && (lists.cc.length || lists.bcc.length)) notes.push(msg('info', 'No main recipient', 'Mail apps will open with an empty To field; that is allowed.'));
    if (url.length > MAILTO_WARN) notes.push(msg('warn', `Long link (${url.length.toLocaleString()} characters)`, 'Some browsers and mail apps cut mailto links at about 2,000 characters, so the message may arrive incomplete. Shorten the body if you can.'));
    if (s.bcc.trim()) notes.push(msg('info', 'Bcc is visible in the link', 'Anyone who can see the link or page source can read the Bcc addresses.'));
    msgs.replaceChildren(...notes);
    try {
      await QRCode.toCanvas(qrCanvas, url, { width: 240, margin: 2, errorCorrectionLevel: 'M' });
      svg = await QRCode.toString(url, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });
      qrBox.hidden = false; qrActions.hidden = false;
      qrMsg.textContent = url.length > 300 ? 'Long links make dense QR codes that are harder to scan. Print it at least 3 cm (about 1.2 in) wide.' : 'Scanning opens a new email in the phone\'s mail app.';
      qrMsg.className = 'tx-msg';
    } catch {
      svg = ''; qrBox.hidden = true; qrActions.hidden = true;
      qrMsg.textContent = 'This link is too long for a QR code. Shorten the message body.'; qrMsg.className = 'tx-msg err';
    }
  }, 150);

  const bind = (k, attrs = {}) => input({ value: s[k], 'data-field': k, ...attrs, oninput: (e) => { s[k] = e.target.value; update(); } });
  const bodyTa = h('textarea', { class: 'textarea', rows: 6, 'data-field': 'body', placeholder: 'Hello,\n\nI would like to know more about...', oninput: (e) => { s.body = e.target.value; update(); } });
  bodyTa.value = s.body;

  root.append(h('div', { class: 'em' },
    h('div', { class: 'em-two' },
      card('Message',
        h('div', { class: 'em-grid' },
          h('div', { class: 'em-wide' }, field('To', bind('to', { placeholder: 'hello@example.com' }), 'Separate several addresses with commas.')),
          field('Cc', bind('cc', { placeholder: 'optional' })), field('Bcc', bind('bcc', { placeholder: 'optional' })),
          h('div', { class: 'em-wide' }, field('Subject', bind('subject', { placeholder: 'Question about your service' }))),
          h('div', { class: 'em-wide' }, field('Message', bodyTa))),
        h('div', { class: 'em-row' }, button('Clear', () => { Object.assign(s, { to: '', cc: '', bcc: '', subject: '', body: '' }); root.replaceChildren(); mount(root); }, { variant: 'ghost', iconName: 'RotateCcw' }))),
      h('div', { class: 'em' },
        card('Link', urlBox.el, h('div', { class: 'em-row' }, testLink, lenInfo), msgs,
          note('Encoded per RFC 6068: spaces as %20, line breaks as %0D%0A, and characters like & ? # % + and non-English letters percent-encoded.')),
        card('QR code', h('div', { class: 'em-qr' }, qrBox, h('div', { class: 'em', style: { flex: '1', minWidth: '180px' } }, qrMsg, qrActions))))),
    card('For your website',
      h('div', { class: 'em-grid' }, field('Link / button text', bind('linkText')),
        field('Button colour', colorInput(s.btnBg, (v) => { s.btnBg = v; update(); })), field('Button text colour', colorInput(s.btnFg, (v) => { s.btnFg = v; update(); }))),
      linkBox.el, h('div', { class: 'em-sub' }, 'Button preview'), btnPreview, btnBox.el)));
  update();
}
