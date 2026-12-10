// R3.3 · Phase 05 · LANDSCAPE REPRESENTATION of a placed plant. SVG strings only.
//
// One committed model, three ways of drawing it:
//   Plan              technical: the top-view glyph and the circle of the real radius (src/compose/plants3d.js · symbolSvg)
//   Composition Axo   working: Phase 03's side form standing at the recorded height; helper geometry only where it is asked for
//   Overview Axo      landscape: THIS FILE. A plant is leaves, stems and inflorescences in the same thin linework, with
//                     opaque leaf tints so that a plant in front covers the one behind. No circle, no mark of the engine.
//
// What a drawing may say here is what Phase 03 allows its forms to say (src/mixui/forms.js): the growth form, the recorded
// height and spread (the drawing is exactly that wide and that high), the identifying or recorded flower colour, and the
// state of the month (in flower · in leaf · at rest), which comes from records only. Everything else is drawing: how many
// leaves, how a stem leans, which of four generic inflorescence types a species carries (picked by a hash of its id, so one
// species looks alike everywhere; it is not a botanical statement and the page says so).
//
// Nothing here knows a position, a count or a species name. The same plant at the same size gives the same drawing.
const NS = 'http://www.w3.org/2000/svg';
export const INK = '#4f604b', PAPER = '#fbfbf7', BARK = '#e6e1d5', SEED = '#cbbf9f', STRAW = '#d3c79c';
const r1 = (v) => Math.round(v * 10) / 10;
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const hashStr = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const hex = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '')), n = parseInt(m ? m[1] : 'a8ba9c', 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const LEAF_OF = { Tree: '#a7ba9f', Shrub: '#a3b79a', Grass: '#b4c096', Groundcover: '#a8bd98', Perennial: '#a9bb9d', Fern: '#8faa83' };

// a leaf: from (x, y) in the direction `ang` (0 = up, clockwise), `len` long and `wid` half-wide
function leaf(x, y, ang, len, wid, fill, sw, ink = INK) {
  const sx = Math.sin(ang), cx = Math.cos(ang), tx = x + sx * len, ty = y - cx * len, mx = x + sx * len * 0.45, my = y - cx * len * 0.45, px = cx * wid, py = sx * wid;
  return `<path d="M${r1(x)} ${r1(y)}Q${r1(mx + px)} ${r1(my + py)} ${r1(tx)} ${r1(ty)}Q${r1(mx - px)} ${r1(my - py)} ${r1(x)} ${r1(y)}Z" fill="${fill}" stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round"/>`;
}
const line = (d, sw, ink = INK) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
const qAt = (u, a, c, b) => (1 - u) * (1 - u) * a + 2 * (1 - u) * u * c + u * u * b;

// ---- the inflorescence on a stem top. kind: 0 flat cluster · 1 rayed head · 2 spike · 3 loose spray. `fl` = the colour in flower, null otherwise
function head(ex, ey, w, h, R, o) {
  let s = ''; const rr = Math.max(1.7, Math.min(w * 0.05, h * 0.045)), fl = o.flower, sw = o.sw * 0.6;
  if (o.rest) { for (let j = -1; j <= 1; j++) s += `<circle cx="${r1(ex + j * rr * 1.1)}" cy="${r1(ey - (1 - Math.abs(j)) * rr * 0.8)}" r="${r1(rr * 0.55)}" fill="${SEED}" stroke="${INK}" stroke-width="${sw}"/>`; return s; }
  if (!fl) { return leaf(ex, ey + rr * 0.4, (R() - 0.5) * 0.4, rr * 2.4, rr * 0.7, o.bud, sw); }
  if (o.kind === 0) { for (let j = -3; j <= 3; j++) { const cx = ex + j * rr * 1.25, cy = ey - (1 - (j / 3) * (j / 3)) * rr * 1.5; s += line(`M${r1(ex)} ${r1(ey + rr * 2.6)}L${r1(cx)} ${r1(cy + rr * 0.6)}`, sw); } for (let j = -3; j <= 3; j++) { const cx = ex + j * rr * 1.25, cy = ey - (1 - (j / 3) * (j / 3)) * rr * 1.5; s += `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(rr * 0.95)}" fill="${fl}" stroke="${INK}" stroke-width="${sw}"/>`; } return s; }
  if (o.kind === 1) { const n = 11, R0 = rr * 2.1; for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832, cx = ex + Math.cos(a) * R0 * 0.62, cy = ey + Math.sin(a) * R0 * 0.4; s += `<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(R0 * 0.52)}" ry="${r1(R0 * 0.2)}" transform="rotate(${r1((Math.atan2(Math.sin(a) * 0.4, Math.cos(a) * 0.62) * 180) / Math.PI)} ${r1(cx)} ${r1(cy)})" fill="${fl}" stroke="${INK}" stroke-width="${sw}"/>`; } return s + `<ellipse cx="${r1(ex)}" cy="${r1(ey)}" rx="${r1(R0 * 0.36)}" ry="${r1(R0 * 0.26)}" fill="#b99b62" stroke="${INK}" stroke-width="${sw}"/>`; }
  if (o.kind === 2) { const L = Math.min(h * 0.26, rr * 11); for (let k = 0; k < 9; k++) { const u = k / 8, cy = ey + L * (1 - u) - L * 0.15, side = k % 2 ? 1 : -1, sz = rr * (1.05 - u * 0.55); s += `<ellipse cx="${r1(ex + side * sz * 0.8)}" cy="${r1(cy)}" rx="${r1(sz)}" ry="${r1(sz * 0.7)}" fill="${fl}" stroke="${INK}" stroke-width="${sw}"/>`; } return s; }
  for (let k = 0; k < 6; k++) { const a = -1.2 + (k / 5) * 2.4 + (R() - 0.5) * 0.3, L = rr * (3.2 + R() * 1.6), cx = ex + Math.sin(a) * L, cy = ey - Math.cos(a) * L * 0.8; s += line(`M${r1(ex)} ${r1(ey + rr)}Q${r1(ex + Math.sin(a) * L * 0.4)} ${r1(ey - L * 0.5)} ${r1(cx)} ${r1(cy)}`, sw) + `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(rr * 0.85)}" fill="${fl}" stroke="${INK}" stroke-width="${sw}"/>`; }
  return s;
}

function perennial(w, h, R, o) {
  let s = ''; const nb = 7 + Math.floor(R() * 3), bl = Math.min(h * 0.52, w * 0.66), n = Math.max(3, Math.min(7, Math.round(w / 34) + 3)), st = [];
  for (let i = 0; i < nb; i++) { const t = (i / (nb - 1)) * 2 - 1, k = Math.abs(t) > 0.5 ? 0 : 1; if (k) continue; s += leaf(t * w * 0.05, 0, t * 1.3 + (R() - 0.5) * 0.25, bl * (0.75 + R() * 0.35), bl * 0.15, o.leaf2, o.sw * 0.8); }
  for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1; st.push({ t, bx: t * w * 0.06, ex: t * w * 0.38 + (R() - 0.5) * w * 0.07, ey: -h * (0.8 + R() * 0.17) * (1 - 0.14 * Math.abs(t)) }); }
  st.sort((a, b) => Math.abs(b.t) - Math.abs(a.t));
  for (const q of st) { const cx = q.bx + (q.ex - q.bx) * 0.22, cy = q.ey * 0.62; s += line(`M${r1(q.bx)} 0Q${r1(cx)} ${r1(cy)} ${r1(q.ex)} ${r1(q.ey)}`, o.sw * 1.1);
    for (let k = 1; k <= 3; k++) { const u = k / 4.4; s += leaf(qAt(u, q.bx, cx, q.ex), qAt(u, 0, cy, q.ey), (k % 2 ? 1 : -1) * (1.0 + R() * 0.3) + q.t * 0.3, Math.min(h * 0.15, w * 0.3), Math.min(h * 0.034, w * 0.07), o.leaf, o.sw * 0.75); }
    s += head(q.ex, q.ey, w, h, R, o); }
  for (let i = 0; i < nb; i++) { const t = (i / (nb - 1)) * 2 - 1; if (Math.abs(t) > 0.5) continue; s += leaf(t * w * 0.05, 0, t * 1.3 + (R() - 0.5) * 0.25, bl * (0.75 + R() * 0.35), bl * 0.15, o.leaf, o.sw * 0.8); }
  return s;
}
function grass(w, h, R, o) {
  const nb = 34, items = [], th = Math.max(1, w * 0.013); let s = '';
  for (let i = 0; i < nb; i++) { const t = (i / (nb - 1)) * 2 - 1, tx = t * w * 0.5 * (0.72 + R() * 0.28), ty = -h * (0.36 + 0.44 * Math.cos(t * 1.3)) * (0.82 + R() * 0.25), cx = t * w * 0.13, cy = -h * (0.56 + R() * 0.22), bx = t * w * 0.045;
    items.push([Math.abs(t) + R() * 0.2, `<path d="M${r1(bx - th)} 0Q${r1(cx - th)} ${r1(cy)} ${r1(tx)} ${r1(ty)}Q${r1(cx + th)} ${r1(cy)} ${r1(bx + th)} 0Z" fill="${i % 3 ? o.leaf : o.leaf2}" stroke="${INK}" stroke-width="${o.sw * 0.65}" stroke-linejoin="round"/>`]); }
  items.sort((a, b) => b[0] - a[0]); s += items.map((x) => x[1]).join('');
  for (let j = 0; j < 5; j++) { const t = (j - 2) * 0.13 + (R() - 0.5) * 0.05, ex = w * t, ey = -h * (0.9 + R() * 0.1); s += line(`M${r1(t * w * 0.1)} 0Q${r1(ex * 0.4)} ${r1(ey * 0.6)} ${r1(ex)} ${r1(ey)}`, o.sw * 0.8);
    const L = h * 0.2, c = o.rest ? SEED : o.flower || STRAW; for (let k = 0; k < 6; k++) { const yy = ey + (k / 5) * L, d = Math.max(1.6, w * 0.035) * (0.5 + k / 6); s += `<path d="M${r1(ex - d)} ${r1(yy + d * 0.9)}L${r1(ex)} ${r1(yy)}L${r1(ex + d)} ${r1(yy + d * 0.9)}" fill="none" stroke="${c}" stroke-width="${o.sw * 1.2}" stroke-linecap="round"/>`; } }
  return s;
}
function fern(w, h, R, o) {
  let s = ''; const nf = 9, fr = [];
  for (let j = 0; j < nf; j++) { const t = (j - (nf - 1) / 2) / ((nf - 1) / 2); fr.push({ t, ex: t * w * 0.49, ey: -h * (0.34 + 0.62 * Math.cos(t * 1.35)) * (0.9 + R() * 0.15) }); }
  fr.sort((a, b) => Math.abs(b.t) - Math.abs(a.t));
  for (const f of fr) { const cx = f.ex * 0.3, cy = -h * 1.02; let pin = '';
    for (let k = 2; k <= 11; k++) { const u = k / 12, x = qAt(u, 0, cx, f.ex), y = qAt(u, 0, cy, f.ey), dx = 2 * (1 - u) * cx + 2 * u * (f.ex - cx), dy = 2 * (1 - u) * cy + 2 * u * (f.ey - cy), a = Math.atan2(dx, -dy), L = Math.max(2.2, w * 0.1 * Math.sin(u * Math.PI) + 1.5);
      pin += leaf(x, y, a + 1.25, L, L * 0.26, o.leaf, o.sw * 0.55) + leaf(x, y, a - 1.25, L, L * 0.26, o.leaf2, o.sw * 0.55); }
    s += pin + line(`M0 0Q${r1(cx)} ${r1(cy)} ${r1(f.ex)} ${r1(f.ey)}`, o.sw); }
  return s;
}
function groundcover(w, h, R, o) {
  let s = ''; const ns = 7;
  for (let j = 0; j < ns; j++) { const t = (j / (ns - 1)) * 2 - 1, ex = t * w * 0.48, ey = -h * (0.45 + 0.5 * Math.cos(t * 1.4)) * (0.8 + R() * 0.3), cx = t * w * 0.3, cy = -h * 0.2; s += line(`M${r1(t * w * 0.08)} 0Q${r1(cx)} ${r1(cy)} ${r1(ex)} ${r1(ey)}`, o.sw * 0.8);
    for (let k = 1; k <= 4; k++) { const u = k / 4, L = Math.max(2.6, Math.min(w * 0.11, h * 0.7)); s += leaf(qAt(u, t * w * 0.08, cx, ex), qAt(u, 0, cy, ey), (k % 2 ? 0.7 : -0.7) + t * 0.5, L, L * 0.42, k % 2 ? o.leaf : o.leaf2, o.sw * 0.6); }
    if (o.flower && j % 2 === 0) s += `<circle cx="${r1(ex)}" cy="${r1(ey - 1.5)}" r="${r1(Math.max(1.5, w * 0.03))}" fill="${o.flower}" stroke="${INK}" stroke-width="${o.sw * 0.5}"/>`; }
  return s;
}
// a mass of leaves: clusters of leaves over a pale ground of the same tint (so the crown covers what stands behind it)
function crown(cx0, cy0, rx, ry, N, R, o, size) {
  let s = `<ellipse cx="${r1(cx0)}" cy="${r1(cy0)}" rx="${r1(rx * 0.9)}" ry="${r1(ry * 0.9)}" fill="${o.mass}"/>`; const cl = [];
  for (let j = 0; j < N; j++) { const a = j * 2.39996 + R() * 0.3, rad = Math.sqrt((j + 0.5) / N); cl.push([cx0 + Math.cos(a) * rx * rad, cy0 + Math.sin(a) * ry * rad, a]); }
  cl.sort((p, q) => p[1] - q[1]);
  for (const [x, y, a] of cl) { const n = 5; for (let k = 0; k < n; k++) { const ang = (k / n) * 6.2832 + a; s += leaf(x, y, ang, size * (0.8 + R() * 0.4), size * 0.3, k % 2 ? o.leaf : o.leaf2, o.sw * 0.55); } }
  return s;
}
function shrub(w, h, R, o) {
  let s = ''; const ns = 5;
  for (let j = 0; j < ns; j++) { const t = (j / (ns - 1)) * 2 - 1, ex = t * w * 0.3, ey = -h * (0.5 + R() * 0.15); s += line(`M${r1(t * w * 0.05)} 0Q${r1(t * w * 0.1)} ${r1(ey * 0.5)} ${r1(ex)} ${r1(ey)}`, o.sw * 1.2); if (o.rest) for (let k = 0; k < 3; k++) { const a = t * 0.6 + (k - 1) * 0.5; s += line(`M${r1(ex)} ${r1(ey)}L${r1(ex + Math.sin(a) * w * 0.16)} ${r1(ey - Math.cos(a) * h * 0.34)}`, o.sw * 0.7); } }
  if (o.rest) return s;
  s += crown(0, -h * 0.6, w * 0.48, h * 0.4, 46, R, o, Math.max(4, Math.min(w, h) * 0.085));
  if (o.flower) for (let k = 0; k < 9; k++) { const a = k * 2.39996, rad = Math.sqrt((k + 0.5) / 9); s += `<circle cx="${r1(Math.cos(a) * w * 0.4 * rad)}" cy="${r1(-h * 0.62 + Math.sin(a) * h * 0.32 * rad)}" r="${r1(Math.max(1.8, w * 0.028))}" fill="${o.flower}" stroke="${INK}" stroke-width="${o.sw * 0.5}"/>`; }
  return s;
}
function tree(w, h, R, o) {
  let s = ''; const tw = Math.max(3, Math.min(w * 0.035, h * 0.05)), fork = -h * 0.4;
  s += `<path d="M${r1(-tw)} 0Q${r1(-tw * 0.7)} ${r1(fork * 0.5)} ${r1(-tw * 0.45)} ${r1(fork)}L${r1(tw * 0.45)} ${r1(fork)}Q${r1(tw * 0.7)} ${r1(fork * 0.5)} ${r1(tw)} 0Z" fill="${BARK}" stroke="${INK}" stroke-width="${o.sw * 1.1}" stroke-linejoin="round"/>`;
  const nb = 6, br = []; for (let j = 0; j < nb; j++) { const t = (j / (nb - 1)) * 2 - 1, y0 = fork * (0.75 + R() * 0.3), ex = t * w * 0.36, ey = -h * (0.62 + 0.2 * Math.cos(t * 1.3) + R() * 0.06); br.push([t, y0, ex, ey]); s += line(`M0 ${r1(y0)}Q${r1(ex * 0.35)} ${r1((y0 + ey) / 2 - h * 0.02)} ${r1(ex)} ${r1(ey)}`, o.sw * (1.5 - Math.abs(t) * 0.5)); }
  if (o.rest) { for (const [t, , ex, ey] of br) for (let k = 0; k < 4; k++) { const a = t * 0.7 + (k - 1.5) * 0.42, L = h * (0.16 + R() * 0.1), x2 = ex + Math.sin(a) * L, y2 = ey - Math.cos(a) * L; s += line(`M${r1(ex)} ${r1(ey)}Q${r1((ex + x2) / 2 + (R() - 0.5) * 4)} ${r1((ey + y2) / 2)} ${r1(x2)} ${r1(y2)}`, o.sw * 0.7); for (let m = 0; m < 2; m++) { const a2 = a + (m ? 0.5 : -0.5), L2 = L * 0.5; s += line(`M${r1(x2)} ${r1(y2)}L${r1(x2 + Math.sin(a2) * L2)} ${r1(y2 - Math.cos(a2) * L2)}`, o.sw * 0.5); } } return s; }
  s += crown(0, -h * 0.69, w * 0.48, h * 0.3, 120, R, o, Math.max(5, Math.min(w, h) * 0.05));
  if (o.flower) for (let k = 0; k < 34; k++) { const a = k * 2.39996, rad = Math.sqrt((k + 0.5) / 34); s += `<circle cx="${r1(Math.cos(a) * w * 0.42 * rad)}" cy="${r1(-h * 0.69 + Math.sin(a) * h * 0.26 * rad)}" r="${r1(Math.max(2, w * 0.008))}" fill="${o.flower}" stroke="${INK}" stroke-width="${o.sw * 0.5}"/>`; }
  return s;
}
const SIDE = { Perennial: perennial, Grass: grass, Fern: fern, Groundcover: groundcover, Shrub: shrub, Tree: tree };

// what the drawing takes from the plant: st = { form, color, state ('flower' | 'season' | 'leaf' | 'none' | 'rest' | 'quiet'), kindKey }
function palette(st, px) {
  const form = SIDE[st.form] ? st.form : 'Perennial', rest = st.state === 'rest' || st.state === 'quiet', per = form === 'Perennial' || form === 'Groundcover';
  // the identifying colour is the leaf tone of a woody or grassy form and the flower tone of a perennial; at rest everything is the tone of the record
  const base = rest ? mix(st.color, PAPER, 0.25) : per ? LEAF_OF[form] : st.leafColor || st.color || LEAF_OF[form], inFlower = st.state === 'flower' || st.state === 'season';
  return { form, rest, leaf: mix(base, PAPER, 0.18), leaf2: mix(base, PAPER, 0.42), mass: mix(base, PAPER, 0.6), bud: mix(base, PAPER, 0.3), flower: !rest && inFlower ? (per ? st.color : st.flowerTone || null) : null, kind: hashStr(st.kindKey || form) % 4, sw: Math.max(1, px / 230) };
}
// the SIDE of a plant, wM wide (its spread) and hM high (its height). -> { svg, wM, hM, baseM, px }: the picture and its frame in metres
export function landSide(st, wM, hM, variant = 0) {
  const big = st.form === 'Tree' ? 880 : st.form === 'Shrub' ? 420 : 300, U = big / Math.max(wM, hM, 0.05), w = Math.max(8, wM * U), h = Math.max(6, hM * U), padX = Math.max(10, w * 0.1), padTop = Math.max(12, h * 0.16), padBot = 3, W = w + 2 * padX, H = h + padTop + padBot, o = palette(st, big);
  const R = rng(hashStr([st.kindKey, st.form, variant].join('|')) + 17);
  return { svg: `<svg xmlns="${NS}" viewBox="${r1(-W / 2)} ${r1(-(h + padTop))} ${r1(W)} ${r1(H)}">${SIDE[o.form](w, h, R, o)}</svg>`, wM: W / U, hM: H / U, baseM: padBot / U, px: [Math.round(Math.min(1024, Math.max(128, W))), Math.round(Math.min(1024, Math.max(128, H)))] };
}
// the plant SEEN FROM ABOVE, as foliage: no circle. viewBox -1.06..1.06, the radius of the plant = 1. `cap`: the crown of a tree or shrub
export function landTop(st, variant = 0) {
  const o = palette(st, 220), R = rng(hashStr([st.kindKey, st.form, 'top', variant].join('|')) + 5), sw = 0.022; let s = '';
  if (o.form === 'Tree' || o.form === 'Shrub') { if (o.rest) { for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.2832 + R() * 0.3, L = 0.55 + R() * 0.4; s += line(`M0 0L${(Math.cos(a) * L).toFixed(3)} ${(Math.sin(a) * L).toFixed(3)}`, sw * 1.2); } }
    else { let d = ''; const n = 14; for (let k = 0; k <= n; k++) { const a = (k / n) * 6.2832, rr = 0.86 + 0.08 * Math.sin(k * 2.7 + variant), x = Math.cos(a) * rr, y = Math.sin(a) * rr, am = ((k - 0.5) / n) * 6.2832, bx = Math.cos(am) * 1.0, by = Math.sin(am) * 1.0; d += k ? `Q${bx.toFixed(3)} ${by.toFixed(3)} ${x.toFixed(3)} ${y.toFixed(3)}` : `M${x.toFixed(3)} ${y.toFixed(3)}`; }
      s += `<path d="${d}Z" fill="${o.mass}"/>`; const tr = o.form === 'Tree', N = tr ? 90 : 34, LL = tr ? 0.1 : 0.15;
      for (let j = 0; j < N; j++) { const a = j * 2.39996, rad = Math.sqrt((j + 0.5) / N) * 0.86, x = Math.cos(a) * rad, y = Math.sin(a) * rad; for (let k = 0; k < 5; k++) { const ang = (k / 5) * 6.2832 + a, L = LL * (0.8 + R() * 0.4), tx = x + Math.sin(ang) * L, ty = y - Math.cos(ang) * L, px = Math.cos(ang) * L * 0.28, py = Math.sin(ang) * L * 0.28, mx = (x + tx) / 2, my = (y + ty) / 2; s += `<path d="M${x.toFixed(3)} ${y.toFixed(3)}Q${(mx + px).toFixed(3)} ${(my + py).toFixed(3)} ${tx.toFixed(3)} ${ty.toFixed(3)}Q${(mx - px).toFixed(3)} ${(my - py).toFixed(3)} ${x.toFixed(3)} ${y.toFixed(3)}Z" fill="${k % 2 ? o.leaf : o.leaf2}" stroke="${INK}" stroke-width="${sw * (tr ? 0.3 : 0.45)}"/>`; } }
      if (o.flower) for (let k = 0; k < (tr ? 26 : 10); k++) { const a = k * 2.39996 + 1, rad = Math.sqrt((k + 0.5) / (tr ? 26 : 10)) * 0.8; s += `<circle cx="${(Math.cos(a) * rad).toFixed(3)}" cy="${(Math.sin(a) * rad).toFixed(3)}" r="${tr ? '.022' : '.045'}" fill="${o.flower}" stroke="${INK}" stroke-width="${sw * 0.5}"/>`; } }
    return `<svg xmlns="${NS}" viewBox="-1.06 -1.06 2.12 2.12">${s}</svg>`; }
  const n = o.form === 'Grass' ? 22 : o.form === 'Fern' ? 9 : o.form === 'Groundcover' ? 15 : 11, wid = o.form === 'Grass' ? 0.035 : o.form === 'Fern' ? 0.13 : o.form === 'Groundcover' ? 0.16 : 0.12;
  for (let j = 0; j < n; j++) { const a = (j / n) * 6.2832 + R() * 0.25, L = (o.form === 'Groundcover' ? 0.5 + R() * 0.45 : 0.62 + R() * 0.36), x0 = o.form === 'Groundcover' ? Math.cos(a) * 0.25 * R() : 0, y0 = o.form === 'Groundcover' ? Math.sin(a) * 0.25 * R() : 0, tx = x0 + Math.cos(a) * L, ty = y0 + Math.sin(a) * L, px = -Math.sin(a) * wid, py = Math.cos(a) * wid, mx = x0 + Math.cos(a) * L * 0.5, my = y0 + Math.sin(a) * L * 0.5;
    s += `<path d="M${x0.toFixed(3)} ${y0.toFixed(3)}Q${(mx + px).toFixed(3)} ${(my + py).toFixed(3)} ${tx.toFixed(3)} ${ty.toFixed(3)}Q${(mx - px).toFixed(3)} ${(my - py).toFixed(3)} ${x0.toFixed(3)} ${y0.toFixed(3)}Z" fill="${j % 2 ? o.leaf : o.leaf2}" stroke="${INK}" stroke-width="${sw}"/>`;
    if (o.form === 'Fern') s += line(`M${x0.toFixed(3)} ${y0.toFixed(3)}L${tx.toFixed(3)} ${ty.toFixed(3)}`, sw * 0.7); }
  if (o.flower && o.form !== 'Grass' && o.form !== 'Fern') for (let k = 0; k < 6; k++) { const a = k * 2.39996 + 0.5, rad = 0.2 + Math.sqrt((k + 0.5) / 6) * 0.5; s += `<circle cx="${(Math.cos(a) * rad).toFixed(3)}" cy="${(Math.sin(a) * rad).toFixed(3)}" r="${o.form === 'Groundcover' ? 0.07 : 0.11}" fill="${o.flower}" stroke="${INK}" stroke-width="${sw * 0.6}"/>`; }
  return `<svg xmlns="${NS}" viewBox="-1.06 -1.06 2.12 2.12">${s}</svg>`;
}
// a specimen for a legend or a panel: the side form on its own, at its real proportion
export function landSpecimen(st, wM, hM) { return landSide(st, wM, hM, 0).svg; }
