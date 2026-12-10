// GATE B · F03 — Designer Bias, one source and one meaning for the rule path and the AI-assisted path. Run in a browser.
// Offline only: pure context construction, the engine's own tool runner and a MOCK provider object (no network, no model, no
// server). The ledger of paid requests is not touched by anything here.
//   Favorite      a soft preference: travels with the request, never required
//   Must include  a requirement of the project, not above site fit or ecological constraints: said when left out, never added
//   Exclude       an exclusion: the rule path leaves it out of every candidate; a model's submission naming it is refused
// The designer's own choices are never changed by either path.
import { mainMallCase, CLOCK, X } from '../lab/place/main-mall-case.js';
import { readPlantChoices, plantChoicesForModel, checkPlantChoices, checkProposalChoices, resolveMemberPlant, PLANT_CHOICE_RULES, FAVOURITES_KEY } from '../src/mix/prefs.js';
import { buildCandidates } from '../src/mix/candidates.js';
import { runMixTool } from '../src/mix/tools.js';
import { mixContextForModel, runMixTurn } from '../src/mixui/live.js';
void CLOCK;

const results = [];
const T = async (name, fn) => { try { const d = await fn(); results.push({ name, ok: d === true || d === undefined, detail: d === true || d === undefined ? '' : String(d) }); } catch (e) { results.push({ name, ok: false, detail: String(e.stack || e).slice(0, 500) }); } };
const eq = (a, b, what) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${what}: expected ${y}, got ${x}`); };
const yes = (c, what) => { if (!c) throw new Error('not true: ' + what); };
const memStore = (o) => { const m = new Map(Object.entries(o)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

// network guard: nothing below may reach a network
let fetches = 0; const realFetch = globalThis.fetch;
const C = await mainMallCase({ base: '../' }), s = C.session, FIX = await (await realFetch('./fixtures/mix-proposal-fixtures.json')).json(), DIR = await (await realFetch('../data/knowledge/system_directions.json')).json();
globalThis.fetch = (...a) => { fetches++; return realFetch(...a); };
const katsura = FIX.fixtures.find((f) => f.id === 'P-S5').submission, KAT = 'cercidiphyllum-japonicum';
const others = s.store.plantList.filter((p) => p.status === 'established' && p.id !== KAT).map((p) => p.id), MUST = others[0], FAV = others[1];
const plantUse = { [KAT]: 'excluded', [MUST]: 'required' }, storage = memStore({ [FAVOURITES_KEY]: JSON.stringify({ fav: [FAV, FAV, 7] }) });
const snapUse = JSON.stringify(plantUse), snapFav = storage.getItem(FAVOURITES_KEY);

await T('one reader: Project use gives Must include / Exclude, the browser gives favourites (duplicates and non-ids dropped)', () => {
  eq(readPlantChoices(plantUse, storage), { excluded: [KAT], required: [MUST], favorite: [FAV] }, 'choices'); eq(readPlantChoices({}, null), { excluded: [], required: [], favorite: [] }, 'nothing chosen'); eq(readPlantChoices({}, memStore({ [FAVOURITES_KEY]: '{bad' })).favorite, [], 'unreadable favourites');
});
await T('for a request: ids, names and the three meanings; nothing when nothing is chosen', () => {
  eq(plantChoicesForModel({ excluded: [], required: [], favorite: [] }), null, 'empty');
  const m = plantChoicesForModel(readPlantChoices(plantUse, storage), (id) => 'N:' + id); eq([m.exclude, m.mustInclude, m.favorite], [[{ plantId: KAT, name: 'N:' + KAT }], [{ plantId: MUST, name: 'N:' + MUST }], [{ plantId: FAV, name: 'N:' + FAV }]], 'lists');
  yes(/soft preference/.test(m.rules.favorite) && /not stand above site fit or ecological constraints/.test(m.rules.mustInclude) && /never part of a mix/.test(m.rules.exclude) && /never changed/.test(m.rules.manual), 'semantics');
});
await T('the AI request context carries the same choices: designerNotes.plantChoices in the first round of a mix turn', () => {
  s.setPlantChoices(null); yes(!('plantChoices' in s.designerNotes()), 'no reader, no choices');
  s.setPlantChoices(() => readPlantChoices(plantUse, storage)); const ctx = mixContextForModel(s), pc = ctx.designerNotes.plantChoices;
  eq([pc.exclude.map((x) => x.plantId), pc.mustInclude.map((x) => x.plantId), pc.favorite.map((x) => x.plantId)], [[KAT], [MUST], [FAV]], 'ids'); yes(pc.exclude[0].name && pc.exclude[0].name !== KAT, 'names from the knowledge base'); eq(pc.rules, PLANT_CHOICE_RULES, 'meanings');
  yes(Array.isArray(ctx.designerNotes.preferences) && Array.isArray(ctx.designerNotes.observations), 'the remembered preferences and observations still travel');
});
await T('the rule path reads the same choices: an excluded plant is in no candidate, and the AI check finds none there either', () => {
  const ch = readPlantChoices({ ...plantUse }, storage), ctx = s.context(); let built = 0;
  for (const sys of Object.keys(DIR.directions || {})) { const R = buildCandidates(s.store, ctx, s.region, DIR, sys, ch); for (const b of R.built) { built++; const ids = b.picks.map((p) => p.plantId); eq(checkPlantChoices(ids, ch).excluded, [], 'excluded in a rule-built candidate'); yes(b.prefs, 'each candidate records the choices'); for (const id of ch.required) yes(b.prefs.required.includes(id) === ids.includes(id) && (ids.includes(id) || b.prefs.missing.some((x) => x.plantId === id && x.reason)), 'a Must include is either placed or said with its reason'); } }
  yes(built > 0, 'candidates were built: ' + built);
});
await T('a model submission naming an excluded plant is refused (EXCLUDED_PLANT), named, and the board stays as it was', async () => {
  s.setPlantChoices(() => readPlantChoices(plantUse, storage)); const before = s.proposals.map((m) => m.id);
  let err = null; try { await runMixTool(s, 'submitMixProposal', JSON.parse(JSON.stringify(katsura)), { by: 'model', turn: { newPlants: new Map() }, userTexts: [] }); } catch (e) { err = e; }
  yes(err && err.code === 'EXCLUDED_PLANT', 'refused: ' + (err && err.code)); yes(err.message.includes('Katsura row') && /excluded/.test(err.message), err && err.message); eq(s.proposals.map((m) => m.id), before, 'board unchanged');
});
await T('Must include left out of a model submission is said with each mix, never added for the designer; favourites are only a preference', async () => {
  const use2 = { [MUST]: 'required' }; s.setPlantChoices(() => readPlantChoices(use2, storage));
  const r = await runMixTool(s, 'submitMixProposal', JSON.parse(JSON.stringify(katsura)), { by: 'model', turn: { newPlants: new Map() }, userTexts: [] });
  yes(r.taken, 'taken: ' + JSON.stringify(r).slice(0, 300)); const d = r.proposals[0].designerChoices; eq([d.mustIncludeMissing, d.mustIncludePlaced, d.favoritesUsed], [[MUST], [], []], 'said to the model');
  const m = s.proposals[0]; eq(m.proposal.plantChoices.mustIncludeMissing, [MUST], 'kept with the draft'); yes(!m.members.some((x) => x.plantId === MUST), 'nothing was added for the designer');
  eq(JSON.stringify(use2), JSON.stringify({ [MUST]: 'required' }), 'choices untouched');
});
await T('a whole mix turn with a MOCK provider: the context it sends carries the choices, the excluded submission is refused by the page, no network is used', async () => {
  s.setPlantChoices(() => readPlantChoices(plantUse, storage)); const sent = []; let n = 0;
  const provider = { describe: () => ({ backend: 'fixture', live: false }), health: null, cancel: async () => ({}),
    send: async (body) => { sent.push(JSON.parse(JSON.stringify(body))); n++; return n === 1 ? { stop: 'tool_use', toolCalls: [{ id: 'c1', name: 'submitMixProposal', arguments: JSON.parse(JSON.stringify(katsura)) }] } : { stop: 'end_turn', message: 'Understood: without the excluded plant.' }; } };
  const f0 = fetches, out = await runMixTurn({ provider, session: s, text: 'a calm row', sessionId: 'mock', turnId: 't1' });
  eq(sent[0].context.designerNotes.plantChoices.exclude.map((x) => x.plantId), [KAT], 'sent with the first round'); eq(out.rejected.map((x) => [x.name, x.code, x.by]), [['submitMixProposal', 'EXCLUDED_PLANT', 'page']], 'refused by the page');
  yes(sent[1].toolResults[0].ok === false && /excluded/.test(sent[1].toolResults[0].content.error.message), 'the model is told why'); eq([out.proposalsTaken, fetches - f0], [false, 0], 'nothing taken, no network');
});
// ---- FINAL TARGETED FIX · F03: one plant, one answer, whatever form it is handed in under ----------------------------------------
const P0 = s.store.plant(KAT), aliasId = Object.keys(s.store.idAliases || {}).find((k) => s.store.idAliases[k] === KAT) || null;
const commonOf = (id) => { const p = s.store.plant(id); return [...(p.commonNames || []), ...(p.aliases || [])].find((n) => { const r = s.store.resolve(n); return r.matches.length === 1 && r.matches[0] === id && r.status !== 'ambiguous'; }) || null; };
const sciOf = (id) => { const p = s.store.plant(id), n = p.scientificName || p.name, r = s.store.resolve(n); return r.matches.length === 1 && r.matches[0] === id ? n : p.name; };
// the Katsura submission with its one member handed in another way (only the member's identity differs)
const as = (sub, from, ident) => { const x = JSON.parse(JSON.stringify(sub)); for (const p of x.proposals) for (const m of p.members) if (m.plantId === from) { delete m.plantId; delete m.plantName; Object.assign(m, ident); m.knowledgeRefs = []; } for (const p of x.proposals) for (const pm of (p.placement && p.placement.members) || []) pm.knowledgeRefs = []; return x; };
const forms = [['id', { plantId: KAT }], ['botanical name', { plantName: sciOf(KAT) }], ['common name', { plantName: commonOf(KAT) }], ...(P0.aliases || []).filter((n) => n !== commonOf(KAT)).map((n) => ['alias', { plantName: n }]), ...(aliasId ? [['id alias', { plantId: aliasId }]] : [])];
const submit = async (sub) => { try { return { r: await runMixTool(s, 'submitMixProposal', sub, { by: 'model', turn: { newPlants: new Map() }, userTexts: [] }) }; } catch (e) { return { e }; } };

await T('Exclude holds under every form of the same plant: id, botanical name, common name, every alias → EXCLUDED_PLANT, board unchanged', async () => {
  yes(forms.length >= 5, 'id + botanical + common + at least two aliases: ' + JSON.stringify(forms));
  yes(commonOf(KAT), 'a common name of Katsura that resolves to it alone: ' + JSON.stringify(P0.commonNames)); s.setPlantChoices(() => readPlantChoices(plantUse, storage)); const before = s.proposals.map((m) => m.id), seen = [];
  for (const [how, ident] of forms) { const sub = as(katsura, KAT, ident), R = resolveMemberPlant(s.store, sub.proposals[0].members[0]); eq([R.status, R.plantId], ['resolved', KAT], `${how} resolves to the canonical id`);
    const { e } = await submit(sub); seen.push([how, Object.values(ident)[0], e ? e.code : 'TAKEN']); }
  eq(seen.map((x) => x[2]), forms.map(() => 'EXCLUDED_PLANT'), 'every form refused: ' + JSON.stringify(seen)); eq(s.proposals.map((m) => m.id), before, 'board unchanged');
});
await T('an id alias is the same plant: excluded under its canonical id, refused when handed in under the alias, and the other way round', async () => {
  const [alias, canon] = Object.entries(s.store.idAliases || {}).find(([k, v]) => k !== v && s.store.plant(v)) || []; yes(alias, 'the base holds an id alias');
  const one = (ex, id) => checkProposalChoices({ members: [{ plantId: id }] }, { excluded: [ex], required: [ex], favorite: [ex] }, s.store);
  for (const [ex, id] of [[canon, alias], [alias, canon], [canon, canon]]) { const r = one(ex, id); eq([r.excluded, r.required, r.favorite], [[canon], [canon], [canon]], `choice ${ex} · member ${id}`); }
  s.setPlantChoices(() => readPlantChoices({ [canon]: 'excluded' }, storage)); const before = s.proposals.map((m) => m.id), { e } = await submit(as(katsura, KAT, { plantId: alias }));
  yes(e && e.code === 'EXCLUDED_PLANT', `${alias} → ${canon}: ${e ? e.code : 'taken'}`); eq(s.proposals.map((m) => m.id), before, 'board unchanged');
});
await T('Must include and Favorite are read on the resolved id too: the same plant by name counts as placed / used', async () => {
  const name = sciOf(MUST), favName = commonOf(FAV) || sciOf(FAV), C2 = { excluded: [], required: [MUST], favorite: [FAV] };
  const p = { members: [{ ref: 'a', plantName: name }, { ref: 'b', plantName: favName }] }, r = checkProposalChoices(p, C2, s.store);
  eq([r.required, r.missing, r.favorite], [[MUST], [], [FAV]], `${name} / ${favName} by name`);
  const byId = checkProposalChoices({ members: [{ plantId: MUST }, { plantId: FAV }] }, C2, s.store); eq([byId.required, byId.missing, byId.favorite], [r.required, r.missing, r.favorite], 'the same answer by id');
  const none = checkProposalChoices({ members: [{ plantName: sciOf(KAT) }] }, C2, s.store); eq(none.missing.map((x) => x.plantId), [MUST], 'left out is said');
});
await T('a name that does not resolve to one plant gets no invented verdict: an ambiguous name is refused whole, an unknown name is a new name, not an excluded one', async () => {
  // a name of the base that stands for several plants (a genus name the cultivars share, e.g. "Geranium")
  let amb = null; for (const p of s.store.plantList) { for (const n of [(p.scientificName || '').split(' ')[0], p.scientificName, ...(p.commonNames || []), ...(p.aliases || [])].filter(Boolean)) { const r = s.store.resolve(n); if (r.status === 'ambiguous' && r.matches.length > 1) { amb = { n, r }; break; } } if (amb) break; }
  const unk = checkProposalChoices({ members: [{ plantName: 'Plantus inventus' }] }, { excluded: [KAT], required: [], favorite: [] }, s.store); eq([unk.excluded, unk.unknown], [[], ['Plantus inventus']], 'unknown');
  yes(amb, 'the base holds a name of several plants');
  const ex = amb.r.matches[0], ch = checkProposalChoices({ members: [{ plantName: amb.n }] }, { excluded: [ex], required: [], favorite: [] }, s.store); eq([ch.excluded, ch.ambiguous[0].excludedAmong], [[], [ex]], 'ambiguous: listed, no verdict');
  s.setPlantChoices(() => readPlantChoices({ [ex]: 'excluded' }, storage)); const before = s.proposals.map((m) => m.id), { r, e } = await submit(as(katsura, KAT, { plantName: amb.n }));
  yes(e || (r && !r.taken), `"${amb.n}" (${amb.r.matches.join(', ')}) was taken into the board`); eq(s.proposals.map((m) => m.id), before, 'board unchanged');
});
await T('a model edit of a palette mix that brings in an excluded plant by name is refused; the designer\'s own edit is theirs (Manual)', async () => {
  const mix = s.mixes.find((m) => s.palette.includes(m.id) && !m.members.some((x) => x.plantId === KAT)); yes(mix, 'a palette mix without Katsura'); const mem = mix.members[mix.members.length - 1], rev = mix.revision;
  s.setPlantChoices(() => readPlantChoices(plantUse, storage)); let err = null;
  for (const nm of [sciOf(KAT), commonOf(KAT)]) { err = null; try { await runMixTool(s, 'previewReplaceByName', { mixId: mix.id, memberId: mem.id, name: nm }, { by: 'model', turn: { newPlants: new Map() }, userTexts: [] }); } catch (e) { err = e; } yes(err && err.code === 'EXCLUDED_PLANT', `model by "${nm}": ${err ? err.code : 'not refused'}`); }
  const own = await runMixTool(s, 'previewReplaceByName', { mixId: mix.id, memberId: mem.id, name: commonOf(KAT) }, { turn: { newPlants: new Map() } }); yes(own.ok, 'the designer may still do it: ' + JSON.stringify(own.errors));
  eq(s.mixes.find((m) => m.id === mix.id).revision, rev, 'previews only: the mix is unchanged');
});
await T('the designer\'s choices are never changed by either path', () => { eq(JSON.stringify(plantUse), snapUse, 'Project use'); eq(storage.getItem(FAVOURITES_KEY), snapFav, 'favourites'); });

globalThis.fetch = realFetch; s.setPlantChoices(null);
const ok = results.filter((r) => r.ok).length;
document.getElementById('count').textContent = `${ok}/${results.length}`;
document.getElementById('list').innerHTML = results.map((r) => `<div class="${r.ok ? 'ok' : 'no'}">${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.detail ? ' -> ' + r.detail.replace(/</g, '&lt;') : ''}</div>`).join('');
window.__results = results;
