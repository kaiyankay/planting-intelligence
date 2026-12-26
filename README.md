# Planting Intelligence

Planting Intelligence is an AI-assisted planting design tool that integrates planting knowledge and computational design
methods into a continuous design workflow.

![The UBC Main Mall Example in early summer, in 3D](assets/readme/cover.jpg)

<sub>The UBC Main Mall Example in early summer. Every plant stands where the design placed it, coloured by its own month
records. A still from the project film, drawn from the Example's data.</sub>

Planting design involves repeated iterations between spatial planning and plant selection. Each revision requires
designers to revisit site conditions, plant characteristics, planting relationships and design intentions. Planting
Intelligence explores how knowledge and design tools can work together to reduce repetitive work and support design
exploration.

The tool combines a structured plant database, computational design methods and large language models (LLMs), allowing
designers to access and expand planting knowledge, explore design strategies through natural language, and develop
planting layouts from community to individual plant scale. Demonstrated through a design project at UBC Main Mall in
Vancouver, the workflow extends from site analysis to seasonal visualization and export, so that designers can bring the
results back into their existing design workflows.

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
- **The LLM, optional and local.** The published site has no language model and no key: where a request would go it
  says "AI offline", and every manual and rule-based function works. LLM proposals already recorded in the Example are
  shown as recorded and labelled. The live LLM (Claude, in 03) needs the local backend on your own computer:
  [docs/final-ai/README.md](docs/final-ai/README.md).
- **Method.** The computational approach follows the course material *Generative Planting at Scale* (Thomas Rainer,
  Chris Landau, Xun Liu); what was taken from it and how is in [docs/main-mall/SLIDES_TO_MODEL.md](docs/main-mall/SLIDES_TO_MODEL.md).
  Chapter 03 of the Introduction reviews three existing tools: Vectorworks Landmark, Land Kit and Pollinator Pathmaker.

## Data and sources

**Site** (`data/main-mall/`): UBC Geodata (ODC PDDL 1.0), City of Vancouver LiDAR 2022 (Open Government Licence –
Vancouver), NRCan HRDEM (Open Government Licence – Canada), ECCC climate normals (Open Government Licence – Canada).
UBC's annotated site map was read as a reference and is not redistributed. Sources and processing:
[docs/main-mall/SOURCE_MANIFEST.md](docs/main-mall/SOURCE_MANIFEST.md).

**Plant knowledge** (`data/knowledge/`), five public layers listed in `layers.json`:

- USDA PLANTS characteristics (public domain);
- core traits from openly licensed sources (USDA, GBIF, VASCAN, WCVP, City of Vancouver open data, Wikipedia);
- horticultural research: single facts read plant by plant from extension services, botanic gardens, trial reports and
  nurseries, each with its page and a short locator; no text or image of a source is reproduced;
- English common names (Wikidata, CC0) and photo references linked, not copied, from Wikimedia Commons;
- records for the plants of the worked design cases (2026-12-26): flowering months, evergreen or deciduous, and origin
  in British Columbia, read the same way (a page and a short locator for each; origin from VASCAN, or else from the
  WCVP native range). They are display records: no design check reads them, so a design made before stays current.

Every source and its terms: [docs/knowledge-base/SOURCES.md](docs/knowledge-base/SOURCES.md).

**Not in this repository:** knowledge whose licence is not settled (Great Plant Picks and Grow Green Guide values), the
notes of the designer survey, raw site files (LiDAR, PDFs) and any key. The Tool runs without them and names the
layers it does not have.

**The Example** is the checkpoint `cf_final_main_mall`, unchanged: 11 beds, 1,116.6 m², 4,781 plants, 25 species,
35 placements, 21 mixes, 8 design intentions ([data/examples/ubc-main-mall/](data/examples/ubc-main-mall/README.md)).
Two kinds of records in it come from outside the public knowledge layers:

- *Eutrochium purpureum* and *Verbena bonariensis* come from a supplement loaded only for the Example: 15 facts from the
  NC State Extension and RHS plant pages, read by an LLM agent with a locator for each, then checked against those pages
  by the designer on 2026-12-13. A second file (2026-12-26) gives the same two plants 7 display records: flowering months
  and deciduous foliage from five nursery and RHS pages, read by an LLM agent with a locator that a script found on each
  page, and origin in British Columbia from VASCAN. The designer has not checked these 7.
- The height and spread of *Salvia nemorosa* 'Caradonna' are the designer's own records of the RHS size band
  (0.1–0.5 m): a band, not a measurement. The mixes use it as an operational size.

## Credits and rights

**Planting Intelligence** · Kaiyan Huang · Instructor: Xun Liu · ARCH 540 Studio

© 2026 Kaiyan Huang. The project is open:

- **Code** (`index.html`, `src/`, `tools/`, `tests/`, the build): [MIT License](LICENSE).
- **Text, drawings and design** (the Introduction in `about/`, this README and its cover in `assets/readme/`, `docs/`, the Example design in `data/examples/`):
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

Live LLM: copy `.env.example` to `.env` (git-ignored), add a key, and double-click `tools/ai_backend/start-live-ai.command` (macOS) or run it in a terminal.
It is gated, budgeted and off by default; read [docs/final-ai/README.md](docs/final-ai/README.md) first.

| Path | What |
|---|---|
| `index.html`, `src/`, `assets/`, `vendor/` | the application |
| `data/` | site model (`main-mall/`), plant knowledge (`knowledge/`), the Example (`examples/ubc-main-mall/`) |
| `about/` | the Introduction, served at `/about/` (the earlier address `/presentation/` forwards to it) |
| `tools/` | knowledge-base builders (`kb/`), the site model pipeline (`main_mall/`), the local LLM backend (`ai_backend/`), the Pages build (`release/`), test drivers |
| `tests/` | browser tests; `tests/cases/` holds the Main Mall case the placement tests share |
| `docs/` | the documents listed below |
| `archive/` | earlier work, not part of the Tool: the V4.3 website (`site-v4.3/`, served at `/archive/v4.3/`, with the October 2026 mid-review prototype at `/a2/`) and the Generative Planting prototype (`generative-planting/`, Detroit and the Knowledge workspace; not published) |

| Document | About (most are in Chinese) |
|---|---|
| [Site data sources](docs/main-mall/SOURCE_MANIFEST.md) | where every site record comes from, its licence and processing (linked from the Tool) |
| [Course material in the model](docs/main-mall/SLIDES_TO_MODEL.md) | what the model takes from the course |
| [Plantable-area audit](docs/phase-02/PLANTABLE_AUDIT.md) | how the plantable lawn was checked; with templates for importing conditions (linked from 02) |
| [Zone classification](docs/phase-02-1/CLASSIFICATION_STUDY.md), [workspace states](docs/phase-02-1/UX_STATE_MACHINE.md) | how planting zones are classified; the states of the workspace |
| [Mix format](docs/phase-03-1/MIX_CONTRACT.md), [mix engine](docs/phase-03-1/ENGINE_METHOD.md) | what a planting mix holds; how the engine builds one |
| [Placement notes](docs/phase-04/LANDKIT_NOTES.md) | what the placement engine learned from Land Kit's components |
| [Knowledge sources](docs/knowledge-base/SOURCES.md), [rebuilding the layers](docs/knowledge-base/KNOWLEDGE_HANDOFF.md) | every knowledge source and its terms; how the layers are rebuilt |
| [Live LLM](docs/final-ai/README.md), [LLM setup and gates](docs/phase-02-2/API_SETUP.md) | how to run the optional LLM assistant, its architecture and safeguards, the test with the real model |

## History

Planting Intelligence grew out of earlier versions of the project. The V1–V4.3 knowledge base and platform are in
[planting-db](https://github.com/kaiyankay/planting-db). The Phase 01 model and the Knowledge workspace are kept here as a
read-only snapshot in `archive/generative-planting/`. The development from Phase 01 to release 1.0 is part of this
repository's history.
