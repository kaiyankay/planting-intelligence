// 02C · Spatial overlay: each bed polygon intersected with each environmental cell it meets.
// A fragment is the real intersection polygon; a cell cut by the bed outline counts with the area of its part
// inside the bed, never with its whole square and never by where its centre falls. No DOM, no rendering.
import { intersection, areaMP, bboxMP, MIN_PART_M2, areaTol } from './geomops.js';
import { cellId } from './cells.js';

// bedUV: MP of one bed in the mall frame. -> [{ cell, mpUV, areaM2 }] sorted by row, column.
// Each bed part is first cut into the 1 m rows it crosses, then each row strip into its cells.
export function bedFragments(grid, bedUV) {
  const s = grid.spec, acc = new Map();
  for (const poly of bedUV) {
    const bb = bboxMP([poly]), r0 = Math.max(0, Math.floor(bb[1] - s.v0)), r1 = Math.min(s.nv - 1, Math.floor(bb[3] - s.v0)), c0 = Math.max(0, Math.floor(bb[0] - s.u0)), c1 = Math.min(s.nu - 1, Math.floor(bb[2] - s.u0));
    for (let row = r0; row <= r1; row++) {
      const v = s.v0 + row, strip = intersection([poly], [[[[s.u0 + c0, v], [s.u0 + c1 + 1, v], [s.u0 + c1 + 1, v + 1], [s.u0 + c0, v + 1], [s.u0 + c0, v]]]]);
      if (!strip.length) continue; const sb = bboxMP(strip);
      for (let col = Math.max(c0, Math.floor(sb[0] - s.u0)); col <= Math.min(c1, Math.floor(sb[2] - s.u0)); col++) {
        const cell = grid.cells.get(cellId(col, row)); if (!cell) continue;                 // no plantable cell here: nothing of a bed can lie on it
        const part = intersection(strip, cell.mpUV), a = areaMP(part); if (!(a > MIN_PART_M2)) continue;      // a bed edge lying on a cell edge leaves no fragment in the neighbour
        const f = acc.get(cell.id); if (f) { f.mpUV.push(...part); f.areaM2 += a; } else acc.set(cell.id, { cell, mpUV: part, areaM2: a });
      }
    }
  }
  return [...acc.values()].sort((a, b) => a.cell.row - b.cell.row || a.cell.col - b.cell.col);
}

// area closure of an overlay: the fragments must add up to the bed
export function closure(bedAreaM2, fragments) { const sum = fragments.reduce((a, f) => a + f.areaM2, 0), tol = areaTol(bedAreaM2); return { bedAreaM2, fragmentAreaM2: sum, differenceM2: sum - bedAreaM2, toleranceM2: tol, closed: Math.abs(sum - bedAreaM2) <= tol }; }

// ---------------------------------------------------------------- area-weighted condition statistics of a set of pieces
export const STAT_NUMERIC = [['elevation', 'm'], ['slope', '%'], ['sunExposure', 'h/day'], ['soilPH', 'pH'], ['soilCharacteristics.effectiveDepthM', 'm'], ['proximity.path', 'm'], ['proximity.building', 'm'], ['proximity.treeCrown', 'm']];
export const STAT_CATEGORY = ['soilMoisture', 'soilCharacteristics.texture', 'soilCharacteristics.drainage'];
const r = (v, d = 3) => (v === null || v === undefined ? null : Math.round(v * 10 ** d) / 10 ** d);
// items: [{ areaM2, cell }]
export function conditionStats(grid, items) {
  const total = items.reduce((a, f) => a + f.areaM2, 0), out = { areaM2: r(total, 4), numeric: {}, category: {}, underCrownAreaM2: 0 };
  for (const [field, unit] of STAT_NUMERIC) {
    let w = 0, sum = 0, mn = Infinity, mx = -Infinity;
    for (const f of items) { const v = grid.value(f.cell, field); if (v === null || v === undefined || Number.isNaN(v)) continue; w += f.areaM2; sum += v * f.areaM2; if (v < mn) mn = v; if (v > mx) mx = v; }
    out.numeric[field] = { unit, mean: w ? r(sum / w) : null, min: w ? r(mn) : null, max: w ? r(mx) : null, knownAreaM2: r(w, 4), unknownAreaM2: r(total - w, 4), knownFraction: total ? r(w / total, 4) : 0 };
  }
  for (const field of STAT_CATEGORY) {
    const by = {}; let w = 0;
    for (const f of items) { const v = grid.value(f.cell, field); if (v === null || v === undefined || v === '') continue; w += f.areaM2; by[v] = (by[v] || 0) + f.areaM2; }
    for (const k of Object.keys(by)) by[k] = r(by[k], 4);
    out.category[field] = { valuesByAreaM2: by, knownAreaM2: r(w, 4), unknownAreaM2: r(total - w, 4), knownFraction: total ? r(w / total, 4) : 0 };
  }
  for (const f of items) if (f.cell.base.underCrownOf.length) out.underCrownAreaM2 += f.areaM2;
  out.underCrownAreaM2 = r(out.underCrownAreaM2, 4);
  return out;
}
