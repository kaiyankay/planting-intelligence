// A SITE BUILT FROM A DESIGNER'S DRAWING · layers of a drawing -> one Site Model, in the page. No DOM, no rendering.
//
// A site of this build (Main Mall, the Scarfe courtyard) is a folder written by a pipeline on a computer: site.json,
// terrain.bin, sun.bin. A designer who brings their own site has no pipeline, so the same site model is built here from one
// layered drawing (DXF or GeoJSON, read by assembly.js), in the same schema, so that everything after 01 reads it as it reads
// the other sites. The way is the one of Site Assembly:
//
//   recognise   what each layer is, from its name and what it holds; the designer can change it      recogniseSite()
//   place       unit, where north is, where on Earth the site is (for the sun only)                  planSite()
//   check       what will be built, what is missing, what cannot be built at all                     planSite() -> problems, warnings
//   build       boundary, buildings, paths, lawns and beds, trees, water, terrain, plantable ground,
//               and the sun analysis (sunbuild.js)                                                  buildSite()
//
// NOTHING IS MADE UP. What the drawing does not say stays unknown and is listed in `site.toVerify`: a building without a
// height casts no shade, a tree without a height casts no shade, a drawing without contours gives level ground and says so.
// Every object is marked `user_defined` (the designer's drawing), the whole site `provisional`. The rules that turn ground
// layers into plantable areas are those of the site pipeline (tools/site/build_site.py), so an imported site and a pipeline
// site are cut the same way. Nothing here is particular to one site.
import { UNIT_M, latticeSurface, contourLines, AssemblyError } from './assembly.js';
import { union, unionMany, intersection, difference, areaMP, polyArea, clean, closeRing, strokeMP, hash8 } from '../design/geomops.js';
import { buildSun, utcOffsetOf } from './sunbuild.js';

export const SITEBUILD_VERSION = '1.0.0';
export const SITE_SCHEMA = 'generative-planting/site-model', SITE_SCHEMA_VERSION = '0.2.0', SOURCE_ID = 'import-drawing';
// what a layer of a drawing can be in a site
export const SITE_ROLES = [
  ['boundary', 'Site boundary'], ['buildings', 'Buildings'], ['paving', 'Paths and paving'], ['lawn', 'Lawn'], ['planting', 'Planting beds'],
  ['trees', 'Existing trees'], ['water', 'Water'], ['fixed', 'Fixed elements'], ['contours', 'Terrain · contours'], ['mesh', 'Terrain · mesh'], ['reference', 'Reference linework'], ['ignore', 'Not used'],
];
export const ROLE_LABEL = Object.fromEntries(SITE_ROLES);
const AREA_ROLES = ['boundary', 'buildings', 'paving', 'lawn', 'planting', 'water'];
// the limits of this build: a 1 m analysis lattice computed in the page
export const LIMITS = { maxSideM: 400, maxCells: 250000, contextCapM: 30, obstacleReachM: 300, terrainMarginM: 12, minPieceM2: 2, wholeParcelShare: 0.5 };
// the layer names a drawing can use so that nothing has to be set by hand (docs/site-import/LAYERS.md lists them for the designer)
const NAME_RULES = [
  [/frame|^border$|title|sheet|vport|defpoints|\bdim|text|anno|legend|north[-_ ]?arrow|图框|标注/i, 'ignore'],
  [/bound|bndy|bdry|limit|site[-_ ]?(line|edge|area|extent)|\bprop\b|property|red[-_ ]?line|红线|范围|边界|用地/i, 'boundary'],
  [/topo|contour|cntr|\bctr\b|isoline|relief|grade|elev|等高/i, 'contours'],
  [/mesh|\btin\b|surface|terrain|dtm|\bdem\b|地形/i, 'mesh'],
  [/tree|canopy|crown|乔木|树/i, 'trees'],
  [/bldg|build|house|struct|roof|garage|shed|建筑|房/i, 'buildings'],
  [/water|watr|pond|pool|stream|creek|river|水/i, 'water'],
  [/lawn|grass|turf|草/i, 'lawn'],
  [/plant|plnt|\bbeds?\b|shrub|garden|border|soft|veg|perennial|种植|花|绿|灌/i, 'planting'],
  [/pav|path|road|walk|hard|drive|patio|deck|terrace|plaza|court|step|stair|park|铺|路|广场/i, 'paving'],
  [/wall|fence|fixed|furni|bench|seat|light|util|manhole|墙|栏|设施/i, 'fixed'],
];
// how to prepare a drawing: [what it is, layer names that are recognised, what to draw]. Shown in the Import dialog; docs/site-import/LAYERS.md says the same.
export const LAYER_GUIDE = [
  ['Site boundary', 'SITE-BOUNDARY · BOUNDARY · PROPERTY', 'One closed outline around the ground you design.'],
  ['Buildings', 'BUILDINGS · A-BLDG', 'Closed outlines. The thickness of an outline is the height of the building.'],
  ['Paths and paving', 'PAVING · PATHS · HARDSCAPE', 'Closed outlines.'],
  ['Lawn', 'LAWN · TURF', 'Closed outlines.'],
  ['Planting beds', 'PLANTING-BEDS · PLANTING · BEDS', 'Closed outlines of the beds that exist.'],
  ['Existing trees', 'TREES · TREES-DECIDUOUS · TREES-EVERGREEN', 'One circle a tree: centre = trunk, radius = crown, thickness = height.'],
  ['Water', 'WATER · POND', 'Closed outlines.'],
  ['Terrain', 'CONTOURS · C-TOPO', 'Contour lines at their elevation, or a mesh. Without it the site is level.'],
  ['Fixed elements', 'WALLS · FENCE · FIXED', 'Lines, outlines or points that must stay.'],
];
const HABIT_RULES = [[/evergreen|conifer|常绿/i, 'evergreen'], [/decid|落叶/i, 'deciduous']];
const r3 = (v) => (v === null || v === undefined || !Number.isFinite(v) ? null : Math.round(v * 1000) / 1000);
const RAD = Math.PI / 180, mod = (a, n) => ((a % n) + n) % n;
const num = (v) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
const hash16 = (s) => hash8(s) + hash8('#' + s);
// a short name for a block of bytes (a version mark, not a checksum of record)
const hashBytes = (buf) => { const u = new Uint8Array(buf.buffer || buf, buf.byteOffset || 0, buf.byteLength); let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < u.length; i++) { a = Math.imul(a ^ u[i], 16777619); b = Math.imul(b ^ u[i], 224682251) + i; } return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0'); };
const propNum = (P, keys) => { if (!P) return null; for (const k of keys) { const n = num(P[k]); if (n !== null) return n; } return null; };
const propStr = (P, keys) => { if (!P) return null; for (const k of keys) if (typeof P[k] === 'string' && P[k].trim()) return P[k].trim(); return null; };
const HEIGHT_KEYS = ['height', 'height_m', 'heightM', 'HEIGHT', 'Height', 'building:height', 'h'], CROWN_R_KEYS = ['crown_radius', 'crownRadius', 'crownRadiusM', 'crown_radius_m', 'radius'], CROWN_D_KEYS = ['crown_width', 'crownWidth', 'crown_diameter', 'crownDiameter', 'spread', 'canopy'], CROWN_B_KEYS = ['crown_base', 'crownBase', 'crownBaseM', 'clear_stem'];
const NAME_KEYS = ['name', 'Name', 'NAME', 'label'], TAXON_KEYS = ['species', 'taxon', 'botanical', 'botanical_name', 'TAXA'], HABIT_KEYS = ['habit', 'leaf_habit', 'leafHabit', 'leaf', 'type'];
const gj = (mp) => (mp.length === 1 ? { type: 'Polygon', coordinates: mp[0] } : { type: 'MultiPolygon', coordinates: mp });
const roundMP = (mp) => clean(mp.map((p) => p.map((r) => r.map((q) => [r3(q[0]), r3(q[1])]))));
const centroidOf = (mp) => { let a = 0, x = 0, y = 0; for (const p of mp) { const r = p[0]; for (let i = 0; i + 1 < r.length; i++) { const w = r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; a += w; x += (r[i][0] + r[i + 1][0]) * w; y += (r[i][1] + r[i + 1][1]) * w; } } return Math.abs(a) > 1e-9 ? [x / (3 * a), y / (3 * a)] : mp[0][0][0].slice(0, 2); };
const dropSmall = (mp, min) => mp.filter((p) => polyArea(p) >= min);
const letter = (n) => (n <= 26 ? String.fromCharCode(64 + n) : String(n));
const safe = (fn, fallback) => { try { return fn(); } catch { return fallback; } };

// ---------------------------------------------------------------- recognise
// -> [{ name, lines, closed, open, faces, points, circles, heights: [min, max] | null, role, why, habit }]
export function recogniseSite(input) {
  return input.layers.map((L) => {
    let closed = 0, withHeight = 0; const zs = [];
    for (const l of L.lines) { if (l.closed) closed++; const z = l.pts[0][2]; if (z !== null && z !== undefined && l.pts.every((p) => p[2] !== null && p[2] !== undefined)) { withHeight++; zs.push(z); } }
    let stated = 0; for (const l of L.lines) if (l.closed && (l.h || propNum(l.props, HEIGHT_KEYS) !== null)) stated++; for (const p of L.points) if (p.h || propNum(p.props, HEIGHT_KEYS) !== null) stated++;
    const distinct = new Set(zs.map((z) => Math.round(z * 1000))).size, circles = L.points.filter((p) => p.r).length, byName = (NAME_RULES.find(([re]) => re.test(L.name)) || [])[1] || null;
    const varies = distinct >= 2 && withHeight >= L.lines.length * 0.8;
    let role = 'reference', why = 'not recognised by its name';
    if (byName === 'contours') { if (varies) { role = 'contours'; why = `named as contours · ${withHeight} lines at ${distinct} heights`; } else why = 'named as contours, but its lines carry no varying height'; }
    else if (byName === 'mesh') { if (L.faces.length) { role = 'mesh'; why = `named as a surface · ${L.faces.length} triangles`; } else if (varies) { role = 'contours'; why = `${withHeight} lines at ${distinct} heights`; } else why = 'named as a surface, but it holds no triangles'; }
    else if (byName) { role = byName; why = 'by its name'; }
    else if (L.faces.length) { role = 'mesh'; why = `${L.faces.length} triangles`; }
    else if (varies) { role = 'contours'; why = `${withHeight} lines at ${distinct} different heights`; }
    else if (!L.lines.length && !L.points.length) { role = 'ignore'; why = 'empty'; }
    const habit = (HABIT_RULES.find(([re]) => re.test(L.name)) || [])[1] || null;
    return { name: L.name, lines: L.lines.length, closed, open: L.lines.length - closed, faces: L.faces.length, points: L.points.length - circles, circles, stated, withHeight, heights: zs.length ? [Math.min(...zs), Math.max(...zs)] : null, role, why, habit };
  });
}
// a drawing that holds ground of its own (a boundary, a lawn, a bed) is a site; contours or a mesh alone are terrain for the open site
export const isSiteDrawing = (rows) => rows.some((r) => ['boundary', 'lawn', 'planting'].includes(r.role));
const usedLayers = (input, mapping) => input.layers.filter((L) => mapping[L.name] && !['ignore', 'reference'].includes(mapping[L.name]));
function rawBox(input, mapping) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const see = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const L of usedLayers(input, mapping)) { for (const l of L.lines) for (const p of l.pts) see(p[0], p[1]); for (const f of L.faces) for (const p of f) see(p[0], p[1]); for (const p of L.points) { see(p.x - (p.r || 0), p.y - (p.r || 0)); see(p.x + (p.r || 0), p.y + (p.r || 0)); } }
  return x0 === Infinity ? null : [x0, y0, x1, y1]; }
// The unit of a drawing that does not state one: the one that gives the drawing a size a site can have. A guess, shown as one.
export function unitGuess(input, mapping) {
  if (input.crs === 'EPSG:4326') return { unit: 'm', how: 'longitude and latitude' };
  if (input.unit) return { unit: input.unit, how: 'stated by the file' };
  const b = rawBox(input, mapping); if (!b) return { unit: 'm', how: 'no geometry to judge by' };
  const side = Math.max(b[2] - b[0], b[3] - b[1]); for (const u of ['m', 'mm', 'cm', 'ft', 'in']) { const s = side * UNIT_M[u]; if (s >= 4 && s <= 1500) return { unit: u, how: `guessed from the size of the drawing (${Math.round(s)} m across in ${u})` }; }
  return { unit: 'm', how: 'the size of the drawing fits no unit: state it' };
}
// does the file use longitude and latitude? (GeoJSON without a stated system, with coordinates that can only be degrees)
export function looksLikeLonLat(input, mapping) { if (input.format !== 'geojson') return false; if (input.crs) return input.crs === 'EPSG:4326'; const b = rawBox(input, mapping); return !!b && b[0] >= -180 && b[2] <= 180 && b[1] >= -90 && b[3] <= 90 && b[2] - b[0] < 0.2 && b[3] - b[1] < 0.2; }

// ---------------------------------------------------------------- geometry helpers
function hull(pts) { const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (P.length < 3) return P; const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  lo.pop(); up.pop(); return lo.concat(up); }
// The axis of a site: u along the long side of the smallest rectangle around the boundary. Where the drawing's own axes fit
// about as well (within 3 % of that rectangle's area) they are kept, so the plan stays as the designer drew it.
export function siteAxis(points) {
  const H = hull(points), box = (dx, dy) => { let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity; for (const p of H) { const u = p[0] * dx + p[1] * dy, v = -p[0] * dy + p[1] * dx; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; } return { dx, dy, u0, u1, v0, v1, w: u1 - u0, h: v1 - v0, area: (u1 - u0) * (v1 - v0) }; };
  const own = box(1, 0); let best = own;
  for (let i = 0; i < H.length; i++) { const a = H[i], b = H[(i + 1) % H.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue; const c = box((b[0] - a[0]) / l, (b[1] - a[1]) / l); if (c.area < best.area) best = c; }
  let how = 'the axes of the drawing';
  if (own.area <= best.area * 1.03) best = own; else { if (best.h > best.w) best = box(-best.dy, best.dx); if (best.dx < 0 || (Math.abs(best.dx) < 1e-9 && best.dy < 0)) best = box(-best.dx, -best.dy); how = 'the long side of the smallest rectangle around the boundary'; }
  const uc = (best.u0 + best.u1) / 2, vc = (best.v0 + best.v1) / 2, ox = Math.round(uc * best.dx - vc * best.dy), oy = Math.round(uc * best.dy + vc * best.dx);
  return { ox, oy, dx: best.dx, dy: best.dy, bearing: mod(Math.atan2(best.dx, best.dy) / RAD, 360), how };
}
const uvOf = (A, x, y) => { const px = x - A.ox, py = y - A.oy; return [px * A.dx + py * A.dy, -px * A.dy + py * A.dx]; };
const xyOf = (A, u, v) => [A.ox + u * A.dx - v * A.dy, A.oy + u * A.dy + v * A.dx];
function uvBox(A, mps) { let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity; for (const mp of mps) for (const p of mp) for (const q of p[0]) { const [u, v] = uvOf(A, q[0], q[1]); if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; } return u0 === Infinity ? null : [u0, v0, u1, v1]; }
const circleRing = (x, y, r, n = 48) => { const o = []; for (let i = 0; i < n; i++) { const t = (2 * Math.PI * i) / n; o.push([x + r * Math.cos(t), y + r * Math.sin(t)]); } o.push(o[0].slice()); return o; };
const mend = (rings) => { const mp = clean([rings]); return mp.length ? safe(() => union(mp), mp) : []; };

// the outlines of a layer as polygons in local metres: closed lines (a ring flagged `hole` cuts the outline before it), and
// circles. Lines that are not closed are counted, not used.
function outlines(L, T, k, { circles = true } = {}) {
  const out = []; let open = 0, cur = null;
  for (const l of L.lines) {
    const ring = l.pts.map((p) => T(p[0], p[1])), n = ring.length, shut = l.closed || (n > 3 && Math.hypot(ring[0][0] - ring[n - 1][0], ring[0][1] - ring[n - 1][1]) < 0.02);
    if (!shut || n < 3) { open++; continue; }
    if (l.hole && cur) { cur.rings.push(closeRing(ring)); continue; }
    cur = { rings: [closeRing(ring)], src: l }; out.push(cur);
  }
  if (circles) for (const p of L.points) if (p.r) { const c = T(p.x, p.y); out.push({ rings: [circleRing(c[0], c[1], p.r * k)], src: p }); }
  return { polys: out.map((o) => ({ mp: mend(o.rings), src: o.src })).filter((o) => areaMP(o.mp) > 0.01), open };
}

// THE OPEN SIDE of a site: the bearing (degrees clockwise from the top of the drawing) from the middle of the boundary towards
// where the least building stands, so that the 3D view can look into the site from there and not at the back of a wall.
// Every building outline within `reach` is walked in 2 m steps; a step counts for its height and for how squarely it stands in
// a direction, and less with distance. null without buildings (the standard view is kept).
export function openSide(boundary, buildings, reach = 70) {
  if (!buildings.length) return null; const [cx, cy] = centroidOf(boundary), score = new Float64Array(72); let any = false;
  for (const b of buildings) { const hgt = b.h ?? 6; for (const p of b.mp) { const r = p[0]; for (let i = 0; i + 1 < r.length; i++) { const L = Math.hypot(r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]), n = Math.max(1, Math.ceil(L / 2));
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = r[i][0] + (r[i + 1][0] - r[i][0]) * t - cx, y = r[i][1] + (r[i + 1][1] - r[i][1]) * t - cy, d = Math.hypot(x, y); if (d > reach || d < 0.5) continue; any = true;
      const brg = Math.atan2(x, y), w = (hgt * (L / n)) / (1 + d / 15); for (let q = 0; q < 72; q++) { const c = Math.cos(brg - (q * 5 * Math.PI) / 180); if (c > 0) score[q] += w * c * c * c * c; } } } } }
  if (!any) return null; let best = 0; for (let q = 1; q < 72; q++) if (score[q] < score[best]) best = q; return best * 5;
}

// ---------------------------------------------------------------- plan
// What the drawing would give as a site, without the terrain surface and the sun (those are computed when it is built).
//   mapping   { layer name: role }                 unit, zUnit   of the drawing ('m', 'cm', 'mm', 'ft', 'in')
//   crs       'local' (a drawing in its own units) | 'EPSG:4326' (longitude, latitude)
//   lat, lon  where the site is, for the sun (read from the drawing when it is in longitude and latitude)
//   northDeg  the direction of true north in the drawing, clockwise from its +y axis (0 = north is up)
//   heights   { layer name: metres } for the buildings or trees of a layer that carry no height of their own
//   habits    { layer name: 'evergreen' | 'deciduous' } for a tree layer whose name does not say
//   name      of the site
// -> { ok, problems: [text], warnings: [text], summary, draft } · `draft` goes to buildSite()
export function planSite(input, { mapping, unit = 'm', zUnit = unit, crs = 'local', lat = null, lon = null, northDeg = 0, heights = {}, habits = {}, name = '' } = {}) {
  const problems = [], warnings = [], lonlat = crs === 'EPSG:4326', k = lonlat ? 1 : UNIT_M[unit], kz = UNIT_M[zUnit] || 1;
  const fail = (text) => ({ ok: false, problems: [text, ...problems], warnings, summary: null, draft: null });
  if (!k) return fail('State the unit of the drawing.');
  const rb = rawBox(input, mapping); if (!rb) return fail('No layer is read as part of the site. Set what each layer is.');
  // from the file's coordinates to local metres, the origin at the middle of the drawing
  let T, origin, drawingNorth = num(northDeg) || 0;
  if (lonlat) {
    const lon0 = (rb[0] + rb[2]) / 2, lat0 = (rb[1] + rb[3]) / 2; if (!(Math.abs(lat0) <= 90 && Math.abs(lon0) <= 180)) return fail('The coordinates are not longitude and latitude. Choose "Drawing units" instead.');
    const e2 = 0.00669437999014, s2 = Math.sin(lat0 * RAD) ** 2, Rn = 6378137 / Math.sqrt(1 - e2 * s2), Rm = (6378137 * (1 - e2)) / (1 - e2 * s2) ** 1.5, kx = RAD * Rn * Math.cos(lat0 * RAD), ky = RAD * Rm;
    T = (x, y) => [(x - lon0) * kx, (y - lat0) * ky]; origin = [lon0, lat0]; lat = lat0; lon = lon0; drawingNorth = 0;
  } else { const ox = Math.round(((rb[0] + rb[2]) / 2) * k), oy = Math.round(((rb[1] + rb[3]) / 2) * k); T = (x, y) => [x * k - ox, y * k - oy]; origin = [ox, oy]; }
  lat = num(lat); lon = num(lon);
  if (lat === null || lon === null) problems.push('State where the site is (latitude and longitude). The sun cannot be computed without it.');
  else if (Math.abs(lat) > 66 || Math.abs(lon) > 180) problems.push('The latitude must lie between 66° south and 66° north, the longitude between -180° and 180°.');

  // ---- the layers, by what they are
  const by = (role) => input.layers.filter((L) => mapping[L.name] === role), S = { open: {}, faces: {}, curves: 0 };
  const take = (role, opt) => { const out = []; for (const L of by(role)) { const o = outlines(L, T, k, opt); if (o.open) S.open[L.name] = o.open; if (L.faces.length && role !== 'mesh') S.faces[L.name] = L.faces.length; for (const p of o.polys) out.push({ ...p, layer: L.name }); } return out; };
  for (const L of usedLayers(input, mapping)) for (const l of L.lines) if (l.curve) S.curves++;
  const bnd = take('boundary', { circles: true }).sort((a, b) => areaMP(b.mp) - areaMP(a.mp));
  const bldP = take('buildings'), hardP = take('paving'), lawnP = take('lawn'), bedP = take('planting'), waterP = take('water');
  if (bnd.length > 1) warnings.push(`${bnd.length} outlines are on the boundary layer: the largest is the site boundary.`);
  // fixed elements: closed outlines, lines (drawn 0.2 m wide so that a distance can be measured to them) and points
  const fixedP = [], fixedPts = [];
  for (const L of by('fixed')) { for (const l of L.lines) { const pts = l.pts.map((p) => T(p[0], p[1])); if (pts.length < 2) continue; const mp = l.closed && pts.length > 2 ? mend([closeRing(pts)]) : safe(() => strokeMP(pts, 0.1), []); if (areaMP(mp) > 0.005) fixedP.push({ mp, layer: L.name, line: !l.closed }); }
    for (const p of L.points) { const c = T(p.x, p.y); if (p.r) fixedP.push({ mp: mend([circleRing(c[0], c[1], p.r * k)]), layer: L.name }); else fixedPts.push({ x: c[0], y: c[1], layer: L.name, block: p.block || null }); } }
  // trees: a circle is a crown, a point or a block is a trunk, a closed outline is a crown outline (its area gives the radius)
  const trees = [];
  for (const L of by('trees')) {
    const layerH = num(heights[L.name]), layerHabit = habits[L.name] || (HABIT_RULES.find(([re]) => re.test(L.name)) || [])[1] || null;
    const add = (x, y, a, aHow, src) => {
      const P = src.props || null, own = src.h ? src.h * kz : propNum(P, HEIGHT_KEYS) !== null ? propNum(P, HEIGHT_KEYS) * kz : null, h = own ?? layerH;
      const pr = propNum(P, CROWN_R_KEYS), pd = propNum(P, CROWN_D_KEYS); if (a === null && (pr !== null || pd !== null)) { a = (pr !== null ? pr : pd / 2) * kz; aHow = 'crown size stated in the file'; }
      const cb = propNum(P, CROWN_B_KEYS), hs = (propStr(P, HABIT_KEYS) || '').toLowerCase(), habit = /evergreen|conifer/.test(hs) ? 'evergreen' : /decid/.test(hs) ? 'deciduous' : layerHabit;
      trees.push({ x, y, a, aHow, h, hHow: own !== null ? 'height stated in the file' : layerH !== null ? `stated for the layer ${L.name} at import` : null, cb: cb !== null ? cb * kz : null, habit, habitHow: habit ? (habit === layerHabit && !hs ? `layer ${L.name}` : 'stated in the file') : null, taxon: propStr(P, TAXON_KEYS), name: propStr(P, NAME_KEYS), layer: L.name });
    };
    for (const p of L.points) { const c = T(p.x, p.y); add(c[0], c[1], p.r ? p.r * k : null, p.r ? 'the crown circle of the drawing' : null, p); }
    const o = outlines(L, T, k, { circles: false }); if (o.open) S.open[L.name] = o.open;
    for (const p of o.polys) { const c = centroidOf(p.mp); add(c[0], c[1], Math.sqrt(areaMP(p.mp) / Math.PI), 'the radius of a circle with the area of the drawn crown outline', p.src); }
  }
  const all = [...bnd.slice(0, 1), ...hardP, ...lawnP, ...bedP, ...waterP].map((p) => p.mp);
  if (!bnd.length && !all.length) return fail('The drawing holds no site boundary and no ground (lawn, planting bed, paving). Set which layer is which, or draw a closed outline around the site.');

  // ---- boundary and site axis
  let boundary, drawn = !!bnd.length, axis;
  if (drawn) { boundary = bnd[0].mp; axis = siteAxis(boundary.flatMap((p) => p[0])); }
  else { axis = siteAxis(all.flatMap((mp) => mp.flatMap((p) => p[0]))); const b = uvBox(axis, all), c = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([u, v]) => xyOf(axis, u, v)); boundary = mend([closeRing(c)]);
    warnings.push('No site boundary is drawn: the rectangle around the lawns, beds, paving and water is used. Draw a closed outline on a boundary layer to state it yourself.'); }
  const bb = uvBox(axis, [boundary]), bw = bb[2] - bb[0], bh = bb[3] - bb[1];
  if (Math.max(bw, bh) > LIMITS.maxSideM) return fail(`The site is ${Math.round(Math.max(bw, bh))} m long. This build analyses a site up to ${LIMITS.maxSideM} m on a 1 m lattice: draw the boundary around the part you design.`);
  if (Math.max(bw, bh) < 3) return fail(`The site is only ${Math.max(bw, bh).toFixed(2)} m long with this unit. Check the unit of the drawing.`);

  // ---- buildings and their heights
  const buildings = bldP.map((p) => { const P = p.src.props || null, own = p.src.h ? p.src.h * kz : propNum(P, HEIGHT_KEYS) !== null ? propNum(P, HEIGHT_KEYS) * kz : null, lh = num(heights[p.layer]), h = own ?? lh;
    return { mp: p.mp, layer: p.layer, name: propStr(P, NAME_KEYS), h: h !== null && h > 0 ? h : null, hHow: own !== null ? 'height stated in the file' : lh !== null ? `stated for the layer ${p.layer} at import` : null }; });

  // ---- context: the boundary with a margin, grown to hold what is drawn around it (up to a limit), on whole metres
  const M = Math.max(8, Math.min(22, Math.round(0.5 * Math.min(bw, bh)))), cap = [bb[0] - LIMITS.contextCapM, bb[1] - LIMITS.contextCapM, bb[2] + LIMITS.contextCapM, bb[3] + LIMITS.contextCapM];
  const around = uvBox(axis, [...buildings.map((b) => b.mp), ...hardP.map((p) => p.mp), ...lawnP.map((p) => p.mp), ...bedP.map((p) => p.mp), ...waterP.map((p) => p.mp), ...fixedP.map((p) => p.mp), ...trees.map((t) => [[circleRing(t.x, t.y, t.a || 0.5, 8)]])]) || bb;
  const cu = [Math.min(bb[0] - M, Math.max(cap[0], around[0] - 3)), Math.min(bb[1] - M, Math.max(cap[1], around[1] - 3)), Math.max(bb[2] + M, Math.min(cap[2], around[2] + 3)), Math.max(bb[3] + M, Math.min(cap[3], around[3] + 3))];
  const ctxUV = [Math.floor(cu[0]), Math.floor(cu[1]), Math.ceil(cu[2]), Math.ceil(cu[3])], cells = (ctxUV[2] - ctxUV[0]) * (ctxUV[3] - ctxUV[1]);
  if (cells > LIMITS.maxCells) return fail(`The site with its surroundings is ${ctxUV[2] - ctxUV[0]} m by ${ctxUV[3] - ctxUV[1]} m. This build analyses up to ${LIMITS.maxCells.toLocaleString('en-CA')} m² on a 1 m lattice.`);
  const ctxRing = closeRing([[ctxUV[0], ctxUV[1]], [ctxUV[2], ctxUV[1]], [ctxUV[2], ctxUV[3]], [ctxUV[0], ctxUV[3]]].map(([u, v]) => xyOf(axis, u, v))), ctxMP = [[ctxRing]];
  let cx0 = Infinity, cy0 = Infinity, cx1 = -Infinity, cy1 = -Infinity; for (const q of ctxRing) { if (q[0] < cx0) cx0 = q[0]; if (q[0] > cx1) cx1 = q[0]; if (q[1] < cy0) cy0 = q[1]; if (q[1] > cy1) cy1 = q[1]; }

  // ---- the plantable framework: the rules of the site pipeline
  const bldU = safe(() => unionMany(buildings.map((b) => b.mp)), []), waterU = safe(() => unionMany(waterP.map((p) => p.mp)), []), hardU = safe(() => unionMany(hardP.map((p) => p.mp)), []), obst = safe(() => union(bldU, waterU), bldU);
  const soft = [...lawnP.map((p) => ({ ...p, type: 'Lawn' })), ...bedP.map((p) => ({ ...p, type: 'PlantingBed' }))], softU = safe(() => unionMany(soft.map((p) => p.mp)), []);
  let own = [], outside = 0;
  for (const s of soft) { const a = areaMP(s.mp), inside = drawn ? areaMP(safe(() => intersection(s.mp, boundary), [])) : a; if (inside < 0.5) { outside++; continue; } if (inside / a >= LIMITS.wholeParcelShare) own.push(s); else outside++; }
  let framework = 'soft-parcels';
  if (!soft.length) { framework = 'open-ground'; own = [{ mp: safe(() => difference(boundary, obst, hardU), boundary), type: 'Ground', layer: null, whole: true }];
    warnings.push('No lawn or planting-bed layer: all ground inside the boundary that is not a building, paving or water is taken as plantable.'); }
  else if (outside) warnings.push(`${outside} lawn or bed outline${outside === 1 ? ' lies' : 's lie'} mostly outside the site boundary and ${outside === 1 ? 'is' : 'are'} drawn but not plantable here.`);
  own.sort((a, b) => uvOf(axis, ...centroidOf(a.mp))[0] - uvOf(axis, ...centroidOf(b.mp))[0]);
  const parcels = [], cands = [], count = {}; let conflicts = 0;
  own.forEach((s, i) => {
    const base = s.whole ? s.mp : safe(() => difference(s.mp, obst), s.mp); let net = dropSmall(s.whole ? base : safe(() => difference(base, hardU), base), LIMITS.minPieceM2), conflict = null;
    if (!s.whole && areaMP(net) < 0.5 * areaMP(s.mp) && areaMP(safe(() => intersection(s.mp, hardU), [])) > 0.5) { conflict = { overlapM2: r3(areaMP(safe(() => intersection(s.mp, hardU), []))), note: 'this lawn or bed outline lies on a paving outline: one of the two is out of place in the drawing. Kept as plantable; check the drawing' }; net = dropSmall(base, LIMITS.minPieceM2); conflicts++; }
    if (!net.length) return;
    count[s.type] = (count[s.type] || 0) + 1; const n = String(i + 1).padStart(2, '0'), nm = (s.type === 'Lawn' ? 'Lawn ' : s.type === 'PlantingBed' ? 'Existing bed ' : 'Ground ') + letter(count[s.type]), ub = uvBox(axis, [s.mp]);
    s.softId = s.layer ? `ss.${String(soft.indexOf(s) + 1).padStart(2, '0')}` : null;
    parcels.push({ id: `lawn.own.${n}`, softscapeId: s.softId, sectionIds: ['section.site'], areaM2: r3(areaMP(s.mp)), netAreaM2: r3(areaMP(net)), uRangeM: [r3(ub[0]), r3(ub[2])], surface: s.type, name: nm, ...(conflict ? { sourceConflict: conflict } : {}) });
    net.slice().sort((a, b) => polyArea(b) - polyArea(a)).forEach((p, j, arr) => cands.push({ id: `cp.own.${n}` + (arr.length === 1 ? '' : String.fromCharCode(97 + j)), lawnId: `lawn.own.${n}`, softscapeId: s.softId, sectionId: 'section.site', surface: s.type, name: nm, mp: [p], ...(conflict ? { sourceConflict: conflict, provisional: true } : {}) }));
  });
  if (conflicts) warnings.push(`${conflicts} lawn or bed outline${conflicts === 1 ? '' : 's'} lie${conflicts === 1 ? 's' : ''} on paving in the drawing. ${conflicts === 1 ? 'It is' : 'They are'} kept as plantable: check which is right.`);
  if (!cands.length) problems.push('Nothing in the drawing can be planted: no lawn, no bed and no open ground inside the boundary. Set which layer holds the lawns or beds.');
  // ground inside the boundary that no layer classifies, kept as its own objects so that it is seen and questioned
  const uncl = soft.length ? dropSmall(safe(() => difference(boundary, hardU, softU, obst), []), 1).filter((p) => { let per = 0; const r = p[0]; for (let i = 0; i + 1 < r.length; i++) per += Math.hypot(r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]); return polyArea(p) / per > 0.15; }) : [];

  // ---- what is missing
  const noH = buildings.filter((b) => b.h === null).length, tNoH = trees.filter((t) => t.h === null).length, tNoA = trees.filter((t) => t.a === null && t.h === null).length;
  if (noH) warnings.push(`${noH} of ${buildings.length} building${buildings.length === 1 ? '' : 's'} ${noH === 1 ? 'has' : 'have'} no height: ${noH === 1 ? 'it casts' : 'they cast'} no shade in the sun analysis until one is stated.`);
  if (tNoH) warnings.push(`${tNoH} of ${trees.length} tree${trees.length === 1 ? '' : 's'} ${tNoH === 1 ? 'has' : 'have'} no height: ${tNoH === 1 ? 'it casts' : 'they cast'} no shade in the sun analysis until one is stated.`);
  for (const [n, c] of Object.entries(S.open)) warnings.push(`${c} line${c === 1 ? '' : 's'} on ${n} ${c === 1 ? 'is' : 'are'} not closed and ${c === 1 ? 'was' : 'were'} not used as an outline.`);
  for (const [n, c] of Object.entries(S.faces)) warnings.push(`${c.toLocaleString('en-CA')} mesh faces on ${n} were not used: an outline is read from closed lines.`);
  if (S.curves) warnings.push(`${S.curves} curve${S.curves === 1 ? ' was' : 's were'} read as short straight pieces.`);
  const terr = { contours: by('contours').reduce((a, L) => a + L.lines.length, 0), faces: by('mesh').reduce((a, L) => a + L.faces.length, 0) }; terr.kind = terr.faces ? 'mesh' : terr.contours ? 'contours' : null;
  if (!terr.kind) warnings.push('The drawing holds no terrain (contours or a mesh): the site is built level, and slope is not known.');
  const far = (x, y) => { const [u, v] = uvOf(axis, x, y); return u < bb[0] - LIMITS.obstacleReachM || u > bb[2] + LIMITS.obstacleReachM || v < bb[1] - LIMITS.obstacleReachM || v > bb[3] + LIMITS.obstacleReachM; };
  const farB = buildings.filter((b) => far(...centroidOf(b.mp))).length; if (farB) warnings.push(`${farB} building${farB === 1 ? ' is' : 's are'} further than ${LIMITS.obstacleReachM} m from the site and ${farB === 1 ? 'is' : 'are'} left out of the sun analysis.`);

  const sum = (a) => r3(a.reduce((s, p) => s + areaMP(p.mp), 0));
  const summary = { boundary: { areaM2: r3(areaMP(boundary)), drawn, sizeM: [r3(bw), r3(bh)] }, context: { sizeM: [ctxUV[2] - ctxUV[0], ctxUV[3] - ctxUV[1]], cells },
    buildings: { n: buildings.length, withHeight: buildings.length - noH }, paving: { n: hardP.length, areaM2: sum(hardP) }, lawn: { n: lawnP.length, areaM2: sum(lawnP) }, planting: { n: bedP.length, areaM2: sum(bedP) },
    water: { n: waterP.length, areaM2: sum(waterP) }, fixed: { n: fixedP.length + fixedPts.length }, trees: { n: trees.length, withHeight: trees.length - tNoH, withCrown: trees.filter((t) => t.a !== null).length, noSize: tNoA },
    plantable: { n: cands.length, areaM2: r3(cands.reduce((s, c) => s + areaMP(c.mp), 0)), framework }, unclassifiedM2: r3(areaMP(uncl)), terrain: terr, location: lat !== null && lon !== null ? { lat, lon, northDeg: drawingNorth } : null };
  const open = openSide(boundary, buildings);
  const draft = { open, input, mapping, name: String(name || '').trim(), unit: lonlat ? 'degrees' : unit, zUnit, crs, kz, T, origin, lat, lon, northDeg: drawingNorth, axis, ctxUV, ctxMP, ctxBox: [cx0, cy0, cx1, cy1], boundary, drawn, bb, buildings, hardP, soft, waterP, fixedP, fixedPts, trees, parcels, cands, uncl, framework, far, terr };
  return { ok: !problems.length, problems, warnings, summary, draft };
}

// ---------------------------------------------------------------- terrain
// The ground on a 1 m grid around the context. From the contours or the mesh of the drawing where it has them (the routine
// of Site Assembly); where the drawing says nothing the nearest known height is continued, and how much that is is recorded.
// A drawing without terrain gives level ground at 0 m, named as such.
function buildTerrain(D, date) {
  const m = LIMITS.terrainMarginM, x0 = Math.floor(D.ctxBox[0] - m), y0 = Math.floor(D.ctxBox[1] - m), nx = Math.ceil(D.ctxBox[2] + m) - x0, ny = Math.ceil(D.ctxBox[3] + m) - y0, g = { x0, y0, cellM: 1, nx, ny }, n = nx * ny;
  const inCtx = (i, j) => { const [u, v] = uvOf(D.axis, x0 + i + 0.5, y0 + j + 0.5); return u >= D.ctxUV[0] && u <= D.ctxUV[2] && v >= D.ctxUV[1] && v <= D.ctxUV[3]; };
  let Z = null, info = null;
  if (D.terr.kind) {
    const P = (p) => { const q = D.T(p[0], p[1]); return [q[0], q[1], p[2] === null || p[2] === undefined ? null : p[2] * D.kz]; };
    const S = latticeSurface(g, D.input, D.mapping, P); Z = S.Z; let known = 0, kc = 0, nc = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const has = !Number.isNaN(Z[j * nx + i]); if (has) known++; if (inCtx(i, j)) { nc++; if (has) kc++; } }
    if (!known) throw new AssemblyError('NOT_ON_SITE', 'The contours or the mesh do not lie on the site. Check the unit of the heights and of the drawing.');
    // continue the nearest known height into the cells the drawing leaves open (breadth first, four neighbours)
    if (known < n) { const q = new Int32Array(n); let a = 0, b = 0; for (let o = 0; o < n; o++) if (!Number.isNaN(Z[o])) q[b++] = o; while (a < b) { const o = q[a++], i = o % nx, j = (o - i) / nx; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const p = jj * nx + ii; if (Number.isNaN(Z[p])) { Z[p] = Z[o]; q[b++] = p; } } } }
    info = { method: S.method, detail: S.detail, used: S.used, coverage: nc ? kc / nc : 0 };
  }
  let lo = Infinity, hi = -Infinity; if (Z) for (const v of Z) { if (v < lo) lo = v; if (v > hi) hi = v; } else { lo = 0; hi = 0; }
  if (hi - lo > 300) throw new AssemblyError('BAD_HEIGHTS', `The heights span ${Math.round(hi - lo)} m across the site. Check the unit of the heights.`);
  const zOff = Math.floor(lo), sc = hi - zOff < 32 ? 0.001 : 0.01, tz = new Int16Array(n); if (Z) for (let o = 0; o < n; o++) tz[o] = Math.max(-32768, Math.min(32767, Math.round((Z[o] - zOff) / sc)));
  const grid = { file: 'terrain.bin', dtype: 'int16-le', unit: `${sc === 0.001 ? 'mm' : 'cm'} above zOffsetM`, zScale: sc, zOffsetM: zOff, x0, y0, cellM: 1, nx, ny, registration: 'cell centres at x0 + (i + 0.5) * cellM, y0 + (j + 0.5) * cellM; row j = 0 is the southern row', interpolation: 'bilinear between cell centres' };
  const sampleZ = (x, y) => { const fx = Math.max(0, Math.min(nx - 1, x - x0 - 0.5)), fy = Math.max(0, Math.min(ny - 1, y - y0 - 0.5)), ix = Math.min(nx - 2, Math.floor(fx)), iy = Math.min(ny - 2, Math.floor(fy)), tx = fx - ix, ty = fy - iy, o = iy * nx + ix; return zOff + ((tz[o] * (1 - tx) + tz[o + 1] * tx) * (1 - ty) + (tz[o + nx] * (1 - tx) + tz[o + nx + 1] * tx) * ty) * sc; };
  const st = (keep) => { let a = Infinity, b = -Infinity, s = 0, c = 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (!keep(i, j)) continue; const z = zOff + tz[j * nx + i] * sc; if (z < a) a = z; if (z > b) b = z; s += z; c++; } return c ? { minM: r3(a), maxM: r3(b), meanM: r3(s / c), cells: c } : { minM: null, maxM: null, meanM: null, cells: 0 }; };
  const inB = (i, j) => { const x = x0 + i + 0.5, y = y0 + j + 0.5; for (const p of D.boundary) { let c = false; const r = p[0]; for (let a = 0, b = r.length - 1; a < r.length; b = a++) if ((r[a][1] > y) !== (r[b][1] > y) && x < ((r[b][0] - r[a][0]) * (y - r[a][1])) / (r[b][1] - r[a][1]) + r[a][0]) c = !c; if (c) return true; } return false; };
  const sc0 = st(inCtx), ss = st(inB), flat = !info, src = flat ? 'No terrain in the drawing' : `${info.method === 'mesh' ? 'Mesh' : 'Contours'} · ${D.input.name}`;
  const evidence = flat ? { status: 'estimated', sourceId: SOURCE_ID, date, method: 'no terrain in the drawing: the ground is taken as level at 0 m', resolutionM: 1, uncertainty: 'the real ground is not known: slope, drainage and every height are to be measured on site or imported as contours' }
    : { status: 'user_defined', sourceId: SOURCE_ID, date, method: `built from the designer's drawing: ${info.detail}`, resolutionM: 1, uncertainty: `the drawing covers ${Math.round(info.coverage * 100)} % of the site and its surroundings${info.coverage < 0.995 ? '; elsewhere the nearest known height is continued level, which is not data' : ''}; steps, kerbs and walls are only in it where the drawing draws them` };
  const lines = flat ? [] : contourLines({ tg: grid, tz }, 0.25, 1);
  const terrain = { grid, verticalDatum: flat ? 'none: level ground at 0 m' : 'the heights of the drawing (datum not stated)', verticalExaggeration: 1.0, statsInContext: { minM: sc0.minM, maxM: sc0.maxM, meanM: sc0.meanM }, statsInStudyArea: ss, survey: { sourceId: SOURCE_ID, date, label: src, short: flat ? 'Level (no terrain)' : info.method === 'mesh' ? 'Input mesh' : 'Input contours' }, evidence,
    contours: { intervalM: 0.25, indexEveryM: 1.0, note: 'drawn from the terrain grid; queries read the grid itself', lines }, ...(flat ? {} : { coverageOfContext: r3(info.coverage) }) };
  return { terrain, tz, sampleZ, flat, info };
}

// ---------------------------------------------------------------- region
// Which recorded places count as local for a site at lat, lon. The plant records of this project that name a place are
// records of Metro Vancouver; a site inside it reads them as the other sites do. Anywhere else there is no regional record,
// and that is what the region says: a plant is never called local to a place the records do not cover.
export const METRO_VANCOUVER_BOX = { lat: [49.0, 49.42], lon: [-123.3, -122.4] };
export function regionFor(siteId, lat, lon, metro = null) {
  const B = METRO_VANCOUVER_BOX, inside = lat >= B.lat[0] && lat <= B.lat[1] && lon >= B.lon[0] && lon <= B.lon[1], at = `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`;
  if (inside && metro) return { format: metro.format, version: metro.version, siteId, regionId: metro.regionId, label: 'Metro Vancouver · coastal Pacific Northwest', origin: `derived from the stated location of the imported site (${at}): inside the Metro Vancouver box of this build (latitude ${B.lat.join(' to ')}, longitude ${B.lon.join(' to ')})`,
    places: { site: 'place:vancouver', tiers: metro.places.tiers, tierMeaning: metro.places.tierMeaning, added: metro.places.added || [] }, jurisdiction: { statement: 'Not determined for an imported site: which municipal plant lists, by-laws or maintenance rules apply is for the designer to check.', evidence: null, consequence: metro.jurisdiction ? metro.jurisdiction.consequence : null },
    climate: metro.climate ? { ...metro.climate, scale: 'regional: one airport station of Metro Vancouver; no micro-climate is derived for the site' } : null, hardiness: null, hardinessNote: 'No hardiness zone is recorded for an imported site: the zone of this build was read for one point on the UBC campus and is not carried to another place.', water: metro.water || null, sourceRefs: (metro.sourceRefs || []).filter((s) => s !== 'nrcan-plant-hardiness'), location: { lat, lon, basis: 'stated by the designer at import' }, sources: [] };
  const na = lat >= 15 && lat <= 75 && lon >= -170 && lon <= -50;
  return { format: 'planting-intelligence/region-context', version: '1.1.0', siteId, regionId: 'region:unrecorded', label: 'No regional plant records for this place', origin: `derived from the stated location of the imported site (${at}): outside the region this build holds plant records for (Metro Vancouver)`,
    places: { site: null, tiers: { direct: [], regional: [], broader: na ? ['place:north_america', 'place:global'] : ['place:global'] }, tierMeaning: { direct: 'no record of this build is local to this site', regional: 'no record of this build is regional to this site', broader: 'stated without a region', elsewhere: 'recorded for another region (Metro Vancouver, British Columbia, the United Kingdom …): usable as plant description or as composition logic, never as proof of local suitability', none: 'the record names no place' }, added: [] },
    jurisdiction: { statement: 'Not determined for an imported site.', evidence: null, consequence: 'no plant list or by-law is treated as applicable' }, climate: null, hardiness: null, hardinessNote: 'No hardiness zone is recorded for this place.', water: null, sourceRefs: [], location: { lat, lon, basis: 'stated by the designer at import' }, sources: [] };
}

// ---------------------------------------------------------------- build
// -> { doc, terrain: ArrayBuffer, sun: ArrayBuffer, sunBase: { meta, buf }, region, report }. `metroRegion` is the region record
// of Metro Vancouver (data/main-mall/region.json) when the caller has it; `onProgress(text, fraction)` reports the sun analysis.
export async function buildSite(draft, { metroRegion = null, onProgress = null, now = new Date() } = {}) {
  const D = draft, t0 = performance.now(), date = now.toISOString().slice(0, 10), file = D.input.name, A = D.axis;
  const ev = (status, method, uncertainty) => ({ status, sourceId: SOURCE_ID, date, method, ...(uncertainty ? { uncertainty } : {}) }), drawnEv = (layer, what) => ev('user_defined', `${what} from the layer ${layer} of the designer's drawing (${file})`, 'as drawn: not checked against a survey');
  const T = buildTerrain(D, date), z = T.sampleZ;

  const buildings = D.buildings.map((b, i) => { const g = gj(roundMP(b.mp)), a = r3(areaMP(b.mp)), c = centroidOf(b.mp), baseZ = r3(z(c[0], c[1])), hEv = b.h !== null ? ev('user_defined', b.hHow) : { status: 'unknown', method: null, uncertainty: 'the drawing gives no height: this building casts no shade in the sun analysis' };
    return { id: `bld.${String(i + 1).padStart(2, '0')}`, name: b.name || `Building ${i + 1}`, shortName: b.name || `Building ${i + 1}`, geometry: g, footprintAreaM2: a, baseZ, heightM: { value: r3(b.h), unit: 'm', evidence: hEv }, inContext: true, distanceToContextM: 0,
      parts: b.h !== null ? [{ geometry: g, heightM: Math.round(b.h * 100) / 100, areaM2: a, evidence: ev('user_defined', `${b.hHow}, applied to the whole outline`, 'one height for the whole outline: lower wings and roof steps are not in it') }] : [], evidence: drawnEv(b.layer, 'outline'), drawingLayer: b.layer }; });
  const hardscape = D.hardP.map((p, i) => ({ id: `hs.${String(i + 1).padStart(2, '0')}`, type: /drive|road|car|park|车/i.test(p.layer) ? 'Driveway' : 'Pedestrian', geometry: gj(roundMP(p.mp)), areaM2: r3(areaMP(p.mp)), evidence: drawnEv(p.layer, 'outline'), drawingLayer: p.layer }));
  const softscape = D.soft.map((p, i) => ({ id: `ss.${String(i + 1).padStart(2, '0')}`, type: p.type, geometry: gj(roundMP(p.mp)), areaM2: r3(areaMP(p.mp)), evidence: drawnEv(p.layer, 'outline'), drawingLayer: p.layer }));
  const fixed = [];
  D.waterP.forEach((p, i) => fixed.push({ id: `fx.water.${String(i + 1).padStart(2, '0')}`, kind: 'waterFeature', name: `Water ${i + 1}`, geometry: gj(roundMP(p.mp)), areaM2: r3(areaMP(p.mp)), retain: true, evidence: drawnEv(p.layer, 'outline'), drawingLayer: p.layer }));
  D.fixedP.forEach((p, i) => fixed.push({ id: `fx.fixed.${String(i + 1).padStart(2, '0')}`, kind: 'fixedElement', name: `${p.layer} ${i + 1}`, geometry: gj(roundMP(p.mp)), areaM2: r3(areaMP(p.mp)), retain: true, ...(p.line ? { drawnAs: 'a line, kept 0.2 m wide' } : {}), evidence: drawnEv(p.layer, p.line ? 'line' : 'outline'), drawingLayer: p.layer }));
  D.fixedPts.forEach((p, i) => fixed.push({ id: `fx.point.${String(i + 1).padStart(2, '0')}`, kind: 'fixedPoint', name: p.block || `${p.layer} ${i + 1}`, geometry: { type: 'Point', coordinates: [r3(p.x), r3(p.y)] }, retain: true, evidence: drawnEv(p.layer, 'point'), drawingLayer: p.layer }));
  D.uncl.forEach((p, i) => fixed.push({ id: `fx.unclassified.${String(i + 1).padStart(2, '0')}`, kind: 'unclassifiedGround', name: 'Ground the drawing does not classify', geometry: gj(roundMP([p])), areaM2: r3(polyArea(p)), retain: true, provisional: true,
    evidence: { status: 'unknown', sourceId: SOURCE_ID, method: 'site boundary minus every paving, lawn, bed, building and water outline of the drawing', uncertainty: 'the surface is not known: to be read on site; kept out of the plantable framework' } }));
  const inB = (x, y) => { for (const p of D.boundary) { let c = false; const r = p[0]; for (let a = 0, b = r.length - 1; a < r.length; b = a++) if ((r[a][1] > y) !== (r[b][1] > y) && x < ((r[b][0] - r[a][0]) * (y - r[a][1])) / (r[b][1] - r[a][1]) + r[a][0]) c = !c; if (c) return true; } return false; };
  const inCtx = (x, y) => { const [u, v] = uvOf(A, x, y); return u >= D.ctxUV[0] && u <= D.ctxUV[2] && v >= D.ctxUV[1] && v <= D.ctxUV[3]; };
  const trees = D.trees.map((t, i) => {
    // sizes the drawing does not give: the display proxies of the site pipeline, marked as estimates (never for a height)
    let a = t.a, aEv = a !== null ? ev('user_defined', t.aHow) : { status: 'unknown' }, cb = t.cb, cbEv = cb !== null ? ev('user_defined', 'crown base stated in the file') : { status: 'unknown' };
    if (a === null && t.h !== null) { a = Math.round(Math.min(6, Math.max(1.2, 0.25 * t.h)) * 100) / 100; aEv = { status: 'estimated', method: 'display proxy: 0.25 x height, limited to 1.2-6 m; not measured', uncertainty: 'not a basis for precise shade' }; }
    if (cb !== null && (t.h === null || cb >= t.h || cb < 0)) { cb = null; cbEv = { status: 'unknown' }; }
    if (cb === null && t.h !== null) { cb = Math.round(0.35 * t.h * 100) / 100; cbEv = { status: 'estimated', method: 'display proxy: 0.35 x height' }; }
    return { id: `tree.${String(i + 1).padStart(3, '0')}`, geometry: { type: 'Point', coordinates: [r3(t.x), r3(t.y)] }, groundZ: r3(z(t.x, t.y)), taxon: t.taxon || null, commonName: t.name || null, genus: t.taxon ? t.taxon.split(/\s+/)[0].toLowerCase() : null,
      heightM: { value: r3(t.h), unit: 'm', evidence: t.h !== null ? ev('user_defined', t.hHow) : { status: 'unknown', uncertainty: 'the drawing gives no height: this tree casts no shade in the sun analysis' } }, crownRadiusM: { value: r3(a), unit: 'm', evidence: aEv }, crownBaseM: { value: r3(cb), unit: 'm', evidence: cbEv }, dbhCm: null,
      leafHabit: { value: t.habit || null, evidence: t.habit ? { status: 'user_defined', method: t.habitHow } : { status: 'unknown', method: null } }, form: t.habit === 'evergreen' ? 'conifer' : t.habit === 'deciduous' ? 'broadleaf' : 'unknown', present: true, alive: null, sourceStatus: null, retain: true,
      inContext: inCtx(t.x, t.y), inStudyArea: inB(t.x, t.y), rootZone: { value: null, evidence: { status: 'unknown', method: null, uncertainty: 'no root survey; no protection radius is assumed' } }, evidence: drawnEv(t.layer, 'position'), drawingLayer: t.layer };
  });
  const candEv = { status: 'calculated', inputIds: [SOURCE_ID], method: D.framework === 'open-ground' ? 'ground inside the site boundary minus buildings, paving and water of the drawing' : 'whole lawn or planting-bed outline of the drawing minus paving, buildings and water', uncertainty: 'candidate mask only: what grows there now, tree root zones, irrigation, drainage and buried services are not surveyed; not a construction permission' };
  const candidates = D.cands.map(({ mp, ...c }) => ({ ...c, geometry: gj(roundMP(mp)), areaM2: r3(areaMP(mp)), evidence: candEv }));

  // ---- the sun
  const say = (f) => { if (onProgress) onProgress('Computing sun exposure', f); };
  const obstB = buildings.map((b, i) => ({ b, src: D.buildings[i] })).filter(({ b, src }) => b.parts.length && !D.far(...centroidOf(src.mp))).map(({ b, src }) => ({ mp: src.mp, top: b.baseZ + b.parts[0].heightM }));
  const obstT = trees.filter((t) => t.heightM.value !== null && t.crownRadiusM.value !== null && t.crownBaseM.value !== null && !D.far(...t.geometry.coordinates)).map((t) => ({ id: t.id, x: t.geometry.coordinates[0], y: t.geometry.coordinates[1], groundZ: t.groundZ, h: t.heightM.value, cb: t.crownBaseM.value, a: t.crownRadiusM.value, habit: t.leafHabit.value }));
  let gx0 = D.ctxBox[0], gy0 = D.ctxBox[1], gx1 = D.ctxBox[2], gy1 = D.ctxBox[3]; const grow = (x, y, r = 0) => { if (x - r < gx0) gx0 = x - r; if (x + r > gx1) gx1 = x + r; if (y - r < gy0) gy0 = y - r; if (y + r > gy1) gy1 = y + r; };
  for (const o of obstB) for (const p of o.mp) for (const q of p[0]) grow(q[0], q[1]); for (const t of obstT) grow(t.x, t.y, t.a);
  const G = { x0: Math.floor(gx0 - 2), y0: Math.floor(gy0 - 2), x1: Math.ceil(gx1 + 2), y1: Math.ceil(gy1 + 2) };
  const sunR = await buildSun({ axis: A, ctxUV: D.ctxUV, grid: G, buildings: obstB, trees: obstT, sampleZ: z, lat: D.lat, lon: D.lon, northDeg: D.northDeg, onProgress: say });
  const noShadeB = buildings.length - obstB.length, noShadeT = trees.length - sunR.treesUsed;
  const sun = { ...sunR.sun, evidence: { status: 'calculated', inputIds: [SOURCE_ID], date, method: 'ray march towards the sun on a 1 m obstacle grid, 10 min steps, computed in the page from the drawing', resolutionM: 1.0,
    uncertainty: `clear-sky geometry only; no weather, no diffuse light, crowns opaque or absent; only what is in the drawing casts shade${noShadeB ? `; ${noShadeB} building${noShadeB === 1 ? '' : 's'} without a height cast no shade` : ''}${noShadeT ? `; ${noShadeT} tree${noShadeT === 1 ? '' : 's'} without a height cast no shade` : ''}; the last shaded cell has 1 m / 10 min granularity (about +/- 0.3 h); leaf-on dates are an assumption` },
    obstaclesOutsideContext: { note: 'a built site holds every obstacle it knows in its own layers; what stands outside the drawing is not in the analysis', buildings: [], treeCount: 0 }, analysisVersion: hashBytes(sunR.planes) };

  // ---- the record
  const id = 'own-' + hash8(file + '|' + now.toISOString() + '|' + r3(areaMP(D.boundary))), nm = D.name || file.replace(/\.[a-z0-9]+$/i, ''), bArea = r3(areaMP(D.boundary)), bGeo = gj(roundMP(D.boundary));
  const uc = (D.bb[0] + D.bb[2]) / 2, vc = (D.bb[1] + D.bb[3]) / 2, cut = (a, b) => [...xyOf(A, ...a), ...xyOf(A, ...b)].map(r3);
  const layers = { buildings, hardscape, softscape, existingTrees: trees, fixedElements: fixed, lawnParcels: D.parcels, candidatePlantable: candidates };
  const S = D, toVerify = [
    { what: 'Site boundary', state: S.drawn ? 'as drawn' : 'provisional', why: S.drawn ? 'the closed outline of the boundary layer of the drawing; not an ownership or construction boundary unless you know it is' : 'no boundary is drawn: the rectangle around the ground layers of the drawing is used' },
    { what: 'Buildings', state: noShadeB ? 'heights missing' : 'as drawn', why: `${buildings.length} outline${buildings.length === 1 ? '' : 's'} from the drawing${buildings.length ? `; ${buildings.length - noShadeB} with a height` : ''}${noShadeB ? `; ${noShadeB} without one cast no shade, so sun exposure near them is too high` : ''}. One height for a whole outline: roof steps are not in it` },
    { what: 'Existing trees', state: noShadeT ? 'sizes missing' : 'as drawn', why: `${trees.length} from the drawing; positions and crowns as drawn${noShadeT ? `; ${noShadeT} without a height cast no shade` : ''}. Species, health and growth are not in the model unless the file states them` },
    { what: 'What stands outside the drawing', state: 'unknown', why: 'a neighbouring building, a street tree or a slope that is not drawn casts no shade here: sun exposure at the edges is an upper bound' },
    { what: 'Terrain', state: T.flat ? 'not in the drawing' : 'as drawn', why: T.flat ? 'no contours and no mesh: the site is level at 0 m and slope reads 0 %. Import contours to state the ground' : `${T.info.method === 'mesh' ? 'the mesh' : 'the contours'} of the drawing, on a 1 m grid; ${Math.round(T.info.coverage * 100)} % of the site and its surroundings covered` },
    { what: 'Shrubs, perennials and ground cover in the planting beds', state: 'unknown', why: 'a bed outline says where planting is, not what grows there' },
    { what: 'Soil, drainage, irrigation, buried services', state: 'unknown', why: 'no record collected; nothing is assumed' },
    { what: 'Location and north', state: 'stated at import', why: `${D.lat.toFixed(4)}°, ${D.lon.toFixed(4)}°; true north ${D.northDeg ? `${D.northDeg}° clockwise from the top of the drawing` : 'at the top of the drawing'}. Used for the sun only` },
    ...(S.uncl.length ? [{ what: 'Ground the drawing does not classify', state: 'unknown', why: `${r3(areaMP(S.uncl))} m² inside the boundary is on no paving, lawn, bed, building or water layer` }] : []),
  ];
  const doc = { schema: SITE_SCHEMA, schemaVersion: SITE_SCHEMA_VERSION,
    site: { id, name: nm, shortName: nm, extentDescription: `Built in the page from the drawing ${file}: ${bArea} m² inside the site boundary.`, phase: '01 environmental site model', built: now.toISOString(), dataVersion: '0.1.0', provisional: true, origin: 'import', builder: `sitebuild ${SITEBUILD_VERSION}`,
      boundary: { sectionId: 'section.site', statement: S.drawn ? 'the closed outline on the boundary layer of the drawing' : 'not drawn: the rectangle around the ground layers of the drawing', areaM2: bArea },
      plantableFramework: { rule: D.framework, statement: D.framework === 'open-ground' ? 'the plantable framework is the ground inside the site boundary that is not a building, paving or water in the drawing' : 'the plantable framework is every lawn and planting-bed outline of the drawing that lies in the site, whole, minus paving, buildings and water', notIncluded: 'ground the drawing does not classify, and outlines that lie mostly outside the boundary' },
      ...(D.open === null ? {} : { view: { axoAzDeg: mod(D.open + 180, 360), openSideBearingDeg: D.open, note: 'the 3D view looks into the site from its open side: the bearing from the middle of the boundary towards where the least building stands; the view looks the opposite way' } }),
      sectionCuts: [{ id: 'long', label: 'Along the site', cut: cut([D.bb[0] - 3, vc], [D.bb[2] + 3, vc]) }, { id: 'cross', label: 'Across the site', cut: cut([uc, D.bb[1] - 3], [uc, D.bb[3] + 3]) }], defaultCut: 'cross', toVerify, pieceWord: 'area' },
    georef: { frameId: 'OWN-LOCAL', projectedCrs: null, originEN: D.crs === 'EPSG:4326' ? [0, 0] : D.origin, originLonLat: [D.lon, D.lat], axes: 'x = right of the drawing, y = up of the drawing, z = up; metres', verticalDatum: T.terrain.verticalDatum, meridianConvergenceDeg: -D.northDeg, trueNorthGridAzimuthDeg: D.northDeg, pointScaleFactor: 1,
      frameNote: D.crs === 'EPSG:4326' ? 'local metres on the tangent plane at the middle of the drawing (longitude, latitude of the file)' : `the drawing's own frame in metres, moved so that the middle of the drawing is the origin (${D.origin[0]}, ${D.origin[1]} m in the drawing)`,
      drawing: { file, format: D.input.format, unit: D.unit, heightsIn: D.zUnit, coordinates: D.crs }, siteLonLat: [D.lon, D.lat], locationBasis: D.crs === 'EPSG:4326' ? 'the coordinates of the file' : 'stated by the designer at import',
      mallAxis: { origin: [A.ox, A.oy], dir: [A.dx, A.dy], bearingGridDeg: r3(A.bearing), definition: `u along ${A.how}`, role: 'site axis' },
      contextExtent: { uv: D.ctxUV, geometry: gj(roundMP(D.ctxMP)), areaM2: (D.ctxUV[2] - D.ctxUV[0]) * (D.ctxUV[3] - D.ctxUV[1]) }, analysisExtent: { description: 'the buildings and trees of the drawing inside this square are used for shade', bboxLocal: [G.x0, G.y0, G.x1, G.y1] } },
    sources: [{ id: SOURCE_ID, title: `${file} (the designer's drawing)`, publisher: 'the designer of this project', accessed: date, license: 'the designer\'s own file; it stays in this browser', crs: D.crs === 'EPSG:4326' ? 'longitude, latitude' : `drawing units (${D.unit})`, status: 'user_defined', notes: `read by Site Assembly; layers: ${Object.entries(D.mapping).filter(([, r]) => r !== 'ignore').map(([n, r]) => `${n} as ${ROLE_LABEL[r] || r}`).join('; ')}` }],
    climate: null,
    sections: [{ id: 'section.site', name: 'Site', alias: null, official: null, provisional: true, geometry: bGeo, areaM2: bArea, evidence: ev(S.drawn ? 'user_defined' : 'calculated', S.drawn ? `the boundary layer of the designer's drawing (${file})` : 'the rectangle around the ground layers of the drawing', 'a study boundary: not an ownership, management or construction boundary unless the designer knows it is') }],
    layers, terrain: T.terrain,
    environment: {
      elevation: { unit: 'm', datum: T.terrain.verticalDatum, derivedFrom: 'terrain.grid', evidence: T.terrain.evidence, coverage: 'whole terrain grid', note: 'same grid as the terrain mesh; there is no second elevation dataset' },
      slope: { unit: '%', alsoReported: 'degrees; aspect in degrees clockwise from the top of the drawing (downslope direction)', method: 'Horn 3 x 3 finite differences with a 1 m step on the bilinear terrain surface, computed at query time', stepM: 1.0, aspectNullBelowPercent: 0.5,
        evidence: { status: T.flat ? 'estimated' : 'calculated', inputIds: [SOURCE_ID], resolutionM: 2.0, uncertainty: T.flat ? 'no terrain in the drawing: the ground is taken as level, so slope reads 0 % everywhere and is not known' : 'read over a 3 m window of a 1 m grid built from the drawing; steps and walls are slopes here unless the drawing breaks the contours at them' } },
      sunExposure: sun,
      soilMoisture: { unit: 'class (dry / moist / wet) or volumetric %', value: null, observations: [], evidence: { status: 'unknown', method: null, uncertainty: 'no observation, irrigation or drainage record for this site has been collected' }, note: 'terrain is never used to state moisture' },
      soilPH: { unit: 'pH', value: null, samples: [], evidence: { status: 'unknown', method: null, uncertainty: 'no soil test; no regional value is spread over the site' } },
      soilCharacteristics: { fields: Object.fromEntries([['texture', 'class'], ['effectiveDepthM', 'm'], ['drainage', 'class'], ['compaction', 'class'], ['organicMatterPct', '%']].map(([k, u]) => [k, { value: null, unit: u, evidence: { status: 'unknown' } }])), note: 'each field is missing independently; no soil profile is drawn' },
      proximity: { unit: 'm', method: 'exact horizontal distance to the nearest boundary of the target geometry, computed at query time; 0 inside a target polygon',
        targets: [{ id: 'path', label: 'Path or paved surface', from: 'layers.hardscape (all types)' }, { id: 'building', label: 'Building', from: 'layers.buildings footprints' }, { id: 'treeTrunk', label: 'Tree trunk', from: 'layers.existingTrees points (present)' }, { id: 'treeCrown', label: 'Tree crown edge', from: 'trunk distance minus crown radius, 0 under a crown; null if no tree has a crown radius' }, { id: 'fixed', label: 'Fixed element', from: 'layers.fixedElements' }, { id: 'water', label: 'Water feature', from: 'fixedElements of kind waterFeature' }],
        evidence: { status: 'calculated', inputIds: [SOURCE_ID], uncertainty: 'inherits the accuracy of the drawing; a distance is not a clearance rule' } },
    },
    overrides: [],
    futureLayers: { designExtent: { status: 'interactive', unit: 'candidatePlantable ids' }, plantingBeds: null, environmentalCells: null, bedEnvironmentOverlay: null, plantingMix: null, plantInstances: null, note: 'null = not produced by the site model; no placeholder data' },
  };
  doc.site.geometryVersion = hash16(JSON.stringify(layers) + JSON.stringify(doc.sections)); doc.site.terrainVersion = hashBytes(T.tz); sun.geometryVersion = doc.site.geometryVersion;
  const region = regionFor(id, D.lat, D.lon, metroRegion);
  const report = { builder: SITEBUILD_VERSION, file, ms: Math.round(performance.now() - t0), sunMs: sunR.ms, lattice: [sun.storage.lattice.nu, sun.storage.lattice.nv], terrainGrid: [T.terrain.grid.nx, T.terrain.grid.ny], terrain: T.flat ? 'level' : T.info.method, terrainCoverage: T.flat ? null : r3(T.info.coverage),
    buildings: buildings.length, buildingsInShade: obstB.length, trees: trees.length, treesInShade: sunR.treesUsed, candidates: candidates.length, plantableM2: r3(candidates.reduce((a, c) => a + c.areaM2, 0)), boundaryM2: bArea, region: region.regionId, utcOffset: utcOffsetOf(D.lon) };
  return { doc, terrain: T.tz.buffer, sun: sunR.planes.buffer.slice(sunR.planes.byteOffset, sunR.planes.byteOffset + sunR.planes.byteLength), sunBase: sunR.base, region, report };
}
