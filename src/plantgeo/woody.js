// Plant Geometry Renderer · the woody skeleton of a tree or a shrub.
//
// The growth of the skeleton is adapted from EZ-Tree by Daniel Greenheck (https://github.com/dgreenheck/ez-tree,
// src/lib/tree.js: #growBranch, generateChildBranches, generateLeaves), MIT License, Copyright (c) 2024 Daniel Greenheck.
// What is kept: a branch is a chain of sections, each turned a little at random (gnarliness, stronger where the wood is
// thin), twisted, and pulled toward or away from a growth direction by a force that thin wood follows more than thick
// wood; children are spread along the parent and around it in shuffled slots; a deciduous branch ends in a terminal
// branch of the next level. What is not used: its tube meshing, its leaf quads, textures, materials, wind and LOD:
// here the skeleton is all that is taken, and the drawing of wood and leaves is this project's own. See THIRD_PARTY.md.
import { Vector3, Quaternion, Euler } from 'three';

const UP = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0);

// o: { levels, terminal, angle[], children[], gnarliness[], length[], radius[], sections[], start[], taper[], twist[],
//      force: { dir: [x,y,z], strength }, twigs: { count, start, angle } }      arrays are indexed by branch level
// rnd: () => 0..1. Lengths and radii are in the units of the options; the caller scales the result to metres.
// -> { branches: [{ level, pts: [[x,y,z]], radii: [], quats: [Quaternion] }], tips: [{ o: [x,y,z], q: Quaternion, level }] }
export function growSkeleton(o, rnd) {
  const R = (max = 1, min = 0) => (max - min) * rnd() + min, out = { branches: [], tips: [] }, queue = [], L = o.levels;
  const fdir = new Vector3(...(o.force?.dir || [0, 1, 0])).normalize(), fs = o.force?.strength || 0;
  const shuffled = (n) => { const a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  queue.push({ origin: new Vector3(), e: new Euler(), length: o.length[0], radius: o.radius[0], level: 0, n: o.sections[0] });
  // where along a parent (0..1) a child or a leaf spray sits: the point, the frame and the radius there
  const along = (sections, f) => { const m = sections.length - 1, i = Math.min(m, Math.floor(f * m)), A = sections[i], B = sections[Math.min(m, i + 1)], al = f * m - i;
    return { origin: new Vector3().lerpVectors(A.origin, B.origin, al), q: new Quaternion().setFromEuler(A.e).slerp(new Quaternion().setFromEuler(B.e), al), radius: (1 - al) * A.radius + al * B.radius }; };
  while (queue.length) {
    const br = queue.shift(), sections = []; let e = br.e.clone(), origin = br.origin.clone();
    const secLen = br.length / br.n / (o.terminal ? Math.max(1, L - 1) : 1);
    for (let i = 0; i <= br.n; i++) {
      let r = br.radius;
      if (i === br.n && br.level === L) r = br.radius * 0.12; else r *= 1 - (o.taper[br.level] ?? 0.7) * (i / br.n);
      sections.push({ origin: origin.clone(), e: e.clone(), radius: r });
      origin.add(new Vector3(0, secLen, 0).applyEuler(e));
      const g = Math.max(1, 1 / Math.sqrt(Math.max(r, 1e-3))) * (o.gnarliness[br.level] || 0);
      e.x += R(g, -g); e.z += R(g, -g);
      const q = new Quaternion().setFromEuler(e); q.multiply(new Quaternion().setFromAxisAngle(UP, o.twist?.[br.level] || 0));
      const up = new Vector3(0, 1, 0).applyQuaternion(q), axis = new Vector3().crossVectors(up, fdir), sin = axis.length();
      if (sin > 1e-6 && fs) { axis.divideScalar(sin); const full = Math.atan2(sin, up.dot(fdir)), step = fs / Math.max(r, 1e-3); q.premultiply(new Quaternion().setFromAxisAngle(axis, Math.max(-full, Math.min(full, step)))); }
      e.setFromQuaternion(q);
    }
    out.branches.push({ level: br.level, pts: sections.map((s) => [s.origin.x, s.origin.y, s.origin.z]), radii: sections.map((s) => s.radius), quats: sections.map((s) => new Quaternion().setFromEuler(s.e)) });
    const last = sections[sections.length - 1];
    if (o.terminal) { if (br.level < L) queue.push({ origin: last.origin, e: last.e, length: o.length[br.level + 1], radius: last.radius, level: br.level + 1, n: br.n }); else out.tips.push({ o: [last.origin.x, last.origin.y, last.origin.z], q: new Quaternion().setFromEuler(last.e), level: br.level }); }
    const place = (count, startMin, angleDeg, fn) => { const off = rnd(), step = (1 - startMin) / count, slots = shuffled(count);
      for (let i = 0; i < count; i++) { const f = Math.min(0.999, startMin + (i + rnd()) * step), P = along(sections, f), ra = 2 * Math.PI * (off + (slots[i] + R(0.5, -0.5)) / count);
        const q = P.q.clone().multiply(new Quaternion().setFromAxisAngle(UP, ra).multiply(new Quaternion().setFromAxisAngle(X, (angleDeg * Math.PI) / 180))); fn(P, q, f); } };
    if (br.level === L) { const t = o.twigs || { count: 0 }; if (t.count) place(t.count, t.start ?? 0.2, t.angle ?? 50, (P, q) => out.tips.push({ o: [P.origin.x, P.origin.y, P.origin.z], q, level: br.level })); }
    else { const lv = br.level + 1; place(o.children[br.level], o.start[lv] ?? 0.3, o.angle[lv] ?? 45, (P, q) => queue.push({ origin: P.origin, e: new Euler().setFromQuaternion(q), length: o.length[lv], radius: (o.radius[lv] ?? 0.6) * P.radius, level: lv, n: o.sections[lv] })); }
  }
  return out;
}
// the direction a frame grows in, and a direction across it
export const frameUp = (q) => { const v = new Vector3(0, 1, 0).applyQuaternion(q); return [v.x, v.y, v.z]; };
export const frameSide = (q) => { const v = new Vector3(1, 0, 0).applyQuaternion(q); return [v.x, v.y, v.z]; };
