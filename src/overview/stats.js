// DESIGN STATISTICS · the figures of a committed planting design, computed from the design itself.
//
// Nothing here is estimated by a language model and nothing is typed in: every figure is counted or measured from
//   - the committed plants of the placement engine (position, spread, height, layer, recorded fit),
//   - the beds of the spatial design (outline, area),
//   - the knowledge records of the plants (flowering months, evergreen, origin status).
// A figure that the records cannot give is reported as UNKNOWN with the reason, never as zero and never as a guess. Cost is
// the standing example: the knowledge base holds no price record, so the cost of a design is unknown until one is added
// (costPerPlant on the species info makes this module count it).
//
// Cover is measured by sampling: the beds are read on a square lattice of `stepM` (0.1 m, coarser on a very large design so
// that the page stays responsive; the step used is returned), each lattice point inside a bed is tested against the crowns
// at their recorded spread. That is cover AT THE RECORDED SPREAD (a mature size), not cover on the day of planting.
//
// Pure: no DOM, no storage, no network. One site is not different from another here.
import { toMP, bboxMP, pointInMP } from '../design/geomops.js';

export const STATS_VERSION = '1.0.0';
export const LAYERS = ['canopy', 'shrub', 'herb', 'ground'];
export const LAYER_NAME = { canopy: 'Trees', shrub: 'Shrubs', herb: 'Perennials and grasses', ground: 'Ground layer', unlayered: 'No layer on record' };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

// runs of months as words: [10, 11, 0, 1] -> "Nov–Feb"
export function monthRuns(ms) {
  const on = new Set(ms); if (!on.size) return ''; if (on.size === 12) return 'every month'; const runs = []; let start = 0; while (on.has(start) && on.has((start + 11) % 12)) start = (start + 11) % 12;
  for (let k = 0; k < 12; k++) { const m = (start + k) % 12; if (!on.has(m)) continue; const last = runs[runs.length - 1]; if (last && (last[1] + 1) % 12 === m) last[1] = m; else runs.push([m, m]); }
  return runs.map(([a, b]) => (a === b ? MON[a] : `${MON[a]}–${MON[b]}`)).join(', ');
}

// plants   the committed plants: { id, plantId, name, x, y, radiusM, heightM?, layer?, fit?, fitUnknownBecause?, bedId? }
// beds     every bed of the design: { bedId, name, areaM2, geometry }
// species  Map plantId -> { name, latin, flowering: bool[12] | null, evergreen: true | false | null, origin: string | null, costPerPlant: number | null }
// left     how many placements the committed design leaves out (trial, out of date, not placed)
export function designStats({ plants = [], beds = [], species = new Map(), left = 0, stepM = null, maxCells = 250000 } = {}) {
  const N = plants.length, sp = new Map();
  for (const q of plants) { let s = sp.get(q.plantId); if (!s) sp.set(q.plantId, s = { plantId: q.plantId, count: 0, heights: [], radii: [], layer: q.layer || null }); s.count++; if (isNum(q.heightM)) s.heights.push(q.heightM); if (isNum(q.radiusM)) s.radii.push(q.radiusM); }
  const info = (id) => species.get(id) || {}, nameOf = (id) => info(id).name || info(id).latin || id;

  // ---- plants and species
  const byLayer = {}; for (const q of plants) { const L = q.layer || 'unlayered'; byLayer[L] = (byLayer[L] || 0) + 1; }
  const counts = [...sp.values()].sort((a, b) => b.count - a.count), S = counts.length;
  let H = 0; for (const s of counts) { const p = s.count / N; if (p > 0) H -= p * Math.log(p); }
  const diversity = { species: S, shannon: S ? r2(H) : null, evenness: S > 1 ? r2(H / Math.log(S)) : null, top: counts.slice(0, 3).map((s) => ({ plantId: s.plantId, name: nameOf(s.plantId), count: s.count, share: r3(s.count / N) })) };

  // ---- mature size, as the design records it for each plant
  let tallest = null, widest = null; for (const s of counts) { const h = s.heights.length ? Math.max(...s.heights) : null, w = s.radii.length ? 2 * Math.max(...s.radii) : null; if (h !== null && (!tallest || h > tallest.heightM)) tallest = { plantId: s.plantId, name: nameOf(s.plantId), heightM: r2(h) }; if (w !== null && (!widest || w > widest.spreadM)) widest = { plantId: s.plantId, name: nameOf(s.plantId), spreadM: r2(w) }; }
  const noHeight = counts.filter((s) => !s.heights.length).map((s) => nameOf(s.plantId));
  const size = { tallest, widest, heightUnknownSpecies: noHeight.length, heightUnknown: noHeight.slice(0, 6) };

  // ---- beds and cover (sampled)
  const B = beds.map((b) => { const mp = toMP(b.geometry); return { bedId: b.bedId, name: b.name || b.bedId, areaM2: b.areaM2, mp, box: bboxMP(mp) }; });
  const bedArea = B.reduce((t, b) => t + (b.areaM2 || 0), 0), planted = new Set(plants.map((q) => q.bedId).filter(Boolean));
  const step = stepM || Math.max(0.1, Math.ceil(Math.sqrt(bedArea / maxCells) * 20) / 20), CELL = 2, grid = new Map(), key = (i, j) => i * 100003 + j;
  for (const q of plants) { if (!isNum(q.radiusM)) continue; const i0 = Math.floor((q.x - q.radiusM) / CELL), i1 = Math.floor((q.x + q.radiusM) / CELL), j0 = Math.floor((q.y - q.radiusM) / CELL), j1 = Math.floor((q.y + q.radiusM) / CELL); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = key(i, j); (grid.get(k) || grid.set(k, []).get(k)).push(q); } }
  let cells = 0, any = 0, tree = 0, shrub = 0, low = 0, bare = 0; const perBed = [];
  for (const b of B) { let n = 0, a = 0, t = 0;
    for (let i = Math.ceil(b.box[0] / step); i * step <= b.box[2]; i++) for (let j = Math.ceil(b.box[1] / step); j * step <= b.box[3]; j++) { const x = i * step, y = j * step; if (!pointInMP(b.mp, x, y)) continue; n++;
      let c = false, s = false, l = false; const L = grid.get(key(Math.floor(x / CELL), Math.floor(y / CELL))); if (L) for (const q of L) { const dx = q.x - x, dy = q.y - y; if (dx * dx + dy * dy > q.radiusM * q.radiusM) continue; if (q.layer === 'canopy') c = true; else if (q.layer === 'shrub') s = true; else l = true; }
      if (c) { tree++; t++; } if (s) shrub++; if (l) low++; if (c || s || l) { any++; a++; } else bare++; }
    cells += n; perBed.push({ bedId: b.bedId, name: b.name, areaM2: r1(b.areaM2), plants: plants.filter((q) => q.bedId === b.bedId).length, coverPct: n ? r1((100 * a) / n) : null, canopyPct: n ? r1((100 * t) / n) : null }); }
  // tree crowns as a whole, also where they reach over the edge of a bed
  const crown = new Set(); for (const q of plants) { if (q.layer !== 'canopy' || !isNum(q.radiusM)) continue; for (let i = Math.ceil((q.x - q.radiusM) / step); i * step <= q.x + q.radiusM; i++) for (let j = Math.ceil((q.y - q.radiusM) / step); j * step <= q.y + q.radiusM; j++) { const dx = i * step - q.x, dy = j * step - q.y; if (dx * dx + dy * dy <= q.radiusM * q.radiusM) crown.add(key(i, j)); } }
  const A = step * step, pct = (n) => (cells ? r1((100 * n) / cells) : null);
  const cover = { stepM: step, sampled: cells, method: `counted on a ${step} m lattice over the beds, each plant at its recorded spread`, bedAreaM2: r1(bedArea), anyPct: pct(any), anyM2: r1(any * A), barePct: pct(bare), canopyPct: pct(tree), canopyInBedsM2: r1(tree * A), canopyCrownM2: r1(crown.size * A), shrubPct: pct(shrub), shrubM2: r1(shrub * A), lowPct: pct(low), lowM2: r1(low * A) };

  // ---- flowering through the year, from the months on record
  const speciesMonths = Array(12).fill(0), plantMonths = Array(12).fill(0), noRecord = []; let withRecord = 0;
  for (const s of counts) { const f = info(s.plantId).flowering; if (!Array.isArray(f) || !f.some(Boolean)) { noRecord.push(nameOf(s.plantId)); continue; } withRecord++; for (let m = 0; m < 12; m++) if (f[m]) { speciesMonths[m]++; plantMonths[m] += s.count; } }
  const quiet = withRecord ? speciesMonths.map((n, m) => (n ? -1 : m)).filter((m) => m >= 0) : [];
  const flowering = { known: withRecord > 0, speciesByMonth: speciesMonths, plantsByMonth: plantMonths, monthsInFlower: withRecord ? 12 - quiet.length : null, monthsWithout: quiet, monthsWithoutText: monthRuns(quiet), peak: withRecord ? speciesMonths.indexOf(Math.max(...speciesMonths)) : null, noRecordSpecies: noRecord.length, noRecord: noRecord.slice(0, 8) };

  // ---- evergreen and origin, by the records
  const ever = { yes: 0, no: 0, unknown: 0, speciesYes: 0, speciesUnknown: 0 }; for (const s of counts) { const e = info(s.plantId).evergreen; if (e === true) { ever.yes += s.count; ever.speciesYes++; } else if (e === false) ever.no += s.count; else { ever.unknown += s.count; ever.speciesUnknown++; } }
  const origin = { native: { species: 0, plants: 0 }, other: { species: 0, plants: 0 }, unknown: { species: 0, plants: 0 }, words: {} };
  for (const s of counts) { const o = info(s.plantId).origin; const k = !o ? 'unknown' : /native/i.test(o) && !/non[- ]?native|not native/i.test(o) ? 'native' : 'other'; origin[k].species++; origin[k].plants += s.count; if (o) origin.words[o] = (origin.words[o] || 0) + 1; }

  // ---- suitability: what the placement engine recorded for every plant at its position
  const fit = { supported: 0, unknown: 0, other: 0, reasons: {} }; for (const q of plants) { if (q.fit === 'supported') fit.supported++; else if (q.fit === 'unknown' || !q.fit) { fit.unknown++; for (const k of Object.keys(q.fitUnknownBecause || {})) fit.reasons[k] = (fit.reasons[k] || 0) + 1; } else fit.other++; }
  fit.supportedPct = N ? r1((100 * fit.supported) / N) : null;

  // ---- cost: only from price records. None in the knowledge base -> unknown, with the count that has no price
  let priced = 0, sum = 0; const noPrice = []; for (const s of counts) { const c = info(s.plantId).costPerPlant; if (isNum(c)) { priced += s.count; sum += c * s.count; } else noPrice.push(nameOf(s.plantId)); }
  const cost = N && priced === N ? { state: 'calculated', total: r2(sum), basis: 'price records of the knowledge base × quantities' } : { state: 'unknown', total: null, pricedPlants: priced, partial: priced ? r2(sum) : null, speciesWithoutPrice: noPrice.length, reason: priced ? `${noPrice.length} of ${S} species have no price record: a total would be a guess` : 'the knowledge base holds no price record for any plant of this design' };

  // ---- feedback: sentences computed from the figures above, each pointing at the stage where it is settled
  const fb = [], say = (level, stage, text) => fb.push({ level, stage, text });
  if (!N) say('check', 'composition', 'No committed plant yet: place a brush in Planting Layout.');
  const empty = B.filter((b) => !planted.has(b.bedId)); if (N && empty.length) say('check', 'composition', `${empty.length} of ${B.length} beds hold no committed plant: ${empty.slice(0, 4).map((b) => b.name).join(', ')}${empty.length > 4 ? '…' : ''}.`);
  if (left) say('check', 'composition', `${left} placement${left === 1 ? ' is' : 's are'} left out of these figures (a trial, out of date, or not placed).`);
  if (N && fit.unknown) { const why = Object.keys(fit.reasons).sort((a, b) => fit.reasons[b] - fit.reasons[a]); say('check', 'spatial', `${fit.unknown} of ${N} plants have no confirmed fit to their position${why.length ? `: a value of the site or a record of the plant is missing for ${why.map((k) => `${k === 'ph' ? 'pH' : k} (${fit.reasons[k]})`).join(', ')}` : ''}. Unknown is not a failed check: record the condition in Spatial Planning once it is verified on site.`); }
  if (N && fit.other) say('check', 'composition', `${fit.other} plants stand where a recorded condition does not support them.`);
  if (N && flowering.known && quiet.length) say('note', 'mix', `No plant of the design flowers in ${flowering.monthsWithoutText}, by the months on record.`);
  if (N && !flowering.known) say('note', 'mix', 'No plant of the design has flowering months on record: the bloom calendar is unknown.');
  else if (N && noRecord.length) say('note', 'mix', `${noRecord.length} species have no flowering months on record and are left out of the calendar: ${noRecord.slice(0, 3).join(', ')}${noRecord.length > 3 ? '…' : ''}.`);
  if (N && diversity.top[0] && S > 1 && diversity.top[0].share > 0.4) say('note', 'mix', `${diversity.top[0].name} is ${Math.round(diversity.top[0].share * 100)} % of all plants: the planting leans on one species.`);
  if (N && !byLayer.canopy && !byLayer.shrub) say('note', 'mix', 'The design has no tree and no shrub: nothing stands above the perennial layer.');
  if (N && cover.barePct !== null && cover.barePct > 25) say('note', 'composition', `${cover.barePct} % of the bed area is under no plant at the recorded spreads.`);
  if (N && ever.yes + ever.no > 0 && ever.yes / N < 0.2) say('note', 'mix', `${Math.round((100 * ever.yes) / N)} % of the plants are evergreen on record: the beds are open in winter.`);
  if (N && noHeight.length) say('note', 'mix', `${noHeight.length} species ${noHeight.length === 1 ? 'has' : 'have'} no height on record; 3D draws them at an estimate or as ground foliage.`);
  if (N && cost.state === 'unknown') say('note', null, `Cost is unknown: ${cost.reason}.`);

  return { version: STATS_VERSION, plants: { total: N, byLayer }, diversity, size, beds: { count: B.length, planted: B.filter((b) => planted.has(b.bedId)).length, areaM2: r1(bedArea), perBed }, cover, flowering, evergreen: ever, origin, fit, cost, feedback: fb };
}

// THE ROWS OF A COMPARISON · one figure per row, each scheme a column. `better` is never said: which way is better is the
// designer's reading. -> [{ key, label, unit, values: [..], note }]
export function compareRows(list) {
  const row = (key, label, f, unit = '', note = '') => ({ key, label, unit, note, values: list.map((s) => { try { const v = s ? f(s) : null; return v === undefined ? null : v; } catch { return null; } }) });
  return [
    row('plants', 'Plants', (s) => s.plants.total),
    row('trees', 'Trees', (s) => s.plants.byLayer.canopy || 0),
    row('shrubs', 'Shrubs', (s) => s.plants.byLayer.shrub || 0),
    row('species', 'Species', (s) => s.diversity.species),
    row('shannon', 'Diversity (Shannon H′)', (s) => s.diversity.shannon, '', 'from the number of plants of each species; higher = more species, more evenly used'),
    row('evenness', 'Evenness', (s) => s.diversity.evenness, '', '1 = every species equally numerous'),
    row('tallest', 'Tallest plant', (s) => (s.size.tallest ? `${s.size.tallest.name} · ${s.size.tallest.heightM} m` : null)),
    row('widest', 'Widest spread', (s) => (s.size.widest ? `${s.size.widest.name} · ${s.size.widest.spreadM} m` : null)),
    row('bedsPlanted', 'Beds planted', (s) => `${s.beds.planted} of ${s.beds.count}`),
    row('cover', 'Bed area under plants', (s) => s.cover.anyPct, '%', 'at the recorded spreads'),
    row('canopy', 'Bed area under tree crowns', (s) => s.cover.canopyPct, '%', 'at the recorded spreads'),
    row('crown', 'Tree crown area', (s) => s.cover.canopyCrownM2, 'm²', 'also where a crown reaches over a bed edge'),
    row('months', 'Months with a plant in flower', (s) => (s.flowering.known ? s.flowering.monthsInFlower : null), 'of 12', 'by the months on record'),
    row('quiet', 'Months without flower', (s) => (s.flowering.known ? s.flowering.monthsWithoutText || 'none' : null)),
    row('evergreen', 'Evergreen plants', (s) => (s.plants.total ? Math.round((100 * s.evergreen.yes) / s.plants.total) : null), '%', 'where the record says so'),
    row('native', 'Species native on record', (s) => `${s.origin.native.species} of ${s.diversity.species}`, '', 'origin status in the regional records; the others are recorded otherwise or have no record'),
    row('fit', 'Plants with a confirmed fit', (s) => s.fit.supportedPct, '%', 'the others are unknown: a site condition has no record'),
    row('cost', 'Estimated cost', (s) => (s.cost.state === 'calculated' ? s.cost.total : null), '', 'unknown where the knowledge base has no price record'),
  ];
}
