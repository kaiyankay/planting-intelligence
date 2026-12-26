// Design-case records · when does a knowledge layer make a design out of date? Run in a browser.
//
// A design is checked against sizes, the niche, hardiness, listed restrictions and the records that tie a plant to the region.
// A layer of DISPLAY RECORDS only (src/mix/store.js displayOnly: flowering months, evergreen, flower colour, origin) changes none
// of that and is left out of the knowledge revision, so no placement made before it goes out of date. Anything else counts.
// S = a SYNTHETIC layer made for one question. R = the real files this build ships.
import { composeKnowledge, displayOnly, displayClaim, NO_REGION_PLACES, KnowledgeStore, loadLayers } from '../src/mix/store.js';
import { plantFacts, regionalEvidence } from '../src/mix/facts.js';
import { buildMember } from '../src/mix/member.js';

const results = [];
const T = async (name, fn) => { try { const d = await fn(); results.push({ name, ok: d === true || d === undefined, detail: d === true || d === undefined ? '' : String(d) }); } catch (e) { results.push({ name, ok: false, detail: String(e.stack || e).slice(0, 500) }); } };
const eq = (a, b, what) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${what}: expected ${y}, got ${x}`); };
const J = async (u) => (await fetch(u, { cache: 'no-cache' })).json();

const SEED = await J('../data/knowledge/seed.json'), LIST = await J('../data/knowledge/layers.json');
// a plant the seed itself holds, with no flowering months in the seed
const PID = SEED.plants.find((p) => p.status !== 'candidate' && !SEED.claims.some((c) => c.subject === p.id && c.field === 'seasonal_interest')).id;
const SRC = { id: 't-src', title: 'Synthetic source', url: 'https://example.org/', type: 'encyclopedia' };
const claim = (id, field, data, place) => ({ id: `${PID}:${field}:${id}`, subject: PID, subjects: [PID], objects: [], field, value: { kind: 'qualitative', data }, statement: 'synthetic', place,
  context: { text: 'synthetic', time: [], conditions: [], cultivar: null, scope: 'source' }, source: { id: 't-src', type: 'encyclopedia', url: 'https://example.org/p', accessed: '2026-12-26', also: [] },
  evidenceStatus: 'unverified', active: true, knowledgeKind: 'attribute', confidence: 0.5, origin: 'layer', layer: 'synthetic', basis: 'recorded' });
const layer = (claims, plants = []) => ({ format: 'planting-intelligence/knowledge-layer', version: '1.0.0', id: 't-layer', title: 'synthetic', visibility: 'public', revision: 't-1', predicates: {}, sources: [SRC], plants, claims });
const rev = (...L) => composeKnowledge(SEED, L).meta.knowledgeRevision, BASE = SEED.meta.knowledgeRevision;
const MONTHS = claim('t01', 'seasonal_interest', { resolution: 'month', flowering_months: [7, 8] }, 'place:global');

await T('S · flowering months stated for no region: the revision does not move', () => eq(rev(layer([MONTHS])), BASE, 'revision'));
await T('S · evergreen and flower colour (continent): the revision does not move', () => eq(rev(layer([claim('t02', 'seasonal_interest', { evergreen: false, flower_colour: ['green'] }, 'place:north_america')])), BASE, 'revision'));
await T('S · origin in British Columbia: the revision does not move', () => eq(rev(layer([claim('t03', 'origin_status', { status: 'not native', occurrence: null }, 'place:bc')])), BASE, 'revision'));
await T('S · the SAME flowering record stated for the Pacific Northwest counts (it is also a regional description)', () => eq(rev(layer([{ ...MONTHS, place: 'place:pnw' }])), BASE + '+t-1', 'revision'));
await T('S · a light record counts', () => eq(rev(layer([claim('t04', 'exposure', ['exposure:full_sun'], 'place:global')])), BASE + '+t-1', 'revision'));
await T('S · a size record counts', () => eq(rev(layer([claim('t05', 'mature_height', { min: 0.3, max: 0.5, unit: 'm' }, 'place:global')])), BASE + '+t-1', 'revision'));
await T('S · one record of another kind among display records: the whole layer counts', () => eq(rev(layer([MONTHS, claim('t06', 'water_drainage', ['water:moist'], 'place:global')])), BASE + '+t-1', 'revision'));
await T('S · a layer that adds or changes a plant counts, whatever its claims', () => eq(rev(layer([MONTHS], [{ id: PID, growthForm: 'grass' }])), BASE + '+t-1', 'revision'));
await T('S · an empty layer is not a display layer', () => eq(displayOnly(layer([])), false, 'displayOnly'));
await T('S · the records are in the knowledge all the same: the plant now has its months', () => {
  const region = { regionId: 't', places: { tiers: { direct: ['place:vancouver'], regional: ['place:bc', 'place:pnw'], broader: ['place:north_america', 'place:global'] } } };
  const a = new KnowledgeStore(composeKnowledge(SEED, [])), b = new KnowledgeStore(composeKnowledge(SEED, [layer([MONTHS])]));
  let Fa, Fb; try { Fa = plantFacts(a, PID, region); Fb = plantFacts(b, PID, region); } catch (e) { return 'plantFacts: ' + e.message; }
  if (Fa.floweringMonths) return 'the seed already holds months for the test plant: choose another'; eq(Fb.floweringMonths, [7, 8], 'months'); eq(a.revision, b.revision, 'store revision');
});

// the real layers, with the real region of the two cases
const L = await loadLayers('../data/knowledge/layers.json'), CASE = L.layers.find((x) => /^design-case-records-/.test(x.id));
const REGION = await J('../data/main-mall/region.json');
await T('R · the design-case layer is shipped and is a display layer', () => { if (!CASE) return 'no design-case layer in data/knowledge/layers.json'; if (!displayOnly(CASE)) return 'not display-only: ' + CASE.claims.filter((c) => !displayClaim(c)).slice(0, 3).map((c) => c.id + ' ' + c.field + ' ' + c.place).join('; '); });
await T('R · with it the knowledge revision is what it was without it', () => { const w = L.layers.filter((x) => x !== CASE); eq(composeKnowledge(SEED, L.layers).meta.knowledgeRevision, composeKnowledge(SEED, w).meta.knowledgeRevision, 'revision'); });
await T('R · no region of this build reads a "no region" place as its own', async () => {
  // every site this build ships: a site that is not in this build (its region file is not there) has nothing to check
  for (const f of ['../data/main-mall/region.json', '../data/scarfe/region.json']) { const res = await fetch(f, { cache: 'no-cache' }); if (!res.ok) continue; const r = await res.json(), own = [...(r.places.tiers.direct || []), ...(r.places.tiers.regional || [])]; const hit = NO_REGION_PLACES.filter((p) => own.includes(p)); if (hit.length) return `${f}: ${hit.join(', ')} is a direct or regional place`; }
});
await T('R · every plant it touches: sizes, niche, hardiness, restriction and regional support read the same with and without it', async () => {
  if (!CASE) return 'no layer'; const region = REGION;
  const a = new KnowledgeStore(composeKnowledge(SEED, L.layers.filter((x) => x !== CASE))), b = new KnowledgeStore(composeKnowledge(SEED, L.layers)), bad = [];
  const pick = (st, id) => { const F = plantFacts(st, id, region), m = buildMember(st, region, id, { id: 'm' }), ev = regionalEvidence(F);
    return JSON.stringify({ r: m.radiusM, h: m.heightM, n: m.nicheRules.map((x) => [x.field, x.operator, x.value, x.disputed, x.undetermined || [], x.conditions || []]), z: [F.usda || null, F.canadianZone || null], inv: F.invasive || null, sup: ev.supports, light: F.light || null, water: F.water || null, soil: F.soil || null, ph: F.phRange || null, tol: F.tolerates || null }); };
  for (const id of new Set(CASE.claims.map((c) => c.subject))) if (pick(a, id) !== pick(b, id)) bad.push(id);
  if (bad.length) return 'changed: ' + bad.join(', ');
});
await T('R · every claim of it names a source of the layer, a page and (for a researched fact) the words found on that page', () => {
  if (!CASE) return 'no layer'; const ids = new Set(CASE.sources.map((s) => s.id)), bad = [];
  for (const c of CASE.claims) { if (!ids.has(c.source.id) || !/^https?:\/\//.test(c.source.url || '')) bad.push(c.id + ' source'); if (c.field === 'seasonal_interest' && !((c.source.locator || []).length && c.source.checked)) bad.push(c.id + ' locator'); }
  if (bad.length) return bad.slice(0, 6).join('; ');
});
await T('R · the Main Mall Example\'s own records are a display layer too', async () => {
  const X = await loadLayers('../data/examples/ubc-main-mall/knowledge/layers.json'), own = X.layers.find((x) => /^example-case-records-/.test(x.id)); if (!own) return true;      // nothing found for its two plants: nothing shipped
  if (!displayOnly(own)) return 'not display-only';
});

const ok = results.filter((r) => r.ok).length;
document.getElementById('count').textContent = `${ok}/${results.length}`;
document.getElementById('list').innerHTML = results.map((r) => `<div class="${r.ok ? 'ok' : 'no'}">${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.detail ? ' -> ' + r.detail.replace(/</g, '&lt;') : ''}</div>`).join('');
window.__results = results; window.KNOWLEDGE_LAYER_TESTS = { ok: ok === results.length, total: results.length, results, listed: LIST.layers.map((l) => l.id) };
