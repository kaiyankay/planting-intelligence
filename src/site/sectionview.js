// Section drawing (SVG) from the same site model: real ground profile, cut and projected objects.
// Nothing is drawn below the ground line except a thin hatch that marks "no subsurface data".
import { treeLobes } from './trees.js';
import { LINE, FILL, ACCENT } from './style.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs, parent, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e; };
const WIND = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const wind = (deg) => WIND[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
const SURF = { candidate: '#C6D6B4', lawn: '#DCE5D1', bed: '#C3D1B2', hardscape: '#E6E6E1', water: '#CADDE2', unclassified: '#F2F2EF' };
const SURF_LABEL = { candidate: 'candidate lawn', lawn: 'lawn', bed: 'planting bed', hardscape: 'paved', water: 'water', building: 'building', unclassified: 'unclassified', outside: 'outside model' };

// options: { ve = 1, depthM = 30, width, height, selectedIds }
// Phase 04 adds, all optional: plants [{ id, x, y, radiusM, heightM, ... }] with plantGlyph(q, cx, baseY, widthPx, heightPx, cut)
// -> SVG markup (the placed plants, projected like the trees: those the cut passes through in front, those behind it paler);
// zCapM (the drawing ends this far above the highest ground, so that low planting is readable under tall trees);
// bedRuns [{ s0, s1, label }] (where the cut crosses a planting bed of the design).
export function renderSection(svg, model, cut, options = {}) {
  while (svg.firstChild) svg.removeChild(svg.firstChild);
  const ve = options.ve || 1, P = model.profile(cut[0], cut[1], cut[2], cut[3], { depthM: options.depthM ?? 45 });
  if (!P) return null;
  const W = options.width || svg.clientWidth || 900, H = options.height || svg.clientHeight || 360, M = { l: 76, r: 26, t: 34, b: 44 };
  const zs = P.points.map((p) => p.z).filter((z) => z !== null), gMin = Math.min(...zs), gMax = Math.max(...zs);
  let zTop = gMax + 3;
  for (const r of P.runs) if (r.kind === 'building') zTop = Math.max(zTop, r.topZ + 1.5);
  for (const b of P.behind) zTop = Math.max(zTop, b.topZ + 1.5);
  for (const t of P.trees) if (t.heightM) zTop = Math.max(zTop, t.groundZ + t.heightM + 1.5);
  const capped = typeof options.zCapM === 'number' && zTop > gMax + options.zCapM; if (capped) zTop = gMax + options.zCapM;
  // the placed plants on this cut: s along it, offset to the left of it (the viewing direction), as for the trees
  const depth = options.depthM ?? 45, tx0 = (P.b[0] - P.a[0]) / P.lengthM, ty0 = (P.b[1] - P.a[1]) / P.lengthM, placed = [];
  for (const q of options.plants || []) { const rx = q.x - P.a[0], ry = q.y - P.a[1], s = rx * tx0 + ry * ty0, off = -rx * ty0 + ry * tx0, r = q.radiusM; if (s < -r || s > P.lengthM + r || off < -r || off > depth) continue; const gz = model.sampleZ(q.x, q.y); if (gz === null) continue; placed.push({ q, s, offset: off, cut: Math.abs(off) <= r, groundZ: gz }); }
  const zBot = gMin - 2.2 / ve;
  const k = Math.min((W - M.l - M.r) / P.lengthM, (H - M.t - M.b) / ((zTop - zBot) * ve));      // px per metre, horizontal
  const dw = P.lengthM * k, dh = (zTop - zBot) * ve * k, ox = M.l + (W - M.l - M.r - dw) / 2, oy = M.t + (H - M.t - M.b - dh) / 2 + dh;
  const X = (s) => ox + s * k, Y = (z) => oy - (z - zBot) * ve * k;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H);
  const defs = el('defs', {}, svg);
  if (capped) { const cp = el('clipPath', { id: 'sx-clip' }, defs); el('rect', { x: 0, y: Y(zTop), width: W, height: H - Y(zTop) }, cp); }
  const pat = (id, color, gap) => { const p = el('pattern', { id, width: gap, height: gap, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs); el('line', { x1: 0, y1: 0, x2: 0, y2: gap, stroke: color, 'stroke-width': 0.8 }, p); };
  pat('sx-ground', '#B9BDB3', 5); pat('sx-cut', '#C9CCC4', 4);
  const gp = P.points.filter((p) => p.z !== null);
  const clip = capped ? { 'clip-path': 'url(#sx-clip)' } : {};
  const gBack = el('g', { class: 'sx-back', ...clip }, svg), gTreeB = el('g', clip, svg), gCut = el('g', clip, svg), gPlantB = el('g', { class: 'sx-plants-behind' }, svg), gGround = el('g', {}, svg), gTreeF = el('g', clip, svg), gPlantF = el('g', { class: 'sx-plants' }, svg), gAnn = el('g', { class: 'sx-ann' }, svg);
  const sel = new Set(options.selectedIds || []);

  // projected buildings behind the cut: elevation outlines, far ones first
  for (const b of [...P.behind].sort((a, c) => c.offset - a.offset)) {
    const x0 = X(b.s0), x1 = X(b.s1); if (x1 - x0 < 1) continue;
    const zg = Math.min(model.sampleZ(...ptAt(P, b.s0)) ?? b.baseZ, model.sampleZ(...ptAt(P, b.s1)) ?? b.baseZ, b.baseZ);
    el('rect', { x: x0, y: Y(b.topZ), width: x1 - x0, height: Y(zg) - Y(b.topZ), fill: '#FFFFFF', stroke: '#B4B8B0', 'stroke-width': 0.7 }, gBack);
  }
  // trees: lobes projected on the cut plane; strokes first, then fills, so only the outer outline remains
  const drawTree = (t, parent, front) => {
    if (!t.heightM || !t.crownRadiusM) return;
    const rec = model.byId.get(t.id), L = treeLobes(rec); if (!L) return;
    const g = el('g', { 'data-id': t.id, opacity: front ? 1 : 0.55 }, parent), tx = P.b[0] - P.a[0], ty = P.b[1] - P.a[1], len = P.lengthM;
    const S = (x, y) => ((x - P.a[0]) * tx + (y - P.a[1]) * ty) / len;
    const stroke = front ? '#6B7862' : '#9AA592', sw = front ? 1.9 : 1.5, fill = rec.leafHabit.value === 'evergreen' ? FILL.crownEvergreen : FILL.crown;
    el('line', { x1: X(t.s), y1: Y(t.groundZ), x2: X(t.s), y2: Y(t.groundZ + L.cb + (rec.form === 'conifer' ? 0 : L.ch * 0.3)), stroke: front ? LINE.trunk[1] : '#A3AC9B', 'stroke-width': front ? 1.2 : 0.9 }, g);
    const shapes = L.lobes.map((l) => (l.cone ? { d: `M${X(S(l.x, l.y) - l.r)},${Y(l.z0)} L${X(S(l.x, l.y))},${Y(l.z0 + l.hgt)} L${X(S(l.x, l.y) + l.r)},${Y(l.z0)} Z` } : { cx: X(S(l.x, l.y)), cy: Y(l.z), rx: l.r * k, ry: l.ry * ve * k }));
    for (const pass of [0, 1]) for (const s of shapes) {
      const a = pass ? { fill, stroke: 'none' } : { fill: 'none', stroke, 'stroke-width': sw, 'stroke-linejoin': 'round' };
      if (s.d) el('path', { d: s.d, ...a }, g); else el('ellipse', { cx: s.cx, cy: s.cy, rx: s.rx, ry: s.ry, ...a }, g);
    }
  };
  for (const t of P.trees.filter((t) => !t.cut).sort((a, b) => b.offset - a.offset)) drawTree(t, gTreeB, false);
  // cut buildings
  for (const r of P.runs) if (r.kind === 'building') {
    const x0 = X(r.s0), x1 = X(Math.min(P.lengthM, r.s1 + P.stepM)), z0 = Math.min(...gp.filter((p) => p.s >= r.s0 - 1e-6 && p.s <= r.s1 + P.stepM).map((p) => p.z), r.baseZ) - 0.3;
    el('rect', { x: x0, y: Y(r.topZ), width: x1 - x0, height: Y(z0) - Y(r.topZ), fill: '#FFFFFF', stroke: 'none' }, gCut);
    el('rect', { x: x0, y: Y(r.topZ), width: x1 - x0, height: Y(z0) - Y(r.topZ), fill: 'url(#sx-cut)', stroke: LINE.bldMain[1], 'stroke-width': 1.2 }, gCut);
  }
  // ground: surface strip, thin "no data" band, profile line
  for (const r of P.runs) {
    if (r.kind === 'building' || r.kind === 'outside') continue;
    const seg = gp.filter((p) => p.s >= r.s0 - 1e-6 && p.s <= r.s1 + P.stepM + 1e-6); if (seg.length < 2) continue;
    const top = seg.map((p) => `${X(p.s).toFixed(1)},${(Y(p.z) + 1).toFixed(1)}`), bot = seg.slice().reverse().map((p) => `${X(p.s).toFixed(1)},${(Y(p.z) + 5).toFixed(1)}`);
    el('polygon', { points: top.concat(bot).join(' '), fill: sel.has(r.id) ? ACCENT : SURF[r.kind] || '#EEE', 'fill-opacity': sel.has(r.id) ? 0.75 : 1 }, gGround);
  }
  const band = 15;
  // everything below the ground line is masked: projected objects never continue underground
  el('polygon', { points: gp.map((p) => `${X(p.s).toFixed(1)},${Y(p.z).toFixed(1)}`).concat([`${X(P.lengthM)},${H}`, `${X(0)},${H}`]).join(' '), fill: '#FFFFFF' }, gGround);
  gGround.insertBefore(gGround.lastChild, gGround.firstChild);
  el('polygon', { points: gp.map((p) => `${X(p.s).toFixed(1)},${(Y(p.z) + 5).toFixed(1)}`).concat(gp.slice().reverse().map((p) => `${X(p.s).toFixed(1)},${(Y(p.z) + 5 + band).toFixed(1)}`)).join(' '), fill: 'url(#sx-ground)' }, gGround);
  // ground line: drawn where the cut meets open ground; under a building the bare-earth model is only interpolated
  for (const r of P.runs) { if (r.kind === 'building' || r.kind === 'outside') continue; const seg = gp.filter((p) => p.s >= r.s0 - P.stepM - 1e-6 && p.s <= r.s1 + P.stepM + 1e-6); if (seg.length > 1) el('polyline', { points: seg.map((p) => `${X(p.s).toFixed(1)},${Y(p.z).toFixed(1)}`).join(' '), fill: 'none', stroke: LINE.context[1], 'stroke-width': 1.35, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, gGround); }
  for (const r of P.runs) if (r.kind === 'building') { const seg = gp.filter((p) => p.s >= r.s0 - 1e-6 && p.s <= r.s1 + P.stepM + 1e-6); if (seg.length > 1) el('polyline', { points: seg.map((p) => `${X(p.s).toFixed(1)},${Y(p.z).toFixed(1)}`).join(' '), fill: 'none', stroke: '#A9ADA4', 'stroke-width': 0.8, 'stroke-dasharray': '3 3' }, gGround); }
  for (const t of P.trees.filter((t) => t.cut).sort((a, b) => b.offset - a.offset)) drawTree(t, gTreeF, true);
  // placed plants, far ones first; each at its real radius and, where the mix records one, its real height
  if (placed.length && options.plantGlyph) for (const e of placed.sort((a, b) => b.offset - a.offset)) { const g = el('g', { 'data-plant': e.q.id, 'data-cut': e.cut ? '1' : '0', opacity: e.cut ? 1 : 0.5 }, e.cut ? gPlantF : gPlantB); g.innerHTML = options.plantGlyph(e.q, X(e.s), Y(e.groundZ), 2 * e.q.radiusM * k, k * ve, e.cut); }
  for (const r of options.bedRuns || []) { const x0 = X(Math.max(0, r.s0)), x1 = X(Math.min(P.lengthM, r.s1)), yb = M.t + 14; if (x1 - x0 < 4) continue; el('path', { d: `M${x0},${yb + 5} v-5 H${x1} v5`, fill: 'none', stroke: '#7d9474', 'stroke-width': 0.9 }, gAnn); if (x1 - x0 > 40) el('text', { x: (x0 + x1) / 2, y: yb - 5, 'font-size': 10, fill: '#51774b', 'text-anchor': 'middle' }, gAnn, r.label); }

  // annotation: elevation axis, scale, ends, notes
  const txt = (x, y, s, a = {}) => el('text', { x, y, 'font-size': 10, fill: '#6A6E66', ...a }, gAnn, s);
  const zStep = (zTop - zBot) * ve * k > 260 ? (zTop - zBot > 24 ? 5 : 1) : zTop - zBot > 24 ? 10 : 2;
  el('line', { x1: ox - 10, y1: Y(zBot), x2: ox - 10, y2: Y(zTop), stroke: '#9CA097', 'stroke-width': 0.7 }, gAnn);
  for (let z = Math.ceil(zBot / zStep) * zStep; z <= zTop; z += zStep) { el('line', { x1: ox - 14, y1: Y(z), x2: ox - 10, y2: Y(z), stroke: '#9CA097', 'stroke-width': 0.7 }, gAnn); txt(ox - 17, Y(z) + 3.5, String(z), { 'text-anchor': 'end' }); }
  txt(Math.max(4, ox - 62), Y(zTop) - 8, `m ${P.datum}`, { 'font-size': 9.5 });
  const bar = [5, 10, 20, 50].find((b) => b * k > 60) || 50, by = H - 16, bx = ox + dw - bar * k;
  el('path', { d: `M${bx},${by - 4} V${by} H${bx + bar * k} V${by - 4} M${bx + (bar * k) / 2},${by - 3} V${by}`, fill: 'none', stroke: LINE.scale[1], 'stroke-width': 1 }, gAnn);
  txt(bx, by - 8, '0'); txt(bx + bar * k, by - 8, `${bar} m`, { 'text-anchor': 'end' });
  txt(ox, M.t - 12, 'A', { 'font-weight': 600, fill: ACCENT, 'font-size': 12 }); txt(ox + dw, M.t - 12, 'A′', { 'font-weight': 600, fill: ACCENT, 'font-size': 12, 'text-anchor': 'end' });
  txt(ox + dw / 2, M.t - 12, `cut bearing ${P.bearingDeg.toFixed(0)}° · looking ${wind(P.lookingDeg)} · ${P.lengthM.toFixed(1)} m · vertical ${ve === 1 ? '1 : 1' : ve + '× (display only)'}`, { 'text-anchor': 'middle' });
  txt(ox, by, W < 620 ? 'hatch: no subsurface data' : 'hatch below the line: no soil-depth, root or utility data (not drawn)', { 'font-size': 9.5, fill: '#8B8F87' });
  for (const r of P.runs) if (r.kind === 'building' && X(r.s1) - X(r.s0) > 46) txt((X(r.s0) + X(r.s1)) / 2, Y(r.topZ) - 5, `${model.byId.get(r.id).shortName || model.byId.get(r.id).name} · ${r.heightM.toFixed(1)} m`, { 'text-anchor': 'middle', 'font-size': 9.5 });
  const hair = el('line', { x1: 0, y1: M.t, x2: 0, y2: oy + 22, stroke: ACCENT, 'stroke-width': 0.8, visibility: 'hidden' }, gAnn);
  const api = {
    profile: P, pxPerM: k, ve, plants: placed.map((e) => ({ id: e.q.id, s: e.s, offset: e.offset, cut: e.cut, groundZ: e.groundZ })), capped,
    at(clientX) { // read-out under the pointer: names go to the corner, not into the drawing
      const r = svg.getBoundingClientRect(), s = ((clientX - r.left) * (W / r.width) - ox) / k;
      if (s < 0 || s > P.lengthM) { hair.setAttribute('visibility', 'hidden'); return null; }
      const p = P.points[Math.min(P.points.length - 1, Math.round(s / P.stepM))], run = P.runs.find((q) => s >= q.s0 - 1e-6 && s <= q.s1 + P.stepM);
      hair.setAttribute('x1', X(s)); hair.setAttribute('x2', X(s)); hair.setAttribute('visibility', 'visible');
      return { s, x: p.x, y: p.y, z: p.z, kind: run ? run.kind : null, label: run ? SURF_LABEL[run.kind] : '', id: run ? run.id : null };
    },
    leave() { hair.setAttribute('visibility', 'hidden'); },
  };
  return api;
}
function ptAt(P, s) { const p = P.points[Math.max(0, Math.min(P.points.length - 1, Math.round(s / P.stepM)))]; return [p.x, p.y]; }
