// Phase 03.1 · local retrieval: which records of the knowledge base bear on this intent, for this region.
//
// Deterministic, structured and lexical. No embedding service, no model, no network. What it returns is DISCOVERY, with the
// record ids that produced each hit; it is not a score of any plant and it puts nothing in an order of merit.
//
//   matched        plants that meet at least one request through a STRUCTURED reading of it, and have a regional record
//   pool           the other regionally supported plants: the supporting cast a composition may draw on
//   regionUnknown  plants that meet a request but have no regional record (a Detroit plan, a UK profile). Their regional
//                  applicability is UNKNOWN, not negative: they are candidates that need regional knowledge (R1), listed
//                  with what would settle it, and usable in a mix that then says so
//   leads          literal word hits (R1, finding A4). A word that occurs in a name or a claim is a place to look; it does
//                  NOT mean the plant meets what the user meant, and it never counts as a met request
//   missing        requests nothing met, and names the base does not hold
//
// Every candidate also carries how it stands on the real fragments of the scope (`site`): the share of the area where a
// known condition does not fit, the share that is unknown, and which checks fail. The order of candidates puts that before
// the number of requests met (R1, finding B4): meeting three wishes does not outweigh not fitting the bed.
//
// A plant named by the user is always taken along, whatever its evidence; what is not known about it stays unknown.
// The result is capped (maxCandidates) so that a later model call stays small; when the cap cuts, the cut is listed.
import { plantFacts, regionalEvidence, CORE_FACTS, WINTER_STRUCTURE_KINDS } from './facts.js';
import { nicheRules, coverage } from './niche.js';
import { uniq } from './util.js';

const SEASON_OF = { 12: 'winter', 1: 'winter', 2: 'winter', 3: 'spring', 4: 'spring', 5: 'spring', 6: 'summer', 7: 'summer', 8: 'summer', 9: 'fall', 10: 'fall', 11: 'fall' };
const LIGHT_ALIAS = { shade: ['shade', 'filtered_shade', 'deep_shade'], sun: ['full_sun'], part_sun: ['part_shade'] };

const lower = (a) => (a || []).map((x) => String(x).toLowerCase());
// One request's query against one plant. Every key must hold (AND). -> { ok, how: [{ key, detail, claimIds }], lacks: [fact] }
export function matchQuery(q, F, store) {
  const how = [], lacks = []; let ok = true; const plant = F.plant;
  const refs = (k) => (F.used[k] ? F.used[k].claimIds.slice() : []);
  if (q.forms) { if (plant.growthForm && lower(q.forms).includes(plant.growthForm)) how.push({ key: 'forms', detail: `growth form ${plant.growthForm} (${plant.growthFormBasis || 'entity'})`, claimIds: [] }); else { ok = false; if (!plant.growthForm) lacks.push('growthForm'); } }
  for (const t of q.traits || []) {
    const want = t.anyOf ? lower(t.anyOf) : null; let hit = null;
    if (t.fact === 'winterPresence') {
      // present above ground in winter: evergreen foliage, or a TYPED winter structure (standing seed heads, coloured stems).
      // A record of flowering in winter is flowering, and an untyped "winter interest" is description: neither counts here.
      const kinds = want || ['evergreen', ...WINTER_STRUCTURE_KINDS], ws = F.winterStructure.filter((w) => kinds.includes(w.kind));
      if (kinds.includes('evergreen') && F.evergreen === true) hit = { detail: 'evergreen foliage', claimIds: refs('evergreen') };
      else if (ws.length) hit = { detail: 'winter structure: ' + ws.map((w) => w.kind.replace(/_/g, ' ') + (w.note ? ` (${w.note})` : '')).join('; '), claimIds: uniq(ws.map((w) => w.claimId)) };
      else if ((F.evergreen === undefined || F.evergreen === null) && !F.winterStructure.length) lacks.push('evergreen or winter structure'); }
    else if (t.fact === 'light') { const all = F.light || null, w2 = want ? uniq(want.flatMap((w) => LIGHT_ALIAS[w] || [w])) : null; if (!all) lacks.push('light'); else { const agreed = F.used.light.agreed.filter((x) => !w2 || w2.includes(x)), some = all.filter((x) => !w2 || w2.includes(x)); if (some.length) hit = { detail: `light recorded: ${some.join(', ')}${agreed.length ? '' : ' (only some of the sources say so)'}`, claimIds: refs('light') }; } }
    else if (t.fact === 'evergreen') { if (F.evergreen === (t.equals ?? true)) hit = { detail: `evergreen: ${F.evergreen}`, claimIds: refs('evergreen') }; else if (F.evergreen === undefined || F.evergreen === null) lacks.push('evergreen'); }
    else if (t.fact === 'spreading') { if (F.spreading === (t.equals ?? true)) hit = { detail: `spreading habit: ${F.spreading}`, claimIds: F.spreadingRefs }; else if (F.spreading === null) lacks.push('habit'); }
    else if (t.fact === 'origin') { const o = uniq([...(F.ecology || []).filter((x) => x === 'native'), ...F.regional.filter((e) => e.kind === 'origin_status').map((e) => String(e.status).toLowerCase())]); if (want ? want.some((w) => o.includes(w)) : o.length) hit = { detail: 'origin: ' + o.join(', '), claimIds: uniq([...refs('ecology'), ...F.regional.filter((e) => e.kind === 'origin_status').map((e) => e.claimId)]) }; else if (!o.length) lacks.push('origin'); }
    else if (t.fact === 'maintenance') { if (F.maintenance && (!want || want.includes(F.maintenance))) hit = { detail: 'maintenance: ' + F.maintenance, claimIds: refs('maintenance') }; else if (!F.maintenance) lacks.push('maintenance'); }
    else { const v = F[t.fact]; if (Array.isArray(v)) { const got = want ? v.filter((x) => want.includes(String(x).toLowerCase())) : v; if (got.length) hit = { detail: `${t.fact}: ${got.join(', ')}`, claimIds: refs(t.fact) }; } else if (v === undefined) lacks.push(t.fact); }
    if (hit) how.push({ key: 'traits.' + t.fact, ...hit }); else ok = false;
  }
  if (q.flowering) {
    // Flowering is read from months a source gives. Season words alone prove no month: the request is then "could match if
    // known", not a hit (R1, finding B3). `display: 'flower'` asks for a flower display; a grass or sedge has an inflorescence.
    const m = F.floweringMonths, want = q.flowering.display || 'any', disp = F.floralDisplay, tail = disp === 'inflorescence' ? ' (an inflorescence, not a flower display)' : '';
    if (want === 'flower' && disp && disp !== 'flower') ok = false;
    else if (want === 'flower' && !disp) { ok = false; lacks.push('whether it flowers visibly'); }
    else if (Array.isArray(q.flowering.seasons)) { const s2 = uniq([...(F.floweringSeasons || []), ...(m || []).map((x) => SEASON_OF[x])]), got = s2.filter((x) => q.flowering.seasons.includes(x)); if (!s2.length) { ok = false; lacks.push('floweringMonths'); } else if (got.length) how.push({ key: 'flowering', detail: `flowering recorded in ${got.join(', ')}${tail}`, claimIds: uniq([...refs('floweringMonths'), ...refs('floweringSeasons')]) }); else ok = false; }
    else if (!m) { ok = false; lacks.push(F.floweringSeasons ? `flowering months (only season words are recorded: ${F.floweringSeasons.join(', ')})` : 'floweringMonths'); }
    else if (q.flowering.minMonths !== undefined) { if (m.length >= q.flowering.minMonths) how.push({ key: 'flowering', detail: `flowering recorded in ${m.length} month(s) by at least one source${tail}`, claimIds: refs('floweringMonths') }); else ok = false; }
    else { const got = m.filter((x) => q.flowering.months.includes(x)); if (got.length) how.push({ key: 'flowering', detail: `flowering recorded in month(s) ${got.join(', ')}${tail}`, claimIds: refs('floweringMonths') }); else ok = false; }
  }
  if (q.colors) {
    const c = F.flowerColours;
    if (!c) { ok = false; lacks.push('flowerColours'); }
    else { const any = q.colors.anyOf ? c.filter((x) => lower(q.colors.anyOf).includes(x)) : c, bad = q.colors.avoid ? c.filter((x) => lower(q.colors.avoid).includes(x)) : []; if (any.length && !bad.length) how.push({ key: 'colors', detail: 'flower colour recorded: ' + c.join(', '), claimIds: refs('flowerColours') }); else ok = false; }
  }
  if (q.heightM) { const h = F.heightM; if (!h) { ok = false; lacks.push('heightM'); } else if ((q.heightM.min === undefined || h.max >= q.heightM.min) && (q.heightM.max === undefined || h.min <= q.heightM.max)) how.push({ key: 'heightM', detail: `height ${h.min}–${h.max} m`, claimIds: refs('heightM') }); else ok = false; }
  if (q.plantIds) { if (q.plantIds.includes(plant.id)) how.push({ key: 'plants', detail: 'named', claimIds: [] }); else ok = false; }
  const plantKeys = ['forms', 'traits', 'flowering', 'colors', 'heightM', 'plantIds'].filter((k) => q[k] !== undefined);
  return { ok: ok && plantKeys.length > 0, how, lacks: uniq(lacks), plantKeys };
}

export function retrieve(intent, ctx, store, { maxCandidates = 24 } = {}) {
  const region = ctx.region, trace = [], T = (step, detail, n) => trace.push({ step, detail, count: n });
  const all = store.plants().map((p) => plantFacts(store, p.id, region));
  T('scan', 'plant entities in the effective knowledge base', all.length);
  const named = new Map(), missing = [], hits = new Map(), leadsBy = new Map(), excludedBy = new Map(), lacking = new Map(), structural = [], open = [];
  const hit = (pid, rq, how) => { const h = hits.get(pid) || hits.set(pid, []).get(pid); h.push({ requestId: rq.id, kind: rq.kind, text: rq.text, how, by: 'structured' }); };
  const lead = (pid, rq, h, key) => { const l = leadsBy.get(pid) || leadsBy.set(pid, []).get(pid); l.push({ requestId: rq.id, text: rq.text, key, words: h.words, where: h.where, claimIds: h.claimIds.slice(0, 6) }); };
  for (const rq of intent.requests) {
    if (rq.compose) structural.push({ requestId: rq.id, compose: rq.compose });
    const q = rq.query ? { ...rq.query } : null;
    if (rq.kind === 'open' || !q) {
      if (rq.compose && !q) continue;                                                     // a purely structural request: nothing to look up
      const s = store.search(rq.text); for (const h of s.hits) lead(h.plantId, rq, h, 'words');
      T('literal words', `"${rq.text}": not interpreted; literal search for ${s.words.join(', ') || '(no searchable word)'} gives leads only`, s.hits.length);
      open.push({ requestId: rq.id, text: rq.text, leads: s.hits.length, note: 'kept in the user\'s words; not interpreted, so not met by anything. Word hits are leads to look at.' });
      if (!s.hits.length) missing.push({ requestId: rq.id, text: rq.text, reason: 'no interpretation, and none of the words occurs in a name or a claim' });
      continue;
    }
    // names first: a named plant is resolved, never guessed
    if (q.plants) { q.plantIds = (q.plantIds || []).slice(); for (const n of q.plants) { const r = store.resolve(n.name); if (r.status === 'unknown') missing.push({ requestId: rq.id, text: n.name, reason: 'this name is not in the knowledge base' + (r.related && r.related.length ? `; separate entities exist: ${r.related.join(', ')}` : ''), name: n.name, canAdd: true }); else if (r.status === 'ambiguous') missing.push({ requestId: rq.id, text: n.name, reason: `${r.note} (${r.matches.join(', ')})`, name: n.name, choices: r.matches, canAdd: !!r.canAdd }); else { q.plantIds.push(r.matches[0]); named.set(r.matches[0], { requestId: rq.id, kind: rq.kind, status: r.status, note: r.note }); } } delete q.plants; if (!q.plantIds.length) delete q.plantIds; }
    if (q.keywords) { const s = store.search(q.keywords.join(' ')); for (const h of s.hits) lead(h.plantId, rq, h, 'keywords'); T('keywords', `${rq.id}: ${q.keywords.join(', ')} (leads only)`, s.hits.length); }
    let n = 0;
    for (const F of all) { const m = matchQuery(q, F, store); if (m.ok) { n++; if (rq.kind === 'exclude') excludedBy.set(F.plantId, { requestId: rq.id, text: rq.text, how: m.how }); else hit(F.plantId, rq, m.how); } else if (m.lacks.length && m.how.length + m.lacks.length >= m.plantKeys.length && rq.kind !== 'exclude') (lacking.get(F.plantId) || lacking.set(F.plantId, []).get(F.plantId)).push({ requestId: rq.id, lacks: m.lacks }); }
    T('structured', `${rq.id} (${rq.kind}) "${rq.text}": ${Object.keys(q).join(', ') || 'no plant-level key'}`, n);
    if (!n && Object.keys(q).some((k) => k !== 'keywords') && rq.kind !== 'exclude') missing.push({ requestId: rq.id, text: rq.text, reason: 'no plant in the knowledge base has records that meet this request' });
  }
  const requireIds = intent.requests.filter((r) => r.kind === 'require' && r.query && Object.keys(r.query).some((k) => k !== 'plants' && k !== 'plantIds' && k !== 'keywords')).map((r) => r.id);
  // how a plant stands on the real fragments of the scope: areas, never a score
  const siteOf = (F) => { if (!ctx.ok) return null; const c = coverage(nicheRules(F), ctx, { byBed: false, byClass: false }); return { state: c.state, areaM2: c.combined, mismatchShare: c.mismatchShare, unknownShare: c.unknownShare, failing: c.failing, note: c.mismatchShare >= 1 - 1e-6 ? 'known not to fit anywhere in this scope' : c.mismatchShare > 0 ? 'known not to fit on part of this scope' : c.unknownShare > 0 ? 'no known mismatch; part or all of the comparison is unknown' : 'every comparable check fits on the whole scope' }; };
  const describe = (F) => { const ev = regionalEvidence(F), hs = hits.get(F.plantId) || [], nm = named.get(F.plantId) || null;
    return { plantId: F.plantId, name: F.plant.name, growthForm: F.plant.growthForm, profile: F.plant.profile, status: F.plant.status, matched: hs, matchedRequestIds: uniq(hs.map((h) => h.requestId)), named: nm, leads: leadsBy.get(F.plantId) || [],
      regional: { level: ev.level, supports: ev.supports, state: ev.state, note: ev.note, refs: ev.refs, counts: ev.counts, enrich: ev.enrich }, site: siteOf(F), tiersSeen: F.tiersSeen, claimCount: F.claimCount, gaps: F.gaps.slice(), coarse: F.coarse.slice(), origin: F.origin || null, observations: F.observations.slice(), practice: F.practice.length }; };
  const matched = [], pool = [], regionUnknown = [], excluded = [], failedRequire = [], leads = [];
  for (const F of all) {
    const hs = hits.get(F.plantId), nm = named.get(F.plantId), ld = leadsBy.get(F.plantId);
    if (excludedBy.has(F.plantId) && !(nm && nm.kind === 'require')) { if (hs || nm || regionalEvidence(F).supports) excluded.push({ plantId: F.plantId, name: F.plant.name, by: excludedBy.get(F.plantId) }); continue; }
    if (!hs && !nm && !ld && !regionalEvidence(F).supports) continue;
    const d = describe(F);
    if (ld) leads.push({ plantId: F.plantId, name: F.plant.name, requestIds: uniq(ld.map((l) => l.requestId)), words: uniq(ld.flatMap((l) => l.words)), claimIds: uniq(ld.flatMap((l) => l.claimIds)).slice(0, 8), regional: d.regional.level, note: 'the word occurs in a name or a claim: a lead, not a met request' });
    if (requireIds.length && !(nm && nm.kind !== 'exclude') && !requireIds.every((id) => d.matchedRequestIds.includes(id))) { if (hs && d.regional.supports) failedRequire.push({ plantId: F.plantId, name: F.plant.name, lacksRequired: requireIds.filter((id) => !d.matchedRequestIds.includes(id)) }); continue; }
    if (nm && nm.kind !== 'exclude') matched.push({ ...d, why: 'named by the user' });
    else if (hs && d.regional.supports) matched.push(d);
    else if (hs) regionUnknown.push({ ...d, reason: d.regional.note, needs: ['a regional record (see regional.enrich)'] });
    else if (d.regional.supports && !requireIds.length) pool.push(d);
  }
  T('regional records', 'request hits with a supporting regional record', matched.length); T('regional applicability unknown', 'hits with no regional record: candidates that need regional knowledge, not exclusions', regionUnknown.length); T('pool', 'other regionally supported plants available to a composition', pool.length); T('leads', 'plants reached only through a literal word: places to look, not met requests', leads.length);
  // Order, only so that the result is repeatable and the cap is fair: named plants; then less known mismatch on this scope (in steps
  // of 10 % of the area); then more requests met; then the id. A cut is reported, not hidden.
  const mis = (c) => (c.site ? Math.round(c.site.mismatchShare * 10) : 0);
  matched.sort((a, b) => (b.named ? 1 : 0) - (a.named ? 1 : 0) || mis(a) - mis(b) || b.matchedRequestIds.length - a.matchedRequestIds.length || a.plantId.localeCompare(b.plantId));
  const cut = matched.splice(maxCandidates).map((c) => c.plantId); pool.sort((a, b) => mis(a) - mis(b) || a.plantId.localeCompare(b.plantId)); regionUnknown.sort((a, b) => a.plantId.localeCompare(b.plantId));
  const ids = [...matched, ...pool].map((c) => c.plantId);
  const structures = store.structures.map((s) => ({ id: s.id, name: s.name, pattern: s.pattern, roles: s.roles.map((r) => r.name), source: s.source, context: s.context || null, asked: structural.some((x) => x.compose.structure === s.id) }));
  // recorded recipes that hold one of the plants found, or a role the intent names: evidence of how compositions were organised, with their place
  const roleWords = intent.requests.flatMap((r) => (r.compose && r.compose.roleNames) || []).map((x) => String(x).toLowerCase());
  const recipes = store.recipes.map((r) => ({ id: r.id, name: r.name, kind: r.kind, place: r.place, members: r.members.length, roles: r.roles.map((x) => x.name), sharedPlants: uniq(r.members.map((m) => m.plantId).filter((p) => ids.includes(p))), roleHit: r.roles.map((x) => x.name).filter((n) => roleWords.includes(String(n).toLowerCase())) })).filter((r) => r.sharedPlants.length || r.roleHit.length || r.kind === 'personal_recipe')
    .map((r) => ({ ...r, use: r.place && r.place !== 'place:vancouver' && r.kind !== 'personal_recipe' ? 'composition evidence from another region: how roles were organised there; not evidence that its plants suit this site' : 'recorded composition' }));
  const observations = ids.flatMap((id) => store.observations(id).map((c) => ({ claimId: c.id, plantId: id, statement: c.statement, scope: c.context.scope, note: 'reported by the user from their own practice; not a fact about the species' })));
  const practice = ids.flatMap((id) => plantFacts(store, id, region).practice.map((p) => ({ ...p, plantId: id, note: 'what a survey respondent or a practitioner reported; someone else\'s experience, not the current user\'s and not a fact about the species' })));
  return {
    intentId: intent.id, contextKey: ctx.key, regionId: region.regionId, knowledgeRevision: store.revision, method: 'deterministic structured retrieval; literal words give leads only; no model, no embeddings',
    matched, pool, regionUnknown, leads, open, excluded, failedRequire, missing, cut, structural, structures, recipes, relations: store.relationsAmong(ids).map((r) => ({ id: r.id, type: r.type, a: r.a, b: r.b, sourceId: r.source.id, evidenceStatus: r.evidenceStatus })), observations, practice,
    couldMatchIfKnown: [...lacking].filter(([pid]) => !hits.has(pid)).map(([pid, l]) => ({ plantId: pid, name: store.plant(pid).name, lacks: uniq(l.flatMap((x) => x.lacks)), requestIds: uniq(l.map((x) => x.requestId)) })).filter((x) => regionalEvidence(plantFacts(store, x.plantId, region)).supports).slice(0, 40),
    gaps: { coreFacts: CORE_FACTS, byPlant: Object.fromEntries([...matched, ...pool].filter((c) => c.gaps.length).map((c) => [c.plantId, c.gaps])) },
    layers: { used: store.layers.map((l) => l.id), missing: store.layersMissing.map((l) => l.id) },
    counts: { matched: matched.length, pool: pool.length, regionUnknown: regionUnknown.length, leads: leads.length, excluded: excluded.length, missing: missing.length, cut: cut.length }, trace,
    note: 'Discovery, not ranking. The order is: named by the user, then less known mismatch on this scope, then requests met, then alphabetical; only so that the result is repeatable.',
  };
}
