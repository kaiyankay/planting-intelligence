// Phase 04 · Placement Engine · the real environment a candidate position is checked against.
//
// Nothing is recomputed here. A position inside a bed lies in exactly one bed × cell FRAGMENT of the Spatial Design output
// (the exact intersections of Phase 02, with the raw values of the cell and their evidence). A plant's conditions are the
// niche rules the Mix Contract carries, and they are compared with the fragment by the SAME function Phase 03 uses for its
// site fit (src/mix/niche.js, evalFragment). So a plant is "known not to fit" at a position here exactly where Phase 03
// says so for that fragment, and "unknown" where a site value or a plant record is missing.
//
//   supported       every comparable condition fits                     the plant may stand here
//   not_supported   at least one condition is known not to fit          the plant is NOT placed here, and nothing is said in its place
//   unknown         nothing is known to fail, something is not known    placed only under the stated policy, and marked unverified
//
// Obstacles are real things of the site model: the trunks of existing trees (position and trunk diameter as surveyed) and
// fixed elements that are kept. They are context: no existing tree is counted, moved or assigned to a mix.
import { evalFragment } from '../mix/niche.js';
import { inPoly, isNum } from './geometry.js';

const polysOf = (g) => (!g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);

// the fragments of the output, findable by position: at(x, y) -> the fragment that holds the point, or null (not in any bed)
export function fragmentIndex(out) {
  const B = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663, all = [];
  for (const f of out.fragments) { const polys = polysOf(f.geometry); if (!polys.length) continue; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of polys) for (const q of p[0]) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
    const e = { f, polys }; all.push(e);
    for (let a = Math.floor(x0); a <= Math.floor(x1); a++) for (let b = Math.floor(y0); b <= Math.floor(y1); b++) { const k = key(a, b); (B.get(k) || B.set(k, []).get(k)).push(e); } }
  return { count: all.length,
    at(x, y, bedId = null) { const L = B.get(key(Math.floor(x), Math.floor(y))); if (!L) return null; for (const e of L) { if (bedId && e.f.bedId !== bedId) continue; for (const p of e.polys) if (inPoly(p, x, y)) return e.f; } return null; } };
}

// one plant of the reader's input against one fragment -> { state, why } ; cached per plant and fragment
export function fitChecker() {
  const cache = new Map();
  return (plant, fragment) => {
    if (!fragment) return { state: 'unknown', why: { position: 'outside every fragment of the design' } };
    const k = plant.memberKey + '|' + fragment.fragmentId; let v = cache.get(k); if (v) return v;
    const e = evalFragment(plant.niche || [], fragment.conditions || {}); v = { state: e.combined, why: e.why || {}, checks: { light: e.light, moisture: e.moisture, drainage: e.drainage, ph: e.ph } }; cache.set(k, v); return v;
  };
}

// Obstacles near the beds of an output, from the site model document (data/main-mall/<version>/site.json).
//   existing tree   a disc at the surveyed trunk position with the surveyed trunk radius (dbh / 2). A tree without a recorded
//                   diameter is kept as a point (radius 0) and listed in `unknownTrunk`: its clearance is not guessed.
//   fixed element   the polygon of a kept element (a fountain, a utility box) as it is in the site model
// reachM limits the list to what can matter for the beds.
export function obstaclesFromSite(siteDoc, out, { reachM = 12 } = {}) {
  const L = (siteDoc && siteDoc.layers) || {}, beds = out.beds.map((b) => polysOf(b.geometry)), box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const mp of beds) for (const p of mp) for (const q of p[0]) { if (q[0] < box[0]) box[0] = q[0]; if (q[1] < box[1]) box[1] = q[1]; if (q[0] > box[2]) box[2] = q[0]; if (q[1] > box[3]) box[3] = q[1]; }
  const near = (x, y) => x >= box[0] - reachM && x <= box[2] + reachM && y >= box[1] - reachM && y <= box[3] + reachM, discs = [], polygons = [], unknownTrunk = [];
  for (const t of L.existingTrees || []) { const c = t.geometry && t.geometry.coordinates; if (!c || !near(c[0], c[1])) continue; const r = isNum(t.dbhCm) && t.dbhCm > 0 ? t.dbhCm / 200 : null; if (r === null) unknownTrunk.push(t.id);
    discs.push({ id: t.id, kind: 'existing_tree', x: c[0], y: c[1], radiusM: r === null ? 0 : r, trunkKnown: r !== null, crownRadiusM: t.crownRadiusM && isNum(t.crownRadiusM.value) ? t.crownRadiusM.value : null, name: t.commonName || t.taxon || null, source: 'site model · existingTrees (surveyed position, trunk radius = dbh / 2)' }); }
  for (const fx of L.fixedElements || []) { const mp = polysOf(fx.geometry); if (!mp.length || !mp.some((p) => p[0].some((q) => near(q[0], q[1])))) continue; polygons.push({ id: fx.id, kind: 'fixed_element', name: fx.name || fx.kind || null, mp, source: 'site model · fixedElements' }); }
  // paving beside the beds: not an obstacle to a centre (a bed never lies on paving), but where a crown reaches over the
  // edge of its bed it is told apart whether it reaches over paving
  const paths = []; for (const hs of L.hardscape || []) { const mp = polysOf(hs.geometry).filter((p) => p[0].some((q) => near(q[0], q[1]))); if (!mp.length) continue; const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of mp) for (const q of p[0]) { if (q[0] < b[0]) b[0] = q[0]; if (q[1] < b[1]) b[1] = q[1]; if (q[0] > b[2]) b[2] = q[0]; if (q[1] > b[3]) b[3] = q[1]; } paths.push({ id: hs.id, kind: 'paving', type: hs.type || null, mp, box: b, source: 'site model · hardscape' }); }
  return { discs, polygons, paths, unknownTrunk, reachM, note: 'context of the site model: positions as surveyed. No existing tree is counted as a plant of a mix, and none is assumed to be removed.' };
}
