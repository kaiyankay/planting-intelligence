// SUN EXPOSURE OF A SITE BUILT IN THE PAGE · the sun analysis of the site pipeline (tools/main_mall/sun.py), run in the browser.
//
// A site that a pipeline wrote comes with sun.bin: every cell of a 1 m lattice marched towards the sun, on four days, against
// building roofs and tree crowns. A site built from a designer's drawing (src/site/sitebuild.js) has no pipeline behind it, so
// the same analysis is computed here, with the same rules:
//
//   days        20 March, 21 June, 22 September, 21 December (2026), 10 minute steps, the sun at least 5 degrees up
//   obstacles   building outlines as prisms up to their height; tree crowns as ellipsoids between crown base and tree top
//   variants    buildingsOnly (upper bound) · seasonal (evergreen crowns always, the others in leaf) · allCanopy (lower bound)
//   not in it   weather, diffuse light, anything that is not in the drawing (a neighbour's house, a tree across the street)
//
// It is done in two parts, exactly as a pipeline site is recomputed when a tree is removed (sunlive.js): the buildings are
// marched here and written as a SHADE BASE; the crowns are then marched by SunLive itself. So a built site carries its own
// shade base, and removing one of its trees in 01 recomputes the sun with the code every other site uses.
// No DOM. The work is done in slices so that the page can show how far it is.
import { SunLive } from './sunlive.js';

export const SUN_RULES = { stepMin: 10, minSolarElevationDeg: 5, maxRayM: 600, eyeM: 0.1, leafOn: ['05-01', '10-15'], variants: ['buildingsOnly', 'seasonal', 'allCanopy'] };
// the four days, by the season they are at the site: south of the equator the dates change places
const DAY_DATES = { north: [['spring-equinox', '2026-03-20'], ['summer-solstice', '2026-06-21'], ['autumn-equinox', '2026-09-22'], ['winter-solstice', '2026-12-21']],
  south: [['spring-equinox', '2026-09-22'], ['summer-solstice', '2026-12-21'], ['autumn-equinox', '2026-03-20'], ['winter-solstice', '2026-06-21']] };
const LOW = -1.0e4, RAD = Math.PI / 180, mod = (a, n) => ((a % n) + n) % n;
// round half to even, as numpy does (and as sunlive.js does)
const rint = (v) => { const f = Math.floor(v), d = v - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : f % 2 === 0 ? f : f + 1; };
const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`;

// Solar position, NOAA Global Monitoring Laboratory solar calculator equations (the ones of tools/main_mall/sun.py).
// ms = a moment in UTC (epoch milliseconds) -> [elevation in degrees, azimuth in degrees clockwise from TRUE north]. No refraction.
export function solarPosition(ms, lat, lon) {
  const jd = ms / 86400000 + 2440587.5, t = (jd - 2451545.0) / 36525.0;
  const l0 = mod(280.46646 + t * (36000.76983 + t * 0.0003032), 360), m = 357.52911 + t * (35999.05029 - 0.0001537 * t), e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t), mr = m * RAD;
  const c = Math.sin(mr) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * mr) * (0.019993 - 0.000101 * t) + Math.sin(3 * mr) * 0.000289;
  const omega = 125.04 - 1934.136 * t, appLong = l0 + c - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const eps = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(omega * RAD);
  const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(appLong * RAD)), y = Math.tan((eps / 2) * RAD) ** 2, l0r = l0 * RAD;
  const eot = (4 * (y * Math.sin(2 * l0r) - 2 * e * Math.sin(mr) + 4 * e * y * Math.sin(mr) * Math.cos(2 * l0r) - 0.5 * y * y * Math.sin(4 * l0r) - 1.25 * e * e * Math.sin(2 * mr))) / RAD;
  const minutes = mod(ms, 86400000) / 60000, tst = mod(minutes + eot + 4 * lon, 1440), ha = (tst / 4 - 180) * RAD, latr = lat * RAD;
  const cz = Math.max(-1, Math.min(1, Math.sin(latr) * Math.sin(decl) + Math.cos(latr) * Math.cos(decl) * Math.cos(ha)));
  return [90 - Math.acos(cz) / RAD, mod(Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(latr) - Math.tan(decl) * Math.cos(latr)) / RAD + 180, 360)];
}
// the nominal standard time of a longitude (whole hours): only the clock times that are shown depend on it, never the hours of sun
export const utcOffsetOf = (lon) => Math.round(lon / 15);
// [[minute of the local standard day, elevation, true azimuth]] for the middle of every step with the sun at least `alt` degrees up
export function daySamples(date, lat, lon, { stepMin = SUN_RULES.stepMin, alt = SUN_RULES.minSolarElevationDeg, utcOffset = utcOffsetOf(lon) } = {}) {
  const [Y, M, D] = date.split('-').map(Number), day0 = Date.UTC(Y, M - 1, D), out = [];
  for (let k = 0; k < 1440; k += stepMin) { const mid = k + stepMin / 2, [el, az] = solarPosition(day0 + (mid - utcOffset * 60) * 60000, lat, lon); if (el >= alt) out.push([mid, el, az]); }
  return out;
}
export const daysFor = (lat) => DAY_DATES[lat < 0 ? 'south' : 'north'];
// are the deciduous trees in leaf on this date? (the leaf-on assumption of the site pipeline; six months later south of the equator)
export function inLeaf(date, lat) { const md = date.slice(5), [a, b] = SUN_RULES.leafOn; return lat < 0 ? !(md > '04-15' && md < '11-01') : md >= a && md <= b; }

// A value written into every cell of a north-up raster (row 0 = the northern row) whose CENTRE lies inside a polygon set
// (MP = [polygon = [outer ring, hole, ...]]; even-odd over all rings of a polygon). grid = { x0, y1, cellM, nx, ny }.
export function fillCells(raster, G, mp, value) {
  const cell = G.cellM;
  for (const poly of mp) {
    let ya = Infinity, yb = -Infinity; for (const q of poly[0]) { if (q[1] < ya) ya = q[1]; if (q[1] > yb) yb = q[1]; }
    const j0 = Math.max(0, Math.floor((G.y1 - yb) / cell)), j1 = Math.min(G.ny - 1, Math.ceil((G.y1 - ya) / cell));
    for (let j = j0; j <= j1; j++) {
      const y = G.y1 - (j + 0.5) * cell, xs = [];
      for (const r of poly) for (let i = 0; i + 1 < r.length; i++) { const a = r[i], b = r[i + 1]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])); }
      xs.sort((p, q) => p - q);
      for (let q = 0; q + 1 < xs.length; q += 2) { const i0 = Math.max(0, Math.ceil((xs[q] - G.x0) / cell - 0.5)), i1 = Math.min(G.nx - 1, Math.ceil((xs[q + 1] - G.x0) / cell - 0.5) - 1); for (let i = i0; i <= i1; i++) raster[j * G.nx + i] = value; }
    }
  }
}
const pause = () => new Promise((r) => setTimeout(r, 0));

// The whole analysis of one site.
//   axis        { ox, oy, dx, dy }: the site axis (u along it)            ctxUV   [u0, v0, u1, v1] on whole metres
//   grid        { x0, y0, x1, y1 } in whole metres: the square the obstacles stand in (1 m cells)
//   buildings   [{ mp, top }]: outline and the absolute height of the roof
//   trees       [{ id, x, y, groundZ, h, cb, a, habit }]: only trees that have a height, a crown base and a crown radius
//   sampleZ     (x, y) -> ground height                                    lat, lon, northDeg (true north, clockwise from +y)
// -> { sun: the environment.sunExposure record, planes: Uint8Array (sun.bin), base: { meta, buf } (the shade base), ms }
export async function buildSun({ axis, ctxUV, grid, buildings, trees, sampleZ, lat, lon, northDeg = 0, onProgress = null }) {
  const t0 = performance.now(), R = SUN_RULES, cell = 1, G = { x0: grid.x0, y1: grid.y1, cellM: cell, nx: Math.round(grid.x1 - grid.x0), ny: Math.round(grid.y1 - grid.y0) };
  const bld = new Float32Array(G.nx * G.ny).fill(LOW); let zb = LOW;
  for (const b of [...buildings].sort((p, q) => p.top - q.top)) { fillCells(bld, G, b.mp, b.top); if (b.top > zb) zb = b.top; }
  const [u0, v0, u1, v1] = ctxUV, nu = Math.round(u1 - u0), nv = Math.round(v1 - v0), N = nu * nv, PB = (N + 7) >> 3;
  const fx = new Float64Array(N), fy = new Float64Array(N), pz = new Float64Array(N), under = new Uint8Array(N); let zmin = Infinity;
  for (let iv = 0, n = 0; iv < nv; iv++) { const v = v0 + (iv + 0.5) * cell; for (let iu = 0; iu < nu; iu++, n++) { const u = u0 + (iu + 0.5) * cell, x = axis.ox + u * axis.dx - v * axis.dy, y = axis.oy + u * axis.dy + v * axis.dx;
    fx[n] = (x - G.x0) / cell; fy[n] = (G.y1 - y) / cell; pz[n] = (sampleZ(x, y) ?? 0) + R.eyeM; if (pz[n] < zmin) zmin = pz[n];
    const ix = Math.floor(fx[n]), iy = Math.floor(fy[n]); under[n] = ix >= 0 && iy >= 0 && ix < G.nx && iy < G.ny && bld[iy * G.nx + ix] > pz[n] + 1.0 ? 1 : 0; } }
  const used = trees.filter((t) => t.h != null && t.a != null && t.cb != null && t.h - t.cb > 0.2), tab = {}; let zmax = zb;
  for (const t of used) { tab[t.id] = [t.x, t.y, t.groundZ, t.h, t.cb, t.a, t.habit === 'evergreen' ? 'evergreen' : 'deciduous']; if (t.groundZ + t.h > zmax) zmax = t.groundZ + t.h; }
  const days = daysFor(lat).map(([id, date]) => ({ id, date, s: daySamples(date, lat, lon) })), nS = days.reduce((a, d) => a + d.s.length, 0), h = R.stepMin / 60;
  const bits = new Uint8Array(nS * 2 * PB), planes = new Uint8Array(days.length * 3 * N), metaDays = [], sunDays = [], off = utcOffsetOf(lon); let plane = 0, done = 0, last = performance.now();
  for (const [di, d] of days.entries()) {
    const acc = new Float32Array(N), vec = [];
    for (const [, el, az] of d.s) {
      const azr = (az + northDeg) * RAD, dx = Math.sin(azr) * cell, dy = Math.cos(azr) * cell, dz = Math.tan(el * RAD) * cell, steps = dz > 0 ? Math.min(R.maxRayM / cell, Math.ceil(Math.max(0, zmax - zmin) / dz) + 1) : 0;
      vec.push([dx, dy, dz, steps]); const o = plane * PB; plane += 2;
      for (let n = 0; n < N; n++) {
        if (under[n]) continue; let hit = false; const x = fx[n], y = fy[n], z0 = pz[n];
        for (let k = 1; k <= steps; k++) { const z = z0 + k * dz; if (z > zb) break; const ix = Math.floor(x + (k * dx) / cell), iy = Math.floor(y - (k * dy) / cell); if (ix < 0 || iy < 0 || ix >= G.nx || iy >= G.ny) continue; if (bld[iy * G.nx + ix] > z) { hit = true; break; } }
        if (hit) { const m = 1 << (n & 7); bits[o + (n >> 3)] |= m; bits[o + PB + (n >> 3)] |= m; } else acc[n] += h;
      }
      done++; if (performance.now() - last > 40) { if (onProgress) onProgress(done / nS); await pause(); last = performance.now(); }
    }
    const pi = di * 3, noon = d.s.reduce((a, s) => (!a || s[1] > a[1] ? s : a), null);
    for (let n = 0; n < N; n++) { planes[pi * N + n] = under[n] ? 255 : rint(Math.fround(acc[n] * 10)); if (under[n]) { planes[(pi + 1) * N + n] = 255; planes[(pi + 2) * N + n] = 255; } }
    const leaf = inLeaf(d.date, lat);
    metaDays.push({ id: d.id, date: d.date, deciduousInLeaf: leaf, samples: vec });
    sunDays.push({ date: d.date, samples: d.s.length, windowHours: Math.round(d.s.length * h * 1000) / 1000, windowLocalStandardTime: d.s.length ? [hhmm(d.s[0][0] - R.stepMin / 2), hhmm(d.s[d.s.length - 1][0] + R.stepMin / 2)] : null,
      maxSolarElevationDeg: noon ? Math.round(noon[1] * 100) / 100 : null, deciduousInLeaf: leaf, id: d.id, planes: { buildingsOnly: pi, seasonal: pi + 1, allCanopy: pi + 2 } });
  }
  const buf = new ArrayBuffer(N * 8 + bits.length); new Float64Array(buf, 0, N).set(pz); new Uint8Array(buf, N * 8).set(bits);
  const meta = { schema: 'pi.sun-base/1', file: null, builtBy: 'src/site/sunbuild.js', what: 'per lattice cell and sun sample: blocked by a building (the same plane twice: a built site has no tree outside its own model); the crowns of the standing trees are added by src/site/sunlive.js',
    layout: { groundZ: { dtype: 'float64-le', count: N }, planes: { bytesPerPlane: PB, bitOrder: 'little', order: 'day, sample, [seasonal, allCanopy]; cells in lattice order' } },
    grid: { x0: G.x0, y1: G.y1, cellM: cell, nx: G.nx, ny: G.ny }, axis: [axis.ox, axis.oy, axis.dx, axis.dy], sampleFields: ['dx', 'dy', 'dz', 'steps'], lattice: { u0, v0, cellM: cell, nu, nv }, stepMin: R.stepMin, maxRayM: R.maxRayM, days: metaDays, trees: tab };
  const sign = off < 0 ? '-' : '+', sun = {
    unit: 'h of potential direct sun per day', storage: { file: 'sun.bin', dtype: 'uint8', scale: 0.1, nodata: 255, planeSize: N, lattice: { frame: 'site axis uv (georef.mallAxis)', u0, v0, cellM: cell, nu, nv, order: 'v rows ascending, u ascending inside a row; cell centres' } },
    variants: { buildingsOnly: 'buildings only: upper bound', seasonal: `buildings + evergreen crowns + the other crowns while in leaf (${lat < 0 ? 'November to mid April' : `${R.leafOn[0]} to ${R.leafOn[1]}`}): default`, allCanopy: 'buildings + every crown opaque: lower bound' },
    defaultVariant: 'seasonal', days: sunDays,
    parameters: { timeStepMin: R.stepMin, minSolarElevationDeg: R.minSolarElevationDeg, evaluationHeightAboveGroundM: R.eyeM, maxRayM: R.maxRayM, obstacleGridM: cell, latitude: Math.round(lat * 1e6) / 1e6, longitude: Math.round(lon * 1e6) / 1e6,
      timeBase: `local standard time UTC${sign}${String(Math.abs(off)).padStart(2, '0')}:00 (the whole hour nearest to the longitude), 2026 dates`, leafOnAssumption: lat < 0 ? ['11-01', '04-15'] : R.leafOn.slice(), trueNorthGridAzimuthDeg: northDeg,
      crownModel: 'ellipsoid between crown base and tree top with the crown radius; light passes under the crown', treesUsed: { evergreen: used.filter((t) => t.habit === 'evergreen').length, deciduousOrUnknownHabit: used.filter((t) => t.habit !== 'evergreen').length },
      buildingsUsed: buildings.length, solarAlgorithm: 'NOAA GML solar calculator equations' },
    notIncluded: ['cloud and weather', 'diffuse sky light', 'partial crown transmission', 'buildings, trees and landform that are not in the drawing', 'future construction'],
  };
  // the crowns: the march every site uses when a tree is removed, here with every tree standing
  const live = new SunLive(meta, buf), r = live.compute(planes, sun, new Set());
  if (onProgress) onProgress(1);
  return { sun, planes: r.buf, base: { meta, buf }, treesUsed: used.length, ms: Math.round(performance.now() - t0) };
}
