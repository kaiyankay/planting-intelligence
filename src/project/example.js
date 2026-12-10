// MAIN MALL · COMPOSITION EXAMPLE · one finished design to open, look at and change.
//
// It lives in its own project space (space.js: ?project=example) and never reads or writes the designer's own project.
// It is not a drawing and not a stored result: the first time the space is opened in a browser the example is MADE here,
// through the doors a designer uses, and from then on it is the saved project of that space.
//
//   02  beds        outlines given in mall coordinates (u along the mall, v across it), clipped by Spatial Design to the real
//                   lawn pieces of Main Mall (createBed / wholePiece). Nothing is drawn outside a lawn; no lawn is changed.
//   03  recipes     Phase 03's own starting points for these beds (the rule-built candidates of the four planting systems and
//                   the hand-written examples), kept in My Palette and completed the way Customize does it: the arrangement
//                   named, the recorded spreads proposed, the values confirmed. One recipe is kept WITHOUT its arrangement:
//                   a draft, so the palette shows what a draft is.
//   04  placements  each recipe applied by the placement engine on its bed (the page's own solve worker, the same preview and
//                   the same apply a brush uses). One brush is used on two neighbouring beds. One bed is left unplanted.
//
// Which plant stands where is the engine's answer on this ground with the knowledge this build holds. Nothing here chooses a
// position, a count or a colour. Examples, not AI and not a planting recommendation.
import { SPACES, spaceOf } from './space.js';

export const EXAMPLE_VERSION = 8;
export const EXAMPLE_SEED = 20261206;
const SNAPSHOT_URL = 'data/examples/main-mall-example.json';      // made by ?project=example&snapshot=make from a live build (see fromSnapshot)
// a flowing edge across the mall: u = u0 + slope·v + amp·sin(2πv / len). The lawns of Main Mall end on diagonal paths, so the
// edges between two beds lean the way the paths do.
const wave = (u0, amp, len, slope = 0, v0 = -9, v1 = 9, step = 0.7) => { const out = []; for (let v = v0; v <= v1 + 1e-6; v += step) out.push([u0 + slope * v + amp * Math.sin((v / len) * Math.PI * 2), v]); return out; };
// the outline of a bed between two flowing edges across the mall (u = a(v) .. b(v)); the lawn piece clips the rest
const between = (a, b) => [...a, ...b.slice().reverse()];
const FAR = (u) => wave(u, 0, 9);
// BEDS, west to east. piece: the lawn piece that clips the outline. A planted bed and its neighbour are 1.7 m apart.
export const EXAMPLE_BEDS = [
  { key: 'meadowW', name: 'Meadow West', piece: 'cp.mm.03a', uv: between(FAR(10), wave(47.4, 1.1, 15, -0.5)) },
  { key: 'meadowE', name: 'Meadow East', piece: 'cp.mm.03a', uv: between(wave(49.1, 1.1, 15, -0.5), FAR(70)) },
  { key: 'crowns', name: 'Under the Crowns', piece: 'cp.mm.03b', whole: true },
  { key: 'maple', name: 'Maple Glade', piece: 'cp.mm.04', uv: between(FAR(60), wave(91, -1, 13, 0.5)) },
  { key: 'fern', name: 'Fern Floor', piece: 'cp.mm.04', uv: between(wave(92.7, -1, 13, 0.5), wave(111.8, 0.9, 11, -0.1)) },
  { key: 'rhythm', name: 'Rhythm Bed', piece: 'cp.mm.04', uv: between(wave(113.5, 0.9, 11, -0.1), FAR(135)) },
  { key: 'edge', name: 'Dogwood Walk', piece: 'cp.mm.05', whole: true },
  { key: 'matrix', name: 'Sunny Matrix', piece: 'cp.mm.06', uv: between(FAR(120), wave(146.2, 1, 14, 0.45)) },
  { key: 'colour', name: 'Colour Field', piece: 'cp.mm.06', uv: between(wave(147.9, 1, 14, 0.45), wave(154.3, -0.9, 12, 0.15)) },
  { key: 'open', name: 'Open Bed', piece: 'cp.mm.06', uv: between(wave(156, -0.9, 12, 0.15), FAR(175)) },
];
// RECIPES. Each is a starting point of Phase 03 asked FOR ONE BED (`for`): the scope is set to that bed before Discover, so the
// rule-built candidates are the ones 03 builds for that ground. names: first choice, then fallbacks (the knowledge of a build
// decides which are offered).
export const EXAMPLE_RECIPES = [
  { key: 'row', for: 'edge', names: ['Dogwood row'], kind: 'row' },
  { key: 'meadow', for: 'meadowE', names: ['Cool-season led · True meadow', 'Warm-season led · True meadow', 'Short meadow · True meadow', 'Grass matrix'] },
  { key: 'floor', for: 'crowns', names: ['Evergreen floor · Under trees', 'Field of clumps · Under trees', 'Spreading carpet · Under trees', 'Woodland floor'] },
  { key: 'maple', for: 'maple', names: ['Maple over fern', 'Dogwood grove'] },
  { key: 'fern', for: 'fern', names: ['Dogwood grove', 'Woodland floor'] },
  { key: 'rhythm', for: 'rhythm', names: ['Field of clumps · Under trees', 'Flowering rhythm'], kind: 'points' },   // set out on a grid: where a plant cannot stand the point stays empty, and says so
  { key: 'matrix', for: 'matrix', names: ['Flower-rich · Matrix based', 'Low matrix · Matrix based', 'Grass matrix'] },
  { key: 'colour', for: 'colour', names: ['Summer peak · Maximal color', 'Long season · Maximal color', 'Flowering drifts'] },
  { key: 'draft', for: 'open', names: ['Airy grass veil', 'Carpet with grass tufts', 'Low dry carpet'], draft: true },
];
// PLACEMENTS, in the order they are made. The meadow brush is used twice (two placements of one recipe, side by side) and so
// is the evergreen floor: once under the existing crowns, once AROUND the dogwoods just planted (keep: the row stays).
// A fill that reaches a plant with no position left goes on with the others (the designer's "Continue with the others"):
// the result says which plants ran out and by how much the shares moved.
export const EXAMPLE_PLACEMENTS = [
  { recipe: 'row', bed: 'edge', row: true },
  { recipe: 'meadow', bed: 'meadowE' }, { recipe: 'meadow', bed: 'meadowW' },
  { recipe: 'floor', bed: 'crowns' }, { recipe: 'floor', bed: 'edge', keep: true },
  { recipe: 'maple', bed: 'maple' }, { recipe: 'fern', bed: 'fern' },
  { recipe: 'rhythm', bed: 'rhythm', grid: true }, { recipe: 'matrix', bed: 'matrix' }, { recipe: 'colour', bed: 'colour' },
];

const r4 = (v) => Math.round(v * 1e4) / 1e4;
const tick = () => new Promise((res) => setTimeout(res, 30));

// the long axis of a bed, drawn in from both ends until it lies inside one connected part (stands in for a drawn centreline)
function axisOf(place, out, bedId) {
  const mp = out.beds.find((b) => b.bedId === bedId).geometry.coordinates, part = mp.reduce((a, b) => (b[0].length > a[0].length ? b : a), mp[0]), ring = part[0]; let best = null, bd = -1;
  for (let i = 0; i < ring.length; i++) for (let j = i + 1; j < ring.length; j++) { const d = Math.hypot(ring[i][0] - ring[j][0], ring[i][1] - ring[j][1]); if (d > bd) { bd = d; best = [ring[i], ring[j]]; } }
  for (let t = 0.1; t < 0.45; t += 0.02) { const [p, q] = best, a = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], b = [q[0] - (q[0] - p[0]) * t, q[1] - (q[1] - p[1]) * t]; if (place.checkLine(mp, [a, b]).ok) return { bedId, coordinates: [a.map(r4), b.map(r4)] }; }
  return null;
}

export class ExampleBuilder {
  constructor(ui) { this.ui = ui; this.state = 'idle'; this.step = ''; this.done = 0; this.total = 0; this.log = []; this.error = null; this.el = null; }
  get space() { return spaceOf(this.ui.Q); }
  get built() { const e = this.ui.project.d.example; return !!(e && e.version === EXAMPLE_VERSION && e.complete); }
  // the address of the example, from anywhere in the product
  static href() { let l = null; try { l = new URLSearchParams(location.search).get('layers'); } catch { l = null; } return location.pathname + '?project=example&step=compose' + (l === 'public' ? '&layers=public' : ''); }      /* ?layers=public (the tracked knowledge alone) stays with the example */
  say(step) { this.step = step; this.log.push(step); this.render(); }
  render() {
    const ui = this.ui; if (!this.el) { this.el = document.createElement('div'); this.el.id = 'examplebuild'; this.el.setAttribute('role', 'status'); ui.app.append(this.el); }
    const on = this.state === 'building' || this.state === 'failed'; this.el.hidden = !on; if (!on) return;
    const pct = this.total ? Math.round((this.done / this.total) * 100) : 0;
    this.el.innerHTML = this.state === 'failed' ? `<strong>The example could not be made</strong><span>${String(this.error || '').replace(/[<&]/g, '')}</span><button type="button" data-example-retry>Try again</button>`
      : `<strong>Making the example on Main Mall</strong><span>${this.step.replace(/[<&]/g, '')}</span><i class="bar"><b style="width:${pct}%"></b></i><small>Beds are drawn inside the real lawns; each recipe is asked from Phase 03 for its bed and the engine places every plant. Once per browser, about a minute.</small>`;
    const b = this.el.querySelector('[data-example-retry]'); if (b) b.onclick = () => this.rebuild();
  }
  async whenReady() { const ui = this.ui; for (let i = 0; i < 400; i++) { if (ui.mix && ui.mix.ready && ui.mix.s && ui.compose) return true; if (ui.mix && ui.mix.error) throw new Error('the plant knowledge could not be loaded: ' + ui.mix.error); await new Promise((r) => setTimeout(r, 100)); } throw new Error('the plant knowledge did not load'); }
  // run once per space; a build that was interrupted starts again from an empty space
  async ensure() {
    if (this.space !== 'example' || this.state === 'building') return false; const ui = this.ui;
    if (this.built) { this.checkSnapshot(); this.offerSnapshot(); return false; }
    if (await this.fromSnapshot()) return true;
    this.state = 'building'; this.total = EXAMPLE_BEDS.length + EXAMPLE_RECIPES.length + EXAMPLE_PLACEMENTS.length + 1; this.done = 0; this.say('Reading the site model and the plant knowledge…');
    try { await this.whenReady(); await this.build(); this.state = 'done'; this.render(); ui.refresh(); return true; }
    catch (e) { console.error('example', e); this.state = 'failed'; this.error = (e && e.message) || String(e); this.render(); return false; }
  }
  // ---- the SNAPSHOT (completion rerun · S04). The first opening made the example live, about 40–60 s. A snapshot is that same
  // project as the engine made and saved it here (beds, recipes, assignments with their seeds and fingerprints, every plant
  // with its id and position), written by the build itself (?snapshot=make, a developer step), never edited by hand. It is
  // used only when it was made for THIS example version, THIS knowledge revision and THIS placement engine; it is written
  // into the example space alone (the designer's project is another space), and after it opens every placement is checked
  // against the design as it is now: one that is out of date sends the example back to the live build. Nothing is invented.
  async fromSnapshot() {
    const ui = this.ui, st = ui.project.storage; let no = false; try { no = sessionStorage.getItem('gp.example.nosnap') === '1' || (ui.Q && ui.Q.get && ui.Q.get('snapshot') === '0'); } catch { no = false; }
    if (no || !st || st.space !== 'example' || !st.setItem) return false;
    this.state = 'building'; this.total = 3; this.done = 0; this.say('Opening the example made by the engine…');
    try { const res = await fetch(SNAPSHOT_URL, { cache: 'no-cache' }); if (!res.ok) throw new Error('no snapshot'); const S = await res.json(); this.done = 1; this.say('Checking it against this build…');
      await this.whenReady(); const place = await import('../place/index.js'), M = S.meta || {}, why = [];
      if (M.exampleVersion !== EXAMPLE_VERSION) why.push('example version'); if (M.knowledgeRevision !== ui.mix.store.revision) why.push('plant knowledge'); if (M.engine !== place.PLACEMENT_ENGINE.version) why.push('placement engine');
      if (!S.keys || !S.keys['gp.project.r31.v1']) why.push('incomplete');
      if (why.length) { this.log.push('snapshot not used: ' + why.join(', ')); this.state = 'idle'; return false; }
      const proj = JSON.parse(S.keys['gp.project.r31.v1']); proj.example = { ...(proj.example || {}), from: 'snapshot', snapshotMadeAt: M.madeAt || null, openedAt: new Date().toISOString() };
      if (st.clear) st.clear(); for (const [k, v] of Object.entries(S.keys)) st.setItem(k, k === 'gp.project.r31.v1' ? JSON.stringify(proj) : v);
      try { sessionStorage.setItem('gp.example.snapcheck', '1'); } catch { /* checked anyway on the next opening */ }
      this.done = 2; this.say('Opening…'); location.replace(ExampleBuilder.href()); return true; }
    catch (e) { this.log.push('snapshot not used: ' + ((e && e.message) || e)); this.state = 'idle'; return false; }
  }
  // after a snapshot opened: every placement must be current on the design as it is now, else the live build makes it again
  async checkSnapshot() {
    const ui = this.ui, e = ui.project.d.example; let due = false; try { due = sessionStorage.getItem('gp.example.snapcheck') === '1'; } catch { due = false; } if (!e || e.from !== 'snapshot' || !due) return;
    try { await this.whenReady(); const cmp = ui.compose; for (let i = 0; i < 100 && !(cmp && cmp.P); i++) await new Promise((r) => setTimeout(r, 100)); cmp.sync(); const P = cmp.P, stale = P.plan.list.filter((a) => cmp.state(a.id).state === 'stale');
      try { sessionStorage.removeItem('gp.example.snapcheck'); } catch { /* nothing kept */ }
      if (stale.length) { console.warn('example snapshot out of date:', stale.length, 'placements'); try { sessionStorage.setItem('gp.example.nosnap', '1'); } catch { /* the live build runs anyway */ } this.rebuild(); return; }
      ui.project.d.example = { ...e, checked: { at: new Date().toISOString(), placements: P.plan.list.length, plants: P.plants().length } }; ui.project.save(); }
    catch (err) { console.warn('example snapshot check', err); }
  }
  // developer step: ?project=example&snapshot=make on a LIVE-built example offers its saved project as the snapshot file
  offerSnapshot() {
    const ui = this.ui, e = ui.project.d.example; if (!(ui.Q && ui.Q.get && ui.Q.get('snapshot') === 'make')) return;
    const st = ui.project.storage; if (!st || !e || e.from === 'snapshot') { console.warn('a snapshot is made from a live-built example only'); return; }
    const run = async () => { await this.whenReady(); const place = await import('../place/index.js'), keys = {}; for (let i = 0; i < st.length; i++) { const k = st.key(i); if (k) keys[k] = st.getItem(k); }
      const S = { format: 'planting-intelligence/example-snapshot', meta: { exampleVersion: EXAMPLE_VERSION, knowledgeRevision: ui.mix.store.revision, engine: place.PLACEMENT_ENGINE.version, seed: EXAMPLE_SEED, builtAt: e.builtAt || null, madeAt: new Date().toISOString(), plants: e.plants || null }, keys };
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = 'main-mall-example.json'; a.textContent = 'Download the example snapshot'; a.id = 'examplesnapshot'; a.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:50;background:#fff;padding:8px 12px;border:1px solid #ccc;border-radius:6px;font:13px var(--font, sans-serif)'; document.body.append(a); };
    run().catch((err) => console.warn('snapshot', err));
  }
  rebuild() { const ui = this.ui, st = ui.project.storage; try { if (st && st.space === 'example' && st.clear) st.clear(); } catch { /* nothing kept */ } location.replace(ExampleBuilder.href()); }

  async build() {
    const ui = this.ui, ws = ui.ws, M = ui.model, mx = ui.mix, s = mx.s, cmp = ui.compose, pr = ui.project, place = await import('../place/index.js');
    const fail = (t) => { throw new Error(t); };
    // an interrupted build left something behind: the example is always made on an empty design
    if (ws.beds.length || s.mixes.length) { let again = false; try { again = sessionStorage.getItem('gp.example.retry') === '1'; sessionStorage.setItem('gp.example.retry', '1'); } catch { again = true; } if (!again) return this.rebuild(); fail('an earlier attempt left a partial design in the example space'); }
    pr.d.entry = 'demo'; pr.d.name = SPACES.example; pr.d.example = { version: EXAMPLE_VERSION, complete: false, startedAt: new Date().toISOString() }; pr.save();

    // ---- 02 · the beds, inside the real lawns
    const beds = {}; ws.getClassLegend && ws.getClassLegend('all');
    for (const B of EXAMPLE_BEDS) { this.say(`Bed · ${B.name}`); await tick();
      if (!M.byId.get(B.piece)) fail(`the lawn piece ${B.piece} is not in this site model`);
      const o = B.whole ? { type: 'wholePiece', extentIds: [B.piece], name: B.name, method: 'example: whole lawn piece' } : { type: 'createBed', geometry: { type: 'Polygon', coordinates: [[...B.uv, B.uv[0]].map(([u, v]) => M.xy(u, v).map(r4))] }, name: B.name, method: 'example: outline in mall coordinates, clipped to the lawn', extentIds: [B.piece] };
      const P = ws.tools.preview(o); if (P.errors.length || P.empty) fail(`${B.name}: ${(P.errors[0] && P.errors[0].message) || 'the outline meets no lawn'}`);
      const before = new Set(ws.beds.map((b) => b.bedId)); ws.tools.commit(P.id, P.conflicts.length ? { conflict: 'trim-new' } : undefined); const nb = ws.beds.find((b) => !before.has(b.bedId)); if (!nb) fail(`${B.name} was not made`); beds[B.key] = nb.bedId; this.done++; }
    ws.getClassLegend && ws.getClassLegend('all'); ws.save();

    // ---- 03 + 04 · each recipe is asked from Phase 03 for its own bed, completed as Customize does, and planted by the engine
    cmp.sync(); let P = cmp.P; if (!P) fail('Composition could not read the design'); if (P.plan.list.length) P.clear();
    const ax = P.out.frame.mallAxis.dir, angleDeg = r4((Math.atan2(ax[1], ax[0]) * 180) / Math.PI), ids = {}, bedName = (k) => (ws.beds.find((b) => b.bedId === beds[k]) || {}).name || k; let n = 0;
    const run = (f) => { try { const t = f(); if (t) s.apply(t); } catch (e) { if (e.code !== 'NO_CHANGE') throw e; } };
    const recipe = async (R) => { if (ids[R.key] !== undefined) return ids[R.key];
      this.say(`Recipe for ${bedName(R.for)} · asking Phase 03…`); await tick(); s.refresh(); s.setScope({ kind: 'bed', bedId: beds[R.for] }); mx.system = null; await mx.discover();
      const p = R.names.map((nm) => s.proposals.find((x) => x.name === nm)).find(Boolean); if (!p) { if (R.draft) { this.done++; return (ids[R.key] = null); } fail(`Phase 03 offers no “${R.names[0]}” for ${bedName(R.for)} in this build`); }
      this.say(`Recipe · ${p.name}`); await tick(); let m = s.keep(p.id);
      if (R.draft) { run(() => ({ label: 'kept as a draft: the arrangement is left open', mixId: m.id, expectRevision: s.mix(m.id).revision, edit: { type: 'set_placement', patch: { pattern: null } } })); this.done++; return (ids[R.key] = m.id); }
      const k = R.kind || (m.placementRules || {}).pattern || 'area_fill';
      run(() => mx.arrangementTurn(s.mix(m.id), k)); run(() => mx.proposeValuesTurn(s.mix(m.id)));
      // sources apart on a spread (two records disagree): the example takes the regional record, else the first one listed, as a
      // designer choosing among recorded values would, and says so in the mix; nothing is invented and no record is changed
      for (const id of mx.spreadConflicts ? mx.spreadConflicts(s.mix(m.id)) : []) { const x = s.mix(m.id).members.find((y) => y.id === id), O = (x && x.sizeOptions && x.sizeOptions.radiusM) || [], o = O.find((q) => q.tier === 'regional') || O[0]; if (!o) continue;
        run(() => ({ label: `spread ${r4(2 * o.radiusM)} m taken for the example`, mixId: m.id, expectRevision: s.mix(m.id).revision, edit: { type: 'set_parameter', memberId: id, field: 'radiusM', value: o.radiusM, basis: 'user_selected', note: `taken for the worked example among recorded values that are apart (${o.sourceId || 'source'}${o.tier ? ', ' + o.tier : ''}): the regional record, else the first listed` } })); }
      run(() => s.planProvisionalParameters(m.id)); run(() => s.planConfirm(m.id));
      m = s.mix(m.id); const RO = mx.recipeOf(m); if (!RO.executable) fail(`${m.name} is not executable: ${(RO.blockers || [])[0] || RO.state}`); mx.save(); this.done++; return (ids[R.key] = m.id); };
    for (const A of EXAMPLE_PLACEMENTS) { const R = EXAMPLE_RECIPES.find((x) => x.key === A.recipe), fresh = ids[A.recipe] === undefined, mixId = await recipe(R), bedId = beds[A.bed], m = s.mix(mixId), bn = bedName(A.bed);
      if (fresh) { cmp.sync(); P = cmp.P; } this.say(`Planting · ${m.name.split(' · ')[0]} on ${bn}`); await tick();
      const spec = { mixId, seed: EXAMPLE_SEED + n, createdBy: 'designer' }, overlap = A.keep ? 'keep_existing' : 'reject'; n++;
      if (A.row) { const line = axisOf(place, P.out, bedId); if (!line) fail(`no line fits ${bn}`); spec.line = line; spec.kind = 'row'; }
      else { spec.target = { kind: 'bed', bedId }; spec.kind = A.grid ? 'points' : 'area_fill'; if (A.grid) spec.grid = { angleDeg }; else spec.options = { onExhausted: 'continue' }; }
      const r = await cmp.solveAsync(spec, overlap), res = P.applySolved(spec, r.pv, { overlap, baseRev: r.rev }); const got = res.result && res.result.ok ? res.result.plants.length : 0; if (!got) fail(`${m.name} placed nothing on ${bn}: ${(res.result && res.result.reasons && res.result.reasons[0]) || 'no plant fits'}`);
      this.log.push(`${m.name} · ${bn} · ${got} plants · ${r.ms} ms (${r.thread})${res.reused ? '' : ' · solved again'}`); cmp.save(); this.done++; if (ui.S.step === 'compose') ui.refresh(); }
    const D = EXAMPLE_RECIPES.find((x) => x.draft); if (D) await recipe(D);
    s.refresh(); try { s.setScope({ kind: 'allBeds' }); } catch { /* the scope stays */ } mx.system = null; mx.view = 'palette'; mx.save(); cmp.sync(); P = cmp.P;
    P.undoStack.length = 0; P.redoStack.length = 0; cmp.save();
    this.say('Saving the example…'); pr.d.example = { version: EXAMPLE_VERSION, complete: true, builtAt: new Date().toISOString(), beds, recipes: ids, plants: P.plants().length, seed: EXAMPLE_SEED }; pr.d.overview.month = 5; pr.d.overview.focus = 'site';
    try { sessionStorage.removeItem('gp.example.retry'); sessionStorage.removeItem('gp.example.nosnap'); } catch { /* nothing kept */ }
    pr.note('example', `Main Mall · Composition Example made here: ${EXAMPLE_BEDS.length} beds, ${P.plan.list.length} placements, ${P.plants().length} plants`); pr.save(); this.done = this.total; cmp._fit = (cmp._fit || 0) + 1;
    setTimeout(() => { try { if (ui.S.step === 'compose' && cmp.fitWork) { cmp._opened = true; cmp.fitWork(false); } } catch { /* the camera stays */ } }, 160);      /* the example opens at the working scale: the open bed and its planted neighbours */
  }
}
