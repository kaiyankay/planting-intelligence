# Development history (the README of Generative-Planting-Dev until release 1.0)

> Kept as it was written during development. Branch and preview names below are historical: the product is now released from this repository, see the README at the root.

In review: **R3.1 workflow integration** on the branch `feature/r3-1-workflow-integration`: one project through Intro, 01 Site Setup, 02 Spatial Design, 03 Intention & Mix, 04 Composition and 05 Overview. What is done, partial and open: [docs/r3-1/IMPLEMENTATION_STATUS.md](docs/r3-1/IMPLEMENTATION_STATUS.md). No model is called by this round; the stable tag below is unchanged.

Latest: **Final AI Integration**, tag `final-ai-integration-stable` on the public branch `release/phase-04-engine-public`. Stage 03 works with Claude through the local server (`tools/ai_backend`), behind two gates and a persistent budget; it was accepted with the real model on 2026-12-01 (five design experiments, 47 requests). Start on your own computer: `Start Planting Intelligence (Live AI).command`. Read [docs/final-ai/README.md](docs/final-ai/README.md), [ARCHITECTURE.md](docs/final-ai/ARCHITECTURE.md), [LIVE_TEST_REPORT.md](docs/final-ai/LIVE_TEST_REPORT.md). The public page has no server and no key: it stays offline, with every manual function and the labelled examples.

Frozen: **Phase 04 · Composition**, tag `phase-04-composition-stable-r2` on the public branch `release/phase-04-engine-public` (development preview at <https://kaiyankay.github.io/Generative-Planting-Dev/>; not merged into `main`). Saved mixes of stage 03 are painted onto the real beds of stage 02 and placed by the Placement Engine of this page: every plant has coordinates, and the schedule is counted from them. A trial placement is kept apart from the committed design; how an area fill ended (capacity, or early because of the conditions) is reported from its result. No model is connected and no API is enabled. Notes, tests and open decisions: [docs/phase-04/README.md](docs/phase-04/README.md); test records: [docs/phase-04/qa/](docs/phase-04/qa/). Earlier tags `phase-04-composition-stable` and `-r1` are kept.

Latest: **Phase 03 · Final visual implementation** of the stage *03 Intention & Mix* (public branch `release/phase-03-2-public`; development preview at <https://kaiyankay.github.io/Generative-Planting-Dev/?step=mix>, not merged, not tagged). The stage is drawn as the confirmed visual prototype's page: a top bar and step tabs (Intention, Discover, Customize, My Palette), the real site under the question on Intention, and full pages for the rest, with a Section study and a Plan swatch of every mix from six reusable plant forms (`src/mixui/forms.js`, sheet at `lab/plant-forms.html`). Everything shown comes from the engine, the knowledge and the Spatial Design output; no model is connected and the examples are hand-authored and labelled. Notes, the eight screens and open issues: [docs/phase-03-2/FINAL_VISUAL.md](docs/phase-03-2/FINAL_VISUAL.md); pictures: [docs/phase-03-2/review/](docs/phase-03-2/review/). The round before it: [docs/phase-03-2/REFINEMENT.md](docs/phase-03-2/REFINEMENT.md).

Current milestone: **Phase 02.2 — Contextual Spatial Workspace & AI-ready Interaction (offline)**, display name *Planting Intelligence* (branch `feature/phase-02-2-claude-integration`, built on `feature/phase-02-1-workspace` @ `d29d00c`; not merged, not tagged, awaiting review).
Phase 02.2 regroups the same page: project stages on top (01 Site Setup, 02 Spatial Design; 03 and 04 are named as planned), two editing modes inside Spatial Design (Conditions, Beds), manual Tools on the left, an interactive Inspector on the right, and one command bar at the bottom that carries the context of whatever was clicked. The overlay is derived automatically and shown as an optional Planting Zones view of Beds. A local, gated backend and a proposal session for Claude are prepared and tested offline with labelled fixtures; **no request to any model has been made, and none is made by the page or the server as shipped** (`AI_LIVE_ENABLED=false`).

| Read (Phase 02.2) | For |
|---|---|
| [docs/phase-02-2/HANDOFF.md](docs/phase-02-2/HANDOFF.md) | what changed, how to use it, limits, decisions awaiting review |
| [docs/phase-02-2/SPATIAL_DESIGN_OUTPUT.md](docs/phase-02-2/SPATIAL_DESIGN_OUTPUT.md) | the versioned data contract handed to Phase 03 |
| [docs/phase-02-2/API_SETUP.md](docs/phase-02-2/API_SETUP.md) | the local AI configuration, the two gates, how it would be switched on later |
| [docs/phase-02-2/AI_ARCHITECTURE.md](docs/phase-02-2/AI_ARCHITECTURE.md) | shared context, tools, the turn protocol, proposal rules |
| [docs/phase-02-2/UX_STATE_MACHINE.md](docs/phase-02-2/UX_STATE_MACHINE.md) | two-level workflow, the four places on screen, states of the command bar |
| [docs/phase-02-2/CLASSIFICATION.md](docs/phase-02-2/CLASSIFICATION.md) | why the default reads "Habitat · Light + canopy" |
| [docs/phase-02-2/TEST_REPORT.md](docs/phase-02-2/TEST_REPORT.md), [VISUAL_QA.md](docs/phase-02-2/VISUAL_QA.md) | offline tests, zero-request evidence, the design review and its fixes |

Previous milestone: **Phase 02.1 — Intelligent Spatial Design Workspace** (branch `feature/phase-02-1-workspace`, built on `feature/phase-02-spatial-overlay` @ `c75b87c`; not merged, not tagged, awaiting review).
Phase 02.1 keeps the model, the linework and the floating panels and changes how the workspace is used: any physical lawn or several can be selected (the selection is a focus, never a clipping limit), classes combine conditions (Light / Habitat / Spatial), the camera fits its target into the part of the window no panel covers, panels show what the current action needs, ordinary drawing always makes a new bed, users can define their own condition fields, and two reserved "Describe" entries state honestly that no language model is connected (**LLM live integration: not implemented, API pending**).

| Read (Phase 02.1) | For |
|---|---|
| [docs/phase-02-1/HANDOFF.md](docs/phase-02-1/HANDOFF.md) | what changed, how to use it, limits, decisions awaiting review |
| [docs/phase-02-1/CLASSIFICATION_STUDY.md](docs/phase-02-1/CLASSIFICATION_STUDY.md) | rule-based classes against k-means on the real cells |
| [docs/phase-02-1/UX_STATE_MACHINE.md](docs/phase-02-1/UX_STATE_MACHINE.md) | modes, transitions, camera rules, when a shape is committed or asked about |
| [docs/phase-02-1/DATA_CONTRACT.md](docs/phase-02-1/DATA_CONTRACT.md) | additions to the design context: schemes, custom fields, working area, lawns |
| [docs/phase-02-1/AI_INTEGRATION_HANDOFF.md](docs/phase-02-1/AI_INTEGRATION_HANDOFF.md) | the reserved Claude connection: what exists, what to do when API access arrives |
| [docs/phase-02-1/TEST_REPORT.md](docs/phase-02-1/TEST_REPORT.md) · [VISUAL_QA.md](docs/phase-02-1/VISUAL_QA.md) | tests, the reproduced drawing problem, screenshots and recordings |
| [docs/phase-02-1/METHOD_AND_SOURCES.md](docs/phase-02-1/METHOD_AND_SOURCES.md) | sources and methods of this round |

Previous milestone: **Phase 02 — UBC Main Mall Sections 3–5 / Spatial Design & Environmental Overlay** (branch `feature/phase-02-spatial-overlay`, built on the Phase 01 stable version `phase-01-stable-r2`).

One site, one canvas. Phase 01 is a true-scale, rotatable, layered and queryable model of the existing site: real geometry
from UBC open data and LiDAR, seven environmental layers with units, sources and explicit "unknown", and three views
(Axo, Plan, Section) in an architectural linework style. Phase 02 adds a four-step workflow on the same page:

- **Conditions** — the 1 m environmental cells of the lawns and a rule that names groups of like cells (01, 02, …); add what you know about the soil for an extent or a drawn area, or import it; an opt-in demo scenario
- **Beds** — draw planting beds as your own vector shapes: whole lawn, polygon, freehand, brush, erase, split, corners
- **Overlay** — each bed cut by environmental class into numbered parts with real areas; export the design context as JSON

The environmental classes are computed; the beds are drawn by the designer; the overlay is derived from both and changes neither.

Site data versions: the page reads **site data 1.1** (`data/main-mall/v1.1/`), in which the plantable framework is every central lawn panel whole, up to its paving edge.
Site data 1.0 (`data/main-mall/`, the Phase 01 record) is unchanged and opens with `?data=1.0`; it left 43.8 m² of lawn out at the section seams ([audit](docs/phase-02/PLANTABLE_AUDIT.md)).

```
python3 -I tools/serve.py --port 8801      # then open http://127.0.0.1:8801/
```

**Development preview** (GitHub Pages, branch `gh-pages`): https://kaiyankay.github.io/Generative-Planting-Dev/
It shows one commit of a development branch; `preview.json` at that address names the branch and commit.
It is not a release and `main` is not involved. To update it after a push:

```
tools/deploy_preview.sh                    # publishes HEAD of the current branch (must already be pushed)
```

| Read (Phase 02) | For |
|---|---|
| [docs/phase-02/HANDOFF.md](docs/phase-02/HANDOFF.md) | what was delivered, the full operating sequence, limits, the interface for Phase 03 |
| [docs/phase-02/PLANTABLE_AUDIT.md](docs/phase-02/PLANTABLE_AUDIT.md) | audit of the plantable framework: 43.8 m² of lawn dropped at the section seams in site data 1.0, the cause, true-geometry figures, site data 1.1 |
| [docs/phase-02/DATA_CONTRACT.md](docs/phase-02/DATA_CONTRACT.md) | cells, classes, scenarios, beds, overlay, the design-context file |
| [docs/phase-02/METHOD_AND_SOURCES.md](docs/phase-02/METHOD_AND_SOURCES.md) | slide pages and public sources against what was built; libraries and licences |
| [docs/phase-02/TEST_REPORT.md](docs/phase-02/TEST_REPORT.md) | what the tests check and their results, Phase 01 regression included |
| [docs/phase-02/VISUAL_QA.md](docs/phase-02/VISUAL_QA.md) | screenshot index, what was changed after looking at them |
| [docs/phase-02/PHASE_02_AGENT_BRIEF.md](docs/phase-02/PHASE_02_AGENT_BRIEF.md) | the brief this phase executed |

![Overlay of Section 4](docs/phase-02/qa/shots/1440/12-overlay-section-4.png)

| Read (Phase 01) | For |
|---|---|
| [docs/main-mall/HANDOFF.md](docs/main-mall/HANDOFF.md) | what was delivered, how to run it, coverage, gaps, Phase 02 interface |
| [docs/main-mall/LAYER_SPEC.md](docs/main-mall/LAYER_SPEC.md) | layers, units, evidence, the query contract |
| [docs/main-mall/SOURCE_MANIFEST.md](docs/main-mall/SOURCE_MANIFEST.md) | data sources, licences, CRS, processing, missing data |
| [docs/main-mall/SLIDES_TO_MODEL.md](docs/main-mall/SLIDES_TO_MODEL.md) | how the course slides map to this model |
| [docs/main-mall/HAIRLINE_ADAPTATION.md](docs/main-mall/HAIRLINE_ADAPTATION.md) | which Hairline rules were adopted, adapted or left out |
| [docs/main-mall/VISUAL_QA.md](docs/main-mall/VISUAL_QA.md) | A/B rendering trial, before / after, screenshot index |
| [docs/main-mall/TEST_REPORT.md](docs/main-mall/TEST_REPORT.md) | what the tests check and their results |
| [docs/phase-01/PHASE_01_AGENT_BRIEF.md](docs/phase-01/PHASE_01_AGENT_BRIEF.md) | the brief this phase executed |

![Default axonometric view](docs/main-mall/qa/axo-default.png)

## Roadmap

1. Environmental Site Model (done, `phase-01-stable-r2`)
2. Environmental Classification / Planting Bed Overlay (this phase)
3. Design Intention / Living Knowledge / LLM
4. Adaptive Planting Mix / Arrangement / Evaluation

Not in this phase: plant database, knowledge extraction, plant selection, planting mix. No language model is connected;
the bed tools are published as a tool contract (`GP.design.tools`) for Phase 03.

## Notes

- `legacy/generative-planting/` is a read-only snapshot of the earlier prototype (Detroit / Oudolf model, Knowledge workspace), see [legacy/README.md](legacy/README.md). The old repository https://github.com/kaiyankay/Generative-Planting is untouched.
- Private course slides, the user's reference screenshots and raw downloads stay local (`private-inputs/`, gitignored). Only assets whose licence allows it are committed: UBC geospatial open data (ODC PDDL 1.0), City of Vancouver LiDAR 2022 as derived rasters and heights, not the point cloud (Open Government Licence – Vancouver), NRCan HRDEM and ECCC climate normals (Open Government Licence – Canada), three.js (MIT), polygon-clipping with splaytree (MIT) and robust-predicates (Unlicense).
- Licence: the earlier work in `legacy/generative-planting/` is MIT (its `LICENSE` is included). No licence file has been added for the new Phase 01 and Phase 02 code yet; that is the owner's decision.
