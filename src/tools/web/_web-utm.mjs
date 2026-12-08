// UTM link builder / parser. Pure logic, Node-testable.

export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id'];
export const TRACKING_PARAMS = [...UTM_KEYS, 'utm_source_platform', 'utm_creative_format', 'utm_marketing_tactic', 'fbclid', 'gclid', 'gclsrc', 'dclid', 'gbraid', 'wbraid', 'msclkid',
  'twclid', 'ttclid', 'li_fat_id', 'igshid', 'igsh', 'mc_cid', 'mc_eid', 'yclid', '_ga', '_gl', '_hsenc', '_hsmi', 'hsCtaTracking', 'mkt_tok', 'oly_anon_id', 'oly_enc_id', 'vero_id', 'vero_conv',
  's_cid', 'srsltid', 'si', 'ref_src', 'ref_url', 'spm', 'scid', 'rb_clickid', 'wickedid', 'epik', 'pk_campaign', 'pk_kwd', 'pk_source', 'pk_medium', 'mtm_campaign', 'mtm_source', 'mtm_medium', 'mtm_keyword', 'mtm_content'];

export const CHANNEL_PRESETS = {
  'Google Ads': { utm_source: 'google', utm_medium: 'cpc' },
  'Facebook post': { utm_source: 'facebook', utm_medium: 'social' },
  'Facebook / Instagram ad': { utm_source: 'facebook', utm_medium: 'paid_social' },
  Instagram: { utm_source: 'instagram', utm_medium: 'social' },
  'X (Twitter)': { utm_source: 'x', utm_medium: 'social' },
  LinkedIn: { utm_source: 'linkedin', utm_medium: 'social' },
  YouTube: { utm_source: 'youtube', utm_medium: 'video' },
  WhatsApp: { utm_source: 'whatsapp', utm_medium: 'social' },
  'Email newsletter': { utm_source: 'newsletter', utm_medium: 'email' },
  'QR code / print': { utm_source: 'qr', utm_medium: 'offline' },
  Affiliate: { utm_source: 'partner', utm_medium: 'affiliate' },
  SMS: { utm_source: 'sms', utm_medium: 'sms' },
};

/** Clean one value: trim, optional lowercase, spaces → chosen separator. */
export function cleanValue(v, { lowercase = true, spaces = 'underscore' } = {}) {
  let s = String(v ?? '').trim().replace(/\s+/g, ' ');
  if (lowercase) s = s.toLowerCase();
  if (spaces === 'underscore') s = s.replace(/ /g, '_');
  else if (spaces === 'dash') s = s.replace(/ /g, '-');
  else if (spaces === 'plus') s = s.replace(/ /g, '+'); // literal +, will be encoded as %2B unless kept below
  return s;
}

function parseBase(raw) {
  let s = String(raw).trim();
  if (!s) throw new Error('Enter the page URL.');
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`;
  let u;
  try { u = new URL(s); } catch { throw new Error('That is not a valid URL.'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('The URL must start with http:// or https://');
  return u;
}

/**
 * Add UTM parameters. Existing non-UTM query parameters and the #fragment are preserved;
 * existing values of the same UTM key are replaced. Parameters go before the fragment.
 */
export function buildUtm(url, params, opts = {}) {
  const u = parseBase(url);
  // Work on the raw query so unrelated parameters keep their exact encoding.
  const raw = u.search.replace(/^\?/, '');
  const keep = raw ? raw.split('&').filter((kv) => kv !== '' && !Object.prototype.hasOwnProperty.call(params, decodeKey(kv.split('=')[0])) ) : [];
  const add = [];
  const keys = [...UTM_KEYS.filter((k) => k in params), ...Object.keys(params).filter((k) => !UTM_KEYS.includes(k))];
  for (const k of keys) {
    const v = cleanValue(params[k], opts);
    if (v === '') continue;
    let e = encodeURIComponent(v);
    if (opts.spaces === 'plus') e = e.replace(/%2B/g, '+');
    else e = e.replace(/%20/g, '%20');
    add.push(`${encodeURIComponent(k)}=${e}`);
  }
  const q = [...keep, ...add].join('&');
  return `${u.origin}${u.pathname}${q ? `?${q}` : ''}${u.hash}`;
}
function decodeKey(k) { try { return decodeURIComponent(k.replace(/\+/g, ' ')); } catch { return k; } }

/** Split a URL into { base, utm:{}, tracking:{}, other:[[k,v]], hash }. */
export function parseUtm(url) {
  const u = parseBase(url);
  const utm = {}; const tracking = {}; const other = [];
  for (const [k, v] of u.searchParams) {
    if (/^utm_/i.test(k)) utm[k.toLowerCase()] = v;
    else if (TRACKING_PARAMS.includes(k)) tracking[k] = v;
    else other.push([k, v]);
  }
  return { base: `${u.origin}${u.pathname}`, utm, tracking, other, hash: u.hash };
}

/** Remove every known tracking parameter, keeping everything else byte-for-byte. */
export function stripTracking(url) {
  const u = parseBase(url);
  const raw = u.search.replace(/^\?/, '');
  const drop = new Set(TRACKING_PARAMS.map((k) => k.toLowerCase()));
  const keep = raw.split('&').filter((kv) => { if (!kv) return false; const k = decodeKey(kv.split('=')[0]).toLowerCase(); return !drop.has(k) && !k.startsWith('utm_'); });
  return `${u.origin}${u.pathname}${keep.length ? `?${keep.join('&')}` : ''}${u.hash}`;
}

/** Warnings about values that commonly break reports. */
export function lint(params) {
  const w = [];
  if (!params.utm_source) w.push('utm_source is required (where the traffic comes from, e.g. google, newsletter).');
  if (!params.utm_medium) w.push('utm_medium is recommended (the channel type, e.g. cpc, email, social).');
  if (!params.utm_campaign) w.push('utm_campaign is recommended (the name of this promotion).');
  for (const [k, v] of Object.entries(params)) {
    if (!v) continue;
    if (/[A-Z]/.test(v)) w.push(`${k} has capital letters: analytics tools treat "Email" and "email" as different values.`);
    if (/[&=?#]/.test(v)) w.push(`${k} contains ${v.match(/[&=?#]/)[0]} — it will be encoded, but is best avoided.`);
  }
  return w;
}
