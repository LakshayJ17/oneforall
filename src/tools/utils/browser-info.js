import { h, icon } from '../../ui.js';
import { copyButton } from './_utils-common.js';
import { utcOffset, deviceType, brandFromHints, checkFeatures, buildReport } from './_ref-browser.js';
import '../dev/_dev.css';
import './_ref-utils.css';

const mm = (q) => typeof matchMedia === 'function' && matchMedia(q).matches;
const yes = (b) => (b ? 'Yes' : 'No');

function webglInfo() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return { renderer: 'WebGL not available', vendor: '' };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const vendor = ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { renderer: String(renderer || 'Hidden by the browser'), vendor: String(vendor || '') };
  } catch { return { renderer: 'Blocked by the browser', vendor: '' }; }
}

async function collect(UAParser) {
  const n = navigator, s = screen;
  const ua = n.userAgent;
  const r = new UAParser(ua).getResult();
  let hints = null;
  try { if (n.userAgentData?.getHighEntropyValues) hints = await n.userAgentData.getHighEntropyValues(['platformVersion', 'architecture', 'bitness', 'model', 'fullVersionList']); } catch { /* not allowed */ }
  const hb = hints ? brandFromHints(hints.fullVersionList || n.userAgentData.brands) : null;
  const browser = hb && /chrom|edge|opera|brave|samsung|yandex|vivaldi/i.test(hb.name) ? `${hb.name} ${hb.version}` : [r.browser.name, r.browser.version].filter(Boolean).join(' ') || 'Unknown';
  let os = [r.os.name, r.os.version].filter(Boolean).join(' ') || 'Unknown';
  if (hints?.platform === 'Windows' && hints.platformVersion) os = Number(hints.platformVersion.split('.')[0]) >= 13 ? 'Windows 11' : 'Windows 10';
  else if (hints?.platform === 'macOS' && hints.platformVersion) os = `macOS ${hints.platformVersion}`;
  else if (hints?.platform === 'Android' && hints.platformVersion) os = `Android ${hints.platformVersion}`;
  if (hints?.architecture) os += ` (${hints.architecture}${hints.bitness ? `, ${hints.bitness}-bit` : ''})`;
  const engine = [r.engine.name, r.engine.version].filter(Boolean).join(' ') || 'Unknown';
  const device = deviceType({ uaType: r.device.type, maxTouchPoints: n.maxTouchPoints || 0, isMacUA: /Macintosh/.test(ua), screenMin: Math.min(s.width, s.height) });
  const model = hints?.model || [r.device.vendor, r.device.model].filter(Boolean).join(' ');
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown';
  const gl = webglInfo();
  let geo = 'geolocation' in n ? 'Available' : 'Not supported';
  try { if (n.permissions?.query && 'geolocation' in n) geo += ` (permission: ${(await n.permissions.query({ name: 'geolocation' })).state})`; } catch { /* query not supported */ }
  const features = checkFeatures({ nav: n, win: window, doc: document }).map((f) => (f.name === 'Geolocation' && f.ok ? { ...f, text: geo } : f));
  return {
    hero: { browser, engine, os, device },
    browser: [['Browser', browser], ['Engine', engine], hb ? ['Brands (client hints)', (hints.fullVersionList || []).map((b) => `${b.brand} ${b.version}`).join(', ')] : null,
      ['Languages', (n.languages && n.languages.length ? n.languages : [n.language]).join(', ')], ['Cookies enabled', yes(n.cookieEnabled)],
      ['Do Not Track', n.doNotTrack === '1' || window.doNotTrack === '1' ? 'On' : n.doNotTrack === '0' ? 'Off' : 'Not set'],
      ['Global Privacy Control', n.globalPrivacyControl ? 'On' : 'Off or not supported'], ['Online', n.onLine ? 'Yes' : 'No (offline)']].filter(Boolean),
    system: [['Operating system', os], ['Device type', device], model ? ['Device model', model] : null,
      ['CPU threads', n.hardwareConcurrency ? String(n.hardwareConcurrency) : 'Not reported'],
      ['Device memory', n.deviceMemory ? `${n.deviceMemory} GB or more (rounded by the browser)` : 'Not reported by this browser'],
      ['Touch support', n.maxTouchPoints > 0 ? `Yes, up to ${n.maxTouchPoints} touch points` : 'No'],
      ['Pointer', mm('(pointer: fine)') ? 'Fine (mouse or trackpad)' : mm('(pointer: coarse)') ? 'Coarse (touch)' : 'None'],
      ['GPU (WebGL renderer)', gl.renderer], gl.vendor ? ['GPU vendor', gl.vendor] : null,
      ['Time zone', tz], ['UTC offset', utcOffset(new Date().getTimezoneOffset())], ['Local time', new Date().toLocaleString()]].filter(Boolean),
    features,
  };
}

function display() {
  const s = screen;
  const dpr = window.devicePixelRatio || 1;
  return [['Screen size', `${s.width} x ${s.height} CSS px (${Math.round(s.width * dpr)} x ${Math.round(s.height * dpr)} device px)`],
    ['Available screen', `${s.availWidth} x ${s.availHeight}`], ['Viewport', `${window.innerWidth} x ${window.innerHeight}`],
    ['Device pixel ratio', String(Math.round(dpr * 100) / 100)], ['Colour depth', `${s.colorDepth}-bit${mm('(color-gamut: p3)') ? ', wide gamut (P3)' : ''}${mm('(dynamic-range: high)') ? ', HDR' : ''}`],
    ['Colour scheme', mm('(prefers-color-scheme: dark)') ? 'Dark' : 'Light'], ['Reduced motion', mm('(prefers-reduced-motion: reduce)') ? 'Yes (reduce)' : 'No preference'],
    ['Orientation', s.orientation?.type || (window.innerWidth > window.innerHeight ? 'landscape' : 'portrait')]];
}

export async function mount(root) {
  const uam = await import('ua-parser-js');
  const UAParser = uam.UAParser || uam.default?.UAParser || uam.default;
  let data = await collect(UAParser);
  const kv = (rows, attrs = {}) => h('dl', { class: 'rb-kv', ...attrs }, rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
  const sec = (title, iconName, ...body) => h('section', { class: 'dv-card' }, h('h3', { class: 'rf-row', style: { display: 'flex', gap: '8px', alignItems: 'center' } }, icon(iconName, 18), title), ...body);

  const heroEl = h('div', { class: 'rb-hero' });
  const browserEl = h('div');
  const systemEl = h('div');
  const displayEl = h('div');
  const featEl = h('div', { class: 'rb-feats' });
  const uaEl = h('div', { class: 'rb-ua', 'aria-label': 'User agent string' }, navigator.userAgent);

  function render() {
    heroEl.replaceChildren(h('div', { style: { color: 'var(--brand)' } }, icon('Globe', 40)),
      h('div', { style: { minWidth: 0 } }, h('div', { class: 'rb-name', 'data-browser': data.hero.browser }, data.hero.browser), h('div', { class: 'rb-sub' }, `${data.hero.engine} engine on ${data.hero.os}, ${data.hero.device.toLowerCase()}`)));
    browserEl.replaceChildren(kv(data.browser, { 'data-sec': 'browser' }));
    systemEl.replaceChildren(kv(data.system, { 'data-sec': 'system' }));
    featEl.replaceChildren(...data.features.map((f) => h('div', { class: 'rb-feat', 'data-feat': f.name }, h('span', {}, f.name), h('span', { class: `dv-badge ${f.ok ? 'ok' : 'bad'}` }, f.text))));
    renderDisplay();
  }
  function renderDisplay() { displayEl.replaceChildren(kv(display(), { 'data-sec': 'display' })); }
  const report = () => buildReport([['Browser', data.browser], ['System', data.system], ['Display', display()], ['Features', data.features.map((f) => [f.name, f.text])], ['User agent', [['String', navigator.userAgent]]]]);

  let raf = 0;
  const onResize = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(renderDisplay); };
  const onNet = async () => { data = await collect(UAParser); render(); };
  const mqs = ['(prefers-color-scheme: dark)', '(prefers-reduced-motion: reduce)', '(orientation: portrait)'].map((q) => matchMedia(q));
  window.addEventListener('resize', onResize);
  window.addEventListener('online', onNet);
  window.addEventListener('offline', onNet);
  mqs.forEach((m) => m.addEventListener('change', renderDisplay));

  root.append(h('div', { class: 'rb-stack' },
    h('section', { class: 'dv-card' }, h('div', { class: 'rf-row', style: { display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' } }, h('div', { style: { flex: '1', minWidth: '0' } }, heroEl),
      copyButton(report, { label: 'Copy all as text' })),
    h('div', { class: 'dv-muted', style: { display: 'flex', gap: '8px', alignItems: 'flex-start' } }, icon('ShieldCheck', 16), h('span', {}, 'Your IP address is not shown: this page reads everything from your browser and does not contact any server, so it never sees your IP. Nothing here is sent anywhere.'))),
    h('div', { class: 'rb-grid' }, sec('Browser', 'AppWindow', browserEl), sec('System', 'Cpu', systemEl), sec('Display', 'Monitor', displayEl, h('div', { class: 'dv-muted' }, 'Viewport updates as you resize the window.'))),
    sec('Supported features', 'ListChecks', h('div', { class: 'dv-muted' }, 'Checked without asking for any permission.'), featEl),
    sec('User agent string', 'FileText', uaEl, h('div', { class: 'ut-toolbar' }, copyButton(() => navigator.userAgent, { label: 'Copy user agent', variant: 'ghost' })))));
  render();
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('online', onNet);
    window.removeEventListener('offline', onNet);
    mqs.forEach((m) => m.removeEventListener('change', renderDisplay));
  };
}
