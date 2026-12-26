// Plant Geometry Renderer · the six growth forms as geometry in space.
//
// Each generator builds ONE plant of a given height H and spread S (metres), at a level of detail (0 far · 1 middle ·
// 2 close) and in a state:
//   full   everything the plant carries when it flowers: foliage, flowering stems, inflorescences
//   leaf   foliage only (a record says it is not in flower now)
//   rest   what stands in the resting season: bare wood, dry stems, straw
// p is the habit: how many blades, how they arch, what the inflorescence is. A habit is either written for one species
// (src/plantgeo/species.js) or the general one of the growth form. Height and spread change the plant, not a picture of
// it: a taller grass has longer blades and culms, a wider shrub more stems.
// The plant is built from what it is made of (see build.js); then finish() sets its top and reach exactly to H and S / 2.
import { Geo, V, arch, rng, GOLDEN, PROFILE, SHAPE } from './build.js';
import { growSkeleton, frameUp } from './woody.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const ground = (pts, y = 0.004) => { for (const q of pts) if (q[1] < y) q[1] = y; return pts; };
// the point and the direction at the share f of a polyline
const at = (pts, f) => { const m = pts.length - 1, x = clamp(f, 0, 1) * m, i = Math.min(m - 1, Math.floor(x)), t = x - i; return { p: V.lerp(pts[i], pts[i + 1], t), t: V.norm(V.sub(pts[i + 1], pts[i])) }; };
const part = (pts, f0, f1, n) => Array.from({ length: n + 1 }, (_, k) => at(pts, mix(f0, f1, k / n)).p);
const radial = (ax, ang) => { const a = V.side(ax), b = V.norm(V.cross(ax, a)); return [a[0] * Math.cos(ang) + b[0] * Math.sin(ang), a[1] * Math.cos(ang) + b[1] * Math.sin(ang), a[2] * Math.cos(ang) + b[2] * Math.sin(ang)]; };

// ------------------------------------------------------------------------------------------------ the body of foliage
// What a plant is as a volume, for the toned drawing (Geo.mass, role 6): a tuft, a mound, a cushion, a crown of several
// bodies. It is built with a random sequence of its own, so the leaves and stems of the line drawing stay exactly as they
// were, and it stays inside the reach and the height the plant is given.
const N_MASS = [8, 11, 14], R_MASS = [3, 4, 6];
// the size of a clump of leaf on a body, in metres, by level of detail (renderer.js draws the body in clumps of this size; a
// negative size means blades: the tone runs along them)
const CL = [2.4, 1.5, 1], cl = (lod, m) => m * CL[lod];
const PROF = {
  tuft: (v) => (0.3 + 0.7 * Math.min(1, v / 0.55) ** 0.8) * (v > 0.55 ? Math.max(0, Math.cos(((v - 0.55) / 0.45) * 1.5708)) ** 0.7 : 1),
  mound: (v) => (v < 0.22 ? 0.82 + 0.18 * (v / 0.22) : Math.sqrt(Math.max(0, 1 - ((v - 0.22) / 0.78) ** 2))),
  cushion: (v) => Math.sqrt(Math.max(0, 1 - v ** 3)) * (0.9 + 0.1 * Math.min(1, v * 6)),
  crown: (v) => Math.max(0, Math.sin(Math.PI * (0.12 + 0.8 * v))) ** 0.8,
};
const massRng = (seed) => rng((seed ^ 0x5bd1e995) + 977), IN = [1, 0.94, 0.78], SM = [0.4, 0.45, 0.8];

// ------------------------------------------------------------------------------------------------ inflorescences
const HEADS = {
  // a composite head: a cone and ray florets that hang or stand (coneflower, daisy)
  daisy(g, c, ax, D, r, lod, p, rest) {
    g.dome(c, ax, D * 0.17, D * (p.cone ?? 0.2), [5, 6, 9][lod], { role: rest ? 5 : 4, rings: lod === 2 ? 3 : 2 });
    if (rest) return; const n = [0, 8, 13][lod], droop = p.rayDroop ?? 0.4;
    if (!n) { g.disc(V.mad(c, ax, -D * 0.04), ax, D * 0.46, 6, { role: 3, edges: 'none' }); return; }
    for (let k = 0; k < n; k++) { const out = radial(ax, (k / n) * 6.2832 + r.s() * 0.12), d = droop * (0.75 + 0.5 * r()), dir = V.norm(V.mad(V.mul(out, Math.cos(d)), ax, -Math.sin(d))), nu = V.norm(V.mad(V.mul(ax, Math.cos(d)), out, Math.sin(d)));
      g.poly(V.mad(c, out, D * 0.13), dir, nu, D * (0.4 + 0.08 * r()), D * 0.13, { shape: lod === 2 ? SHAPE.lance : SHAPE.diamond, role: 3, vary: r.s(), curl: lod === 2 ? 0.3 : 0, weight: 0.8 }); }
  },
  // a flat-topped cluster of many small heads on forking stalks (yarrow)
  corymb(g, c, ax, D, r, lod, p, rest) {
    const role = rest ? 5 : 3, n = [0, 5, 9][lod];
    if (!n) { g.disc(c, ax, D * 0.5, 7, { role, edges: 'all', weight: 0.6 }); return; }
    const fork = V.mad(c, ax, -D * 0.6);
    for (let k = 0; k <= n; k++) { const rr = k === n ? 0 : D * (0.22 + 0.2 * r()), out = radial(ax, k * GOLDEN + r.s() * 0.3), t = V.mad(V.mad(c, out, rr), ax, -rr * 0.18 + r.s() * D * 0.02);
      g.line([fork, V.lerp(fork, V.mad(t, ax, -D * 0.12), 0.6), t], { role: rest ? 5 : 1, weight: 0.6 }); g.disc(t, V.norm(V.mad(ax, out, 0.15)), D * (0.16 + 0.05 * r()), lod === 2 ? 7 : 5, { role, vary: r.s(), weight: 0.7 }); }
  },
  // open saucers of five petals on short stalks (a cranesbill)
  saucer(g, c, ax, D, r, lod, p, rest) {
    if (rest) return; const nf = [1, 2, 3][lod];
    for (let f = 0; f < nf; f++) { const out = radial(ax, f * 2.4 + r()), o = f === 0 ? c : V.mad(V.mad(c, out, D * 1.1), ax, -D * 0.5 * r()), up = V.norm(V.mad(ax, out, f === 0 ? 0.1 : 0.5)); if (f) g.line([V.mad(c, ax, -D * 1.4), o], { role: 1, weight: 0.55 });
      if (lod === 0) { g.disc(o, up, D * 0.5, 5, { role: 3, edges: 'none' }); continue; }
      for (let k = 0; k < 5; k++) { const pd = radial(up, (k / 5) * 6.2832 + f), d = V.norm(V.mad(pd, up, 0.28)); g.poly(o, d, V.norm(V.mad(up, pd, -0.28)), D * 0.52, D * 0.46, { shape: SHAPE.obovate, role: 3, vary: r.s(), weight: 0.75, edges: 'all' }); }
      g.disc(V.mad(o, up, D * 0.04), up, D * 0.09, 5, { role: 4, edges: 'none' }); }
  },
  // a nodding cluster of narrow bells at the arched tip of the stem (a bluebell)
  bells(g, c, ax, D, r, lod, p, rest) {
    if (rest) return; const n = [1, 4, 6][lod], out = V.norm([ax[0] + 0.001, 0, ax[2]]);
    for (let k = 0; k < n; k++) { const o = V.add(c, [out[0] * D * 0.5 * k / n + r.s() * D * 0.25, -D * 0.25 * (k % 2), out[2] * D * 0.5 * k / n + r.s() * D * 0.25]), d = V.norm([out[0] * 0.5 + r.s() * 0.3, -1, out[2] * 0.5 + r.s() * 0.3]);
      g.poly(o, d, V.norm(V.cross(d, [d[2], 0, -d[0] + 0.01])), D * (lod === 0 ? 1.1 : 0.62), D * (lod === 0 ? 0.8 : 0.3), { shape: SHAPE.obovate, role: 3, vary: r.s(), weight: 0.75, edges: lod === 0 ? 'none' : 'all' }); }
  },
  // a small rounded cluster at the tip (the general forb)
  cluster(g, c, ax, D, r, lod, p, rest) { g.dome(V.mad(c, ax, -D * 0.2), ax, D * 0.42, D * 0.6, [5, 6, 8][lod], { role: rest ? 5 : 3, rings: lod === 2 ? 3 : 2, weight: 0.8 }); },
};
// the open, airy panicle of a dropseed: fine branchlets off the top of the culm, each carrying a few spikelets
function airyPanicle(g, culm, r, lod, role, H) {
  if (lod === 0) { g.blade(part(culm, 0.62, 1, 2), H * 0.075, { profile: PROFILE.lance, fold: 0, role, outline: false, midrib: false }); return; }
  const n = [0, 6, 11][lod];
  for (let k = 0; k < n; k++) { const f = 0.6 + 0.38 * (k / n), q = at(culm, f), side = V.rot(V.side(q.t), q.t, k * GOLDEN), d = V.norm(V.mad(V.mul(side, 0.8), q.t, 0.75)), len = H * 0.115 * (1 - 0.7 * (k / n)) * (0.7 + 0.5 * r()), tip = V.mad(V.mad(q.p, d, len), [0, -1, 0], len * 0.12);
    g.line([q.p, V.mad(q.p, d, len * 0.5), tip], { role, weight: 0.55 });
    const m = lod === 2 ? 3 : 1; for (let j = 0; j < m; j++) { const b = V.lerp(q.p, tip, m === 1 ? 1 : 0.5 + 0.25 * j); g.poly(b, V.norm(V.mad(d, [0, 1, 0], 0.3 * r.s())), V.side(d), H * 0.016, H * 0.007, { shape: SHAPE.diamond, role, edges: lod === 2 ? 'all' : 'none', weight: 0.5 }); } }
  g.poly(at(culm, 1).p, at(culm, 1).t, V.side(at(culm, 1).t), H * 0.016, H * 0.007, { role, edges: 'none' });
}
// a narrow feathery plume (the general grass)
const plume = (g, culm, r, lod, role, H) => g.blade(part(culm, 0.72, 1, lod === 2 ? 4 : 2), H * 0.045, { profile: PROFILE.lance, fold: 0, role, outline: lod > 0, midrib: false, weight: 0.7 });

// ------------------------------------------------------------------------------------------------ grass
export function grass(H, S, seed, lod, state, p) {
  const g = new Geo(), r = rng(seed), R = S / 2, rest = state === 'rest', flowering = state !== 'leaf' && !!p.culms, Hf = flowering || (state === 'leaf' && p.culms) ? H * p.foliage : H;
  const nb = Math.round(p.blades[lod] * clamp(S / 0.6, 0.7, 1.8)), steps = [3, 5, 8][lod], role = rest ? 5 : 0;
  for (let i = 0; i < nb; i++) { const u = (i + r()) / nb, az = i * GOLDEN + r.s() * 0.3, tilt = mix(p.tilt[0], p.tilt[1], Math.pow(u, 0.75)), c = R * p.crown * Math.sqrt(u);
    const pts = ground(arch([Math.cos(az) * c, 0, Math.sin(az) * c], V.dir(tilt, az), Hf * (0.9 + 0.6 * u) * (0.8 + 0.4 * r()), p.droop * (0.3 + 0.95 * u) * (0.75 + 0.5 * r()), steps)), w = p.bladeW * (0.7 + 0.6 * r()) * (lod === 0 ? 1.8 : 1);
    g.stroke(pts, pts.map((_, k) => (w / 2) * (1 - 0.8 * (k / steps))), { role, vary: r.s(), centre: true, weight: 0.72 }); }
  if (flowering) { const nc = Math.max(2, Math.round(p.culms[lod] * clamp(S / 0.6, 0.7, 1.8)));
    for (let i = 0; i < nc; i++) { const az = i * GOLDEN * 1.7 + r() * 0.8, tilt = 0.04 + (p.culmTilt ?? 0.3) * r(), culm = arch([Math.cos(az) * R * 0.08, 0, Math.sin(az) * R * 0.08], V.dir(tilt, az), H * (0.84 + 0.16 * r()) / Math.cos(tilt * 0.7), 0.1 + 0.1 * r(), steps + 1);
      g.stroke(culm, 0.0022, { role: rest ? 5 : 1, centre: true, weight: 0.66, vary: r.s() }); (p.panicle === 'airy' ? airyPanicle : plume)(g, culm, r, lod, rest ? 5 : 3, H); } }
  // the toned drawing fills the tuft out: as many blades again, a little wider, from a sequence of their own (role 7)
  { const m2 = massRng(seed + 31), ne = Math.round(nb * [0.7, 1.1, 0.9][lod]);
    for (let i = 0; i < ne; i++) { const u = (i + m2()) / ne, az = i * GOLDEN * 1.37 + m2.s() * 0.4, tilt = mix(p.tilt[0], p.tilt[1], Math.pow(u, 0.7)) * 0.94, c = R * p.crown * Math.sqrt(u) * 1.15;
      const pts = ground(arch([Math.cos(az) * c, 0, Math.sin(az) * c], V.dir(tilt, az), Hf * (0.78 + 0.6 * u) * (0.75 + 0.4 * m2()), p.droop * (0.3 + 0.95 * u) * (0.75 + 0.5 * m2()), steps)), w = p.bladeW * (1 + 0.8 * m2()) * (lod === 0 ? 2 : 1.25);
      g.stroke(pts, pts.map((_, k) => (w / 2) * (1 - 0.8 * (k / steps))), { role: 7, vary: m2.s(), centre: false }); } }
  { const m = massRng(seed); g.mass([0, 0, 0], R * (0.6 + 0.2 * p.droop) * IN[lod], Hf * (rest ? 0.7 : 0.9) * IN[lod], N_MASS[lod], R_MASS[lod], m, { prof: PROF.tuft, lump: 0.2, smooth: SM[lod], lean: [m.s() * R * 0.12, m.s() * R * 0.12], cell: -cl(lod, 0.011) }); }
  return g.finish(flowering ? H : Hf, R);
}

// ------------------------------------------------------------------------------------------------ flowering perennial
export function perennial(H, S, seed, lod, state, p) {
  const g = new Geo(), r = rng(seed), R = S / 2, rest = state === 'rest', full = state === 'full', top = full ? H : rest ? H * (p.restTop ?? 0.85) : H * p.foliage;
  const segs = [2, 3, 5][lod], B = p.basal, wide = clamp(S / 0.45, 0.6, 2.2);
  // a leaf: a blade along its midrib, or (B.shape) a shaped leaf held out on a stalk
  const leaf = (start, dir, len, droop, small) => {
    if (!B.shape) { g.blade(ground(arch(start, dir, len, droop, small ? Math.max(2, segs - 1) : segs), 0.012), len * B.wid * (small ? 1.1 : 1), { profile: PROFILE[B.profile || 'lance'], fold: 0.22, role: 0, vary: r.s(), outline: !B.feather || lod === 0, midrib: small ? lod === 2 : lod > 0, feather: !!B.feather && lod > 0, weight: small ? 0.85 : 0.9 }); return; }
    const pet = ground(arch(start, dir, len * (B.petiole ?? 0.6), droop * 0.4, 2), 0.012), e = pet[pet.length - 1], t = V.norm(V.sub(e, pet[pet.length - 2])), sz = len * (B.leaf ?? 0.45) * (lod === 0 ? 1.25 : 1);
    g.line(pet, { role: 1, weight: 0.6 }); g.poly(e, V.norm([t[0], t[1] * 0.3 - 0.12, t[2]]), V.norm([r.s() * 0.3, 1, r.s() * 0.3]), sz, sz * B.wid, { shape: lod === 0 ? SHAPE.blob : SHAPE[B.shape], role: 0, vary: r.s(), midrib: lod === 2, weight: 0.85, curl: 0.12 }); };
  // the leaves at the base
  // resting without stems that stand through winter: what is left is a low tuft of spent leaves; the plant is still there
  if (rest && !p.winter) { const nb = Math.max(3, Math.round(B.n[lod] * 0.6));
    for (let i = 0; i < nb; i++) { const az = i * GOLDEN + r.s() * 0.3, len = Math.min(R * 1.1, H * B.len) * (0.5 + 0.4 * r()); g.blade(ground(arch([0, 0.01, 0], V.dir(1.15 + 0.3 * r(), az), len, 0.7, segs), 0.01), len * B.wid * 0.7, { profile: PROFILE[B.profile || 'lance'], fold: 0.3, role: 5, vary: r.s(), outline: true, midrib: false, weight: 0.7 }); }
    { const m = massRng(seed); g.mass([0, 0, 0], R * 0.5, Math.max(0.03, H * 0.09), N_MASS[lod], 2, m, { prof: PROF.cushion, lump: 0.22, cell: cl(lod, 0.02) }); }
    return g.finish(Math.max(0.04, H * 0.14), R * 0.8); }
  if (!rest) { const nb = Math.round(B.n[lod] * Math.sqrt(wide));
    for (let i = 0; i < nb; i++) { const u = (i + 0.5) / nb, az = i * GOLDEN + r.s() * 0.25, len = Math.min(R * 1.25, H * B.len) * (0.65 + 0.5 * r()); leaf([Math.cos(az) * R * 0.05, 0.01, Math.sin(az) * R * 0.05], V.dir(mix(B.tilt[0], B.tilt[1], u), az), len, B.droop * (0.7 + 0.6 * r()), false); } }
  // the stems, their leaves and what they carry
  const ns = Math.max(1, Math.round(p.stems[lod] * wide)), sl = state === 'leaf' ? p.foliage * 1.02 : 1;
  for (let i = 0; i < (rest && !p.winter ? 0 : ns); i++) { const u = (i + 0.5) / ns, az = i * GOLDEN * 1.31 + r() * 0.6, tilt = (p.stemTilt ?? 0.26) * Math.sqrt(u) * (0.6 + 0.6 * r()) + 0.02, len = (H * sl * (i === 0 ? 1 : 0.76 + 0.24 * r())) / Math.cos(tilt * 0.8);
    const stem = arch([Math.cos(az) * R * 0.1 * u, 0, Math.sin(az) * R * 0.1 * u], V.dir(tilt, az), len, (p.stemDroop ?? 0.06) * (0.5 + r()), segs + 1);
    g.stroke(stem, pts2r(stem, 0.0042, 0.0022), { role: rest ? 5 : 1, centre: true, weight: 0.8, vary: r.s() });
    if (!rest) { const nl = p.stemLeaves[lod]; for (let k = 0; k < nl; k++) { const f = 0.16 + 0.56 * ((k + 0.5) / nl), q = at(stem, f), out = V.rot(V.side(q.t), q.t, k * GOLDEN * 1.9 + i), d = V.norm(V.mad(V.mul(out, 0.82), q.t, 0.58)), ll = H * B.len * (0.62 - 0.36 * f) * (0.8 + 0.4 * r());
      leaf(q.p, d, ll, 0.45, true); } }
    if (state !== 'leaf') { const e = at(stem, 1), D = p.headD * clamp(Math.sqrt(H / (p.refH || H)), 0.62, 1.3) * [1.7, 1.2, 1][lod]; HEADS[p.head](g, e.p, e.t, D * (0.85 + 0.3 * r()), r, lod, p, rest); }
  }
  if (rest && p.winter) { const m = massRng(seed); g.mass([0, 0, 0], R * 0.5 * IN[lod], H * (p.restTop ?? 0.85) * 0.42 * IN[lod], N_MASS[lod], R_MASS[lod], m, { prof: PROF.tuft, lump: 0.26, smooth: SM[lod], cell: -cl(lod, 0.012) }); }
  if (!rest) { const m = massRng(seed), hf = H * p.foliage, low = B.shape ? 0.78 : 0.6; g.mass([0, 0, 0], R * (B.shape ? 0.8 : 0.66) * IN[lod], hf * low * IN[lod], N_MASS[lod], R_MASS[lod], m, { prof: PROF.mound, lump: 0.2, smooth: SM[lod], cell: cl(lod, B.shape ? 0.045 : 0.028), leaves: { n: Math.round([0, 22, 54][lod] * Math.sqrt(wide)), len: Math.min(R * 0.9, H * B.len) * (B.shape ? (B.leaf ?? 0.45) * 1.1 : 0.62), wid: B.shape ? Math.min(1, B.wid) : Math.max(0.24, B.wid), shape: B.shape ? SHAPE.blob : SHAPE.lance, droop: 0.15, up: 0.45 } });
    if (lod < 2) for (let i = 0; i < 2; i++) { const a = m() * 6.2832, d = R * (0.3 + 0.2 * m()); g.mass([Math.cos(a) * d, 0, Math.sin(a) * d], R * 0.4, hf * low * (0.55 + 0.3 * m()), N_MASS[0], R_MASS[0], m, { prof: PROF.mound, lump: 0.24, cell: cl(lod, B.shape ? 0.045 : 0.028) }); } }
  return g.finish(top, R);
}
const pts2r = (pts, r0, r1) => pts.map((_, k) => mix(r0, r1, k / (pts.length - 1)));

// ------------------------------------------------------------------------------------------------ fern
export function fern(H, S, seed, lod, state, p) {
  const g = new Geo(), r = rng(seed), R = S / 2, rest = state === 'rest', nf = Math.round(p.fronds[lod] * clamp(S / 1.0, 0.7, 1.5) * (rest ? 0.5 : 1)), steps = [4, 6, 9][lod], role = rest ? 5 : 0;
  for (let i = 0; i < nf; i++) { const u = (i + 0.5) / nf, az = i * GOLDEN + r.s() * 0.2, tilt = rest ? 1.25 + 0.2 * r() : mix(p.tilt[0], p.tilt[1], Math.pow(u, 0.8)), len = Math.max(H, R) * mix(0.9, 1.25, u) * (0.85 + 0.3 * r());
    const rach = ground(arch([Math.cos(az) * R * 0.05, 0.02, Math.sin(az) * R * 0.05], V.dir(tilt, az), len, p.droop * mix(0.55, 1.15, u) * (0.8 + 0.4 * r()), steps), 0.015), W = len * p.wid;
    g.stroke(rach, pts2r(rach, 0.0045, 0.0012), { role: rest ? 5 : 1, centre: true, weight: 0.85, vary: r.s() });
    const np = [0, p.pinnae[1], p.pinnae[2]][lod], vary = r.s();
    if (!np) { g.blade(rach, W, { profile: PROFILE.frond, fold: 0.12, role, vary, outline: true, midrib: false, weight: 0.85 }); continue; }
    // the frond is its leaflets: a pair at every step along the rachis, longest below the middle, short at the tip
    for (let k = 0; k < np; k++) { const f = 0.1 + 0.88 * ((k + 0.5) / np), q = at(rach, f), side = V.side(q.t), nu = V.norm(V.cross(side, q.t)), pl = (W / 2) * PROFILE.frond(f) * (0.9 + 0.2 * r()), pw = Math.max(len / np * 0.95, pl * 0.2);
      for (const sgn of [-1, 1]) { const d = V.norm(V.mad(V.mad(V.mul(side, sgn * 0.93), q.t, 0.34), [0, -1, 0], 0.16)); g.poly(q.p, d, nu, pl, pw, { shape: SHAPE.lance, role, vary: vary * 0.5 + r.s() * 0.5, edges: lod === 2 ? 'all' : 'half', weight: lod === 2 ? 0.75 : 0.6, curl: 0.12 }); } }
  }
  if (!rest) { const m = massRng(seed); g.mass([0, 0, 0], R * 0.6 * IN[lod], H * 0.5 * IN[lod], N_MASS[lod], R_MASS[lod], m, { prof: PROF.mound, lump: 0.2, smooth: SM[lod], cell: cl(lod, 0.03), leaves: { n: [0, 14, 30][lod], len: Math.max(H, R) * 0.22, wid: 0.34, shape: SHAPE.lance, droop: 0.3, up: 0.4 } }); }
  return g.finish(rest ? H * 0.35 : H, R);
}

// ------------------------------------------------------------------------------------------------ groundcover
export function groundcover(H, S, seed, lod, state, p) {
  const g = new Geo(), r = rng(seed), R = S / 2, rest = state === 'rest', full = state === 'full', ll = p.leafLen[lod], shape = lod === 2 ? SHAPE[p.leafShape || 'obovate'] : SHAPE.diamond;
  const axes = [], nr = p.runners[lod];
  // a trailing stem: along the ground, wandering, its tip turned up
  const runner = (from, az, len, y0) => { const n = Math.max(3, Math.round(len / (R / 7))), pts = [from]; let a = az; for (let k = 1; k <= n; k++) { a += r.s() * 0.35; const q = pts[k - 1], f = k / n; pts.push([q[0] + Math.cos(a) * (len / n), H * (y0 + 0.28 * Math.sin(f * 5 + az) * 0.5 + (f > 0.8 ? (f - 0.8) * 2.6 : 0)) + 0.01, q[2] + Math.sin(a) * (len / n)]); } return ground(pts, 0.008); };
  for (let i = 0; i < nr; i++) { const az = (i / nr) * 6.2832 + r.s() * 0.25, main = runner([0, 0.01, 0], az, R * (0.82 + 0.2 * r()), 0.3); axes.push(main);
    if (lod > 0) for (let b = 0; b < (lod === 2 ? 3 : 2); b++) { const q = at(main, 0.25 + 0.2 * b + 0.1 * r()); axes.push(runner(q.p, az + (b % 2 ? 1 : -1) * (0.5 + 0.5 * r()), R * (0.3 + 0.2 * r()), 0.4)); } }
  // short shoots that close the mat between the runners
  const nfill = [4, 12, 26][lod]; for (let i = 0; i < nfill; i++) { const a = r() * 6.2832, d = R * Math.sqrt(0.04 + 0.7 * r()); axes.push(runner([Math.cos(a) * d, 0.01, Math.sin(a) * d], r() * 6.2832, R * 0.24, 0.5)); }
  axes.forEach((pts, ai) => {
    g.stroke(pts, 0.0028, { role: p.woody ? 2 : 1, centre: true, weight: 0.6, vary: r.s(), fill: lod > 0 });
    if (rest) return; let L = 0; for (let k = 1; k < pts.length; k++) L += V.len(V.sub(pts[k], pts[k - 1]));
    const n = Math.max(2, Math.round(L / (ll * p.pitch)));
    for (let k = 0; k < n; k++) { const q = at(pts, (k + 0.6) / n), sgn = k % 2 ? 1 : -1, side = V.side(q.t), d = V.norm(V.mad(V.mad(V.mul(side, sgn * 0.8), q.t, 0.55), [0, 1, 0], 0.45 + 0.35 * r())), nu = V.norm(V.mad([0, 1, 0], d, -0.5));
      g.poly(q.p, d, nu, ll * (0.8 + 0.4 * r()), ll * (p.leafWid ?? 0.5), { shape, role: 0, vary: r.s(), edges: 'all', midrib: lod === 2, weight: lod === 2 ? 0.8 : 0.65 }); }
    if (full && p.flowers && lod > 0 && ai % 3 === 0) { const e = at(pts, 1); for (let j = 0; j < 3; j++) g.disc(V.add(e.p, [r.s() * ll * 0.4, ll * 0.15 * j, r.s() * ll * 0.4]), [0, 1, 0], ll * 0.16, 5, { role: 3, edges: lod === 2 ? 'all' : 'none', weight: 0.6 }); }
  });
  if (!rest) { const m = massRng(seed); g.mass([0, 0, 0], R * 0.9, H * 0.82, N_MASS[lod] + 3, [2, 3, 4][lod], m, { prof: PROF.cushion, lump: 0.2, smooth: SM[lod], flecks: full && p.flowers && lod === 0 ? 0.14 : 0, cell: cl(lod, Math.max(0.016, p.leafLen[2] * 0.75)), leaves: { n: Math.round([0, 46, 120][lod] * clamp(S / 0.6, 0.7, 2.2)), len: p.leafLen[2] * [2.4, 1.9, 1.4][lod], wid: p.leafWid ?? 0.55, shape: lod === 2 ? SHAPE[p.leafShape || 'obovate'] : SHAPE.diamond, droop: 0.05, up: 0.5, curl: 0.1 } }); }
  return g.finish(H, R);
}

// ------------------------------------------------------------------------------------------------ shrub and tree
// The wood is grown by the skeleton of woody.js (after EZ-Tree), in the units of its options, then set to the size of
// the plant; leaves are then hung on it in metres.
// THE BOUGHS OF A CROWN: the shoot tips of the skeleton, gathered into `k` groups that lie near one another (seeds taken
// farthest apart, then moved to the middle of what is nearest to them). `tier` > 1 counts a step in height as longer than
// a step sideways, so the groups come out as layers. Nothing is random: the same skeleton gives the same boughs.
// -> [{ c: [x, y, z], n, sh, sv }]   middle, tips in it, and how far they spread sideways and in height (root mean square)
function boughs(pts, k, tier = 1) {
  if (!pts.length) return []; k = Math.min(k, pts.length);
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + ((a[1] - b[1]) * tier) ** 2 + (a[2] - b[2]) ** 2, far = pts.map((q) => d2(q, pts[0])); let cen = [pts[0].slice()];
  while (cen.length < k) { let bi = 0; for (let i = 1; i < pts.length; i++) if (far[i] > far[bi]) bi = i; cen.push(pts[bi].slice()); for (let i = 0; i < pts.length; i++) far[i] = Math.min(far[i], d2(pts[i], pts[bi])); }
  const own = new Array(pts.length).fill(0);
  for (let it = 0; it < 4; it++) { const acc = cen.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < pts.length; i++) { let b = 0, bd = Infinity; for (let j = 0; j < cen.length; j++) { const d = d2(pts[i], cen[j]); if (d < bd) { bd = d; b = j; } } own[i] = b; const a = acc[b]; a[0] += pts[i][0]; a[1] += pts[i][1]; a[2] += pts[i][2]; a[3]++; }
    cen = cen.map((c, j) => (acc[j][3] ? [acc[j][0] / acc[j][3], acc[j][1] / acc[j][3], acc[j][2] / acc[j][3]] : c)); }
  return cen.map((c, j) => { let sh = 0, sv = 0, n = 0; for (let i = 0; i < pts.length; i++) if (own[i] === j) { sh += (pts[i][0] - c[0]) ** 2 + (pts[i][2] - c[2]) ** 2; sv += (pts[i][1] - c[1]) ** 2; n++; } return { c, n, sh: n ? Math.sqrt(sh / n) : 0, sv: n ? Math.sqrt(sv / n) : 0 }; }).filter((b) => b.n > 0);
}
function woody(H, S, seed, lod, state, p, isTree) {
  const g = new Geo(), r = rng(seed), R = S / 2, rest = state === 'rest', sk = growSkeleton(p.wood, r);
  let my = 1e-6, mr = 1e-6; for (const b of sk.branches) for (const q of b.pts) { if (q[1] > my) my = q[1]; const d = Math.hypot(q[0], q[2]); if (d > mr) mr = d; }
  // a ROUNDED crown (habit · crown.round): the boughs low on the stem and those at the top reach less far than the ones
  // between them, as the share `round` at the foot of the crown. The stem keeps its place; height and reach are met as before.
  const rd = isTree && p.crown && p.crown.round ? p.crown.round : 0, c0 = p.leaf.clear ?? 0.26, env = (y) => { if (!rd) return 1; const u = clamp((y / my - c0 * 0.8) / (1 - c0 * 0.8), 0, 1); return rd + (1 - rd) * Math.pow(Math.sin(Math.PI * (0.08 + 0.74 * u)), 0.8); };
  if (rd) { mr = 1e-6; for (const b of sk.branches) for (const q of b.pts) mr = Math.max(mr, Math.hypot(q[0], q[2]) * env(q[1])); }
  const ky = (H * (rest ? 1 : 0.95)) / my, kr = (R * (rest ? 1 : 0.9)) / mr, fit = (q) => { const e = env(q[1]); return [q[0] * kr * e, q[1] * ky, q[2] * kr * e]; }, L = p.wood.levels;
  for (const b of sk.branches) { if (lod === 0 && b.level >= L && L > 1 && !rest) continue;
    const pts = b.pts.map(fit); if (!rest && b.level >= L && pts[pts.length - 1][1] < H * (p.leaf.clear ?? 0)) continue;   // no bare twigs under a crown in leaf
    const radii = b.radii.map((x) => Math.max(0.0016, (x / p.wood.radius[0]) * p.trunk * H)), thick = radii[0] > 0.011;
    g.stroke(pts, radii, { role: 2, rails: thick, centre: !thick, weight: thick ? 1 : 0.7, vary: r.s() * 0.5 }); }
  if (!rest) { const F = p.leaf, stride = [F.stride[0], F.stride[1], 1][lod], size = F.len * [F.grow[0], F.grow[1], 1][lod] * (state === 'full' && p.fringe ? Math.sqrt(p.fringe.leaf ?? 1) : 1), shape = SHAPE[[F.far || 'blob', F.mid || F.shape, F.shape][lod]], per = [F.spray[0], F.spray[1], F.spray[2]][lod];
    for (let i = 0; i < sk.tips.length; i += stride) { const t = sk.tips[i], o = fit(t.o); if (o[1] < H * (F.clear ?? 0)) continue;   // a clear stem below the crown
      const up = frameUp(t.q), out = V.norm([up[0] * kr, up[1] * ky, up[2] * kr]);
      for (let k = 0; k < per; k++) { const a = r() * 6.2832, d = V.norm([out[0] * F.along + Math.cos(a) * F.splay, out[1] * F.along * 0.6 - F.hang + r.s() * 0.15, out[2] * F.along + Math.sin(a) * F.splay]), nu = V.norm([r.s() * F.tilt, 1, r.s() * F.tilt]), base = per > 1 ? V.add(o, [r.s() * size * 0.35, r.s() * size * 0.2, r.s() * size * 0.35]) : o;
        g.poly(base, d, nu, size * (0.8 + 0.4 * r()), size * F.wid, { shape, role: 0, vary: r.s(), edges: isTree && lod < 2 ? 'half' : 'all', midrib: lod === 2 && F.midrib, weight: lod === 2 ? 0.8 : lod === 1 ? 0.62 : 0.5, curl: F.curl ?? 0.1 }); }
      // a hanging raceme of small bells at some shoot tips (salal)
      if (state === 'full' && p.raceme && lod > 0 && i % (7 * stride) === 0) { const pts = arch(o, V.norm([out[0], 0.1, out[2]]), size * 1.1, 0.5, 3); g.line(pts, { role: 1, weight: 0.6 }); for (let j = 1; j <= 3; j++) g.disc(V.add(pts[j], [0, -size * 0.07, 0]), [0, 1, 0], size * 0.07, 5, { role: 3, edges: lod === 2 ? 'all' : 'none', weight: 0.6 }); }
    } }
  // A TREE carries its foliage on its boughs: about each group of shoot tips a body of shade, wider than high, and over it
  // the leaves themselves, lying out from its middle and catching the light on top. The crown is then built of masses with
  // shade and air between them, it follows the branching of the species, and its outline is leaves. A smaller body stands
  // behind them about the stem and gives the crown its depth. All of it stays inside the height and the reach of the plant.
  if (!rest && isTree) { const m = massRng(seed), C = p.crown || {}, F = p.leaf, clear = H * (F.clear ?? 0.26), y0 = H * Math.max(0.3, (F.clear ?? 0.26) + 0.06), ch = H * 0.96 - y0, pads = [];
    const tips = sk.tips.map((t) => fit(t.o)).filter((q) => q[1] >= clear), B = boughs(tips, (C.pads || [8, 14, 20])[lod], C.tier ?? 1.25), body = { prof: PROF.crown, lump: 0.2, cell: cl(lod, F.len * 1.1), role: lod ? 6.25 : 6 };   /* 6.25: a body that is the shade behind leaves (renderer.js) */
    /* seen small, a body about the stem closes the crown; seen larger, leaves alone stand there and the far side shows between the boughs */ if (!lod) g.mass([0, y0 + ch * 0.1, 0], R * (C.core ?? 0.36), ch * 0.66, 7, 3, m, { ...body, lump: 0.16 }); pads.push({ c: [0, y0 + ch * 0.08, 0], rr: R * (C.core ?? 0.36), hh: ch * 0.6, core: true });
    for (const b of B) { const rr = Math.min(clamp(b.sh * 1.35 + F.len * 0.6, R * 0.17, R * 0.42) * (0.92 + 0.16 * m()), R * 0.6), hh = clamp(b.sv * 2.6 + F.len, rr * 0.62, rr * 1.3) * (C.flat ?? 0.9);
      const d = Math.hypot(b.c[0], b.c[2]), k = d + rr > R * 0.98 ? Math.max(0, R * 0.98 - rr) / Math.max(d, 1e-6) : 1, c = [b.c[0] * k, clamp(b.c[1] - hh * 0.47, clear * 0.92, Math.max(clear * 0.92, H * 0.975 - hh)), b.c[2] * k];
      g.mass([c[0], c[1] + hh * 0.08, c[2]], rr * (lod ? 0.82 : 1), hh * (lod ? 0.84 : 1), [7, 9, 11][lod], [3, 4, 5][lod], m, body); pads.push({ c, rr, hh }); }
    const on = (q, v, a, k) => { const rr = q.rr * Math.max(0.05, PROF.crown(v)) * k; return [q.c[0] + Math.cos(a) * rr, q.c[1] + q.hh * v, q.c[2] + Math.sin(a) * rr]; }, w = (q) => q.rr * q.rr * (q.core ? 0.45 : 1), area = pads.reduce((s, q) => s + w(q), 0) || 1, young = state === 'full' && p.fringe ? p.fringe.leaf ?? 1 : 1;
    // the leaves: as many as cover the boughs at the size of the species' leaf (fewer and larger where the tree is seen small)
    if (lod > 0) { const size = F.len * [0, 1.6, 1.1][lod] * Math.sqrt(young), shape = SHAPE[lod === 2 ? F.shape : F.mid || F.shape], cover = (C.cover ?? 1) * [0, 1.05, 1.3][lod] * young, total = Math.min([0, 2400, 7000][lod], Math.round((cover * area * 9.5) / (size * size * Math.max(0.3, Math.min(1.2, F.wid)))));
      for (const q of pads) { const n = Math.round(total * w(q) / area);
        for (let i = 0; i < n; i++) { const v = 0.06 + 0.92 * Math.pow(m(), 0.72), a = m() * 6.2832, o = on(q, v, a, 0.74 + 0.34 * m()), ox = Math.cos(a), oz = Math.sin(a);
          const dir = V.norm([ox + m.s() * 0.7, (v - 0.4) * 0.5 - (F.hang ?? 0.1) + m.s() * 0.3, oz + m.s() * 0.7]), nu = V.norm([ox * 0.4 + m.s() * (F.tilt ?? 0.4), 1, oz * 0.4 + m.s() * (F.tilt ?? 0.4)]);
          g.poly(o, dir, nu, size * (0.72 + 0.56 * m()), size * F.wid, { shape, role: 7, vary: m.s(), edges: 'none', curl: F.curl ?? 0.12 }); } } }
    // IN FLOWER (white fringetree): drooping panicles of narrow strap petals hang all over the crown, each drawn as a few
    // strands of its length. Only in the months a source records the flowering (the state says so; nothing here decides it).
    if (state === 'full' && p.fringe) { const Fr = p.fringe, strands = [2, 3, 5][lod], big = [2.4, 1.45, 1][lod], total = Math.round([140, 1500, 4200][lod] * (Fr.cover ?? 1));
      for (const q of pads) { if (q.core) continue; const n = Math.round(total * w(q) / area);
        for (let i = 0; i < n; i++) { const v = 0.05 + 0.9 * Math.pow(m(), 0.8), a = m() * 6.2832, o = on(q, v, a, 0.98 + 0.12 * m()), L = Fr.len * (0.7 + 0.6 * m()) * big, od = Math.hypot(o[0], o[2]), ok = od > R * 0.93 ? (R * 0.93) / od : 1; o[0] *= ok; o[2] *= ok; o[1] = Math.min(o[1], H * 0.97);   /* a flower never measures the plant: it stays inside its reach */
          for (let s = 0; s < strands; s++) { const sa = a + m.s() * 1.6, sp = Fr.splay * (0.35 + m()), dir = V.norm([Math.cos(sa) * sp, -1, Math.sin(sa) * sp]);
            g.poly([o[0] + m.s() * L * 0.22, o[1] + m.s() * L * 0.14, o[2] + m.s() * L * 0.22], dir, V.norm([Math.cos(a), 0.25, Math.sin(a)]), L * (0.6 + 0.5 * m()), L * Fr.wid, { shape: SHAPE.lance, role: 3, vary: m.s(), edges: lod === 2 ? 'half' : 'none', weight: 0.45, curl: -0.25 }); } } } } }
  // A SHRUB is one mound and several about it. Seen small it is those bodies; seen larger, each is the shade behind its
  // leaves, which stand over it and are its outline (as the boughs of a tree above).
  if (!rest && !isTree) { const m = massRng(seed), F = p.leaf, y0 = H * 0.1, ch = H * 0.96 - y0, nb = [3, 4, 5][lod], pads = [], k = lod ? 0.86 : 1;
    const body = (lump) => ({ prof: PROF.mound, lump, cell: cl(lod, F.len * 0.85), role: lod ? 6.25 : 6 });
    g.mass([0, y0, 0], R * 0.62 * k, ch * 0.96 * k, N_MASS[lod], R_MASS[lod], m, body(0.22)); pads.push({ c: [0, y0, 0], rr: R * 0.62, hh: ch * 0.96 });
    for (let i = 0; i < nb; i++) { const a = (i / nb) * 6.2832 + m() * 0.7, d = R * (0.36 + 0.14 * m()), rr = Math.min(R * (0.36 + 0.1 * m()), R * 0.97 - d), yy = y0 + ch * 0.18 * m(), hh = Math.min(ch * (0.62 + 0.24 * m()), H * 0.97 - yy), c = [Math.cos(a) * d, yy, Math.sin(a) * d];
      g.mass(c, rr * k, hh * k, N_MASS[Math.max(0, lod - 1)], R_MASS[Math.max(0, lod - 1)], m, body(0.24)); pads.push({ c, rr, hh }); }
    if (lod > 0) { const size = F.len * [0, 2.7, 1.5][lod], shape = SHAPE[lod === 2 ? F.shape : F.mid || F.shape], area = pads.reduce((s, q) => s + q.rr * (q.rr + q.hh), 0) || 1, total = Math.min([0, 260, 1500][lod], Math.round(([0, 0.9, 1.15][lod] * area * 4.2) / (size * size * Math.max(0.3, Math.min(1.2, F.wid)))));
      for (const q of pads) { const n = Math.round(total * q.rr * (q.rr + q.hh) / area);
        for (let i = 0; i < n; i++) { const v = 0.05 + 0.93 * Math.pow(m(), 0.8), a = m() * 6.2832, rr = q.rr * Math.max(0.05, PROF.mound(v)) * (0.8 + 0.26 * m()), o = [q.c[0] + Math.cos(a) * rr, q.c[1] + q.hh * v, q.c[2] + Math.sin(a) * rr], ox = Math.cos(a), oz = Math.sin(a);
          const dir = V.norm([ox + m.s() * 0.6, 0.25 + 1.0 * (v - 0.35) - (F.hang ?? 0.05) + m.s() * 0.35, oz + m.s() * 0.6]), nu = V.norm([ox * 0.5 + m.s() * 0.35, 0.85, oz * 0.5 + m.s() * 0.35]);
          g.poly(o, dir, nu, size * (0.7 + 0.6 * m()), size * F.wid, { shape, role: 7, vary: m.s(), edges: 'none', curl: F.curl ?? 0.16 }); } } } }
  return g.finish(H, R, { y0: isTree ? H * 0.28 : 0 });
}
export const shrub = (H, S, seed, lod, state, p) => woody(H, S, seed, lod, state, p, false);
export const tree = (H, S, seed, lod, state, p) => woody(H, S, seed, lod, state, p, true);

export const GENERATORS = { grass, perennial, fern, groundcover, shrub, tree };
