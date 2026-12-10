// Phase 03–05 · COMMUNITY PLAN: one way of drawing a planted community as a landscape planting plan, shared by every stage.
//
// It reads plant instances and nothing else: the concept sample of a recipe (03 Discover / Customize / My Palette) or the
// placed plants of a composition (04, 05, export). It never places, moves or counts a plant of its own.
//
//   groupInstances(plants)   neighbouring plants of one species -> groups. Two plants are neighbours when their crowns touch
//                            (centre distance <= touch × the sum of their radii); a group is what is connected that way.
//                            Where the solver wrote a cluster id it is used instead. Every instance is in exactly one group,
//                            so the counts of the groups of a species add up to the schedule.
//   communityMarkup(G, o)    the drawing, as SVG markup in metres (x east, y north, drawn with y down): a group of `minGroup`
//                            plants or more is one outlined drift with the plant's short name and its real count; smaller
//                            ones stay single crowns ("scattered"). Layers are drawn in order (ground, herb, shrub), a canopy
//                            is an outline over what stands under it. Nothing is filled where no plant stands.
//   legendOf(G)              species · groups · plants, for the legend and for checking against the schedule.
//
// A drift is drawn as the union of the crowns of its plants (slightly swollen so that touching crowns read as one shape):
// the outline is never wider than the plants themselves, and the caller clips it to the real boundary.

const LAYER_ORDER = { ground: 0, herb: 1, shrub: 2, canopy: 3 };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n2 = (v) => Math.round(v * 100) / 100;

// "Achillea millefolium" -> { a: 'Ach', b: 'millef.' }; a common name only -> its first letters
export function abbrev(latin, common) {
  const t = String(latin || '').replace(/['‘’"].*$/, '').replace(/\b(spp?|var|subsp|x|×)\.?\b/g, ' ').trim().split(/\s+/).filter(Boolean);
  const cv = (String(latin || '').match(/['‘]([^'’]+)['’]/) || [])[1] || null;
  if (t.length && /^[A-Z]/.test(t[0])) { const sp = cv || t[1] || ''; return { a: t[0].slice(0, 3), b: sp ? (sp.length > 7 ? sp.slice(0, 6) + '.' : sp) : '' }; }
  const w = String(common || latin || '?').trim().split(/\s+/); return { a: w[0].slice(0, 3), b: w[1] ? (w[1].length > 7 ? w[1].slice(0, 6) + '.' : w[1]) : '' };
}

// plants: [{ id, plantId, x, y, radiusM, layer?, clusterId?, memberId?, role? }] -> { groups, byPlant, total, basis }
export function groupInstances(plants, { touch = 1.12, slack = 0.04 } = {}) {
  const P = plants.filter((q) => q && Number.isFinite(q.x) && Number.isFinite(q.y)), n = P.length, parent = new Int32Array(n).map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; }, join = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[b] = a; };
  let clustered = 0; const byCluster = new Map();
  let rmax = 0.05; for (const q of P) rmax = Math.max(rmax, q.radiusM || 0.05);
  const cell = Math.max(0.2, rmax * 2 * touch + slack), grid = new Map(), key = (ix, iy) => ix * 73856093 ^ iy * 19349663;
  P.forEach((q, i) => {
    if (q.clusterId !== undefined && q.clusterId !== null) { clustered++; const k = q.plantId + '|' + q.clusterId; if (byCluster.has(k)) join(byCluster.get(k), i); else byCluster.set(k, i); return; }
    const ix = Math.floor(q.x / cell), iy = Math.floor(q.y / cell), ri = q.radiusM || 0.05;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const L = grid.get(key(ix + dx, iy + dy)); if (!L) continue; for (const j of L) { const o = P[j]; if (o.plantId !== q.plantId) continue; const d = touch * (ri + (o.radiusM || 0.05)) + slack; if ((o.x - q.x) ** 2 + (o.y - q.y) ** 2 <= d * d) join(i, j); } }
    const k = key(ix, iy); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
  });
  const G = new Map(); P.forEach((q, i) => { const r = find(i); if (!G.has(r)) G.set(r, { plantId: q.plantId, name: q.name || q.plantId, layer: q.layer || 'herb', members: [] }); G.get(r).members.push(q); });
  const groups = [...G.values()].map((g, i) => { let sx = 0, sy = 0, a = 0; for (const q of g.members) { sx += q.x; sy += q.y; a += Math.PI * (q.radiusM || 0.05) ** 2; } const cx = sx / g.members.length, cy = sy / g.members.length; let at = g.members[0], best = Infinity; for (const q of g.members) { const d = (q.x - cx) ** 2 + (q.y - cy) ** 2; if (d < best) { best = d; at = q; } }
    return { id: 'g' + i, plantId: g.plantId, name: g.name, layer: g.layer, count: g.members.length, ids: g.members.map((q) => q.id), members: g.members, crownM2: n2(a), label: { x: at.x, y: at.y } }; });
  groups.sort((a, b) => (LAYER_ORDER[a.layer] ?? 1) - (LAYER_ORDER[b.layer] ?? 1) || b.count - a.count);
  const byPlant = new Map(); for (const g of groups) { if (!byPlant.has(g.plantId)) byPlant.set(g.plantId, { plantId: g.plantId, name: g.name, layer: g.layer, plants: 0, groups: 0, largest: 0 }); const s = byPlant.get(g.plantId); s.plants += g.count; s.groups++; s.largest = Math.max(s.largest, g.count); }
  return { groups, byPlant, total: n, basis: clustered === n && n ? 'solver clusters' : clustered ? 'solver clusters where written, touching crowns elsewhere' : 'touching crowns of one species' };
}

export function legendOf(G, { minGroup = 3 } = {}) {
  return [...G.byPlant.values()].map((s) => { const gs = G.groups.filter((g) => g.plantId === s.plantId), drifts = gs.filter((g) => g.count >= minGroup); return { ...s, drifts: drifts.length, inDrifts: drifts.reduce((t, g) => t + g.count, 0), scattered: s.plants - drifts.reduce((t, g) => t + g.count, 0) }; }).sort((a, b) => b.plants - a.plants);
}

// a quiet tint of a plant colour on paper, and the line that goes with it
const hex = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '')); if (!m) return [159, 179, 143]; const v = parseInt(m[1], 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; };
const mix = (c, t, k) => '#' + c.map((v, i) => Math.round(v + (t[i] - v) * k).toString(16).padStart(2, '0')).join('');
export const tintOf = (color) => ({ fill: mix(hex(color), [255, 255, 255], 0.62), line: mix(hex(color), [60, 66, 58], 0.45), mark: mix(hex(color), [60, 66, 58], 0.18) });

const TEXTURES = ['dots', 'hatch', 'cross', 'rings', 'ticks', 'back'];
function patternDef(id, kind, col, s) {
  const w = n2(s), h = n2(s / 2), sw = n2(s * 0.07), at = `id="${id}" patternUnits="userSpaceOnUse" width="${w}" height="${w}"`;
  if (kind === 'dots') return `<pattern ${at}><circle cx="${h}" cy="${h}" r="${n2(s * 0.09)}" fill="${col}"/></pattern>`;
  if (kind === 'hatch') return `<pattern ${at} patternTransform="rotate(38)"><path d="M0 ${h}H${w}" stroke="${col}" stroke-width="${sw}"/></pattern>`;
  if (kind === 'back') return `<pattern ${at} patternTransform="rotate(-38)"><path d="M0 ${h}H${w}" stroke="${col}" stroke-width="${sw}"/></pattern>`;
  if (kind === 'cross') return `<pattern ${at}><path d="M${n2(h - s * 0.16)} ${h}H${n2(h + s * 0.16)}M${h} ${n2(h - s * 0.16)}V${n2(h + s * 0.16)}" stroke="${col}" stroke-width="${sw}"/></pattern>`;
  if (kind === 'rings') return `<pattern ${at}><circle cx="${h}" cy="${h}" r="${n2(s * 0.2)}" fill="none" stroke="${col}" stroke-width="${sw}"/></pattern>`;
  return `<pattern ${at}><path d="M${n2(h - s * 0.14)} ${n2(h + s * 0.14)}L${n2(h + s * 0.14)} ${n2(h - s * 0.14)}" stroke="${col}" stroke-width="${sw}"/></pattern>`;
}

// G: groupInstances(...) · o: { colorOf(plantId) -> '#rrggbb', nameOf(plantId) -> { common, latin }, uid, fontM, lineM, minGroup, swell,
//      labels: true, texture: true, clip: 'M…Z' in drawing coordinates (y already down), focus: plantId | null, dimmed: Set(plantId) }
// -> { defs, body, legend, shown: { drifts, labelled } }   (drawing coordinates: x = east, y = -north)
// focus: one plant id, or a Set of them (a role, a line of the knowledge graph); the others are drawn back
const offOf = (f, id) => !!f && (f instanceof Set ? f.size > 0 && !f.has(id) : f !== id);
export function communityMarkup(G, o = {}) {
  const uid = o.uid || 'cp', minGroup = o.minGroup || 3, swell = o.swell ?? 1.08, font = o.fontM || 0.34, lw = o.lineM || font * 0.09, tex = o.texture !== false, species = [...G.byPlant.keys()];
  const col = new Map(species.map((id) => [id, tintOf(o.colorOf ? o.colorOf(id) : null)])), ab = new Map(species.map((id) => { const nm = o.nameOf ? o.nameOf(id) || {} : {}; return [id, abbrev(nm.latin, nm.common || (G.byPlant.get(id) || {}).name)]; }));
  const order = new Map(legendOf(G, { minGroup }).map((s, i) => [s.plantId, i]));
  let defs = ''; if (tex) for (const id of species) defs += patternDef(`${uid}-t${order.get(id)}`, TEXTURES[order.get(id) % TEXTURES.length], col.get(id).mark, Math.max(font * 0.75, 0.12));
  if (o.clip) defs += `<clipPath id="${uid}-clip"><path d="${o.clip}"/></clipPath>`;
  const circ = (q, k, extra) => `<circle cx="${n2(q.x)}" cy="${n2(-q.y)}" r="${n2((q.radiusM || 0.05) * k)}" ${extra}/>`;
  let body = '', labels = '', drifts = 0, labelled = 0; const boxes = [];
  for (const g of G.groups) {
    const c = col.get(g.plantId), cls = `cg${offOf(o.focus, g.plantId) ? ' off' : ''}`, at = `class="${cls}" data-plant="${esc(g.plantId)}" data-group="${g.id}" data-n="${g.count}"`;
    if (g.layer === 'canopy') { body += `<g ${at}>${g.members.map((q) => circ(q, 1, `fill="none" stroke="${c.line}" stroke-width="${n2(lw * 1.5)}" stroke-dasharray="${n2(lw * 6)} ${n2(lw * 3)}"`) + `<circle cx="${n2(q.x)}" cy="${n2(-q.y)}" r="${n2(lw * 2.2)}" fill="${c.line}"/>`).join('')}</g>`; }
    else if (g.count >= minGroup) { drifts++; body += `<g ${at}><g stroke="${c.line}" stroke-width="${n2(lw * 2)}" fill="${c.line}">${g.members.map((q) => circ(q, swell, '')).join('')}</g><g fill="${c.fill}">${g.members.map((q) => circ(q, swell, '')).join('')}</g>${tex ? `<g fill="url(#${uid}-t${order.get(g.plantId)})">${g.members.map((q) => circ(q, swell, '')).join('')}</g>` : ''}</g>`; }
    else body += `<g ${at}>${g.members.map((q) => circ(q, 1, `fill="${c.fill}" stroke="${c.line}" stroke-width="${n2(lw)}"`)).join('')}</g>`;
    if (o.labels === false || (g.count < minGroup && g.layer !== 'canopy')) continue;
    const a = ab.get(g.plantId), w = Math.max(a.a.length + String(g.count).length + 1, a.b.length) * font * 0.56, h = font * (a.b ? 2.05 : 1.1), x = g.label.x, y = -g.label.y, box = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
    if (boxes.some((b) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) continue; boxes.push(box); labelled++;
    labels += `<g class="cl${offOf(o.focus, g.plantId) ? ' off' : ''}" data-plant="${esc(g.plantId)}" data-group="${g.id}"><text x="${n2(x)}" y="${n2(y - (a.b ? font * 0.12 : -font * 0.34))}" text-anchor="middle" font-size="${n2(font)}" font-weight="600">${esc(a.a)} <tspan class="cn" font-weight="500" font-size="${n2(font * 0.82)}">${g.count}</tspan></text>${a.b ? `<text x="${n2(x)}" y="${n2(y + font * 0.72)}" text-anchor="middle" font-size="${n2(font * 0.74)}" font-style="italic">${esc(a.b)}</text>` : ''}</g>`;
  }
  const wrap = (s) => (o.clip ? `<g clip-path="url(#${uid}-clip)">${s}</g>` : s);
  const legend = legendOf(G, { minGroup }).map((s) => ({ ...s, abbr: ab.get(s.plantId), tint: col.get(s.plantId), texture: tex ? TEXTURES[order.get(s.plantId) % TEXTURES.length] : null, pattern: `${uid}-t${order.get(s.plantId)}` }));
  return { defs, body: wrap(body) + `<g class="cls" paint-order="stroke" stroke="#fff" stroke-width="${n2(font * 0.22)}" stroke-linejoin="round" fill="#3B3F38">${labels}</g>`, legend, shown: { drifts, labelled, groups: G.groups.length } };
}

// a whole drawing for a sample or an export: plants + optional outline rings [[ [x,y], … ], …] (metres) -> an <svg> string
export function communitySvg(plants, o = {}) {
  const G = o.groups || groupInstances(plants), rings = o.rings || [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const see = (x, y, r = 0) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
  for (const r of rings) for (const p of r) see(p[0], p[1]); if (!rings.length) for (const q of plants) see(q.x, q.y, q.radiusM || 0.05); if (!Number.isFinite(x0)) { x0 = y0 = 0; x1 = y1 = 1; }
  const pad = o.padM ?? Math.max(x1 - x0, y1 - y0) * 0.03, W = x1 - x0 + pad * 2, H = y1 - y0 + pad * 2, font = o.fontM || Math.max(0.16, Math.min(0.5, Math.max(W, H) / 46));
  const d = rings.map((r) => 'M' + r.map((p) => `${n2(p[0])} ${n2(-p[1])}`).join('L') + 'Z').join(''), M = communityMarkup(G, { ...o, fontM: font, clip: o.clipToRings !== false && d ? d : null });
  const outline = d ? `<path d="${d}" fill="${o.ground || '#fbfbf8'}" stroke="none"/>` : '', edge = d ? `<path d="${d}" fill="none" stroke="${o.edge || '#7d8577'}" stroke-width="${n2(font * 0.1)}" stroke-linejoin="round"/>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="cplan" viewBox="${n2(x0 - pad)} ${n2(-y1 - pad)} ${n2(W)} ${n2(H)}" preserveAspectRatio="xMidYMid meet" font-family="Instrument Sans, -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif"${o.attrs ? ' ' + o.attrs : ''}><defs>${M.defs}</defs>${outline}${M.body}${edge}${o.extra || ''}</svg>`;
  return { svg, legend: M.legend, groups: G, shown: M.shown, box: { x0: x0 - pad, y0: y0 - pad, w: W, h: H }, fontM: font };
}
