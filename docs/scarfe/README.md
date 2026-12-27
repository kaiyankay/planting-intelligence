# Neville Scarfe Courtyard · a second design case

Branch `feature/scarfe-courtyard`, started from `main` at `ff6f276` (tag `lock/pre-scarfe-2026-12-25`). Last worked on
2026-12-26. Not merged, not published.

The application holds two design projects in one build: the finished UBC Main Mall project, unchanged, and a courtyard at
the Neville Scarfe Building. The tool is the same. The application of it is different. Main Mall is open lawn: the beds
are drawn first, from a precedent, and then planted. Scarfe is a small garden that is already laid out: the five existing
beds are taken as they are, and the design is what is planted in them.

| Read | |
|---|---|
| *The example*, below | the design the site comes with, step by step |
| [CASE_STUDY.md](CASE_STUDY.md) | the earlier round (one new bed of 30 m², three schemes), kept as a record |
| [TOOL_ISSUES.md](TOOL_ISSUES.md) | what the tool could not do or did awkwardly; nothing fixed, listed for review |
| [SOURCE_MANIFEST.md](SOURCE_MANIFEST.md) | what in the site model is real, calculated or unknown |

## Open it

```
python3 -I tools/serve.py --port 8831
```

- The Start page shows three ways in: *Import a site*, *Choose a site*, *Open an example*. The first two are for a
  site of the designer's own. Main Mall and Scarfe are the examples of the build.
- *Open an example* shows a picture of each finished design. The Scarfe picture opens the example at 05 Design Review,
  and every step before it can be opened and changed (`?project=scarfe-example`; published form `/scarfe-example/`).
  The Main Mall picture opens the UBC Main Mall Example (`?project=mainmall`; published `/example/`).
- Under each picture, *Start empty on this site* starts an empty project on that site: for Scarfe
  `?project=scarfe` (published `/scarfe/`), where "Start from a hypothetical brief" fills in the brief of this study.

![The Start page: three ways in](screenshots/example/00_start_three_ways_in.jpg)

![Open an example: the two finished designs of the build](screenshots/example/00_start_open_an_example.jpg)

Each project keeps its own state in the browser under its own prefix (`gp.space.scarfe::…`,
`gp.space.scarfe-example::…`), so an example, a project started on the same site and the Tool never read each other's
beds, mixes, placements or saved versions. An example is read from its file on every opening; the browser keeps only
what the visitor changed in it, and *Project › Reset Example* removes that.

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

## The example

One design, made in the application with its own functions and saved with its own controls. It is stored in
`data/scarfe/schemes.json` and written down as a script in `tools/site/designs/scarfe-example.design.js`, which makes
it again from an empty project. The garden stands in for a household garden: small, already laid out, already under trees.

**01 Site Setup.** The site as recorded: 102 existing trees, the stream, the paths, seven pieces of plantable ground.
Every tree stands. The brief is hypothetical and says so; its three conditions are assumptions.

**02 Spatial Planning.** Nothing is drawn. The five existing beds are taken whole (214.7 m²); both lawns stay lawn.
The zones are read by the *Spatial* priority, which splits a bed by two things: beside a path or not, under a crown or
not. Beds A and B, the two along the stream, each fall into two zones. That is where each theme goes.

| Zone class | Where | Area | Theme |
|---|---|---|---|
| Path ≥ 1 m · Under crown | beds A and B | 78.9 m² | Woodland floor |
| Path < 1 m · Under crown | bed D | 22.6 m² | Woodland floor (the whole bed, 28.3 m²) |
| Path ≥ 1 m · Open sky | beds A and B | 69.9 m² | Stream edge |
| Path < 1 m · Open sky | beds C and E | 37.6 m² | Flower |

![The zones of the five beds, read by the Spatial priority](screenshots/example/02_zones_spatial_priority.jpg)

**03 Planting Strategy.** A theme is one recipe. The precedent is Dan Pearson's Laurent-Perrier Chatsworth Garden
(RHS Chelsea 2015): the nine plants of its published list that the knowledge base holds. Each recipe goes through the
same loop: it is made, the tool reads it against the ground it is meant for (*Site fit*), and a plant known not to fit
more than half of that ground is replaced from the list the tool offers.

| Recipe | How it was made | What the check found | Replaced by (the designer's rule) |
|---|---|---|---|
| Woodland floor, after Dan Pearson | *Methods* › Under Trees, with the nine plants marked *Must include*. The preset placed four (Brunnera macrophylla, Dryopteris filix-mas, Luzula sylvatica, Zizia aurea), added two evergreens of its own (Berberis nervosa, Taxus canadensis) and named the five it did not place, each with a reason | Zizia aurea: 89 % of the ground | Tellima grandiflora (the first plant of the list) |
| Stream edge, after Dan Pearson | *Plants*: the four plants of the list recorded for wet ground and not used above (Matteuccia struthiopteris, Deschampsia cespitosa, Iris fulva, Juncus effusus) | The last three need more sun than this ground has: 72 %, 90 %, 90 % | Juncus patens, Tradescantia ohiensis, Carex bromoides (the first plant recorded for wet ground); Matteuccia stays |
| Flower through the seasons | *Methods* › Maximal Color alone, marks cleared: *Long season*, eight plants | Asarum 72 %, Persicaria 'Firetail' 72 %, Camassia 95 % | Astilbe 'Visions in Pink', Tradescantia ohiensis, Scutellaria incana (the first plant with flowering months on record) |
| Vine maple | one plant, by hand | known not to fit 11 % of the open ground of bed B | |

Four of the nine plants of the list are in the design: Brunnera macrophylla, Dryopteris filix-mas, Luzula sylvatica and
Matteuccia struthiopteris. Iris fulva and Juncus effusus are recorded for full sun only, and no bed of this courtyard has
six hours of it. Zizia aurea and Deschampsia cespitosa were replaced on the shaded ground they were tried on. Cornus
canadensis was not placed by the preset and was not used.

![The four recipes in My Palette](screenshots/example/03_my_palette.jpg)

**04 Planting Layout.** The vine maple is set by hand first, in the open ground of bed B. Then each recipe is laid on
its ground: Stream edge on the open-sky zones of A and B (179 plants), Woodland floor on their under-crown zones (89)
and on bed D (34), Flower on bed C (85) and bed E (112). One bed carries two themes; one theme runs over three beds.

![The planted plan](screenshots/example/04_plan.jpg)

**05 Design Review.** Computed by `src/overview/stats.js` from the placed plants and the knowledge records.

| | |
|---|---|
| Plants / species | 500 / 18 |
| Beds planted | 5 of 5, 214.7 m² |
| Bed area under plants | 69.4 % at the recorded spreads |
| New tree crown | 22.4 m² (one vine maple, 6.1 m high on record) |
| Months with a plant in flower | 10 of 12 (none on record in December and January); 8 species have no months on record |
| Evergreen plants | 18 % on record; 62 % have no record |
| Species native on record | 4 of 18; 13 have no origin record |
| Plants with a confirmed fit | 0 of 500: soil moisture is not measured |
| Estimated cost | unknown: no price record |
| Engine checks | 12 of 12; nothing stale |

![The design in 3D, July](screenshots/example/05_3d_july.jpg)

**What the example does not show**, because the data is not there: cost, upkeep, carbon and the sizing of a rain garden.
The stream edge is planted as wet ground on an assumption: soil moisture is not measured, and whether the channel holds
water is not known. A tree planted in 04 does not change the light read in 02.

The earlier designs are kept: the three schemes of the case-study round in
[round2/schemes.round2.json](round2/schemes.round2.json), and the first round (four beds, 532 and 545 plants, built by
`tools/site/designs/ubc-scarfe-courtyard.design.js`) in git at `de86f20`.

## What changed in the application

**For the example and in the case-study round: nothing.** The files changed were case data (`data/scarfe/brief.json`,
`data/scarfe/schemes.json`), the design script and these documents. What was awkward on the way is in
[TOOL_ISSUES.md](TOOL_ISSUES.md), items 38 to 42.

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

**On 2026-12-26, the Start page, as Kay asked** ([TOOL_ISSUES.md](TOOL_ISSUES.md), item 43):

- Three ways in instead of one card per site: *Import a site* and *Choose a site* for a site of the designer's own,
  *Open an example* for the finished designs of the build. Neither of the first two builds a site model yet: Import
  reads contours or a mesh into the terrain of the model that is open and keeps every other file as a reference;
  Choose a site says that it is not in this build. Making both real is the next piece of work and is not started.
- A site may come with one example (`src/project/sites.js`, `example`). It opens in a project space of its own, filled
  from the design the site comes with (`src/project/seed.js`; for Scarfe the same record as `data/scarfe/schemes.json`,
  not a copy), on a page of its own written by the release build. Opening it never touches a project the visitor
  started on the same site. Generic: a further site with an example is an entry in the registry and a picture.
- The Main Mall Example is the same page, the same space and the same checkpoint as before; only the way to it moved
  from a link under the cards into *Open an example*.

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
| `tests/start-tests.html` (new: the three ways in, the examples and their spaces) | 19 of 19 |
| `tests/import-site-tests.html` (new: a layered drawing becomes a site in the page; see `docs/site-import/`) | 35 of 35 |

Main Mall regression against the published site (`main` at `ff6f276`):

- Main Mall Example: 4,781 plants, the same hash over every plant's id, species, position and radius (`b4df3cd1`); 12 of 12 checks.
- Scarfe Courtyard Example, opened from *Open an example*: 500 plants (`611ba9f8` by the same hash), 12 of 12 checks,
  nothing stale.

No request was made to a language model. The assistant stays offline unless the local backend is started.

## Known limits of the site and its data

1. **No site visit.** The boundary, the surfaces without a record, the shrub layer and the state of the stream are to be
   verified. No site photographs yet.
2. **Soil is unknown**, so the fit of every plant is unknown. One soil observation recorded in 02 would turn this on.
3. **Terrain is coarse** (1 m, 2016). The 2022 LiDAR tile has to be downloaded by hand: the portal refuses scripts.
4. **No price records** in the knowledge base, so cost stays unknown.
5. **Hardiness zone** is not in the model: the sources disagree (8a and 9a).
6. **Environment lattice of 1 m** is coarse for beds 1.4 m and 2.1 m wide (C and E).
7. **Wording** still written for Main Mall in a few places: "lawn" for plantable ground, the `mallAxis` field name, the
   `cp.mm.*` examples in the assistant's tool descriptions.
