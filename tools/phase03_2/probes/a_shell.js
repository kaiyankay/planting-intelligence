const wait = (ms) => new Promise((r) => setTimeout(r, ms)), ui = GP.design.ui.instance(), M = GP.design.mix, cam = () => JSON.stringify(Object.values(ui.scene.getCamera()).map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
await ui.loadDemo(); await wait(300); const beds = ui.ws.beds.map((b) => b.bedId);
ui.selectBed(beds[2]); await wait(200); const c0 = cam();
document.querySelector('#flow [data-stage="mix"]').click(); await wait(700);
const a = { state: M.state(), cam: cam() === c0, step: ui.S.step, carried: (document.querySelector('[data-mix-carried]') || {}).textContent, scopeSel: document.querySelector('[data-mix-scope]').selectedOptions[0].textContent, chips: [...document.querySelectorAll('#aibar .chip')].map((c) => c.textContent), q: document.querySelector('[data-ai-question]').textContent, insp: document.querySelector('[data-site-context]').innerText.replace(/\n/g, ' | ').slice(0, 420), hyp: [...document.querySelectorAll('#dinspect [data-hypothetical]')].map((e) => e.dataset.hypothetical), region: document.querySelector('[data-site-region]').textContent, modes: document.querySelector('#modes').hidden };
// type a draft: nothing is sent
ui.ai.input.value = 'A naturalistic planting with grasses'; ui.ai.input.dispatchEvent(new Event('input', { bubbles: true })); await wait(100); document.querySelector('[data-ai-send]').click(); await wait(100);
const b = { draft: M.state().draft, sendDisabled: document.querySelector('[data-ai-send]').disabled, requests: M.state().requests, provider: GP.design.ai.state().requests };
// back to Spatial Design: same camera, bed tools back; then to mix again: draft kept
document.querySelector('#flow [data-stage="spatial"]').click(); await wait(500);
const c = { step: ui.S.step, cam: cam() === c0, bedDraft: ui.ai.drafts.beds.text, barChip: [...document.querySelectorAll('#aibar .chip')].map((x) => x.textContent)[0], selBed: ui.selBed, undo: ui.ws.undoStack.length };
ui.selectBed(null); document.querySelector('#flow [data-stage="mix"]').click(); await wait(500);
const d = { scope: M.state().scope, draft: M.state().draft, boardHidden: document.querySelector('#mixboard').hidden };
return { beds, a, b, c, d };
