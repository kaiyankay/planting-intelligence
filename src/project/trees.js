// 01 SITE SETUP · EXISTING TREES THE DESIGNER REMOVES. A tree stated as "Remove" in the Inspector of 01 is taken out of what
// the site model computes with, so that what follows reads the site as the designer means to leave it:
//   crown cover and crown distance   at once: they are geometry the page already computes (src/site/model.js, liveTrees)
//   sun exposure                     recomputed in the page for the trees that stand (src/site/sunlive.js), on a site whose
//                                    pipeline wrote a shade base (sites.js `sunBase`); on a site without one the published
//                                    analysis stays and is named as outdated, exactly as before
//   04 placement                     the trunk is no longer an obstacle (model.placementDoc)
// The record of the site is never changed: the tree stays in the site model, in the list of 01, and one click puts it back.
// Nothing here is particular to a site.
import { storageFor } from './space.js';
import { SunLive } from '../site/sunlive.js';
import { hash8 } from '../design/geomops.js';

const KEY = 'gp.project.r31.v1';
export const removedOf = (site) => Object.entries((site && site.treeStatus) || {}).filter(([, v]) => v === 'remove').map(([id]) => id).sort();

let live;            // undefined: not asked for · null: this site has none, or it could not be read · SunLive: loaded
let loading = null;
const baseUrl = (model) => (model.siteInfo && model.siteInfo.sunBase) || null;
// a site of the build names the file of its shade base; a site built in the page (ownsite.js) holds the base itself
const readBase = (b) => (typeof b === 'string' ? SunLive.load(b) : Promise.resolve().then(() => new SunLive(b.meta, b.buf)));
function loadBase(model) { if (!loading) loading = readBase(baseUrl(model)).then((L) => { live = L; }, (e) => { console.warn('shade base', e); live = null; }); return loading; }

// the sun analysis for the trees that stand now. model.treeSun says what the values are:
//   published        no tree removed: the analysis of the site model
//   recomputed       computed in the page without the removed trees (`ms`, and `counted`: how many of them cast shade)
//   loading          the shade base is on its way; the published values are shown until it is read
//   not_recomputed   this site has no shade base (or it could not be read): the published values stay and are outdated
function sunFor(model, late) {
  const key = model.removedKey;
  if (!key) { model.setSunPlanes(null); model.treeSun = { key, state: 'published' }; return; }
  if (!baseUrl(model) || live === null) { model.setSunPlanes(null); model.treeSun = { key, state: 'not_recomputed' }; return; }
  if (live) {
    const pub = model.sunPublished ? model.sunPublished.buf : model.sunBuf, r = live.compute(pub, model.sun, model.removedTrees);
    model.setSunPlanes(r.removed.length ? r.buf : null, 'trees.' + hash8(r.removed.join(',')));
    model.treeSun = { key, state: 'recomputed', ms: r.ms, counted: r.removed.length }; return;
  }
  model.setSunPlanes(null); model.treeSun = { key, state: 'loading' };
  loadBase(model).then(() => { if (model.removedKey === key || model.treeSun.state === 'loading') { sunFor(model); if (late) late(); } });
}

// Takes the removed trees of the project into the model. true when the set of standing trees changed (the caller redraws
// and drops what it cached of the site); `late` is called when a sun analysis that had to wait for its base has arrived.
export function syncTrees(model, ids, late) {
  const changed = model.setRemovedTrees(ids);
  if (changed || !model.treeSun || model.treeSun.key !== model.removedKey) sunFor(model, late);
  return changed;
}

// at start, before anything is drawn or analysed: the trees this project has removed, and the sun analysis without them
export async function restoreTrees(model, Q) {
  if (Q && Q.get('store') === '0') { syncTrees(model, []); return model.treeSun; }
  let ids = [];
  try { const st = storageFor(Q), raw = st ? st.getItem(KEY) : null; ids = raw ? removedOf(JSON.parse(raw).site) : []; } catch { ids = []; }
  model.setRemovedTrees(ids);
  if (model.removedKey && baseUrl(model)) await loadBase(model);
  sunFor(model); return model.treeSun;
}
