// Phase 03.1 · what the user asked for, kept in their words and, where someone has interpreted it, as explicit requests.
//
// One user, one preference. There is no questionnaire, no role (client / designer / maintenance) to choose and no weighting
// between parties. An intent is a list of requests; each is the user's own wording plus one of four kinds:
//
//   prefer    the mix should lean this way                  require   leave out whatever does not meet it
//   exclude   leave out whatever meets it                   open      said, not turned into anything checkable (kept, shown)
//
// TURNING WORDS INTO REQUESTS IS NOT DONE HERE. A language model will do it later through INTERPRETATION_SCHEMA; in this
// phase no model is called. Offline, an interpretation is either authored by hand (a labelled test fixture, or a structure a
// person typed in the dev lab) or absent, and then the words stay one "open" request and the engine says so. There is no
// keyword table pretending to understand language.
//
// A request may carry `query` (what to look for in the knowledge base) and `compose` (how to organise a mix). Both use an
// open vocabulary: a key the engine has no reader for is kept and reported, never dropped and never guessed at.
//
// Preferences from earlier sessions join an intent only if the user asked for them to be remembered (store.preferences);
// a first-time user has none. Survey answers of other people are never anybody's preference.
import { MixError, clone, fnv, stable } from './util.js';

export const REQUEST_KINDS = ['prefer', 'require', 'exclude', 'open'];
export const INTENT_SCOPES = ['project', 'mix', 'personal'];
export const QUERY_KEYS = { forms: 'growth forms (tree, shrub, forb, grass, sedge, fern, bulb)', traits: 'facts a claim must state: [{ fact, anyOf | equals }]', flowering: '{ minMonths } | { months: [1..12] } | { seasons: [spring ...] }, with optional display: flower | inflorescence | any (a grass has an inflorescence). Months are read only from sources that give months; season words alone never meet minMonths', colors: '{ anyOf, avoid } against recorded flower colours', heightM: '{ min, max } against the operational height', plants: '[{ name }] named plants', keywords: 'literal words to look for in names and claims' };
export const COMPOSE_KEYS = { structure: 'id of a role structure in the knowledge base, or { name, pattern, roles: [{ id, name, emphasis, fill }] } proposed for this mix', pattern: 'area_fill | row | points | custom', perRole: 'how many plants to try per role (a number)' };
export const TRAIT_FACTS = ['ecology', 'uses', 'tolerates', 'habit', 'light', 'water', 'soil', 'evergreen', 'winterPresence', 'origin', 'spreading', 'maintenance'];
// winterPresence: evergreen foliage or a typed winter structure (anyOf: evergreen, persistent_inflorescence, stem_or_bark_colour). light: full_sun, part_shade, filtered_shade, deep_shade (shade = both shade classes).

// The shape a model (later) or a person (now) hands in. Also the input schema of the future `submit_interpretation` tool.
export const INTERPRETATION_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['requests'],
  properties: {
    requests: { type: 'array', maxItems: 12, items: { type: 'object', additionalProperties: false, required: ['text', 'kind'], properties: {
      text: { type: 'string', minLength: 1, maxLength: 300, description: 'the part of the user\'s words this request stands for, as they said it' },
      kind: { enum: REQUEST_KINDS }, facet: { type: 'string', maxLength: 40, description: 'free label: style, plant, function, season, colour, experience ...' },
      query: { type: 'object', description: 'what to look for; open vocabulary, known keys: ' + Object.keys(QUERY_KEYS).join(', ') },
      compose: { type: 'object', description: 'how to organise the mix; known keys: ' + Object.keys(COMPOSE_KEYS).join(', ') } } } },
    scope: { enum: INTENT_SCOPES }, note: { type: 'string', maxLength: 400 },
  },
};

function checkInterpretation(x) {
  if (!x || typeof x !== 'object' || !Array.isArray(x.requests)) throw new MixError('BAD_INTERPRETATION', 'an interpretation is { requests: [...] }');
  if (x.requests.length > 12) throw new MixError('BAD_INTERPRETATION', 'too many requests in one interpretation');
  for (const k of Object.keys(x)) if (!['requests', 'scope', 'note'].includes(k)) throw new MixError('BAD_INTERPRETATION', `unexpected key "${k}" in an interpretation`);
  if (x.scope && !INTENT_SCOPES.includes(x.scope)) throw new MixError('BAD_INTERPRETATION', 'scope must be project, mix or personal');
  return x.requests.map((r, i) => {
    if (!r || typeof r.text !== 'string' || !r.text.trim()) throw new MixError('BAD_INTERPRETATION', `request ${i + 1} has no text`);
    if (!REQUEST_KINDS.includes(r.kind)) throw new MixError('BAD_INTERPRETATION', `request ${i + 1}: kind must be one of ${REQUEST_KINDS.join(', ')}`);
    for (const k of Object.keys(r)) if (!['text', 'kind', 'facet', 'query', 'compose'].includes(k)) throw new MixError('BAD_INTERPRETATION', `request ${i + 1}: unexpected key "${k}"`);
    const q = r.query ? clone(r.query) : null, c = r.compose ? clone(r.compose) : null;
    if (q && (typeof q !== 'object' || Array.isArray(q))) throw new MixError('BAD_INTERPRETATION', `request ${i + 1}: query must be an object`);
    if (q) {
      if (q.forms !== undefined && (!Array.isArray(q.forms) || q.forms.some((f) => typeof f !== 'string'))) throw new MixError('BAD_INTERPRETATION', `request ${i + 1}: forms is a list of words`);
      if (q.traits !== undefined && (!Array.isArray(q.traits) || q.traits.some((t) => !t || typeof t.fact !== 'string'))) throw new MixError('BAD_INTERPRETATION', `request ${i + 1}: traits is a list of { fact, anyOf | equals }`);
      if (q.plants !== undefined && (!Array.isArray(q.plants) || q.plants.some((p) => !p || typeof p.name !== 'string' || !p.name.trim()))) throw new MixError('BAD_INTERPRETATION', `request ${i + 1}: plants is a list of { name }`);
      if (q.flowering !== undefined && (typeof q.flowering !== 'object' || (q.flowering.minMonths === undefined && !Array.isArray(q.flowering.months) && !Array.isArray(q.flowering.seasons)) || (q.flowering.display !== undefined && !['flower', 'inflorescence', 'any'].includes(q.flowering.display)))) throw new MixError('BAD_INTERPRETATION', `request ${i + 1}: flowering is { minMonths } | { months } | { seasons }, with optional display: flower | inflorescence | any`);
    }
    if (r.kind === 'open' && (q || c)) throw new MixError('BAD_INTERPRETATION', `request ${i + 1}: an open request carries no query; use prefer, require or exclude`);
    return { id: 'rq' + (i + 1), text: r.text.trim(), kind: r.kind, facet: r.facet ? String(r.facet).slice(0, 40) : null, query: q, compose: c, from: 'this_request',
      unreadKeys: [...Object.keys(q || {}).filter((k) => !(k in QUERY_KEYS)).map((k) => 'query.' + k), ...Object.keys(c || {}).filter((k) => !(k in COMPOSE_KEYS)).map((k) => 'compose.' + k)] };
  });
}

// interpret(input, context, personalPreferences, { adapter }) -> Intent
//   input     a string, or { text, interpretation } where the interpretation was authored by a person
//   adapter   async (text, contextSummary) => interpretation: the seam for a language model. In this phase the only adapters are
//             fixtures (fixtureAdapter below); a live adapter is not built and nothing here contacts a model.
export async function interpret(input, ctx, personal = [], { adapter = null, scope = 'project', usePersonal = true, contextSummary = null } = {}) {
  const text = typeof input === 'string' ? input : String((input && input.text) || ''), original = text.trim();
  let requests = [], method = 'none', label = null, status = 'empty', note = null, source = null;
  if (input && typeof input === 'object' && input.interpretation) { requests = checkInterpretation(input.interpretation); method = 'manual'; label = 'Structure authored by a person · not AI'; status = 'interpreted'; note = input.interpretation.note || null; scope = input.interpretation.scope || scope; }
  else if (original && adapter) {
    const got = await adapter(original, contextSummary); if (!got) { requests = [{ id: 'rq1', text: original, kind: 'open', facet: null, query: null, compose: null, from: 'this_request', unreadKeys: [] }]; method = 'none'; status = 'uninterpreted'; note = 'the adapter had no interpretation for these words'; }
    else { requests = checkInterpretation(got.interpretation); method = got.method; label = got.label; source = got.source || null; status = 'interpreted'; note = got.interpretation.note || null; scope = got.interpretation.scope || scope; }
  } else if (original) { requests = [{ id: 'rq1', text: original, kind: 'open', facet: null, query: null, compose: null, from: 'this_request', unreadKeys: [] }]; status = 'uninterpreted'; note = 'No interpretation is available offline: the words are kept as one open request. Only a literal word search is run on them.'; }
  // remembered preferences join as extra requests, marked as such; nothing is remembered unless the user asked for it
  const remembered = [];
  if (usePersonal) for (const p of personal) { const r = { id: 'pf' + (remembered.length + 1), text: p.text, kind: p.kind, facet: 'remembered', query: p.query ? clone(p.query) : (p.plantIds && p.plantIds.length ? { plantIds: p.plantIds.slice() } : null), compose: null, from: 'remembered_preference', preferenceId: p.id, preferenceScope: p.scope, unreadKeys: [] }; if (!r.query) r.kind = 'open'; remembered.push(r); }
  const all = [...requests, ...remembered];
  return { id: 'intent.' + fnv(stable([original, all.map((r) => [r.text, r.kind, r.query, r.compose]), ctx && ctx.key])), originalText: original, scope, method, label, source, status: !all.length ? 'empty' : status === 'empty' ? 'interpreted' : status,
    requests: all, open: !all.some((r) => r.kind !== 'open'), note, contextKey: ctx ? ctx.key || null : null, scopeRef: ctx ? clone(ctx.scope) : null, rememberedCount: remembered.length,
    unread: all.flatMap((r) => r.unreadKeys.map((k) => ({ requestId: r.id, key: k, note: 'no reader for this key; kept, not used' }))) };
}
// A fixture adapter: looks an utterance up in hand-written interpretations by its exact text. It understands nothing.
export function fixtureAdapter(fixtures, name = 'fixture') {
  const by = new Map(fixtures.map((f) => [f.text.trim().toLowerCase(), f]));
  return async (text) => { const f = by.get(text.trim().toLowerCase()); return f ? { interpretation: clone(f.interpretation), method: 'test_fixture', label: 'TEST FIXTURE · interpretation written by hand · not AI', source: `${name}#${f.id}` } : null; };
}
// The contract form of an intent (MIX_CONTRACT: intents[]).
export const intentForContract = (it) => ({ id: it.id, originalText: it.originalText, ...(it.followUps && it.followUps.length ? { followUps: it.followUps.map((f) => ({ text: f.text, at: f.at || null, ...(f.restoredFrom ? { restoredFrom: f.restoredFrom } : {}) })) } : {}), scope: it.scope, method: it.method, requests: it.requests.map((r) => ({ id: r.id, text: r.text, kind: r.kind, ...(r.facet ? { facet: r.facet } : {}), ...(r.query ? { query: clone(r.query) } : {}), ...(r.compose ? { compose: clone(r.compose) } : {}), from: r.from })) });
