# Planting Intelligence

A planting design tool built on one real site, UBC Main Mall in Vancouver. A project goes from the existing site to
planting beds, plant mixes, a planting laid out plant by plant, and a review of the design through the year. Every plant
has a position, and every choice can be traced to the record it came from. The designer decides; knowledge, rules and
an optional AI assistant support the decisions.

![The UBC Main Mall Example in early May](assets/demo/main-mall-render-may-1600.jpg)

<sub>The UBC Main Mall Example in early May. A design visualisation, not a photograph of a built planting: only the beds
were generated; every other pixel is the photograph "Main Mall, University of British Columbia, Canada" by Xicotencatl
(Wikimedia Commons, CC BY-SA 4.0). This image is shared under the same licence.</sub>

## Open it

| | |
|---|---|
| **Introduction**: why the tool exists and how it works, in seven chapters | <https://kaiyankay.github.io/planting-intelligence/about/> |
| **UBC Main Mall Example**: the finished design, open to explore and edit | <https://kaiyankay.github.io/planting-intelligence/example/> |
| **The Tool**: start your own design | <https://kaiyankay.github.io/planting-intelligence/> |

It runs entirely in the browser. A project is kept in the visitor's own browser; nothing is uploaded. The Tool and the
Example are the same application: the Example starts with the finished Main Mall design, the Tool starts empty.

## The workflow

| Step | What happens |
|---|---|
| **01 Site Setup** | The real site: buildings, paths, existing trees, terrain, sun and other condition layers, each with what is known about it. |
| **02 Spatial Planning** | Conditions and beds (drawn or imported); planting zones derived from both; a design priority for the whole site or per bed. |
| **03 Planting Strategy** | Design intentions, plant knowledge with its sources, candidates by planting system, editable mixes saved to My Palette. |
| **04 Planting Layout** | Mixes placed on the beds by the placement engine (area, pattern, row): trial, apply, undo, local versions. |
| **05 Design Review** | Plan and axonometric drawings through the year, a plant inspector, exports. In the Example, the Realistic View: the plant references are confirmed, then the render. |

## How it works

- **Knowledge with sources.** Every plant attribute is a claim tied to its source page. Where nothing is known, the Tool
  says so instead of guessing.
- **Rules and an engine.** Candidates come from planting systems and site conditions. The placement engine gives every
  plant coordinates, and the plant schedule is counted from them.
- **The designer decides.** Changes are tried before they are applied, and can be undone.
- **AI, optional and local.** The published site has no model and no key: where a request would go it says
  "AI offline", and every manual and rule-based function works. Model proposals already recorded in the Example are shown
  as recorded and labelled. Live AI (Claude, in 03) needs the local backend on your own computer:
  [docs/final-ai/README.md](docs/final-ai/README.md).
- **Method.** The computational approach follows the course material *Generative Planting at Scale* (Thomas Rainer,
  Chris Landau, Xun Liu); what was taken from it and how is in [docs/main-mall/SLIDES_TO_MODEL.md](docs/main-mall/SLIDES_TO_MODEL.md).
  Chapter 03 of the Introduction reviews three existing tools: Vectorworks Landmark, Land Kit and Pollinator Pathmaker.

## Data and sources

**Site** (`data/main-mall/`): UBC Geodata (ODC PDDL 1.0), City of Vancouver LiDAR 2022 (Open Government Licence –
Vancouver), NRCan HRDEM (Open Government Licence – Canada), ECCC climate normals (Open Government Licence – Canada).
UBC's annotated site map was read as a reference and is not redistributed. Sources and processing:
[docs/main-mall/SOURCE_MANIFEST.md](docs/main-mall/SOURCE_MANIFEST.md).

**Plant knowledge** (`data/knowledge/`), four public layers listed in `layers.json`:

- USDA PLANTS characteristics (public domain);
- core traits from openly licensed sources (USDA, GBIF, VASCAN, WCVP, City of Vancouver open data, Wikipedia);
- horticultural research: single facts read plant by plant from extension services, botanic gardens, trial reports and
  nurseries, each with its page and a short locator; no text or image of a source is reproduced;
- English common names (Wikidata, CC0) and photo references linked, not copied, from Wikimedia Commons.

Every source and its terms: [docs/knowledge-base/SOURCES.md](docs/knowledge-base/SOURCES.md).

**Not in this repository:** knowledge whose licence is not settled (Great Plant Picks and Grow Green Guide values), the
notes of the designer survey, raw site files (LiDAR, PDFs) and any key. The Tool runs without them and names the
layers it does not have.

**The Example** is the checkpoint `cf_final_main_mall`, unchanged: 11 beds, 1,116.6 m², 4,781 plants, 25 species,
35 placements, 21 mixes, 8 design intentions ([data/examples/ubc-main-mall/](data/examples/ubc-main-mall/README.md)).
Two kinds of records in it come from outside the public knowledge layers:

- *Eutrochium purpureum* and *Verbena bonariensis* come from a supplement loaded only for the Example: 15 facts from the
  NC State Extension and RHS plant pages, read by an AI agent with a locator for each, then checked against those pages
  by the designer on 2026-12-13.
- The height and spread of *Salvia nemorosa* 'Caradonna' are the designer's own records of the RHS size band
  (0.1–0.5 m): a band, not a measurement. The mixes use it as an operational size.

## Credits and rights

**Planting Intelligence** · Kaiyan Huang · Instructor: Xun Liu · ARCH 540 Studio

© 2026 Kaiyan Huang. The project is open:

- **Code** (`index.html`, `src/`, `tools/`, `tests/`, the build): [MIT License](LICENSE).
- **Text, drawings and design** (the Introduction in `about/`, this README, `docs/`, the Example design in `data/examples/`):
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): share and adapt them, credit "Kaiyan Huang, Planting Intelligence".

Third-party parts keep their own terms:

| Part | Terms |
|---|---|
| three.js, polygon-clipping (`vendor/`) | MIT |
| Instrument Sans (`assets/fonts/`, `about/fonts/`) | SIL Open Font License 1.1 |
| Main Mall photograph by Xicotencatl and the render made from it (`assets/demo/`) | CC BY-SA 4.0, see [CREDITS.md](assets/demo/CREDITS.md) |
| The three tool pictures in chapter 03 of the Introduction | © their owners; shown for commentary and review with their sources, see [SOURCES.md](about/img/tools/SOURCES.md) |
| Plant knowledge | each source's own terms, recorded with every source in the layer files |
| Site data (`data/main-mall/`) | the terms of the datasets it is made from (UBC Geodata ODC PDDL, City of Vancouver LiDAR OGL-Vancouver, NRCan HRDEM OGL-Canada, ECCC), see [SOURCE_MANIFEST.md](docs/main-mall/SOURCE_MANIFEST.md) |
| The course *Generative Planting at Scale* (Rainer, Landau, Xun Liu), paraphrased in [SLIDES_TO_MODEL.md](docs/main-mall/SLIDES_TO_MODEL.md) | the course material belongs to its authors; the paraphrase is not covered by the licences above |
| `archive/generative-planting/` | MIT |

## For developers

```bash
python3 -I tools/serve.py --port 8801        # the source tree: http://127.0.0.1:8801/  (tests: /tests/*.html)
npm run build                                # the published site, exactly as Pages serves it, in dist/
```

The build (`tools/release/build_site.mjs`) writes the Example to `dist/example/` from `index.html`, adds the
Introduction and the archive, and refuses to finish if a private layer, a `.env` file or a key-like string would be
published. Serve `dist/` under a folder named `planting-intelligence/` to reproduce the public paths. A push to `main`
runs `.github/workflows/deploy-pages.yml` (`npm ci && npm run build`); `release.json` on the site names the live commit.

Browser storage: the Tool keeps its project under `pi::…`, the Example only the visitor's changes under
`gp.space.mainmall::…` (Project ▾ → Reset Example discards them). All sites on kaiyankay.github.io share one storage.

Live AI: copy `.env.example` to `.env` (git-ignored), add a key, and double-click `tools/ai_backend/start-live-ai.command` (macOS) or run it in a terminal.
It is gated, budgeted and off by default; read [docs/final-ai/README.md](docs/final-ai/README.md) first.

| Path | What |
|---|---|
| `index.html`, `src/`, `assets/`, `vendor/` | the application |
| `data/` | site model (`main-mall/`), plant knowledge (`knowledge/`), the Example (`examples/ubc-main-mall/`) |
| `about/` | the Introduction, served at `/about/` (the earlier address `/presentation/` forwards to it) |
| `tools/` | knowledge-base builders (`kb/`), the site model pipeline (`main_mall/`), the local AI backend (`ai_backend/`), the Pages build (`release/`), test drivers |
| `tests/` | browser tests; `tests/cases/` holds the Main Mall case the placement tests share |
| `docs/` | the documents listed below |
| `archive/` | earlier work, not part of the Tool: the V4.3 website (`site-v4.3/`, served at `/archive/v4.3/`, with the October 2026 mid-review prototype at `/a2/`) and the Generative Planting prototype (`generative-planting/`, Detroit and the Knowledge workspace; not published) |

| Document | About (most are in Chinese) |
|---|---|
| [main-mall/SOURCE_MANIFEST.md](docs/main-mall/SOURCE_MANIFEST.md) | site data: sources, licences, processing (linked from the Tool) |
| [main-mall/SLIDES_TO_MODEL.md](docs/main-mall/SLIDES_TO_MODEL.md) | the course material and what the model takes from it |
| [phase-02/PLANTABLE_AUDIT.md](docs/phase-02/PLANTABLE_AUDIT.md), `phase-02/templates/` | the plantable-area audit; templates for importing conditions (linked from 02) |
| [phase-02-1/CLASSIFICATION_STUDY.md](docs/phase-02-1/CLASSIFICATION_STUDY.md), [UX_STATE_MACHINE.md](docs/phase-02-1/UX_STATE_MACHINE.md) | how planting zones are classified; the states of the workspace |
| [phase-02-2/API_SETUP.md](docs/phase-02-2/API_SETUP.md) | local AI configuration and its gates |
| [phase-03-1/MIX_CONTRACT.md](docs/phase-03-1/MIX_CONTRACT.md), [ENGINE_METHOD.md](docs/phase-03-1/ENGINE_METHOD.md) | the mix format and the method of the mix engine |
| [phase-04/LANDKIT_NOTES.md](docs/phase-04/LANDKIT_NOTES.md) | what the placement engine learned from Land Kit's components |
| [knowledge-base/SOURCES.md](docs/knowledge-base/SOURCES.md), [KNOWLEDGE_HANDOFF.md](docs/knowledge-base/KNOWLEDGE_HANDOFF.md) | knowledge sources and their terms; how the layers are rebuilt |
| [final-ai/](docs/final-ai/README.md) | Live AI: how to run it, architecture, the test with the real model |

## History

The V1–V4.3 knowledge base and platform are kept in [planting-db](https://github.com/kaiyankay/planting-db). The Phase 01
model and the Knowledge workspace (the former Generative-Planting repository) are kept here as a read-only snapshot in
`archive/generative-planting/`. Development from Phase 01 to release 1.0 ran in a separate repository,
Generative-Planting-Dev: its full history is part of this repository's `main`, and its stable checkpoints are tags under
`dev/`. Both of those repositories, and the V5 trial repository, were removed on 2026-12-13, together with the process
documents of each phase that were no longer needed; those documents remain in the git history.
