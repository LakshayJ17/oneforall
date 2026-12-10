// Helpers for "What Is My Browser": formatting, feature checks and the plain-text report. No network access.

/** "+05:30" style offset from Date#getTimezoneOffset() minutes (which are inverted). */
export function utcOffset(tzOffsetMinutes) {
  const o = -tzOffsetMinutes;
  const a = Math.abs(o);
  return `UTC${o >= 0 ? '+' : '-'}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

/** Device type from a parsed UA device type, touch points and screen size. */
export function deviceType({ uaType, maxTouchPoints = 0, isMacUA = false, screenMin = 0 }) {
  if (uaType === 'mobile') return 'Phone';
  if (uaType === 'tablet') return 'Tablet';
  if (uaType === 'smarttv') return 'Smart TV';
  if (uaType === 'console') return 'Game console';
  if (uaType === 'wearable') return 'Wearable';
  if (isMacUA && maxTouchPoints > 1) return 'Tablet (iPad in desktop mode)';
  if (maxTouchPoints > 0 && screenMin && screenMin < 500) return 'Phone';
  return maxTouchPoints > 0 ? 'Desktop or laptop with touch screen' : 'Desktop or laptop';
}

/** Prefer User-Agent Client Hints brands (Chromium) over the frozen UA string. */
export function brandFromHints(brands = []) {
  const real = brands.filter((b) => !/not.?a.?brand|chromium/i.test(b.brand));
  const pick = real[0] || brands.find((b) => /chromium/i.test(b.brand));
  return pick ? { name: pick.brand.replace(/^Google /, ''), version: pick.version } : null;
}

/**
 * Feature checks that never prompt for permission. Each entry: [name, check(env) -> true | false | string].
 * env: { nav, win, doc }
 */
export const FEATURES = [
  ['WebGPU', ({ nav }) => 'gpu' in nav],
  ['WebAssembly', ({ win }) => typeof win.WebAssembly === 'object'],
  ['WebGL 2', ({ doc }) => { try { return !!doc.createElement('canvas').getContext('webgl2'); } catch { return false; } }],
  ['Service Worker', ({ nav, win }) => 'serviceWorker' in nav && win.isSecureContext !== false],
  ['WebRTC', ({ win }) => typeof win.RTCPeerConnection === 'function'],
  ['Web Share', ({ nav }) => typeof nav.share === 'function'],
  ['Clipboard API', ({ nav }) => !!(nav.clipboard && nav.clipboard.writeText)],
  ['File System Access', ({ win }) => typeof win.showOpenFilePicker === 'function'],
  ['WebCodecs', ({ win }) => typeof win.VideoEncoder === 'function' && typeof win.VideoDecoder === 'function'],
  ['Web Bluetooth', ({ nav }) => 'bluetooth' in nav],
  ['WebUSB', ({ nav }) => 'usb' in nav],
  ['Web MIDI', ({ nav }) => typeof nav.requestMIDIAccess === 'function'],
  ['Notifications', ({ win }) => (typeof win.Notification === 'function' ? `Available (permission: ${win.Notification.permission})` : false)],
  ['Geolocation', ({ nav }) => 'geolocation' in nav],
  ['Web Workers', ({ win }) => typeof win.Worker === 'function'],
  ['IndexedDB', ({ win }) => !!win.indexedDB],
  ['WebSockets', ({ win }) => typeof win.WebSocket === 'function'],
  ['Payment Request', ({ win }) => typeof win.PaymentRequest === 'function'],
  ['Web Authentication (passkeys)', ({ win }) => typeof win.PublicKeyCredential === 'function'],
  ['Speech synthesis', ({ win }) => 'speechSynthesis' in win],
  ['Screen Wake Lock', ({ nav }) => 'wakeLock' in nav],
  ['Vibration', ({ nav }) => typeof nav.vibrate === 'function'],
];

/** Run every feature check safely. Returns [{ name, ok, text }]. */
export function checkFeatures(env) {
  return FEATURES.map(([name, fn]) => {
    let r;
    try { r = fn(env); } catch { r = false; }
    return { name, ok: !!r, text: typeof r === 'string' ? r : r ? 'Supported' : 'Not supported' };
  });
}

/** Plain-text report for support tickets. sections: [[title, [[label, value], ...]], ...] */
export function buildReport(sections, { date = new Date() } = {}) {
  const lines = [`Browser report (${date.toISOString().replace(/\.\d+Z$/, 'Z')})`, 'IP address: not included (this tool does not contact any server)', ''];
  for (const [title, rows] of sections) {
    lines.push(`== ${title} ==`);
    const w = Math.min(28, Math.max(...rows.map(([k]) => k.length)));
    for (const [k, v] of rows) lines.push(`${k.padEnd(w)}  ${v}`);
    lines.push('');
  }
  return lines.join('\n').trimEnd() + '\n';
}
