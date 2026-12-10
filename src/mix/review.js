// Final AI Integration · ONE review of everything a turn prepared.
//
// A model may prepare several things in one turn: edits of a mix, plants the knowledge base does not hold, statements about
// plants, an observation of the designer, a preference to remember. Each arrives as a previewed "turn" of the session
// (session.js). Shown one by one, all but the first were dropped (finding A5 of the final integration list). Here they are put
// together so that nothing is dropped and nothing is applied:
//
//   buildReview(session, previews)   the prepared turns -> the fewest PARTS that can each be applied whole
//     mix part        every edit of one palette mix as one batch (one revision, one undo), together with the plants it adds and
//                     the model statements about its plants
//     knowledge part  model statements about plants of draft proposals or of no mix
//     note part       one observation or one preference of the designer; each confirmed on its own
//   previewPart(session, part, { accept })   what applying it would do now, with the statements the designer ticked accepted
//   applyPart(session, part, { accept })     the designer's Apply: all of the part or nothing
//
// A model statement is ACCEPTED only by the designer's tick; unticked it is still kept as a pending statement, from which
// nothing is computed. Accepted is not verified: the claim keeps its status (model_unsourced / model_cited_unverified).
import { MixError, clone, slug, norm } from './util.js';

const flatOps = (edit) => (!edit ? [] : edit.type === 'batch' ? edit.ops.slice() : [edit]);
const kindOf = (events) => (events.some((e) => e.type === 'add_observation') ? 'observation' : events.some((e) => e.type === 'add_preference') ? 'preference' : 'knowledge');

// the plants an edit adds by a name the base does not hold: such an op is rewritten to the id the plant will get, and the
// event that adds the plant travels in the same part (the same thing session.planReplace does for a replacement)
export function normalizeModelEdit(session, edit) {
  const knowledge = [], added = [], ops = flatOps(edit).map((op) => {
    const o = clone(op);
    if (o.type === 'confirm') throw new MixError('NOT_YOURS', 'confirming provisional values is the designer\'s step; a model cannot confirm on their behalf');
    if (o.type === 'set_scope') throw new MixError('NOT_YOURS', 'the scope of a mix is chosen by the designer');
    if (o.type === 'batch') throw new MixError('BAD_EDIT', 'batches do not nest');
    if ((o.type === 'add_member' || o.type === 'replace_member') && o.plant && !o.plant.id && o.plant.name) {
      const r = session.store.resolve(o.plant.name);
      if (r.status === 'ambiguous') throw new MixError('AMBIGUOUS_PLANT', `"${o.plant.name}": ${r.note} (${r.matches.join(', ')})`, { choices: r.matches });
      if (r.status === 'unknown') { const id = 'my:' + slug(o.plant.name); if (!added.some((a) => a.id === id)) { knowledge.push({ type: 'add_plant', plant: { name: String(o.plant.name).trim() } }); added.push({ id, name: String(o.plant.name).trim() }); } o.plant = { id }; }
      else o.plant = { id: r.matches[0] };
    }
    // whatever a model sets is recorded as proposed by the model, never as the designer's choice
    if (o.type === 'set_parameter') o.basis = o.value === null ? undefined : 'model_proposed';
    if (o.type === 'set_placement') o.basis = 'model_proposed';
    if (['add_member', 'replace_member', 'set_weight', 'set_cover_share'].includes(o.type)) o.by = 'model';
    return o;
  });
  if (!ops.length) throw new MixError('BAD_EDIT', 'an empty edit');
  return { edit: ops.length === 1 ? ops[0] : { type: 'batch', ops }, knowledge, added };
}

// previews: [{ tool, turn }] in the order the model made them
export function buildReview(session, previews) {
  const s = session, parts = [], mixParts = new Map(), loose = [];
  const mixPart = (mixId) => { let p = mixParts.get(mixId); if (!p) { p = { id: 'part.mix.' + mixId, kind: 'mix', mixId, ops: [], knowledge: [], labels: [], tools: [], added: [] }; mixParts.set(mixId, p); parts.push(p); } return p; };
  for (const { tool, turn } of previews) {
    const events = !turn.knowledge ? [] : Array.isArray(turn.knowledge) ? turn.knowledge : [turn.knowledge];
    if (turn.edit && turn.mixId) { const p = mixPart(turn.mixId); p.ops.push(...flatOps(turn.edit)); p.knowledge.push(...events); p.labels.push(turn.label || tool); p.tools.push(tool); for (const e of events) if (e.type === 'add_plant') p.added.push('my:' + slug(e.plant.name)); for (const o of flatOps(turn.edit)) if ((o.type === 'add_member' || o.type === 'replace_member') && o.plant && o.plant.id) p.added.push(o.plant.id);   /* a plant the change brings in, new to the base or not: statements about it belong to this change */ if (turn.resolution) p.resolution = turn.resolution; if (turn.needs) p.needs = turn.needs; }
    else if (events.length) loose.push({ tool, turn, events });
  }
  // statements about plants: into the part of the mix that holds (or adds) the plant; otherwise a part of their own
  const about = (events) => new Set(events.flatMap((e) => (e.claim ? e.claim.subjects || [e.claim.subject] : [])));
  let knowledge = null;
  for (const L of loose) {
    const kind = kindOf(L.events);
    if (kind !== 'knowledge') { parts.push({ id: 'part.note.' + parts.length, kind, knowledge: L.events, labels: [L.turn.label || L.tool], tools: [L.tool] }); continue; }
    const ids = about(L.events);
    let home = [...mixParts.values()].find((p) => [...ids].some((id) => p.added.includes(id) || s._need(p.mixId).members.some((m) => m.plantId === id)));
    if (!home && s.openMixId && s.palette.includes(s.openMixId) && s._need(s.openMixId).members.some((m) => ids.has(m.plantId))) home = mixPart(s.openMixId);
    if (home) { home.knowledge.push(...L.events); home.labels.push(L.turn.label || L.tool); home.tools.push(L.tool); }
    else { if (!knowledge) { knowledge = { id: 'part.knowledge', kind: 'knowledge', knowledge: [], labels: [], tools: [] }; parts.push(knowledge); } knowledge.knowledge.push(...L.events); knowledge.labels.push(L.turn.label || L.tool); knowledge.tools.push(L.tool); }
  }
  // a value that one turn set more than once (an engine proposal, then the model's own choice) is one change: the last one
  for (const p of mixParts.values()) { const key = (o) => (['set_parameter'].includes(o.type) ? `${o.type}|${o.memberId}|${o.field}` : ['set_weight', 'set_cover_share', 'set_role'].includes(o.type) ? `share-or-role|${o.type === 'set_role' ? 'role' : 'share'}|${o.memberId}` : o.type === 'rename' ? 'rename' : null), last = new Map(); p.ops.forEach((o, i) => { const k = key(o); if (k) last.set(k, i); }); p.ops = p.ops.filter((o, i) => { const k = key(o); return !k || last.get(k) === i; }); }
  // knowledge first, then the mixes it serves, then the designer's own notes
  const order = { knowledge: 0, mix: 1, observation: 2, preference: 3 };
  parts.sort((a, b) => order[a.kind] - order[b.kind]);
  for (const p of parts) if (p.kind === 'mix') p.basis = { revision: s._need(p.mixId).revision };
  return { parts, basis: { knowledgeRevision: s.store.revision, target: s.target() } };
}

// the knowledge events of a part as the store would take them: ids, statuses, and which are model statements
export function partEvents(session, part) { const seen = new Set(); return (part.knowledge || []).filter((e) => { if (e.type !== 'add_plant') return true; const id = 'my:' + slug(e.plant.name); if (seen.has(id) || session.store.plantId(id)) return false; seen.add(id); return true; }); }
export function partStatements(session, part) {
  const events = partEvents(session, part); if (!events.length) return { ok: true, events: [], statements: [], plants: [], errors: [] };
  const p = session.store.preview(events.length === 1 ? events[0] : { type: 'batch', events });
  if (!p.ok) return { ok: false, events: [], statements: [], plants: [], errors: p.errors };
  const list = p.event.type === 'batch' ? p.event.events : [p.event], name = (id) => { const x = session.store.plant(id), fresh = list.find((e) => e.type === 'add_plant' && e.plant.id === id); return x ? x.name : fresh ? fresh.plant.name : id; };
  return { ok: true, events: list, errors: [],
    plants: list.filter((e) => e.type === 'add_plant').map((e) => ({ plantId: e.plant.id, name: e.plant.name })),
    statements: list.filter((e) => e.type === 'add_claim' || e.type === 'add_observation').map((e) => ({ claimId: e.claim.id, plantId: e.claim.subject, plantName: name(e.claim.subject), field: e.claim.field, value: e.claim.value, statement: e.claim.statement, status: e.claim.evidenceStatus, byModel: e.claim.proposedBy === 'model', neededFor: e.claim.neededFor || null, source: e.claim.source && e.claim.source.id !== 'model' && e.claim.source.id !== 'me' ? e.claim.source.id : null, kind: e.type === 'add_observation' ? 'observation' : 'statement', scope: e.claim.context ? e.claim.context.scope : null })),
    preferences: list.filter((e) => e.type === 'add_preference').map((e) => ({ id: e.preference.id, text: e.preference.text, kind: e.preference.kind, scope: e.preference.scope })) };
}

// the session turn a part stands for, with the statements in `accept` accepted in the same step
export function partTurn(session, part, { accept = 'all', refresh = true } = {}) {
  const S = partStatements(session, part); if (!S.ok) throw new MixError(S.errors[0].code, S.errors[0].message);
  const model = S.statements.filter((x) => x.byModel), take = accept === 'all' ? model.map((x) => x.claimId) : model.map((x) => x.claimId).filter((id) => (accept || []).includes(id));
  const turn = { label: part.kind === 'mix' ? (part.labels.length === 1 ? part.labels[0] : `${part.ops.length} change(s) to ${session._need(part.mixId).name}`) : part.labels.length === 1 ? part.labels[0] : `${S.statements.length} statement(s) on ${[...new Set(S.statements.map((x) => x.plantName))].join(', ')}`,
    knowledge: [...partEvents(session, part), ...take.map((target) => ({ type: 'accept_claim', target }))], rebuildDrafts: true, by: 'model' };
  if (!turn.knowledge.length) delete turn.knowledge;
  if (part.kind === 'mix') {
    const m = session._need(part.mixId), ops = part.ops.slice();
    // members already in the mix whose plants gain accepted statements are read again in the same step
    const touched = [...new Set(S.statements.filter((x) => take.includes(x.claimId)).map((x) => x.plantId))].filter((id) => m.members.some((k) => k.plantId === id) && !ops.some((o) => o.type === 'replace_member' && m.members.find((k) => k.id === o.memberId && k.plantId === id)));
    if (refresh && touched.length) ops.unshift({ type: 'refresh_member', plantIds: touched });
    if (ops.length) { turn.mixId = part.mixId; turn.expectRevision = m.revision; turn.edit = ops.length === 1 ? ops[0] : { type: 'batch', ops }; }
    if (part.resolution) turn.resolution = part.resolution; if (part.needs) turn.needs = part.needs;
  }
  return { turn, statements: S, accepted: take };
}

// What applying the part would do now. A refresh that finds nothing new is left out instead of failing the whole part.
export function previewPart(session, part, opts = {}) {
  let T = partTurn(session, part, opts), pre = session.preview(T.turn);
  if (!pre.ok && pre.errors.some((e) => e.code === 'NO_CHANGE') && T.turn.edit && JSON.stringify(T.turn.edit).includes('refresh_member')) { T = partTurn(session, part, { ...opts, refresh: false }); pre = T.turn.edit || T.turn.knowledge ? session.preview(T.turn) : { ok: true, errors: [], knowledge: null, mix: null }; }
  return { ...T, pre };
}
export function applyPart(session, part, opts = {}) {
  const P = previewPart(session, part, opts);
  if (!P.pre.ok) throw new MixError(P.pre.errors[0].code, P.pre.errors[0].message, P.pre.errors[0].detail || null);
  if (part.kind === 'mix' && part.basis && session._need(part.mixId).revision !== part.basis.revision) throw new MixError('STALE_REVISION', `${session._need(part.mixId).name} was changed after this was prepared. Nothing was changed; ask again.`);
  return { ...P, result: session.apply(P.turn) };
}
// a prepared review no longer fits when what it was made for moved on
export function reviewStale(session, review) {
  const out = [];
  for (const p of review.parts) if (p.kind === 'mix') { const m = session.mix(p.mixId); if (!m) out.push({ partId: p.id, why: 'the mix is no longer there' }); else if (!session.palette.includes(m.id)) out.push({ partId: p.id, why: 'the mix is not in your palette' }); else if (p.basis && m.revision !== p.basis.revision) out.push({ partId: p.id, why: `${m.name} was changed after this was prepared` }); }
  return out;
}
export const sameName = (a, b) => norm(a) === norm(b);
