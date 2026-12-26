// Plant Geometry Renderer · the geometry builder.
//
// A plant is built in metres, its foot at the origin, Y up, out of four kinds of thing:
//   blade    a curved strip along a midrib (a leaf, a frond, a ray floret): real triangles, with its outline and midrib as ink
//   poly     a flat many-sided leaf fanned from its base (a small leaf, a lobed leaf, a floret disc): triangles + outline
//   stroke   an axis with a radius (a culm, a stem, a rachis, a branch, a trunk): a ribbon that the shader turns to the
//            viewer, which is exactly the silhouette of a round stem from any side; its two edges or its centre line as ink
//   line     ink alone (a vein, a branchlet of a panicle)
// Everything a plant is made of has a place in space; nothing is a picture of a side view.
//
// Two buffers come out: FILL (position, normal, a) and STROKE (position, tangent, s, a).
//   a = (role, shade, vary)        role: 0 leaf · 1 green stem · 2 wood · 3 flower · 4 flower centre · 5 straw
//                                        6 a body of foliage · 7 foliage that fills the plant out (both: toned drawing only)
//                                  shade: 0 deep inside the plant .. 1 at its outside (set by finish())
//                                  vary: a small tone difference of this leaf, -1 .. 1
//   s = (rail, px, kind, weight)   rail: signed distance from the axis in metres · px: -1 / +1 across an ink line
//                                  kind: 0 ribbon, 1 ink · weight: how strong the ink is
//
// The curved strip with a raised midrib (three vertices per row) and the drooping arch are adapted from
// askalice/threejs-worldgen, packages/trees/src/tube-mesh.ts (addStrip) and special.ts (arch), Apache License 2.0;
// rewritten as plain JavaScript, with ink outlines and roles added. See THIRD_PARTY.md.

export const GOLDEN = Math.PI * (3 - Math.sqrt(5));
export const ROLE = { leaf: 0, stem: 1, wood: 2, flower: 3, centre: 4, straw: 5, body: 6, fill: 7 };   // 6 and 7 are drawn by the toned drawing only

export function rng(seed) { let a = (seed >>> 0) || 1; const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.r = (lo, hi) => lo + (hi - lo) * f(); f.s = () => f() * 2 - 1; return f; }
export function hash(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }

export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  mad: (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  // a direction tilted `tilt` from the vertical, toward the azimuth `az`
  dir: (tilt, az) => [Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az)],
  // a unit vector across `t`, as level as it can be
  side: (t) => { let s = V.cross(t, [0, 1, 0]); if (V.len(s) < 1e-4) s = [1, 0, 0]; return V.norm(s); },
  // v turned about the unit axis k by the angle a
  rot: (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = V.dot(k, v), x = V.cross(k, v); return [v[0] * c + x[0] * s + k[0] * d * (1 - c), v[1] * c + x[1] * s + k[1] * d * (1 - c), v[2] * c + x[2] * s + k[2] * d * (1 - c)]; },
};

// a curve from `start` toward `dir` that bends down as it goes (after threejs-worldgen · arch)
export function arch(start, dir, length, droop, steps) {
  const pts = [start]; let d = V.norm(dir); const step = length / steps;
  for (let k = 0; k < steps; k++) { const p = pts[pts.length - 1]; pts.push(V.mad(p, d, step)); d = V.norm([d[0], d[1] - (droop * 3) / steps, d[2]]); }
  return pts;
}
export const tangentAt = (pts, k, closed = false) => { const n = pts.length, a = pts[closed ? (k - 1 + n) % n : Math.max(0, k - 1)], b = pts[closed ? (k + 1) % n : Math.min(n - 1, k + 1)]; return V.norm(V.sub(b, a)); };

// how wide a leaf is along its length (0 at the base, 1 at the tip), as a share of its greatest width
export const PROFILE = {
  lance: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.9),
  linear: (t) => Math.min(1, t / 0.12) * Math.pow(1 - Math.pow(t, 2.6), 0.8),
  ovate: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.55)), 0.75),
  frond: (t) => Math.min(1, 0.25 + t / 0.16) * Math.pow(1 - Math.pow(t, 1.9), 0.85),
  taper: (t) => 1 - 0.85 * t,
};
// leaf outlines as (along, across) of one half; the other half is its mirror. The base is (0,0), the tip (1,0).
export const SHAPE = {
  diamond: [[0.38, 1]], lance: [[0.22, 0.8], [0.5, 1], [0.8, 0.55]], ovate: [[0.14, 0.72], [0.38, 1], [0.7, 0.66]],
  obovate: [[0.3, 0.5], [0.62, 1], [0.9, 0.72]], blob: [[0.1, 0.6], [0.4, 1], [0.75, 0.9], [0.95, 0.5]],
  // a palmate leaf of five lobes about the top of its stalk: tips and the sinuses between them
  palmate: [[-0.12, 0.2], [-0.2, 0.62], [0.12, 0.34], [0.5, 0.78], [0.42, 0.22]],
  palmate3: [[-0.16, 0.6], [0.14, 0.36], [0.52, 0.74], [0.5, 0.2]],
  // a nearly round leaf of seven short lobes (a vine maple), and a long oval leaf (a fringetree)
  palmate7: [[-0.1, 0.18], [-0.24, 0.56], [-0.02, 0.36], [0.2, 0.86], [0.28, 0.44], [0.62, 0.72], [0.54, 0.24]],
  elliptic: [[0.12, 0.6], [0.3, 0.92], [0.52, 1], [0.76, 0.78], [0.92, 0.4]],
  // a rounded leaf cut into five blunt lobes (a cranesbill)
  lobed: [[-0.14, 0.2], [-0.3, 0.52], [-0.14, 0.7], [0.12, 0.4], [0.32, 0.84], [0.58, 0.76], [0.46, 0.3], [0.84, 0.3], [1.0, 0.1]],
};

export class Geo {
  constructor() { this.fp = []; this.fn = []; this.fa = []; this.fi = []; this.sp = []; this.st = []; this.ss = []; this.sa = []; this.si = []; this.inkW = 1; }
  get fillVerts() { return this.fp.length / 3; }
  get strokeVerts() { return this.sp.length / 3; }

  // ---- ink: a polyline of fine line. role decides its tone, weight its strength
  line(pts, { role = 0, weight = 1, vary = 0, closed = false, rail = null } = {}) {
    const n = pts.length; if (n < 2) return; const b = this.sp.length / 3, w = weight * this.inkW;
    for (let k = 0; k < n; k++) { const p = pts[k], t = tangentAt(pts, k, closed), r = rail ? rail[k] : 0; for (const px of [-1, 1]) { this.sp.push(p[0], p[1], p[2]); this.st.push(t[0], t[1], t[2]); this.ss.push(r, px, 1, w); this.sa.push(role, 1, vary); } }
    const m = closed ? n : n - 1; for (let k = 0; k < m; k++) { const i = b + k * 2, j = b + ((k + 1) % n) * 2; this.si.push(i, i + 1, j, i + 1, j + 1, j); }
  }
  // ---- an axis with a radius: a stem, a branch. rails: its two edges are drawn as ink; centre: its centre line is
  stroke(pts, radii, { role = 1, vary = 0, rails = false, centre = true, weight = 1, fill = true } = {}) {
    const n = pts.length; if (n < 2) return; const R = typeof radii === 'number' ? pts.map(() => radii) : radii;
    if (fill) { const b = this.sp.length / 3;
      for (let k = 0; k < n; k++) { const p = pts[k], t = tangentAt(pts, k); for (const sgn of [-1, 1]) { this.sp.push(p[0], p[1], p[2]); this.st.push(t[0], t[1], t[2]); this.ss.push(sgn * R[k], 0, 0, sgn); this.sa.push(role, 1, vary); } }
      for (let k = 0; k < n - 1; k++) { const i = b + k * 2; this.si.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); } }
    if (rails) { this.line(pts, { role, weight, vary, rail: R }); this.line(pts, { role, weight, vary, rail: R.map((r) => -r) }); }
    else if (centre) this.line(pts, { role, weight, vary });
  }
  // ---- a curved strip along a midrib: w is its greatest width, profile its outline, fold how far the midrib is creased
  blade(pts, w, { profile = PROFILE.lance, fold = 0.2, role = 0, vary = 0, outline = true, midrib = true, weight = 1, up = null, twist = 0, feather = false } = {}) {
    const n = pts.length; if (n < 2) return; const b = this.fp.length / 3, L = [], Rr = [];
    for (let k = 0; k < n; k++) {
      const p = pts[k], t = tangentAt(pts, k), v = k / (n - 1); let side = up ? V.norm(V.cross(t, up)) : V.side(t); if (twist) side = V.rot(side, t, twist * v);
      const nu = V.norm(V.cross(side, t)), hw = (w * profile(v)) / 2, lift = -hw * fold;
      for (let s = -1; s <= 1; s++) { const c = s === 0 ? 0 : lift, q = [p[0] + side[0] * hw * s - nu[0] * c, p[1] + side[1] * hw * s - nu[1] * c, p[2] + side[2] * hw * s - nu[2] * c], nn = V.norm([nu[0] - side[0] * s * 0.35, nu[1] - side[1] * s * 0.35, nu[2] - side[2] * s * 0.35]);
        this.fp.push(q[0], q[1], q[2]); this.fn.push(nn[0], nn[1], nn[2]); this.fa.push(role, 1, vary); if (s === -1) L.push(q); if (s === 1) Rr.push(q); }
    }
    for (let k = 0; k < n - 1; k++) { const a = b + k * 3; this.fi.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4); }
    if (outline) { this.line(L, { role, weight, vary }); this.line(Rr, { role, weight, vary }); }
    if (midrib) this.line(pts, { role, weight: weight * 0.5, vary });
    // a finely cut leaf: its segments as short strokes from the midrib forward to the edge, instead of an outline
    if (feather) for (let k = 0; k < n - 1; k++) { this.line([pts[k], L[k + 1]], { role, weight: weight * 0.8, vary }); this.line([pts[k], Rr[k + 1]], { role, weight: weight * 0.8, vary }); }
  }
  // ---- a flat leaf fanned from its base. dir: where it points; nu: the way its face looks; shape: half outline
  poly(base, dir, nu, len, wid, { shape = SHAPE.diamond, role = 0, vary = 0, edges = 'all', midrib = false, weight = 1, curl = 0 } = {}) {
    const d = V.norm(dir), side = V.norm(V.cross(d, nu)), nn = V.norm(V.cross(side, d)), ring = [], hw = wid / 2;
    const at = (u, v) => { const z = -curl * u * u * len; return [base[0] + d[0] * u * len + side[0] * v * hw + nn[0] * z, base[1] + d[1] * u * len + side[1] * v * hw + nn[1] * z, base[2] + d[2] * u * len + side[2] * v * hw + nn[2] * z]; };
    ring.push(at(0, 0)); for (const [u, v] of shape) ring.push(at(u, v)); ring.push(at(1, 0)); for (let k = shape.length - 1; k >= 0; k--) ring.push(at(shape[k][0], -shape[k][1]));
    const b = this.fp.length / 3; for (const q of ring) { this.fp.push(q[0], q[1], q[2]); this.fn.push(nn[0], nn[1], nn[2]); this.fa.push(role, 1, vary); }
    for (let k = 1; k < ring.length - 1; k++) this.fi.push(b, b + k, b + k + 1);
    if (edges === 'all') this.line(ring, { role, weight, vary, closed: true });
    else if (edges === 'half') this.line(ring.slice(0, shape.length + 2), { role, weight, vary });
    if (midrib) this.line([ring[0], ring[shape.length + 1]], { role, weight: weight * 0.5, vary });
  }
  // ---- a flat disc of n sides about a centre, facing nu (a floret plate, a spikelet)
  disc(c, nu, r, n, { role = 3, vary = 0, edges = 'all', weight = 1 } = {}) {
    const a = V.side(nu), bb = V.norm(V.cross(nu, a)), ring = [], b = this.fp.length / 3;
    this.fp.push(c[0], c[1], c[2]); this.fn.push(nu[0], nu[1], nu[2]); this.fa.push(role, 1, vary);
    for (let k = 0; k < n; k++) { const t = (k / n) * 6.2832, q = [c[0] + (a[0] * Math.cos(t) + bb[0] * Math.sin(t)) * r, c[1] + (a[1] * Math.cos(t) + bb[1] * Math.sin(t)) * r, c[2] + (a[2] * Math.cos(t) + bb[2] * Math.sin(t)) * r]; ring.push(q); this.fp.push(q[0], q[1], q[2]); this.fn.push(nu[0], nu[1], nu[2]); this.fa.push(role, 1, vary); }
    for (let k = 0; k < n; k++) this.fi.push(b, b + 1 + k, b + 1 + ((k + 1) % n));
    if (edges === 'all') this.line(ring, { role, weight, vary, closed: true });
  }
  // ---- a small dome on an axis (the cone of a coneflower, a seed head): rings of n sides
  dome(c, axis, r, h, n, { role = 4, vary = 0, weight = 1, rings = 2 } = {}) {
    const ax = V.norm(axis), a = V.side(ax), bb = V.norm(V.cross(ax, a)), b = this.fp.length / 3, base = [];
    for (let j = 0; j < rings; j++) { const f = j / rings, rr = r * Math.cos(f * 1.35), hh = h * Math.sin(f * 1.5708);
      for (let k = 0; k < n; k++) { const t = (k / n) * 6.2832 + j * 0.4, o = [(a[0] * Math.cos(t) + bb[0] * Math.sin(t)), (a[1] * Math.cos(t) + bb[1] * Math.sin(t)), (a[2] * Math.cos(t) + bb[2] * Math.sin(t))], q = [c[0] + o[0] * rr + ax[0] * hh, c[1] + o[1] * rr + ax[1] * hh, c[2] + o[2] * rr + ax[2] * hh], nn = V.norm([o[0] + ax[0] * (0.3 + f), o[1] + ax[1] * (0.3 + f), o[2] + ax[2] * (0.3 + f)]);
        this.fp.push(q[0], q[1], q[2]); this.fn.push(nn[0], nn[1], nn[2]); this.fa.push(role, 1, vary); if (j === 0) base.push(q); } }
    const top = V.mad(c, ax, h); this.fp.push(top[0], top[1], top[2]); this.fn.push(ax[0], ax[1], ax[2]); this.fa.push(role, 1, vary); const ti = b + rings * n;
    for (let j = 0; j < rings - 1; j++) for (let k = 0; k < n; k++) { const i0 = b + j * n + k, i1 = b + j * n + ((k + 1) % n), j0 = i0 + n, j1 = i1 + n; this.fi.push(i0, i1, j0, i1, j1, j0); }
    for (let k = 0; k < n; k++) this.fi.push(b + (rings - 1) * n + k, b + (rings - 1) * n + ((k + 1) % n), ti);
    this.line(base, { role, weight, vary, closed: true });
  }

  // ---- a BODY of foliage (role 6): a closed, lumpy, faceted hull about a vertical axis from c. prof(v) is its radius, as a
  // share of r, at the share v of its height h. It is what gives a plant volume in the toned drawing: the leaves, stems and
  // flowers are drawn on and through it. The fine-line drawing does not draw it at all (renderer.js · uMass).
  mass(c, r, h, n, rings, rnd, { prof = (v) => Math.sin(Math.PI * (0.1 + 0.82 * v)), lump = 0.16, vary = 0, role = 6, lean = null, flecks = 0, fleckRole = 3, smooth = false, tone = 1, cell = 0.03, leaves = null } = {}) {
    const P = [];
    for (let j = 0; j <= rings; j++) { const v = j / rings, rr = r * Math.max(0.02, prof(v)), y = h * v, row = [], ox = lean ? lean[0] * v : 0, oz = lean ? lean[1] * v : 0;
      for (let k = 0; k < n; k++) { const t = ((k + (j % 2) * 0.5) / n) * 6.2832, jr = 1 + lump * rnd.s(); row.push([c[0] + ox + Math.cos(t) * rr * jr, c[1] + y + (j > 0 && j < rings ? lump * h * 0.14 * rnd.s() : 0), c[2] + oz + Math.sin(t) * rr * jr]); }
      P.push(row); }
    const mid = [c[0] + (lean ? lean[0] * 0.5 : 0), c[1] + h * 0.45, c[2] + (lean ? lean[1] * 0.5 : 0)];
    const tri = (A, B, C, rl) => { let nn = V.norm(V.cross(V.sub(B, A), V.sub(C, A))); const g = [(A[0] + B[0] + C[0]) / 3 - mid[0], (A[1] + B[1] + C[1]) / 3 - mid[1], (A[2] + B[2] + C[2]) / 3 - mid[2]]; let a = A, b = B, cc = C; if (V.dot(nn, g) < 0) { nn = V.mul(nn, -1); b = C; cc = B; }
      const i = this.fp.length / 3; rnd(); /* the body is shaded as one rounded volume (its normals are those of the form, not of its facets); what breaks it up is the leaf texture of the renderer, at the clump size `cell` (third value of a) */ void tone; void smooth; void vary; for (const q of [a, b, cc]) { const sn = V.norm([(q[0] - mid[0]) / r, ((q[1] - mid[1]) / h) * 0.9 + 0.25, (q[2] - mid[2]) / r]), k = 0.9; this.fp.push(q[0], q[1], q[2]); this.fn.push(sn[0] * k + nn[0] * (1 - k), sn[1] * k + nn[1] * (1 - k), sn[2] * k + nn[2] * (1 - k)); this.fa.push(rl, 1, rl === role ? cell : 0); } this.fi.push(i, i + 1, i + 2); };
    for (let j = 0; j < rings; j++) for (let k = 0; k < n; k++) { const a = P[j][k], b = P[j][(k + 1) % n], d = P[j + 1][k], e = P[j + 1][(k + 1) % n], up = (j + 0.5) / rings, fl = flecks > 0 && up > 0.35 && rnd() < flecks ? fleckRole : role;
      if (j % 2) { tri(a, b, d, fl); tri(b, e, d, role); } else { tri(a, b, e, role); tri(a, e, d, fl); } }
    const top = [c[0] + (lean ? lean[0] : 0), c[1] + h * (1 + 0.02), c[2] + (lean ? lean[1] : 0)], R = P[rings]; for (let k = 0; k < n; k++) tri(R[k], R[(k + 1) % n], top, role);
    // LEAVES OVER THE BODY (role 7): single leaves standing out of its surface, more of them toward the top and the light,
    // each with its own direction. They are what the outline of the plant is made of; the body is the depth behind them.
    if (leaves && leaves.n > 0) { const lr = rng(Math.floor(Math.abs(c[0] * 3170 + c[2] * 1730 + r * 9100 + h * 7770) + n * 13 + leaves.n) + 5), dr = leaves.droop || 0, up0 = leaves.up ?? 0.3;
      for (let i = 0; i < leaves.n; i++) { const v = 0.04 + 0.94 * Math.pow(lr(), 0.8), t = lr() * 6.2832, rr = r * Math.max(0.02, prof(v)) * (0.86 + 0.16 * lr()), o = [c[0] + (lean ? lean[0] * v : 0) + Math.cos(t) * rr, c[1] + h * v, c[2] + (lean ? lean[1] * v : 0) + Math.sin(t) * rr];
        const out = V.norm([Math.cos(t), up0 + 1.1 * (v - 0.35), Math.sin(t)]), d = V.norm([out[0] + lr.s() * 0.55, out[1] + lr.s() * 0.45 - dr, out[2] + lr.s() * 0.55]), nu = V.norm([out[0] * 0.5 + lr.s() * 0.35, 0.85, out[2] * 0.5 + lr.s() * 0.35]);
        this.poly(o, d, nu, leaves.len * (0.7 + 0.6 * lr()), leaves.len * leaves.wid, { shape: leaves.shape || SHAPE.diamond, role: 7, vary: lr.s(), edges: 'none', curl: leaves.curl ?? 0.18 }); } }
  }

  // ---- the plant as measured: its top is set to `top` metres and its greatest reach to `reach` metres, exactly; then
  // every vertex learns how far inside the plant it sits (shade), about the centre (0, y0 .. top)
  finish(top, reach, { y0 = 0 } = {}) {
    // the foliage that fills the plant out in the toned drawing (role 7) does not measure it: the plant is set to its height
    // and reach by what it is made of, as before, and that foliage is then kept inside them
    let my = 1e-6, mr = 1e-6; const scan = (p, a) => { for (let i = 0; i < p.length; i += 3) { if (a[i] > 6.5) continue; if (p[i + 1] > my) my = p[i + 1]; const r = Math.hypot(p[i], p[i + 2]); if (r > mr) mr = r; } }; scan(this.fp, this.fa); scan(this.sp, this.sa);
    const ky = top / my, kr = reach / mr, yc = y0 + (top - y0) * 0.38, hc = Math.max(top - yc, 1e-3);
    const fit = (p, a, t) => { for (let i = 0; i < p.length; i += 3) { p[i] *= kr; p[i + 1] *= ky; p[i + 2] *= kr; if (a[i] > 6.5) { const rr = Math.hypot(p[i], p[i + 2]); if (rr > reach) { p[i] *= reach / rr; p[i + 2] *= reach / rr; } if (p[i + 1] > top) p[i + 1] = top; } if (t) { t[i] *= kr; t[i + 1] *= ky; t[i + 2] *= kr; const l = Math.hypot(t[i], t[i + 1], t[i + 2]) || 1; t[i] /= l; t[i + 1] /= l; t[i + 2] /= l; }
      const e = Math.hypot(p[i] / reach, p[i + 2] / reach, (p[i + 1] - yc) / hc), up = (p[i + 1] - y0) / Math.max(top - y0, 1e-3); a[i + 1] = Math.max(0, Math.min(1, 0.62 * Math.min(1, e) + 0.38 * Math.max(0, up))); } };
    fit(this.fp, this.fa, null); fit(this.sp, this.sa, this.st); for (let i = 0; i < this.ss.length; i += 4) this.ss[i] *= kr;
    this.top = top; this.reach = reach; this.scale = { ky, kr };
    return this;
  }
  arrays() { return { fill: { position: new Float32Array(this.fp), normal: new Float32Array(this.fn), a: new Float32Array(this.fa), index: new Uint32Array(this.fi) }, stroke: { position: new Float32Array(this.sp), tangent: new Float32Array(this.st), s: new Float32Array(this.ss), a: new Float32Array(this.sa), index: new Uint32Array(this.si) }, top: this.top, reach: this.reach }; }
}
