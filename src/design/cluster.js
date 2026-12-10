// Phase 02.1 · classification study: a small deterministic k-means, used to compare data-driven groups of cells
// with the rule-based classes. It is a study instrument, not the classification the workspace uses: clusters have
// no stated limits, so a cell's group can change when any other cell changes. No DOM, no rendering.
//
// Method: features are z-scored over the cells that have all of them (mean 0, standard deviation 1, then times
// an optional weight); cells with a missing feature are left out and reported, never imputed. Initial centres by
// k-means++ from a seeded generator (mulberry32), Lloyd iterations until no cell moves, best of `restarts` by inertia.
export function mulberry32(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function standardize(rows, weights) {
  const d = rows[0].length, mean = new Array(d).fill(0), sd = new Array(d).fill(0), n = rows.length;
  for (const r of rows) for (let j = 0; j < d; j++) mean[j] += r[j] / n;
  for (const r of rows) for (let j = 0; j < d; j++) sd[j] += (r[j] - mean[j]) ** 2 / n;
  for (let j = 0; j < d; j++) sd[j] = Math.sqrt(sd[j]) || 1;
  return { mean, sd, z: rows.map((r) => r.map((v, j) => ((v - mean[j]) / sd[j]) * (weights ? weights[j] : 1))) };
}

function once(z, k, rnd, maxIter) {
  const n = z.length, d = z[0].length, C = [z[Math.floor(rnd() * n)].slice()], dist = new Float64Array(n).fill(Infinity), d2 = (a, b) => { let s = 0; for (let j = 0; j < d; j++) s += (a[j] - b[j]) ** 2; return s; };
  while (C.length < k) { let sum = 0; for (let i = 0; i < n; i++) { const v = d2(z[i], C[C.length - 1]); if (v < dist[i]) dist[i] = v; sum += dist[i]; } let t = rnd() * sum, pick = n - 1; for (let i = 0; i < n; i++) { t -= dist[i]; if (t <= 0) { pick = i; break; } } C.push(z[pick].slice()); }
  const lab = new Int32Array(n).fill(-1); let iter = 0, moved = 1;
  while (moved && iter < maxIter) {
    moved = 0; iter++;
    for (let i = 0; i < n; i++) { let b = 0, bd = Infinity; for (let c = 0; c < k; c++) { const v = d2(z[i], C[c]); if (v < bd) { bd = v; b = c; } } if (lab[i] !== b) { lab[i] = b; moved++; } }
    const sum = C.map(() => new Array(d).fill(0)), cnt = new Array(k).fill(0);
    for (let i = 0; i < n; i++) { cnt[lab[i]]++; for (let j = 0; j < d; j++) sum[lab[i]][j] += z[i][j]; }
    for (let c = 0; c < k; c++) if (cnt[c]) C[c] = sum[c].map((v) => v / cnt[c]);
  }
  let inertia = 0; for (let i = 0; i < n; i++) inertia += d2(z[i], C[lab[i]]);
  return { labels: lab, centres: C, inertia, iterations: iter };
}

// rows: [[feature values]], one row per cell, no missing values. -> { labels (0 … k−1, ordered by the first feature of their centre), centres (in input units), inertia, sizes }
export function kmeans(rows, k, { seed = 20261129, restarts = 8, maxIter = 200, weights = null } = {}) {
  if (!rows.length || k < 1 || k > rows.length) throw new Error('k-means needs 1 ≤ k ≤ number of rows');
  const S = standardize(rows, weights), rnd = mulberry32(seed); let best = null;
  for (let r = 0; r < restarts; r++) { const o = once(S.z, k, rnd, maxIter); if (!best || o.inertia < best.inertia - 1e-12) best = o; }
  const d = rows[0].length, back = (c) => c.map((v, j) => (v / (weights ? weights[j] : 1)) * S.sd[j] + S.mean[j]), order = best.centres.map((c, i) => [back(c), i]).sort((a, b) => a[0][0] - b[0][0]), map = new Map(order.map(([, i], n) => [i, n]));
  const labels = Array.from(best.labels, (l) => map.get(l)), sizes = new Array(k).fill(0); for (const l of labels) sizes[l]++;
  return { k, seed, restarts, labels, centres: order.map(([c]) => c.map((v) => Math.round(v * 1000) / 1000)), inertia: best.inertia, inertiaPerCell: best.inertia / rows.length / d, iterations: best.iterations, sizes, mean: S.mean, sd: S.sd };
}

// share of two labelings that agree after the best one-to-one matching of their groups is not needed here; the study uses the
// adjusted Rand index, which compares groupings without matching names. 1 = identical, about 0 = no better than chance.
export function adjustedRand(a, b) {
  const n = a.length, ct = new Map(), ra = new Map(), rb = new Map(), c2 = (x) => (x * (x - 1)) / 2;
  for (let i = 0; i < n; i++) { const k = a[i] + '|' + b[i]; ct.set(k, (ct.get(k) || 0) + 1); ra.set(a[i], (ra.get(a[i]) || 0) + 1); rb.set(b[i], (rb.get(b[i]) || 0) + 1); }
  let sij = 0, sa = 0, sb = 0; for (const v of ct.values()) sij += c2(v); for (const v of ra.values()) sa += c2(v); for (const v of rb.values()) sb += c2(v);
  const exp = (sa * sb) / c2(n), max = (sa + sb) / 2; return max === exp ? 1 : (sij - exp) / (max - exp);
}

// Connected patches of equal label on the cell lattice (4-neighbours). cells: [{ col, row, areaM2 }], labels: same order.
// -> { patches: [{ label, cells, areaM2 }], smallShare: share of the total area lying in patches smaller than smallM2 }
export function patches(cells, labels, smallM2 = 4) {
  const at = new Map(cells.map((c, i) => [c.col + ',' + c.row, i])), seen = new Uint8Array(cells.length), out = []; let total = 0, small = 0;
  for (let i = 0; i < cells.length; i++) {
    total += cells[i].areaM2; if (seen[i]) continue; const stack = [i], p = { label: labels[i], cells: 0, areaM2: 0 }; seen[i] = 1;
    while (stack.length) { const j = stack.pop(), c = cells[j]; p.cells++; p.areaM2 += c.areaM2; for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = at.get((c.col + dc) + ',' + (c.row + dr)); if (k !== undefined && !seen[k] && labels[k] === labels[i]) { seen[k] = 1; stack.push(k); } } }
    out.push(p);
  }
  for (const p of out) if (p.areaM2 < smallM2) small += p.areaM2;
  return { patches: out, count: out.length, smallCount: out.filter((p) => p.areaM2 < smallM2).length, smallShare: total ? small / total : 0, smallM2 };
}
