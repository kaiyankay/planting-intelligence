// R3.3 · WHAT A PLACEMENT WOULD COME TO, BEFORE IT IS PLACED.
//
// A reading aid for the designer: about how many plants, how dense, how far apart and how much of the ground, from the values
// on the screen. Nothing is placed and nothing is solved; the placement itself gives the real numbers afterwards.
//
//   area     the canopy is one plane and everything under it another (rule L-1: shrubs, herbs and groundcover stand apart
//            from each other, under a crown they may stand). The plants of one plane share its ground. This engine's fills end near three quarters of the ground
//            covered by the discs of a layer (FILL_COVER, measured on its own results: discs do not tile). Counts follow the
//            mix: a ground share ÷ the plant's footprint (pi r²), kept in ratio across the layers.
//   pattern  one plant per lattice point: area ÷ spacing² (÷ 0.866 on a triangular lattice)
//   row      one plant per pitch along the line: length ÷ the mean centre distance
//
// members: [{ id, name, spreadM (full width, or null), spacingM (centre to centre, or null = plants touch), share (relative
//             count weight or ground share), cover (the share is a ground share), layer }]
import { isNum, r4, LAYERS } from './geometry.js';

export const FILL_COVER = 0.75;
export const DENSE_PER_M2 = 30;
export const ESTIMATE_NOTE = 'An estimate from the values above; the placement itself gives the count.';

export function estimatePlacement({ kind, areaM2 = null, lengthM = null, members = [], packingRatio = 1, gridM = null, layout = 'square' }) {
  const live = members.filter((m) => isNum(m.share) && m.share > 0), missing = live.filter((m) => !(isNum(m.spreadM) && m.spreadM > 0)).map((m) => m.id);
  const out = { kind, ok: false, missing, count: null, perM2: null, byMember: [], layers: [], dense: false, note: ESTIMATE_NOTE };
  if (!live.length) return out;
  const pitch = (m) => (isNum(m.spacingM) && m.spacingM > 0 ? m.spacingM : m.spreadM), foot = (m) => Math.PI * (pitch(m) / 2) ** 2, disc = (m) => Math.PI * (m.spreadM / 2) ** 2;
  if (kind === 'points') { if (!(isNum(gridM) && gridM > 0) || !(areaM2 > 0)) return out; const n = areaM2 / (gridM * gridM * (layout === 'triangular' ? 0.866 : 1)), tot = live.reduce((a, m) => a + m.share, 0);
    out.byMember = live.map((m) => ({ id: m.id, count: Math.round((n * m.share) / tot), spacingM: gridM })); out.count = Math.round(n); out.perM2 = r4(n / areaM2); out.spacingM = gridM; out.ok = true;
    if (!missing.length) { const c = live.reduce((a, m) => a + ((n * m.share) / tot) * disc(m), 0) / areaM2; out.layers = [{ layer: 'all', coverShare: r4(Math.min(1.5, c)) }]; out.overlap = live.some((m) => m.spreadM > gridM + 1e-9); }
    out.dense = out.perM2 > DENSE_PER_M2; return out; }
  if (missing.length) return out;
  if (kind === 'row') { if (!(lengthM > 0)) return out; const tot = live.reduce((a, m) => a + m.share, 0), mean = live.reduce((a, m) => a + (m.share / tot) * pitch(m), 0), n = Math.floor(lengthM / mean) + 1;
    out.byMember = live.map((m) => ({ id: m.id, count: Math.round((n * m.share) / tot), spacingM: r4(pitch(m)) })); out.count = n; out.perM = r4(n / lengthM); out.spacingM = r4(mean); out.ok = true; return out; }
  if (!(areaM2 > 0)) return out;
  // relative COUNT weight of each member: a ground share over the footprint, or the count weight as it is
  const w = live.map((m) => (m.cover ? m.share / disc(m) : m.share)), cap = FILL_COVER * packingRatio * areaM2, groups = new Map();
  live.forEach((m, i) => { const L = m.layer ? (m.layer === 'canopy' ? 'canopy' : 'under') : 'unlayered', g = groups.get(L) || groups.set(L, []).get(L); g.push(i); });
  // every layer could hold N_L plants of its own; the mix keeps the ratio between layers, so the layer that fills first sets the scale
  let scale = Infinity; for (const idx of groups.values()) { const wl = idx.reduce((a, i) => a + w[i], 0), mean = idx.reduce((a, i) => a + (w[i] / wl) * foot(live[i]), 0), nl = cap / mean; scale = Math.min(scale, nl / wl); }
  // plants with no layer share one plane with everything: then the whole mix is one plane
  if (groups.has('unlayered') && groups.size > 1) { const wl = w.reduce((a, b) => a + b, 0), mean = live.reduce((a, m, i) => a + (w[i] / wl) * foot(m), 0); scale = cap / mean / wl; }
  const counts = w.map((x) => x * scale), n = counts.reduce((a, b) => a + b, 0);
  out.byMember = live.map((m, i) => ({ id: m.id, count: Math.max(counts[i] >= 0.5 ? 1 : 0, Math.round(counts[i])), spacingM: r4(pitch(m)), perM2: r4(counts[i] / areaM2) }));
  out.count = out.byMember.reduce((a, b) => a + b.count, 0); out.perM2 = r4(n / areaM2);
  out.layers = [...LAYERS, 'unlayered'].map((L) => ({ layer: L, idx: live.map((m, i) => i).filter((i) => (live[i].layer || 'unlayered') === L) })).filter((x) => x.idx.length).map((x) => ({ layer: x.layer, coverShare: r4(x.idx.reduce((a, i) => a + counts[i] * disc(live[i]), 0) / areaM2) }));
  out.dense = out.perM2 > DENSE_PER_M2; out.ok = true; return out;
}
