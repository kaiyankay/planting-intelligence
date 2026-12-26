// Phase 03.1 · Living Knowledge: a read-only base plus the user's own, versioned additions.
//
//   seed    data/knowledge/seed.json, the PUBLIC base built by tools/phase03_1/build_knowledge.py from the earlier plant
//           database and the Knowledge Workspace base. Frozen in memory: nothing here can write it.
//   layers  optional knowledge layers listed in data/knowledge/layers.json (R1). A layer is a file of plants, claims and
//           sources that is added to the base in memory when the file is there, and simply missing when it is not: the
//           place for records whose licence is not settled (data/knowledge/private/, never tracked), and the way to swap
//           one body of regional knowledge for another without touching the engine.
//   delta   an ordered list of events made by the user of this browser: a new plant, a claim, an observation from their own
//           practice, a preference they asked to be remembered, a personal recipe, an exclusion. Each event is checked before
//           it is taken (references must resolve), can be undone and redone, and is exported / imported as a file.
//
// The effective knowledge = seed + live events. Its revision names both, so a mix can say which knowledge it was made from.
// Four things stay apart, each with its own kind: a plant FACT from a source · a user-reported OBSERVATION (true for that
// person, place and time, not for the species) · a PREFERENCE (what this user wants; never a fact, never inferred from what
// they looked at) · a MIX (a design object that only refers to all of these).
import { MixError, clone, fnv, mark, norm, slug, stable } from './util.js';

export const SEED_FORMAT = 'planting-intelligence/knowledge-seed';
export const DELTA_FORMAT = 'planting-intelligence/knowledge-delta';
export const DELTA_VERSION = '1.0.0';
export const LAYER_FORMAT = 'planting-intelligence/knowledge-layer';
const ANNOTATION = new Set(['commonNames', 'commonNameBasis', 'references']);
const annotationOnly = (L) => !(L.claims || []).length && (L.plants || []).every((p) => Object.keys(p).every((k) => k === 'id' || ANNOTATION.has(k)));
// WHAT A DESIGN IS CHECKED AGAINST. A mix and a placement read a plant's sizes, its niche (light, water, soil, tolerances), its
// hardiness, a listed restriction, and whether a record ties it to the region (facts.js regionalEvidence, validate.js, niche.js,
// member.js). When any of that moves, what was checked is out of date and has to be solved again. A record of something no
// check reads does not: when a plant flowers, whether it keeps its leaves, the colour of the flower, where it is native.
//   seasonal_interest   read by the season view, the year in Design Review and the drawing; never by a check. It counts here only
//                       when it is stated for no region of its own (worldwide or the continent): a record stated FOR a region
//                       is also a regional description, which the regional check does read.
//   origin_status       an origin is not a suitability: it is shown and counted, and never lets a regional check pass.
// A layer of nothing but such records is left out of the knowledge revision, as names and photo links are. One record of any
// other kind, or one plant added or changed, and the layer counts as before.
export const DISPLAY_FIELDS = ['seasonal_interest', 'origin_status'];
export const NO_REGION_PLACES = ['place:global', 'place:north_america'];
export const displayClaim = (c) => DISPLAY_FIELDS.includes(c.field) && (c.field === 'origin_status' || NO_REGION_PLACES.includes(c.place));
export const displayOnly = (L) => (L.claims || []).length > 0 && (L.claims || []).every(displayClaim) && (L.plants || []).every((p) => Object.keys(p).every((k) => k === 'id' || ANNOTATION.has(k)));
export const LAYERS_FORMAT = 'planting-intelligence/knowledge-layers';
export const EVENT_TYPES = ['add_plant', 'add_claim', 'add_observation', 'add_preference', 'add_source', 'add_recipe', 'add_relation', 'accept_claim', 'annotate_plant', 'exclude', 'include', 'batch'];
// annotate_plant (2026-12-09): what an incremental merge may add to a plant the USER added. It FILLS what is not recorded (a growth
// form the plant has none of) and ADDS names (common names, aliases); it never overwrites a recorded value and never touches the
// identity (name, scientific name, cultivar, rank) or a plant of the seed / a layer. A different recorded value is a conflict the
// import reports; it is not applied.
export const ANNOTATE_FIELDS = ['commonNames', 'aliases', 'growthForm', 'growthFormBasis'];
const sameName = (a, b) => norm(a) === norm(b);
// two records of a plant added by name are the same entity only when everything that says WHICH plant it is agrees
const sameIdentity = (a, b) => sameName(a.name, b.name) && norm(a.scientificName || '') === norm(b.scientificName || '') && norm(a.cultivar || '') === norm(b.cultivar || '') && (a.taxonRank || 'unreviewed') === (b.taxonRank || 'unreviewed');
// what a record of the same plant would add to the one held here (fill-only), and where the two disagree
function annotationOf(here, file) {
  const set = {}, conflicts = [], add = (k) => { const have = (here[k] || []).map(norm), extra = (file[k] || []).filter((n) => n && !have.includes(norm(n))); if (extra.length) set[k] = extra; };
  add('commonNames'); add('aliases');
  if (file.growthForm && !here.growthForm) { set.growthForm = file.growthForm; set.growthFormBasis = file.growthFormBasis || 'stated by the user'; }
  else if (file.growthForm && here.growthForm && file.growthForm !== here.growthForm) conflicts.push({ field: 'growthForm', here: here.growthForm, file: file.growthForm });
  return { set, conflicts };
}
function annotated(p, set) { const q = { ...p }; for (const k of ['commonNames', 'aliases']) if (set[k]) q[k] = [...(p[k] || []), ...set[k].filter((n) => !(p[k] || []).map(norm).includes(norm(n)))];
  if (set.growthForm && !p.growthForm) { q.growthForm = set.growthForm; q.growthFormBasis = set.growthFormBasis || 'stated by the user'; } return q; }
// Who a claim of the delta comes from, and what that allows (R1). Nothing here is ever "verified" by being typed in.
//   user_reported            the user's own statement                       used at once, shown as theirs
//   user_cited_unverified    the user names a source                        used at once, shown as cited and unverified
//   model_cited_unverified   a model names a source                         NOT used until the user accepts it
//   model_unsourced          a model states it without a source             NOT used until the user accepts it
//   user_accepted_unverified a model statement the user chose to work with  used, and still not verified
export const PENDING_STATUSES = ['model_cited_unverified', 'model_unsourced'];
export const PREFERENCE_SCOPES = ['personal', 'project', 'mix'];
const STOP = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'like', 'want', 'would', 'some', 'more', 'less', 'very', 'have', 'plants', 'plant', 'planting', 'mix']);

const DEFAULT_PLANT = { aliases: [], commonNames: [], cultivar: null, family: null, growthForm: null, growthFormBasis: null, originStatus: null, originStatusBasis: null, cultivarOf: null, status: 'established', profile: 'regional_supplement', origin: 'layer', note: null, legacyRef: null };
// seed + layers -> one base document, in memory. The seed object is not changed. A layer may patch a plant the seed holds
// (a candidate name becomes an established entity) or add one; a candidate of the seed whose name is an alias of a layer
// plant is merged into it, so that no plant is held twice.
export function composeKnowledge(seed, layers = []) {
  if (!seed || seed.format !== SEED_FORMAT) throw new MixError('BAD_SEED', 'not a knowledge seed');
  if (!layers.length) return seed;
  const base = clone(seed), plants = new Map(base.plants.map((p) => [p.id, p])), sources = new Map(base.sources.map((x) => [x.id, x])), claimIds = new Set(base.claims.map((c) => c.id)), alias = { ...(base.idAliases || {}) };
  for (const L of layers) {
    if (!L || L.format !== LAYER_FORMAT) throw new MixError('BAD_LAYER', 'not a knowledge layer');
    for (const x of L.sources || []) sources.set(x.id, { ...(sources.get(x.id) || { origin: 'layer' }), ...Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null && v !== undefined)) });
    for (const pl of L.places || []) if (!base.places.some((q) => q.id === pl.id)) base.places.push(clone(pl));
    for (const [k, v] of Object.entries(L.predicates || {})) base.predicates[k] = v;
    for (const p of L.plants || []) {
      const { aliasesAdd, ...patch } = p, have = plants.get(p.id), set = Object.fromEntries(Object.entries(patch).filter(([k, v]) => v !== null && v !== undefined && k !== 'id'));
      // a patch that only annotates a plant (its common names, photo references) adds to it and promotes nothing
      if (have && Object.keys(set).every((k) => ANNOTATION.has(k))) { plants.set(p.id, { ...have, ...Object.fromEntries(Object.entries(set).filter(([k]) => k !== 'commonNames' || !(have.commonNames || []).length)) }); continue; }
      if (have) plants.set(p.id, { ...have, ...set, aliases: [...(have.aliases || []), ...(aliasesAdd || []).filter((a) => !(have.aliases || []).includes(a))], status: have.status === 'candidate' ? 'established' : have.status, profile: ['candidate', 'recipe_only', 'other'].includes(have.profile) ? 'regional_supplement' : have.profile, promotedFrom: have.profile, promotedBy: L.id });
      else plants.set(p.id, { ...DEFAULT_PLANT, layer: L.title || L.id, ...set, id: p.id, aliases: [...(set.aliases || []), ...(aliasesAdd || [])] });
    }
    // a candidate NAME of the seed that a layer plant carries as its own name or alias is the same plant
    for (const p of L.plants || []) { const q = plants.get(p.id), names = new Set([q.name, q.scientificName && !q.cultivar ? q.scientificName : null, ...(q.aliases || [])].filter(Boolean).map(norm));
      for (const c of [...plants.values()]) if (c.id !== q.id && c.status === 'candidate' && c.profile === 'candidate' && names.has(norm(c.name))) { alias[c.id] = q.id; q.mergedIds = [...(q.mergedIds || []), c.id]; q.aliases = [...q.aliases, ...(c.aliases || []).filter((a) => !q.aliases.includes(a))]; plants.delete(c.id); } }
    // A layer may also bring RECORDED CASES: planting plans that were made somewhere (recipes), and which planting system each is a
    // case of (cases). A case says the plants were used together there. It adds no fact about a plant, so it changes no revision.
    for (const r of L.recipes || []) { if (base.recipes.some((q) => q.id === r.id)) throw new MixError('BAD_LAYER', `layer ${L.id}: recipe id ${r.id} already exists`);
      for (const m of r.members || []) if (!plants.has(alias[m.plantId] || m.plantId)) throw new MixError('BAD_LAYER', `layer ${L.id}: recipe ${r.id} names unknown plant ${m.plantId}`);
      base.recipes.push({ ...clone(r), origin: 'layer', layer: L.title || L.id }); }
    for (const [sys, ids] of Object.entries(L.cases || {})) { for (const id of ids) if (!base.recipes.some((q) => q.id === id)) throw new MixError('BAD_LAYER', `layer ${L.id}: case ${id} is not a recipe`);
      base.cases = { ...(base.cases || {}), [sys]: [...((base.cases || {})[sys] || []), ...ids.filter((id) => !((base.cases || {})[sys] || []).includes(id))] }; }
    for (const c of L.claims || []) { if (claimIds.has(c.id)) throw new MixError('BAD_LAYER', `layer ${L.id}: claim id ${c.id} already exists`); if (!plants.has(c.subject)) throw new MixError('BAD_LAYER', `layer ${L.id}: claim on unknown plant ${c.subject}`); if (!sources.has(c.source.id)) throw new MixError('BAD_LAYER', `layer ${L.id}: claim with unknown source ${c.source.id}`); claimIds.add(c.id); base.claims.push(clone(c)); }
  }
  const fix = (id) => alias[id] || id;
  for (const c of base.claims) { if (alias[c.subject]) c.legacySubject = c.subject; c.subject = fix(c.subject); c.subjects = (c.subjects || [c.subject]).map(fix); c.objects = (c.objects || []).map(fix); }
  for (const r of base.relations) { r.a = fix(r.a); r.b = fix(r.b); } for (const r of base.recipes) for (const m of r.members) m.plantId = fix(m.plantId);
  base.plants = [...plants.values()].sort((a, b) => a.id.localeCompare(b.id)); base.sources = [...sources.values()].sort((a, b) => a.id.localeCompare(b.id)); base.claims.sort((a, b) => a.id.localeCompare(b.id)); base.idAliases = alias;
  base.meta = { ...base.meta, publicRevision: seed.meta.knowledgeRevision, layers: layers.map((L) => ({ id: L.id, title: L.title || L.id, revision: L.revision, visibility: L.visibility || 'public', plants: (L.plants || []).length, claims: (L.claims || []).length, recipes: (L.recipes || []).length, ...(displayOnly(L) ? { displayOnly: true } : {}) })), knowledgeRevision: seed.meta.knowledgeRevision + layers.filter((L) => !annotationOnly(L) && !displayOnly(L)).map((L) => '+' + L.revision).join('') };      // names, photo links and display records change no fact a design was checked against
  return base;
}
// Read the layer list and every layer file that is there. A layer marked optional that cannot be read is reported, not an error.
export async function loadLayers(url = '/data/knowledge/layers.json', { fetchImpl = null } = {}) {
  const f = fetchImpl || fetch.bind(globalThis), out = { layers: [], missing: [], listed: [] }; let r = null;
  try { r = await f(url); } catch { return out; } if (!r.ok) return out;
  const doc = await r.json(); if (doc.format !== LAYERS_FORMAT) throw new MixError('BAD_LAYER', 'not a knowledge layer list');
  const dir = url.slice(0, url.lastIndexOf('/') + 1);
  // every layer file is requested at once; they are then taken in the list's order, so the result is the same as reading them one by one
  const list = doc.layers || [], got = await Promise.all(list.map(async (e) => { let x = null; try { x = await f(dir + e.path); } catch { x = null; } return x && x.ok ? { j: await x.json() } : {}; }));
  list.forEach((e, i) => { out.listed.push(e.id);
    if (got[i].j) out.layers.push(got[i].j); else if (e.optional) out.missing.push({ id: e.id, path: e.path, why: e.why || null }); else throw new MixError('NO_LAYER', `knowledge layer ${e.id} could not be read: ${e.path}`); });
  return out;
}

function freeze(o) { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const k of Object.keys(o)) freeze(o[k]); } return o; }

export class KnowledgeStore {
  constructor(seed, { storage = null, storageKey = 'planting-intelligence.knowledge.delta', clock = null } = {}) {
    if (!seed || seed.format !== SEED_FORMAT) throw new MixError('BAD_SEED', 'not a knowledge seed');
    this.seed = freeze(seed); this.seedRevision = seed.meta.knowledgeRevision; this.seedMark = mark(seed); this.layers = seed.meta.layers || []; this.layersMissing = [];
    this.storage = storage; this.storageKey = storageKey; this._clock = clock;
    this.events = []; this.redoStack = []; this.seq = 0; this.listeners = new Set();
    this._index();
  }
  // the public seed, plus whatever optional layers are present beside it (layers.json in the same folder)
  static async load(url = '/data/knowledge/seed.json', opts = {}) {
    // the seed, the public layers and a space's own layers are requested together; a missing seed is still the first error reported
    const f = opts.fetchImpl || fetch.bind(globalThis), quiet = (p) => (p && p.catch(() => {}), p);
    const pL = quiet(opts.layers === false ? Promise.resolve({ layers: [], missing: [] }) : loadLayers(opts.layersUrl || url.slice(0, url.lastIndexOf('/') + 1) + 'layers.json', { fetchImpl: opts.fetchImpl || null }));
    // RELEASE 1.0 · a seeded project space (the UBC Main Mall Example) may list layers of its own, read after the public ones and
    // for that space only: the knowledge it was designed with. The Tool's own list is not changed by it.
    const pX = quiet(opts.extraLayers && opts.layers !== false ? loadLayers(opts.extraLayers, { fetchImpl: opts.fetchImpl || null }) : null);
    const r = await f(url); if (!r.ok) throw new MixError('NO_SEED', 'knowledge seed could not be read: ' + url);
    const seed = await r.json(), L = await pL;
    if (pX) { const X = await pX; L.layers.push(...X.layers); L.missing.push(...X.missing); }
    const st = new KnowledgeStore(composeKnowledge(seed, L.layers), opts); st.layersMissing = L.missing; return st;
  }
  now() { return this._clock ? this._clock() : new Date().toISOString(); }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit(what) { for (const fn of this.listeners) fn(what); }
  // seed revision + how many events are live + a mark of their content: two stores with the same revision answer the same
  get revision() { return this.events.length ? `${this.seedRevision}+${this.events.length}e:${fnv(stable(this.events.map((e) => [e.id, e.type, mark(e)])))}` : this.seedRevision; }
  seedUntouched() { return mark(this.seed) === this.seedMark; }

  // ---- effective state ------------------------------------------------------------------------------------------------------
  _index() {
    const S = this.seed, flat = [];
    const walk = (list) => { for (const e of list) if (e.type === 'batch') walk(e.events); else flat.push(e); };
    walk(this.events);
    this.excluded = new Map(); this.accepted = new Set();
    for (const e of flat) { if (e.type === 'exclude') this.excluded.set(e.target, e.reason || null); if (e.type === 'include') this.excluded.delete(e.target); if (e.type === 'accept_claim') this.accepted.add(e.target); }
    this.idAliases = S.idAliases || {};
    this.plantList = [...S.plants, ...flat.filter((e) => e.type === 'add_plant').map((e) => e.plant)];
    const notes = flat.filter((e) => e.type === 'annotate_plant'); if (notes.length) { const at = new Map(this.plantList.map((p, i) => [p.id, i]));
      for (const a of notes) { const i = at.get(a.target); if (i === undefined || this.plantList[i].origin !== 'user') continue; this.plantList[i] = { ...annotated(this.plantList[i], a.set), annotatedBy: [...(this.plantList[i].annotatedBy || []), { event: a.id, fields: Object.keys(a.set), from: a.from || null }] }; } }
    this.claimList = [...S.claims, ...flat.filter((e) => e.type === 'add_claim' || e.type === 'add_observation').map((e) => e.claim)];
    this.relationList = [...S.relations, ...flat.filter((e) => e.type === 'add_relation').map((e) => e.relation)];
    this.sourceList = [...S.sources, ...flat.filter((e) => e.type === 'add_source').map((e) => e.source)];
    this.recipeList = [...S.recipes, ...flat.filter((e) => e.type === 'add_recipe').map((e) => e.recipe)];
    this.preferenceList = flat.filter((e) => e.type === 'add_preference').map((e) => e.preference);
    this.plantsById = new Map(this.plantList.map((p) => [p.id, p])); this.claimsById = new Map(this.claimList.map((c) => [c.id, c]));
    this.sourcesById = new Map(this.sourceList.map((s) => [s.id, s])); this.places = new Map(S.places.map((p) => [p.id, p]));
    this.bySubject = new Map(); for (const c of this.claimList) for (const s of c.subjects || [c.subject]) (this.bySubject.get(s) || this.bySubject.set(s, []).get(s)).push(c);
    // Three name indexes, kept apart so that a species name never lands on one of its cultivars (R1, finding A1):
    //   own      the entity's own full name ("Acer palmatum"; "Calamagrostis × acutiflora 'Karl Foerster'")
    //   species  the botanical name of an entity of species rank
    //   other    aliases and common names
    //   cultivarsOf  botanical name -> the cultivar entities that carry it
    const put = (map, n, id) => { const k = norm(n); if (k) (map.get(k) || map.set(k, new Set()).get(k)).add(id); };
    this.names = { own: new Map(), species: new Map(), other: new Map(), cultivarsOf: new Map() };
    for (const p of this.plantList) { const cv = p.taxonRank === 'cultivar' || !!p.cultivar; put(this.names.own, p.name, p.id); if (p.scientificName) put(cv ? this.names.cultivarsOf : this.names.species, p.scientificName, p.id); for (const n of [...(p.commonNames || []), ...(p.aliases || [])]) put(this.names.other, n, p.id); }
    this._facts = new Map();   // cache of facts.js, dropped with every change
  }
  plant(id) { return this.plantsById.get(id) || this.plantsById.get(this.idAliases[id]) || null; }
  plantId(id) { return this.plantsById.has(id) ? id : this.idAliases[id] && this.plantsById.has(this.idAliases[id]) ? this.idAliases[id] : null; }
  plants() { return this.plantList; }
  claim(id) { return this.claimsById.get(id) || null; }
  isActive(c) { return !!c && c.active !== false && !this.excluded.has(c.id); }
  // A statement made by a model (now, or by the earlier model whose placeholders the old base kept under the source "model")
  // is PENDING: it is stored and shown, and nothing is computed from it, until the user accepts it. Accepting is not verifying.
  isPending(c) { return !!c && (c.proposedBy === 'model' || (c.source && c.source.id === 'model')) && !this.accepted.has(c.id); }
  isUsable(c) { return this.isActive(c) && !this.isPending(c); }
  statusOf(c) { return !c ? null : this.accepted.has(c.id) ? 'user_accepted_unverified' : c.evidenceStatus; }
  claimsOf(plantId, { field = null, activeOnly = true, includePending = false } = {}) { return (this.bySubject.get(plantId) || []).filter((c) => (!field || c.field === field) && (!activeOnly || this.isActive(c)) && (includePending || !this.isPending(c))); }
  pendingClaims(plantId = null) { return this.claimList.filter((c) => this.isActive(c) && this.isPending(c) && (!plantId || (c.subjects || [c.subject]).includes(plantId))); }
  // composition knowledge: every role of every recorded structure as one retrievable item, so that roles can be searched and
  // recombined instead of taken as four fixed menus. `criteria` is this project's reading and only an aid.
  compositionKnowledge({ text = null } = {}) {
    const items = this.seed.structures.flatMap((st) => st.roles.map((r) => ({ id: `${st.id}#${r.id}`, kind: 'role', name: r.name, structureId: st.id, structureName: st.name, pattern: st.pattern, source: st.source, basis: r.basis, criteria: { ...(st.allRoles || {}), ...r.fill }, context: st.context || null, proportions: null, note: 'a role name from recorded composition knowledge; using it in a mix is a design proposal, and no proportion is recorded for it' })));
    const structures = this.seed.structures.map((st) => ({ id: st.id, kind: 'structure', name: st.name, pattern: st.pattern, source: st.source, roleIds: st.roles.map((r) => `${st.id}#${r.id}`), context: st.context || null, note: st.note || null }));
    const recipes = this.recipeList.map((r) => ({ id: r.id, kind: r.kind, name: r.name, place: r.place, roles: r.roles.map((x) => x.name), members: r.members.length, proportions: r.proportions || null }));
    if (!text) return { roles: items, structures, recipes };
    const words = norm(text).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w)), hit = (x) => words.some((w) => norm([x.name, x.structureName, x.basis, JSON.stringify(x.criteria || '')].join(' ')).includes(w));
    return { roles: items.filter(hit), structures: structures.filter(hit), recipes: recipes.filter(hit), words };
  }
  source(id) { return this.sourcesById.get(id) || null; }
  place(id) { return this.places.get(id) || null; }
  get structures() { return this.seed.structures; }
  get recipes() { return this.recipeList; }
  // which recorded recipes a knowledge layer names as cases of a planting system: { systemId: [recipeId] }. The public seed names none here
  // (its own cases are in data/knowledge/system_directions.json); casesFor() puts the two together, the layer's cases last.
  get cases() { return this.seed.cases || {}; }
  casesFor(doc) { const out = { ...((doc && doc.cases) || {}) }; for (const [k, v] of Object.entries(this.cases)) out[k] = [...(out[k] || []), ...v.filter((id) => !(out[k] || []).includes(id))]; return out; }
  structure(id) { return this.seed.structures.find((s) => s.id === id) || null; }
  relationsAmong(ids, { activeOnly = true } = {}) { const set = new Set(ids); return this.relationList.filter((r) => set.has(r.a) && set.has(r.b) && (!activeOnly || (r.active !== false && !this.excluded.has(r.id)))); }
  relationsOf(id, { activeOnly = true } = {}) { return this.relationList.filter((r) => (r.a === id || r.b === id) && (!activeOnly || (r.active !== false && !this.excluded.has(r.id)))); }
  observations(plantId = null) { return this.claimList.filter((c) => c.origin === 'user' && c.knowledgeKind === 'observation' && this.isActive(c) && (!plantId || (c.subjects || [c.subject]).includes(plantId))); }
  preferences({ scope = null, projectId = null, mixId = null } = {}) { return this.preferenceList.filter((p) => (!scope || p.scope === scope) && (!projectId || !p.projectId || p.projectId === projectId) && (!mixId || !p.mixId || p.mixId === mixId)); }
  // the content mark of one claim: a mix pins it, so a later change of the claim is visible
  claimRev(id) { const c = this.claim(id); return c ? mark({ v: c.value, s: c.statement, p: c.place, a: this.isActive(c), src: c.source && c.source.id }) : null; }
  // plants an event (or a batch) writes about: the members to refresh after it
  static plantsTouched(e) { const out = new Set(), walk = (x) => { if (x.type === 'batch') x.events.forEach(walk); else if (x.claim) (x.claim.subjects || [x.claim.subject]).forEach((p) => out.add(p)); else if (x.plant) out.add(x.plant.id); }; walk(e); return [...out]; }

  // A name -> an entity, without guessing (R1, finding A1).
  //   1. the name is an entity's own full name                       -> that entity (a cultivar's full name names the cultivar)
  //   2. it is the botanical name of an entity of species rank       -> the species; its cultivars are listed as `related`
  //   3. it is an alias or a common name of exactly one entity, or of
  //      one species and only cultivars of that same species         -> that entity / that species
  //   4. it is the botanical name that only cultivar entities carry   -> ambiguous (reason species_not_held): a selection is not
  //      the species; choose one, or add the species as a new plant
  //   5. several unrelated entities                                   -> ambiguous, with the candidates
  resolve(name) {
    const k = norm(name); if (!k) return { status: 'unknown', name, matches: [] };
    const N = this.names, get = (m) => [...(m.get(k) || [])], cultivars = get(N.cultivarsOf);
    const startsWith = this.plantList.filter((p) => k.split(' ').length >= 2 && norm(p.name).startsWith(k + ' ')).map((p) => p.id);
    const one = (id, how, related = []) => { const p = this.plant(id), weak = p.status === 'candidate' || p.status === 'provisional' || p.status === 'placeholder' || p.taxonRank === 'genus_or_unresolved';
      return { status: weak ? 'candidate' : 'known', name, plant: p, matches: [id], how, related: [...new Set([...related, ...startsWith])].filter((x) => x !== id), note: weak ? `known only as ${p.status === 'provisional' ? 'a name added by the user' : p.taxonRank === 'genus_or_unresolved' ? 'a genus or an unresolved name' : 'a candidate name'}; little or nothing is recorded about it` : null }; };
    const many = (ids, reason, note) => ({ status: 'ambiguous', name, matches: ids, reason, related: startsWith.filter((x) => !ids.includes(x)), note, canAdd: reason === 'species_not_held' });
    const own = get(N.own); if (own.length === 1) return one(own[0], 'own_name', cultivars); if (own.length > 1) return many(own, 'several_entities', 'this name stands for more than one entity; choose one');
    const species = get(N.species); if (species.length === 1) return one(species[0], 'species_name', cultivars); if (species.length > 1) return many(species, 'several_entities', 'this name stands for more than one entity; choose one');
    const other = get(N.other);
    if (other.length === 1) return one(other[0], 'alias_or_common_name');
    if (other.length > 1) { const sp = other.filter((id) => { const p = this.plant(id); return !(p.taxonRank === 'cultivar' || p.cultivar); });
      if (sp.length === 1) { const s0 = this.plant(sp[0]), sci = norm(s0.scientificName || s0.name); if (other.every((id) => id === sp[0] || norm(this.plant(id).scientificName) === sci)) return one(sp[0], 'alias_or_common_name', other); }
      return many(other, 'several_entities', 'this name stands for more than one entity; choose one'); }
    if (cultivars.length) return many(cultivars, 'species_not_held', 'no entity is held for the species itself; these selections of it are separate entities. Choose one, or add the species as a new plant');
    return { status: 'unknown', name, matches: [], related: startsWith, note: startsWith.length ? 'no entity of exactly this name; cultivars or selections of it exist and are separate entities' : 'not in the knowledge base' };
  }
  // Literal word search over names and active claims. Discovery only: a hit says where the words occur, not that a plant is good.
  search(text, { fields = null, limit = 200 } = {}) {
    const words = norm(text).split(/[^a-z0-9一-鿿]+/).filter((w) => w.length >= 3 && !STOP.has(w)); if (!words.length) return { words, hits: [] };
    const hits = new Map(), add = (pid, w, where, cid) => { const h = hits.get(pid) || hits.set(pid, { plantId: pid, words: new Set(), claimIds: new Set(), where: new Set() }).get(pid); h.words.add(w); h.where.add(where); if (cid) h.claimIds.add(cid); };
    const has = (hay, w) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(hay);
    for (const p of this.plantList) { const hay = norm([p.name, p.scientificName, ...(p.commonNames || []), ...(p.aliases || []), p.growthForm].filter(Boolean).join(' | ')); for (const w of words) if (has(hay, w)) add(p.id, w, 'name'); }
    for (const c of this.claimList) { if (!this.isActive(c) || !c.subject || !this.plantsById.has(c.subject) || (fields && !fields.includes(c.field))) continue; const v = c.value || {}, hay = norm([c.statement, JSON.stringify(v.value_label || ''), typeof v.data === 'string' ? v.data : JSON.stringify(v.data || '')].join(' | ')); for (const w of words) if (has(hay, w)) add(c.subject, w, 'claim', c.id); }
    return { words, hits: [...hits.values()].map((h) => ({ plantId: h.plantId, words: [...h.words], claimIds: [...h.claimIds], where: [...h.where] })).sort((a, b) => b.words.length - a.words.length || a.plantId.localeCompare(b.plantId)).slice(0, limit) };
  }

  // ---- the delta ------------------------------------------------------------------------------------------------------------
  // Check one event against the effective state and return it completed (ids, origin, defaults). Throws MixError; writes nothing.
  _normal(e, ids = null) {
    if (!e || !EVENT_TYPES.includes(e.type)) throw new MixError('BAD_EVENT', `unknown knowledge event ${e && e.type}`);
    const taken = ids || { plants: new Set(this.plantsById.keys()), claims: new Set(this.claimsById.keys()), sources: new Set(this.sourcesById.keys()), relations: new Set(this.relationList.map((r) => r.id)), recipes: new Set(this.recipeList.map((r) => r.id)) };
    const text = (v, what, max = 600) => { const s = String(v ?? '').trim(); if (!s) throw new MixError('BAD_EVENT', `${what} is empty`); if (s.length > max) throw new MixError('BAD_EVENT', `${what} is too long`); return s; };
    const out = { type: e.type, label: e.label ? String(e.label).slice(0, 120) : undefined, turnId: e.turnId || undefined };
    if (e.type === 'batch') { if (!Array.isArray(e.events) || !e.events.length) throw new MixError('BAD_EVENT', 'an empty batch'); out.events = e.events.map((x) => { if (x.type === 'batch') throw new MixError('BAD_EVENT', 'batches do not nest'); return this._normal(x, taken); }); return out; }
    if (e.type === 'add_plant') {
      const p = e.plant || {}, name = text(p.name, 'the plant name', 120), res = (ids && ids.names && ids.names.has(norm(name))) ? { status: 'known', matches: [ids.names.get(norm(name))] } : this.resolve(name);
      if (res.status !== 'unknown' && res.reason !== 'species_not_held') throw new MixError('ALREADY_KNOWN', `"${name}" is already in the knowledge base as ${res.matches.join(', ')}`, res);
      const id = 'my:' + slug(name); if (taken.plants.has(id)) throw new MixError('DUPLICATE', `a plant with id ${id} exists`);
      taken.plants.add(id); (taken.names || (taken.names = new Map())).set(norm(name), id);
      out.plant = { id, name, scientificName: p.scientificName ? String(p.scientificName).trim() : null, cultivar: p.cultivar || null, taxonRank: p.taxonRank || 'unreviewed', commonNames: (p.commonNames || []).map(String), aliases: (p.aliases || []).map(String), family: null,
        growthForm: p.growthForm || null, growthFormBasis: p.growthForm ? 'stated by the user' : null, originStatus: null, originStatusBasis: null, cultivarOf: null, status: 'provisional', profile: 'user_provisional', layer: 'personal', origin: 'user',
        note: 'added by name by the user; identity not reviewed; nothing is known about it unless a claim says so', legacyRef: null };
      return out;
    }
    if (e.type === 'add_source') { const s = e.source || {}, id = text(s.id, 'the source id', 80); if (taken.sources.has(id)) throw new MixError('DUPLICATE', `source ${id} exists`); taken.sources.add(id); out.source = { id, title: text(s.title, 'the source title', 300), url: s.url || null, licence: s.licence || null, type: s.type || 'user_cited', accessed: s.accessed || null, origin: 'user' }; return out; }
    if (e.type === 'add_claim' || e.type === 'add_observation') {
      const c = e.claim || {}, obs = e.type === 'add_observation', subjects = c.subjects || (c.subject ? [c.subject] : []);
      if (!subjects.length) throw new MixError('NO_PLANT', 'a claim or observation needs a plant');
      for (const s of subjects) if (!taken.plants.has(s)) throw new MixError('NO_PLANT', `no plant ${s} in the knowledge base`);
      const byModel = c.proposedBy === 'model'; if (byModel && obs) throw new MixError('BAD_EVENT', 'an observation is the user\'s own; a model cannot report one');
      const srcId = (c.source && c.source.id) || (byModel ? 'model' : 'me'); if (srcId !== 'me' && srcId !== 'model' && !taken.sources.has(srcId)) throw new MixError('NO_SOURCE', `no source ${srcId}; add the source first or report it as your own observation`);
      if (c.evidenceStatus === 'verified' || c.verified) throw new MixError('BAD_EVENT', 'a claim cannot be entered as verified: verification is a review of the source, not a field to fill in');
      if (c.place && !this.places.has(c.place)) throw new MixError('NO_PLACE', `no place ${c.place}`);
      const field = obs ? 'observation' : text(c.field, 'the field', 60), statement = text(c.statement, obs ? 'the observation' : 'the statement');
      const scope = (c.context && c.context.scope) || (obs ? 'personal' : 'source');
      let id = c.id || `my:${obs ? 'obs' : 'claim'}:${subjects[0].replace(/^my:/, '')}:${field}:${fnv(statement + '|' + stable(c.value ?? null))}`; if (taken.claims.has(id)) throw new MixError('DUPLICATE', `this ${obs ? 'observation' : 'claim'} is already recorded (${id})`);
      taken.claims.add(id);
      out.claim = { id, subject: subjects[0], subjects, objects: [], field, value: c.value === undefined ? (obs ? { kind: 'text', data: statement } : null) : clone(c.value), statement, place: c.place || null,
        context: { text: (c.context && c.context.text) || null, time: (c.context && c.context.time) || [], conditions: (c.context && c.context.conditions) || [], cultivar: (c.context && c.context.cultivar) || null, scope },
        source: { id: srcId, type: srcId === 'me' ? 'user_reported' : srcId === 'model' ? 'model_statement' : (c.source.type || (byModel ? 'model_cited' : 'user_cited')), url: (c.source && c.source.url) || null, accessed: (c.source && c.source.accessed) || null, locator: (c.source && c.source.locator) || null, also: [] },
        evidenceStatus: byModel ? (srcId === 'model' ? 'model_unsourced' : 'model_cited_unverified') : srcId === 'me' ? 'user_reported' : 'user_cited_unverified', proposedBy: byModel ? 'model' : 'user', neededFor: c.neededFor ? clone(c.neededFor) : undefined, active: true, knowledgeKind: obs ? 'observation' : (c.knowledgeKind || 'attribute'), confidence: null, origin: 'user', layer: 'personal', legacyRef: null,
        original: c.original ? String(c.original).slice(0, 2000) : undefined, extraction: c.extraction ? clone(c.extraction) : undefined, mixRef: c.mixRef || undefined };
      return out;
    }
    if (e.type === 'add_preference') {
      const p = e.preference || {}; if (p.consent !== true) throw new MixError('NEEDS_CONSENT', 'a preference is kept only when the user asks for it to be remembered (consent: true)');
      if (!PREFERENCE_SCOPES.includes(p.scope)) throw new MixError('BAD_EVENT', 'a preference needs a scope: personal, project or mix');
      if (!['prefer', 'require', 'exclude'].includes(p.kind)) throw new MixError('BAD_EVENT', 'a preference is prefer, require or exclude');
      for (const s of p.plantIds || []) if (!taken.plants.has(s)) throw new MixError('NO_PLANT', `no plant ${s} in the knowledge base`);
      out.preference = { id: p.id || 'my:pref:' + fnv(stable([p.text, p.scope, p.kind, p.query || null])), text: text(p.text, 'the preference'), kind: p.kind, scope: p.scope, projectId: p.projectId || null, mixId: p.mixId || null, query: p.query ? clone(p.query) : null, plantIds: p.plantIds || [], consent: true, statedBy: 'user', origin: 'user' };
      if (this.preferenceList.some((q) => q.id === out.preference.id)) throw new MixError('DUPLICATE', 'this preference is already remembered');
      return out;
    }
    if (e.type === 'add_relation') {
      const r = e.relation || {}; for (const s of [r.a, r.b]) if (!taken.plants.has(s)) throw new MixError('NO_PLANT', `no plant ${s} in the knowledge base`);
      const statement = text(r.statement, 'the relation statement'), id = r.id || `my:rel:${fnv(stable([r.a, r.b, r.type, statement]))}`; if (taken.relations.has(id)) throw new MixError('DUPLICATE', 'this relation is already recorded'); taken.relations.add(id);
      out.relation = { id, type: text(r.type, 'the relation type', 60), a: r.a, b: r.b, direction: r.direction || 'mutual', statement, place: r.place || null, contextText: r.contextText || null, source: { id: 'me', type: 'user_reported', url: null, accessed: null }, evidenceStatus: 'user_reported', active: true, basis: 'recorded', origin: 'user', legacyRef: null }; return out;
    }
    if (e.type === 'add_recipe') {
      const r = e.recipe || {}, name = text(r.name, 'the recipe name', 120), id = r.id || 'my:recipe:' + slug(name); if (taken.recipes.has(id)) throw new MixError('DUPLICATE', `recipe ${id} exists`);
      if (!Array.isArray(r.members) || !r.members.length) throw new MixError('BAD_EVENT', 'a recipe needs members'); for (const m of r.members) if (!taken.plants.has(m.plantId)) throw new MixError('NO_PLANT', `no plant ${m.plantId} in the knowledge base`);
      taken.recipes.add(id); const roles = [...new Set(r.members.map((m) => m.role).filter(Boolean))];
      out.recipe = { id, name, kind: 'personal_recipe', place: r.place || null, version: null, style: null, sourceIds: ['me'], roles: roles.map((n) => ({ id: `${id}:${slug(n)}`, name: n, kind: 'design_role', note: 'role given in the mix this recipe was saved from' })), members: r.members.map((m) => ({ plantId: m.plantId, roleId: m.role ? `${id}:${slug(m.role)}` : null, weight: m.weight ?? null })), proportions: r.proportions || null, fromMix: r.fromMix || null, note: r.note || 'A mix the user chose to keep as a personal recipe. It records what they composed, not that it performed.', origin: 'user' }; return out;
    }
    if (e.type === 'annotate_plant') { const t = String(e.target || ''), p = this.plantsById.get(t); if (!p && !taken.plants.has(t)) throw new MixError('NO_TARGET', `no plant ${t}`);
      if (p && p.origin !== 'user') throw new MixError('BAD_EVENT', `${t} is not a plant the user added: a plant of the knowledge base is not annotated by an import`);
      const set = {}; for (const [k, v] of Object.entries(e.set || {})) { if (!ANNOTATE_FIELDS.includes(k)) throw new MixError('BAD_EVENT', `annotate_plant cannot set ${k}`); set[k] = Array.isArray(v) ? v.map((x) => String(x).slice(0, 120)) : v === null ? null : String(v).slice(0, 120); }
      if (!Object.keys(set).length) throw new MixError('BAD_EVENT', 'nothing to annotate');
      out.target = t; out.set = set; out.from = e.from ? String(e.from).slice(0, 300) : null; out.note = 'fills what was not recorded and adds names; nothing recorded is overwritten'; return out; }
    if (e.type === 'accept_claim') { const t = String(e.target || ''), c = this.claimsById.get(t); if (!c && !taken.claims.has(t)) throw new MixError('NO_TARGET', `no claim ${t}`); if (c && !this.isPending(c)) throw new MixError('NO_TARGET', `${t} is not a pending model statement`); out.target = t; out.note = 'accepted by the user to work with; not verified'; return out; }
    // exclude / include: the user's own view of one record; the source record is not changed and not declared wrong
    const t = String(e.target || ''); if (!this.claimsById.has(t) && !this.relationList.some((r) => r.id === t)) throw new MixError('NO_TARGET', `no record ${t}`);
    if (e.type === 'include' && !this.excluded.has(t)) throw new MixError('NO_TARGET', `${t} is not excluded`);
    out.target = t; if (e.type === 'exclude') out.reason = e.reason ? String(e.reason).slice(0, 300) : null; return out;
  }
  // What an event would do, without doing it.
  preview(e) { try { const n = this._normal(e); return { ok: true, event: n, effect: describeEvent(n), errors: [] }; } catch (x) { if (!(x instanceof MixError)) throw x; return { ok: false, event: null, effect: null, errors: [{ code: x.code, message: x.message }] }; } }
  apply(e) { const n = this._normal(e); n.id = 'ke.' + String(++this.seq).padStart(4, '0'); n.at = this.now(); this.events.push(n); this.redoStack.length = 0; this._index(); this._emit({ type: 'apply', event: n }); return n; }
  undo() { const e = this.events.pop(); if (!e) return null; this.redoStack.push(e); this._index(); this._emit({ type: 'undo', event: e }); return e; }
  redo() { const e = this.redoStack.pop(); if (!e) return null; this.events.push(e); this._index(); this._emit({ type: 'redo', event: e }); return e; }

  // ---- files and local persistence ------------------------------------------------------------------------------------------
  export() { return { format: DELTA_FORMAT, version: DELTA_VERSION, exportedAt: this.now(), seedRevision: this.seedRevision, revision: this.revision, note: 'The additions of one user in one browser. The seed is not in this file and was not changed.', events: clone(this.events) }; }
  // Replace or extend the delta from a file. Every event is checked in order on a scratch copy first: all of it is taken, or none.
  // MERGE (2026-12-09) is incremental: what is already here is not taken twice, and what is new joins it.
  //   the same event (id and content)                       -> left out
  //   a plant this store holds under the same id, added by the user, whose identity agrees (name, scientific name, cultivar,
  //   rank)                                                 -> REUSED, not added again; what the file records and this store does
  //                                                            not (a growth form, a common name) is added as annotate_plant;
  //                                                            a different recorded value is reported as a conflict, not applied
  //   a plant name that stands here for another entity, for several, or for a plant of the knowledge base
  //                                                         -> the import is REFUSED (IDENTITY_AMBIGUOUS): never merged by name
  //   a claim, source, relation or recipe already held (same id, same content) -> left out; same id, other content -> the one here is
  //                                                            kept and the difference reported
  //   a claim on the same plant and field with another value or source -> kept BESIDE the one here, with its own source and status
  //   an acceptance of a statement already accepted, an exclusion already in force -> left out
  //   an event whose id is taken here by another event       -> renumbered; its id in the file is kept as importedId
  import(doc, { mode = 'replace', from = null } = {}) { return this.adoptImport(this.previewImport(doc, { mode, from })); }
  // the import on a scratch copy: -> { store (the scratch), report }. Nothing here is changed; throws MixError if any event fails.
  previewImport(doc, { mode = 'replace', from = null } = {}) {
    if (!doc || doc.format !== DELTA_FORMAT) throw new MixError('BAD_FILE', 'not a knowledge delta file'); if (!Array.isArray(doc.events)) throw new MixError('BAD_FILE', 'the file has no events');
    const scratch = new KnowledgeStore(this.seed, { clock: this._clock }); if (mode === 'merge') for (const e of this.events) scratch._take(e);
    const R = { mode, from, added: 0, reused: [], annotated: [], skipped: [], conflicts: [], renumbered: [], alsoRecorded: [] };
    for (const e of doc.events) {
      if (mode !== 'merge') { scratch._take(e); R.added++; continue; }
      if (scratch.events.some((x) => x.id === e.id && mark(x) === mark(e))) { R.skipped.push({ event: e.id, why: 'the same event is here' }); continue; }
      const list = e.type === 'batch' ? (e.events || []).flatMap((x) => scratch._reconcile(x, R, from)) : scratch._reconcile(e, R, from);
      if (!list.length) { R.skipped.push({ event: e.id, why: 'everything in it is here already' }); continue; }
      const ev = e.type === 'batch' ? { type: 'batch', label: e.label, turnId: e.turnId, events: list } : { ...list[0], label: e.label, turnId: e.turnId };
      ev.at = e.at; ev.id = e.id; if (!e.id || scratch.events.some((x) => x.id === e.id)) { ev.id = 'ke.' + String(Math.max(0, ...scratch.events.map((x) => Number(String(x.id).slice(3)) || 0)) + 1).padStart(4, '0'); if (e.id) { ev.importedId = e.id; R.renumbered.push({ from: e.id, to: ev.id }); } }
      if (from) ev.importedFrom = String(from).slice(0, 300);
      scratch._take(ev); R.added++;
    }
    return { store: scratch, report: R };
  }
  // take what previewImport prepared (its scratch is this store's state plus the file)
  adoptImport(P) {
    const scratch = P.store; this.events = scratch.events; this.seq = Math.max(this.seq, ...this.events.map((e) => Number(String(e.id).slice(3)) || 0), 0); this.redoStack.length = 0; this._index(); this._emit({ type: 'import', added: P.report.added });
    return { ...P.report, events: this.events.length, revision: this.revision, otherSeed: null };
  }
  // one event of a file, against what this (scratch) store holds now: -> the events to take for it (none, it, or an annotation)
  _reconcile(x, R, from) {
    const has = (list, id) => list.some((q) => q.id === id);
    if (x.type === 'add_plant') {
      const p = x.plant || {}, res = this.resolve(p.name); if (res.status === 'unknown' || res.reason === 'species_not_held') return [x];
      const fileId = p.id || 'my:' + slug(p.name), here = res.matches.length === 1 ? this.plant(res.matches[0]) : null;
      if (!here || here.id !== fileId || here.origin !== 'user' || !sameIdentity(here, p)) {
        const why = !here ? `the name stands here for ${res.matches.length} entities (${res.matches.join(', ')})` : here.origin !== 'user' ? `the name stands here for ${here.id}, a plant of the knowledge base, while the file adds it by name as ${fileId}` : here.id !== fileId ? `the name stands here for ${here.id}, the file adds ${fileId}` : `the plant ${here.id} is here with another identity (${[['scientific name', 'scientificName'], ['cultivar', 'cultivar'], ['rank', 'taxonRank']].filter(([, k]) => norm(here[k] || '') !== norm(p[k] || '')).map(([w, k]) => `${w} ${here[k] || 'none'} / ${p[k] || 'none'}`).join(', ') || 'name'})`;
        throw new MixError('IDENTITY_AMBIGUOUS', `"${p.name}" was not merged: ${why}. A plant is never merged by its name alone; nothing was imported. Resolve which plant it is first (rename it in one project, or keep the projects apart).`, { name: p.name, fileId, matches: res.matches }); }
      R.reused.push({ plantId: here.id, name: here.name }); const A = annotationOf(here, p);
      for (const c of A.conflicts) R.conflicts.push({ kind: 'plant_value', plantId: here.id, ...c, kept: 'here', note: 'the value recorded here is kept; the file\'s is reported, not applied' });
      if (!Object.keys(A.set).length) return [];
      R.annotated.push({ plantId: here.id, fields: Object.keys(A.set) }); return [{ type: 'annotate_plant', target: here.id, set: A.set, from }];
    }
    if (x.type === 'annotate_plant') { const here = this.plant(x.target); if (!here) return [x]; const A = annotationOf(here, annotated({}, x.set)); for (const c of A.conflicts) R.conflicts.push({ kind: 'plant_value', plantId: here.id, ...c, kept: 'here' }); if (!Object.keys(A.set).length) return []; R.annotated.push({ plantId: here.id, fields: Object.keys(A.set) }); return [{ ...x, set: A.set }]; }
    if (x.type === 'add_claim' || x.type === 'add_observation') {
      const c = x.claim || {}, h = c.id ? this.claim(c.id) : null;
      if (h) { const same = mark({ v: h.value, s: h.statement, src: h.source && h.source.id, st: h.evidenceStatus, sub: h.subjects }) === mark({ v: c.value, s: c.statement, src: c.source && c.source.id, st: c.evidenceStatus, sub: c.subjects });
        if (same) { R.skipped.push({ record: c.id, why: 'the same record is here' }); return []; } R.conflicts.push({ kind: 'record', id: c.id, kept: 'here', note: 'a record with this id and other content is here; the one here is kept' }); return []; }
      const subj = (c.subjects || [c.subject])[0], others = c.field ? this.claimsOf(subj, { field: c.field, includePending: true }).filter((q) => q.statement !== c.statement) : [];
      if (others.length) R.alsoRecorded.push({ plantId: subj, field: c.field, added: c.id || null, status: c.evidenceStatus || null, source: c.source && c.source.id, beside: others.map((q) => ({ id: q.id, status: this.statusOf(q), source: q.source && q.source.id })) });
      return [x];
    }
    if (x.type === 'add_source') { const h = this.source(x.source && x.source.id); if (!h) return [x]; if (h.title !== x.source.title || (h.url || null) !== (x.source.url || null)) R.conflicts.push({ kind: 'source', id: h.id, kept: 'here' }); else R.skipped.push({ record: h.id, why: 'the same source is here' }); return []; }
    if (x.type === 'add_relation' || x.type === 'add_recipe') { const o = x.relation || x.recipe || {}, list = x.type === 'add_relation' ? this.relationList : this.recipeList; if (!o.id || !has(list, o.id)) return [x]; R.skipped.push({ record: o.id, why: 'a record with this id is here' }); return []; }
    if (x.type === 'add_preference') { const p = x.preference || {}, id = p.id || 'my:pref:' + fnv(stable([p.text, p.scope, p.kind, p.query || null])); if (!has(this.preferenceList, id)) return [x]; R.skipped.push({ record: id, why: 'the same preference is remembered here' }); return []; }
    if (x.type === 'accept_claim') { const c = this.claim(x.target); if (this.accepted.has(x.target)) { R.skipped.push({ record: x.target, why: 'already accepted here' }); return []; } if (c && !this.isPending(c)) { R.skipped.push({ record: x.target, why: 'not a pending model statement here' }); return []; } return [x]; }
    if (x.type === 'exclude' && this.excluded.has(x.target)) { R.skipped.push({ record: x.target, why: 'already left out here' }); return []; }
    if (x.type === 'include' && !this.excluded.has(x.target)) { R.skipped.push({ record: x.target, why: 'not left out here' }); return []; }
    return [x];
  }
  _take(e) { const n = this._normal(e); n.id = e.id || 'ke.' + String(++this.seq).padStart(4, '0'); n.at = e.at || this.now(); if (e.importedId) n.importedId = e.importedId; if (e.importedFrom) n.importedFrom = e.importedFrom; if (this.events.some((x) => x.id === n.id)) throw new MixError('DUPLICATE', `event ${n.id} twice`); this.events.push(n); this._index(); }
  save() { if (!this.storage) return false; try { this.storage.setItem(this.storageKey, JSON.stringify(this.export())); return true; } catch { return false; } }
  load() { if (!this.storage) return false; let raw = null; try { raw = this.storage.getItem(this.storageKey); } catch { return false; } if (!raw) return false; this.import(JSON.parse(raw)); return true; }
  clearSaved() { if (this.storage) try { this.storage.removeItem(this.storageKey); } catch { /* storage not available */ } }
  // A workspace file of the earlier Knowledge Workspace page (gp-knowledge-workspace/1): plants and records the user added there.
  importLegacyWorkspace(doc) {
    if (!doc || doc.format !== 'gp-knowledge-workspace/1') throw new MixError('BAD_FILE', 'not a Knowledge Workspace file');
    const batch = [], skipped = [], flat = []; for (const e of doc.events || []) if (e.type === 'batch') flat.push(...(e.events || [])); else flat.push(e);
    const idMap = new Map();
    for (const e of flat) {
      if (e.type === 'add_entity' && e.entity && (e.entity.type === 'plant' || e.entity.type === 'cultivar')) { const r = this.resolve(e.entity.name); if (r.status === 'unknown') { batch.push({ type: 'add_plant', plant: { name: e.entity.name, scientificName: e.entity.scientificName || null } }); idMap.set(e.entity.id, 'my:' + slug(e.entity.name)); } else if (r.matches.length === 1) idMap.set(e.entity.id, r.matches[0]); else skipped.push({ id: e.entity.id, why: 'ambiguous name' }); }
      else if (e.type === 'add_record' && e.record) { const subj = (e.record.subjects || []).map((s) => idMap.get(s) || s); if (!subj.length) { skipped.push({ id: e.record.id, why: 'a note without a plant' }); continue; } batch.push({ type: 'add_observation', claim: { subjects: subj, statement: e.record.statement, place: (e.record.context || {}).place || null, context: { text: (e.record.context || {}).text || null, scope: 'personal' }, original: e.record.statement, extraction: { method: 'imported', from: 'gp-knowledge-workspace/1', kind: e.record.knowledgeKind || null } } }); }
      else skipped.push({ id: e.id, why: `event ${e.type} has no counterpart here` });
    }
    if (!batch.length) return { added: 0, skipped };
    const ok = []; for (const b of batch) { const p = this.preview(b); if (p.ok) { this.apply(b); ok.push(b); } else skipped.push({ id: (b.plant || b.claim || {}).name || (b.claim || {}).statement, why: p.errors[0].message }); }
    return { added: ok.length, skipped };
  }
}

export function describeEvent(e) {
  if (e.type === 'batch') return e.events.map(describeEvent).join(' · ');
  if (e.type === 'add_plant') return `adds the plant "${e.plant.name}" as a provisional name (nothing known about it)`;
  if (e.type === 'add_claim') return e.claim.proposedBy === 'model' ? `keeps a model statement on ${e.claim.subject}: ${e.claim.field} (${e.claim.evidenceStatus === 'model_unsourced' ? 'no source' : 'source named by the model, not checked'}); pending: nothing is computed from it until the user accepts it` : `adds a ${e.claim.source.id === 'me' ? 'user-reported' : 'cited, unverified'} claim on ${e.claim.subject}: ${e.claim.field}`;
  if (e.type === 'accept_claim') return `accepts the model statement ${e.target} to work with (still not verified)`;
  if (e.type === 'annotate_plant') return `adds to ${e.target} what was not recorded (${Object.keys(e.set).join(', ')}); nothing recorded is overwritten`;
  if (e.type === 'add_observation') return `records an observation from the user's own practice on ${e.claim.subjects.join(', ')} (${e.claim.context.scope}); not a fact about the species`;
  if (e.type === 'add_preference') return `remembers a ${e.preference.scope} preference (${e.preference.kind}): "${e.preference.text}"`;
  if (e.type === 'add_source') return `adds the source ${e.source.id}`;
  if (e.type === 'add_recipe') return `keeps "${e.recipe.name}" as a personal recipe (${e.recipe.members.length} plants)`;
  if (e.type === 'add_relation') return `records a user-reported relation ${e.relation.type} between ${e.relation.a} and ${e.relation.b}`;
  return e.type === 'exclude' ? `leaves ${e.target} out of this user's knowledge (the source record is kept)` : `takes ${e.target} back in`;
}
