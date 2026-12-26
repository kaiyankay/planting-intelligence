# Knowledge Base — handoff

## Round 3 (2026-12-26): records for the plants of the two design cases

No plant was added. Design Review could not say when 18 of the 33 species of the two worked
cases (UBC Main Mall and a second case that is not released yet) flower, whether 12 keep their leaves, or where 15 come from. This round fills
what a public page states and leaves the rest unknown. Product paid AI API requests: **0**. No value comes from a model's
memory or estimate.

### What is where

| Path | What | Tracked / public |
|---|---|---|
| `data/knowledge/design_case_records.layer.json` | **the new layer**: 41 claims on 20 plants (19 flowering-month records on 12 plants, 9 evergreen-or-deciduous on 6, 13 origin on 13), 17 sources, 43 cited pages; listed last in `data/knowledge/layers.json`, `optional: true` | tracked, public |
| `data/examples/ubc-main-mall/knowledge/case_records.layer.json` | the same for *Eutrochium purpureum* and *Verbena bonariensis*, which live in the Example's own layer: 7 claims (4 flowering-month, 1 deciduous, 2 origin), 6 sources | tracked, public |
| `data/knowledge/src/design_case_plants.json` | the plants of the two cases and what each lacked on 2026-12-26; `hold` = found and not written, with the reason | tracked |
| `tools/kb/build_case_layer.py` | verified records → the two layers, rules C-1..C-7; writes `tools/kb/out/case_qc.json` | tracked |
| `tests/knowledge-layer-tests.html` | when a layer puts a design out of date (16 tests) | tracked |
| `tools/.cache/kb/research/batch_case_*.json` | the three research batches, `verified.json`, the page cache | **git-ignored, never pushed** |

### The one rule of the Tool that changed (`src/mix/store.js`, commit `cd6a7db`)

A placement keeps the knowledge revision it was solved with, and every new layer moved that revision. One added flowering
record marked all 35 placements of the Main Mall Example as out of date; the Tool's own re-check would then have re-placed
12 of the 35. A mix and a placement are checked against sizes, the niche, hardiness, a listed restriction and the records
that tie a plant to the region. They never read when a plant flowers, whether it keeps its leaves, or where it is native.

`displayOnly(layer)`: a layer that holds nothing but `origin_status` claims and `seasonal_interest` claims stated for no
region of its own (`place:global`, `place:north_america`) is left out of the knowledge revision, as names and photo links
already are. A seasonal record stated for a region still counts, because `regionalEvidence` reads it as a regional
description. One record of another kind, or one plant added or changed, and the layer counts as before.

Consequence for this layer (rule C-4): records from the regional sources (OSU, WSU, Great Plant Picks, …) and records
placed in the Pacific Northwest are refused here. They belong in a layer that counts, followed by a re-check of the designs.

### Rules of the build

- C-1 only what `design_case_plants.json` lists as missing; C-2 only records whose page was fetched and whose locator was
  found on it (`verify_research.py`), from a registered OPEN / CITE-FACTS source, never a restricted host; species
  statements never onto a cultivar and the reverse; C-3 months only where the page names months (a season is not turned
  into months); C-5 "semi-evergreen" is neither evergreen nor deciduous; C-7 publishers that contradict each other on a
  yes-or-no fact leave it unknown (`hold`).
- C-6 origin in British Columbia: VASCAN's provincial list (the provinces sit on the lowest taxa, so for a species with
  varieties in Canada the varieties are read); else the WCVP native range already in the knowledge; else, where VASCAN
  lists the species for other provinces only, "not native". A cultivar gets no origin.
- Not fetched: Flora of North America (its robots.txt disallows AI agents by name) and efloras.org, which serves the same flora. Beth Chatto asks
  `Crawl-delay: 10`; `verify_research.py` now waits as long as a source's `crawlDelay` says.

### How to rebuild

```
python3 -I tools/kb/verify_research.py     # every record against its page (cached after the first read)
python3 -I tools/kb/build_case_layer.py    # the two layers, both layers.json files, tools/kb/out/case_qc.json
```

Do **not** run `tools/kb/build_research_layer.py` for this: it rebuilds the round 2 layer from a `verified.json` that no
longer holds the round 2 records.

### Numbers

| | lacked it on 2026-12-26 | filled | still unknown |
|---|---|---|---|
| flowering months | 18 | 14 | 4 |
| evergreen or deciduous | 12 | 7 | 5 |
| origin in British Columbia | 15 | 15 | 0 |

38 researched records, all 38 found on their pages by `verify_research.py`; 34 written, 4 held back (C-7). Origin: 6 from
VASCAN's provincial list (5 native, 1 introduced), 1 from VASCAN listing the species for other provinces only, 8 read from
the WCVP native range already held.

Read through the product, before → after. The counts were read on the development line, whose Design Review has a
Statistics panel; the released build has no such panel and shows the same records plant by plant.

| | Main Mall (4 781 plants, 25 species) | Second case, not released (124 plants, 11 species) |
|---|---|---|
| species without flowering months | 16 → 4 (one is a fern) | 5 → 2 |
| species with unknown origin | 16 → 4 (the four cultivars); plants 3 547 → 1 255 | 5 → 0 |
| species with no evergreen-or-deciduous record | 10 → 4 | 3 → 1 |
| plants, placements, out of date | 4 781, 35, 0 → the same | 124, 0 out of date → the same |
| fingerprint of every plant (id, species, x, y, radius, height) | `ace9d25e` → `ace9d25e` | `8f455516` → `8f455516` |
| knowledge revision | unchanged | unchanged |

Tests: `tests/knowledge-layer-tests.html` 16/16; the eight other test pages of this build pass as before (45, 45, 42, 55, 15, 23, 20, 13).

### Still open

- **No page names it** (left unknown): flowering months of `cand:aster-subspicata`, `carex-oshimensis`, `carex-pansa`, `festuca-roemeri` (the pages read
  give a season, or only cultivars); evergreen or deciduous of `cand:aster-subspicata`, `geranium-macrorrhizum`, `taxon:carex-sprengelii`, `taxon:deschampsia-cespitosa-goldtau`, `tellima-grandiflora`
  (semi-evergreen, or publishers contradict each other: `tools/kb/out/case_qc.json` and the `hold` notes).
- **USDA NRCS could not be read** from this machine on 2026-12-26 (`plants.usda.gov` timed out, `nrcs.usda.gov` answered 403);
  nothing was worked around. Its fact sheets may hold months for Roemer's fescue and Douglas aster.
- **Salvia nemorosa 'Caradonna'** is the designer's own plant in the Main Mall Example (user events): a layer cannot hold
  claims for it. Its flowering months are a record for the designer to add in the Example.
- **Regional records were refused** (C-4). Most good pages for Pacific Northwest natives are regional sources; using them
  means a layer that counts and a re-check of both designs.
- **Fit stays unconfirmed for every plant** of both cases, and no record of a plant can change that: the site's soil
  moisture, drainage and pH were never stated in 02 Spatial Planning. That is the designer's statement about the site.
- **Cost stays unknown**: there is no price record, and `src/overview/stats.js` has `costPerPlant: null`. It needs a rule
  (container size, date, currency) before any price is read.
- Design Review's stored flowering relations of a mix (`mix.relationships`) are derived when a mix is derived; the Example's
  mixes keep theirs until a mix is opened and derived again. The calendar, the statistics and the drawing read the records
  directly and show the new months now.

## Round 2 (2026-12-06): plant-by-plant horticultural research

Branch `feature/knowledge-base-expansion`, on top of round 1 (`8e491b7`). No plant was added (413). No UI, Method, Recipe
or Placement logic was changed. Product paid AI API requests: **0**. No value comes from a model's memory or estimate:
every claim names its page, and the page was checked for the stated words before the build accepted it.

### What is where

| Path | What | Tracked / public |
|---|---|---|
| `data/knowledge/horticultural_research.layer.json` | **the new layer**: 3 004 claims on 389 plants, 89 sources, 888 cited pages | tracked, public |
| `data/knowledge/layers.json` | lists it third (after the core layer), `optional: true`, `visibility: public` | tracked |
| `data/knowledge/core_plant_traits.layer.json` | rebuilt: KB-S3 drops the Wikipedia / rule readings the research layer supersedes; KB-I1 also inherits from research-layer species claims | tracked |
| `tools/kb/research_sources.json` | the source registry: class (OPEN / CITE-FACTS), hosts, terms found, regional flag; `restricted_hosts` = reference only | tracked |
| `tools/kb/RESEARCH_PROTOCOL.md` | what a record states, source rules, build rules, waves | tracked |
| `tools/kb/read_ncstate.py`, `read_gpp.py` | scripted readers: NC State Plant Toolbox labelled fields; Great Plant Picks quick facts (headless Chrome) | tracked |
| `tools/kb/verify_research.py` | fetches each cited page once (cache), checks the locator and the numbers, classes the source | tracked |
| `tools/kb/build_research_layer.py` | verified records → the layer, rules R-1..R-6 | tracked |
| `tools/kb/out/research_qc.json` | every record refused, with the reason | tracked |
| `docs/knowledge-base/SOURCES.md`, `COVERAGE.md`, `data/*_round2.json` | sources and terms; coverage, product read | tracked |
| `tools/.cache/kb/research/` | agent task files and batches, `verified.json`, the page cache (text of every cited page) | **git-ignored, never pushed** |

### How a fact gets in

1. **Scripts**: NC State for every plant; Great Plant Picks for the 23 plants it lists.
2. **Research agents**, in three waves, one task file each, plant by plant, as a designer would:
   - natives: extension services and native-plant nurseries;
   - cultivars: breeders and introducers, trial reports, patents, RHS, specialist nurseries;
   - bulbs: bulb growers.

   Each record holds the page's own words for the value (`raw`), the unit, the conditions, the place and the knowledge
   kind. Wave 3 also sought a second, independent source for every size held by one source.
3. **`verify_research.py`** fetches the page (never a reference-only host) and accepts a record only if the words are on
   the page and the numbers match: 3 227 of 3 578.
4. **`build_research_layer.py`** applies the rules below and writes the layer. `build_layer.py` then rebuilds the core layer
   against it.

### Knowledge kinds (`knowledgeKind` on each claim)

| Kind | Where | Claims |
|---|---|---|
| Horticultural specification | research layer: extension, garden, nursery statement for cultivation | 1 977 |
| Cultivar-specific | research layer: a page about that cultivar (breeder, trial, patent, nursery, RHS) | 817 (875 claims carry a cultivar context, on 97 cultivars) |
| Regional observation | research layer, `place:pnw`: Great Plant Picks, PNW conservation districts, UW, PNW native nurseries | 145 |
| Recorded botanical | research layer: FEIS and floras, wild plants | 55 |
| Trial measurement | research layer: measured in a trial | 10 |
| Inherited | core layer, KB-I1: light, moisture, soil, hardiness … from the species, never size, colour, time or habit | 252 |
| Recorded attribute (open data) | core layer: USDA, NRCS, VASCAN, Wikipedia (auxiliary) | 2 464 |
| Design assumption | not stored as knowledge: the engine assumes a size only for drawing, and says so in the plan ("N spreads assumed") | — |
| Unknown | not filled: `F.gaps` lists it; a disagreeing evergreen or size becomes unknown / apart | — |

### Rules (also written into the claims and the build's docstring)

- **R-1**: only records with check `ok` (locator on the page, numbers and value words in it).
- **R-2**: one claim per plant, attribute and source (several pages of one publisher are one source).
- **R-3**: a one-sided "up to X" is refused where another surviving source gives a range. The engine reads "up to X" as
  X–X.
- **R-4**: growth-form bands (`build_layer.BAND_H / BAND_W`) as QC limits.
- **R-5**: a size at a stated age is written only where no other public source holds an undated mature size. This covers
  Great Plant Picks 10-year sizes, trial plants, patent plants and "N-year-old" plants. It keeps a young-plant size from
  creating a false conflict.
- **R-6**: a record from a reference-only host becomes `crossChecks: [{publisher, url, agrees, note}]` on a claim that has
  its own independent source. No text is kept, and it is never a basis.
- **Gymnosperms**: no flowering month, season or colour.
- **Species / cultivar**:
  - a species value is never written onto a cultivar, and the reverse is also refused;
  - seed entities kept at species rank with a quoted cultivar in the name (Hylotelephium 'Herbstfreude') count as
    cultivars (`cultivar_of`).
- **KB-S3** (`build_layer.py`): where the research layer holds a size, light, moisture or habit, the Wikipedia reading and
  the USDA rule readings (KB-L1 / KB-W1) of that attribute are not written.
- **KB-I1 extended**: a cultivar may inherit a research-layer species claim (site needs only). Its own researched record
  stops inheritance of that attribute.
- **Dates**: a claim's `accessed` is the date in the page cache, not the agent's field.

### How to rebuild (offline, from the cache)

```
python3 -I tools/kb/verify_research.py --offline   # online without --offline: fetches uncached pages
python3 -I tools/kb/build_research_layer.py
python3 -I tools/kb/build_layer.py
python3 -I tools/kb/build_research_layer.py        # again: the core layer it reads for R-5 changed
../Generative-Planting-Dev/.venv/bin/python tools/phase03_1/jsrun.py tools/kb/audit_coverage.js <audit.json>
python3 -I tools/kb/coverage_report.py <round1_audit.json> <audit.json> --md <md> --json <json>
../Generative-Planting-Dev/.venv/bin/python tools/phase03_1/jsrun.py tools/kb/verify_product.js <out.json>
```

To add research, write a batch file in the record format of `RESEARCH_PROTOCOL.md` to `tools/.cache/kb/research/`, register
any new host in `research_sources.json` (as reference only if its terms forbid software collection), then run the four
build steps.

### Numbers (detail in COVERAGE.md)

| | Round 1 | Round 2 |
|---|---|---|
| Core-complete (all 413) | 39 | **217** |
| … on recorded sources only | 10 | **161** |
| Core-complete in the core set (274) | 19 | 103 |
| Operational height and radius | 48 | 306 |
| Mature spread (any) | 59 | 375 |
| Light / moisture recorded by a source | 10 / 10 | 317 / 287 |
| Sizes apart (designer chooses) | 18 | 70 |
| Cultivars with operational height + radius | 0 | 74 |

**The target of 100 fairly complete plants is met (217; 161 on recorded sources alone).**

### Gaps, limits and judgement calls for Kay

1. **Regional evidence is the bottleneck**: 117 plants miss only that, 60 of them cultivars. No public source speaks for
   Vancouver on most perennial cultivars. Routes: designer or nursery records through the survey path; Metro Vancouver Grow
   Green (its site failed TLS on 2026-12-06); KPU by permission.
2. **70 conflicting sizes are kept** (COVERAGE.md lists them). 29 operational sizes that one source gave before are now
   apart. The engine's A-S1 tolerance (25 %) and `operational()` were not touched. Whether nursery cultivar sizes should
   rank above species-wide figures is a design decision, not a data one.
3. **Names the agents flagged**, recorded as found, not resolved:
   - *Salix rosmarinifolia*: sources treat the trade plant as *S. elaeagnos* 'Angustifolia'.
   - Geranium 'Raven' is *G. phaeum*.
   - Baptisia Midnight Prairie Blues = 'Midnite' / patent 'Midnight'.
   - Narcissus 'Lemon Drops' is ambiguous.
   - Ilex 'M + F', Eragrostis 'spec.', Stachys 'pink (Mrs. Magenta)' and Iris germanica 'mixed' are not real cultivar names.
   - One Native Plant Trust Physostegia page looked wrong and was not used.
4. **Lost against round 1**: only evergreen of Cornus canadensis and Schoenoplectus tabernaemontani (NC State vs USDA).
5. **Process note**: in wave 2, before every host was classified, agents read some pages of hosts later classed reference
   only or Shopify. Those records are cross-checks only (R-6). They are not re-fetched and none is a basis.
6. **Not reached**, without working around them: Calscape, Hoffman Nursery, UF/IFAS EDIS (TLS), New Moon, wildflower.org,
   Grow Green Guide (TLS).
7. **Tests** (identical to baseline): placement 49/50, Phase 02.2 19/20, Phase 02.1 23/23.
8. **Discover candidates** change with the records. More plants pass Matrix, Maximal Color and Under Trees roles (COVERAGE.md
   tables). True Meadow and filler roles are unchanged, because their criteria (season of growth, N-fixation, short life)
   were not researched.

---

## Round 1 (2026-12-06): open-source traits layer

Branch `feature/knowledge-base-expansion`, cut from `feature/phase-345-final-integration` @ `95a4253`. The commit that adds
this file is the base for the next agent (Phase 03 corrective work). No UI, Method, Recipe or Placement logic was changed.
No paid AI API was called: **0 requests**. Every value was read by a program from a named source; no plant profile was written
by a language model.

## 1 · What is where

| Path | What | Tracked / public |
|---|---|---|
| `data/knowledge/core_plant_traits.layer.json` | **the new layer**: 367 plant entries (126 additions, the rest identity patches), 3 200 claims, 8 sources | tracked, public |
| `data/knowledge/layers.json` | lists the layer second, `optional: true`, `visibility: public` | tracked |
| `data/knowledge/src/kb_additions.json` | the 126 plant names added (Metro Vancouver / PNW natives, common planted trees and shrubs, regional invasives); the selection is the project's | tracked |
| `data/knowledge/src/kb_taxa.json` | name matching of all 413 entities against GBIF Backbone + VASCAN (accepted name, rank, family, BC status) | tracked |
| `src/mix/facts.js` | the one engine change, two lines: `regional_occurrence` (GBIF counts) is read as regional evidence of level `sightings`; `regional_occurrence` and `native_range` are skipped as facts | tracked |
| `tools/kb/*.py`, `tools/kb/*.js` | acquisition, cleaning, building, audit, verification (section 4) | tracked |
| `tools/kb/out/qc.json` | sizes the build refused, with the sentence, for review | tracked |
| `docs/knowledge-base/SOURCES.md` | every source looked at, its licence/terms, whether used | tracked |
| `docs/knowledge-base/COVERAGE.md` + `data/` | before/after coverage, engine read, per-plant rows | tracked |
| `tools/.cache/kb/` | raw responses, Wikipedia texts, 184 NRCS PDFs, the Urban Tree Database zip (≈69 MB in all) | **git-ignored**; a rebuild reads it without the network |
| `data/knowledge/private/` | the two private layers of earlier rounds | **git-ignored, never pushed**; not read by any KB script |

The layer loads on GitHub Pages with no private file: the private layers answer 404 there, exactly as before, and the
engine says which layers are missing.

## 2 · Sources and licences (detail in SOURCES.md)

Used (all openly licensed or public domain): USDA PLANTS (1 455 claims), Wikipedia EN (1 035; CC BY-SA 4.0, revision id and
a short quoted locator in each claim; confidence 0.55, `unverified`), WCVP via GBIF (271), GBIF occurrence counts + Backbone
(223), VASCAN (84, CC0), USDA NRCS Plant Guides / Fact Sheets (66, size only), City of Vancouver public trees (48, OGL –
Vancouver), USDA Forest Service Urban Tree Database (18, measured crowns).

**KPU Plant Database: not used.** Its copyright page forbids mining or downloading the data "to incorporate into other
software or databases". Only its home and copyright pages were opened. The KPU open textbook (Pressbooks, CC BY) is a
different work whose licence does not cover the database, and it gives ID text, not design attributes. A bulk use needs
written permission from the KPU School of Horticulture. The seed's existing `kpu` source entry stays as a hand reference.

Not used: NC State Plant Toolbox (no licence for the data), MOBOT Plant Finder (no re-publication), Great Plant Picks, Grow
Green, E-Flora BC (copyright; GPP / Grow Green stay in the private layer), PFAF (copyright), POWO (bot challenge, not
bypassed; WCVP read through GBIF instead), USACE National Wetland Plant List (data URL 404 on 2026-12-06).

## 3 · Rules (also written into the claims they produce)

- **P-1** a patch only fills an empty value of the seed (common names, family, growth form, origin, cultivarOf); it never overwrites.
- **P-2** a growth form only from a source: USDA growth habit, or the plant's own article lead plus the family for graminoids and ferns.
- **P-3** `established` only for an exact GBIF Backbone match with a growth form. Genus-only and unresolved names are not matched (10 entities).
- **KB-L1** USDA shade tolerance → light: Low → full sun; Medium → full sun, part shade; High → part shade, shade. Basis `reading` (an inference by stated rule), not a recorded light need.
- **KB-W1** USDA drought + anaerobic tolerance → moisture classes (union). Basis `reading`.
- **KB-I1** a cultivar inherits from its species, attribute by attribute, only light, moisture, soil/pH, hardiness, leaf retention, growth season, N-fixation, lifespan, drought tolerance. It inherits only from openly licensed claims, never a wild-habitat description, and only where the cultivar has no claim of its own for that attribute. Each inherited claim has `knowledgeKind: inherited_attribute`, `basis: inherited`, `inheritedFrom: <claim id>`. **Height, spread, flowering time, colour, habit and form are never inherited.** 196 inherited claims.
- **KB-S1** one document gives at most one height and one spread. Cultivation figures win over wild ones. A figure outside the growth form's band, under 3 cm (height) / 5 cm (spread), 12× apart within one document, or a tree "width" under a tenth of its height is refused and listed in `qc.json`.
- **KB-S2** a new size (Wikipedia, NRCS, Urban Tree Database) is written only where the seed and the earlier public layers hold no size of that kind; the same holds for a Wikipedia habit or form where the seed has one. Reason: the engine reads "up to 30 cm" as 0.3–0.3 m (`range()` in facts.js). A tertiary "up to" figure broke the five-source height agreement of *Arctostaphylos uva-ursi* and took it out of four role pools. With KB-S2 no plant of the baseline loses a fact or changes a size state.
- **Sentence rules for Wikipedia and NRCS text** (`extract_wikipedia.py`; NRCS reuses them):
  - a measurement must name its dimension;
  - organ sizes, record or champion trees, sizes at an age, management sentences (grazing, mowing, trays, spacing), "exceptionally / rarely / sometimes" values and lower bounds ("over 4 ft") are skipped;
  - a cultivar reading only comes from a sentence that opens with that cultivar's name;
  - a sentence about the wild habitat is scope `habitat`;
  - common names are cleaned of list words, brackets, family and scientific names, and names built on a slur.
- **Regional evidence**:
  - VASCAN BC status → `origin_status` at `place:bc`;
  - City of Vancouver tree counts → level `inventory`;
  - GBIF occurrence counts in a box around Metro Vancouver → level `sightings`, which never counts as support (presence of wild or naturalised plants, not suitability);
  - WCVP native range → `place:global`;
  - Urban Tree Database → `place:pnw` (Longview sample, 11 species) or `place:north_america` (pooled US, 7).
- **Unknown stays unknown**:
  - nothing is filled to complete a row, and `F.gaps` still lists what is missing;
  - flower colour is not read for grasses, sedges and ferns (not applicable);
  - for season, evergreen/deciduous counts where no flowering time applies.
- **Conflicts are kept**: all sources stay as claims, and A-S1 reports `agree / near / disagree` (heights disagree for 17 plants, spreads for 3).
- **No relations, roles or methods** were added. The four Methods are unchanged. Relations on record stay at 10.

## 4 · How to rebuild

All with `python3 -I` (needs `pypdf` only for the NRCS step); the JS audits through the repo's headless runner.

```
tools/kb/taxa.py                 # names -> GBIF/VASCAN -> data/knowledge/src/kb_taxa.json
tools/kb/fetch_usda.py           # USDA PLANTS profiles + characteristics -> cache
tools/kb/fetch_wikipedia.py      # article texts (revision ids) -> cache
tools/kb/fetch_regional.py       # CoV trees, GBIF counts, WCVP distributions -> cache
tools/kb/fetch_nrcs_docs.py      # NRCS Plant Guide / Fact Sheet PDFs -> cache
tools/kb/read_utd.py             # Urban Tree Database (checksum-checked) -> cache
tools/kb/extract_wikipedia.py    # stated values from the article texts
tools/kb/extract_nrcs.py         # stated sizes from the PDFs
tools/kb/build_layer.py          # -> data/knowledge/core_plant_traits.layer.json + layers.json entry + tools/kb/out/qc.json
../Generative-Planting-Dev/.venv/bin/python tools/phase03_1/jsrun.py tools/kb/audit_coverage.js <out.json>
python3 -I tools/kb/coverage_report.py <before.json> <after.json> --md <md> --json <json>
../Generative-Planting-Dev/.venv/bin/python tools/phase03_1/jsrun.py tools/kb/verify_product.js <out.json>
```

Every fetcher caches by URL (`kbcommon.get`), identifies itself with a non-commercial research User-Agent, waits between
requests, and stores a 404 as "none". With the cache present, `extract_*` and `build_layer.py` run offline and give the same
layer (the revision string is a hash of the layer's content).

## 5 · Numbers (detail in COVERAGE.md)

| | Before (287 plants) | After (413 plants) |
|---|---|---|
| Core-complete, public layers | 10 | **39** |
| Core-complete, with the local private layers | — | 53 (not published) |
| Mature height / spread | 70 / 10 | 237 / 59 |
| Light / moisture | 10 / 10 | 205 / 221 |
| Flowering period / evergreen | 67 / 70 | 222 / 180 |
| Regional evidence (any) | 45 | 240 |
| Established (usable by Discover) | 239 | 397 |

**The target of 100 core-complete plants is not met.** Spread is the bottleneck (section 6).

## 6 · Gaps and limits

1. **Spread.** 89 plants miss only the spread. No open source states width for most perennials, grasses and shrubs. Options for the next round:
   - written permission from KPU (best regional fit);
   - a licence from NC State;
   - designer-entered values through the existing "Propose missing values" path, recorded as user claims.

   None of these were done here.
2. **Cultivars** (103) are never core-complete by rule: no species size is inherited. Their light, moisture, soil and hardiness are inherited where the species has an open record (27 cultivars are linked to a species).
3. **Wikipedia is tertiary.** Its claims are `unverified`, confidence 0.55. Size, light and habit readings were reviewed by hand in passes; seasons, colours and uses were spot-checked only. Wrong readings are possible; each claim's locator lets a reviewer check it in seconds.
4. **NRCS documents** describe the US range; **Urban Tree Database** values are planted urban trees of the ages sampled (an observation, not a mature size; the pooled-US Japanese maple crown of 12–14.5 m is wide for the species and sits beside the other sources as recorded).
5. **GBIF counts** say a plant is seen around Vancouver (often wild or naturalised), never that it suits a site. The engine keeps them at level `sightings` without support.
6. **Seed findings, left unchanged:**
   - some Carex are labelled `grass` and Mertensia `bulb` in the seed (P-1 forbids overwriting);
   - the Urban Tree Database's regional table lists Longview under Oregon; the claims say Longview, Washington, and note it.
7. **Tests outside this task** (identical on baseline `95a4253`):
   - `tools/phase03_1/run_tests.py` (engine page) does not finish within 300 s;
   - placement tests are 49/50 (A: "no fill plant inside a row plant");
   - Phase 02.2 unit tests are 19/20 (X10, mix tool schemas), while the committed record says 20/20.

   Phase 02.1 is 23/23.
8. Discover candidates are rule-built from the knowledge, so a Method's example plants can change now that more plants pass a role. For example, Matrix Based "Low matrix" draws spikerush, Pyrenean eryngo, prairie dropseed, white wild indigo, yarrow and Virginia wildrye, where it drew Carex scoparia, Iris virginica and kinnikinnick before. The Method and Recipe logic is unchanged.

## 7 · For the next agent

- Start from this branch's head. The layer is optional: removing its entry from `layers.json` restores the baseline knowledge exactly.
- Read facts only through `plantFacts()`; claims of this layer carry `layer: "Core plant traits (open sources)"`, `source.id` and `basis`. Inherited claims are recognisable by `knowledgeKind: inherited_attribute`.
- Do not push `data/knowledge/private/` or anything from `tools/.cache/`.
- If a source licence changes (KPU, NC State), add a fetcher that writes to the cache and a section in `build_layer.py`; keep KB-S2 for any new size source.
