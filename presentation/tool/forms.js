// Phase 03 final visual · SIX REUSABLE PLANT FORMS, the SECTION STUDY and the PLAN SWATCH of a mix. SVG strings only.
//
//   Tree · Shrub · Grass · Groundcover · Perennial · Fern
//
// The drawing code (glyph, section, plan) is the confirmed visual prototype's (Phase03_Visual_Prototype.html), taken over
// as it is: thin line on a transparent ground, one base line, no block or shadow behind a plant, leaf fill only. What was
// sample data there comes from the real mix here: which members, their growth form, their share of the mix, their height
// where the knowledge has one. Nothing is written per species by name.
//
// What a drawing may say, and what it may not:
//   from the mix        the members, the form of each (growth form), the proportion the mix records, the height where a
//                       source gives one, and the way the members are set (see modeOf: read from the proportions)
//   drawing only        the silhouette, the number of blades and leaves, where a mark stands in the sketch, and the
//                       colour: a colour IDENTIFIES a member in the bar, the section and the swatch. A recorded flower
//                       colour is used where there is one; otherwise the tone is picked from a fixed muted set
//   size not on record  the member is drawn at a typical height for its form and is marked as such (typical: true);
//                       nothing is written back to the knowledge
// The section and the swatch are concept sketches: not a planting plan, no positions, no number of plants, no bed.
//
// R2 · ARRANGEMENT. The same renderer draws the three arrangements a mix can have, and they differ in kind, not in label:
//   area_fill   the section as a continuous stand, the swatch as plants spread over an area (set by the proportions: modeOf)
//   points      the section as an even beat, the swatch as a regular point pattern with the members in their order
//   row         the section as an ELEVATION ALONG THE LINE, the swatch as a plan with the centreline and the plants on it
//   other       (custom / unknown: no reader) the members side by side and an empty swatch that says so; never drawn as a fill
// The order of the members on a pattern or a line is the mix's own (placementRules.memberOrder): an explicit repeating unit,
// or each member as often as its share, spread evenly. All of it is a concept sketch: the real geometry, the real spacing and
// the real number of plants exist only after placement.

// seeded hash, as in the planting-db workspace (design/js/plantforms.js)
export function hashId(id) { let h = 2166136261; for (const ch of String(id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

export const FORMS = ['Tree', 'Shrub', 'Grass', 'Groundcover', 'Perennial', 'Fern'];
// a typical height per form (m), used ONLY to draw a member whose height is not on record
const TYPICAL_H = { Tree: 6, Shrub: 1.4, Grass: 0.9, Groundcover: 0.18, Perennial: 0.8, Fern: 0.8 };
const TONE = { Tree: ['#9eb299', '#93a98f'], Shrub: ['#a0b59a', '#829a78', '#93ab8a'], Grass: ['#899c6b', '#9ca783', '#a1ad89', '#bdc49b'], Groundcover: ['#a0b78e', '#96ad86'], Fern: ['#79936b', '#86a078'], Perennial: ['#bd98ab', '#c3b57e', '#a89ab9', '#c6a46a', '#a5b29c', '#d0afbd', '#b48c98'] };
// recorded flower colour words -> the muted tone of the same family
const FLOWER = { white: '#c9c4a6', cream: '#cfc59c', pink: '#bd98ab', red: '#b48c98', purple: '#a89ab9', violet: '#a89ab9', blue: '#9aa8c0', yellow: '#c3b57e', orange: '#c6a46a', bronze: '#b89c74' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NS = 'http://www.w3.org/2000/svg';

export function formOf(m) {
  const gf = String(m.growthForm || '').toLowerCase(), h = typeof m.heightM === 'number' ? m.heightM : null;
  if (gf === 'tree') return 'Tree';
  if (gf === 'shrub') return h !== null && h <= 0.3 ? 'Groundcover' : 'Shrub';
  if (gf === 'grass' || gf === 'sedge') return 'Grass';
  if (gf === 'fern') return 'Fern';
  if (gf === 'forb' || gf === 'bulb') return h !== null && h <= 0.12 ? 'Groundcover' : 'Perennial';
  return 'Perennial';
}
// members: [{ id, name, plantId, growthForm, heightM, share, flowerColours }] -> what the drawings use
// p = { id, f (form), c (identifying colour), h (height in m), typical (the height is not on record), pct }
export function sceneModel(members, { arrangement = 'area_fill', order = null } = {}) {
  const known = members.filter((m) => typeof m.share === 'number' && m.share > 0), tot = known.reduce((a, m) => a + m.share, 0), used = new Set();
  const ps = members.map((m) => { const f = formOf(m), set = TONE[f], key = hashId(m.plantId || m.name || m.id);
    let c = null; if (f === 'Perennial') for (const w of m.flowerColours || []) { const k = FLOWER[String(w).toLowerCase()]; if (k && !used.has(k)) { c = k; break; } }
    if (!c) { for (let i = 0; i < set.length; i++) { const k = set[(key + i) % set.length]; if (!used.has(k)) { c = k; break; } } c = c || set[key % set.length]; }
    used.add(c);
    const share = typeof m.share === 'number' && tot > 0 ? m.share / tot : members.length ? 1 / members.length : 0;
    // own: the tone the plant has by itself, whatever else is in the mix (the first flower colour on record, else a tone by its
    // id). The bar and the section tell the members of ONE mix apart with c; a planting plan starts from own, so that a plant
    // has the same colour on every plan (community/drawing.js: planColours)
    const own = f === 'Perennial' ? (m.flowerColours || []).map((w) => FLOWER[String(w).toLowerCase()]).find(Boolean) || set[key % set.length] : set[key % set.length];
    return { id: m.id, name: m.name, f, c, own, h: typeof m.heightM === 'number' ? m.heightM : TYPICAL_H[f], typical: typeof m.heightM !== 'number', share, shareKnown: typeof m.share === 'number' && tot > 0 }; });
  // whole percentages that add up to 100
  const raw = ps.map((p) => p.share * 100), fl = raw.map(Math.floor); let left = 100 - fl.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { fl[i]++; left--; } });
  ps.forEach((p, i) => { p.pct = ps.length ? fl[i] : 0; });
  return { ps, mode: modeOf(ps), arr: ['area_fill', 'points', 'row'].includes(arrangement) ? arrangement : 'other', arrangement, order: order && order.kind === 'explicit' && Array.isArray(order.memberIds) ? order.memberIds.slice() : null };
}
// How the members are set in the sketches, read from the proportions the mix records (no layout rule is invented):
//   matrix  one member carries the mix (45 % or more): it runs through, the others are scattered in it
//   veil    grasses make up most of the mix without one of them carrying it: all members interleave
//   drift   otherwise: each member stands in its own group
export function modeOf(ps) {
  if (!ps.length) return 'drift'; const top = Math.max(...ps.map((p) => p.share)), grass = ps.filter((p) => p.f === 'Grass');
  if (top >= 0.45 && ps.length > 1) return 'matrix';
  if (grass.length >= 2 && grass.reduce((a, p) => a + p.share, 0) >= 0.5) return 'veil';
  return 'drift';
}
export const MODE_WORD = { matrix: 'One plant runs through; the others are scattered in it', veil: 'The plants interleave', drift: 'Each plant stands in its own group' };

// ------------------------------------------------------------------------------------------------ prototype drawing code
const svg = (body, w, h, cls = '', label = 'Concept planting diagram') => `<svg xmlns="${NS}" class="${cls}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`;
const path = (d, stroke = '#697a63', width = 0.75, fill = 'none', other = '') => `<path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="${fill}" stroke-linecap="round" stroke-linejoin="round" ${other}/>`;
const leaf = (x, y, rot, c, s = 1) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">${path('M0 0 Q-5 -6 0 -12 Q5 -6 0 0', '#7c8a70', 0.65, c, 'fill-opacity=".17"')}${path('M0 0L0 -9', '#86957b', 0.45)}</g>`;
const r1 = (v) => Math.round(v * 10) / 10;
export function glyph(p, x, y, w, h, seed = 0, top = false) {
  let g = ''; const c = p.c, ink = '#52634f';
  if (top) {
    const n = p.f === 'Grass' ? 16 : p.f === 'Fern' ? 8 : p.f === 'Tree' ? 16 : p.f === 'Groundcover' ? 10 : 9;
    for (let j = 0; j < n; j++) { const a = 2 * Math.PI * j / n, rad = (0.34 + 0.13 * Math.sin(j * 3 + seed)) * w, tx = r1(Math.cos(a) * rad), ty = r1(Math.sin(a) * rad);
      if (p.f === 'Grass' || p.f === 'Fern') { g += path(`M0 0Q${r1(tx * 0.55 - ty * 0.12)} ${r1(ty * 0.55 + tx * 0.12)} ${tx} ${ty}`, c, 1.0); if (p.f === 'Fern') for (let k = 1; k < 4; k++) { const u = k / 4; g += path(`M${r1(tx * u - ty * 0.17)} ${r1(ty * u + tx * 0.17)}L${r1(tx * u)} ${r1(ty * u)}L${r1(tx * u + ty * 0.17)} ${r1(ty * u - tx * 0.17)}`, ink, 0.55); } }
      else { const r = w * (p.f === 'Perennial' ? 0.105 : 0.15); g += `<ellipse cx="${r1(tx * 0.7)}" cy="${r1(ty * 0.7)}" rx="${r1(r)}" ry="${r1(r * 0.65)}" transform="rotate(${r1(a * 180 / Math.PI)} ${r1(tx * 0.7)} ${r1(ty * 0.7)})" fill="${c}" fill-opacity=".35" stroke="${ink}" stroke-width=".55"/>`; } }
    if (p.f === 'Perennial') g += `<circle r="${r1(w * 0.07)}" fill="${c}" stroke="${ink}" stroke-width=".6"/>`;
    return `<g transform="translate(${r1(x)} ${r1(y)})">${g}</g>`;
  }
  if (p.f === 'Grass') {
    for (let j = 0; j < 19; j++) { const t = (j / 18 * 2 - 1), ex = r1(t * w * (0.40 + 0.09 * Math.sin(j * 3 + seed))), ey = r1(-h * (0.29 + 0.64 * Math.cos(t * 1.18)) * (0.85 + 0.13 * Math.sin(j * 7 + seed)));
      g += path(`M${r1(t * 2)} 0 Q${r1(t * w * 0.10)} ${r1(-h * 0.56)} ${ex} ${ey}`, j % 4 ? ink : c, 0.65 + (j % 3) * 0.16);
      if (j % 4 === 0) g += path(`M${r1(t * 2)} 0Q${r1(t * w * 0.08)} ${r1(-h * 0.54)} ${ex} ${ey}Q${r1(t * w * 0.18)} ${r1(-h * 0.43)} ${r1(t * 3)} 0`, ink, 0.45, c, 'fill-opacity=".15"'); }
    for (let j = 0; j < 5; j++) { const t = (j - 2) * 0.11, ex = r1(w * t), ey = r1(-h * (0.98 + 0.13 * Math.sin(j + seed))); g += path(`M0 0Q${r1(ex * 0.5)} ${r1(ey * 0.6)} ${ex} ${ey}`, ink, 0.7); for (let k = 0; k < 4; k++) g += path(`M${r1(ex - 2.5 + k * 0.15)} ${r1(ey + k * 3 + 3)}L${ex} ${r1(ey + k * 3)}L${r1(ex + 2.5 - k * 0.15)} ${r1(ey + k * 3 + 3)}`, c, 0.7); }
  } else if (p.f === 'Fern') {
    for (let j = 0; j < 9; j++) { const t = (j - 4) / 4, ex = t * w * 0.49, ey = -h * (0.63 + 0.35 * Math.cos(t * 2)); g += path(`M0 0Q${r1(ex * 0.28)} ${r1(-h * 1.05)} ${r1(ex)} ${r1(ey)}`, ink, 0.9);
      for (let k = 2; k < 12; k++) { const u = k / 12, xx = 2 * (1 - u) * u * ex * 0.28 + u * u * ex, yy = 2 * (1 - u) * u * (-h * 1.05) + u * u * ey, ll = w * 0.12 * Math.sin(u * Math.PI); g += path(`M${r1(xx - ll)} ${r1(yy - 3)}Q${r1(xx - ll * 0.6)} ${r1(yy + 3)} ${r1(xx)} ${r1(yy)}Q${r1(xx + ll * 0.6)} ${r1(yy + 3)} ${r1(xx + ll)} ${r1(yy - 3)}`, c, 0.9); } }
  } else if (p.f === 'Perennial') {
    for (let j = 0; j < 5; j++) { const t = (j - 2) / 2, ex = t * w * 0.35, ey = -h * (0.75 + 0.22 * Math.cos(j + seed)); g += path(`M0 0Q${r1(ex * 0.25)} ${r1(ey * 0.55)} ${r1(ex)} ${r1(ey)}`, ink, 0.8);
      for (let k = 1; k <= 3; k++) g += leaf(r1(ex * k / 5), r1(ey * k / 5), (k + j) % 2 ? 55 : -55, c, r1(0.55 + w / 85));
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, rr = Math.max(1.8, w * 0.055), cx = r1(ex + Math.cos(a) * rr * 1.8), cy = r1(ey + Math.sin(a) * rr * 1.8); g += `<ellipse cx="${cx}" cy="${cy}" rx="${r1(rr * 1.45)}" ry="${r1(rr * 0.7)}" transform="rotate(${r1(a * 180 / Math.PI)} ${cx} ${cy})" fill="${c}" fill-opacity=".6" stroke="#8c8776" stroke-width=".45"/>`; }
      g += `<circle cx="${r1(ex)}" cy="${r1(ey)}" r="${r1(Math.max(1.3, w * 0.035))}" fill="#a18d64"/>`; }
  } else if (p.f === 'Groundcover') {
    for (let j = 0; j < 12; j++) { const t = j / 11 * 2 - 1, ex = r1(t * w * 0.48), ey = r1(-h * (0.6 + 0.4 * Math.cos(t * 2))); g += path(`M${r1(t * w * 0.22)} 0Q${ex} ${r1(ey * 0.5)} ${ex} ${ey}`, ink, 0.65); g += leaf(ex, ey, r1(35 * Math.sin(j)), c, r1(0.5 + w / 100)); }
  } else {
    const tree = p.f === 'Tree', N = tree ? 36 : 28;
    g += path(`M0 0Q-2 ${r1(-h * 0.25)} 0 ${r1(-h * 0.67)}M0 ${r1(-h * 0.22)}Q${r1(-w * 0.11)} ${r1(-h * 0.42)} ${r1(-w * 0.28)} ${r1(-h * 0.56)}M0 ${r1(-h * 0.35)}Q${r1(w * 0.12)} ${r1(-h * 0.5)} ${r1(w * 0.29)} ${r1(-h * 0.64)}`, ink, tree ? 1.4 : 0.8);
    for (let j = 0; j < N; j++) { const a = j * 2.4, rad = Math.sqrt((j + 0.5) / N), xx = Math.cos(a) * w * 0.46 * rad, yy = -h * (tree ? 0.68 : 0.52) + Math.sin(a) * h * (tree ? 0.29 : 0.42) * rad; g += path(`M${r1(xx * 0.4)} ${r1(-h * 0.35)}Q${r1(xx * 0.7)} ${r1(yy * 0.8)} ${r1(xx)} ${r1(yy)}`, ink, 0.45); g += leaf(r1(xx), r1(yy), r1(a * 180 / Math.PI), c, tree ? 0.83 : 0.68); }
  }
  return `<g transform="translate(${r1(x)} ${r1(y)})">${g}</g>`;
}
// one member as a specimen (member card, inspector, examples, relationship node)
export function specimen(p) { return svg(glyph(p, 50, 91, 75, p.f === 'Groundcover' ? 34 : 75, 1), 100, 100, 'specimen', esc(p.f)); }
export const specimenOfForm = (f) => specimen({ f, c: TONE[f][0], h: TYPICAL_H[f] });

// the members repeated by their share: n marks, every member at least once
function seq(M, n) { const a = []; M.ps.forEach((p, i) => { for (let j = 0; j < Math.max(1, Math.round(p.pct * n / 100)); j++) a.push(i); }); return a; }
// n positions in the order of the mix: its explicit repeating unit, or each member as often as its share, spread evenly
// (the same rule as the engine's proportionalSequence; kept here so the drawing file stays free of engine imports)
function ordered(M, n) {
  const idx = new Map(M.ps.map((p, i) => [p.id, i]));
  if (M.order) { const unit = M.order.filter((id) => idx.has(id)).map((id) => idx.get(id)); if (unit.length) return Array.from({ length: n }, (_, i) => unit[i % unit.length]); }
  const S = M.ps.map((p, i) => ({ i, v: p.share })).filter((x) => x.v > 0), tot = S.reduce((a, x) => a + x.v, 0); if (!S.length) return M.ps.length ? Array.from({ length: n }, (_, i) => i % M.ps.length) : [];
  const want = S.map((x) => (x.v / tot) * n), cnt = want.map(Math.floor); let left = n - cnt.reduce((a, b) => a + b, 0);
  want.map((v, i) => [v - cnt[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0) { cnt[i]++; left--; } });
  const used = cnt.map(() => 0), out = [];
  for (let k = 0; k < n; k++) { let best = -1, bv = Infinity; for (let i = 0; i < S.length; i++) { if (used[i] >= cnt[i]) continue; const due = (used[i] + 0.5) / cnt[i]; if (due < bv - 1e-12) { bv = due; best = i; } } out.push(S[best].i); used[best]++; }
  return out;
}
// how many marks a line shows: fewer and wider for trees and shrubs, so the elevation reads at their size
const rowCount = (M) => { const big = M.ps.some((p) => p.f === 'Tree'), mid = M.ps.some((p) => p.f === 'Shrub' || p.f === 'Fern'); return big ? 7 : mid ? 9 : 11; };
function structuredSection(M, cls) {
  const W = 500, H = 190, base = 170, row = M.arr === 'row', n = row ? rowCount(M) : 12, a = ordered(M, n); if (!a.length) return svg('', W, H, cls);
  const max = Math.max(...M.ps.map((p) => p.h)); let s = '';
  for (let i = 0; i < a.length; i++) { const p = M.ps[a[i]]; let h = 35 + Math.sqrt(p.h / max) * 95; const w = row ? (p.f === 'Tree' ? 55 : p.f === 'Shrub' ? 46 : 38) : 31; if (p.f === 'Groundcover') h = 23;
    s += `<g data-member="${esc(p.id)}">${glyph(p, 30 + i * 440 / (n - 1 || 1), base, w, h, 1)}</g>`; }
  s += path(`M10 ${base + 1}H490`, '#a6afa0', 0.65);
  return svg(s, W, H, cls, row ? 'Elevation along the line: concept form and order, not a scaled layout' : 'Section study of the pattern: concept form and order, not a scaled layout');
}
function structuredPlan(M, cls) {
  const W = 500, H = 180, row = M.arr === 'row', n = row ? rowCount(M) : 60, a = ordered(M, n); let s = `<rect x="10" y="7" width="480" height="166" rx="3" fill="#fafbf8" stroke="#dce2d7" stroke-width=".7"/>`; if (!a.length) return svg(s, W, H, cls);
  if (row) s += path('M26 90H474', '#95a88b', 0.9, 'none', 'stroke-dasharray="5 4" data-centreline=""');
  for (let i = 0; i < n; i++) { const p = M.ps[a[i]], x = row ? 38 + i * 424 / (n - 1 || 1) : 35 + i % 12 * 39, y = row ? 90 : 25 + Math.floor(i / 12) * 32, w = row ? (p.f === 'Tree' ? 54 : p.f === 'Shrub' ? 46 : 36) : 27;
    s += `<g data-member="${esc(p.id)}">${glyph(p, x, y, w, 0, 1, true)}</g>`; }
  return svg(s, W, H, cls, row ? 'Plan with the centreline: a concept, not positions or quantities' : 'Point pattern: a concept, not positions or quantities');
}
// an arrangement without a reader (custom / unknown): the members once each, and a swatch that says there is none
function plainSection(M, cls) { const W = 500, H = 190, base = 170, n = M.ps.length; if (!n) return svg('', W, H, cls); const max = Math.max(...M.ps.map((p) => p.h)); let s = '';
  M.ps.forEach((p, i) => { let h = 35 + Math.sqrt(p.h / max) * 95; if (p.f === 'Groundcover') h = 23; s += `<g data-member="${esc(p.id)}">${glyph(p, n === 1 ? 250 : 90 + i * 320 / (n - 1), base, 38, h, 1)}</g>`; });
  return svg(s + path(`M10 ${base + 1}H490`, '#a6afa0', 0.65), W, H, cls, 'The plants of the mix, once each: its arrangement has no reader'); }
function plainPlan(M, cls) { return svg(`<rect x="10" y="7" width="480" height="166" rx="3" fill="#fafbf8" stroke="#dce2d7" stroke-width=".7" stroke-dasharray="4 4"/><text x="250" y="94" text-anchor="middle" font-size="12" fill="#8a9485" data-noplan="">No plan sketch · this arrangement has no reader</text>`, 500, 180, cls, 'No plan sketch: the arrangement of this mix has no reader'); }
export function section(M, { cls = 'section', crown = false } = {}) {
  if (M.arr === 'points' || M.arr === 'row') return structuredSection(M, cls); if (M.arr === 'other') return plainSection(M, cls);
  const W = 500, H = 190, base = 170, n = 20, a = seq(M, n); if (!a.length) return svg('', W, H, cls);
  let klist = M.mode === 'drift' ? a : a.map((_, i) => a[(i * 7) % a.length]);
  if (new Set(klist).size !== new Set(a).size || klist.some((k) => klist.filter((x) => x === k).length !== a.filter((x) => x === k).length)) klist = a.map((k, i) => ({ k, r: Math.sin((i + 1) * 91.7) })).sort((x, y) => x.r - y.r).map((x) => x.k);
  let s = ''; const max = Math.max(...M.ps.map((p) => p.h));
  for (let i = 0; i < klist.length; i++) { const p = M.ps[klist[i]], x = 17 + i * (W - 34) / (klist.length - 1 || 1);
    let h = 32 + Math.sqrt(p.h / max) * 100 * (M.mode === 'veil' && p.f === 'Grass' ? 1.12 : 1); const w = 29 + (p.f === 'Tree' ? 46 : p.f === 'Shrub' ? 22 : p.f === 'Fern' ? 15 : 0);
    if (p.f === 'Groundcover') h = 23; const z = (i % 3 === 0 ? 1.04 : 0.92);
    s += `<g data-member="${esc(p.id)}">${glyph(p, x, base, w * z, h * z, i)}</g>`; }
  s += path(`M10 ${base + 1}H490`, '#a6afa0', 0.65);
  // GATE B · F05: a community written for ground under a tree crown is drawn under one: a trunk at the edge and the underside
  // of a crown over the planting, dashed, named as a diagram (the real crowns of the scope are shown beside the plan)
  if (crown) { const T = -54; s = `<g class="crownover" data-form-crown=""><path d="M472 ${base + 1}V${T + 30}" stroke="#6f7d68" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M500 ${T + 6}C430 ${T - 4} 300 ${T + 2} 190 ${T + 22}C150 ${T + 30} 120 ${T + 40} 104 ${T + 52}" stroke="#6f7d68" stroke-width="1.6" stroke-dasharray="6 4" fill="none"/><text x="112" y="${T + 72}" font-size="13" fill="#5f6b58">tree crown above · diagram</text></g>` + s;
    return `<svg xmlns="${NS}" class="${cls}" viewBox="0 ${T - 8} ${W} ${H - T + 8}" role="img" aria-label="Section study under a tree crown: concept form and proportion, not a scaled layout">${s}</svg>`; }
  return svg(s, W, H, cls, 'Section study: concept form and proportion, not a scaled layout');
}
export function plan(M, { cls = 'plan' } = {}) {
  if (M.arr === 'points' || M.arr === 'row') return structuredPlan(M, cls); if (M.arr === 'other') return plainPlan(M, cls);
  const W = 500, H = 180; let s = `<rect x="10" y="7" width="480" height="166" rx="3" fill="#fafbf8" stroke="#dce2d7" stroke-width=".7"/>`;
  const cols = 16, rows = 5, n = cols * rows, a = seq(M, n); if (!a.length) return svg(s, W, H, cls);
  const order = Array.from({ length: n }, (_, i) => i);
  if (M.mode === 'drift') order.sort((i, j) => ((i % cols) + Math.sin(Math.floor(i / cols)) * 2) - ((j % cols) + Math.sin(Math.floor(j / cols)) * 2));
  else if (M.mode === 'matrix') order.sort((i, j) => ((i * 37) % n) - ((j * 37) % n));
  else order.sort((i, j) => ((i * 19) % n) - ((j * 19) % n));
  const assign = []; order.forEach((idx, i) => { assign[idx] = a[Math.min(a.length - 1, Math.floor(i * a.length / n))]; });
  for (let i = 0; i < n; i++) { const p = M.ps[assign[i]], x = 27 + i % cols * 29.7 + Math.sin(i * 11) * 6, y = 24 + Math.floor(i / cols) * 33 + Math.cos(i * 3) * 6;
    s += `<g data-member="${esc(p.id)}">${glyph(p, x, y, p.f === 'Tree' ? 44 : p.f === 'Shrub' ? 37 : p.f === 'Fern' ? 33 : p.f === 'Groundcover' ? 26 : 29, 0, i, true)}</g>`; }
  return svg(s, W, H, cls, 'Plan swatch: a concept pattern, not positions or quantities');
}
// the proportion of the mix as one bar; a member whose share is not recorded is hatched, never drawn as a share
export function shareBarHtml(M, { selected = null } = {}) {
  return `<div class="bar mixbar">${M.ps.map((p) => `<i data-member="${esc(p.id)}" class="${selected === p.id ? 'sel' : ''}${p.shareKnown ? '' : ' unk'}" style="width:${p.pct}%;${p.shareKnown ? `background:${p.c}` : ''}" title="${esc(p.name)}: ${p.shareKnown ? p.pct + ' %' : 'share not recorded'}"></i>`).join('')}</div>`;
}
