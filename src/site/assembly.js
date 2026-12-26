// R3.2 · SITE ASSEMBLY. Input drawings -> layers -> one Site Model. No DOM, no rendering.
//
// A designer brings the ground as CONTOURS (lines with a height) or as a MESH (a triangulated surface). Both go the same way:
//
//   read      the file into layers of entities, in the file's own units and coordinates         readInput()
//             a layer holds lines (with `closed`, a height, and a thickness `h` where the file gives one), faces, and
//             points (a point, a block reference, or a circle with its radius `r`): the last are read for a site
//             drawing (src/site/sitebuild.js: buildings, paths, lawns, beds, trees) and are not terrain
//   recognise what each layer is, from its name and what it holds; the designer can change it   recognise()
//   unify     units and coordinate system into the site frame (local metres, z up)              frameGuess(), toSite()
//   build     one terrain surface on the lattice of the site model                              assembleTerrain()
//   check     the result against the surface the model held before, where both exist            (stats of assembleTerrain)
//   commit    the surface INTO the site model: sampleZ, slope and every analysis read it        SiteModel.setTerrain()
//
// What is not read is said, with the reason and what to export instead: a DWG, 3DM, SKP or IFC file is refused here and is
// never replaced by the demo model. Nothing is invented: a cell the input does not cover keeps the surface it had, and the
// share of the site that the input covers is reported.
import { toLocal } from '../design/importers.js';

export const ASSEMBLY_VERSION = '1.0.0';
export const UNIT_M = { m: 1, cm: 0.01, mm: 0.001, ft: 0.3048, in: 0.0254 };
export const UNIT_LABEL = { m: 'Metres', cm: 'Centimetres', mm: 'Millimetres', ft: 'Feet', in: 'Inches' };
export const FRAME_LABEL = { local: 'Site frame (local)', 'EPSG:26910': 'UTM 10N (EPSG:26910)', 'EPSG:4326': 'Longitude, latitude' };
// what a layer of an input drawing can be in the site model
export const ROLES = [['contours', 'Terrain · contours'], ['mesh', 'Terrain · mesh'], ['reference', 'Reference linework'], ['ignore', 'Not used']];
const READS = { dxf: 'DXF (ASCII)', geojson: 'GeoJSON', obj: 'OBJ mesh' };
const REFUSED = {
  dwg: 'DWG is a closed binary format. Save the drawing as DXF (ASCII) in your CAD program.',
  '3dm': 'Rhino 3DM is not read here. Export the contours as DXF, or the surface as OBJ (mesh).',
  skp: 'SketchUp files are not read here. Export the terrain as OBJ.',
  ifc: 'IFC is not read here. Export the terrain as OBJ, or the contours as DXF.',
  vwx: 'Vectorworks files are not read here. Export DXF (ASCII).',
  pdf: 'A PDF holds no heights that can be read reliably. Export the contours as DXF.',
  tif: 'Raster elevation (GeoTIFF) is not read here. Export contours as DXF or GeoJSON.', tiff: 'Raster elevation (GeoTIFF) is not read here. Export contours as DXF or GeoJSON.',
  las: 'Point clouds are not read here. Export a surface mesh as OBJ, or contours as DXF.', laz: 'Point clouds are not read here. Export a surface mesh as OBJ, or contours as DXF.',
  glb: 'GLB is not read here. Export the terrain as OBJ.', gltf: 'glTF is not read here. Export the terrain as OBJ.', stl: 'STL is not read here. Export the terrain as OBJ.',
};
export class AssemblyError extends Error { constructor(code, message) { super(message); this.code = code; } }
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };

// ---------------------------------------------------------------- read
// -> { format, name, layers: [{ name, lines: [{ pts: [[x, y, z|null]], closed }], faces: [[[x, y, z] x 3]] }], unit: stated unit | null, crs: stated | null, notes }
export function readInput(name, text) {
  const ext = (/\.([a-z0-9]+)$/i.exec(name || '') || [, ''])[1].toLowerCase();
  if (REFUSED[ext]) throw new AssemblyError('FORMAT_NOT_READ', REFUSED[ext]);
  if (typeof text !== 'string' || !text.trim()) throw new AssemblyError('EMPTY', 'The file is empty.');
  if (text.indexOf('\u0000') >= 0) throw new AssemblyError('BINARY', ext === 'dxf' ? 'This is a binary DXF. Save it as ASCII DXF.' : 'This file is binary and cannot be read as a drawing.');
  let out;
  if (ext === 'obj') out = readObj(text);
  else if (ext === 'dxf') out = readDxf(text);
  else if (ext === 'geojson' || ext === 'json') out = readGeoJson(text);
  else throw new AssemblyError('FORMAT_NOT_READ', `.${ext || '?'} is not a format this build reads. Terrain is read from ${Object.values(READS).join(', ')}.`);
  out.name = name; out.layers = out.layers.filter((L) => L.lines.length || L.faces.length || L.points.length);
  if (!out.layers.length) throw new AssemblyError('NO_GEOMETRY', 'No line or face was found in the file.');
  return out;
}
function layerSet() { const m = new Map(); return { get: (n) => { n = String(n || '0'); let L = m.get(n); if (!L) m.set(n, L = { name: n, lines: [], faces: [], points: [] }); return L; }, list: () => [...m.values()] }; }

// ASCII DXF: LWPOLYLINE (elevation 38, thickness 39, arcs by bulge 42), POLYLINE + VERTEX (2D with elevation, 3D), LINE, ARC,
// SPLINE (evaluated from its knots and control points, else by its fit points), 3DFACE; CIRCLE, POINT and INSERT as points.
// $INSUNITS states the unit.
// the points of an arc between two polyline vertices, given by its bulge (tan of a quarter of the angle; + = counter-clockwise)
function bulgePts(a, b, bulge, z) {
  const th = 4 * Math.atan(bulge), dx = b[0] - a[0], dy = b[1] - a[1], c = Math.hypot(dx, dy); if (!(c > 0) || Math.abs(th) < 1e-9) return [];
  const r = c / (2 * Math.sin(th / 2)), k = (r * Math.cos(th / 2)) / c, cx = (a[0] + b[0]) / 2 - dy * k, cy = (a[1] + b[1]) / 2 + dx * k, a0 = Math.atan2(a[1] - cy, a[0] - cx), n = Math.max(2, Math.ceil(Math.abs(th) / (Math.PI / 12))), out = [];
  for (let q = 1; q < n; q++) { const t = a0 + (th * q) / n; out.push([cx + Math.abs(r) * Math.cos(t), cy + Math.abs(r) * Math.sin(t), z]); }
  return out;
}
// a B-spline curve (rational where weights are given) as a polyline: eight points on every knot span (de Boor)
function splinePts(deg, knots, ctrl, weights) {
  const n = ctrl.length; if (n < 2 || deg < 1 || knots.length !== n + deg + 1) return null;
  const W = weights.length === n ? weights : null, at = (t, i) => { const d = []; for (let j = 0; j <= deg; j++) { const c = ctrl[i - deg + j], w = W ? W[i - deg + j] : 1; d.push([c[0] * w, c[1] * w, (c[2] ?? 0) * w, w]); }
    for (let r = 1; r <= deg; r++) for (let j = deg; j >= r; j--) { const lo = knots[j + i - deg], hi = knots[j + 1 + i - r], al = hi > lo ? (t - lo) / (hi - lo) : 0; for (let q = 0; q < 4; q++) d[j][q] = (1 - al) * d[j - 1][q] + al * d[j][q]; }
    const p = d[deg]; return [p[0] / p[3], p[1] / p[3], ctrl[0][2] === null ? null : p[2] / p[3]]; };
  const out = []; for (let i = deg; i < n; i++) { const a = knots[i], b = knots[i + 1]; if (!(b > a)) continue; for (let q = 0; q < 8; q++) out.push(at(a + ((b - a) * q) / 8, i)); }
  if (!out.length) return null; out.push(ctrl[n - 1].slice()); return out;
}
const INSUNITS = { 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm' };
export function readDxf(text) {
  const raw = text.split(/\r?\n/), pairs = []; for (let i = 0; i + 1 < raw.length; i += 2) { const c = parseInt(raw[i], 10); if (Number.isNaN(c)) { if (!raw[i].trim()) { i--; continue; } throw new AssemblyError('BAD_DXF', `Not an ASCII DXF: line ${i + 1} is not a group code.`); } pairs.push([c, raw[i + 1].trim()]); }
  const L = layerSet(), notes = []; let unit = null, section = null, skipped = new Map();
  for (let i = 0; i < pairs.length; i++) {
    const [c, v] = pairs[i];
    if (c === 0 && v === 'SECTION') { section = pairs[i + 1] ? pairs[i + 1][1] : null; continue; }
    if (c === 9 && v === '$INSUNITS' && pairs[i + 1]) { unit = INSUNITS[parseInt(pairs[i + 1][1], 10)] || null; continue; }
    if (section !== 'ENTITIES' || c !== 0) continue;
    const body = []; let j = i + 1; while (j < pairs.length && pairs[j][0] !== 0) body.push(pairs[j++]);
    const one = (code) => { const p = body.find((b) => b[0] === code); return p ? p[1] : null; }, layer = one(8);
    if (v === 'LWPOLYLINE') { const z = num(one(38)), vs = [], closed = (parseInt(one(70) || '0', 10) & 1) === 1; let x = null, arcs = false;
      for (const [bc, bv] of body) { if (bc === 10) x = num(bv); else if (bc === 20 && x !== null) { vs.push([x, num(bv), z, 0]); x = null; } else if (bc === 42 && vs.length) { vs[vs.length - 1][3] = num(bv) || 0; if (vs[vs.length - 1][3]) arcs = true; } }
      let pts = vs.map((q) => [q[0], q[1], q[2]]);
      if (arcs) { pts = []; for (let q = 0; q < vs.length; q++) { pts.push([vs[q][0], vs[q][1], z]); const nx = q + 1 < vs.length ? vs[q + 1] : closed ? vs[0] : null; if (nx && vs[q][3]) pts.push(...bulgePts(vs[q], nx, vs[q][3], z)); } }
      if (pts.length > 1) L.get(layer).lines.push({ pts, closed, ...(num(one(39)) ? { h: Math.abs(num(one(39))) } : {}) }); }
    else if (v === 'POLYLINE') { const flags = parseInt(one(70) || '0', 10), z0 = num(one(30)), pts = []; let k = j; while (k < pairs.length && pairs[k][1] === 'VERTEX') { const vb = []; let q = k + 1; while (q < pairs.length && pairs[q][0] !== 0) vb.push(pairs[q++]); const g = (code) => { const p = vb.find((b) => b[0] === code); return p ? num(p[1]) : null; }; if (g(10) !== null && g(20) !== null) pts.push([g(10), g(20), (flags & 8) ? g(30) : (z0 ?? g(30))]); k = q; } if (pts.length > 1 && !(flags & 80)) L.get(layer).lines.push({ pts, closed: (flags & 1) === 1 }); j = k; }
    else if (v === 'LINE') { const a = [num(one(10)), num(one(20)), num(one(30))], b = [num(one(11)), num(one(21)), num(one(31))]; if (a[0] !== null && b[0] !== null) L.get(layer).lines.push({ pts: [a, b], closed: false }); }
    else if (v === '3DFACE') { const p = [[10, 20, 30], [11, 21, 31], [12, 22, 32], [13, 23, 33]].map((k) => k.map((code) => num(one(code)))); if (p.slice(0, 3).every((q) => q.every((n) => n !== null))) { L.get(layer).faces.push([p[0], p[1], p[2]]); if (p[3].every((n) => n !== null) && (p[3][0] !== p[2][0] || p[3][1] !== p[2][1] || p[3][2] !== p[2][2])) L.get(layer).faces.push([p[0], p[2], p[3]]); } }
    else if (v === 'CIRCLE') { const c = [num(one(10)), num(one(20)), num(one(30))], r = num(one(40)); if (c[0] !== null && c[1] !== null && r > 0) L.get(layer).points.push({ x: c[0], y: c[1], z: c[2], r, ...(num(one(39)) ? { h: Math.abs(num(one(39))) } : {}) }); }
    else if (v === 'POINT' || v === 'INSERT') { const c = [num(one(10)), num(one(20)), num(one(30))]; if (c[0] !== null && c[1] !== null) L.get(layer).points.push({ x: c[0], y: c[1], z: c[2], ...(v === 'INSERT' && one(2) ? { block: one(2) } : {}) }); }
    else if (v === 'ARC') { const c = [num(one(10)), num(one(20)), num(one(30))], r = num(one(40)), a0 = num(one(50)), a1 = num(one(51)); if (c[0] !== null && r > 0 && a0 !== null && a1 !== null) { const sw = (((a1 - a0) % 360) + 360) % 360 || 360, n = Math.max(2, Math.ceil(sw / 15)), pts = []; for (let q = 0; q <= n; q++) { const t = ((a0 + (sw * q) / n) * Math.PI) / 180; pts.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t), c[2]]); } L.get(layer).lines.push({ pts, closed: false }); } }
    else if (v === 'SPLINE') { const flags = parseInt(one(70) || '0', 10), deg = parseInt(one(71) || '3', 10), knots = [], ctrl = [], fit = [], wts = []; let cx = null, cy = null, fx = null, fy = null;
      for (const [bc, bv] of body) { if (bc === 40) knots.push(num(bv)); else if (bc === 41) wts.push(num(bv)); else if (bc === 10) cx = num(bv); else if (bc === 20) cy = num(bv); else if (bc === 30 && cx !== null) { ctrl.push([cx, cy, num(bv)]); cx = null; } else if (bc === 11) fx = num(bv); else if (bc === 21) fy = num(bv); else if (bc === 31 && fx !== null) { fit.push([fx, fy, num(bv)]); fx = null; } }
      const pts = splinePts(deg, knots, ctrl, wts) || (fit.length > 1 ? fit : null);
      if (pts) L.get(layer).lines.push({ pts, closed: (flags & 1) === 1 || (pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-6), curve: true }); else skipped.set(v, (skipped.get(v) || 0) + 1); }
    else if (!['VERTEX', 'SEQEND', 'ENDSEC', 'EOF'].includes(v)) skipped.set(v, (skipped.get(v) || 0) + 1);
    i = j - 1;
  }
  if (skipped.size) notes.push(`Not read: ${[...skipped].map(([k, n]) => `${n} ${k}`).join(', ')}.`);
  return { format: 'dxf', layers: L.list(), unit, crs: null, notes };
}
// OBJ: v / f, groups (g, o) as layers. Faces with more than three corners are fanned.
export function readObj(text) {
  const V = [], L = layerSet(); let cur = L.get('mesh'), bad = 0;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('v ')) { const p = line.split(/\s+/); V.push([Number(p[1]), Number(p[2]), Number(p[3])]); }
    else if (line.startsWith('f ')) { const ids = line.trim().split(/\s+/).slice(1).map((t) => { const n = parseInt(t, 10); return n < 0 ? V.length + n : n - 1; }); if (ids.some((n) => !V[n])) { bad++; continue; } for (let k = 1; k + 1 < ids.length; k++) cur.faces.push([V[ids[0]], V[ids[k]], V[ids[k + 1]]]); }
    else if (line.startsWith('g ') || line.startsWith('o ')) cur = L.get(line.slice(2).trim() || 'mesh');
  }
  const m = /units?\s*[:=]?\s*(millimet|centimet|met|feet|foot|inch)/i.exec(text.slice(0, 600)), unit = m ? ({ millimet: 'mm', centimet: 'cm', met: 'm', feet: 'ft', foot: 'ft', inch: 'in' }[m[1].toLowerCase()]) : null;
  return { format: 'obj', layers: L.list(), unit, crs: null, notes: bad ? [`${bad} face(s) point at a vertex that is not in the file and were left out.`] : [] };
}
// GeoJSON: lines (and polygon outlines) with a height in a property or in the third coordinate; property `layer` names the layer
const Z_KEYS = ['elevation', 'ELEVATION', 'elev', 'ELEV', 'z', 'Z', 'height', 'HEIGHT', 'contour', 'CONTOUR', 'level'];
export function readGeoJson(text) {
  let doc; try { doc = JSON.parse(text); } catch { throw new AssemblyError('BAD_JSON', 'The file is not valid JSON.'); }
  const feats = doc.type === 'FeatureCollection' ? doc.features || [] : doc.type === 'Feature' ? [doc] : doc.type ? [{ type: 'Feature', properties: {}, geometry: doc }] : null;
  if (!feats) throw new AssemblyError('BAD_GEOJSON', 'The file is not GeoJSON.');
  const L = layerSet(); let noZ = 0;
  for (const f of feats) { const g = f.geometry, P = f.properties || {}; if (!g) continue; const zk = Z_KEYS.find((k) => num(P[k]) !== null), zp = zk ? num(P[zk]) : null, layer = P.layer || P.Layer || P.LAYER || (zk ? 'contours' : g.type);
    const add = (ring, closed, hole = false) => { const pts = ring.map((c) => [c[0], c[1], num(c[2]) ?? zp]); if (pts.some((p) => p[2] === null)) noZ++; if (pts.length > 1) L.get(layer).lines.push({ pts, closed, props: P, ...(hole ? { hole: true } : {}) }); };
    if (g.type === 'Point') { const c = g.coordinates; if (num(c[0]) !== null && num(c[1]) !== null) L.get(layer).points.push({ x: c[0], y: c[1], z: num(c[2]), props: P }); continue; }
    if (g.type === 'MultiPoint') { for (const c of g.coordinates) if (num(c[0]) !== null && num(c[1]) !== null) L.get(layer).points.push({ x: c[0], y: c[1], z: num(c[2]), props: P }); continue; }
    if (g.type === 'LineString') add(g.coordinates, false); else if (g.type === 'MultiLineString') g.coordinates.forEach((r) => add(r, false));
    else if (g.type === 'Polygon') g.coordinates.forEach((r, k) => add(r, true, k > 0)); else if (g.type === 'MultiPolygon') g.coordinates.forEach((p) => p.forEach((r, k) => add(r, true, k > 0))); }
  const name = doc.crs && doc.crs.properties && doc.crs.properties.name ? String(doc.crs.properties.name) : null, crs = name ? (/26910/.test(name) ? 'EPSG:26910' : /4326|CRS84/i.test(name) ? 'EPSG:4326' : null) : null;
  return { format: 'geojson', layers: L.list(), unit: null, crs, notes: noZ ? [`${noZ} line(s) carry no height and cannot be terrain.`] : [] };
}

// ---------------------------------------------------------------- recognise
const NAME_RULES = [[/topo|cont|cntr|ctr|isoline|relief|grade|elev|等高/i, 'contours'], [/mesh|tin|surface|terrain|ground|dtm|dem/i, 'mesh'], [/frame|border|title|sheet|vport|defpoints|dim|text|anno/i, 'ignore']];
// -> [{ name, lines, faces, withHeight, heights: [min, max] | null, role, why }]
export function recognise(input) {
  return input.layers.map((L) => {
    const zs = []; let withHeight = 0; for (const l of L.lines) { const z = l.pts[0][2]; if (z !== null && l.pts.every((p) => p[2] !== null)) { withHeight++; zs.push(z); } }
    const distinct = new Set(zs.map((z) => Math.round(z * 1000))).size, byName = (NAME_RULES.find(([re]) => re.test(L.name)) || [])[1] || null;
    let role = 'reference', why = 'lines without a varying height';
    if (L.faces.length) { role = 'mesh'; why = `${L.faces.length} triangles`; }
    else if (byName === 'ignore') { role = 'ignore'; why = 'drawing frame or annotation, by its name'; }
    else if (distinct >= 2 && withHeight >= L.lines.length * 0.8) { role = 'contours'; why = `${withHeight} lines at ${distinct} different heights`; }
    else if (byName === 'contours' && distinct >= 2) { role = 'contours'; why = 'named as contours'; }
    else if (!L.lines.length) { role = 'ignore'; why = 'empty'; }
    return { name: L.name, lines: L.lines.length, faces: L.faces.length, withHeight, heights: zs.length ? [Math.min(...zs), Math.max(...zs)] : null, role, why };
  });
}
export const kindOf = (rows) => (rows.some((r) => r.role === 'mesh') ? 'mesh' : rows.some((r) => r.role === 'contours') ? 'contours' : null);

// ---------------------------------------------------------------- unify: which unit and coordinate system put the drawing on the site?
function bboxOf(input, roles) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity; const on = new Set(roles.filter((r) => r.role === 'contours' || r.role === 'mesh').map((r) => r.name));
  const see = (p) => { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; if (p[2] !== null && p[2] !== undefined) { if (p[2] < z0) z0 = p[2]; if (p[2] > z1) z1 = p[2]; } };
  for (const L of input.layers) { if (!on.has(L.name)) continue; for (const l of L.lines) l.pts.forEach(see); for (const f of L.faces) f.forEach(see); }
  return x0 === Infinity ? null : { x0, y0, x1, y1, z0: z0 === Infinity ? null : z0, z1: z1 === -Infinity ? null : z1 }; }
const gridBox = (model) => { const g = model.tg; return [g.x0, g.y0, g.x0 + g.nx * g.cellM, g.y0 + g.ny * g.cellM]; };
// the share of the site lattice box that a transformed bounding box covers, and how far outside it reaches
function overlap(model, bb, crs, unit) { let f; try { f = toLocal(model, crs); } catch { return null; } const k = crs === 'EPSG:4326' ? 1 : UNIT_M[unit], a = f(bb.x0 * k, bb.y0 * k), b = f(bb.x1 * k, bb.y1 * k); if (![...a, ...b].every(Number.isFinite)) return null;
  const G = gridBox(model), ix = Math.max(0, Math.min(b[0], G[2]) - Math.max(a[0], G[0])), iy = Math.max(0, Math.min(b[1], G[3]) - Math.max(a[1], G[1])), own = Math.max(1e-9, (b[0] - a[0]) * (b[1] - a[1])), site = (G[2] - G[0]) * (G[3] - G[1]);
  return { inside: (ix * iy) / own, covers: (ix * iy) / site, box: [a[0], a[1], b[0], b[1]] }; }
// -> { bbox, best: { crs, unit, zUnit } | null, options: [...], stated: { unit, crs } }: every reading that lands on the site, best first
export function frameGuess(model, input, roles) {
  const bb = bboxOf(input, roles); if (!bb) return { bbox: null, best: null, options: [], stated: { unit: input.unit, crs: input.crs } };
  const opts = [];
  for (const crs of ['local', 'EPSG:26910', 'EPSG:4326']) for (const unit of crs === 'EPSG:4326' ? ['m'] : Object.keys(UNIT_M)) { const o = overlap(model, bb, crs, unit); if (o && o.inside > 0.2 && o.covers > 0.01) opts.push({ crs, unit, inside: o.inside, covers: o.covers, stated: (input.unit === unit ? 1 : 0) + (input.crs === crs ? 1 : 0) }); }
  opts.sort((a, b) => b.stated - a.stated || b.inside * b.covers - a.inside * a.covers);
  // heights: the unit that puts them in the range the site has (a mesh in millimetres has its heights in millimetres too)
  const st = model.doc.terrain.statsInContext, zFits = (u) => bb.z0 !== null && bb.z0 * UNIT_M[u] > st.minM - 60 && bb.z1 * UNIT_M[u] < st.maxM + 60;
  for (const o of opts) o.zUnit = zFits(o.unit) ? o.unit : Object.keys(UNIT_M).find(zFits) || o.unit;
  return { bbox: bb, best: opts[0] || null, options: opts, stated: { unit: input.unit, crs: input.crs } };
}

// ---------------------------------------------------------------- build
// the surface that the terrain layers of an input give on a lattice g = { x0, y0, cellM, nx, ny }. P puts a point of the file
// into site metres. -> { Z: Float32Array, NaN where the input says nothing; method; detail; used }. Shared by the terrain
// assembled into an open site model (below) and by a site built from a drawing (src/site/sitebuild.js).
export function latticeSurface(g, input, mapping, P) {
  const nx = g.nx, ny = g.ny, cell = g.cellM;
  const meshL = input.layers.filter((L) => mapping[L.name] === 'mesh' && L.faces.length), contL = input.layers.filter((L) => mapping[L.name] === 'contours' && L.lines.length);
  if (!meshL.length && !contL.length) throw new AssemblyError('NO_TERRAIN_LAYER', 'No layer is mapped to terrain. Map the contour or mesh layer first.');
  const Z = new Float32Array(nx * ny).fill(NaN); let method, detail, used = 0;
  if (meshL.length) {
    // every lattice point takes the height of the triangle above it (barycentric); the highest face wins where faces overlap
    for (const L of meshL) for (const tri of L.faces) { const a = P(tri[0]), b = P(tri[1]), c = P(tri[2]); if (![a, b, c].every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[2] !== null)) continue; used++;
      const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(d) < 1e-12) continue;
      const i0 = Math.max(0, Math.ceil((Math.min(a[0], b[0], c[0]) - g.x0) / cell - 0.5)), i1 = Math.min(nx - 1, Math.floor((Math.max(a[0], b[0], c[0]) - g.x0) / cell - 0.5)), j0 = Math.max(0, Math.ceil((Math.min(a[1], b[1], c[1]) - g.y0) / cell - 0.5)), j1 = Math.min(ny - 1, Math.floor((Math.max(a[1], b[1], c[1]) - g.y0) / cell - 0.5));
      for (let j = j0; j <= j1; j++) { const y = g.y0 + (j + 0.5) * cell; for (let i = i0; i <= i1; i++) { const x = g.x0 + (i + 0.5) * cell, w1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, w2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d, w3 = 1 - w1 - w2; if (w1 < -1e-9 || w2 < -1e-9 || w3 < -1e-9) continue; const z = w1 * a[2] + w2 * b[2] + w3 * c[2], o = j * nx + i; if (Number.isNaN(Z[o]) || z > Z[o]) Z[o] = z; } } }
    method = 'mesh'; detail = `${used} triangles read at the lattice points of the site model (${cell} m)`;
  } else {
    // contours: the lines fix heights on a 1 m lattice; between them the surface is the harmonic one (no bump and no hollow that
    // the lines do not state); ground further than 25 m from any line is not covered
    const s = Math.max(1, Math.round(1 / cell)), mx = Math.ceil(nx / s), my = Math.ceil(ny / s), cs = cell * s, sum = new Float32Array(mx * my), cnt = new Uint16Array(mx * my);
    for (const L of contL) for (const l of L.lines) { const pts = l.pts.map(P); if (pts.some((p) => p[2] === null || !Number.isFinite(p[0]))) continue; used++; if (l.closed) pts.push(pts[0]);
      for (let q = 0; q + 1 < pts.length; q++) { const a = pts[q], b = pts[q + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (cs * 0.5))); for (let t = 0; t <= n; t++) { const x = a[0] + ((b[0] - a[0]) * t) / n, y = a[1] + ((b[1] - a[1]) * t) / n, i = Math.floor((x - g.x0) / cs), j = Math.floor((y - g.y0) / cs); if (i < 0 || j < 0 || i >= mx || j >= my) continue; const o = j * mx + i; sum[o] += a[2] + ((b[2] - a[2]) * t) / n; cnt[o]++; } } }
    const fixed = new Uint8Array(mx * my), z = new Float32Array(mx * my), dist = new Float32Array(mx * my).fill(1e9); let nFixed = 0;
    for (let o = 0; o < mx * my; o++) if (cnt[o]) { fixed[o] = 1; z[o] = sum[o] / cnt[o]; dist[o] = 0; nFixed++; }
    if (nFixed < 8) throw new AssemblyError('NOT_ON_SITE', 'The contours do not lie on the site with this unit and coordinate system.');
    // nearest fixed height and distance to it (two chamfer passes), as the start of the relaxation and as the coverage mask
    const relax = (o, n, w) => { if (dist[n] + w < dist[o]) { dist[o] = dist[n] + w; if (!fixed[o]) z[o] = z[n]; } };
    for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) { const o = j * mx + i; if (i) relax(o, o - 1, 1); if (j) { relax(o, o - mx, 1); if (i) relax(o, o - mx - 1, 1.414); if (i < mx - 1) relax(o, o - mx + 1, 1.414); } }
    for (let j = my - 1; j >= 0; j--) for (let i = mx - 1; i >= 0; i--) { const o = j * mx + i; if (i < mx - 1) relax(o, o + 1, 1); if (j < my - 1) { relax(o, o + mx, 1); if (i < mx - 1) relax(o, o + mx + 1, 1.414); if (i) relax(o, o + mx - 1, 1.414); } }
    const reach = 25 / cs, w = 1.88;
    for (let it = 0; it < 260; it++) for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) { const o = j * mx + i; if (fixed[o] || dist[o] > reach) continue; let s4 = 0, n4 = 0; if (i) { s4 += z[o - 1]; n4++; } if (i < mx - 1) { s4 += z[o + 1]; n4++; } if (j) { s4 += z[o - mx]; n4++; } if (j < my - 1) { s4 += z[o + mx]; n4++; } z[o] += w * (s4 / n4 - z[o]); }
    // to the model lattice, bilinear between the 1 m points
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const fx = Math.max(0, Math.min(mx - 1.001, (i + 0.5) / s - 0.5)), fy = Math.max(0, Math.min(my - 1.001, (j + 0.5) / s - 0.5)), ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, o = iy * mx + ix, o2 = Math.min(my - 1, iy + 1) * mx + ix, ox = Math.min(mx - 1, ix + 1) - ix;
      if (dist[o] > reach) continue; Z[j * nx + i] = (z[o] * (1 - tx) + z[o + ox] * tx) * (1 - ty) + (z[o2] * (1 - tx) + z[o2 + ox] * tx) * ty; }
    method = 'contours'; detail = `${used} contour lines; between them the smoothest surface that passes through them (harmonic), on a ${cs} m lattice`;
  }
  return { Z, method, detail, used };
}
// -> { z: Int16Array (the model's own storage), stats, provenance }. `mapping` = { layerName: role }.
export function assembleTerrain(model, input, { mapping, crs, unit, zUnit = unit, grading = 'existing' } = {}) {
  const g = model.tg, base = model.tzBase || model.tz, nx = g.nx, ny = g.ny, cell = g.cellM, f = toLocal(model, crs), k = crs === 'EPSG:4326' ? 1 : UNIT_M[unit], kz = UNIT_M[zUnit];
  if (!k || !kz) throw new AssemblyError('NO_UNIT', 'State the unit of the drawing.');
  const P = (p) => { const q = f(p[0] * k, p[1] * k); return [q[0], q[1], p[2] === null || p[2] === undefined ? null : p[2] * kz]; };
  const { Z, method, detail, used } = latticeSurface(g, input, mapping, P);
  // into the model's storage; where the input says nothing the surface the model had stays; compared with it inside the site
  const out = new Int16Array(nx * ny), sc = g.zScale ?? 0.01; let covered = 0, inCtx = 0, covCtx = 0, se = 0, maxAbs = 0, lo = Infinity, hi = -Infinity, sumZ = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i, zb = g.zOffsetM + base[o] * sc, has = !Number.isNaN(Z[o]), zz = has ? Z[o] : zb; out[o] = Math.max(-32768, Math.min(32767, Math.round((zz - g.zOffsetM) / sc))); if (has) covered++;
    if (model.inContext(g.x0 + (i + 0.5) * cell, g.y0 + (j + 0.5) * cell)) { inCtx++; if (zz < lo) lo = zz; if (zz > hi) hi = zz; sumZ += zz; if (has) { covCtx++; const d = zz - zb; se += d * d; if (Math.abs(d) > maxAbs) maxAbs = Math.abs(d); } } }
  if (!covCtx) throw new AssemblyError('NOT_ON_SITE', 'With this unit and coordinate system the drawing does not lie on the site. Nothing was changed.');
  if (hi - lo > 80) throw new AssemblyError('BAD_HEIGHTS', `The heights span ${Math.round(hi - lo)} m across the site. Check the unit of the heights.`);
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return { z: out, stats: { method, detail, linesOrFaces: used, coverageOfSite: r3(covCtx / inCtx), coverageOfLattice: r3(covered / (nx * ny)), minM: r3(lo), maxM: r3(hi), meanM: r3(sumZ / inCtx), rmsVsPreviousM: r3(Math.sqrt(se / covCtx)), maxVsPreviousM: r3(maxAbs) },
    provenance: { assembly: ASSEMBLY_VERSION, file: input.name, format: input.format, kind: method, crs, unit, zUnit, grading, layers: Object.entries(mapping).filter(([, r]) => r !== 'ignore').map(([name, role]) => ({ name, role })), at: new Date().toISOString() } };
}
// reference linework of an input, in site metres: [{ layer, rings: [[[x, y]]] }]
export function referenceLines(model, input, { mapping, crs, unit }) { const f = toLocal(model, crs), k = crs === 'EPSG:4326' ? 1 : UNIT_M[unit], out = [];
  for (const L of input.layers) { if (mapping[L.name] !== 'reference') continue; const rings = []; for (const l of L.lines) { const r = l.pts.map((p) => f(p[0] * k, p[1] * k)); if (l.closed) r.push(r[0]); if (r.every((p) => Number.isFinite(p[0]))) rings.push(r.map((p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100])); } if (rings.length) out.push({ layer: L.name, rings }); }
  return out; }

// ---------------------------------------------------------------- contour lines of the surface the model holds now (for drawing)
export function contourLines(model, intervalM = 0.25, indexEveryM = 1) {
  const g = model.tg, s = Math.max(1, Math.round(2 / g.cellM)), mx = Math.floor(g.nx / s), my = Math.floor(g.ny / s), cs = g.cellM * s, sc = g.zScale ?? 0.01, z = new Float32Array(mx * my);
  for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) { let a = 0; for (let q = 0; q < s; q++) for (let p = 0; p < s; p++) a += model.tz[(j * s + q) * g.nx + i * s + p]; z[j * mx + i] = g.zOffsetM + (a / (s * s)) * sc; }
  // a light blur for legible lines (the queries keep reading the unsmoothed surface)
  const b = new Float32Array(z); for (let it = 0; it < 2; it++) { for (let j = 1; j < my - 1; j++) for (let i = 1; i < mx - 1; i++) { const o = j * mx + i; b[o] = (z[o] * 4 + z[o - 1] + z[o + 1] + z[o - mx] + z[o + mx]) / 8; } z.set(b); }
  let lo = Infinity, hi = -Infinity; for (const v of z) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const lines = [], X = (i) => g.x0 + (i + 0.5) * cs, Y = (j) => g.y0 + (j + 0.5) * cs, T = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 2], [0, 1]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[2, 0]], 10: [[0, 3], [1, 2]], 11: [[2, 1]], 12: [[1, 3]], 13: [[1, 0]], 14: [[0, 3]] };
  for (let lv = Math.ceil(lo / intervalM) * intervalM; lv < hi; lv += intervalM) { const level = Math.round(lv * 1000) / 1000, index = Math.abs(level / indexEveryM - Math.round(level / indexEveryM)) < 1e-6;
    for (let j = 0; j < my - 1; j++) for (let i = 0; i < mx - 1; i++) { const a = z[j * mx + i] - level, bb = z[j * mx + i + 1] - level, c = z[(j + 1) * mx + i + 1] - level, d = z[(j + 1) * mx + i] - level, id = (a > 0 ? 1 : 0) | (bb > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0); if (!id || id === 15) continue;
      const e = (k) => (k === 0 ? [X(i + a / (a - bb)), Y(j)] : k === 1 ? [X(i + 1), Y(j + bb / (bb - c))] : k === 2 ? [X(i + d / (d - c)), Y(j + 1)] : [X(i), Y(j + a / (a - d))]);
      for (const [p, q] of T[id]) lines.push({ z: level, index, coordinates: [e(p), e(q)] }); } }
  return lines;
}
