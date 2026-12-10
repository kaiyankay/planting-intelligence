const wait = (ms) => new Promise((r) => setTimeout(r, ms)), ui = GP.design.ui.instance(), M = GP.design.mix, one = (q) => document.querySelector(q), all = (q) => [...document.querySelectorAll(q)], out = {}, S = () => M.session();
const setVal = (q, v) => { const e = one(q); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
await ui.loadDemo(); await wait(300); one('#flow [data-stage="mix"]').click(); await wait(500);
await M.runDemo('F1-grasses'); await wait(300); one('[data-mix-keep]').click(); await wait(200); one('[data-mix-open]').click(); await wait(400);
const id = M.state().openMixId, mix = () => S().mix(id), mem = (i) => mix().members[i];
// C01 select a member in the table, change its share: preview -> discard -> preview -> apply -> undo
all('[data-mix-members] tbody tr')[0].click(); await wait(300); out.sel = M.state().memberId; const w0 = mem(0).weight, share0 = mem(0).proportion.value;
setVal('[data-member-share]', '0.4'); one('[data-member-share-set]').click(); await wait(300); out.pending1 = { shown: !!one('[data-mix-pending]'), text: one('[data-mix-pending]').innerText.split('\n').join(' ').slice(0, 260), revision: mix().revision };
one('[data-pending-discard]').click(); await wait(200); out.discarded = { share: mem(0).proportion.value === share0, rev: mix().revision };
setVal('[data-member-share]', '0.4'); one('[data-member-share-set]').click(); await wait(200); one('[data-pending-apply]').click(); await wait(300); out.applied = { share: mem(0).proportion.value, weightChanged: mem(0).weight !== w0, rev: mix().revision, tableShare: all('[data-mix-members] tbody tr')[0].children[3].textContent };
one('[data-mix-undo]').click(); await wait(300); out.undone = { share: mem(0).proportion.value === share0, rev: mix().revision };
// C02 replace by a plant the base does not hold
all('[data-mix-members] tbody tr')[1].click(); await wait(300); const slot = M.state().memberId, before = mix().members.filter((x) => x.id !== slot).map((x) => JSON.stringify([x.plantId, x.weight, x.role])).join();
setVal('[data-member-replace]', 'Hakonechloa macra'); one('[data-member-replace-set]').click(); await wait(300);
out.replacePreview = { knowledge: !!one('[data-pending-knowledge]'), mixPart: !!one('[data-pending-mix]'), text: one('[data-mix-pending]').innerText.split('\n').join(' ').slice(0, 330), events: M.state().events };
one('[data-pending-apply]').click(); await wait(400); const H = () => mix().members.find((x) => x.id === slot);
out.replaced = { plant: H().plantId, radius: H().radiusM, weight: H().weight, othersSame: mix().members.filter((x) => x.id !== slot).map((x) => JSON.stringify([x.plantId, x.weight, x.role])).join() === before, events: M.state().events, needs: all('[data-member-needs] li').map((l) => l.dataset.need + ':' + l.dataset.needState), state: mix().validation.placementState };
// knowledge: add what I know (light), with a source -> preview -> apply; then spread; then read again
one('[data-need-add="exposure"]').click(); await wait(200); one('[data-know="light:exposure:part_sun_part_shade"]').click(); one('[data-know="light:exposure:filtered_shade"]').click(); setVal('[data-know-source]', 'A page I read'); one('[data-know-preview]').click(); await wait(200);
out.knowPreview = one('[data-mix-pending]').innerText.split('\n').join(' ').slice(0, 220); one('[data-pending-apply]').click(); await wait(300);
one('[data-need-add="mature_spread"]').click(); await wait(200); setVal('[data-know="min"]', '0.5'); setVal('[data-know="max"]', '0.7'); one('[data-know-preview]').click(); await wait(200); one('[data-pending-apply]').click(); await wait(300);
out.afterKnowledge = { events: M.state().events, radiusStill: H().radiusM, rules: H().nicheRules.length, note: M.state().note && M.state().note.text };
one('[data-member-refresh]').click(); await wait(300); out.refreshPreview = one('[data-mix-pending]').innerText.split('\n').join(' ').slice(0, 260); one('[data-pending-apply]').click(); await wait(300);
out.refreshed = { radius: H().radiusM, rules: H().nicheRules.map((r) => r.check), weight: H().weight, claims: S().store.claimsOf(H().plantId).map((c) => c.evidenceStatus), needsNow: all('[data-member-needs] li').map((l) => l.dataset.need + ':' + l.dataset.needState) };
// C03 observation, and a preference only when asked
setVal('[data-member-obs]', 'In my projects it flops after heavy rain.'); one('[data-member-obs-set]').click(); await wait(200); one('[data-pending-discard]').click(); await wait(200); const ev0 = M.state().events;
setVal('[data-member-obs]', 'In my projects it flops after heavy rain.'); one('[data-member-obs-set]').click(); await wait(200); one('[data-pending-apply]').click(); await wait(300);
out.observation = { discardedWroteNothing: ev0 === out.afterKnowledge.events, events: M.state().events, obs: S().store.observations(H().plantId).length, prefs: S().store.preferences().length };
// add a member and remove one
one('[data-mix-back]').click(); await wait(300);
out.level = M.state().level; setVal('[data-add-find]', 'Lavandula angustifolia'); one('[data-add-search]').click(); await wait(300); setVal('[data-add-role]', 'Scent'); const n0 = mix().members.length; one('[data-add-pick]').click(); await wait(300); one('[data-pending-apply]').click(); await wait(300);
out.added = { members: mix().members.length - n0, last: mix().members.at(-1).plantName, roleOptional: (mix().roles.find((r) => r.name === 'Scent') || {}).required };
out.requests = M.state().requests; out.note = M.state().note; out.undoStack = S().undoStack.length;
return out;
