// Plant Geometry Renderer · habits.
//
// A HABIT says how a plant is built: how many blades, how they arch, what its inflorescence is. Two kinds, never mixed up:
//   level 'species'   written for one species from its botanical description (habit, leaf, inflorescence). It is a
//                     parametric habit of that species, NOT a measured or scanned model of it.
//   level 'genus'     a plant of the same genus as a species habit borrows it (a yarrow cultivar is drawn as a yarrow), and is
//                     labelled as borrowing.
//   level 'form'      the general habit of a growth form, used for every plant that has no habit of its own. It says
//                     "a grass", "a shrub"; it does not pretend to be the species.
// Sizes are never taken from here by the renderer: height and spread come with the plant. `trial` is only what the LAB
// uses, clearly marked, where a plant comes without a height or a spread; it is never written back to any record.
const MAPLE_WOOD = { levels: 3, terminal: true, angle: [0, 54, 50, 44], children: [5, 4, 4], gnarliness: [0.03, 0.1, 0.12, 0.1], length: [7, 14, 11, 7], radius: [1, 0.66, 0.62, 0.6], sections: [5, 6, 4, 3], start: [0, 0.42, 0.25, 0.15], taper: [0.4, 0.55, 0.62, 0.7], twist: [0.1, 0.2, 0, 0], force: { dir: [0, 1, 0], strength: 0.0015 }, twigs: { count: 7, start: 0.08, angle: 58 } };
const TREE_WOOD = { levels: 3, terminal: true, angle: [0, 50, 52, 40], children: [6, 4, 3], gnarliness: [0.02, 0.1, 0.14, 0.1], length: [20, 13, 10, 6], radius: [1, 0.55, 0.62, 0.6], sections: [7, 5, 4, 3], start: [0, 0.45, 0.25, 0.2], taper: [0.5, 0.55, 0.62, 0.7], twist: [0.1, 0.2, 0, 0], force: { dir: [0, 1, 0], strength: 0.006 }, twigs: { count: 6, start: 0.12, angle: 55 } };
// a low-branching small tree with an open, rounded crown (white fringetree)
const FRINGE_WOOD = { levels: 3, terminal: true, angle: [0, 46, 52, 44], children: [5, 4, 3], gnarliness: [0.03, 0.12, 0.14, 0.1], length: [12, 13, 10, 6], radius: [1, 0.62, 0.62, 0.6], sections: [5, 6, 4, 3], start: [0, 0.3, 0.25, 0.2], taper: [0.45, 0.55, 0.62, 0.7], twist: [0.1, 0.2, 0, 0], force: { dir: [0, 1, 0], strength: 0.004 }, twigs: { count: 6, start: 0.12, angle: 56 } };
// several slender stems from the base, their branches held out in layers (vine maple)
const VINE_WOOD = { levels: 3, terminal: true, angle: [0, 34, 62, 48], children: [5, 4, 4], gnarliness: [0.04, 0.12, 0.12, 0.1], length: [3, 17, 10, 6], radius: [1, 0.8, 0.6, 0.6], sections: [3, 7, 4, 3], start: [0, 0.1, 0.3, 0.15], taper: [0.3, 0.5, 0.62, 0.7], twist: [0.2, 0.15, 0, 0], force: { dir: [0, 1, 0], strength: 0.002 }, twigs: { count: 7, start: 0.08, angle: 62 } };
const SALAL_WOOD = { levels: 2, terminal: true, angle: [0, 30, 44], children: [8, 4], gnarliness: [0.02, 0.15, 0.2], length: [0.8, 15, 9], radius: [0.5, 0.9, 0.7], sections: [2, 6, 5], start: [0, 0.05, 0.3], taper: [0.2, 0.55, 0.7], twist: [0.4, 0, 0], force: { dir: [0, 1, 0], strength: -0.006 }, twigs: { count: 8, start: 0.22, angle: 62 } };
const SHRUB_WOOD = { levels: 2, terminal: true, angle: [0, 26, 40], children: [7, 4], gnarliness: [0.02, 0.12, 0.18], length: [0.8, 16, 8], radius: [0.5, 0.9, 0.7], sections: [2, 6, 5], start: [0, 0.05, 0.35], taper: [0.2, 0.55, 0.7], twist: [0.4, 0, 0], force: { dir: [0, 1, 0], strength: 0.002 }, twigs: { count: 9, start: 0.2, angle: 58 } };

export const FORM = {
  grass: { gen: 'grass', level: 'form', label: 'Grass', trial: { height: 0.8, spread: 0.6 }, p: { blades: [14, 34, 80], tilt: [0.08, 0.78], crown: 0.14, droop: 0.38, bladeW: 0.007, foliage: 0.72, culms: [3, 6, 10], culmTilt: 0.2, panicle: 'plume' } },
  perennial: { gen: 'perennial', level: 'form', label: 'Flowering perennial', trial: { height: 0.7, spread: 0.45 }, p: { basal: { n: [5, 8, 11], len: 0.3, wid: 0.28, tilt: [0.7, 1.25], droop: 0.5 }, stems: [2, 4, 6], stemLeaves: [2, 3, 5], head: 'cluster', headD: 0.06, foliage: 0.6, winter: false } },
  fern: { gen: 'fern', level: 'form', label: 'Fern', trial: { height: 0.7, spread: 0.9 }, p: { fronds: [7, 11, 16], tilt: [0.3, 1.15], droop: 0.45, wid: 0.3, pinnae: [0, 9, 16] } },
  groundcover: { gen: 'groundcover', level: 'form', label: 'Groundcover', trial: { height: 0.15, spread: 0.6 }, p: { runners: [5, 7, 10], leafLen: [0.09, 0.055, 0.035], leafWid: 0.6, leafShape: 'ovate', pitch: 0.8 } },
  shrub: { gen: 'shrub', level: 'form', label: 'Shrub', lodScale: 0.7, trial: { height: 1.4, spread: 1.4 }, p: { wood: SHRUB_WOOD, trunk: 0.011, leaf: { len: 0.06, wid: 0.6, shape: 'ovate', mid: 'ovate', far: 'blob', stride: [5, 2], grow: [3.2, 1.7], spray: [1, 1, 1], along: 0.9, splay: 0.25, hang: 0.05, tilt: 0.45, midrib: true } } },
  tree: { gen: 'tree', level: 'form', label: 'Tree', lodScale: 0.3, trial: { height: 7, spread: 5 }, p: { wood: TREE_WOOD, trunk: 0.022, leaf: { len: 0.11, wid: 0.62, shape: 'ovate', mid: 'ovate', far: 'ovate', stride: [2, 1], grow: [3.4, 2], spray: [1, 2, 4], along: 0.5, splay: 0.7, hang: 0.25, tilt: 0.4, midrib: true, clear: 0.26 } } },
};

export const SPECIES = {
  'sporobolus-heterolepis': { gen: 'grass', level: 'species', label: 'Prairie dropseed', latin: 'Sporobolus heterolepis', trial: { height: 0.85, spread: 0.75 }, note: 'fine arching fountain, open airy panicles above the leaves',
    p: { blades: [18, 44, 104], tilt: [0.12, 1.02], crown: 0.16, droop: 0.52, bladeW: 0.005, foliage: 0.52, culms: [4, 8, 14], culmTilt: 0.34, panicle: 'airy' } },
  'echinacea-purpurea': { gen: 'perennial', level: 'species', genus: 'echinacea', label: 'Purple coneflower', latin: 'Echinacea purpurea', trial: { height: 0.9, spread: 0.5 }, note: 'stiff stems, lance leaves, a raised cone with hanging rays',
    p: { basal: { n: [5, 8, 12], len: 0.3, wid: 0.3, tilt: [0.75, 1.3], droop: 0.5, profile: 'lance' }, stems: [2, 4, 5], stemTilt: 0.24, stemLeaves: [1, 3, 4], head: 'daisy', headD: 0.1, refH: 0.9, rayDroop: 0.55, cone: 0.26, foliage: 0.42, winter: true, restTop: 0.9 } },
  'achillea-millefolium': { gen: 'perennial', level: 'species', genus: 'achillea', label: 'Yarrow', latin: 'Achillea millefolium', trial: { height: 0.7, spread: 0.5 }, note: 'finely cut leaves, flat-topped clusters',
    p: { basal: { n: [6, 10, 16], len: 0.36, wid: 0.17, tilt: [0.55, 1.25], droop: 0.55, profile: 'linear', feather: true }, stems: [3, 5, 7], stemTilt: 0.34, stemLeaves: [1, 3, 5], head: 'corymb', headD: 0.09, refH: 0.7, foliage: 0.4, winter: true, restTop: 0.85 } },
  'geranium-maculatum': { gen: 'perennial', level: 'species', label: 'Wild geranium', latin: 'Geranium maculatum', trial: { height: 0.5, spread: 0.45 }, note: 'a mound of palmate leaves on long stalks, loose saucer flowers',
    p: { basal: { n: [5, 9, 13], len: 0.62, leaf: 0.3, petiole: 0.7, wid: 1.25, shape: 'lobed', tilt: [0.25, 0.95], droop: 0.25 }, stems: [2, 3, 4], stemTilt: 0.3, stemLeaves: [1, 2, 2], head: 'saucer', headD: 0.034, foliage: 0.72, winter: false } },
  'mertensia-virginica': { gen: 'perennial', level: 'species', label: 'Virginia bluebells', latin: 'Mertensia virginica', trial: { height: 0.55, spread: 0.35 }, note: 'arching stems, soft oval leaves, nodding clusters of bells',
    p: { basal: { n: [3, 5, 7], len: 0.32, wid: 0.44, profile: 'ovate', tilt: [0.5, 1.1], droop: 0.5 }, stems: [2, 3, 5], stemTilt: 0.34, stemDroop: 0.3, stemLeaves: [2, 4, 5], head: 'bells', headD: 0.05, foliage: 0.6, winter: false } },
  'polystichum-munitum': { gen: 'fern', level: 'species', label: 'Sword fern', latin: 'Polystichum munitum', trial: { height: 1.0, spread: 1.3 }, note: 'a shuttlecock of long once-pinnate fronds',
    p: { fronds: [8, 13, 19], tilt: [0.3, 1.2], droop: 0.42, wid: 0.2, pinnae: [0, 13, 26] } },
  'arctostaphylos-uva-ursi': { gen: 'groundcover', level: 'species', label: 'Kinnikinnick', latin: 'Arctostaphylos uva-ursi', trial: { height: 0.15, spread: 1.0 }, note: 'a mat of trailing woody stems, small leathery leaves',
    p: { runners: [5, 8, 11], leafLen: [0.085, 0.05, 0.03], leafWid: 0.55, leafShape: 'obovate', pitch: 0.75, woody: true, flowers: true } },
  'gaultheria-shallon': { gen: 'shrub', level: 'species', lodScale: 0.7, label: 'Salal', latin: 'Gaultheria shallon', trial: { height: 1.2, spread: 1.2 }, note: 'arching many-stemmed thicket, broad leathery leaves',
    p: { wood: SALAL_WOOD, trunk: 0.011, raceme: true, leaf: { len: 0.085, wid: 0.66, shape: 'ovate', mid: 'ovate', far: 'blob', stride: [5, 2], grow: [2.9, 1.6], spray: [1, 1, 1], along: 0.9, splay: 0.25, hang: 0.1, tilt: 0.45, midrib: true } } },
  'acer-palmatum': { gen: 'tree', level: 'species', lodScale: 0.3, label: 'Japanese maple', latin: 'Acer palmatum', trial: { height: 4.5, spread: 4.5 }, note: 'low-forking, layered crown, small palmate leaves',
    p: { wood: MAPLE_WOOD, trunk: 0.02, leaf: { len: 0.085, wid: 1.9, shape: 'palmate', mid: 'palmate3', far: 'palmate3', stride: [2, 1], grow: [3.2, 1.9], spray: [1, 2, 5], along: 0.5, splay: 0.8, hang: 0.08, tilt: 0.22, midrib: true, curl: 0.15, clear: 0.3 } } },
  'chionanthus-virginicus': { gen: 'tree', level: 'species', lodScale: 0.3, label: 'White fringetree', latin: 'Chionanthus virginicus', trial: { height: 5, spread: 5 }, note: 'low-branching small tree, open rounded crown, long oval leaves in pairs; in flower, drooping panicles of white strap-shaped petals',
    p: { wood: FRINGE_WOOD, trunk: 0.02, fringe: { len: 0.16, wid: 0.2, splay: 0.4, leaf: 0.7 }, crown: { tier: 1.2, round: 0.58 }, leaf: { len: 0.14, wid: 0.44, shape: 'elliptic', mid: 'elliptic', far: 'ovate', stride: [2, 1], grow: [3.0, 1.8], spray: [1, 2, 4], along: 0.5, splay: 0.7, hang: 0.14, tilt: 0.4, midrib: true, clear: 0.22 } } },
  'acer-circinatum': { gen: 'tree', level: 'species', lodScale: 0.3, label: 'Vine maple', latin: 'Acer circinatum', trial: { height: 5, spread: 4.5 }, note: 'several slender stems from the base, branches held in layers, nearly round leaves of seven to nine lobes',
    p: { wood: VINE_WOOD, trunk: 0.012, crown: { tier: 1.8, flat: 0.82, core: 0.3 }, leaf: { len: 0.09, wid: 1.8, shape: 'palmate7', mid: 'palmate3', far: 'palmate3', stride: [2, 1], grow: [3.2, 1.9], spray: [1, 2, 5], along: 0.5, splay: 0.8, hang: 0.06, tilt: 0.2, midrib: true, curl: 0.12, clear: 0.16 } } },
};

// the growth form the product or the knowledge base names -> one of the six forms drawn here
export function formOf(name) {
  const s = String(name || '').toLowerCase();
  if (s.includes('tree')) return 'tree'; if (s.includes('shrub')) return 'shrub'; if (s.includes('fern')) return 'fern';
  if (s.includes('ground')) return 'groundcover'; if (/grass|sedge|rush/.test(s)) return 'grass'; return 'perennial';
}
const slug = (id) => String(id || '').toLowerCase().replace(/^(taxon|cand|cultivar):/, '').replace(/[^a-z0-9]+/g, '-');
// -> { key, gen, p, level, label, latin?, trial }: the habit of this plant, by species where one is written, else by form
export function habitOf(plant) {
  const s = slug(plant.plantId || plant.latin);
  for (const k of Object.keys(SPECIES)) if (s === k || s.startsWith(k + '-')) return { key: k, ...SPECIES[k] };
  // another plant of a genus whose habit is written for one species borrows that habit, and says so (level 'genus')
  for (const k of Object.keys(SPECIES)) { const d = SPECIES[k]; if (d.genus && s.startsWith(d.genus + '-')) return { key: k, ...d, level: 'genus', label: d.genus[0].toUpperCase() + d.genus.slice(1) + ' (habit of ' + d.latin + ')' }; }
  const f = formOf(plant.form); return { key: 'form:' + f, ...FORM[f] };
}
