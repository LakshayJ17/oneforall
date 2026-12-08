// GPX / KML / KMZ / GeoJSON / CSV / TCX converter with a route preview (drawn locally, no map tiles), elevation profile and statistics.
import { h, field, select, checkbox, slider, numberInput, button, dropzone, results, createStatus, errorMessage, presetStore, formatBytes, uniqueNamer } from '../../ui.js';
import { readGpx, readKml, readTcx, readGeoJson, readCsvRows, writeGpx, writeKml, writeGeoJson, toCsvRows, stats, applyOps, splitTracks, mergeModels, allSegments, haversine } from './_files-gps.js';
import { detectEncoding, parseCsv, toCsv, statGrid, presetTo, safeName, put } from './_files-common.js';
import { openZip } from './_docs2-common.js';

const ACCEPT = '.gpx,.kml,.kmz,.geojson,.json,.csv,.tcx,application/gpx+xml,application/vnd.google-earth.kml+xml,application/vnd.google-earth.kmz,application/geo+json';
const xml = (text, label) => { const d = new DOMParser().parseFromString(text, 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw new Error(`${label} is not valid XML and could not be read.`); return d; };

async function readFile(file) {
  const name = file.name.toLowerCase();
  let text;
  if (name.endsWith('.kmz') || new Uint8Array(await file.slice(0, 2).arrayBuffer())[0] === 0x50) {
    const zip = await openZip(file, file.name);
    const kml = Object.keys(zip.files).filter((k) => /\.kml$/i.test(k)).sort((a, b) => (a === 'doc.kml' ? -1 : b === 'doc.kml' ? 1 : a.length - b.length))[0];
    if (!kml) throw new Error(`"${file.name}" does not contain a KML document.`);
    text = await zip.file(kml).async('string');
    return readKml(xml(text, file.name));
  }
  text = detectEncoding(new Uint8Array(await file.arrayBuffer())).text;
  const headTxt = text.slice(0, 2000);
  let m;
  if (/<gpx[\s>]/i.test(headTxt)) m = readGpx(xml(text, file.name));
  else if (/<kml[\s>]/i.test(headTxt) || /<Placemark/i.test(headTxt)) m = readKml(xml(text, file.name));
  else if (/<TrainingCenterDatabase/i.test(headTxt)) m = readTcx(xml(text, file.name));
  else if (/^\s*[{[]/.test(headTxt)) { let obj; try { obj = JSON.parse(text); } catch (e) { throw new Error(`"${file.name}" is not valid JSON (${e.message}).`); } m = readGeoJson(obj); }
  else if (/\.csv$|\.tsv$|\.txt$/.test(name) || /lat/i.test(headTxt.split('\n')[0])) m = readCsvRows(parseCsv(text));
  else throw new Error(`"${file.name}" is not a GPX, KML, KMZ, GeoJSON, TCX or CSV file.`);
  if (!m.name) m.name = file.name.replace(/\.[^.]+$/, '');
  if (!m.tracks.length && !m.routes.length && !m.waypoints.length) throw new Error(`"${file.name}" contains no tracks, routes or waypoints.`);
  return m;
}

const fmtDist = (mtr, imp) => (imp ? `${(mtr / 1609.344).toFixed(2)} mi` : mtr >= 1000 ? `${(mtr / 1000).toFixed(2)} km` : `${Math.round(mtr)} m`);
const fmtEle = (mtr, imp) => (imp ? `${Math.round(mtr * 3.28084).toLocaleString()} ft` : `${Math.round(mtr).toLocaleString()} m`);
const fmtDur = (s) => { s = Math.round(s); const hh = Math.floor(s / 3600); const mm = Math.floor((s % 3600) / 60); return hh ? `${hh} h ${String(mm).padStart(2, '0')} min` : `${mm} min ${String(s % 60).padStart(2, '0')} s`; };
const fmtSpeed = (v, imp) => (imp ? `${(v * 2.236936).toFixed(1)} mph` : `${(v * 3.6).toFixed(1)} km/h`);
const fmtPace = (v, imp) => { if (!v) return '-'; const sec = (imp ? 1609.344 : 1000) / v; return `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')} /${imp ? 'mi' : 'km'}`; };

function cssVar(el, name, fallback) { const v = getComputedStyle(el).getPropertyValue(name).trim(); return v || fallback; }

function drawMap(canvas, m) {
  const st = stats(m); const b = st.bounds;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.clientWidth || 600; const H = Math.round(W * 0.6);
  canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = `${H}px`;
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  if (!b) return;
  const brand = cssVar(canvas, '--brand', '#4f46e5'); const ok = cssVar(canvas, '--ok', '#2f9e44'); const err = cssVar(canvas, '--err', '#e03131'); const dim = cssVar(canvas, '--text-3', '#888'); const border = cssVar(canvas, '--border', '#ddd');
  const midLat = (b.minLat + b.maxLat) / 2; const kx = Math.cos((midLat * Math.PI) / 180) || 1e-6;
  const spanX = Math.max(1e-9, (b.maxLon - b.minLon) * kx); const spanY = Math.max(1e-9, b.maxLat - b.minLat);
  const pad = 24; const sc = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY);
  const ox = (W - spanX * sc) / 2; const oy = (H - spanY * sc) / 2;
  const X = (p) => ox + (p.lon - b.minLon) * kx * sc; const Y = (p) => H - oy - (p.lat - b.minLat) * sc;
  // light grid
  ctx.strokeStyle = border; ctx.lineWidth = 1; ctx.beginPath();
  for (let i = 1; i < 6; i++) { ctx.moveTo((W / 6) * i, 0); ctx.lineTo((W / 6) * i, H); } for (let i = 1; i < 4; i++) { ctx.moveTo(0, (H / 4) * i); ctx.lineTo(W, (H / 4) * i); } ctx.stroke();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const line = (pts, dash) => { if (!pts.length) return; ctx.beginPath(); ctx.setLineDash(dash || []); ctx.moveTo(X(pts[0]), Y(pts[0])); for (let i = 1; i < pts.length; i++) ctx.lineTo(X(pts[i]), Y(pts[i])); ctx.stroke(); ctx.setLineDash([]); };
  ctx.strokeStyle = brand; ctx.lineWidth = 2.5;
  for (const t of m.tracks) for (const s of t.segments) line(s);
  for (const r of m.routes) line(r.points, [6, 4]);
  const dot = (p, color, r = 5) => { ctx.beginPath(); ctx.fillStyle = color; ctx.arc(X(p), Y(p), r, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = cssVar(canvas, '--bg', '#fff'); ctx.stroke(); };
  for (const w of m.waypoints.slice(0, 500)) dot(w, dim, 3.5);
  const segs = allSegments(m).filter((s) => s.length);
  if (segs.length) { dot(segs[0][0], ok); const last = segs[segs.length - 1]; dot(last[last.length - 1], err); }
  // scale bar
  const mPerPx = haversine({ lat: midLat, lon: b.minLon }, { lat: midLat, lon: b.minLon + 1 }) / (kx * sc); // metres per degree of longitude ÷ pixels per degree
  if (Number.isFinite(mPerPx) && mPerPx > 0) {
    const target = mPerPx * 110; const pow = 10 ** Math.floor(Math.log10(target)); const nice = [1, 2, 5, 10].map((k) => k * pow).filter((v) => v <= target).pop() || pow;
    const px = nice / mPerPx; ctx.strokeStyle = dim; ctx.fillStyle = dim; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(12, H - 12); ctx.lineTo(12 + px, H - 12); ctx.stroke();
    ctx.font = '11px sans-serif'; ctx.fillText(nice >= 1000 ? `${nice / 1000} km` : `${nice} m`, 12, H - 18);
  }
}

function drawProfile(canvas, m) {
  const segs = allSegments(m).filter((s) => s.some((p) => p.ele !== undefined));
  const pts = []; let d = 0;
  for (const s of segs) for (let i = 0; i < s.length; i++) { if (i) d += haversine(s[i - 1], s[i]); if (s[i].ele !== undefined) pts.push([d, s[i].ele]); }
  if (pts.length < 2) { canvas.hidden = true; return false; }
  canvas.hidden = false;
  const dpr = Math.min(2, window.devicePixelRatio || 1); const W = canvas.clientWidth || 600; const H = 140;
  canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = `${H}px`;
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  const brand = cssVar(canvas, '--brand', '#4f46e5'); const dim = cssVar(canvas, '--text-3', '#888');
  const maxD = pts[pts.length - 1][0] || 1; let lo = Infinity; let hi = -Infinity; for (const [, e] of pts) { if (e < lo) lo = e; if (e > hi) hi = e; }
  if (hi - lo < 10) { hi += 5; lo -= 5; }
  const L = 40; const B = 18; const T = 8;
  const X = (x) => L + (x / maxD) * (W - L - 8); const Y = (e) => T + (1 - (e - lo) / (hi - lo)) * (H - T - B);
  ctx.beginPath(); ctx.moveTo(X(pts[0][0]), Y(pts[0][1])); for (const [x, e] of pts) ctx.lineTo(X(x), Y(e));
  ctx.strokeStyle = brand; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.lineTo(X(maxD), H - B); ctx.lineTo(X(0), H - B); ctx.closePath(); ctx.globalAlpha = 0.18; ctx.fillStyle = brand; ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = dim; ctx.font = '11px sans-serif'; ctx.fillText(`${Math.round(hi)} m`, 2, T + 10); ctx.fillText(`${Math.round(lo)} m`, 2, H - B); ctx.fillText('0', L, H - 4); const end = maxD >= 1000 ? `${(maxD / 1000).toFixed(1)} km` : `${Math.round(maxD)} m`; ctx.fillText(end, W - 8 - ctx.measureText(end).width, H - 4);
  return true;
}

export async function mount(root) {
  const status = createStatus();
  const o = { to: presetTo(presetStore, ['gpx', 'kml', 'kmz', 'geojson', 'csv'], ''), merge: '', reverse: false, simplify: 0, splitGap: 0, stripTime: false, stripSensors: false, stripEle: false, perTrack: false, imperial: /-(US|LR|MM)$/.test(navigator.language || '') };
  let files = []; let source = null;
  const wrap = h('div', { class: 'fx-wrap' });
  root.append(wrap);
  const drop = dropzone({ accept: ACCEPT, multiple: true, label: 'Drop GPS files', hint: 'GPX, KML, KMZ, GeoJSON, TCX or CSV from Strava, Garmin, Google Earth, phones and GPS devices.', onFiles: add });
  const start = () => { files = []; source = null; status.clear(); put(wrap, drop, status.el); };

  async function add(fs) {
    status.busy('Reading...');
    const models = source ? [source] : []; const errs = [];
    for (const f of fs) { try { models.push(await readFile(f)); files.push(f); } catch (e) { errs.push(errorMessage(e)); } }
    if (!models.length) { put(wrap, drop, status.el); status.error(errs.join(' ')); return; }
    source = models.length === 1 ? models[0] : mergeModels(models);
    if (!o.to) o.to = /\.gpx$/i.test(files[0].name) ? 'kml' : 'gpx';
    render();
    if (errs.length) status.error(errs.join(' ')); else status.clear();
  }
  const current = () => applyOps(source, { merge: o.merge, reverse: o.reverse, simplify: o.simplify, splitGapMin: o.splitGap, stripTime: o.stripTime, stripSensors: o.stripSensors, stripEle: o.stripEle });

  function render() {
    const map = h('canvas', { class: 'fx-canvas', role: 'img', 'aria-label': 'Route preview' });
    const prof = h('canvas', { class: 'fx-canvas', role: 'img', 'aria-label': 'Elevation profile' });
    const statBox = h('div', {}); const out = h('div', {}); const infoLine = h('p', { class: 'small muted' });
    const refresh = () => {
      const m = current(); const s = stats(m); const imp = o.imperial;
      drawMap(map, m); drawProfile(prof, m);
      put(statBox, statGrid([
        ['Distance', fmtDist(s.distance, imp)],
        s.duration ? ['Total time', fmtDur(s.duration)] : null, s.moving ? ['Moving time', fmtDur(s.moving)] : null,
        s.movingSpeed ? ['Avg moving speed', fmtSpeed(s.movingSpeed, imp)] : null, s.movingSpeed ? ['Avg pace', fmtPace(s.movingSpeed, imp)] : null, s.maxSpeed ? ['Max speed', fmtSpeed(s.maxSpeed, imp)] : null,
        s.maxEle != null ? ['Ascent', fmtEle(s.up, imp)] : null, s.maxEle != null ? ['Descent', fmtEle(s.down, imp)] : null, s.maxEle != null ? ['Elevation range', `${fmtEle(s.minEle, imp)} - ${fmtEle(s.maxEle, imp)}`] : null,
        s.avgHr ? ['Avg heart rate', `${Math.round(s.avgHr)} bpm`] : null,
        ['Points', s.points.toLocaleString()], ['Tracks / routes', `${m.tracks.length} / ${m.routes.length}`], s.waypoints ? ['Waypoints', s.waypoints.toLocaleString()] : null]));
      infoLine.textContent = s.start !== undefined ? `Recorded ${new Date(s.start).toLocaleString()}${s.end ? ` - ${new Date(s.end).toLocaleTimeString()}` : ''}. Green dot = start, red dot = finish. The preview is drawn on your device without map tiles.` : 'Green dot = start, red dot = finish. The preview is drawn on your device without map tiles.';
    };
    const convert = async () => {
      out.replaceChildren(); status.busy('Converting...');
      try {
        const m = current();
        const parts = o.perTrack ? splitTracks(m) : [m];
        if (!parts.length) throw new Error('There is nothing to export.');
        const base = files.length === 1 ? files[0].name.replace(/\.[^.]+$/, '') : (m.name || 'gps-data');
        const items = []; const uniq = uniqueNamer();
        for (const [i, p] of parts.entries()) {
          const nm = o.perTrack ? safeName(p.name || `${base}-${i + 1}`, `track-${i + 1}`) : base;
          let blob;
          if (o.to === 'gpx') blob = new Blob([writeGpx(p)], { type: 'application/gpx+xml' });
          else if (o.to === 'kml') blob = new Blob([writeKml(p)], { type: 'application/vnd.google-earth.kml+xml' });
          else if (o.to === 'kmz') { const { default: JSZip } = await import('jszip'); const z = new JSZip(); z.file('doc.kml', writeKml(p)); blob = new Blob([await z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })], { type: 'application/vnd.google-earth.kmz' }); }
          else if (o.to === 'geojson') blob = new Blob([writeGeoJson(p)], { type: 'application/geo+json' });
          else blob = new Blob(['﻿', toCsv(toCsvRows(p))], { type: 'text/csv;charset=utf-8' });
          const st = stats(p);
          items.push({ name: uniq(`${nm}.${o.to}`), blob, note: `${fmtDist(st.distance, o.imperial)} · ${st.points.toLocaleString()} points` });
        }
        status.clear();
        put(out, results(items, { zipName: `${base}-${o.to}.zip` }));
      } catch (e) { status.error(errorMessage(e)); }
    };
    const multi = source.tracks.length + source.routes.length > 1;
    put(wrap, 
      h('div', { class: 'fx-panel fx-row' }, h('div', { class: 'fx-grow' }, h('strong', {}, files.length === 1 ? files[0].name : `${files.length} files`), ` · ${formatBytes(files.reduce((s, f) => s + f.size, 0))}`),
        button('Start over', start, { variant: 'ghost', iconName: 'RotateCcw' })),
      h('div', { class: 'fx-cols' },
        h('div', { class: 'stack' }, map, prof, infoLine, statBox),
        h('div', { class: 'fx-panel stack' },
          field('Convert to', select([['gpx', 'GPX'], ['kml', 'KML (Google Earth)'], ['kmz', 'KMZ (zipped KML)'], ['geojson', 'GeoJSON'], ['csv', 'CSV (spreadsheet)']], o.to, (v) => { o.to = v; })),
          multi ? field('Several tracks', select([['', 'Keep them separate'], ['segments', 'Merge into one track (keep segments)'], ['single', 'Join into one continuous track']], o.merge, (v) => { o.merge = v; refresh(); })) : null,
          multi ? checkbox('Save each track as its own file', o.perTrack, (v) => { o.perTrack = v; }) : null,
          field('Simplify (remove points)', slider(o.simplify, { min: 0, max: 100, step: 1, format: (v) => (v ? `${v} m tolerance` : 'Off'), onChange: (v) => { o.simplify = v; refresh(); } })),
          field('Split at pauses longer than (minutes)', numberInput(o.splitGap, { min: 0, step: 1, onChange: (v) => { o.splitGap = v > 0 ? v : 0; refresh(); } }), '0 = do not split'),
          checkbox('Reverse the route direction', o.reverse, (v) => { o.reverse = v; refresh(); }),
          checkbox('Remove timestamps (privacy)', o.stripTime, (v) => { o.stripTime = v; refresh(); }),
          checkbox('Remove heart rate, cadence and power', o.stripSensors, (v) => { o.stripSensors = v; refresh(); }),
          checkbox('Remove elevation', o.stripEle, (v) => { o.stripEle = v; refresh(); }),
          checkbox('Show miles and feet', o.imperial, (v) => { o.imperial = v; refresh(); }),
          dropzone({ accept: ACCEPT, multiple: true, compact: true, label: 'Add more files to merge', onFiles: add }),
          h('div', { class: 'run-row' }, button('Convert', convert, { iconName: 'Zap', class: 'btn btn-primary btn-lg' })), status.el)),
      out);
    refresh();
    const ro = new ResizeObserver(() => { if (map.isConnected) { const m = current(); drawMap(map, m); drawProfile(prof, m); } });
    ro.observe(map);
  }
  start();
}
