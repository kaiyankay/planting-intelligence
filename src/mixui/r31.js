// R3.1 · stage 03 "Intention & Mix": what the reviewed workflow adds to the page, kept apart from the page itself.
//
//   PLANTING SYSTEMS   the four role structures the knowledge base holds (data/knowledge/seed.json, `structures`: Matrix based,
//                      True meadow, Maximal color, Under trees). They are offered as optional inspiration on Intention, they
//                      head the Plant-to-System drawing, and they group My Palette. Nothing about them is written here: names
//                      and roles are read from the store.
//   systemOf(mix)      which system a mix belongs to, and HOW THAT IS KNOWN: recorded in the mix (it was composed from that
//                      structure), read from its role names or its target place (an inference, said as one), or not at all
//                      (the roles are the author's own).
//   systemTree()       System → Roles → Species, as one small drawing. Drawn from the roles and members of the mix as they are.
//
// No engine is touched from here and nothing is computed that the engine does not already state.
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const SYSTEM_IDS = ['struct:matrix-based', 'struct:true-meadow', 'struct:maximal-color', 'struct:under-trees'];
export const SYSTEM_TITLE = { 'struct:matrix-based': 'Matrix Based', 'struct:true-meadow': 'True Meadow', 'struct:maximal-color': 'Maximal Color', 'struct:under-trees': 'Under Trees' };
// the drawing of a system on its entry card: the plant forms its role definitions ask for (seed.json, `fill.anyForm` and the
// place it is meant for), in the six forms the page already draws. A picture of the kind of community, not a plant list.
export const SYSTEM_FORMS = { 'struct:matrix-based': ['Grass', 'Perennial', 'Grass', 'Groundcover'], 'struct:true-meadow': ['Grass', 'Perennial', 'Grass', 'Perennial'], 'struct:maximal-color': ['Perennial', 'Shrub', 'Perennial', 'Grass'], 'struct:under-trees': ['Tree', 'Fern', 'Groundcover', 'Fern'] };
export const BASIS_WORD = { recorded: 'recorded in the mix', inferred: 'read from its roles · an inference', own: 'roles of its author · no system recorded' };
// the wording of the three kinds of relation between plants: only a record of the knowledge base is called a source record
export const REL_WORD = { recorded: 'Source record', derived: 'Inference', design_proposal: 'Design intent' };
export const REL_NOTE = {
  recorded: 'A source in the knowledge base says it: named companions, a shared recipe from another place, or a survey co-listing (a co-mention, not companionship).',
  derived: 'Computed here from comparable records of two plants. A shared tolerance is not compatibility.',
  design_proposal: 'How this mix sets its plants to each other: its roles, or a relation its author intends. A plan, not an observation.',
};

export function systemsOf(store) {
  return SYSTEM_IDS.map((id) => (store && store.structure ? store.structure(id) : null)).filter(Boolean).map((s) => ({ id: s.id, name: SYSTEM_TITLE[s.id] || s.name, roles: s.roles.map((r) => ({ id: r.id, name: r.name, required: !!r.required, emphasis: r.emphasis || null, basis: r.basis || null })), source: s.source || null, context: s.context || null, allRolesBasis: s.allRolesBasis || null }));
}
const GUESS = [[/matrix/i, 'struct:matrix-based'], [/cool season|warm season/i, 'struct:true-meadow'], [/canopy|woodland|fern floor|under ?stor|under trees/i, 'struct:under-trees'], [/base block|colou?r block|colou?r theme/i, 'struct:maximal-color']];
export function systemOf(mix, store) {
  const ref = mix.structureRef || null;
  if (ref && SYSTEM_TITLE[ref.id]) return { key: ref.id, name: SYSTEM_TITLE[ref.id], basis: 'recorded', note: 'This mix was composed from the role definitions of this system.' };
  if (ref && ref.id) return { key: ref.id, name: ref.name || ref.id, basis: 'recorded', note: 'The role structure this mix was composed from.' };
  const roles = [...(Array.isArray(mix.roles) ? mix.roles.map((r) => r.name) : []), ...(mix.members || []).map((m) => m.role)].filter(Boolean).join(' · ');
  const P = mix.validation && mix.validation.premise, under = !!(P && (P.conditions || []).some((c) => c.field === 'underCrown'));
  const hit = under ? 'struct:under-trees' : (GUESS.find(([re]) => re.test(roles)) || [])[1];
  if (hit && (!store || !store.structure || store.structure(hit))) return { key: hit, name: SYSTEM_TITLE[hit], basis: 'inferred', note: under ? 'Read from its target place (under a tree crown). An inference of this page, not a record.' : 'Read from the names of its roles. An inference of this page, not a record.' };
  return { key: 'own', name: 'Own roles', basis: 'own', note: 'The roles were named by whoever wrote this mix. No planting system is recorded for it.' };
}
// the roles of a mix with their plants, in the order the mix declares them: [{ id, name, required, open, pct, members: [p] }]
export function rolesWithPlants(V, M) {
  const C = V.composition, out = [], seen = new Set(), ps = new Map(M.ps.map((p) => [p.id, p]));
  const add = (id, name, required, ids) => { const members = ids.map((k) => ps.get(k)).filter(Boolean); out.push({ id: id || name, name, required: !!required, open: !members.length, pct: members.reduce((a, p) => a + (p.shareKnown ? p.pct : 0), 0), shareKnown: members.every((p) => p.shareKnown), members }); };
  for (const d of C.declaredRoles || []) { const r = (C.roles || []).find((x) => x.roleId === d.id || x.role === d.name); if (r) seen.add(r); add(d.id, d.name, d.required, r ? r.members : []); }
  for (const r of C.roles || []) if (!seen.has(r)) add(r.roleId, r.role, r.required, r.members);
  return out;
}
const cut = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
// System → Roles → Species. `roles` from rolesWithPlants(); `sel` = a member id to mark.
export function systemTree(system, roles, { sel = null, cls = 'systree', maxSpecies = 9, definition = false } = {}) {
  const W = 320, n = Math.max(1, roles.length), all = roles.flatMap((r) => r.members.map((p) => ({ p, r }))), shown = all.slice(0, maxSpecies), more = all.length - shown.length, k = Math.max(1, shown.length + (more > 0 ? 1 : 0));
  const rx = (i) => 22 + (i + 0.5) * ((W - 44) / n), px = (i) => 12 + (i + 0.5) * ((W - 24) / k), ry = 58, py = 112, tw = Math.min(170, Math.max(96, system.name.length * 6.6 + 26));
  let g = `<rect x="${(W - tw) / 2}" y="5" width="${tw}" height="22" rx="11" fill="#f1f5ed" stroke="#a9b7a0"${system.basis === 'recorded' ? '' : ' stroke-dasharray="3 3"'}/><text x="${W / 2}" y="20" font-size="10.5" text-anchor="middle" fill="#3b3f38">${esc(cut(system.name, 24))}</text>`;
  roles.forEach((r, i) => { const x = rx(i); g += `<g data-role="${esc(r.id)}"><path d="M${W / 2} 27L${x} ${ry - 12}" stroke="#b5bdb0" fill="none"/><circle cx="${x}" cy="${ry}" r="11" fill="${r.open ? '#fff' : '#f6f8f3'}" stroke="${r.open && r.required && !definition ? '#c98f76' : '#aab5a4'}"${r.open ? ' stroke-dasharray="3 3"' : ''}/><text x="${x}" y="${ry + 3.5}" font-size="8.5" text-anchor="middle" fill="#56624f">${r.open ? '–' : r.shareKnown ? r.pct + '%' : '·'}</text><text x="${x}" y="${ry + 24}" font-size="8.5" text-anchor="middle" fill="${r.open && r.required && !definition ? '#8a5540' : '#3b3f38'}">${esc(cut(r.name, Math.max(9, Math.floor(46 / n))))}${r.required ? '' : ' ○'}</text><title>${esc(r.name)}${r.required ? ' · required' : ' · optional'}${r.open ? ' · no plant yet' : ''}</title></g>`; });
  shown.forEach(({ p, r }, i) => { const x = px(i), f = rx(roles.indexOf(r)), on = p.id === sel; g += `<g data-member="${esc(p.id)}"><path d="M${f} ${ry + 28}L${x} ${py - 10}" stroke="#adb8a5" fill="none"/><circle cx="${x}" cy="${py}" r="8.5" fill="${p.c}" fill-opacity=".55" stroke="${on ? '#344b36' : '#8b9b82'}"${on ? ' stroke-width="1.8"' : ''}/><text x="${x}" y="${py + 19}" font-size="7.5" text-anchor="middle" fill="#3b3f38"${on ? ' font-weight="600"' : ''}>${esc(cut(String(p.name).split(' ')[0], Math.max(6, Math.floor(50 / k))))}</text><title>${esc(p.name)} · ${esc(r.name)}</title></g>`; });
  if (more > 0) g += `<text x="${px(shown.length)}" y="${py + 3}" font-size="9" text-anchor="middle" fill="#7d8878">+${more}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" viewBox="0 0 ${W} 138" role="img" aria-label="${esc(system.name)}: roles and plants of this mix">${g}</svg>`;
}
// the definition of a system as the knowledge holds it: System → Roles, no plants (Intention, the no-bed state)
export function systemDefinition(sys) {
  return systemTree({ name: sys.name, basis: 'recorded' }, sys.roles.map((r) => ({ id: r.id, name: r.name, required: r.required, open: true, pct: 0, shareKnown: false, members: [] })), { cls: 'systree def', definition: true }).replace(/ viewBox="0 0 320 138"/, ' viewBox="0 0 320 92"');
}

// R3.2 · what each planting system is for, in one line (this project's words; the roles themselves are cited in the knowledge)
export const SYSTEM_USE = {
  'struct:matrix-based': 'A grass layer holds the ground and flowering plants rise through it. For large areas that should read as one calm field.',
  'struct:true-meadow': 'Cool- and warm-season growers share the ground and take turns through the year. For open, sunny ground.',
  'struct:maximal-color': 'Flowering plants in blocks, with taller accents and bulbs between. For ground that is seen from close by.',
  'struct:under-trees': 'Clumps and spreading plants that keep shade and stay through winter. For ground under a tree crown.' };
// A section through the community of each system, drawn as linework: the way the layers stand, not any plant. Repeatable
// (a fixed sequence, no random call), so the four cards always look the same.
export function systemSketch(id) {
  let k = 7; const rnd = () => { k = (k * 16807) % 2147483647; return k / 2147483647; }, f = (v) => v.toFixed(1), W = 220, G = 58, ink = '#4F5E4A', soft = '#9AA892';
  const tuft = (x, hgt, n = 5, lean = 0.5) => { let d = ''; for (let i = 0; i < n; i++) { const a = (i / (n - 1) - 0.5) * lean * hgt; d += `M${f(x)} ${G}Q${f(x + a * 0.3)} ${f(G - hgt * 0.6)} ${f(x + a)} ${f(G - hgt * (0.82 + 0.18 * rnd()))}`; } return d; };
  const stem = (x, hgt, bend = 0) => `M${f(x)} ${G}Q${f(x + bend)} ${f(G - hgt * 0.5)} ${f(x + bend * 0.4)} ${f(G - hgt)}`;
  const mound = (x, w, hgt) => `M${f(x - w / 2)} ${G}C${f(x - w / 2)} ${f(G - hgt * 1.25)} ${f(x + w / 2)} ${f(G - hgt * 1.25)} ${f(x + w / 2)} ${G}`;
  const frond = (x, hgt, dir) => { let d = `M${f(x)} ${G}Q${f(x + dir * hgt * 0.35)} ${f(G - hgt)} ${f(x + dir * hgt * 0.9)} ${f(G - hgt * 0.55)}`; for (let i = 1; i <= 4; i++) { const t = i / 5, px = x + dir * hgt * 0.9 * t * t + dir * hgt * 0.35 * 2 * t * (1 - t) * 0.5, py = G - (hgt * 2 * t * (1 - t) + hgt * 0.55 * t * t); d += `M${f(px)} ${f(py)}l${f(dir * 3)} ${f(2.6)}M${f(px)} ${f(py)}l${f(dir * 1.2)} ${f(-3)}`; } return d; };
  let low = '', tall = '', dots = '', extra = '', accent = '#8E7FA6';
  if (id === 'struct:matrix-based') { accent = '#9A86AE'; for (let x = 6; x < W - 4; x += 7.5) low += tuft(x + rnd() * 2, 12 + rnd() * 4, 5, 0.9); for (const x of [34, 71, 96, 141, 163, 198]) { const hh = 30 + rnd() * 10, b = (rnd() - 0.5) * 6; tall += stem(x, hh, b); dots += `<circle cx="${f(x + b * 0.4)}" cy="${f(G - hh)}" r="2.6"/>`; } }
  else if (id === 'struct:true-meadow') { accent = '#C9A74E'; for (let x = 5; x < W - 3; x += 5.2) { const hh = 14 + rnd() * 30; if (rnd() < 0.62) low += tuft(x, hh, 3, 0.45); else { const b = (rnd() - 0.5) * 7; tall += stem(x, hh, b); dots += `<circle cx="${f(x + b * 0.4)}" cy="${f(G - hh)}" r="${f(1.3 + rnd() * 1.1)}"/>`; } } }
  else if (id === 'struct:maximal-color') { accent = '#C06C84'; const blocks = [[10, 62, 20, 4], [70, 118, 30, 3], [126, 170, 16, 4], [176, 214, 26, 3]]; for (const [a, b, hh, n] of blocks) { const w = (b - a) / n; for (let i = 0; i < n; i++) { const cx = a + w * (i + 0.5); low += mound(cx, w * 0.96, hh * 0.62); for (let j = 0; j < 4; j++) dots += `<circle cx="${f(cx + (rnd() - 0.5) * w * 0.7)}" cy="${f(G - hh * (0.5 + rnd() * 0.35))}" r="1.9"/>`; } } for (const x of [66, 122, 173]) { tall += stem(x, 44, 2); extra += `<path d="M${f(x + 0.8)} ${G - 44}l-3 6h6z" fill="${soft}" stroke="none"/>`; } }
  else { accent = '#7C9A76'; extra = `<path d="M150 ${G}C150 40 146 26 152 8M152 22C140 16 128 14 112 15M152 16C166 10 184 9 204 13" fill="none" stroke="${ink}" stroke-width="1.5" stroke-linecap="round"/><path d="M84 20C104 2 190 -4 216 18" fill="none" stroke="${soft}" stroke-width="1.1" stroke-dasharray="3 3"/>`;
    for (const x of [22, 58, 96, 128, 178]) { low += frond(x, 17 + rnd() * 5, -1) + frond(x, 17 + rnd() * 5, 1) + stem(x, 16, 0); } for (let x = 8; x < W - 6; x += 9) tall += `M${f(x)} ${G}q3 -6 6 0`; }
  return `<svg class="syssketch" viewBox="0 0 ${W} 64" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${low}" stroke="${ink}" stroke-width="1"/><path d="${tall}" stroke="${id === 'struct:under-trees' ? soft : ink}" stroke-width="1.1"/></g>${extra}<g fill="${accent}" stroke="none">${dots}</g><path d="M2 ${G}H${W - 2}" stroke="${ink}" stroke-width="1.2" stroke-linecap="round"/></svg>`;
}
