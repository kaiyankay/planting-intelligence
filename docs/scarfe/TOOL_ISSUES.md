# Tool Development Issues · found while designing the Scarfe case

2026-12-25. Found by using the application as it is on a 30 m² bed (see [CASE_STUDY.md](CASE_STUDY.md)).

**Two items were acted on, on 2026-12-26, at Kay's request: 33 (fixed) and the first part of 36 (a removed tree changes
the conditions).** Everything else is as found. Each item gives the problem, what it did to the Scarfe design, and one
possible solution. Items marked **Tool** would change a generic function and wait for
review. Items marked **Data** are records to add to the knowledge base or the site model.

Parts:

1. Issues that shaped the design (read these first).
2. Smaller issues, by stage.
- Found in review: four more, with the cause of the broken-looking condition grid, and the one that matters most (36).
3. Generic changes already on this branch from the first round, listed for the same review.

## 1. Issues that shaped the design

### 1. A tree set in the design does not count as a tree for the mix under it · Tool

- **Problem.** The checks of the *Under trees* fill say "No recorded crown over this planting". A mix that asks for a
  crown above it is checked against the crowns of existing trees only. The vine maple set in the same bed is not seen.
- **Impact.** The design that the case is about (a ground layer chosen for the tree above it) is reported as a ground
  layer with no tree above. Sun hours come from the site model, which does not hold the new tree, so the plants under
  it are checked against the sun of the open lawn.
- **Possible solution.** Let a placed canopy plant count as a crown for the fills of its bed, at its recorded spread,
  and say that it is a designed crown, not a measured one.

### 2. The spacing rule between a tree and a shrub is not explained where it refuses · Tool

- **Problem.** By the engine's layer rule (L-1) a lower plant may stand under a tree crown unless it is taller than half
  the tree. A red-flowering currant (3.66 m on record) under a vine maple (6.1 m) therefore keeps the full distance, the
  sum of both radii: 3.67 m. Replacing a huckleberry in place by the currant left the position empty. The panel said
  only that the position is empty; the rule, the plant it conflicts with and the distance needed are not shown. The Move
  tool refuses the same way: "Too close to a plant that is already there".
- **Impact.** In a 30 m² bed under a 5.3 m crown almost no position is 3.67 m from the tree. The decision "a larger
  shrub instead of a smaller one" could not be tried as a replacement; scheme C became "one shrub in the far corner".
  The rule itself may be right. The designer could not see that it was this rule.
- **Possible solution.** In the refusal, name the plant in the way, the distance there is and the distance needed, and
  the rule ("taller than half the tree"). A second question for review: the height used is the top of the recorded
  range, so every shrub is judged at its largest.

### 3. A plant with no height passes the height rule silently · Tool

- **Problem.** Evergreen huckleberry has six height records that differ (0.5 to 3 m). No value was chosen in
  03, so its brush carries no height. The layer rule then lets it stand under the tree, because an unknown height
  cannot be "taller than half the tree". 05 reports "1 species without a recorded height", which is not the cause: the
  records exist, the choice is missing.
- **Impact.** The three huckleberries of scheme A stand 2.5 to 3.4 m from the tree only because their height is
  undecided. In 3D they are drawn at an estimate.
- **Possible solution.** Ask for the height when sources differ, as is done for the spread. Report "height not chosen"
  apart from "no height on record". Decide whether an unknown height should pass or hold the rule.

### 4. Replacing a hand-set plant is hidden while it waits for a decision · Tool

- **Problem.** *Replace…* is offered only for a plant in the state *placed*. The vine maple, whose crown reaches 0.43 m
  over the bed edge, waits for "Keep where it is", and in that state the button is not there. Nothing says why.
- **Impact.** To change the tree for scheme B the tree had to be deleted and a new one set at the same point by eye.
- **Possible solution.** Offer Replace in every state, or show it disabled with the reason.

### 5. Each hand-set plant is its own placement · Tool

- **Problem.** Three huckleberries set by *Plant one* are three placements. They cannot be selected, replaced or deleted
  together, and each deletion makes the fills solve again (122 → 139 → 155 → 167 plants).
- **Impact.** Changing "the shrubs" is three operations, each with a full re-solve in between.
- **Possible solution.** A group of single plants (select several, then replace or delete as one step).

### 6. A trial can be left with no visible way out · Tool

- **Problem.** After *Try* on changed shares, closing the Inspector leaves the trial running with only
  *Original / Trial* on screen. Apply and Discard are in the Inspector, which does not reopen by clicking plants. Escape
  discards. After selecting a plant inside a trial, the panel must be switched "← Back to the placement" to reach Apply.
- **Impact.** One trial was lost and done again.
- **Possible solution.** Put Apply and Discard on the trial bar itself.

### 7. The fill report reads oddly around hand-set plants · Tool

- **Problem.** The report gives "2.9 plants per m² on 23.4 m²" for a recipe of 6 per m², because the area includes the
  ground held by shrubs and lines set before the fill. Ground shares are by crown area, so a species 1.37 m wide
  (kinnikinnick) gets one plant in the bed and none in a 5.6 m² patch, and the patch is flagged "off the mix
  proportions".
- **Impact.** A correct fill looks underfilled. The patch needed a local version of the mix with kinnikinnick at zero.
- **Possible solution.** Report density on the ground the fill could use. When a member cannot fit an area at all, say
  that instead of flagging the proportions.

### 8. The plan cannot show a tree and what is under it together · Tool

- **Problem.** In the Individual plan the tree symbol covers the ground layer. The ground layer is seen only with the
  tree's layer hidden.
- **Impact.** The main drawing of this case needs two screenshots.
- **Possible solution.** Draw canopy symbols as an outline with a light fill when lower layers are shown.

### 9. Existing trees are thin in 04 and 05 · Tool

- **Problem.** Existing trees appear as outlines and trunk lines in 3D, and the statistics say "Crowns of existing trees
  are not counted".
- **Impact.** A courtyard whose character is its existing trees reads as empty ground around one new bed.
- **Possible solution.** Draw existing trees as forms in 3D at their measured height and crown; give cover both with and
  without them.

## 2. Smaller issues, by stage

### Start and 02 Spatial Planning

| # | Problem | Impact here | Possible solution | |
|---|---|---|---|---|
| 10 | The brief chip in 02 appears only if the Start page was shown in the session | Opening 02 directly after a reload shows no brief | Load the brief with the project, not with the Start page | Tool |
| 11 | Values of a custom field are cut at 24 characters; a brief condition that is skipped is not reported clearly | The brief's values had to be shortened | Raise the limit or say it at entry; list skipped conditions | Tool |
| 12 | Zone classifications give one class for a 30 m² bed | Zones add nothing at this scale (a finding, not a fault) | Say "one class: the bed is uniform at this resolution" | Tool |
| 13 | With the assistant offline there is no place to write a spatial requirement in words; the freehand tool needs a drag, and the outline is faceted | The bed's intent ("lawn kept to every path") lives only in the brief | A note field on the bed | Tool |
| 14 | Undo and redo overlap the title of the bed panel at about 1,200 px width | Cosmetic | Layout | Tool |
| 15 | The legend of a field that came from the brief says "defined by the designer in this project" | The source of the assumption is hidden | Name the brief as the source | Tool |

### 03 Planting Strategy

| # | Problem | Impact here | Possible solution | |
|---|---|---|---|---|
| 16 | Origin status is missing for 4 to 5 species of each scheme, among them red-flowering currant and small camas, both native to the region by general botanical knowledge (to confirm in VASCAN) | "Species native on record" is a lower bound: scheme C counts 5 of 11 although it adds a regional native | Add VASCAN origin records for the species the base added later | Data |
| 17 | No flowering months for five species (seaside fleabane, crevice alumroot, toughleaf iris, Douglas aster, the fescue) | The flowering calendar undercounts in all three schemes | Add the records | Data |
| 18 | No price record for any plant; no soil record for the site | Cost and fit stay unknown | Add records; one soil observation on site | Data |
| 19 | *Festuca roemeri* is shown as "Idaho fescue" | A misleading common name in the schedule (Idaho fescue usually means *F. idahoensis*; this species is Roemer's fescue) | Reorder its common names | Data |
| 20 | The Plant knowledge panel shows one moisture word where sources differ, and no drought tolerance; Palette Compare has no spread, drought or origin | The tree comparison in the case was read from single records, not from one view | Show "sources differ" as the spread does; add the three rows to Compare | Tool |
| 21 | Site compatibility is worded differently in the Database and in Customize; huckleberry and the fescue read "Not assessed" | 15 plants count as "light unknown" | One wording; check which exposure records the assessment reads | Tool |
| 22 | A single specimen is made as a one-plant "community" with role "Unassigned"; its panel says "3.6 plants per m² on 0.3 m²" | A tree reads as a tiny mix | Word single plants as single plants | Tool |
| 23 | Discover's rule-built candidates are meadow and matrix systems; none is a small tree with shrubs and ground layer; *Related* offers four replacements | The layered structure of the case was assembled by hand from six brushes | A candidate type for one tree and its company | Tool |
| 24 | A mix cannot be renamed from an obvious control | Names like "Under trees · Erigeron glaucus + Heuchera micrantha" stay | Rename in My Palette | Tool |

### 04 Planting Layout

| # | Problem | Impact here | Possible solution | |
|---|---|---|---|---|
| 25 | 04 opens with every site layer off; with lawns on, the bed outline is faint | The bed is first seen without its courtyard | Remember layers per project; a stronger outline | Tool |
| 26 | *Draw line* makes straight two-click segments | The edge of fescue is two straight rows, not one curve | A polyline or curve in one placement | Tool |
| 27 | *Move* works by two clicks; a drag pans the plan | Looks as if the tool does nothing | Accept a drag as well | Tool |
| 28 | *Try*, opening a scheme and changing tools reset the plan camera | The zoom on a small bed is lost many times | Keep the camera | Tool |
| 29 | Opening a scheme clears the History | No undo across schemes | Say so before opening | Tool |

### 05 Design Review

| # | Problem | Impact here | Possible solution | |
|---|---|---|---|---|
| 30 | Schemes can be exported one by one only | The three schemes of the site were written to `data/scarfe/schemes.json` from the page's own export function through the developer console | "Export all schemes" | Tool |
| 31 | The comparison marks cells that differ from the working design only | Differences between two saved schemes are not marked | Choose the column to compare against | Tool |
| 32 | A scheme file holds the whole project state (about 0.5 MB each) | `schemes.json` is 1.4 MB for 397 plants | A slimmer scheme format | Tool |

## Found in review (Kay, 2026-12-25)

### 33. The condition cells look broken on sloping ground · Tool (drawing only)

- **Problem.** In 02 the classified 1 m cells are drawn with white diagonal bands through them, so the grid does not
  seem to match the ground.
- **Cause, checked.** The cells themselves are right: read from the lattice, each piece of ground is a contiguous block
  of whole cells. The colour is painted on a surface that follows the terrain on a 2 m mesh
  (`src/site/scene.js`, `designPaint`). Where the ground slopes, the ground surfaces drawn over the terrain cut through
  it in bands. With the depth test of that one surface switched off in the browser, the picture is clean.
- **Impact.** The first screen of 02 on this site reads as noise. Main Mall's lawns are nearly flat, so it did not show
  there.
- **Possible solution.** Draw the paint surface above the ground surfaces in plan (no depth test, or a finer mesh with
  a small lift). To be checked on Main Mall in plan and 3D before it is kept.
- **Fixed, 2026-12-26.** The cause was narrower than first written. The paint surface is meant to use the vertices of
  the ground mesh, and assumed the ground mesh has a 2 m step. The ground mesh divides its box into a whole number of
  steps: the 91 m box of this site is cut into 46 steps of 1.978 m, so the two surfaces were different surfaces and cut
  through each other on a slope. The paint surface now takes the ground's own vertices (`_buildDesign` in
  `src/site/scene.js`). Main Mall's box is 240 by 164 m, a multiple of 2 m: its vertices are the same numbers as before.

### 34. 02 opens with the whole site painted by class · Tool (a default)

- **Problem.** On entering 02 the Habitat classification is on for every piece of ground, over the site drawing.
- **Impact.** On a small site with seven pieces and eight classes the site itself cannot be read first.
- **Possible solution.** Open 02 with the site only and the classification off, per site (an entry in the site
  registry), so Main Mall opens as it does now. Or for every site, if preferred.

### 35. Existing planting other than trees cannot be recorded · Tool and Data

- **Problem.** The site model holds existing trees (species, height, crown). It has no record for existing shrubs,
  perennials or groundcover, and none was surveyed.
- **Impact.** In a courtyard that is already planted the designer cannot mark "this stays", "this is failing" or
  "this is replaced". The case so far avoided the question by planting a piece of lawn.
- **Possible solution.** A survey of the existing beds on site, recorded first as conditions in 02 (the tool has manual
  input and custom fields); later a layer of existing plants with keep / remove / replace.

### 36. Decisions about trees do not change the conditions · Tool (logic, for review)

- **Problem.** On a planted site the designer decides about trees first: keep one, remove one, plant a new one. Each
  changes the shade and the crown cover that everything else is chosen for. In the tool the conditions are fixed inputs
  of the site. *Remove* in 01 is a statement only: sun exposure and crown cover are marked outdated, not recomputed, and
  nothing else reads the statement. A tree planted in 04 is not a crown for the conditions either (item 1).
- **Checked.** Marking the 13.9 m willow *Remove*: the classification of the lawn under it is the same to a tenth of a
  square metre, with a note that two analyses are outdated.
- **Impact.** This is the difference between the two cases. On Main Mall the conditions are given and the design is
  the planting. At Scarfe the design changes the conditions, and the tool cannot show it.
- **Possible solution.** Let the three tree decisions feed the conditions: a removed tree stops counting as crown and
  obstacle; a planted tree counts at its recorded size, marked as designed; sun exposure is computed again for the
  changed set of trees. The last part is the largest and needs an estimate before it is started.
- **Done for a removed tree, 2026-12-26.** *Remove* in 01 now takes the tree out of what the model computes with
  (`src/project/trees.js`). It is no longer drawn; crown cover and crown distance are computed without it; its trunk is
  no longer an obstacle in 04; sun exposure is computed again in the page for the trees that stand
  (`src/site/sunlive.js`), from a shade base the site pipeline writes (`tools/site/build_sun_base.py`,
  `data/scarfe/sun-base.*`, 0.6 MB). The record keeps the tree and *Retain* puts it back. Mixes and placements made
  before the removal are marked out of date by the tool's existing rule, because the site they were checked against
  changed.
  - *Checked.* With every tree standing the page computes the published analysis again: 12 planes, 7,826 cells,
    identical. Removing the 13.9 m willow takes about 0.2 s; on the lawn under it 9.9 m² move from under 3 h to 3–6 h
    of sun in the open, and 4.9 m² are no longer under a crown (`tests/sunlive-tests.html`, 19 of 19).
  - *Main Mall.* It has no shade base (it would be 2.6 MB). A tree removed there leaves crown cover and obstacles
    as above, and sun exposure is named as outdated, as before. Its data files and its Example are unchanged.
  - *Not done.* A tree planted in 04 is still not a crown for the conditions (item 1). An existing tree cannot be
    added by hand or from a file; shrubs and ground cover are not recorded (item 35).

### 37. A recorded case can only be attached for every site at once · Tool (data path, for review)

- **Problem.** A planting system (Matrix based, True meadow, Maximal color, Under trees) may have recorded cases:
  planting plans whose plants are tried first when the tool builds a candidate. The cases were named in one public
  file (`data/knowledge/system_directions.json`) and had to be recipes of the public seed. A case could therefore not
  be added for one study without changing what the Tool on Main Mall builds. *Under trees* had no case at all.
- **Asked for (Kay, 2026-12-26).** Attach Dan Pearson's Laurent-Perrier Chatsworth Garden (RHS Chelsea 2015) as the
  precedent of the Scarfe study, the way the Detroit garden stands behind the other three systems.
- **Done, 2026-12-26.** Two small additions to existing paths, no new mechanism:
  - a knowledge layer may also hold recorded recipes and name them cases of a system (`src/mix/store.js`,
    `composeKnowledge`, `casesFor`). A case adds no plant and no claim, so the knowledge revision does not change;
  - a site may come with knowledge layers of its own (`src/project/sites.js`, `knowledge`), read for its project space
    only, the way the Main Mall Example already reads its supplement (`src/mixui/mixui.js`).
  The case itself is data: `data/scarfe/knowledge/`. It holds the 9 plants of the published list (107 entries, names
  only) that the knowledge base holds as the same plant; for one of them the record is the species of a listed
  cultivar, and says so. 10 entries of 4 species are held only as another cultivar and are not members. 88 entries are
  not held. The list is counted, not copied; the source is linked.
- **Checked, and what it does NOT do.** On Existing bed D (80% under crowns) the three *Under trees* candidates now
  name the garden under *Recorded cases consulted*. **None of its plants enters a candidate by this alone.** The
  tool tries a plant with a regional record first, then a drought tolerant one where the soil moisture is unknown, and
  only then a plant of a case. None of the nine has a regional record (sightings or origin only), so plants with one
  (Iris tenax, Adiantum aleuticum, Berberis nervosa, Taxus canadensis) are chosen before them. The same order holds
  for the Detroit cases on Main Mall. This order was not changed.
- **What does bring the precedent in, with existing functions.** The designer marks the plants of the case *Must
  include* (Database). On bed D the candidates then read: *Spreading carpet* = Brunnera macrophylla, Luzula sylvatica,
  Cornus canadensis, Zizia aurea; *Field of clumps* = Brunnera macrophylla, Dryopteris filix-mas, Matteuccia
  struthiopteris, Zizia aurea, Iris tenax; *Evergreen floor* = Brunnera macrophylla, Dryopteris filix-mas, Luzula
  sylvatica, Berberis nervosa, Taxus canadensis, Zizia aurea. Iris fulva and Juncus effusus are recorded for full sun
  only and are never placed under the trees; each plant left out is named with a reason
  (`tests/knowledge-cases-tests.html`, 18 of 18).
- **Open, for a decision.** (a) There is no one-step way to mark all plants of a case *Must include* or *Favorite*;
  it is nine clicks in the Database. (b) 88 entries of the list have no record. Adding records is a source-by-source
  decision (which pages, who checks them) and was not started. (c) Whether a case should be tried before a regional
  record is a design rule of the tool and was left as it is.
- **Main Mall.** No site but Scarfe lists a layer. The Tool and the Example load the same recipes, cases and revision
  as before; the Example is the same 4,781 plants (`b4df3cd1`).

## Found while making the example (2026-12-26)

The example the site now comes with (README, *The example*) was made with the functions the tool has. Nothing was
changed for it. These are the places where the tool was awkward. Items 38, 39 and 41 are design rules and are left for
a decision.

### 38. Must include holds for the whole project, not for one recipe · Tool (logic, for review)

- **Problem.** *Must include* is a mark on a plant for the project (Database, Project use). Every candidate asked
  for afterwards tries the marked plants first, whatever ground it is for. The nine plants of the Pearson list were
  marked for the woodland floor. Asked next, with the marks still on, *Long season · Maximal color* for bed E came
  back with four of them, Iris fulva among them, which is known not to fit 97 % of that bed.
- **Impact.** To ask the next theme of the tool alone, the marks have to be cleared first. The example clears them
  after its two Pearson recipes, so the Database of the saved example shows no mark. What the marks did is kept in the
  first recipe only (placed four, not placed five, each with a reason).
- **Possible solution.** Say *Must include* for one request (this ground, this preset), or offer "use the plants of
  this case" on the preset (item 37, a). Which of the two is a design rule.

### 39. A preset proposes plants that are known not to fit its own ground · Tool (logic, for review)

- **Problem.** When a candidate is built, a plant with a regional record is tried before a known mismatch is looked at
  (the order was not changed). For beds C and E, *Long season · Maximal color* came with Asarum caudatum (known not to
  fit 72 % of that ground), Persicaria 'Firetail' (72 %) and Camassia quamash (95 %). Under the crowns, with the marks
  on, *Evergreen floor* took Zizia aurea (89 %).
- **Impact.** Every recipe of the example needed the same second step: read Site fit, replace. Four of the fourteen
  plants the two presets proposed were replaced. Left alone, the engine would have left most of them out position by
  position, and the fills would have been off the recipe's shares with nothing said in 03.
- **Possible solution.** In the trying order, put a plant known not to fit more than half of the ground last, as the
  replacement list already does (`src/mix/assist.js`, rule 3); or mark such members on the candidate card. A design rule.

### 40. The brief says how many records it added, not what it left out · Tool

- **Problem.** A category value may be at most 24 characters. The first wording of the new brief had one of 27
  ("existing bed, planted again"): the field was not defined, two of the three conditions were skipped, and the message
  read "1 condition record added".
- **Impact.** A brief applied in part looks applied. It was found by counting the records. The value now reads
  "existing bed, replanted".
- **Possible solution.** Name the skipped conditions and the reason in the same message (`applyBrief` returns them).

### 41. A tree cannot stand where its crown would reach over the stream · Tool (rule, for review)

- **Problem.** A kept element of the site (here the stream channel) is kept clear by the whole plant at its recorded
  spread. For a vine maple (5.33 m across) that leaves 39 of 271 points tried in bed B and 7 of 334 in bed A (points
  0.5 m apart).
- **Impact.** Along the stream, where one small tree over the water is the obvious move in a small garden, the tree
  can stand in two pockets of bed B only. The example sets it in the larger one.
- **Possible solution.** For a canopy plant, test the trunk against a kept element and let the crown reach over it, the
  way a row may reach over the edge of its bed. A rule of the engine, left as it is.

### 42. A replaced plant keeps the role of the plant it replaced · Tool (small)

- **Problem.** Replace in 03 lists plants of the same growth form by how they fit the ground. The criteria of the role
  are not applied there. Scutellaria incana took the place of Camassia quamash and is listed under *Ephemerals*.
- **Impact.** The role names and shares of the recipe say something the plant does not do.
- **Possible solution.** Apply the role's criteria in the Replace list of 03 as 04 does, or ask for the role after a
  replacement.

### 43. A returning browser does not see a new design of the site · Tool (small)

- **Problem.** The Start page offers the designs a site comes with only while the browser holds no project of that
  site. A browser that opened the earlier schemes sees *Continue saved project* and nothing about the new example. The
  schemes of a site file are numbered by position (`site.001`, …), so the panel in 05 also says the old working design
  was "changed since Scarfe Courtyard example", which it never came from.
- **Impact.** Someone who looked at the preview before has to know to go to 05 › Statistics › Schemes · compare › Open.
- **Possible solution.** Keep the line of designs on the Start page for a started project too (opening already asks
  before it replaces the working design), and give a shipped scheme an id of its own instead of its position.
- **Done on 2026-12-26, another way, at Kay's request.** The Start page now has three ways in, and the third, *Open an
  example*, shows a picture of each finished design. The Scarfe example opens in a project space of its own, as the
  Main Mall Example does, so it is offered to every browser and opening it replaces nothing. The line of designs on the
  Start page is gone. The schemes of a site are still numbered by position; in 05 the panel is unchanged.

## Import a site (2026-12-26)

Built at Kay's request ("开始做import"): the first card of the Start page now builds a site from a designer's layered
drawing, in the page. It is a generic feature, not part of the Scarfe case; Scarfe only lends the sample drawing. How
it works, what it states and its limits: `docs/site-import/README.md`. It is on this branch only.

What it does not change: the site models of Main Mall and Scarfe, their data, the stages 02 to 05, the placement
engine, the checkpoints. Site Assembly (terrain for the open site) reads the same files the same way.

Open points for review:

### 44. What stands outside the drawing casts no shade · Import (stated, not solved)

- **What happens.** The sun analysis of an imported site knows only what the drawing holds. On the Scarfe sample the
  imported site reads 1.1 h more sun a day on average than the pipeline site, which has 126 buildings and 3,746 trees
  around it against 7 and 100 in the drawing.
- **Impact.** Sun exposure near the edges is an upper bound. A plant placed for sun there may stand in shade.
- **Stated where.** 01 Site Setup, *What is still to verify*, and the evidence of the sun analysis.
- **Possible solution.** *Choose a site* (the second card, not built): fetch the buildings and trees around the place
  from public data and add them to the drawing's own. Or let the designer draw neighbours on a layer of their own.

### 45. Own plant knowledge does not follow to an imported site · Tool (storage, for review)

- **What happens.** Own plant knowledge is stored per site id. An imported site gets a new id at every build, so
  knowledge entered on Main Mall, or on an earlier build of the same drawing, is not there.
- **Impact.** A designer who added plants of their own adds them again. Nothing is deleted.
- **Possible solution.** Keep own plant knowledge per browser instead of per site. This changes where existing
  records are read from, so it is not done here.

### 46. The imported site is kept in one browser only · Import (limit)

- **What happens.** One imported site at a time, kept in the browser that built it. It is not part of an exported
  design file. If the browser clears its data the page opens Main Mall and says the site has to be built again.
- **Possible solution.** Export and import the built site as a file, beside the design file.

## 3. Generic changes already on this branch (first round), for the same review

These were made before the boundary of this round was set. They are on `feature/scarfe-courtyard` only; the released
site (`main`) does not have them. Main Mall was checked against the released site after them: the same 4,781 plants,
position for position.

| Change | Where | Needed by the Scarfe case as it is now |
|---|---|---|
| Site registry: a site is an entry and a data folder | `src/project/sites.js`, `space.js`, `src/site/app.js` | yes |
| Site pipeline: build a site model from a definition | `tools/site/` | yes (data only) |
| Starting brief that a site may come with | `src/project/brief.js`, `src/intro/intro.js` | yes |
| Single plants in 04: *Plant one*, select, move, replace, delete | `src/place/assignment.js`, `project.js`, `src/compose/*` | yes, the centre of the case |
| Statistics in 05 | `src/overview/stats.js`, `overview.js` | yes |
| Schemes: save, open, export, import, compare | `src/project/schemes.js`, `src/overview/review.js` | yes |
| Row solver: on a bent line two plants could stand up to 1.3 mm too close | `src/place/solvers.js` | no (fix found in round one) |
| 3D bearing and axis wording read from the site | `src/design/camera.js`, `ui.js` | yes |
| Release build makes a page per site; preview scope for storage | `tools/release/build_site.mjs`, `space.js` | yes |

If any of these should not stay, it can be taken out before a merge. Nothing here is merged or published.
