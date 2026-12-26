// Phase 02 working design of one site: condition scenarios, the classification rule, planting beds, their
// overlay, and the rendering-independent interface later phases read. No DOM, no rendering.
//
// The site model is read, never written. Scenario values reach it only as in-memory overrides (its own
// addOverride mechanism), so querySiteAt and summarize answer for the active scenario; site.json is untouched.
import { EnvGrid, AXES, DEFAULT_RULE, normalizeRule, ruleKey, classify, compareSort, classColor, SCHEMES, schemeAxes, axisDef } from './cells.js';
import { normalField, fieldAxis, checkFieldValue, FIELD_TYPES } from './fields.js';
import { BedTools, TOOL_SCHEMAS, CONFLICT_EPS_M2 } from './beds.js';
import { bedFragments, closure, conditionStats } from './overlay.js';
import { toMP, fromMP, areaMP, intersection, difference, union, validateMP, pointInMP, snapMP, polyArea, labelPoint, bboxMP, bboxHit, areaTol, hash8 } from './geomops.js';

export const DESIGN_SCHEMA = 'generative-planting/design-context';
export const DESIGN_SCHEMA_VERSION = '0.1.0';
export const DESIGN_API_VERSION = '0.2.0';
// Phase 02.1 adds blocks to the design context without changing what 0.1.0 readers find: the schema version stays, the extension is named.
export const DESIGN_EXTENSION = { id: 'phase-02.1', version: '1.0.0', adds: ['classification', 'customFields', 'workingArea', 'lawns'] };

// what a person may state about the soil of an area (each is optional and independent)
export const SOIL_INPUTS = [
  { layer: 'soilMoisture', key: 'soil_moisture', label: 'Moisture', type: 'category', values: ['dry', 'moist', 'wet'], unit: 'class' },
  { layer: 'soilPH', key: 'soil_ph', label: 'pH', type: 'number', min: 0, max: 14, unit: 'pH' },
  { layer: 'soilCharacteristics.texture', key: 'texture', label: 'Texture', type: 'text', suggestions: ['sand', 'loamy sand', 'sandy loam', 'loam', 'silt loam', 'clay loam', 'clay'], unit: 'class' },
  { layer: 'soilCharacteristics.drainage', key: 'drainage', label: 'Drainage', type: 'category', values: ['poor', 'imperfect', 'moderate', 'well', 'rapid'], unit: 'class' },
  { layer: 'soilCharacteristics.effectiveDepthM', key: 'soil_depth_m', label: 'Soil depth', type: 'number', min: 0, max: 30, unit: 'm' },
  { layer: 'soilCharacteristics.compaction', key: 'compaction', label: 'Compaction', type: 'category', values: ['low', 'moderate', 'high'], unit: 'class' },
  { layer: 'soilCharacteristics.organicMatterPct', key: 'organic_matter_pct', label: 'Organic matter', type: 'number', min: 0, max: 100, unit: '%' },
];
const INPUT = new Map(SOIL_INPUTS.map((s) => [s.layer, s]));
// how a statement was obtained -> the evidence status the site model reports for it. An observation is not a measurement.
export const EVIDENCE_KINDS = { observation: { status: 'user_defined', label: 'Observation' }, measurement: { status: 'measured', label: 'Measurement' }, assumption: { status: 'user_defined', label: 'Assumption' }, regional: { status: 'estimated', label: 'Regional source' } };
const VANCOUVER_SOURCE = 'UBC Plants in the Landscape, "Classifying a Site for Planting in Vancouver" (Vancouver Soil Map, 2013): Bose-Heron soil management group';
const r3 = (v) => (v === null || v === undefined ? null : Math.round(v * 1000) / 1000), r4 = (v) => Math.round(v * 1e4) / 1e4, r6 = (v) => Math.round(v * 1e6) / 1e6;
class DesignError extends Error { constructor(code, message) { super(message); this.code = code; } }
const clone = (o) => JSON.parse(JSON.stringify(o));
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

export class DesignWorkspace {
  // scheme: the classification a new design starts with. 'phase02' (sun, one limit at 6 h) stays the default of this class so that
  // earlier callers read what they read before; the app starts new designs with 'habitat'.
  constructor(model, { storage = null, today = null, clock = null, scheme = 'phase02' } = {}) {
    if (!SCHEMES[scheme] || scheme === 'custom') throw new Error('no scheme ' + scheme);
    this.model = model; this.storage = storage; this.defaultScheme = scheme; this.today = today || new Date().toISOString().slice(0, 10); this._clock = clock;
    this.grid = new EnvGrid(model);
    this.storageKey = `gp.design.${model.id}.v1`;
    this.listeners = new Set(); this.tools = new BedTools(this);
    this._blank(); this._sync();
  }
  now() { return this._clock ? this._clock() : new Date().toISOString(); }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, detail = {}) { if (type === 'beds') for (const id of [...(detail.changed || []), ...(detail.removed || [])]) this._ov.delete(id); this._regions.clear(); this.changeSeq++; if (this._tx) { this._tx.events.push(type); return; } for (const fn of this.listeners) fn(type, detail); if (this.storage && this.autosave !== false) this.save(); }

  _blank() {
    const all = this.model.resolveCandidateIds('all'), demoEv = (kind, extra) => ({ kind, status: EVIDENCE_KINDS[kind].status, date: '2026-11-28', ...extra });
    const base = (id, values, evidence, label) => ({ id, scenarioId: 'vancouver-demo', level: 'base', label, values, extent: { ids: ['all'] }, geometry: this.model.getDesignExtent(all).geometry, drawn: false, evidence, origin: 'demo', seq: 0 });
    this.scenarios = {
      observed: { id: 'observed', label: 'Observed / available data', kind: 'observed', revision: 0, records: [], points: [],
        description: 'Only what is documented for this site. Soil is unknown until someone records it; nothing is filled in.' },
      'vancouver-demo': { id: 'vancouver-demo', label: 'Vancouver demo scenario', kind: 'demo', assumption: true, revision: 0, points: [],
        description: 'An experiment, switched on by hand. Texture is the regional description of the upland soil group; pH 6.5 and "moist" are trial values. None of it is a measurement of the Main Mall lawns, and a uniform value adds no spatial difference.',
        records: [
          base('demo.texture', { 'soilCharacteristics.texture': 'coarse: gravelly sandy loam or loamy sand' }, demoEv('regional', { source: VANCOUVER_SOURCE, method: 'regional soil group description applied uniformly', uncertainty: 'regional parent material of the upland; the lawns are built and backfilled soils that were not surveyed' }), 'Regional texture'),
          base('demo.ph', { soilPH: 6.5 }, demoEv('assumption', { method: 'trial value for the demo scenario; no soil test exists', uncertainty: 'not a regional figure and not a measurement' }), 'Trial pH'),
          base('demo.moisture', { soilMoisture: 'moist' }, demoEv('assumption', { method: 'trial value for the demo scenario; no observation exists', uncertainty: 'not derived from terrain, irrigation or drainage records' }), 'Trial moisture'),
        ] },
    };
    this._bedClsCache = new Map(); this.fields = []; this.fieldSeq = 0; this.fieldsRev = 0; this._extra = null; this.workArea = null; this.scheme = this.defaultScheme;
    this.activeScenarioId = 'observed'; this.rule = normalizeRule(DEFAULT_RULE); this.day = DEFAULT_RULE.day; this.variant = DEFAULT_RULE.variant; this.ruleRevision = 1; this.registry = {};
    this.beds = []; this.bedSeq = 0; this.recSeq = 0; this.ptSeq = 0; this.removedLog = []; this.undoStack = []; this.redoStack = [];
    this._ov = new Map(); this._regions = new Map(); this._classKey = null; this.changeSeq = 0; this.condSeq = 0; this._custKey = null;
  }
  get scenario() { return this.scenarios[this.activeScenarioId]; }
  get ruleVersion() { return 'rule.' + this._rk(); }
  _rk(rule = this.rule) { return ruleKey(rule, this._axisExtra()); }
  // axis definitions of the user-defined fields that can sort cells (numbers, categories, yes / no); text never becomes an axis
  _axisExtra(fields = this.fields) { if (fields !== this.fields) return Object.fromEntries(fields.map((f) => ['custom.' + f.fieldId, fieldAxis(f)]).filter((e) => e[1])); if (!this._extra || this._extra.rev !== this.fieldsRev) this._extra = { rev: this.fieldsRev, map: Object.fromEntries(this.fields.map((f) => ['custom.' + f.fieldId, fieldAxis(f)]).filter((e) => e[1])) }; return this._extra.map; }
  _inputDef(layer, fields = this.fields) { if (INPUT.has(layer)) return INPUT.get(layer); if (!layer.startsWith('custom.')) return null; const f = fields.find((k) => k.fieldId === layer.slice(7)); return f ? { layer, key: f.fieldId, label: f.label, type: f.type, values: f.values, min: f.min, max: f.max, unit: f.unit || (f.type === 'number' ? '' : 'class'), custom: true, field: f } : null; }
  get modelVersions() { const s = this.model.doc.site; return { data: s.dataVersion || '1.0.0', geometry: s.geometryVersion, terrain: s.terrainVersion, sun: this.model.sun.analysisVersion, grid: this.grid.version }; }
  // an older data version of this site that the model declares it replaces (same frame, same lattice, same framework ids, framework only grown)
  _superseded(geometryVersion) { return (this.model.doc.site.supersedes || []).find((x) => x.geometryVersion === geometryVersion) || null; }

  // ---------------------------------------------------------------- scenario -> site model overrides (in memory only)
  _sync() {
    const m = this.model; for (const o of m.listOverrides()) if (String(o.id).startsWith('sc:')) m.removeOverride(o.id);
    const recs = [...this.scenario.records].sort((a, b) => (a.level === b.level ? a.seq - b.seq : a.level === 'base' ? -1 : 1));
    for (const rec of recs) for (const [layer, value] of Object.entries(rec.values)) {
      if (layer.startsWith('custom.')) continue;                    // user-defined fields are held per cell here; the site model only knows its own layers
      const ev = rec.evidence;
      m.addOverride({ id: `sc:${rec.id}:${layer}`, layer, geometry: rec.geometry, value, unit: INPUT.get(layer).unit,
        evidence: { status: ev.status, date: ev.date, method: ev.method || EVIDENCE_KINDS[ev.kind].label.toLowerCase(), sourceId: ev.source || null, kind: ev.kind, scenarioId: rec.scenarioId, recordId: rec.id, ...(ev.observedPeriod ? { observedPeriod: ev.observedPeriod } : {}), ...(ev.uncertainty ? { uncertainty: ev.uncertainty } : {}) },
        note: rec.note || null });
    }
    this.condSeq++; this._regions.clear(); this._classKey = null; this._rescheme();
  }
  // the site model changed under the design (01: an existing tree removed or put back): cells, classes and the classes of every
  // bed are computed again from it. Beds, records and the rule are the designer's and are not touched.
  siteChanged(what = {}) { this.grid.invalidate(); this.condSeq++; this._regions.clear(); this._classKey = null; this._rescheme(); this.emit('conditions', { site: what }); }
  setScenario(id) { if (!this.scenarios[id]) throw new DesignError('NO_SCENARIO', 'no scenario ' + id); if (id === this.activeScenarioId) return; this.activeScenarioId = id; this._sync(); this.emit('conditions', { scenario: id }); }

  // ---------------------------------------------------------------- cells and classes (computed on demand, cached)
  _ensure() {
    const key = [this.day, this.variant, this.condSeq, this._rk(), this.activeScenarioId].join('|'); if (key === this._classKey) return;
    this.grid.refresh(this.day, this.variant, this.condSeq + ':' + this.activeScenarioId); this._custom();
    const g = this.grid, rk = this._rk(), X = this._axisExtra(), regKey = rk + '|' + this.activeScenarioId, reg = this.registry[regKey] || (this.registry[regKey] = []), fresh = new Map();
    for (const c of g.list) { c.cls = classify(this.rule, (f) => g.value(c, f), X); if (!reg.includes(c.cls.key) && !fresh.has(c.cls.key)) fresh.set(c.cls.key, c.cls.sort); }
    for (const [k] of [...fresh].sort((a, b) => compareSort(a[1], b[1]))) reg.push(k);         // new combinations take the next numbers; existing numbers never move
    for (const c of g.list) { const n = reg.indexOf(c.cls.key) + 1; c.cls.n = n; c.cls.id = String(n).padStart(2, '0'); c.cls.classKey = `${c.cls.key}@rule.${rk}`; }
    this._classKey = key;
  }
  // values of the user-defined fields per cell: the latest record that covers the cell's sample point wins (same order as the soil overrides)
  _custom() {
    const key = this.condSeq + ':' + this.activeScenarioId + ':' + this.fieldsRev; if (key === this._custKey) return; this._custKey = key;
    for (const c of this.grid.list) c.cust = null;
    const recs = this.scenario.records.filter((r) => Object.keys(r.values).some((k) => k.startsWith('custom.'))).sort((a, b) => (a.level === b.level ? a.seq - b.seq : a.level === 'base' ? -1 : 1));
    for (const rec of recs) { const mp = toMP(rec.geometry), bb = bboxMP(mp);
      for (const c of this.grid.list) { const p = c.sample; if (p[0] < bb[0] || p[0] > bb[2] || p[1] < bb[1] || p[1] > bb[3] || !pointInMP(mp, p[0], p[1])) continue;
        for (const [layer, value] of Object.entries(rec.values)) if (layer.startsWith('custom.')) (c.cust || (c.cust = {}))[layer.slice(7)] = { value, recordId: rec.id, evidence: rec.evidence }; } }
  }
  setRule(rule) { const next = normalizeRule({ day: this.day, variant: this.variant, ...rule }, this._axisExtra()); if (this._rk(next) === this._rk()) return this.rule; this.rule = next; this.scheme = 'custom'; this.ruleRevision++; this._regions.clear(); this.emit('rule', {}); return this.rule; }
  // ---------------------------------------------------------------- classification schemes (Phase 02.1)
  _known(field) { this.grid.refresh(this.day, this.variant, this.condSeq + ':' + this.activeScenarioId); this._custom(); return this.grid.list.some((c) => { const v = this.grid.value(c, field); return v !== null && v !== undefined && v !== ''; }); }
  _schemeRule(id) {
    const marked = this.fields.filter((f) => f.classify && fieldAxis(f)).map((f) => (f.type === 'number' ? { field: 'custom.' + f.fieldId, breaks: f.breaks && f.breaks.length ? f.breaks : fieldAxis(f).defaultBreaks } : { field: 'custom.' + f.fieldId }));
    return normalizeRule({ axes: schemeAxes(id, { known: (f) => this._known(f), marked }), day: this.day, variant: this.variant }, this._axisExtra()); }
  // a scheme follows what is known: called whenever conditions or fields change. Returns true when the rule changed.
  _rescheme() { if (this.scheme === 'custom' || !this.rule) return false; const next = this._schemeRule(this.scheme); if (this._rk(next) === this._rk()) return false; this.rule = next; this.ruleRevision++; this._regions.clear(); this._classKey = null; return true; }
  setScheme(id) { if (!SCHEMES[id]) throw new DesignError('NO_SCHEME', 'no classification scheme ' + id); if (id === this.scheme) return this.rule; if (id === 'custom') { this.scheme = 'custom'; this.emit('rule', { scheme: id }); return this.rule; } const next = this._schemeRule(id); this.scheme = id; if (this._rk(next) !== this._rk()) { this.rule = next; this.ruleRevision++; this._regions.clear(); this._classKey = null; } this.emit('rule', { scheme: id }); return this.rule; }
  // what a rule or a scheme would give, without changing anything: classes and their areas inside an extent
  previewRule(spec, extent) {
    this._ensure(); const X = this._axisExtra(), rule = typeof spec === 'string' ? this._schemeRule(spec) : normalizeRule({ day: this.day, variant: this.variant, ...spec }, X), g = this.grid, by = new Map(); let total = 0;
    for (const c of g.inFrameworks(this._extentIds(extent))) { const k = classify(rule, (f) => g.value(c, f), X); total += c.areaM2; const e = by.get(k.key) || { key: k.key, label: k.label, hasUnknown: k.hasUnknown, sort: k.sort, areaM2: 0, cellCount: 0 }; e.areaM2 += c.areaM2; e.cellCount++; by.set(k.key, e); }
    const classes = [...by.values()].sort((a, b) => compareSort(a.sort, b.sort)).map(({ sort, ...e }) => ({ ...e, areaM2: r4(e.areaM2), share: total ? r4(e.areaM2 / total) : 0 }));
    return { ruleVersion: 'rule.' + this._rk(rule), rule: clone(rule), scenarioId: this.activeScenarioId, areaM2: r4(total), classCount: classes.length, classes, sameAsCurrent: this._rk(rule) === this._rk(), note: 'a preview: the active rule, the class numbers and the overlay are unchanged' };
  }

  // ---------------------------------------------------------------- user-defined condition fields (Phase 02.1)
  listFields() { return clone(this.fields); }
  field(id) { const f = this.fields.find((k) => k.fieldId === id); if (!f) throw new DesignError('NO_FIELD', 'no field ' + id); return f; }
  // -> { ok, errors, field }: checks a definition against the fields that exist; writes nothing
  previewField(def) { const n = normalField(def, { existing: this.fields, reserved: SOIL_INPUTS.map((s) => s.label), today: this.today }); return { ok: !n.errors.length, errors: n.errors, field: n.field }; }
  defineField(def) { const P = this.previewField(def); if (!P.ok) { const e = new DesignError(P.errors[0].code, P.errors[0].message); e.errors = P.errors; throw e; } this.checkpoint('define field'); const f = { ...P.field, createdAt: this.now(), revision: 1, seq: ++this.fieldSeq }; this.fields.push(f); this.fieldsRev++; this._sync(); this.emit('fields', { added: f.fieldId }); return clone(f); }
  // classification use, limits, description, unit label. The type and the allowed values of a field that has records are not changed.
  updateField(id, patch) {
    const f = this.field(id), used = Object.values(this.scenarios).some((s) => s.records.some((r) => ('custom.' + id) in r.values)), next = { ...f, ...patch, fieldId: f.fieldId };
    if (used && (next.type !== f.type || JSON.stringify(next.values || null) !== JSON.stringify(f.values || null))) throw new DesignError('FIELD_IN_USE', `${f.label} has records; its type and values cannot change`);
    const n = normalField(next, { existing: this.fields.filter((k) => k !== f), reserved: SOIL_INPUTS.map((s) => s.label), today: this.today, keepId: f.fieldId }); if (n.errors.length) throw new DesignError(n.errors[0].code, n.errors[0].message);
    if (n.field.classify && !fieldAxis(n.field)) throw new DesignError('NOT_COMPARABLE', `${f.label} is free text: it is kept as evidence and cannot sort cells`);
    this.checkpoint('edit field'); Object.assign(f, n.field, { revision: f.revision + 1, updatedAt: this.now() }); this.fieldsRev++;
    if (this.scheme === 'custom') { const X = this._axisExtra(), axes = this.rule.axes.filter((a) => !a.field.startsWith('custom.') || X[a.field]); if (axes.length !== this.rule.axes.length) { this.rule = normalizeRule({ ...this.rule, axes: axes.length ? axes : DEFAULT_RULE.axes }, X); this.ruleRevision++; } }
    this._sync(); this.emit('fields', { changed: id }); return clone(f);
  }
  removeField(id, { withRecords = false } = {}) {
    const f = this.field(id), key = 'custom.' + id, users = Object.values(this.scenarios).flatMap((s) => s.records.filter((r) => key in r.values).map((r) => r.id));
    if (users.length && !withRecords) { const e = new DesignError('FIELD_IN_USE', `${f.label} is used by ${users.join(', ')}; remove those records first, or confirm to remove their value of this field`); e.records = users; throw e; }
    this.checkpoint('remove field');
    for (const s of Object.values(this.scenarios)) { for (const r of s.records) delete r.values[key]; s.records = s.records.filter((r) => r.level === 'base' || Object.keys(r.values).length); }
    this.fields.splice(this.fields.indexOf(f), 1); this.fieldsRev++;
    if (this.rule.axes.some((a) => a.field === key)) { const axes = this.rule.axes.filter((a) => a.field !== key); this.rule = normalizeRule({ ...this.rule, axes: axes.length ? axes : DEFAULT_RULE.axes }, this._axisExtra()); this.ruleRevision++; }
    this._sync(); this.emit('fields', { removed: id });
  }

  // ---------------------------------------------------------------- physical lawns and the working area (Phase 02.1)
  // A physical lawn is one lawn parcel of the site model. Where an administrative section line cuts it into two framework pieces
  // (lawn.mm.03 = cp.mm.03a + cp.mm.03b) the lawn is still selected, named and focused as one. Cell ids and piece ids are unchanged.
  get lawns() {
    if (this._lawns) return this._lawns; const by = new Map();
    for (const c of this.model.candidates) { const k = c.lawnId || c.id; let e = by.get(k); if (!e) by.set(k, e = { lawnId: k, ids: [], areaM2: 0, sectionIds: [] }); e.ids.push(c.id); e.areaM2 += c.areaM2; if (!e.sectionIds.includes(c.sectionId)) e.sectionIds.push(c.sectionId); }
    return (this._lawns = [...by.values()].map((e, i) => ({ ...e, areaM2: r4(e.areaM2), name: (this.model.byId.get(e.lawnId) || {}).name || 'Lawn ' + String(i + 1).padStart(2, '0') })));      /* a site model may name its parcels (lawn or existing bed) */
  }
  lawnOf(candidateId) { return this.lawns.find((l) => l.ids.includes(candidateId)) || null; }
  // whole lawns only: any piece of a lawn stands for the lawn
  lawnIds(ids) { const set = new Set(); for (const id of this.model.resolveCandidateIds(ids && ids.length ? ids : 'all')) for (const k of (this.lawnOf(id) || { ids: [id] }).ids) set.add(k); return this.model.candidates.map((c) => c.id).filter((i) => set.has(i)); }
  describeIds(ids) { const all = this.model.candidates.length; if (!ids || !ids.length || ids.length === all) return 'Whole site'; const ls = this.lawns.filter((l) => l.ids.some((i) => ids.includes(i))); return ls.length === 1 ? ls[0].name : `${ls.length} lawns`; }
  // The working area is a limit the user sets on purpose ("limit work to the selection"). Selecting, zooming or changing step never sets it.
  // While it is set, new shapes are clipped to it; it can be widened or lifted at any time and existing beds are never changed by it.
  workAreaIds() { return this.workArea ? this.workArea.ids.slice() : null; }
  setWorkArea(ids) {
    const next = ids && ids.length ? this.lawnIds(ids) : null, all = this.model.candidates.length, val = next && next.length < all ? next : null;
    if (JSON.stringify(val) === JSON.stringify(this.workAreaIds())) return this.workArea;
    this.checkpoint(val ? 'limit working area' : 'lift working area'); this.workArea = val ? { ids: val, setAt: this.now() } : null; this.emit('workarea', {}); return this.workArea;
  }
  // areas for the three scopes a number can refer to: the whole site, the working area, a selection
  scopeStats(ids) {
    const fw = this.tools.frameworkMP(ids && ids.length ? ids : 'all'), a = areaMP(fw); let beds = 0, n = 0;
    for (const b of this.beds) { const x = areaMP(intersection(toMP(b.geometry), fw)); if (x > 1e-4) { beds += x; n++; } }
    return { ids: this._extentIds(ids), areaM2: r4(a), bedsAreaM2: r4(beds), bedCount: n, withoutBedM2: r4(a - beds) };
  }
  setSun(day, variant) {
    const d = this.model.sunDays.get(day); if (!d) throw new DesignError('NO_DAY', 'no sun analysis for ' + day); if (!(variant in d.planes)) throw new DesignError('NO_VARIANT', 'no canopy assumption ' + variant);
    if (day === this.day && variant === this.variant) return; this.day = day; this.variant = variant;
    if (this.rule.day) { this.rule = normalizeRule({ ...this.rule, day, variant }, this._axisExtra()); this.ruleRevision++; }
    this._regions.clear(); this.emit('rule', { sun: true });
  }
  _extentIds(extent) { return this.model.resolveCandidateIds(!extent || (Array.isArray(extent) && !extent.length) ? 'all' : extent); }
  _cells(extent) { this._ensure(); return this.grid.inFrameworks(this._extentIds(extent)); }

  // one cell as plain data. compact: plain values plus evidence statuses (the form used in exported files)
  cellJSON(c, { compact = false } = {}) {
    this._ensure(); const g = this.grid, q = g.conditions(c), sc = q.soilCharacteristics, P = q.proximity;
    const head = { cellId: c.id, col: c.col, row: c.row, centre: c.centre, samplePoint: c.sample, sampleMethod: c.sampleMethod, areaM2: r6(c.areaM2), coverage: r6(c.coverage), frameworkIds: c.frameworkIds, geometry: fromMP(g.xyMP(c.mpUV)),
      classId: c.cls.id, classKey: c.cls.classKey, classLabel: c.cls.label, ruleVersion: this.ruleVersion, scenarioId: this.activeScenarioId };
    const rec = (d) => (d.overrideId ? d.overrideId.split(':')[1] : null);
    if (this.fields.length) { head.custom = {}; head.customEvidence = {}; for (const f of this.fields) { const e = c.cust && c.cust[f.fieldId]; head.custom[f.fieldId] = e ? e.value : null; head.customEvidence[f.fieldId] = e ? `${e.evidence.status}:${e.recordId}` : 'unknown'; } }
    if (!compact) return { ...head, conditions: { elevation: q.elevation, slope: q.slope, aspect: q.aspect, sunExposure: q.sunExposure, soilMoisture: q.soilMoisture, soilPH: q.soilPH, soilCharacteristics: sc, proximity: P, underCrownOf: q.underCrownOf },
      evidence: { elevation: q.elevation.evidence, slope: q.slope.evidence, sunExposure: q.sunExposure.evidence, soilMoisture: q.soilMoisture.evidence, soilPH: q.soilPH.evidence, proximity: P.path.evidence }, sunExposureAllDays: c.sunAll, sourceVersions: { ...c.versions, grid: g.version } };
    const soilEv = (d) => (d.value === null || d.value === undefined ? 'unknown' : `${d.evidence.status}:${rec(d) || 'site'}`);
    return { ...head,
      conditions: { elevationM: q.elevation.value, slopePct: q.slope.value, aspectDeg: q.aspect.value, sunHours: q.sunExposure.value, soilMoisture: q.soilMoisture.value, soilPH: q.soilPH.value, texture: sc.texture.value, drainage: sc.drainage.value, soilDepthM: sc.effectiveDepthM.value, compaction: sc.compaction.value, organicMatterPct: sc.organicMatterPct.value,
        distPathM: P.path.value, distBuildingM: P.building.value, distTreeTrunkM: P.treeTrunk.value, distTreeCrownM: P.treeCrown.value, distFixedM: P.fixed.value, distWaterM: P.water.value, underCrownOf: q.underCrownOf },
      evidence: { elevation: q.elevation.evidence.status, slope: q.slope.evidence.status, sunExposure: q.sunExposure.evidence.status, proximity: P.path.evidence.status, soilMoisture: soilEv(q.soilMoisture), soilPH: soilEv(q.soilPH), texture: soilEv(sc.texture), drainage: soilEv(sc.drainage), soilDepthM: soilEv(sc.effectiveDepthM), compaction: soilEv(sc.compaction), organicMatterPct: soilEv(sc.organicMatterPct) } };
  }
  getCells(extent, opts) { return this._cells(extent).map((c) => this.cellJSON(c, opts)); }
  cellAt(x, y) { this._ensure(); return this.grid.at(x, y); }

  // the numbered classes of the active rule and scenario, with their areas inside an extent
  getClassLegend(extent) {
    const cells = this._cells(extent), X = this._axisExtra(), reg = this.registry[this._rk() + '|' + this.activeScenarioId] || [], by = new Map(); let total = 0;
    for (const c of cells) { total += c.areaM2; const e = by.get(c.cls.key) || { areaM2: 0, cellCount: 0, cls: c.cls }; e.areaM2 += c.areaM2; e.cellCount++; by.set(c.cls.key, e); }
    const classes = reg.map((key, i) => {
      const e = by.get(key), bins = e ? e.cls.bins : classify(this.rule, (f) => this._binSample(key, f), X).bins;
      return { classId: String(i + 1).padStart(2, '0'), number: i + 1, classKey: `${key}@${this.ruleVersion}`, label: bins.map((b) => b.label).join(' · '), color: classColor(i + 1), hasUnknown: bins.some((b) => b.unknown),
        conditions: bins.map((b) => ({ field: b.field, group: b.key, label: b.label, min: b.lo ?? null, maxExclusive: b.hi ?? null, unknown: !!b.unknown })), areaM2: r4(e ? e.areaM2 : 0), share: total && e ? r4(e.areaM2 / total) : 0, cellCount: e ? e.cellCount : 0, present: !!e };
    });
    const inRule = new Set(this.rule.axes.map((a) => a.field)), cov = this.coverage(extent), notInRule = {};
    for (const s of SOIL_INPUTS.slice(0, 5)) if (!inRule.has(s.layer)) notInRule[s.layer] = { label: s.label, knownFraction: cov.layers[s.layer].knownFraction };
    return { ruleVersion: this.ruleVersion, ruleRevision: this.ruleRevision, rule: clone(this.rule), scenarioId: this.activeScenarioId, scenarioRevision: this.scenario.revision, day: this.day, variant: this.variant, date: this.model.sunDays.get(this.day).date,
      scheme: this.scheme, schemeLabel: SCHEMES[this.scheme].label,
      axes: this.rule.axes.map((a) => { const d = axisDef(a.field, X); return { field: a.field, label: d.label, unit: d.unit || null, limits: a.breaks || null, groups: a.breaks ? null : d.order, custom: a.field.startsWith('custom.') }; }),
      scope: { ids: this._extentIds(extent), areaM2: r4(total), cellCount: cells.length }, classes, classCount: classes.filter((c) => c.present).length, soilNotInRule: notInRule,
      partial: Object.values(notInRule).some((v) => v.knownFraction < 1) || classes.some((c) => c.present && c.hasUnknown),
      note: 'Classes group cells with like conditions under this rule. They are not a suitability rating, and the limits are working limits, not plant thresholds. Conditions outside the rule stay in every cell record.' };
  }
  // a value that falls into the stated group of a class key, for labelling a class that is not present in the extent
  _binSample(key, field) { const part = key.split('|').find((p) => p.startsWith(field + ':')), k = part ? part.slice(field.length + 1) : 'unknown', a = this.rule.axes.find((x) => x.field === field); if (k === 'unknown') return null; if (!a.breaks) return k; const i = +k.slice(1); return i === 0 ? a.breaks[0] - 1e-6 : a.breaks[i - 1]; }

  // share of an extent for which each soil condition is known, by cell area
  coverage(extent) {
    const cells = this._cells(extent), layers = {}; let total = 0; for (const c of cells) total += c.areaM2;
    for (const s of SOIL_INPUTS) { let known = 0; const byStatus = {}; for (const c of cells) { const d = s.layer === 'soilMoisture' ? c.dyn.soilMoisture : s.layer === 'soilPH' ? c.dyn.soilPH : c.dyn.soilCharacteristics[s.layer.slice(20)]; if (d.value !== null && d.value !== undefined) { known += c.areaM2; const k = d.evidence.kind || d.evidence.status; byStatus[k] = (byStatus[k] || 0) + c.areaM2; } }
      for (const k of Object.keys(byStatus)) byStatus[k] = r4(byStatus[k]);
      layers[s.layer] = { label: s.label, knownAreaM2: r4(known), unknownAreaM2: r4(total - known), knownFraction: total ? r4(known / total) : 0, byEvidenceM2: byStatus }; }
    const custom = {}; for (const f of this.fields) { let known = 0; for (const c of cells) { const e = c.cust && c.cust[f.fieldId]; if (e && e.value !== null && e.value !== undefined) known += c.areaM2; } custom[f.fieldId] = { label: f.label, knownAreaM2: r4(known), unknownAreaM2: r4(total - known), knownFraction: total ? r4(known / total) : 0 }; }
    return { ids: this._extentIds(extent), areaM2: r4(total), cellCount: cells.length, scenarioId: this.activeScenarioId, layers, ...(this.fields.length ? { custom } : {}) };
  }

  // ---------------------------------------------------------------- condition records: preview, then apply
  _normalDraft(d, fields = this.fields) {
    const errors = [], values = {};
    for (const [layer, raw] of Object.entries(d.values || {})) {
      const def = this._inputDef(layer, fields); if (!def) { errors.push({ code: 'UNKNOWN_FIELD', message: `unknown condition "${layer}"` }); continue; }
      if (raw === null || raw === undefined || raw === '') continue;                       // not stated: this field is left as it is
      if (def.custom) { const r = checkFieldValue(def.field, raw); if (r.error) errors.push({ code: r.code, message: r.error }); else values[layer] = r.value; continue; }
      if (def.type === 'number') { const v = typeof raw === 'number' ? raw : Number(String(raw).trim()); if (!Number.isFinite(v) || v < def.min || v > def.max) errors.push({ code: 'OUT_OF_RANGE', message: `${def.label} must be a number from ${def.min} to ${def.max}${def.unit === 'm' ? ' m' : ''} (got "${raw}")` }); else values[layer] = v; }
      else if (def.type === 'category') { const v = String(raw).trim().toLowerCase(); if (!def.values.includes(v)) errors.push({ code: 'BAD_VALUE', message: `${def.label} must be one of ${def.values.join(', ')} (got "${raw}")` }); else values[layer] = v; }
      else { const v = String(raw).trim(); if (v.length > 80) errors.push({ code: 'BAD_VALUE', message: `${def.label} is too long` }); else values[layer] = v; }
    }
    if (!Object.keys(values).length && !errors.length) errors.push({ code: 'NO_VALUE', message: 'state at least one condition' });
    const e = d.evidence || {}, kind = e.kind || 'observation';
    if (!EVIDENCE_KINDS[kind] || kind === 'regional') errors.push({ code: 'BAD_EVIDENCE', message: 'evidence must be observation, measurement or assumption' });
    if (!isDate(e.date)) errors.push({ code: 'BAD_DATE', message: 'date must be YYYY-MM-DD' }); else if (e.date > this.today) errors.push({ code: 'BAD_DATE', message: `date ${e.date} is in the future` });
    if (kind === 'measurement' && !String(e.method || '').trim()) errors.push({ code: 'NO_METHOD', message: 'a measurement needs its method (instrument, laboratory, depth)' });
    const evidence = EVIDENCE_KINDS[kind] ? { kind, status: EVIDENCE_KINDS[kind].status, date: e.date, method: String(e.method || '').trim() || null, source: String(e.source || '').trim() || null, observedPeriod: String(e.observedPeriod || '').trim() || null, ...(kind === 'assumption' ? { uncertainty: 'assumption, not an observation' } : {}) } : null;
    let geometry = null, extent = null, clippedM2 = 0, drawn = false;
    try {
      if (d.extentIds && d.extentIds.length) { const ids = this.model.resolveCandidateIds(d.extentIds); extent = { ids }; geometry = this.model.getDesignExtent(ids).geometry; if (!geometry) throw new Error('the extent is empty'); }
      else if (d.geometry) { const mp = toMP(d.geometry), v = validateMP(mp); if (!v.ok) throw new Error(v.errors[0].message); const fw = this.tools.frameworkMP('all'), norm = union(mp), inside = snapMP(intersection(norm, fw)); clippedM2 = areaMP(difference(norm, fw)); if (areaMP(inside) < 1e-4) throw new Error('the area lies outside the plantable area'); geometry = fromMP(inside); drawn = true; }
      else throw new Error('choose an extent or draw an area');
    } catch (x) { errors.push({ code: 'BAD_EXTENT', message: x.message }); }
    return { errors, draft: { values, evidence, geometry, extent, drawn, note: String(d.note || '').trim() || null, origin: d.origin || 'manual', pointId: d.pointId || null }, clippedM2 };
  }
  // -> { ok, errors, draft, areaM2, cells, cellAreaM2, changes: { layer: { to, from: { value: m2 } , changedM2 } }, conflicts, coverageAfter }
  previewRecord(d) {
    this._ensure(); const n = this._normalDraft(d), P = { ok: !n.errors.length, errors: n.errors, draft: n.draft, clippedM2: r4(n.clippedM2), changes: {}, conflicts: [], cells: 0, cellAreaM2: 0, areaM2: 0 };
    if (!P.ok) return P;
    const mp = toMP(n.draft.geometry), bb = bboxMP(mp), g = this.grid, hit = g.list.filter((c) => c.sample[0] >= bb[0] && c.sample[0] <= bb[2] && c.sample[1] >= bb[1] && c.sample[1] <= bb[3] && pointInMP(mp, c.sample[0], c.sample[1]));
    P.areaM2 = r4(areaMP(mp)); P.cells = hit.length; P.cellAreaM2 = r4(hit.reduce((a, c) => a + c.areaM2, 0)); P.cellIds = hit.map((c) => c.id);
    if (!hit.length) { P.ok = false; P.errors.push({ code: 'NO_CELL', message: 'No cell is sampled inside this area (conditions are held per 1 m cell). Draw a larger area.' }); return P; }
    const users = this.scenario.records.filter((r) => r.level === 'user');
    for (const [layer, to] of Object.entries(n.draft.values)) {
      const from = {}; let changed = 0; const clash = new Map();
      for (const c of hit) {
        const cur = g.value(c, layer), k = cur === null || cur === undefined ? 'unknown' : String(cur); from[k] = (from[k] || 0) + c.areaM2; if (k !== String(to)) changed += c.areaM2;
        for (let i = users.length - 1; i >= 0; i--) { const r = users[i]; if (!(layer in r.values) || !pointInMP(toMP(r.geometry), c.sample[0], c.sample[1])) continue; if (String(r.values[layer]) !== String(to)) { const e = clash.get(r.id) || { recordId: r.id, layer, label: this._inputDef(layer).label, theirValue: r.values[layer], newValue: to, cells: 0, areaM2: 0 }; e.cells++; e.areaM2 += c.areaM2; clash.set(r.id, e); } break; }
      }
      for (const k of Object.keys(from)) from[k] = r4(from[k]);
      P.changes[layer] = { label: this._inputDef(layer).label, to, from, changedM2: r4(changed) };
      for (const e of clash.values()) { e.areaM2 = r4(e.areaM2); P.conflicts.push(e); }
    }
    const cov = this.coverage('all'), total = cov.areaM2; P.coverageAfter = {};
    for (const layer of Object.keys(n.draft.values)) { const nowUnknown = hit.reduce((a, c) => a + (g.value(c, layer) === null || g.value(c, layer) === undefined ? c.areaM2 : 0), 0), L = layer.startsWith('custom.') ? cov.custom[layer.slice(7)] : cov.layers[layer]; P.coverageAfter[layer] = { label: this._inputDef(layer).label, before: L.knownFraction, after: r4((L.knownAreaM2 + nowUnknown) / total) }; }
    // what the record would do to the classes of the active rule (the rule itself may gain an axis when a scheme follows what is known)
    P.basis = { scenarioId: this.activeScenarioId, scenarioRevision: this.scenario.revision, fieldsRev: this.fieldsRev };
    return P;
  }
  // Conflicts with an earlier record of the user must be acknowledged; the newer record then wins where they overlap, and the earlier one is kept.
  applyRecord(d, { acknowledgeConflicts = false } = {}) {
    const P = d && d.draft && d.changes ? d : this.previewRecord(d);
    if (!P.ok) throw new DesignError(P.errors[0].code, P.errors[0].message);
    if (P.conflicts.length && !acknowledgeConflicts) { const e = new DesignError('CONDITION_CONFLICT', `differs from ${P.conflicts.map((c) => `${c.recordId} (${c.label} ${c.theirValue})`).join(', ')}; confirm to let the new record take precedence there`); e.conflicts = P.conflicts; throw e; }
    this.checkpoint('condition');
    const rec = { id: 'rec.' + String(++this.recSeq).padStart(3, '0'), scenarioId: this.activeScenarioId, level: 'user', seq: this.recSeq, ...clone(P.draft), areaM2: P.areaM2, cellAreaM2: P.cellAreaM2, cells: P.cells, createdAt: this.now(), overrides: P.conflicts.map((c) => ({ recordId: c.recordId, layer: c.layer, areaM2: c.areaM2 })) };
    this.scenario.records.push(rec); this.scenario.revision++;
    if (rec.pointId) { const p = this.scenario.points.find((q) => q.id === rec.pointId); if (p) p.appliedAs = rec.id; }
    this._sync(); this.emit('conditions', { added: rec.id }); return rec;
  }
  removeRecord(id) { const s = this.scenario, i = s.records.findIndex((r) => r.id === id); if (i < 0) throw new DesignError('NO_RECORD', 'no record ' + id); if (s.records[i].level === 'base') throw new DesignError('BASE_RECORD', 'this value belongs to the scenario itself; switch back to "Observed data" to drop it'); this.checkpoint('remove condition'); s.records.splice(i, 1); for (const p of s.points) if (p.appliedAs === id) p.appliedAs = null; s.revision++; this._sync(); this.emit('conditions', { removed: id }); }
  resetScenario() { const s = this.scenario; if (!s.records.some((r) => r.level === 'user') && !s.points.length) return; this.checkpoint('reset conditions'); s.records = s.records.filter((r) => r.level === 'base'); s.points = []; s.revision++; this._sync(); this.emit('conditions', { reset: true }); }
  listRecords() { return clone(this.scenario.records.map(({ geometry, ...r }) => ({ ...r, areaM2: r.areaM2 ?? r4(areaMP(toMP(geometry))) }))); }
  recordGeometry(id) { const r = this.scenario.records.find((k) => k.id === id); return r ? r.geometry : null; }
  // Point evidence (a sample at one place) is kept as a point. It changes no cell until a person gives it an area.
  addPoints(points) { if (!points.length) return []; this.checkpoint('point evidence'); const out = []; for (const p of points) { const c = this.grid.at(p.x, p.y), q = this.model.querySiteAt(p.x, p.y, { proximity: false }); const rec = { id: 'pt.' + String(++this.ptSeq).padStart(3, '0'), scenarioId: this.activeScenarioId, x: p.x, y: p.y, values: p.values, evidence: p.evidence, origin: p.origin || 'csv', cellId: c ? c.id : null, frameworkId: q.candidateId, appliedAs: null }; this.scenario.points.push(rec); out.push(rec); } this.scenario.revision++; this.emit('conditions', { points: out.map((p) => p.id) }); return out; }
  // a draft that would give a point an area: its own cell, or the whole lawn piece it lies on
  pointDraft(pointId, scope = 'cell') {
    const p = this.scenario.points.find((q) => q.id === pointId); if (!p) throw new DesignError('NO_POINT', 'no point ' + pointId);
    if (scope === 'piece') { if (!p.frameworkId) throw new DesignError('OUTSIDE', 'the point is not on a plantable lawn piece'); return { values: p.values, evidence: p.evidence, extentIds: [p.frameworkId], origin: p.origin, pointId, note: `spread from point ${p.id} to the whole piece by the user` }; }
    const c = p.cellId && this.grid.cells.get(p.cellId); if (!c) throw new DesignError('OUTSIDE', 'the point is not on a plantable cell');
    return { values: p.values, evidence: p.evidence, geometry: fromMP(this.grid.xyMP(c.mpUV)), origin: p.origin, pointId, note: `point ${p.id} applied to its 1 m cell` };
  }
  removePoint(id) { const s = this.scenario, i = s.points.findIndex((p) => p.id === id); if (i < 0) return; this.checkpoint('remove point'); s.points.splice(i, 1); s.revision++; this.emit('conditions', {}); }

  // ---------------------------------------------------------------- beds and overlay
  getBeds() { return clone(this.beds); }
  bedUV(bed) { return this.grid.uvMP(toMP(bed.geometry)); }
  _fragments(bed) { let o = this._ov.get(bed.bedId); if (!o || o.revision !== bed.revision) { const fr = bedFragments(this.grid, this.bedUV(bed)); o = { revision: bed.revision, fragments: fr, computedAt: this.now() }; this._ov.set(bed.bedId, o); } return o; }
  // ---- BED-SPECIFIC PRIORITY (R3.2). The Design Priority of Zones is one classification for all beds (the global one), and a
  // bed may be read by another: `bed.priority` = a scheme id. That bed's cells are then classified by that scheme's rule, here,
  // for that bed only: no other bed, no condition value and no geometry is touched. A class of such a bed carries the rule it
  // comes from in its key (`…@rule.<key>`), so classes are only ever merged across beds that are read by the SAME rule; its
  // short id is prefixed (L01, H01, S01) so that it cannot be mistaken for class 01 of the global rule.
  bedPriority(bed) { const p = bed && bed.priority; return p && SCHEMES[p] && p !== 'custom' && p !== 'phase02' ? p : null; }
  _bedCls(bed) {
    const p = this.bedPriority(bed); if (!p) return null; const rule = this._schemeRule(p), rk = this._rk(rule); if (rk === this._rk()) return null;
    this._ensure(); const key = [p, rk, this._classKey, bed.revision].join('|'), had = this._bedClsCache.get(bed.bedId); if (had && had.key === key) return had;
    const g = this.grid, X = this._axisExtra(), regKey = rk + '|' + this.activeScenarioId, reg = this.registry[regKey] || (this.registry[regKey] = []), by = new Map(), fresh = new Map();
    for (const f of this._fragments(bed).fragments) { const c = f.cell, k = classify(rule, (fld) => g.value(c, fld), X); by.set(c, k); if (!reg.includes(k.key) && !fresh.has(k.key)) fresh.set(k.key, k.sort); }
    for (const [k] of [...fresh].sort((a, b) => compareSort(a[1], b[1]))) reg.push(k);
    const tag = { habitat: 'H', light: 'L', spatial: 'S' }[p] || 'B';
    for (const k of by.values()) { const n = reg.indexOf(k.key) + 1; k.n = n; k.id = tag + String(n).padStart(2, '0'); k.classKey = `${k.key}@rule.${rk}`; }
    const m = { key, by, rule, rk, scheme: p }; this._bedClsCache.set(bed.bedId, m); return m;
  }
  clsIn(bed, cell) { const m = this._bedCls(bed); return m ? m.by.get(cell) : cell.cls; }
  // the classification a bed is read by: { scheme, schemeLabel, own (true = its own priority), ruleVersion, axes }
  bedScheme(bed) { const m = this._bedCls(bed), X = this._axisExtra(), rule = m ? m.rule : this.rule, scheme = m ? m.scheme : this.scheme;
    return { scheme, schemeLabel: SCHEMES[scheme].label, own: !!m, ruleVersion: 'rule.' + (m ? m.rk : this._rk()), axes: rule.axes.map((a) => { const d = axisDef(a.field, X); return { field: a.field, label: d.label, unit: d.unit || null, limits: a.breaks || null, groups: a.breaks ? null : d.order, custom: a.field.startsWith('custom.') }; }) }; }
  // null = follow the global priority. One bed, nothing else.
  setBedPriority(bedId, scheme) { const bed = this.beds.find((b) => b.bedId === bedId); if (!bed) throw new DesignError('NO_BED', 'no bed ' + bedId); const next = scheme && SCHEMES[scheme] && scheme !== 'custom' ? scheme : null; if ((bed.priority || null) === next) return bed; this.checkpoint('bed priority'); if (next) bed.priority = next; else delete bed.priority; this._bedClsCache.delete(bedId); this._regions.clear(); this.emit('rule', { bed: bedId, priority: next }); return bed; }
  // the legend of the classes a bed is read by (its own priority, or the global legend)
  bedClassLegend(bed) { const m = this._bedCls(bed); if (!m) return this.getClassLegend('all').classes; const seen = new Map(); for (const k of m.by.values()) if (!seen.has(k.id)) seen.set(k.id, { classId: k.id, number: k.n, classKey: k.classKey, label: k.label, color: classColor(k.n), hasUnknown: k.hasUnknown, conditions: k.bins.map((b) => ({ field: b.field, group: b.key, label: b.label, min: b.lo ?? null, maxExclusive: b.hi ?? null, unknown: !!b.unknown })), present: true }); return [...seen.values()].sort((a, b) => a.number - b.number); }
  // merged class regions of a bed for drawing and for counting contiguous parts: { classId -> { mpUV, parts: [{ areaM2, label: [u, v] }] } }
  bedRegions(bed) {
    this._ensure(); const key = bed.bedId + '|' + bed.revision + '|' + this._classKey + '|' + (this.bedPriority(bed) || ''); if (this._regions.has(key)) return this._regions.get(key);
    const fr = this._fragments(bed).fragments, buv = this.bedUV(bed), out = new Map(), nOf = new Map(); for (const f of fr) { const k = this.clsIn(bed, f.cell); nOf.set(k.id, k); }
    for (const [id, full] of this.grid.regions(fr.map((f) => f.cell), (c) => this.clsIn(bed, c).id)) { const mp = intersection(full, buv); out.set(id, { n: nOf.get(id).n, hasUnknown: nOf.get(id).hasUnknown, mpUV: mp, areaM2: areaMP(mp), parts: mp.map((p) => { const l = labelPoint(p); return { areaM2: polyArea(p), label: [l[0], l[1]], clearance: l[2] }; }) }); }
    this._regions.set(key, out); return out;
  }
  getBedOverlay(bedId, { fragments = true, compact = true } = {}) {
    this._ensure(); const bed = this.tools.bed(bedId), o = this._fragments(bed), g = this.grid, fr = o.fragments, total = fr.reduce((a, f) => a + f.areaM2, 0), by = new Map(), regions = this.bedRegions(bed);
    const BS = this.bedScheme(bed); for (const f of fr) { const kc = this.clsIn(bed, f.cell), k = kc.id; let e = by.get(k); if (!e) by.set(k, e = { cls: kc, items: [] }); e.items.push(f); }
    const byClass = [...by.values()].sort((a, b) => a.cls.n - b.cls.n).map((e) => { const a = e.items.reduce((s, f) => s + f.areaM2, 0), reg = regions.get(e.cls.id); return { classId: e.cls.id, classKey: e.cls.classKey, label: e.cls.label, hasUnknown: e.cls.hasUnknown, color: classColor(e.cls.n), areaM2: r4(a), share: total ? r4(a / total) : 0, fragmentCount: e.items.length, contiguousParts: reg ? reg.parts.length : null, stats: conditionStats(g, e.items) }; });
    const out = { bedId: bed.bedId, name: bed.name, bedRevision: bed.revision, areaM2: bed.areaM2, frameworkIds: bed.frameworkIds, scenarioId: this.activeScenarioId, scenarioRevision: this.scenario.revision, ruleVersion: BS.ruleVersion, priority: { scheme: BS.scheme, label: BS.schemeLabel, own: BS.own, axes: BS.axes }, day: this.day, variant: this.variant, modelVersions: this.modelVersions,
      closure: (() => { const c = closure(areaMP(toMP(bed.geometry)), fr); return { bedAreaM2: r4(c.bedAreaM2), fragmentAreaM2: r4(c.fragmentAreaM2), differenceM2: Math.round(c.differenceM2 * 1e9) / 1e9, toleranceM2: c.toleranceM2, closed: c.closed }; })(),
      fragmentCount: fr.length, classCount: byClass.length, byClass, stats: conditionStats(g, fr),
      contiguity: 'parts of one class inside the bed that share an edge are one part; parts that meet only at a corner, or not at all, are separate and keep the same class number',
      regions: byClass.map((c) => { const reg = regions.get(c.classId); return { classId: c.classId, areaM2: r4(reg.areaM2), geometry: fromMP(g.xyMP(reg.mpUV)), parts: reg.parts.map((p) => ({ areaM2: r4(p.areaM2), labelPoint: g.m.xy(p.label[0], p.label[1]).map(r3) })) }; }) };
    if (fragments) out.fragments = fr.map((f) => { const cj = this.cellJSON(f.cell, { compact }); return { fragmentId: `${bed.bedId}:${f.cell.id}`, bedId: bed.bedId, bedRevision: bed.revision, cellId: f.cell.id, classId: this.clsIn(bed, f.cell).id, classKey: this.clsIn(bed, f.cell).classKey, areaM2: r6(f.areaM2), coverageOfCell: r6(f.areaM2 / f.cell.areaM2), coverageOfSquare: r6(f.areaM2), geometry: fromMP(g.xyMP(f.mpUV)), conditions: cj.conditions, evidence: cj.evidence, scenarioId: this.activeScenarioId, ruleVersion: BS.ruleVersion, modelVersion: this.modelVersions.geometry }; });
    return out;
  }
  // all beds together: totals by class, designed and undesigned area of the framework
  getOverlaySummary() {
    this._ensure(); const by = new Map(); let bedsArea = 0; const perBed = [];
    for (const bed of this.beds) { const fr = this._fragments(bed).fragments; bedsArea += bed.areaM2; const cl = {}; for (const f of fr) { const c = this.clsIn(bed, f.cell); cl[c.id] = (cl[c.id] || 0) + f.areaM2; const e = by.get(c.id) || { classId: c.id, classKey: c.classKey, label: c.label, hasUnknown: c.hasUnknown, color: classColor(c.n), n: c.n, own: c.id !== f.cell.cls.id, areaM2: 0 }; e.areaM2 += f.areaM2; by.set(c.id, e); } perBed.push({ bedId: bed.bedId, name: bed.name, areaM2: bed.areaM2, priority: this.bedScheme(bed).scheme, ownPriority: !!this._bedCls(bed), byClassM2: Object.fromEntries(Object.entries(cl).map(([k, v]) => [k, r4(v)])) }); }
    const fwArea = this.model.getDesignExtent('all').areaM2;
    return { bedCount: this.beds.length, bedsAreaM2: r4(bedsArea), frameworkAreaM2: fwArea, undesignedAreaM2: r4(fwArea - bedsArea), undesignedNote: 'area of the framework without a bed stays existing lawn; nothing is planted there', byClass: [...by.values()].sort((a, b) => (a.own ? 1 : 0) - (b.own ? 1 : 0) || a.n - b.n).map(({ n, ...e }) => ({ ...e, areaM2: r4(e.areaM2), share: bedsArea ? r4(e.areaM2 / bedsArea) : 0 })), perBed };
  }
  bedAt(x, y) { for (let i = this.beds.length - 1; i >= 0; i--) if (pointInMP(toMP(this.beds[i].geometry), x, y)) return this.beds[i]; return null; }
  // Everything known at one point: the exact site query, the cell that holds it, its class, the bed it is in.
  queryAt(x, y) {
    this._ensure(); const site = this.model.querySiteAt(x, y, { day: this.day, variant: this.variant }), c = site.candidatePlantable ? this.grid.at(x, y) : null, bed = this.bedAt(x, y);
    return { x, y, plantable: !!site.candidatePlantable, frameworkId: site.candidateId, cell: c ? this.cellJSON(c, { compact: true }) : null, classId: c ? c.cls.id : null, classKey: c ? c.cls.classKey : null, classLabel: c ? c.cls.label : null,
      bed: bed ? { bedId: bed.bedId, name: bed.name, revision: bed.revision } : null, fragmentId: bed && c ? `${bed.bedId}:${c.id}` : null, site, scenarioId: this.activeScenarioId, ruleVersion: this.ruleVersion,
      note: 'site = exact query at the point; cell = the 1 m sampling unit that holds it (class and soil scenario values are per cell)' };
  }

  // ---------------------------------------------------------------- the design context handed to later phases
  getDesignContext({ extent = 'all', cells = true, fragments = true } = {}) {
    this._ensure(); const m = this.model, D = m.doc, ids = this._extentIds(extent), g = this.grid, E = D.environment;
    const sc = (s) => ({ id: s.id, label: s.label, kind: s.kind, assumption: !!s.assumption, description: s.description, revision: s.revision, records: clone(s.records.map((r) => ({ ...r, areaM2: r.areaM2 ?? r4(areaMP(toMP(r.geometry))) }))), points: clone(s.points) });
    return {
      schema: DESIGN_SCHEMA, schemaVersion: DESIGN_SCHEMA_VERSION, apiVersion: DESIGN_API_VERSION, exportedAt: this.now(), phase: '02 spatial design and environmental overlay',
      site: { id: m.id, name: D.site.name, siteSchemaVersion: D.schemaVersion, dataVersion: (D.site.dataVersion || '1.0.0') + (m.removedKey ? '+trees.' + hash8(m.removedKey) : ''), modelVersions: this.modelVersions },      // existing trees removed in 01 are a different site to design on: what was checked against the other one is out of date
      frame: { name: 'UBC-MM-LOCAL-2026', units: 'metres', crs: D.georef.crs || 'EPSG:26910', definition: 'x = grid east, y = grid north of EPSG:26910 minus the origin; z = orthometric height', originEN: D.georef.origin || D.georef.originEN || null, originLonLat: D.georef.originLonLat, mallAxis: D.georef.mallAxis, verticalDatum: D.terrain.verticalDatum },
      units: { length: 'm', area: 'm2', sunExposure: 'h/day of potential direct sun (clear sky)', slope: '%', soilPH: 'pH', soilDepth: 'm' },
      grid: { ...g.spec, version: g.version },
      sun: { day: this.day, date: m.sunDays.get(this.day).date, variant: this.variant, variantMeaning: m.sun.variants[this.variant], analysisVersion: m.sun.analysisVersion, note: 'shade includes every building in the UBC record, among them the buildings under construction at their recorded height; clear-sky geometry, not field-checked' },
      scenario: sc(this.scenario), scenarios: Object.values(this.scenarios).map(sc), activeScenarioId: this.activeScenarioId,
      extensions: [clone(DESIGN_EXTENSION)],
      classification: { scheme: this.scheme, schemeLabel: SCHEMES[this.scheme].label, schemes: Object.fromEntries(Object.entries(SCHEMES).map(([k, v]) => [k, v.hint])), note: 'the scheme names where the axes of the rule came from; rule.version and classKey identify the classes' },
      customFields: clone(this.fields), workingArea: this.workArea ? { locked: true, ...clone(this.workArea), areaM2: this.scopeStats(this.workArea.ids).areaM2 } : { locked: false, ids: null, note: 'no limit: the whole plantable framework can be designed' },
      lawns: clone(this.lawns),
      rule: { version: this.ruleVersion, revision: this.ruleRevision, ...clone(this.rule), method: 'deterministic rule: numeric conditions split at stated limits (a value equal to a limit belongs to the upper group), categories as stated, missing values as "unknown"' },
      classRegistry: clone(this.registry), classLegend: this.getClassLegend(ids),
      evidenceCatalog: { elevation: D.terrain.evidence, slope: E.slope.evidence, sunExposure: m.sun.evidence, proximity: E.proximity.evidence, soilUnknown: E.soilMoisture.evidence, soilValues: 'see scenario.records[].evidence; a cell names the record as "<status>:<record id>"' },
      framework: ids.map((id) => { const c = m.byId.get(id); return { id, sectionId: c.sectionId, lawnId: c.lawnId, areaM2: c.areaM2, geometry: c.geometry, cellCount: g.byFramework.get(id).length }; }),
      constraints: { knownExclusions: 'the framework is the candidatePlantable layer of the site model: ' + ((m.candidates[0] && m.candidates[0].evidence && m.candidates[0].evidence.method) || 'existing lawn minus hard landscape, buildings and water features'), frameworkRule: (D.site.plantableFramework && D.site.plantableFramework.rule) || 1, notVerified: ['tree root zones', 'irrigation', 'buried services', 'soil (unless a scenario record says otherwise)', 'sun exposure is not field-checked'], permission: 'the framework is a candidate mask for study, not a construction permission' },
      coverage: this.coverage(ids),
      cells: cells ? this._cells(ids).map((c) => this.cellJSON(c, { compact: true })) : null,
      beds: clone(this.beds), bedSeq: this.bedSeq, overlay: { summary: this.getOverlaySummary(), byBed: Object.fromEntries(this.beds.map((b) => [b.bedId, this.getBedOverlay(b.bedId, { fragments, compact: true })])) },
      toolContract: TOOL_SCHEMAS.map((t) => t.name),
      notes: ['Cells are 1 m sampling units, not plant positions. Classes are not suitability ratings.', 'Bed geometry is the designer\'s; the overlay is derived from it and never changes it.', 'Scenario values are working data. The site model files are not modified by anything in this file.'],
    };
  }

  // Restore a design from a context file. Everything is checked first; nothing is written if anything is wrong.
  // Derived parts (cells, classes, overlay) are recomputed from the site model, never read back from the file.
  importContext(ctx) {
    const errors = [], warnings = [], bad = (m) => errors.push(m);
    if (!ctx || typeof ctx !== 'object') throw new DesignError('BAD_FILE', 'not a JSON object');
    if (ctx.schema !== DESIGN_SCHEMA) throw new DesignError('BAD_SCHEMA', `not a design context file (schema "${ctx.schema}")`);
    const [maj, min] = String(ctx.schemaVersion || '').split('.'), [cmaj, cmin] = DESIGN_SCHEMA_VERSION.split('.');
    if (maj !== cmaj || min !== cmin) throw new DesignError('BAD_VERSION', `schema version ${ctx.schemaVersion} is not readable by ${DESIGN_SCHEMA_VERSION}`);
    const V = this.modelVersions, fv = (ctx.site && ctx.site.modelVersions) || {};
    if (!ctx.site || ctx.site.id !== this.model.id) bad(`made for site "${ctx.site && ctx.site.id}", this is "${this.model.id}"`);
    const older = fv.geometry !== V.geometry ? this._superseded(fv.geometry) : null;
    if (fv.geometry !== V.geometry && !older) bad(`made for geometry version ${fv.geometry}; the site model is ${V.geometry}`);
    if (older) {
      const a = ctx.grid || {}, b = this.grid.spec; if (!['u0', 'v0', 'nu', 'nv', 'cellM'].every((k) => a[k] === b[k])) bad('made on a different cell lattice');
      warnings.push(`This design was drawn on site data ${older.dataVersion}. The plantable area has grown since (site data ${V.data}): beds and condition records are kept as drawn; cells, classes and the overlay are recomputed.`);
    } else if (fv.grid !== V.grid) bad(`made for cell grid ${fv.grid}; the grid is ${V.grid}`);
    if (fv.terrain !== V.terrain) warnings.push(`terrain version differs (${fv.terrain} / ${V.terrain}): elevation and slope are recomputed from the current model`);
    if (fv.sun !== V.sun) warnings.push(`sun analysis version differs (${fv.sun} / ${V.sun}): classes are recomputed from the current analysis`);
    // Phase 02.1 blocks are optional: a file written by Phase 02 has none of them and is read as before
    const fields = []; if (ctx.customFields !== undefined && !Array.isArray(ctx.customFields)) bad('customFields must be a list');
    for (const f of Array.isArray(ctx.customFields) ? ctx.customFields : []) { const n = normalField(f, { existing: fields, reserved: SOIL_INPUTS.map((s) => s.label), today: this.today, keepId: f && f.fieldId }); if (n.errors.length) { bad(`field "${f && f.label}": ${n.errors[0].message}`); continue; } fields.push({ ...n.field, createdAt: f.createdAt || this.now(), revision: Number.isInteger(f.revision) ? f.revision : 1, seq: Number.isInteger(f.seq) ? f.seq : fields.length + 1 }); }
    const X = this._axisExtra(fields), scheme = ctx.classification && SCHEMES[ctx.classification.scheme] ? ctx.classification.scheme : null;
    let workArea = null; if (ctx.workingArea && ctx.workingArea.locked) { try { const ids = this.lawnIds(ctx.workingArea.ids); if (!ids.length) throw new Error('empty'); workArea = { ids, setAt: ctx.workingArea.setAt || this.now() }; } catch (e) { bad('workingArea: ' + (e.message || e)); } }
    let rule = null; try { rule = normalizeRule(ctx.rule, X); } catch (e) { bad('rule: ' + e.message); }
    const day = ctx.sun && ctx.sun.day, variant = ctx.sun && ctx.sun.variant; if (!this.model.sunDays.get(day) || !(variant in (this.model.sunDays.get(day) || { planes: {} }).planes)) bad('sun day or canopy assumption not in the site model');
    if (!Array.isArray(ctx.scenarios) || !this.scenarios[ctx.activeScenarioId]) bad('scenarios missing or the active scenario is unknown');
    const fw = this.tools.frameworkMP('all'), beds = [];
    if (!Array.isArray(ctx.beds)) bad('beds missing');
    else for (const b of ctx.beds) {
      const mp = b && b.geometry ? toMP(b.geometry) : [], v = validateMP(mp);
      if (!b || typeof b.bedId !== 'string' || !/^bed\.\d+$/.test(b.bedId) || beds.some((k) => k.bedId === b.bedId)) { bad(`bed id "${b && b.bedId}" is missing, malformed or repeated`); continue; }
      if (!v.ok) { bad(`${b.bedId}: ${v.errors[0].message}`); continue; }
      const out = areaMP(difference(mp, fw)); if (out > areaTol(v.areaM2)) { bad(`${b.bedId}: ${out.toFixed(3)} m² lies outside the plantable area`); continue; }
      for (const k of beds) if (bboxHit(bboxMP(mp), bboxMP(toMP(k.geometry))) && areaMP(intersection(mp, toMP(k.geometry))) > CONFLICT_EPS_M2) bad(`${b.bedId} overlaps ${k.bedId}`);
      beds.push({ ...clone(b), geometry: fromMP(snapMP(mp)), areaM2: r4(areaMP(snapMP(mp))), revision: Number.isInteger(b.revision) ? b.revision : 1, operationHistory: Array.isArray(b.operationHistory) ? b.operationHistory : [], metadata: b.metadata || {}, name: String(b.name || b.bedId).slice(0, 60) });
    }
    const scen = {};
    for (const s of Array.isArray(ctx.scenarios) ? ctx.scenarios : []) {
      if (!this.scenarios[s.id]) { bad(`unknown scenario "${s.id}"`); continue; }
      const recs = [];
      for (const r of (s.records || []).filter((k) => k.level === 'user')) { const n = this._normalDraft({ values: r.values, evidence: r.evidence, ...(r.extent && r.extent.ids ? { extentIds: r.extent.ids } : { geometry: r.geometry }), note: r.note, origin: r.origin }, fields); if (n.errors.length) { bad(`${s.id} ${r.id}: ${n.errors[0].message}`); continue; } recs.push({ ...clone(r), ...n.draft, level: 'user', scenarioId: s.id }); }
      const pts = (s.points || []).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)); if (pts.length !== (s.points || []).length) bad(`${s.id}: a point has no coordinates`);
      scen[s.id] = { records: recs, points: clone(pts), revision: Number.isInteger(s.revision) ? s.revision : 0 };
    }
    if (errors.length) { const e = new DesignError('INCOMPATIBLE', errors.join('; ')); e.errors = errors; e.warnings = warnings; throw e; }
    this.checkpoint('import', { withRule: true });
    this.fields = fields; this.fieldSeq = fields.reduce((a, f) => Math.max(a, f.seq || 0), 0); this.fieldsRev++; this.workArea = workArea;
    for (const [id, s] of Object.entries(scen)) { const cur = this.scenarios[id]; cur.records = [...cur.records.filter((r) => r.level === 'base'), ...s.records]; cur.points = s.points; cur.revision = s.revision + 1; }
    const maxN = (list, re) => list.reduce((a, o) => Math.max(a, +(String(o.id || o.bedId).match(re) || [0, 0])[1]), 0);
    this.recSeq = Math.max(this.recSeq, ...Object.values(this.scenarios).map((s) => maxN(s.records, /^rec\.(\d+)$/))); this.ptSeq = Math.max(this.ptSeq, ...Object.values(this.scenarios).map((s) => maxN(s.points, /^pt\.(\d+)$/)));
    this.beds = beds; this.bedSeq = Math.max(Number.isInteger(ctx.bedSeq) ? ctx.bedSeq : 0, maxN(beds, /^bed\.(\d+)$/));
    this.activeScenarioId = ctx.activeScenarioId; this.day = day; this.variant = variant; this.rule = normalizeRule({ ...rule, day, variant }, X); this.ruleRevision++;
    // a file without a scheme (Phase 02) keeps exactly its rule: 'phase02' when that is the old default, otherwise 'custom'
    this.scheme = scheme || (this._rk() === ruleKey({ ...DEFAULT_RULE, day, variant }) ? 'phase02' : 'custom');      // the scheme is resolved again against the imported conditions by _sync below
    if (ctx.classRegistry && typeof ctx.classRegistry === 'object') for (const [k, v] of Object.entries(ctx.classRegistry)) if (Array.isArray(v) && v.every((x) => typeof x === 'string')) this.registry[k] = v.slice();
    this._ov.clear(); this._sync(); this.emit('restore', { imported: true });
    // the overlay written in the file against the overlay recomputed now
    const check = []; for (const b of this.beds) { const f = ctx.overlay && ctx.overlay.byBed && ctx.overlay.byBed[b.bedId]; if (!f) continue; const now = this.getBedOverlay(b.bedId, { fragments: false }); check.push({ bedId: b.bedId, fileAreaM2: f.areaM2, areaM2: now.areaM2, sameClasses: JSON.stringify((f.byClass || []).map((c) => [c.classId, c.areaM2])) === JSON.stringify(now.byClass.map((c) => [c.classId, c.areaM2])) }); }
    return { ok: true, warnings, migratedFrom: older ? older.dataVersion : null, extension: (ctx.extensions || []).some((x) => x && x.id === DESIGN_EXTENSION.id) ? DESIGN_EXTENSION.id : null, fields: this.fields.length, scheme: this.scheme, beds: this.beds.length, records: this.scenario.records.filter((r) => r.level === 'user').length, overlayCheck: check, overlayMatchesFile: check.every((c) => c.sameClasses) };
  }

  // ---------------------------------------------------------------- undo / redo (beds and condition records)
  // withRule: also the classification (rule and scheme). Used by the steps that replace it wholesale (import, reset), so that undoing them
  // brings the earlier classes back; an ordinary rule change is not an undo step and is not rolled back by undoing something else.
  _snap(withRule = false) { return JSON.stringify({ ...(withRule ? { cls: { rule: this.rule, scheme: this.scheme, registry: this.registry } } : {}), beds: this.beds, bedSeq: this.bedSeq, recSeq: this.recSeq, ptSeq: this.ptSeq, active: this.activeScenarioId, fields: this.fields, fieldSeq: this.fieldSeq, workArea: this.workArea, sc: Object.fromEntries(Object.values(this.scenarios).map((s) => [s.id, { records: s.records.filter((r) => r.level === 'user'), points: s.points, revision: s.revision }])) }); }
  _unsnap(j) { const s = JSON.parse(j); this.beds = s.beds; this.bedSeq = s.bedSeq; this.recSeq = s.recSeq; this.ptSeq = s.ptSeq; this.activeScenarioId = s.active;
    this.fields = s.fields || []; this.fieldSeq = s.fieldSeq || 0; this.fieldsRev++; this.workArea = s.workArea || null;
    if (s.cls) { this.scheme = 'custom'; this.rule = normalizeRule({ ...s.cls.rule, day: this.day, variant: this.variant }, this._axisExtra()); this.registry = s.cls.registry || this.registry; this.ruleRevision++; }
    { const X = this._axisExtra(), axes = this.rule.axes.filter((a) => !a.field.startsWith('custom.') || X[a.field]); if (axes.length !== this.rule.axes.length) { this.rule = normalizeRule({ ...this.rule, axes: axes.length ? axes : DEFAULT_RULE.axes }, X); this.ruleRevision++; } } for (const [id, v] of Object.entries(s.sc)) { const cur = this.scenarios[id]; cur.records = [...cur.records.filter((r) => r.level === 'base'), ...v.records]; cur.points = v.points; cur.revision = v.revision; } this._ov.clear(); this.tools.pending.clear(); this._sync(); if (s.cls && SCHEMES[s.cls.scheme]) { this.scheme = s.cls.scheme; this._rescheme(); } }
  checkpoint(label, { withRule = false } = {}) { this.undoStack.push({ label, withRule, state: this._snap(withRule) }); if (this.undoStack.length > 80) this.undoStack.shift(); this.redoStack.length = 0; }
  // Phase 02.2 · several writes as ONE step (a proposal of more than one operation). While fn runs, listeners and the autosave wait.
  // If fn throws, or commit is false (a dry run that only wants to see the result), every change is put back exactly: beds, records,
  // fields, working area, classification, id counters and both history stacks. With commit the whole of it is one undo entry.
  transaction(label, fn, { commit = true } = {}) {
    if (this._tx) throw new DesignError('NESTED_TRANSACTION', 'a transaction is already open');
    const snap = this._snap(true), undoLen = this.undoStack.length, redo = this.redoStack.slice(); this._tx = { events: [] }; let out, err = null;
    try { out = fn(); } catch (e) { err = e; }
    const events = this._tx.events; this._tx = null;
    if (err || !commit) { this._unsnap(snap); this.undoStack.length = undoLen; this.redoStack = redo; if (err) throw err; return out; }
    this.undoStack.length = undoLen; this.undoStack.push({ label, withRule: true, state: snap }); if (this.undoStack.length > 80) this.undoStack.shift(); this.redoStack.length = 0;
    this.emit('transaction', { label, events }); return out;
  }
  undo() { const u = this.undoStack.pop(); if (!u) return null; this.redoStack.push({ label: u.label, withRule: u.withRule, state: this._snap(u.withRule) }); this._unsnap(u.state); this.emit('restore', { undo: u.label }); return u.label; }
  redo() { const u = this.redoStack.pop(); if (!u) return null; this.undoStack.push({ label: u.label, withRule: u.withRule, state: this._snap(u.withRule) }); this._unsnap(u.state); this.emit('restore', { redo: u.label }); return u.label; }

  // ---------------------------------------------------------------- persistence in this browser (localStorage)
  // Stored: beds, the user's condition records and points, the active scenario, the rule, the class numbers. Not stored: undo history, the site model.
  save() { if (!this.storage) return false; try { this.storage.setItem(this.storageKey, JSON.stringify({ v: 1, savedAt: this.now(), siteId: this.model.id, versions: this.modelVersions, state: JSON.parse(this._snap()), rule: this.rule, scheme: this.scheme, day: this.day, variant: this.variant, ruleRevision: this.ruleRevision, registry: this.registry })); return true; } catch (e) { this.saveError = e.message; return false; } }
  load() {
    if (!this.storage) return { restored: false, reason: 'no storage' }; let raw; try { raw = this.storage.getItem(this.storageKey); } catch (e) { return { restored: false, reason: e.message }; }
    if (!raw) return { restored: false, reason: 'nothing saved' };
    try {
      const s = JSON.parse(raw); if (s.v !== 1 || s.siteId !== this.model.id) return { restored: false, reason: 'saved for another site or version' };
      const older = s.versions.geometry !== this.modelVersions.geometry ? this._superseded(s.versions.geometry) : null;
      if (!older && (s.versions.geometry !== this.modelVersions.geometry || s.versions.grid !== this.modelVersions.grid)) return { restored: false, reason: 'the site geometry changed since this design was saved; it was left in storage and not loaded', stale: true };
      const st = s.state || {}, X = this._axisExtra(st.fields || []);
      this.scheme = 'custom'; this.rule = normalizeRule(s.rule, X); this.day = s.day; this.variant = s.variant; this.ruleRevision = s.ruleRevision || 1; this.registry = s.registry || {};
      // a design saved before schemes existed: an untouched Phase 02 default follows this workspace's default scheme, anything else stays as the user left it
      const untouched = !s.scheme && ruleKey(this.rule, X) === ruleKey({ ...DEFAULT_RULE, day: s.day, variant: s.variant });
      this._unsnap(JSON.stringify(st)); this.scheme = s.scheme && SCHEMES[s.scheme] ? s.scheme : untouched ? this.defaultScheme : 'custom'; this.upgradedScheme = untouched && this.defaultScheme !== 'phase02'; this._rescheme();
      this.undoStack.length = 0; this.redoStack.length = 0; return { restored: true, savedAt: s.savedAt, beds: this.beds.length, migratedFrom: older ? older.dataVersion : null };
    } catch (e) { return { restored: false, reason: 'saved design could not be read: ' + e.message }; }
  }
  clearSaved() { if (this.storage) try { this.storage.removeItem(this.storageKey); } catch { /* storage not available */ } }
  // back to the existing site: no beds, no user records, observed scenario, default rule. The saved copy is removed too.
  resetAll() { this.checkpoint('reset design', { withRule: true }); const u = this.undoStack, rd = this.redoStack; this._blank(); this.undoStack = u; this.redoStack = rd; this.tools.pending.clear(); this._sync(); this.clearSaved(); this.autosave = false; this.emit('restore', { reset: true }); this.autosave = true; }
}
export { TOOL_SCHEMAS };
