// Phase 03 · the Planting Sample set out off the page's own thread. The same solveSample (src/community/sample.js), the same
// seed and so the same result as a call on the page: only the waiting is moved, so Discover stays usable while the samples of
// its cards are solved one after another. In: { key, mix, opts } · out: { key, S } (S as solveSample returns it).
import { solveSample } from './sample.js';

self.onmessage = (e) => {
  const { key, mix, opts } = e.data || {}; let S;
  try { S = solveSample(mix, opts || {}); } catch (err) { S = { ok: false, kind: (opts && opts.kind) || null, code: 'SOLVE', blockers: [String((err && err.message) || err)], plants: [] }; }
  try { self.postMessage({ key, S }); } catch { self.postMessage({ key, S: JSON.parse(JSON.stringify(S)) }); }
};
