// 02A · Reading condition files: CSV and GeoJSON. No DOM, no rendering.
// A file is read completely and checked before anything is offered for use: any error rejects the whole
// file, and the errors are returned line by line. Nothing is guessed: not the coordinate system, not the
// units, not what an unknown column means. Points stay points; they are never spread over an area here.
import { SOIL_INPUTS } from './workspace.js';
import { validateMP, toMP } from './geomops.js';

const FIELD_KEYS = new Map(SOIL_INPUTS.map((s) => [s.key, s.layer]));
const EVIDENCE_KEYS = ['kind', 'date', 'method', 'source', 'observed_period', 'note'];
export const CSV_COLUMNS = ['extent_id', 'x', 'y', 'crs', ...FIELD_KEYS.keys(), ...EVIDENCE_KEYS];
const HINTS = { soil_depth_cm: 'use soil_depth_m (metres)', depth: 'use soil_depth_m (metres)', ph: 'use soil_ph', moisture: 'use soil_moisture (dry, moist or wet)', lat: 'use x, y with crs EPSG:4326 (x = longitude, y = latitude)', lon: 'use x, y with crs EPSG:4326', latitude: 'use x, y with crs EPSG:4326', longitude: 'use x, y with crs EPSG:4326', easting: 'use x with crs EPSG:26910', northing: 'use y with crs EPSG:26910' };
export const CRS_OPTIONS = [['local', 'Local metres (UBC-MM-LOCAL-2026)'], ['EPSG:26910', 'UTM 10N metres (EPSG:26910)'], ['EPSG:4326', 'Longitude, latitude (EPSG:4326)']];

// ---------------------------------------------------------------- coordinate systems
export function normalCrs(name) {
  if (name === null || name === undefined) return null; const s = String(name).trim().toLowerCase().replace(/\s+/g, '');
  if (!s) return null;
  if (s === 'local' || s.includes('ubc-mm-local')) return 'local';
  if (/(^|[:/])26910$/.test(s) || s.includes('epsg::26910')) return 'EPSG:26910';
  if (/(^|[:/])4326$/.test(s) || s.includes('epsg::4326') || s.endsWith('crs84')) return 'EPSG:4326';
  return 'unsupported:' + name;
}
// Transverse Mercator, UTM zone 10 north on GRS 80 (Krueger series to n^3: sub-millimetre inside the zone)
export function lonLatToUtm10(lon, lat) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, n = f / (2 - f), A = (a / (1 + n)) * (1 + (n * n) / 4 + n ** 4 / 64), al = [n / 2 - (2 * n * n) / 3 + (5 * n ** 3) / 16, (13 * n * n) / 48 - (3 * n ** 3) / 5, (61 * n ** 3) / 240];
  const ph = (lat * Math.PI) / 180, dl = ((lon + 123) * Math.PI) / 180, e = (2 * Math.sqrt(n)) / (1 + n), t = Math.sinh(Math.atanh(Math.sin(ph)) - e * Math.atanh(e * Math.sin(ph)));
  const xi = Math.atan2(t, Math.cos(dl)), eta = Math.atanh(Math.sin(dl) / Math.sqrt(1 + t * t)); let E = eta, N = xi;
  for (let j = 1; j <= 3; j++) { E += al[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta); N += al[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta); }
  return [500000 + k0 * A * E, k0 * A * N];
}
// -> function (x, y) => [local x, local y], or throws
export function toLocal(model, crs) {
  const o = model.doc.georef.origin || model.doc.georef.originEN;
  if (crs === 'local') return (x, y) => [x, y];
  if (crs === 'EPSG:26910') return (x, y) => [x - o[0], y - o[1]];
  if (crs === 'EPSG:4326') return (x, y) => { if (!(x >= -180 && x <= 180 && y >= -90 && y <= 90)) return [NaN, NaN]; const p = lonLatToUtm10(x, y); return [p[0] - o[0], p[1] - o[1]]; };
  throw new Error(crs ? `coordinate system "${String(crs).replace('unsupported:', '')}" is not supported; use local, EPSG:26910 or EPSG:4326` : 'the coordinate system is not stated; nothing is assumed about degrees or metres');
}
const CRS_NOTE = { 'EPSG:4326': 'Longitude and latitude are read on NAD83(CSRS); a WGS 84 / NAD83 difference of up to about 1.5 m is not corrected.' };

// ---------------------------------------------------------------- CSV
function parseCsv(text) {            // RFC 4180 fields with quotes; returns [{ line, cells }] and comment directives
  const rows = [], dir = {}; let i = 0, line = 1; const s = text.replace(/^﻿/, '');
  while (i < s.length) {
    const start = line; const cells = []; let cur = '', q = false, any = false;
    for (; i < s.length; i++) {
      const ch = s[i];
      if (q) { if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else { if (ch === '\n') line++; cur += ch; } continue; }
      if (ch === '"') { q = true; any = true; } else if (ch === ',') { cells.push(cur); cur = ''; any = true; } else if (ch === '\n') { i++; line++; break; } else if (ch !== '\r') { cur += ch; any = true; }
    }
    if (q) throw new Error(`line ${start}: a quoted field is not closed`);
    cells.push(cur);
    if (!any || cells.every((c) => !c.trim())) continue;
    if (cells[0].trim().startsWith('#')) { const m = cells.join(',').match(/^\s*#\s*([a-z_]+)\s*:\s*(.+?)\s*$/i); if (m) dir[m[1].toLowerCase()] = m[2]; continue; }
    rows.push({ line: start, cells: cells.map((c) => c.trim()) });
  }
  return { rows, dir };
}
function fieldsOf(get, errors, where) {
  const values = {}; for (const [key, layer] of FIELD_KEYS) { const v = get(key); if (v !== undefined && v !== null && String(v).trim() !== '') values[layer] = typeof v === 'string' ? v.trim() : v; }
  const kind = String(get('kind') || '').trim().toLowerCase() || 'observation';
  if (!['observation', 'measurement', 'assumption'].includes(kind)) errors.push({ line: where, message: `kind must be observation, measurement or assumption (got "${get('kind')}")` });
  const evidence = { kind, date: String(get('date') || '').trim(), method: get('method') || '', source: get('source') || '', observedPeriod: get('observed_period') || '' };
  return { values, evidence, note: get('note') || '' };
}
// options: { crs } chosen by the user when the file does not state one. -> { ok, errors, warnings, crs, areas: [draft], points: [{ x, y, values, evidence, line }] }
export function readConditionsCsv(text, model, options = {}) {
  const errors = [], warnings = [], areas = [], points = []; let parsed;
  try { parsed = parseCsv(String(text)); } catch (e) { return { ok: false, errors: [{ line: null, message: e.message }], warnings, areas, points }; }
  const { rows, dir } = parsed; if (rows.length < 2) return { ok: false, errors: [{ line: null, message: 'the file has no data rows (a header line and at least one row are needed)' }], warnings, areas, points };
  const head = rows[0].cells.map((c) => c.toLowerCase()), unknown = head.filter((c) => !CSV_COLUMNS.includes(c)), dup = head.filter((c, i) => head.indexOf(c) !== i);
  for (const c of unknown) errors.push({ line: rows[0].line, message: `unknown column "${c}"${HINTS[c] ? ': ' + HINTS[c] : ''}. Columns: ${CSV_COLUMNS.join(', ')}` });
  for (const c of new Set(dup)) errors.push({ line: rows[0].line, message: `column "${c}" appears twice` });
  if (!head.includes('extent_id') && !(head.includes('x') && head.includes('y'))) errors.push({ line: rows[0].line, message: 'the file needs an extent_id column, or x and y columns' });
  if (!head.some((c) => FIELD_KEYS.has(c))) errors.push({ line: rows[0].line, message: 'the file has no condition column (' + [...FIELD_KEYS.keys()].join(', ') + ')' });
  if (errors.length) return { ok: false, errors, warnings, areas, points };
  const fileCrs = normalCrs(dir.crs) || normalCrs(options.crs); let usedCrs = null;
  for (const r of rows.slice(1)) {
    if (r.cells.length !== head.length) { errors.push({ line: r.line, message: `${r.cells.length} fields, the header has ${head.length}` }); continue; }
    const get = (k) => { const i = head.indexOf(k); return i < 0 ? undefined : r.cells[i]; }, n0 = errors.length, f = fieldsOf(get, errors, r.line);
    const ext = get('extent_id') || '', xs = get('x') || '', ys = get('y') || '';
    if (ext && (xs || ys)) errors.push({ line: r.line, message: 'give either extent_id or x and y, not both' });
    else if (ext) { try { model.resolveCandidateIds(ext.split(/[;|\s]+/).filter(Boolean)); } catch (e) { errors.push({ line: r.line, message: e.message + ' (use ids such as cp.mm.04, lawn.mm.04, section.4 or all)' }); } }
    else if (xs && ys) {
      const crs = normalCrs(get('crs')) || fileCrs; let x = Number(xs), y = Number(ys);
      if (!Number.isFinite(x) || !Number.isFinite(y)) errors.push({ line: r.line, message: `x and y must be numbers (got "${xs}", "${ys}")` });
      else { try { [x, y] = toLocal(model, crs)(x, y); if (!Number.isFinite(x) || !Number.isFinite(y) || !model.inContext(x, y)) errors.push({ line: r.line, message: `the point (${xs}, ${ys}) in ${crs} lies outside the site model` }); else { usedCrs = crs; if (errors.length === n0) points.push({ x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, values: f.values, evidence: f.evidence, note: f.note, line: r.line, origin: 'csv' }); } } catch (e) { errors.push({ line: r.line, message: e.message + ' (add a line "# crs: local" or a crs column)' }); } }
      continue;
    } else errors.push({ line: r.line, message: 'the row has neither extent_id nor x and y' });
    if (errors.length === n0) areas.push({ values: f.values, evidence: f.evidence, note: f.note, extentIds: ext.split(/[;|\s]+/).filter(Boolean), origin: 'csv', line: r.line });
  }
  if (usedCrs && CRS_NOTE[usedCrs]) warnings.push(CRS_NOTE[usedCrs]);
  if (points.length) warnings.push(`${points.length} row(s) are point samples. They are kept as points and change no cell until you give each an area.`);
  return { ok: !errors.length, errors, warnings, crs: usedCrs, areas: errors.length ? [] : areas, points: errors.length ? [] : points };
}

// ---------------------------------------------------------------- GeoJSON (Polygon / MultiPolygon areas; Point samples)
const IGNORED_PROPS = new Set(['id', 'fid', 'name', 'label']);
export function readConditionsGeoJson(text, model, options = {}) {
  const errors = [], warnings = [], areas = [], points = []; let doc;
  try { doc = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { return { ok: false, errors: [{ line: null, message: 'not valid JSON: ' + e.message }], warnings, areas, points }; }
  const feats = doc && doc.type === 'FeatureCollection' ? doc.features : doc && doc.type === 'Feature' ? [doc] : null;
  if (!Array.isArray(feats) || !feats.length) return { ok: false, errors: [{ line: null, message: 'a GeoJSON FeatureCollection (or one Feature) with features is expected' }], warnings, areas, points };
  const stated = doc.crs && doc.crs.properties ? normalCrs(doc.crs.properties.name) : null, crs = stated || normalCrs(options.crs); let conv;
  try { conv = toLocal(model, crs); } catch (e) { return { ok: false, needsCrs: !crs, errors: [{ line: null, message: e.message + (crs ? '' : '. The file has no "crs" member: choose the coordinate system of the file.') }], warnings, areas, points }; }
  feats.forEach((f, i) => {
    const where = `feature ${i + 1}`, p = (f && f.properties) || {}, g = f && f.geometry, n0 = errors.length;
    const unknown = Object.keys(p).filter((k) => !FIELD_KEYS.has(k) && !EVIDENCE_KEYS.includes(k) && !IGNORED_PROPS.has(k));
    for (const k of unknown) errors.push({ line: where, message: `unknown property "${k}"${HINTS[k] ? ': ' + HINTS[k] : ''}` });
    const fl = fieldsOf((k) => p[k], errors, where);
    if (!Object.keys(fl.values).length) errors.push({ line: where, message: 'no condition property (' + [...FIELD_KEYS.keys()].join(', ') + ')' });
    if (!g || !['Polygon', 'MultiPolygon', 'Point'].includes(g.type)) { errors.push({ line: where, message: `geometry must be Polygon, MultiPolygon or Point (got ${g ? g.type : 'none'})` }); return; }
    if (g.type === 'Point') { const c = g.coordinates; if (!Array.isArray(c) || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) { errors.push({ line: where, message: 'the point has no coordinates' }); return; } const [x, y] = conv(c[0], c[1]); if (!Number.isFinite(x) || !model.inContext(x, y)) { errors.push({ line: where, message: `the point lies outside the site model (read as ${crs})` }); return; } if (errors.length === n0) points.push({ x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, values: fl.values, evidence: fl.evidence, note: fl.note, line: where, origin: 'geojson' }); return; }
    let mp; try { mp = toMP(g).map((poly) => poly.map((r) => r.map((q) => { const c = conv(q[0], q[1]); return [Math.round(c[0] * 1e6) / 1e6, Math.round(c[1] * 1e6) / 1e6]; }))); } catch { mp = null; }
    const v = validateMP(mp || []); if (!v.ok) { errors.push({ line: where, message: v.errors[0].message }); return; }
    if (!mp.every((poly) => poly[0].every((q) => model.inContext(q[0], q[1])))) { errors.push({ line: where, message: `the polygon reaches outside the site model (read as ${crs}); check the coordinate system` }); return; }
    if (errors.length === n0) areas.push({ values: fl.values, evidence: fl.evidence, note: fl.note, geometry: { type: 'MultiPolygon', coordinates: mp }, origin: 'geojson', line: where });
  });
  if (CRS_NOTE[crs]) warnings.push(CRS_NOTE[crs]);
  if (points.length) warnings.push(`${points.length} feature(s) are point samples. They are kept as points and change no cell until you give each an area.`);
  return { ok: !errors.length, errors, warnings, crs, areas: errors.length ? [] : areas, points: errors.length ? [] : points };
}

// bed outlines from GeoJSON (same coordinate rules): -> { ok, errors, crs, shapes: [{ name, geometry }] }
export function readBedsGeoJson(text, model, options = {}) {
  const errors = [], shapes = []; let doc;
  try { doc = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { return { ok: false, errors: [{ line: null, message: 'not valid JSON: ' + e.message }], shapes }; }
  const feats = doc && doc.type === 'FeatureCollection' ? doc.features : doc && doc.type === 'Feature' ? [doc] : doc && (doc.type === 'Polygon' || doc.type === 'MultiPolygon') ? [{ geometry: doc, properties: {} }] : null;
  if (!Array.isArray(feats) || !feats.length) return { ok: false, errors: [{ line: null, message: 'a GeoJSON FeatureCollection, Feature, Polygon or MultiPolygon is expected' }], shapes };
  const stated = doc.crs && doc.crs.properties ? normalCrs(doc.crs.properties.name) : null, crs = stated || normalCrs(options.crs); let conv;
  try { conv = toLocal(model, crs); } catch (e) { return { ok: false, needsCrs: !crs, errors: [{ line: null, message: e.message + (crs ? '' : '. The file has no "crs" member: choose the coordinate system of the file.') }], shapes }; }
  feats.forEach((f, i) => {
    const where = `feature ${i + 1}`, g = f && f.geometry; if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) { errors.push({ line: where, message: `geometry must be Polygon or MultiPolygon (got ${g ? g.type : 'none'})` }); return; }
    let mp; try { mp = toMP(g).map((poly) => poly.map((r) => r.map((q) => { const c = conv(q[0], q[1]); return [Math.round(c[0] * 1e6) / 1e6, Math.round(c[1] * 1e6) / 1e6]; }))); } catch { mp = null; }
    const v = validateMP(mp || []); if (!v.ok) { errors.push({ line: where, message: v.errors[0].message }); return; }
    if (!mp.every((poly) => poly[0].every((q) => model.inContext(q[0], q[1])))) { errors.push({ line: where, message: `the polygon reaches outside the site model (read as ${crs}); check the coordinate system` }); return; }
    shapes.push({ name: f.properties && typeof f.properties.name === 'string' ? f.properties.name.slice(0, 60) : null, geometry: { type: 'MultiPolygon', coordinates: mp } });
  });
  return { ok: !errors.length, errors, crs, shapes: errors.length ? [] : shapes };
}
