# Neville Scarfe Courtyard · a second design project

Branch `feature/scarfe-courtyard`, started from `main` at `ff6f276` (tag `lock/pre-scarfe-2026-12-25`). 2026-12-25.

The application now holds two design projects in one build: the finished UBC Main Mall project, unchanged, and a small
courtyard at the Neville Scarfe Building. The courtyard is a study of single plants and what is planted around them.
Nothing in the application names Scarfe: the site is one entry in `src/project/sites.js` and one folder of data.

## Open it

```
python3 -I tools/serve.py --port 8831
```

- `http://localhost:8831/?project=scarfe` opens the Scarfe project (published form: `/scarfe/`).
- The Start page offers "Start from a hypothetical brief" and the two designs the site comes with.
- `http://localhost:8831/` is the Tool on Main Mall as before; `?project=mainmall` is the Main Mall Example.

Each project keeps its own state in the browser under its own prefix (`gp.space.scarfe::…`), so the two never read each
other's beds, mixes, placements or saved versions.

## The site model

`data/scarfe/` is written by `tools/site/build_site.py` from a site definition (`tools/site/sites/ubc-scarfe-courtyard.json`).
The model is marked **provisional**. What is real, what is calculated and what is unknown is listed in
[SOURCE_MANIFEST.md](SOURCE_MANIFEST.md), with the eight items to verify on site.

| | |
|---|---|
| Study boundary | 656.9 m², calculated from the building footprint (not an official outline) |
| Plantable ground | 7 parcels, 398.2 m² (existing beds and lawn from the UBC landscape records) |
| Existing trees | 102 records in and around the boundary (UBC inventory, mostly measured 2019) |
| Terrain | NRCan HRDEM, LiDAR 2016, 1 m grid |
| Soil, drainage, irrigation, shrub layer | unknown, and shown as unknown |

## The design

Made in the tool, through its own controls, by the script `tools/site/designs/ubc-scarfe-courtyard.design.js` (a record of
the designer's moves, not application code). Four beds, 209 m²; twelve recipes from the knowledge base.

| | A · Vine maple glade | B · Flowering glade |
|---|---|---|
| Idea | one vine maple as the tree of the lawn, Pacific Northwest shrubs, a woodland floor | the same beds; the glade replanted for flower through the year |
| Plants set by hand in the glade | vine maple, red-flowering currant, two evergreen huckleberry | white fringetree, red-flowering currant, witch hazel, oakleaf hydrangea |
| Plants / species | 532 / 14 | 545 / 19 |
| Shannon H′ | 1.86 | 2.33 |
| Tallest plant | vine maple, 6.1 m | white fringetree, 7.62 m |
| Bed area under plants | 67.1 % | 67.6 % |
| Months with a plant in flower | 9 of 12 | 10 of 12 |
| Species native on record | 6 of 14 | 5 of 19 |
| Plants with a confirmed fit | 0 % (soil is unknown) | 0 % |
| Estimated cost | unknown (no price records) | unknown |

Every figure is computed by `src/overview/stats.js` from the placed plants and the knowledge records. Both designs pass
the placement engine's twelve checks. They are stored in `data/scarfe/schemes.json` and open from the Start page or from
05 Design Review › Statistics › Schemes.

The three ways of planting are used together in the one project: plants set one by one (tree and shrubs of the glade),
mixes filled over an area (the ground layers), and geometric placement (a row of maidenhair fern along the stream, a
lattice of ferns at the wall).

## What is new, and what changed

New, for any site:

- **Site registry** (`src/project/sites.js`): a site is an entry and a data folder. Its name, axis wording, 3D bearing,
  source document, starting brief and designs come from the entry.
- **Site pipeline** (`tools/site/`): fetch and build a site model from a definition file.
- **Starting brief** (`src/project/brief.js`): a brief a site may come with. It is labelled hypothetical, and applying it
  writes editable conditions recorded as assumptions.
- **Single plants** in 04: place one plant, select, move, replace, delete, with undo. Fills hold their area around them.
- **Statistics** in 05 (`src/overview/stats.js`): counts by layer, diversity, mature size, cover, flowering by month,
  fit, origin, cost, per bed, and feedback that links back to the stage where it can be acted on.
- **Schemes** (`src/project/schemes.js`, `src/overview/review.js`): save the working design, open it again, export and
  import a scheme file, compare schemes figure by figure. A site may come with schemes.
- **Release build**: every site in the registry gets its page (`/scarfe/`).

Changed:

- The 3D bearing and the "Mall aligned" wording came from constants; they now come from the site. Main Mall gets the
  same values as before.
- **Row solver** (`src/place/solvers.js`): on a line that turns, two plants could stand up to 1.3 mm closer than their
  spacing. The later plant is now moved on along the line. Straight rows are set out as before.
- The footer's source links follow the site of the page.

## Tests

Run on 2026-12-25, all offline.

| | |
|---|---|
| `tests/placement-tests.html` | 59 of 59 (55 earlier, 3 for single plants, 1 for the bent row) |
| `tests/site-tests.html`, `site-tests-data-1.1.html` | 45 of 45, 45 of 45 |
| `tests/design-tests.html` | 42 of 42 |
| `tests/names-tests.html` | 15 of 15 |
| `tests/designer-bias-tests.html` | 13 of 13 |
| `tests/workspace21-tests.html`, `workspace22-tests.html` | 23 of 23, 20 of 20 |
| `tools/ai_backend/run_tests.py` | 85 tests, OK |
| Release build (`npm run build`, local only) | 436 files; `/`, `/example/`, `/scarfe/` open |

Main Mall regression, this build against the published site (`main` at `ff6f276`):

- Main Mall Example: 4,781 plants, the same hash over every plant's id, species, position and radius; 12 of 12 checks.
- Composition Example (solved by the engine on opening): 4,908 plants, the same hash.

Scarfe flow, in the browser: Start → brief → 01 → 02 (five conditions from the brief, four beds) → 03 (twelve recipes)
→ 04 (three ways of planting; replace, delete and undo on a single plant) → 05 (Plan, 3D, Statistics, Schemes) → open a
scheme on a browser with no saved state. Screenshots are in `screenshots/`.

No request was made to a language model. The assistant stays offline unless the local backend is started.

## Known limits, and what to take further

1. **No site visit.** The boundary, the surfaces without a record, the shrub layer and the state of the stream are to be
   verified. No site photographs yet.
2. **Soil is unknown**, so the fit of every plant is unknown. One soil observation recorded in 02 would turn this on.
3. **Terrain is coarse** (1 m, 2016). The 2022 LiDAR tile has to be downloaded by hand: the portal refuses scripts.
4. **No price records** in the knowledge base, so cost stays unknown. No stable per-species price list for BC was found.
5. **Hardiness zone** is not in the model: the sources disagree (8a and 9a).
6. **Knowledge gaps that show in the design**: evergreen huckleberry has no height on record; five species have no
   flowering months; some lattice points stay empty because a light record does not support the plant there.
7. **Environment lattice of 1 m** is coarse for beds a metre or two wide.
8. **Wording** still written for Main Mall in a few places: "lawn" for plantable ground, the `mallAxis` field name, the
   `cp.mm.*` examples in the assistant's tool descriptions.
9. **Scheme files are large** (about 0.9 MB each): they hold the whole project state.
10. **Existing trees are not in the statistics**: their crowns are drawn, but cover counts new planting only.
