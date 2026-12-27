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
//
// THE EXAMPLE OF A SITE. A site may come with one finished design. It opens in a project space of its own (`example.space`,
// seeded by seed.js), on a page of its own (`example.folder`), so looking at it or changing it never touches a project the
// visitor started on the same site. The Start page lists the examples of the build under "Open an example".
import { spaceOf, declaredSpace } from './space.js';

export const DEFAULT_SITE = 'ubc-main-mall-s3-5';
export const SITES = {
  'ubc-main-mall-s3-5': {
    id: 'ubc-main-mall-s3-5', data: 'data/main-mall/v1.1/', dataVersions: { '1.0': 'data/main-mall/', '1.1': 'data/main-mall/v1.1/' },
    card: 'Main Mall', name: 'UBC Main Mall', line: 'UBC Main Mall · Sections 3–5', region: 'data/main-mall/region.json',
    sources: 'docs/main-mall/SOURCE_MANIFEST.md', space: null, folder: null,
    axis: { word: 'Mall aligned', of: 'the mall', tip: 'Mall aligned: long axis horizontal, Agricultural Road on the left. Camera only.' },
    dataNote: { href: 'https://github.com/kaiyankay/planting-intelligence/blob/main/docs/phase-02/PLANTABLE_AUDIT.md', title: 'Site data version. 1.1 holds every central lawn panel whole, up to its paving edge; 1.0 is the Phase 01 record (?data=1.0).' },
    // the finished design made on this site: its own project space (seed.js), its page, and how the Start page shows it
    example: { space: 'mainmall', folder: 'example/', name: 'UBC Main Mall', line: 'Large scale · new beds drawn from a precedent, then planted', image: 'assets/examples/ubc-main-mall.jpg', alt: 'The UBC Main Mall design in 3D: planted beds along the central lawn of the mall' },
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
    example: { space: 'scarfe-example', folder: 'scarfe-example/', name: 'Scarfe Courtyard', line: 'Small scale · the existing beds, planted again', image: 'assets/examples/scarfe-courtyard.jpg', alt: 'The Scarfe Courtyard design in 3D: five planted beds between the wings of the building' },
  },
};
// A SITE OF THE DESIGNER'S OWN (ownsite.js): built in this browser from a layered drawing, registered at start when the project
// of the page names it. It has no folder: its model, sun and region are held by the browser. It is the site of the Tool's own
// page only; a project space keeps the site it was made for.
let OWN = null;
export const setOwnSite = (info) => { OWN = info || null; };
export const ownSite = () => OWN;
// the site of the page: that of its project space, or of the example space made on it, else the designer's own, else the default
export const siteOf = (Q) => { const sp = spaceOf(Q); if (!sp && OWN) return OWN; return Object.values(SITES).find((s) => sp && (s.space === sp || (s.example && s.example.space === sp))) || SITES[DEFAULT_SITE]; };
export const siteById = (id) => SITES[id] || null;
// how a site names its own axis (the plan turned to it, a lattice counted from it). A site that names none is 'site aligned'.
export const axisOf = (site) => (site && site.axis) || { word: 'Site aligned', of: 'the site', tip: 'Site aligned: the long axis of the site horizontal. Camera only.' };
// the address that opens a site's project from this page. A published page (a declared space, or the Tool with its <base>)
// uses the folder the build wrote; the source tree uses ?project=.
// `start` ('site') asks that page to start an empty project on its site at once (intro.js): the Start page of another site
// shows the same three ways in, so a link that only opened it would leave the visitor to find the site again.
export function siteHref(site, start = null) {
  const published = !!declaredSpace() || !!document.documentElement.dataset.store, q = start ? 'start=' + start : '';
  let home = location.pathname; try { if (declaredSpace()) home = new URL('.', document.baseURI).pathname; } catch { /* the page's own path */ }
  if (!site.space) return home + (q ? '?' + q : '');
  if (published) { try { return new URL(site.folder, document.baseURI).pathname + (q ? '?' + q : ''); } catch { return site.folder + (q ? '?' + q : ''); } }
  return location.pathname + '?project=' + site.space + (q ? '&' + q : '');
}
// the address of the finished design made on a site (its example space): the folder the build wrote, or ?project= in the source
// tree. It names the stage the design opens at (05 Design Review): the visitor has just chosen this example by its picture, so
// the page does not open on a Start page again. The bare address of an example (a link sent earlier) still opens at Start.
export function exampleHref(site) {
  const E = site && site.example; if (!E) return null;
  const published = !!declaredSpace() || !!document.documentElement.dataset.store, step = 'step=' + (E.open || 'overview');
  if (published) { try { return new URL(E.folder, document.baseURI).pathname + '?' + step; } catch { return E.folder + '?' + step; } }
  return location.pathname + '?project=' + E.space + '&' + step;
}
