// A SEEDED PROJECT SPACE · Release 1.0, the UBC Main Mall Example; since 2026-12-26 also the Scarfe Courtyard Example (SEEDS).
//
// The Example is the same application as the Tool. What differs is where it keeps its project (its own space, space.js) and
// how that space starts: not empty, but from a finished checkpoint of the real project, written by the product itself during
// the Phase 04 continuity round (cf_final_main_mall). The checkpoint holds exactly the browser keys the product saves
// (project, site design, mixes, knowledge additions, composition, plan palette), so nothing is re-generated and no position is
// computed again: the design opens as it was committed.
//
//   - 1.0.1: the checkpoint is read from its file on every opening and is NOT copied into the browser (space.js registerBase):
//     all kaiyankay.github.io sites share one small storage, and the design alone would fill most of it. The browser keeps
//     only what the visitor changed, under gp.space.mainmall::. When even that does not fit, the change lasts for this tab
//     and the page says so.
//   - The designer's own project (the Tool) is another space and is never read or written by the Example.
//   - Reset Example removes the visitor's changes; the checkpoint file is never written.
//   - The knowledge layer the checkpoint was made with (a supplement for two taxa) is read for this space only.
import { spaceOf, storageFor, registerBase, SPACES } from './space.js';

export const SEEDS = {
  mainmall: {
    url: 'data/examples/ubc-main-mall/project.json',
    layers: 'data/examples/ubc-main-mall/knowledge/layers.json',
    checkpoint: 'cf_final_main_mall',
    version: 'cf_final_main_mall@1caaebb8',      // changes only when a new checkpoint is published; the visitor's changes to an older one are then dropped
    open: 'overview',                             // where the Main Mall card of the Example's Intro, and Reset Example, lead: 05 Design Review
  },
  // THE SCARFE COURTYARD EXAMPLE. Its checkpoint is the design the site comes with (data/scarfe/schemes.json, written by the
  // product's own Schemes export): one record, read here as the base of the example's space and in 05 as a scheme of the
  // site. Its version is the hash of that design, so a republished example replaces a visitor's changes to the older one.
  'scarfe-example': {
    url: 'data/scarfe/schemes.json', scheme: 'site.001',
    checkpoint: 'scarfe_courtyard_example',
    open: 'overview',
  },
};
const MARK = 'gp.seed';
export const seedOf = (Q) => SEEDS[spaceOf(Q)] || null;

// before the application reads its storage: the checkpoint becomes the base of the Example's space
export async function seedSpace(Q) {
  const S = seedOf(Q); if (!S) return { state: 'none' };
  let D = null;
  try { const r = await fetch(S.url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${r.status} ${r.statusText}`); D = await r.json(); }
  catch (e) { return { state: 'failed', seed: S, error: 'the example project could not be read (' + ((e && e.message) || e) + ')' }; }
  // a seed may name one scheme of a site's schemes file (schemes.js): its keys are the same browser keys a checkpoint holds
  if (S.scheme) { const sc = D && Array.isArray(D.schemes) ? D.schemes.find((x) => x && x.id === S.scheme) : null; D = sc && sc.keys ? { localStorage: sc.keys, checkpoint: S.checkpoint, at: sc.at || null, hash: sc.hash || null } : null; }
  if (!D || !D.localStorage || !D.localStorage['gp.project.r31.v1']) return { state: 'failed', seed: S, error: 'the example file holds no project' };
  const version = S.version || `${S.checkpoint}@${D.hash || ''}`;
  registerBase(spaceOf(Q), D.localStorage, () => fullNote());
  const st = storageFor(Q); let mark = null; try { mark = JSON.parse((st && st.rawGet && st.rawGet(MARK)) || 'null'); } catch { mark = null; }
  if (!mark || mark.version !== version) {         // a first opening, or changes made to an older checkpoint: start from this one
    if (st && st.clear) st.clear();
    if (st && st.rawSet) st.rawSet(MARK, JSON.stringify({ version, checkpoint: D.checkpoint || S.checkpoint, madeAt: D.at || null, openedAt: new Date().toISOString() }));
    return { state: 'seeded', seed: S };
  }
  return { state: 'kept', seed: S, mark };
}

// Reset Example: the visitor's changes go (this tab and this browser). The designer's project and the checkpoint file stay.
export function resetSpace(Q) {
  const S = seedOf(Q), st = storageFor(Q); if (!S || !st || !st.clear) return false;
  st.clear(); location.replace(location.pathname + '?step=' + S.open); return true;
}

// said once, over the page, when the Example cannot be opened: the Tool itself still works
export function seedFailed(res) {
  const el = document.createElement('div'); el.id = 'examplebuild'; el.setAttribute('role', 'alert');
  const b = document.createElement('strong'); b.textContent = `The ${SPACES[spaceOf(new URLSearchParams(location.search))] || 'project'} could not be opened`;
  const s = document.createElement('span'); s.textContent = res.error || '';
  const a = document.createElement('a'); a.href = location.pathname; a.textContent = 'Try again';
  el.append(b, s, a); (document.getElementById('app') || document.body).append(el);
}

// said once, when a change to the Example does not fit in this browser's storage
function fullNote() {
  const el = document.createElement('div'); el.id = 'examplebuild'; el.setAttribute('role', 'status');
  const b = document.createElement('strong'); b.textContent = 'Changes to the example are kept for this tab only';
  const s = document.createElement('span'); s.textContent = 'This browser has no room left to save them: all sites on kaiyankay.github.io share one storage, and it is full. The example itself is not affected.';
  const x = document.createElement('button'); x.type = 'button'; x.textContent = 'OK'; x.onclick = () => el.remove();
  el.append(b, s, x); (document.getElementById('app') || document.body).append(el);
}
