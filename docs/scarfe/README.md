# Neville Scarfe Courtyard · a second design case

Branch `feature/scarfe-courtyard`, started from `main` at `ff6f276` (tag `lock/pre-scarfe-2026-12-25`). 2026-12-25.
Not merged, not published.

The application holds two design projects in one build: the finished UBC Main Mall project, unchanged, and a courtyard at
the Neville Scarfe Building. The tool is the same. The application of it is different: Main Mall is eleven beds planted by
mixes; Scarfe is one bed of 30 m² in a courtyard that is already planted, designed plant by plant.

| Read | |
|---|---|
| [CASE_STUDY.md](CASE_STUDY.md) | the design, stage by stage, with the screens |
| [TOOL_ISSUES.md](TOOL_ISSUES.md) | what the tool could not do or did awkwardly; nothing fixed, listed for review |
| [SOURCE_MANIFEST.md](SOURCE_MANIFEST.md) | what in the site model is real, calculated or unknown |

## Open it

```
python3 -I tools/serve.py --port 8831
```

- `http://localhost:8831/?project=scarfe` opens the Scarfe project (published form: `/scarfe/`).
- On a browser with no saved Scarfe project, the Start page lists the three designs of the site. Each opens in 05.
- "Start from a hypothetical brief" on the Start page begins the case from 01 with an empty design.
- `http://localhost:8831/` is the Tool on Main Mall as before; `?project=mainmall` is the Main Mall Example.

Each project keeps its own state in the browser under its own prefix (`gp.space.scarfe::…`), so the two never read each
other's beds, mixes, placements or saved versions.

## The site model

`data/scarfe/` is written by `tools/site/build_site.py` from a site definition (`tools/site/sites/ubc-scarfe-courtyard.json`).
The model is marked **provisional**.

| | |
|---|---|
| Study boundary | 656.9 m², calculated from the building footprint (not an official outline) |
| Plantable ground | 7 pieces, 398.2 m²: five existing beds and two lawns, from the UBC landscape records |
| Existing trees | 102 records in and around the boundary (UBC inventory, mostly measured 2019) |
| Terrain | NRCan HRDEM, LiDAR 2016, 1 m grid |
| Soil, drainage, irrigation, shrub layer | unknown, and shown as unknown |

## The design case

One bed, *Sun glade*, 30.1 m², drawn in the only sunny part of the lawn. Three schemes, each made by hand in the
application and saved with its own controls. They are stored in `data/scarfe/schemes.json`.

| | A · Vine maple | B · White fringetree | C · One flowering currant |
|---|---|---|---|
| Decision changed | | the tree | the shrubs |
| Plants / species | 122 / 11 | 124 / 11 | 151 / 11 |
| Set by hand | 1 vine maple, 3 evergreen huckleberry | 1 white fringetree, 3 evergreen huckleberry | 1 vine maple, 1 red-flowering currant |
| Set by line | 12 fescue in two rows | the same | the same |
| Set by mix | *Under trees*, painted on a patch and filled | the same | the same |
| Tree crown area | 22.3 m² | 18.7 m² | 22.3 m² |
| Bed area under shrubs | 27.9 % | 27.9 % | 16.6 % |
| Months with a plant in flower | 8 of 12 | 8 of 12 | 9 of 12 |
| Species native on record | 6 of 11 | 5 of 11 | 5 of 11 |
| Plants with a confirmed fit | 0 % (soil is unknown) | 0 % | 0 % |
| Estimated cost | unknown (no price records) | unknown | unknown |

Every figure is computed by `src/overview/stats.js` from the placed plants and the knowledge records. All three pass the
placement engine's twelve checks.

The first round's design (four beds, 532 and 545 plants, built by `tools/site/designs/ubc-scarfe-courtyard.design.js`)
is replaced by this case. It is in git at `de86f20`.

## What changed in the application

**In the case-study round: nothing.** The files changed were case data (`data/scarfe/brief.json`,
`data/scarfe/schemes.json`) and these documents.

**On 2026-12-26, two changes Kay asked for** ([TOOL_ISSUES.md](TOOL_ISSUES.md), items 33 and 36):

- An existing tree stated as *Remove* in 01 is taken out of the conditions: it is no longer drawn, crown cover is
  computed without it, its trunk is no longer an obstacle in 04, and sun exposure is computed again in the page for the
  trees that stand. The record keeps the tree; *Retain* puts it back. Generic: a site needs a shade base
  (`tools/site/build_sun_base.py`) for the sun part; a site without one names sun exposure as outdated.
- The condition cells are no longer cut by bands on sloping ground (a drawing fix; Main Mall's vertices are unchanged).

**On 2026-12-26, a precedent for the study** ([TOOL_ISSUES.md](TOOL_ISSUES.md), item 37):

- Dan Pearson's Laurent-Perrier Chatsworth Garden (RHS Chelsea 2015) is a recorded case of the planting system
  *Under trees*, for this project space only (`data/scarfe/knowledge/`). It holds the 9 plants of the published list
  (107 entries, names only) that the knowledge base holds. Generic: a knowledge layer may hold recorded cases, and a
  site may come with layers of its own. The case is named where a candidate explains itself; its plants enter a
  candidate when the designer marks them *Must include*. By itself it changes no candidate, because a plant with a
  regional record is tried before a plant of a case. That rule was not changed.

In the first round, generic functions were added so that a second site could exist at all: the site registry, the
starting brief, single plants in 04, Statistics and Schemes in 05, a page per site in the release build, and one fix to
the row solver. They are listed in [TOOL_ISSUES.md](TOOL_ISSUES.md), part 3, for review.

## Tests

Run on 2026-12-26, all offline, after the changes above.

| | |
|---|---|
| `tests/placement-tests.html` | 59 of 59 |
| `tests/site-tests.html`, `site-tests-data-1.1.html` | 45 of 45, 45 of 45 |
| `tests/design-tests.html` | 42 of 42 |
| `tests/names-tests.html` | 15 of 15 |
| `tests/designer-bias-tests.html` | 13 of 13 |
| `tests/workspace21-tests.html`, `workspace22-tests.html` | 23 of 23, 20 of 20 |
| `tests/sunlive-tests.html` (new: sun exposure after a tree is removed) | 19 of 19 |
| `tests/knowledge-cases-tests.html` (new: a recorded case in a knowledge layer) | 18 of 18 |

Main Mall regression against the published site (`main` at `ff6f276`):

- Main Mall Example: 4,781 plants, the same hash over every plant's id, species, position and radius (`b4df3cd1`); 12 of 12 checks.
- Scarfe, opened from the Start page on a browser with no saved state: A 122 plants, B 124, C 151; 12 of 12 checks each.

No request was made to a language model. The assistant stays offline unless the local backend is started.

## Known limits of the site and its data

1. **No site visit.** The boundary, the surfaces without a record, the shrub layer and the state of the stream are to be
   verified. No site photographs yet.
2. **Soil is unknown**, so the fit of every plant is unknown. One soil observation recorded in 02 would turn this on.
3. **Terrain is coarse** (1 m, 2016). The 2022 LiDAR tile has to be downloaded by hand: the portal refuses scripts.
4. **No price records** in the knowledge base, so cost stays unknown.
5. **Hardiness zone** is not in the model: the sources disagree (8a and 9a).
6. **Environment lattice of 1 m** is coarse for a bed of 30 m².
7. **Wording** still written for Main Mall in a few places: "lawn" for plantable ground, the `mallAxis` field name, the
   `cp.mm.*` examples in the assistant's tool descriptions.
