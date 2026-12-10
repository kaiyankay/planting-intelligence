# Spatial refinement · handoff

Round on top of `cd75301`, branch `feature/spatial-refinement`. Scope: how stages 04 and 05 are drawn and used.
No new function, no change to Phase 03, no model request.

## What changed

1. **04 is an isolated planting workspace, through the existing Layers tree.**
   Composition has its own site visibility (`project.d.layers.compose`, all site rows off until asked) next to the
   page's `S.base`, which 01 / 02 / 05 keep. `DesignUI.siteVis / setSiteVis / siteShown` (`src/design/ui.js`) are the one
   place that decides; `src/project/layers.js` and `src/site/app.js` read them. With no site row shown the ground is quiet
   (`SiteScene.setQuiet`: no site linework, a 5 m / 25 m grid). Hiding is drawing only: terrain, crowns, conditions,
   zones and obstacles still feed solving and checks.
   The stage opens at the working scale (`bench.js`: `workBeds`, `fitWork`), "All beds" fits every bed, a selected bed is
   brought into sight only when it is not (`focusBedSoft`), nothing moves while painting, and the stage keeps its own
   camera across 05 (`_camWork`).
2. **3D community drawing (Tone).** `src/plantgeo/`: bodies are shaded by a smooth form normal with a foliage texture and a
   ragged silhouette instead of facets (`renderer.js`, roles 6 and 7), grasses carry more blades, mounds, mats, shrubs
   and crowns carry scattered leaves (`build.js` `mass(..., cell, leaves)`, `forms.js`). Role 7 never enters the Line
   drawing and never changes the measured height or spread (`finish()` ignores and clamps it). The perspective lens stays
   above the ground and outside the plants (`scene.js` `drawCamera`, `LENS_MIN`, `LENS_EYE`).
3. **Plans.** Shared colour bands and line weights of the Community Plan are quieter (`src/community/drawing.js`: `BAND`,
   edges, shadows); kept project colours are given again once by the new rule (`palette.js` `RULE = 2`), marks and short
   names are kept. Painting shows the way of the brush at once while the bed is set out (`paint.js` trail in `paintBed`,
   `bench.js` `strokeTrail`), a stroke that passed no plant still shows the nearest (`strokeNearest`), and Complete says
   how many plants it adds.
4. **05 is the presentation.** It opens on the whole site with the site layers, fitted clear of the floating controls.
   The bar is Design Tour / Realistic View / Export plus Plan | 3D, Layers, zoom and Fit; the bed row, Display, Plants,
   Full screen, the season key and the standing tour panel are gone (tour controls show while a tour plays). Realistic
   View is three short steps and says it cannot generate. Export is three kinds of further work (2D Drawings, 3D Model,
   Planting Data) holding the existing SVG / CSV / JSON downloads.

## Read-only interfaces added (for checks)

- `GP.design.compose.planGroups(assignmentId)` → the groups the Community Plan draws now, with `instanceIds`.
- `GP.design.compose.drawn()` → the instances the Individual plan layer holds.
Both plans and the 3D drawing are fed by one array (`paint.js` `syncScene` → `layer.set` and `syncRep`).

## Left for the next round (OPUS_NEXT)

Not touched here, on purpose:

- Draft / Ready, confirming values, `validated_input`: `strokeDown` still returns when the brush is not Ready and leaves
  the click path to ask. A drag with a brush that is not Ready is therefore still unanswered until the pointer is released.
- Partial results: the engine's "fill stopped" warning after Complete (seen with Flower-rich on Open Bed) is shown as it
  was; its decision and state are not changed.
- Shared files this round edited that the next round will also meet: `src/compose/bench.js` (stroke, camera),
  `src/compose/brush.js` (stroke bar), `src/compose/paint.js` (ground paint), `src/compose/compose.js` (labels, API),
  `src/overview/overview.js`.

## Known limits

- The first build of the Example in a browser is still slow (engine in the page).
- Frame time was measured as render cost only (about 2–4 ms a frame at bed scale, up to 4,700 plants at the close level
  of detail, 800 × 528 px canvas); a live frame rate on a visible window was not measured.
- Tree crowns are organic but still read as fairly solid masses from far.
- In Plan at "All beds" on a 1024 px window the bed names are cut where beds are narrow.
- 05 no longer offers Line / Tone, perspective or the Individual plan in its bar: the 3D drawing uses the style last
  chosen in 04, and the plan is the Community Plan unless the project had already chosen Individual.
- The old smoke tests were not updated.
