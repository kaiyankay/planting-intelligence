// R3.1 · THE LAYERS TREE: one tree for the whole project. Site → Spatial design → Planting design, a parent with its
// children, growing as the project does. The same component stands on the left of 01, 02 and 04 and opens read-only in 05.
//
//   visibility   display only. Hiding a layer never changes a value, an analysis or a placed plant.
//   lock         belongs to an object (a functional layer of the planting): the placement engine must keep what is locked.
//   selection    names what the Inspector on the right describes; in 02 the three spatial rows are also the three modes.
//
// The state of the site rows is the view state of the page (S.base, S.dl: unchanged from Phase 01/02); the state of the
// planting rows is kept in the project (project.d.layers.hidden / .locked, keys 'mixId' and 'mixId|roleId') so that every
// stage reads the same answer. Nothing is computed here.
import { SCHEMES } from '../design/cells.js';

// site rows: [key in S.base, name, what it is]
export const SITE_ROWS = [['contours', 'Terrain', 'Ground surface and its contours'], ['buildings', 'Buildings', 'Footprints and heights'], ['hardscape', 'Paths', 'Paved surfaces'], ['softscape', 'Lawns and planting', 'Existing soft surfaces'], ['existingTrees', 'Existing trees', 'Trunks and crowns on record'], ['fixedElements', 'Fixed elements', 'Fountain, cairn, furniture'], ['candidatePlantable', 'Plantable areas', 'Where planting can be designed'], ['labels', 'Names', 'Building and place names']];
// spatial rows: [key in the design display, name, the mode of 02 it opens]
export const SPATIAL_ROWS = [['classes', 'Conditions', 'conditions'], ['beds', 'Beds', 'beds'], ['overlay', 'Zones', 'zones']];
// Individual conditions of the analysis domain: [id, name, how it is drawn]. 'env' = a field of the site model (its own
// legend), 'cell' = read from the 1 m cells of the plantable framework. Unknown stays unknown.
export const CONDITION_FIELDS = [['sunExposure', 'Sun exposure', 'cell'], ['underCrown', 'Canopy coverage', 'cell'], ['proximity.path', 'Path proximity', 'cell'], ['soilMoisture', 'Soil moisture', 'cell'], ['soilPH', 'Soil pH', 'cell'], ['slope', 'Slope', 'cell']];
export const DERIVED = ['habitat', 'light', 'spatial', 'custom'];
export const layerHidden = (project, mixId, roleId) => { const H = project.d.layers.hidden; return !!(H[mixId] || (roleId != null && H[mixId + '|' + roleId])); };
export const layerLocked = (project, mixId, roleId) => { const L = project.d.layers.locked; return !!(L[mixId] || (roleId != null && L[mixId + '|' + roleId])); };

const EYE = 'M1.5 8s2.4-4.2 6.5-4.2S14.5 8 14.5 8s-2.4 4.2-6.5 4.2S1.5 8 1.5 8zM8 6.2a1.8 1.8 0 100 3.6 1.8 1.8 0 000-3.6z', EYE_OFF = 'M2 3l12 10M4.2 5.4C2.5 6.6 1.5 8 1.5 8s2.4 4.2 6.5 4.2c1 0 1.9-.2 2.7-.6M7 3.9c.3-.1.7-.1 1-.1 4.1 0 6.5 4.2 6.5 4.2s-.6 1.1-1.8 2.2', LOCK = 'M5 7V5a3 3 0 016 0v2M4 7h8v6H4z', UNLOCK = 'M5 7V5a3 3 0 015.6-1.5M4 7h8v6H4z', MORE = 'M3.5 8h.01M8 8h.01M12.5 8h.01';
const ic = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };

// the planting rows, from the composition as it stands: one folder per mix that has an assignment, one row per role
function plantingNodes(ui) {
  const cmp = ui.compose; if (cmp && typeof cmp.layerNodes === 'function') return cmp.layerNodes() || [];
  const P = cmp && cmp.P; if (!P) return []; const out = [];
  for (const mixId of [...new Set(P.plan.list.map((a) => a.mixId))]) { const m = P.plan.mix(mixId); if (!m) continue; const roles = new Map(); for (const x of m.members) { const k = x.roleId || x.role || 'member'; if (!roles.has(k)) roles.set(k, x.role || k); }
    out.push({ key: mixId, label: m.name, children: [...roles].map(([id, name]) => ({ key: mixId + '|' + id, label: name })) }); }
  return out;
}

export function renderLayerTree(ui, host, { readOnly = false, onClose = null } = {}) {
  const h = ui.h, S = ui.S, P = ui.project, L = P.d.layers, step = S.step, stage = step === 'site' ? 1 : step === 'conditions' || step === 'beds' ? 2 : step === 'mix' ? 3 : step === 'compose' ? 4 : 5, V = ui.vis();
  const fold = (id, title, kids, { count = null, depth = 0 } = {}) => { const open = id in L.folders ? L.folders[id] !== false : id === 'site' ? stage === 1 || stage === 4 : !id.startsWith('mix:') || true, d = h('div', { class: 'lt-group' + (open ? ' open' : ''), 'data-lt-group': id, style: depth ? `--lt-d:${depth}` : null });
    d.append(h('button', { class: 'lt-head', 'aria-expanded': String(open), 'data-lt-fold': id, onclick: () => { L.folders[id] = !open; P.save(); ui.refresh(); requestAnimationFrame(() => ui.relayout()); } }, h('i', { class: 'chev', 'aria-hidden': 'true' }, open ? '⌄' : '›'), h('span', {}, title), count != null ? h('small', {}, String(count)) : null));
    if (open) d.append(h('div', { class: 'lt-kids' }, kids)); return d; };
  const row = ({ key, label, vis, onVis, sel = false, onSel = null, lock = null, onLock = null, onMenu = null, tip = null, count = null, attr = 'data-lt-row' }) => h('div', { class: 'lt-row' + (sel ? ' sel' : '') + (vis ? '' : ' off'), [attr]: key, title: tip },
    h('button', { class: 'lt-eye', 'aria-pressed': String(!!vis), 'aria-label': (vis ? 'Hide ' : 'Show ') + label, 'data-lt-vis': key, title: vis ? 'Hide (display only)' : 'Show', onclick: onVis }, ic(vis ? EYE : EYE_OFF)),
    h('button', { class: 'lt-name', 'data-lt-select': key, 'aria-current': sel ? 'true' : null, disabled: !onSel || null, onclick: onSel }, label, count != null ? h('small', {}, String(count)) : null),
    !readOnly && onLock ? h('button', { class: 'lt-lock', 'aria-pressed': String(!!lock), 'aria-label': (lock ? 'Unlock ' : 'Lock ') + label, 'data-lt-lock': key, title: lock ? 'Locked: kept as it is when the planting is re-worked. Click to unlock.' : 'Lock: keep these plants where they are', onclick: onLock }, ic(lock ? LOCK : UNLOCK)) : null,
    !readOnly && onMenu ? h('button', { class: 'lt-more', 'aria-label': 'More for ' + label, 'data-lt-menu': key, onclick: (e) => onMenu(e.currentTarget) }, ic(MORE)) : null);

  const out = [h('header', { class: 'lt-top' }, h('h2', {}, 'Layers'), readOnly ? h('small', {}, 'read only') : null, onClose ? h('button', { class: 'x', 'aria-label': 'Close layers', 'data-lt-close': '', onclick: onClose }, '×') : null)];
  // ---- Site
  out.push(fold('site', 'Site', SITE_ROWS.map(([k, label, tip]) => row({ key: 'site.' + k, label, tip, vis: ui.siteVis(k), onVis: () => { const on = !ui.siteVis(k); ui.setSiteVis(k, on); if (!on) ui.layerHiddenNow(k); ui.applyAll(); }, sel: stage === 1 && ui.siteObj === k, onSel: stage === 1 && !readOnly ? () => { ui.siteObj = ui.siteObj === k ? null : k; S.inspect = null; S.sel = []; ui.applyAll(); } : null }))));
  // ---- Spatial design
  if (stage >= 2) {
    const mode = step === 'conditions' ? 'conditions' : step === 'beds' ? (S.zones ? 'zones' : 'beds') : null, n = ui.ws.beds.length;
    const kids = [];
    for (const [k, label, m] of SPATIAL_ROWS) {
      kids.push(row({ key: 'spatial.' + k, label, vis: !!V[k], count: k === 'beds' && n ? n : null, onVis: () => { S.dl = { ...(S.dl || {}), [k]: !V[k] }; ui.applyAll(); }, sel: mode === m, onSel: stage === 2 && !readOnly ? () => ui.setSpatialMode(m) : null }));
      if (k === 'classes' && stage === 2 && mode === 'conditions') {
        const raw = [...CONDITION_FIELDS, ...ui.ws.fields.map((f) => ['custom.' + f.fieldId, f.label, 'cell'])].map(([id, label]) => h('button', { class: 'lt-leaf' + (ui.rawField === id ? ' chosen' : ''), 'data-lt-field': id, 'aria-pressed': String(ui.rawField === id), onclick: () => ui.pickRawField(id) }, h('i', { class: 'leaf-mark' }), label));
        const der = DERIVED.map((id) => h('button', { class: 'lt-leaf' + (!ui.rawField && ui.ws.scheme === id ? ' chosen' : ''), 'data-lt-class': id, 'aria-pressed': String(!ui.rawField && ui.ws.scheme === id), title: SCHEMES[id].hint, onclick: () => { ui.pickDerived(id); if (id === 'custom') ui.openTool('classify'); } }, h('i', { class: 'leaf-mark' }), SCHEMES[id].label));
        const ruleOpen = ui.cond && ui.cond.fold === 'classify' && !ui.panelHidden;      // while the rule editor is open its rows stand for the single conditions: one list of them, not two
        kids.push(h('div', { class: 'lt-cond', 'data-lt-conditions': '' }, h('div', { class: 'lt-branch' }, h('div', { class: 'lt-branch-label' }, 'Derived classifications'), der), ruleOpen ? null : h('div', { class: 'lt-branch' }, h('div', { class: 'lt-branch-label' }, 'Individual conditions'), raw)));
      }
    }
    out.push(fold('spatial', 'Spatial design', kids));
  }
  // ---- Planting design
  if (stage >= 4) {
    const nodes = plantingNodes(ui), cmp = ui.compose, act = (a, key, el) => { if (cmp && typeof cmp.layerAction === 'function') cmp.layerAction(a, key, el); };
    const toggle = (map, key) => { map[key] = !map[key]; if (!map[key]) delete map[key]; P.touch('layers'); };
    out.push(fold('planting', 'Planting design', nodes.length ? nodes.map((n) => fold('mix:' + n.key, n.label, [
      row({ key: n.key, label: 'All plants', count: n.count ?? null, vis: !L.hidden[n.key], onVis: () => { toggle(L.hidden, n.key); ui.refresh(); }, sel: ui.layerSel === n.key, onSel: readOnly ? null : () => { ui.layerSel = ui.layerSel === n.key ? null : n.key; act('select', ui.layerSel); ui.refresh(); }, lock: !!L.locked[n.key], onLock: () => { toggle(L.locked, n.key); act('lock', n.key); ui.refresh(); }, attr: 'data-lt-mix' }),
      ...(n.children || []).map((c) => row({ key: c.key, label: c.label, count: c.count ?? null, vis: !L.hidden[c.key] && !L.hidden[n.key], onVis: () => { toggle(L.hidden, c.key); ui.refresh(); }, sel: ui.layerSel === c.key, onSel: readOnly ? null : () => { ui.layerSel = ui.layerSel === c.key ? null : c.key; act('select', ui.layerSel); ui.refresh(); }, lock: !!(L.locked[c.key] || L.locked[n.key]), onLock: () => { toggle(L.locked, c.key); act('lock', c.key); ui.refresh(); }, onMenu: (el) => act('menu', c.key, el), attr: 'data-lt-role' })),
    ], { depth: 1 })) : [h('p', { class: 'lt-empty', 'data-lt-empty': '' }, 'No placed plants yet.')]));
  }
  host.replaceChildren(...out);
}
