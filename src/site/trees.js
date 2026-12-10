// Crown volumes of an existing tree, shared by the 3D scene and the section drawing.
// Inputs are the recorded height, crown base and crown radius; the lobes only break the outline so that
// trees do not read as identical balls. The position and the envelope (radius, base, top) are the data.
export function rng(seed) { let a = 0; for (let i = 0; i < seed.length; i++) a = (Math.imul(a, 31) + seed.charCodeAt(i)) | 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function treeLobes(t) {
  const h = t.heightM.value, cr = t.crownRadiusM.value; if (h == null || cr == null) return null;
  const cb = Math.max(0, Math.min(t.crownBaseM.value ?? 0.35 * h, h - 0.6)), ch = h - cb, R = rng(t.id), c = t.geometry.coordinates, g = t.groundZ, lobes = [];
  if (t.form === 'conifer') {
    const tiers = ch > 6 ? 3 : 2;
    for (let i = 0; i < tiers; i++) { const f0 = (i / tiers) * 0.78, r = cr * (1 - 0.74 * f0) * (0.94 + 0.12 * R()); lobes.push({ cone: true, x: c[0], y: c[1], z0: g + cb + ch * f0, hgt: ch * (1 - f0), r }); }
  } else {
    const n = cr < 2.2 ? 3 : cr < 5 ? 5 : 7, vy = Math.max(0.45, Math.min(1.25, ch / 2 / cr));
    lobes.push({ x: c[0], y: c[1], z: g + cb + ch * 0.52, r: cr * 0.74, ry: Math.min(ch * 0.5, cr * 0.74 * vy * 1.25) });
    const a0 = R() * 6.283;
    for (let i = 0; i < n - 1; i++) {
      const a = a0 + (i / (n - 1)) * 6.283 + (R() - 0.5) * 0.5, d = cr * (0.46 + 0.1 * R()), r = cr * (0.44 + 0.12 * R());
      const zc = g + cb + ch * (0.3 + 0.36 * R()), ry = Math.min(r * vy * (0.9 + 0.3 * R()), ch * 0.42);
      lobes.push({ x: c[0] + Math.cos(a) * d, y: c[1] + Math.sin(a) * d, z: Math.max(g + cb + ry * 0.85, Math.min(g + h - ry, zc)), r, ry });
    }
  }
  return { cb, ch, lobes };
}
