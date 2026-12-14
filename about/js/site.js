// Narrative · the site every drawing stands on, and the plan drawings made from it.
//
// Real: bed B06 Mid Wave North of the Main Mall design and its neighbours (data/mainmall.json): the bed outlines, the sun
// and tree-crown zones of B06, and the 667 plants of B06 where the design has them (state 3 below).
// Illustration: the history. States 0 to 2 are earlier attempts drawn back from the real design, to show how a concept is
// tested by planting it. The tree canopy is inferred from the recorded crown zones; the data holds no tree position.
//
// Everything is in the bed's own frame: metres, long axis along x. The data's axes are a local survey frame, so no
// drawing here claims north.
import { el, r1, hash, glyph, dPath } from './draw.js';

export const SP = { S: 'taxon:carex-sprengelii', O: 'carex-oshimensis', I: 'iris-tenax', Y: 'achillea-millefolium', P: 'taxon:persicaria-amplexicaulis-firetail' };
export const CODE = { [SP.S]: 'CS', [SP.O]: 'CO', [SP.I]: 'IT', [SP.Y]: 'AM', [SP.P]: 'PF' };
export const FORB = { [SP.I]: 0.46, [SP.Y]: 1.0, [SP.P]: 1.22 };
const SEDGE_INK = { [SP.S]: '#a3b182', [SP.O]: '#6f855a' };

// the Main Mall data is read once for every page that draws it
let siteJSON = null;
export const mainMall = () => (siteJSON ||= fetch('data/mainmall.json').then((r) => r.json()));
export async function loadSite() {
  const M = await mainMall(), F = M.focus, bed = M.beds.find((b) => b.id === F.bed);
  const ring = bed.ring, n = ring.length, mx = ring.reduce((a, p) => a + p[0], 0) / n, my = ring.reduce((a, p) => a + p[1], 0) / n;
  let sxx = 0, syy = 0, sxy = 0; for (const [x, y] of ring) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
  const ang = -0.5 * Math.atan2(2 * sxy, sxx - syy), ca = Math.cos(ang), sa = Math.sin(ang), rot = ([x, y]) => [(x - mx) * ca - (y - my) * sa, (x - mx) * sa + (y - my) * ca];
  const R0 = ring.map(rot), minx = Math.min(...R0.map((p) => p[0])), miny = Math.min(...R0.map((p) => p[1])), N = (p) => { const q = rot(p); return [q[0] - minx, q[1] - miny]; };
  const R = ring.map(N), len = Math.max(...R.map((p) => p[0])), wid = Math.max(...R.map((p) => p[1]));
  const byId = Object.fromEntries(F.species.map((s) => [s.id, s]));
  const plants = F.plants.map((p, i) => { const [x, y] = N(p); return { x, y, sp: F.species[p[2]], i }; });
  const zones = F.zones.map((z) => ({ shade: /< 3/.test(z.label), crown: /crown/i.test(z.label), rings: z.rings.map((q) => q.map(N)).filter((q) => q.length > 5) }));
  const beds = M.beds.map((b) => ({ id: b.id, name: b.name, focus: b.id === F.bed, R: b.ring.map(N) }));
  // the accent where the design has it, and where the illustration first tries it
  const grp = plants.filter((p) => p.sp.id === SP.P), gx = grp.reduce((a, p) => a + p.x, 0) / grp.length, gy = grp.reduce((a, p) => a + p.y, 0) / grp.length;
  const sdx = Math.sqrt(grp.reduce((a, p) => a + (p.x - gx) ** 2, 0) / grp.length), sdy = Math.sqrt(grp.reduce((a, p) => a + (p.y - gy) ** 2, 0) / grp.length);
  const accent = { cx: gx, cy: gy, rx: Math.min(7, sdx * 2.1), ry: Math.min(wid / 2 - .4, sdy * 2.1) }, first = { cx: len * .835, cy: wid * .4, rx: 4.1, ry: 1.7 };
  const inE = (p, c, k = 1) => ((p.x - c.cx) / (c.rx * k)) ** 2 + ((p.y - c.cy) / (c.ry * k)) ** 2 < 1;
  // which plant a position holds in each state: 0 a first try · 1 the accent moved · 2 a second sedge in drifts · 3 the design
  const spAt = (p, v) => { const id = p.sp.id; if (v >= 3) return p.sp;
    if (id === SP.I || id === SP.Y) return byId[SP.S]; if (id === SP.O) return v >= 2 ? p.sp : byId[SP.S];
    if (v === 0) return inE(p, first) && hash(p.i + 3) < 0.5 ? byId[SP.P] : byId[SP.S]; return p.sp; };
  // what each revision makes the designer do again: the plants that change, and the matrix standing next to them
  const near = (set, d) => { const out = new Set(set.map((p) => p.i)); for (const q of plants) if (!out.has(q.i)) for (const p of set) if ((p.x - q.x) ** 2 + (p.y - q.y) ** 2 < d * d) { out.add(q.i); break; } return out; };
  const rework = [
    new Set(plants.filter((p) => inE(p, first, 1.25) || inE(p, accent, 1.08)).map((p) => p.i)),
    near(plants.filter((p) => p.sp.id === SP.O), 0.55),
    near(plants.filter((p) => p.sp.id === SP.I || p.sp.id === SP.Y), 0.5),
  ];
  const tree = { cx: 23.4, cy: 10.5, r: 7.1 };
  return { M, F, bed, beds, R, len, wid, plants, zones, species: F.species, byId, accent, first, spAt, rework, tree, inE };
}

// a plan view: metres of the bed frame to the drawing
export function plan(S, ox, oy) { const P = (x, y) => [ox + x * S, oy + y * S]; P.S = S; return P; }
export const ellPts = (c, n = 40, k = 1) => Array.from({ length: n }, (_, i) => [c.cx + Math.cos(i / n * 2 * Math.PI) * c.rx * k, c.cy + Math.sin(i / n * 2 * Math.PI) * c.ry * k]);
// a closed line drawn by hand through points: each point pushed a little, joined through the midpoints
export function hand(pts, seed = 1, amp = 2.2) { const q = pts.map(([x, y], i) => [x + (hash(seed * 31 + i) - .5) * amp, y + (hash(seed * 57 + i) - .5) * amp]), n = q.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d = ''; for (let i = 0; i < n; i++) { const a = q[i], b = q[(i + 1) % n], m = mid(a, b); d += i ? `Q${r1(a[0])} ${r1(a[1])} ${r1(m[0])} ${r1(m[1])}` : `M${r1(m[0])} ${r1(m[1])}`; } const a = q[0], m = mid(q[0], q[1]); return d + `Q${r1(a[0])} ${r1(a[1])} ${r1(m[0])} ${r1(m[1])}Z`; }
// The wobble of a soft pencil, written into the geometry. Earlier rounds ran an SVG turbulence filter over the sketches;
// a filter is computed again on every repaint, so a drawing that animates under it stutters. These give the same line
// with nothing left to compute while the page plays.
const vnoise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, s = (t) => t * t * (3 - 2 * t), h = (i, j) => hash(i * 12.9898 + j * 78.233), a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1); return a + (b - a) * s(fx) + (c - a + (a - b - c + d) * s(fx)) * s(fy); };
export function pencil(amp = 1.1, wave = 22, seed = 0) { return ([x, y]) => { const u = x / wave + seed, v = y / wave; return [x + (vnoise(u, v) + .5 * vnoise(u * 2.3 + 7, v * 2.3) - .75) * amp * 1.5, y + (vnoise(u + 31, v + 17) + .5 * vnoise(u * 2.3 + 3, v * 2.3 + 11) - .75) * amp * 1.5]; }; }
// a straight stroke, or an open run of points, walked in short steps and pushed by the pencil
export function stroke(pts, wob, step = 5) { let d = ''; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = i ? 1 : 0; k <= n; k++) { const q = wob([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); d += `${d ? 'L' : 'M'}${r1(q[0])} ${r1(q[1])}`; } } return d; }
// hand() with the pencil in it: the same curve, walked in short steps
export function handP(pts, seed, amp, wob, step = 4) { const q = pts.map(([x, y], i) => [x + (hash(seed * 31 + i) - .5) * amp, y + (hash(seed * 57 + i) - .5) * amp]), n = q.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let d = '';
  for (let i = 0; i < n; i++) { const p0 = mid(q[(i + n - 1) % n], q[i]), c = q[i], p1 = mid(q[i], q[(i + 1) % n]), m = Math.max(2, Math.ceil((Math.hypot(c[0] - p0[0], c[1] - p0[1]) + Math.hypot(p1[0] - c[0], p1[1] - c[1])) / step));
    for (let k = i ? 1 : 0; k <= m; k++) { const t = k / m, u = 1 - t, w = wob([u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]); d += `${d ? 'L' : 'M'}${r1(w[0])} ${r1(w[1])}`; } }
  return d + 'Z'; }
// The one arrow of the Narrative: a thin shaft and a slender solid head. Both heads for a relation that goes both ways.
export function arrow(x0, y0, x1, y1, both = false, L = 10, HW = 3.7) { const dx = x1 - x0, dy = y1 - y0, n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n;
  const head = (x, y, sx, sy) => `M${r1(x)} ${r1(y)}L${r1(x - sx * L - sy * HW)} ${r1(y - sy * L + sx * HW)}L${r1(x - sx * L + sy * HW)} ${r1(y - sy * L - sx * HW)}Z`;
  const a = both ? [x0 + ux * (L - 1), y0 + uy * (L - 1)] : [x0, y0], b = [x1 - ux * (L - 1), y1 - uy * (L - 1)];
  return { shaft: `M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`, heads: head(x1, y1, ux, uy) + (both ? head(x0, y0, -ux, -uy) : ''), head1: head(x1, y1, ux, uy), head0: head(x0, y0, -ux, -uy) }; }
// an open chevron at (x, y) pointing along (ux, uy): two strokes, round ends (the arrows of pages 01 and 07)
export const chev = (x, y, ux, uy, L = 12, HW = 8) => `M${r1(x - ux * L - uy * HW)} ${r1(y - uy * L + ux * HW)}L${r1(x)} ${r1(y)}L${r1(x - ux * L + uy * HW)} ${r1(y - uy * L - ux * HW)}`;
// a straight arrow from (x, y0) down to (x, y1) with an open head
export const drop = (x, y0, y1) => ({ shaft: `M${r1(x)} ${r1(y0)}V${r1(y1 - 1)}`, head: chev(x, y1, 0, 1) });
// the iteration between two stages: down on the right, back up on the left, two open heads
export function loop2(x, y0, y1, bow = 46, gap = 13) { const h = y1 - y0, c0 = y0 + h * .22, c1 = y1 - h * .22, t = (dx, dy) => { const n = Math.hypot(dx, dy); return [dx / n, dy / n]; };
  const down = `M${r1(x + gap)} ${r1(y0)}C${r1(x + bow)} ${r1(c0)} ${r1(x + bow)} ${r1(c1)} ${r1(x + gap)} ${r1(y1)}`, up = `M${r1(x - gap)} ${r1(y1)}C${r1(x - bow)} ${r1(c1)} ${r1(x - bow)} ${r1(c0)} ${r1(x - gap)} ${r1(y0)}`;
  const td = t(gap - bow, y1 - c1), tu = t(bow - gap, y0 - c0);
  return { down, up, downHead: chev(x + gap, y1, td[0], td[1]), upHead: chev(x - gap, y0, tu[0], tu[1]) }; }
export const every = (pts, k) => pts.filter((_, i) => i % k === 0);
// a closed ring walked again at an even pace, d apart
export function pace(pts, d) { const out = [], n = pts.length; let carry = 0;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let t = carry; while (t < L) { out.push([a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]); t += d; } carry = t - L; }
  return out; }
export const ring = (pts, P) => dPath(pts.map(([x, y]) => P(x, y)));
// where a ring stands at station x: [nearest edge, farthest edge, middle]
export function spanAt(R, x) { const ys = []; R.forEach((p, i) => { const q = R[(i + 1) % R.length]; if ((p[0] - x) * (q[0] - x) <= 0 && p[0] !== q[0]) ys.push(p[1] + (x - p[0]) / (q[0] - p[0]) * (q[1] - p[1])); }); if (!ys.length) return null; const a = Math.min(...ys), b = Math.max(...ys); return [a, b, (a + b) / 2]; }
export const threadPts = (B, n = 34) => Array.from({ length: n }, (_, i) => { const x = B.len * (.04 + .92 * i / (n - 1)), s = spanAt(B.R, x) || [0, B.wid, B.wid / 2]; return [x, s[2] + (s[1] - s[0]) * .24 * Math.sin(i * .62 + .4)]; });

// ------------------------------------------------------------------------------------------ one plant, seen from above
// The Tool's plan symbols (tool/forms.js, glyph(..., top)): a sedge is a tuft of blades, a perennial a ring of flower.
// The tuft is the same geometry written as one path, so that a bed of six hundred stays light.
export function tuft(x, y, w, seed, colour, n = 14) { let d = '';
  for (let j = 0; j < n; j++) { const a = 2 * Math.PI * j / n, rad = (0.34 + 0.13 * Math.sin(j * 3 + seed)) * w, tx = Math.cos(a) * rad, ty = Math.sin(a) * rad; d += `M${r1(x)} ${r1(y)}q${r1(tx * .55 - ty * .12)} ${r1(ty * .55 + tx * .12)} ${r1(tx)} ${r1(ty)}`; }
  return `<path d="${d}" stroke="${colour}"/>`; }
export function symbol(sp, x, y, S, seed) {
  if (!FORB[sp.id]) return tuft(x, y, sp.r * S * 2.9, seed, SEDGE_INK[sp.id] || '#8fa074', S < 20 ? 9 : 14);
  return glyph({ f: 'Perennial', c: sp.colour, h: 1 }, x, y, sp.r * S * (sp.id === SP.P ? 2.3 : 2.7), 0, seed, true);
}
