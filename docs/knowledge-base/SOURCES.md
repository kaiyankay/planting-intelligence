# Knowledge Base — sources, terms and how each was used

## Round 3 (2026-12-26): records for the plants of the two design cases

Layers `data/knowledge/design_case_records.layer.json` and `data/examples/ubc-main-mall/knowledge/case_records.layer.json`:
41 + 7 claims. No new source: every record rests on a source already registered in round 2 under the
terms quoted below, on a page read on 2026-12-26, with the page's own words for the value kept as the locator.

| Source | id | class | claims |
|---|---|---|---|
| World Checklist of Vascular Plants (via GBIF distributions) | `wcvp` | OPEN | 8 |
| VASCAN, the Database of Vascular Plants of Canada | `vascan` | OPEN | 7 |
| Royal Horticultural Society plant pages | `rhs` | CITE-FACTS | 6 |
| Digging Dog Nursery | `digging_dog` | CITE-FACTS | 4 |
| Beth Chatto's Plants & Gardens | `beth_chatto` | CITE-FACTS | 3 |
| Chicago Botanic Garden plant evaluation reports | `chicago_botanic` | CITE-FACTS | 3 |
| Prairie Nursery plant pages | `prairie_nursery` | CITE-FACTS | 3 |
| California Flora Nursery plant pages | `calflora_nursery` | CITE-FACTS | 2 |
| Las Pilitas Nursery | `las_pilitas` | CITE-FACTS | 2 |
| Prairie Moon Nursery plant pages | `prairie_moon` | CITE-FACTS | 2 |
| US Perennials | `us_perennials` | CITE-FACTS | 2 |
| Clemson Cooperative Extension Home & Garden Information Center | `clemson_hgic` | CITE-FACTS | 1 |
| Farmyard Nurseries plant pages | `farmyard_nurseries` | CITE-FACTS | 1 |
| Minnesota Wildflowers field guide | `minnesota_wildflowers` | CITE-FACTS | 1 |
| North Creek Nurseries plant library | `north_creek` | CITE-FACTS | 1 |
| US National Park Service | `nps` | CITE-FACTS | 1 |
| The Watershed Nursery Cooperative | `watershed_nursery` | CITE-FACTS | 1 |

Read and not used:

- **Flora of North America** (floranorthamerica.org): not fetched. Its robots.txt disallows AI agents by name and states
  `ai-train=no, use=reference`. efloras.org, which serves the same flora, was not fetched either.
- **Boething Treeland Farms** (boethingtreeland.com): its Legal Info says the content "may not be reproduced or
  distributed, copied, or otherwise used, except with the prior express permission". Added to `restricted_hosts`.
- **Plants For A Future**: stays unused (© PFAF, no open licence, as in round 2). Seven readings an agent checked were
  left out of the batch.
- **Montana Field Guide**: its Data Use Terms forbid automated extraction; not used.
- **USDA NRCS / PLANTS**: public domain, and not reachable from this machine on 2026-12-26 (timeouts, 403). Not worked
  around; no archive copy was fetched.
- Not readable and not worked around: calscape.org (403), Jepson eFlora (bot challenge), Theodore Payne (captcha),
  Mt. Cuba Center (403), promessedefleurs.ie (timeout), the University of Minnesota Digital Conservancy (403).
- **Crawl delays**: Beth Chatto and Farmyard Nurseries ask `Crawl-delay: 10` in robots.txt. Both are now recorded as
  `crawlDelay` in `tools/kb/research_sources.json` and `tools/kb/verify_research.py` waits that long between two requests
  to one host. On 2026-12-26, before reading the robots.txt, the research agents made five requests to Beth Chatto at
  once and five to Farmyard Nurseries about three seconds apart.

## Round 2 (2026-12-06): plant-by-plant horticultural research

Layer `data/knowledge/horticultural_research.layer.json` (public, optional, listed after the core layer in `layers.json`):
3 004 claims on 389 plants from 89 sources and 888 cited pages. Every claim names its page, keeps a short locator (the
page's own words for the value, at most 20 words), the conditions the page states and its place
(north_america / uk / pnw / global), and was checked by `tools/kb/verify_research.py` against the page itself before the
build accepted it (3 227 of 3 578 records passed; the rest are listed in `tools/kb/out/research_qc.json` with the reason).

**How sources are used (project lead's rule, 2026-12-06).** Citing a fact is not redistributing a database. This is
non-commercial academic landscape-architecture research, done the way a designer consults extension services, botanic
gardens, trial reports, breeders and nurseries. A copyright notice alone does not exclude a source: an objective fact
(a height, a flowering month) is recorded in this project's own structure with its source, its conditions and a short
locator, and no description, image or database structure is copied.

- **OPEN**: public domain or an open licence (USDA, US plant patents, FEIS, NRCS).
- **CITE-FACTS**: copyright on text and images, no clause against software collection; individual facts cited per plant.
- **REFERENCE ONLY**: terms explicitly forbid scraping, crawling, data mining or incorporation into software or databases.
  Such a source may be consulted by a person and used to check a fact, but it is never fetched by the scripts and never
  the basis of a public claim. Where one was read, it appears only as `crossChecks` on a claim that has its own
  independent source (`{publisher, url, agrees, note}`, no text kept).

**KPU Plant Database, Missouri Botanical Garden, Cornell**: reference only. Their terms forbid incorporating their data
into other software or databases, so no script or agent fetched them in this round and no claim rests on them. A designer
can still look a plant up there and compare; the seed's `kpu` entry remains that hand reference.

**Wikipedia**: auxiliary only. It stays in the core layer (CC BY-SA, `unverified`, confidence 0.55), but where this
layer holds a size, light, moisture or habit for a plant, the Wikipedia reading of that attribute is no longer written
(rule KB-S3, `build_layer.py`). It is never a source of this layer.

### Sources with claims in the layer

| Source | Class | Speaks for | Terms found (2026-12-06) | Claims · plants |
|---|---|---|---|---|
| NC State Extension Gardener Plant Toolbox | CITE-FACTS | US | No licence or terms stated for text or data (images carry their own licences). NC State Extension guidance for its writers: "You can use the facts presented in copyrighted material. You cannot, however, present those facts in the same way" (marketing.ces.ncsu.edu/guidelines-for-agent-columns). Labelled facts cited per plant with the page; text not reproduced. Read by tools/kb/read_ncstate.py, 2026-12-06. | 1331 · 187 |
| Royal Horticultural Society plant pages | CITE-FACTS | UK | "© The Royal Horticultural Society"; no general data terms on plant pages. UK database right: individual facts only, never a substantial part. | 305 · 112 |
| Great Plant Picks (Elisabeth C. Miller Botanical Garden) | CITE-FACTS | PNW / BC | Only an image and logo policy; text and photos © Great Plant Picks / Elisabeth Carey Miller Garden. A regional selection programme for gardens west of the Cascades from Eugene to Vancouver BC; facts cited per plant. | 136 · 23 |
| Lurie Garden plant pages (Millennium Park, Chicago) | CITE-FACTS | US | "© 2026 Lurie Garden. All Rights Reserved."; only a privacy policy, no data terms. Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 113 · 37 |
| Promesse de Fleurs cultivar pages | CITE-FACTS | IE | Terms forbid commercial reproduction only. Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 112 · 30 |
| Chicago Botanic Garden plant evaluation reports | CITE-FACTS | US | Published research reports; measured trial facts cited per cultivar. | 110 · 37 |
| Prairie Moon Nursery plant pages | CITE-FACTS | US | "© Prairie Moon Nursery All Rights Reserved"; no terms on data. A grower's specification, cited per fact. | 86 · 53 |
| North Creek Nurseries plant library | CITE-FACTS | US | Terms cover sales only; "© North Creek Nurseries. All Rights Reserved". A grower's specification, cited per fact. | 76 · 42 |
| Beth Chatto's Plants & Gardens | CITE-FACTS | UK | Terms and conditions cover sales only; no clause on reuse of facts or automated reading. Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 61 · 15 |
| Perennials.com (Valleybrook International Ventures) | CITE-FACTS | CA | "No material from the Website ... may be copied, reproduced, republished ..." (text and images are not reproduced). Copyright notice on site content; no explicit ban on software collection found. Individual facts cited per plant (project lead's rule 2026-12-06: a copyright notice alone does not exclude a source). | 57 · 11 |
| Landscape Plants, Oregon State University Department of Horticulture | CITE-FACTS | US | "Copyright © 2026 Oregon State University"; no reuse clause for facts. Individual facts cited with the page. | 44 · 24 |
| Native Plant Trust Go Botany / plant finder | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 43 · 30 |
| J. Parker's bulb and plant pages | CITE-FACTS | UK | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 35 · 10 |
| The Morton Arboretum tree and plant pages | CITE-FACTS | US | Copyright notice on site content; facts cited per plant. | 32 · 16 |
| Pleasant Run Nursery | CITE-FACTS | US | Terms cover wholesale sales only. Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 30 · 13 |
| US plant patents (USPTO, read through Google Patents) | OPEN | US | US patent text is not subject to copyright restrictions (USPTO terms of use); USPTO credited as the source. | 30 · 18 |
| Fire Effects Information System (USDA Forest Service) | OPEN | US | US public domain: "Information presented on the Forest Service website is considered public information and may be distributed or copied" (credit requested). | 24 · 18 |
| UT Gardens / University of Tennessee | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 22 · 14 |
| Prairie Nursery plant pages | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 21 · 14 |
| Hima Nursery native plant pages | CITE-FACTS | US | No terms page or copyright clause found on the site (2026-12-06). Facts cited per plant. | 19 · 10 |
| UConn Plant Database (M. H. Brand) | CITE-FACTS | US | "Public use via the Internet for non-profit and educational purposes is permitted." Cited: Brand, M. H. UConn Plant Database. | 19 · 11 |
| California Flora Nursery plant pages | CITE-FACTS | US | "All images and text copyright© 2026 California Flora Nursery. All Rights Reserved."; no data terms. Facts cited per plant; text not reproduced. | 17 · 14 |
| Claire Austin Hardy Plants | CITE-FACTS | UK | "None of this material may be used without our written permission" (material = text, images, design; not reproduced). Copyright notice on site content; no explicit ban on software collection found. Individual facts cited per plant (project lead's rule 2026-12-06: a copyright notice alone does not exclude a source). | 17 · 4 |
| Farmyard Nurseries plant pages | CITE-FACTS | UK | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 17 · 4 |
| NVK Nurseries plant pages | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 17 · 8 |
| East Multnomah Soil & Water Conservation District native plant guide | CITE-FACTS | PNW / BC | Public conservation district (Portland, Oregon) recommending native plants for the region. Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 16 · 12 |
| Plants To Grow (Perennial Landscapes) | CITE-FACTS | US | Copyright on all works (images and text not reproduced). Copyright notice on site content; no explicit ban on software collection found. Individual facts cited per plant (project lead's rule 2026-12-06: a copyright notice alone does not exclude a source). | 14 · 4 |
| USDA NRCS plant guides and fact sheets | OPEN | US | US public domain. | 11 · 8 |
| Minnesota Wildflowers field guide | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 9 · 8 |
| Oregon State University Extension Service publications | CITE-FACTS | PNW / BC | "© Oregon State University"; no reuse clause for facts. Regional (Oregon / maritime Pacific Northwest) extension guidance; facts cited with the publication. | 9 · 6 |
| University of Washington (Botanic Gardens; restoration plant sheets) | CITE-FACTS | PNW / BC | University pages; no data terms. Seattle / Pacific Northwest. Facts cited per page. | 9 · 5 |
| Digging Dog Nursery | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 8 · 6 |
| USDA Forest Service Celebrating Wildflowers (Plant of the Week; regional wildflower guides) | OPEN | US | US public domain: "Information presented on the Forest Service website is considered public information and may be distributed or copied" (credit requested). | 8 · 4 |
| Colesville Nursery | CITE-FACTS | US | Terms cover wholesale sales only. Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 7 · 2 |
| Restore Habitat PNW plant pages | CITE-FACTS | PNW / BC | "© 2025 Restore Habitat PNW"; no terms page. A Pacific Northwest native-plant source; facts cited per plant. | 7 · 1 |
| Blazing Star Gardens | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 6 · 2 |
| Izel Native Plants | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 6 · 3 |
| Pacific Bulb Society wiki | CITE-FACTS | US | A 501(c)3 educational society wiki; no terms restricting reuse of facts. Facts cited per plant. | 6 · 6 |
| Provender Nurseries plant pages | CITE-FACTS | UK | Terms (PDF) cover trade sales only. Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 6 · 2 |
| US Perennials | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 6 · 5 |
| Clemson Cooperative Extension Home & Garden Information Center | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 5 · 4 |
| Purdue Arboretum Explorer | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 5 · 3 |
| Brent and Becky's Bulbs | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 4 · 3 |
| Hardy Fern Foundation fern library | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 4 · 4 |
| Holland Bulb Farms | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 4 · 1 |
| Kimmel Orchard & Vineyard plant pages | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 4 · 1 |
| Kwekerij De Hessenhof | CITE-FACTS | NL | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 4 · 1 |
| University of Wisconsin–Madison Extension Horticulture | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 4 · 3 |
| Avon Bulbs | CITE-FACTS | UK | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 3 · 2 |
| Colorblends | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 3 · 2 |
| Hansen's Northwest Native Plant Database | CITE-FACTS | US | Home page did not answer the terms check; no restricting terms seen on the cited page. Facts cited per plant. | 3 · 1 |
| Missouri Department of Conservation field guide | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 3 · 1 |
| Old House Gardens heirloom bulbs | CITE-FACTS | US | "© 1993-2026, Old House Gardens. All rights reserved."; no data terms. Facts cited per plant. | 3 · 1 |
| Plantas Nativa native plant nursery (Bellingham, WA) | CITE-FACTS | PNW / BC | No terms page found. A Pacific Northwest native-plant nursery; facts cited per plant. | 3 · 1 |
| Prairie Restorations, Inc. | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 3 · 3 |
| Sevenoaks Native Nursery (Albany, OR) | CITE-FACTS | PNW / BC | "© 2026 Sevenoaks Native Nursery / All Rights Reserved"; terms cover sales only. A Pacific Northwest native-plant nursery; facts cited per plant. | 3 · 3 |
| A Cultivated Art nursery | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 2 · 1 |
| Boone County Arboretum | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 2 · 1 |
| Bumbee's native plants | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 2 · 1 |
| Garry Oak Ecosystems Recovery Team (GOERT) | CITE-FACTS | PNW / BC | A BC recovery team for Garry oak ecosystems; regional native-plant guidance. Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 2 · 1 |
| Plant Select (Denver Botanic Gardens / Colorado State University) | CITE-FACTS | US | "Please contact us for permission to use stories or photos." Stories and photos are not used; individual facts cited per plant. | 2 · 1 |
| Pride's Corner Farms | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 2 · 2 |
| Pure Air Natives | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 2 · 1 |
| Sandy's Plants | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 2 · 1 |
| Shire Plants | CITE-FACTS | UK | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 2 · 1 |
| The Watershed Nursery Cooperative | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 2 · 1 |
| University of Arkansas Cooperative Extension | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 2 · 1 |
| Calvin University native gardens | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 1 · 1 |
| Earth Revival native plants | CITE-FACTS | CA | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 1 · 1 |
| Ecological Gardening (Salt Spring Island, BC) | CITE-FACTS | PNW / BC | "© 2026 Ecological Gardening"; no terms page. A BC native-plant source; facts cited per plant. | 1 · 1 |
| Intrinsic Perennial Gardens | CITE-FACTS | US | "Copyright ©2025 Intrinsic Perennial Gardens"; no terms on data. | 1 · 1 |
| Jackson & Perkins | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 1 · 1 |
| Kiefer Nursery | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 1 · 1 |
| Las Pilitas Nursery | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 1 · 1 |
| Minnesota Board of Water and Soil Resources | CITE-FACTS | US | Minnesota state agency publication. Facts cited per plant. | 1 · 1 |
| Missouri Wildflowers Nursery | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 1 · 1 |
| Native Here Nursery | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 1 · 1 |
| Native Plant Society of Texas | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 1 · 1 |
| Natural Lands (Stoneleigh garden) | CITE-FACTS | US | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 1 · 1 |
| North American Native Plant Society | CITE-FACTS | CA | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 1 · 1 |
| North Shore Plant Club (Winnetka) | CITE-FACTS | US | Terms protect site content and its compilation; not reproduced. Copyright notice on site content; no explicit ban on software collection found. Individual facts cited per plant (project lead's rule 2026-12-06: a copyright notice alone does not exclude a source). | 1 · 1 |
| Not So Hollow Farm (Ontario native plants) | CITE-FACTS | CA | Copyright notice on site text and images only; no terms page forbidding reuse of facts, data compilation or automated reading was found (checked 2026-12-06). Individual facts cited per plant with the page; text not reproduced. | 1 · 1 |
| Penn State Extension | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 1 · 1 |
| Putnam Hill Nursery | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 1 · 1 |
| Roundstone Native Seed | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 1 · 1 |
| Sooner Plant Farm | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 1 · 1 |
| UF/IFAS Extension (EDIS) fact sheets | OPEN | US | CC BY-NC-ND 4.0 (text); facts cited, no text reproduced. | 1 · 1 |
| US National Park Service | CITE-FACTS | US | US public domain (federal government work). | 1 · 1 |
| University of Illinois Extension | CITE-FACTS | US | Copyright notice on site content; no explicit ban on scraping, data mining or database incorporation seen (footer / terms glance, 2026-12-06). Individual facts cited per plant; no text or image reproduced. | 1 · 1 |

Registered but with no claim in the layer (records refused by the checks, or none found): Washington State University Extension publications, University of Minnesota Extension, Mt. Cuba Center trial reports, University of Nebraska–Lincoln Backyard Farmer, Utah State University Extension, Intrinsic Introductions (introducer catalogue).

**Reference only** (terms explicitly forbid scraping, crawling, data mining or incorporation into software or databases; never fetched by the scripts, never a basis): plantdatabase.kpu.ca, missouribotanicalgarden.org, cornell.edu, provenwinners.com, monrovia.com, burkeherbarium.org, biology.burke.washington.edu, wnps.org, waltersgardens.com, wildflower.org, gov.bc.ca, fieldstonegardens.com, olddairynursery.com, burford.co.uk, cavanos.com, tendnativeplants.com, plantdelights.com, plantlust.com, gardencentermarketing.com, plants.skh.com, dutchbulbs.com, brecks.com, ebben.nl.
Cross-checks they support on independently sourced claims: cavanos.com 14, ebben.nl 10, plantdelights.com 10, olddairynursery.com 10, burford.co.uk 7, tendnativeplants.com 5, dutchbulbs.com 5, fieldstonegardens.com 4, plants.skh.com 3.


### Not reached

Sites that answered with a bot challenge, 403 or a TLS error were not worked around (no other user agent, proxy or cache):
Calscape, Hoffman Nursery, UF/IFAS EDIS (TLS), New Moon Nursery, wildflower.org, Metro Vancouver Grow Green Guide (TLS).
Shopify shops are not used: their standard terms forbid automated collection.

**An honest note on process.** In the second wave, before every host had been classified, research agents read some pages
of hosts that were later classed reference only (the hosts listed with cross-check counts above) or Shopify. None of
those pages is a basis of any claim: the build turns such records into cross-checks only (rule R-6), and verification does
not fetch them again.

---

## Round 1 (2026-12-06): open sources

Corrections since round 1: NC State Extension Gardener Plant Toolbox and Great Plant Picks are now used, as CITE-FACTS
sources cited fact by fact (see above). KPU and MOBOT are reference only, as before. The rest of the table stands.

Checked 2026-12-06. "Used" means values from the source are in the public layer `data/knowledge/core_plant_traits.layer.json`.
A source that was not used in bulk can still be cited by hand, as the seed already does.

| Source | What it offers | Licence / terms found | Used? |
|---|---|---|---|
| **KPU Plant Database** (plantdatabase.kpu.ca) | height, spread, exposure, soil, habit, form, texture, flowering, colour, landscape use, hardiness for many cultivars | `/Copyright`: "Users are not permitted to mine or download our web pages, images, data or text in order to mount them on their own servers for public use … or to incorporate into other software or databases." | **No.** Not fetched beyond the home and copyright pages. The seed's vocabulary for exposure (full sun · part sun/part shade · filtered shade · deep shade) already follows KPU's categories, and the seed's source entry `kpu` stays as a reference for designers to look plants up by hand. A bulk use needs written permission from KPU School of Horticulture. |
| **KPU open textbook** (kpu.pressbooks.pub/plant-identification) | plant ID text | Pressbooks open textbook (CC BY licence on the book itself); its licence does **not** extend to the Plant Database | Not used: it gives identification text, not structured design attributes for these plants. |
| **USDA PLANTS** | growth habit, duration, height, shade / drought / anaerobic tolerance, pH, soil texture, bloom period, leaf retention, flower colour, growth rate, foliage texture, N-fixation, lifespan | US public domain (credit requested) | **Yes** — read through the PLANTS web service for every resolved species; cultivar rows ignored. |
| **USDA NRCS Plant Guides / Plant Fact Sheets** | species descriptions with stated height and width | works of the US Government, public domain (credit "USDA, NRCS. Plant Guide", authors named in each PDF) | **Yes** — the PDF linked from each species' PLANTS profile (184 PDFs, 115 plants), read for **size only** by the same sentence rules as Wikipedia (`tools/kb/fetch_nrcs_docs.py`, `extract_nrcs.py`). |
| **Urban Tree Database** (USDA Forest Service, McPherson, van Doorn & Peper 2016, updated 2020, doi:10.2737/RDS-2016-0005) | measured street and park trees: DBH, height, crown diameter, in 17 US climate regions; Pacific Northwest reference city Longview | metadata use constraint: "can be used without additional permissions or fees"; citation requested | **Yes** — crown diameters of the measured trees (`tools/kb/read_utd.py`), the Pacific Northwest sample where one exists, as an **observation** of planted trees, never as a mature size. 1.08 MB archive checked against its published checksum. |
| **GBIF Backbone + occurrence index** | accepted names, synonyms, families; occurrence counts | Backbone CC BY 4.0; occurrence records carry their own licences, only counts are kept | **Yes** — identity (taxonomy matching) and Metro Vancouver occurrence counts. |
| **VASCAN** (Canadensys) | accepted name in Canada, provincial status (BC native / introduced), English names | CC0 | **Yes** — BC origin status and common names. |
| **WCVP** (via GBIF distributions) | native range by TDWG area | CC BY 4.0 | **Yes** — native range. |
| **POWO** (Kew) | taxonomy, native range | site answered automated requests with a bot challenge | **No** — not bypassed; WCVP (the same distribution data) read through GBIF instead. |
| **World Flora Online** | taxonomy | CC BY 4.0 | Not needed: GBIF + VASCAN settled every name that could be settled. |
| **City of Vancouver public trees** | planted trees per species | Open Government Licence – Vancouver | **Yes** — inventory counts (regional evidence "planted"). |
| **Wikipedia (English)** | prose: size, light, moisture, soil, flowering, colour, habit, uses | CC BY-SA 4.0 | **Yes** — values read by stated patterns from the cited revision; each claim keeps the revision id and a short attributed locator. Tertiary, so confidence 0.55 and "unverified". |
| **NC State Extension Gardener Plant Toolbox** | structured height / width / light / soil for many horticultural plants | no licence stated for text or data (images individually CC BY); no terms page found | **No** — licence unclear; not copied. A good candidate if NC State grants reuse. |
| **Missouri Botanical Garden Plant Finder** | horticultural attributes | Conditions of use: no re-publication, no downloading pages to mount on own servers | **No** (existing seed claims from planting-db stay as they were). |
| **Great Plant Picks** | PNW selections | © Great Plant Picks / Elisabeth C. Miller Garden; no reuse licence | **No** — stays in the private layer as before. |
| **Grow Green Guide** (Metro Vancouver) | regional plant list with sizes | copyright notice not resolved; the site did not answer on 2026-12-06 | **No** — stays private. |
| **E-Flora BC** | BC flora | "All content … covered by Canadian Copyright Law" | **No** — VASCAN used for BC status instead. |
| **Plants For A Future** | height, width, soil, shade, moisture | © PFAF, no open licence | **No.** |
| **USACE National Wetland Plant List** | wetland indicator (moisture) | US public domain | Not used: the list site returned 404 for the static data on 2026-12-06. A candidate for the next round. |

Wikipedia share-alike: because claims carry short quotations of CC BY-SA text, the layer as a whole is offered under CC BY-SA 4.0
with attribution to the Wikipedia contributors and to the other sources above. Facts themselves (a height, a month) are not
copyrightable; the quotations are kept short and exist only so a value can be checked against its revision.
