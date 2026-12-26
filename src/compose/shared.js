// Phase 04 · Composition · small helpers shared by the page (compose.js), painting (paint.js) and readiness (readiness.js).
export const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const f1 = (n) => Number(n).toFixed(1), f2 = (n) => Number(n).toFixed(2), pct = (v) => (Math.round(v * 1000) / 10).toString();
// a count as people read it: 4,908 (completion rerun U07); anything that is not a finite number is shown as it is
export const int = (n) => (Number.isFinite(+n) && n !== '' && n !== null ? Number(n).toLocaleString('en') : String(n ?? ''));
export const plural = (n, one, many = one + 's') => `${int(n)} ${n === 1 ? one : many}`;
export const ringOf = (x, y, r, n = 28) => { const o = []; for (let i = 0; i <= n; i++) o.push([x + Math.cos((i / n) * 6.2832) * r, y + Math.sin((i / n) * 6.2832) * r]); return o; };
// the short name of a mix or a plant, as Phase 03 shortens it (the full name stays in the title and in "About this mix")
// a LOCAL VERSION of a mix: made in Composition for one placement (a plant replaced, values changed); not a mix of My Palette
export const LOCAL_RE = / \((with|edited)[^)]*\)( \d+)?$/;
export const short = (n) => String(n || '').split(' · ')[0].replace(/ var\..*$/, '');
export const WHY = { environment: 'Known environmental mismatch', edge: 'Too close to bed edge', obstacle: 'Existing tree trunk', fixed_element: 'Kept site element', neighbour: 'Another plant already there', own: 'Too close to its own row', unknown_environment: 'Fit unknown (skipped)', outside: 'Outside the target' };
export const ANGLES = [[0, 'Mall aligned'], [30, '30°'], [45, '45°'], [90, '90°']];
export const FALLBACK = { color: '#a8b8a0', form: 'Perennial', common: null, latin: null, typical: true, h: 0.8, share: 0 };
export const STORE_KEY = (id) => `gp.composition.${id}.v1`;
export const SEED0 = 20261130;
// the states of an assignment that hold no current placement
export const OPEN_STATES = ['blocked', 'provisional', 'unsolved'];
// R3.1 · THE PLACEMENT KIND belongs to the placement, not to the mix: the designer holds it as a tool (Area · Pattern · Row)
// and any saved mix can be tried as any of the three. The names are the engine's own (src/place/assignment.js). What a mix
// saved under the older contract carries as its arrangement is read only as the SUGGESTED kind, never as a requirement.
export const KINDS = ['area_fill', 'points', 'row'];
export const KIND_WORD = { area_fill: 'Area', points: 'Pattern', row: 'Row' };
export const KIND_TIP = { area_fill: 'Area fill: the plants of the mix spread over the ground, by their shares', points: 'Pattern fill: one plant on each point of a lattice', row: 'Row: the plants in order along a line you draw' };
// one plant set by hand (src/place/assignment.js · isSingle) is the engine's pattern on one supplied point; for the designer it is "One plant"
export const isOne = (a) => !!(a && a.pattern === 'points' && a.points && a.points.source === 'supplied' && a.options && a.options.single === true);
export const kindWord = (a) => (isOne(a) ? 'One plant' : (a && KIND_WORD[a.pattern]) || null);
export const legacyKind = (m) => { const p = m && m.placementRules ? m.placementRules.pattern : null; return KINDS.includes(p) ? p : null; };
// how close the plan is looked at (pixels per metre): the whole site, one bed, single plants
export const LEVELS = { bed: 11, plant: 26 };
export const levelOf = (zoom) => (zoom >= LEVELS.plant ? 'plant' : zoom >= LEVELS.bed ? 'bed' : 'site');

// a read-only signature of a set of plant instances: their count and a hash of their sorted ids. Written on the page by the
// drawings (Individual / 3D layer, Community Plan, Overview) so that one can check, by id, that they draw the same plants.
export const idSig = (list) => { const ids = list.map((q) => String(q.id)).sort(); let h = 2166136261; for (const id of ids) for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return `${ids.length}:${h.toString(16)}`; };
