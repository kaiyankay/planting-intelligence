// Phase 02.2 · the shared context of the workspace: what the user is pointing at right now, in stable references.
//
// One object answers "what is this about?" for the Inspector, the manual tools and the command bar alike:
//
//   step        site | conditions | beds            (stage: site | spatial)
//   scope       the lawns in focus, or the whole site. A focus, never a permission to write.
//   workingArea the explicit limit on new shapes, when the user set one
//   refs        the things clicked in the Inspector or on the drawing: a condition field, a class, a bed, a zone of a bed
//   revisions   the versions of everything the target leans on, so that a proposal made against it can be told stale
//
// Selecting something only changes this description. Nothing is written and nothing is sent by building it.
// No DOM, no rendering, no network.
import { SOIL_INPUTS } from './workspace.js';

export const CONTEXT_SCHEMA = 'planting-intelligence/workspace-context';
export const CONTEXT_VERSION = '0.2.0';

// What a step may read and write. The same table is enforced by the tool registry (assistant.js) and by the local server.
export const STEP_PERMISSIONS = {
  site: { stage: 'site', reads: true, writes: [], note: 'Site Setup is read only: the site model is never changed from here.' },
  conditions: { stage: 'spatial', reads: true, writes: ['conditionRecord', 'field'], note: 'Conditions writes condition records and field definitions, each after a preview.' },
  beds: { stage: 'spatial', reads: true, writes: ['bed'], note: 'Beds writes bed geometry, each after a preview. Zones are derived and cannot be written.' },
  mix: { stage: 'mix', reads: true, writes: [], note: 'Intention & Mix never writes the spatial design: it reads the Spatial Design output. Mixes and knowledge are written by its own session (src/mix), each after a preview.' },
};

// Conditions the site model already holds (read only here), by the group the Inspector shows them in.
export const MODEL_FIELDS = [
  { id: 'sunExposure', group: 'light', label: 'Sun exposure', unit: 'h', status: 'calculated', source: 'Potential direct sun per day, from the building and tree-crown model. Clear sky; not field-checked.' },
  { id: 'underCrown', group: 'light', label: 'Under tree crowns', unit: null, status: 'source', source: 'Recorded crown radii of the surveyed trees.' },
  { id: 'slope', group: 'ground', label: 'Slope', unit: '%', status: 'source', source: 'Gradient of the 2022 terrain survey over a 3 m window.' },
  { id: 'elevation', group: 'ground', label: 'Elevation', unit: 'm', status: 'source', source: '2022 terrain survey, orthometric height.' },
  { id: 'proximity.path', group: 'spatial', label: 'Distance to paving', unit: 'm', status: 'calculated', source: 'Geometric distance to the nearest paving edge. Not a setback or a clearance.' },
  { id: 'proximity.treeCrown', group: 'spatial', label: 'Distance to a crown', unit: 'm', status: 'calculated', source: 'Geometric distance to the nearest recorded crown edge. Not a root zone.' },
];
export const FIELD_GROUPS = [['light', 'Light'], ['ground', 'Ground'], ['soil', 'Soil'], ['spatial', 'Spatial'], ['custom', 'Yours']];

// Every field the Inspector can show, with where it comes from: the site model, the soil inputs, or the user's own definitions.
export function fieldCatalog(ws) {
  const soil = SOIL_INPUTS.slice(0, 5).map((s) => ({ id: s.layer, key: s.key, group: 'soil', label: s.label, full: /soil|ph/i.test(s.label) ? s.label : 'Soil ' + s.label.toLowerCase(), unit: s.unit || null, type: s.type, values: s.values || null, editable: true, origin: 'soil' }));
  const own = ws.fields.map((f) => ({ id: 'custom.' + f.fieldId, key: f.fieldId, group: 'custom', label: f.label, unit: f.unit || null, type: f.type, values: f.values || null, editable: true, origin: 'custom', temporalContext: f.temporalContext || null }));
  return [...MODEL_FIELDS.map((f) => ({ ...f, editable: false, origin: 'model' })), ...soil, ...own];
}
export const fieldById = (ws, id) => fieldCatalog(ws).find((f) => f.id === id) || null;

const fieldsSignature = (ws) => ws.fields.map((f) => f.fieldId + ':' + (f.revision || 1) + (f.classify ? 'c' : '')).join(',');
// Content-based versions (they survive a dry run that is rolled back, unlike counters).
export function revisions(ws) {
  return {
    model: ws.modelVersions, rule: ws.ruleVersion, scenario: ws.activeScenarioId + '#' + ws.scenario.revision, fields: fieldsSignature(ws),
    beds: Object.fromEntries(ws.beds.map((b) => [b.bedId, b.revision])), workArea: (ws.workAreaIds() || []).join(',') || null,
  };
}

// ui: { step, selIds, bedId, fieldId, classId, zone: { bedId, classId } } — plain values, all optional.
export function buildTarget(ws, ui = {}) {
  const step = STEP_PERMISSIONS[ui.step] ? ui.step : 'site', all = ws.model.candidates.map((c) => c.id);
  const ids = ui.selIds && ui.selIds.length && ui.selIds.length < all.length ? ws.lawnIds(ui.selIds) : null;
  const lawns = ids ? ws.lawns.filter((l) => l.ids.some((i) => ids.includes(i))) : [];
  const scope = { kind: ids ? 'lawns' : 'site', ids, lawnIds: lawns.map((l) => l.lawnId), label: ws.describeIds(ids), areaM2: ws.scopeStats(ids).areaM2 };
  const lock = ws.workAreaIds(), refs = [];
  const legend = (ui.classId || ui.zone) && step !== 'site' ? ws.getClassLegend('all') : null, cls = (id) => (legend ? legend.classes.find((c) => c.classId === id) : null);
  if (step === 'conditions' && ui.fieldId) { const f = fieldById(ws, ui.fieldId); if (f) refs.push({ kind: 'field', id: f.id, label: f.full || f.label, editable: f.editable, origin: f.origin }); }
  if (step === 'beds' && ui.bedId) { const b = ws.beds.find((k) => k.bedId === ui.bedId); if (b) refs.push({ kind: 'bed', id: b.bedId, label: b.name, revision: b.revision, areaM2: b.areaM2, frameworkIds: b.frameworkIds.slice() }); }
  if (step === 'beds' && ui.zone && ui.zone.bedId && ui.zone.classId) { const b = ws.beds.find((k) => k.bedId === ui.zone.bedId), c = cls(ui.zone.classId); if (b && c) refs.push({ kind: 'zone', id: b.bedId + '/' + c.classId, bedId: b.bedId, classId: c.classId, classKey: c.classKey, label: `Class ${c.classId} zone` }); }
  else if (step !== 'site' && ui.classId) { const c = cls(ui.classId); if (c) refs.push({ kind: 'class', id: c.classKey, classId: c.classId, classKey: c.classKey, label: `Class ${c.classId}` }); }
  const t = { schema: CONTEXT_SCHEMA, version: CONTEXT_VERSION, step, stage: STEP_PERMISSIONS[step].stage, scope, workingArea: { locked: !!lock, ids: lock, label: lock ? ws.describeIds(lock) : null }, refs, permissions: { reads: true, writes: STEP_PERMISSIONS[step].writes.slice() }, revisions: revisions(ws) };
  t.key = targetKey(t); return t;
}
// The identity of a target: what it is about, not which version. Two targets with the same key are the same subject.
export function targetKey(t) { return [t.step, t.scope.ids ? t.scope.ids.join('+') : 'site', ...t.refs.map((r) => r.kind + ':' + r.id)].join('|'); }
export const sameTarget = (a, b) => !!a && !!b && a.key === b.key;

// The chips of the command bar: the step's scope first, then what was clicked. A chip can be removed; the step cannot.
export function chips(t) {
  const out = t.scope.kind === 'site' && t.refs.length ? [] : [{ kind: 'scope', label: t.scope.label, removable: t.scope.kind === 'lawns' }];      // "Whole site" beside a named thing says nothing
  for (const r of t.refs) out.push({ kind: r.kind, id: r.id, label: r.label, removable: true });
  return out;
}
export const targetLabel = (t) => [...t.refs.map((r) => r.label), ...(t.scope.kind === 'site' && t.refs.length ? [] : [t.scope.label])].join(' · ');

// Why something made against `target` no longer fits the design as it is now. An empty list means it still holds.
export function staleReasons(target, ws) {
  const now = revisions(ws), was = target.revisions, out = [];
  if (now.rule !== was.rule && (target.step === 'conditions' || target.refs.some((r) => r.kind === 'class' || r.kind === 'zone'))) out.push('the classification changed');
  if (now.scenario !== was.scenario) out.push('the condition records changed');
  if (now.fields !== was.fields) out.push('the condition fields changed');
  if (now.workArea !== was.workArea) out.push('the working area changed');
  for (const r of target.refs) if (r.kind === 'bed' || r.kind === 'zone') { const id = r.kind === 'bed' ? r.id : r.bedId; if (!(id in now.beds)) out.push(`${r.label} no longer exists`); else if (now.beds[id] !== was.beds[id]) out.push(`${r.kind === 'bed' ? r.label : 'the bed'} was changed`); }
  if (target.step === 'beds') { const a = Object.keys(was.beds), b = Object.keys(now.beds); if (a.length !== b.length || a.some((id) => now.beds[id] !== was.beds[id])) { if (!out.some((s) => s.includes('bed'))) out.push('the beds changed'); } }
  return out;
}
