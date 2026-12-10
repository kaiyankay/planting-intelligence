// Phase 04 · THE PLACEMENT, SOLVED OFF THE PAGE'S OWN THREAD.
//
// Painting and filling ask the engine to set a whole target out before anything is shown. That takes from a few hundred
// milliseconds to seconds, and the canvas must stay alive meanwhile. This worker holds a second CompositionProject made from
// the same three documents the page's own project was made from (the Spatial Design output, the palette, the site model) and
// is given the page's plan as it stands (project.export / import: restored as it is, nothing placed again). It then runs the
// SAME preview the page would run: same engine, same seed, same result. The page checks the revision before it shows or
// keeps anything that comes back.
//   in   { id, init?: { out, palette, siteDoc }, state?: <composition file>, spec, overlap }
//   out  { id, pv, ms } | { id, error }
import { CompositionProject } from '../place/index.js';

let P = null;
self.onmessage = (e) => {
  const d = e.data || {};
  try {
    if (d.init) P = new CompositionProject({ out: d.init.out, palette: d.init.palette, siteDoc: d.init.siteDoc });
    if (!P) throw new Error('the solver was not given the design');
    if (d.state) P.import(d.state, { undoable: false });
    if (!d.spec) { self.postMessage({ id: d.id, ok: true }); return; }
    const t0 = performance.now(), pv = P.preview(d.spec, { overlap: d.overlap || 'reject' });
    self.postMessage({ id: d.id, pv: JSON.parse(JSON.stringify(pv)), ms: Math.round(performance.now() - t0) });
  } catch (err) { self.postMessage({ id: d.id, error: String((err && err.message) || err) }); }
};
