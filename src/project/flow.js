import { SPACES, homeHref, spaceOf } from './space.js';
import { siteOf } from './sites.js';
import { seedOf, resetSpace } from './seed.js';
// R3.1 · the project stages, one list for every page of the workspace. Intro, 01 Site Setup, 02 Spatial Design,
// 03 Intention & Mix, 04 Composition, 05 Overview: one project, visited in any order.
export const STAGES = [
  ['intro', '', 'Start', 'What the project is: words, pictures, a site'],
  ['site', '01', 'Site Setup', 'The real site: layers, objects, what is known about them'],
  ['spatial', '02', 'Spatial Planning', 'Conditions, beds, and the zones derived from both'],
  ['mix', '03', 'Planting Strategy', 'A preference, living knowledge, editable planting mixes'],
  ['composition', '04', 'Planting Layout', 'Saved mixes placed on the beds: plants with positions'],
  ['overview', '05', 'Design Review', 'The design through the year; plants, layers, export'],
];
// the stage a step of the workspace belongs to
export const stageOf = (ui) => (ui.intro && ui.intro.open ? 'intro' : ui.S.step === 'site' ? 'site' : ui.S.step === 'mix' ? 'mix' : ui.S.step === 'compose' ? 'composition' : ui.S.step === 'overview' ? 'overview' : 'spatial');
// The stage buttons, for the top bar of any page. Every button carries data-flow (and data-stage) so that tests and the
// keyboard find the same thing everywhere. The current stage is marked aria-current="step" and class "active".
export function flowButtons(ui, current = stageOf(ui)) {
  return STAGES.map(([id, num, label, tip]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.flow = id; b.dataset.stage = id; b.title = tip; if (id === current) { b.setAttribute('aria-current', 'step'); b.className = 'active'; }
    if (num) { const i = document.createElement('i'); i.textContent = num; b.append(i, ' '); } const s = document.createElement('span'); s.textContent = label; s.dataset.t = label; b.append(s); b.addEventListener('click', () => { if (id !== stageOf(ui)) ui.setStage(id); }); return b; });
}
export function flowNav(ui, current) { const n = document.createElement('nav'); n.className = 'workflow'; n.setAttribute('aria-label', 'Project stages'); n.append(...flowButtons(ui, current)); return n; }
// the same as a string, for pages that are written as HTML (their click handler calls ui.setStage(dataset.stage))
export const flowHtml = (ui, current = stageOf(ui)) => `<nav class="workflow" aria-label="Project stages">${STAGES.map(([id, num, label, tip]) => `<button type="button" data-act="stage" data-stage="${id}" data-flow="${id}" title="${tip}"${id === current ? ' class="active" aria-current="step"' : ''}>${num ? `<i>${num}</i> ` : ''}<span data-t="${label}">${label}</span></button>`).join('')}</nav>`;

// ONE TOP BAR for every stage (R3.1 corrective): the brand (back to the Intro), the six stages, and on the right what the stage
// adds plus the state of the assistant, kept light. Stage 03 must not look like another application than 02 or 04.
export function topBar(ui, current = stageOf(ui), ...right) {
  const el = document.createElement('header'); el.className = 'pitop'; el.dataset.top = current;
  const brand = document.createElement('button'); brand.type = 'button'; brand.className = 'brand'; brand.dataset.flowHome = ''; brand.title = 'Start'; brand.append('Planting Intelligence');
  const sm = document.createElement('small'); sm.textContent = ui.project && !ui.project.started ? 'New project' : (ui.project && ui.project.d && ui.project.d.name) || siteOf(ui.Q).line; brand.append(sm); brand.addEventListener('click', () => ui.setStage('intro'));
  // the project's name is said once: beside the product name where there is room, else in the brand tooltip and on the Project button
  const space = ui.example && ui.example.space ? ui.example.space : null; if (space) { sm.textContent = SPACES[space]; el.dataset.space = space; }
  const side = document.createElement('div'); side.className = 'side'; let pv = null; try { pv = ui.provider.describe(); } catch { pv = null; }
  const st = document.createElement('span'); st.className = 'aistate'; st.dataset.aiState = pv && pv.live ? 'live' : 'offline'; st.textContent = pv && pv.live ? 'AI connected' : 'AI offline'; st.title = (pv && (pv.detail || pv.label)) || 'No model is connected. Nothing is sent anywhere.';
  if (space) { const back = document.createElement('a'); back.className = 'spaceback'; back.href = homeHref(); back.dataset.spaceBack = ''; const own = !!siteOf(ui.Q).space && !seedOf(ui.Q); back.title = own ? 'Back to the Tool and its other projects. This project stays saved in this browser, apart from them.' : 'Leave the example. Your own project is as you left it: the example is kept apart from it.'; back.textContent = own ? 'Other projects' : 'My project'; side.append(back); }
  brand.title = `Planting Intelligence · ${sm.textContent} · Start`; const pm = projectMenu(ui, current); if (pm) pm.querySelector('.pmbtn').title = sm.textContent;
  // GATE B · F09: "AI offline" is said where a request would be sent (the composer of Start, the bars of 02 and 03, Ask AI in 04),
  // not in the header of every stage. A connected model stays marked here: requests may then cost.
  side.append(...[pv && pv.live ? st : null, pm].filter(Boolean));
  // PHONES (src/site/devices.js): the six stages fold into one button that names the stage and opens them as a list. It is not
  // shown on a tablet or a desktop (src/site/devices.css), where the six stages stand in the bar.
  const cur = STAGES.find((s) => s[0] === current) || STAGES[0], sb = document.createElement('button'); sb.type = 'button'; sb.className = 'pi-stagebtn'; sb.dataset.stageMenu = '';
  sb.setAttribute('aria-haspopup', 'menu'); sb.setAttribute('aria-expanded', 'false'); sb.title = 'Project stages';
  if (cur[1]) { const i = document.createElement('i'); i.textContent = cur[1]; sb.append(i); } { const t = document.createElement('span'); t.textContent = cur[2]; sb.append(t); }
  el.append(sb, brand, flowNav(ui, current), side);
  // FINAL REFINEMENT: what a stage adds (Display / Fit / Reset, Undo / History / Schedule, the view of 01 and 02) is no longer in the
  // header, where it pushed the six stages sideways. It stands in one workspace tool row under the header, top right, on every stage.
  // FINAL IMPLEMENTATION (v2 shell): a stage may hand over its tools as three slots; they stand in one full-width tool row under
  // the header (left: the stage's own tabs, centre: the view, right: display and the next step), never over a panel.
  const spec = right.length === 1 && right[0] && right[0].slots ? right[0].slots : null;
  if (spec) { el.append(workBar(spec)); el.dataset.wbar = '1'; return el; }
  const tools = right.flat().filter(Boolean); if (tools.length) { const wt = document.createElement('div'); wt.className = 'wtools'; wt.setAttribute('role', 'toolbar'); wt.setAttribute('aria-label', 'Workspace tools'); tools.forEach((t, i) => { if (i) { const sp = document.createElement('i'); sp.className = 'wsep'; sp.setAttribute('aria-hidden', 'true'); wt.append(sp); } wt.append(t); }); el.append(wt); }
  return el;
}
// the shared workspace tool row: three slots, the same height and padding on every stage that uses it
export function workBar({ left = [], center = [], right = [] } = {}) {
  const bar = document.createElement('div'); bar.className = 'wbar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Workspace tools');
  for (const [cls, items] of [['wl', left], ['wc', center], ['wr', right]]) { const slot = document.createElement('div'); slot.className = 'wslot ' + cls; slot.append(...[items].flat().filter(Boolean)); bar.append(slot); }
  bar.classList.toggle('has-center', [center].flat().filter(Boolean).length > 0); return bar;
}
// THE PROJECT MENU (R3.2): what is done to the project as a whole lives in one place on every stage, not in a tool panel of 02.
// Export and import of the design file, the Spatial Design output, reset of the design, and the way to a new project.
function projectMenu(ui, current = null) {
  if (!ui.project || !ui.project.started) return null;
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const wrap = mk('div', 'pmenu'), btn = mk('button', 'pmbtn', 'Project ▾'), pop = mk('div', 'pmpop'); btn.type = 'button'; btn.dataset.projectMenu = ''; btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'false'); pop.setAttribute('role', 'menu'); pop.hidden = true;
  const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', away, true); }, away = (e) => { if (!wrap.contains(e.target)) close(); };
  // one line per action: the name, and on the right what it writes; what it does in full is said on hover (title)
  const tagOf = (fmt) => fmt ? mk('span', 'pmfmt', fmt) : null;
  const item = (label, hint, run, key, fmt = null) => { const b = mk('button', 'pmitem'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.dataset.projectAct = key; b.title = hint; b.append(...[mk('b', null, label), tagOf(fmt)].filter(Boolean)); b.addEventListener('click', () => { close(); run(); }); return b; };
  const imp = mk('label', 'pmitem file'); imp.dataset.projectAct = 'import'; imp.title = 'A design exported from this tool (JSON)'; imp.append(mk('b', null, 'Import design file…'), tagOf('.json')); const inp = mk('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.dataset.importContext = ''; inp.addEventListener('change', async () => { const f = inp.files[0]; inp.value = ''; close(); if (f) ui.importContextText(await f.text()); }); imp.append(inp);
  const head = (t) => mk('p', 'pmhead', t), sep = () => { const e = mk('hr', 'pmsep'); e.setAttribute('aria-hidden', 'true'); return e; };
  pop.append(head('Design file'),
    item('Export design file', 'Conditions, rules, beds and zones as one JSON file', () => ui.exportContext(), 'export', '.json'), imp,
    item('Spatial Planning output', 'The data handed to the next stage, with evidence and versions', () => ui.exportContract(), 'contract', '.json'),
    // FINAL IMPLEMENTATION (05 Export): the files that are not among the six formats of Export stay here, at Design Review only
    ...designData(ui, current, head, item),
    // what starts again: kept apart, last
    sep(),
    // RELEASE 1.0 · the UBC Main Mall Example: back to the finished design as it was published; your own project is another space
    ...(seedOf(ui.Q) ? [item('Reset Example', 'Discards your changes to this example in this browser and opens the original design again', () => { if (window.confirm(`Reset the ${SPACES[spaceOf(ui.Q)] || 'example'}?\n\nYour changes to the example in this browser are discarded and the original design opens again. Your own project is not touched.`)) resetSpace(ui.Q); }, 'reset-example')] : []),
    item('Reset design', 'Removes beds, your condition records and fields. Can be undone until you reload.', () => { ui.ws.resetAll(); ui.selBed = null; ui.mode = 'idle'; ui.hint('Design reset to the existing site.', 'info', { label: 'Undo', run: () => ui.undo() }); ui.refresh(); }, 'reset'),
    item('New project…', 'Back to Start. A saved project is only replaced after you confirm.', () => ui.setStage('intro'), 'new'),
    mk('p', 'pmnote', ui.ws && ui.ws.storage ? 'Saved in this browser as you work; not uploaded.' : 'This window does not store the design: export it to keep it.'));
  btn.addEventListener('click', () => { const open = pop.hidden; if (open) { pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); document.addEventListener('pointerdown', away, true); } else close(); });
  wrap.append(btn, pop); return wrap;
}

// the further outputs of Design Review: written by the same code as before, offered where the project's files are
function designData(ui, current, head, item) {
  const ov = current === 'overview' && ui.overview && ui.overview.D && ui.overview.D.plants.length ? ui.overview : null; if (!ov) return [];
  return [head('Design data'),
    item('Planting geometry', 'Beds and every plant with position, spread and height, in site metres (local x, y)', () => ov.exportAs('geometry'), 'ovw-geometry', '.json'),
    item('Plant model', 'Every plant with its id, mix and coordinates', () => ov.exportAs('model'), 'ovw-model', '.json'),
    item('Mix specification', 'The saved mixes this design is made from', () => ov.exportAs('mixes'), 'ovw-mixes', '.json'),
    item('Bloom calendar', 'The months on record for flowering, by species', () => ov.exportAs('bloom'), 'ovw-bloom', '.csv'),
    item('Current view', 'The drawing as it is on screen now', () => ov.exportAs('png'), 'ovw-png', '.png'),
    item('Design Tour', 'Plays the presentation tour of the site; its bar can record it', () => ov.run('tourGo'), 'ovw-tour', '▶')];
}
