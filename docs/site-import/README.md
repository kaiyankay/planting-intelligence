# Import a site

The first card of the Start page. A designer brings a drawing of their own site, prepared by layers; the Tool reads
the layers, builds a site model in the page, computes the sun on it, and opens it at 01 Site Setup. From there the
project goes through 02 to 05 exactly as it does on Main Mall.

Nothing is uploaded. The drawing is read in the browser, the site is built in the browser and kept in the browser.

- Status: on `feature/scarfe-courtyard` only. Not on the released site.
- Built on 2026-12-26 at Kay's request ("开始做import").
- *Choose a site* (the second card: pick a place and fetch public data) is not built.

## 1. What the designer prepares

One file: **DXF** (Rhino, AutoCAD, any CAD program) or **GeoJSON** (QGIS, ArcGIS). Draw each kind of thing on a layer
of its own. The layer names below are recognised without any setting; any other name can be set by hand in the dialog.

| What | Layer names that are recognised | What to draw | Needed? |
|---|---|---|---|
| Site boundary | `SITE-BOUNDARY`, `BOUNDARY`, `PROPERTY`, `C-PROP…`, 红线 | one closed outline around the ground you design | no: the rectangle around the ground is used, and said so |
| Buildings | `BUILDINGS`, `A-BLDG…`, 建筑 | closed outlines; the **thickness** of an outline is the height of the building | no, but without a height a building casts no shade |
| Paths and paving | `PAVING`, `PATHS`, `HARDSCAPE`, `L-SITE-WALK`, 铺装 | closed outlines | no |
| Lawn | `LAWN`, `TURF`, `L-PLNT-TURF`, 草地 | closed outlines | one of lawn / beds, or a boundary |
| Planting beds | `PLANTING-BEDS`, `PLANTING`, `BEDS`, `L-PLNT-BEDS`, 种植区 | closed outlines of the beds that exist | see above |
| Existing trees | `TREES`, `TREES-DECIDUOUS`, `TREES-EVERGREEN`, `L-PLNT-TREE`, 乔木 | one **circle** a tree: centre = trunk, radius = crown, thickness = height | no |
| Water | `WATER`, `POND`, 水体 | closed outlines | no |
| Terrain | `CONTOURS`, `C-TOPO…` | contour lines at their elevation, or a mesh | no: without it the site is level, and said so |
| Fixed elements | `WALLS`, `FENCE`, `FIXED` | lines, outlines or points that must stay | no |

Details:

- **Unit.** A DXF that states its unit (`$INSUNITS`) is read in that unit. One that does not is given the unit that
  makes it the size of a site, and the dialog says it is a guess. The unit can be changed in the dialog. Heights can
  have a unit of their own.
- **Trees.** A circle is a crown. A point or a block is a trunk without a crown size. A closed outline is a crown
  outline (the radius of the circle with the same area). A layer name with `EVERGREEN` or `DECIDUOUS` (常绿, 落叶) sets
  the leaf habit, which decides whether the tree shades in winter.
- **GeoJSON.** The layer is the `layer` property of a feature. Heights, crown sizes, species and leaf habit are read
  from properties (`height`, `crown_radius`, `crown_width`, `species`, `habit`, …). A file in longitude and latitude is
  laid out in metres around its own middle and gives the place of the site itself.
- **A height for a whole layer.** Where the buildings or trees of a layer carry no height, one height can be stated
  for the layer in the dialog. It is recorded as *stated at import*, not as a measurement.
- **Where the site is.** Latitude and longitude, and the direction of true north in the drawing. Needed: the sun
  cannot be computed without it. A drawing in its own units cannot give it, so the designer types it.

A sample is in the dialog: *Courtyard layers · DXF* (`data/samples/courtyard-layers.dxf`, nine layers). It is written
from the Scarfe site model by `tools/site/export_layers_dxf.mjs`, so that what the importer builds can be compared
with what the site pipeline built from the same ground.

## 2. What the Tool does

1. **Reads** the file (`src/site/assembly.js`, the reader Site Assembly already used, extended: thickness, circles,
   points, blocks, arcs, splines, GeoJSON holes and properties).
2. **Recognises** the layers by name and by what they hold (`recogniseSite` in `src/site/sitebuild.js`). A drawing with
   a boundary, a lawn or a planting layer is a site. A drawing of contours or a mesh only stays what it was before:
   terrain for the open site (Site Assembly, unchanged).
3. **Shows what it understood** before anything is built: every layer and what it is read as, the unit, a plan of the
   result, the numbers (site, plantable areas, buildings, trees, terrain, the area analysed for sun), and what is
   missing. Problems stop the build; warnings do not.
4. **Builds the site** (`buildSite`): plantable areas (lawns and beds inside the boundary, minus paving, buildings and
   water; or all open ground when no lawn or bed is drawn), terrain on a 1 m grid from the contours or the mesh, sun
   exposure on a 1 m lattice for four days of the year in three readings (buildings only, seasonal, every crown
   opaque), the shade base that lets a tree be removed in 01 with the sun recomputed, and the region.
5. **Keeps it** in the browser (`src/project/ownsite.js`, an IndexedDB store of its own) and **opens** it at 01.

The result is a site model in the same schema as Main Mall and Scarfe (`generative-planting/site-model` 0.2.0). No
stage after 01 knows that the site was imported.

The rules are those of the site pipeline (`tools/site/build_site.py`, `tools/main_mall/sun.py`), written again for
the page: the same terrain margin, smallest piece, conflict rule, tree proxies, sun steps, lowest sun, leaf-on dates
and solar equations.

## 3. What is stated, not assumed

The site is marked **imported site · provisional**, and 01 lists what is still to verify. In particular:

- **What stands outside the drawing casts no shade.** A neighbouring building or a street tree that is not drawn is
  not in the analysis, so sun exposure near the edges is an upper bound. The Scarfe sample shows the size of this:
  the drawing holds 7 buildings and 100 trees, the pipeline site 126 buildings and 3,746 trees within 450 m, and the
  imported site reads 1.1 h more sun a day on average.
- A building or tree **without a height** is drawn but casts no shade. No height is invented.
- A drawing **without terrain** gives level ground at 0 m, named as an estimate; slope reads 0 %.
- **One height for a building outline.** Lower wings and roof steps are not in it.
- A bed outline says where planting is, not what grows there. Soil, drainage, irrigation and services: no record.
- **Region.** A site inside Metro Vancouver reads the regional plant records of this build. Anywhere else no record
  is local, the region says so, and no hardiness zone is carried to another place.
- Every object carries its evidence: *as drawn* (`user_defined`), *computed*, or *unknown*.

## 4. Limits of this build

- A site up to 400 m long, analysed on a 1 m lattice (250,000 cells at most). The sun is analysed on the site and up
  to 30 m around it; buildings and trees up to 300 m away cast shade if they are in the drawing.
- One imported site at a time in a browser. Building another replaces it and starts a new project (the dialog asks
  first). The site is not part of an exported project: on another computer it is built again from the drawing.
- An imported site lives on the Tool's own page. A project space of an example (Main Mall, Scarfe) keeps its site;
  *Import a site* there leads to the Tool's page.
- If the browser loses the stored site, the page opens Main Mall and says the imported site has to be built again.
- Building meshes are not read (an outline is read from closed lines). Projected coordinate systems other than a
  drawing in its own units and longitude/latitude are not converted.
- Own plant knowledge is kept per site id, and every build gets a new id. Knowledge entered on one site does not
  follow to an imported site, nor from one build to the next of the same drawing.

## 5. Checks

`tests/import-site-tests.html` · 35 of 35 (2026-12-26). Reader, recognition, the plan and its refusals, the built
site against the pipeline site, the sun, the shade base, the region, and the dialog in the page.

| Check | Result |
|---|---|
| Plantable areas, sample drawing against the pipeline site | 7 areas, 398.19 m² against 7 areas, 398.21 m² |
| Terrain from the contours of the drawing against the pipeline terrain | RMS 0.069 m, largest 0.224 m (401 points) |
| Sun, the page's code against the pipeline's own routine on the same built site | 284,592 bytes identical (run once by hand with `tools/main_mall/sun.py`; not part of the test page) |
| Shade base with every tree standing | gives the published analysis again, byte for byte |
| One shadow by hand (10 m block, 45° north, equinox) | as computed |
| In the page: sample drawing to an open site | about 3 s; sun 1.4 s |
| In the page: 02 beds, 03 a recipe from a preset, 04 fill, 05 | 2 beds, 423 plants, checks pass, nothing stale |
| Removing the tallest tree in 01 | sun recomputed in under 1 s; 1.0 h to 4.2 h beside it on the summer day |
| Site Assembly with the two Main Mall samples | unchanged |

## 6. Files

| File | What |
|---|---|
| `src/site/sitebuild.js` | recognise, plan, build; the region for a place |
| `src/site/sunbuild.js` | solar position, the days, buildings and crowns on the lattice |
| `src/site/assembly.js` | the reader (extended) |
| `src/project/sitedesk.js` | the dialog: layers, scale and place, check, build |
| `src/project/assembly.js` | the Import / input desk: hands a site drawing to the site desk, terrain to Site Assembly |
| `src/project/ownsite.js` | the store, and reading the site back at start |
| `src/project/sites.js`, `trees.js`, `sitesetup.js`, `src/site/app.js`, `src/mixui/mixui.js`, `src/intro/intro.js`, `src/design/ui.js` | small hooks: the own site as the site of the page, its shade base, its region, its labels |
| `tools/site/export_layers_dxf.mjs`, `data/samples/courtyard-layers.dxf` | the sample drawing |
| `tests/import-site-tests.html` | the checks |
