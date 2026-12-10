// Plant Community · the study layout of the lab.
//
// A small bed drawn for looking at representation: a low maple with salal and sword fern under and behind it, a meadow of
// prairie dropseed with drifts of coneflower and yarrow in front of it, kinnikinnick along the sunny edge. The layout is
// built once from a fixed seed, so it is the same list of plants, at the same places and sizes, every time and in both
// visual styles. It is a study for the drawing, not a planting recommendation, and no engine of the product made it.
// x to the right, z toward the viewer (metres); the default view looks from the front right.
import { rng } from '../../src/plantgeo/build.js';

const KIND = {
  maple: { plantId: 'acer-palmatum', form: 'Tree', color: '#9cb680', h: [4.2, 4.2], s: [4.3, 4.3] },
  salal: { plantId: 'gaultheria-shallon', form: 'Shrub', color: '#6f8f69', h: [0.85, 1.3], s: [1.0, 1.4] },
  fern: { plantId: 'polystichum-munitum', form: 'Fern', color: '#74946c', h: [0.6, 0.95], s: [0.95, 1.3] },
  kinn: { plantId: 'arctostaphylos-uva-ursi', form: 'Groundcover', color: '#7f9b73', h: [0.1, 0.16], s: [0.8, 1.1] },
  drop: { plantId: 'taxon:sporobolus-heterolepis', form: 'Grass', color: '#a9b78d', h: [0.72, 0.92], s: [0.6, 0.78] },
  cone: { plantId: 'taxon:echinacea-purpurea', form: 'Perennial', color: '#8fa97f', h: [0.8, 1.02], s: [0.4, 0.52] },
  yarrow: { plantId: 'achillea-millefolium', form: 'Perennial', color: '#a2b29d', h: [0.55, 0.78], s: [0.4, 0.52] },
};
let cache = null;
export function communityLayout() {
  if (cache) return cache; const r = rng(540), ring = [], plants = [], TREE = [-2.7, -1.3];
  const edge = (a) => { const c = Math.cos(a), s = Math.sin(a); return (1 / Math.hypot(c / 6.3, s / 4.3)) * (1 + 0.07 * Math.sin(3 * a + 1) + 0.05 * Math.sin(5 * a + 0.4)); };
  for (let i = 0; i < 96; i++) { const a = (i / 96) * 6.2832, d = edge(a); ring.push([Math.cos(a) * d, Math.sin(a) * d]); }
  const inset = (x, z) => edge(Math.atan2(z, x)) - Math.hypot(x, z);      // how far inside the edge of the bed (m)
  const add = (kind, x, z) => { const K = KIND[kind]; plants.push({ id: `${kind}-${plants.length}`, kind, plantId: K.plantId, form: K.form, color: K.color, x, y: 0, z, height: +r.r(K.h[0], K.h[1]).toFixed(2), spread: +r.r(K.s[0], K.s[1]).toFixed(2) }); return plants[plants.length - 1]; };
  // a place is free when the plants that share its layer keep their distance (a share of their spreads)
  const LAYER = { maple: 3, salal: 1, fern: 1, kinn: 1, drop: 1, cone: 1, yarrow: 1 };
  const free = (kind, x, z, s, k) => plants.every((q) => LAYER[q.kind] !== LAYER[kind] && !(q.kind === 'maple') ? true : q.kind === 'maple' ? Math.hypot(q.x - x, q.z - z) > 0.45 + s * 0.3 : Math.hypot(q.x - x, q.z - z) > (q.spread + s) * 0.5 * k);
  const scatter = (kind, n, where, k = 0.8, tries = 4000) => { const K = KIND[kind]; let made = 0; for (let t = 0; t < tries && made < n; t++) { const x = r.r(-6.8, 6.8), z = r.r(-4.8, 4.8), s = (K.s[0] + K.s[1]) / 2; if (inset(x, z) < s * 0.36 || !where(x, z) || !free(kind, x, z, s, k)) continue; add(kind, x, z); made++; } };
  const drift = (kind, cx, cz, n, rad, k = 0.74) => scatter(kind, n, (x, z) => Math.hypot(x - cx, (z - cz) * 1.25) < rad, k);
  const dT = (x, z) => Math.hypot(x - TREE[0], z - TREE[1]);

  add('maple', TREE[0], TREE[1]);
  scatter('salal', 9, (x, z) => dT(x, z) > 1.0 && dT(x, z) < 3.2 && (x - TREE[0]) + (z - TREE[1]) < 0.4, 0.7);
  scatter('fern', 15, (x, z) => dT(x, z) > 0.8 && dT(x, z) < 3.0 && (x - TREE[0]) + (z - TREE[1]) > -0.6, 0.62);
  scatter('kinn', 30, (x, z) => inset(x, z) < 1.35 && x + z * 1.2 > 1.2, 0.5);
  drift('cone', 1.2, 0.6, 16, 1.3, 0.56); drift('cone', 3.7, -1.2, 13, 1.15, 0.56); drift('cone', -0.6, 2.3, 11, 1.05, 0.56);
  drift('yarrow', 2.9, 1.6, 14, 1.15, 0.56); drift('yarrow', 0.5, -1.7, 12, 1.05, 0.56);
  scatter('drop', 150, (x, z) => dT(x, z) > 2.4 && inset(x, z) > 0.7 && !(inset(x, z) < 1.25 && x + z * 1.2 > 1.2), 0.6, 20000);
  return (cache = { ring, plants });
}
