// R3.1 refinement · STRATEGY DETAIL, the knowledge behind a mix at the scale of the COMMUNITY.
//
//   [site conditions · designer priority · design intention] → [planting system or own roles] → [role groups]
//     → [the plants set in each role, with the reason on record and their share] → [the community as checked on the scope]
//
// A view over records that already exist: the scope context of the mix session, the classification of Spatial Design, the
// intention the mix refers to, the role structure, each member's `why` (the criteria the rule composer recorded, or the
// statement that a role was a design decision), its regional evidence, the site comparison and the plant records with their
// sources. Nothing is computed again here and nothing is added: where no reason is recorded, that is what is said. A
// hand-written example gets no selection history after the fact.
import { specimen } from './forms.js';
import { BASIS_WORD } from './r31.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const m2 = (v) => (v < 100 ? Math.round(v * 10) / 10 : Math.round(v)).toLocaleString('en-CA');
const cap = (t) => { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); };
const short = (n) => String(n || '').split(' · ')[0];
const short2 = (n) => String(n || '').split(' ').slice(0, 2).join(' ').replace(/[,']/g, '');
// a record's own wording, said once: the label already names the criterion
const tidy = (t) => String(t == null ? '' : t).replace(/^growth form /, '').replace(/^operational height /, 'height ').replace(/^flowering months recorded/, 'months recorded').replace(/<=/g, '≤').replace(/>=/g, '≥');
const CRIT = { growthSeason: 'Growth season', nFixer: 'Nitrogen fixation', dynamic: 'Dynamic filler', longLived: 'Lifespan', bloomAny: 'Flowering season', form: 'Growth form', flowering: 'Flowering', maxHeightM: 'Height limit', minHeightM: 'Height floor', evergreen: 'Evergreen leaf', light: 'Light', proposed: 'Design decision', named: 'Named in the request', height: 'Height', spreading: 'Habit', notSpreading: 'Habit', lightAny: 'Light', use: 'Landscape use', tallerThanRole: 'Height above' };
const FIT_WORD = { supported: 'fits', notSupported: 'known not to fit', unknown: 'not known' };

// one horizontal join: `from` points on the upper edge to `to` points on the lower edge (fractions of the width)
function join(from, to, hgt = 22) {
  const X = (f) => (f * 100).toFixed(2), mid = hgt / 2, all = [...from, ...to], lo = Math.min(...all), hi = Math.max(...all);
  let d = `M${X(lo)} ${mid}H${X(hi)}`; for (const f of from) d += `M${X(f)} 0V${mid}`; for (const f of to) d += `M${X(f)} ${mid}V${hgt}`;
  return `<svg class="tr-join" viewBox="0 0 100 ${hgt}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="#a9b7a0" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>`;
}
const cols = (n) => Array.from({ length: n }, (_, i) => (i + 0.5) / n);

// what the trace reads, gathered once: { m, V, M, sys, roles, ctx, cls, intent, origin, chosenSystem, sourcesById }
// The words a mix answers (2026-12-09). They are read from the mix's OWN intent: its first words (originalText; for an intent the
// page set, only the designer's own words it kept) and the follow-ups said in the same design intention up to the proposal. The
// words now in Discover belong to the current board only: they are used for a mix that is on that board, never for an older one.
export function wordsOf(s, m, intent, mx) {
  const own = !intent ? '' : intent.method === 'manual' ? ((intent.requests || []).find((r) => r.facet === 'your words') || {}).text || '' : String(intent.originalText || '');
  const n = m.proposal && typeof m.proposal.followUpsSeen === 'number' ? m.proposal.followUpsSeen : undefined, follow = intent && Array.isArray(intent.followUps) ? intent.followUps.slice(0, n).map((f) => f.text).filter(Boolean) : [];
  const onBoard = (s.proposals || []).some((x) => x.id === m.id), board = onBoard && mx.disc ? mx.disc.words || '' : '';
  if (own || board) return { words: own || board, followUps: own ? follow : [], wordsFrom: own ? 'intent' : 'board' };
  // a mix made by hand and changed from a live turn keeps the designer's words with each revision they made
  const asked = (m.history || []).map((h) => h.request && h.request.text).filter(Boolean);
  return { words: asked[0] || '', followUps: asked.slice(1), wordsFrom: asked.length ? 'mix_history' : null };
}
export function traceData(mx, m, { V, M, sys, roles }) {
  const s = mx.s, ctx = s.context(m.scope), cls = (s.out && s.out.versions && s.out.versions.classification) || null;
  const ids = (m.intentRefs || []).map((r) => (typeof r === 'string' ? r : r && r.id)), intent = s.intents.find((i) => ids.includes(i.id)) || null, I = mx.cardInfo ? mx.cardInfo.get(m.id) : null;
  const origin = m.method === 'live_model' ? 'model' : m.method === 'deterministic_prototype' || m.method === 'knowledge_candidate' ? 'rule' : (I && I.kind === 'example') || m.method === 'test_fixture' ? 'example' : 'hand';
  const rels = s.store.relationsAmong(m.members.map((x) => x.plantId)), nameOf = (pid) => { const p = s.store.plant(pid); return p ? p.name : pid; };
  return { rels: rels.map((r) => ({ id: r.id, type: r.type, a: r.a, b: r.b, aName: nameOf(r.a), bName: nameOf(r.b), statement: r.statement, sourceId: r.source && r.source.id, status: r.evidenceStatus })), cand: (m.proposal && m.proposal.candidate) || null, dir: (m.proposal && m.proposal.direction) || null, m, V, M, sys, roles, ctx, cls, intent, origin, chosenSystem: mx.disc ? mx.disc.system : null, ...wordsOf(s, m, intent, mx),      /* a model's proposal answers the designer's own words: they are the intention, also when the board was not built by rule */ sourcesById: new Map((V.sources.sources || []).map((x) => [x.id, x])) };
}

// the community through the year: per month how many plants flower on record; plants without a monthly record are counted apart
export function seasonStrip(h, V) {
  const rows = V.season.rows, known = rows.filter((r) => r.known), n = Math.max(1, known.length), none = rows.length - known.length;
  const cells = MONTHS.map((mo, i) => { const k = known.filter((r) => r.flowering && r.flowering[i]).length; return h('i', { style: k ? `background:rgba(110,134,96,${(0.25 + 0.75 * (k / n)).toFixed(2)})` : null, title: `${mo}: ${k ? `${k} plant${k === 1 ? '' : 's'} flowering on record` : 'no flowering on record'}` }, h('span', {}, mo.charAt(0))); });
  const ever = rows.filter((r) => r.evergreen === true).length;
  return h('div', { class: 'tr-season', 'data-detail-season': '' }, h('div', { class: 'strip' }, cells),
    h('small', {}, [known.length ? `${known.length} of ${rows.length} plants with flowering months on record` : 'No flowering month is on record for these plants', ever ? `${ever} evergreen` : null, none && known.length ? `${none} without a monthly record` : null].filter(Boolean).join(' · ')));
}

// the detail of one node or one step, from the records: { title, tag, rows: [[k, v]], notes: [text], records: [{ text, source, url }] }
function detailOf(D, id) {
  const { m, V, M, sys, roles, ctx, cls, intent, origin } = D, mem = new Map(V.conditions.members.map((x) => [x.id, x])), claimsOf = (mid) => (V.sources.claims || []).filter((c) => (c.memberIds || []).includes(mid));
  const srcLine = (cs) => { const by = new Map(); for (const c of cs) by.set(c.sourceId, (by.get(c.sourceId) || 0) + 1); return [...by].map(([sid, n]) => { const S = D.sourcesById.get(sid); return { text: `${S ? S.title : sid} · ${n} record${n === 1 ? '' : 's'}`, url: S ? S.url : null }; }); };
  if (id === 'site') {
    const unk = new Set(), not = new Set(); for (const x of V.conditions.members) { for (const u of (x.ledger && x.ledger.unknown) || []) unk.add(u.label); for (const u of (x.ledger && x.ledger.notCompared) || []) not.add(u.what); }
    return { title: 'Site conditions', tag: 'from Spatial Planning', rows: [['Scope', `${ctx.label}${ctx.areaM2 ? ` · ${m2(ctx.areaM2)} m²` : ''}`], ...(ctx.classes || []).slice(0, 6).map((c) => [`Class ${c.classId || '–'}`, `${c.label || ''} · ${m2(c.areaM2)} m² · ${Math.round(c.share * 100)} %`])],
      notes: [unk.size ? `Unknown on this ground, so not counted as fitting and not as failing: ${[...unk].join(', ').toLowerCase()}.` : 'Every condition the plant records are compared with is known on this ground.', not.size ? `Stated by the site but not compared with plant records in this version: ${[...not].join(', ').toLowerCase()}.` : null].filter(Boolean) };
  }
  if (id === 'priority') {
    const basisOf = (c) => (c.axes || []).map((a) => a.label + (a.limits ? ` (${a.limits.join(', ')}${a.unit ? ' ' + a.unit : ''})` : '')).join(' × '), inScope = (ctx.classes || []).map((c) => `${c.classId} ${c.label}`).join(' · '), PR = ctx.priorities && ctx.priorities.length ? ctx.priorities : cls ? [cls] : [];
    return { title: 'Designer priority', tag: 'your choice in Zones', rows: [...(PR.length ? PR.flatMap((c) => [[PR.length > 1 || c.own ? `Priority · ${(c.bedNames || []).join(', ')}` : 'Priority', `${c.schemeLabel || c.scheme}${c.own ? ' · set for this bed' : PR.length > 1 ? ' · global' : ''}`], ['Sorts the ground by', basisOf(c)]]) : [['Priority', 'not recorded']]), inScope ? ['Classes in this scope', inScope] : null].filter(Boolean),
      notes: ['The priority decides how the ground is divided and which part is the scope. The fit of each plant still reads every known condition, whichever priority is chosen.'] };
  }
  if (id === 'intention') {
    if (origin === 'example') return { title: 'Design intention', tag: 'of the example', rows: [['Origin', 'Hand-written example, not a proposal for your words']], notes: [m.rationale && (m.rationale.text || m.rationale) ? `Its author describes it as: “${m.rationale.text || m.rationale}”` : 'Its author recorded no description.', D.words ? `Your words (“${D.words.slice(0, 140)}”) were kept with the project; this example was not chosen by them.` : null].filter(Boolean) };
    const rq = intent ? intent.requests || [] : [];
    return { title: 'Design intention', tag: intent && intent.method === 'manual' ? 'read by no model' : 'as interpreted', rows: [['Words', D.words ? `“${D.words.slice(0, 200)}”` : 'none given'], ...(D.followUps || []).map((t, i) => [(D.followUps.length > 1 ? `Follow-up ${i + 1}` : 'Follow-up'), `“${t.slice(0, 200)}”`]), ...rq.map((r) => [cap(r.facet || r.kind), r.text])], notes: [intent && intent.note ? intent.note : null].filter(Boolean) };
  }
  if (id === 'system') {
    const ref = m.structureRef, src = ref && ref.source ? `${ref.source.id === 'course-gpas-2024' ? 'course deck, ' : ''}${ref.source.locator || ref.source.id}` : null;
    return { title: sys.name, tag: BASIS_WORD[sys.basis] || sys.basis, rows: [['Role structure', roles.map((r) => r.name + (r.required ? '' : ' (optional)')).join(' · ')], src ? ['Source of the roles', src] : null, D.cand && D.cand.cases.length ? ['Recorded cases consulted', D.cand.cases.map((c) => c.name).join(' · ')] : null].filter(Boolean),
      notes: [D.cand ? `The roles come from the source above. How a role is tested against a plant is this project's reading: ${D.cand.fillBasis}` : null, D.cand && D.cand.cases.length ? cap(D.cand.casesBasis) : null, D.cand ? null : origin === 'rule' && m.proposal && m.proposal.why ? m.proposal.why : sys.note, origin === 'example' ? 'The roles of an example are named by its author.' : null].filter(Boolean) };
  }
  if (id === 'step:choose' && D.cand && D.dir) {
    return { title: 'How this candidate was built', tag: 'by rule · not AI', rows: [['Direction', D.dir.name], ['Idea', D.dir.idea], ['Sets it apart', cap(D.dir.differs)], ['Plants considered', `${D.cand.tried} with records, none known to fail everywhere in this scope`],
        ['Order they were tried in', ['a regional record for this site', D.cand.dryFirst ? 'drought tolerant on record, because the soil moisture is not known here' : null, 'drawn in the same role in a recorded case', 'least known mismatch on this ground'].filter(Boolean).join(' → ')]],
      notes: ['A direction is one way of weighting the roles of the system. It names no plant: each plant below met the criteria of its role on a record, which opens when you select the plant.', 'The order is an order of trying, not a ranking. A model can later take this step by proposing in the same form; the checks stay the same.'] };
  }
  if (id === 'step:choose') {
    const picked = D.chosenSystem && D.chosenSystem === sys.key;
    return { title: 'How this system came to be here', tag: origin === 'rule' ? 'rule' : origin === 'example' ? 'example' : origin === 'model' ? 'model proposal' : 'by hand',
      notes: [origin === 'rule' ? (picked ? 'You chose this planting system on Intention. The rules then filled its roles for this scope.' : 'No system was preferred, so the rules tried each of the four systems on this scope. Nothing is ranked.') : origin === 'example' ? 'A hand-written example of this workspace, checked by the same engine against your scope. It is shown as a starting point, not as an answer to your words.' : origin === 'model' ? 'Proposed by the model for your words and checked by the engine.' : 'Composed by hand in this workspace.',
        sys.basis === 'inferred' ? sys.note : null].filter(Boolean) };
  }
  if (id === 'step:roles') {
    const defs = V.composition.declaredRoles || m.roles || [];
    return { title: 'Roles of this community', tag: sys.basis === 'recorded' ? 'role definitions' : 'named by its author', rows: defs.map((r) => [r.name + (r.required ? '' : ' · optional'), D.cand && D.cand.asks[r.id] ? `Asked of a plant: ${D.cand.asks[r.id]}` : r.basis || (origin === 'example' ? 'named by the author of the example' : 'no definition recorded')]),
      notes: ['A role says what a plant does in the community (holds the ground, rises above it, fills a season). It is a design decision, not a property of a species.'] };
  }
  if (id === 'step:mix') {
    return { title: 'Proportions and standing', tag: 'design parameters', rows: M.ps.map((p) => { const x = m.members.find((k) => k.id === p.id) || {}, pr = x.proportion || {}; return [p.name, `${p.shareKnown ? p.pct + ' %' : 'share not set'} · ${pr.basis === 'placeholder' ? 'equal share set by the rules as a placeholder' : pr.basis === 'designer_choice' ? (origin === 'example' ? 'set by the author of the example' : pr.by === 'user' ? 'set by you' : pr.by === 'rule' && pr.note ? String(pr.note).split('. ')[0] : 'a design choice') : pr.basis ? String(pr.basis).replace(/_/g, ' ') : 'no basis recorded'}`]; }),
      notes: ['Shares are targets of the community. Numbers of plants and their positions are made in Composition, on real ground.'] };
  }
  if (id === 'k:relations') {
    return { title: 'Relations between these plants', tag: 'on record', rows: D.rels.map((r) => [`${short2(r.aName)} · ${short2(r.bName)}`, `${cap(String(r.type).replace(/_/g, ' '))}: ${r.statement || 'recorded'}`]),
      notes: [D.rels.length ? 'A recorded relation says two plants were named, seen or planted together. It took no part in choosing them here; it is shown because it bears on whether they belong together.' : 'No relation between plants of this community is on record. That is a gap of the knowledge, not a finding that they do not go together.'] };
  }
  if (id === 'k:cases') {
    const hits = m.members.filter((x) => x.why && x.why.case);
    return { title: 'Recorded cases', tag: 'what was planted elsewhere', rows: hits.map((x) => [short2(x.plantName), `drawn as “${x.why.case.roleWord}” in ${x.why.case.recipeName}`]),
      notes: [D.cand && D.cand.cases.length ? `Consulted for this system: ${D.cand.cases.map((c) => c.name).join(' · ')}. ${cap(D.cand.casesBasis)}` : 'No recorded case was consulted for this community.', hits.length ? null : 'No plant of this community occurs in them.'].filter(Boolean) };
  }
  if (id === 'result') {
    const S3 = m.validation.suitability, F = m.validation.fit && m.validation.fit.allMembers, C = V.composition.completeness || {}, open = (C.requiredOpen || []).map((r) => r.name);
    return { title: short(m.name), tag: 'as checked on this scope', rows: [['Site fit', S3.label || S3.state], F ? ['Ground where every plant', `fits ${m2(F.supported)} m² · is known not to fit ${m2(F.notSupported)} m² · is not known ${m2(F.unknown)} m²`] : null, ['Roles', open.length ? `open: ${open.join(', ')}` : 'every required role has a plant']].filter(Boolean),
      notes: [(S3.unknownBecause || []).length ? `Not known because: ${S3.unknownBecause.join('; ').toLowerCase()}.` : null, S3.provisional && S3.provisional.note ? S3.provisional.note : null].filter(Boolean) };
  }
  if (id.startsWith('role:')) {
    const r = roles.find((x) => 'role:' + x.id === id); if (!r) return null; const def = (V.composition.declaredRoles || m.roles || []).find((x) => x.id === r.id || x.name === r.name) || {}, opt = ((m.proposal && m.proposal.optionalOpen) || []).concat((m.proposal && m.proposal.openRoles) || []).find((x) => x && (x.roleId === r.id || x.name === r.name));
    return { title: r.name, tag: r.required ? 'required role' : 'optional role', rows: [['Share of the community', r.open ? 'no plant yet' : r.shareKnown ? r.pct + ' %' : 'not set'], ['Plants', r.members.map((p) => p.name).join(', ') || 'none'], D.cand && D.cand.asks[r.id] ? ['Asked of a plant', cap(D.cand.asks[r.id])] : null, def.basis ? ['Source of the role', def.basis] : null].filter(Boolean),
      notes: [r.open ? cap((opt && opt.reason) || def.openReason || 'no plant was set in this role') + '.' : null, r.open && opt && opt.lacks && opt.lacks.length ? `Not on record: ${opt.lacks.join('; ')}.` : null, r.open ? 'A plant can be set in this role by hand in Customize.' : null].filter(Boolean) };
  }
  if (id.startsWith('plant:')) {
    const pid = id.slice(6), p = M.ps.find((k) => k.id === pid), x = m.members.find((k) => k.id === pid); if (!p || !x) return null; const why = x.why || {}, f = mem.get(pid), cs = claimsOf(pid), unv = cs.filter((c) => c.evidenceStatus === 'unverified').length, pr = x.proportion || {};
    const crit = (why.role || []).map((c) => (c.criterion === 'proposed' ? ['Role', origin === 'example' ? 'Set in this role by the author of the example: a design decision. No selection reason is recorded.' : origin === 'hand' ? 'Set in this role by you.' : 'Set in this role by the proposer: a design decision, not a property of the species.'] : [CRIT[c.criterion] || cap(c.criterion), tidy(c.detail) + (c.claimIds && c.claimIds.length ? ` · ${c.claimIds.length} record${c.claimIds.length === 1 ? '' : 's'}` : '')]));
    return { title: p.name, tag: `${x.role}${p.shareKnown ? ' · ' + p.pct + ' %' : ''}`, plantId: pid,
      rows: [...(crit.length ? crit : [['Role', 'No selection reason is recorded for this plant.']]), why.case ? ['Recorded case', `Drawn as “${why.case.roleWord}” in ${why.case.recipeName}. A case, not a finding about this site.`] : null,
        ...D.rels.filter((r) => r.a === x.plantId || r.b === x.plantId).map((r) => [cap(String(r.type).replace(/_/g, ' ')), `with ${r.a === x.plantId ? r.bName : r.aName} · ${r.statement || 'recorded relation'}`]), why.regional ? ['Regional record', cap(why.regional.note || why.regional.state || 'not known')] : null,
        f ? ['On this scope', `${FIT_WORD.supported} ${m2(f.combined.supported)} m² · ${FIT_WORD.notSupported} ${m2(f.combined.notSupported)} m² · ${FIT_WORD.unknown} ${m2(f.combined.unknown)} m²`] : null,
        f && f.ledger && f.ledger.compared && f.ledger.compared.length ? ['Compared with the site', f.ledger.compared.map((c) => c.label).join(', ')] : null, f && f.ledger && f.ledger.notSupported && f.ledger.notSupported.length ? ['Conflict', f.ledger.notSupported.map((c) => `${c.label} on ${m2(c.areaM2)} m²`).join(', ')] : null,
        ['Share', p.shareKnown ? `${p.pct} % · ${pr.basis === 'placeholder' ? 'placeholder of the rules, not a design' : pr.by === 'user' ? 'set by you' : 'a design choice'}` : 'not set']].filter(Boolean),
      notes: [origin === 'rule' && why.fromPool ? 'Taken by the rules from the regionally recorded plants that are not known to fail everywhere in this scope; among equals nothing is ranked.' : null].filter(Boolean),
      records: srcLine(cs), recordNote: cs.length ? `${cs.length} plant record${cs.length === 1 ? '' : 's'} read${unv ? `, ${unv} not verified by a person` : ''}` : 'No record of the knowledge base is used for this plant.' };
  }
  return null;
}

// the trace itself. `sel` = the id of the open node or step; `onPick(id)` re-renders with it; `onPlant(memberId)` opens the plant in Customize
export function renderTrace(h, html, D, sel, onPick, onPlant = null) {
  const { M, sys, roles, ctx, cls } = D, node = (id, cls2, ...kids) => h('button', { class: 'tr-node ' + cls2 + (sel === id ? ' on' : ''), 'data-trace-node': id, 'aria-pressed': String(sel === id), onclick: () => onPick(id) }, kids);
  const step = (id, label) => h('button', { class: 'tr-step' + (sel === id ? ' on' : ''), 'data-trace-node': id, 'aria-pressed': String(sel === id), title: 'Why this step', onclick: () => onPick(id) }, label);
  const n = Math.max(1, roles.length), S3 = D.m.validation.suitability;
  const inputs = h('div', { class: 'tr-row three' }, node('site', 'in', h('b', {}, 'Site conditions'), h('small', {}, `${ctx.label}${ctx.areaM2 ? ` · ${m2(ctx.areaM2)} m²` : ''}`)), node('priority', 'in', h('b', {}, 'Designer priority'), h('small', {}, ctx.priorities && ctx.priorities.length ? ctx.priorities.map((c) => c.schemeLabel).join(' + ') : cls ? cls.schemeLabel || cls.scheme : 'not recorded')), node('intention', 'in', h('b', {}, 'Design intention'), h('small', {}, D.origin === 'example' ? 'of the example' : D.words ? `“${D.words.slice(0, 26)}${D.words.length > 26 ? '…' : ''}”` : 'no words given')));
  const system = h('div', { class: 'tr-row one' }, node('system', 'sys', h('b', {}, sys.name), h('small', {}, sys.basis === 'recorded' ? 'planting system' : sys.basis === 'inferred' ? 'an inference of this page' : 'roles of its author')));
  const groups = h('div', { class: 'tr-row roles', style: `grid-template-columns:repeat(${n},minmax(0,1fr))` }, roles.map((r) => h('div', { class: 'tr-col', 'data-trace-role': r.id },
    node('role:' + r.id, 'role' + (r.open ? ' open' : ''), h('b', {}, r.name), h('small', {}, r.open ? (r.required ? 'required · open' : 'optional · open') : r.shareKnown ? r.pct + ' %' : `${r.members.length} plant${r.members.length === 1 ? '' : 's'}`)),
    r.members.map((p) => node('plant:' + p.id, 'plant', html(specimen(p)), h('span', {}, h('b', {}, p.name), h('small', {}, p.shareKnown ? p.pct + ' %' : 'share not set')))))));
  const result = h('div', { class: 'tr-row one' }, node('result', 'res', h('b', {}, short(D.m.name)), h('small', {}, S3.state === 'known_mismatch' ? 'a plant is known not to fit' : S3.maySayFits ? 'fits what is known' : 'site fit not known yet')));
  const d = sel ? detailOf(D, sel) : null;
  const detail = d ? h('div', { class: 'tr-detail', 'data-trace-detail': sel, role: 'region', 'aria-live': 'polite', 'aria-label': d.title },
    h('div', { class: 'row between' }, h('h3', {}, d.title), d.tag ? h('span', { class: 'tag' }, d.tag) : null),
    d.rows && d.rows.length ? h('table', { class: 'kv' }, h('tbody', {}, d.rows.map(([k, v]) => h('tr', {}, h('td', {}, k), h('td', {}, v))))) : null,
    (d.notes || []).map((t) => h('p', {}, t)),
    d.recordNote ? h('p', { class: 'recs' }, h('small', {}, d.recordNote + (d.records && d.records.length ? ':' : ''))) : null,
    d.records && d.records.length ? h('ul', { class: 'tr-src', 'data-trace-sources': '' }, d.records.map((r) => h('li', {}, r.url ? h('a', { href: r.url, target: '_blank', rel: 'noopener' }, r.text) : r.text))) : null,
    d.plantId && onPlant ? h('button', { class: 'link', 'data-trace-plant': d.plantId, onclick: () => onPlant(d.plantId) }, 'Open this plant in Customize →') : null)
    : h('p', { class: 'tr-hint' }, 'Select a part to see what it rests on.');
  const nCase = D.m.members.filter((x) => x.why && x.why.case).length, nRec = (D.V.sources.claims || []).length;
  const kn = h('div', { class: 'tr-know', 'data-trace-knowledge': '' }, h('small', {}, 'Rests on'),
    h('button', { class: 'tr-chip' + (sel === 'system' ? ' on' : ''), onclick: () => onPick('system') }, `${roles.length} role rule${roles.length === 1 ? '' : 's'}`),
    h('span', { class: 'tr-chip still', title: 'Select a plant to read its records' }, `${nRec} plant record${nRec === 1 ? '' : 's'}`),
    h('button', { class: 'tr-chip' + (sel === 'k:cases' ? ' on' : ''), 'data-trace-node': 'k:cases', onclick: () => onPick('k:cases') }, `${nCase} from recorded cases`),
    h('button', { class: 'tr-chip' + (sel === 'k:relations' ? ' on' : ''), 'data-trace-node': 'k:relations', onclick: () => onPick('k:relations') }, `${D.rels.length} relation${D.rels.length === 1 ? '' : 's'}`),
    h('button', { class: 'tr-chip' + (sel === 'step:mix' ? ' on' : ''), onclick: () => onPick('step:mix') }, 'design choices'));
  return h('div', { class: 'trace', 'data-mix-trace': D.m.id }, kn, h('div', { class: 'tr-graph' }, inputs, h('div', { class: 'tr-link' }, html(join(cols(3), [0.5])), step('step:choose', D.cand && D.dir ? `direction: ${D.dir.name.toLowerCase()}` : D.origin === 'rule' ? 'filled by rules' : D.origin === 'example' ? 'a written example' : D.origin === 'model' ? 'proposed by the model' : 'composed by hand')), system,
    h('div', { class: 'tr-link' }, html(join([0.5], cols(n))), step('step:roles', 'its roles')), groups, h('div', { class: 'tr-link' }, html(join(cols(n), [0.5])), step('step:mix', 'shares')), result), detail);
}

// ====================================================================================================================
// R3.3 · COMMUNITY KNOWLEDGE AS A DERIVATION DIAGRAM
//
//   site conditions ┐
//   designer priority ├→ planting system → community roles → selected plants → knowledge evidence → design outcome
//   design intention ┘
//
// The same records as the trace above, laid out as a graph whose LINES ARE RECORDS: a line from a role to a plant is the
// membership of the mix; a line from a plant to a kind of evidence exists only where that plant's own record holds it (a
// criterion met on a trait record, a regional record, a recorded case, a relation, a comparison with this ground, something
// not known). A solid line took part in choosing or checking; a dashed line is on record and shown, and took no part.
// Selecting a node lights what it rests on and what rests on it, and the panel below says the basis in a few rows, with the
// sources folded. Nothing is computed again and no relation is invented: where nothing is on record the node says so.
// --------------------------------------------------------------------------------------------------------------------
const EV = [['e:crit', 'Trait records'], ['e:regional', 'Regional records'], ['e:case', 'Recorded cases'], ['e:rel', 'Plant relations'], ['e:site', 'Site comparison'], ['e:gap', 'Open and unknown']];
export function graphOf(D) {
  const { m, V, roles, origin } = D, mem = new Map(V.conditions.members.map((x) => [x.id, x])), rule = origin === 'rule' && !!D.cand, by = Object.fromEntries(EV.map(([k]) => [k, []])), edges = [], claims = V.sources.claims || [];
  // kind: in (input → system) · sys (system → role) · mem (role → plant) · pe (plant → evidence) · ro (open role → open) · out (evidence → outcome)
  const kindOf = (a, b) => (b === 'system' ? 'in' : a === 'system' ? 'sys' : b === 'result' ? 'out' : a.startsWith('role:') ? (b.startsWith('plant:') ? 'mem' : 'ro') : a.startsWith('plant:') ? 'pe' : 'in');
  const E = (a, b, soft = false, hidden = false) => edges.push({ a, b, soft, hidden, kind: kindOf(a, b) });
  const picked = !!D.chosenSystem && D.chosenSystem === D.sys.key;
  E('site', 'system', !rule); E('priority', 'system', !rule); E('intention', 'system', !(origin === 'model' || (rule && (picked || !!D.words))));
  for (const r of roles) { E('system', 'role:' + r.id); if (r.open) { by['e:gap'].push('role:' + r.id); E('role:' + r.id, 'e:gap'); }
    for (const p of r.members) { const id = 'plant:' + p.id, x = m.members.find((k) => k.id === p.id) || {}, why = x.why || {}, f = mem.get(p.id), cs = claims.filter((c) => (c.memberIds || []).includes(p.id));
      E('role:' + r.id, id);
      if ((why.role || []).some((c) => c.criterion !== 'proposed')) { by['e:crit'].push(id); E(id, 'e:crit'); }
      if (why.regional) { by['e:regional'].push(id); E(id, 'e:regional', !rule); }
      if (why.case) { by['e:case'].push(id); E(id, 'e:case', !rule); }
      if (D.rels.some((q) => q.a === x.plantId || q.b === x.plantId)) { by['e:rel'].push(id); E(id, 'e:rel', true); }
      if (f && f.ledger && f.ledger.compared && f.ledger.compared.length) { by['e:site'].push(id); E(id, 'e:site'); }
      if ((f && f.combined && f.combined.unknown > 0) || !cs.length || cs.some((c) => c.evidenceStatus === 'unverified') || !(why.role || []).length) { by['e:gap'].push(id); E(id, 'e:gap'); } } }
  E('site', 'e:site', false, true); if (by['e:site'].length) E('e:site', 'result'); if (by['e:gap'].length) E('e:gap', 'result'); if (!by['e:site'].length && !by['e:gap'].length) for (const r of roles) for (const p of r.members) E('plant:' + p.id, 'result', false, true);
  return { edges, by, rule, picked };
}
// what a selection shows: the nodes AND the very lines walked from it, along recorded lines only. A line is on the path
// because it was walked (up to what the selection rests on, down to what rests on it), never because both of its ends
// happen to be lit: another plant's line to the same kind of evidence is not this plant's derivation.
export function pathOf(G, sel) {
  if (!sel || sel === 'all') return null; const nodes = new Set(), edges = new Set(), Es = G.edges;
  const up = (n) => { nodes.add(n); Es.forEach((e, i) => { if (e.b === n && !edges.has(i)) { edges.add(i); up(e.a); } }); }, down = (n) => { nodes.add(n); Es.forEach((e, i) => { if (e.a === n && !edges.has(i)) { edges.add(i); down(e.b); } }); };
  const take = (f) => Es.forEach((e, i) => { if (f(e)) { edges.add(i); nodes.add(e.a); nodes.add(e.b); } });
  if (sel === 'q:strategy') { nodes.add('system'); take((e) => e.kind === 'in' && e.b === 'system'); }
  else if (sel === 'q:roles') { nodes.add('system'); take((e) => e.kind === 'sys'); }
  else if (sel === 'q:plants') { const ks = ['e:crit', 'e:regional', 'e:case'].filter((k) => G.by[k].length && Es.some((e) => e.b === k && !e.soft)); take((e) => e.kind === 'mem' || (e.kind === 'pe' && ks.includes(e.b))); }
  else if (sel === 'q:knowledge') take((e) => e.kind === 'pe' && e.b !== 'e:gap');
  else { up(sel); down(sel); }
  return { nodes, edges };
}
export function litOf(G, sel) { const P = pathOf(G, sel); return P ? P.nodes : null; }
function detailKG(D, G, id) {
  const { m, V, roles, origin } = D, mem = new Map(V.conditions.members.map((x) => [x.id, x])), nameOf = (pid) => { const p = D.M.ps.find((k) => 'plant:' + k.id === pid); return p ? p.name : pid.replace(/^role:/, ''); }, X = (pid) => m.members.find((k) => 'plant:' + k.id === pid) || {}, claims = V.sources.claims || [];
  const src = (cs) => { const t = new Map(); for (const c of cs) t.set(c.sourceId, (t.get(c.sourceId) || 0) + 1); return [...t].map(([sid, n]) => { const S = D.sourcesById.get(sid); return { text: `${S ? S.title : sid} · ${n} record${n === 1 ? '' : 's'}`, url: S ? S.url : null }; }); };
  const how = G.rule ? 'took part in building this candidate' : origin === 'example' ? 'on record about these plants; the author of the example chose them, not these records' : origin === 'model' ? 'given to the model as context; the engine checked the result' : 'on record; you chose the plants';
  if (id === 'q:strategy') { const a = detailOf(D, 'step:choose') || {}, b = detailOf(D, 'system') || {}; return { title: 'Why this strategy', tag: a.tag, rows: [...(a.rows || []), ...(b.rows || [])], notes: [...(a.notes || []), ...(b.notes || []).slice(0, 1)] }; }
  if (id === 'q:roles') { const a = detailOf(D, 'step:roles'); return { ...a, title: 'Why these roles' }; }
  if (id === 'q:plants') return { title: 'How the plants of each role were chosen', tag: G.rule ? 'by rule · not AI' : origin === 'example' ? 'by the author of the example' : origin === 'model' ? 'model proposal' : 'by hand',
    rows: roles.map((r) => [r.name, r.open ? 'no plant set' : `${D.cand && D.cand.asks[r.id] ? `Asked: ${D.cand.asks[r.id]}. ` : ''}${r.members.map((p) => { const w = (X('plant:' + p.id).why || {}), c = (w.role || []).filter((q) => q.criterion !== 'proposed'); return `${p.name}${c.length ? ` (${c.map((q) => (CRIT[q.criterion] || q.criterion).toLowerCase()).join(', ')})` : w.role && w.role.length ? ' (design decision)' : ' (no reason recorded)'}`; }).join(' · ')}`]),
    notes: [G.rule ? 'Each plant met the criteria of its role on a record. Among plants that meet them the order of trying was: a regional record, then a recorded case, then the least known mismatch on this ground. That is an order, not a ranking.' : origin === 'example' ? 'A hand-written example carries no selection history. What is on record about its plants is shown beside them.' : null, 'Select a plant to read its own criteria and records.'].filter(Boolean) };
  if (id === 'q:knowledge') return { title: 'Which knowledge took part', tag: 'traits · cases · relations',
    rows: [['Trait records', G.by['e:crit'].length ? `${G.by['e:crit'].length} plant${G.by['e:crit'].length === 1 ? '' : 's'}: role criteria met on a record. ${cap(how)}.` : 'No role criterion is recorded as met on a trait record.'], ['Regional records', G.by['e:regional'].length ? `${G.by['e:regional'].length} plant${G.by['e:regional'].length === 1 ? '' : 's'}. ${G.rule ? 'Tried first.' : cap(how) + '.'}` : 'None for these plants.'],
      ['Recorded cases', G.by['e:case'].length ? `${G.by['e:case'].length} plant${G.by['e:case'].length === 1 ? '' : 's'} drawn in the same role elsewhere. ${G.rule ? 'Moved them forward in the order of trying; a case is not a finding about this site.' : cap(how) + '.'}` : D.cand && D.cand.cases.length ? `Consulted (${D.cand.cases.map((c) => c.name).join(' · ')}); none of these plants occurs in them.` : 'None consulted.'],
      ['Plant relations', D.rels.length ? `${D.rels.length} on record among these plants. They took NO part in choosing: selection reads roles, traits, cases and the site. They are shown because they bear on whether the plants belong together.` : 'None on record among these plants. A gap of the knowledge, not a finding.'], ['Site comparison', G.by['e:site'].length ? `${G.by['e:site'].length} plant${G.by['e:site'].length === 1 ? '' : 's'} compared with the known conditions of this ground by the engine.` : 'No plant could be compared with this ground.']],
    notes: ['Solid lines took part in choosing or checking. Dashed lines are on record and shown only.'] };
  if (id === 'e:crit') return { title: 'Trait records', tag: how, rows: G.by[id].map((pid) => [nameOf(pid), (X(pid).why.role || []).filter((c) => c.criterion !== 'proposed').map((c) => `${CRIT[c.criterion] || cap(c.criterion)}: ${tidy(c.detail)}`).join(' · ')]), notes: [G.by[id].length ? null : 'No role criterion of this community is recorded as met on a trait record.'].filter(Boolean), records: src(claims.filter((c) => G.by[id].some((pid) => (c.memberIds || []).includes(pid.slice(6))))), recordNote: 'Records read for these plants' };
  if (id === 'e:regional') return { title: 'Regional records', tag: G.rule ? 'tried first' : how, rows: G.by[id].map((pid) => { const w = X(pid).why.regional; return [nameOf(pid), cap(w.note || w.state || 'recorded')]; }), notes: [G.by[id].length ? 'A regional record says a source names the plant for this region. It is not a statement about this bed.' : 'No plant of this community has a regional record.'] };
  if (id === 'e:case') { const a = detailOf(D, 'k:cases'); return { ...a, tag: G.by[id].length ? (G.rule ? 'ordered the trying' : how) : 'none for these plants' }; }
  if (id === 'e:rel') return detailOf(D, 'k:relations');
  if (id === 'e:site') { const unk = new Set(); for (const pid of G.by[id]) for (const u of ((mem.get(pid.slice(6)) || {}).ledger || {}).unknown || []) unk.add(u.label);
    return { title: 'Site comparison', tag: 'checked by the engine', rows: G.by[id].map((pid) => { const f = mem.get(pid.slice(6)); return [nameOf(pid), `${FIT_WORD.supported} ${m2(f.combined.supported)} m² · ${FIT_WORD.notSupported} ${m2(f.combined.notSupported)} m² · ${FIT_WORD.unknown} ${m2(f.combined.unknown)} m² · compared: ${f.ledger.compared.map((c) => c.label).join(', ').toLowerCase()}`]; }), notes: [unk.size ? `Not known on this ground, so counted neither as fitting nor as failing: ${[...unk].join(', ').toLowerCase()}.` : null].filter(Boolean) }; }
  if (id === 'e:gap') { const rows = []; for (const k of G.by[id]) { if (k.startsWith('role:')) { const r = roles.find((x) => 'role:' + x.id === k); rows.push([`${r.name} · role`, r.required ? 'Required, no plant set' : 'Optional, no plant set']); continue; }
      const x = X(k), f = mem.get(k.slice(6)), cs = claims.filter((c) => (c.memberIds || []).includes(k.slice(6))), unv = cs.filter((c) => c.evidenceStatus === 'unverified').length, bits = [];
      if (f && f.combined && f.combined.unknown > 0) bits.push(`fit not known on ${m2(f.combined.unknown)} m²${f.ledger && f.ledger.unknown && f.ledger.unknown.length ? ` (${f.ledger.unknown.map((u) => u.label).join(', ').toLowerCase()})` : ''}`);
      if (!(x.why && x.why.role && x.why.role.length)) bits.push('no selection reason recorded'); if (!cs.length) bits.push('no record of the knowledge base'); else if (unv) bits.push(`${unv} of ${cs.length} records not verified by a person`);
      rows.push([nameOf(k), cap(bits.join(' · '))]); }
    return { title: 'Open and unknown', tag: 'what remains', rows, notes: [D.rels.length ? null : 'No relation between plants of this community is on record.', rows.length ? 'Unknown is not a conflict: it is ground or knowledge that has not been recorded yet. A known conflict is listed under Site comparison.' : 'Nothing is open: every role has a plant and every plant was compared with known ground.'].filter(Boolean) }; }
  return detailOf(D, id);
}
const QUESTIONS = [['q:strategy', 'Why this strategy?'], ['q:roles', 'Why these roles?'], ['q:plants', 'How were the plants chosen?'], ['q:knowledge', 'Which knowledge took part?'], ['e:gap', 'What is still open?']];
function placeEdges(root) {
  const g = root.querySelector('.kg-graph'), sv = g && g.querySelector('svg.kg-edges'); if (!sv) return; const R = g.getBoundingClientRect(); if (!R.width) return; const W = g.scrollWidth, H = g.scrollHeight;
  sv.setAttribute('viewBox', `0 0 ${W} ${H}`); sv.setAttribute('width', W); sv.setAttribute('height', H); const pos = new Map(), f = (v) => v.toFixed(1);
  for (const n of g.querySelectorAll('[data-kg]')) { const r = n.getBoundingClientRect(); pos.set(n.dataset.kg, { l: r.left - R.left + g.scrollLeft, r: r.right - R.left + g.scrollLeft, y: (r.top + r.bottom) / 2 - R.top + g.scrollTop }); }
  const curve = (x0, y0, x1, y1) => { const mx = (x0 + x1) / 2; return `M${f(x0)} ${f(y0)}C${f(mx)} ${f(y0)} ${f(mx)} ${f(y1)} ${f(x1)} ${f(y1)}`; };
  for (const p of sv.querySelectorAll('path[data-a]')) { const a = pos.get(p.dataset.a), b = pos.get(p.dataset.b); p.setAttribute('d', a && b ? curve(a.r + 1, a.y, b.l - 1, b.y) : ''); }
  // summed lines: the plants that hold a kind of evidence are gathered on a bracket, and one line leaves it for that kind
  const span = (ids) => { const ps = ids.split(' ').map((k) => pos.get(k)).filter(Boolean); return ps.length ? { ps, x: Math.max(...ps.map((q) => q.r)) + 9, lo: Math.min(...ps.map((q) => q.y)), hi: Math.max(...ps.map((q) => q.y)) } : null; };
  const bus = sv.querySelector('path[data-bus]'), B = bus ? span(bus.dataset.bus) : null;
  if (bus) bus.setAttribute('d', B ? B.ps.map((q) => `M${f(q.r + 1)} ${f(q.y)}H${f(B.x)}`).join('') + `M${f(B.x)} ${f(B.lo)}V${f(B.hi)}` : '');
  for (const p of sv.querySelectorAll('path[data-sum]')) { const b = pos.get(p.dataset.sum), S = B && span(p.dataset.from); p.setAttribute('d', b && S ? curve(B.x, Math.max(S.lo, Math.min(S.hi, b.y)), b.l - 1, b.y) : ''); }
}
export function renderDerivation(h, html, D, sel, onPick, onPlant = null) {
  const { sys, roles, ctx, cls } = D, G = graphOf(D), all = sel === 'all', P = pathOf(G, sel), lit = P ? P.nodes : null, S3 = D.m.validation.suitability;
  // one object in hand (a plant, a role, a kind of evidence): its own lines, one by one. Otherwise the plant → evidence lines are summed per kind.
  const single = !!sel && !all && /^(plant:|role:|e:)/.test(sel);
  const node = (id, cls2, ...kids) => h('button', { class: 'tr-node ' + cls2 + (sel === id ? ' on' : '') + (lit && lit.has(id) ? ' lit' : ''), 'data-kg': id, 'data-trace-node': id, 'aria-pressed': String(sel === id), onclick: () => onPick(id) }, kids);
  const col = (key, ...kids) => h('div', { class: 'kg-col', 'data-kg-col': key }, kids), n = (k) => G.by[k].length, pl = (c) => `${c} plant${c === 1 ? '' : 's'}`;
  const evSmall = { 'e:crit': n('e:crit') ? `criteria met · ${pl(n('e:crit'))}` : 'none recorded as met', 'e:regional': n('e:regional') ? `${G.rule ? 'tried first' : 'on record'} · ${pl(n('e:regional'))}` : 'none for these plants', 'e:case': n('e:case') ? `${G.rule ? 'ordered the trying' : 'on record'} · ${pl(n('e:case'))}` : 'no plant occurs in one', 'e:rel': D.rels.length ? `${D.rels.length} on record · not used to choose` : 'none on record', 'e:site': n('e:site') ? `checked here · ${pl(n('e:site'))}` : 'nothing could be compared', 'e:gap': n('e:gap') ? `${G.by['e:gap'].filter((k) => k.startsWith('role:')).length ? G.by['e:gap'].filter((k) => k.startsWith('role:')).length + ' open role · ' : ''}${pl(G.by['e:gap'].filter((k) => k.startsWith('plant:')).length)} with something unknown` : 'nothing open' };
  const heads = ['Site & intention', 'Planting system', 'Community roles', 'Selected plants', 'Knowledge evidence', 'Design outcome'].map((t) => h('div', { class: 'kg-hd' }, t));
  const drawn = G.edges.map((e, i) => ({ e, i })).filter(({ e, i }) => !e.hidden && (all || (P ? P.edges.has(i) : true))), one = drawn.filter(({ e }) => all || single || e.kind !== 'pe'), summed = all || single ? [] : drawn.filter(({ e }) => e.kind === 'pe');
  const kinds = EV.map(([k]) => k).filter((k) => summed.some(({ e }) => e.b === k)), fromOf = (k) => [...new Set(summed.filter(({ e }) => !k || e.b === k).map(({ e }) => e.a))].join(' '), on = P ? ' lit' : '';
  const edges = `<svg class="kg-edges" aria-hidden="true">${one.map(({ e }) => `<path data-a="${e.a}" data-b="${e.b}" class="${e.soft ? 'soft' : ''}${on}"/>`).join('')}${summed.length ? `<path data-bus="${fromOf(null)}" class="sum${on}"/>` : ''}${kinds.map((k) => `<path data-sum="${k}" data-from="${fromOf(k)}" class="sum${summed.filter(({ e }) => e.b === k).every(({ e }) => e.soft) ? ' soft' : ''}${on}"/>`).join('')}</svg>`;
  const graph = h('div', { class: 'kg-graph', 'data-kg-graph': '' }, html(edges), heads,
    col('in', node('site', 'in', h('b', {}, 'Site conditions'), h('small', {}, `${ctx.label}${ctx.areaM2 ? ` · ${m2(ctx.areaM2)} m²` : ''}`)), node('priority', 'in', h('b', {}, 'Designer priority'), h('small', {}, ctx.priorities && ctx.priorities.length ? ctx.priorities.map((c) => c.schemeLabel).join(' + ') : cls ? cls.schemeLabel || cls.scheme : 'not recorded')), node('intention', 'in', h('b', {}, 'Design intention'), h('small', {}, D.origin === 'example' ? 'of the example' : D.words ? `“${D.words.slice(0, 30)}${D.words.length > 30 ? '…' : ''}”` : 'no words given'))),
    col('system', node('system', 'sys', h('b', {}, sys.name), h('small', {}, D.dir ? `direction: ${D.dir.name.toLowerCase()}` : sys.basis === 'recorded' ? 'planting system' : sys.basis === 'inferred' ? 'an inference of this page' : 'roles of its author'))),
    col('roles', roles.map((r) => node('role:' + r.id, 'role' + (r.open ? ' open' : ''), h('b', {}, r.name), h('small', {}, r.open ? (r.required ? 'required · open' : 'optional · open') : r.shareKnown ? r.pct + ' %' : pl(r.members.length))))),
    col('plants', roles.flatMap((r) => r.members.map((p) => node('plant:' + p.id, 'plant', html(specimen(p)), h('span', {}, h('b', {}, p.name)), h('small', { class: 'pct', title: `${r.name}${p.shareKnown ? '' : ' · share not set'}` }, p.shareKnown ? p.pct + ' %' : '—'))))),
    col('evidence', EV.map(([k, name]) => node(k, 'ev' + (k === 'e:gap' ? ' gap' : '') + ((k === 'e:rel' ? D.rels.length : n(k)) ? '' : ' none'), h('b', {}, name), h('small', {}, evSmall[k])))),
    col('result', node('result', 'res', h('b', {}, short(D.m.name)), h('small', {}, S3.state === 'known_mismatch' ? 'a plant is known not to fit' : S3.maySayFits ? 'fits what is known' : 'site fit not known yet'))));
  const d = sel && !all ? detailKG(D, G, sel) : null, pid = sel && sel.startsWith('plant:') ? sel.slice(6) : null;
  const detail = d ? h('div', { class: 'tr-detail kg-detail', 'data-trace-detail': sel, role: 'region', 'aria-live': 'polite', 'aria-label': d.title },
    h('div', { class: 'row between' }, h('h3', {}, d.title), d.tag ? h('span', { class: 'tag' }, d.tag) : null),
    d.rows && d.rows.length ? h('table', { class: 'kv' }, h('tbody', {}, d.rows.map(([k, v]) => h('tr', {}, h('td', {}, k), h('td', {}, v))))) : null,
    (d.notes || []).map((t) => h('p', {}, t)),
    d.records && d.records.length ? h('details', { class: 'kg-src', 'data-trace-sources': '' }, h('summary', {}, d.recordNote || `Sources · ${d.records.length}`), h('ul', { class: 'tr-src' }, d.records.map((r) => h('li', {}, r.url ? h('a', { href: r.url, target: '_blank', rel: 'noopener' }, r.text) : r.text)))) : d.recordNote ? h('p', { class: 'recs' }, h('small', {}, d.recordNote)) : null,
    pid && onPlant ? h('button', { class: 'link', 'data-trace-plant': pid, onclick: () => onPlant(pid) }, 'Open this plant in Customize →') : null)
    : h('p', { class: 'tr-hint' }, all ? 'Every recorded line, plant by plant. Solid lines took part in choosing or checking; dashed lines are on record only.' : 'Select a role, a plant or a kind of evidence to see its own lines only. Here the plants are joined to each kind of evidence by one line; Show all draws every line. Solid took part in choosing or checking; dashed is on record only.');
  const root = h('div', { class: 'kg' + (lit ? ' has-sel' : '') + (all ? ' is-all' : ''), 'data-mix-trace': D.m.id, 'data-kg-sel': sel || '' }, h('div', { class: 'kg-q', role: 'group', 'aria-label': 'Questions' }, QUESTIONS.map(([k, t]) => h('button', { class: sel === k ? 'on' : '', 'data-kg-question': k, 'aria-pressed': String(sel === k), onclick: () => onPick(k) }, t)), ), h('span', { class: 'kg-acts' }, sel ? h('button', { 'data-kg-clear': '', onclick: () => onPick(sel) }, all ? 'Show summary' : 'Clear selection') : null, all ? null : h('button', { 'data-kg-all': '', title: 'Every recorded line, plant by plant', onclick: () => onPick('all') }, 'Show all')), graph, detail);
  const place = () => placeEdges(root); requestAnimationFrame(() => { const on = sel && root.querySelector('.kg-graph .tr-node.on'); if (on) on.scrollIntoView({ block: 'nearest' }); place(); }); setTimeout(place, 120); if (typeof ResizeObserver === 'function') new ResizeObserver(place).observe(graph);
  return root;
}
