// Site model: data access and queries for one site dataset (no DOM, no rendering).
// Every view and every later algorithm reads the site through this module.
// Coordinates: local metres, x = grid east, y = grid north, z = elevation (see doc.georef).
import { pointInGeom, bboxOf, polysOf, areaOf, segDist, validateGeometry } from '../lib/geom.js';

export const EVIDENCE_STATUS = ['measured', 'source', 'calculated', 'estimated', 'user_defined', 'unknown'];
export const SOIL_FIELDS = ['texture', 'effectiveDepthM', 'drainage', 'compaction', 'organicMatterPct'];
const OVERRIDE_LAYERS = ['soilMoisture', 'soilPH', ...SOIL_FIELDS.map((f) => 'soilCharacteristics.' + f)];

const datum = (value, unit, evidence, extra) => ({ value, unit, evidence, ...(extra || {}) });
const unknownDatum = (unit, why) => datum(null, unit, { status: 'unknown', ...(why ? { uncertainty: why } : {}) });

// ---------------------------------------------------------------- nearest-boundary index
// Uniform bucket grid over line segments; exact nearest distance by expanding rings.
const cellKey = (gx, gy) => gx * 67108864 + gy;      // a grid cell as one number (cells are 8 m: far inside the safe range)
class SegIndex {
  constructor(cell = 8) { this.cell = cell; this.b = new Map(); this.seg = []; this.owner = []; this.n = 0; }
  add(ax, ay, bx, by, owner) {
    const i = this.n++; this.seg.push(ax, ay, bx, by); this.owner.push(owner);
    const c = this.cell, x0 = Math.floor(Math.min(ax, bx) / c), x1 = Math.floor(Math.max(ax, bx) / c), y0 = Math.floor(Math.min(ay, by) / c), y1 = Math.floor(Math.max(ay, by) / c);
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) { const k = cellKey(gx, gy); let a = this.b.get(k); if (!a) this.b.set(k, a = []); a.push(i); }
    if (this.x0 === undefined) { this.x0 = x0; this.x1 = x1; this.y0 = y0; this.y1 = y1; } else { this.x0 = Math.min(this.x0, x0); this.x1 = Math.max(this.x1, x1); this.y0 = Math.min(this.y0, y0); this.y1 = Math.max(this.y1, y1); }
  }
  addGeom(g, owner) { for (const poly of polysOf(g)) for (const r of poly) for (let i = 0; i < r.length - 1; i++) this.add(r[i][0], r[i][1], r[i + 1][0], r[i + 1][1], owner); }
  nearest(x, y) {
    if (!this.n) return null;
    const c = this.cell, cx = Math.floor(x / c), cy = Math.floor(y / c), s = this.seg, B = this.b, X0 = this.x0, X1 = this.x1, Y0 = this.y0, Y1 = this.y1;
    let best = Infinity, who = null;
    const visit = (gx, gy) => { const a = B.get(cellKey(gx, gy)); if (a) for (const i of a) { const d = segDist(x, y, s[4 * i], s[4 * i + 1], s[4 * i + 2], s[4 * i + 3]); if (d < best) { best = d; who = this.owner[i]; } } };
    const maxR = Math.max(this.x1 - this.x0, this.y1 - this.y0) + Math.max(Math.abs(cx - this.x0), Math.abs(cx - this.x1), Math.abs(cy - this.y0), Math.abs(cy - this.y1)) + 2;
    for (let r = 0; r <= maxR; r++) {
      if (best <= (r - 1) * c) break;
      // only the cells of the ring itself that lie inside the index's extent, in the order a full scan of the square would
      // meet them, so a tie keeps the same winner (the result is identical to that scan; it is only much faster far away)
      const ya = cy - r, yb = cy + r;
      for (let gx = Math.max(cx - r, X0), ge = Math.min(cx + r, X1); gx <= ge; gx++) {
        if (gx === cx - r || gx === cx + r) { for (let gy = Math.max(ya, Y0), he = Math.min(yb, Y1); gy <= he; gy++) visit(gx, gy); }
        else { if (ya >= Y0 && ya <= Y1) visit(gx, ya); if (yb >= Y0 && yb <= Y1) visit(gx, yb); }
      }
    }
    return { d: best, id: who };
  }
}

// features that contain a point, through a bbox pre-test
class AreaSet {
  constructor(items) { this.items = items.map((it) => ({ it, bb: bboxOf(it.geometry) })); }
  at(x, y) { for (const { it, bb } of this.items) if (x >= bb[0] && x <= bb[2] && y >= bb[1] && y <= bb[3] && pointInGeom(it.geometry, x, y)) return it; return null; }
  allAt(x, y) { const o = []; for (const { it, bb } of this.items) if (x >= bb[0] && x <= bb[2] && y >= bb[1] && y <= bb[3] && pointInGeom(it.geometry, x, y)) o.push(it); return o; }
}

export class SiteModel {
  constructor(doc, terrainBuf, sunBuf) {
    this.doc = doc; this.id = doc.site.id;
    const ax = doc.georef.mallAxis; this.ax = { ox: ax.origin[0], oy: ax.origin[1], dx: ax.dir[0], dy: ax.dir[1] };
    this.ctxUV = doc.georef.contextExtent.uv;
    const g = doc.terrain.grid; this.tg = g;
    this.tz = terrainBuf ? new Int16Array(terrainBuf) : null;
    if (this.tz && this.tz.length !== g.nx * g.ny) throw new Error('terrain grid size does not match terrain.bin');
    const L = doc.layers;
    this.buildings = L.buildings; this.hardscape = L.hardscape; this.softscape = L.softscape; this.trees = L.existingTrees;
    this.fixed = L.fixedElements; this.candidates = L.candidatePlantable; this.lawns = L.lawnParcels; this.sections = doc.sections;
    this.byId = new Map();
    for (const arr of [this.buildings, this.hardscape, this.softscape, this.trees, this.fixed, this.candidates, this.lawns, this.sections]) for (const o of arr) this.byId.set(o.id, o);
    this.aHard = new AreaSet(this.hardscape); this.aSoft = new AreaSet(this.softscape); this.aBld = new AreaSet(this.buildings);
    this.aCand = new AreaSet(this.candidates); this.aSec = new AreaSet(this.sections);
    this.aWater = new AreaSet(this.fixed.filter((f) => f.kind === 'waterFeature'));
    this.aFixedPoly = new AreaSet(this.fixed.filter((f) => f.geometry.type !== 'Point'));
    this.iPath = new SegIndex(); for (const h of this.hardscape) this.iPath.addGeom(h.geometry, h.id);
    this.iBld = new SegIndex(); for (const b of this.buildings) this.iBld.addGeom(b.geometry, b.id);
    this.iFixed = new SegIndex(); for (const f of this.fixed) if (f.geometry.type !== 'Point') this.iFixed.addGeom(f.geometry, f.id);
    this.iWater = new SegIndex(); for (const f of this.fixed) if (f.kind === 'waterFeature') this.iWater.addGeom(f.geometry, f.id);
    this.fixedPts = this.fixed.filter((f) => f.geometry.type === 'Point');
    this.liveTrees = this.trees.filter((t) => t.present); this.removedTrees = new Set(); this.removedKey = '';
    const S = doc.environment.sunExposure;
    this.sun = S; this.sunBuf = sunBuf ? new Uint8Array(sunBuf) : null;
    this.sunDays = new Map((S.days || []).map((d) => [d.id, d]));
    this.overrides = []; this._ovSeq = 0;
    for (const o of doc.overrides || []) this.addOverride(o);
  }

  static async load(base = 'data/main-mall/') {
    const doc = await (await fetch(base + 'site.json')).json();
    const [t, s] = await Promise.all([fetch(base + doc.terrain.grid.file).then((r) => r.arrayBuffer()), fetch(base + doc.environment.sunExposure.storage.file).then((r) => r.arrayBuffer())]);
    return new SiteModel(doc, t, s);
  }

  // ---------------------------------------------------------------- frames
  uv(x, y) { const a = this.ax, px = x - a.ox, py = y - a.oy; return [px * a.dx + py * a.dy, -px * a.dy + py * a.dx]; }
  xy(u, v) { const a = this.ax; return [a.ox + u * a.dx - v * a.dy, a.oy + u * a.dy + v * a.dx]; }
  inContext(x, y) { const [u, v] = this.uv(x, y), c = this.ctxUV; return u >= c[0] && u <= c[2] && v >= c[1] && v <= c[3]; }
  toLonLatApprox(x, y) { // small-area inverse for display only (the exact inverse is tools/main_mall/frame.py)
    const g = this.doc.georef, [lon0, lat0] = g.originLonLat, k = g.pointScaleFactor, c = (g.meridianConvergenceDeg * Math.PI) / 180;
    const e = (x * Math.cos(c) + y * Math.sin(c)) / k, n = (-x * Math.sin(c) + y * Math.cos(c)) / k;
    return [lon0 + e / (111320 * Math.cos((lat0 * Math.PI) / 180)), lat0 + n / 111200];
  }

  // ---------------------------------------------------------------- terrain
  // R3.2 · SITE ASSEMBLY: the terrain surface is replaced by one assembled from an input drawing (src/site/assembly.js).
  // The surface the model was built with is kept (tzBase) and can be put back. Everything that reads the ground (sampleZ,
  // slope, elevation, the drawing) reads the assembled surface from then on; `doc.terrain.assembly` says where it came from.
  setTerrain(z, info, lines = null) {
    if (!this.tz || z.length !== this.tz.length) throw new Error('the assembled surface does not fit the lattice of the site model');
    const T = this.doc.terrain, E = this.doc.environment;
    if (!this.tzBase) { this.tzBase = this.tz; this._terrainBase = { stats: T.statsInContext, lines: T.contours.lines, survey: T.survey, evidence: T.evidence, version: this.doc.site.terrainVersion, elev: E.elevation && E.elevation.evidence }; }
    this.tz = z; const st = info.stats, src = `${info.provenance.kind === 'mesh' ? 'Mesh' : 'Contours'} · ${info.provenance.file}`;
    T.statsInContext = { minM: st.minM, maxM: st.maxM, meanM: st.meanM }; T.assembly = info; if (lines) T.contours = { ...T.contours, lines };
    T.survey = { sourceId: 'site-assembly', date: info.provenance.at.slice(0, 10), label: src, short: info.provenance.kind === 'mesh' ? 'Input mesh' : 'Input contours' };
    T.evidence = { status: 'user_defined', sourceId: 'site-assembly', date: info.provenance.at.slice(0, 10), method: `assembled from the designer's drawing: ${st.detail}`, resolutionM: this.tg.cellM, uncertainty: `covers ${Math.round(st.coverageOfSite * 100)} % of the site; differs from the surface the model held before by ${st.rmsVsPreviousM} m (RMS), ${st.maxVsPreviousM} m at most` };
    if (E.elevation && E.elevation.evidence) E.elevation.evidence = { ...E.elevation.evidence, status: 'user_defined', sourceId: 'site-assembly', method: T.evidence.method };
    this.doc.site.terrainVersion = `${this._terrainBase.version || 'terrain'}+assembly.${info.provenance.at}`;
  }
  resetTerrain() { if (!this.tzBase) return false; const T = this.doc.terrain, B = this._terrainBase; this.tz = this.tzBase; this.tzBase = null; T.statsInContext = B.stats; T.contours = { ...T.contours, lines: B.lines }; T.survey = B.survey; T.evidence = B.evidence; delete T.assembly; if (B.elev) this.doc.environment.elevation.evidence = B.elev; this.doc.site.terrainVersion = B.version; return true; }
  // Elevation in metres at local x, y. Bilinear between cell centres. null outside the grid.
  sampleZ(x, y) {
    const g = this.tg; if (!this.tz) return null;
    const fx = (x - g.x0) / g.cellM - 0.5, fy = (y - g.y0) / g.cellM - 0.5;
    if (!(fx >= 0 && fy >= 0 && fx <= g.nx - 1 && fy <= g.ny - 1)) return null;
    const ix = Math.min(g.nx - 2, Math.floor(fx)), iy = Math.min(g.ny - 2, Math.floor(fy)), tx = fx - ix, ty = fy - iy, z = this.tz, o = iy * g.nx + ix;
    return g.zOffsetM + ((z[o] * (1 - tx) + z[o + 1] * tx) * (1 - ty) + (z[o + g.nx] * (1 - tx) + z[o + g.nx + 1] * tx) * ty) * (g.zScale ?? 0.01);
  }
  // Horn 3 x 3 gradient at the point, step = environment.slope.stepM (or the terrain cell). Returns { pct, deg, aspectDeg|null, dzdx, dzdy } or null.
  slopeAt(x, y) {
    const c = this.doc.environment?.slope?.stepM ?? this.tg.cellM, s = (dx, dy) => this.sampleZ(x + dx * c, y + dy * c);
    const a = s(-1, 1), b = s(0, 1), cc = s(1, 1), d = s(-1, 0), f = s(1, 0), g = s(-1, -1), h = s(0, -1), i = s(1, -1);
    if ([a, b, cc, d, f, g, h, i].some((v) => v === null)) return null;
    const dzdx = ((cc + 2 * f + i) - (a + 2 * d + g)) / (8 * c), dzdy = ((a + 2 * b + cc) - (g + 2 * h + i)) / (8 * c);
    const m = Math.hypot(dzdx, dzdy), pct = m * 100;
    const flat = pct < (this.doc.environment.slope.aspectNullBelowPercent ?? 0.5);
    return { pct, deg: (Math.atan(m) * 180) / Math.PI, aspectDeg: flat ? null : ((Math.atan2(-dzdx, -dzdy) * 180) / Math.PI + 360) % 360, dzdx, dzdy };
  }

  // ---------------------------------------------------------------- sun
  sunHours(x, y, day, variant) {
    const d = this.sunDays.get(day); if (!d || !this.sunBuf) return null;
    const L = this.sun.storage.lattice, [u, v] = this.uv(x, y), iu = Math.floor((u - L.u0) / L.cellM), iv = Math.floor((v - L.v0) / L.cellM);
    if (iu < 0 || iv < 0 || iu >= L.nu || iv >= L.nv) return null;
    const b = this.sunBuf[d.planes[variant] * this.sun.storage.planeSize + iv * L.nu + iu];
    return b === this.sun.storage.nodata ? null : b * this.sun.storage.scale;
  }
  sunPlane(day, variant) { // Uint8 view (hours x 10, 255 = no data), lattice order
    const d = this.sunDays.get(day); if (!d) return null; const n = this.sun.storage.planeSize, o = d.planes[variant] * n; return this.sunBuf.subarray(o, o + n);
  }

  // ---------------------------------------------------------------- existing trees the designer removes
  // A statement of the project (01 Site Setup, tree status "Remove"), never a change of the record: `trees` keeps every
  // tree of the site model; `liveTrees` is what stands, and it is what crown cover, crown distance, the section and the
  // drawing read. Returns false when the set is the one already held.
  setRemovedTrees(ids) {
    const next = [...new Set(ids || [])].filter((id) => this.byId.has(id)).sort(), key = next.join(',');
    if (key === this.removedKey) return false;
    this.removedKey = key; this.removedTrees = new Set(next); this._placementDoc = null;
    this.liveTrees = this.trees.filter((t) => t.present && !this.removedTrees.has(t.id));
    return true;
  }
  // Sun planes computed for the trees that stand (src/site/sunlive.js), with the tag that tells them from the published
  // analysis; null puts the published analysis back. The published buffer is never written.
  setSunPlanes(buf, tag) {
    if (!this.sunPublished) this.sunPublished = { buf: this.sunBuf, version: this.sun.analysisVersion };
    this.sunBuf = buf || this.sunPublished.buf; this.sun.analysisVersion = buf ? `${this.sunPublished.version}+${tag}` : this.sunPublished.version;
  }
  get sunRecomputed() { return !!this.sunPublished && this.sunBuf !== this.sunPublished.buf; }
  // the site document as the placement engine reads it (src/place/environment.js): the same document while no tree is
  // removed, otherwise the same without the removed trees, so that their trunks are no longer obstacles
  get placementDoc() {
    if (!this.removedTrees.size) return this.doc;
    return this._placementDoc || (this._placementDoc = { ...this.doc, layers: { ...this.doc.layers, existingTrees: this.doc.layers.existingTrees.filter((t) => !this.removedTrees.has(t.id)) } });
  }

  // ---------------------------------------------------------------- proximity
  proximityAt(x, y, opts = {}) {
    const ev = this.doc.environment.proximity.evidence, out = {};
    const mk = (r, extra) => (r && Number.isFinite(r.d) ? datum(Math.round(r.d * 1000) / 1000, 'm', ev, { nearestId: r.id, ...(extra || {}) }) : unknownDatum('m', 'no target of this kind in the model'));
    const inPath = this.aHard.at(x, y); out.path = inPath ? mk({ d: 0, id: inPath.id }) : mk(this.iPath.nearest(x, y));
    const inB = this.aBld.at(x, y); out.building = inB ? mk({ d: 0, id: inB.id }) : mk(this.iBld.nearest(x, y));
    let bt = null, bc = null;
    for (const t of this.liveTrees) {
      const c = t.geometry.coordinates, d = Math.hypot(c[0] - x, c[1] - y);
      if (!bt || d < bt.d) bt = { d, id: t.id };
      const r = t.crownRadiusM.value; if (r != null) { const dc = Math.max(0, d - r); if (!bc || dc < bc.d) bc = { d: dc, id: t.id, st: t.crownRadiusM.evidence.status }; }
    }
    out.treeTrunk = mk(bt);
    out.treeCrown = bc ? mk(bc, { crownRadiusStatus: bc.st }) : unknownDatum('m', 'no tree with a crown radius');
    let bf = null;
    const inF = this.aFixedPoly.at(x, y); if (inF) bf = { d: 0, id: inF.id }; else bf = this.iFixed.nearest(x, y);
    for (const f of this.fixedPts) { const c = f.geometry.coordinates, d = Math.hypot(c[0] - x, c[1] - y); if (!bf || d < bf.d) bf = { d, id: f.id, unc: f.positionUncertaintyM }; }
    out.fixed = mk(bf, bf && bf.unc ? { positionUncertaintyM: bf.unc } : null);
    const inW = this.aWater.at(x, y); out.water = inW ? mk({ d: 0, id: inW.id }) : mk(this.iWater.nearest(x, y));
    if (opts.targets) for (const k of Object.keys(out)) if (!opts.targets.includes(k)) delete out[k];
    return out;
  }

  // ---------------------------------------------------------------- overrides (never overwrite the source)
  // { layer, geometry (Polygon/MultiPolygon in local metres) | extentIds, value, unit?, evidence: { status: 'user_defined' | 'measured', date, method?, sourceId? }, note? }
  addOverride(o) {
    if (!OVERRIDE_LAYERS.includes(o.layer)) throw new Error('override layer must be one of ' + OVERRIDE_LAYERS.join(', '));
    const ev = o.evidence || {};
    if (!['user_defined', 'measured', 'source', 'estimated'].includes(ev.status)) throw new Error('override evidence.status must be user_defined, measured, source or estimated');
    if (!ev.date) throw new Error('override evidence.date is required');
    if (o.value === undefined || o.value === null) throw new Error('override value is required (remove the override to return to unknown)');
    const geometry = o.geometry || (o.extentIds ? this.getDesignExtent(o.extentIds).geometry : null);
    const v = validateGeometry(geometry); if (!v.ok || !polysOf(geometry).length) throw new Error('override needs a polygon geometry or extentIds: ' + (v.error || 'no area'));
    const rec = { id: o.id || 'ov.' + String(++this._ovSeq).padStart(3, '0'), layer: o.layer, geometry, value: o.value, unit: o.unit ?? null, evidence: { ...ev }, note: o.note ?? null, areaM2: Math.round(areaOf(geometry) * 100) / 100, bb: bboxOf(geometry) };
    this.overrides.push(rec); return rec.id;
  }
  removeOverride(id) { const n = this.overrides.length; this.overrides = this.overrides.filter((o) => o.id !== id); return this.overrides.length < n; }
  listOverrides() { return this.overrides.map(({ bb, ...o }) => o); }
  _override(layer, x, y) { // the most recent override that covers the point
    for (let i = this.overrides.length - 1; i >= 0; i--) { const o = this.overrides[i]; if (o.layer === layer && x >= o.bb[0] && x <= o.bb[2] && y >= o.bb[1] && y <= o.bb[3] && pointInGeom(o.geometry, x, y)) return o; }
    return null;
  }
  _soil(layer, unit, base, x, y) {
    const o = this._override(layer, x, y);
    if (o) return datum(o.value, o.unit ?? unit, { ...o.evidence }, { overrideId: o.id, base });
    return base;
  }

  // ---------------------------------------------------------------- point query
  // options: { day = 'summer-solstice', variant = 'seasonal', proximity = true }
  querySiteAt(x, y, options = {}) {
    const E = this.doc.environment, day = options.day || 'summer-solstice', variant = options.variant || this.sun.defaultVariant;
    const inCtx = this.inContext(x, y), [u, v] = this.uv(x, y);
    const bld = this.aBld.at(x, y), hard = this.aHard.at(x, y), soft = this.aSoft.at(x, y), water = this.aWater.at(x, y), sec = this.aSec.at(x, y);
    const cand = bld || water || hard ? null : this.aCand.at(x, y);      // geometries are closed sets: a point on a shared edge belongs to the obstacle, not to the lawn
    const surface = !inCtx ? null : bld ? 'building' : water ? 'water' : hard ? 'hardscape' : soft ? 'softscape' : 'unclassified';
    const z = this.sampleZ(x, y), under = !!bld;
    const tev = this.doc.terrain.evidence;
    const elevation = z === null ? unknownDatum('m', 'outside the terrain grid')
      : datum(Math.round(z * 1000) / 1000, 'm', under ? { ...tev, status: 'estimated', uncertainty: 'under a building: the bare-earth model is interpolated here' } : tev, { datum: this.doc.terrain.verticalDatum });
    const sl = under ? null : this.slopeAt(x, y), sev = E.slope.evidence;
    const slope = sl ? datum(Math.round(sl.pct * 100) / 100, '%', sev, { degrees: Math.round(sl.deg * 100) / 100 }) : unknownDatum('%', under ? 'under a building' : 'outside the terrain grid');
    const aspect = sl && sl.aspectDeg !== null ? datum(Math.round(sl.aspectDeg * 10) / 10, 'deg from grid north, downslope', sev) : datum(null, 'deg from grid north, downslope', sl ? { status: 'calculated', uncertainty: 'flat: slope below ' + E.slope.aspectNullBelowPercent + ' %' } : { status: 'unknown' });
    const d = this.sunDays.get(day), h = inCtx ? this.sunHours(x, y, day, variant) : null;
    const sunExposure = h === null ? unknownDatum('h/day', !inCtx ? 'outside the analysis lattice' : under ? 'under a building' : 'no value')
      : datum(Math.round(h * 10) / 10, 'h/day', this.sun.evidence, { day, date: d.date, variant, windowHours: d.windowHours, window: d.windowLocalStandardTime, bounds: { buildingsOnly: this.sunHours(x, y, day, 'buildingsOnly'), allCanopy: this.sunHours(x, y, day, 'allCanopy') }, analysisVersion: this.sun.analysisVersion });
    const soilMoisture = this._soil('soilMoisture', 'class', datum(null, E.soilMoisture.unit, E.soilMoisture.evidence), x, y);
    const soilPH = this._soil('soilPH', 'pH', datum(null, 'pH', E.soilPH.evidence), x, y);
    const soilCharacteristics = {};
    for (const f of SOIL_FIELDS) { const b = E.soilCharacteristics.fields[f]; soilCharacteristics[f] = this._soil('soilCharacteristics.' + f, b.unit, datum(null, b.unit, b.evidence), x, y); }
    const crowns = [];
    for (const t of this.liveTrees) { const r = t.crownRadiusM.value, c = t.geometry.coordinates; if (r != null && Math.hypot(c[0] - x, c[1] - y) <= r) crowns.push(t.id); }
    return {
      x, y, u: Math.round(u * 1000) / 1000, v: Math.round(v * 1000) / 1000, inContext: inCtx,
      sectionId: sec ? sec.id : cand ? cand.sectionId : null, inOfficialPerimeter: inCtx ? !!sec : null, surface, softscapeId: soft ? soft.id : null, softscapeType: soft ? soft.type : null, hardscapeId: hard ? hard.id : null, hardscapeType: hard ? hard.type : null,
      buildingId: bld ? bld.id : null, waterId: water ? water.id : null,
      candidatePlantable: inCtx ? !!cand : null, candidateId: cand ? cand.id : null, lawnId: cand ? cand.lawnId : null,
      elevation, slope, aspect, sunExposure, soilMoisture, soilPH, soilCharacteristics,
      proximity: options.proximity === false ? null : this.proximityAt(x, y),
      underCrownOf: crowns,
      versions: { geometry: this.doc.site.geometryVersion, terrain: this.doc.site.terrainVersion, sun: this.sun.analysisVersion },
    };
  }

  // ---------------------------------------------------------------- design extent
  // ids: 'all' | candidate ids | lawn ids | section ids (mixed). The site itself never changes.
  resolveCandidateIds(ids) {
    if (ids === 'all' || (Array.isArray(ids) && ids.includes('all'))) return this.candidates.map((c) => c.id);
    const out = new Set();
    for (const id of [].concat(ids || [])) {
      if (id.startsWith('cp.')) { if (!this.byId.has(id)) throw new Error('unknown candidate ' + id); out.add(id); }
      else if (id.startsWith('lawn.')) { const l = this.candidates.filter((c) => c.lawnId === id); if (!l.length) throw new Error('unknown lawn ' + id); l.forEach((c) => out.add(c.id)); }
      else if (id.startsWith('section.')) { const l = this.candidates.filter((c) => c.sectionId === id); if (!l.length) throw new Error('unknown section ' + id); l.forEach((c) => out.add(c.id)); }
      else throw new Error('unknown extent id ' + id);
    }
    return this.candidates.filter((c) => out.has(c.id)).map((c) => c.id);
  }
  getDesignExtent(ids) {
    const cids = this.resolveCandidateIds(ids), items = cids.map((id) => this.byId.get(id));
    const coords = []; for (const c of items) for (const p of polysOf(c.geometry)) coords.push(p);
    const geometry = coords.length ? { type: 'MultiPolygon', coordinates: coords } : null;
    return { ids: cids, geometry, areaM2: Math.round(items.reduce((s, c) => s + c.areaM2, 0) * 1000) / 1000, bbox: geometry ? bboxOf(geometry) : null,
      sectionIds: [...new Set(items.map((c) => c.sectionId))], lawnIds: [...new Set(items.map((c) => c.lawnId))], geometryVersion: this.doc.site.geometryVersion,
      note: 'candidate mask of existing lawn; planting beds are a separate future layer' };
  }

  // Area statistics over an extent (ids as for getDesignExtent, or a polygon geometry).
  // Sampled on a regular lattice of `stepM` (default 0.5 m): each sample stands for stepM^2, so means are area-weighted.
  summarize(extent, options = {}) {
    const step = options.stepM || 0.5, day = options.day || 'summer-solstice', variant = options.variant || this.sun.defaultVariant;
    const ext = extent && extent.type ? { geometry: extent, areaM2: areaOf(extent), bbox: bboxOf(extent), ids: null } : this.getDesignExtent(extent);
    if (!ext.geometry) return { ids: ext.ids, areaM2: 0, samples: 0 };
    const acc = (unit) => ({ unit, n: 0, sum: 0, min: Infinity, max: -Infinity });
    const A = { elevation: acc('m'), slope: acc('%'), sunExposure: acc('h/day'), distPath: acc('m'), distBuilding: acc('m'), distTreeCrown: acc('m') };
    const put = (a, v) => { if (v === null || v === undefined || !Number.isFinite(v)) return; a.n++; a.sum += v; if (v < a.min) a.min = v; if (v > a.max) a.max = v; };
    const soil = {}; for (const k of OVERRIDE_LAYERS) soil[k] = { known: 0, classes: {} };
    let n = 0, nCand = 0, underCrown = 0; const b = ext.bbox;
    for (let y = b[1] + step / 2; y < b[3]; y += step) for (let x = b[0] + step / 2; x < b[2]; x += step) {
      if (!pointInGeom(ext.geometry, x, y)) continue; n++;
      if (this.aCand.at(x, y)) nCand++;
      const under = !!this.aBld.at(x, y);
      put(A.elevation, this.sampleZ(x, y)); const sl = under ? null : this.slopeAt(x, y); put(A.slope, sl ? sl.pct : null);
      put(A.sunExposure, this.sunHours(x, y, day, variant));
      const p = this.proximityAt(x, y, { targets: ['path', 'building', 'treeCrown'] }); put(A.distPath, p.path.value); put(A.distBuilding, p.building.value); put(A.distTreeCrown, p.treeCrown.value);
      if (p.treeCrown.value === 0) underCrown++;
      for (const k of OVERRIDE_LAYERS) { const o = this._override(k, x, y); if (o) { soil[k].known++; const key = String(o.value); soil[k].classes[key] = (soil[k].classes[key] || 0) + 1; } }
    }
    const fin = (a) => (a.n ? { unit: a.unit, mean: Math.round((a.sum / a.n) * 1000) / 1000, min: Math.round(a.min * 1000) / 1000, max: Math.round(a.max * 1000) / 1000, validCoverage: Math.round((a.n / n) * 1000) / 1000 } : { unit: a.unit, mean: null, min: null, max: null, validCoverage: 0 });
    const out = { ids: ext.ids, areaM2: Math.round(ext.areaM2 * 100) / 100, samples: n, stepM: step, sampledAreaM2: Math.round(n * step * step * 100) / 100, candidateFraction: n ? Math.round((nCand / n) * 1000) / 1000 : null,
      underCrownFraction: n ? Math.round((underCrown / n) * 1000) / 1000 : null, elevation: fin(A.elevation), slope: fin(A.slope),
      sunExposure: { ...fin(A.sunExposure), day, variant, windowHours: this.sunDays.get(day)?.windowHours ?? null }, proximity: { path: fin(A.distPath), building: fin(A.distBuilding), treeCrown: fin(A.distTreeCrown) }, soil: {} };
    for (const k of OVERRIDE_LAYERS) {
      const cls = {}; for (const [c, m] of Object.entries(soil[k].classes)) cls[c] = Math.round((m / n) * 1000) / 1000;
      out.soil[k] = { knownFraction: n ? Math.round((soil[k].known / n) * 1000) / 1000 : 0, unknownFraction: n ? Math.round((1 - soil[k].known / n) * 1000) / 1000 : 1, valuesByAreaFraction: cls, status: soil[k].known ? 'user_defined or measured where known' : 'unknown' };
    }
    return out;
  }

  // ---------------------------------------------------------------- section profile
  // Ground profile and what the cut meets, from (ax, ay) to (bx, by). depthM: how far behind the cut objects are projected.
  profile(ax, ay, bx, by, options = {}) {
    const step = options.stepM || 0.25, depth = options.depthM ?? 30, len = Math.hypot(bx - ax, by - ay);
    if (!(len > 0.5)) return null;
    const tx = (bx - ax) / len, ty = (by - ay) / len, nx = -ty, ny = tx; // n = left of the cut direction = viewing direction
    const pts = []; const runs = []; let cur = null;
    for (let s = 0; s <= len + 1e-6; s += step) {
      const x = ax + tx * s, y = ay + ty * s, z = this.sampleZ(x, y);
      const bld = this.aBld.at(x, y); let part = null;
      if (bld) for (const p of bld.displayParts || bld.parts) if (pointInGeom(p.geometry, x, y)) { part = p; break; }
      const water = this.aWater.at(x, y), hard = this.aHard.at(x, y), soft = this.aSoft.at(x, y), cand = bld || water || hard ? null : this.aCand.at(x, y);
      const kind = bld && part ? 'building' : water ? 'water' : cand ? 'candidate' : hard ? 'hardscape' : soft ? (soft.type === 'Lawn' ? 'lawn' : 'bed') : this.inContext(x, y) ? 'unclassified' : 'outside';
      const key = kind + '|' + (bld && part ? bld.id + ':' + part.heightM : cand ? cand.id : hard ? hard.id : soft ? soft.id : '');
      pts.push({ s, x, y, z });
      if (!cur || cur.key !== key) { cur = { key, kind, s0: s, s1: s, id: bld ? bld.id : cand ? cand.id : water ? water.id : hard ? hard.id : soft ? soft.id : null, topZ: bld && part ? bld.baseZ + part.heightM : null, baseZ: bld ? bld.baseZ : null, heightM: part ? part.heightM : null }; runs.push(cur); } else cur.s1 = s;
    }
    const trees = [];
    for (const t of this.liveTrees) {
      const c = t.geometry.coordinates, rx = c[0] - ax, ry = c[1] - ay, s = rx * tx + ry * ty, off = rx * nx + ry * ny, r = t.crownRadiusM.value || 0;
      if (s < -r || s > len + r) continue;
      if (off >= -r && off <= depth) trees.push({ id: t.id, s, offset: off, cut: Math.abs(off) <= r, groundZ: t.groundZ, heightM: t.heightM.value, crownRadiusM: t.crownRadiusM.value, crownBaseM: t.crownBaseM.value, form: t.form, taxon: t.taxon });
    }
    const behind = []; // building parts behind the cut, as elevation rectangles
    for (const b of this.buildings) for (const p of b.displayParts || b.parts) {
      let s0 = Infinity, s1 = -Infinity, o0 = Infinity, o1 = -Infinity;
      for (const poly of polysOf(p.geometry)) for (const q of poly[0]) { const rx = q[0] - ax, ry = q[1] - ay, s = rx * tx + ry * ty, o = rx * nx + ry * ny; if (s < s0) s0 = s; if (s > s1) s1 = s; if (o < o0) o0 = o; if (o > o1) o1 = o; }
      if (o1 <= 0 || o0 > depth || s1 < 0 || s0 > len) continue;
      behind.push({ id: b.id, name: b.shortName || b.name, s0: Math.max(0, s0), s1: Math.min(len, s1), offset: Math.max(0, o0), baseZ: b.baseZ, topZ: b.baseZ + p.heightM });
    }
    const bearing = ((Math.atan2(tx, ty) * 180) / Math.PI + 360) % 360;
    return { a: [ax, ay], b: [bx, by], lengthM: len, stepM: step, depthM: depth, bearingDeg: bearing, lookingDeg: (bearing + 270) % 360, points: pts, runs, trees, behind,
      datum: this.doc.terrain.verticalDatum, subsurface: { status: 'unknown', note: 'no soil depth, root or utility data: nothing is drawn below the ground line' } };
  }

  // presets for the section view, from the model's own geometry
  sectionPresets() {
    const given = this.doc.site.sectionCuts; if (given && given.length) return given.map((c) => ({ id: c.id, label: c.label, cut: c.cut.slice() }));      // a site that states its own cuts (tools/site)
    const mid = (id) => { const c = this.candidates.filter((k) => k.sectionId === id); const us = c.flatMap((k) => polysOf(k.geometry).flatMap((p) => p[0].map((q) => this.uv(q[0], q[1])[0]))); return (Math.min(...us) + Math.max(...us)) / 2; };
    const cross = (u, w = 62) => [...this.xy(u, -w), ...this.xy(u, w)];
    const u0 = this.ctxUV[0] + 6, u1 = this.ctxUV[2] - 6;
    return [
      { id: 'long', label: 'Along the mall', cut: [...this.xy(u0, 0), ...this.xy(u1, 0)] },
      { id: 'cross-3', label: 'Across Section 3', cut: cross(mid('section.3') - 12) },
      { id: 'cross-4', label: 'Across Section 4', cut: cross(mid('section.4') + 6) },
      { id: 'cross-5', label: 'Across Section 5', cut: cross(mid('section.5') + 4) },
    ];
  }

  // ---------------------------------------------------------------- lattices for display (values, not colours)
  // Calls fn(x, y) on the mall-aligned lattice; returns Float32Array (NaN = no data) with its geometry.
  lattice(cellM, fn) {
    const [u0, v0, u1, v1] = this.ctxUV, nu = Math.round((u1 - u0) / cellM), nv = Math.round((v1 - v0) / cellM), a = new Float32Array(nu * nv);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const [x, y] = this.xy(u0 + (i + 0.5) * cellM, v0 + (j + 0.5) * cellM); const val = fn(x, y); a[j * nu + i] = val === null || val === undefined ? NaN : val; }
    return { u0, v0, cellM, nu, nv, values: a };
  }
  field(name, options = {}) {
    const k = name + JSON.stringify(options); this._fc = this._fc || new Map(); if (this._fc.has(k)) return this._fc.get(k);
    let f;
    if (name === 'elevation') f = this.lattice(1, (x, y) => this.sampleZ(x, y));
    else if (name === 'slope') f = this.lattice(1, (x, y) => (this.aBld.at(x, y) ? null : this.slopeAt(x, y)?.pct ?? null));
    else if (name === 'sunExposure') { const L = this.sun.storage.lattice, p = this.sunPlane(options.day || 'summer-solstice', options.variant || this.sun.defaultVariant), a = new Float32Array(p.length); for (let i = 0; i < p.length; i++) a[i] = p[i] === 255 ? NaN : p[i] * this.sun.storage.scale; f = { u0: L.u0, v0: L.v0, cellM: L.cellM, nu: L.nu, nv: L.nv, values: a }; }
    else if (name === 'proximity') { const t = options.target || 'path'; f = this.lattice(2, (x, y) => this.proximityAt(x, y, { targets: [t] })[t].value); }
    else throw new Error('no numeric field ' + name);
    let mn = Infinity, mx = -Infinity, n = 0; for (const v of f.values) if (!Number.isNaN(v)) { n++; if (v < mn) mn = v; if (v > mx) mx = v; }
    f.min = n ? mn : null; f.max = n ? mx : null; f.validFraction = n / f.values.length; f.name = name; f.options = options;
    this._fc.set(k, f); return f;
  }
  exportField(name, options) { const f = this.field(name, options); return { ...f, values: Array.from(f.values, (v) => (Number.isNaN(v) ? null : Math.round(v * 1000) / 1000)), frame: 'mallAxis uv lattice, cell centres, v rows ascending' }; }

  // ---------------------------------------------------------------- coverage report for the UI and docs
  layerStatus() {
    const E = this.doc.environment, cand = this.getDesignExtent('all');
    const st = (o) => o.evidence.status;
    return {
      elevation: { status: st(this.doc.terrain), coverage: 'context 100 %', unit: 'm' },
      slope: { status: st(E.slope), coverage: 'context outside buildings', unit: '%' },
      sunExposure: { status: st(E.sunExposure), coverage: 'context outside buildings', unit: 'h/day', days: E.sunExposure.days.map((d) => d.id) },
      soilMoisture: { status: this.overrides.some((o) => o.layer === 'soilMoisture') ? 'user_defined (partial)' : 'unknown', coverage: '0 % measured' },
      soilPH: { status: this.overrides.some((o) => o.layer === 'soilPH') ? 'user_defined (partial)' : 'unknown', coverage: '0 % measured' },
      soilCharacteristics: { status: 'unknown', coverage: '0 % measured' },
      proximity: { status: st(E.proximity), coverage: 'everywhere (exact, vector)', unit: 'm' },
      candidateAreaM2: cand.areaM2,
    };
  }
}

export const SITE_API_VERSION = '0.1.0';
