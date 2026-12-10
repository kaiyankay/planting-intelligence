# Content handoff · Narrative, Targeted Visual and Research Refinement

Branch `feature/narrative-refinement`, made from Independent Creative Direction (`8b0730d`), which is kept. Only
`narrative/` changed. No research structure was redefined and the approved drawings (the three plans of 01, the planting
plan of 02, the axonometric of 05, the upper half of 04) are reused.

| Page | What changed |
| --- | --- |
| 01 | Sheets wider, subtitle removed (its content is in Sources). One arrow style for the whole site (`.ar-l`, `.ar-h`, `.ar-run` in `css/cd.css`): two-way between spatial concept and planting design, one-way to detailed design, centred on the stage names, with a pulse that runs up (back to the concept) and down (forward). |
| 02 | Tick-line chart, counts and closing slogan removed. One timeline of 30 s: proposal, finding, return to the concept, reconsideration, three rounds, then the aim. Captions are the brief's sentences and change with the drawing. SVG filters removed and plant nodes written only when they change (main-thread cost per frame 10.5 ms to 1.2 ms). |
| 03A | Each tool: one main image and two details, shown whole in equal boxes. Table re-weighted: nature, prerequisites and scope in one or two lines; workflow as five named steps; capabilities; methods as names only, so capabilities and methods no longer repeat each other. Highlight links a method to its capabilities inside the table. |
| 03B | Rebuilt as existing knowledge, knowledge extracted, knowledge base, design application. The middle column names the kind of knowledge and its state only; the record text appears once on the left (as the source has it) and once on the right (as the design use reads it). The three large sentences and the Knowledge Base count line are gone. No Notebook here. |
| 04 | Upper half kept. Title-side label, statement and the system-log line of the Notebook removed. Replay mark beside the request, Illustrative trial mark on the Web Tool. Notebook band redrawn as a research direction in two parts, with its six signs repeated on the board (soil moisture: supplement; regional rule: review; a water record: edit; the decision: add experience). |
| 05 | Floating review sheet, ellipses, question mark, leaders and counts removed. Review is shown by selection, highlight, move, check and confirmation on the plants. Whole-bed CAD-style plan with tags; CAD block output marked Future direction. |

What is illustration, and stays labelled or explained in Sources: the earlier planting states, findings and revisions of
01 and 02; the four design uses of 03B and which sources answer each; the proposal, trial and Notebook of 04; the review
group, the four moved plants and the CAD-style plan and blocks of 05. No user note, measurement or export is claimed.

Checked in the Browser pane at 1440 × 900 and 1280 × 800: every page fits without clipping, no console errors, 01 and 02
play through by themselves with no long task above 52 ms. Not checked: 1920 × 1080, reduced motion, real frame rate (the
pane renders about two frames a second whatever the page does), the Demo film, a projector.

Open for the designer: the wording of the findings in 02 and of the six Notebook lines in 04; whether the 03A crops are
the parts of each product to show; the vendor images remain unpublished (`img/local`, ignored by git).

---

# Record: content handoff of Independent Creative Direction


This round looks again at the whole Narrative as a landscape research presentation. It is on the branch
`feature/narrative-creative-direction`, made from R3. R1, R2 and R3 are kept on their own branches
(`080092e`, `606c063`, `7cdd99a`). The Static Storyboard V1 to V6 was not found on this computer; the brief was the guide.

Status words: **real** = read from project data by a script; **from V5** = the designer's wording, carried over;
**mine** = written or drawn for this board and open to correction; **to verify** = not checked against its source.

## A. This round

### A.1 Change log, R3 to this round

| Page | R3 | This round |
| --- | --- | --- |
| 01 Professional Workflow | Bed B06 three times in axonometric, with extruded masses. | Three plans with the same site, size, scale and orientation: a bubble diagram in pencil, a preliminary planting plan (masses, every plant as the Tool's plan symbol, Latin tags), a CAD-style detailed planting plan (blocks, tags, dimension, schedule). B06 with its neighbours as context. Two revisions go from planting back to concept and forward again; the relation between the names is a line with a travelling dot, not a set of arrows. `js/workflow.js`, `js/site.js`. |
| 02 Research Position | Twelve questions, two designers, two plantings. | The research motive as one timed drawing. The bed is planted plant by plant through five verbs (find, select, arrange, draw, evaluate); the planting shows the concept does not hold; the concept changes; the plants that change, and the matrix beside them, are made again. Three times. A strip of tally marks keeps what is made again. Closing line: Keep the iteration. Lighten the repetition. No solution, database or model is shown. `js/position.js`. |
| 03A Method Transfer | Five rows, three redrawn figures, short phrases. | Six rows with full sentences: nature, environment and prerequisites, workflow, design scope, core capabilities, methods to transfer. Real material from the vendors' pages above each column (classroom) or the redrawn figures (public). The last row is the research judgement and is what the highlight marks; the same colour rings the material that shows each method. Land Kit carries four methods: preset workflows, environmental constraints, plant parameters, placement methods. `js/tools.js`. |
| 03B Knowledge Transfer | Knowledge reuse. | New title. Removed: the legend of four dot kinds and the three column kickers. Nothing else: sources, artefacts, claims, questions and interaction are R3's. |
| 04 Large Language Model | | Removed: the long line under the title (now "Recorded replay, not a live call"; the limits are in Sources), the verbs beside the Notebook. Closing line now says what the model stands on: One question, answered from the methods and the knowledge already in place. |
| Demo | | Not touched. |
| 05 Workflow Integration | The three drawings of page 01 again. | The plant axonometric of B06 approved in R2, restored (same projection, same plants, 12 % larger). Human Review on the lifted sheet: review, modify, verify, confirm. Design Handoff: a 16 m part of the bed marked on the ground and dropped to a detailed planting plan with tags, grid and schedule. CAD blocks drawn dashed as a future direction. No closing sentence. `js/conclusion.js`. |
| Shared | | `js/site.js` (the site in one frame, planting states, plan symbols) and `css/cd.css` added. `js/bed.js` and `tool/anatomy/` removed. Navigation: Workflow, Position, Method Transfer, Knowledge Transfer, Large Language Model, Demo, Integration. Notes and Sources rewritten for 01, 02, 03A, 04, 05. Speaker notes are still the V5 text. |

### A.2 What is real, what is illustration

- **Site, real**: the outlines of B06 and its neighbours, B06's length (39.4 m) and area, its recorded sun and tree-crown
  zones, the 667 plants of 5 species and their positions, each species' recorded radius.
- **Site, inferred**: the tree canopy circle on page 01 is fitted to the recorded crown zones; the data holds no tree
  position. The data's axes are a local survey frame, so no drawing claims north.
- **01, mine**: the bubble diagram and its words, the two earlier planting states (the real plants redrawn: first with the
  accent at the east tip and one sedge, then with the accent where the design has it, then with the second sedge), the two
  review remarks. The page says the sequence is an illustration. The detailed plan is the real positions in the manner of
  a planting plan; it is not a construction document.
- **02, mine**: the three findings, the order of revisions, the five verbs and the share of marks given to each verb.
  **Measured from the data**: a plant counts as made again when it changes or stands within about 0.5 m of one that does;
  351, 348 and 252 plants; 951 in all. No time was measured and no saving is claimed.
- **03A**: every sentence was written from the vendors' own pages (first read on 2026-12-09 for R3; the planting pages of
  the Vectorworks 2026 help, landkit.design/plant and pollinator.art were opened again for this round). **To verify by the
  designer**: "Free up to 15 × 15 m" and "water budget reports" are carried over from R3 and were not opened again. The
  Design scope row and the choice of methods are mine.
- **05, mine**: the four marks and where they sit; "Verify" sits where soil moisture is not on record (true of the data).
  The detailed planting plan is drawn for the page from the real positions. In its schedule the quantities are real and
  the spacing is measured (median distance to the nearest plant of the same species). CAD blocks are a future direction
  and the page says so.

### A.3 Real material on page 03A and its conditions

Kept in `img/local/tools/` on this computer only. `img/local/README.md` lists each file, its page and the condition found:
Vectorworks and Pollinator Pathmaker do not allow their images to be reused without permission; Land Kit states no terms.
The material is therefore for the room. Any published preview shows the redrawn figures. Land Kit's own screenshot of its
Planting Workflow panel contains a filled-in key field; that part is outside every crop and must stay outside.

### A.4 Checked, and not checked

Looked at in a browser at 1440 × 900, page by page in the order of the talk: every final state, the middle of both
revisions on page 01, five moments of the timeline on page 02, each highlight state of 03A in both versions, pages 03B and
04 at their last steps, page 05 at steps 1, 2 and 3. 03A was also measured at 1280 × 800 and 1920 × 1080. No console
error on any page.

Not checked: page 02 playing in real time (the preview pane was hidden, so the timeline was looked at frame by frame, not
watched), reduced motion, 1280 × 720, a projector, the film stage with a film, and `tools/check.mjs` (no Node.js here).
At 1280 × 800 the middle column of 03A ends about 11 px inside the bottom margin; nothing is cut.

### A.5 Open for the designer

1. Page 03A text size is 13 px at 1440 wide so that six full rows fit. If the room is large, say which rows can go.
2. Whether the classroom version of 03A may be shown at all in a recorded or streamed talk.
3. The three findings on page 02 and the two remarks on page 01 are mine; replace them with ones from practice if wanted.
4. Speaker notes are the V5 text and do not yet use the new page names.
5. Nothing is published. The branch is local until someone signs in to GitHub on this computer and pushes.

---

The sections below are the R3 handoff, kept as the record of that round.

## Record: content handoff of Narrative R3

R3 is a directed production round on top of R2. Pages 01, 02 and 03A were made again, page 05 was recomposed to answer
page 01, pages 03B and 04 were only simplified, the Demo was not touched. R1 and R2 are kept: R1 on
`feature/narrative-production` (`080092e`), R2 on `feature/narrative-visual-r2` (`606c063`). R3 is on
`feature/narrative-visual-r3`.

Status words: **real** = read from project data by a script; **from V5** = the designer's wording, carried over;
**mine** = written or drawn for this board and open to correction; **to verify** = not checked against its source.

## 0. Round R3

### 0.1 Change log, R2 → R3

| Page | R2 | R3 |
| --- | --- | --- |
| 01 Professional workflow | An invented 25 × 23 m garden on three sheets of different content. | Bed B06 of the Main Mall design, drawn three times at one size, one extent, one view and one scale: concept sketch, planting design, detailed design. Only the precision differs. The loop runs between the first two (explore, review, refine, twice), then one step to the third. Nothing leaves the page. `js/workflow.js`, `js/bed.js`. |
| 02 Research position | A section and plan with three propositions and three seasons (read as parameter adjustment). | One concept for the same bed; what it takes to plant it, as twelve questions in four kinds of knowledge; two designers who hold different parts of that knowledge and so arrive at two plantings; the concept revised and every question asked again; the closing question about AI. No database, model or Tool is shown. `js/position.js`. |
| 03A Tool reuse | Research board with first-person rows, Tool crops and a Web Tool strip. | One table, always whole, three equal columns, five rows (tool type, requirements, workflow, design scope, capabilities), one redrawn figure per tool. The research is a highlight laid over the table and the figures, tool by tool, then all. No fourth column, no Tool screen, no first-person headings. `js/tools.js`. |
| 03B Knowledge reuse | Sheet with counts, sub-lines and small explanations. | Same sheet, data and interaction. Removed: the subtitle, the six source counts and their unit lines, the scope line under each extracted claim, the kicker and the closing line in the answer, the four totals beside the Knowledge Base. Kept: sources, artefacts, the legend of four states, source and scope in each answer. |
| 04 Large Language Model | Title and navigation said LLM. | Title and navigation say Large Language Model. Removed: "Maintenance team", the two header sub-lines. The line under the title keeps what is needed: replayed from recorded data, not a live model call, the trial is an illustration. |
| Demo | | Not touched. |
| 05 AI-assisted planting design | The bed with a lifted sheet and a plan beside it. | The three drawings of page 01 again, with who leads each: the concept is the designer's, the planting design is AI-assisted and carries the designer's four marks (review, edit, verify, refine), the detailed design is the designer's and comes last. |
| Shared | | `js/bed.js` added (one bed, three precisions). `js/site.js`, `labs/`, `tool/plantgeo`, `tool/three` and the Tool crops in `img/` removed: no page uses them. Notes and Sources rewritten for 01, 02, 03A, 05. Speaker notes are still the V5 text. |

### 0.2 What is real, what is illustration

- **01 / 05, real**: the outline of bed B06, its length (39.4 m), its four recorded shade zones (dashed on the detailed
  drawing), the 667 plants of 5 species and their positions, the counts in the tags. The last planting state is the bed as
  it stands in the design.
- **01, mine**: the concept sketches (three states), the words on them, the two earlier planting states (they are the real
  plants redrawn: first without the forbs and with an accent at the sunny end, then with the accent in the shade), the two
  review remarks, the sample of plants shown on the planting drawing (about a third of the sedges, to keep it legible; page
  05 shows all of them). The page says "The sequence is an illustration." It is not the history of the Main Mall project.
- **01 / 05, mine**: the detailed drawing is the real positions drawn in the manner of a planting plan (spread circles,
  tags, one dimension). It is not a construction document, and Sources says so.
- **05, mine**: the four marks and where they sit. "Verify" sits where soil moisture is not on record (true of the data).
- **02, mine**: all twelve questions, the four kinds, the two designers and which questions each can answer. Planting A is
  the real bed; planting B is drawn by plant form (fern, groundcover, shrub) and is not a design.
- **03A, to verify**: every cell was written from the vendors' own pages, read through a summarising fetch on 2026-12-09.
  Check the wording of each cell against the linked page before the talk. Open points: Vectorworks system requirements
  (page could not be read); the season control inside Pollinator Pathmaker's result view; Land Kit's own name for its
  workflows is "mini apps", the word "preset" is not theirs and is not used on the page.
- **03A, mine**: the Design scope row (ring = done by hand in the tool, filled = computed by the tool) is my reading, not a
  vendor statement. The three figures are my redrawings; values inside them are examples.

### 0.3 Decisions that are the designer's

| # | Decision | Default taken |
| --- | --- | --- |
| R3-1 | Vendor images on 03A | None used. Vectorworks and Pollinator Pathmaker forbid reuse without permission; Land Kit states no terms. With written permission, originals can replace the redrawings one for one. A design made by the designer in Pollinator Pathmaker may be shared under CC BY-NC-ND 4.0 with its credit line. |
| R3-2 | Speaker notes of page 02 | Still the V5 text. The page now argues from knowledge demand and revision; the notes should be rewritten by the designer to match. |
| R3-3 | The words of page 02 | Twelve questions and the closing line "Every revision asks all of it again. Where can AI assist?" are mine. |
| R3-4 | Highlights on 03A | Vectorworks 3, Land Kit 5, Pollinator Pathmaker 3, as the brief lists them. |

### 0.4 Skills in R3

- **Anatomy** (MIT, `1482e84`): `iso-kit.mjs` now does real work on pages 01, 02 and 05. `js/bed.js` gives it a camera
  identical to the page's own axonometric and uses `extrude()` and `solidSvg()` for the bed plate and the accent mass,
  so the solids register with the plants. Its mechanical style was not copied; the tokens are overridden to the Tool's.
- **Impeccable** (Apache-2.0, 4.13.1, `6b31da1`): **not installed.** Its official install is `npx impeccable install`;
  this machine has no Node, and the skill's launcher downloads and runs a binary and adds hooks that run on every edit.
  That is the designer's call to make, not something to do unasked. Its `distill` and `craft-floor` references were
  read and applied by hand as the checklist for 03B, 04 and the new pages (say it once, no eyebrow above a heading, no
  hero-metric numbers, one authored motion per page).
- **frontend-design**: the review checklist (no dot-joined meta strings, no all-caps labels, no labels above content
  without a function).
- **Project skill and design system**: the Tool's tokens, plant forms (`tool/forms.js`) and words.
- No Motion Design skill is installed on this machine. Motion is CSS only.

### 0.5 What was checked, and what was not

- Opened in the in-app browser at 1440 × 900: every step of 01, 02, 03A; last steps of 03B, 04, 05. At 1920 × 1080: 01,
  02, 03A, 03B, 05. At 1280 × 720: 01, 02, 03A. No console errors from the R3 modules.
- Interaction: the Land Kit name on 03A (click marks only its references, the arrow keys still turn the page after it);
  Revise the concept on 02 (count, sketch and replay).
- **Not checked**: animation timing watched in real time (the in-app browser does not advance animations while it is in
  the background; end states were checked by finishing the animations in the page); reduced motion; Demo and 04 at 1280
  and 1920 in this round (unchanged layout); any browser other than the in-app one; the links in Sources.
- **Publishing**: see the last message of the session for whether the branch could be pushed.

Sections 1 to 6 below are the R2 handoff, kept as the record of that round. Where they describe pages 01, 02 and 03A, R3
replaces them.

# R2 record

## 1. Change log, R1 → R2

| Page | R1 | R2 |
| --- | --- | --- |
| 01 Professional workflow | One small garden on two stacked sheets, glyph plants. | One illustrative garden (25 × 23 m) on three sheets in one drawing language: bubble diagram, planting plan in drifts, detailed sheet. Explore → planting; two reviews drawn as revision clouds; each refine redraws both the concept and the planting; then one step to the detailed sheet (part plan, schedule counted from the drawing, a typical planting detail). `js/workflow.js`, `js/site.js`. |
| 02 Research position | The same drawing as 01 with a draggable edge. | A different drawing of the same garden: section A–A′ and plan of one strip, plants drawn by the Tool's own plant renderer. Three planting propositions for the screen (shrub row, tall-grass band, layered edge) × three seasons. Each returns its depth, the meadow it leaves, and how the view from the walk reads. `js/position.js`. |
| 03A Tool reuse | Text matrix with my own method diagrams. | Research board. Same six rows as the brief. "What I studied" is redrawn from each tool's official documentation with source links; "How I use it" is real Tool screens. `js/tools.js`. |
| 03B Knowledge reuse | Dense text table. | One sheet: six sources as drawn artefacts → one claim from each drawn to one plant (with its kind and scope, or a stop where nothing is on record) → a design question that calls the claims answering it → Planting Knowledge Base. No Notebook on this page. `js/knowledge.js`. |
| 04, Demo, 05 | | Unchanged. |
| Shared | | `css/r2.css` added; `js/loop.js` removed; `tool/plantgeo` and `tool/three` copied unchanged from the product for page 02; notes and sources (`js/notes.js`) updated for the new pages; speaker notes are still V5's text. |

## 2. Needs a decision from the designer

| # | Item | Where | Why it is open |
| - | --- | --- | --- |
| D1 | The final Demo film | Demo page, `media/film.json` | Unchanged from R1: no film is embedded. |
| D2 | Vendor material on 03A | `js/tools.js` | No screenshot of Vectorworks, Land Kit or Pollinator Pathmaker is used (licence not cleared). The three figures are redrawn from their documentation and say so. If a licence or permission exists, real captures can replace them one for one. |
| D3 | Which stages each tool feeds | 03A, press a tool's name | Mine, as in R1: Vectorworks → 02, 03, 04. Land Kit → 02, 04. Pathmaker → 03, 05. |
| D4 | New board sentences | 01, 02, 03A, 03B | Mine, not V5's: "One garden, drawn three ways. An illustration, not a project." · "One concept, three planting propositions. An illustration." · "Test the planting while the space can still change." · "Three mature tools, studied from their documentation. No vendor code or API is used." · "Each source describes plants in its own terms." · "Each claim keeps its source, its place and its kind." · "The links between sources are what no single source holds." |
| D5 | The chain under the Knowledge Base | 03B | R1 showed V5's chain "Design question → linked traits, roles, recipes and context → planting strategy" as text. R2 shows it as the interaction (a question calls claims across sources) and no longer prints the sentence. |
| D6 | "5 role structures", "15 respondents" | 03B | As in R1: 5 is the count of composition structures on record; the repository holds 15 survey responses, a newer export is said to hold 16. |
| D7 | Whether the previews may stay public | `preview/` | Same content class as R1 (bed outlines and plant positions of Main Mall, short survey observations already public in the repository). |
| D8 | The trial page | `labs/anatomy-trial/` | A record of the skill trial. It can be deleted without touching the seven pages. |

## 3. Page by page

### 01 Professional workflow (`js/workflow.js`, `js/site.js`)

- **mine** The garden, its five concept areas (Terrace, Open meadow, Under trees, Screen, Entry), the three states of the
  planting, both review notes, and the captions. It is an illustration and the page says so. No real project drawing is
  used or imitated; the drift plan is my procedural drawing in the manner of a matrix-and-drift planting plan.
- **real, by geometry** The plant schedule on the detailed sheet is counted from the plants drawn in the framed part; the
  scale bar and the dimension are measured on the drawing.
- **to verify** The drawing scales printed on the detailed sheet (1:50, 1:20) are nominal labels. The typical planting
  detail (pit, root ball, mulch, planting soil) is generic and carries no dimensions on purpose; it is not a specification.
- **from V5** The titles and the loop verbs Explore / Review / Refine.

### 02 Research position (`js/position.js`)

- **mine** The three propositions and their names; plant kinds and heights (meadow grasses about 0.7 m, perennials about
  0.8 to 1.05 m, shrub row 1.85 m, tall grass 1.8 m, deciduous shrubs 1.5 m, small trees 4.3 m); what each kind does in
  spring, summer and winter (height share and state); eye levels (1.6 m standing on the walk, 1.17 m seated).
- **mine, a rule not a calculation** "View closed / filtered / open" is read from one opacity value per plant kind and
  season with two thresholds. It illustrates the kind of feedback planting gives a concept. It is not a sightline or light
  analysis.
- **real, by geometry** The depth of each proposition (0.9 / 2.3 / 3.2 m) and the meadow left (13.2 / 11.8 / 10.8 m) are
  measured on the drawing.
- **mine** The three closing remarks ("A wall at the edge of the meadow.", "It depends on when the grass is cut.", "An edge
  with depth, not a line.").
- **real** The plants are drawn by the Tool's plant renderer (`tool/plantgeo`, style A), by plant form, not by species.

### 03A Tool reuse (`js/tools.js`)

- **from V5, to verify** The text of Working environment, What it can do, Inputs → outputs.
- **mine, redrawn from documentation, to verify label by label**
  - Vectorworks Landmark, Landscape Area settings: "Calculate plant quantities based on", "Percentage (Fixed rate / Custom
    percentage)", the columns #, Plant, Rate, Percentage, the buttons Add Plant, Add Divider, Edit, Delete, and "Show Plants
    in 2D: None, Plant Cloud, Plant Line, Plant Symbols". Source pages: Vectorworks Help 2026 and 2025. The three rows
    (Grass 60 %, Perennial 25 %, Bulb 15 %, 5 / m²) are example values of mine.
  - Land Kit, component "Fill Area with Plants": inputs drawn as Area, Environment, Plants, weights, packing_ratio, fixed,
    constrained, buffer, with the defaults shown; the output caption. Source: Land Kit component reference and planting
    package page. Check the port names, the defaults and that the component page is current.
  - Pollinator Pathmaker: the three steps and the three sliders. The slider wording is my paraphrase of the public
    "How it works" page, not its text. Artwork by Alexandra Daisy Ginsberg; nothing is said about how its algorithm works.
- **mine** The three "What I extracted" lines.
- **real** The cuts under "How I use it" are from captures of the Planting Intelligence Tool on the Main Mall project
  (`tools/build_crops.py` lists each source file and crop box).
- The page states that no vendor code or API is used. Nothing on it describes a mechanism the vendors do not document.

### 03B Knowledge reuse (`js/knowledge.js`, `data/knowledge.json`)

- **real** The six counts and the line under "Planting Knowledge Base" (287 plants, 7,010 claims with the public layers,
  58 sources, 41 relations). Knowledge revision `kb-7a960ebedad7`, as in R1.
- **real** Every sentence about a plant, on the artefacts, on the threads and in the answer, is a record copied with its
  claim id. Stored statements are shortened mechanically to their value (the text after the dash, without the "in
  cultivation" bracket).
- **real, shown as drawing**
  - Plant library card: up to three fields of the plant's own records.
  - Robertson card: one dot per insect taxon listed (Yarrow 50, Eastern beebalm 36, Salal none).
  - Metro Vancouver card: the months of the restriction period, May 1 to October 15.
  - Survey card: one attributed remark, or "Not named by a respondent".
- **mine, schematic** The recipe card's coloured grid stands for a plan with its legend codes; it is not the Detroit
  drawing. The codes on it and the plan name and plant count are real. The Design literature card always shows the role
  structure "Matrix based"; the highlighted role is found by matching the plant's design line.
- **mine** The three questions and which sources each one calls: site → library, Metro Vancouver, survey; mix →
  literature, recipes, survey; flower visitors → Robertson. This is an illustration of a query, not a product feature, and
  no model is called.
- **to verify** As in R1: Yarrow was read against its sources in R1; Eastern beebalm and Salal are taken as recorded. The
  Salal design line is a model inference on record and is labelled so. Metro Vancouver rules change by stage and year.

### 04 LLM, Demo, 05

Unchanged. R1's notes stand: page 04 is a replay and not a model call; the Trial is a picture of the idea and not an engine
run; no water saving is claimed; the Notebook is a conceptual end state; page 05's four designer marks and the technical
sheet are illustrations of downstream human work.

## 4. For Opus to verify (research content and evidence)

1. 03A: every redrawn label and default against the current Vectorworks 2026 help, the Land Kit component reference and
   pollinator.art; whether the linked pages are the right and current ones; the V5 text cells of the first three rows.
2. 03A: that "What I extracted" and the stage mapping (D3) say what the research really took from each tool.
3. 03B: Eastern beebalm and Salal library records against their sources; the two design-role lines (Yarrow "emergent forb
   in a matrix-based mix", Salal "evergreen groundcover layer under a canopy"); the recipe memberships.
4. 03B: whether the three questions and their source mapping are a fair picture of how the Knowledge Base is queried by
   the Tool today.
5. 02: plant heights, seasonal behaviour and the view rule, as plausible for the named plant kinds in Metro Vancouver;
   the three closing remarks as design feedback a landscape architect would accept.
6. 01: that the sequence (concept, planting, two reviews, detailed design) and the content of the detailed sheet match the
   professional workflow the thesis describes; the nominal scales.
7. Carried over from R1: Great Plant Picks reuse terms (page 04), Metro Vancouver rules current check, what the Tool's
   Export really produces (page 05).

## 5. Skills used in R2

- **Project skill** `.claude/skills/planting-intelligence/SKILL.md` and `docs/r3-1/REFINEMENT.md`: read first; they set
  the linework language, the honest-wording rules and the Tool's vocabulary used on the boards.
- **Anatomy** (github.com/wheresryan22/anatomy, MIT, commit `1482e84`): tried for real.
  - What was done: `labs/anatomy-trial/` imports its `kit/iso-kit.mjs` unmodified in the browser and builds a planting bed
    as seven stacked layers (subsoil, planting soil, mulch, groundcover, perennials, shrubs, canopy tree) that lift apart.
    Used: `fitProjection`, `slabOf`, `cylinder`, `solidSvg`, `lineSvg`, `dotGrid`, `planOutline`, `translateAlong`,
    `depthOf`. Slider, Replay, arrow keys on the slider, reduced motion.
  - Checked: opened in the browser at 0 % and 100 %, painter's order and shading correct, no console error.
  - Not run: its Node-based build, audit and capture scripts (`kit/audit.mjs`, `scripts/drive.mjs`, `scripts/capture.mjs`).
    The R2 machine has no Node.js, so its geometry audit and its own browser verification were not exercised.
  - Decision: not used in the seven pages. Its solids are massing blocks; the pages need the Tool's plant line drawings
    and landscape plan conventions. Kept as method: the drawing and every number on it come from one model, layers are
    ordered by depth, values ease to their targets. It would suit a later explanatory figure of soil and planting layers.
- **frontend-design** skill: used as the review checklist on the redrawn pages (unneeded labels, dot-joined meta strings,
  card defaults, motion only where it explains). Two wording changes on 03B came from it.
- **Impeccable**: no copy on the R2 machine; not used in R2 (R1 used it).
- No AI-generated image anywhere. No motion library.

## 6. What was and was not checked in R2

- Viewed in the browser at 1440 × 900: 01 (all five steps), 02 (all five steps), 03A (last step), 03B (all four steps,
  three plants, three questions), 04 (last step), Demo, 05 (last step).
- Viewed at 1920 × 1080 and at 1280 × 720: one full state of each of 01, 02, 03A and 03B; at 1920 × 1080 also 04 and 05.
  Not every step was opened at these two sizes. The figures scale as one piece, so a step that fits at one size fits at
  the others.
- Page 02 with the Tool's WebGL renderer was viewed at 1440 × 900 only (five steps, winter). The test browser then lost
  its graphics context for the rest of the session, so at 1920 × 1080 and 1280 × 720 page 02 was viewed with its fallback
  (the same plants as glyphs). The stage scales as one piece, so the layout is the same; the fine-line plants at those two
  sizes still need one look on the presentation machine.
- Not viewed on page 02: the spring state with WebGL, and the grow-in animation at full frame rate.
- `tools/check.mjs` (R1's automated walk) was not run: no Node.js on this machine.
- Chrome only. No phone layout. Safari and Firefox were not opened.
- Speaker notes are V5's, unchanged, and were not re-timed against the new steps.

## 7. Data behind the boards

Unchanged from R1: `data/knowledge.json` built from `data/knowledge/` at product commit `6cab752`; `data/mainmall.json`
built from the local Main Mall design folder of 2026-12-09. No data file was rebuilt or edited in R2.
