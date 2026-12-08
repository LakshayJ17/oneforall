// GPS track model, readers (GPX, KML, GeoJSON, CSV, TCX), writers (GPX, KML, GeoJSON, CSV), statistics and editing operations.
// Model: { name, tracks: [{ name, segments: [[pt]] }], routes: [{ name, points: [pt] }], waypoints: [pt] }
// pt: { lat, lon, ele?, time? (ms), hr?, cad?, temp?, power?, name?, desc? }
// The math is DOM-free; the XML readers take a DOMParser-produced Document.

const R = 6371008.8; // mean Earth radius (m)
const rad = (d) => (d * Math.PI) / 180;
export function haversine(a, b) {
  const dLat = rad(b.lat - a.lat); const dLon = rad(b.lon - a.lon);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : undefined; };
const validPt = (p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;
const text = (el, name) => { if (!el) return ''; for (const c of el.children) if (c.localName === name) return c.textContent.trim(); return ''; };
const all = (el, name) => (el ? [...el.getElementsByTagNameNS('*', name)] : []);
const kidsOf = (el, name) => (el ? [...el.children].filter((c) => c.localName === name) : []);
export const emptyModel = (name = '') => ({ name, tracks: [], routes: [], waypoints: [] });

/* ---------------- Readers ---------------- */
function gpxPoint(el) {
  const p = { lat: num(el.getAttribute('lat')), lon: num(el.getAttribute('lon')) };
  const ele = num(text(el, 'ele')); if (ele !== undefined) p.ele = ele;
  const t = Date.parse(text(el, 'time')); if (!Number.isNaN(t)) p.time = t;
  const nm = text(el, 'name'); if (nm) p.name = nm;
  const ds = text(el, 'desc') || text(el, 'cmt'); if (ds) p.desc = ds;
  for (const x of all(el, 'extensions').flatMap((e) => [...e.getElementsByTagName('*')])) {
    const v = num(x.textContent);
    if (v === undefined || x.children.length) continue;
    const k = x.localName.toLowerCase();
    if (k === 'hr' || k === 'heartrate') p.hr = v; else if (k === 'cad' || k === 'cadence') p.cad = v; else if (k === 'atemp' || k === 'temp') p.temp = v; else if (k === 'power' || k === 'watts') p.power = v;
  }
  return p;
}
export function readGpx(doc) {
  const root = doc.documentElement;
  if (!root || root.localName !== 'gpx') throw new Error('This is not a GPX file.');
  const m = emptyModel(text(kidsOf(root, 'metadata')[0], 'name') || text(root, 'name'));
  for (const w of kidsOf(root, 'wpt')) { const p = gpxPoint(w); if (validPt(p)) m.waypoints.push(p); }
  for (const r of kidsOf(root, 'rte')) { const pts = kidsOf(r, 'rtept').map(gpxPoint).filter(validPt); if (pts.length) m.routes.push({ name: text(r, 'name'), points: pts }); }
  for (const t of kidsOf(root, 'trk')) {
    const segs = kidsOf(t, 'trkseg').map((s) => kidsOf(s, 'trkpt').map(gpxPoint).filter(validPt)).filter((s) => s.length);
    if (segs.length) m.tracks.push({ name: text(t, 'name'), segments: segs });
  }
  return m;
}
const kmlCoords = (s) => String(s || '').trim().split(/\s+/).map((c) => { const parts = c.split(',').map(Number); const p = { lat: parts[1], lon: parts[0] }; if (parts.length > 2 && Number.isFinite(parts[2])) p.ele = parts[2]; return p; }).filter(validPt);
export function readKml(doc) {
  const root = doc.documentElement;
  if (!root || (root.localName !== 'kml' && !all(doc, 'Placemark').length)) throw new Error('This is not a KML file.');
  const m = emptyModel(text(all(doc, 'Document')[0], 'name'));
  for (const pm of all(doc, 'Placemark')) {
    const name = text(pm, 'name'); const desc = text(pm, 'description');
    for (const pt of all(pm, 'Point')) { const c = kmlCoords(text(pt, 'coordinates'))[0]; if (c) m.waypoints.push({ ...c, name, desc: desc.replace(/<[^>]+>/g, ' ').trim() || undefined }); }
    const lines = all(pm, 'LineString').map((l) => kmlCoords(text(l, 'coordinates'))).filter((x) => x.length);
    for (const tr of all(pm, 'Track')) {
      const whens = kidsOf(tr, 'when').map((w) => Date.parse(w.textContent.trim()));
      const coords = kidsOf(tr, 'coord').map((c) => c.textContent.trim().split(/\s+/).map(Number));
      const pts = coords.map(([lon, lat, ele], i) => { const p = { lat, lon }; if (Number.isFinite(ele)) p.ele = ele; if (!Number.isNaN(whens[i]) && whens[i] !== undefined) p.time = whens[i]; return p; }).filter(validPt);
      if (pts.length) lines.push(pts);
    }
    if (lines.length) m.tracks.push({ name, segments: lines });
    for (const ring of all(pm, 'LinearRing')) { const pts = kmlCoords(text(ring, 'coordinates')); if (pts.length) m.routes.push({ name, points: pts }); }
  }
  return m;
}
export function readTcx(doc) {
  if (!all(doc, 'TrainingCenterDatabase').length) throw new Error('This is not a TCX file.');
  const m = emptyModel('');
  for (const act of [...all(doc, 'Activity'), ...all(doc, 'Course')]) {
    const segs = [];
    const laps = all(act, 'Lap'); const groups = laps.length ? laps : [act];
    for (const lap of groups) {
      const pts = all(lap, 'Trackpoint').map((tp) => {
        const pos = kidsOf(tp, 'Position')[0];
        const p = { lat: num(text(pos, 'LatitudeDegrees')), lon: num(text(pos, 'LongitudeDegrees')) };
        const ele = num(text(tp, 'AltitudeMeters')); if (ele !== undefined) p.ele = ele;
        const t = Date.parse(text(tp, 'Time')); if (!Number.isNaN(t)) p.time = t;
        const hr = num(text(kidsOf(tp, 'HeartRateBpm')[0], 'Value')); if (hr !== undefined) p.hr = hr;
        const cad = num(text(tp, 'Cadence')); if (cad !== undefined) p.cad = cad;
        const w = all(tp, 'Watts')[0]; if (w && num(w.textContent) !== undefined) p.power = num(w.textContent);
        return p;
      }).filter(validPt);
      if (pts.length) segs.push(pts);
    }
    if (segs.length) m.tracks.push({ name: act.getAttribute('Sport') || text(act, 'Name') || 'Activity', segments: segs });
  }
  return m;
}
export function readGeoJson(obj) {
  const m = emptyModel(obj && obj.name ? String(obj.name) : '');
  const pt = (c, t) => { const p = { lat: +c[1], lon: +c[0] }; if (Number.isFinite(+c[2])) p.ele = +c[2]; if (t != null) { const ms = typeof t === 'number' ? t : Date.parse(t); if (!Number.isNaN(ms)) p.time = ms; } return p; };
  const geom = (g, props = {}) => {
    if (!g) return;
    const name = props.name || props.title || '';
    const times = props.coordTimes || (props.coordinateProperties && props.coordinateProperties.times) || null;
    const hrs = props.heartRates || (props.coordinateProperties && props.coordinateProperties.heart) || null;
    const line = (coords, tt, hh) => coords.map((c, i) => { const p = pt(c, tt ? tt[i] : null); if (hh && Number.isFinite(+hh[i])) p.hr = +hh[i]; return p; }).filter(validPt);
    switch (g.type) {
      case 'Point': { const p = pt(g.coordinates, props.time); if (validPt(p)) m.waypoints.push({ ...p, name: name || undefined, desc: props.desc || props.description || undefined }); break; }
      case 'MultiPoint': g.coordinates.forEach((c) => { const p = pt(c); if (validPt(p)) m.waypoints.push({ ...p, name: name || undefined }); }); break;
      case 'LineString': { const s = line(g.coordinates, times, hrs); if (s.length) m.tracks.push({ name, segments: [s] }); break; }
      case 'MultiLineString': { const segs = g.coordinates.map((c, i) => line(c, times && Array.isArray(times[0]) ? times[i] : null, hrs && Array.isArray(hrs[0]) ? hrs[i] : null)).filter((s) => s.length); if (segs.length) m.tracks.push({ name, segments: segs }); break; }
      case 'Polygon': g.coordinates.slice(0, 1).forEach((c) => { const s = line(c); if (s.length) m.routes.push({ name, points: s }); }); break;
      case 'MultiPolygon': g.coordinates.forEach((poly) => { const s = line(poly[0] || []); if (s.length) m.routes.push({ name, points: s }); }); break;
      case 'GeometryCollection': (g.geometries || []).forEach((x) => geom(x, props)); break;
      default:
    }
  };
  if (!obj || typeof obj !== 'object') throw new Error('This is not a GeoJSON file.');
  if (obj.type === 'FeatureCollection') (obj.features || []).forEach((f) => geom(f.geometry, f.properties || {}));
  else if (obj.type === 'Feature') geom(obj.geometry, obj.properties || {});
  else if (obj.type) geom(obj, {});
  else throw new Error('This is not a GeoJSON file.');
  return m;
}
/** rows: array of arrays with a header row. */
export function readCsvRows(rows) {
  if (rows.length < 2) throw new Error('The CSV file has no data rows.');
  const H = rows[0].map((x) => String(x).trim().toLowerCase());
  const col = (...re) => H.findIndex((h) => re.some((r) => r.test(h)));
  const iLat = col(/^lat(itude)?(_deg(rees)?)?$/, /^y$/); const iLon = col(/^(lon|lng|long)(gitude)?(_deg(rees)?)?$/, /^longitude$/, /^x$/);
  if (iLat < 0 || iLon < 0) throw new Error('The CSV needs columns named latitude and longitude (or lat / lon).');
  const iEle = col(/^(ele|elevation|alt|altitude)(.*m.*)?$/); const iTime = col(/^(time|timestamp|date|datetime|utc)$/, /time/); const iName = col(/^(name|title|label)$/); const iHr = col(/^(hr|heart ?rate)/); const iType = col(/^type$/);
  const m = emptyModel('');
  const pts = [];
  for (const r of rows.slice(1)) {
    const p = { lat: num(r[iLat]), lon: num(r[iLon]) };
    if (!validPt(p)) continue;
    if (iEle >= 0 && num(r[iEle]) !== undefined) p.ele = num(r[iEle]);
    if (iTime >= 0 && r[iTime]) { const raw = String(r[iTime]).trim(); const t = /^\d{10}$/.test(raw) ? +raw * 1000 : /^\d{13}$/.test(raw) ? +raw : Date.parse(raw); if (!Number.isNaN(t)) p.time = t; }
    if (iHr >= 0 && num(r[iHr]) !== undefined) p.hr = num(r[iHr]);
    if (iName >= 0 && r[iName]) p.name = String(r[iName]).trim();
    if (iType >= 0 && /way|wpt|poi/i.test(r[iType])) m.waypoints.push(p); else pts.push(p);
  }
  if (pts.length) m.tracks.push({ name: '', segments: [pts] });
  return m;
}

/* ---------------- Writers ---------------- */
const x = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f6 = (n) => (+n.toFixed(7)).toString();
const iso = (ms) => new Date(ms).toISOString().replace(/\.000Z$/, 'Z');
export function writeGpx(m, { creator = 'OneForAll' } = {}) {
  const ptXml = (tag, p, ind) => {
    let s = `${ind}<${tag} lat="${f6(p.lat)}" lon="${f6(p.lon)}">`;
    const inner = [];
    if (p.ele !== undefined) inner.push(`<ele>${+p.ele.toFixed(2)}</ele>`);
    if (p.time !== undefined) inner.push(`<time>${iso(p.time)}</time>`);
    if (p.name) inner.push(`<name>${x(p.name)}</name>`);
    if (p.desc) inner.push(`<desc>${x(p.desc)}</desc>`);
    const ext = [];
    if (p.temp !== undefined) ext.push(`<gpxtpx:atemp>${p.temp}</gpxtpx:atemp>`);
    if (p.hr !== undefined) ext.push(`<gpxtpx:hr>${Math.round(p.hr)}</gpxtpx:hr>`);
    if (p.cad !== undefined) ext.push(`<gpxtpx:cad>${Math.round(p.cad)}</gpxtpx:cad>`);
    if (ext.length || p.power !== undefined) inner.push(`<extensions>${p.power !== undefined ? `<power>${Math.round(p.power)}</power>` : ''}${ext.length ? `<gpxtpx:TrackPointExtension>${ext.join('')}</gpxtpx:TrackPointExtension>` : ''}</extensions>`);
    s += inner.join('') + `</${tag}>`;
    return s;
  };
  const L = ['<?xml version="1.0" encoding="UTF-8"?>',
    `<gpx version="1.1" creator="${x(creator)}" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">`];
  const firstTime = allPoints(m).find((p) => p.time !== undefined);
  L.push(`  <metadata>${m.name ? `<name>${x(m.name)}</name>` : ''}${firstTime ? `<time>${iso(firstTime.time)}</time>` : ''}</metadata>`);
  for (const w of m.waypoints) L.push(ptXml('wpt', w, '  '));
  for (const r of m.routes) { L.push('  <rte>', r.name ? `    <name>${x(r.name)}</name>` : '', ...r.points.map((p) => ptXml('rtept', p, '    ')), '  </rte>'); }
  for (const t of m.tracks) { L.push('  <trk>', t.name ? `    <name>${x(t.name)}</name>` : ''); for (const s of t.segments) L.push('    <trkseg>', ...s.map((p) => ptXml('trkpt', p, '      ')), '    </trkseg>'); L.push('  </trk>'); }
  L.push('</gpx>');
  return L.filter((l) => l !== '').join('\n') + '\n';
}
export function writeKml(m) {
  const c = (p) => `${f6(p.lon)},${f6(p.lat)}${p.ele !== undefined ? `,${+p.ele.toFixed(2)}` : ''}`;
  const L = ['<?xml version="1.0" encoding="UTF-8"?>', '<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2">', '<Document>', `  <name>${x(m.name || 'GPS data')}</name>`,
    '  <Style id="line"><LineStyle><color>ff0000ff</color><width>4</width></LineStyle></Style>'];
  for (const w of m.waypoints) L.push(`  <Placemark>${w.name ? `<name>${x(w.name)}</name>` : ''}${w.desc ? `<description>${x(w.desc)}</description>` : ''}${w.time !== undefined ? `<TimeStamp><when>${iso(w.time)}</when></TimeStamp>` : ''}<Point><coordinates>${c(w)}</coordinates></Point></Placemark>`);
  const line = (name, pts) => {
    const timed = pts.length && pts.every((p) => p.time !== undefined);
    L.push(`  <Placemark>${name ? `<name>${x(name)}</name>` : ''}<styleUrl>#line</styleUrl>`);
    if (timed) L.push('    <gx:Track><altitudeMode>clampToGround</altitudeMode>', ...pts.map((p) => `      <when>${iso(p.time)}</when>`), ...pts.map((p) => `      <gx:coord>${f6(p.lon)} ${f6(p.lat)} ${p.ele !== undefined ? +p.ele.toFixed(2) : 0}</gx:coord>`), '    </gx:Track>');
    else L.push(`    <LineString><tessellate>1</tessellate><coordinates>${pts.map(c).join(' ')}</coordinates></LineString>`);
    L.push('  </Placemark>');
  };
  for (const t of m.tracks) t.segments.forEach((s, i) => line(t.segments.length > 1 ? `${t.name || 'Track'} (${i + 1})` : t.name, s));
  for (const r of m.routes) line(r.name, r.points.map((p) => ({ ...p, time: undefined })));
  L.push('</Document>', '</kml>');
  return L.join('\n') + '\n';
}
export function writeGeoJson(m) {
  const c = (p) => (p.ele !== undefined ? [+f6(p.lon), +f6(p.lat), +p.ele.toFixed(2)] : [+f6(p.lon), +f6(p.lat)]);
  const features = [];
  for (const w of m.waypoints) features.push({ type: 'Feature', properties: { ...(w.name ? { name: w.name } : {}), ...(w.desc ? { desc: w.desc } : {}), ...(w.time !== undefined ? { time: iso(w.time) } : {}) }, geometry: { type: 'Point', coordinates: c(w) } });
  for (const t of m.tracks) {
    const timed = t.segments.every((s) => s.every((p) => p.time !== undefined));
    const hr = t.segments.some((s) => s.some((p) => p.hr !== undefined));
    const multi = t.segments.length > 1;
    const props = { ...(t.name ? { name: t.name } : {}) };
    if (timed) props.coordTimes = multi ? t.segments.map((s) => s.map((p) => iso(p.time))) : t.segments[0].map((p) => iso(p.time));
    if (hr) props.heartRates = multi ? t.segments.map((s) => s.map((p) => p.hr ?? null)) : t.segments[0].map((p) => p.hr ?? null);
    features.push({ type: 'Feature', properties: props, geometry: multi ? { type: 'MultiLineString', coordinates: t.segments.map((s) => s.map(c)) } : { type: 'LineString', coordinates: t.segments[0].map(c) } });
  }
  for (const r of m.routes) features.push({ type: 'Feature', properties: { ...(r.name ? { name: r.name } : {}), kind: 'route' }, geometry: { type: 'LineString', coordinates: r.points.map(c) } });
  return JSON.stringify({ type: 'FeatureCollection', ...(m.name ? { name: m.name } : {}), features }, null, 1);
}
export function toCsvRows(m) {
  const rows = [['type', 'track', 'segment', 'latitude', 'longitude', 'elevation_m', 'time', 'distance_m', 'heart_rate', 'cadence', 'name']];
  for (const w of m.waypoints) rows.push(['waypoint', '', '', f6(w.lat), f6(w.lon), w.ele ?? '', w.time !== undefined ? iso(w.time) : '', '', '', '', w.name || '']);
  m.tracks.forEach((t, ti) => { let dist = 0; t.segments.forEach((s, si) => s.forEach((p, i) => { if (i) dist += haversine(s[i - 1], p); rows.push(['track', t.name || ti + 1, si + 1, f6(p.lat), f6(p.lon), p.ele ?? '', p.time !== undefined ? iso(p.time) : '', dist.toFixed(1), p.hr ?? '', p.cad ?? '', '']); })); });
  m.routes.forEach((r, ri) => { let dist = 0; r.points.forEach((p, i) => { if (i) dist += haversine(r.points[i - 1], p); rows.push(['route', r.name || ri + 1, 1, f6(p.lat), f6(p.lon), p.ele ?? '', '', dist.toFixed(1), '', '', p.name || '']); }); });
  return rows;
}

/* ---------------- Statistics ---------------- */
export const allSegments = (m) => [...m.tracks.flatMap((t) => t.segments), ...m.routes.map((r) => r.points)];
export const allPoints = (m) => [...m.waypoints, ...allSegments(m).flat()];
function smooth(vals, win) {
  const out = new Array(vals.length); const half = Math.floor(win / 2);
  for (let i = 0; i < vals.length; i++) { let s = 0; let n = 0; for (let j = Math.max(0, i - half); j <= Math.min(vals.length - 1, i + half); j++) { s += vals[j]; n++; } out[i] = s / n; }
  return out;
}
/** Ascent/descent with a moving average and a hysteresis threshold so GPS noise is not counted as climbing. */
export function climb(eles, { window = 5, threshold = 3 } = {}) {
  if (eles.length < 2) return { up: 0, down: 0 };
  const s = eles.length >= window ? smooth(eles, window) : eles;
  let up = 0; let down = 0; let ref = s[0];
  for (let i = 1; i < s.length; i++) { const d = s[i] - ref; if (d >= threshold) { up += d; ref = s[i]; } else if (d <= -threshold) { down -= d; ref = s[i]; } }
  return { up, down };
}
export function stats(m) {
  const segs = allSegments(m).filter((s) => s.length);
  let distance = 0; let duration = 0; let moving = 0; let up = 0; let down = 0; let maxSpeed = 0; let hrSum = 0; let hrN = 0; let cadSum = 0; let cadN = 0;
  let minEle = Infinity; let maxEle = -Infinity; let start; let end; let points = 0;
  const b = { minLat: 90, maxLat: -90, minLon: 180, maxLon: -180 };
  // Distance, time and climb describe what was recorded: when a file has both tracks and planned routes, routes are
  // counted as points only, otherwise the plan would be added on top of the activity.
  const hasTrack = m.tracks.some((t) => t.segments.some((g) => g.length > 1));
  const routeSegs = new Set(hasTrack ? m.routes.map((r) => r.points) : []);
  for (const s of segs) {
    points += s.length;
    if (routeSegs.has(s)) { for (const p of s) { if (p.lat < b.minLat) b.minLat = p.lat; if (p.lat > b.maxLat) b.maxLat = p.lat; if (p.lon < b.minLon) b.minLon = p.lon; if (p.lon > b.maxLon) b.maxLon = p.lon; } continue; }
    const eles = s.filter((p) => p.ele !== undefined).map((p) => p.ele);
    if (eles.length > 1) { const c = climb(eles); up += c.up; down += c.down; }
    const speeds = [];
    for (let i = 0; i < s.length; i++) {
      const p = s[i];
      if (p.lat < b.minLat) b.minLat = p.lat; if (p.lat > b.maxLat) b.maxLat = p.lat; if (p.lon < b.minLon) b.minLon = p.lon; if (p.lon > b.maxLon) b.maxLon = p.lon;
      if (p.ele !== undefined) { if (p.ele < minEle) minEle = p.ele; if (p.ele > maxEle) maxEle = p.ele; }
      if (p.hr !== undefined) { hrSum += p.hr; hrN++; }
      if (p.cad !== undefined) { cadSum += p.cad; cadN++; }
      if (p.time !== undefined) { if (start === undefined || p.time < start) start = p.time; if (end === undefined || p.time > end) end = p.time; }
      if (!i) continue;
      const d = haversine(s[i - 1], p); distance += d;
      if (p.time !== undefined && s[i - 1].time !== undefined) {
        const dt = (p.time - s[i - 1].time) / 1000;
        if (dt > 0) { duration += dt; const v = d / dt; if (v > 0.5 && dt < 300) moving += dt; speeds.push(v); }
      }
    }
    if (speeds.length) { const sm = speeds.length >= 5 ? smooth(speeds, 5) : speeds; for (const v of sm) if (v > maxSpeed && v < 150) maxSpeed = v; }
  }
  for (const w of m.waypoints) { if (w.lat < b.minLat) b.minLat = w.lat; if (w.lat > b.maxLat) b.maxLat = w.lat; if (w.lon < b.minLon) b.minLon = w.lon; if (w.lon > b.maxLon) b.maxLon = w.lon; }
  return { distance, duration, moving, up, down, maxSpeed, avgSpeed: duration ? distance / duration : 0, movingSpeed: moving ? distance / moving : 0, minEle: Number.isFinite(minEle) ? minEle : null, maxEle: Number.isFinite(maxEle) ? maxEle : null,
    start, end, points, segments: segs.length, waypoints: m.waypoints.length, avgHr: hrN ? hrSum / hrN : null, avgCad: cadN ? cadSum / cadN : null, bounds: points || m.waypoints.length ? b : null };
}

/* ---------------- Operations ---------------- */
/** Douglas-Peucker with a tolerance in metres (local equirectangular projection). */
export function simplifySegment(seg, tol) {
  if (seg.length < 3 || !(tol > 0)) return seg;
  const lat0 = rad(seg[0].lat);
  const xy = seg.map((p) => [rad(p.lon) * Math.cos(lat0) * R, rad(p.lat) * R]);
  const keep = new Uint8Array(seg.length); keep[0] = 1; keep[seg.length - 1] = 1;
  const stack = [[0, seg.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = xy[a]; const [bx, by] = xy[b];
    const dx = bx - ax; const dy = by - ay; const len2 = dx * dx + dy * dy;
    let best = -1; let bestD = 0;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = xy[i];
      let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d > bestD) { bestD = d; best = i; }
    }
    if (best >= 0 && bestD > tol) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return seg.filter((_, i) => keep[i]);
}
const clonePt = (p) => ({ ...p });
export function applyOps(m, o = {}) {
  let out = { name: m.name, waypoints: m.waypoints.map(clonePt), routes: m.routes.map((r) => ({ name: r.name, points: r.points.map(clonePt) })), tracks: m.tracks.map((t) => ({ name: t.name, segments: t.segments.map((s) => s.map(clonePt)) })) };
  if (o.merge && out.tracks.length) {
    let segs = out.tracks.flatMap((t) => t.segments);
    if (segs.every((s) => s[0].time !== undefined)) segs = segs.sort((a, b) => a[0].time - b[0].time);
    out.tracks = [{ name: out.name || out.tracks[0].name || 'Merged track', segments: o.merge === 'single' ? [segs.flat()] : segs }];
  }
  if (o.splitGapMin > 0) {
    for (const t of out.tracks) {
      const segs = [];
      for (const s of t.segments) { let cur = [s[0]]; for (let i = 1; i < s.length; i++) { if (s[i].time !== undefined && s[i - 1].time !== undefined && s[i].time - s[i - 1].time > o.splitGapMin * 60000) { segs.push(cur); cur = []; } cur.push(s[i]); } segs.push(cur); }
      t.segments = segs.filter((s) => s.length);
    }
  }
  if (o.simplify > 0) { for (const t of out.tracks) t.segments = t.segments.map((s) => simplifySegment(s, o.simplify)); for (const r of out.routes) r.points = simplifySegment(r.points, o.simplify); }
  if (o.reverse) {
    for (const t of out.tracks) {
      t.segments = t.segments.reverse().map((s) => { const times = s.map((p) => p.time); const rev = s.reverse(); rev.forEach((p, i) => { if (times[i] !== undefined) p.time = times[i]; else delete p.time; }); return rev; });
    }
    for (const r of out.routes) r.points.reverse();
    out.tracks.reverse();
  }
  const each = (fn) => { out.waypoints.forEach(fn); out.routes.forEach((r) => r.points.forEach(fn)); out.tracks.forEach((t) => t.segments.forEach((s) => s.forEach(fn))); };
  if (o.stripTime) each((p) => { delete p.time; });
  if (o.stripSensors) each((p) => { delete p.hr; delete p.cad; delete p.temp; delete p.power; });
  if (o.stripEle) each((p) => { delete p.ele; });
  if (o.dropWaypoints) out.waypoints = [];
  if (o.name) out.name = o.name;
  return out;
}
/** One model per track (for "split into separate files"). */
export function splitTracks(m) {
  const parts = [];
  m.tracks.forEach((t, i) => parts.push({ name: t.name || `${m.name || 'track'} ${i + 1}`, tracks: [t], routes: [], waypoints: [] }));
  m.routes.forEach((r, i) => parts.push({ name: r.name || `route ${i + 1}`, tracks: [], routes: [r], waypoints: [] }));
  if (parts.length && m.waypoints.length) parts[0].waypoints = m.waypoints;
  return parts;
}
export function mergeModels(models) {
  const out = emptyModel(models.length === 1 ? models[0].name : '');
  for (const m of models) { out.tracks.push(...m.tracks); out.routes.push(...m.routes); out.waypoints.push(...m.waypoints); }
  return out;
}
