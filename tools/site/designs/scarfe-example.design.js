// NEVILLE SCARFE COURTYARD · the example design the site comes with (data/scarfe/schemes.json), as a script.
//
// A DEVELOPMENT TOOL, not part of the application (tools/ is never published). It is the design of ONE site, written down so
// that it can be made again: every step goes through a door the product gives a designer (the brief of the Start page, the
// whole-piece bed tool and the zone priority of Spatial Planning, Must include of the Database, the presets and the Plants
// entry of Planting Strategy, the site check and the replacement list of a recipe, Plant one and the fills of Planting
// Layout, the Schemes of Design Review). It computes no position and no count itself: where the one tree stands is the
// designer's decision (the coordinates below, in metres of the site's own axes), which plant replaces a misfit is the
// designer's choice among the plants the tool lists, by the rule each theme states, and everything else is solved by the
// placement engine.
//
//   run it   serve the checkout (tools/serve.py), open  http://localhost:8833/?project=scarfe  on a clean project space;
//            on the Start page choose "Start from a hypothetical brief", then Open an example and, under the Scarfe picture,
//            "Start empty on this site"; then in the page:
//            const D = await import('/tools/site/designs/scarfe-example.design.js'); const R = await D.build(GP.design.ui.instance());
//   result   the working design is the example; Design Review › Statistics › Schemes holds it. D.siteFile(ui) returns the
//            text of data/scarfe/schemes.json.
//
// WHAT THE EXAMPLE IS. A small garden, read as the stand-in for a household garden. Nothing is drawn: the five existing beds
// are taken whole. The design is three themes, each ONE recipe, and one tree:
//   Woodland floor   the ground under the crowns of beds A, B and D. Asked of the Under Trees preset with the nine plants of
//                    Dan Pearson's Chatsworth list that the knowledge base holds marked Must include.
//   Stream edge      the open ground of beds A and B, the two that touch the stream. Started from the plants of the same
//                    list that are recorded for wet ground (the Plants entry: no preset).
//   Flower           beds C and E, beside the path and open to the sky. Asked of the Maximal Color preset alone.
//   One vine maple   set by hand in the open ground of bed B, for height in a planting that is knee-high everywhere else.
// The same loop runs in each theme: a recipe is made, the tool reads it against the ground it is meant for, and every plant
// known not to fit more than half of that ground is replaced from the list the tool offers.
// Nothing here states a fact about the site: soil moisture is not measured, so every fit stays "unknown" until a visit.
export const DESIGN = {
  siteId: 'ubc-scarfe-courtyard', seed: 20261226,
  // 02 · the zones are read by the Spatial priority: beside a path or not, under a crown or not
  priority: 'spatial',
  beds: [
    { key: 'A', name: 'Existing bed A', piece: 'cp.sc.01' }, { key: 'B', name: 'Existing bed B', piece: 'cp.sc.02' }, { key: 'C', name: 'Existing bed C', piece: 'cp.sc.04' },
    { key: 'D', name: 'Existing bed D', piece: 'cp.sc.06' }, { key: 'E', name: 'Existing bed E', piece: 'cp.sc.07' },
  ],
  // 03 · the precedent: a recorded case of the site's own knowledge layer (data/scarfe/knowledge)
  precedent: 'system:case.pearson-chatsworth-2015',
  // a plant is a misfit when the tool knows it not to fit more than this share of the recipe's ground
  misfitShare: 0.5,
  // `ground`: what the recipe is made for (its scope in Planting Strategy). `swap`: which plant of the tool's replacement
  // list takes a misfit's place. `expect`: what that gave on 2026-12-26; the script stops if the records now give another.
  themes: [
    { key: 'wood', name: 'Woodland floor, after Dan Pearson', kind: 'area_fill', ground: { classOf: ['A', 'Under crown'] },
      mustInclude: 'precedent', ask: 'Evergreen floor · Under trees', swap: 'first', expect: { 'Zizia aurea': 'Tellima grandiflora' } },
    { key: 'stream', name: 'Stream edge, after Dan Pearson', kind: 'area_fill', ground: { classOf: ['A', 'Open sky'] },
      plants: ['matteuccia-struthiopteris', 'deschampsia-cespitosa', 'taxon:iris-fulva', 'taxon:juncus-effusus'], swap: 'wet',
      expect: { 'Deschampsia cespitosa': 'Juncus patens', 'Iris fulva': 'Tradescantia ohiensis', 'Juncus effusus': 'Carex bromoides' } },
    { key: 'flower', name: 'Flower through the seasons', kind: 'area_fill', ground: { beds: ['C', 'E'] },
      ask: 'Long season · Maximal color', swap: 'flowering',
      expect: { 'Asarum caudatum': "Astilbe chinensis 'Visions in Pink'", "Persicaria amplexicaulis 'Firetail'": 'Tradescantia ohiensis', 'Camassia quamash': 'Scutellaria incana' } },
    { key: 'tree', name: 'Vine maple', kind: 'points', ground: { zoneOf: ['B', 'Open sky'] }, hand: [['cand:acer-circinatum', 'Tree']] },
  ],
  // the designer's rule for a replacement, one per theme: the first plant of the tool's list that ...
  swaps: {
    first: { says: 'the first plant of the list', test: () => true },
    wet: { says: 'the first plant of the list recorded for wet ground', test: (r) => (r.water || []).includes('wet') },
    flowering: { says: 'the first plant of the list with flowering months on record', test: (r) => (r.floweringMonths || []).length > 0 },
  },
  // 04 · the one plant set by hand: site metres (u along the courtyard axis, v across), in the open ground of bed B
  tree: { theme: 'tree', bed: 'B', u: -10.75, v: -3.25 },
  // 04 · which recipe goes on which ground. A class is every zone of that kind; a bed is the whole bed.
  placements: [
    ['stream', { classOf: ['A', 'Open sky'] }], ['wood', { classOf: ['A', 'Under crown'] }], ['wood', { bed: 'D' }], ['flower', { bed: 'C' }], ['flower', { bed: 'E' }],
  ],
  scheme: { name: 'Scarfe Courtyard example', note: 'Five existing beds planted again in three themes: a woodland floor under the trees and a stream edge, both begun from Dan Pearson’s Chatsworth plant list and checked against this ground; a flower border beside the path; one vine maple set by hand.' },
};

const r4 = (v) => Math.round(v * 1e4) / 1e4, tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const fail = (m) => { throw new Error('design script: ' + m); };

// 02 · the brief's conditions (when the project began from the brief), the five beds, the zone priority
export async function makeBeds(ui, log = []) {
  const ws = ui.ws, M = ui.model, beds = {}; ws.getClassLegend && ws.getClassLegend('all');
  const chip = document.querySelector('[data-brief-apply]'); if (chip) { chip.click(); await tick(200); const { briefState } = await import('/src/project/brief.js'), st = briefState(ws, ui.siteBrief);
    if (st.open.length) fail(`the brief was not applied in full: ${st.open.map((c) => c.key).join(', ')} left out`); log.push(`brief · ${st.applied} condition records, each an assumption`); }
  for (const B of DESIGN.beds) { const have = ws.beds.find((b) => b.name === B.name); if (have) { beds[B.key] = have.bedId; continue; }
    if (!M.byId.get(B.piece)) fail(`the piece ${B.piece} is not in this site model`);
    const P = ws.tools.preview({ type: 'wholePiece', extentIds: [B.piece], name: B.name, method: 'design script: whole piece' }); if (P.errors.length || P.empty) fail(`${B.name}: ${(P.errors[0] && P.errors[0].message) || 'the outline meets no piece'}`);
    const before = new Set(ws.beds.map((b) => b.bedId)); ws.tools.commit(P.id, P.conflicts.length ? { conflict: 'trim-new' } : undefined); const nb = ws.beds.find((b) => !before.has(b.bedId)); if (!nb) fail(`${B.name} was not made`); beds[B.key] = nb.bedId; log.push(`bed ${B.name} · ${nb.areaM2} m²`); }
  if (ws.scheme !== DESIGN.priority) ws.setScheme(DESIGN.priority); ws.getClassLegend && ws.getClassLegend('all'); ws.save(); log.push(`zones read by the ${DESIGN.priority} priority`); return beds;
}

// a ground of the design -> the scope (03) or the target (04) the tool knows it by
function groundOf(G, beds, zones, as) {
  const zone = ([b, part]) => zones.find((z) => z.bedId === beds[b] && String(z.label).includes(part)) || fail(`bed ${b} has no zone “${part}”`);
  if (G.classOf) return { kind: 'classGroup', classKey: zone(G.classOf).classKey };
  if (G.zoneOf) return { kind: 'zone', zoneId: zone(G.zoneOf).zoneId };
  if (G.beds) return as === 'target' ? fail('a placement takes one bed') : { kind: 'selectedBeds', bedIds: G.beds.map((b) => beds[b]) };
  return { kind: 'bed', bedId: beds[G.bed] };
}

// 03 · Must include, as the Database sets it (mixui/database.js · setUse)
function mark(ui, ids, v) { const P = ui.project; if (!P.d.plantUse) P.d.plantUse = {}; for (const id of ids) { if (v) P.d.plantUse[id] = v; else delete P.d.plantUse[id]; } P.touch('plantUse'); }

export async function makeRecipes(ui, beds, log = []) {
  const mx = ui.mix, s = mx.s, st = mx.store, ids = {}, run = (f) => { try { const t = f(); if (t) s.apply(t); } catch (e) { if (e.code !== 'NO_CHANGE') throw e; } };
  const { replacementsFor } = await import('/src/mix/assist.js'), { coverage } = await import('/src/mix/niche.js');
  const share = (m, x) => { const ctx = s.context(m.scope); return coverage(x.nicheRules, ctx, { byBed: false, byClass: false }).combined.notSupported / ctx.areaM2; };
  const C = st.recipes.find((r) => r.id === DESIGN.precedent); if (!C) fail(`the case ${DESIGN.precedent} is not in this knowledge base`); const listed = C.members.map((m) => m.plantId);
  s.refresh();
  for (const T of DESIGN.themes) { const have = s.mixes.find((x) => x.name === T.name); if (have) { ids[T.key] = have.id; continue; }
    s.setScope(groundOf(T.ground, beds, s.out.zones, 'scope')); let m = null;
    if (T.hand) m = s.create({ name: T.name, members: T.hand.map(([id, role]) => ({ plant: { id }, role, weight: 1 })) });
    else if (T.plants) { for (const id of T.plants) if (!listed.includes(id)) fail(`${id} is not a plant of the case`); m = mx.createFromPlants(T.plants); if (!m) fail(`${T.name}: the Plants entry made nothing`); mx.closeModal(); }
    else { if (T.mustInclude) { mark(ui, listed, 'required'); log.push(`Must include · the ${listed.length} plants held of ${C.name}`); }
      mx.system = null; await mx.discover(); const p = s.proposals.find((x) => x.name === T.ask); if (!p) fail(`Planting Strategy offers no “${T.ask}” for ${T.name}`); m = s.keep(p.id);
      const pf = (s.mix(m.id).proposal && s.mix(m.id).proposal.candidate && s.mix(m.id).proposal.candidate.prefs) || null;
      if (T.mustInclude && pf) log.push(`  placed by the preset: ${pf.required.map((id) => st.plant(id).name).join(', ')} · not placed: ${pf.missing.map((x) => st.plant(x.plantId).name).join(', ')}`); }
    log.push(`recipe ${T.name} · as it came: ${s.mix(m.id).members.map((x) => x.plantName).join(', ')}`);
    // the site check, and a replacement for every plant known not to fit more than half of this ground
    if (T.swap) { const W = DESIGN.swaps[T.swap], got = {};
      for (const x of s.mix(m.id).members.slice()) { const live = s.mix(m.id), no = share(live, x); if (no <= DESIGN.misfitShare) continue;
        const R = replacementsFor(st, s.region, live, x.id, s.context(live.scope), { limit: 999 }), i = R.order.findIndex((r) => r.fit.notSupported <= DESIGN.misfitShare && W.test(r)); if (i < 0) fail(`${T.name}: no replacement for ${x.plantName}`);
        const pick = R.order[i]; run(() => s.planReplace(m.id, x.id, pick.name)); got[x.plantName] = pick.name;
        log.push(`  ${x.plantName} is known not to fit ${Math.round(no * 100)} % of this ground → ${pick.name} (${W.says}: number ${i + 1} of ${R.total})`); }
      if (JSON.stringify(got) !== JSON.stringify(T.expect || {})) fail(`${T.name}: the replacements are no longer the recorded ones: ${JSON.stringify(got)}`); }
    run(() => ({ label: 'name', mixId: m.id, expectRevision: s.mix(m.id).revision, edit: { type: 'rename', name: T.name } }));
    run(() => mx.arrangementTurn(s.mix(m.id), T.kind)); run(() => mx.proposeValuesTurn(s.mix(m.id)));
    // two records apart on a spread: the regional record is taken, else the first listed, and the recipe says so
    for (const id of mx.spreadConflicts ? mx.spreadConflicts(s.mix(m.id)) : []) { const x = s.mix(m.id).members.find((y) => y.id === id), O = (x && x.sizeOptions && x.sizeOptions.radiusM) || [], o = O.find((q) => q.tier === 'regional') || O[0]; if (!o) continue;
      run(() => ({ label: `spread ${r4(2 * o.radiusM)} m taken among recorded values`, mixId: m.id, expectRevision: s.mix(m.id).revision, edit: { type: 'set_parameter', memberId: id, field: 'radiusM', value: o.radiusM, basis: 'user_selected', note: `taken among recorded values that are apart (${o.sourceId || 'source'}${o.tier ? ', ' + o.tier : ''}): the regional record, else the first listed` } })); }
    run(() => s.planProvisionalParameters(m.id)); run(() => s.planConfirm(m.id)); m = s.mix(m.id); const RO = mx.recipeOf(m);
    if (!RO.executable) fail(`${m.name} is not executable: ${(RO.blockers || [])[0] || RO.state}`); mx.save(); ids[T.key] = m.id;
    log.push(`  ready [${T.kind}] · ${m.members.map((x) => `${x.plantName} r ${x.radiusM} h ${x.heightM ?? '?'}`).join('; ')}`);
    // the marks have done their work once the list has been through both of its themes: the next request is the tool's own
    if (T.key === 'stream') { mark(ui, listed, null); log.push('Must include · cleared'); } await tick(); }
  s.refresh(); try { s.setScope({ kind: 'allBeds' }); } catch { /* the scope stays */ } mx.system = null; mx.save(); return ids;
}

// 04 · one plant set by hand, through the Plant one tool's own placement (compose/paint.js)
function plantOne(ui, mixId, bedId, x, y, log) {
  const cmp = ui.compose, m = cmp.mix(mixId), mem = cmp.singleMember(m);
  const res = cmp.paint({ mixId, kind: 'points', single: { bedId, x: r4(x), y: r4(y), memberId: mem.id } }, 'replace');
  if (!res) fail(`${m.name} was not placed at ${r4(x)}, ${r4(y)}: ${(cmp.note && cmp.note.text) || 'refused'}`);
  if (cmp.held) fail(`${m.name}: the placement is held as a trial: place the plant set by hand before the fills`);
  log.push(`by hand · ${m.name} in bed ${DESIGN.tree.bed}`); return res;
}
async function fill(ui, spec, log, overlap = 'keep_existing') {
  const cmp = ui.compose, P = cmp.P, r = await cmp.solveAsync(spec, overlap), res = P.applySolved(spec, r.pv, { overlap, baseRev: r.rev }), got = res.result && res.result.ok ? res.result.plants.length : 0;
  if (!got) fail(`${cmp.mix(spec.mixId).name} placed nothing: ${(res.result && res.result.reasons && res.result.reasons[0]) || 'no plant fits'}`); cmp.save(); log.push(`fill · ${cmp.mix(spec.mixId).name} on ${spec.target.kind === 'bed' ? 'the whole bed' : 'every zone of its class'} (${res.assignment.bedIds.join(', ')}) · ${got} plants`); return res;
}
export async function plant(ui, beds, ids, log) {
  const cmp = ui.compose, M = ui.model; cmp.sync(); let seed = DESIGN.seed; const zones = ui.mix.s.out.zones;
  // the tree first: a plant set by hand is placed before the fills, which then keep clear of it
  { const T = DESIGN.tree, [x, y] = M.xy(T.u, T.v); plantOne(ui, ids[T.theme], beds[T.bed], x, y, log); await tick(); }
  for (const [key, G] of DESIGN.placements) await fill(ui, { mixId: ids[key], kind: 'area_fill', seed: seed++, createdBy: 'designer', target: groundOf(G, beds, zones, 'target'), options: { onExhausted: 'continue' } }, log);
}

// 05 · saved with the Schemes panel's own controls
export async function saveScheme(ui, S, log) {
  ui.setStage('overview'); await tick(1500); const ov = ui.overview; ov.read(); ov.run('stats'); ov.run('statsTab', { tab: 'schemes' });
  const n = ov.modalEl.querySelector('[data-ovw-schemename]'), t = ov.modalEl.querySelector('[data-ovw-schemenote]'); if (!n) fail('the Schemes panel did not open'); n.value = S.name; t.value = S.note; ov.run('schemeSave');
  const msg = ov._rv && ov._rv.msg; if (!msg || msg.kind !== 'ok') fail('the scheme was not saved: ' + ((msg && msg.text) || '?')); log.push(msg.text); ov.run('closeModal');
}
// the text of data/scarfe/schemes.json: the schemes of this project space, written with the product's own export
export async function siteFile(ui) { const { Schemes } = await import('/src/project/schemes.js'), SC = new Schemes(ui.project.storage, { siteId: ui.model.id }), L = SC.list().filter((s) => !s.shipped && !String(s.id).startsWith('site.')); if (!L.length) fail('no scheme is saved in this project space'); return SC.siteFile(L.map((s) => s.id)); }

// everything, on a clean project of the site that has been opened from the Start page (see the header)
export async function build(ui) {
  const log = []; if (ui.model.id !== DESIGN.siteId) fail('this page is not the Scarfe project'); if (!ui.project.started) fail('open the site from the Start page first');
  ui.setStage('spatial'); await tick(400); const beds = await makeBeds(ui, log);
  ui.setStage('mix'); await tick(1500); const ids = await makeRecipes(ui, beds, log);
  ui.setStage('composition'); await tick(2500); await plant(ui, beds, ids, log);
  const P = ui.compose.P, V = P.verify(); if (!V.ok) fail('the design does not pass the engine’s own checks'); if (P.stale().length) fail('a placement is stale');
  log.push(`${P.plants().length} plants · checks pass · nothing stale`); await saveScheme(ui, DESIGN.scheme, log);
  return { beds, ids, log };
}
