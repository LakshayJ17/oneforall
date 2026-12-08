// Secret Sharing (Shamir) - split a secret into N shares, any K of which restore it.
import { h, button, segmented, field, numberInput, createStatus, errorMessage, download } from '../../ui.js';
import { textarea, copyButton, toolbar } from '../utils/_utils-common.js';
import { panel } from './_security-common.js';

export async function mount(root) {
  let mode = 'split';
  const body = h('div', { class: 'stack' });
  root.append(h('div', { class: 'tool-work' }, segmented([['split', 'Split a secret'], ['combine', 'Restore a secret']], mode, (v) => { mode = v; render(); }), body));

  function renderSplit() {
    const st = { n: 5, k: 3 };
    const status = createStatus(); const out = h('div', { class: 'stack' });
    const input = textarea({ placeholder: 'Password, recovery phrase, private key...', 'aria-label': 'Secret', rows: 4, style: { minHeight: '96px' } });
    const go = button('Split secret', async () => {
      try {
        const S = await import('./_security-shamir.js');
        const QRCode = (await import('qrcode')).default;
        go.disabled = true;
        const shares = await S.splitSecret(S.textToBytes(input.value), Math.round(st.n), Math.round(st.k));
        // Prove the shares work before showing them.
        const back = await S.combineShares(shares.slice(-Math.round(st.k)));
        if (S.bytesToText(back.secret) !== input.value) throw new Error('Internal check failed; no shares were produced.');
        status.clear();
        const cards = [];
        for (const [i, s] of shares.entries()) {
          let canvas = null;
          if (s.length <= 1800) { canvas = h('canvas', {}); await QRCode.toCanvas(canvas, s, { width: 224, margin: 1, errorCorrectionLevel: 'L' }); }
          cards.push(h('div', { class: 'sec-share' }, canvas, h('div', { class: 'sec-share-body' }, h('strong', {}, `Share ${i + 1} of ${shares.length}`), h('code', { class: 'sec-share-text' }, s),
            toolbar(copyButton(s), button('Download', () => download(new Blob([`${s}\n`], { type: 'text/plain' }), `share-${i + 1}-of-${shares.length}.txt`), { variant: 'ghost', iconName: 'Download' })))));
        }
        const all = shares.map((s, i) => `Share ${i + 1} of ${shares.length} (any ${st.k} restore the secret):\n${s}`).join('\n\n');
        out.replaceChildren(panel(`${shares.length} shares · any ${st.k} restore the secret`,
          h('p', { class: 'sec-muted' }, `Give each share to a different person or place. Fewer than ${st.k} shares reveal nothing about the secret, apart from its length. Each share ends in a check code that catches typing mistakes.`),
          cards, toolbar(button('Download all as text', () => download(new Blob([all + '\n'], { type: 'text/plain' }), 'secret-shares.txt'), { variant: 'secondary', iconName: 'Download' }), button('Print', () => window.print(), { variant: 'ghost', iconName: 'Printer' }))));
      } catch (e) { out.replaceChildren(); status.error(errorMessage(e)); } finally { go.disabled = false; }
    }, { iconName: 'Split' });
    body.replaceChildren(panel(null,
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Secret'), input, h('span', { class: 'field-hint' }, 'Up to 8,192 bytes of text. For a large file, encrypt it and split the password.')),
      h('div', { class: 'row' },
        field('Number of shares', numberInput(st.n, { min: 2, max: 255, 'aria-label': 'Number of shares', onChange: (v) => { st.n = v; } })),
        field('Shares needed to restore', numberInput(st.k, { min: 2, max: 255, 'aria-label': 'Shares needed to restore', onChange: (v) => { st.k = v; } }))),
      h('div', { class: 'run-row' }, go), status.el,
      h('p', { class: 'sec-muted' }, 'Uses Shamir\'s secret sharing over GF(256). The secret and shares are created on your device and are not stored.')), out);
  }

  function renderCombine() {
    const status = createStatus(); const out = h('div', { class: 'stack' });
    const input = textarea({ placeholder: 'Paste the shares here, one per line...', 'aria-label': 'Shares', rows: 6 });
    const qrIn = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async (e) => {
      const files = [...e.target.files]; e.target.value = '';
      const { default: jsQR } = await import('jsqr');
      let added = 0;
      for (const f of files) {
        try {
          const bmp = await createImageBitmap(f);
          for (const max of [1400, 900, 2200]) {
            const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
            const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
            const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bmp, 0, 0, c.width, c.height);
            const r = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
            if (r && /^OFASS1-/.test(r.data)) { input.value = `${input.value.trim()}\n${r.data}`.trim(); added++; break; }
          }
        } catch { /* skip unreadable image */ }
      }
      if (added) status.success(`${added} share${added > 1 ? 's' : ''} added from QR code${added > 1 ? 's' : ''}.`); else status.error('No share QR code found in the image.');
    } });
    const go = button('Restore secret', async () => {
      try {
        const S = await import('./_security-shamir.js');
        const lines = input.value.split(/\n/).map((l) => l.replace(/^.*?(OFASS1-)/, '$1').trim()).filter((l) => l.startsWith('OFASS1-'));
        if (!lines.length && input.value.trim()) throw new Error('No shares found. Each share starts with "OFASS1-".');
        const r = await S.combineShares(lines);
        status.clear();
        const text = S.bytesToText(r.secret);
        out.replaceChildren(panel('Restored secret',
          h('textarea', { class: 'textarea', readOnly: true, id: 'shamir-out', rows: Math.min(10, (text || '').split('\n').length + 1), 'aria-label': 'Restored secret', value: text ?? S.hex(r.secret) }),
          text == null ? h('p', { class: 'sec-muted' }, 'The secret is not text; shown as hexadecimal.') : null,
          toolbar(copyButton(text ?? S.hex(r.secret)))));
      } catch (e) { out.replaceChildren(); status.error(errorMessage(e)); }
    }, { iconName: 'KeyRound' });
    body.replaceChildren(panel(null,
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Shares'), input),
      toolbar(button('Add from QR image', () => qrIn.click(), { variant: 'secondary', iconName: 'QrCode' }), qrIn),
      h('div', { class: 'run-row' }, go), status.el), out);
  }
  const render = () => (mode === 'split' ? renderSplit() : renderCombine());
  render();
}
