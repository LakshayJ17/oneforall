// QR File Transfer: move files between this device and a phone (or any other device) by scanning a QR code.
// Transport: WebRTC data channel via PeerJS. Only the connection handshake passes through the PeerJS signaling
// server; file bytes go device-to-device, encrypted with DTLS (or through a TURN relay that cannot read them).
//
// Roles: the "host" shows the QR code (URL = this page + #join=<hostId>); the "guest" opens that URL.
// Once connected, both sides can send and receive. Wire protocol on a 'raw' data channel:
//   string  → JSON control message: {t:'hello',device} | {t:'start',id,name,type,size} | {t:'end',id} | {t:'got',id}
//   binary  → next chunk of the file currently being received (the channel is ordered + reliable).
import QRCode from 'qrcode';
import { h, icon, button, formatBytes, download, zipFiles, dropzone, hooks, errorMessage } from '../../ui.js';
import './_transfer.css';

const CHUNK = 64 * 1024;
const HIGH_WATER = 4 * 1024 * 1024;

function randomId(len = 20) {
  const a = new Uint8Array(len); crypto.getRandomValues(a); // works on plain-http LAN addresses too
  return [...a].map((x) => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('');
}

function deviceName() {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac'
    : /Windows/.test(ua) ? 'Windows PC' : /Linux/.test(ua) ? 'Linux' : 'Device';
  const br = /Edg\//.test(ua) ? 'Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
  return br ? `${os} · ${br}` : os;
}

const isLocalHost = (host) => /^(localhost|127\.|\[?::1\]?$|0\.0\.0\.0)/.test(host);

export async function mount(root) {
  const hashParams = new URLSearchParams(location.hash.slice(1));
  const joinId = hashParams.get('join');
  const toDrop = hashParams.get('to') === 'drop'; // opened from the home page's "Upload from your phone" QR
  const role = joinId ? 'guest' : 'host';
  const { Peer } = await import('peerjs');

  let peer = null;
  let destroyed = false;
  const conns = new Map(); // peerId → { conn, device, incoming, row }
  const received = [];     // { name, blob, from }

  // ---------- UI skeleton ----------
  const statusEl = h('div', { class: 'xfer-status' });
  const setStatus = (kind, text) => { statusEl.className = `xfer-status ${kind}`; statusEl.replaceChildren(icon(kind === 'ok' ? 'CircleCheck' : kind === 'err' ? 'CircleAlert' : 'LoaderCircle', 18, kind === 'wait' ? 'spin' : ''), h('span', {}, text)); };
  const devicesEl = h('div', { class: 'xfer-devices' });
  const sendList = h('div', { class: 'xfer-list' });
  const recvWrap = h('section', { class: 'xfer-recv', hidden: true });
  const sendZone = dropzone({ multiple: true, label: role === 'guest' ? 'Choose files or photos to send' : 'Send files to the connected device', hint: 'Any file type · sent directly, device-to-device', onFiles: (files) => sendFiles(files) });
  const sendCard = h('section', { class: 'xfer-send', hidden: true }, h('h3', {}, icon('ArrowUpDown', 18), ' Transfers'), sendZone, sendList);

  let qrBox = null;
  if (role === 'host') {
    const canvas = h('canvas', { class: 'xfer-qr', width: 240, height: 240, 'aria-label': 'QR code to connect another device' });
    const linkIn = h('input', { class: 'input xfer-link', readOnly: true, onclick: (e) => e.target.select() });
    const copyBtn = button('Copy link', async () => { try { await navigator.clipboard.writeText(linkIn.value); copyBtn.lastChild.textContent = 'Copied'; setTimeout(() => { copyBtn.lastChild.textContent = 'Copy link'; }, 1500); } catch { linkIn.select(); } }, { variant: 'secondary', iconName: 'Copy' });
    const warn = h('div', { class: 'xfer-warn', hidden: true });
    qrBox = h('section', { class: 'xfer-host' },
      h('div', { class: 'xfer-qr-wrap' }, canvas),
      h('div', { class: 'xfer-host-text' },
        h('h3', {}, 'Scan with your phone'),
        h('ol', {},
          h('li', {}, 'Open the camera on your phone (or any other device) and scan this code.'),
          h('li', {}, 'Pick files or photos on the phone and tap send.'),
          h('li', {}, 'They appear here, ready to download or open in any tool. You can send files back too.')),
        h('div', { class: 'xfer-link-row' }, linkIn, copyBtn),
        warn,
        h('p', { class: 'xfer-note' }, icon('ShieldCheck', 14), ' Files go directly between your devices, encrypted. Only the short connection handshake uses a public signaling server; nothing is stored anywhere.')));
    qrBox.show = async (id) => {
      const url = `${location.origin}${location.pathname}#join=${id}`;
      linkIn.value = url;
      await QRCode.toCanvas(canvas, url, { width: 240, margin: 1, errorCorrectionLevel: 'M' });
      if (isLocalHost(location.hostname)) {
        warn.hidden = false;
        warn.replaceChildren(icon('TriangleAlert', 16), h('span', {}, `This page is open at "${location.hostname}", which other devices can't reach. Open OneForAll through its network address or public URL (running locally? start it with "npm run dev:lan" and open the Network URL it prints) and come back to this tool.`));
      }
    };
  }

  root.append(h('div', { class: 'xfer' }, statusEl, qrBox, devicesEl, sendCard, recvWrap));

  // ---------- Received files ----------
  function renderReceived() {
    recvWrap.hidden = !received.length;
    if (!received.length) return;
    const rows = received.map((it) => {
      const handoffSlot = h('div', { class: 'xfer-handoff' });
      return h('div', { class: 'xfer-item' },
        h('div', { class: 'xfer-item-row' },
          icon('File', 20, 'xfer-file-ico'),
          h('div', { class: 'xfer-item-info' }, h('div', { class: 'xfer-name', title: it.name }, it.name),
            h('div', { class: 'xfer-meta' }, `${formatBytes(it.blob.size)} · from ${it.from}`)),
          button('Use in a tool', () => {
            if (handoffSlot.childNodes.length) { handoffSlot.replaceChildren(); return; }
            const extra = hooks.resultsExtra ? hooks.resultsExtra([it]) : null;
            handoffSlot.replaceChildren(extra || h('p', { class: 'xfer-meta' }, 'No tool takes this file type directly. Try File Inspector or Create ZIP.'));
          }, { variant: 'ghost', iconName: 'WandSparkles' }),
          button('Download', () => download(it.blob, it.name), { variant: 'secondary', iconName: 'Download' })),
        handoffSlot);
    });
    const all = received.length > 1 ? h('div', { class: 'xfer-actions' },
      button('Download all (.zip)', async (e) => { const b = e.currentTarget; b.disabled = true; try { download(await zipFiles(received), 'received-files.zip'); } finally { b.disabled = false; } }, { iconName: 'FileArchive' }),
      button('Clear', () => { received.length = 0; renderReceived(); }, { variant: 'ghost', iconName: 'Trash2' })) : null;
    const together = received.length > 1 && hooks.resultsExtra ? hooks.resultsExtra(received) : null; // only when all types match
    recvWrap.replaceChildren(...[h('h3', {}, icon('Inbox', 18), ` Received (${received.length})`), h('div', { class: 'xfer-items' }, rows), all, together].filter(Boolean));
  }

  // ---------- Connections ----------
  function renderDevices() {
    const open = [...conns.values()].filter((c) => c.open);
    sendCard.hidden = !open.length;
    devicesEl.replaceChildren(...open.map((c) => h('div', { class: 'xfer-device' }, icon('Smartphone', 16), h('span', {}, `Connected: ${c.device || 'device'}`),
      h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => c.conn.close() }, 'Disconnect'))));
    if (role === 'host') setStatus(open.length ? 'ok' : 'wait', open.length ? `${open.length} device${open.length > 1 ? 's' : ''} connected. Send or receive files.` : queuedText() || 'Waiting for a device to scan the code...');
  }

  function attach(conn) {
    const c = { conn, open: false, device: '', incoming: null };
    conns.set(conn.peer, c);
    conn.on('open', () => {
      c.open = true;
      try { conn.dataChannel.binaryType = 'arraybuffer'; } catch { /* ignore */ }
      conn.dataChannel.send(JSON.stringify({ t: 'hello', device: deviceName() }));
      if (role === 'guest') setStatus('ok', toDrop ? 'Connected. Choose files or photos. They open on your computer, ready to use in any tool.' : 'Connected. Choose files to send. Files sent from the computer appear below.');
      renderDevices();
      if (queued.length) sendFiles(queued.splice(0));
    });
    conn.on('data', (data) => onData(c, data));
    const gone = () => {
      if (!conns.has(conn.peer)) return;
      conns.delete(conn.peer);
      renderDevices();
      if (role === 'guest' && !destroyed) setStatus('err', 'Disconnected. Scan the QR code again to reconnect.');
    };
    conn.on('close', gone);
    conn.on('error', (e) => { console.warn('transfer connection error', e); gone(); });
  }

  async function onData(c, data) {
    if (typeof data === 'string') {
      let m; try { m = JSON.parse(data); } catch { return; }
      if (m.t === 'hello') { c.device = String(m.device || '').slice(0, 40); renderDevices(); }
      else if (m.t === 'start') c.incoming = { id: m.id, name: String(m.name || 'file').replace(/[\\/]/g, '_').slice(0, 200), type: m.type || '', size: +m.size || 0, parts: [], got: 0, row: progressRow(`Receiving ${m.name}`, +m.size || 0) };
      else if (m.t === 'end' && c.incoming && c.incoming.id === m.id) {
        const f = c.incoming; c.incoming = null;
        const blob = new File(f.parts, f.name, { type: f.type });
        f.row.done(`Received ${f.name}`);
        received.push({ name: f.name, blob, from: c.device || 'device' });
        renderReceived();
        try { c.conn.dataChannel.send(JSON.stringify({ t: 'got', id: m.id })); } catch { /* closed */ }
      } else if (m.t === 'got') pendingAcks.get(m.id)?.();
      return;
    }
    const f = c.incoming;
    if (!f) return;
    const buf = data instanceof Blob ? await data.arrayBuffer() : data;
    f.parts.push(buf); f.got += buf.byteLength; f.row.set(f.got);
  }

  // ---------- Sending ----------
  const pendingAcks = new Map();
  const queued = []; // files chosen before any device connected
  const queuedText = () => (queued.length ? `${queued.length} file${queued.length > 1 ? 's' : ''} ready (${queued.map((f) => f.name).join(', ').slice(0, 80)}). ${role === 'host' ? 'Scan the QR code with your phone' : 'Waiting for the connection'}; they'll be sent as soon as a device connects.` : '');
  let sendQueue = Promise.resolve();

  function progressRow(label, total) {
    const bar = h('div', { class: 'progress-bar' });
    const txt = h('span', { class: 'xfer-ptext' }, label);
    const pct = h('span', { class: 'xfer-pct' }, '0%');
    const row = h('div', { class: 'xfer-prog' }, h('div', { class: 'xfer-prow' }, txt, pct), h('div', { class: 'progress' }, bar));
    sendList.prepend(row);
    if (sendCard.hidden && role === 'guest') sendCard.hidden = false;
    return {
      set(n) { const p = total ? Math.min(100, (n / total) * 100) : 100; bar.style.width = `${p}%`; pct.textContent = `${p.toFixed(0)}%`; },
      done(text) { bar.style.width = '100%'; pct.textContent = ''; txt.replaceChildren(icon('CircleCheck', 14, 'ok'), ` ${text}`); row.classList.add('done'); },
      fail(text) { pct.textContent = ''; txt.replaceChildren(icon('CircleAlert', 14), ` ${text}`); row.classList.add('failed'); },
    };
  }

  const waitDrain = (dc) => new Promise((res) => {
    if (dc.bufferedAmount <= HIGH_WATER) return res();
    dc.bufferedAmountLowThreshold = HIGH_WATER / 2;
    const on = () => { dc.removeEventListener('bufferedamountlow', on); clearInterval(poll); res(); };
    const poll = setInterval(() => { if (dc.bufferedAmount <= HIGH_WATER / 2 || dc.readyState !== 'open') on(); }, 200);
    dc.addEventListener('bufferedamountlow', on);
  });

  async function sendOne(c, file) {
    const id = randomId(10);
    const row = progressRow(`Sending ${file.name} to ${c.device || 'device'}`, file.size);
    const dc = c.conn.dataChannel;
    try {
      const max = Math.max(16 * 1024, Math.min(CHUNK, c.conn.peerConnection?.sctp?.maxMessageSize || CHUNK));
      const acked = new Promise((res) => pendingAcks.set(id, res));
      dc.send(JSON.stringify({ t: 'start', id, name: file.name, type: file.type, size: file.size }));
      for (let o = 0; o < file.size; o += max) {
        if (dc.readyState !== 'open') throw new Error('Connection closed');
        const buf = await file.slice(o, o + max).arrayBuffer();
        await waitDrain(dc);
        dc.send(buf);
        row.set(o + buf.byteLength);
      }
      dc.send(JSON.stringify({ t: 'end', id }));
      row.set(file.size);
      await Promise.race([acked, new Promise((_, rej) => { const iv = setInterval(() => { if (dc.readyState !== 'open') { clearInterval(iv); rej(new Error('Connection closed')); } }, 500); acked.then(() => clearInterval(iv)); })]);
      row.done(`Sent ${file.name} (${formatBytes(file.size)})`);
    } catch (e) {
      row.fail(`${file.name}: ${errorMessage(e)}`);
    } finally { pendingAcks.delete(id); }
  }

  function sendFiles(files) {
    const targets = [...conns.values()].filter((c) => c.open);
    if (!targets.length) {
      queued.push(...files);
      setStatus('wait', queuedText());
      return;
    }
    for (const file of files) for (const c of targets) sendQueue = sendQueue.then(() => sendOne(c, file));
  }

  // ---------- Peer setup ----------
  const peerErr = (e) => {
    const type = e && e.type;
    if (type === 'peer-unavailable') return 'That code has expired or the other device closed the page. Scan a fresh QR code.';
    if (type === 'network' || type === 'server-error' || type === 'socket-error' || type === 'socket-closed') return 'Could not reach the connection server. Check your internet connection and try again.';
    if (type === 'browser-incompatible') return 'This browser does not support direct device connections (WebRTC).';
    return errorMessage(e);
  };

  function startHost(tries = 0) {
    setStatus('wait', queuedText() || 'Creating a secure connection code...');
    peer = new Peer(`ofa-${randomId()}`, { debug: 0 });
    peer.on('open', (id) => { qrBox.show(id); renderDevices(); });
    peer.on('connection', attach);
    peer.on('disconnected', () => { if (!destroyed && !peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch { /* ignore */ } }, 1000); });
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id' && tries < 3) { peer.destroy(); startHost(tries + 1); return; }
      if (e.type === 'peer-unavailable') return;
      setStatus('err', peerErr(e));
    });
  }

  function startGuest() {
    setStatus('wait', 'Connecting to the other device...');
    peer = new Peer({ debug: 0 });
    peer.on('open', () => attach(peer.connect(joinId, { reliable: true, serialization: 'raw' })));
    peer.on('error', (e) => setStatus('err', peerErr(e)));
    setTimeout(() => { if (!destroyed && ![...conns.values()].some((c) => c.open) && !statusEl.classList.contains('err')) setStatus('err', 'Still connecting... Make sure the page with the QR code is still open on the other device.'); }, 20000);
  }

  if (typeof RTCPeerConnection === 'undefined') setStatus('err', 'This browser does not support direct device connections (WebRTC).');
  else if (role === 'host') startHost(); else startGuest();

  return () => { destroyed = true; try { peer && peer.destroy(); } catch { /* ignore */ } };
}
