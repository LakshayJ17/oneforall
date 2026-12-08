import { h, button, field } from '../../ui.js';
import { card, muted, textarea, copyButton, debounce, kids } from './_dev2-common.js';

const SAMPLES = [
  ['iPhone Safari', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'],
  ['Android Chrome', 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.104 Mobile Safari/537.36'],
  ['Windows Edge', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.70'],
  ['Mac Firefox', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:133.0) Gecko/20100101 Firefox/133.0'],
  ['iPad', 'Mozilla/5.0 (iPad; CPU OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1'],
  ['Googlebot', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'],
  ['curl', 'curl/8.7.1'],
  ['Smart TV', 'Mozilla/5.0 (SMART-TV; Linux; Tizen 7.0) AppleWebKit/537.36 (KHTML, like Gecko) 76.0.3809.146/7.0 TV Safari/537.36'],
];
const BOTS = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|quora link|whatsapp|telegrambot|discordbot|preview|headless|curl\/|wget\/|python-requests|httpie|okhttp|go-http-client|java\/|axios\/|node-fetch|postman|insomnia|lighthouse|pagespeed|gptbot|claudebot|anthropic-ai|perplexitybot|ccbot|bytespider|applebot/i;

export async function mount(root) {
  const uam = await import('ua-parser-js');
  const UAParser = uam.UAParser || (uam.default && uam.default.UAParser) || uam.default;
  const ta = textarea({ class: 'textarea dv-ta-sm', 'aria-label': 'User agent string', placeholder: 'Paste a user-agent string' });
  ta.value = navigator.userAgent;
  const parsedEl = h('dl', { class: 'd2-kv' });
  const kv = (pairs) => pairs.filter((p) => p && p[1] !== undefined && p[1] !== '').flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))]);

  function parse() {
    const ua = ta.value.trim();
    if (!ua) { parsedEl.replaceChildren(); return; }
    const r = new UAParser(ua).getResult();
    const bot = BOTS.exec(ua);
    const type = bot ? 'Bot / script' : r.device.type ? r.device.type[0].toUpperCase() + r.device.type.slice(1) : 'Desktop';
    parsedEl.replaceChildren(...kv([
      ['Browser', [r.browser.name, r.browser.version].filter(Boolean).join(' ') || 'Unknown'],
      ['Engine', [r.engine.name, r.engine.version].filter(Boolean).join(' ') || '-'],
      ['Operating system', [r.os.name, r.os.version].filter(Boolean).join(' ') || 'Unknown'],
      ['Device type', type],
      ['Device', [r.device.vendor, r.device.model].filter(Boolean).join(' ') || '-'],
      ['CPU architecture', r.cpu.architecture || '-'],
      ['Bot / crawler', bot ? `Yes (${bot[0].replace(/\/$/, '')})` : 'No'],
    ]));
    if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Firefox/.test(ua)) parsedEl.append(h('dt', {}, 'Note'), h('dd', { style: { fontFamily: 'var(--font)' } }, 'iPads in desktop mode send a Mac user agent; the device can\'t be told apart from the string alone.'));
  }
  ta.addEventListener('input', debounce(parse, 120));

  // ---- this device ----
  const devEl = h('dl', { class: 'd2-kv' });
  const featEl = h('div', { class: 'dv-table-wrap' });
  async function device() {
    const n = navigator; const s = screen;
    let gpu = '-';
    try { const c = document.createElement('canvas'); const gl = c.getContext('webgl2') || c.getContext('webgl'); if (gl) { const ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } } catch { /* blocked */ }
    let hints = null;
    try { if (n.userAgentData && n.userAgentData.getHighEntropyValues) hints = await n.userAgentData.getHighEntropyValues(['platformVersion', 'architecture', 'model', 'fullVersionList', 'bitness']); } catch { /* not allowed */ }
    let storage = null; try { storage = n.storage && n.storage.estimate ? await n.storage.estimate() : null; } catch { /* ignore */ }
    const conn = n.connection || {};
    const mm = (q) => matchMedia(q).matches;
    devEl.replaceChildren(...kv([
      ['Screen', `${s.width} × ${s.height} CSS px (${Math.round(s.width * devicePixelRatio)} × ${Math.round(s.height * devicePixelRatio)} physical)`],
      ['Device pixel ratio', devicePixelRatio],
      ['Window / viewport', `${innerWidth} × ${innerHeight}`],
      ['Colour depth', `${s.colorDepth}-bit${mm('(color-gamut: p3)') ? ' · wide gamut (P3)' : ''}${mm('(dynamic-range: high)') ? ' · HDR' : ''}`],
      ['Orientation', s.orientation ? s.orientation.type : '-'],
      ['Languages', (n.languages || [n.language]).join(', ')],
      ['Time zone', `${Intl.DateTimeFormat().resolvedOptions().timeZone} (UTC${(() => { const o = -new Date().getTimezoneOffset(); return `${o >= 0 ? '+' : '−'}${String(Math.floor(Math.abs(o) / 60)).padStart(2, '0')}:${String(Math.abs(o) % 60).padStart(2, '0')}`; })()})`],
      ['CPU cores', n.hardwareConcurrency || '-'],
      ['Memory (approx.)', n.deviceMemory ? `${n.deviceMemory} GB or more` : 'Not reported by this browser'],
      ['Touch', n.maxTouchPoints > 0 ? `Yes (${n.maxTouchPoints} points)` : 'No'],
      ['Pointer', mm('(pointer: fine)') ? 'Fine (mouse/trackpad)' : mm('(pointer: coarse)') ? 'Coarse (touch)' : '-'],
      ['GPU', gpu],
      ['Colour scheme', mm('(prefers-color-scheme: dark)') ? 'Dark' : 'Light'],
      ['Reduced motion', mm('(prefers-reduced-motion: reduce)') ? 'Yes' : 'No'],
      ['Network', conn.effectiveType ? `${conn.effectiveType}${conn.downlink ? `, ~${conn.downlink} Mbps` : ''}${conn.saveData ? ', data saver on' : ''}` : 'Not reported'],
      ['Storage quota', storage && storage.quota ? `${(storage.usage / 1e6).toFixed(1)} MB used of ${(storage.quota / 1e9).toFixed(1)} GB` : '-'],
      ['Cookies enabled', n.cookieEnabled ? 'Yes' : 'No'],
      ['Do Not Track', n.doNotTrack === '1' ? 'On' : 'Off'],
      hints ? ['Client hints', `${hints.platform || ''} ${hints.platformVersion || ''} · ${hints.architecture || ''} ${hints.bitness ? `${hints.bitness}-bit` : ''}${hints.model ? ` · ${hints.model}` : ''}`] : null,
      hints && hints.fullVersionList ? ['Brands', hints.fullVersionList.map((b) => `${b.brand} ${b.version}`).join(', ')] : null,
    ]));
    const F = [
      ['WebAssembly', typeof WebAssembly === 'object'], ['WebAssembly threads (SharedArrayBuffer)', typeof SharedArrayBuffer === 'function' && self.crossOriginIsolated],
      ['WebGL 2', !!document.createElement('canvas').getContext('webgl2')], ['WebGPU', !!n.gpu], ['Web Workers', typeof Worker === 'function'],
      ['Service Workers (offline)', 'serviceWorker' in n], ['WebRTC', typeof RTCPeerConnection === 'function'], ['WebCodecs', typeof VideoEncoder === 'function'],
      ['File System Access', typeof showOpenFilePicker === 'function'], ['Compression Streams', typeof CompressionStream === 'function'],
      ['Clipboard API', !!(n.clipboard && n.clipboard.writeText)], ['Web Share', typeof n.share === 'function'], ['Web Bluetooth', !!n.bluetooth], ['WebUSB', !!n.usb],
      ['Web Serial', !!n.serial], ['Geolocation', 'geolocation' in n], ['Notifications', typeof Notification === 'function'], ['Speech synthesis', 'speechSynthesis' in self],
      ['Speech recognition', !!(self.SpeechRecognition || self.webkitSpeechRecognition)], ['Media recording', typeof MediaRecorder === 'function'],
      ['AVIF images', await imgSupport('data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIAAYAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8D///8WfhwB8+ErK42A=')],
      ['WebP images', await imgSupport('data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA')],
      ['HEVC (H.265) video', !!document.createElement('video').canPlayType('video/mp4; codecs="hvc1"')], ['AV1 video', !!document.createElement('video').canPlayType('video/mp4; codecs="av01.0.05M.08"')],
    ];
    featEl.replaceChildren(h('table', { class: 'dv-table' }, h('tbody', {}, F.map(([name, ok]) => h('tr', {}, h('td', {}, name), h('td', {}, h('span', { class: `dv-badge ${ok ? 'ok' : 'bad'}` }, ok ? 'Supported' : 'No')))))));
  }
  const imgSupport = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i.width > 0); i.onerror = () => res(false); i.src = src; setTimeout(() => res(false), 1500); });

  root.append(h('div', { class: 'd2-stack' },
    card(field('User agent', ta), h('div', { class: 'd2-row' }, button('Use my browser', () => { ta.value = navigator.userAgent; parse(); }, { variant: 'secondary', iconName: 'Monitor' }), copyButton(() => ta.value, { variant: 'ghost', class: 'btn btn-ghost btn-sm' })),
      h('div', { class: 'd2-chips' }, SAMPLES.map(([l, ua]) => h('button', { type: 'button', class: 'd2-chip', onclick: () => { ta.value = ua; parse(); } }, l))), parsedEl),
    h('div', { class: 'dv-split' }, card(h('h3', {}, 'This device'), muted('Read from your browser right now. Nothing is sent anywhere.'), devEl), card(h('h3', {}, 'Browser features'), featEl))));
  parse(); device();
  void kids;
}
