import { h, field, select, input, checkbox, button } from '../../ui.js';
import { card, muted, errorBox, head, textarea, copyButton, debounce, kids } from './_dev2-common.js';
import { ALGS, family, signJWT, generateKeyPair, ed25519Supported, randomB64url, b64ToBytes, minSecretBytes } from './_jwt-sign.mjs';
import { parseJSON } from './_json-tools.mjs';
import './_devgen.css';

const LABEL = { HS: 'HMAC with SHA', RS: 'RSA PKCS#1 v1.5 with SHA', PS: 'RSA-PSS with SHA', ES: 'ECDSA with SHA' };
const algLabel = (a) => (a === 'EdDSA' ? 'EdDSA (Ed25519)' : a === 'none' ? 'none (unsigned, unsafe)' : `${a} (${LABEL[family(a)]}-${a.slice(2)}${family(a) === 'ES' ? `, P-${a === 'ES512' ? 521 : a.slice(2)}` : ''})`);
const UNITS = [['60', 'minutes'], ['3600', 'hours'], ['86400', 'days'], ['604800', 'weeks'], ['1', 'seconds']];
const pretty = (o) => JSON.stringify(o, null, 2);

export async function mount(root) {
  const now = Math.floor(Date.now() / 1000);
  const st = { alg: 'HS256', secretB64: false, edOk: true, autoKey: null };
  const edCheck = ed25519Supported().then((ok) => { st.edOk = ok; if (!ok) { const o = algSel.querySelector('option[value=EdDSA]'); if (o) o.textContent = 'EdDSA (not supported in this browser)'; } });

  const algSel = select(ALGS.map((a) => [a, algLabel(a)]), st.alg, (v) => setAlg(v));
  const secretTa = textarea({ class: 'textarea', style: { minHeight: '64px' }, 'aria-label': 'Secret', placeholder: 'Shared secret' });
  secretTa.value = 'a-string-secret-at-least-256-bits-long';
  const keyTa = textarea({ class: 'textarea', style: { minHeight: '150px' }, 'aria-label': 'Private key', placeholder: '-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n\nor a private JWK {"kty": ..., "d": ...}' });
  const pubOut = h('div', { class: 'stack', style: { gap: '8px' }, hidden: true });
  const keyMsg = h('div', {});
  const keyBox = h('div', { class: 'stack', style: { gap: '10px' } });

  const headerTa = textarea({ class: 'textarea dv-ta-sm', 'aria-label': 'Header JSON', style: { minHeight: '150px' } });
  const payloadTa = textarea({ class: 'textarea dv-ta-sm', 'aria-label': 'Payload JSON', style: { minHeight: '230px' } });
  headerTa.value = pretty({ alg: 'HS256', typ: 'JWT' });
  payloadTa.value = pretty({ sub: '1234567890', name: 'Ada Lovelace', admin: true, iat: now, exp: now + 3600 });
  const hErr = errorBox(); const pErr = errorBox();

  const tokenEl = h('div', { class: 'dg-jwt', 'aria-live': 'polite' });
  const tokInfo = h('div', { class: 'dv-opts' });
  const signErr = errorBox();
  let token = '';

  // ---- key area per algorithm family ----
  function renderKey() {
    const f = family(st.alg);
    pubOut.hidden = true;
    if (f === 'none') {
      keyBox.replaceChildren(h('div', { class: 'note warn' }, 'alg "none" produces an unsigned token. Anyone can change its contents, and servers must reject it. Use it only to test that your server does reject it.'));
    } else if (f === 'HS') {
      keyBox.replaceChildren(field('Secret', secretTa),
        h('div', { class: 'd2-row' }, checkbox('Secret is base64 encoded', st.secretB64, (v) => { st.secretB64 = v; run(); }),
          h('span', { class: 'd2-grow' }),
          button('Random secret', () => { const n = minSecretBytes(st.alg); secretTa.value = randomB64url(n); st.secretB64 = true; renderKey(); run(); }, { variant: 'ghost', iconName: 'Dices' })),
        keyMsg);
    } else {
      keyBox.replaceChildren(field(f === 'Ed' ? 'Ed25519 private key (PEM PKCS#8 or JWK)' : `Private key for ${st.alg} (PEM PKCS#8 or JWK)`, keyTa),
        h('div', { class: 'd2-row' }, button('Generate key pair', () => newKeys(), { variant: 'secondary', iconName: 'KeyRound' }),
          muted(f === 'ES' ? `Curve P-${st.alg === 'ES512' ? 521 : st.alg.slice(2)}` : f === 'Ed' ? 'Curve Ed25519' : 'RSA 2048-bit')),
        keyMsg, pubOut);
      if (st.autoKey && st.autoKey.alg === st.alg) pubOut.hidden = false;
    }
  }

  async function newKeys() {
    signErr.clear();
    try {
      const kp = await generateKeyPair(st.alg);
      keyTa.value = kp.privatePem;
      st.autoKey = { alg: st.alg, text: kp.privatePem };
      const jwk = pretty(kp.publicJwk);
      pubOut.replaceChildren(
        head('Public key (share this to verify)', copyButton(kp.publicPem, { label: 'Copy PEM', class: 'btn btn-ghost btn-sm' }), copyButton(jwk, { label: 'Copy JWK', class: 'btn btn-ghost btn-sm' })),
        h('div', { class: 'dv-out', style: { maxHeight: '180px' } }, kp.publicPem.trim()));
      pubOut.hidden = false;
      run();
    } catch (e) { signErr.show(e.message); token = ''; tokenEl.replaceChildren(); }
  }

  async function setAlg(a) {
    st.alg = a;
    try { const hd = JSON.parse(headerTa.value); hd.alg = a; headerTa.value = pretty(hd); } catch { /* keep the user's text */ }
    renderKey();
    const f = family(a);
    if (f === 'Ed') await edCheck;
    if (f === 'Ed' && !st.edOk) { token = ''; tokenEl.replaceChildren(); tokInfo.replaceChildren(); signErr.show('This browser does not support Ed25519 in WebCrypto, so EdDSA tokens cannot be signed here. Try a current version of Chrome, Edge, Firefox or Safari.'); return; }
    // Replace a key we generated for another algorithm; keep keys the user pasted.
    if (['RS', 'PS', 'ES', 'Ed'].includes(f) && (!keyTa.value.trim() || (st.autoKey && keyTa.value === st.autoKey.text && st.autoKey.alg !== a))) {
      const sameKind = st.autoKey && keyTa.value === st.autoKey.text && ['RS', 'PS'].includes(f) && ['RS', 'PS'].includes(family(st.autoKey.alg));
      if (!sameKind) { await newKeys(); return; }
    }
    run();
  }

  // ---- claim helpers ----
  const issIn = input({ placeholder: 'https://auth.example.com' });
  const subIn = input({ placeholder: 'user-123' });
  const audIn = input({ placeholder: 'api.example.com (comma for several)' });
  const jtiIn = input({ placeholder: 'unique token id' });
  const dur = (val, unit) => {
    const n = input({ type: 'number', min: 0, step: 1, value: val, placeholder: 'none', 'aria-label': 'Amount' });
    const u = select(UNITS, unit);
    return { el: h('div', { class: 'dg-dur' }, n, u), seconds: () => (n.value === '' ? null : Math.round(+n.value * +u.value)) };
  };
  const expDur = dur('1', '3600');
  const nbfDur = dur('', '60');
  const useIat = { on: true };

  function addClaims() {
    pErr.clear();
    let p;
    try { p = parseJSON(payloadTa.value || '{}', 'Payload'); } catch (e) { pErr.show(e.message); return; }
    if (!p || typeof p !== 'object' || Array.isArray(p)) { pErr.show('The payload must be a JSON object.'); return; }
    const t = Math.floor(Date.now() / 1000);
    const set = (k, v) => { if (v !== '' && v != null) p[k] = v; };
    set('iss', issIn.value.trim()); set('sub', subIn.value.trim());
    const aud = audIn.value.split(',').map((s) => s.trim()).filter(Boolean);
    if (aud.length) p.aud = aud.length === 1 ? aud[0] : aud;
    set('jti', jtiIn.value.trim());
    if (useIat.on) p.iat = t;
    const nb = nbfDur.seconds(); if (nb != null) p.nbf = t + nb;
    const ex = expDur.seconds(); if (ex != null) p.exp = t + ex;
    payloadTa.value = pretty(p);
    run();
  }

  // ---- signing ----
  let seq = 0;
  async function run() {
    const my = ++seq;
    hErr.clear(); pErr.clear(); signErr.clear(); keyMsg.replaceChildren();
    let hd; let p;
    try { hd = parseJSON(headerTa.value, 'Header'); } catch (e) { hErr.show(e.message); }
    try { p = parseJSON(payloadTa.value, 'Payload'); } catch (e) { pErr.show(e.message); }
    if (hd && (typeof hd !== 'object' || Array.isArray(hd))) { hErr.show('The header must be a JSON object.'); hd = null; }
    if (!hd || p === undefined) { token = ''; tokenEl.replaceChildren(); tokInfo.replaceChildren(); return; }
    if (hd.alg !== undefined && hd.alg !== st.alg) keyMsg.replaceChildren(h('div', { class: 'note' }, `The header said alg "${hd.alg}"; the token uses ${st.alg}, the algorithm chosen above.`));
    const f = family(st.alg);
    if (f === 'HS') {
      try {
        const bytes = st.secretB64 ? b64ToBytes(secretTa.value).length : new TextEncoder().encode(secretTa.value).length;
        if (bytes && bytes < minSecretBytes(st.alg)) keyMsg.replaceChildren(h('div', { class: 'note warn' }, `This secret is ${bytes} bytes. ${st.alg} should use at least ${minSecretBytes(st.alg)} random bytes (RFC 7518); short secrets can be guessed offline.`));
      } catch { /* reported by signing below */ }
    }
    if (f === 'Ed' && !st.edOk) return;
    try {
      const tok = await signJWT(hd, p, st.alg, { secret: secretTa.value, secretBase64: st.secretB64, privateKey: keyTa.value });
      if (my !== seq) return;
      token = tok;
      const [a, b, c] = tok.split('.');
      tokenEl.replaceChildren(h('span', { class: 'h' }, a), '.', h('span', { class: 'p' }, b), '.', h('span', { class: 's' }, c));
      const badges = [h('span', { class: 'dv-badge info' }, `alg: ${st.alg}`), h('span', { class: 'dv-badge info' }, `${tok.length.toLocaleString()} characters`)];
      if (st.alg === 'none') badges.push(h('span', { class: 'dv-badge bad' }, 'Unsigned token'));
      const t = Date.now() / 1000;
      if (p && typeof p.exp === 'number') badges.push(p.exp < t ? h('span', { class: 'dv-badge bad' }, `Already expired (${new Date(p.exp * 1000).toISOString()})`) : h('span', { class: 'dv-badge ok' }, `Expires ${new Date(p.exp * 1000).toISOString().replace('.000Z', 'Z')}`));
      else badges.push(h('span', { class: 'dv-badge warn' }, 'No exp claim'));
      tokInfo.replaceChildren(...badges);
    } catch (e) {
      if (my !== seq) return;
      token = ''; tokenEl.replaceChildren(); tokInfo.replaceChildren(); signErr.show(e.message);
    }
  }
  const runD = debounce(run, 200);
  for (const el of [headerTa, payloadTa, secretTa, keyTa]) el.addEventListener('input', runD);

  root.append(h('div', { class: 'd2-stack' },
    h('div', { class: 'note' }, 'Tokens are signed in your browser with WebCrypto. Secrets and private keys stay on this page and are never sent anywhere. Do not paste production keys into any website you do not control.'),
    card(field('Algorithm', algSel), keyBox),
    h('div', { class: 'dv-split' },
      h('div', { class: 'dv-col' }, head('Header'), headerTa, hErr.el),
      h('div', { class: 'dv-col' }, head('Payload'), payloadTa, pErr.el)),
    card(h('h3', {}, 'Add standard claims'),
      h('div', { class: 'dg-claims' },
        field('Issuer (iss)', issIn), field('Subject (sub)', subIn), field('Audience (aud)', audIn),
        field('JWT ID (jti)', h('div', { class: 'dg-inline' }, jtiIn, h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { jtiIn.value = crypto.randomUUID(); } }, 'Random'))),
        field('Expires in (exp)', expDur.el),
        field('Not before, from now (nbf)', nbfDur.el)),
      muted('Only filled-in claims are added. Leave an amount empty to leave exp or nbf out. Times are seconds since 1970 (NumericDate).'),
      h('div', { class: 'd2-row' }, checkbox('Set issued at (iat) to now', true, (v) => { useIat.on = v; }), h('span', { class: 'd2-grow' }),
        button('Add to payload', addClaims, { iconName: 'Plus' }))),
    card(head('Token', copyButton(() => token, { class: 'btn btn-secondary btn-sm' }),
      h('a', { class: 'btn btn-ghost btn-sm', href: '/jwt-decoder' }, 'Open JWT Decoder')),
    tokenEl, tokInfo, signErr.el)));
  void kids;
  renderKey();
  run();
}
