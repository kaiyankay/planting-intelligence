# UBC Main Mall Example · data

What `https://kaiyankay.github.io/planting-intelligence/example/` opens. The page is the Tool itself (`index.html`, copied by
the build with `<html data-space="mainmall">` and `<base href="../">`); only its starting state differs.

| File | What it is |
|---|---|
| `project.json` | Checkpoint `cf_final_main_mall`, byte copy (sha1 `1caaebb8c9d665d077b5d3a5f1d5f5b93070fb9a`). Made by the product on 2026-12-10 in the Phase 04 continuity round (PI_Demo_Studio/Phase04_Continuity_Final_Capture), from `p04_handoff_start` with the final Phase 03 palette. It holds the seven browser keys the product saves: project, site design (beds, conditions, priorities), mixes and intentions, the designer's knowledge additions, composition (every plant with its position), plan palette. |
| `knowledge/layers.json` | The layer list the Example reads after the public layers. |
| `knowledge/hapa_supplement.layer.json` | The supplement the design was made with (Eutrochium purpureum, Verbena bonariensis; 15 claims). Read from public plant pages by an agent on 2026-12-08; all 15 values checked against those pages by the designer on 2026-12-13 (`review` in the file). Only its title and note changed then: values, claims and revision are those of 2026-12-08, so the knowledge revision still equals the checkpoint's. Loaded only in the Example. |
| `knowledge/case_records.layer.json` | Added 2026-12-26: 7 display records for the same two plants (flowering months from Prairie Moon Nursery, Prairie Nursery, Beth Chatto's and Digging Dog Nursery; deciduous foliage from the RHS; origin in British Columbia from VASCAN). Read by an agent with a locator for each page record, each locator found on its page by `tools/kb/verify_research.py`; not checked by the designer. No design check reads these records, so the knowledge revision still equals the checkpoint's and every plant stays where it was. Rebuilt by `tools/kb/build_case_layer.py`. |

Checked against the checkpoint (not set by hand):

| | |
|---|---|
| Planting beds | 11 (B01–B11, Floral Satoyama-inspired drift geometry, imported from `MainMall_Drift_Beds.geojson`) |
| Bed area | 1,116.6 m² |
| Plants | 4,781 |
| Species | 25 |
| Placements | 35 |
| Mixes | 21 (nine base recipes and their local versions) |
| Design intentions | 8 |

How it is used (`src/project/seed.js`, `registerBase` in `src/project/space.js`): on every opening the checkpoint's keys are
read from this file and become the base of the Example's own space; the browser keeps only what the visitor changes
(`gp.space.mainmall::…`). **Project ▾ → Reset Example** removes those changes. Nothing is recomputed. The designer's own project
(the Tool at `/`) is another space and is never read or written by the Example. Edits to the Example stay in that browser.

To publish a different design: replace `project.json` with another checkpoint of the same format and change `version` in
`SEEDS.mainmall` (`src/project/seed.js`), so browsers that hold the old one are given the new one.
