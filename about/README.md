# Planting Intelligence · Interactive Narrative (Final Presentation Polish)

A presentation for a spoken preface of about three minutes, the Demo film, and a closing page. Seven pages, in the order
of the talk, one page on the screen at a time. Static files, no build step, no framework, no network call other than its
own files, no AI call.

This round is on the branch `feature/narrative-presentation-polish`, in a git repository started from the migration
package of `feature/narrative-refinement` (`c52cfd8`). The package carried no git history, so the first commit
(`baseline/c52cfd8-snapshot`) is a snapshot of those files, not a descendant of `c52cfd8`. Earlier rounds, in the
original repository: R1 `feature/narrative-production` (`080092e`), R2 `feature/narrative-visual-r2` (`606c063`), R3
`feature/narrative-visual-r3` (`7cdd99a`), Independent Creative Direction `feature/narrative-creative-direction`
(`8b0730d`), Targeted Visual and Research Refinement `feature/narrative-refinement` (`c52cfd8`).

## Story v2 (2026-12-12, branch `feature/narrative-story-v2`)

The designer's seven chapters, in the Narrative's own language: white paper, hairlines, the simple page title, no cover,
no chapter labels or rail, and no words on the boards that a drawing already says. `css/story.css` (loaded last) holds
the few additions.

| Page | File | What it shows |
| --- | --- | --- |
| 01 Workflow | `js/workflow.js` | Bubble diagram → planting diagram → detailed plan of B06, nothing else on the sheets; heavier arrows. |
| 02 Review | `js/review.js` | One bed through the proposal and three revisions; under it the same eight questions, filled by hand and begun again from nothing at every revision; last, the review assisted. |
| 03 Method Transfer | `js/tools.js` | The comparison table, as before. |
| 04 Knowledge Transfer | `js/knowledge.js` | As before, without the provenance words under each claim and answer. |
| 05 Large Language Model | `js/llm.js` | As before, fewer words; the lower band says what the model is for: For the Tool, For the Method. |
| 06 Demo · 07 Integration | `js/demo.js`, `js/conclusion.js` | As before. |

**Adjust panel** (`A`, or the small Adjust button bottom left; only on localhost): the current page's pace; any text on the
board, its title included, edited in place (labels inside the drawings excepted); the title size, the green and the warm
colour. Changes show at once and are kept as a draft in the browser; **Save to project** writes them to `data/adjust.json`
(through `tools/serve.py`), which the Narrative reads at start, so saved changes also travel with a published copy. Export
downloads the same file; Reset all drops the draft. Text edited on a board is found again by its place on the page: if the
page's code changes, an edit may no longer apply. `js/position.js` stays: it draws the four rounds of 02.
`tools/check.mjs` was written for the earlier pages.

## Open it

```bash
python3 -I narrative/tools/serve.py --port 8890
```

Then open http://localhost:8890/ in a desktop browser (made for 1920 × 1080, 1440 × 900 and 1280 × 800), and press `F`
for full screen. On a Mac, `START_NARRATIVE.command` beside this folder does the same.

## Presentation Mode

The Narrative opens in Presentation Mode: no site bar, no step dots, no Pause or Replay on the screen; the board has the
whole screen and the keys do the rest. Inside a page the animation plays by itself; between pages the presenter decides.

- Turning forward to a page (one `→`) plays its whole sequence from the start, with no click, every time, then holds the
  complete final board. Nothing loops and nothing turns the page by itself.
- Every board is composed once on a 1440 × 900 sheet and scaled whole to the window: a browser window with its toolbar,
  full screen, or a 16:9 projector show the same composition, never reflowed or cut (white paper fills the difference).
- 02 Research Position and 06 Demo are still boards: they open complete. Pages 01, 03A, 03B and 04 move for about 18 s
  together, 05 for about 4 s (each page's `pace` in `js/main.js`).
- Turning back opens the page on its final board. So does every page when the system asks for reduced motion.
- The chapters: `G`, or rest the pointer on the top edge of the screen. Notes `N` and Sources `S` slide in from the right.
- `P` or `Esc` leaves Presentation Mode for the site (its bar, the step dots, Pause, Replay); `P` or the bar's
  **Present** button goes back.
- A held or paused page says so in small type, bottom right.
- Touching a control on a page (a plant, a scheme, Original / Trial, a tool name) holds the page where it is; the
  interactions are there to use, never needed.
- The mouse wheel, the end of an animation and a focused button never turn the page. A clicked button gives the keys back
  at once.
- Outside Presentation Mode, bottom right: the step dots, Pause / Resume, Final board, Replay. They and the cursor fade
  after 2.4 s without movement.
- The Demo page keeps the film's own play, pause and progress controls; the film never moves on by itself.

## Keys

| Key | Does |
| --- | --- |
| `→` `↓` `PageDown` | next page (presenter remotes send these) |
| `←` `↑` `PageUp` | previous page, shown on its final board |
| `Space` `K` | pause / resume the page; on the Demo page, play / pause the film |
| `R` | replay the page from the start |
| `E` | final board of the page, at once |
| `Shift` + `→` / `←` | one step forward / back by hand (the page then holds) |
| `1` to `7`, `Home`, `End` | a page, first, last |
| `F` or `F5` | full screen (F5 never reloads) |
| `B` or `.` | blank screen |
| `N`, `S` | speaker notes, sources |
| `G` | chapters (the site's page list, over the board) |
| `P` | Presentation Mode on / off |
| `Esc` | close the panel, end the blank screen, close the chapters; else leave Presentation Mode |

A page can be opened directly: `?scene=llm` plays it. `?scene=llm&step=3` holds that step, for checking a drawing; never
use it for a talk. `?present=0` opens the site instead of Presentation Mode.

## Pages

| Page | File | What moves, what can be touched |
| --- | --- | --- |
| 01 Professional Workflow | `js/workflow.js`, `js/site.js` | Bed B06 and its neighbours as three plans with the same site, size, scale and orientation: a bubble diagram, a preliminary planting plan, a CAD-style detailed planting plan. A two-way arrow joins the first two, a one-way arrow leads to the third; both stand on the centre of the stage names and a pulse runs along them as the work moves. The first two are revised against each other twice; then one step to the third. |
| 02 Research Position | `js/position.js`, `js/site.js` | The research motive, played in time on bed B06: a planting proposal is made to test the spatial concept, the planting does not reach the intended character, the work returns to the concept, plant selection, composition and layout are reconsidered, and this happens again. One sentence under the plan says what the drawing is doing. No counts, no chart, no solution shown. |
| 03 Method Transfer | `js/tools.js` | One matrix, always whole: Vectorworks Landmark, Land Kit, Pollinator Pathmaker. Above each column one main image and two details from the vendor's own pages (classroom version) or redrawn figures (public version). Short rows for nature, prerequisites and scope; the workflow as numbered steps; core capabilities; methods to transfer as names only. With a tool marked, the capabilities behind its methods light up inside the table. |
| 03 Knowledge Transfer | `js/knowledge.js` | Existing knowledge, knowledge extracted, knowledge base, design application, read left to right: six sources as drawn artefacts, the kind of knowledge taken from each and its state for one plant, the plant's entry, and four design uses (plant selection, planting composition, ecological considerations, site-specific decisions), each answered from the sources that hold that kind of knowledge. Three plants can be chosen. All records are the real knowledge base's. |
| 04 Large Language Model | `js/llm.js` | One request replayed on bed B06 (marked Replay): natural language routed to the Knowledge Base and the Web Tool, an illustrative trial with Original / Trial and Apply / Discard. Below, My Planting Notebook as a research direction: knowledge expansion (extract, organise, supplement) and user-editable knowledge (review, edit, add experience), each sign standing again on the board beside what it would act on. No invented note or knowledge. |
| Demo | `js/demo.js` | 16:9 stage for the film. Name the file in `media/film.json`, or choose / drop a local file. |
| 05 Workflow Integration | `js/conclusion.js`, `js/site.js` | The plant axonometric of bed B06. Human Review happens on the plants: a group is selected, four plants are moved, the move is checked against the recorded tree-crown zone, the group is confirmed. Below, the same bed as a CAD-style planting plan, and CAD block output marked Future direction. |

## Page 03A: two versions of the figures

- **Classroom**: real material from the vendors' own public pages, cropped and set on the white page. The files live in
  `img/local/tools/`, which git ignores. On another computer run `img/local/fetch.ps1` once. Conditions of use and the
  list of files are in `img/local/README.md`. This material is shown in the room and is not published.
- **Public**: where those files are absent (any published preview) the page shows the three figures redrawn for R3.
  `?figures=drawn` shows this version on a machine that has the files.

## Structure

```
narrative/
  index.html            the seven pages
  css/system.css        tokens (the Tool's), type scale, bar, steps, notes panel
  css/scenes.css        the figures of pages 04, Demo and 05 (and R1 rules no longer used)
  css/r2.css            pages 03A, 03B (and R2 / R3 rules for 01, 02, 05 that are no longer used)
  css/cd.css            this round: pages 01, 02, 03A and 05
  js/deck.js            Presentation Mode: pages, steps, keys, notes, the whole state machine
  js/clock.js           the presentation clock: every timed step waits on it, so Pause holds the whole page
  js/draw.js            SVG helpers, axonometric, eased values
  js/site.js            bed B06 and its neighbours in one frame, the planting states, plan symbols
  js/main.js            the pages in order, their step counts and dwell times
  js/notes.js           speaker notes (V5 text), hints, sources
  js/<page>.js          one module per page
  tool/forms.js         copy of the Tool's plant drawing (see tool/PROVENANCE.md)
  img/local/            real vendor material for page 03A; only README.md and fetch.ps1 are in git
  data/*.json           built by tools/build_data.py from the knowledge base and the Main Mall design
  media/film.json       where the film is named
  tools/                serve.py, build_data.py, build_crops.py, check.mjs, sync_tool.sh
```

To change the pace of a page, edit its `dwell` list in `js/main.js` (milliseconds per step). Page 02 is a timeline: its
times are the `PASS`, `FIND` and `END` lists at the top of `js/position.js`. To change a text on a board, edit the page
module. To change a colour or a size, edit the tokens at the top of `css/system.css`.

## The film

Put the file in `media/` and name it:

```json
{ "src": "media/main-mall.mp4", "poster": "media/main-mall.jpg", "title": "UBC Main Mall" }
```

Video files in `media/` are ignored by git on purpose (size, and the clearance of what the film shows is the designer's
decision). A file chosen or dropped in the browser is played from memory in that tab only.

The published film is the one exception, named in `media/.gitignore`: `PI_Film_Intro-05_v2.mp4` (2026-12-14), the whole
film (Intro–05, 9:11, with narration and sound) as a web encode under GitHub's 100 MB file limit, so that GitHub Pages
serves it as `video/mp4`. Its cover is a frame of the film. A new cut gets a new file name, so no browser keeps the old
one; `PI_Film_Intro-05_v1.mp4` (the silent cut) is in the git history only.

## Rebuild the data and the cuts

```bash
python3 -I narrative/tools/build_data.py
```

```bash
python3 -I narrative/tools/build_crops.py
```

Both read only. `build_data.py` reads `data/knowledge/` of this repository and the local Main Mall design folder
(`../PI_Demo_Studio/Phase04_Live_Design/data`, or `--design <folder>`). `build_crops.py` needs Pillow and the local captures.

## Check

`tools/check.mjs` (Playwright) was written for R1 and has not been run since: there is no Node.js on the machine used for
R2, R3 and this round, and its step counts no longer match. This round was checked by hand in a browser.

## Boundaries kept

- Nothing outside `narrative/` is changed: no product source, data, algorithm, backend, budget, ledger or deployment file.
  The Demo film project is not touched.
- No live AI call, no key, no generated image. Page 04 is a replay written for the board and says so.
- No measured saving, speed or ecological outcome is claimed anywhere.
- No vendor image is in the repository or in a published preview.

## Design system, skills and sources used

- **The Tool's own design language** (read first, from this repository): tokens of `src/site/app.css` and
  `src/site/studio.css`, Instrument Sans (`assets/fonts/instrument-sans/`, OFL, copied to `fonts/` with its licence), the
  six plant forms of `src/mixui/forms.js`, the Tool's words. One meaning was added, not a palette: the Tool's warm tone
  marks what the designer does.
- **Project skill** `.claude/skills/planting-intelligence/SKILL.md` (linework language, knowledge scales, honest wording).
- **The Tool's plant rendering**: `tool/forms.js` draws every plant on pages 01, 02, 04 and 05.
- **frontend-design** skill: the review checklist for hierarchy, type and templated defaults.
- **Anatomy** (MIT): not used in this round. Page 01 is plan only by the brief, and page 05 is the R2 axonometric, which
  is drawn by `js/draw.js`. Its copy in `tool/anatomy/` and `js/bed.js` (R3) were removed.
- **Impeccable** and a Motion Design skill: not installed on this machine (Impeccable needs Node.js and adds hooks; that
  is the designer's decision). Motion is CSS transitions and one `requestAnimationFrame` timeline per figure, so every
  animation can be edited as plain text.
- Research sources are listed per page in the Sources panel (`js/notes.js`).

## Website (2026-12-12, fifth review)

The Narrative is a website only (Kay: no talk use any more; `?present=1` still shows a board whole, for checking).
There is no bar: a quiet rail of seven marks at the right edge (the name on hover) and a ↓ button to the next chapter.
The seven chapters follow one another down the page, each held still while its steps are scrolled through. A chapter can
set how much scrolling each step takes (`stepH` in `js/main.js`, a share of the window's height).

The words are Kay's, verbatim (`js/chapter.js`). Each chapter places them its own way (`css/chapter.css`):

| Chapter | Layout |
|---|---|
| 01 | The drawings are on the left. The column on the right holds the number, the title and the sentences on a reel. |
| 02 | The title sits in the corner beside the bed. The sentences run beside the review rows. |
| 03 | A reel that moves sideways as the page is scrolled down. Its panels are the opening (with the three tools as a contents you can click), one tool per screen, and Methods to Transfer. |
| 04 | The drawing comes first; the words are its caption. |
| 05 | Everything is in one line. The request then plays in its own order: the question, the Knowledge Base, the Web Tool, the trial, the decision, the notebook. |
| 06 | The film comes first. The words, the case study and the two ways into the Tool sit beside it. |
| 07 | The drawing stands alone. Kay's paragraph and the way into the Tool close the site at its foot, with every chapter's Sources. |

Every scroll has its stop (deck.js, "FIXED STOPS"): one gesture of the wheel or trackpad, one swipe or one key moves
the page to the next stop with the browser's own smooth scroll (it stays even while a large drawing repaints); a new
swipe during a glide is taken at once, one stop further on; a stop for each step of each chapter, then the close and the foot. Type comes
from one scale at the head of `css/chapter.css` (`--t-*`). Page 03 shows three pictures Kay chose, cropped to 3 : 2
(sources and crops in `img/local/README.md`; not cleared, never published). 07 draws the axonometric square over its
plan at the plan's scale, joined by projection lines.

A sentence on a reel (`beats()` in `js/chapter.js`, `travel()` in `js/deck.js`) holds at the reading line while its steps
are scrolled through, then the reel slides on to the next. A term the drawing shows is set in green, or warm for the
designer's own work. Page 03 shows the vendors' own pictures where this machine has them (classroom only) and the redrawn
figures elsewhere or with `?figures=drawn`.

## Phones and iPads (2026-12-14)

`assets/device.js` names the screen on `html[data-dev]`. The desktop is unchanged: every rule in `css/devices.css` and every
new branch in `js/deck.js` asks for the device first.

- **iPad sideways (`tablet-l`)** keeps the scaled board (fit ≈ 0.71–0.95). The rail marks, the ↓ cue and Play are 44 px
  targets, and the rail's names show while a finger rests on the rail. One swipe moves one stop. While the finger is down,
  the board follows it a little. A short, slow drag springs back to where it was. A swipe made during a glide counts from
  where the glide is going. In 03 a sideways swipe turns the panels. Code: deck.js "TOUCH".
- **Phones and iPad upright (`phone-p`, `phone-l`, `tablet-p`)** read as a normal page (`html.rd`). There is no `--fit`.
  Each chapter shows its number and title, then its sentences as paragraphs, then its drawing. A drawing plays its whole
  sequence once when it is well in view, then stays on its final board. Replay, or a tap on the drawing, plays it again.
  Only one drawing plays at a time, and one scrolled away is finished at once. With reduced motion, every chapter shows
  its final board. A thin bar at the top names the chapter and opens the list of chapters. It hides while you scroll down
  and comes back when you scroll up. Code: deck.js "READING".
  - 03: the three tools form a row of cards you swipe sideways, with hairline marks under it.
  - 04: the board is kept at a size you can read (`--kb-s`) and is swiped sideways.
  - 05: the Knowledge Base and the Web Tool are stacked on a phone held upright, and side by side elsewhere.
  - 06: the film runs full width, then the words, the case study and the two ways into the Tool as full-width buttons.
  - 07: on a phone held upright, the drawing keeps a readable width and is swiped sideways.
  - Phone sideways: in 01 and 06 the drawing or film sits beside the words.
- Heavy drawings that are off the screen skip layout and paint (`content-visibility`); their boxes keep their own
  proportions, so nothing on the page shifts.
