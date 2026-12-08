// Unit conversion with exact rational arithmetic (BigInt), so 0.1 + 0.2-style float noise never shows up.
// Pure logic: no DOM. Factors are exact by definition wherever a definition exists (inch = 0.0254 m, lb = 0.45359237 kg, ...).

const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };

export class Q {
  constructor(n, d = 1n) {
    if (d === 0n) throw new RangeError('Division by zero');
    if (d < 0n) { n = -n; d = -d; }
    const g = gcd(n, d) || 1n;
    this.n = n / g; this.d = d / g;
  }
  /** Parse "12", "-1.5", "1,234.5", "2.5e-3", "1/3". Returns null when not a number. */
  static parse(s) {
    if (s instanceof Q) return s;
    if (typeof s === 'bigint') return new Q(s);
    s = String(s).trim().replace(/[\s,_]/g, '').replace(/−/g, '-');
    if (s.includes('/')) {
      const [a, b] = s.split('/');
      const qa = Q.parse(a), qb = Q.parse(b);
      return qa && qb && qb.n !== 0n ? qa.div(qb) : null;
    }
    const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(s);
    if (!m || (!m[2] && !m[3])) return null;
    const frac = m[3] || '';
    let n = BigInt((m[2] || '0') + frac);
    let d = 10n ** BigInt(frac.length);
    const e = m[4] ? parseInt(m[4], 10) : 0;
    if (Math.abs(e) > 5000) return null;
    if (e > 0) n *= 10n ** BigInt(e); else if (e < 0) d *= 10n ** BigInt(-e);
    return new Q(m[1] === '-' ? -n : n, d);
  }
  add(o) { return new Q(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { return new Q(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { return new Q(this.n * o.n, this.d * o.d); }
  div(o) { return new Q(this.n * o.d, this.d * o.n); }
  inv() { return new Q(this.d, this.n); }
  isZero() { return this.n === 0n; }
  toNumber() { return Number(this.toDecimal(17)); }
  /** Decimal string rounded (half away from zero) to `sig` significant digits; plain notation unless very large/small. */
  toDecimal(sig = 10) {
    if (this.n === 0n) return '0';
    const neg = this.n < 0n;
    const n = neg ? -this.n : this.n, d = this.d;
    // exponent of the leading digit: 10^e <= n/d < 10^(e+1)
    let e = n.toString().length - d.toString().length;
    const ge = (k) => (k >= 0 ? n >= d * 10n ** BigInt(k) : n * 10n ** BigInt(-k) >= d);
    if (!ge(e)) e -= 1; else if (ge(e + 1)) e += 1;
    // digits = round(n/d * 10^(sig-1-e))
    const shift = sig - 1 - e;
    let num = n, den = d;
    if (shift >= 0) num *= 10n ** BigInt(shift); else den *= 10n ** BigInt(-shift);
    let q = (2n * num + den) / (2n * den);
    let digits = q.toString();
    if (digits.length > sig) { e += 1; digits = digits.slice(0, sig); } // rounding carried (9.99 → 10.0)
    digits = digits.replace(/0+$/, '') || '0';
    let out;
    if (e >= 21 || e < -9) {
      out = digits[0] + (digits.length > 1 ? '.' + digits.slice(1) : '') + 'e' + (e >= 0 ? '+' : '') + e;
    } else if (e >= 0) {
      const int = digits.length > e + 1 ? digits.slice(0, e + 1) : digits.padEnd(e + 1, '0');
      const frac = digits.length > e + 1 ? digits.slice(e + 1) : '';
      out = frac ? `${int}.${frac}` : int;
    } else {
      out = '0.' + '0'.repeat(-e - 1) + digits;
    }
    return neg ? '-' + out : out;
  }
}

const q = (s) => Q.parse(s);
export const PI = q('3.14159265358979323846264338327950288419716939937510582097494');

// u(id, name, symbol, factor)  → base = value × factor
// factor may be a decimal string, "a/b", or a Q.
const u = (id, name, sym, f) => ({ id, name, sym, f: f instanceof Q ? f : q(f) });
// affine units (temperature): base = value × f + off
const ua = (id, name, sym, f, off) => ({ id, name, sym, f: q(f), off: q(off) });
// inverse units (L/100 km): base = k / value
const ui = (id, name, sym, k) => ({ id, name, sym, inv: q(k) });

const LBF = q('4.4482216152605');          // lb × g0, exact
const FT = q('0.3048'), IN = q('0.0254'), LB = q('0.45359237'), G0 = q('9.80665');
const USGAL = q('3.785411784'), UKGAL = q('4.54609'), MILE = q('1.609344');
const BTU = q('1055.05585262');            // International Table BTU, exact

export const GROUPS = [
  { id: 'length', name: 'Length', base: 'm', units: [
    u('nm', 'Nanometer', 'nm', '1e-9'), u('um', 'Micrometer', 'µm', '1e-6'), u('mm', 'Millimeter', 'mm', '0.001'), u('cm', 'Centimeter', 'cm', '0.01'),
    u('m', 'Meter', 'm', '1'), u('km', 'Kilometer', 'km', '1000'), u('in', 'Inch', 'in', IN), u('ft', 'Foot', 'ft', FT), u('yd', 'Yard', 'yd', '0.9144'),
    u('mi', 'Mile', 'mi', '1609.344'), u('nmi', 'Nautical mile', 'nmi', '1852'), u('mil', 'Thou (mil)', 'mil', '0.0000254'), u('fathom', 'Fathom', 'ftm', '1.8288'),
    u('furlong', 'Furlong', 'fur', '201.168'), u('au', 'Astronomical unit', 'au', '149597870700'), u('ly', 'Light-year', 'ly', '9460730472580800')] },
  { id: 'mass', name: 'Weight / Mass', base: 'kg', units: [
    u('ug', 'Microgram', 'µg', '1e-9'), u('mg', 'Milligram', 'mg', '1e-6'), u('g', 'Gram', 'g', '0.001'), u('kg', 'Kilogram', 'kg', '1'), u('t', 'Tonne (metric ton)', 't', '1000'),
    u('oz', 'Ounce', 'oz', '0.028349523125'), u('lb', 'Pound', 'lb', LB), u('st', 'Stone', 'st', '6.35029318'), u('ton_us', 'US ton (short)', 'ton', '907.18474'),
    u('ton_uk', 'UK ton (long)', 'long ton', '1016.0469088'), u('ct', 'Carat', 'ct', '0.0002'), u('gr', 'Grain', 'gr', '0.00006479891'),
    u('ozt', 'Troy ounce', 'oz t', '0.0311034768'), u('tola', 'Tola', 'tola', '0.0116638038'), u('quintal', 'Quintal', 'q', '100')] },
  { id: 'temperature', name: 'Temperature', base: 'K', units: [
    ua('c', 'Celsius', '°C', '1', '273.15'), ua('f', 'Fahrenheit', '°F', '5/9', '45967/180'), ua('k', 'Kelvin', 'K', '1', '0'),
    ua('r', 'Rankine', '°R', '5/9', '0'), ua('re', 'Réaumur', '°Ré', '1.25', '273.15')] },
  { id: 'area', name: 'Area', base: 'm²', units: [
    u('mm2', 'Square millimeter', 'mm²', '1e-6'), u('cm2', 'Square centimeter', 'cm²', '1e-4'), u('m2', 'Square meter', 'm²', '1'), u('ha', 'Hectare', 'ha', '10000'),
    u('km2', 'Square kilometer', 'km²', '1e6'), u('in2', 'Square inch', 'in²', '0.00064516'), u('ft2', 'Square foot', 'ft²', '0.09290304'), u('yd2', 'Square yard', 'yd²', '0.83612736'),
    u('acre', 'Acre', 'ac', '4046.8564224'), u('mi2', 'Square mile', 'mi²', '2589988.110336'), u('cent', 'Cent (1/100 acre)', 'cent', '40.468564224'), u('are', 'Are', 'a', '100')] },
  { id: 'volume', name: 'Volume', base: 'L', units: [
    u('ml', 'Milliliter', 'mL', '0.001'), u('cl', 'Centiliter', 'cL', '0.01'), u('l', 'Liter', 'L', '1'), u('m3', 'Cubic meter', 'm³', '1000'), u('cm3', 'Cubic centimeter', 'cm³', '0.001'),
    u('in3', 'Cubic inch', 'in³', '0.016387064'), u('ft3', 'Cubic foot', 'ft³', '28.316846592'), u('yd3', 'Cubic yard', 'yd³', '764.554857984'),
    u('gal_us', 'US gallon', 'gal (US)', USGAL), u('qt_us', 'US quart', 'qt (US)', '0.946352946'), u('pt_us', 'US pint', 'pt (US)', '0.473176473'), u('cup_us', 'US cup', 'cup', '0.2365882365'),
    u('floz_us', 'US fluid ounce', 'fl oz (US)', '0.0295735295625'), u('tbsp_us', 'US tablespoon', 'tbsp', '0.01478676478125'), u('tsp_us', 'US teaspoon', 'tsp', '0.00492892159375'),
    u('gal_uk', 'UK gallon', 'gal (UK)', UKGAL), u('qt_uk', 'UK quart', 'qt (UK)', '1.1365225'), u('pt_uk', 'UK pint', 'pt (UK)', '0.56826125'), u('floz_uk', 'UK fluid ounce', 'fl oz (UK)', '0.0284130625'),
    u('bbl', 'Oil barrel', 'bbl', '158.987294928')] },
  { id: 'speed', name: 'Speed', base: 'm/s', units: [
    u('mps', 'Meter per second', 'm/s', '1'), u('kmh', 'Kilometer per hour', 'km/h', '5/18'), u('mph', 'Mile per hour', 'mph', '0.44704'), u('kn', 'Knot', 'kn', '463/900'),
    u('fps', 'Foot per second', 'ft/s', FT), u('mach', 'Mach (sea level, 15 °C)', 'Mach', '340.29'), u('c', 'Speed of light', 'c', '299792458')] },
  { id: 'time', name: 'Time', base: 's', units: [
    u('ns', 'Nanosecond', 'ns', '1e-9'), u('us', 'Microsecond', 'µs', '1e-6'), u('ms', 'Millisecond', 'ms', '0.001'), u('s', 'Second', 's', '1'), u('min', 'Minute', 'min', '60'),
    u('h', 'Hour', 'h', '3600'), u('d', 'Day', 'd', '86400'), u('wk', 'Week', 'wk', '604800'), u('mo', 'Month (average)', 'mo', '2629800'), u('yr', 'Year (365.25 days)', 'yr', '31557600'),
    u('decade', 'Decade', 'decade', '315576000'), u('century', 'Century', 'century', '3155760000')] },
  { id: 'data', name: 'Data storage', base: 'B', units: [
    u('bit', 'Bit', 'bit', '1/8'), u('b', 'Byte', 'B', '1'), u('kb', 'Kilobyte (1000)', 'kB', '1e3'), u('mb', 'Megabyte', 'MB', '1e6'), u('gb', 'Gigabyte', 'GB', '1e9'),
    u('tb', 'Terabyte', 'TB', '1e12'), u('pb', 'Petabyte', 'PB', '1e15'), u('kib', 'Kibibyte (1024)', 'KiB', '1024'), u('mib', 'Mebibyte', 'MiB', '1048576'),
    u('gib', 'Gibibyte', 'GiB', '1073741824'), u('tib', 'Tebibyte', 'TiB', '1099511627776'), u('pib', 'Pebibyte', 'PiB', '1125899906842624'),
    u('kbit', 'Kilobit', 'kbit', '125'), u('mbit', 'Megabit', 'Mbit', '125000'), u('gbit', 'Gigabit', 'Gbit', '125000000')] },
  { id: 'datarate', name: 'Data transfer rate', base: 'bit/s', units: [
    u('bps', 'Bit per second', 'bit/s', '1'), u('kbps', 'Kilobit per second', 'kbit/s', '1e3'), u('mbps', 'Megabit per second', 'Mbit/s', '1e6'), u('gbps', 'Gigabit per second', 'Gbit/s', '1e9'),
    u('Bps', 'Byte per second', 'B/s', '8'), u('kBps', 'Kilobyte per second', 'kB/s', '8e3'), u('MBps', 'Megabyte per second', 'MB/s', '8e6'), u('GBps', 'Gigabyte per second', 'GB/s', '8e9'),
    u('KiBps', 'Kibibyte per second', 'KiB/s', '8192'), u('MiBps', 'Mebibyte per second', 'MiB/s', '8388608')] },
  { id: 'energy', name: 'Energy', base: 'J', units: [
    u('j', 'Joule', 'J', '1'), u('kj', 'Kilojoule', 'kJ', '1e3'), u('mj', 'Megajoule', 'MJ', '1e6'), u('cal', 'Calorie (thermochemical)', 'cal', '4.184'), u('kcal', 'Kilocalorie (food Calorie)', 'kcal', '4184'),
    u('wh', 'Watt-hour', 'Wh', '3600'), u('kwh', 'Kilowatt-hour', 'kWh', '3.6e6'), u('ev', 'Electronvolt', 'eV', '1.602176634e-19'), u('btu', 'BTU (IT)', 'BTU', BTU),
    u('ftlb', 'Foot-pound', 'ft·lbf', LBF.mul(FT)), u('therm', 'Therm (US)', 'thm', '105480400')] },
  { id: 'power', name: 'Power', base: 'W', units: [
    u('w', 'Watt', 'W', '1'), u('kw', 'Kilowatt', 'kW', '1e3'), u('mw', 'Megawatt', 'MW', '1e6'), u('hp', 'Horsepower (mechanical)', 'hp', LBF.mul(FT).mul(q('550'))),
    u('ps', 'Metric horsepower', 'PS', '735.49875'), u('btuh', 'BTU per hour', 'BTU/h', BTU.div(q('3600'))), u('ftlbs', 'Foot-pound per second', 'ft·lbf/s', LBF.mul(FT)),
    u('ton_ref', 'Ton of refrigeration', 'TR', BTU.mul(q('12000')).div(q('3600')))] },
  { id: 'pressure', name: 'Pressure', base: 'Pa', units: [
    u('pa', 'Pascal', 'Pa', '1'), u('hpa', 'Hectopascal', 'hPa', '100'), u('kpa', 'Kilopascal', 'kPa', '1e3'), u('mpa', 'Megapascal', 'MPa', '1e6'), u('bar', 'Bar', 'bar', '1e5'),
    u('mbar', 'Millibar', 'mbar', '100'), u('atm', 'Atmosphere', 'atm', '101325'), u('psi', 'Pound per square inch', 'psi', LBF.div(IN.mul(IN))),
    u('torr', 'Torr', 'Torr', '101325/760'), u('mmhg', 'Millimeter of mercury', 'mmHg', '133.322387415'), u('inhg', 'Inch of mercury', 'inHg', '3386.389'),
    u('kgcm2', 'Kilogram-force per cm²', 'kgf/cm²', '98066.5')] },
  { id: 'force', name: 'Force', base: 'N', units: [
    u('n', 'Newton', 'N', '1'), u('kn', 'Kilonewton', 'kN', '1e3'), u('dyn', 'Dyne', 'dyn', '1e-5'), u('kgf', 'Kilogram-force', 'kgf', G0), u('lbf', 'Pound-force', 'lbf', LBF),
    u('ozf', 'Ounce-force', 'ozf', LBF.div(q('16')))] },
  { id: 'angle', name: 'Angle', base: '°', units: [
    u('deg', 'Degree', '°', '1'), u('rad', 'Radian', 'rad', q('180').div(PI)), u('mrad', 'Milliradian', 'mrad', q('0.18').div(PI)), u('grad', 'Gradian', 'gon', '0.9'),
    u('arcmin', 'Arcminute', '′', '1/60'), u('arcsec', 'Arcsecond', '″', '1/3600'), u('turn', 'Turn (revolution)', 'rev', '360')] },
  { id: 'frequency', name: 'Frequency', base: 'Hz', units: [
    u('hz', 'Hertz', 'Hz', '1'), u('khz', 'Kilohertz', 'kHz', '1e3'), u('mhz', 'Megahertz', 'MHz', '1e6'), u('ghz', 'Gigahertz', 'GHz', '1e9'), u('rpm', 'Revolutions per minute', 'rpm', '1/60'),
    u('rads', 'Radian per second', 'rad/s', q('1').div(PI.mul(q('2')))), u('bpm', 'Beats per minute', 'bpm', '1/60')] },
  { id: 'fuel', name: 'Fuel economy', base: 'km/L', units: [
    u('kml', 'Kilometers per liter', 'km/L', '1'), ui('l100', 'Liters per 100 km', 'L/100 km', '100'), u('mpg_us', 'Miles per gallon (US)', 'mpg (US)', MILE.div(USGAL)),
    u('mpg_uk', 'Miles per gallon (UK)', 'mpg (UK)', MILE.div(UKGAL)), u('mil', 'Miles per liter', 'mi/L', MILE)] },
  { id: 'density', name: 'Density', base: 'kg/m³', units: [
    u('kgm3', 'Kilogram per cubic meter', 'kg/m³', '1'), u('gcm3', 'Gram per cubic centimeter', 'g/cm³', '1000'), u('kgl', 'Kilogram per liter', 'kg/L', '1000'), u('gml', 'Gram per milliliter', 'g/mL', '1000'),
    u('lbft3', 'Pound per cubic foot', 'lb/ft³', LB.div(FT.mul(FT).mul(FT))), u('lbin3', 'Pound per cubic inch', 'lb/in³', LB.div(IN.mul(IN).mul(IN))),
    u('lbgal', 'Pound per US gallon', 'lb/gal', LB.div(USGAL.div(q('1000'))))] },
  { id: 'torque', name: 'Torque', base: 'N·m', units: [
    u('nm', 'Newton-meter', 'N·m', '1'), u('knm', 'Kilonewton-meter', 'kN·m', '1e3'), u('lbft', 'Pound-foot', 'lbf·ft', LBF.mul(FT)), u('lbin', 'Pound-inch', 'lbf·in', LBF.mul(IN)),
    u('kgfm', 'Kilogram-force meter', 'kgf·m', G0), u('kgfcm', 'Kilogram-force centimeter', 'kgf·cm', G0.div(q('100')))] },
  { id: 'cooking', name: 'Cooking measures', base: 'mL', units: [
    u('ml', 'Milliliter', 'mL', '1'), u('l', 'Liter', 'L', '1000'), u('tsp', 'Teaspoon (US)', 'tsp', '4.92892159375'), u('tbsp', 'Tablespoon (US)', 'tbsp', '14.78676478125'),
    u('floz', 'Fluid ounce (US)', 'fl oz', '29.5735295625'), u('cup', 'Cup (US)', 'cup', '236.5882365'), u('pint', 'Pint (US)', 'pt', '473.176473'), u('quart', 'Quart (US)', 'qt', '946.352946'),
    u('tsp_m', 'Teaspoon (metric)', 'tsp (metric)', '5'), u('tbsp_m', 'Tablespoon (metric)', 'tbsp (metric)', '15'), u('cup_m', 'Cup (metric)', 'cup (metric)', '250'),
    u('tbsp_au', 'Tablespoon (Australia)', 'tbsp (AU)', '20'), u('cup_uk', 'Cup (UK imperial)', 'cup (UK)', '284.130625')] },
  { id: 'acceleration', name: 'Acceleration', base: 'm/s²', units: [
    u('ms2', 'Meter per second squared', 'm/s²', '1'), u('g', 'Standard gravity', 'g', G0), u('fts2', 'Foot per second squared', 'ft/s²', FT), u('gal', 'Gal', 'Gal', '0.01'),
    u('kmhs', 'km/h per second', 'km/h/s', '5/18'), u('mphs', 'mph per second', 'mph/s', '0.44704')] },
  { id: 'flow', name: 'Flow rate', base: 'L/s', units: [
    u('ls', 'Liter per second', 'L/s', '1'), u('lmin', 'Liter per minute', 'L/min', '1/60'), u('lh', 'Liter per hour', 'L/h', '1/3600'), u('m3s', 'Cubic meter per second', 'm³/s', '1000'),
    u('m3h', 'Cubic meter per hour', 'm³/h', '1000/3600'), u('gpm', 'US gallon per minute', 'gpm', USGAL.div(q('60'))), u('cfm', 'Cubic foot per minute', 'cfm', q('28.316846592').div(q('60')))] },
  { id: 'typography', name: 'Screen & print (CSS)', base: 'px', units: [
    u('px', 'Pixel (CSS, 96 dpi)', 'px', '1'), u('pt', 'Point', 'pt', '4/3'), u('pc', 'Pica', 'pc', '16'), u('in', 'Inch', 'in', '96'), u('cm', 'Centimeter', 'cm', '9600/254'),
    u('mm', 'Millimeter', 'mm', '960/254'), u('rem', 'rem (16 px root)', 'rem', '16')] },
];

export const groupById = Object.fromEntries(GROUPS.map((g) => [g.id, g]));

const toBase = (unit, v) => (unit.inv ? unit.inv.div(v) : unit.off ? v.mul(unit.f).add(unit.off) : v.mul(unit.f));
const fromBase = (unit, b) => (unit.inv ? unit.inv.div(b) : unit.off ? b.sub(unit.off).div(unit.f) : b.div(unit.f));

/** Convert a value (string/Q) between two units of a group. Returns a Q, or null for invalid input (e.g. 0 L/100 km). */
export function convert(groupId, fromId, toId, value) {
  const g = groupById[groupId];
  const from = g.units.find((x) => x.id === fromId), to = g.units.find((x) => x.id === toId);
  const v = Q.parse(value);
  if (!g || !from || !to || !v) return null;
  try { return fromBase(to, toBase(from, v)); } catch { return null; }
}

/** Human formula for the pair, e.g. "1 in = 2.54 cm" or "°F = °C × 9/5 + 32". */
export function formula(groupId, fromId, toId) {
  const g = groupById[groupId];
  const from = g.units.find((x) => x.id === fromId), to = g.units.find((x) => x.id === toId);
  if (g.id === 'temperature') {
    const T = { c: { f: '°F = °C × 9/5 + 32', k: 'K = °C + 273.15', r: '°R = (°C + 273.15) × 9/5', re: '°Ré = °C × 4/5' },
      f: { c: '°C = (°F − 32) × 5/9', k: 'K = (°F + 459.67) × 5/9', r: '°R = °F + 459.67', re: '°Ré = (°F − 32) × 4/9' },
      k: { c: '°C = K − 273.15', f: '°F = K × 9/5 − 459.67', r: '°R = K × 9/5', re: '°Ré = (K − 273.15) × 4/5' },
      r: { c: '°C = (°R − 491.67) × 5/9', f: '°F = °R − 459.67', k: 'K = °R × 5/9', re: '°Ré = (°R − 491.67) × 4/9' },
      re: { c: '°C = °Ré × 5/4', f: '°F = °Ré × 9/4 + 32', k: 'K = °Ré × 5/4 + 273.15', r: '°R = °Ré × 9/4 + 491.67' } };
    return (T[from.id] || {})[to.id] || '';
  }
  if (from.inv || to.inv) {
    if (from.inv && to.inv) return '';
    const other = from.inv ? to : from;
    const k = (from.inv || to.inv).div(other.f);
    return `${to.sym} = ${k.toDecimal(8)} ÷ ${from.sym}`;
  }
  return `1 ${from.sym} = ${from.f.div(to.f).toDecimal(10)} ${to.sym}`;
}
