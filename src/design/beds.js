// 02B · Planting beds: the designer's own vector areas, and the one set of geometry tools that the hand tools
// of the interface and a later language model both call. No DOM, no rendering.
//
// A bed is a MultiPolygon in local metres (the site model's x, y). It is never rasterised and the cell grid never
// changes its shape. Every change goes preview -> commit: a preview returns the resulting geometry, its area, what
// the plantable framework cuts away and where it would overlap another bed; nothing is written until commit.
import { toMP, fromMP, areaMP, union, intersection, difference, snapMP, validateMP, closeRing, bufferMP, splitByLine, simplifyRing, mapMP, vertexCount, bboxMP, bboxHit, clean } from './geomops.js';

export const CONFLICT_EPS_M2 = 1e-4;       // overlaps below 1 cm2 come from coordinate rounding (1 micrometre) and are not conflicts
export const MIN_BED_M2 = 0.01;            // a result smaller than 100 cm2 is reported as empty instead of being kept as an invisible bed
export const CONFLICT_MODES = ['reject', 'trim-new', 'trim-existing', 'merge'];
const round = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d;
const letters = (n) => { let s = ''; n += 1; while (n > 0) { const k = (n - 1) % 26; s = String.fromCharCode(65 + k) + s; n = Math.floor((n - 1) / 26); } return s; };
class ToolError extends Error { constructor(code, message) { super(message); this.code = code; } }

// Tool contract. The same definitions serve the interface, the tests and (Phase 03) a language model: a model may
// only choose a tool and its arguments; coordinates are checked, clipped and confirmed by the same code as a hand drawing.
const GEOM = { type: 'object', description: 'GeoJSON Polygon or MultiPolygon in local metres (frame UBC-MM-LOCAL-2026), rings closed', properties: { type: { enum: ['Polygon', 'MultiPolygon'] }, coordinates: { type: 'array' } }, required: ['type', 'coordinates'] };
const EXT = { type: 'array', items: { type: 'string' }, description: "framework pieces the shape may occupy: candidate ids ('cp.mm.04'), lawn ids, section ids ('section.4') or 'all'. Default: all." };
export const TOOL_SCHEMAS = [
  { name: 'createBed', description: 'Propose a new planting bed from a closed outline. The outline is clipped to the plantable framework.', input_schema: { type: 'object', properties: { geometry: GEOM, name: { type: 'string' }, extentIds: EXT }, required: ['geometry'] } },
  { name: 'wholePiece', description: 'Propose a bed that takes whole framework pieces (lawn pieces) as they are.', input_schema: { type: 'object', properties: { extentIds: EXT, name: { type: 'string' } }, required: ['extentIds'] } },
  { name: 'edgeBand', description: 'Propose a planting band along one or both long edges of one lawn piece, leaving the middle as lawn. Width in metres from the edge; an optional wave makes the inner edge flow.', input_schema: { type: 'object', properties: { frameworkId: { type: 'string' }, sides: { enum: ['both', 'left', 'right'], description: 'left / right when looking along the mall from Agricultural Road (v + / v −)' }, widthM: { type: 'number', minimum: 0.3, maximum: 6 }, waveAmplitudeM: { type: 'number', minimum: 0, maximum: 3 }, waveLengthM: { type: 'number', minimum: 2, maximum: 80 }, wavePhase: { type: 'number' }, name: { type: 'string' } }, required: ['frameworkId', 'widthM'] } },
  { name: 'editBed', description: 'Replace the geometry of a bed (moved or edited corners).', input_schema: { type: 'object', properties: { bedId: { type: 'string' }, geometry: GEOM }, required: ['bedId', 'geometry'] } },
  { name: 'union', description: 'Add a shape to a bed.', input_schema: { type: 'object', properties: { bedId: { type: 'string' }, geometry: GEOM }, required: ['bedId', 'geometry'] } },
  { name: 'difference', description: 'Cut a shape out of a bed (a notch or a hole).', input_schema: { type: 'object', properties: { bedId: { type: 'string' }, geometry: GEOM }, required: ['bedId', 'geometry'] } },
  { name: 'erase', description: 'Cut a shape out of every bed it meets (or of the listed beds).', input_schema: { type: 'object', properties: { geometry: GEOM, bedIds: { type: 'array', items: { type: 'string' } } }, required: ['geometry'] } },
  { name: 'buffer', description: 'Offset a bed outline by a distance in metres: positive grows, negative shrinks. Round corners.', input_schema: { type: 'object', properties: { bedId: { type: 'string' }, distanceM: { type: 'number', minimum: -10, maximum: 10 } }, required: ['bedId', 'distanceM'] } },
  { name: 'split', description: 'Cut a bed in two along the straight line through two points. The larger part keeps the bed id.', input_schema: { type: 'object', properties: { bedId: { type: 'string' }, line: { type: 'array', description: '[[x, y], [x, y]]' } }, required: ['bedId', 'line'] } },
  { name: 'clip', description: 'Keep only the part of a bed inside the given framework pieces.', input_schema: { type: 'object', properties: { bedId: { type: 'string' }, extentIds: EXT }, required: ['bedId', 'extentIds'] } },
  { name: 'merge', description: 'Join beds into the first one.', input_schema: { type: 'object', properties: { bedIds: { type: 'array', items: { type: 'string' }, minItems: 2 } }, required: ['bedIds'] } },
  { name: 'simplify', description: 'Reduce the corners of a bed outline within a tolerance in metres.', input_schema: { type: 'object', properties: { bedId: { type: 'string' }, toleranceM: { type: 'number', minimum: 0.01, maximum: 2 } }, required: ['bedId', 'toleranceM'] } },
  { name: 'validate', description: 'Check a geometry without proposing anything: closure, self-intersection, holes, area.', input_schema: { type: 'object', properties: { geometry: GEOM }, required: ['geometry'] } },
  { name: 'commit', description: 'Write a proposal returned by another tool. If it overlaps other beds, say how: reject (default), trim-new (the new shape gives way), trim-existing (the other beds give way) or merge.', input_schema: { type: 'object', properties: { proposalId: { type: 'string' }, conflict: { enum: CONFLICT_MODES } }, required: ['proposalId'] } },
];
const TOOL_KEYS = new Map(TOOL_SCHEMAS.map((t) => [t.name, new Set(Object.keys(t.input_schema.properties))]));

export class BedTools {
  constructor(ws) { this.ws = ws; this.pending = new Map(); this.seq = 0; this._fw = new Map(); }
  get beds() { return this.ws.beds; }
  bed(id) { const b = this.beds.find((k) => k.bedId === id); if (!b) throw new ToolError('NO_BED', 'no bed ' + id); return b; }
  // union of framework pieces as MP (local metres)
  frameworkMP(ids = 'all') {
    const cids = this.ws.model.resolveCandidateIds(ids && ids.length ? ids : 'all'), key = cids.join(',');
    if (!this._fw.has(key)) this._fw.set(key, cids.length ? union(...cids.map((id) => toMP(this.ws.model.byId.get(id).geometry))) : []);
    return this._fw.get(key);
  }
  frameworkIdsOf(mp) { const out = [], bb = bboxMP(mp); for (const c of this.ws.model.candidates) { const cm = toMP(c.geometry); if (bboxHit(bb, bboxMP(cm)) && areaMP(intersection(mp, cm)) > CONFLICT_EPS_M2) out.push(c.id); } return out; }

  _shape(a) {
    let mp;
    if (a.ring) mp = [[closeRing(a.ring)]];
    else if (a.geometry && (a.geometry.type === 'Polygon' || a.geometry.type === 'MultiPolygon')) mp = toMP(a.geometry);
    else if (Array.isArray(a.geometry)) mp = a.geometry;
    else throw new ToolError('NO_GEOMETRY', 'a Polygon or MultiPolygon geometry is required');
    const v = validateMP(mp);
    if (!v.ok) {
      const only = v.errors.every((e) => e.code === 'SELF_INTERSECTION');
      if (!(only && a.resolveSelfIntersections)) { const e = new ToolError(v.errors[0].code, v.errors[0].message); e.all = v.errors; throw e; }
      return { mp: union(mp), warning: 'The outline crossed itself. Parts enclosed an even number of times were left out (even-odd rule); check the result.' };
    }
    return { mp: union(mp) };
  }

  // ---------------------------------------------------------------- preview: computes, writes nothing
  preview(o) {
    const P = { id: 'prop.' + ++this.seq, op: o.type, target: null, name: null, method: o.method || o.type, errors: [], warnings: [], conflicts: [], clipped: null, results: null, demo: !!o.demo };
    // new shapes are clipped to the plantable framework, or to the working area when the user has limited it on purpose (never to a selection)
    const locked = !o.extentIds && this.ws.workAreaIds ? this.ws.workAreaIds() : null;
    let raw = null, clipTo = o.extentIds || locked || 'all', keepInside = true;
    try {
      const sh = () => { const s = this._shape(o); if (s.warning) P.warnings.push({ code: 'SELF_INTERSECTION_RESOLVED', message: s.warning }); return s.mp; };
      switch (o.type) {
        case 'createBed': raw = sh(); P.name = o.name || null; P.sourceShape = raw; break;
        case 'wholePiece': raw = this.frameworkMP(o.extentIds); P.name = o.name || null; if (!raw.length) throw new ToolError('NO_EXTENT', 'no lawn piece selected'); break;
        case 'edgeBand': raw = this._edgeBand(o); clipTo = [o.frameworkId]; P.name = o.name || null; break;
        case 'editBed': P.target = this.bed(o.bedId).bedId; raw = sh(); P.sourceShape = raw; break;
        case 'union': P.target = this.bed(o.bedId).bedId; raw = sh(); P.base = toMP(this.bed(o.bedId).geometry); break;      // the added shape is clipped, then joined to the bed
        case 'difference': P.target = this.bed(o.bedId).bedId; raw = difference(toMP(this.bed(o.bedId).geometry), sh()); keepInside = false; break;
        case 'buffer': { const b = this.bed(o.bedId); if (!Number.isFinite(o.distanceM) || Math.abs(o.distanceM) > 10) throw new ToolError('BAD_DISTANCE', 'distance must be a number between −10 and 10 m'); P.target = b.bedId; raw = bufferMP(toMP(b.geometry), o.distanceM); clipTo = 'all'; break; }
        case 'clip': P.target = this.bed(o.bedId).bedId; raw = toMP(this.bed(o.bedId).geometry); break;
        case 'simplify': { const b = this.bed(o.bedId); if (!(o.toleranceM > 0 && o.toleranceM <= 2)) throw new ToolError('BAD_TOLERANCE', 'tolerance must be between 0 and 2 m'); P.target = b.bedId; raw = union(toMP(b.geometry).map((p) => p.map((r) => simplifyRing(r, o.toleranceM)))); break; }
        case 'merge': { const bs = (o.bedIds || []).map((id) => this.bed(id)); if (bs.length < 2) throw new ToolError('NEED_TWO', 'merge needs two beds or more'); P.target = bs[0].bedId; P.absorb = bs.slice(1).map((b) => b.bedId); raw = union(...bs.map((b) => toMP(b.geometry))); keepInside = false; break; }
        case 'split': {
          const b = this.bed(o.bedId), l = o.line; if (!Array.isArray(l) || l.length !== 2 || l.flat().some((v) => !Number.isFinite(v))) throw new ToolError('BAD_LINE', 'split needs a line [[x, y], [x, y]]');
          const parts = splitByLine(toMP(b.geometry), l[0], l[1]).map((m) => snapMP(m)).filter((m) => areaMP(m) >= MIN_BED_M2).sort((p, q) => areaMP(q) - areaMP(p));
          if (parts.length < 2) throw new ToolError('NO_SPLIT', 'the line does not cut this bed in two');
          P.target = b.bedId; P.results = parts.map((m, i) => ({ bedId: i ? null : b.bedId, geometry: m, areaM2: areaMP(m) })); raw = parts[0]; keepInside = false; break;
        }
        case 'erase': {
          const shape = sh(), bb = bboxMP(shape), ids = o.bedIds && o.bedIds.length ? o.bedIds : this.beds.map((b) => b.bedId); P.results = [];
          for (const id of ids) { const b = this.bed(id), bm = toMP(b.geometry); if (!bboxHit(bb, bboxMP(bm))) continue; const cut = intersection(bm, shape), a = areaMP(cut); if (a <= CONFLICT_EPS_M2) continue; const g = snapMP(difference(bm, shape)); P.results.push({ bedId: id, geometry: g, areaM2: areaMP(g), removedM2: a }); }
          if (!P.results.length) throw new ToolError('NOTHING_ERASED', 'the stroke does not touch a bed');
          P.geometry = []; P.areaM2 = 0; P.removedM2 = P.results.reduce((s, r) => s + r.removedM2, 0); P.basis = this._basis(P); this.pending.set(P.id, P); return P;
        }
        default: throw new ToolError('NO_TOOL', 'unknown operation ' + o.type);
      }
    } catch (e) { P.errors.push({ code: e.code || 'INVALID', message: e.message }); this.pending.set(P.id, P); return P; }

    const fw = this.frameworkMP(clipTo);
    let g = keepInside ? intersection(raw, fw) : raw;
    if (keepInside) { const out = difference(raw, fw), a = areaMP(out); if (a > CONFLICT_EPS_M2) P.clipped = { geometry: out, areaM2: a }; }
    if (P.base) g = union(P.base, g);
    g = snapMP(g); P.inputAreaM2 = areaMP(raw); P.geometry = g; P.areaM2 = areaMP(g); P.empty = P.areaM2 < MIN_BED_M2;
    if (P.results) { P.geometry = P.results[0].geometry; P.areaM2 = P.results[0].areaM2; P.empty = false; }
    // Phase 02.1: how much of the drawn shape is lost, whether the working-area limit took it, and whether the operation changes anything at all
    P.lossShare = P.clipped && P.inputAreaM2 > 0 ? P.clipped.areaM2 / P.inputAreaM2 : 0;
    if (locked && keepInside && P.clipped) { const on = areaMP(intersection(P.clipped.geometry, this.frameworkMP('all'))); if (on > CONFLICT_EPS_M2) P.lockedOut = { areaM2: on, workAreaIds: locked }; }
    if (P.target && !P.results) { const cur = toMP(this.bed(P.target).geometry), a0 = areaMP(cur); P.beforeAreaM2 = a0; P.deltaM2 = P.areaM2 - a0; P.noChange = Math.abs(P.deltaM2) <= CONFLICT_EPS_M2 && areaMP(difference(g, cur)) <= CONFLICT_EPS_M2 && areaMP(difference(cur, g)) <= CONFLICT_EPS_M2; }
    if (P.noChange && ['union', 'difference', 'editBed', 'clip'].includes(o.type)) { const b = this.bed(P.target), off = P.clipped && P.clipped.areaM2 > CONFLICT_EPS_M2;
      P.errors.push(o.type === 'union' ? { code: 'NOTHING_ADDED', message: P.lockedOut ? `The shape lies outside the working area, so nothing was added to ${b.name}. Lift the limit or draw inside it.` : off ? `The shape lies off the plantable area (paving or outside the lawns), so nothing was added to ${b.name}.` : `The shape is already part of ${b.name}: nothing to add.` }
        : o.type === 'difference' ? { code: 'NOTHING_CUT', message: `The shape does not touch ${b.name}: nothing to cut.` } : { code: 'NO_CHANGE', message: `${b.name} would not change.` }); }

    if (P.empty && o.type !== 'difference' && o.type !== 'clip' && o.type !== 'buffer') { const lk = locked && keepInside && areaMP(intersection(raw, this.frameworkMP('all'))) > CONFLICT_EPS_M2; P.errors.push(lk ? { code: 'OUTSIDE_WORK_AREA', message: 'The shape lies outside the working area. Lift the limit or draw inside it.' } : { code: 'OUTSIDE_FRAMEWORK', message: P.inputAreaM2 >= MIN_BED_M2 ? 'The shape lies outside the plantable area: nothing would be planted.' : 'The shape has no area.' }); if (lk) P.lockedOut = { areaM2: areaMP(intersection(raw, this.frameworkMP('all'))), workAreaIds: locked }; }
    const skip = new Set([P.target, ...(P.absorb || [])]), bb = bboxMP(g);
    if (!P.empty && o.type !== 'split') for (const b of this.beds) {
      if (skip.has(b.bedId)) continue; const bm = toMP(b.geometry); if (!bboxHit(bb, bboxMP(bm))) continue;
      const x = intersection(g, bm), a = areaMP(x); if (a > CONFLICT_EPS_M2) P.conflicts.push({ bedId: b.bedId, name: b.name, geometry: x, areaM2: a });
    }
    P.frameworkIds = P.empty ? [] : this.frameworkIdsOf(g);
    P.basis = this._basis(P);
    this.pending.set(P.id, P); if (this.pending.size > 40) this.pending.delete(this.pending.keys().next().value);
    return P;
  }

  // what a proposal was computed from: the revisions of every bed it reads or writes. A commit against other revisions is refused (stale).
  _basis(P) { const ids = new Set([P.target, ...(P.absorb || []), ...P.conflicts.map((c) => c.bedId), ...(P.results || []).map((r) => r.bedId)].filter(Boolean)), beds = {}; for (const id of ids) { const b = this.beds.find((k) => k.bedId === id); if (b) beds[id] = b.revision; } return { beds, workArea: this.ws.workAreaIds ? this.ws.workAreaIds() : null }; }
  _stale(P) {
    for (const [id, rev] of Object.entries((P.basis && P.basis.beds) || {})) { const b = this.beds.find((k) => k.bedId === id); if (!b) return `${id} no longer exists`; if (b.revision !== rev) return `${b.name} changed after this was previewed`; }
    if (P.op !== 'erase' && P.op !== 'split' && P.geometry && P.geometry.length) { const known = new Set([P.target, ...(P.absorb || []), ...P.conflicts.map((c) => c.bedId)]), bb = bboxMP(P.geometry); for (const b of this.beds) { if (known.has(b.bedId)) continue; const bm = toMP(b.geometry); if (bboxHit(bb, bboxMP(bm)) && areaMP(intersection(P.geometry, bm)) > CONFLICT_EPS_M2) return `${b.name} was drawn after this was previewed and overlaps it`; } }
    return null;
  }

  // A band along the long edges of one lawn piece. Measured in the mall frame: v is across the mall, so the
  // long edges of a piece are its largest and smallest v. The inner edge may follow a sine wave.
  _edgeBand(o) {
    const m = this.ws.model, c = m.byId.get(o.frameworkId); if (!c || !o.frameworkId.startsWith('cp.')) throw new ToolError('NO_EXTENT', 'edgeBand needs one lawn piece id (cp.…)');
    const w = o.widthM, A = o.waveAmplitudeM || 0, lam = o.waveLengthM || 18, ph = o.wavePhase || 0, sides = o.sides || 'both';
    if (!(w >= 0.3 && w <= 6)) throw new ToolError('BAD_WIDTH', 'width must be between 0.3 and 6 m'); if (!(A >= 0 && A <= 3) || A >= w) throw new ToolError('BAD_WAVE', 'the wave amplitude must be smaller than the width (and at most 3 m)');
    if (!['both', 'left', 'right'].includes(sides)) throw new ToolError('BAD_SIDE', 'sides must be both, left or right');
    const uv = mapMP(toMP(c.geometry), (x, y) => m.uv(x, y)), bb = bboxMP(uv), parts = [];
    for (const s of sides === 'both' ? [1, -1] : [sides === 'left' ? 1 : -1]) {
      const edge = s > 0 ? bb[3] : bb[1], ring = [];
      for (let u = bb[0] - 1; u <= bb[2] + 1.0001; u += 0.5) ring.push([u, edge - s * (w + A * Math.sin((2 * Math.PI * (u - bb[0])) / lam + ph + (s > 0 ? 0 : Math.PI * 0.7)))]);
      const inner = A ? simplifyRing(closeRing(ring), 0.03).slice(0, -1) : [ring[0], ring[ring.length - 1]];      // keep the corners that carry the curve (3 cm), so the band stays editable by hand
      inner.push([bb[2] + 1, edge + s], [bb[0] - 1, edge + s]); parts.push([closeRing(inner)]);
    }
    return mapMP(union(...parts.map((p) => [p])), (u, v) => m.xy(u, v));
  }

  // ---------------------------------------------------------------- commit: the only place beds are written
  commit(proposalId, { conflict = 'reject' } = {}) {
    const P = this.pending.get(proposalId); if (!P) throw new ToolError('NO_PROPOSAL', 'no such proposal (already committed or cancelled)');
    if (P.errors.length) throw new ToolError(P.errors[0].code, P.errors[0].message);
    const stale = this._stale(P); if (stale) { this.pending.delete(proposalId); throw new ToolError('STALE_PROPOSAL', `The design changed since this proposal was made (${stale}). Preview it again.`); }
    if (!CONFLICT_MODES.includes(conflict)) throw new ToolError('BAD_CONFLICT_MODE', 'conflict must be one of ' + CONFLICT_MODES.join(', '));
    if (P.conflicts.length && conflict === 'reject') { const e = new ToolError('BED_CONFLICT', `overlaps ${P.conflicts.map((c) => c.name).join(', ')} by ${round(P.conflicts.reduce((s, c) => s + c.areaM2, 0), 2)} m²; choose trim-new, trim-existing or merge`); e.conflicts = P.conflicts; throw e; }
    const ws = this.ws, at = ws.now(), changed = [], removed = [];
    ws.checkpoint(P.op);
    const write = (bed, mp, op, note) => { bed.geometry = fromMP(mp); bed.areaM2 = round(areaMP(mp), 4); bed.frameworkIds = this.frameworkIdsOf(mp); bed.revision += 1; bed.updatedAt = at; bed.operationHistory.push({ revision: bed.revision, op, at, areaM2: bed.areaM2, ...(note ? { note } : {}) }); changed.push(bed.bedId); };
    const drop = (id, why) => { const i = ws.beds.findIndex((b) => b.bedId === id); if (i >= 0) { ws.beds.splice(i, 1); removed.push(id); ws.removedLog.push({ bedId: id, at, why }); } };
    const create = (mp, name, method) => { const n = ws.bedSeq++, bed = { bedId: 'bed.' + String(n + 1).padStart(3, '0'), name: name || 'Bed ' + letters(n), geometry: null, frameworkIds: [], areaM2: 0, revision: 0, source: { author: 'designer', method, ...(P.demo ? { demo: true, note: 'editable sample, not an existing UBC design' } : {}) }, sourceShape: P.sourceShape ? fromMP(snapMP(P.sourceShape)) : null, operationHistory: [], metadata: {}, createdAt: at, updatedAt: at }; ws.beds.push(bed); write(bed, mp, 'create:' + method); return bed; };

    if (P.op === 'erase') { for (const r of P.results) { const b = this.bed(r.bedId); if (r.areaM2 < MIN_BED_M2) drop(b.bedId, 'erased'); else write(b, r.geometry, 'erase', `−${round(r.removedM2, 2)} m²`); } }
    else if (P.op === 'split') { const b = this.bed(P.target); write(b, P.results[0].geometry, 'split'); for (const r of P.results.slice(1)) { const nb = create(r.geometry, null, 'split of ' + b.bedId); nb.operationHistory[0].note = 'split from ' + b.name; } }
    else {
      let g = P.geometry, target = P.target ? this.bed(P.target) : null;
      if (P.conflicts.length) {
        const others = P.conflicts.map((c) => this.bed(c.bedId));
        if (conflict === 'trim-new') g = snapMP(difference(g, ...others.map((b) => toMP(b.geometry))));
        else if (conflict === 'trim-existing') { for (const b of others) { const r = snapMP(difference(toMP(b.geometry), g)); if (areaMP(r) < MIN_BED_M2) drop(b.bedId, 'covered by ' + (target ? target.name : 'a new bed')); else write(b, r, 'trimmed', 'gave way to ' + (target ? target.name : 'a new bed')); } }
        else if (conflict === 'merge') { g = snapMP(union(g, ...others.map((b) => toMP(b.geometry)))); if (!target) { target = others[0]; for (const b of others.slice(1)) drop(b.bedId, 'merged into ' + target.name); } else for (const b of others) drop(b.bedId, 'merged into ' + target.name); }
      }
      for (const id of P.absorb || []) drop(id, 'merged into ' + (target ? target.name : ''));
      if (areaMP(g) < MIN_BED_M2) { if (target) drop(target.bedId, P.op + ' left no area'); }
      else if (target) write(target, g, P.op + (P.conflicts.length ? ':' + conflict : ''), P.clipped ? `${round(P.clipped.areaM2, 2)} m² outside the plantable area cut off` : null);
      else create(g, P.name, P.method);
    }
    this.pending.delete(proposalId);
    ws.emit('beds', { changed, removed });
    return { changed, removed, beds: changed.map((id) => this.bed(id)) };
  }
  cancel(proposalId) { return this.pending.delete(proposalId); }

  // direct, undoable record edits (no geometry involved)
  rename(bedId, name) { const b = this.bed(bedId), n = String(name || '').trim().slice(0, 60); if (!n) throw new ToolError('BAD_NAME', 'a bed needs a name'); if (n === b.name) return b; this.ws.checkpoint('rename'); b.name = n; b.updatedAt = this.ws.now(); this.ws.emit('beds', { changed: [], removed: [], renamed: [bedId] }); return b; }
  remove(bedId) { this.bed(bedId); this.ws.checkpoint('delete'); const i = this.beds.findIndex((b) => b.bedId === bedId); this.beds.splice(i, 1); this.ws.removedLog.push({ bedId, at: this.ws.now(), why: 'deleted' }); this.ws.emit('beds', { changed: [], removed: [bedId] }); }
  clear() { if (!this.beds.length) return; this.ws.checkpoint('clear'); const ids = this.beds.map((b) => b.bedId); this.beds.length = 0; this.ws.emit('beds', { changed: [], removed: ids }); }

  // ---------------------------------------------------------------- one entry for named tools with JSON arguments (tests, later a language model)
  // Arguments are checked against the schema's own list; unknown tools and unknown arguments are refused.
  run(name, args = {}) {
    const keys = TOOL_KEYS.get(name); if (!keys) throw new ToolError('NO_TOOL', `unknown tool ${name}; allowed: ${[...TOOL_KEYS.keys()].join(', ')}`);
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new ToolError('BAD_ARGUMENTS', 'arguments must be an object');
    for (const k of Object.keys(args)) if (!keys.has(k)) throw new ToolError('BAD_ARGUMENTS', `${name} has no argument ${k}`);
    for (const k of TOOL_SCHEMAS.find((t) => t.name === name).input_schema.required) if (args[k] === undefined || args[k] === null) throw new ToolError('BAD_ARGUMENTS', `${name} needs ${k}`);
    if (name === 'commit') { const r = this.commit(args.proposalId, { conflict: args.conflict || 'reject' }); return { committed: true, changed: r.changed, removed: r.removed, beds: r.beds.map((b) => ({ bedId: b.bedId, name: b.name, areaM2: b.areaM2, revision: b.revision })) }; }
    if (name === 'validate') { let mp; try { mp = toMP(args.geometry); } catch { mp = null; } const v = validateMP(mp || []); return { ok: v.ok, errors: v.errors, areaM2: round(v.areaM2, 4) }; }
    return proposalJSON(this.preview({ ...args, type: name, method: 'tool:' + name }));
  }
}

// a proposal as plain JSON (what a tool call returns)
export function proposalJSON(P) {
  return { proposalId: P.id, op: P.op, bedId: P.target, ok: !P.errors.length, errors: P.errors, warnings: P.warnings, areaM2: round(P.areaM2 || 0, 4), inputAreaM2: round(P.inputAreaM2 || 0, 4), lossShare: round(P.lossShare || 0, 4), noChange: !!P.noChange, ...(P.deltaM2 !== undefined ? { deltaM2: round(P.deltaM2, 4) } : {}), lockedOut: P.lockedOut ? { areaM2: round(P.lockedOut.areaM2, 4), workAreaIds: P.lockedOut.workAreaIds } : null, basis: P.basis || null, geometry: P.geometry && P.geometry.length ? fromMP(P.geometry) : null, vertices: vertexCount(P.geometry),
    cutOffByFramework: P.clipped ? { areaM2: round(P.clipped.areaM2, 4), geometry: fromMP(P.clipped.geometry) } : null, frameworkIds: P.frameworkIds || [],
    conflicts: P.conflicts.map((c) => ({ bedId: c.bedId, name: c.name, areaM2: round(c.areaM2, 4), geometry: fromMP(c.geometry) })), results: P.results ? P.results.map((r) => ({ bedId: r.bedId, areaM2: round(r.areaM2, 4), ...(r.removedM2 ? { removedM2: round(r.removedM2, 4) } : {}) })) : null,
    needsDecision: P.conflicts.length ? 'conflict: trim-new | trim-existing | merge' : null };
}
export { clean };
