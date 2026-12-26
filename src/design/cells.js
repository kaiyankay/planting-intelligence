// 02A · Environmental cells: the fixed 1 m sampling grid of the site model, clipped to the plantable framework,
// and the rule that names groups of cells with like conditions. No DOM, no rendering.
//
// A cell is a unit of calculation. It is not a plant position and not a planting bed.
// The grid is the 1 m mall-aligned lattice the site model already stores its sun analysis on (and returns
// from field()): same origin, same axes, same indices. Cell ids come from the site-wide column and row, so
// they never change with the working extent.
import { toMP, fromMP, mapMP, areaMP, polyArea, intersection, unionMany, labelPoint, pointInMP, bboxMP, MIN_PART_M2, hash8 } from './geomops.js';

export const CELL_M = 1;
export const cellId = (col, row) => `c.${col}.${row}`;
const r6 = (v) => Math.round(v * 1e6) / 1e6;

export class EnvGrid {
  constructor(model) {
    this.m = model;
    const L = model.sun.storage.lattice, c = model.ctxUV;
    if (L.cellM !== CELL_M || L.u0 !== c[0] || L.v0 !== c[1] || L.nu !== Math.round(c[2] - c[0]) || L.nv !== Math.round(c[3] - c[1])) throw new Error('the 1 m analysis lattice of the site model is not the context lattice');
    const ax = model.doc.georef.mallAxis, V = model.doc.site;
    this.spec = {
      id: 'grid.mall-axis.1m', cellM: CELL_M, frame: 'mallAxis uv (u along Main Mall, v to its left), metres', u0: L.u0, v0: L.v0, nu: L.nu, nv: L.nv,
      axisOriginXY: ax.origin, axisDirXY: ax.dir, bearingGridDeg: ax.bearingGridDeg,
      cellIdFormat: 'c.<col>.<row>; col counts along u from u0, row along v from v0; cell (col, row) covers u0 + col … + 1, v0 + row … + 1',
      sameLatticeAs: ['site.field() at 1 m', 'environment.sunExposure.storage.lattice'],
      clippedTo: 'candidatePlantable (the plantable framework); a cell keeps the polygon and area of its part inside it',
    };
    this.version = 'grid.' + hash8(JSON.stringify([L.u0, L.v0, L.nu, L.nv, CELL_M, ax.origin, ax.dir, V.geometryVersion]));
    this.cells = new Map(); this.list = []; this.byFramework = new Map(); this.frameworkUV = new Map();
    this._build(); this._base = false; this._dynKey = null;
  }

  // (col, row) of the cell that contains a local point, or null outside the lattice
  indexAt(x, y) { const [u, v] = this.m.uv(x, y), s = this.spec, col = Math.floor(u - s.u0), row = Math.floor(v - s.v0); return col < 0 || row < 0 || col >= s.nu || row >= s.nv ? null : [col, row]; }
  at(x, y) { const i = this.indexAt(x, y); return i ? this.cells.get(cellId(i[0], i[1])) || null : null; }
  squareUV(col, row) { const u = this.spec.u0 + col, v = this.spec.v0 + row; return [[[[u, v], [u + 1, v], [u + 1, v + 1], [u, v + 1], [u, v]]]]; }
  xyMP(mpUV) { return mapMP(mpUV, (u, v) => { const p = this.m.xy(u, v); return [r6(p[0]), r6(p[1])]; }); }
  uvMP(mpXY) { return mapMP(mpXY, (x, y) => this.m.uv(x, y)); }

  _build() {
    const m = this.m, s = this.spec;
    for (const cand of m.candidates) {
      const cuv = this.uvMP(toMP(cand.geometry)), bb = bboxMP(cuv), ids = [];
      this.frameworkUV.set(cand.id, cuv);
      for (let row = Math.max(0, Math.floor(bb[1] - s.v0)); row <= Math.min(s.nv - 1, Math.floor(bb[3] - s.v0)); row++) for (let col = Math.max(0, Math.floor(bb[0] - s.u0)); col <= Math.min(s.nu - 1, Math.floor(bb[2] - s.u0)); col++) {
        const part = intersection(this.squareUV(col, row), cuv), a = areaMP(part);
        if (!(a > MIN_PART_M2)) continue;                               // touching only along an edge or at a corner: no area, not a cell of this piece
        const id = cellId(col, row); let c = this.cells.get(id);
        if (!c) { c = { id, col, row, pieces: [], mpUV: [], areaM2: 0, frameworkIds: [] }; this.cells.set(id, c); this.list.push(c); }
        c.pieces.push({ frameworkId: cand.id, mpUV: part, areaM2: a }); c.mpUV.push(...part); c.areaM2 += a; c.frameworkIds.push(cand.id); ids.push(id);
      }
      this.byFramework.set(cand.id, ids);
    }
    this.list.sort((a, b) => a.row - b.row || a.col - b.col);
    for (const c of this.list) {
      c.coverage = c.areaM2 / (CELL_M * CELL_M);
      const cu = s.u0 + c.col + 0.5, cv = s.v0 + c.row + 0.5, ctr = m.xy(cu, cv); c.centre = [r6(ctr[0]), r6(ctr[1])];
      // sample at the cell centre when it lies on the plantable part of the cell, otherwise at a point well inside that part
      if (this._valid(ctr[0], ctr[1], c)) { c.sample = c.centre; c.sampleMethod = 'cell centre'; }
      else {
        let big = c.mpUV[0]; for (const p of c.mpUV) if (polyArea(p) > polyArea(big)) big = p;
        const lp = labelPoint(big), q = m.xy(lp[0], lp[1]); c.sample = [r6(q[0]), r6(q[1])];
        c.sampleMethod = this._valid(q[0], q[1], c) ? 'representative point inside the plantable part of the cell (the centre is outside it)' : 'representative point of a boundary sliver (closest inside point found)';
      }
    }
  }
  _valid(x, y, c) { const m = this.m; if (m.aBld.at(x, y) || m.aWater.at(x, y) || m.aHard.at(x, y)) return false; const k = m.aCand.at(x, y); return !!k && c.frameworkIds.includes(k.id) && pointInMP(c.mpUV, ...m.uv(x, y)); }

  // Conditions that do not depend on the scenario or the date: one site query per cell, at its sample point.
  ensureBase() {
    if (this._base) return; const m = this.m;
    for (const c of this.list) {
      const q = m.querySiteAt(c.sample[0], c.sample[1], {});
      c.base = { elevation: q.elevation, slope: q.slope, aspect: q.aspect, proximity: q.proximity, underCrownOf: q.underCrownOf };
      c.sunAll = {}; for (const d of m.sun.days) { c.sunAll[d.id] = {}; for (const v of Object.keys(d.planes)) c.sunAll[d.id][v] = m.sunHours(c.sample[0], c.sample[1], d.id, v); }
      c.versions = q.versions;
    }
    this._base = true;
  }
  // the site model changed under the grid (a tree removed or put back): every cached condition is read again when next needed
  invalidate() { this._base = false; this._dynKey = null; }
  // Conditions that follow the date, the canopy assumption and the soil scenario (the site model's overrides).
  refresh(day, variant, stamp) {
    this.ensureBase(); const key = day + '|' + variant + '|' + stamp; if (key === this._dynKey) return false; const m = this.m;
    for (const c of this.list) { const q = m.querySiteAt(c.sample[0], c.sample[1], { day, variant, proximity: false }); c.dyn = { sunExposure: q.sunExposure, soilMoisture: q.soilMoisture, soilPH: q.soilPH, soilCharacteristics: q.soilCharacteristics }; }
    this._dynKey = key; return true;
  }
  conditions(c) { return { ...c.base, ...c.dyn }; }
  // value of one condition axis of a cell (null = unknown)
  value(c, field) {
    if (field === 'sunExposure') return c.dyn.sunExposure.value; if (field === 'soilMoisture') return c.dyn.soilMoisture.value; if (field === 'soilPH') return c.dyn.soilPH.value;
    if (field === 'slope') return c.base.slope.value; if (field === 'elevation') return c.base.elevation.value;
    if (field.startsWith('soilCharacteristics.')) return c.dyn.soilCharacteristics[field.slice(20)].value;
    if (field.startsWith('proximity.')) return c.base.proximity[field.slice(10)].value;
    if (field === 'underCrown') return c.base.underCrownOf.length ? 'under' : 'open';
    if (field.startsWith('custom.')) { const e = c.cust && c.cust[field.slice(7)]; return e ? e.value : null; }      // user-defined fields: held per cell by the workspace, never by the site model
    throw new Error('no condition ' + field);
  }
  // cells of an extent (candidate ids). A cell shared by two pieces is returned with only the requested pieces.
  inFrameworks(ids) {
    const set = new Set(ids), seen = new Set(), out = [];
    for (const id of ids) for (const cid of this.byFramework.get(id) || []) { if (seen.has(cid)) continue; seen.add(cid); const c = this.cells.get(cid); out.push(c.frameworkIds.every((f) => set.has(f)) ? c : this._partial(c, set)); }
    return out.sort((a, b) => a.row - b.row || a.col - b.col);
  }
  _partial(c, set) { const pieces = c.pieces.filter((p) => set.has(p.frameworkId)), mpUV = pieces.flatMap((p) => p.mpUV), areaM2 = pieces.reduce((a, p) => a + p.areaM2, 0); return { ...c, pieces, mpUV, areaM2, coverage: areaM2, frameworkIds: pieces.map((p) => p.frameworkId), partialOf: c.id }; }

  // Regions of like cells for drawing: cells of one key merged along rows, then united. Full-cell extents in uv;
  // the caller intersects them with the framework or a bed. Cells that touch only at a corner stay separate.
  regions(cells, keyOf) {
    const rows = new Map();
    for (const c of cells) { const k = keyOf(c); if (k == null) continue; let r = rows.get(k); if (!r) rows.set(k, r = new Map()); let a = r.get(c.row); if (!a) r.set(c.row, a = []); a.push(c.col); }
    const out = new Map(), s = this.spec;
    for (const [k, r] of rows) {
      const rects = [];
      for (const [row, cols] of r) { cols.sort((a, b) => a - b); let a = cols[0], b = a; for (let i = 1; i <= cols.length; i++) { if (i < cols.length && cols[i] === b + 1) { b = cols[i]; continue; } const u0 = s.u0 + a, u1 = s.u0 + b + 1, v = s.v0 + row; rects.push([[[[u0, v], [u1, v], [u1, v + 1], [u0, v + 1], [u0, v]]]]); if (i < cols.length) a = b = cols[i]; } }
      out.set(k, unionMany(rects));
    }
    return out;
  }
}

// ---------------------------------------------------------------- rule: which conditions name a class, and where they are split
// A rule is a list of axes. Numeric axes are split at stated limits (a value equal to a limit belongs to the
// upper group). Category axes use their values. A missing value is its own group, "unknown"; it is never
// read as the nearest or the most favourable group.
export const AXES = {
  sunExposure: { label: 'Sun exposure', short: 'Sun', type: 'number', unit: 'h', min: 0, max: 16, defaultBreaks: [6] },
  soilMoisture: { label: 'Soil moisture', short: 'Moisture', type: 'category', order: ['dry', 'moist', 'wet'] },
  soilPH: { label: 'Soil pH', short: 'pH', type: 'number', unit: '', min: 0, max: 14, defaultBreaks: [6, 7] },
  slope: { label: 'Slope', short: 'Slope', type: 'number', unit: '%', min: 0, max: 100, defaultBreaks: [5] },
  // Phase 02.1: more of what the site model already knows. None of these is a suitability rating, a setback or a root zone.
  underCrown: { label: 'Tree crowns', short: 'Crown', type: 'category', order: ['open', 'under'], labels: { open: 'Open sky', under: 'Under crown' }, group: 'site' },
  'soilCharacteristics.drainage': { label: 'Drainage', short: 'Drainage', type: 'category', order: ['poor', 'imperfect', 'moderate', 'well', 'rapid'], group: 'soil' },
  'soilCharacteristics.compaction': { label: 'Compaction', short: 'Compaction', type: 'category', order: ['low', 'moderate', 'high'], group: 'soil' },
  'proximity.path': { label: 'Distance to a path', short: 'Path', type: 'number', unit: 'm', min: 0, max: 60, defaultBreaks: [1], group: 'spatial' },
  'proximity.treeCrown': { label: 'Distance to a crown edge', short: 'Crown edge', type: 'number', unit: 'm', min: 0, max: 60, defaultBreaks: [2], group: 'spatial' },
  'proximity.fixed': { label: 'Distance to a fixed element', short: 'Fixed element', type: 'number', unit: 'm', min: 0, max: 60, defaultBreaks: [2], group: 'spatial' },
};
// the axis definition of a field: a built-in axis, or a user-defined field ('custom.<fieldId>') handed in by the workspace
export const axisDef = (field, extra) => AXES[field] || (extra && extra[field]) || null;
export const DEFAULT_RULE = { axes: [{ field: 'sunExposure', breaks: [6] }], day: 'summer-solstice', variant: 'seasonal' };

// -> canonical rule, or throws with a message a person can act on
export function normalizeRule(rule, extra) {
  if (!rule || !Array.isArray(rule.axes) || !rule.axes.length) throw new Error('a rule needs at least one condition');
  const seen = new Set(), axes = [];
  for (const a of rule.axes) {
    const def = axisDef(a.field, extra); if (!def) throw new Error('unknown condition ' + a.field); if (seen.has(a.field)) throw new Error(a.field + ' is listed twice'); seen.add(a.field);
    if (def.type === 'number') {
      const b = [...new Set((a.breaks || def.defaultBreaks).map(Number))].sort((x, y) => x - y);
      if (!b.length || b.some((v) => !Number.isFinite(v) || v <= def.min || v >= def.max)) throw new Error(`${def.label}: limits must be numbers between ${def.min} and ${def.max}`);
      axes.push({ field: a.field, breaks: b });
    } else axes.push({ field: a.field });
  }
  const out = { axes }; if (seen.has('sunExposure')) { out.day = rule.day || DEFAULT_RULE.day; out.variant = rule.variant || DEFAULT_RULE.variant; }
  return out;
}
export const ruleKey = (rule, extra) => hash8(JSON.stringify(normalizeRule(rule, extra)));
const num = (v) => (Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : String(v));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// the group of one value on one axis: { key, index, label, lo, hi, unknown }
export function binOf(axis, value, extra) {
  const def = axisDef(axis.field, extra);
  if (value === null || value === undefined || (typeof value === 'number' && Number.isNaN(value)) || value === '') return { key: 'unknown', index: 1e6, label: `${def.short} unknown`, unknown: true };
  if (def.type === 'number') {
    const b = axis.breaks, i = b.filter((x) => value >= x).length, u = def.unit ? ' ' + def.unit : '';
    return { key: 'b' + i, index: i, lo: i ? b[i - 1] : null, hi: i < b.length ? b[i] : null, label: i === 0 ? `${def.short} < ${num(b[0])}${u}` : i === b.length ? `${def.short} ≥ ${num(b[i - 1])}${u}` : `${def.short} ${num(b[i - 1])} – < ${num(b[i])}${u}` };
  }
  const key = String(value).trim().toLowerCase(), k = def.order.indexOf(key);
  return { key, index: k >= 0 ? k : def.order.length + 1, label: def.labels && def.labels[key] ? def.labels[key] : def.type === 'category' && def.short === 'Moisture' ? cap(key) : `${def.short} ${key}` };
}
// the class of a set of values under a rule: { key, bins, sort }.  key: 'sunExposure:b0|soilMoisture:moist'
export function classify(rule, valueOf, extra) {
  const bins = rule.axes.map((a) => ({ field: a.field, ...binOf(a, valueOf(a.field), extra) }));
  return { key: bins.map((b) => b.field + ':' + b.key).join('|'), bins, label: bins.map((b) => b.label).join(' · '), hasUnknown: bins.some((b) => b.unknown), sort: bins.map((b) => b.index).reverse() };
}
export const compareSort = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };

// Colours of the class numbers: low saturation, distinct in hue and lightness; always shown with the number.
export const CLASS_COLORS = ['#E6D7AC', '#BFCBAF', '#BFD0D8', '#93AEB6', '#DDB9A0', '#C9BBD0', '#CFCB96', '#A9CCC0', '#D2CFC6', '#E3C4C4', '#B9C4DA', '#D9C6A5'];
export const classColor = (n) => CLASS_COLORS[(n - 1) % CLASS_COLORS.length];
export { fromMP };

// ---------------------------------------------------------------- Phase 02.1: classification schemes
// A scheme is a named way of choosing the axes of a rule. The rule it resolves to is an ordinary rule (same key,
// same version, same class numbers); the scheme only says where the axes came from.
//   phase02  the Phase 02 default: sun exposure, one limit at 6 h (kept so that earlier designs and callers read the same)
//   light    low / medium / high potential direct sun (working limits 3 h and 6 h on the chosen day)
//   habitat  light, tree crowns, and every soil condition that is known somewhere in the active scenario, plus
//            user-defined fields the user marked for classification. Unknown soil adds no axis and no difference.
//   spatial  what constrains layout rather than growth: path edge, crowns (slope can be added by hand)
//   custom   axes chosen by hand
export const SCHEMES = {
  phase02: { label: 'Sun, one limit', hint: 'Phase 02 default: sun exposure split at 6 h' },
  light: { label: 'Light', hint: 'Low / medium / high potential direct sun on the chosen day' },
  habitat: { label: 'Habitat', hint: 'Light and tree crowns, plus every soil condition that is known' },
  spatial: { label: 'Spatial', hint: 'Layout constraints: path edge and tree crowns. Distances are not setbacks or root zones.' },
  custom: { label: 'Custom', hint: 'Conditions and limits chosen by hand' },
};
export const SCHEME_SOIL_AXES = ['soilMoisture', 'soilPH', 'soilCharacteristics.drainage'];
export const LIGHT_BREAKS = [3, 6], SPATIAL_AXES = [{ field: 'proximity.path', breaks: [1] }, { field: 'underCrown' }];      // slope is left to Advanced: on this site 6.6 % of the area is steeper than 5 %, and adding it makes classes of under 1 % (docs/phase-02-1/CLASSIFICATION_STUDY.md)
// -> the axes of a scheme. known(field) says whether a soil axis has a value anywhere; marked = [{ field, breaks }] user fields switched on for classification
export function schemeAxes(id, { known = () => false, marked = [], keepBreaks = {} } = {}) {
  const sun = { field: 'sunExposure', breaks: keepBreaks.sunExposure || LIGHT_BREAKS };
  if (id === 'phase02') return [{ field: 'sunExposure', breaks: [6] }];
  if (id === 'light') return [sun];
  if (id === 'spatial') return SPATIAL_AXES.map((a) => ({ ...a, ...(keepBreaks[a.field] ? { breaks: keepBreaks[a.field] } : {}) }));
  if (id === 'habitat') return [sun, { field: 'underCrown' }, ...SCHEME_SOIL_AXES.filter((f) => known(f)).map((f) => (AXES[f].type === 'number' ? { field: f, breaks: keepBreaks[f] || AXES[f].defaultBreaks } : { field: f })), ...marked];
  throw new Error('no scheme ' + id);
}
