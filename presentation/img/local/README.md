# Local classroom material (not published)

This folder holds real material from the three tools compared on page 03A Method Transfer.
Git ignores everything here except this note and `fetch.ps1`, so the files never reach the
repository or the published preview. Where the files are absent, page 03A shows the three
redrawn figures instead (`?figures=drawn` shows that version on a machine that has the files).

## Conditions of use

| Tool | Source | Condition found on the vendor's site | How it is used here |
|---|---|---|---|
| Vectorworks Landmark | Vectorworks 2026 online help (app-help.vectorworks.net) | Site content may not be reused without permission | Shown in the room with the source named. Not published |
| Land Kit | landkit.design/plant | No terms of use stated | Shown in the room with the source named. Not published |
| Pollinator Pathmaker | pollinator.art (About: How it Works, Living Artworks) | Images may not be reused without permission | Shown in the room with the source named. Not published |

Before any of this material is published (website, portfolio, paper), ask each vendor for permission.

## Files and what is shown

All files are saved unchanged. Cropping, placing on the white page and (for the dark Land Kit
workspace) inverting to a white ground are done in the browser by `js/tools.js` and `css/cd.css`.
In the Refinement round each tool shows one main image and two details; `vw_massing.png`,
`lk_pattern.png` and `pp_painting.webp` are no longer on the page.

| File | Page it comes from | Part shown |
|---|---|---|
| `vw_area2.png` | help: Creating landscape areas | the 2D landscape area with its percentage tag |
| `vw_area.png` | help: Creating landscape areas | plan and 3D view of a landscape area |
| `vw_data.png` | help: Adding plants to the design | the plant data filter |
| `vw_massing.png` | help: Adding plants to the design | plant massing along a boundary |
| `lk_workflow.png` | landkit.design/plant | the planted plan; the head of the Planting Workflow panel; its plant filter |
| `lk_sun.png` | landkit.design/plant | sun exposure analysis layer |
| `lk_pattern.png` | landkit.design/plant | pattern layout |
| `pp_plan.webp` | pollinator.art/about/how-it-works | the planting plan |
| `pp_plants.webp` | pollinator.art/about/how-it-works | two plant paintings |
| `pp_garden.png`, `pp_painting.webp` | pollinator.art/about/living-artworks | the rendered garden |

`lk_workflow.png` is the vendor's own screenshot and its panel includes a key field that the vendor
left filled in. That part of the panel is never shown: keep it outside any new crop.

The other files fetched by `fetch.ps1` were looked at and are not used on the page.

## The three pictures on page 03 (Kay, 2026-12-12)

Kay chose one picture per tool and gave the addresses. Each was downloaded once and kept unchanged
(`*_original.jpg`); the page shows a copy cropped to 3 : 2 with no resizing, so all three have one frame.

| File | Original | Source | Crop (x, y, w, h of the original) | Taken out |
|---|---|---|---|---|
| `vw_bim.jpg` | `vw_bim_original.jpg`, 1864 × 1088 | vectorworks.net/storage/media/lp/bim-for-landscape/extract-from-BIM-models.jpg (Vectorworks, BIM for Landscape page) | 844, 168, 1002, 668 | the window, toolbars and plant list; the plan only |
| `lk_island.jpg` | `lk_island_original.jpg`, 1578 × 1016 | images.squarespace-cdn.com/content/v1/611ffd4b87c1b24b98fabb3e/1633891666209-TCSZ9YC12DAKSR1BU47W/ISLAND_NE____.png (Land Kit's own site, hosted by Squarespace) | 100, 96, 1377, 918 | empty grey ground and the edge of a path |
| `pp_bozar.jpg` | `pp_bozar_original.jpg`, 1200 × 973 | fotoexpositie.nl/exposities_beelden/bozar_ecosystemen_3.jpg (a page on the exhibition at Bozar showing Pollinator Pathmaker by Alexandra Daisy Ginsberg) | 0, 104, 1200, 800 | the site's menu, title and player controls |

Kay's judgement (2026-12-12): the three pictures are public and can be found and downloaded through Google, so Kay
sees no copyright problem in using them. None of the three pages states a licence for reuse. They stay in this
ignored folder, shown with the source named, until Kay decides to publish. The earlier pictures (`vw_area.png`, `lk_workflow.png`,
`pp_garden.png`) are no longer on the page.

## On another computer

Run `fetch.ps1` in this folder once (it downloads the same files from the vendors' pages), then
reload the Narrative.
