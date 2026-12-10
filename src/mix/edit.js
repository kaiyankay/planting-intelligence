// Phase 03.1 · editing a mix. One operation changes one thing; everything else in the mix is left exactly as it was.
//
// applyEdit(mix, op, { store, region, expectRevision }) returns a NEW mix (revision + 1) and a list of what changed and what
// was kept. The mix handed in is not touched, so a preview is simply the result not yet adopted. An operation that is
// invalid, or that was made for another revision of the mix, is refused whole: nothing is half-applied.
//
//   replace_member   a new plant in the same slot: the member id and the role stay; radius, height, niche rules and claim
//                    references are rebuilt from the new plant's claims (unknown stays null). The PROPORTION is kept by its
//                    meaning (R1, finding B10): a count share stays the same number; a cover share stays the same share of
//                    the ground and its count is recomputed from the new radius (or is empty until there is one). A spacing
//                    the user chose is kept and flagged for review, because it was chosen for another plant
//   refresh_member   (R1) the SAME plant, read again from the knowledge as it is now: sizes, niche rules and claim
//                    references are rebuilt; the role, the proportion and every choice of the user stay. This is how a
//                    member takes up knowledge that grew after it was made. Without memberId: every member, or those of
//                    `plantIds`
//   add_member · remove_member · set_role · set_weight (a count share) · set_cover_share (a ground share) ·
//   set_parameter (radiusM, heightM, spacing, clusterRadiusM) · confirm (whatever is provisional becomes the user's choice;
//   without memberId the whole mix at once) · set_roles (which roles the mix declares and requires) · set_premise ·
//   set_placement · rename · set_scope · batch (all or nothing)
//
// Editing a mix never writes knowledge: a plant the base does not hold must be added by a separate knowledge event first
// (the session does both in one turn, see session.js), and replacing a plant never records a preference for it.
import { MixError, clone, isNum, slug, mark } from './util.js';
import { buildMember, setParameter, basisOf, applyProportion, BASIS_KINDS, UNCONFIRMED_KINDS } from './member.js';
import { PATTERNS, SPACING_KINDS } from './validate.js';
import { spatialInputOf, rolesOf, MEMBER_ORDER_KINDS, POINT_LAYOUTS } from './shape.js';

export const EDIT_TYPES = ['replace_member', 'refresh_member', 'add_member', 'remove_member', 'set_role', 'set_weight', 'set_cover_share', 'set_parameter', 'confirm', 'set_roles', 'set_premise', 'set_placement', 'rename', 'set_scope', 'batch'];
const PARAMS = ['radiusM', 'heightM', 'spacing', 'clusterRadiusM'];

function plantOf(op, store) {
  const p = op.plant || {};
  if (p.id) { const id = store.plantId(p.id); if (!id) throw new MixError('UNKNOWN_PLANT', `no plant ${p.id} in the knowledge base`, { id: p.id }); return id; }
  const r = store.resolve(p.name);
  if (r.status === 'unknown') throw new MixError('UNKNOWN_PLANT', `"${p.name}" is not in the knowledge base; add it as a provisional plant first`, { name: p.name, canAdd: true, related: r.related || [] });
  if (r.status === 'ambiguous') throw new MixError('AMBIGUOUS_PLANT', `"${p.name}": ${r.note} (${r.matches.join(', ')})`, { name: p.name, choices: r.matches, reason: r.reason, canAdd: !!r.canAdd });
  return r.matches[0];
}
const member = (mix, id) => { const m = mix.members.find((x) => x.id === id); if (!m) throw new MixError('NO_MEMBER', `no member ${id} in ${mix.id}`); return m; };
function checkParam(field, value) {
  if (!PARAMS.includes(field)) throw new MixError('BAD_EDIT', `no parameter ${field}`);
  if (value === null) return null;
  if (field === 'spacing') { if (!value || !SPACING_KINDS.includes(value.kind) || !isNum(value.valueM) || value.valueM < 0) throw new MixError('BAD_VALUE', `spacing is { kind: ${SPACING_KINDS.join(' | ')}, valueM >= 0 } in metres`); return { kind: value.kind, valueM: value.valueM }; }
  if (!isNum(value) || value < 0 || (field !== 'clusterRadiusM' && value === 0)) throw new MixError('BAD_VALUE', `${field} must be a number of metres${field === 'clusterRadiusM' ? ' >= 0' : ' > 0'}, or null`); return value;
}
// what of the user's (or a proposer's) choices a rebuilt member keeps
const kept = (old) => Object.fromEntries(PARAMS.map((k) => [k, { value: old[k], ...basisOf(old, k) }]));
const carry = (m, old) => { for (const k of ['why', 'requested', 'rationale', 'knowledgeRefs', 'targetCoverShare']) if (old[k] !== undefined && m[k] === undefined) m[k] = clone(old[k]); return m; };
const sig = (m) => mark({ r: m.radiusM, h: m.heightM, n: m.nicheRules, c: m.claimRefs, w: m.weight, o: m.sizeOptions || null });

function one(mix, op, { store, region }, log) {
  if (!op || !EDIT_TYPES.includes(op.type) || op.type === 'batch') throw new MixError('BAD_EDIT', `unknown edit ${op && op.type}`);
  if (op.type === 'replace_member') {
    const old = member(mix, op.memberId), pid = plantOf(op, store); if (pid === old.plantId) throw new MixError('NO_CHANGE', 'that plant already holds this slot; to read it again from the knowledge, use refresh_member');
    if (mix.members.some((m) => m.plantId === pid)) throw new MixError('DUPLICATE_PLANT', `${store.plant(pid).name} is already a member of this mix`);
    const keep = kept(old); keep.radiusM = { kind: 'unknown' }; keep.heightM = { kind: 'unknown' };   // sizes belong to the plant: never carried over
    const oldName = store.plant(old.plantId) ? store.plant(old.plantId).name : old.plantId, prop = old.proportion ? clone(old.proportion) : null;
    const m = buildMember(store, region, pid, { id: old.id, role: old.role, roleId: old.roleId, weight: old.weight, proportion: prop, keep });
    let how;
    if (!prop) { const wb = basisOf(old, 'weight'); setParameter(m, 'weight', old.weight, wb.kind === 'unknown' ? 'design_assumption' : wb.kind, wb.refs || [], `kept from the member it replaces (${oldName}); no record says whether it was a count share or a ground share`); how = 'weight kept as it was (meaning not recorded)'; }
    else if (prop.intent === 'count') how = `count share ${prop.value} kept: it was chosen as a share of the number of plants`;
    else how = m.weight === null ? `ground share ${prop.value} kept; its count cannot be derived until the new plant has a radius` : `ground share ${prop.value} kept; relative count recomputed for the new radius: ${old.weight} -> ${m.weight}`;
    if (m.spacing) { const b = basisOf(m, 'spacing'); setParameter(m, 'spacing', m.spacing, b.kind, b.refs, 'kept from the replaced member: review, it was chosen for another plant'); }
    m.replaces = { plantId: old.plantId, atRevision: mix.revision }; m.requested = { by: op.by || 'user', how: 'chosen as a replacement' }; mix.members[mix.members.indexOf(old)] = m;
    log.changed.push({ memberId: m.id, what: 'plant', from: old.plantId, to: pid }); if (m.weight !== old.weight) log.changed.push({ memberId: m.id, what: 'weight', from: old.weight, to: m.weight, why: how });
    log.preserved.push({ memberId: m.id, kept: ['id', 'role', prop ? `proportion (${prop.intent} share ${prop.value})` : 'weight', ...(m.spacing ? ['spacing (flagged for review)'] : [])], rebuilt: ['radiusM', 'heightM', 'nicheRules', 'claimRefs', ...(prop && prop.intent === 'cover' ? ['weight (derived from the ground share)'] : [])], proportion: how });
    log.unknown.push(...['radiusM', 'heightM'].filter((k) => m[k] === null).map((k) => ({ memberId: m.id, field: k, note: (m.sizeOptions && m.sizeOptions[k]) ? 'the sources are apart; left unknown until one recorded value is chosen' : 'no claim gives it; left unknown' })));
    if (!m.nicheRules.length) log.unknown.push({ memberId: m.id, field: 'nicheRules', note: 'no comparable tolerance is recorded for this plant' });
    return;
  }
  if (op.type === 'refresh_member') {
    const targets = op.memberId ? [member(mix, op.memberId)] : mix.members.filter((m) => !op.plantIds || op.plantIds.includes(m.plantId)); let n = 0;
    for (const old of targets) {
      if (!store.plant(old.plantId)) throw new MixError('UNKNOWN_PLANT', `${old.id}: plant ${old.plantId} is not in the knowledge base`);
      const m = carry(buildMember(store, region, old.plantId, { id: old.id, role: old.role, roleId: old.roleId, weight: old.weight, proportion: old.proportion ? clone(old.proportion) : null, keep: kept(old) }), old);
      if (!old.proportion) { const wb = basisOf(old, 'weight'); setParameter(m, 'weight', old.weight, wb.kind, wb.refs || [], wb.note || null); }
      if (old.replaces) m.replaces = old.replaces;
      if (sig(m) === sig(old)) { log.preserved.push({ memberId: old.id, kept: ['everything'], rebuilt: [], note: 'the knowledge gives this member nothing new' }); continue; }
      const diff = []; for (const k of ['radiusM', 'heightM', 'weight']) if (m[k] !== old[k]) diff.push({ memberId: m.id, what: k, from: old[k], to: m[k], why: 'read again from the knowledge' });
      const oc = new Set((old.nicheRules || []).map((r) => r.check)), nc = (m.nicheRules || []).map((r) => r.check);
      if (mark(m.nicheRules) !== mark(old.nicheRules)) diff.push({ memberId: m.id, what: 'nicheRules', from: [...oc], to: nc, why: nc.filter((c) => !oc.has(c)).length ? 'new comparable tolerance(s): ' + nc.filter((c) => !oc.has(c)).join(', ') : 'tolerances changed' });
      const added = (m.claimRefs || []).filter((c) => !(old.claimRefs || []).includes(c)), gone = (old.claimRefs || []).filter((c) => !(m.claimRefs || []).includes(c)); if (added.length || gone.length) diff.push({ memberId: m.id, what: 'claimRefs', added, removed: gone });
      mix.members[mix.members.indexOf(old)] = m; log.changed.push(...diff); n++;
      log.preserved.push({ memberId: m.id, kept: ['id', 'plant', 'role', m.proportion ? `proportion (${m.proportion.intent} share ${m.proportion.value})` : 'weight', ...PARAMS.filter((k) => ['user_selected', 'provisional', 'model_proposed'].includes(basisOf(old, k).kind)).map((k) => `${k} (${basisOf(old, k).kind})`)], rebuilt: diff.map((d) => d.what) });
      log.unknown.push(...['radiusM', 'heightM'].filter((k) => m[k] === null).map((k) => ({ memberId: m.id, field: k, note: (m.sizeOptions && m.sizeOptions[k]) ? 'the sources are apart; left unknown until one recorded value is chosen' : 'no claim gives it; left unknown' })));
    }
    if (!n) throw new MixError('NO_CHANGE', 'the knowledge gives these members nothing new');
    return;
  }
  if (op.type === 'add_member') {
    const pid = plantOf(op, store); if (mix.members.some((m) => m.plantId === pid)) throw new MixError('DUPLICATE_PLANT', `${store.plant(pid).name} is already a member of this mix`);
    const role = String(op.role || '').trim(); if (!role) throw new MixError('BAD_EDIT', 'a new member needs a role');
    const cover = op.coverShare !== undefined; if (cover ? (!isNum(op.coverShare) || op.coverShare < 0) : (!isNum(op.weight) || op.weight < 0)) throw new MixError('BAD_VALUE', 'a new member needs a weight >= 0 (a share of the number of plants) or a coverShare >= 0 (a share of the ground)');
    mix.memberSeq = (mix.memberSeq || Math.max(0, ...mix.members.map((m) => Number(String(m.id).slice(1)) || 0))) + 1;
    const by = op.by || 'user', declared = (mix.roles || []).find((r) => r.id === op.roleId || r.name === role), roleId = op.roleId || (declared ? declared.id : slug(role));
    const m = buildMember(store, region, pid, { id: 'm' + mix.memberSeq, role, roleId, weight: cover ? null : op.weight, proportion: { intent: cover ? 'cover' : 'count', value: cover ? op.coverShare : op.weight, basis: 'designer_choice', by, confirmed: by === 'user', note: 'set when the member was added' } });
    if (by === 'user') m.requested = { by: 'user', how: 'added by hand' };
    // Final AI Integration: design parameters may come with the new member (it has no id yet, so no later step of the same batch can name it)
    for (const f of PARAMS) if (op[f] !== undefined && op[f] !== null) { const v = checkParam(f, op[f]); setParameter(m, f, v, by === 'user' ? 'user_selected' : 'model_proposed', [], op.note || `set when the member was added by the ${by}: a design parameter, not a plant fact`); if (f === 'radiusM') applyProportion(m); if ((f === 'radiusM' || f === 'heightM') && m.sizeOptions) { delete m.sizeOptions[f]; if (!Object.keys(m.sizeOptions).length) delete m.sizeOptions; } }
    // a role the mix has not declared joins its role list as OPTIONAL unless the edit says otherwise (finding B8)
    if (Array.isArray(mix.roles) && mix.roles.length && !declared) { mix.roles.push({ id: roleId, name: role, required: !!op.roleRequired, addedWithMember: m.id }); log.changed.push({ what: 'roles', added: role, required: !!op.roleRequired }); }
    mix.members.push(m); log.changed.push({ memberId: m.id, what: 'added', to: pid }); log.unknown.push(...['radiusM', 'heightM'].filter((k) => m[k] === null).map((k) => ({ memberId: m.id, field: k, note: (m.sizeOptions && m.sizeOptions[k]) ? 'the sources are apart; left unknown until one recorded value is chosen' : 'no claim gives it; left unknown' }))); return;
  }
  if (op.type === 'remove_member') { const m = member(mix, op.memberId); if (mix.members.length === 1) throw new MixError('LAST_MEMBER', 'a mix keeps at least one member; delete the mix instead'); mix.memberSeq = mix.memberSeq || Math.max(0, ...mix.members.map((x) => Number(String(x.id).slice(1)) || 0)); mix.members.splice(mix.members.indexOf(m), 1); mix.placementRules.layerSequence = (mix.placementRules.layerSequence || []).filter((r) => mix.members.some((x) => x.role === r)); { const o = mix.placementRules.memberOrder; if (o && o.kind === 'explicit') { const left = (o.memberIds || []).filter((id) => id !== m.id); log.changed.push({ what: 'placement.memberOrder', from: clone(o), to: left.length ? { ...o, memberIds: left } : null, why: 'the removed member leaves the order' }); mix.placementRules.memberOrder = left.length ? { ...o, memberIds: left } : null; } } log.changed.push({ memberId: m.id, what: 'removed', from: m.plantId }); return; }
  if (op.type === 'set_role') { const m = member(mix, op.memberId), role = String(op.role || '').trim(); if (!role) throw new MixError('BAD_EDIT', 'a role needs a name'); const declared = (mix.roles || []).find((r) => r.id === op.roleId || r.name === role); log.changed.push({ memberId: m.id, what: 'role', from: m.role, to: role }); m.role = role; m.roleId = op.roleId || (declared ? declared.id : slug(role)); if (Array.isArray(mix.roles) && mix.roles.length && !declared) mix.roles.push({ id: m.roleId, name: role, required: !!op.roleRequired, addedWithMember: m.id }); return; }
  if (op.type === 'set_weight' || op.type === 'set_cover_share') {
    const m = member(mix, op.memberId), cover = op.type === 'set_cover_share', v = cover ? op.coverShare : op.weight; if (!isNum(v) || v < 0) throw new MixError('BAD_VALUE', cover ? 'a cover share is a finite number >= 0 (a share of the ground)' : 'a weight is a finite number >= 0 (relative count)');
    const from = cover ? (m.proportion && m.proportion.intent === 'cover' ? m.proportion.value : null) : m.weight, by = op.by || 'user';   /* Phase 03.2: a ground share is shown against the ground share it replaces, not against a count */ m.proportion = { intent: cover ? 'cover' : 'count', value: v, basis: 'designer_choice', by, confirmed: by === 'user', note: op.note || (cover ? 'a share of the ground, set by the ' + by : 'set by the ' + by) }; applyProportion(m); delete m.targetCoverShare;
    log.changed.push({ memberId: m.id, what: cover ? 'coverShare' : 'weight', from, to: cover ? v : m.weight, ...(cover ? { weight: m.weight } : {}) }); return;
  }
  if (op.type === 'set_parameter') {
    const m = member(mix, op.memberId), v = checkParam(op.field, op.value), kind = op.value === null ? 'unknown' : (op.basis || 'user_selected');
    if (!BASIS_KINDS.includes(kind) || kind === 'claim_derived' || kind === 'size_derived') throw new MixError('BAD_EDIT', 'a parameter set by hand is user_selected, provisional, model_proposed or design_assumption; claim_derived is computed by the engine and cannot be asserted');
    for (const r of op.refs || []) if (!store.claim(r)) throw new MixError('BAD_EDIT', `no claim ${r}: a parameter can only refer to records that exist`);
    log.changed.push({ memberId: m.id, what: op.field, from: clone(m[op.field]), to: clone(v) }); setParameter(m, op.field, v, kind, op.refs || [], op.note || (v === null ? 'cleared' : kind === 'user_selected' ? 'chosen by the user' : kind === 'provisional' ? 'provisional: proposed, not confirmed' : kind === 'model_proposed' ? 'proposed by a model as a design parameter; not a plant fact' : 'design assumption'));
    if (op.field === 'radiusM' && m.proportion && m.proportion.intent === 'cover') { const w = m.weight; applyProportion(m); if (m.weight !== w) log.changed.push({ memberId: m.id, what: 'weight', from: w, to: m.weight, why: 'recomputed from the ground share for the new radius' }); }
    if (op.field === 'radiusM' && v !== null && m.sizeOptions) { delete m.sizeOptions.radiusM; if (!Object.keys(m.sizeOptions).length) delete m.sizeOptions; }
    if (op.field === 'heightM' && v !== null && m.sizeOptions) { delete m.sizeOptions.heightM; if (!Object.keys(m.sizeOptions).length) delete m.sizeOptions; }
    return;
  }
  if (op.type === 'confirm') {
    const ms = op.memberId ? [member(mix, op.memberId)] : mix.members, fields = op.fields || ['weight', ...PARAMS]; let n = 0;
    for (const m of ms) {
      for (const f of fields.filter((x) => x !== 'weight')) { const b = basisOf(m, f); if (UNCONFIRMED_KINDS.includes(b.kind) && m[f] !== null && m[f] !== undefined) { setParameter(m, f, m[f], 'user_selected', b.refs || [], `confirmed by the user (was ${b.kind}: ${b.note || ''})`); log.changed.push({ memberId: m.id, what: 'confirmed ' + f, was: b.kind }); n++; } }
      if (fields.includes('weight')) { if (m.proportion && !m.proportion.confirmed) { m.proportion = { ...m.proportion, confirmed: true, confirmedFrom: m.proportion.basis, basis: 'designer_choice' }; applyProportion(m); log.changed.push({ memberId: m.id, what: 'confirmed proportion', was: m.proportion.confirmedFrom }); n++; } else if (!m.proportion) { const b = basisOf(m, 'weight'); if (UNCONFIRMED_KINDS.includes(b.kind)) { setParameter(m, 'weight', m.weight, 'user_selected', b.refs || [], `confirmed by the user (was ${b.kind})`); log.changed.push({ memberId: m.id, what: 'confirmed weight', was: b.kind }); n++; } } }
    }
    if (!op.memberId) { const P = mix.placementRules; for (const [k, kind] of Object.entries(P.basis || {})) if (UNCONFIRMED_KINDS.includes(kind)) { P.basis[k] = 'user_selected'; log.changed.push({ what: 'confirmed placement.' + k, was: kind }); n++; } }
    if (!n) throw new MixError('NO_CHANGE', 'nothing here is provisional'); return;
  }
  if (op.type === 'set_roles') {
    if (!Array.isArray(op.roles) || !op.roles.length) throw new MixError('BAD_EDIT', 'set_roles needs the roles: [{ id?, name, required }]');
    const before = rolesOf(mix).map((r) => ({ id: r.id, name: r.name, required: !!r.required })), next = op.roles.map((r) => { if (!r || !String(r.name || '').trim()) throw new MixError('BAD_EDIT', 'a role needs a name'); const old = before.find((x) => x.id === r.id || x.name === r.name) || {}; return { ...((mix.roles || []).find((x) => x.id === (r.id || old.id)) || {}), id: r.id || old.id || slug(r.name), name: String(r.name).trim(), required: !!r.required, ...(r.description ? { description: String(r.description).slice(0, 300) } : {}) }; });
    if (new Set(next.map((r) => r.id)).size !== next.length) throw new MixError('BAD_EDIT', 'role ids must be distinct');
    mix.roles = next; if (op.requiredAnyOf !== undefined) mix.requiredAnyOf = op.requiredAnyOf || undefined; else if (mix.requiredAnyOf) mix.requiredAnyOf = mix.requiredAnyOf.filter((g) => g.every((id) => next.some((r) => r.id === id)));
    log.changed.push({ what: 'roles', from: before, to: next.map((r) => ({ id: r.id, name: r.name, required: r.required })) }); return;
  }
  if (op.type === 'set_premise') { if (op.premise !== null && (!Array.isArray(op.premise) || op.premise.some((p) => !p || !p.field))) throw new MixError('BAD_EDIT', 'a premise is a list of { field, ... } conditions, or null'); log.changed.push({ what: 'premise', from: clone(mix.premise || null), to: clone(op.premise) }); mix.premise = clone(op.premise); return; }
  if (op.type === 'set_placement') {
    const p = op.patch || {}, P = mix.placementRules; if (!Object.keys(p).length) throw new MixError('BAD_EDIT', 'an empty placement patch');
    for (const [k, v] of Object.entries(p)) {
      if (k === 'pattern') { if (v !== null && !PATTERNS.includes(v)) throw new MixError('BAD_VALUE', `pattern is one of ${PATTERNS.join(', ')}, or null (no arrangement named: the kind is chosen in Composition)`); }
      else if (k === 'packingRatio') { if (v !== null && (!isNum(v) || v <= 0)) throw new MixError('BAD_VALUE', 'packingRatio is a number > 0 or null'); }
      else if (k === 'bufferM') { if (v !== null && (!isNum(v) || v < 0)) throw new MixError('BAD_VALUE', 'bufferM is a number >= 0 or null'); }
      else if (k === 'seed') { if (v !== null && !Number.isInteger(v)) throw new MixError('BAD_VALUE', 'seed is a whole number or null'); }
      else if (k === 'geometryRef') { if (v !== null && typeof v !== 'string') throw new MixError('BAD_VALUE', 'geometryRef names a line or a point set, or is null'); }
      else if (k === 'memberOrder') { if (v !== null) { if (!v || !MEMBER_ORDER_KINDS.includes(v.kind)) throw new MixError('BAD_VALUE', `memberOrder.kind is one of ${MEMBER_ORDER_KINDS.join(', ')}, or memberOrder is null`); if (v.kind === 'explicit' && (!Array.isArray(v.memberIds) || !v.memberIds.length || v.memberIds.some((id) => !mix.members.some((m) => m.id === id)))) throw new MixError('BAD_VALUE', 'an explicit order is a list of member ids of this mix'); if (v.kind === 'explicit') { const act = mix.members.filter((m) => (isNum(m.weight) && m.weight > 0) || (m.proportion && m.proportion.value > 0)); if (act.some((m) => !v.memberIds.includes(m.id))) throw new MixError('BAD_VALUE', 'an explicit order names every member that has a share'); } } }
      else if (k === 'pointPattern') { if (v !== null && (!v || !POINT_LAYOUTS.includes(v.layout) || !isNum(v.spacingM) || v.spacingM <= 0)) throw new MixError('BAD_VALUE', `pointPattern is { layout: ${POINT_LAYOUTS.join(' | ')}, spacingM > 0 } or null`); }
      else if (k === 'layerSequence') { if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) throw new MixError('BAD_VALUE', 'layerSequence is a list of role names'); }
      else throw new MixError('BAD_EDIT', `no placement rule ${k}`);
      log.changed.push({ what: 'placement.' + k, from: clone(P[k]), to: clone(v) }); P[k] = clone(v);
    }
    if (p.pattern) P.spatialInput = spatialInputOf(P.pattern); else if ('pattern' in p) delete P.spatialInput;
    const kind = op.basis || 'user_selected'; if (!['user_selected', 'provisional', 'model_proposed', 'design_assumption'].includes(kind)) throw new MixError('BAD_EDIT', 'a placement rule is user_selected, provisional, model_proposed or design_assumption');
    P.basis = { ...(P.basis || {}), ...Object.fromEntries(Object.keys(p).map((k) => [k, kind])) }; return;
  }
  if (op.type === 'rename') { const n = String(op.name || '').trim().slice(0, 80); if (!n) throw new MixError('BAD_EDIT', 'a mix needs a name'); log.changed.push({ what: 'name', from: mix.name, to: n }); mix.name = n; return; }
  if (op.type === 'set_scope') { if (!op.scope || !op.scope.kind) throw new MixError('BAD_EDIT', 'a scope needs a kind'); log.changed.push({ what: 'scope', from: clone(mix.scope), to: clone(op.scope) }); mix.scope = clone(op.scope); }
}
export function applyEdit(mix, op, { store, region, expectRevision = null, at = null } = {}) {
  if (expectRevision !== null && expectRevision !== mix.revision) throw new MixError('STALE_REVISION', `this edit was made for revision ${expectRevision} of ${mix.id}; the mix is now at revision ${mix.revision}. Nothing was changed.`);
  const next = clone(mix), log = { changed: [], preserved: [], unknown: [] }, ops = op && op.type === 'batch' ? op.ops : [op];
  if (!Array.isArray(ops) || !ops.length) throw new MixError('BAD_EDIT', 'an empty edit');
  for (const o of ops) one(next, o, { store, region }, log);       // throws on the first invalid step: `mix` is untouched, `next` is dropped
  next.revision = mix.revision + 1; next.validation = null; next.relationships = [];
  next.history = [...(mix.history || []), { revision: next.revision, at, op: ops.map((o) => o.type).join(' + '), changed: log.changed }].slice(-50);
  const touched = new Set(log.changed.map((c) => c.memberId).filter(Boolean));
  return { mix: next, changed: log.changed, preserved: log.preserved, unknown: log.unknown, touchedMembers: [...touched], untouchedMembers: next.members.filter((m) => !touched.has(m.id)).map((m) => m.id) };
}
