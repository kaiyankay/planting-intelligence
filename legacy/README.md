# legacy/generative-planting — earlier prototype, kept read-only

Snapshot of `kaiyankay/Generative-Planting`, branch `feature/integrated-prototype`, commit
`9b63bd6181933083cd12ba9ea8fc276eaa880351` (MIT, same author), taken with `git archive` on 2026-11-28.

What it is: the Detroit / Oudolf Garden spatial model, the design flow (Define → Structure → Compose →
Explore), the Knowledge workspace and its data, their tools and tests. It is kept so that the earlier
results stay runnable next to the new site model. Phase 01 does not change any file in this folder.

Left out of the snapshot (size, not content): `docs/screenshots/`, PNG mock-ups under `docs/knowledge/`,
`docs/qa/perf/`. Files that the old repository itself kept out of git (private inputs, sources whose
licence was not cleared) were never in the archive.

Run it: open `legacy/generative-planting/index.html` through the preview server
(`python3 -I tools/serve.py`, then http://127.0.0.1:8801/legacy/generative-planting/).
Its own tests: `legacy/generative-planting/tests.html?classic=1` (site components) and
`flow-tests.html` (engine); see `docs/main-mall/HANDOFF.md` for the results recorded in this phase.

Reused in the new code (copied, with a note at the top of each file):
`src/lib/geom.js` ← `src/geom.js`; `tools/lib/cdp.py` ← `tools/knowledge/cdp.py`; `vendor/three` (r186, MIT).
