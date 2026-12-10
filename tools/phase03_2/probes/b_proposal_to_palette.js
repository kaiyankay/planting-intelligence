const wait = (ms) => new Promise((r) => setTimeout(r, ms)), ui = GP.design.ui.instance(), M = GP.design.mix, one = (q) => document.querySelector(q), all = (q) => [...document.querySelectorAll(q)], out = {};
await ui.loadDemo(); await wait(300); one('#flow [data-stage="mix"]').click(); await wait(600);
// demo input: click the listed test input (fills the draft), then Run demo input
one('[data-demo-draft="F1-grasses"]').click(); await wait(150); out.draft = M.state().draft.slice(0, 40); out.sendLabel = one('[data-ai-send]').textContent + '|' + one('[data-ai-send]').disabled;
one('[data-ai-send]').click(); await wait(900);
out.afterRun = { view: M.state().view, proposals: M.state().proposals, cards: all('[data-mix-card]').map((c) => ({ id: c.dataset.mixCard, name: c.querySelector('h3').textContent, meth: c.querySelector('.meth').textContent, placement: c.querySelector('[data-placement]').dataset.placement, suit: c.querySelector('[data-suitability]').dataset.suitability, svg: !!c.querySelector('svg.mixsec') })), boardNote: (one('#mixboard .note.fixn') || {}).textContent, intent: all('[data-mix-intent] .chip').map((c) => c.textContent), requests: M.state().requests };
// explore the first card, walk the tabs
one('[data-mix-open]').click(); await wait(500); out.focus = { view: M.state().view, title: one('[data-mix-title]').textContent, members: all('[data-mix-members] tbody tr').length };
out.tabs = {}; for (const t of ['relationships', 'season', 'conditions', 'sources', 'composition']) { one('[data-mix-tab="' + t + '"]').click(); await wait(250); out.tabs[t] = one('[data-mix-pane]').innerText.split('\n').join(' ').slice(0, 170); }
// keep, back to the board, export
one('#mixboard [data-mix-keep]').click(); await wait(300); out.kept = M.state().palette; one('[data-mix-back]').click(); await wait(300); out.back = M.state().view;
const doc = M.exportDoc(), chk = M.session().check(doc); out.export = { schema: doc.schema, version: doc.schemaVersion, mixes: doc.palette, ok: chk.ok, errors: chk.errors.slice(0, 3), reader: M.placement(doc.palette[0]).state, hasPositions: JSON.stringify(doc).includes('"positions"') };
out.note = M.state().note;
return out;
