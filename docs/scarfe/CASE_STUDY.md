# Scarfe Courtyard · a small-scale design case

2026-12-25. Branch `feature/scarfe-courtyard`.

> **This describes the earlier round (2026-12-25), kept as a record.** The site no longer comes with these three
> schemes. Its example since 2026-12-26 is one design on the five existing beds: see [README.md](README.md), *The
> example*. The three schemes of this document are kept in [round2/schemes.round2.json](round2/schemes.round2.json), and
> the brief they were made under is in git at `6e6b232` (`data/scarfe/brief.json`, version 2).

The same tool as Main Mall, used on a different kind of problem. Main Mall is eleven beds and about 4,800 plants set out
by mixes. Here the whole design is one bed of 30 m² in a courtyard that is already planted: one tree, a few shrubs and
the ground around them, decided plant by plant.

Everything below was done in the application through its own controls, in the order of its five stages. No application
code was changed for this case. The only files written are case data: the brief (`data/scarfe/brief.json`) and the three
designs (`data/scarfe/schemes.json`, exported by the application). What the tool could not do, or did awkwardly, is listed
in [TOOL_ISSUES.md](TOOL_ISSUES.md).

Open it: `http://localhost:8831/?project=scarfe`. On a browser with no saved project the Start page lists the three
designs; each opens in 05 Design Review.

## The brief

A hypothetical brief, labelled as such in the application (no client was asked):

> The garden between the library wing and the centre block of the Neville Scarfe Building is already planted. Keep every
> existing tree, the stream channel, the storm basin and the existing beds as they are: what grows in the beds today has
> not been surveyed. Add one small planting where the site suits it, small enough to be designed plant by plant: one
> small tree as its focus, a few shrubs beside it, and a ground layer around them. Prefer plants of the Pacific Northwest
> where the records support them. Keep mown lawn between the new planting and the paths. No permanent irrigation:
> hand-watering in the first two summers only. One cut-back a year.

![Start page with the brief](screenshots/00_start_project_brief.jpg)

## 01 Site Setup · reading what is there

The site model was read, not edited. What it gave for this case:

- **Existing trees.** Three trees stand in the middle of the courtyard, each with a record from the UBC inventory:
  a willow (*Salix* sp., 13.9 m), a weeping white pine (*Pinus strobus* 'Pendula', 3.7 m) and a strawberry tree
  (*Arbutus unedo*, 5.5 m). Their crown radii are measured values. All three were marked *Retain*. A cornelian cherry
  stands south of the lawn and nine vine maples stand along the walls.
- **Ground.** Seven plantable pieces, 398 m²: five existing beds (215 m²) whose planting is not surveyed, and two
  lawns. Two of the beds are provisional: their record lies on a hard-surface record, to verify on site.
- **Sun.** The courtyard is closed on three sides. The sun exposure layer shows one piece of ground that is sunny: the
  south pocket of Lawn B, south of the storm basin, with 6 to 9 hours in summer and 2 to 3 in winter.
- **Unknown.** Soil, drainage and moisture have no record, and the application says so.

![Sun exposure](screenshots/01_sun_exposure_plan.jpg)
![An existing tree and its record](screenshots/01_existing_tree_record_arbutus.jpg)

## 02 Spatial Planning · where the small design goes

The brief was applied as conditions (recorded as assumptions, editable): the five existing beds are
*existing planting kept* (215 m²), Lawn A (21 m²) is *lawn kept*, and Lawn B is *open to a new planting*
(163 m²).

![The role of each piece in the brief](screenshots/02_condition_role_in_the_brief.jpg)

One bed was drawn by hand with the polygon tool inside the sunny pocket of Lawn B and offset inward by 0.25 m:

| Sun glade | |
|---|---|
| Area | 30.1 m² |
| Sun, summer | 7.9 h (6.0 to 8.3) |
| Slope | 3.1 % (0.5 to 11.0) |
| Under existing crowns | 0.0 m² |
| Soil | unknown |
| Around it | at least about 1 m of mown lawn to every path; the north edge follows the basin |

![The bed being drawn](screenshots/02_bed_being_drawn.jpg)
![Bed details](screenshots/02_bed_details_sun_glade.jpg)

The zone classifications were run on the bed. Each returned a single class for the whole bed (*Sun ≥ 6 h · Open sky*,
*Path ≥ 1 m*): at 30 m² the bed is one condition. The planting is therefore structured by the designer, not by zones.

## 03 Planting Strategy · choosing single plants with the knowledge base

**The tree.** The Plant Database was filtered to trees and read against the bed (48 fit by light). Three were compared
from their records:

| | Vine maple | White fringetree | Star magnolia |
|---|---|---|---|
| Origin status | native in British Columbia (VASCAN) | no record (native range on record: eastern United States) | no record |
| Drought tolerance | low (USDA PLANTS) | no record | low (USDA PLANTS) |
| Moisture | sources differ: *dry* (Great Plant Picks), *moist* (NC State) | *moist* (Great Plant Picks); *dry, moist, wet* (NC State) | *moist, wet* (NC State) |
| Mature spread on record | 4.6 to 6.1 m | 3.7 to 6.1 m | 3.0 to 4.6 m |
| Spread and height used in the design | 5.33 m, 6.1 m | 4.88 m, 7.62 m | not used |
| Flowering months on record | Apr to Jun | May | |

Vine maple was chosen for scheme A: it is the one of the three with a native record, and nine already grow in this
courtyard. Its low drought tolerance against a brief with no irrigation is the open risk. White fringetree was kept as
the alternative (scheme B): a narrower, taller flowering tree whose light records name full sun. It has no drought record
at all, so it does not answer the risk; it is a different tree, not a safer one. Star magnolia was dropped: low drought
tolerance and moist to wet ground on record.

![Trees for the bed](screenshots/03_database_trees_for_the_bed.jpg)
![Plant knowledge: vine maple](screenshots/03_plant_knowledge_vine_maple.jpg)

**The shrubs.** Evergreen huckleberry (native on record, 1.67 m spread used) for scheme A; red-flowering currant (2.0 m
spread, 3.66 m, flowering from March) as the alternative. The sources differ on the height of the huckleberry (0.5 to
3 m) and no value was chosen, so the design carries none.

**The ground layer.** Discover offered rule-built candidates for the bed. *Under trees* was kept and then edited, each
change tried against the original before it was applied:

- Salal removed (it would close the ground under a small tree).
- *Astrantia major* replaced by Douglas aster.
- Small camas added as the spring ephemeral.
- Kinnikinnick: the sources differ on its spread; 1.37 m was chosen.
- The proposed spacing accepted.

![Removing salal, tried against the original](screenshots/03_trial_remove_salal.jpg)
![Sources differ on a spread](screenshots/03_sources_differ_kinnikinnick_spread.jpg)

Six brushes in My Palette: vine maple, white fringetree, evergreen huckleberry, red-flowering currant (each a single
plant), *Under trees* (eight species, area) and *Festuca roemeri* (row; the base calls it Idaho fescue).

![My Palette, compared](screenshots/03_palette_compare.jpg)

## 04 Planting Layout · three ways of planting in one bed

The site layers (buildings, paths, lawns, existing trees) were switched on so the bed is seen in its place.

**Individual planting.** *Plant one*, by clicks:

- one vine maple, 0.4 m east of the middle of the bed so its crown leaves the west side open;
- three evergreen huckleberries down the west side.

Each position is tested as it is set. A placed plant can be selected, moved, replaced or deleted.

![The vine maple set by one click](screenshots/04_vine_maple_placed.jpg)
![Three huckleberries](screenshots/04_huckleberries_placed.jpg)

**Geometry.** *Draw line* with the fescue brush: one line of seven along the south rim and one of five up the east side,
an edge towards the mown lawn.

![A line of fescue](screenshots/04_draw_line_fescue.jpg)

**Mix & Paint.** The ground layer in two steps: first a local area drawn by its corners in the north of the bed
(5.6 m²), then *Fill* for the rest with *Keep existing*, so the hand-set plants, the lines and the painted patch stay.

![A local area](screenshots/04_paint_local_area_drawn.jpg)
![Fill, keeping what is there](screenshots/04_fill_keep_existing.jpg)

**Fine adjustment.** The checks reported the painted patch as short of its mix: kinnikinnick, 1.37 m wide, has no room
in 5.6 m². Its share was set to zero for that patch only, tried, and applied; the fill elsewhere keeps the recipe.

![Shares of one patch](screenshots/04_shares_for_one_patch.jpg)
![The trial, before it is applied](screenshots/04_shares_trial_apply.jpg)

The result, scheme A: 122 plants, twelve of twelve placement checks.

![Plan](screenshots/04_plan_individual_A.jpg)
![The ground layer with the tree layer hidden](screenshots/04_ground_layer_with_tree_hidden.jpg)
![3D](screenshots/04_3d_A.jpg)

## 05 Design Review · what each choice does

Statistics for scheme A (computed by the application from the placed plants and the knowledge records):

![Statistics](screenshots/05_statistics_1.jpg)
![Feedback](screenshots/05_statistics_2_feedback.jpg)

Two more schemes were made from A, each changing one decision, and saved.

**B · White fringetree.** The vine maple was deleted and a white fringetree set at the same point. The trial showed what
the change does before it was applied: five ground plants out, three back.

![The tree changed, as a trial](screenshots/04_trial_white_fringetree.jpg)

**C · One flowering currant.** Replacing a huckleberry in place by a red-flowering currant was tried first and left the
position empty: by the engine's layer rule a plant taller than half the tree does not stand under its crown, and the
currant (3.66 m on record) is taller than half the vine maple (6.1 m). So the decision was changed instead of forced:
the three huckleberries were deleted and one currant set in the north-west corner, 4.0 m from the tree. The ground layer
took the freed ground.

![In place there is no room](screenshots/04_trial_currant_in_place_no_room.jpg)
![One currant, as a trial](screenshots/04_trial_one_currant.jpg)

| | A · Vine maple | B · White fringetree | C · One flowering currant |
|---|---|---|---|
| Decision changed | | the tree | the shrubs |
| Plants | 122 | 124 | 151 |
| Trees / shrubs | 1 / 6 | 1 / 6 | 1 / 5 |
| Species | 11 | 11 | 11 |
| Shannon H′ / evenness | 2.03 / 0.85 | 2.02 / 0.84 | 1.97 / 0.82 |
| Tallest plant | vine maple, 6.1 m | white fringetree, 7.62 m | vine maple, 6.1 m |
| Tree crown area | 22.3 m² | 18.7 m² | 22.3 m² |
| Bed area under tree crowns | 70.5 % | 60.9 % | 70.5 % |
| Bed area under shrubs | 27.9 % | 27.9 % | 16.6 % |
| Bed area under plants | 92.9 % | 89.5 % | 90.3 % |
| Months with a plant in flower | 8 of 12 | 8 of 12 | 9 of 12 |
| Months without flower | Dec to Mar | Dec to Mar | Dec to Feb |
| Evergreen plants | 24 % | 23 % | 23 % |
| Species native on record | 6 of 11 | 5 of 11 | 5 of 11 |
| Plants with a confirmed fit | 0 % | 0 % | 0 % |
| Estimated cost | unknown | unknown | unknown |

![Schemes compared](screenshots/05_schemes_comparison.jpg)

What the comparison shows:

- **The tree (A against B).** The fringetree is taller and narrower: 3.6 m² less crown and a tenth less of the bed
  under it, with almost the same planting below. The count of species native on record drops by one.
- **The shrubs (A against C).** One currant in place of three huckleberries opens 11 % of the bed to the ground layer
  (29 more plants) and brings the first flower forward to March. It loses the evergreen mass on the west side, and its
  crown reaches 0.49 m over the bed edge onto the lawn.

Which scheme is better is not said by the tool, and not here.

## What stays open

- **Fit is unknown for every plant** in all three schemes: the site has no soil, moisture or drainage record. One
  observation recorded in 02 would turn the check on.
- **Vine maple without irrigation** is a risk by its own records. A site visit should settle it.
- **The count of native species is a lower bound.** Four or five species of each scheme have no origin record in the
  knowledge base (see TOOL_ISSUES.md, item 16). The red-flowering currant is one of them, which is why scheme C counts
  five and not six.
- **Flowering months are missing** for five species, so the calendar undercounts.
- **Cost is unknown**: there are no price records.
- **No site visit, no photographs.** The model is provisional (see SOURCE_MANIFEST.md).
