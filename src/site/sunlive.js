// SUN EXPOSURE FOR THE TREES THAT STAND · the part of the sun analysis the page can run itself.
//
// The published analysis (sun.bin, tools/main_mall/sun.py) marches every cell of the 1 m lattice towards the sun over a
// 900 m square of roof zones and several thousand crowns. The page holds neither. But the only obstacles a designer can
// change are the existing trees of the site model, so the site pipeline also writes a SHADE BASE for a site
// (tools/site/build_sun_base.py): for every cell and sun sample, whether a building or a crown outside the site model
// blocks the ray. Here the same march, on the same grid, with the same step and the same arithmetic, is run against the
// crowns of the site's own trees that are still standing. A sample is sun when neither part blocks it.
//
// With every tree standing this gives the published planes again (checked when the base is built, and by
// tests/sunlive-tests.html). The buildings-only variant never depends on a tree and is never recomputed.
// No DOM. Nothing here knows which site it is: a site that has no base is not recomputed, and says so where it is read.

const LOW = -1.0e4;
// round half to even, as numpy does. hours * 10 are never exactly on a half here, but the rule is kept the same anyway.
const rint = (v) => { const f = Math.floor(v), d = v - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : f % 2 === 0 ? f : f + 1; };

export class SunLive {
  constructor(meta, buf) {
    if (!meta || meta.schema !== 'pi.sun-base/1') throw new Error('not a shade base this build reads');
    this.meta = meta; const N = meta.lattice.nu * meta.lattice.nv, PB = meta.layout.planes.bytesPerPlane, nS = meta.days.reduce((a, d) => a + d.samples.length, 0);
    if (buf.byteLength !== N * 8 + nS * 2 * PB) throw new Error('shade base size does not match its description');
    this.N = N; this.PB = PB; this.pz = new Float64Array(buf.slice(0, N * 8)); this.bits = new Uint8Array(buf, N * 8);
  }
  static async load(url) {
    const meta = await (await fetch(url)).json(), buf = await (await fetch(new URL(meta.file, new URL(url, document.baseURI)))).arrayBuffer();
    return new SunLive(meta, buf);
  }
  // the trees of the site model that take part in the analysis (a tree without height, crown base or crown radius casts no shade)
  has(id) { return Object.prototype.hasOwnProperty.call(this.meta.trees, id); }

  // crown surfaces of the standing trees of one leaf habit, on the analysis grid, kept only for the window that holds them
  _crowns(habit, removed) {
    const G = this.meta.grid, cell = G.cellM, T = Object.entries(this.meta.trees).filter(([id, t]) => t[6] === habit && !removed.has(id)).map(([, t]) => {
      const [x, y, gz, h, cb, a] = t, ci = (x - G.x0) / cell, ri = (G.y1 - y) / cell, r = Math.ceil(a / cell) + 1;
      return { a, zc: gz + (h + cb) / 2, c: (h - cb) / 2, ci, ri, i0: Math.max(0, Math.trunc(ci) - r), i1: Math.min(G.nx, Math.trunc(ci) + r + 1), j0: Math.max(0, Math.trunc(ri) - r), j1: Math.min(G.ny, Math.trunc(ri) + r + 1) };
    }).filter((t) => t.i0 < t.i1 && t.j0 < t.j1);
    if (!T.length) return null;
    const i0 = Math.min(...T.map((t) => t.i0)), i1 = Math.max(...T.map((t) => t.i1)), j0 = Math.min(...T.map((t) => t.j0)), j1 = Math.max(...T.map((t) => t.j1)), W = i1 - i0, H = j1 - j0;
    const top = new Float32Array(W * H).fill(LOW), bot = new Float32Array(W * H).fill(-LOW); let zmax = LOW;
    for (const t of T) for (let j = t.j0; j < t.j1; j++) { const ys = (j + 0.5 - t.ri) * cell;
      for (let i = t.i0; i < t.i1; i++) { const xs = (i + 0.5 - t.ci) * cell, rr = (xs * xs + ys * ys) / (t.a * t.a); if (!(rr < 1)) continue;
        const dz = t.c * Math.sqrt(Math.min(1, Math.max(0, 1 - rr))), k = (j - j0) * W + (i - i0);
        top[k] = Math.max(top[k], t.zc + dz); bot[k] = Math.min(bot[k], t.zc - dz); if (top[k] > zmax) zmax = top[k]; } }
    return { i0, i1, j0, j1, W, top, bot, zmax };
  }

  // The planes of the published buffer with the seasonal and all-crowns variants recomputed for the trees that stand.
  //   published   Uint8Array of sun.bin (every plane, lattice order)      S   environment.sunExposure of the site model
  //   removed     Set of tree ids the designer states as removed
  // -> { buf: Uint8Array (a copy; the published buffer is not written), removed: [ids that were in the analysis], ms }
  compute(published, S, removed) {
    const t0 = performance.now(), M = this.meta, G = M.grid, cell = G.cellM, L = M.lattice, N = this.N, PB = this.PB, nodata = S.storage.nodata, h = M.stepMin / 60;
    const out = new Uint8Array(published), E = this._crowns('evergreen', removed), D = this._crowns('deciduous', removed), ax = M.axis;
    // cell centres on the analysis grid, in the build's own order of operations
    const fx = new Float64Array(N), fy = new Float64Array(N);
    for (let iv = 0, n = 0; iv < L.nv; iv++) { const v = L.v0 + (iv + 0.5) * L.cellM; for (let iu = 0; iu < L.nu; iu++, n++) { const u = L.u0 + (iu + 0.5) * L.cellM; fx[n] = (ax[0] + u * ax[2] - v * ax[3] - G.x0) / cell; fy[n] = (G.y1 - (ax[1] + u * ax[3] + v * ax[2])) / cell; } }
    const skip = published.subarray(S.days[0].planes.buildingsOnly * N, S.days[0].planes.buildingsOnly * N + N), pz = this.pz;
    // is the ray of cell n blocked by a crown surface? k runs along the ray one grid cell at a time, as in the build
    const hit = (C, n, dx, dy, dz, steps) => {
      if (!C) return false; const x = fx[n], y = fy[n], z0 = pz[n];
      for (let k = 1; k <= steps; k++) { const z = z0 + k * dz; if (z > C.zmax) return false;
        const ix = Math.floor(x + (k * dx) / cell), iy = Math.floor(y - (k * dy) / cell); if (ix < C.i0 || ix >= C.i1 || iy < C.j0 || iy >= C.j1) continue;
        const q = (iy - C.j0) * C.W + (ix - C.i0); if (C.top[q] > z && C.bot[q] < z) return true; }
      return false;
    };
    let plane = 0;
    for (const [di, d] of M.days.entries()) {
      const accS = new Float32Array(N), accA = new Float32Array(N), leaf = d.deciduousInLeaf;
      for (const [dx, dy, dz, steps] of d.samples) {
        const bS = this.bits.subarray(plane * PB, plane * PB + PB), bA = this.bits.subarray((plane + 1) * PB, (plane + 2) * PB); plane += 2;
        for (let n = 0; n < N; n++) {
          if (skip[n] === nodata) continue; const m = 1 << (n & 7);
          if (bS[n >> 3] & m) continue;                                  // blocked in both variants by what cannot be removed
          const e = hit(E, n, dx, dy, dz, steps); if (e) continue;        // an evergreen crown blocks both variants
          const a = !!(bA[n >> 3] & m), needD = leaf || !a, dd = needD ? hit(D, n, dx, dy, dz, steps) : false;
          if (!(leaf && dd)) accS[n] += h;
          if (!a && !dd) accA[n] += h;
        }
      }
      const pd = S.days[di]; if (pd.id !== d.id) throw new Error('the shade base and the site model list different days');
      for (const [acc, v] of [[accS, 'seasonal'], [accA, 'allCanopy']]) { const o = pd.planes[v] * N; for (let n = 0; n < N; n++) if (skip[n] !== nodata) out[o + n] = rint(Math.fround(acc[n] * 10)); }
    }
    return { buf: out, removed: [...removed].filter((id) => this.has(id)).sort(), ms: Math.round(performance.now() - t0) };
  }
}
