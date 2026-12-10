// Mock data generation: seeded PRNG, small generic word lists, field generators and output formats.
// DOM-free so it can be unit tested in Node.
import { buildSQL } from './_sql-insert.mjs';

/** mulberry32: tiny 32-bit seeded PRNG. Returns a function giving floats in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seed text to uint32: plain integers are used as-is, anything else is hashed (FNV-1a). */
export function seedFrom(text) {
  const s = String(text ?? '').trim();
  if (/^\d{1,10}$/.test(s) && Number(s) <= 0xffffffff) return Number(s);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

// ---- word lists (generic, hand-written) ----
const w = (s) => s.split(' ');
const LOCALES = [
  { code: 'US', country: 'United States', weight: 3,
    first: w('James Mary John Linda Robert Patricia Michael Jennifer David Elizabeth William Susan Richard Jessica Joseph Sarah Thomas Karen Daniel Emily Matthew Ashley Anthony Megan Mark Rachel Steven Laura Kevin Hannah'),
    last: w('Smith Johnson Williams Brown Jones Miller Davis Wilson Anderson Taylor Thomas Moore Martin Jackson White Harris Clark Lewis Walker Hall Allen Young King Wright Scott Green Baker Adams Nelson Carter'),
    city: w('Austin Denver Seattle Boston Chicago Portland Phoenix Atlanta Nashville Columbus Raleigh Madison Tucson Omaha Richmond'),
    street: w('Oak Maple Cedar Pine Elm Washington Lake Hill Park Sunset Main Church Lincoln River Spring'), stype: w('Street Avenue Road Drive Lane Boulevard Court'),
    phone: (r) => `+1 (${r.int(201, 989)}) 555-${r.digits(4)}`, post: (r) => r.digits(5), addr: (n, s, t) => `${n} ${s} ${t}` },
  { code: 'IN', country: 'India', weight: 3,
    first: w('Aarav Vivaan Aditya Arjun Rohan Ishaan Kabir Rahul Vikram Karan Ananya Diya Priya Aditi Kavya Meera Neha Pooja Riya Sneha Saanvi Ishita Lakshmi Tanvi Nikhil Siddharth Amit Deepak Sunita Anjali'),
    last: w('Sharma Verma Gupta Patel Singh Kumar Reddy Iyer Nair Rao Mehta Joshi Desai Kapoor Malhotra Chopra Bhat Menon Pillai Agarwal Banerjee Das Ghosh Mishra Pandey Shah Jain Kulkarni Naidu Chauhan'),
    city: w('Mumbai Delhi Bengaluru Chennai Hyderabad Pune Kolkata Jaipur Ahmedabad Lucknow Kochi Indore Chandigarh Nagpur Surat'),
    street: w('MG Station Temple Lake Gandhi Nehru Park Market College Church Ring Hill Mall Main Link'), stype: ['Road', 'Marg', 'Street', 'Nagar', 'Layout'],
    phone: (r) => `+91 ${r.pick(['9', '8', '7'])}${r.digits(4)} ${r.digits(5)}`, post: (r) => `${r.int(1, 8)}${r.digits(5)}`, addr: (n, s, t) => `${n}, ${s} ${t}` },
  { code: 'GB', country: 'United Kingdom', weight: 1,
    first: w('Oliver George Harry Jack Charlie Amelia Olivia Isla Ava Emily Sophie Grace Freya Alfie Thomas'),
    last: w('Smith Jones Taylor Brown Williams Wilson Evans Thomas Roberts Walker Wright Robinson Hughes Edwards Green'),
    city: w('London Manchester Bristol Leeds Glasgow Edinburgh Cardiff Liverpool Oxford Cambridge York Brighton'),
    street: w('High Station Church Victoria Mill Queen Kings Park Green Manor'), stype: w('Street Road Lane Close Way'),
    phone: (r) => `+44 7${r.digits(3)} ${r.digits(6)}`, post: (r) => `${r.letters(2)}${r.int(1, 20)} ${r.int(1, 9)}${r.letters(2)}`, addr: (n, s, t) => `${n} ${s} ${t}` },
  { code: 'DE', country: 'Germany', weight: 1,
    first: w('Lukas Leon Finn Paul Jonas Felix Anna Lena Marie Sophie Laura Hannah Julia Max Elias'),
    last: w('Muller Schmidt Schneider Fischer Weber Meyer Wagner Becker Schulz Hoffmann Koch Richter Klein Wolf Neumann'),
    city: w('Berlin Hamburg Munich Cologne Frankfurt Stuttgart Leipzig Dresden Bremen Hanover Nuremberg Bonn'),
    street: w('Haupt Garten Schul Berg Linden Bahnhof Kirch Wald Ring Mozart'), stype: ['strasse', 'weg', 'allee', 'platz'],
    phone: (r) => `+49 15${r.int(1, 9)} ${r.digits(7)}`, post: (r) => r.digits(5), addr: (n, s, t) => `${s}${t} ${n}` },
  { code: 'FR', country: 'France', weight: 1,
    first: w('Louis Gabriel Jules Hugo Lucas Arthur Emma Louise Alice Chloe Lea Manon Camille Ines Theo'),
    last: w('Martin Bernard Dubois Thomas Robert Richard Petit Durand Leroy Moreau Simon Laurent Lefebvre Michel Garcia'),
    city: w('Paris Lyon Marseille Toulouse Nice Nantes Strasbourg Bordeaux Lille Rennes Montpellier Grenoble'),
    street: w('Victor-Hugo Pasteur Jean-Jaures Republique Gambetta Voltaire Moulin Lilas'), stype: ['rue', 'avenue', 'boulevard', 'place'],
    phone: (r) => `+33 6 ${r.digits(2)} ${r.digits(2)} ${r.digits(2)} ${r.digits(2)}`, post: (r) => r.digits(5), addr: (n, s, t) => `${n} ${t} ${s}` },
  { code: 'ES', country: 'Spain', weight: 1,
    first: w('Hugo Martin Lucas Mateo Pablo Alejandro Lucia Sofia Martina Maria Paula Julia Daniela Carmen Javier'),
    last: w('Garcia Rodriguez Gonzalez Fernandez Lopez Martinez Sanchez Perez Gomez Martin Jimenez Ruiz Hernandez Diaz Moreno'),
    city: w('Madrid Barcelona Valencia Seville Zaragoza Malaga Bilbao Granada Alicante Cordoba Valladolid Vigo'),
    street: w('Mayor Real Sol Luna Rosales Olivos Pinos Constitucion'), stype: ['Calle', 'Avenida', 'Paseo', 'Plaza'],
    phone: (r) => `+34 6${r.digits(2)} ${r.digits(3)} ${r.digits(3)}`, post: (r) => `${r.int(10, 52)}${r.digits(3)}`, addr: (n, s, t) => `${t} ${s} ${n}` },
  { code: 'IT', country: 'Italy', weight: 1,
    first: w('Leonardo Francesco Alessandro Lorenzo Mattia Andrea Giulia Sofia Aurora Alice Ginevra Emma Giorgia Marco Luca'),
    last: w('Rossi Russo Ferrari Esposito Bianchi Romano Colombo Ricci Marino Greco Bruno Gallo Conti Costa Giordano'),
    city: w('Rome Milan Naples Turin Florence Bologna Genoa Verona Venice Palermo Bari Padua'),
    street: w('Roma Garibaldi Mazzini Verdi Dante Cavour Marconi Manzoni'), stype: ['Via', 'Viale', 'Corso', 'Piazza'],
    phone: (r) => `+39 3${r.digits(2)} ${r.digits(3)} ${r.digits(4)}`, post: (r) => r.digits(5), addr: (n, s, t) => `${t} ${s} ${n}` },
  { code: 'NL', country: 'Netherlands', weight: 1,
    first: w('Daan Sem Lucas Levi Finn Noah Emma Julia Mila Tess Sophie Zoe Lotte Bram Jesse'),
    last: w('DeJong Jansen DeVries Bakker Visser Smit Meijer Mulder Bos Vos Peters Hendriks Dekker Brouwer Dijkstra'),
    city: w('Amsterdam Rotterdam Utrecht Eindhoven Groningen Tilburg Haarlem Leiden Delft Maastricht Breda Nijmegen'),
    street: w('Kerk Molen Dorps School Linden Prinsen Heren Keizers'), stype: ['straat', 'weg', 'laan', 'gracht'],
    phone: (r) => `+31 6 ${r.digits(8)}`, post: (r) => `${r.int(1000, 9999)} ${r.letters(2)}`, addr: (n, s, t) => `${s}${t} ${n}` },
];
const LOCALE_BAG = LOCALES.flatMap((l) => Array(l.weight).fill(l));

const CO_A = w('Blue Bright North Silver Green Rapid Clear Golden Swift Prime Urban Coastal Summit Pixel Cedar Lunar Solid Open Red True');
const CO_B = w('Harbor River Peak Labs Works Systems Logic Wave Stone Bridge Forge Field Cloud Leaf Path Spark Point Grove Craft Signal');
const CO_S = ['Inc', 'Ltd', 'LLC', 'Group', 'Co', 'Pvt Ltd', 'GmbH', 'Partners', 'Studio', 'Technologies'];
const JOB_L = ['Junior', 'Senior', 'Lead', 'Principal', 'Associate', 'Staff', 'Head of', 'Chief', ''];
const JOB_A = w('Software Data Product Marketing Sales Finance Operations Design Customer Security Cloud Quality Research Content People');
const JOB_R = w('Engineer Analyst Manager Designer Specialist Consultant Architect Coordinator Developer Officer Scientist Strategist');
const LOREM = w('lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum');
const PRODUCT_A = w('Classic Smart Compact Ultra Eco Portable Wireless Organic Deluxe Ergonomic Vintage Modern Mini Pro Everyday');
const PRODUCT_B = w('Cotton Steel Bamboo Leather Ceramic Glass Wooden Aluminium Wool Linen Copper Rubber');
const PRODUCT_C = w('Mug Lamp Backpack Chair Notebook Bottle Speaker Keyboard Jacket Blanket Watch Headphones Desk Pillow Kettle Sneakers Wallet Umbrella');
const EMAIL_DOMAINS = ['example.com', 'example.org', 'example.net', 'mail.example.com'];
const TLDS = ['com', 'io', 'net', 'org', 'dev', 'app'];

/** Random helpers bound to one PRNG. */
function makeR(rand) {
  const r = {
    rand,
    int: (min, max) => Math.floor(rand() * (max - min + 1)) + min,
    pick: (arr) => arr[Math.floor(rand() * arr.length)],
    digits: (n) => { let s = ''; for (let i = 0; i < n; i++) s += Math.floor(rand() * 10); return s; },
    letters: (n) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(65 + Math.floor(rand() * 26)); return s; },
    hex: (n) => { let s = ''; for (let i = 0; i < n; i++) s += Math.floor(rand() * 16).toString(16); return s; },
  };
  return r;
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const pad = (n, l = 2) => String(n).padStart(l, '0');
const toMs = (d, end) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(d || ''));
  if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : end ? 23 : 0, m[5] ? +m[5] : end ? 59 : 0, m[6] ? +m[6] : end ? 59 : 0);
};

/** Field types: [id, label, default options]. */
export const TYPES = [
  ['firstName', 'First name'], ['lastName', 'Last name'], ['fullName', 'Full name'], ['email', 'Email'], ['phone', 'Phone'],
  ['username', 'Username'], ['password', 'Password-like string', { length: 14 }], ['uuid', 'UUID (v4)'],
  ['integer', 'Integer', { min: 1, max: 1000 }], ['decimal', 'Decimal', { min: 0, max: 1000, places: 2 }], ['boolean', 'Boolean', { truePct: 50 }],
  ['date', 'Date', { from: '2020-01-01', to: '2026-12-31' }], ['datetime', 'Date and time (ISO)', { from: '2020-01-01', to: '2026-12-31' }],
  ['company', 'Company'], ['jobTitle', 'Job title'], ['street', 'Street address'], ['city', 'City'], ['country', 'Country'], ['postcode', 'Postcode'],
  ['url', 'URL'], ['ipv4', 'IPv4 address'], ['color', 'Hex colour'], ['sentence', 'Lorem sentence'], ['paragraph', 'Lorem paragraph'],
  ['product', 'Product name'], ['enum', 'One of a list', { values: 'red, green, blue' }], ['sequence', 'Sequence id', { start: 1, step: 1 }],
];
export const TYPE_LABEL = Object.fromEntries(TYPES.map(([id, l]) => [id, l]));
export const defaultOpts = (type) => ({ ...(TYPES.find((t) => t[0] === type)?.[2] || {}) });

/** Value kind for output formats: number, boolean or string. */
export const kindOf = (type) => (['integer', 'decimal', 'sequence'].includes(type) ? 'number' : type === 'boolean' ? 'boolean' : 'string');

function lorem(r, words) {
  const out = [];
  for (let i = 0; i < words; i++) out.push(r.pick(LOREM));
  return `${cap(out.join(' '))}.`;
}

/** Build the per-row person/place context lazily so names, emails and places agree within a row. */
function personOf(r, ctx) {
  if (ctx.person) return ctx.person;
  const loc = r.pick(LOCALE_BAG);
  const first = r.pick(loc.first); const last = r.pick(loc.last);
  ctx.person = { loc, first, last };
  return ctx.person;
}

function genValue(f, r, ctx, rowIndex) {
  const o = f.opts || {};
  switch (f.type) {
    case 'firstName': return personOf(r, ctx).first;
    case 'lastName': return personOf(r, ctx).last;
    case 'fullName': { const p = personOf(r, ctx); return `${p.first} ${p.last}`; }
    case 'email': {
      const p = personOf(r, ctx);
      const local = r.pick([`${p.first}.${p.last}`, `${p.first}${p.last.charAt(0)}`, `${p.first.charAt(0)}${p.last}`, `${p.first}${r.int(1, 99)}`]);
      return `${local.toLowerCase().replace(/[^a-z0-9.]/g, '')}@${r.pick(EMAIL_DOMAINS)}`;
    }
    case 'username': { const p = personOf(r, ctx); return `${slug(p.first)}${r.pick(['_', '.', ''])}${slug(p.last).slice(0, r.int(1, 6))}${r.int(1, 999)}`; }
    case 'phone': return personOf(r, ctx).loc.phone(r);
    case 'password': {
      const len = Math.max(4, Math.min(128, Math.round(+o.length || 14)));
      const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%^&*-_=+?'];
      const all = sets.join('');
      const chars = sets.map((s) => r.pick(s));
      while (chars.length < len) chars.push(r.pick(all));
      for (let i = chars.length - 1; i > 0; i--) { const j = Math.floor(r.rand() * (i + 1)); [chars[i], chars[j]] = [chars[j], chars[i]]; }
      return chars.join('');
    }
    case 'uuid': {
      const hx = r.hex(32).split('');
      hx[12] = '4'; hx[16] = '89ab'[Math.floor(r.rand() * 4)];
      const s = hx.join('');
      return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
    }
    case 'integer': { let a = Math.round(+o.min); let b = Math.round(+o.max); if (!Number.isFinite(a)) a = 0; if (!Number.isFinite(b)) b = a + 100; if (b < a) [a, b] = [b, a]; return r.int(a, b); }
    case 'decimal': {
      let a = +o.min; let b = +o.max; if (!Number.isFinite(a)) a = 0; if (!Number.isFinite(b)) b = a + 100; if (b < a) [a, b] = [b, a];
      const p = Math.max(0, Math.min(10, Math.round(+o.places || 0)));
      return Number((a + r.rand() * (b - a)).toFixed(p));
    }
    case 'boolean': return r.rand() * 100 < (o.truePct ?? 50);
    case 'date': case 'datetime': {
      let a = toMs(o.from, false); let b = toMs(o.to, true);
      if (!Number.isFinite(a)) a = Date.UTC(2020, 0, 1); if (!Number.isFinite(b)) b = Date.UTC(2026, 11, 31, 23, 59, 59); if (b < a) [a, b] = [b, a];
      const d = new Date(a + Math.floor(r.rand() * (b - a + 1)));
      if (f.type === 'date') return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
      d.setUTCMilliseconds(0);
      return d.toISOString().replace('.000Z', 'Z');
    }
    case 'company': return r.rand() < 0.35 ? `${personOf(r, ctx).last} ${r.pick(CO_S)}` : `${r.pick(CO_A)}${r.pick(CO_B).toLowerCase()} ${r.pick(CO_S)}`;
    case 'jobTitle': return [r.pick(JOB_L), r.pick(JOB_A), r.pick(JOB_R)].filter(Boolean).join(' ');
    case 'street': { const loc = personOf(r, ctx).loc; return loc.addr(r.int(1, 250), r.pick(loc.street), r.pick(loc.stype)); }
    case 'city': return r.pick(personOf(r, ctx).loc.city);
    case 'country': return personOf(r, ctx).loc.country;
    case 'postcode': return personOf(r, ctx).loc.post(r);
    case 'url': return `https://${slug(r.pick(CO_A) + r.pick(CO_B))}.${r.pick(TLDS)}/${r.pick(['', 'about', 'blog', 'products', 'docs', 'pricing', 'contact'])}`.replace(/\/$/, '');
    case 'ipv4': return `${r.int(1, 223)}.${r.int(0, 255)}.${r.int(0, 255)}.${r.int(1, 254)}`;
    case 'color': return `#${r.hex(6)}`;
    case 'sentence': return lorem(r, r.int(6, 14));
    case 'paragraph': { const n = r.int(3, 6); const s = []; for (let i = 0; i < n; i++) s.push(lorem(r, r.int(6, 14))); return s.join(' '); }
    case 'product': return `${r.pick(PRODUCT_A)} ${r.pick(PRODUCT_B)} ${r.pick(PRODUCT_C)}`;
    case 'enum': {
      const vals = String(o.values ?? '').split(',').map((s) => s.trim()).filter(Boolean);
      return vals.length ? r.pick(vals) : null;
    }
    case 'sequence': { const s = Number.isFinite(+o.start) ? +o.start : 1; const st = Number.isFinite(+o.step) && +o.step !== 0 ? +o.step : 1; return s + rowIndex * st; }
    default: return null;
  }
}

export const MAX_ROWS = 10000;

/**
 * Generate rows. fields: [{ name, type, opts, blank }] where blank is the percentage (0-100) of nulls.
 * Same fields + count + seed always give the same rows.
 */
export function generate(fields, count, seed) {
  const n = Math.max(1, Math.min(MAX_ROWS, Math.floor(+count) || 1));
  const r = makeR(mulberry32(typeof seed === 'number' ? seed >>> 0 : seedFrom(seed)));
  const rows = [];
  for (let i = 0; i < n; i++) {
    const ctx = {}; const row = {};
    for (const f of fields) {
      if (!f.name) continue;
      const v = genValue(f, r, ctx, i);
      row[f.name] = f.blank > 0 && r.rand() * 100 < f.blank ? null : v;
    }
    rows.push(row);
  }
  return rows;
}

export const FORMATS = [['json', 'JSON array'], ['ndjson', 'NDJSON'], ['csv', 'CSV'], ['sql', 'SQL INSERT'], ['ts', 'TypeScript const'], ['js', 'JavaScript const']];
export const FORMAT_EXT = { json: 'json', ndjson: 'ndjson', csv: 'csv', sql: 'sql', ts: 'ts', js: 'js' };
export const FORMAT_MIME = { json: 'application/json', ndjson: 'application/x-ndjson', csv: 'text/csv', sql: 'application/sql', ts: 'text/plain', js: 'text/javascript' };

/** RFC 4180 cell: quote when it contains the delimiter, a quote, CR or LF, or leading/trailing spaces. */
export function csvCell(v) {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const IDENT = /^[A-Za-z_$][\w$]*$/;
const jsKey = (k) => (IDENT.test(k) ? k : JSON.stringify(k));
/** Valid JS/TS identifier from any text. */
export function jsIdent(s, fallback = 'data') {
  let id = String(s || '').replace(/[^\w$]+(.)?/g, (_, c) => (c ? c.toUpperCase() : '')).replace(/^[^A-Za-z_$]+/, '');
  if (!id) id = fallback;
  return id.charAt(0).toLowerCase() + id.slice(1);
}

/** Serialise rows in the chosen format. fields drive column order and types. */
export function formatRows(rows, fields, format, { table = 'mock_data', dialect = 'postgresql', varName = 'data', createTable = true, batch = 100 } = {}) {
  const cols = fields.filter((f) => f.name).map((f) => f.name);
  const uniq = [...new Set(cols)];
  switch (format) {
    case 'ndjson': return `${rows.map((r) => JSON.stringify(r)).join('\n')}\n`;
    case 'csv': return `${[uniq.map(csvCell).join(','), ...rows.map((r) => uniq.map((c) => csvCell(r[c])).join(','))].join('\r\n')}\r\n`;
    case 'sql': return buildSQL({ columns: uniq, rows: rows.map((r) => uniq.map((c) => (r[c] === undefined ? null : r[c]))), source: 'json' }, { dialect, table, batch, createTable });
    case 'ts': case 'js': {
      const name = jsIdent(varName);
      const body = rows.map((r) => `  { ${uniq.map((c) => `${jsKey(c)}: ${JSON.stringify(r[c] ?? null)}`).join(', ')} },`).join('\n');
      if (format === 'js') return `export const ${name} = [\n${body}\n];\n`;
      let typeName = cap(name.replace(/s$/, ''));
      if (typeName.toLowerCase() === name.toLowerCase()) typeName += 'Row';
      const kinds = new Map();
      for (const f of fields) if (f.name && !kinds.has(f.name)) kinds.set(f.name, `${kindOf(f.type)}${f.blank > 0 || f.type === 'enum' ? ' | null' : ''}`);
      return `export interface ${typeName} {\n${uniq.map((c) => `  ${jsKey(c)}: ${kinds.get(c)};`).join('\n')}\n}\n\nexport const ${name}: ${typeName}[] = [\n${body}\n];\n`;
    }
    default: return `${JSON.stringify(rows, null, 2)}\n`;
  }
}

/** Presets: name, row count, table name and fields. */
export const PRESETS = {
  users: { label: 'Users', table: 'users', count: 50, fields: [
    { name: 'id', type: 'sequence', opts: { start: 1, step: 1 } }, { name: 'first_name', type: 'firstName' }, { name: 'last_name', type: 'lastName' },
    { name: 'email', type: 'email' }, { name: 'username', type: 'username' }, { name: 'phone', type: 'phone', blank: 10 }, { name: 'city', type: 'city' },
    { name: 'country', type: 'country' }, { name: 'is_active', type: 'boolean', opts: { truePct: 80 } }, { name: 'created_at', type: 'datetime', opts: { from: '2023-01-01', to: '2026-12-31' } }] },
  products: { label: 'Products', table: 'products', count: 50, fields: [
    { name: 'id', type: 'uuid' }, { name: 'sku', type: 'sequence', opts: { start: 10001, step: 1 } }, { name: 'name', type: 'product' },
    { name: 'category', type: 'enum', opts: { values: 'Home, Kitchen, Office, Outdoor, Electronics, Clothing' } }, { name: 'price', type: 'decimal', opts: { min: 4.99, max: 499, places: 2 } },
    { name: 'stock', type: 'integer', opts: { min: 0, max: 500 } }, { name: 'color', type: 'color' }, { name: 'in_stock', type: 'boolean', opts: { truePct: 85 } }, { name: 'description', type: 'sentence' }] },
  orders: { label: 'Orders', table: 'orders', count: 100, fields: [
    { name: 'order_id', type: 'sequence', opts: { start: 1000, step: 1 } }, { name: 'customer', type: 'fullName' }, { name: 'email', type: 'email' },
    { name: 'status', type: 'enum', opts: { values: 'pending, paid, shipped, delivered, cancelled' } }, { name: 'items', type: 'integer', opts: { min: 1, max: 8 } },
    { name: 'total', type: 'decimal', opts: { min: 5, max: 2500, places: 2 } }, { name: 'ordered_on', type: 'date', opts: { from: '2025-01-01', to: '2026-12-31' } },
    { name: 'shipping_address', type: 'street' }, { name: 'city', type: 'city' }, { name: 'postcode', type: 'postcode' }, { name: 'country', type: 'country' }] },
};
