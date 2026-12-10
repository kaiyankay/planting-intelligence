// R3.2 · CANDIDATE COMMUNITIES of a planting system, built by rule from the knowledge held.
//
// A planting system (struct:… in the knowledge base) says which roles a community has. A DIRECTION
// (data/knowledge/system_directions.json) is one way of weighting and limiting those roles: low matrix, flower-rich, tall
// matrix. This module finds plants for the roles of one direction among the records held and writes the result as a Mix
// Proposal: the same document a person or a model would submit, so identity, references, the site comparison, the regional
// check and readiness are computed by the proposal path (proposal.js), not here.
//
//   what decides a plant for a role   roleFit (compose.js): one recorded field per criterion; no record = not chosen
//   the order plants are tried in     a regional record first · drought tolerant where the soil moisture is unknown · used in a
//                                     recorded case of the same kind · less known mismatch on this scope · id. It is an order of trying, not a ranking of plants.
//   what is NOT done                  no plant is invented, no fact is assumed, no candidate is padded: a direction whose
//                                     required role finds no plant is reported with what is missing; two directions that end
//                                     with the same plants are shown once.
// A live model later takes this place by submitting proposals of the same form; nothing downstream changes.
import { plantFacts, regionalEvidence } from './facts.js';
import { coverage, premiseArea } from './niche.js';
import { buildMember, operational } from './member.js';
import { roleFit } from './compose.js';
import { uniq, isNum, r2, r4 } from './util.js';

export const DIRECTIONS_FORMAT = 'planting-intelligence/system-directions';
export const CANDIDATE_LABEL = 'Candidate · built by rule from the knowledge held · checked by the engine · not AI';

// the fill of a role as this build reads it: the structure's own criteria, with a 'needs' replaced where the knowledge now
// holds the field
export function roleFillOf(doc, structure, role) { const o = ((doc && doc.roleFills) || {})[structure.id]; return o && o[role.id] ? { ...Object.fromEntries(Object.entries(role.fill).filter(([k]) => k !== 'needs')), ...o[role.id] } : role.fill; }
const seasonsOf = (F) => F.floweringSeasons || (F.floweringMonths ? uniq(F.floweringMonths.map((m) => (m <= 2 || m === 12 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'fall'))) : []);

// -> { systemId, built: [{ direction, proposal, picks }], notBuilt: [{ direction, reason, lacks }], tried }
// THE DESIGNER'S OWN PLANT CHOICES (final refinement) are constraints of the builder, not decoration of the table they are set in:
//   excluded   never enters a candidate.
//   required   ("Must include") is tried first for every role; where a role's recorded criteria take it, it is placed. Where none
//              does, or the ground is known not to fit it anywhere, it is NOT placed and the reason is returned with the candidate:
//              a hard constraint is never dropped in silence and never forced past the records.
//   favorite   tried before other plants that meet the same criteria. A preference, never a reason to break a criterion.
export function buildCandidates(store, ctx, region, doc, systemId, prefs = null) {
  const S = store.structure(systemId), dirs = ((doc && doc.directions) || {})[systemId] || [], out = { systemId, built: [], notBuilt: [], tried: 0 };
  const EX = new Set((prefs && prefs.excluded) || []), REQ = new Set((prefs && prefs.required) || []), FAV = new Set((prefs && prefs.favorite) || []), rankOf = (id) => (REQ.has(id) ? 0 : FAV.has(id) ? 1 : 2), why0 = new Map();
  out.prefs = { excluded: [], required: [...REQ], favorite: [...FAV] };
  if (!S || !ctx || !ctx.ok) return out;
  // a system named for a place is tested against the place before any plant is looked for
  if (S.context) { const a = premiseArea(S.context, ctx);
    if (a.supported <= 1e-6) { for (const d of dirs) out.notBuilt.push({ direction: d, reason: 'This system is meant for ground under a tree crown; the scope holds none.', lacks: [] }); return out; } }
  const cases = ((doc && doc.cases) || {})[systemId] || [], inCase = new Map();
  cases.forEach((rid, rank) => { const r = store.recipes.find((x) => x.id === rid); if (r) for (const m of r.members) if (!inCase.has(m.plantId)) inCase.set(m.plantId, { recipeId: r.id, recipeName: r.name, roleId: m.roleId, roleWord: String(m.roleId || '').split(':').pop(), rank }); });
  const pool = [];
  for (const p of store.plantList) {
    if (EX.has(p.id)) { out.prefs.excluded.push(p.id); continue; }
    if (p.status !== 'established' || !p.growthForm) { if (REQ.has(p.id)) why0.set(p.id, 'too little is on record to test it for a role (no growth form, or not an established entry)'); continue; }
    const F = plantFacts(store, p.id, region); if (!F) { if (REQ.has(p.id)) why0.set(p.id, 'no comparable record of it is held'); continue; }
    const probe = buildMember(store, region, p.id, { id: 'probe' }), cov = coverage(probe.nicheRules, ctx, { byBed: false, byClass: false });
    if (cov.combined.notSupported >= ctx.areaM2 - 1e-6) { if (REQ.has(p.id)) why0.set(p.id, 'it is known not to fit anywhere on this ground'); continue; }                                   // known not to fit anywhere in this scope
    pool.push({ p, F, ev: regionalEvidence(F), mis: Math.round(cov.mismatchShare * 10), cs: inCase.get(p.id) || null, pr: rankOf(p.id) });
  }
  // Where the soil moisture of the scope is not known, plants recorded as drought tolerant (medium or high) are tried first:
  // they depend least on what is not known. A stated caution of this builder, not a finding about the site.
  const SM = ctx.fields.soilMoisture, dryFirst = !SM || (SM.knownFraction || 0) < 0.5, robust = (c) => (!dryFirst ? 0 : c.F.droughtTolerance === 'high' || c.F.droughtTolerance === 'medium' ? 0 : c.F.droughtTolerance ? 2 : 1);
  out.dryFirst = dryFirst; out.tried = pool.length;
  pool.sort((a, b) => a.pr - b.pr || (b.ev.supports ? 1 : 0) - (a.ev.supports ? 1 : 0) || robust(a) - robust(b) || (a.cs ? a.cs.rank : 99) - (b.cs ? b.cs.rank : 99) || a.mis - b.mis || a.p.id.localeCompare(b.p.id));
  const seen = new Map();
  for (const d of dirs) {
    const used = new Set(), picks = [], open = [];
    for (const role of S.roles) {
      const want = d.roles[role.id]; if (!want) continue;
      const base = { ...(S.allRoles || {}), ...roleFillOf(doc, S, role), ...(d.all || {}), ...(want.fill || {}) }, { tallerThanRole, ...fill } = base;
      const ref = tallerThanRole ? picks.filter((x) => x.role.id === tallerThanRole).map((x) => operational(x.c.F).heightM).filter(isNum) : [], refH = ref.length ? Math.max(...ref) : null;
      const lacks = [], yes = [];
      for (const c of pool) { if (used.has(c.p.id)) continue; const fit = roleFit(fill, c.F);
        if (fit.fit !== 'no' && tallerThanRole && refH !== null) { const hh = operational(c.F).heightM; if (hh === null) { fit.fit = 'unknown'; fit.lacks.push('height'); } else if (hh > refH) fit.because.push({ criterion: 'tallerThanRole', detail: `operational height ${r2(hh)} m above the ${tallerThanRole} role (${r2(refH)} m)`, claimIds: c.F.used.heightM ? c.F.used.heightM.claimIds : [] }); else fit.fit = 'no'; }
        if (fit.fit === 'yes') yes.push({ c, fit }); else if (fit.fit === 'unknown') lacks.push(...fit.lacks); }
      // a plant drawn in the same role in a recorded case is tried before the others of its kind (stable: the order above holds otherwise)
      const same = (x) => (x.c.cs && x.c.cs.roleWord === role.id ? 1 : 0); yes.sort((a, b) => a.c.pr - b.c.pr || (b.c.ev.supports ? 1 : 0) - (a.c.ev.supports ? 1 : 0) || robust(a.c) - robust(b.c) || same(b) - same(a));
      let take = [];
      if (want.spreadBloom) { const cov = new Set(), rest = yes.slice();                                  // plants that add a flowering season not yet held come first
        while (take.length < want.count && rest.length && rest[0].c.pr === 0) { const x = rest.shift(); take.push(x); for (const s of seasonsOf(x.c.F)) cov.add(s); }   // a must-include plant the role takes is placed before the seasons are spread
        while (take.length < want.count && rest.length) { let i = rest.findIndex((x) => seasonsOf(x.c.F).some((s) => !cov.has(s))); if (i < 0) i = 0; const x = rest.splice(i, 1)[0]; take.push(x); for (const s of seasonsOf(x.c.F)) cov.add(s); } }
      else take = yes.slice(0, want.count);
      for (const t of take) { used.add(t.c.p.id); picks.push({ c: t.c, role, fit: t.fit, want }); }
      if (!take.length) open.push({ roleId: role.id, name: role.name, required: !!role.required, lacks: uniq(lacks).slice(0, 4) });
    }
    const filled = new Set(picks.map((x) => x.role.id)), miss = S.roles.filter((r) => r.required && d.roles[r.id] && !filled.has(r.id)), anyOf = (S.requiredAnyOf || []).every((g) => g.some((id) => filled.has(id)));
    if (!picks.length || miss.length || !anyOf) { out.notBuilt.push({ direction: d, reason: !picks.length ? 'No role of this direction finds a plant with the records it asks for.' : miss.length ? `No plant with the records for ${miss.map((r) => r.name.toLowerCase()).join(' and ')}.` : 'Neither ground-holding role of this system finds a plant.', lacks: uniq(open.flatMap((o) => o.lacks)), open }); continue; }
    const sig = picks.map((x) => x.c.p.id).sort().join('|');
    if (seen.has(sig)) { out.notBuilt.push({ direction: d, reason: `The records held lead to the same plants as “${seen.get(sig)}”, so it is not shown twice.`, lacks: [], same: seen.get(sig) }); continue; }
    seen.set(sig, d.name);
    // shares: the direction's share of each filled role, equal inside a role, scaled so that the filled roles add to 1
    const total = [...filled].reduce((a, id) => a + d.roles[id].share, 0), nIn = (id) => picks.filter((x) => x.role.id === id).length;
    const members = picks.map((x, i) => { const share = r4(d.roles[x.role.id].share / total / nIn(x.role.id)), cs = x.c.cs;
      return { ref: String.fromCharCode(65 + i), plantId: x.c.p.id, role: x.role.id, proportion: { share, of: 'cover', basis: `${d.name}: ${x.role.name.toLowerCase()} hold ${Math.round((d.roles[x.role.id].share / total) * 100)} % of the ground, shared equally by ${nIn(x.role.id)} plant${nIn(x.role.id) === 1 ? '' : 's'}. A design proposition of this direction.` },
        knowledgeRefs: uniq([...x.fit.because.flatMap((b) => b.claimIds || []), ...(dryFirst && x.c.F.used.droughtTolerance ? x.c.F.used.droughtTolerance.claimIds : [])]).filter((id) => store.claim(id)).slice(0, 8),
        note: [x.fit.because.map((b) => b.detail).join(' · '), cs ? `used in “${cs.recipeName}”` : null, dryFirst && x.c.F.droughtTolerance ? `drought tolerance recorded as ${x.c.F.droughtTolerance} (soil moisture is not known here)` : null, x.c.ev.supports ? null : 'no regional record for this site'].filter(Boolean).join(' · ').slice(0, 400) }; });
    const caseIds = uniq(picks.map((x) => x.c.cs && x.c.cs.recipeId).filter(Boolean));
    const placed = new Set(picks.map((x) => x.c.p.id)), dp = { required: [...REQ].filter((id) => placed.has(id)), favorite: [...FAV].filter((id) => placed.has(id)), missing: [...REQ].filter((id) => !placed.has(id)).map((id) => ({ plantId: id, reason: why0.get(id) || (store.plant(id) ? 'no role of this direction takes it on its records, or the role was already full' : 'it is not in the knowledge base') })) };
    const proposal = { name: `${d.name} · ${S.name}`.slice(0, 80), rationale: `${d.idea} Built by rule: the roles of “${S.name}” were filled from ${pool.length} plants with records, in the order ${REQ.size || FAV.size ? 'your must-include and favourite plants where a role takes them · ' : ''}regional record · ${dryFirst ? 'drought tolerant, because the soil moisture is not known here · ' : ''}used in a recorded case · least known mismatch here. What sets this candidate apart: ${d.differs}.`,
      system: S.id, direction: { id: d.id, name: d.name, idea: d.idea, differs: d.differs },
      roles: S.roles.filter((r) => d.roles[r.id]).map((r) => ({ id: r.id, name: r.name, required: !!r.required, knowledgeRefs: [`${S.id}#${r.id}`], ...(d.roles[r.id].note ? { description: d.roles[r.id].note } : {}) })),
      members, knowledgeRefs: uniq([S.id, ...caseIds]), placement: { pattern: 'area_fill' },
      ...(S.context ? { intendedFor: S.context.map((c) => ({ field: c.field, value: c.value, label: c.label })) } : {}) };
    out.built.push({ direction: d, proposal, picks: picks.map((x) => ({ plantId: x.c.p.id, roleId: x.role.id, because: x.fit.because, regional: x.c.ev.supports, case: x.c.cs, pref: REQ.has(x.c.p.id) ? 'required' : FAV.has(x.c.p.id) ? 'favorite' : null })), open, prefs: dp });
  }
  return out;
}

// a role's criteria in the designer's words: what this build asks of a plant for the role
export function describeFill(fill) {
  if (!fill) return ''; const w = [], list = (a) => a.join(', ').replace(/, ([^,]*)$/, ' or $1');
  if (fill.needs) w.push(`not testable: the knowledge holds no ${String(fill.needs).replace(/ as a structured claim$/, '')}`);
  if (fill.anyForm) w.push(`a ${list(fill.anyForm)}`);
  if (fill.growthSeason) w.push(`active growth in the ${fill.growthSeason} season`);
  if (fill.nFixer) w.push('recorded as fixing nitrogen');
  if (fill.dynamic) w.push('short-lived or self-seeding on record');
  if (fill.flowering) w.push('a flower display on record');
  if (fill.bloomAny) w.push(`flowering in ${list(fill.bloomAny)}`);
  if (fill.evergreen === true) w.push('evergreen leaf'); if (fill.spreading === true) w.push('a spreading habit'); if (fill.notSpreading) w.push('a habit on record that is not spreading');
  if (fill.minHeightM !== undefined && fill.maxHeightM !== undefined) w.push(`${fill.minHeightM}–${fill.maxHeightM} m high`); else if (fill.maxHeightM !== undefined) w.push(`at most ${fill.maxHeightM} m high`); else if (fill.minHeightM !== undefined) w.push(`at least ${fill.minHeightM} m high`);
  if (fill.tallerThanRole) w.push(`taller than the ${fill.tallerThanRole} role`);
  if (fill.lightAny) w.push(`light on record: ${list(fill.lightAny.map((x) => x.replace(/_/g, ' ')))}`);
  if (fill.use) w.push(`used as ${String(fill.use).replace(/_/g, ' ')}`);
  if (fill.anyOf) w.push('one of: ' + fill.anyOf.map((f) => describeFill(f)).join(' / '));
  return w.join(' · ');
}
// what a direction asks of each role, for the trace: { roleId: text }
export function directionAsks(store, doc, systemId, directionId) { const S = store.structure(systemId), d = (((doc && doc.directions) || {})[systemId] || []).find((x) => x.id === directionId), out = {}; if (!S) return out;
  for (const r of S.roles) { const want = d && d.roles[r.id]; out[r.id] = describeFill({ ...(S.allRoles || {}), ...roleFillOf(doc, S, r), ...((d && d.all) || {}), ...((want && want.fill) || {}) }) + (want && want.note ? ` (${want.note})` : ''); if (out[r.id].includes('taller than the null role')) out[r.id] = out[r.id].replace(' · taller than the null role', ''); }
  return out; }
