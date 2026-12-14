// Drawing of the environmental layers: classes, display lattices, isolines. Display only.
// Nothing here changes a value of the site model. querySiteAt, field and summarize in model.js stay the
// source of every number; this module decides how a field is shown (class breaks, colours, lines) and
// says at which resolution. Class breaks are drawing classes chosen from the value distribution of this
// site (tools/main_mall/value_distributions.py); they are not ecological thresholds and not a Phase 02 classification.
import { polysOf } from '../lib/geom.js';

export const NODATA_FILL = '#E6E7E3';

// ---------------------------------------------------------------- classes
// breaks b0 < b1 < ...: class i holds b[i-1] <= v < b[i]; the first class is v < b0, the last v >= b[n-1].
// zero: an own first class for v <= zeroEps (a value that means something else than "small").
const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lerpHex = (a, b, t) => { const p = hexRgb(a), q = hexRgb(b); return '#' + [0, 1, 2].map((i) => Math.round(p[i] + (q[i] - p[i]) * t).toString(16).padStart(2, '0')).join(''); };
function rampN(stops, n) { // n colours along a list of stops
  const out = [];
  for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : (i / (n - 1)) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(t)); out.push(lerpHex(stops[k], stops[k + 1], t - k)); }
  return out;
}
const PROX_STOPS = ['#5A898B', '#86AAA8', '#B0C8C4', '#D3E0DC', '#EDF2EE'];   // near -> far

export const PROXIMITY = {
  path: { label: 'Paths', noun: 'a path or paved surface', zero: ['on paving', '#F4F4F0'], breaks: [1, 2, 3, 5, 10] },   // lawns: 0 - 6.4 m
  building: { label: 'Buildings', noun: 'a building', zero: ['building footprint', '#FFFFFF'], breaks: [5, 10, 15, 20, 25, 30, 35] },   // lawns: 20 - 39 m
  treeCrown: { label: 'Tree crowns', noun: 'a tree crown edge', zero: ['under a crown', '#E1EAD8'], breaks: [2, 4, 6, 10, 15] },   // lawns: 0 - 10.4 m
  treeTrunk: { label: 'Tree trunks', noun: 'a tree trunk', zero: null, breaks: [3, 6, 9, 12, 15, 20] },   // lawns: 7 - 17 m
  fixed: { label: 'Fixed elements', noun: 'a fixed element', zero: ['inside the element', '#E6EEF0'], breaks: [2, 5, 10, 15, 20, 40] },   // lawns: 0 - 20.5 m
  water: { label: 'Water features', noun: 'a water feature', zero: ['water', '#E1ECEF'], breaks: [10, 25, 50, 100, 150] },
};
export const LINE_COLOR = { elevation: '#8A7A5F', slope: '#B26A45', sunExposure: '#56667F', proximity: '#3F7376' };

const fmtB = (v) => (Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : v.toFixed(1));
function build(breaks, colors, unit, zero) {
  const classes = [];
  if (zero) classes.push({ lo: -Infinity, hi: zero.eps, color: zero.color, label: zero.label, zero: true });
  for (let i = 0; i <= breaks.length; i++) {
    const lo = i === 0 ? (zero ? zero.eps : -Infinity) : breaks[i - 1], hi = i === breaks.length ? Infinity : breaks[i];
    const a = i === 0 ? (zero ? '> 0' : '< ' + fmtB(hi)) : fmtB(lo);
    classes.push({ lo, hi, color: colors[i], label: i === 0 ? (zero ? `up to ${fmtB(hi)} ${unit}` : `under ${fmtB(hi)} ${unit}`) : hi === Infinity ? `${fmtB(lo)} ${unit} and more` : `${a} – ${fmtB(hi)} ${unit}` });
  }
  return classes;
}

// Classes for a layer. range = [min, max] of the whole site field (elevation needs it to lay out its bands).
export function classesFor(id, opts = {}) {
  if (id === 'slope') return { unit: '%', breaks: [1, 2, 3, 5, 8, 12], classes: build([1, 2, 3, 5, 8, 12], ['#F8F9F4', '#EAF0DA', '#D8E3BA', '#EBDCA4', '#E8C283', '#DDA272', '#CB8064'], '%') };
  if (id === 'sunExposure') { const b = [2, 4, 6, 8, 10]; return { unit: 'h', breaks: b, zeroEps: 0.05, classes: build(b, ['#8D9BB1', '#B5BFCB', '#DADFDC', '#F3EDCE', '#F4DA8C', '#F0B840'], 'h', { eps: 0.05, color: '#566680', label: '0 h · no direct sun' }) }; }
  if (id === 'proximity') {
    const P = PROXIMITY[opts.target || 'path'], z = P.zero ? { eps: 1e-6, color: P.zero[1], label: `0 m · ${P.zero[0]}` } : null;
    return { unit: 'm', breaks: P.breaks, zeroEps: z ? z.eps : undefined, classes: build(P.breaks, rampN(PROX_STOPS, P.breaks.length + 1), 'm', z) };
  }
  if (id === 'elevation') {
    const step = 0.5, lo = Math.floor(opts.range[0] / step) * step, hi = Math.ceil(opts.range[1] / step) * step, n = Math.round((hi - lo) / step);
    const breaks = []; for (let i = 1; i < n; i++) breaks.push(Math.round((lo + i * step) * 100) / 100);
    const colors = rampN(['#F8F6EF', '#EDE5D2', '#DDD0B4', '#C9B994'], n);
    const classes = colors.map((c, i) => ({ lo: i === 0 ? -Infinity : breaks[i - 1], hi: i === n - 1 ? Infinity : breaks[i], color: c, label: `${(lo + i * step).toFixed(1)} – ${(lo + (i + 1) * step).toFixed(1)} m` }));
    return { unit: 'm', breaks, classes, step, lo, hi };
  }
  throw new Error('no classes for ' + id);
}
export function classIndex(v, C) { // -1 = no data
  if (v === null || v === undefined || Number.isNaN(v)) return -1;
  const cl = C.classes; for (let i = 0; i < cl.length; i++) if (v < cl[i].hi || (cl[i].zero && v <= cl[i].hi)) return i;
  return cl.length - 1;
}

// ---------------------------------------------------------------- display lattices (values in the mall-axis frame, cell centres)
function gaussian(a, nu, nv, sigmaCells) { // separable, edges renormalised; NaN is not expected here
  const r = Math.max(1, Math.ceil(sigmaCells * 3)), k = new Float32Array(2 * r + 1); for (let i = -r; i <= r; i++) k[i + r] = Math.exp(-(i * i) / (2 * sigmaCells * sigmaCells));
  const tmp = new Float32Array(a.length), out = new Float32Array(a.length);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { let s = 0, w = 0; for (let d = -r; d <= r; d++) { const q = i + d; if (q < 0 || q >= nu) continue; s += a[j * nu + q] * k[d + r]; w += k[d + r]; } tmp[j * nu + i] = s / w; }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { let s = 0, w = 0; for (let d = -r; d <= r; d++) { const q = j + d; if (q < 0 || q >= nv) continue; s += tmp[q * nu + i] * k[d + r]; w += k[d + r]; } out[j * nu + i] = s / w; }
  return out;
}
// exact Euclidean distance transform of a 0/1 mask (Felzenszwalb & Huttenlocher), in cells
export function edt(mask, w, h) {
  const INF = 1e20, f = new Float64Array(Math.max(w, h)), d = new Float64Array(Math.max(w, h)), v = new Int32Array(Math.max(w, h)), z = new Float64Array(Math.max(w, h) + 1), g = new Float64Array(w * h);
  const one = (n) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) { let s; for (;;) { const p = v[k]; s = (f[q] + q * q - (f[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) k--; else break; } k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + f[p]; } };
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = mask[y * w + x] ? 0 : INF; one(h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; one(w); for (let x = 0; x < w; x++) out[y * w + x] = Math.sqrt(d[x]); }
  return out;
}

export const DISPLAY_CELL = { elevation: 0.5, slope: 1, sunExposure: 1, proximity: 0.25 };
const cache = new WeakMap();
// The lattice a layer is drawn from. { u0, v0, cellM, nu, nv, values (NaN = no value drawn), note }
export function displayLattice(model, id, opts = {}) {
  let c = cache.get(model); if (!c) { c = new Map(); cache.set(model, c); }
  const key = id + JSON.stringify(opts); if (c.has(key)) return c.get(key);
  const [u0, v0, u1, v1] = model.ctxUV; let f;
  if (id === 'elevation') {
    const cell = DISPLAY_CELL.elevation, sigma = model.doc.terrain.contours.smoothingSigmaM ?? 2, raw = model.lattice(cell, (x, y) => model.sampleZ(x, y));
    for (let i = 0; i < raw.values.length; i++) if (Number.isNaN(raw.values[i])) raw.values[i] = model.doc.terrain.statsInContext.meanM;
    const sm = gaussian(raw.values, raw.nu, raw.nv, sigma / cell);
    for (let j = 0; j < raw.nv; j++) for (let i = 0; i < raw.nu; i++) { const [x, y] = model.xy(u0 + (i + 0.5) * cell, v0 + (j + 0.5) * cell); if (model.aBld.at(x, y)) sm[j * raw.nu + i] = NaN; }
    f = { ...raw, values: sm, note: `terrain grid sampled at ${cell} m and smoothed (Gaussian, sigma ${sigma} m) for drawing; under buildings not drawn` };
  } else if (id === 'slope') { f = { ...model.field('slope', {}), note: '1 m lattice of the slope query' }; }
  else if (id === 'sunExposure') { f = { ...model.field('sunExposure', { day: opts.day, variant: opts.variant }), note: '1 m lattice of the stored sun analysis' }; }
  else if (id === 'proximity') {
    const cell = DISPLAY_CELL.proximity, nu = Math.round((u1 - u0) / cell), nv = Math.round((v1 - v0) / cell), k = 1 / cell;
    const P = (q) => { const [u, v] = model.uv(q[0], q[1]); return [(u - u0) * k, (v - v0) * k]; };   // canvas row = lattice row (v ascending)
    const layer = () => { const cv = document.createElement('canvas'); cv.width = nu; cv.height = nv; const g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, nu, nv); g.fillStyle = '#fff'; return g; };
    const ga = layer(), gp = layer(); let areas = 0, points = 0;
    const poly = (geom) => { const p = new Path2D(); for (const pl of polysOf(geom)) for (const ring of pl) { ring.forEach((q, i) => { const [x, y] = P(q); if (i) p.lineTo(x, y); else p.moveTo(x, y); }); p.closePath(); } ga.fill(p, 'evenodd'); areas++; };
    const dot = (q) => { const [x, y] = P(q); if (x >= 0 && y >= 0 && x < nu && y < nv) { gp.fillRect(Math.floor(x), Math.floor(y), 1, 1); points++; } };
    const t = opts.target || 'path';
    if (t === 'path') for (const h of model.hardscape) poly(h.geometry);
    else if (t === 'building') for (const b of model.buildings) poly(b.geometry);
    else if (t === 'water') { for (const w of model.fixed) if (w.kind === 'waterFeature') poly(w.geometry); }
    else if (t === 'fixed') { for (const x of model.fixed) { if (x.geometry.type === 'Point') dot(x.geometry.coordinates); else poly(x.geometry); } }
    else if (t === 'treeTrunk') for (const tr of model.liveTrees) dot(tr.geometry.coordinates);
    else if (t === 'treeCrown') { for (const tr of model.liveTrees) { const r = tr.crownRadiusM.value; if (r == null) continue; const [x, y] = P(tr.geometry.coordinates); ga.beginPath(); ga.arc(x, y, r * k, 0, 6.2832); ga.fill(); areas++; } }
    else throw new Error('no proximity target ' + t);
    const dist = (g, half) => { const px = g.getImageData(0, 0, nu, nv).data, mask = new Uint8Array(nu * nv); let any = 0; for (let i = 0; i < mask.length; i++) if (px[i * 4] >= 128) { mask[i] = 1; any = 1; }
      if (!any) return null; const d = edt(mask, nu, nv); for (let i = 0; i < d.length; i++) d[i] = mask[i] && half ? 0 : Math.max(0, d[i] * cell - half); return d; };
    // areas: the edge lies half a cell before the first cell centre outside; points: centre-to-centre distance
    const da = areas ? dist(ga, cell / 2) : null, dp = points ? dist(gp, 0) : null, d = new Float32Array(nu * nv);
    for (let i = 0; i < d.length; i++) d[i] = da && dp ? Math.min(da[i], dp[i]) : da ? da[i] : dp ? dp[i] : NaN;
    f = { u0, v0, cellM: cell, nu, nv, values: d, targets: areas + points, note: `nearest-target distance on a ${cell} m raster of the real target geometry (within about ${(cell * 1.5).toFixed(2)} m of the exact query)` };
  } else throw new Error('no display lattice for ' + id);
  c.set(key, f); return f;
}
// bilinear value of a lattice at (u, v); NaN if any of the four neighbours has no value
export function latticeAt(L, u, v) {
  const fx = (u - L.u0) / L.cellM - 0.5, fy = (v - L.v0) / L.cellM - 0.5; if (fx < -0.5 || fy < -0.5 || fx > L.nu - 0.5 || fy > L.nv - 0.5) return NaN;
  const ix = Math.max(0, Math.min(L.nu - 2, Math.floor(fx))), iy = Math.max(0, Math.min(L.nv - 2, Math.floor(fy))), tx = Math.max(0, Math.min(1, fx - ix)), ty = Math.max(0, Math.min(1, fy - iy)), a = L.values, o = iy * L.nu + ix;
  return (a[o] * (1 - tx) + a[o + 1] * tx) * (1 - ty) + (a[o + L.nu] * (1 - tx) + a[o + L.nu + 1] * tx) * ty;
}

// ---------------------------------------------------------------- isolines (marching squares on the lattice, linear on cell edges)
// Returns Map(level -> Float32Array [u0, v0, u1, v1, ...]). Cells with a NaN corner are skipped.
export function isolines(L, levels) {
  const { nu, nv, values: a, cellM: c } = L, out = new Map();
  let mn = Infinity, mx = -Infinity; for (const v of a) if (!Number.isNaN(v)) { if (v < mn) mn = v; if (v > mx) mx = v; }
  for (const lv of levels) {
    if (!(lv > mn && lv < mx)) continue; const seg = [];
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
      const o = j * nu + i, z0 = a[o], z1 = a[o + 1], z2 = a[o + nu + 1], z3 = a[o + nu];        // corners: (i,j) (i+1,j) (i+1,j+1) (i,j+1)
      if (Number.isNaN(z0) || Number.isNaN(z1) || Number.isNaN(z2) || Number.isNaN(z3)) continue;
      const idx = (z0 >= lv ? 1 : 0) | (z1 >= lv ? 2 : 0) | (z2 >= lv ? 4 : 0) | (z3 >= lv ? 8 : 0); if (idx === 0 || idx === 15) continue;
      const u = L.u0 + (i + 0.5) * c, v = L.v0 + (j + 0.5) * c, t = (p, q) => (lv - p) / (q - p || 1e-12);
      const E = [() => [u + t(z0, z1) * c, v], () => [u + c, v + t(z1, z2) * c], () => [u + t(z3, z2) * c, v + c], () => [u, v + t(z0, z3) * c]];   // bottom, right, top, left
      const add = (e, f) => { const p = E[e](), q = E[f](); seg.push(p[0], p[1], q[0], q[1]); };
      switch (idx) {
        case 1: case 14: add(3, 0); break; case 2: case 13: add(0, 1); break; case 3: case 12: add(3, 1); break; case 4: case 11: add(1, 2); break;
        case 6: case 9: add(0, 2); break; case 7: case 8: add(3, 2); break;
        case 5: add(3, 0); add(1, 2); break; case 10: add(0, 1); add(3, 2); break;
      }
    }
    if (seg.length) out.set(lv, new Float32Array(seg));
  }
  return out;
}
// keep the part of each segment that lies inside(u, v); a crossing is found by bisection
export function clipSegments(seg, inside) {
  const out = [];
  for (let i = 0; i < seg.length; i += 4) {
    let ax = seg[i], ay = seg[i + 1], bx = seg[i + 2], by = seg[i + 3]; const ia = inside(ax, ay), ib = inside(bx, by);
    if (!ia && !ib) continue;
    if (ia !== ib) { let lo = 0, hi = 1; for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2; if (inside(ax + (bx - ax) * m, ay + (by - ay) * m) === ia) lo = m; else hi = m; } const m = (lo + hi) / 2, mx = ax + (bx - ax) * m, my = ay + (by - ay) * m; if (ia) { bx = mx; by = my; } else { ax = mx; ay = my; } }
    out.push(ax, ay, bx, by);
  }
  return new Float32Array(out);
}

// ---------------------------------------------------------------- painting a classed lattice into a canvas (uv box b, k px per metre)
export function paintClassed(g, L, C, b, k, nodata = NODATA_FILL) {
  const W = g.canvas.width, H = g.canvas.height, im = g.createImageData(W, H), d = im.data, cols = C.classes.map((c) => hexRgb(c.color)), nd = nodata ? hexRgb(nodata) : null;
  const a = L.values, nu = L.nu, nv = L.nv, inv = 1 / (k * L.cellM), cl = C.classes, n = cl.length;
  for (let py = 0; py < H; py++) {
    const v = b[3] - (py + 0.5) / k, fy = (v - L.v0) / L.cellM - 0.5; if (fy < -0.5 || fy > nv - 0.5) continue;
    const iy = Math.max(0, Math.min(nv - 2, Math.floor(fy))), ty = Math.max(0, Math.min(1, fy - iy)), row = iy * nu;
    let fx = (b[0] + 0.5 / k - L.u0) / L.cellM - 0.5;
    for (let px = 0; px < W; px++, fx += inv) {
      if (fx < -0.5 || fx > nu - 0.5) continue;
      const ix = fx <= 0 ? 0 : fx >= nu - 1 ? nu - 2 : fx | 0, tx = fx <= 0 ? 0 : fx >= nu - 1 ? 1 : fx - ix, o = row + ix;
      const val = (a[o] * (1 - tx) + a[o + 1] * tx) * (1 - ty) + (a[o + nu] * (1 - tx) + a[o + nu + 1] * tx) * ty, q = (py * W + px) * 4;
      if (val !== val) {  // NaN: take the nearest lattice cell, so a value next to a no-data cell is still drawn up to the cell edge
        const nn = a[(ty < 0.5 ? row : row + nu) + (tx < 0.5 ? ix : ix + 1)];
        if (nn !== nn) { if (nd) { d[q] = nd[0]; d[q + 1] = nd[1]; d[q + 2] = nd[2]; d[q + 3] = 255; } continue; }
        let ci = 0; while (ci < n - 1 && !(nn < cl[ci].hi || (cl[ci].zero && nn <= cl[ci].hi))) ci++;
        const c = cols[ci]; d[q] = c[0]; d[q + 1] = c[1]; d[q + 2] = c[2]; d[q + 3] = 255; continue;
      }
      let ci = 0; while (ci < n - 1 && !(val < cl[ci].hi || (cl[ci].zero && val <= cl[ci].hi))) ci++;
      const c = cols[ci]; d[q] = c[0]; d[q + 1] = c[1]; d[q + 2] = c[2]; d[q + 3] = 255;
    }
  }
  return im;
}

// share of each class among the lattice cells for which inside(u, v) holds (for the legend: what is actually on the drawing)
export function classShares(L, C, inside) {
  const n = new Array(C.classes.length).fill(0); let nodata = 0, tot = 0;
  for (let j = 0; j < L.nv; j++) for (let i = 0; i < L.nu; i++) {
    const u = L.u0 + (i + 0.5) * L.cellM, v = L.v0 + (j + 0.5) * L.cellM; if (inside && !inside(u, v)) continue;
    tot++; const ci = classIndex(L.values[j * L.nu + i], C); if (ci < 0) nodata++; else n[ci]++;
  }
  return { total: tot, nodata, counts: n };
}

// Join segments that share end points into polylines and drop the vertices that lie within tol metres of
// the simplified line (Douglas-Peucker). Returns segments again; the line moves by at most tol.
export function simplifySegments(seg, tol = 0.05) {
  const n = seg.length / 4, key = (x, y) => Math.round(x * 1e4) + ':' + Math.round(y * 1e4), ends = new Map(), used = new Uint8Array(n), out = [];
  const put = (k, i) => { const l = ends.get(k); if (l) l.push(i); else ends.set(k, [i]); };
  for (let i = 0; i < n; i++) { put(key(seg[i * 4], seg[i * 4 + 1]), i); put(key(seg[i * 4 + 2], seg[i * 4 + 3]), i); }
  const next = (x, y, from) => { const l = ends.get(key(x, y)); if (!l) return -1; for (const j of l) if (j !== from && !used[j]) return j; return -1; };
  const grow = (x, y, from, line, front) => { for (;;) { const j = next(x, y, from); if (j < 0) return; used[j] = 1; const a = key(seg[j * 4], seg[j * 4 + 1]) === key(x, y); x = a ? seg[j * 4 + 2] : seg[j * 4]; y = a ? seg[j * 4 + 3] : seg[j * 4 + 1]; if (front) line.unshift([x, y]); else line.push([x, y]); from = j; } };
  const dp = (pts, a, b, keep) => { let m = 0, mi = -1; const ax = pts[a][0], ay = pts[a][1], dx = pts[b][0] - ax, dy = pts[b][1] - ay, l2 = dx * dx + dy * dy || 1e-12;
    for (let i = a + 1; i < b; i++) { const t = Math.max(0, Math.min(1, ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / l2)), d = Math.hypot(pts[i][0] - ax - t * dx, pts[i][1] - ay - t * dy); if (d > m) { m = d; mi = i; } }
    if (m > tol) { dp(pts, a, mi, keep); keep[mi] = 1; dp(pts, mi, b, keep); } };
  for (let i = 0; i < n; i++) {
    if (used[i]) continue; used[i] = 1;
    const line = [[seg[i * 4], seg[i * 4 + 1]], [seg[i * 4 + 2], seg[i * 4 + 3]]];
    grow(line[1][0], line[1][1], i, line, false); grow(line[0][0], line[0][1], i, line, true);
    const keep = new Uint8Array(line.length); keep[0] = keep[line.length - 1] = 1; if (line.length > 2) { // a closed ring needs one more fixed vertex
      if (key(line[0][0], line[0][1]) === key(line[line.length - 1][0], line[line.length - 1][1])) { const mid = line.length >> 1; keep[mid] = 1; dp(line, 0, mid, keep); dp(line, mid, line.length - 1, keep); } else dp(line, 0, line.length - 1, keep); }
    let prev = line[0]; for (let k = 1; k < line.length; k++) if (keep[k]) { out.push(prev[0], prev[1], line[k][0], line[k][1]); prev = line[k]; }
  }
  return new Float32Array(out);
}
