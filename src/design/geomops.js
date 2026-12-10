// Polygon operations for the design layers (Phase 02): boolean operations, validation, simplification,
// stroke and offset buffers, split, label points. No DOM, no rendering, no site data.
//
// Booleans are done by the vendored polygon-clipping 0.15.7 (MIT; Martinez-Rueda-Feito sweep with exact
// orientation predicates, vendor/polygon-clipping/). Everything here works on "MP" = the coordinates of a
// GeoJSON MultiPolygon: [ polygon, ... ], polygon = [ outer ring, hole, ... ], ring = [[x, y], ...] closed.
// Units are metres in whatever frame the caller uses (local x, y or the mall-axis u, v).
import pc from '../../vendor/polygon-clipping/polygon-clipping.esm.js';
import { polysOf, pointInPoly, segDist } from '../lib/geom.js';

export const COORD_DECIMALS = 6;                 // stored design geometry is rounded to 1 micrometre
export const AREA_EPS = 1e-9;                    // m2. A ring below this is degenerate and is dropped when geometry is cleaned.
export const MIN_PART_M2 = 1e-6;                 // m2 (1 mm2). A cell part or an overlay fragment below this is coordinate noise, not area: stored geometry is rounded to 1 micrometre.
export const areaTol = (areaM2) => Math.max(0.001, 1e-6 * areaM2);   // closure tolerance of area sums (brief, section 5)

// ---------------------------------------------------------------- measures and conversions
export const ringArea = (r) => { let s = 0; for (let i = 0, n = r.length - 1; i < n; i++) s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return s / 2; };   // signed, + = counter-clockwise
export const polyArea = (p) => p.reduce((a, r, k) => a + (k ? -1 : 1) * Math.abs(ringArea(r)), 0);
export const areaMP = (mp) => (mp || []).reduce((a, p) => a + polyArea(p), 0);
export const toMP = (g) => polysOf(g).map((p) => p.map((r) => r.map((q) => [q[0], q[1]])));
export const fromMP = (mp) => (mp && mp.length ? { type: 'MultiPolygon', coordinates: mp } : null);
export const mapMP = (mp, f) => mp.map((p) => p.map((r) => r.map((q) => f(q[0], q[1]))));
export const vertexCount = (mp) => (mp || []).reduce((a, p) => a + p.reduce((b, r) => b + r.length - 1, 0), 0);
export function bboxMP(mp) { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of mp || []) for (const q of p[0]) { if (q[0] < b[0]) b[0] = q[0]; if (q[1] < b[1]) b[1] = q[1]; if (q[0] > b[2]) b[2] = q[0]; if (q[1] > b[3]) b[3] = q[1]; } return b; }
export const bboxHit = (a, b) => !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
export const closeRing = (pts) => { const r = pts.map((q) => [q[0], q[1]]); if (r.length && (r[0][0] !== r[r.length - 1][0] || r[0][1] !== r[r.length - 1][1])) r.push([r[0][0], r[0][1]]); return r; };

// drop repeated vertices, rings without area and polygons without an outer ring
export function clean(mp) {
  const out = [];
  for (const p of mp || []) {
    const rings = [];
    for (const [k, r0] of p.entries()) {
      const r = []; for (const q of r0) if (!r.length || r[r.length - 1][0] !== q[0] || r[r.length - 1][1] !== q[1]) r.push([q[0], q[1]]);
      if (r.length > 1 && (r[0][0] !== r[r.length - 1][0] || r[0][1] !== r[r.length - 1][1])) r.push([r[0][0], r[0][1]]);
      if (r.length < 4 || Math.abs(ringArea(r)) <= AREA_EPS) { if (k === 0) break; continue; }
      rings.push(r);
    }
    if (rings.length) out.push(rings);
  }
  return out;
}
const roundMP = (mp, dec) => { const k = 10 ** dec; return mapMP(mp, (x, y) => [Math.round(x * k) / k, Math.round(y * k) / k]); };
// Round to the storage precision and re-normalise (rounding can make neighbouring vertices coincide).
export function snapMP(mp, dec = COORD_DECIMALS) { const r = clean(roundMP(mp || [], dec)); return r.length ? op('union', [r]) : []; }

// ---------------------------------------------------------------- booleans
function op(name, args) {
  try { return clean(pc[name](...args)); } catch (e) {
    // the sweep can fail on nearly coincident edges; one retry on coordinates rounded to 0.1 micrometre
    try { return clean(pc[name](...args.map((a) => clean(roundMP(a, 7))))); } catch (e2) { const err = new Error(`polygon ${name} failed: ${e2.message}`); err.code = 'GEOM_OP_FAILED'; throw err; }
  }
}
const some = (mp) => mp && mp.length;
export const union = (...mps) => { const a = mps.filter(some); return a.length ? op('union', a) : []; };
export const intersection = (a, b) => (some(a) && some(b) ? op('intersection', [a, b]) : []);
export const difference = (a, ...b) => { const bb = b.filter(some); return !some(a) ? [] : bb.length ? op('difference', [a, ...bb]) : clean(a); };
export function unionMany(list) {              // balanced: far faster than one sweep over hundreds of inputs
  let cur = list.filter(some); if (!cur.length) return [];
  while (cur.length > 1) { const next = []; for (let i = 0; i < cur.length; i += 6) next.push(op('union', cur.slice(i, i + 6))); cur = next; }
  return cur.length === 1 && list.length === 1 ? op('union', cur) : cur[0];
}
export const pointInMP = (mp, x, y) => { for (const p of mp || []) if (pointInPoly(p, x, y) >= 0) return true; return false; };

// ---------------------------------------------------------------- validation
const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
// proper crossings of non-adjacent edges of one closed ring -> [[x, y], ...]
export function ringSelfIntersections(ring) {
  const n = ring.length - 1, hits = [];
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = ring[i], b = ring[i + 1], c = ring[j], d = ring[j + 1];
    if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) || Math.max(c[0], d[0]) < Math.min(a[0], b[0]) || Math.max(a[1], b[1]) < Math.min(c[1], d[1]) || Math.max(c[1], d[1]) < Math.min(a[1], b[1])) continue;
    const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
    if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) { const t = o1 / (o1 - o2); hits.push([c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t]); }
  }
  return hits;
}
// Checks one drawn outline (or a whole MP) before any boolean is run on it.
// { ok, errors: [{ code, message, at? }], areaM2 }   codes: EMPTY, NON_FINITE, NOT_CLOSED, TOO_FEW_VERTICES, SELF_INTERSECTION, ZERO_AREA, HOLE_OUTSIDE
export function validateMP(mp, { minAreaM2 = 0 } = {}) {
  const errors = [], err = (code, message, at) => errors.push({ code, message, ...(at ? { at } : {}) });
  if (!Array.isArray(mp) || !mp.length) { err('EMPTY', 'no polygon'); return { ok: false, errors, areaM2: 0 }; }
  for (const [pi, p] of mp.entries()) {
    if (!Array.isArray(p) || !p.length) { err('EMPTY', `polygon ${pi + 1} has no ring`); continue; }
    for (const [ri, r] of p.entries()) {
      const what = `polygon ${pi + 1}, ${ri ? 'hole ' + ri : 'outline'}`;
      if (!Array.isArray(r) || r.some((q) => !Array.isArray(q) || !Number.isFinite(q[0]) || !Number.isFinite(q[1]))) { err('NON_FINITE', `${what}: a coordinate is not a number`); continue; }
      if (r.length < 4) { err('TOO_FEW_VERTICES', `${what}: needs at least 3 corners`); continue; }
      if (r[0][0] !== r[r.length - 1][0] || r[0][1] !== r[r.length - 1][1]) { err('NOT_CLOSED', `${what}: the ring is not closed`); continue; }
      const x = ringSelfIntersections(r); if (x.length) err('SELF_INTERSECTION', `${what}: the outline crosses itself`, x[0]);
      else if (Math.abs(ringArea(r)) <= AREA_EPS) err('ZERO_AREA', `${what}: no area`);
      if (ri && !errors.length && !r.slice(0, -1).every((q) => pointInPoly([p[0]], q[0], q[1]) >= 0)) err('HOLE_OUTSIDE', `${what}: the hole is not inside the outline`);
    }
  }
  const areaM2 = errors.length ? 0 : areaMP(mp);
  if (!errors.length && areaM2 < minAreaM2) err('ZERO_AREA', `area ${areaM2.toFixed(4)} m² is below the minimum ${minAreaM2} m²`);
  return { ok: !errors.length, errors, areaM2 };
}

// ---------------------------------------------------------------- outlines from pointer input
// Ramer-Douglas-Peucker on a closed ring; the two mutually farthest-ish anchors keep the ring from collapsing.
export function simplifyRing(ring, tolM) {
  const pts = ring.slice(0, -1), n = pts.length; if (n <= 4 || !(tolM > 0)) return closeRing(pts);
  let far = 0, fd = -1; for (let i = 1; i < n; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > fd) { fd = d; far = i; } }
  const keep = new Uint8Array(n + 1), P = pts.concat([pts[0]]); keep[0] = keep[far] = keep[n] = 1;
  const rdp = (a, b) => { let m = -1, md = tolM; for (let i = a + 1; i < b; i++) { const d = segDist(P[i][0], P[i][1], P[a][0], P[a][1], P[b][0], P[b][1]); if (d > md) { md = d; m = i; } } if (m > 0) { keep[m] = 1; rdp(a, m); rdp(m, b); } };
  rdp(0, far); rdp(far, n);
  const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[i]);
  return out.length >= 3 ? closeRing(out) : closeRing(pts);
}
// A closed Catmull-Rom curve through the corners of a ring, `steps` points per span. It passes through every
// corner, so the smoothed outline keeps the size of the drawn one (corner cutting would shrink it).
export function smoothRing(ring, steps = 4) {
  const p = ring.slice(0, -1), n = p.length, out = []; if (n < 4 || steps < 2) return closeRing(p);
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n], d = p[(i + 2) % n];
    for (let k = 0; k < steps; k++) { const t = k / steps, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); }
  }
  return closeRing(out);
}
// A freehand trace (pointer samples, metres) -> an editable closed ring: thin, simplify to corners, run a smooth curve
// through them (smooth = points per span, 0 = keep straight edges), simplify lightly again.
export function freehandRing(samples, { toleranceM = 0.15, smooth = 4 } = {}) {
  const pts = []; for (const q of samples) if (!pts.length || Math.hypot(q[0] - pts[pts.length - 1][0], q[1] - pts[pts.length - 1][1]) >= 0.02) pts.push([q[0], q[1]]);
  if (pts.length < 3) return null;
  let ring = simplifyRing(closeRing(pts), toleranceM);
  if (smooth > 0 && ring.length > 4) ring = simplifyRing(smoothRing(ring, smooth), Math.min(0.03, toleranceM / 4));
  return ring.length >= 4 ? ring : null;
}

// ---------------------------------------------------------------- buffers
export function disc(c, r, n = 24) { const ring = []; for (let i = 0; i < n; i++) ring.push([c[0] + Math.cos((i / n) * 2 * Math.PI) * r, c[1] + Math.sin((i / n) * 2 * Math.PI) * r]); return closeRing(ring); }
// the set of points within r of the segment a-b; half = segments of each round end (inscribed: the outline lies up to r(1 - cos(pi / 2 half)) inside)
export function capsule(a, b, r, half = 12) {
  const dx = b[0] - a[0], dy = b[1] - a[1]; if (Math.hypot(dx, dy) < 1e-9) return disc(a, r, half * 2);
  const ang = Math.atan2(dy, dx), ring = [];
  for (let i = 0; i <= half; i++) { const t = ang - Math.PI / 2 + (i / half) * Math.PI; ring.push([b[0] + Math.cos(t) * r, b[1] + Math.sin(t) * r]); }
  for (let i = 0; i <= half; i++) { const t = ang + Math.PI / 2 + (i / half) * Math.PI; ring.push([a[0] + Math.cos(t) * r, a[1] + Math.sin(t) * r]); }
  return closeRing(ring);
}
// thin a pointer trace so that consecutive points are at least `step` apart (the last point is kept)
export function thin(points, step) { const out = []; for (const q of points) if (!out.length || Math.hypot(q[0] - out[out.length - 1][0], q[1] - out[out.length - 1][1]) >= step) out.push([q[0], q[1]]); const l = points[points.length - 1]; if (out.length && l && (out[out.length - 1][0] !== l[0] || out[out.length - 1][1] !== l[1])) out.push([l[0], l[1]]); return out; }
// area swept by a round brush of radius r along a trace
export function strokeMP(points, r) {
  const pts = thin(points, Math.max(0.03, r / 5)); if (!pts.length) return [];
  if (pts.length === 1) return [[disc(pts[0], r)]];
  const caps = []; for (let i = 0; i < pts.length - 1; i++) caps.push([[capsule(pts[i], pts[i + 1], r)]]);
  return unionMany(caps);
}
// Offset by d metres: d > 0 grows (union with the band around every edge), d < 0 shrinks (minus that band). Round joins.
export function bufferMP(mp, d) {
  if (!some(mp) || !d) return clean(mp || []);
  const r = Math.abs(d), caps = []; for (const p of mp) for (const ring of p) for (let i = 0; i < ring.length - 1; i++) caps.push([[capsule(ring[i], ring[i + 1], r, 12)]]);
  const band = unionMany(caps); return d > 0 ? union(mp, band) : difference(mp, band);
}
// cut by the infinite straight line through a and b -> [left part, right part] (left of the direction a -> b)
export function splitByLine(mp, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (!(l > 1e-6)) throw new Error('split needs two different points');
  const ux = dx / l, uy = dy / l, L = 1e4, p1 = [a[0] - ux * L, a[1] - uy * L], p2 = [a[0] + ux * L, a[1] + uy * L];
  const half = (s) => [[closeRing([p1, p2, [p2[0] - uy * L * s, p2[1] + ux * L * s], [p1[0] - uy * L * s, p1[1] + ux * L * s]])]];
  return [intersection(mp, half(1)), intersection(mp, half(-1))];
}

// ---------------------------------------------------------------- label point
// A point well inside one polygon (approximate pole of inaccessibility by three grid refinements) -> [x, y, clearance]
export function labelPoint(poly) {
  const b = bboxMP([poly]); let cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, w = b[2] - b[0], h = b[3] - b[1], best = null;
  const clear = (x, y) => { let d = Infinity; for (const r of poly) for (let i = 0; i < r.length - 1; i++) d = Math.min(d, segDist(x, y, r[i][0], r[i][1], r[i + 1][0], r[i + 1][1])); return d; };
  for (let pass = 0; pass < 3; pass++) {
    const n = 14; let found = null;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = cx - w / 2 + ((i + 0.5) * w) / n, y = cy - h / 2 + ((j + 0.5) * h) / n; if (pointInPoly(poly, x, y) <= 0) continue; const d = clear(x, y); if (!found || d > found[2]) found = [x, y, d]; }
    if (!found) break; if (!best || found[2] > best[2]) best = found;
    cx = best[0]; cy = best[1]; w = (2 * w) / n; h = (2 * h) / n;
  }
  if (best) return best;
  const r = poly[0]; let x = 0, y = 0; for (let i = 0; i < r.length - 1; i++) { x += r[i][0]; y += r[i][1]; } return [x / (r.length - 1), y / (r.length - 1), 0];   // degenerate sliver: mean of its corners
}
// 8-character FNV-1a hash of a string: identities of rules and versions
export function hash8(s) { let h1 = 0x811c9dc5, h2 = 0x1b873593; for (let i = 0; i < s.length; i++) { h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619); h2 = Math.imul(h2 ^ s.charCodeAt(i), 2246822519); } return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).slice(4, 12); }
