// NEVILLE SCARFE COURTYARD · the preliminary planting design and its alternative, as a script.
//
// SUPERSEDED (2026-12-25). The designs the site comes with (data/scarfe/schemes.json) are no longer the two this script
// builds. They are three small-scale schemes made by hand in the application on one 30 m² bed: docs/scarfe/CASE_STUDY.md.
// The script is kept as the record of the first round (four beds, 532 and 545 plants; its output is in git at de86f20).
// Running it does not reproduce the shipped schemes.
//
// A DEVELOPMENT TOOL, not part of the application (tools/ is never published). It is the design of ONE site, written down so
// that it can be made again: every step goes through a door the product gives a designer (the Intro, the bed tools of
// Spatial Planning, the recipes of Planting Strategy, the brushes of Planting Layout, the Schemes of Design Review). It
// computes no position and no count itself: where a plant set by hand stands is the designer's decision (the coordinates
// below, in metres of the site's own axes), and everything else is solved by the placement engine.
//
//   run it   open  http://localhost:8831/?project=scarfe  on a clean project space, then in the page:
//            const D = await import('/tools/site/designs/ubc-scarfe-courtyard.design.js'); await D.build(GP.design.ui.instance());
//   result   the working design is Scheme A; Design Review › Statistics › Schemes holds A and B.
//
// What the two schemes are:
//   A · Vine maple glade     one Acer circinatum as the tree of the open lawn, Pacific Northwest shrubs set by hand around it,
//                            a rule-built ground layer under and around them; a low floor along the stream with a line of
//                            maidenhair fern; a woodland floor under the existing trees; a fern lattice at the wall.
//   B · Flowering glade      the same beds, the same stream, floor and wall. The glade is planted again for flower through
//                            the year: Chionanthus virginicus as its tree, witch hazel and oakleaf hydrangea beside the
//                            currant, a long-season perennial field under them.
// Every plant is a record of the knowledge base; sizes are the recorded ones the recipes take. Nothing here states a fact
// about the site: soil stays unknown, so every fit is "unknown" until the site is visited.
export const DESIGN = {
  siteId: 'ubc-scarfe-courtyard', seed: 20261225,
  beds: [
    // the glade: an oval in the open lawn (Lawn B), centre and half-axes in site metres (u along the courtyard axis, v across)
    { key: 'glade', name: 'Glade bed', piece: 'cp.sc.05', oval: { u: 4.6, v: -15.6, a: 4.2, b: 3.4 } },
    { key: 'stream', name: 'Stream bed', piece: 'cp.sc.02', whole: true },
    { key: 'floor', name: 'Hemlock floor', piece: 'cp.sc.01', whole: true },
    { key: 'wall', name: 'Wall bed', piece: 'cp.sc.04', whole: true },
  ],
  // recipes. `hand`: made by hand from knowledge records (one plant = a brush for Plant one). `ask`: a rule-built candidate of
  // Planting Strategy for that bed, kept as offered. `kind`: the arrangement it is completed for.
  recipes: [
    { key: 'maple', hand: 'Vine maple', members: [['cand:acer-circinatum', 'Tree']], kind: 'points' },
    { key: 'huckleberry', hand: 'Evergreen huckleberry', members: [['vaccinium-ovatum', 'Shrub']], kind: 'points' },
    { key: 'currant', hand: 'Red-flowering currant', members: [['ribes-sanguineum', 'Shrub']], kind: 'points' },
    { key: 'gladeFloor', ask: ['Under trees'], for: 'glade', kind: 'area_fill' },
    { key: 'streamFloor', ask: ['Field of clumps · Under trees'], for: 'stream', kind: 'area_fill' },
    { key: 'fernLine', hand: 'Maidenhair line', members: [['adiantum-aleuticum', 'Unassigned']], kind: 'row' },
    { key: 'woodFloor', ask: ['Woodland floor'], for: 'floor', kind: 'area_fill' },
    { key: 'fernLattice', hand: 'Fern lattice', members: [['polystichum-munitum', 'Unassigned'], ['adiantum-aleuticum', 'Unassigned']], kind: 'points' },
    // scheme B
    { key: 'fringe', hand: 'Fringe tree', members: [['taxon:chionanthus-virginicus', 'Tree']], kind: 'points', scheme: 'B' },
    { key: 'witchhazel', hand: 'Witch hazel', members: [['taxon:hamamelis-x-intermedia-jelena', 'Shrub']], kind: 'points', scheme: 'B' },
    { key: 'hydrangea', hand: 'Oakleaf hydrangea', members: [['hydrangea-quercifolia', 'Shrub']], kind: 'points', scheme: 'B' },
    { key: 'colourField', ask: ['Long season · Maximal color'], for: 'glade', kind: 'area_fill', scheme: 'B' },
  ],
  // the line of the row along the stream bed, drawn by the designer through the middle of the bed (site metres u, v). The
  // engine tests every position on it: a fern is left out where the light record does not support it or a tree stands.
  streamLine: [[-20.5, 0.6], [-15, 0], [-11, -1], [-7.5, -2.9], [-3, -4.4], [1.2, -5.3]],
  // plants set by hand: [recipe, bed, du, dv] in metres from the centre of the glade oval
  A: { name: 'A · Vine maple glade', note: 'One vine maple as the tree of the lawn, Pacific Northwest shrubs and a woodland ground layer. The preliminary scheme.',
    hand: [['maple', 'glade', 1.5, 0.1], ['currant', 'glade', -3.05, -0.3], ['huckleberry', 'glade', 0.4, 2.2], ['huckleberry', 'glade', 0.9, -2.3]], gladeFill: 'gladeFloor' },
  B: { name: 'B · Flowering glade', note: 'The same beds; the glade planted again for flower through the year: fringe tree, witch hazel, oakleaf hydrangea, a long-season field.',
    hand: [['fringe', 'glade', 1.3, 0.1], ['currant', 'glade', -3.05, -0.3], ['witchhazel', 'glade', 0.2, 2.1], ['hydrangea', 'glade', 0.9, -2.2]], gladeFill: 'colourField' },
};

const r4 = (v) => Math.round(v * 1e4) / 1e4, tick = () => new Promise((r) => setTimeout(r, 30));
const fail = (m) => { throw new Error('design script: ' + m); };

export async function makeBeds(ui, log = []) {
  const ws = ui.ws, M = ui.model, beds = {}; ws.getClassLegend && ws.getClassLegend('all');
  for (const B of DESIGN.beds) { const have = ws.beds.find((b) => b.name === B.name); if (have) { beds[B.key] = have.bedId; continue; }
    if (!M.byId.get(B.piece)) fail(`the piece ${B.piece} is not in this site model`);
    const ring = B.oval ? Array.from({ length: 48 }, (_, i) => { const t = (i / 48) * 2 * Math.PI; return M.xy(B.oval.u + B.oval.a * Math.cos(t), B.oval.v + B.oval.b * Math.sin(t)).map(r4); }) : null;
    const o = B.whole ? { type: 'wholePiece', extentIds: [B.piece], name: B.name, method: 'design script: whole piece' } : { type: 'createBed', geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] }, name: B.name, method: 'design script: oval in site coordinates, clipped to the piece', extentIds: [B.piece] };
    const P = ws.tools.preview(o); if (P.errors.length || P.empty) fail(`${B.name}: ${(P.errors[0] && P.errors[0].message) || 'the outline meets no piece'}`);
    const before = new Set(ws.beds.map((b) => b.bedId)); ws.tools.commit(P.id, P.conflicts.length ? { conflict: 'trim-new' } : undefined); const nb = ws.beds.find((b) => !before.has(b.bedId)); if (!nb) fail(`${B.name} was not made`); beds[B.key] = nb.bedId; log.push(`bed ${B.name} · ${nb.areaM2} m²`); }
  ws.getClassLegend && ws.getClassLegend('all'); ws.save(); return beds;
}

export async function makeRecipes(ui, beds, log = [], only = null) {
  const mx = ui.mix, s = mx.s, ids = {}, run = (f) => { try { const t = f(); if (t) s.apply(t); } catch (e) { if (e.code !== 'NO_CHANGE') throw e; } };
  for (const R of DESIGN.recipes) { if (only && !only.includes(R.key)) continue; let m = null; const name = R.hand || null, have = name ? s.mixes.find((x) => x.name === name) : null;
    if (have) { ids[R.key] = have.id; continue; }
    if (R.hand) { for (const [id] of R.members) if (!s.store.plant(id)) fail(`no plant ${id} in the knowledge base`); m = s.create({ name: R.hand, members: R.members.map(([id, role]) => ({ plant: { id }, role, weight: 1 })) }); }
    else { s.refresh(); s.setScope({ kind: 'bed', bedId: beds[R.for] }); mx.system = null; await mx.discover(); const p = R.ask.map((nm) => s.proposals.find((x) => x.name === nm || x.name.startsWith(nm))).find(Boolean); if (!p) fail(`Planting Strategy offers no “${R.ask[0]}” for ${R.for}`); m = s.keep(p.id); }
    run(() => mx.arrangementTurn(s.mix(m.id), R.kind)); run(() => mx.proposeValuesTurn(s.mix(m.id)));
    // two records apart on a spread: the regional record is taken, else the first listed, and the recipe says so
    for (const id of mx.spreadConflicts ? mx.spreadConflicts(s.mix(m.id)) : []) { const x = s.mix(m.id).members.find((y) => y.id === id), O = (x && x.sizeOptions && x.sizeOptions.radiusM) || [], o = O.find((q) => q.tier === 'regional') || O[0]; if (!o) continue;
      run(() => ({ label: `spread ${r4(2 * o.radiusM)} m taken among recorded values`, mixId: m.id, expectRevision: s.mix(m.id).revision, edit: { type: 'set_parameter', memberId: id, field: 'radiusM', value: o.radiusM, basis: 'user_selected', note: `taken among recorded values that are apart (${o.sourceId || 'source'}${o.tier ? ', ' + o.tier : ''}): the regional record, else the first listed` } })); }
    run(() => s.planProvisionalParameters(m.id)); run(() => s.planConfirm(m.id)); m = s.mix(m.id); const RO = mx.recipeOf(m);
    if (!RO.executable) fail(`${m.name} is not executable: ${(RO.blockers || [])[0] || RO.state}`); mx.save(); ids[R.key] = m.id;
    log.push(`recipe ${m.name} [${R.kind}] · ${m.members.map((x) => `${x.plantName} r ${x.radiusM} h ${x.heightM ?? '?'}`).join('; ')}`); await tick(); }
  s.refresh(); try { s.setScope({ kind: 'allBeds' }); } catch { /* the scope stays */ } mx.system = null; mx.save(); return ids;
}

// one plant set by hand, through the Plant one tool's own placement (compose/paint.js)
function plantOne(ui, mixId, bedId, x, y, log) {
  const cmp = ui.compose, m = cmp.mix(mixId), mem = cmp.singleMember(m);
  const res = cmp.paint({ mixId, kind: 'points', single: { bedId, x: r4(x), y: r4(y), memberId: mem.id } }, 'replace');
  if (!res) fail(`${m.name} was not placed at ${r4(x)}, ${r4(y)}: ${(cmp.note && cmp.note.text) || 'refused'}`);
  if (cmp.held) fail(`${m.name}: the placement is held as a trial (it would take plants of a fill): place the plants set by hand before the fills`);
  log.push(`by hand · ${m.name} at ${r4(x)}, ${r4(y)}`); return res;
}
async function fill(ui, spec, log, overlap = 'reject') {
  const cmp = ui.compose, P = cmp.P, r = await cmp.solveAsync(spec, overlap), res = P.applySolved(spec, r.pv, { overlap, baseRev: r.rev }), got = res.result && res.result.ok ? res.result.plants.length : 0;
  if (!got) fail(`${cmp.mix(spec.mixId).name} placed nothing: ${(res.result && res.result.reasons && res.result.reasons[0]) || 'no plant fits'}`); cmp.save(); log.push(`${spec.kind} · ${cmp.mix(spec.mixId).name} · ${got} plants`); return res;
}
export async function plantGlade(ui, beds, ids, S, log) {
  const cmp = ui.compose, M = ui.model, G = DESIGN.beds.find((b) => b.key === 'glade').oval; cmp.sync(); let seed = DESIGN.seed + (S === DESIGN.B ? 100 : 0);
  for (const [rk, bk, du, dv] of S.hand) { const [x, y] = M.xy(G.u + du, G.v + dv); plantOne(ui, ids[rk], beds[bk], x, y, log); await tick(); }
  await fill(ui, { mixId: ids[S.gladeFill], kind: 'area_fill', seed: seed++, createdBy: 'designer', target: { kind: 'bed', bedId: beds.glade }, options: { onExhausted: 'continue' } }, log);
}
export async function plantRest(ui, beds, ids, log) {
  const cmp = ui.compose, place = await import('/src/place/index.js'); cmp.sync(); const P = cmp.P; let seed = DESIGN.seed + 10;
  // the stream: a line of maidenhair first (a row is solved before a fill), then the low floor around it
  const mp = P.out.beds.find((b) => b.bedId === beds.stream).geometry.coordinates, coordinates = DESIGN.streamLine.map(([u, v]) => ui.model.xy(u, v).map(r4)), chk = place.checkLine(mp, coordinates);
  if (!chk.ok) fail('the stream line does not stay inside the stream bed: ' + chk.errors[0]); const line = { bedId: beds.stream, coordinates };
  await fill(ui, { mixId: ids.fernLine, kind: 'row', seed: seed++, createdBy: 'designer', line }, log);
  await fill(ui, { mixId: ids.streamFloor, kind: 'area_fill', seed: seed++, createdBy: 'designer', target: { kind: 'bed', bedId: beds.stream }, options: { onExhausted: 'continue' } }, log, 'keep_existing');
  await fill(ui, { mixId: ids.woodFloor, kind: 'area_fill', seed: seed++, createdBy: 'designer', target: { kind: 'bed', bedId: beds.floor }, options: { onExhausted: 'continue' } }, log);
  // the wall: a square lattice turned to the site's own axis (the bed runs along the building), one row wide in this narrow bed
  const ax = P.out.frame.mallAxis.dir, ang = r4((Math.atan2(ax[1], ax[0]) * 180) / Math.PI);
  await fill(ui, { mixId: ids.fernLattice, kind: 'points', seed: seed++, createdBy: 'designer', target: { kind: 'bed', bedId: beds.wall }, grid: { angleDeg: ang } }, log);
}
export function clearGlade(ui, beds, log) { const cmp = ui.compose, P = cmp.P; for (const a of P.inBed(beds.glade).slice()) P.remove(a.id); cmp.save(); log.push('glade cleared'); }

export async function saveScheme(ui, S, log) {
  ui.setStage('overview'); await new Promise((r) => setTimeout(r, 1500)); const ov = ui.overview; ov.read(); ov.run('stats'); ov.run('statsTab', { tab: 'schemes' });
  const n = ov.modalEl.querySelector('[data-ovw-schemename]'), t = ov.modalEl.querySelector('[data-ovw-schemenote]'); if (!n) fail('the Schemes panel did not open'); n.value = S.name; t.value = S.note; ov.run('schemeSave');
  const msg = ov._rv && ov._rv.msg; if (!msg || msg.kind !== 'ok') fail('the scheme was not saved: ' + ((msg && msg.text) || '?')); log.push(msg.text); ov.run('closeModal');
}

// everything, on a clean project of the site that has been opened from the Intro (see the header)
export async function build(ui) {
  const log = []; if (ui.model.id !== DESIGN.siteId) fail('this page is not the Scarfe project'); if (!ui.project.started) fail('open the site from the Intro first');
  ui.setStage('spatial'); await tick(); const beds = await makeBeds(ui, log);
  ui.setStage('mix'); await tick(); const ids = await makeRecipes(ui, beds, log);
  ui.setStage('composition'); await new Promise((r) => setTimeout(r, 800));
  await plantGlade(ui, beds, ids, DESIGN.A, log); await plantRest(ui, beds, ids, log); await saveScheme(ui, DESIGN.A, log);
  ui.setStage('composition'); await new Promise((r) => setTimeout(r, 800)); clearGlade(ui, beds, log); await plantGlade(ui, beds, ids, DESIGN.B, log); await saveScheme(ui, DESIGN.B, log);
  return { beds, ids, log };
}
