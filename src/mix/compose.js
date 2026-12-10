// Phase 03.1 · the OFFLINE PROTOTYPE COMPOSER. A test tool. Not the design path, not AI, and not a recommender.
//
// R1 changed what this file is for. The design path of the product is
//
//     individual preference + spatial context + living knowledge
//         -> a complete Mix Proposal from a language model (proposal.js)
//         -> deterministic validation (validate.js)  -> an editable mix
//
// and this composer is what stands in for the model when there is none: it lets the engine, the views, the contract and the
// tests run offline on real data. It does one checkable thing: it takes role structures from the composition knowledge and
// tests, role by role, whether the retrieved plants have the records a role asks for. It has no taste and understands no
// language, and every mix it makes says so (method: deterministic_prototype).
//
// What it no longer does (the review findings it answers):
//   A2  a plant that is KNOWN not to fit anywhere in the scope, on any comparable condition (light, soil moisture, drainage,
//       pH), is left out. Light alone used to decide. A plant the user explicitly required is kept, marked as kept on
//       request, and the mix is then a personal draft: it is never called a fitting configuration.
//   A3  a structure that is named for a place ("Under trees") is tested against the place: with no area under a recorded
//       tree crown in the scope it is not proposed. Shade tolerance of plants is not a tree.
//   B4  plants are tried in the order: named by the user · less known mismatch on this scope · meets a request · more
//       requests · id. Fit comes before the number of wishes met.
//   B7  there is no 3 : 2 : 1 and no other formal ratio. The prototype gives every member the same share of the ground,
//       labelled a PLACEHOLDER (not a design), and derives the relative count from it and the footprint.
//   A6  the row structure takes any recorded growth form.
//
// What it still does not do, on purpose: role criteria per species. Which plant plays which role is a design decision of
// whoever proposes the mix; the criteria here are a coarse aid for the prototype and stay visible as such.
import { plantFacts } from './facts.js';
import { coverage, premiseArea } from './niche.js';
import { buildMember, operational } from './member.js';
import { completeness, spatialInputOf } from './shape.js';
import { MixError, clone, r2, r4, uniq, isNum, slug } from './util.js';

export const PROTOTYPE_LABEL = 'Offline prototype composer · test tool · not AI, not a recommendation';
export const PROPORTION_NOTES = {
  'P-0': 'The offline prototype designs no proportion. It gives every member the same share of the ground, as a placeholder that only makes the mix computable. Replace it with a designed proportion.',
  'P-1': 'A relative count that follows from a cover share: count = cover share / (pi × operational radius²). It is recomputed when the radius changes and is empty while a member has no radius.',
};
// kept under the old name for the palette file, which lists the assumptions a mix leans on
export const WEIGHT_ASSUMPTIONS = PROPORTION_NOTES;

// Does a plant have the records a role asks for? -> { fit: yes | no | unknown, because: [...], lacks: [...] }
export function roleFit(fill, F) {
  const because = [], lacks = []; let no = false, unknown = false;
  const refs = (k) => (F.used[k] ? F.used[k].claimIds.slice() : []), op = operational(F), opH = op.heightM, hLack = F.used.heightM ? 'an agreed height (the sources are apart)' : 'height';
  const yes = (criterion, detail, claimIds = []) => because.push({ criterion, detail, claimIds });
  if (fill.needs) { unknown = true; lacks.push(fill.needs); }
  // R3.2 · what a planting system asks of a plant beyond form and height. Each compares one recorded field; no record = unknown.
  if (fill.growthSeason) { if (!F.growthSeason) { unknown = true; lacks.push('season of active growth'); } else if (F.growthSeason === fill.growthSeason) yes('growthSeason', `active growth recorded in ${F.growthSeasons.join(', ')}: read as a ${fill.growthSeason}-season grower`, refs('growthSeasons')); else no = true; }
  if (fill.nFixer) { if (F.nFixer === null) { unknown = true; lacks.push('nitrogen fixation'); } else if (F.nFixer) yes('nFixer', `nitrogen fixation recorded as ${F.nFixation}`, refs('nFixation')); else no = true; }
  if (fill.dynamic) { if (F.dynamic === null) { unknown = true; lacks.push('lifespan or seed spread'); } else if (F.dynamic) yes('dynamic', `${F.dynamicWhy} recorded: read as a dynamic filler`, uniq([...refs('lifespan'), ...refs('seedSpread')])); else no = true; }
  if (fill.longLived) { if (!F.lifespan || !F.lifespan.class) { unknown = true; lacks.push('lifespan'); } else if (F.lifespan.class === 'long' || F.lifespan.class === 'moderate') yes('longLived', `lifespan recorded as ${F.lifespan.class}`, refs('lifespan')); else no = true; }
  if (fill.bloomAny) { const have = F.floweringSeasons || (F.floweringMonths ? uniq(F.floweringMonths.map((m) => (m <= 2 || m === 12 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'fall'))) : null); if (!have) { unknown = true; lacks.push('a flowering record'); } else if (have.some((x) => fill.bloomAny.includes(x))) yes('bloomAny', `flowering recorded in ${have.join(', ')}`, uniq([...refs('floweringMonths'), ...refs('floweringSeasons')])); else no = true; }
  if (fill.anyOf) { const subs = fill.anyOf.map((f) => roleFit(f, F)), hit = subs.find((s) => s.fit === 'yes'); if (hit) because.push(...hit.because); else if (subs.some((s) => s.fit === 'unknown')) { unknown = true; lacks.push(...subs.flatMap((s) => s.lacks)); } else no = true; }
  if (fill.anyForm) { if (!F.plant.growthForm) { unknown = true; lacks.push('growth form'); } else if (fill.anyForm.includes(F.plant.growthForm)) yes('form', `growth form ${F.plant.growthForm}`); else no = true; }
  if (fill.evergreen !== undefined) { if (F.evergreen === undefined || F.evergreen === null) { unknown = true; lacks.push('evergreen or deciduous'); } else if (F.evergreen === fill.evergreen) yes('evergreen', `evergreen: ${F.evergreen}`, refs('evergreen')); else no = true; }
  if (fill.flowering) { const rec = F.floweringMonths || F.floweringSeasons; if (F.floralDisplay && F.floralDisplay !== 'flower') no = true; else if (rec) yes('flowering', F.floweringMonths ? `flowering months recorded (${F.floweringMonths.join(', ')})` : `flowering recorded by season only (${F.floweringSeasons.join(', ')})`, uniq([...refs('floweringMonths'), ...refs('floweringSeasons')])); else { unknown = true; lacks.push('a flowering record'); } }
  if (fill.spreading !== undefined) { if (F.spreading === null) { unknown = true; lacks.push('habit (spreading or not)'); } else if (F.spreading === fill.spreading) yes('spreading', 'a spreading habit is recorded', F.spreadingRefs); else no = true; }
  if (fill.notSpreading) { if (F.spreading === null) { unknown = true; lacks.push('habit (spreading or not)'); } else if (F.spreading === false) yes('notSpreading', 'habit recorded, not spreading', F.spreadingRefs); else no = true; }
  if (fill.maxHeightM !== undefined) { if (opH === null) { unknown = true; lacks.push(hLack); } else if (opH <= fill.maxHeightM) yes('maxHeightM', `operational height ${r2(opH)} m <= ${fill.maxHeightM} m`, refs('heightM')); else no = true; }
  if (fill.minHeightM !== undefined) { if (opH === null) { unknown = true; lacks.push(hLack); } else if (opH >= fill.minHeightM) yes('minHeightM', `operational height ${r2(opH)} m >= ${fill.minHeightM} m`, refs('heightM')); else no = true; }
  if (fill.lightAny) { const want = fill.lightAny.flatMap((x) => (['shade', 'filtered_shade', 'deep_shade'].includes(x) ? ['shade', 'filtered_shade', 'deep_shade'] : [x])); if (!F.light) { unknown = true; lacks.push('light tolerance'); } else if (F.light.some((x) => want.includes(x))) yes('lightAny', `light tolerance recorded: ${F.light.join(', ')}`, refs('light')); else no = true; }
  if (fill.use) { if (!F.uses) { unknown = true; lacks.push('landscape use'); } else if (F.uses.includes(fill.use)) yes('use', `landscape use ${fill.use}`, refs('uses')); else no = true; }
  return { fit: no ? 'no' : unknown ? 'unknown' : 'yes', because, lacks: uniq(lacks) };
}
function checkStructure(s) {
  if (!s || !s.name || !Array.isArray(s.roles) || !s.roles.length) throw new MixError('BAD_STRUCTURE', 'a proposed structure needs a name and roles');
  return { id: s.id || 'struct:proposed:' + slug(s.name), name: String(s.name), pattern: s.pattern || 'area_fill', source: { id: 'intent', locator: 'structure proposed with this intent' }, proposed: true, context: s.context || null,
    roles: s.roles.map((r, i) => { if (!r.name) throw new MixError('BAD_STRUCTURE', `role ${i + 1} has no name`); const emphasis = r.emphasis || 'companion'; return { id: r.id || slug(r.name), name: String(r.name), emphasis, required: r.required === undefined ? emphasis === 'base' : !!r.required, fill: r.fill || {}, single: !!r.single, basis: 'proposed with this intent' }; }) };
}
// The prototype's placeholder: the same share of the ground for every member (note P-0). Not a design.
export function placeholderShares(n) { return { intent: 'cover', value: r4(1 / n), basis: 'placeholder', by: 'prototype', confirmed: false, note: PROPORTION_NOTES['P-0'] }; }

export function proposeMixes(intent, retrieval, ctx, store, { perRole = 2, idStart = 1, method = 'deterministic_prototype' } = {}) {
  if (!ctx.ok) return { proposals: [], notProposed: [], leftOut: [], method, order: 'not_ranked', blocked: { reason: ctx.reason, message: ctx.message } };
  const region = ctx.region, leftOut = [], cand = [];
  for (const c of [...retrieval.matched, ...retrieval.pool]) {
    const F = plantFacts(store, c.plantId, region), probe = buildMember(store, region, c.plantId, { id: 'probe' }), cov = coverage(probe.nicheRules, ctx, { byBed: false, byClass: false });
    const named = !!c.named, required = !!(c.named && c.named.kind === 'require'), nowhere = cov.combined.notSupported >= ctx.areaM2 - 1e-6;
    if (nowhere && !required) { leftOut.push({ plantId: c.plantId, name: c.name, failing: cov.failing, reason: `known not to fit anywhere in this scope: ${cov.failing.map((k) => ({ light: `light (recorded ${(F.light || []).join(', ')}; the scope has ${ctx.fields.sunHours.min}–${ctx.fields.sunHours.max} h on the modelled day)`, moisture: `soil moisture (recorded ${(probe.nicheRules.find((r) => r.check === 'moisture') || { value: [] }).value.join(', ') || 'none that is stated here'}; the scope is stated as ${Object.keys(ctx.fields.soilMoisture.values || {}).join(', ')})`, drainage: 'drainage', ph: `soil pH (the scope is stated as ${ctx.fields.soilPH.min}–${ctx.fields.soilPH.max})` }[k])).join('; ')}`, claimIds: uniq(probe.nicheRules.filter((r) => cov.failing.includes(r.check)).flatMap((r) => r.claimRefs)) }); continue; }
    cand.push({ ...c, F, cov, isMatched: retrieval.matched.includes(c), keptOnRequest: nowhere && required });   // c.named stays the record of who named it (R0 overwrote it with a boolean, so a required plant that fitted no role was dropped)
  }
  const asked = [], n = (v) => (isNum(v) && v > 0 ? Math.min(6, Math.floor(v)) : null); let per = perRole;
  for (const rq of intent.requests) { const c = rq.compose; if (!c) continue; if (n(c.perRole)) per = n(c.perRole);
    if (c.structure) { const s = typeof c.structure === 'string' ? store.structure(c.structure) : checkStructure(c.structure); if (!s) throw new MixError('NO_STRUCTURE', `no role structure ${c.structure} in the knowledge base`); asked.push({ s, requestId: rq.id }); }
    else if (c.pattern === 'row') asked.push({ s: store.structure('struct:single-species-row'), requestId: rq.id }); }
  const tryList = asked.length ? asked : store.structures.filter((s) => s.pattern === 'area_fill').map((s) => ({ s, requestId: null }));
  const proposals = [], notProposed = []; let seq = idStart;
  // does the intent say anything about plants at all? A request that only proposes a structure does not: the pool then fills it.
  const asksForPlants = intent.requests.some((r) => r.kind !== 'open' && r.kind !== 'exclude' && r.query && Object.keys(r.query).length > 0) || retrieval.matched.length > 0;
  // The order in which plants are tried for a role. NOT a ranking of plants (see the header): repeatable, and fit before wishes.
  const mis = (c) => Math.round(c.cov.mismatchShare * 10);
  const order = (list) => list.slice().sort((a, b) => (b.named ? 1 : 0) - (a.named ? 1 : 0) || mis(a) - mis(b) || (b.isMatched ? 1 : 0) - (a.isMatched ? 1 : 0) || b.matchedRequestIds.length - a.matchedRequestIds.length || a.plantId.localeCompare(b.plantId));
  const mk = (structure, picks, alternates, requestId, premise) => {
    const share = placeholderShares(picks.length);
    const members = picks.map((p, i) => { const m = buildMember(store, region, p.c.plantId, { id: 'm' + (i + 1), role: p.role.name, roleId: p.role.id, proportion: share });
      m.why = { role: p.fit.because, requests: p.c.matched.map((h) => ({ requestId: h.requestId, text: h.text, how: h.how })), regional: p.c.regional, named: p.c.named ? 'named by the user' : null, fromPool: !p.c.isMatched };
      if (p.c.named && p.c.named.kind === 'require') m.requested = { by: 'user', how: 'required in the intent', requestId: p.c.named.requestId, keptDespiteKnownMismatch: !!p.c.keptOnRequest };
      return m; });
    const roles = structure.roles.map((r) => { const filled = picks.some((p) => p.role.id === r.id); return { id: r.id, name: r.name, required: !!r.required, knowledgeRefs: structure.proposed ? [] : [`${structure.id}#${r.id}`], basis: r.basis || null, ...(filled ? {} : { openReason: r.fill.needs ? `the knowledge base holds no ${r.fill.needs}` : 'no regionally supported plant has the records this role asks for', lacks: r.lacks || (r.fill.needs ? [r.fill.needs] : []) }) }; });
    const lead = members.filter((m) => { const r = structure.roles.find((x) => x.id === m.roleId); return r && r.emphasis === 'base'; }).slice(0, 2).map((m) => m.plantName.split(' ').slice(0, 2).join(' ').replace(/[,']/g, ''));
    const mix = { id: 'mix.' + String(seq++).padStart(3, '0'), revision: 1, name: `${structure.name} · ${lead.join(' + ') || members[0].plantName}`, method, intentRefs: [intent.id], scope: clone(ctx.scope), weightBasis: 'relative_count', members, roles, requiredAnyOf: structure.requiredAnyOf || undefined,
      rationale: null, premise: structure.context ? clone(structure.context) : null,
      recipeRefs: uniq([structure.id, ...retrieval.recipes.filter((r) => r.roleHit.length).map((r) => r.id)]), relationships: [],
      // R3.1: a mix names no arrangement; area fill, pattern or row is chosen where it is placed. Only a row or a pattern the
      // intention itself asked for is kept, as a suggestion (it is never applied without being chosen in Composition).
      placementRules: { ...(requestId && (structure.pattern === 'row' || structure.pattern === 'points') ? { pattern: structure.pattern, spatialInput: spatialInputOf(structure.pattern) } : { pattern: null }), packingRatio: null, seed: null, bufferM: null, layerSequence: uniq(members.slice().sort((a, b) => (b.heightM ?? -1) - (a.heightM ?? -1)).map((m) => m.role)), geometryRef: null },
      validation: null, structureRef: { id: structure.id, name: structure.name, source: structure.source, proposed: !!structure.proposed } };
    const done = completeness(mix);
    mix.proposal = { status: done.status, structureId: structure.id, requestId, openRoles: done.requiredOpen, optionalOpen: done.optionalOpen, alternates, order: 'not_ranked', assumptions: ['P-0', 'P-1'], label: PROTOTYPE_LABEL, premise: premise || null,
      why: `Roles of "${structure.name}" (${structure.source.id === 'course-gpas-2024' ? 'course deck, ' + structure.source.locator : structure.source.locator}) tested by the offline prototype against ${cand.length} regionally supported plant(s) that are not known to fail everywhere in this scope; ${members.filter((m) => !m.why.fromPool).length} member(s) meet a request of the intent, ${members.filter((m) => m.why.fromPool).length} come from the regional pool. Every member has the same placeholder share of the ground: no proportion was designed.` };
    return mix;
  };
  for (const { s, requestId } of tryList) {
    // a structure named for a place is tested against the place (finding A3)
    let premise = null;
    if (s.context) { const a = premiseArea(s.context, ctx); premise = { conditions: s.context, areaM2: a, basis: s.contextBasis || null };
      if (a.supported <= 1e-6 && !requestId) { notProposed.push({ structureId: s.id, name: s.name, reason: `this structure is meant for places ${s.context.map((c) => c.label || `${c.field} = ${c.value}`).join(' and ')}; the scope holds none (${a.notSupported} m² are known not to be, ${a.unknown} m² unknown). A plant's shade tolerance does not make a place one`, premise, openRoles: [] }); continue; } }
    if (s.roles.length === 1 && s.roles[0].single) {                                     // one species, repeated: one alternative per plant that fits
      const role = s.roles[0], fits = order(cand.filter((c) => c.isMatched || !asksForPlants)).map((c) => ({ c, fit: roleFit({ ...(s.allRoles || {}), ...role.fill }, c.F) })).filter((x) => x.fit.fit === 'yes');
      if (!fits.length) { notProposed.push({ structureId: s.id, name: s.name, reason: 'no plant that meets the intent has the records for a row of one species', openRoles: [{ roleId: role.id, name: role.name }] }); continue; }
      for (const x of fits) proposals.push(mk(s, [{ c: x.c, role, fit: x.fit }], { [role.id]: fits.filter((y) => y !== x).map((y) => y.c.plantId) }, requestId, premise));
      continue;
    }
    const used = new Set(), picks = [], alternates = {}, roleInfo = [];
    for (const role of s.roles) {
      const tallerThan = role.fill.tallerThanRole, ref = tallerThan ? picks.filter((p) => p.role.id === tallerThan) : [], hs = ref.map((p) => operational(p.c.F).heightM).filter(isNum), refH = hs.length ? Math.max(...hs) : null;
      const { tallerThanRole, ...fill } = { ...(s.allRoles || {}), ...role.fill }; void tallerThanRole;
      const tested = order(cand.filter((c) => !used.has(c.plantId))).map((c) => { const fit = roleFit(fill, c.F);
        if (fit.fit !== 'no' && tallerThan && refH !== null) { const h = operational(c.F).heightM; if (h === null) { fit.fit = 'unknown'; fit.lacks.push('height'); } else if (h > refH) fit.because.push({ criterion: 'tallerThanRole', detail: `operational height ${r2(h)} m above the ${tallerThan} role (${r2(refH)} m)`, claimIds: c.F.used.heightM.claimIds }); else fit.fit = 'no'; }
        return { c, fit }; });
      const yes = tested.filter((t) => t.fit.fit === 'yes'), take = yes.slice(0, per);
      for (const t of take) { used.add(t.c.plantId); picks.push({ c: t.c, role, fit: t.fit }); }
      alternates[role.id] = yes.slice(per).map((t) => t.c.plantId);
      roleInfo.push({ role, filled: take.length > 0, lacks: role.fill.needs ? [role.fill.needs] : uniq(tested.filter((t) => t.fit.fit === 'unknown').flatMap((t) => t.fit.lacks)), couldFillIfKnown: tested.filter((t) => t.fit.fit === 'unknown' && !role.fill.needs).slice(0, 6).map((t) => ({ plantId: t.c.plantId, lacks: t.fit.lacks })) });
    }
    // a plant the user named and no role took: it joins as a member whose role is still to be chosen
    let extra = false;
    for (const c of cand.filter((x) => x.named && x.named.kind === 'require' && !used.has(x.plantId))) { picks.push({ c, role: { id: 'unassigned', name: 'Role to be chosen', emphasis: 'companion' }, fit: { fit: 'unknown', because: [{ criterion: 'named', detail: 'required by the user; fits no role of this structure on the records held', claimIds: [] }], lacks: [] } }); used.add(c.plantId); extra = true; }
    const open = roleInfo.filter((r) => !r.filled).map((r) => ({ roleId: r.role.id, name: r.role.name, required: !!r.role.required, lacks: r.lacks, couldFillIfKnown: r.couldFillIfKnown }));
    const st = { ...s, roles: [...s.roles.map((r) => ({ ...r, lacks: (roleInfo.find((x) => x.role.id === r.id) || {}).lacks })), ...(extra ? [{ id: 'unassigned', name: 'Role to be chosen', emphasis: 'companion', required: false, fill: {} }] : [])] };
    const filledIds = new Set(picks.map((p) => p.role.id)), groundHeld = s.roles.some((r) => r.required && filledIds.has(r.id)) || (s.requiredAnyOf || []).some((g) => g.some((id) => filledIds.has(id))) || (!s.roles.some((r) => r.required) && !(s.requiredAnyOf || []).length && picks.length > 0);
    if (!picks.length || !groundHeld) { notProposed.push({ structureId: s.id, name: s.name, reason: !picks.length ? 'no role of this structure can be filled from the records held' : 'no plant for any role the prototype requires of this structure; the other roles alone do not make it', openRoles: open, premise }); continue; }
    if (asksForPlants && !picks.some((p) => p.c.isMatched)) { notProposed.push({ structureId: s.id, name: s.name, reason: 'it could be filled from the regional pool, but with no plant that meets a request of this intent', openRoles: open, premise }); continue; }
    proposals.push(mk(st, picks, alternates, requestId, premise));
  }
  return { proposals, notProposed, leftOut, method, order: 'not_ranked', assumptions: PROPORTION_NOTES, structuresTried: tryList.map((t) => t.s.id), perRole: per,
    label: method === 'deterministic_prototype' ? PROTOTYPE_LABEL : method, role: 'offline prototype and test tool; the design path is a Mix Proposal (proposal.js) validated by the engine',
    note: proposals.length ? 'Alternatives side by side, in knowledge-base order. Not ranked, not scored, not designed: each is a computable starting point.' : 'No mix could be composed from the records held. See notProposed and the retrieval gaps for what is missing.' };
}
