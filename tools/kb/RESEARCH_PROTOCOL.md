# Plant knowledge research protocol (Knowledge Base round 2)

How a researched plant fact enters the public knowledge. Researchers (people or agents) look up plants one by one in
suitable sources: horticultural, botanical, government, trial and nursery documentation. They return research records
in the shape below. `tools/kb/verify_research.py` then re-reads every cited page and keeps a record only when the cited
text is on that page. `tools/kb/build_research_layer.py` turns the kept records into claims of
`data/knowledge/horticultural_research.layer.json`.

## What a record states

One record holds one attribute of one plant, from one source, in our own words and structure:

```json
{
  "plantId": "carex-obnupta",
  "attribute": "mature_spread",
  "value": {"min": 0.6, "max": 0.9, "unit": "m"},
  "raw": "Width: 2-3 feet",
  "source": {"name": "…", "publisher": "…", "url": "https://…", "type": "nursery_spec", "accessed": "2026-12-06"},
  "kind": "horticultural_specification",
  "appliesTo": "species",
  "conditions": "in cultivation",
  "place": "global",
  "placeWhy": ""
}
```

### Fields

- **attribute** is one of:
  - `mature_height`, `mature_spread`: value `{min, max, unit}` with unit m, cm, ft or in. A single figure gives min = max. An "up to X" figure gives min = null, max = X.
  - `light`: value is a list from `full_sun`, `part_shade`, `shade`, `deep_shade`.
  - `moisture`: value is a list from `dry`, `average`, `moist`, `wet`.
  - `flowering_months`: value is a list of month numbers 1–12, only when the source names months.
  - `flowering_season`: value is a list of season words, when the source names only seasons.
  - `flower_colour`: value is a list of plain colour words.
  - `habit`: value is a list from `upright`, `clumping`, `spreading`, `mounding`, `arching`, `vase`, `rounded`, `columnar`, `creeping_mat_like`, `weeping`.
  - `evergreen`: value is true or false.
  - `regional_record`: a record that ties the plant to the Pacific Northwest or BC. Examples: a regional selection programme, a regional extension publication, a regional trial, a botanic-garden collection record. Value is `{"kind": "...", "text": "..."}`.
- **raw** is the exact words on the page that state the value, at most about 20 words. It is a locator for checking, never a description to reuse.
- **source.type** is one of `extension`, `government`, `botanic_garden`, `trial_report`, `academic`, `nursery_spec`, `breeder`, `plant_patent`, `cultivar_registration`, `native_plant_society`, `encyclopedia`.
- **kind** is one of:
  - `recorded_botanical`: a flora or botanical description.
  - `horticultural_specification`: an extension, garden or nursery statement for cultivation.
  - `cultivar_specific`: a statement about this named cultivar.
  - `trial_measurement`: measured in a trial.
  - `regional_observation`: observed or recommended in the region.
- **appliesTo** is `species` or the cultivar name. A species figure is never written for a cultivar, and a cultivar figure is never written for its species.
- **place** is `pnw`, `bc` or `vancouver` only when the source itself speaks for that region (a PNW or BC extension office, Great Plant Picks, a regional trial, a regional native-plant society). Otherwise use `north_america` or `global`. `placeWhy` says why.

## Source rules

Source citation is not database redistribution. This is a non-commercial academic design-research prototype, and plants
are researched the way a landscape designer researches them: per plant, across several sources, each fact checked against
another where possible, and written in this project's own structure.

- Every value comes from a page that states it. Nothing is estimated, converted from another attribute, or taken from memory. "Not found" is a valid answer.
- Wikipedia is not used by this layer; the first round already reads it (as an unverified, tertiary source).
- **A copyright notice alone does not exclude a source.** Garden, university, extension, trial, breeder and nursery pages are cited one fact per record, with the page; their text, images and data structure are never copied.
- **Reference only:** a site whose terms explicitly forbid scraping, crawling, data mining or incorporating its data into software or databases is listed in `research_sources.json` → `restricted_hosts`. Examples: KPU Plant Database, Missouri Botanical Garden, standard Shopify shop terms, Plant Delights. Such a site:
  - is never fetched by the scripts;
  - is never the basis of a public claim;
  - may support a cross-check. A record a researcher read there is kept only as `crossChecks: [{publisher, url, agrees}]` on a claim that rests on an independent source, with no text kept (rule R-6).
- Do not spend effort on terms beyond a glance at the footer or the terms link. Bot challenges (Cloudflare), logins, paywalls and TLS errors are never bypassed.
- Prefer two independent sources for sizes. Keep both when they differ: the engine reports `agree / near / disagree` (A-S1), and the designer chooses where they disagree.

## Rules of the build (`build_research_layer.py`)

- **R-1** keep only records whose locator `verify_research.py` found on the cited page, with numbers and value words in the locator.
- **R-2** one claim per plant, attribute and source.
- **R-3** an "up to X" figure is written only where no other source gives a range.
- **R-4** sizes outside the growth form's band are refused.
- **R-5** a size at a stated age (Great Plant Picks 10-year size, trial or patent plants) is written only where no other public source holds a mature size.
- **R-6** reference-only sites are cross-checks, never a basis (see above).
- A species value is never written onto a cultivar, and a cultivar value is never written onto its species.

## Waves of this round

1. **Scripts:** NC State Plant Toolbox, every plant (`read_ncstate.py`); Great Plant Picks, the 23 matching plants (`read_gpp.py`, headless Chrome).
2. **Wave 1 and wave 2:** research agents, one task file each (`tools/.cache/kb/research/task_*.json`, brief `AGENT_BRIEF.md`). Pages were read with curl, not with a summarising fetch tool.
3. **Wave 3:** the attributes still missing, plus a second independent source for single-source sizes (`crossCheck`).
