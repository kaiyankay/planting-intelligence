// Plant Representation Lab · export of a committed placement from Planting Intelligence.
//
// Run in the browser console of the product, on Overview (step 05), with a committed placement on the project:
//     paste this file, then:   const out = await exportPlantLab({ commit: 'f10b1d0' })
//     out.files is { 'beds.json', 'records.json', 'bed-<id>.json' ... }: save them into labs/plant-representation/data/
//     (out.download() saves them through the browser).
// It only READS: the committed model (GP.design.overview.exports.modelJson), how the product draws each species in each
// month (overview.looks), the facts the knowledge base holds (src/mix/facts.js · plantFacts) and the terrain height under
// every plant. Nothing is placed, moved, resized or written back. Positions are shifted to the middle of the bed (the
// shift is recorded), so the numbers stay small; distances, sizes and counts are untouched.
async function exportPlantLab({ commit = '', libraryIds = ['taxon:sporobolus-heterolepis', 'taxon:echinacea-purpurea', 'achillea-millefolium', 'polystichum-munitum', 'arctostaphylos-uva-ursi', 'gaultheria-shallon', 'acer-palmatum'] } = {}) {
  const O = GP.design.overview, sc = GP.view.scene(), ses = GP.design.mix.session(), F = await import(new URL('src/mix/facts.js', document.baseURI).href);
  let M = O.exports.modelJson(); if (typeof M === 'string') M = JSON.parse(M);
  const r3 = (v) => Math.round(v * 1000) / 1000, today = new Date().toISOString().slice(0, 10);
  // the flower tones of the product's own drawing (src/overview/overview.js · FLOWER)
  const FLOWER = { white: '#c9c4a6', cream: '#cfc59c', pink: '#bd98ab', red: '#b48c98', purple: '#a89ab9', violet: '#a89ab9', blue: '#9aa8c0', yellow: '#c3b57e', orange: '#c6a46a', bronze: '#b89c74' };
  // the layer of a plant, by the product's rule L-1 (src/place/geometry.js · layerOf), from growth form and height
  const layerOf = (form, h) => { const f = String(form || '').toLowerCase(); if (!f) return null; if (f === 'tree') return 'canopy'; if (f === 'shrub') return h !== null && h <= 0.3 ? 'ground' : 'shrub'; if (f === 'groundcover') return 'ground'; return h !== null && h <= 0.12 ? 'ground' : 'herb'; };
  const facts = (plantId) => { try { const f = F.plantFacts(ses.store, plantId, ses.region); if (!f) return null; const mon = Array.isArray(f.floweringMonths) && f.floweringMonths.length ? Array.from({ length: 12 }, (_, i) => f.floweringMonths.includes(i + 1)) : null, cols = f.flowerColours || null;
    return { latin: f.plant.scientificName || f.plant.name, common: (f.plant.commonNames || [])[0] || null, growthForm: f.plant.growthForm || null, heightRange: f.heightM ? [f.heightM.min ?? f.heightM.max, f.heightM.max ?? f.heightM.min] : null, spreadRange: f.spreadM ? [f.spreadM.min ?? f.spreadM.max, f.spreadM.max ?? f.spreadM.min] : null,
      flowering: mon, seasons: f.floweringSeasons && f.floweringSeasons.length ? f.floweringSeasons : null, growth: f.growthSeasons && f.growthSeasons.length ? f.growthSeasons : null, evergreen: typeof f.evergreen === 'boolean' ? f.evergreen : null, flowerColours: cols, flowerTone: (cols || []).map((w) => FLOWER[String(w).toLowerCase()]).find(Boolean) || null, winterStructure: !!(f.winterStructure && f.winterStructure.length) }; } catch { return null; } };
  // how the product draws every species in every month
  const looks = Array.from({ length: 12 }, (_, m) => new Map(O.looks(m).map((k) => [k.plantId, k])));
  const member = new Map(); for (const mx of M.mixes) for (const k of mx.members) member.set(mx.id + ':' + k.memberId, { ...k, mixId: mx.id, mixName: mx.name });
  const files = {}, index = [], source = `Committed placement of Planting Intelligence${commit ? ' ' + commit : ''} (${M.site && M.site.name ? M.site.name : 'site'}), exported ${today}`;
  for (const bed of M.beds) {
    const list = M.plants.filter((q) => q.bedId === bed.bedId); if (!list.length) continue;
    const polys = bed.geometry.type === 'MultiPolygon' ? bed.geometry.coordinates : [bed.geometry.coordinates], outer = polys.map((p) => p[0]);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const ring of outer) for (const [x, y] of ring) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const cx = Math.round((x0 + x1) / 2), cy = Math.round((y0 + y1) / 2), step = 0.5, gx0 = Math.floor(x0 - 1), gy0 = Math.floor(y0 - 1), nx = Math.ceil((x1 + 1 - gx0) / step) + 1, ny = Math.ceil((y1 + 1 - gy0) / step) + 1, zs = [];
    let zmin = 1e9; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const z = sc.zAt(gx0 + i * step, gy0 + j * step); zs.push(z); if (z < zmin) zmin = z; }
    const z0 = Math.floor(zmin * 10) / 10, species = {}, asg = new Map();
    const plants = list.map((q) => { const k = member.get(q.mixId + ':' + q.memberId) || {}; let a = asg.get(q.assignmentId); if (!a) { const A = M.assignments.find((x) => x.id === q.assignmentId) || {}; asg.set(q.assignmentId, a = { id: q.assignmentId, mixId: q.mixId, mixName: A.mixName || k.mixName || null, placement: A.placement || null, seed: A.seed ?? null, plants: 0 }); } a.plants++;
      if (!species[q.plantId]) { const f = facts(q.plantId) || {}, per = looks.map((mm) => mm.get(q.plantId) || null), fl = per.find((x) => x && (x.state === 'flower' || x.state === 'season')), lf = per.find((x) => x && (x.state === 'leaf' || x.state === 'none'));
        species[q.plantId] = { common: k.name || f.common || null, latin: k.scientificName || f.latin || q.name || null, form: k.form || null, layer: layerOf(k.form, typeof q.heightM === 'number' ? q.heightM : null), roles: [], color: lf ? lf.color : null, flowerTone: fl ? fl.color : null, states: per.map((x) => (x ? x.state : 'none')), flowering: f.flowering || null, seasons: f.seasons || null, growth: f.growth || null, evergreen: f.evergreen ?? null, flowerColours: f.flowerColours || null, heightRange: f.heightRange || null, spreadRange: f.spreadRange || null, count: 0 }; }
      const sp = species[q.plantId]; sp.count++; if (q.role && !sp.roles.includes(q.role)) sp.roles.push(q.role);
      return { id: q.id, plantId: q.plantId, mixId: q.mixId, memberId: q.memberId, x: r3(q.x - cx), y: r3(q.y - cy), z: r3(sc.zAt(q.x, q.y) - z0), radiusM: q.radiusM, heightM: typeof q.heightM === 'number' ? q.heightM : null }; });
    const mixNames = [...new Set([...asg.values()].map((a) => a.mixName).filter(Boolean))], id = bed.bedId.replace(/[^a-z0-9]+/gi, '-'), file = `bed-${id}.json`;
    files[file] = { schema: 'pi.plantlab.bed', version: '0.1', id, title: `${bed.name} · ${mixNames.join(' + ')}`, bedId: bed.bedId, bedName: bed.name, areaM2: bed.areaM2, source, frame: { ...M.coordinates, shift: [cx, cy, z0], note: 'x, y, z here are the product coordinates minus shift' },
      rings: outer.map((ring) => ring.map(([x, y]) => [r3(x - cx), r3(y - cy), r3(sc.zAt(x, y) - z0)])), ground: { x0: gx0 - cx, y0: gy0 - cy, step, nx, ny, z: zs.map((z) => r3(z - z0)) }, assignments: [...asg.values()], species, plants, counts: { plants: plants.length, species: Object.keys(species).length } };
    index.push({ id, file, title: files[file].title, plants: plants.length, species: Object.keys(species).length });
  }
  index.sort((a, b) => a.plants - b.plants);
  files['beds.json'] = { schema: 'pi.plantlab.beds', source, beds: index };
  const records = {}; for (const id of libraryIds) { const f = facts(id); if (f) records[id.replace(/^(taxon|cand):/, '')] = { plantId: id, ...f }; }
  files['records.json'] = { schema: 'pi.plantlab.records', source: `Facts of the Planting Intelligence knowledge base${commit ? ' ' + commit : ''} (src/mix/facts.js · plantFacts), read ${today}`, records };
  const download = () => { for (const [name, doc] of Object.entries(files)) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(doc)], { type: 'application/json' })); a.download = name; a.click(); } };
  return { files, download, summary: index };
}
if (typeof window !== 'undefined') window.exportPlantLab = exportPlantLab;
