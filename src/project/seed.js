// A SEEDED PROJECT SPACE · Release 1.0, the UBC Main Mall Example.
//
// The Example is the same application as the Tool. What differs is where it keeps its project (its own space, space.js) and
// how that space starts: not empty, but filled once from a finished checkpoint of the real project, written by the product
// itself during the Phase 04 continuity round (cf_final_main_mall). The checkpoint holds exactly the browser keys the product
// saves (project, site design, mixes, knowledge additions, composition, plan palette), so nothing is re-generated and no
// position is computed again: the design opens as it was committed.
//
//   - It is written only into the space of the Example (prefix gp.space.mainmall::), never into the designer's own project.
//   - The designer may change the Example freely; those changes stay in this browser, in the Example's space.
//   - Reset Example clears that space; the next opening writes the checkpoint again. The checkpoint file is never written.
//   - The knowledge layer the checkpoint was made with (a provisional supplement for two taxa) is read for this space only.
import { spaceOf, storageFor } from './space.js';

export const SEEDS = {
  mainmall: {
    url: 'data/examples/ubc-main-mall/project.json',
    layers: 'data/examples/ubc-main-mall/knowledge/layers.json',
    checkpoint: 'cf_final_main_mall',
    version: 'cf_final_main_mall@1caaebb8',      // changes only when a new checkpoint is published; an older seed is then replaced
    open: 'overview',                             // a first visit opens at 05 Design Review
  },
};
const MARK = 'gp.seed';
export const seedOf = (Q) => SEEDS[spaceOf(Q)] || null;

// before the application reads its storage: an empty (or older) Example space is filled from the checkpoint
export async function seedSpace(Q) {
  const S = seedOf(Q); if (!S) return { state: 'none' };
  const st = storageFor(Q); if (!st || !st.setItem) return { state: 'nostorage', seed: S };
  let mark = null; try { mark = JSON.parse(st.getItem(MARK) || 'null'); } catch { mark = null; }
  if (mark && mark.version === S.version && st.getItem('gp.project.r31.v1')) return { state: 'kept', seed: S, mark };
  let D = null;
  try { const r = await fetch(S.url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${r.status} ${r.statusText}`); D = await r.json(); }
  catch (e) { return { state: 'failed', seed: S, error: 'the example project could not be read (' + ((e && e.message) || e) + ')' }; }
  if (!D || !D.localStorage || !D.localStorage['gp.project.r31.v1']) return { state: 'failed', seed: S, error: 'the example file holds no project' };
  try {
    st.clear();
    for (const [k, v] of Object.entries(D.localStorage)) st.setItem(k, v);
    st.setItem(MARK, JSON.stringify({ version: S.version, checkpoint: D.checkpoint || S.checkpoint, madeAt: D.at || null, openedAt: new Date().toISOString() }));
  } catch (e) {
    try { st.clear(); } catch { /* nothing kept */ }
    const full = e && (e.name === 'QuotaExceededError' || /quota/i.test(e.message || ''));
    return { state: 'failed', seed: S, error: full ? 'this browser has no room left to keep the example (its storage for this site is full)' : 'the example could not be kept in this browser: ' + ((e && e.message) || e) };
  }
  return { state: 'seeded', seed: S };
}

// Reset Example: the Example's own space only. The designer's project and the checkpoint file are not touched.
export function resetSpace(Q) {
  const S = seedOf(Q), st = storageFor(Q); if (!S || !st || !st.clear) return false;
  st.clear(); location.replace(location.pathname + '?step=' + S.open); return true;
}

// said once, over the page, when the Example cannot be opened: the Tool itself still works
export function seedFailed(res) {
  const el = document.createElement('div'); el.id = 'examplebuild'; el.setAttribute('role', 'alert');
  const b = document.createElement('strong'); b.textContent = 'The UBC Main Mall Example could not be opened';
  const s = document.createElement('span'); s.textContent = res.error || '';
  const a = document.createElement('a'); a.href = location.pathname + '?step=overview'; a.textContent = 'Try again';
  el.append(b, s, a); (document.getElementById('app') || document.body).append(el);
}
