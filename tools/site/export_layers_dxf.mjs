// Write a LAYERED DRAWING of a site that this project already holds, as a designer would prepare one for "Import a site".
//
//   node tools/site/export_layers_dxf.mjs data/scarfe data/samples/courtyard-layers.dxf
//
// The drawing is an ASCII DXF in metres with one layer per kind of thing, named as docs/site-import/LAYERS.md asks:
//
//   SITE-BOUNDARY     the study boundary, one closed outline
//   BUILDINGS         closed outlines; the THICKNESS of an outline is the height of the building part in metres
//   PAVING            closed outlines of paths and paved ground
//   LAWN              closed outlines of lawn
//   PLANTING-BEDS     closed outlines of existing planting beds
//   TREES-DECIDUOUS   one circle per tree: centre = trunk, radius = crown radius, thickness = tree height
//   TREES-EVERGREEN   the same, for evergreen trees
//   WATER             closed outlines of water
//   CONTOURS          contour lines at 0.25 m, the elevation of each line is its height
//
// It is used twice: as the sample drawing of the Import dialog, and as the test of the site builder (src/site/sitebuild.js):
// the site built from this drawing is compared with the site the drawing was written from (tests/import-site-tests.html).
// What a drawing cannot carry is left out and counted below: holes in an outline, trees without a crown radius, buildings
// outside the site model. Nothing is added that the site model does not hold.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [, , folder, out] = process.argv;
if (!folder || !out) { console.error('usage: node tools/site/export_layers_dxf.mjs <site folder> <out.dxf>'); process.exit(1); }
const doc = JSON.parse(readFileSync(join(folder, 'site.json'), 'utf8')), L = doc.layers, g = doc.terrain.grid;
const tz = new Int16Array(readFileSync(join(folder, g.file)).buffer.slice(0)), sc = g.zScale ?? 0.01;
const f3 = (v) => (Math.round(v * 1000) / 1000).toString();
const polys = (geom) => (geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : []);
const E = [], count = { holesLeftOut: 0, treesWithoutCrown: 0 };
const pline = (layer, ring, { z = null, h = null, closed = true } = {}) => { const pts = closed && ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
  E.push('0', 'LWPOLYLINE', '8', layer, '90', String(pts.length), '70', closed ? '1' : '0'); if (z !== null) E.push('38', f3(z)); if (h !== null) E.push('39', f3(h)); for (const p of pts) E.push('10', f3(p[0]), '20', f3(p[1])); };
const area = (geom, layer, opt) => { for (const p of polys(geom)) { pline(layer, p[0], opt); count.holesLeftOut += p.length - 1; } };

for (const s of doc.sections.slice(0, 1)) area(s.geometry, 'SITE-BOUNDARY');
for (const b of L.buildings) for (const p of b.parts || []) area(p.geometry, 'BUILDINGS', { h: p.heightM });
for (const h of L.hardscape) area(h.geometry, 'PAVING');
for (const s of L.softscape) area(s.geometry, s.type === 'Lawn' ? 'LAWN' : 'PLANTING-BEDS');
for (const f of L.fixedElements) if (f.kind === 'waterFeature') area(f.geometry, 'WATER');
for (const t of L.existingTrees) { if (!t.present) continue; const c = t.geometry.coordinates, r = t.crownRadiusM.value, h = t.heightM.value, layer = t.leafHabit.value === 'evergreen' ? 'TREES-EVERGREEN' : 'TREES-DECIDUOUS';
  if (r === null || r === undefined) { count.treesWithoutCrown++; E.push('0', 'POINT', '8', layer, '10', f3(c[0]), '20', f3(c[1]), '30', '0'); continue; }
  E.push('0', 'CIRCLE', '8', layer, '10', f3(c[0]), '20', f3(c[1]), '30', '0', '40', f3(r)); if (h !== null && h !== undefined) E.push('39', f3(h)); }

// contours of the terrain grid itself (marching squares on the cell centres), joined into polylines
const Z = (i, j) => g.zOffsetM + tz[j * g.nx + i] * sc, X = (i) => g.x0 + (i + 0.5) * g.cellM, Y = (j) => g.y0 + (j + 0.5) * g.cellM;
let lo = Infinity, hi = -Infinity; for (const v of tz) { const z = g.zOffsetM + v * sc; if (z < lo) lo = z; if (z > hi) hi = z; }
const CASES = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 2], [0, 1]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[2, 0]], 10: [[0, 3], [1, 2]], 11: [[2, 1]], 12: [[1, 3]], 13: [[1, 0]], 14: [[0, 3]] };
let nLines = 0, nLevels = 0;
for (let lv = Math.ceil(lo / 0.25) * 0.25; lv < hi; lv += 0.25) {
  const level = Math.round(lv * 1000) / 1000 + 1e-7, segs = [];      // a hair above the level: a cell value exactly on it is "below"
  for (let j = 0; j < g.ny - 1; j++) for (let i = 0; i < g.nx - 1; i++) { const a = Z(i, j) - level, b = Z(i + 1, j) - level, c = Z(i + 1, j + 1) - level, d = Z(i, j + 1) - level, id = (a > 0 ? 1 : 0) | (b > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0); if (!id || id === 15) continue;
    const e = (k) => (k === 0 ? [X(i) + (a / (a - b)) * g.cellM, Y(j)] : k === 1 ? [X(i + 1), Y(j) + (b / (b - c)) * g.cellM] : k === 2 ? [X(i) + (d / (d - c)) * g.cellM, Y(j + 1)] : [X(i), Y(j) + (a / (a - d)) * g.cellM]);
    for (const [p, q] of CASES[id]) segs.push([e(p), e(q)]); }
  // join the pieces end to end
  const key = (p) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)}`, ends = new Map(), used = new Uint8Array(segs.length);
  segs.forEach((s, i) => { for (const p of s) { const k = key(p); if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); } });
  const next = (p, self) => (ends.get(key(p)) || []).find((i) => i !== self && !used[i]);
  for (let i = 0; i < segs.length; i++) { if (used[i]) continue; used[i] = 1; const line = [segs[i][0], segs[i][1]];
    for (let grow = 0; grow < 2; grow++) { let cur = i; for (;;) { const tip = line[line.length - 1], n = next(tip, cur); if (n === undefined) break; used[n] = 1; cur = n; const s = segs[n]; line.push(key(s[0]) === key(tip) ? s[1] : s[0]); } line.reverse(); }
    const closed = line.length > 3 && key(line[0]) === key(line[line.length - 1]); if (line.length > 1) { pline('CONTOURS', closed ? line.slice(0, -1) : line, { z: Math.round(lv * 1000) / 1000, closed }); nLines++; } }
  nLevels++;
}

const layers = [...new Set(E.filter((_, i) => E[i - 1] === '8' && i % 2 === 1 ? true : false))].filter(Boolean);
const names = []; for (let i = 0; i + 1 < E.length; i += 2) if (E[i] === '8' && !names.includes(E[i + 1])) names.push(E[i + 1]);
const head = ['999', `Layered site drawing written from ${doc.site.id} by tools/site/export_layers_dxf.mjs · metres · see docs/site-import/LAYERS.md`,
  '0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1015', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC',
  '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', String(names.length), ...names.flatMap((n) => ['0', 'LAYER', '2', n, '70', '0', '62', '7', '6', 'CONTINUOUS']), '0', 'ENDTAB', '0', 'ENDSEC',
  '0', 'SECTION', '2', 'ENTITIES'];
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, [...head, ...E, '0', 'ENDSEC', '0', 'EOF', ''].join('\n'));
void layers;
console.log(JSON.stringify({ out, site: doc.site.id, layers: names, entities: E.filter((v, i) => i % 2 === 0 && v === '0').length, contours: { levels: nLevels, lines: nLines, fromM: Math.round(lo * 100) / 100, toM: Math.round(hi * 100) / 100 }, ...count, location: { lat: doc.environment.sunExposure.parameters.latitude, lon: doc.environment.sunExposure.parameters.longitude, northDeg: doc.georef.trueNorthGridAzimuthDeg } }, null, 1));
