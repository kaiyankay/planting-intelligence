# Phase 03 corrective · notes for the next round

Base: `feature/knowledge-base-expansion` @ `6f69ef7`. Only stage 03 changed; stages 04 / 05, the engine, the knowledge
base and the 03 → 04 contract are as they were. Product AI requests in this round: 0.

## What is where
- `src/community/drawing.js` — the planting drawing of stage 03. One renderer, two readings of the same solved sample:
  `community` (drifts from real adjacency, the planted ground as one cover, marks for plants too small for linework,
  a label budget) and `individual` (every plant at its position and spread). `plan.js: communitySvg` still serves 04 / 05.
- `src/mixui/recipe.js` — Intention as a landing with three equal entries; Method Library and Design Intention as their
  own pages (`this.sub`: `landing | methods | open`); My methods (record, from a saved community, adapt, edit);
  `sampleFigure`, `conceptPlan` (Individual only, concept sketch before an arrangement), `sysOf`.
- `src/mixui/mixui.js` — state kept over a refresh (`_remember` / `_restore`), Explore with Community | Individual,
  Customize head with the arrangement bar, knowledge ring with labels outside, My Palette as Ready brushes and Drafts.
- `src/mixui/phase03.css` — everything the above adds, scoped to `.mx` / `#mixboard`.

## Honest limits
- Candidates of Discover are not stored: after a refresh they are built again by rule (offline only). A candidate with
  unsaved changes is said to be gone; an unchanged one is opened again.
- A community started from one of the designer's own methods is linked to it by the method record (`used`); a duplicate
  of that community is not.
- Stage 04 lists every saved mix in its own palette panel, drafts included; that panel was not changed in this round.
- The older smoke scripts address the previous Intention page and were not updated or run.

## Targeted refinement (2026-12-06, after `c1366fa`)
Three corrections from real use; nothing else in stage 03 was redesigned. Stages 04 / 05, the knowledge base, the methods,
the placement engine and the recipe contract are as they were. Product AI requests: 0.

- **Database · Related scope** (`src/mixui/database.js`, `database.css`). Once plants are in hand the toolbar carries
  `All plants · 413 | Related · N` (`relScope`, `renderScope`). N is counted over the whole library with the existing
  `related()`. In Related the table keeps its attribute views, filter, sort and selection and gains one Connection column
  (`connOf`, `connCell`): which of the three kinds it is (recorded plant relationship, recorded planting recipe, the
  designer's own mix or record), with whom, how many records; a click opens the plant's knowledge with the lines in full.
  The search is set aside while Related is shown and comes back with All plants, as do the page and the scroll position.
  A plant selected inside Related stays listed (`relKeep`). `Related · 0` is said as a gap in the records. Not shown in
  Composition's own use of the database (`mode: 'position'`).
- **Discover card = Explore** (`mixui.js: cardArt`, `recipe.js: sampleFigure`). The card draws the same solved sample as
  Explore (same cache key in `sampleOf`, same groups by the `KEPT` map in `drawing.js`), only smaller and with fewer
  labels. Explore shows the Community Plan only; the Individual Plan stays in Customize and in the Trial comparison.
- **Community Plan · groups first** (`drawing.js: territory`). The ground is shared between the ground-layer plants by
  the nearest crown edge, up to a reach taken from their own spacing. Plants of one species whose grounds meet are one
  group when they are three or more (on a sheet of thousands: one in 150 of the plants, so only real masses are outlined);
  one or two plants enclosed by a single group stand in it. Everything else is the hatched mixed ground with each plant
  as a fine mark. No plant is moved and no group is drawn that the solved positions do not hold; the caption says how
  many plants are in groups, or that there are none.
- **Samples off the main thread** (`src/community/sample.worker.js`, `recipe.js: _sampleWorker`, `_samplePump`). A card
  needs a solved sample and the engine takes 2–14 s for one, so samples are solved in a module worker, one at a time,
  the one asked for last first; a waiting figure is replaced in place when its sample arrives. Without worker support
  the old tick path is used.

Limits of this round
- A group is now "neighbours on shared ground", not "touching crowns": counts differ from the first corrective round.
- Samples are not stored; after a reload the thumbnails are solved again and appear one by one (True Meadow and any
  community with a tree are the slow ones).
- Checked by hand at 1440 and 1024 on the local test project; the smoke scripts were not updated or run.

## Community Plan representation system (2026-12-06, after `f2c13bb`)
One shared drawing grammar for the Community Plan, driven by the instances and nothing else. No page, method or
candidate is named in `src/community/drawing.js`. Stages 04 / 05, the knowledge base, the placement engine and the
recipe contract are as they were; Customize's Individual Plan is drawn by the same code as before. Product AI requests: 0.

**The grammar** (`plantingDrawing`, community mode)
- *Level of detail* by the size of a plant on the sheet as shown (spread × scale): 11 px across or more = its linework;
  4 to 11 px = its mark on a soft disc of its spread; under 4 px = a point of its colour (a grass: one stroke). All the
  marks of one species are one path. Nothing is thinned out: every instance is on the sheet at every size.
- *Colour* (`planColours`): identifies a plant on the drawing, it is not a flower colour (the Explore legend says so).
  A flowering perennial keeps the hue of its own tone (`forms.js: sceneModel` now also gives `own`: the first flower
  colour on record, else a tone by id, independent of the other members of a mix), with more colour than the bar and the
  section; leaf plants take a hue from the band of their form. The tone is fixed by the plant's id. Only two plants of one
  drawing that would be too close are moved apart (leaf: lighter / darker first; flower: along the hue circle first).
- *Mark* (`planMarks`): grass = burst of strokes, fern = small star, ground cover = soft patch, perennials one of six
  (dot, ring, eye, four petals, diamond, triangle), by id, no two alike in a drawing while marks are left.
- *Groups*: outline first. The fill is a wash that is deepest along the edge (clipped inner stroke), lighter where a
  region is the ground of most of the sheet than where it is a patch; each crown in it is a lighter clump in one of
  three washes, with the linework over it, so a carpet reads as the plants it is made of and not as a printed pattern.
- *Single plants*: a soft disc of the real spread with linework or mark; 0.6 m across and more = own scalloped crown.
- *Layers*: ground, single plants, shrubs, trees, each casting a light shadow on the one below. Shrubs are the darker
  mass with their own outline; a tree is a light wash at its real spread with an inner foliage line, branching and trunk.

**For stages 04 and 05** (not moved over in this round; they still use `plan.js: communitySvg`)
- Input is only `[{ id, plantId, memberId, x, y, radiusM }]` + `pOf` (form and tone of a member) + `plot` (size of the
  sheet in metres). New: `origin` (lower left corner of the sheet in site metres) and `ring` (the outline of a bed, one
  ring or several, even-odd): the sheet is cut to it and the ground ends at it. Tried by hand with an irregular polygon.
- Output: `svg`, `legend` (adds up to the instances; carries `colour` and `mark`), `groups: [{ id, plantId, layer,
  count, instanceIds }]`. In the SVG every group, plant and instance carries `data-group`, `data-plant`, `data-member`,
  `data-plant-instance`; `.dim` on the svg and `.on` on those elements is the highlight the pages already use.
- The groups of a set of instances are worked out once (`KEPT`): `scale` and `labels` change line weight, detail and the
  number of names only, so a thumbnail, a large view and an export of the same instances agree.

**A rule error found and corrected** (`data/knowledge/system_directions.json`)
- True Meadow, role Nitrogen fixers: the fill was `nFixer: true` only, so red alder (a 27 m tree, the first plant with a
  fixation record) was chosen for a herbaceous meadow, and its crown forced a 36 × 20 m sample of over 2 000 plants.
  The role now also asks `anyForm: forb, grass, sedge`, like the other roles of the system. The three directions take
  white clover (the one herbaceous plant with a fixation record). Alder keeps its record and can be added by hand.
- Checked and left as they are: the fills of the other three systems (form and height are already limited where the
  system needs it).

**Limits**
- The sample solver keeps the ground under a tree crown free (it packs by crown radius whatever the layer), so a tree in
  a sample stands over bare ground: there is no real understorey to show under it. Drawn as it is; the engine was not touched.
- A continuous carpet of one fern stays a calm drawing: that is what the sample holds.
- Customize's Individual Plan keeps the product's muted member colours (protected); the Community Plan has more colour.
- Samples are still solved again after a reload; smoke scripts not updated or run.
