// THE SITES OF THIS BUILD · one entry per site model the application can open.
//
// A site model is a folder of data written by a site pipeline (tools/main_mall for the first one, tools/site for every later
// one): site.json, terrain.bin, sun.bin, region.json, all in one schema. The application reads a site only through
// src/site/model.js, so a new site is an entry here and a folder of data, not new code.
//
// WHICH SITE A PAGE OPENS. A project belongs to one site. The designer's own project in the Tool is on Main Mall, as it always
// was. A project on another site lives in its own PROJECT SPACE (space.js): its own project state, beds, mixes, placements and
// saved versions, under its own prefix in this browser, so that two projects on two sites never read each other's keys.
//   source tree     ?project=scarfe
//   published site  scarfe/   (index.html again, written by the build with <html data-space="scarfe">)
import { spaceOf, declaredSpace } from './space.js';

export const DEFAULT_SITE = 'ubc-main-mall-s3-5';
export const SITES = {
  'ubc-main-mall-s3-5': {
    id: 'ubc-main-mall-s3-5', data: 'data/main-mall/v1.1/', dataVersions: { '1.0': 'data/main-mall/', '1.1': 'data/main-mall/v1.1/' },
    card: 'Main Mall', name: 'UBC Main Mall', line: 'UBC Main Mall · Sections 3–5', region: 'data/main-mall/region.json',
    sources: 'docs/main-mall/SOURCE_MANIFEST.md', space: null, folder: null,
    axis: { word: 'Mall aligned', of: 'the mall', tip: 'Mall aligned: long axis horizontal, Agricultural Road on the left. Camera only.' },
    dataNote: { href: 'https://github.com/kaiyankay/planting-intelligence/blob/main/docs/phase-02/PLANTABLE_AUDIT.md', title: 'Site data version. 1.1 holds every central lawn panel whole, up to its paving edge; 1.0 is the Phase 01 record (?data=1.0).' },
  },
  'ubc-scarfe-courtyard': {
    id: 'ubc-scarfe-courtyard', data: 'data/scarfe/', dataVersions: {},
    card: 'Scarfe Courtyard', name: 'Neville Scarfe Courtyard', line: 'UBC · Neville Scarfe Courtyard', region: 'data/scarfe/region.json',
    sources: 'docs/scarfe/SOURCE_MANIFEST.md', space: 'scarfe', folder: 'scarfe/',
    about: 'A small courtyard: single trees and shrubs, and what is planted around them.',
    axis: { word: 'Building aligned', of: 'the building', tip: 'Building aligned: the long side of the Neville Scarfe Building horizontal. Camera only.' },
    brief: 'data/scarfe/brief.json',      // a starting brief for the site (brief.js); this one is hypothetical and says so
    schemes: 'data/scarfe/schemes.json',  // the schemes this site comes with (schemes.js): made in the tool, written by tools/site/designs
    knowledge: 'data/scarfe/knowledge/layers.json',   // knowledge layers read for this site's project space only (mix/store.js extraLayers): the recorded case this study refers to
    sunBase: 'data/scarfe/sun-base.json', // the shade base of the site (tools/site/build_sun_base.py): with it, sun exposure is recomputed when an existing tree is removed in 01 (trees.js)
  },
};
// the site of the page: that of its project space, else the default
export const siteOf = (Q) => { const sp = spaceOf(Q); return Object.values(SITES).find((s) => s.space && s.space === sp) || SITES[DEFAULT_SITE]; };
export const siteById = (id) => SITES[id] || null;
// how a site names its own axis (the plan turned to it, a lattice counted from it). A site that names none is 'site aligned'.
export const axisOf = (site) => (site && site.axis) || { word: 'Site aligned', of: 'the site', tip: 'Site aligned: the long axis of the site horizontal. Camera only.' };
// the address that opens a site's project from this page. A published page (a declared space, or the Tool with its <base>)
// uses the folder the build wrote; the source tree uses ?project=.
export function siteHref(site) {
  const published = !!declaredSpace() || !!document.documentElement.dataset.store;
  let home = location.pathname; try { if (declaredSpace()) home = new URL('.', document.baseURI).pathname; } catch { /* the page's own path */ }
  if (!site.space) return home;
  if (published) { try { return new URL(site.folder, document.baseURI).pathname; } catch { return site.folder; } }
  return location.pathname + '?project=' + site.space;
}
