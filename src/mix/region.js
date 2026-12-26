// Phase 03.1 · the region of a site, read from the site preset. The user is never asked where the site is.
//
// A region context says which recorded places count as local for this site, and what is known about the region as a whole
// (climate normals, a hardiness zone if one was recorded from a source, regional rules). It is background for retrieval and
// for a REGIONAL check; it is never a per-bed value and never a preference of the user.
import { MixError } from './util.js';

export const REGION_FORMAT = 'planting-intelligence/region-context';
export const TIERS = ['direct', 'regional', 'broader', 'elsewhere', 'none'];
export const TIER_LABEL = { direct: 'Metro Vancouver', regional: 'BC / coastal Pacific Northwest', broader: 'North America / no region', elsewhere: 'another region', none: 'no place recorded' };

// site id -> where its preset lives. One site in this project; the lookup is here so that another site is one more line.
const PRESETS = { 'ubc-main-mall-s3-5': 'data/main-mall/region.json', 'ubc-scarfe-courtyard': 'data/scarfe/region.json' };

export async function loadRegion(siteId, { base = '/', fetchImpl = null } = {}) {
  const path = PRESETS[siteId]; if (!path) throw new MixError('NO_REGION', `no region preset for site ${siteId}`);
  const f = fetchImpl || fetch.bind(globalThis), r = await f(base + path); if (!r.ok) throw new MixError('NO_REGION', `region preset ${path} could not be read`);
  return checkRegion(await r.json(), siteId);
}
export function checkRegion(doc, siteId = null) {
  if (!doc || doc.format !== REGION_FORMAT) throw new MixError('BAD_REGION', 'not a region context');
  if (siteId && doc.siteId !== siteId) throw new MixError('BAD_REGION', `region preset is for ${doc.siteId}, not ${siteId}`);
  for (const k of ['regionId', 'label', 'places', 'sourceRefs']) if (!doc[k]) throw new MixError('BAD_REGION', 'region context without ' + k);
  return doc;
}
// How local is a recorded place for this site? `places` is the place tree of the knowledge base (id -> { parent }).
export function tierOf(region, placeId, places) {
  if (!placeId) return 'none';
  const T = region.places.tiers; let p = placeId, hops = 0;
  // a place inherits the tier of the nearest listed ancestor, but only downwards from "direct": a suburb of Metro Vancouver is direct;
  // a town somewhere in North America is NOT "broader" by inheritance, it is elsewhere.
  if (T.direct.includes(p)) return 'direct'; if (T.regional.includes(p)) return 'regional'; if (T.broader.includes(p)) return 'broader';
  while (p && hops++ < 12) { const parent = places.get(p) ? places.get(p).parent : null; if (!parent) break; if (T.direct.includes(parent)) return 'direct'; p = parent; }
  return 'elsewhere';
}
export const siteRegionRef = (region) => ({ siteId: region.siteId, regionId: region.regionId, label: region.label, sourceRefs: region.sourceRefs.slice() });
