# Knowledge Base — coverage

## Round 2 (2026-12-06): horticultural research layer

Measured with the product's own reader (`KnowledgeStore.load` → `composeKnowledge` → `plantFacts()`, Main Mall region, headless
Chrome; `tools/kb/audit_coverage.js`, `tools/kb/coverage_report.py`), public files only, as a visitor of the GitHub Pages
preview gets them. **Round 1** = the commit `8e491b7` state (seed + USDA layer + core layer), re-audited with the same reader.
**Round 2** = this branch: the same files plus `horticultural_research.layer.json` and the rebuilt core layer. No plant was
added: 413 plants in both.

*Core set* = recipe members, plants with a regional profile (profiled / candidate / regional supplement) and the Lab species.
It reads 274 plants, not 260 as in round 1: 14 plants of the baseline now carry a regional-supplement profile through the
public layers, so the same definition takes them in.

**Core-complete** is unchanged from round 1 (identity at species or cultivar rank; growth form; mature height; mature spread;
light; moisture; flowering season or evergreen/deciduous; regional evidence or a recorded origin; height, spread, light and
moisture each traceable to a source claim). Nothing was relaxed.

| Attribute | Round 1 all | Round 2 all | Round 1 core | Round 2 core |
|---|---|---|---|---|
| Total plants | 413 | 413 | 274 | 274 |
| Scientific identity | 403 | 403 | 264 | 264 |
| Common name | 277 | 277 | 162 | 162 |
| Family | 377 | 377 | 243 | 243 |
| Growth form | 400 | 400 | 263 | 263 |
| Mature height | 237 | 391 | 140 | 257 |
| Mature height (sources agree) | 220 | 350 | 133 | 229 |
| Mature spread | 59 | 375 | 27 | 243 |
| Mature spread (sources agree) | 56 | 340 | 25 | 209 |
| Light | 205 | 394 | 118 | 258 |
| Moisture | 221 | 385 | 140 | 249 |
| Soil / Drainage | 204 | 205 | 121 | 121 |
| pH | 160 | 160 | 98 | 98 |
| Flowering period (months or seasons) | 222 | 351 | 130 | 230 |
| Flowering period (months) | 66 | 224 | 45 | 183 |
| Flower colour | 178 | 313 | 102 | 206 |
| Evergreen / Deciduous | 180 | 231 | 105 | 133 |
| Growth habit | 190 | 371 | 105 | 243 |
| Hardiness zone (USDA) | 48 | 48 | 34 | 34 |
| Regional evidence (any) | 240 | 248 | 118 | 124 |
| Regional evidence (supports) | 58 | 79 | 25 | 33 |
| Landscape use | 55 | 55 | 21 | 21 |
| Source-linked claims (plants with ≥1) | 333 | 408 | 200 | 271 |
| Pollinator records (Robertson) | 38 | 38 | 38 | 38 |
| Plant relations on record | 10 | 10 | 10 | 10 |
| Plant community records (recipe member) | 217 | 217 | 217 | 217 |
| **Core-complete plants** | 39 | 217 | 19 | 103 |

| How the fact is held (plants) | Round 1 all | Round 2 all | Round 1 core | Round 2 core |
|---|---|---|---|---|
| Mature height — recorded source | 159 | 382 | 99 | 254 |
| Mature height — unverified only (Wikipedia) | 78 | 9 | 41 | 3 |
| Mature height — inferred only (rule reading / inherited) | 0 | 0 | 0 | 0 |
| Mature spread — recorded source | 33 | 370 | 17 | 243 |
| Mature spread — unverified only (Wikipedia) | 26 | 5 | 10 | 0 |
| Mature spread — inferred only (rule reading / inherited) | 0 | 0 | 0 | 0 |
| Light — recorded source | 10 | 317 | 10 | 214 |
| Light — unverified only (Wikipedia) | 86 | 17 | 37 | 5 |
| Light — inferred only (rule reading / inherited) | 109 | 60 | 71 | 39 |
| Moisture — recorded source | 10 | 287 | 10 | 190 |
| Moisture — unverified only (Wikipedia) | 145 | 50 | 91 | 29 |
| Moisture — inferred only (rule reading / inherited) | 66 | 48 | 39 | 30 |
| Flowering period — recorded source | 141 | 342 | 83 | 226 |
| Flowering period — unverified only (Wikipedia) | 85 | 19 | 49 | 8 |
| Flowering period — inferred only (rule reading / inherited) | 0 | 0 | 0 | 0 |
| Flower colour — recorded source | 104 | 283 | 54 | 184 |
| Flower colour — unverified only (Wikipedia) | 74 | 30 | 48 | 22 |
| Flower colour — inferred only (rule reading / inherited) | 0 | 0 | 0 | 0 |
| Growth habit — recorded source | 67 | 318 | 67 | 226 |
| Growth habit — unverified only (Wikipedia) | 74 | 28 | 24 | 11 |
| Growth habit — inferred only (rule reading / inherited) | 46 | 19 | 12 | 4 |
| Operational planting height | 220 | 350 | 133 | 229 |
| Operational planting radius (spread) | 56 | 340 | 25 | 209 |
| Operational height and radius | 48 | 306 | 21 | 188 |
| Sizes apart (sources disagree; designer chooses) | 18 | 70 | 8 | 56 |
| **Core-complete on recorded sources only** | 10 | 161 | 10 | 85 |


How to read the second table:

- **recorded source**: at least one claim states the value: an extension service, garden, trial, breeder, nursery,
  government page or flora.
- **unverified only**: the only claims are Wikipedia readings.
- **inferred only**: the only claims are rule readings (USDA shade tolerance → light, KB-L1; drought/anaerobic tolerance →
  moisture, KB-W1; USDA habit) or attributes inherited from the species (KB-I1).
- **Operational**: the size the engine actually draws and places with, from `operational()` in `member.js`. When the sources
  of a size are more than 25 % apart (A-S1 "disagree"), the engine gives no operational size and the designer chooses. That
  is the "sizes apart" row.

## Results

- **Core-complete: 39 → 217 plants** (103 of the 274 core-set plants). **161 of them rest on recorded sources only** (85 in
  the core set), with no Wikipedia-only or inferred-only size, light, moisture or season. The target of 100 fairly complete
  plants is met by both counts.
- **Operational planting sizes: height and radius together 48 → 306 plants**; radius alone 56 → 340.
- **By growth form** (complete, round 1 → round 2, of all): tree 20 → 45 of 52 · shrub 10 → 66 of 78 · forb 6 → 72 of 165 ·
  grass 2 → 21 of 55 · fern 1 → 9 of 10 · bulb 0 → 3 of 32 · sedge 0 → 1 of 8 · unknown form 0 of 13.
- **Recipe members** complete 6 → 68 of 217; **regional-profile plants** complete 101 of 254.
- **Cultivars (103):** 875 cultivar-specific claims on 97 cultivars, from breeders and introducers, trial reports (Chicago
  Botanic Garden), US plant patents, RHS and specialist nurseries. A species value is never written onto a cultivar.
  - 74 cultivars now have an operational height and radius (round 1: 0).
  - Only 8 are core-complete: Acer palmatum 'Bloodgood' and 'Osakazuki', Achillea 'Moonshine', Baptisia 'Carolina
    Moonlight', Echinops ritro 'Veitch's Blue', Hamamelis × intermedia 'Jelena', Perovskia atriplicifolia 'Little Spire',
    Persicaria amplexicaulis 'Firetail'.
  - What holds the others back: regional evidence (95), season (26), traceability (20), spread (12), moisture (12),
    height (9), light (4).
- **Lab species**: all nine have height, spread, light and moisture. Sporobolus heterolepis and Mertensia virginica lack
  regional evidence. Echinacea purpurea height, and Arctostaphylos uva-ursi and Gaultheria shallon spread, are apart
  (below).

## Where the gap is now: regional evidence

**117 plants miss only regional evidence** (60 of them cultivars; 110 in the core set). Regional evidence must speak for
Vancouver, BC or the maritime Pacific Northwest:

- Great Plant Picks covers 23 plants;
- regional conservation, university and native-nursery pages (EMSWCD, UW Botanic Gardens, GOERT, PNW native nurseries) cover some natives;
- City of Vancouver inventories cover street trees.

Cultivars of perennials and bulbs rarely appear in any of these. The open route is a regional record by a designer or
nursery (the survey path, or "Propose missing values"). Nothing was filled to close this gap.

Other single gaps: season only 7 plants, growth form only 3.

## Conflicts kept, not resolved

Cross-validation found more disagreement than round 1 had: **70 plants have a size whose sources are more than 25 % apart**
(41 heights, 35 spreads; round 1: 18). Every figure stays as a claim with its source. The engine gives no operational size for
that dimension, so the drawing assumes one and says so. This costs operational sizes that one source alone had given before
(29 sizes against the pre-cross-check state), but it is the honest state.

Ages and dated sizes were separated first, so that a size at a stated age does not create a false conflict. Rule R-5 keeps
Great Plant Picks 10-year sizes, trial measurements and patent plants only where no undated mature size exists.

Heights apart: Ajuga reptans, Amorpha canescens, Berberis aquifolium, Carex stricta, Cephalanthus occidentalis,
Cercidiphyllum japonicum, Clethra alnifolia, Cornus nuttallii, Cornus sericea, Echinacea purpurea, Eleocharis obtusa,
Eryngium × zabelii 'Big Blue', Glyceria striata, Holodiscus discolor, Juncus effusus, Juncus torreyi, Liriope muscari, Lobelia
spicata, Malus fusca, Myrica gale, Nyssa sylvatica, Oemleria cerasiformis, Packera aurea, Papaver orientale 'Mrs. Perry', Pinus
contorta, Prunella vulgaris, Pseudotsuga menziesii, Quercus palustris, Rhododendron viscosum, Rosa nutkana, Rosa palustris,
Rubus parviflorus, Symphoricarpos albus, Symphyotrichum 'Little Carlow', Symphyotrichum oolentangiense, Thuja plicata, Tilia
cordata, Tsuga heterophylla, Tulipa humilis 'Persian Pearl', Vaccinium ovatum, Viburnum lentago.

Spreads apart: Alcalthaea suffrutescens 'Park Allee', Allium amethystinum 'Red Mohican', Allium christophii, Allium lusitanicum
'Summer Beauty', Arctostaphylos uva-ursi, Asclepias tuberosa, Calamintha nepeta subsp. nepeta, Carex radiata, Carex stricta,
Cephalanthus occidentalis, Cercidiphyllum japonicum, Crocus tommasinianus 'Roseus', Echinacea purpurea 'Fatal Attraction',
Echinops bannaticus 'Starfrost', Eragrostis spectabilis, Eryngium yuccifolium, Eupatorium hyssopifolium, Eupatorium
perfoliatum, Gaultheria shallon, Iris sibirica 'Caesar's Brother' and 'Perry's Blue', Liatris spicata, Lilium martagon 'Claude
Shride', Lobelia cardinalis, Monarda fistulosa, Persicaria amplexicaulis 'Alba', Prunus serrulata, Pseudotsuga menziesii,
Rhododendron groenlandicum, Rosa nutkana, Scirpus atrovirens, Symphyotrichum 'Little Carlow', Symphyotrichum lateriflorum
'Horizontalis', Tulipa clusiana 'Lady Jane', Tulipa viridiflora 'Spring Green'.

Facts lost against round 1: only evergreen for Cornus canadensis and Schoenoplectus tabernaemontani, where NC State and USDA
now disagree (the engine sets a disagreeing evergreen to unknown).

**Cross-checks**: 68 claims carry a cross-check from a reference-only source (51 agree, 11 differ, 6 not comparable). Only 4
attributes rest on a reference-only reading with no independent source, and those are not written.

## What the product reads differently (engine functions, not UI)

From `tools/kb/verify_product.js` (`data/verify_after.json` = round 1, `data/verify_round2.json` = round 2). Established
plants stay 397. Plants with an operational spread go 56 → 340; plants whose spread sources are apart go 3 → 35.

| Recipe | Members | With planting radius (round 1 → now) | Sizes apart now | Need a proposed size (round 1 → now) | Height · light · moisture known (now) |
|---|---|---|---|---|---|
| A-block | 53 | 0 → 38 | 8 | 53 → 15 | 47 · 49 · 48 |
| B-matrix | 42 | 0 → 34 | 6 | 42 → 8 | 41 · 40 · 36 |
| BIRD | 9 | 2 → 9 | 0 | 7 → 0 | 7 · 9 · 9 |
| C-grouping | 34 | 1 → 28 | 6 | 33 → 6 | 32 · 34 · 31 |
| ME | 75 | 8 → 60 | 7 | 67 → 15 | 64 · 75 · 75 |
| MW | 56 | 3 → 43 | 5 | 53 → 13 | 48 · 56 · 56 |
| RG | 29 | 3 → 25 | 2 | 26 → 4 | 24 · 29 · 29 |
| T-triangles | 0 | 0 → 0 | 0 | 0 → 0 | 0 · 0 · 0 |

| Method · role | Pass (round 1 → now) | Unknown (round 1 → now) | Pass with regional support (round 1 → now) |
|---|---|---|---|
| matrix-based · matrix | 23 → 38 | 23 → 5 | 0 → 1 |
| matrix-based · emergent | 76 → 157 | 88 → 7 | 2 → 17 |
| matrix-based · groundcover | 22 → 52 | 193 → 93 | 1 → 7 |
| matrix-based · filler | 9 → 9 | 150 → 150 | 0 → 0 |
| true-meadow · cool-season | 22 → 22 | 150 → 150 | 2 → 2 |
| true-meadow · warm-season | 17 → 17 | 150 → 150 | 0 → 0 |
| true-meadow · n-fixer | 6 → 6 | 242 → 242 | 1 → 1 |
| true-meadow · filler | 9 → 9 | 150 → 150 | 0 → 0 |
| maximal-color · base-block | 65 → 152 | 122 → 35 | 4 → 19 |
| maximal-color · emergent | 218 → 218 | 0 → 0 | 2 → 18 |
| maximal-color · ephemeral | 32 → 32 | 0 → 0 | 0 → 1 |
| maximal-color · filler | 9 → 9 | 150 → 150 | 0 → 0 |
| under-trees · clumping | 22 → 105 | 136 → 10 | 1 → 8 |
| under-trees · clonal | 24 → 56 | 213 → 32 | 4 → 9 |
| under-trees · winter | 6 → 20 | 203 → 120 | 4 → 9 |
| under-trees · color | 31 → 142 | 191 → 44 | 5 → 14 |
| under-trees · ephemeral | 0 → 16 | 30 → 2 | 0 → 0 |

The True Meadow roles and every "filler" role are unchanged. Their criteria rest on attributes this round did not research:
cool/warm season growth, nitrogen fixation, short life. The Methods, Recipes and Placement logic are unchanged. Only the
records they read grew.

## Files

- `data/audit_round2.json`: one row per plant: what `plantFacts` reads, with the evidence class of each used claim (`ev`)
  and the operational sizes (`op`).
- `data/coverage_round2.json`: the summaries above.
- `data/verify_round2.json`: the engine read above.

---

## Round 1 (2026-12-06): open-source traits layer

Measured 2026-12-06 with the product's own reader: `KnowledgeStore.load` → `composeKnowledge` → `plantFacts()` for the Main Mall
region, in headless Chrome (`tools/kb/audit_coverage.js`, `tools/kb/coverage_report.py`). **Before** = baseline `95a4253`
(public seed + USDA characteristics layer). **After** = this branch, the same public files plus `core_plant_traits.layer.json`.
Neither run loads a private layer: these are the numbers a visitor of the GitHub Pages preview gets.

*Core set* = the plants the product leans on: recipe members, plants with a regional profile (planting-db profiled / candidate /
regional supplement) and the Lab species; 260 plants, all of them among the 287 of the baseline.

**Core-complete** (all of: reliable identity at species or cultivar rank; growth form; mature height; mature spread; light;
moisture; flowering season or evergreen/deciduous; regional evidence or a recorded origin; every one of height, spread, light and
moisture traceable to a source claim). Nothing in this definition was relaxed to reach a number.

| Attribute | Before all | After all | Before core | After core |
|---|---|---|---|---|
| Total plants | 287 | 413 | 260 | 260 |
| Scientific identity | 274 | 403 | 247 | 250 |
| Common name | 10 | 277 | 10 | 155 |
| Family | 10 | 377 | 10 | 229 |
| Growth form | 242 | 400 | 224 | 249 |
| Mature height | 70 | 237 | 67 | 134 |
| Mature height (sources agree) | 66 | 220 | 63 | 127 |
| Mature spread | 10 | 59 | 10 | 27 |
| Mature spread (sources agree) | 8 | 56 | 8 | 25 |
| Light | 10 | 205 | 10 | 108 |
| Moisture | 10 | 221 | 10 | 131 |
| Soil / Drainage | 10 | 204 | 10 | 112 |
| pH | 7 | 160 | 7 | 90 |
| Flowering period (months or seasons) | 67 | 222 | 64 | 125 |
| Flowering period (months) | 9 | 66 | 9 | 44 |
| Flower colour | 9 | 178 | 9 | 98 |
| Evergreen / Deciduous | 70 | 180 | 67 | 97 |
| Growth habit | 68 | 190 | 65 | 100 |
| Hardiness zone (USDA) | 10 | 48 | 10 | 29 |
| Regional evidence (any) | 45 | 240 | 45 | 114 |
| Regional evidence (supports) | 10 | 58 | 10 | 25 |
| Landscape use | 10 | 55 | 10 | 20 |
| Source-linked claims (plants with ≥1) | 131 | 333 | 127 | 187 |
| Pollinator records (Robertson) | 38 | 38 | 35 | 35 |
| Plant relations on record | 10 | 10 | 10 | 10 |
| Plant community records (recipe member) | 217 | 217 | 217 | 217 |
| **Core-complete plants** | 10 | 39 | 10 | 19 |

**Core-complete: 10 → 39 plants** (public layers). With the git-ignored private layers loaded on a local checkout
(Great Plant Picks / Grow Green supplement, survey notes) the same reader gives 53. Those layers are not published, so the
preview's number is 39. **The target of 100 is not met**; the reasons are in the gap table below and in `KNOWLEDGE_HANDOFF.md`.

## Where the gap is

Mature spread is what blocks most plants: 89 plants miss only the spread, and spread is in every one of the larger groups.
No openly licensed source gives width for herbaceous perennials, grasses and most shrubs. USDA PLANTS has no width field.
Wikipedia states one for about 40 plants. The NRCS guides add about 14. The Urban Tree Database covers street trees only.
The 103 cultivars cannot reach core-complete by rule: a cultivar never takes its species' height or spread (KB-I1).

| Source | Claims |
|---|---|
| usda_plants | 1455 |
| wikipedia | 1035 |
| wcvp | 271 |
| gbif | 223 |
| vascan | 84 |
| usda_nrcs | 66 |
| cov_trees | 48 |
| usda_fs_utd | 18 |
| **total** | 3200 |

| Basis (provenance) | Claims |
|---|---|
| recorded — the source states the value | 2632 |
| inference by a stated rule (KB-L1 light, KB-W1 moisture, USDA habit) | 354 |
| inherited — species to cultivar, attribute by attribute (KB-I1) | 196 |
| observation — measured planted trees (Urban Tree Database) | 18 |

| Field | Own claims | Inherited |
|---|---|---|
| seasonal_interest | 320 | 20 |
| water_drainage | 291 | 25 |
| native_range | 271 | 0 |
| mature_height | 268 | 0 |
| exposure | 234 | 34 |
| regional_occurrence | 223 | 0 |
| soil_type | 223 | 36 |
| growth_rate | 153 | 0 |
| habit | 148 | 0 |
| texture | 134 | 0 |
| origin_status | 84 | 0 |
| drought_tolerance | 74 | 15 |
| lifespan | 74 | 15 |
| nitrogen_fixation | 74 | 15 |
| active_growth_period | 73 | 15 |
| seed_spread_rate | 73 | 0 |
| ecological_value | 67 | 0 |
| mature_spread | 58 | 0 |
| vancouver_context | 48 | 0 |
| landscape_use | 48 | 0 |
| hardiness_zone | 29 | 12 |
| resistances | 21 | 9 |
| invasive_status | 10 | 0 |
| form | 6 | 0 |

| Place of the claim | Claims |
|---|---|
| place:north_america | 1469 |
| place:global | 1362 |
| place:vancouver | 223 |
| place:bc | 85 |
| place:city_of_vancouver | 48 |
| place:pnw | 13 |

- **Before** regional evidence levels: none 242, mention_only 35, description 7, inventory 3
- **Before** size states (A-S1): height single 60, agree 4, disagree 4, near 2; spread agree 4, near 2, disagree 2, single 2
- **After** regional evidence levels: none 173, sightings 111, origin_only 60, inventory 51, mention_only 11, description 7
- **After** size states (A-S1): height single 161, agree 38, near 21, disagree 17; spread single 45, agree 6, near 5, disagree 3
- **After** core-complete by growth form: tree 20, shrub 10, forb 6, grass 2, fern 1
- **After** plants by rank: species 300, cultivar 103, genus_or_unresolved 10; cultivars linked to their species: 27
- **After** plants by growth form: forb 165, shrub 78, grass 55, tree 52, bulb 32, unknown 13, fern 10, sedge 8

| Missing for core-complete (after) | Plants |
|---|---|
| height, light, moisture, regional, season, spread | 93 |
| spread | 89 |
| (complete) | 39 |
| regional, spread | 22 |
| height, light, moisture, season, spread | 17 |
| height, regional, season, spread | 17 |
| light, moisture, season, spread | 12 |
| form, height, identity, light, moisture, season, spread | 10 |
| light, regional, spread | 10 |
| moisture, spread | 9 |

**The core-complete plants (public layers only):** Acer macrophyllum, Acer palmatum, Acer platanoides, Acer rubrum, Achillea millefolium, Arctostaphylos uva-ursi, Berberis aquifolium, Carex vulpinoidea, Cercidiphyllum japonicum, Cercis canadensis, Cornus florida, Cornus nuttallii, Cornus sericea, Dicentra formosa, Echinacea purpurea, Gaillardia aristata, Gaultheria shallon, Gleditsia triacanthos, Halesia carolina, Holodiscus discolor, Liquidambar styraciflua, Liriodendron tulipifera, Liriope muscari, Magnolia stellata, Pennisetum alopecuroides, Philadelphus lewisii, Pinus contorta, Polystichum munitum, Pseudotsuga menziesii, Quercus palustris, Quercus rubra, Rhododendron viscosum, Ribes sanguineum, Rubus spectabilis, Styrax japonicus, Tilia cordata, Vaccinium ovatum, Veronicastrum virginicum, Zelkova serrata.

## What the product reads differently (engine functions, not UI)

From `tools/kb/verify_product.js`; data in `data/verify_before.json`, `data/verify_after.json`.

| | Before | After |
|---|---|---|
| Established plants (name matched + growth form) | 239 | 397 |
| Plants with an operational spread (radius from a recorded spread) | 8 | 56 |
| Plants whose spread sources are apart (A-S1 disagree) | 2 | 3 |

**Discover — role pools of the four Methods** (plants that fit the role's criteria by `roleFit` · of those with regional support · unknown for lack of a record · do not fit):

| Method · role | Before | After |
|---|---|---|
| matrix-based · matrix | 15 · 0 · 15 · 209 | 23 · 0 · 23 · 351 |
| matrix-based · emergent | 18 · 2 · 108 · 113 | 76 · 2 · 88 · 233 |
| matrix-based · groundcover | 4 · 1 · 175 · 60 | 22 · 1 · 193 · 182 |
| matrix-based · filler | 7 · 0 · 123 · 109 | 9 · 0 · 150 · 238 |
| true-meadow · cool-season | 19 · 2 · 123 · 97 | 22 · 2 · 150 · 225 |
| true-meadow · warm-season | 7 · 0 · 123 · 109 | 17 · 0 · 150 · 230 |
| true-meadow · n-fixer | 2 · 0 · 172 · 65 | 6 · 1 · 242 · 149 |
| true-meadow · filler | 7 · 0 · 123 · 109 | 9 · 0 · 150 · 238 |
| maximal-color · base-block | 18 · 3 · 123 · 98 | 65 · 4 · 122 · 210 |
| maximal-color · emergent | 164 · 2 · 0 · 75 | 218 · 2 · 0 · 179 |
| maximal-color · ephemeral | 30 · 0 · 0 · 209 | 32 · 0 · 0 · 365 |
| maximal-color · filler | 7 · 0 · 123 · 109 | 9 · 0 · 150 · 238 |
| under-trees · clumping | 1 · 1 · 148 · 90 | 22 · 1 · 136 · 239 |
| under-trees · clonal | 3 · 3 · 186 · 50 | 24 · 4 · 213 · 160 |
| under-trees · winter | 3 · 3 · 170 · 66 | 6 · 4 · 203 · 188 |
| under-trees · color | 3 · 3 · 176 · 60 | 31 · 5 · 191 · 175 |
| under-trees · ephemeral | 0 · 0 · 30 · 209 | 0 · 0 · 30 · 367 |

**Customize — recipe members** (members with a radius from recorded spread · members for which "Propose missing values" must ask · with height · light · moisture):

| Recipe | Members | Before | After |
|---|---|---|---|
| A-block | 53 | 0 · 53 · 3 · 0 · 0 | 0 · 53 · 12 · 12 · 13 |
| B-matrix | 42 | 0 · 42 · 3 · 0 · 0 | 0 · 42 · 11 · 9 · 9 |
| BIRD | 9 | 1 · 8 · 4 · 1 · 1 | 2 · 7 · 6 · 5 · 6 |
| C-grouping | 34 | 0 · 34 · 2 · 0 · 0 | 1 · 33 · 4 · 5 · 3 |
| ME | 75 | 1 · 74 · 38 · 1 · 1 | 8 · 67 · 64 · 44 · 60 |
| MW | 56 | 0 · 56 · 32 · 0 · 0 | 3 · 53 · 45 · 33 · 47 |
| RG | 29 | 0 · 29 · 12 · 0 · 0 | 3 · 26 · 18 · 20 · 21 |
| T-triangles | 0 | 0 · 0 · 0 · 0 · 0 | 0 · 0 · 0 · 0 · 0 |

Recipe members are mostly named cultivars (the A-block and B-matrix recipes are cultivar lists). They gain light and moisture
by attribute-level inheritance, but never a species size, so their radius stays a proposal. That is by rule, not a gap in the
pipeline.

## Files

- `data/audit_before.json`, `data/audit_after.json`: one row per plant: what `plantFacts` reads, with source ids.
- `data/coverage.json`: the summaries above.
- `data/verify_before.json`, `data/verify_after.json`: the engine read above (role pools carry the ids of plants with regional support).
