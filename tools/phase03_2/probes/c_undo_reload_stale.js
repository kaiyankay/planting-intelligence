const wait = (ms) => new Promise((r) => setTimeout(r, ms)), ui = GP.design.ui.instance(), M = GP.design.mix, one = (q) => document.querySelector(q), all = (q) => [...document.querySelectorAll(q)], out = {}, S = () => M.session();
const setVal = (q, v) => { const e = one(q); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
if (!ui.ws.beds.length) { await ui.loadDemo(); await wait(300); }
if (ui.S.step !== 'mix') { one('#flow [data-stage="mix"]').click(); await wait(500); }
if (!S().palette.length) {
  // first visit: a proposal cannot be edited until it is kept; then keep, edit, undo
  await M.runDemo('F1-grasses'); await wait(300); one('[data-mix-open]').click(); await wait(300);
  all('[data-mix-members] tbody tr')[0].click(); await wait(200); out.proposalGuard = { keepFirst: !!one('[data-mix-keep-first]'), shareInput: !!one('[data-member-share]') };
  one('#dinspect [data-mix-keep]').click(); await wait(300); const id = M.state().openMixId, mix = () => S().mix(id), s0 = mix().members[0].proportion.value;
  setVal('[data-member-share]', '0.4'); one('[data-member-share-set]').click(); await wait(200); out.pendingText = one('[data-mix-pending]').innerText.split('\n').join(' ').slice(60, 170); one('[data-pending-apply]').click(); await wait(300);
  out.applied = [mix().members[0].proportion.value, mix().revision]; one('[data-mix-undo]').click(); await wait(300); out.undone = [mix().members[0].proportion.value === s0, mix().revision]; one('[data-mix-redo]').click(); await wait(300); out.redone = [mix().members[0].proportion.value, mix().revision];
  one('[data-mix-back]').click(); await wait(150); one('[data-mix-back]').click(); await wait(300);
  const dup = all('[data-mix-dup]'); dup[0].click(); await wait(300); out.afterDup = S().palette.slice(); all('[data-mix-remove]')[1].click(); await wait(300); out.afterRemove = S().palette.slice(); one('[data-mix-undo]').click(); await wait(300); out.afterUndoRemove = S().palette.length;
  out.saved = { palette: S().palette.slice(), rev: mix().revision, kr: M.state().knowledgeRevision, first: true };
  return out;
}
// second visit (after a reload): the palette, the revisions and the knowledge are back
const id = S().palette[0], mix = () => S().mix(id);
out.reloaded = { palette: S().palette.slice(), rev: mix().revision, share: mix().members[0].proportion.value, state: mix().validation.readiness, view: M.state().view, intent: all('[data-mix-intent] .chip').length };
// export, then import the same file: nothing is lost, ids stay distinct
const doc = M.exportDoc(), X = await import('/src/mix/index.js'); out.exportCheck = S().check(doc).ok; const n0 = S().palette.length; S().importPalette(JSON.parse(JSON.stringify(doc)), { mode: 'merge' }); ui.refresh(); out.imported = { before: n0, after: S().palette.length, distinct: new Set(S().palette).size === S().palette.length };
const old = JSON.parse(JSON.stringify(doc)); old.schemaVersion = '0.1.0'; out.reads01 = X.readPlacementInput(old, id).contractVersion;
// back to Spatial Design: a selection change makes nothing stale; a bed edit makes exactly the mixes scoped to it stale, and keeps them
one('#flow [data-stage="spatial"]').click(); await wait(400); ui.selectBed(ui.ws.beds[0].bedId); await wait(200); one('#flow [data-stage="mix"]').click(); await wait(500);
out.afterSelection = { stale: S().mixes.filter((m) => m.validation.readiness === 'stale').length, scope: M.state().scope };
one('#flow [data-stage="spatial"]').click(); await wait(300); const comp = JSON.stringify(mix().members.map((x) => [x.plantId, x.role, x.proportion]));
const b = ui.ws.beds[0], P = ui.ws.tools.preview({ type: 'buffer', bedId: b.bedId, distanceM: -0.3 }); out.del = P.errors.map((e) => e.message); if (!P.errors.length) ui.ws.tools.commit(P.id); await wait(200);
one('#flow [data-stage="mix"]').click(); await wait(600);
out.afterBedDeleted = { beds: ui.ws.beds.length, stale: S().mixes.filter((m) => m.validation.readiness === 'stale').map((m) => m.id), same: JSON.stringify(mix().members.map((x) => [x.plantId, x.role, x.proportion])) === comp, panelNote: !!one('[data-mix-stale]'), scope: M.state().scope };
one('[data-mix-palette] .name').click(); await wait(400); out.staleShown = { banner: !!one('[data-mix-stale-one]'), recheck: !!one('[data-mix-recheck]'), retarget: !!one('[data-mix-retarget]') };
if (one('[data-mix-recheck]')) { one('[data-mix-recheck]').click(); await wait(400); out.rechecked = { readiness: mix().validation.readiness, same: JSON.stringify(mix().members.map((x) => [x.plantId, x.role, x.proportion])) === comp }; }
out.requests = M.state().requests; out.note = M.state().note;
return out;
