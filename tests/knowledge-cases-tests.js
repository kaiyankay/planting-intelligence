// A RECORDED CASE IN A KNOWLEDGE LAYER · run in a browser. Offline: files of this repository only, no model, no server.
//
// A knowledge layer may bring a recorded planting plan (a recipe) and name it a case of a planting system. A site may come
// with layers of its own (src/project/sites.js, knowledge). The Neville Scarfe Courtyard does: the plants of Dan Pearson's
// Chatsworth garden (Chelsea 2015) that the knowledge base holds, as a case of "Under trees".
//   A. the layer: what it adds (one recipe, one case) and what it does not (no plant, no claim, no change of revision)
//   B. who reads it: the Scarfe project space only; the Tool on Main Mall and the Main Mall Example are as they were
//   C. a layer that names a plant, a recipe or a case that is not there is refused, not half read
//   D. on the real Scarfe ground: the case is consulted for "Under trees"; the designer's Must include decides what is used
// Nothing here is a fixture: every plant, bed and condition is read from data/.
import { SiteModel } from '../src/site/model.js';
import { DesignWorkspace } from '../src/design/workspace.js';
import * as X from '../src/mix/index.js';
import { buildCandidates } from '../src/mix/candidates.js';
import { SITES, DEFAULT_SITE } from '../src/project/sites.js';
import { SEEDS } from '../src/project/seed.js';

const results = [], info = [];
const T = async (name, fn) => { try { const d = await fn(); results.push({ name, ok: d === true || d === undefined, detail: d === true || d === undefined ? '' : String(d) }); } catch (e) { results.push({ name, ok: false, detail: String(e.stack || e).slice(0, 500) }); } };
const eq = (a, b, what) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${what}: expected ${y}, got ${x}`); };
const yes = (c, what) => { if (!c) throw new Error('not true: ' + what); };
const refused = (fn, code, what) => { try { fn(); } catch (e) { if (e.code === code) return; throw new Error(`${what}: refused with ${e.code || e}, expected ${code}`); } throw new Error(`${what}: was not refused`); };

const CLOCK = () => '2026-12-26T12:00:00Z', SCARFE = SITES['ubc-scarfe-courtyard'], CASE = 'system:case.pearson-chatsworth-2015', SYS = 'struct:under-trees';
const SEED_URL = '../data/knowledge/seed.json', J = async (u) => (await fetch(u)).json();
const TOOL = await X.KnowledgeStore.load(SEED_URL, { clock: CLOCK }), SC = await X.KnowledgeStore.load(SEED_URL, { clock: CLOCK, extraLayers: '../' + SCARFE.knowledge }), EXA = await X.KnowledgeStore.load(SEED_URL, { clock: CLOCK, extraLayers: '../' + SEEDS.mainmall.layers });
const DIR = await J('../data/knowledge/system_directions.json'), LAYER = await J('../data/scarfe/knowledge/pearson_chatsworth_2015.layer.json'), RAW = await J(SEED_URL);
const R = SC.recipes.find((r) => r.id === CASE);

// ---------------------------------------------------------------- A
await T('A1 the layer adds one recorded recipe and names it a case of "Under trees"', () => { yes(R, 'the recipe is read'); eq([R.kind, R.origin, R.place, R.proportions, R.roles], ['recorded_recipe', 'layer', 'place:uk', null, []], 'the recipe'); eq(SC.recipes.length, TOOL.recipes.length + 1, 'recipes'); eq(SC.cases, { [SYS]: [CASE] }, 'cases'); yes(SC.sourcesById.get(R.sourceIds[0]) && /^https:\/\//.test(SC.sourcesById.get(R.sourceIds[0]).url), 'its source is held, with its address'); });
await T('A2 it adds no plant and no claim, and the knowledge revision is the same', () => { eq([LAYER.plants.length, LAYER.claims.length], [0, 0], 'the layer file'); eq(SC.seedRevision, TOOL.seedRevision, 'revision'); eq(SC.plantList.length, TOOL.plantList.length, 'plants'); eq(SC.claimList.length, TOOL.claimList.length, 'claims'); yes(JSON.stringify(SC.plantList) === JSON.stringify(TOOL.plantList) && JSON.stringify(SC.claimList) === JSON.stringify(TOOL.claimList), 'every plant and claim is as without the layer'); });
await T('A3 every member is a plant the knowledge base holds as an established entry, once', () => { const ids = R.members.map((m) => m.plantId); eq(new Set(ids).size, ids.length, 'no member twice'); for (const m of R.members) { const p = SC.plant(m.plantId); yes(p && p.status === 'established', `${m.plantId} is an established entry`); yes(['same', 'species_of_listed_cultivar'].includes(m.match), `${m.plantId}: how it matches the list is said`); yes(m.match === 'same' ? p.name === m.listedAs : m.listedAs.startsWith(p.name + ' ') && !!m.matchNote, `${m.plantId}: the record held is the listed plant, or its species and said so`); } });
await T('A4 the list is counted, not copied: members + other cultivar held + not held = the entries of the source', () => { const L = R.listed; eq(L.asMembers, R.members.length, 'members'); eq(L.otherCultivarHeld, R.otherCultivarHeld.reduce((n, x) => n + x.listedAs.length, 0), 'other cultivar held'); eq(L.asMembers + L.otherCultivarHeld + L.notHeld, L.entries, 'the sum'); for (const x of R.otherCultivarHeld) { yes(SC.plant(x.held), `${x.held} is held`); yes(!R.members.some((m) => m.plantId === x.held), `${x.held} is another cultivar and is not a member`); } info.push(`the case: ${L.entries} entries on the published list · ${L.asMembers} held and members · ${L.otherCultivarHeld} entries of ${R.otherCultivarHeld.length} species held only as another cultivar (not members) · ${L.notHeld} not held`); });
await T('A5 no role and no proportion is recorded, because the source gives none', () => { yes(R.members.every((m) => m.roleId === null && m.ecologicalRole === null), 'no role on a member'); eq(R.proportions, null, 'proportions'); yes(/names only/.test(R.note) && /not evidence that any of them suits Vancouver/.test(R.note), 'the record says what it is evidence of'); });

// ---------------------------------------------------------------- B
await T('B1 only the Scarfe site comes with knowledge layers', () => { eq(Object.values(SITES).filter((s) => s.knowledge).map((s) => s.id), ['ubc-scarfe-courtyard'], 'sites with layers'); yes(!SITES[DEFAULT_SITE].knowledge, 'Main Mall has none'); });
await T('B2 the Tool on Main Mall: no case from a layer, the public recipes only', () => { eq(TOOL.cases, {}, 'cases'); yes(!TOOL.recipes.some((r) => r.origin === 'layer'), 'no layer recipe'); eq(TOOL.casesFor(DIR), DIR.cases, 'the cases the candidate builder is given'); eq(TOOL.recipes.length, RAW.recipes.length, 'recipes'); });
await T('B3 the Main Mall Example: its own layer as before, no case from a layer', () => { eq(EXA.cases, {}, 'cases'); eq(EXA.recipes.length, RAW.recipes.length, 'recipes'); yes(EXA.seedRevision.endsWith('+reh-hapa-01') && EXA.seedRevision.startsWith(TOOL.seedRevision), 'revision: the public one and the Example supplement'); });
await T('B4 on Scarfe the case comes after the public ones, and only for its own system', () => { const C = SC.casesFor(DIR); eq(C[SYS], [...DIR.cases[SYS], CASE], 'Under trees'); for (const k of Object.keys(DIR.cases)) if (k !== SYS) eq(C[k], DIR.cases[k], k); eq(DIR.cases[SYS], [], 'the public file is not written'); eq(SC.casesFor(null), { [SYS]: [CASE] }, 'without a directions file'); });
await T('B5 the public seed alone (no layer at all) still loads and holds no case', () => { const st = new X.KnowledgeStore(X.composeKnowledge(X.clone(RAW), []), { clock: CLOCK }); eq(st.cases, {}, 'cases'); eq(st.seedRevision, RAW.meta.knowledgeRevision, 'revision'); });

// ---------------------------------------------------------------- C
const layerWith = (patch) => ({ ...X.clone(LAYER), id: 'test-layer', ...patch }), compose = (L) => X.composeKnowledge(X.clone(RAW), [L]);
await T('C1 a recipe that names a plant the knowledge does not hold is refused', () => refused(() => compose(layerWith({ recipes: [{ ...X.clone(LAYER.recipes[0]), members: [{ plantId: 'no-such-plant', roleId: null }] }] })), 'BAD_LAYER', 'unknown plant'));
await T('C2 a recipe whose id is taken is refused', () => refused(() => compose(layerWith({ recipes: [{ ...X.clone(LAYER.recipes[0]), id: RAW.recipes[0].id }], cases: {} })), 'BAD_LAYER', 'taken id'));
await T('C3 a case that is not a recorded recipe is refused', () => refused(() => compose(layerWith({ recipes: [], cases: { [SYS]: ['system:no-such-recipe'] } })), 'BAD_LAYER', 'unknown case'));
await T('C4 the same layer twice is refused, and the seed it was read into is not changed by a refusal', () => { const before = JSON.stringify(RAW); refused(() => X.composeKnowledge(X.clone(RAW), [X.clone(LAYER), X.clone(LAYER)]), 'BAD_LAYER', 'twice'); eq(JSON.stringify(RAW), before, 'the seed'); });

// ---------------------------------------------------------------- D
const M = await SiteModel.load('../data/scarfe/'), REGION = await X.loadRegion(M.id, { base: '../' });
const ground = async (store, piece) => { const w = new DesignWorkspace(M, { today: '2026-12-26', clock: CLOCK, scheme: 'habitat' }); w.getClassLegend('all'); const P = w.tools.preview({ type: 'wholePiece', extentIds: [piece], name: 'bed', method: 'test: whole existing bed' }); if (P.errors.length || P.empty) throw new Error('the bed could not be made: ' + ((P.errors[0] || {}).message || 'empty')); w.tools.commit(P.id); w.getClassLegend('all');
  const E = await X.createMixEngine({ workspace: w, clock: CLOCK, store, region: REGION, storage: null }); E.session.setScope({ kind: 'bed', bedId: w.beds[0].bedId }); return { w, s: E.session, ctx: E.session.context() }; };
const D = await ground(SC, 'cp.sc.06'), D0 = await ground(TOOL, 'cp.sc.06'), IDS = R.members.map((m) => m.plantId), IN = new Set(IDS);
const names = (C) => C.built.map((b) => b.picks.map((x) => x.plantId));
await T('D1 Existing bed D holds ground under a tree crown, and "Under trees" is built on it with and without the case', () => { yes(D.ctx.ok && D.ctx.areaM2 > 20, 'the scope is read'); const a = buildCandidates(SC, D.ctx, REGION, { ...DIR, cases: SC.casesFor(DIR) }, SYS), b = buildCandidates(TOOL, D0.ctx, REGION, DIR, SYS); yes(a.built.length >= 1 && b.built.length >= 1, 'at least one candidate each'); eq(a.tried, b.tried, 'the same plants are tried'); info.push(`bed D, no choice of the designer: ${a.built.length} candidates with the case, ${a.built.flatMap((x) => x.picks).filter((x) => IN.has(x.plantId)).length} of their picks are plants of the case (a regional record is tried before a case)`); });
await T('D2 Must include on the plants of the case: those a role takes on its records are placed, the others are named with a reason', () => { const prefs = { excluded: [], required: IDS, favorite: [] }, C = buildCandidates(SC, D.ctx, REGION, { ...DIR, cases: SC.casesFor(DIR) }, SYS, prefs); yes(C.built.length >= 1, 'a candidate is built');
  for (const b of C.built) { const placed = b.picks.map((x) => x.plantId).filter((id) => IN.has(id)), miss = ((b.prefs || {}).missing || []).map((x) => x.plantId); yes(placed.length >= 1, `${b.direction.id}: at least one plant of the case is placed`); eq([...placed, ...miss].sort(), IDS.slice().sort(), `${b.direction.id}: every required plant is either placed or named as not placed`); yes(((b.prefs || {}).missing || []).every((x) => x.reason), 'each with its reason'); }
  info.push('bed D, the nine as Must include: ' + C.built.map((b) => `${b.direction.name} = ${b.picks.map((x) => (IN.has(x.plantId) ? '★' : '') + SC.plant(x.plantId).name).join(', ')}`).join(' · ')); });
await T('D3 a plant recorded for full sun only is never placed under the trees, required or not', () => { const C = buildCandidates(SC, D.ctx, REGION, { ...DIR, cases: SC.casesFor(DIR) }, SYS, { excluded: [], required: IDS, favorite: [] }); const sunOnly = IDS.filter((id) => { const F = X.plantFacts(SC, id, REGION); return F && F.light && F.light.length === 1 && F.light[0] === 'full_sun'; }); yes(sunOnly.length >= 1, 'the case holds such a plant'); for (const id of sunOnly) yes(!names(C).flat().includes(id), `${id} is not placed`); info.push('recorded for full sun only, never placed under the trees: ' + sunOnly.map((id) => SC.plant(id).name).join(', ')); });
await T('D4 the designer\'s choices and the stores are not written by any of this', () => { eq(SC.events.length + TOOL.events.length, 0, 'no event'); yes(SC.seedUntouched() && TOOL.seedUntouched(), 'the seeds'); });

const ok = results.filter((r) => r.ok).length;
document.getElementById('count').textContent = `${ok}/${results.length}`;
document.getElementById('list').innerHTML = results.map((r) => `<div class="${r.ok ? 'ok' : 'no'}">${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.detail ? ' -> ' + r.detail.replace(/</g, '&lt;') : ''}</div>`).join('');
document.getElementById('info').innerHTML = info.map((t) => `<div>${t.replace(/</g, '&lt;')}</div>`).join('');
window.__results = { ok, n: results.length, failed: results.filter((r) => !r.ok), info };
