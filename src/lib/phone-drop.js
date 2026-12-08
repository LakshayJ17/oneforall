// "Upload from your phone" card for the home page's drop panel.
// Shows a QR code; the phone opens the QR File Transfer page as a guest (#join=<id>&to=drop), picks files and sends
// them. They arrive here and are handed to onFiles() exactly as if they had been dropped on the panel.
// Uses the same wire protocol as src/tools/utils/qr-file-transfer.js (receive side only):
//   string → JSON {t:'hello',device} | {t:'start',id,name,type,size} | {t:'end',id};  we answer {t:'got',id}
//   binary → next chunk of the file being received.
// The receiver (and its PeerJS connection) is created once per visit, only when the card is on screen, and reused
// when the user comes back to the home page, so the phone stays connected while they use tools.
import { h, icon } from '../ui.js';

let session = null; // { peer, url, state, device, progress, listeners:Set, inbox:[] }

const randomId = (len = 20) => [...crypto.getRandomValues(new Uint8Array(len))].map((x) => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('');
const isLocalHost = (host) => /^(localhost|127\.|\[?::1\]?$|0\.0\.0\.0)/.test(host);

function emit() { for (const fn of session.listeners) fn(); }

async function startSession(joinBase) {
  if (session) return session;
  session = { peer: null, url: '', state: 'starting', device: '', progress: null, error: '', listeners: new Set(), inbox: [], deliver: null };
  const s = session;
  try {
    const { Peer } = await import('peerjs');
    const open = (tries = 0) => {
      const peer = new Peer(`ofa-${randomId()}`, { debug: 0 });
      s.peer = peer;
      peer.on('open', (id) => { s.url = `${joinBase}#join=${id}&to=drop`; s.state = 'ready'; emit(); });
      peer.on('connection', (conn) => attach(s, conn));
      peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch { /* ignore */ } }, 1000); });
      peer.on('error', (e) => {
        if (e.type === 'unavailable-id' && tries < 3) { peer.destroy(); open(tries + 1); return; }
        if (e.type === 'peer-unavailable') return;
        s.state = 'error'; s.error = e.type || 'error'; emit();
      });
    };
    open();
  } catch { s.state = 'error'; emit(); }
  return s;
}

function attach(s, conn) {
  let incoming = null;
  let batch = [];
  let batchTimer = 0;
  conn.on('open', () => {
    try { conn.dataChannel.binaryType = 'arraybuffer'; } catch { /* ignore */ }
    try { conn.dataChannel.send(JSON.stringify({ t: 'hello', device: 'Computer' })); } catch { /* ignore */ }
    s.state = 'connected'; emit();
  });
  conn.on('data', async (data) => {
    if (typeof data === 'string') {
      let m; try { m = JSON.parse(data); } catch { return; }
      if (m.t === 'hello') { s.device = String(m.device || '').slice(0, 40); emit(); }
      else if (m.t === 'start') {
        incoming = { id: m.id, name: String(m.name || 'file').replace(/[\\/]/g, '_').slice(0, 200), type: m.type || '', size: +m.size || 0, parts: [], got: 0 };
        s.progress = { name: incoming.name, pct: 0 }; emit();
      } else if (m.t === 'end' && incoming && incoming.id === m.id) {
        const f = incoming; incoming = null;
        batch.push(new File(f.parts, f.name, { type: f.type }));
        s.progress = null; emit();
        try { conn.dataChannel.send(JSON.stringify({ t: 'got', id: m.id })); } catch { /* closed */ }
        // Several photos picked at once arrive one after another: hand them over together.
        clearTimeout(batchTimer);
        batchTimer = setTimeout(() => { const files = batch; batch = []; deliver(s, files); }, 700);
      }
      return;
    }
    if (!incoming) return;
    const buf = data instanceof Blob ? await data.arrayBuffer() : data;
    incoming.parts.push(buf); incoming.got += buf.byteLength;
    const pct = incoming.size ? Math.min(100, Math.round((incoming.got / incoming.size) * 100)) : 100;
    if (!s.progress || s.progress.pct !== pct) { s.progress = { name: incoming.name, pct }; emit(); }
  });
  const gone = () => { if (s.state === 'connected') { s.state = 'ready'; s.device = ''; s.progress = null; emit(); } };
  conn.on('close', gone);
  conn.on('error', gone);
}

function deliver(s, files) {
  if (!files.length) return;
  if (s.deliver) s.deliver(files); else s.inbox.push(...files);
}

/**
 * @param {{ onFiles:(files:File[])=>void, joinBase:string, t:(key:string, vars?:object)=>string }} o
 *   joinBase: absolute URL of the QR File Transfer page.
 */
export function phoneDropCard({ onFiles, joinBase, t }) {
  const canvas = h('canvas', { class: 'pd-qr', width: 112, height: 112, 'aria-label': t('phoneQrAlt') });
  const status = h('span', { class: 'pd-status' });
  const card = h('div', { class: 'pd-card' },
    h('div', { class: 'pd-qr-wrap' }, canvas),
    h('div', { class: 'pd-text' },
      h('strong', {}, icon('Smartphone', 16), t('phoneQrTitle')),
      h('span', { class: 'pd-sub' }, t('phoneQrSub')),
      status));
  let drawnUrl = '';

  const render = async () => {
    if (!session) return;
    const s = session;
    card.dataset.state = s.state;
    if (s.state === 'error') status.replaceChildren(icon('CircleAlert', 14), t('phoneQrError'));
    else if (s.progress) status.replaceChildren(icon('LoaderCircle', 14, 'spin'), t('phoneQrReceiving', { name: s.progress.name, pct: s.progress.pct }));
    else if (s.state === 'connected') status.replaceChildren(icon('CircleCheck', 14), t('phoneQrConnected', { device: s.device || t('phoneQrPhone') }));
    else if (s.state === 'ready') status.replaceChildren(isLocalHost(location.hostname) ? t('phoneQrLocal') : t('phoneQrWaiting'));
    else status.replaceChildren(icon('LoaderCircle', 14, 'spin'), t('phoneQrStarting'));
    if (s.url && s.url !== drawnUrl) {
      drawnUrl = s.url;
      const QRCode = (await import('qrcode')).default;
      await QRCode.toCanvas(canvas, s.url, { width: 112, margin: 1, errorCorrectionLevel: 'M' });
      canvas.dataset.url = s.url; // read by tests
    }
  };

  // Phones and touch tablets hide the card (scanning your own screen makes no sense) and never connect.
  const desktop = matchMedia('(min-width: 861px) and (pointer: fine)').matches || /[?&]phonedrop=1\b/.test(location.search);
  if (!desktop || typeof RTCPeerConnection === 'undefined') { card.hidden = true; return card; }

  const begin = async () => {
    const s = await startSession(joinBase);
    s.listeners.add(render);
    const mine = (files) => { if (card.isConnected) onFiles(files); else s.inbox.push(...files); };
    s.deliver = mine;
    if (s.inbox.length) onFiles(s.inbox.splice(0));
    render();
    // Stop listening once the home page is gone (the session itself stays for the rest of the visit).
    const watch = setInterval(() => {
      if (!card.isConnected) { clearInterval(watch); s.listeners.delete(render); if (s.deliver === mine) s.deliver = null; }
    }, 1500);
  };
  if (session) setTimeout(begin, 0);
  else {
    status.replaceChildren(t('phoneQrStarting'));
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); begin(); }
    });
    setTimeout(() => { if (card.isConnected) io.observe(card); }, 0);
  }
  return card;
}
