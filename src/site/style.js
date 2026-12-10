// Drawing style of the site model: one palette, a line hierarchy, data ramps.
// Screen line widths are CSS pixels. Print widths (mm) are listed for export, they are not the same numbers.

export const PAPER = '#FFFFFF';
export const ACCENT = '#D4573B';           // the only highlight: selection, cut line (Hairline rule 04)

export const FILL = {
  paper: '#FFFFFF',
  pedestrian: '#FBFBF9', driveway: '#F3F3F0', concrete: '#F6F6F3',
  lawn: '#EEF2E7', bed: '#E2E9D9', candidate: '#E6EEDB',
  water: '#E9F0F1',
  roof: '#FFFFFF', wallLight: '#F6F7F4', wallDark: '#E7E9E4',
  crown: '#E4EBDD', crownEvergreen: '#DAE3D6',
};

// key: [width px, colour, print width mm]
export const LINE = {
  bldMain: [1.1, '#646960', 0.25],      // roof edges, silhouettes
  bldVert: [0.8, '#858A81', 0.18],       // wall corners
  bldBase: [0.8, '#8A8F86', 0.13],
  context: [1.1, '#62665F', 0.25],
  contextThin: [0.6, '#9CA097', 0.09],
  soft: [0.75, '#8E948A', 0.13],         // lawn and bed edges
  hard: [0.5, '#B4B8B0', 0.09],          // kerbs against anything else
  candidate: [0.95, '#77836D', 0.18],
  contour: [0.45, '#BABEB2', 0.05],
  contourIndex: [0.75, '#A5AA9C', 0.09],
  trunk: [1.2, '#6F7A66', 0.18],
  vein: [0.5, '#93A089', 0.05],
  fixed: [1.0, '#6D7A7C', 0.18],
  section: [0.8, '#8B8F87', 0.13],
  scale: [1.0, '#62665F', 0.18],
  select: [1.9, ACCENT, 0.35],
  cut: [1.5, ACCENT, 0.35],
};
export const TREE_OUTLINE = { px: 1.0, color: '#6C7A62' };
export const POINT = { fireHydrant: ['#B4533C', 5], electricalOutlet: ['#8F938B', 4], bollard: ['#6F7269', 3] };

// ---------------------------------------------------------------- ramps
function hex(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function ramp(stops) {
  const s = stops.map(([t, h]) => [t, hex(h)]);
  return (t) => {
    t = Math.max(0, Math.min(1, t));
    for (let i = 1; i < s.length; i++) if (t <= s[i][0]) { const a = s[i - 1], b = s[i], k = (t - a[0]) / (b[0] - a[0] || 1); return [0, 1, 2].map((j) => Math.round(a[1][j] + (b[1][j] - a[1][j]) * k)); }
    return s[s.length - 1][1];
  };
}
export const RAMPS = {
  elevation: ramp([[0, '#F7F4EC'], [0.5, '#D9C9AE'], [1, '#8E7B63']]),
  slope: ramp([[0, '#F4F6EF'], [0.25, '#CFDDB1'], [0.6, '#E7BD72'], [1, '#C5664D']]),
  sunExposure: ramp([[0, '#56667F'], [0.35, '#A9B5C3'], [0.6, '#F1EBCF'], [1, '#F0B63C']]),
  proximity: ramp([[0, '#2F5D62'], [0.35, '#8FB3AC'], [1, '#F5F7F2']]),
};
export const NODATA_RGBA = [150, 152, 146, 70];
export const cssRgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;

export const ENV_LAYERS = [
  { id: 'elevation', label: 'Elevation', unit: 'm', kind: 'field' },
  { id: 'slope', label: 'Slope', unit: '%', kind: 'field', domain: [0, 12] },
  { id: 'sunExposure', label: 'Sun exposure', unit: 'h/day', kind: 'field' },
  { id: 'soilMoisture', label: 'Soil moisture', unit: 'class', kind: 'unknown' },
  { id: 'soilPH', label: 'Soil pH', unit: 'pH', kind: 'unknown' },
  { id: 'soilCharacteristics', label: 'Soil characteristics', unit: '', kind: 'unknown' },
  { id: 'proximity', label: 'Proximity', unit: 'm', kind: 'field', domain: [0, 30] },
];
export const BASE_LAYERS = [
  { id: 'buildings', label: 'Buildings' },
  { id: 'hardscape', label: 'Hardscape' },
  { id: 'softscape', label: 'Softscape' },
  { id: 'existingTrees', label: 'Existing trees' },
  { id: 'fixedElements', label: 'Fixed elements' },
  { id: 'candidatePlantable', label: 'Plantable area' },
  { id: 'contours', label: 'Terrain contours' },
  { id: 'sections', label: 'Section limits' },
  { id: 'labels', label: 'Names' },
];
export const SUN_DAYS = [['spring-equinox', 'Mar 20'], ['summer-solstice', 'Jun 21'], ['autumn-equinox', 'Sep 22'], ['winter-solstice', 'Dec 21']];
export const SUN_VARIANTS = [['seasonal', 'Seasonal canopy'], ['buildingsOnly', 'Buildings only'], ['allCanopy', 'All crowns opaque']];
export const PROX_TARGETS = [['path', 'Paths'], ['building', 'Buildings'], ['treeCrown', 'Tree crowns'], ['treeTrunk', 'Tree trunks'], ['fixed', 'Fixed elements'], ['water', 'Water features']];

// Display emphasis (line weights, line colours, ground fills). Three states of the same drawing:
//   site      the existing-site drawing as approved (LINE and FILL above, unchanged)
//   planting  the plantable area leads: its fill and edge are stronger, massing and existing trees step back
//   analysis  an environmental layer is on: the site stays as pale reference linework under and around the data
export const THEMES = {
  site: {},
  planting: {
    lines: { bldMain: [0.9, '#9EA39B'], bldVert: [0.6, '#BCC0B8'], bldBase: [0.6, '#BCC0B8'], trunk: [1.0, '#A8B3A0'], vein: [0.45, '#C3CCBC'], soft: [0.65, '#A6ABA2'], candidate: [1.4, '#5B7150'], fixed: [0.9, '#8F9A9B'] },
    fills: { candidate: '#D1E0BE', lawn: '#F2F5EC', bed: '#EAEFE3' }, treeOutline: '#A4AF9C', crownOpacity: 0.6,
  },
  // a planting bed is being drawn: the framework is a pale ground for the designer's own shapes
  design: {
    lines: { bldMain: [0.9, '#9EA39B'], bldVert: [0.6, '#BCC0B8'], bldBase: [0.6, '#BCC0B8'], trunk: [1.0, '#A8B3A0'], vein: [0.45, '#C3CCBC'], soft: [0.65, '#A6ABA2'], candidate: [1.1, '#7F9273'], fixed: [0.9, '#8F9A9B'] },
    fills: { candidate: '#EEF3E6', lawn: '#F4F6EF', bed: '#EAEFE3' }, treeOutline: '#A4AF9C', crownOpacity: 0.45,
  },
  // a drawing tool is in the hand: the ground that can be planted leads, everything else is a faint reference under the pen
  drawing: {
    lines: { bldMain: [0.8, '#B4B8B0'], bldVert: [0.5, '#D0D3CC'], bldBase: [0.5, '#D0D3CC'], context: [0.8, '#B4B8B0'], contextThin: [0.45, '#D3D6CF'], trunk: [0.8, '#C2C9BB'], vein: [0.3, '#E0E4DA'], soft: [0.55, '#BDC2B8'], hard: [0.4, '#D2D5CE'], candidate: [1.6, '#4F6645'], fixed: [0.8, '#B0B8B8'], contour: [0.35, '#DADDD4'], contourIndex: [0.45, '#CED2C7'] },
    fills: { candidate: '#DDE9CC', lawn: '#F6F7F2', bed: '#F1F3EC' }, treeOutline: '#C3CABB', crownOpacity: 0.18,
  },
  // R3.3 · THE PLANTING IS THE SUBJECT (02 Beds, 04 Composition, unless Site context is on): lawns, beds and what is planted
  // lead; buildings, paving, tree crowns and the linework of the site stay as a faint reference. Trunks stay readable: they
  // are real constraints. A view state only: nothing is taken out of the model and no analysis reads it.
  // R3.3 · Overview as a landscape drawing: the planting is the subject, everything else is pale context (no lawn is offered)
  landscape: {
    lines: { bldMain: [0.6, '#CDD0CA'], bldVert: [0.4, '#DFE1DC'], bldBase: [0.4, '#DFE1DC'], context: [0.6, '#CED1CB'], contextThin: [0.35, '#E2E4DF'], trunk: [0.8, '#B4BCAD'], vein: [0.25, '#EAEDE6'], soft: [0.45, '#CFD3CA'], hard: [0.3, '#E0E2DC'], candidate: [0.45, '#CBD2C5'], fixed: [0.6, '#C4CACA'], contour: [0.3, '#E6E8E2'], contourIndex: [0.4, '#DCDFD7'] },
    fills: { candidate: '#F1F4EC', lawn: '#F7F8F4', bed: '#F2F4EE' }, treeOutline: '#D3D8CD', crownOpacity: 0.08, points: '#C9CECB',
  },
  focus: {
    lines: { bldMain: [0.7, '#C6C9C2'], bldVert: [0.45, '#DADCD6'], bldBase: [0.45, '#DADCD6'], context: [0.7, '#C6C9C2'], contextThin: [0.4, '#DEE0DA'], trunk: [0.9, '#A9B3A1'], vein: [0.25, '#E8EBE3'], soft: [0.5, '#C6CAC1'], hard: [0.35, '#DCDED8'], candidate: [1.3, '#6B8160'], fixed: [0.7, '#BAC1C1'], contour: [0.3, '#E4E6DF'], contourIndex: [0.4, '#D9DCD3'] },
    fills: { candidate: '#E4EDD8', lawn: '#F7F8F4', bed: '#F2F4EE' }, treeOutline: '#CDD3C6', crownOpacity: 0.1,
  },
  analysis: {
    lines: { bldMain: [0.9, '#9FA49C'], bldVert: [0.55, '#C4C7C0'], bldBase: [0.55, '#C4C7C0'], trunk: [0.9, '#B5BDAE'], vein: [0.4, '#D2D8CC'], soft: [0.6, '#A4A9A0'], hard: [0.5, '#B3B7AF'], candidate: [1.3, '#53674A'], fixed: [0.8, '#A4ACAD'], contour: [0.4, '#D0D3CA'], contourIndex: [0.55, '#C3C7BC'] },
    fills: { candidate: '#FFFFFF', lawn: '#F7F8F4', bed: '#F3F5EF', pedestrian: '#FFFFFF', driveway: '#FAFAF8', concrete: '#FBFBF9', water: '#EEF3F4' }, treeOutline: '#B2BBAA', crownOpacity: 0,
  },
};
export const SCOPES = [['site', 'Entire site'], ['plantable', 'Plantable areas'], ['selected', 'Selected area']];
