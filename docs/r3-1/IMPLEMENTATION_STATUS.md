# R3.1 workflow integration · implementation status

Written 2026-12-03, second pass the same day (the 03 and 04 flows driven and fixed). Contract: `PI_R3_1_Agent_Handoff/IMPLEMENTATION_CONTRACT.md` (frozen 2026-12-02), reference
`planting_intelligence_review_R3_1.html` (used for workflow and interaction only; it is not deployed).

| | |
|---|---|
| Base | `8bc10bb` = tag `final-ai-integration-stable` = head of `release/phase-04-engine-public` (untouched) |
| Branch | `feature/r3-1-workflow-integration` (pushed; not merged into `main`) |
| Live | https://kaiyankay.github.io/Generative-Planting-Dev/ · commit in `preview.json` |
| Model calls | 0. The usage ledger still reads 47 requests, last written 2026-12-01; it was not reset or touched |

## Reused, adapted, added

- **Reused as they are**: site model and scene (`src/site/model.js`, `scene.js`, `data/main-mall/v1.1`), design workspace
  and its tools (`src/design/workspace.js`, `beds.js`, `cells.js`), knowledge and mix engine, six plant forms
  (`src/mixui/forms.js`), placement solver, the AI provider, tool review, budget ledger and gates (all offline).
- **Adapted**: `src/design/ui.js`, `panels.js`, `inspector.js`, `aibar.js`, `camera.js`, `src/site/app.js` (stages, modes,
  Layers tree, raw condition layers); `src/mix/*` and `src/place/*` (placement kind on the assignment, palette 0.4.0,
  Composition file 1.1.0, both read the older versions); `src/mixui/mixui.js`; `src/compose/compose.js`, `paint.js`,
  `readiness.js`.
- **Added**: `src/project/` (`project.js` one project store, `flow.js` six stages, `layers.js` the Layers tree,
  `conditions.js`, `spatial.js`, `sitesetup.js`, `project.css`), `src/intro/`, `src/overview/`, `src/compose/workbench.js`,
  `src/mixui/r31.js`, `assets/demo/` (photograph, CC BY-SA 4.0, see `CREDITS.md`), `tools/r3_1/smoke.py`.

## Done / partial / not done

| Stage | State | What |
|---|---|---|
| Shell | done | Six stages in every top bar; one project (entry, words, attachments, site statements, layer state, Overview state, asset confirmations) saved in the browser; reload returns to the stage |
| Intro | done | Words + Site photo / Reference image / Drawing file; Main Mall Demo, Import a site, Create a site; offline Interpret saves the context and says nothing was interpreted; demo photo local, only on the Demo card until the demo is chosen |
| Intro | partial | Import a site stages files (named, kept as references) and opens the demo model, and says so. Create a site is marked not available |
| 01 | done | Layers tree left, model centre, Plan / Axo (no Section mode), Import / input as one sheet, object Inspector with Geometry / Properties / Source, short assembly of the demo model |
| 01 | partial | Properties are statements per layer plus design status per tree. Geometry is not editable. A statement that outdates an analysis marks it as outdated in 01 and 02; nothing is recomputed |
| 02 | done | Conditions / Beds / Zones as three peer modes on one canvas; Individual conditions and Derived classifications as two groups; raw layers with unit, areas, source, unknown hatched; bed tools as one grouped floating row; Zones read only with related beds; Clear beds keeps Conditions and can be undone; a picked bed is fitted into the free canvas |
| 02 | partial | Curve tool and recognition from a photo are marked not available. Raw layers are drawn on the 1 m cells of the plantable areas |
| 03 | done | Four optional planting systems on the existing Rainer roles, scope as buttons, Discover and Customize with Plan + Form, relations labelled source record / inference / design intent, My Palette grouped by planting system with Compare, no Group-by dropdown, no forced Area / Pattern / Row |
| 03 | done (2nd pass) | Driven end to end: Add / Remove / Replace in the member list, the open required role said before applying ("Apply anyway"), one review with Apply / Save both / Discard / Undo / Redo / History, a planting system composed by hand when the rules find no draft, a mix saved with no placement kind. Fixed: the review named the member id instead of the plant; a hand-made mix now records its system instead of guessing it from role names |
| 03 | partial | The plant search finds names only (no search by trait). A hand-made mix gets its roles per plant in the hand form; a role left open is said, not blocked |
| 04 | done | One workbench: Layers tree + My Palette left, grouped floating tools, contextual inspector, offline command bar. Kind chosen in hand, per-mix readiness from the engine (`P.can`), spacing from the lattice, row from the line; functional layers from mix roles with hide (display only) and lock; trial apart from the committed result |
| 04 | done (2nd pass) | Driven end to end: Erase, Trim and Move (each one step, one Undo), History, issue counts on the beds from far and the bed's own summary when zoomed in, the Original / Trial strip for a re-set area and for a trial placement, "State the derived values here" committing a trial without changing the mix, a local variant (new mix beside its source, edited in 03, placed on the local area only). Fixed: the variant read under its source's name in Composition; a committed placement kept its trial flag |
| 04 | partial | "Local area…" (re-set a drawn part of a fill) was driven only as far as drawing; its Finish and preview were not checked. Move finds no free position in a dense fill and says why. `tools/phase04/e2e.py` (the earlier journey) was not updated or run |
| 05 | done | Opens on the last bed with committed plants, Whole site and other beds, Plan / Axo / Realistic (morphology preview, said not to be photoreal), plant panel, read-only Layers, January to December with the same instances, asset confirmation, one Export in three classes from committed results only |
| 05 | partial | GLB and DXF are shown as not available. Realistic is a web preview with the six forms; model matching by a language model is shown as not enabled. Photo attach / remove is checked (only the name is kept). Fullscreen and the print window need a real click and were not exercised |
| Out of scope | not done | Reading CAD / Rhino / Vectorworks into a site model, photo registration, real model calls, 3D asset libraries, format conversion (contract section 7.4) |

## Verification run (no pictures)

- `python3 -I tools/r3_1/smoke.py`: 42 / 42 locally (Intro 6, 01 4, 02 6, 03 6, 04 11, 05 5, project 3, api 1).
  The same script runs against the published page with `GP_URL=<url>`.
- `tools/phase04/run_tests.py --no-write`: 50 / 50 at the engine commit (the second pass changed no engine file), with gate K (kind on the assignment, a mix without a
  pattern, `NO_KIND`, older palettes and Composition files still read).
- Earlier suites on this branch: site 45 / 45, design 42 / 42, Phase 02.1 23 / 23, Phase 02.2 20 / 20.
- Not run: `tools/phase02*/e2e.py`, `tools/phase03_2/e2e.py`, `tools/phase04/e2e.py`, `tools/final_ai/*` (their page
  selectors predate R3.1), the offline backend suite, any live path.
- Public copy: `tools/phase03_2/public_release.py scan` finds no private record, sentence or value in the 48 changed
  text files; it flags `assets/demo/ubc-main-mall.jpg` because it cannot read pictures (the file is the credited
  CC BY-SA 4.0 photograph). No key and no `.env` is tracked; `tools/deploy_preview.sh` checks again.

## Blockers and next step

- Blocker met in the first pass: the organisation's monthly usage limit ended the 03 and 04 workers early. The second
  pass drove both stages in one browser session and fixed what broke (four small defects, listed above).
- Next: Kay's design review on the live page; then "Local area…" Finish / preview, and the earlier e2e drivers
  updated to the R3.1 page before any merge.

## Corrective round · 2026-12-03 (R3.1 Corrective Handoff Package)

Same branch, on top of `3cfe945`. Frontend re-ordered to the confirmed HTML; engines, site model and knowledge unchanged
(no file under `src/place` or `src/mix` changed). Product model calls: 0; ledger untouched (47).

Driven by hand in the browser at 1536 × 770 from an emptied browser store (new visitor), by ordinary clicks only:

| Gate | Result | Path that was clicked |
|---|---|---|
| G0 shell | pass | One top bar (brand, six stages, AI offline) on Intro, 01, 02, 03, 04, 05 |
| G1 Intro / 01 | pass | Intro single column → Main Mall → 01; a click selects ground, a tree only with its layer chosen; hiding the layer clears the Inspector; no resident chat; one "Spatial Design →" |
| G2 02 | pass | Conditions (derived classifications first, Custom opens the rule editor) → Beds (Polygon drawn on Lawn 03; Presets island / cluster / edge bands; toolbar clear of both columns at 1536 and 1280) → Zones (scope chips, share bar, class picked, map highlight) → "Use as design scope →" arrives in 03 as "Bed A · class 03" |
| G2 02 | partial | Import shape was driven with a scripted file (the pane has no native file dialog): CRS question, out-of-range refusal, dashed preview, overlap refused per outline, "Add 1 bed", Undo. Not clicked through a real file dialog |
| G3 03 | pass | Planting system → Discover (8 proposals for the scope) → Strategy detail → Customize → Add plant (Blanketflower as Emergents, Original / Trial) → Save & apply → My Palette |
| G4 04 | pass | Pick the mix → click the bed → one page of recorded values → Accept and plant: 176 plants on the drawn bed. Local area: scope select → four corners → Finish and plant → values → Replace → 28 plants inside, Undo back, History |
| G5 05 | pass | Opens on the planted bed; Plan / Axo / Realistic; play Jul → Oct; plant Inspector; Export lists the same committed design; reload keeps bed, plants, view and month |
| G6 AI | pass | No request sent; provider, review, ledger and gates as they were |

Real limits, shown in the product as such: Create a site is not available; Import a site keeps CAD files as references;
an offline example whose plants have no recorded spread (e.g. Grass matrix) asks for the designer's own value or a
replacement before it can be planted; True Meadow and Matrix Based have no rule draft; trait matching uses the profiled
plants only; an Under Trees mix on sunny ground stops early and says so; Pattern takes its grid from the largest plant
(sparse, adjustable in the Inspector); GLB and DXF export are not available.

Not run in this round: `tools/r3_1/smoke.py` (its selectors predate this round; not updated), the earlier e2e drivers,
`tools/phase04/run_tests.py` (headless Chrome did not start here; no engine file changed), 1280 × 800 beyond the 02 toolbar,
drag-and-drop planting, lock, Row on a drawn line.

## Design & interaction refinement · 2026-12-03 (third pass)

Contract: `docs/r3-1/REFINEMENT.md`. Project skill: `.claude/skills/planting-intelligence/SKILL.md` (`CLAUDE.md` points to
both). Model calls in this pass: 0; the usage ledger was not touched. Engines, provider, schemas, review, budget and gates are
unchanged. Checked by hand in the browser at 1536×770 and 1280×800; the automated smoke was not re-run and is out of date.

| Stage | State | What changed |
|---|---|---|
| Intro | done | Three equal entries; a saved project is offered as Continue; Main Mall on a saved project asks before it clears beds, mixes and placements (personal plant knowledge is kept); the demo photograph is no longer shown or attached |
| 01 | done | The existing site only: no designed bed, label or overlay is drawn; the point inspector leads with what the surface is |
| 02 | done | Zones = the chosen classification cut by the beds; Design Priority (Habitat, Light, Spatial, Custom) redraws the same beds with their real intersections; a class across beds is a scope that reaches 03 and 04 |
| 03 Discover | done | The four strategies open their own results; a strategy the records cannot fill is shown as its roles with what is missing; Strategy Detail carries the plan, the form and a trace from site, priority and intention through system and roles to plants, each node opening its real records |
| 03 Customize | done | One screen: plan, form, composition, calendar, relation graph and the knowledge of the selected plant; missing records with Find information (offline: said so), Recommend replacement and Enter my value; a change is shown as Original / Trial with what moves before it is saved |
| 04 | done | An empty point of a pattern or a gap of a row can be clicked on the plan or opened from the inspector: the plan zooms to it, the engine's reason is given and the valid next steps are offered; an area fill that ended short of its mix says so up front; trials stay Original / Trial with Apply, Discard and Undo |
| 05 | done | Looking at one bed leaves existing trees, buildings and contours out of that view and lets the other beds step back; Site context or Whole site brings them back; counts and exports are the committed design |

Limits: an area fill reports areas, not positions, so it has no clickable marks; "Leave it as a gap" records nothing (the
position stays counted as empty); Find information needs a connected model and says so when there is none; drag and drop of a
mix was not re-checked in this pass; the Composition camera fits a wide set of beds into the strip under the left panel.

