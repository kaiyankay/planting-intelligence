# Final Presentation Polish · change note

Branch `feature/narrative-presentation-polish`, on top of `baseline/c52cfd8-snapshot` (the migration package as it
arrived; the package had no git history, so this is a snapshot of `c52cfd8`, not a descendant). The narrative, its
pages and their drawings are Fable's; this round only polishes them for a live talk.

## Presentation Mode (`js/deck.js`, `js/clock.js`)

- One page on the screen at a time, no scrolling. Each page plays its sequence once, then holds the full final board. It
  never loops and never turns the page by itself.
- `→` `↓` `PageDown` next page, `←` `↑` `PageUp` previous (on its final board). `Space` pauses and resumes, `R` replays,
  `E` jumps to the final board, `Shift`+`→`/`←` steps by hand. `F`/`F5` full screen, `B`/`.` blank, `N` notes, `S`
  sources. All keys are in `README.md`.
- A page already played, a page reached going back, and every page under reduced motion open on the final board.
- Every timed step runs on a pausable presentation clock. Pause also holds the page's CSS and Web Animations.
- The wheel, the end of an animation and a clicked control never turn the page. A clicked button or film gives the keys
  back. Touching a page control holds the page.
- Controls (step dots, Pause, Final board, Replay) and the cursor fade after 2.4 s of stillness.
- On the Demo page `Space` plays and pauses the film. The film keeps its own controls and never moves the talk on.

## Pages

- **02 Research Position**: each round now leaves a numbered record under the plan: the finding, then the concrete
  change to the planting ("Accent zone moved; Persicaria replanted in it"). The same numbers mark the plan where each
  finding was made. Closing line: "Keep these iterations. Reduce the repeated work of redrawing the planting after each
  one." Frame cost cut: a hidden plant mark leaves the drawing instead of standing at opacity 0, and sedges and dots fade
  by stroke and fill opacity. Headless, 1920 × 1080: 24 fps (p95 150 ms) before, 46 fps (p95 33 ms) after.
- **03A Method Transfer**: the Vectorworks detail no longer carries a stray corner of the neighbouring 3D figure. The
  main Vectorworks image is now evidence for "Plant as a data object". The Land Kit sun analysis is toned down so it no
  longer outweighs the main image. Nature, Environment and Design scope read quietly; capabilities and methods carry
  the weight.
- **03B Knowledge Transfer**: the source artefacts show what each source is (fields, a visitor list, a watering
  calendar, a written answer) instead of repeating the record text. The column heads were raised one step.
- **04 Large Language Model**: a three-column band under the board: natural language interaction ("In the Tool, replayed
  here"), then knowledge expansion and user-editable knowledge under "My Planting Notebook · Research direction".
  Existing capability and future direction are kept apart.
- **05 Workflow Integration**: rebuilt to echo page 01: "Planting design" above "Detailed design" with a one-way arrow.
  Human Review runs on the axonometric plants (select, modify, verify against the recorded tree-crown zone, confirm). The
  confirmed group keeps an outline and a "Reviewed" tag. CAD block output is marked Future direction.
- **01** and the Demo page are unchanged apart from pacing and keys.

## Type

One scale across pages: titles 47.5 px; section and stage names one token, `--t-name` (about 28 px at 1920 × 1080; 01,
02, 03A, 04 and 05); sub-heads `--t-head` (about 21 px); remarks 20.7 px; labels 14–16 px. Checked by measuring
rendered sizes.

## Checked

- Final boards at 1920 × 1080, 1440 × 900 and 1280 × 800: no overflow, no console errors.
- A scripted talk run, 29 of 29 checks passed (run twice): the whole sequence 01 → 05; the wheel; pause and resume; E;
  R; a double press; back navigation; a clicked control; the film with a local clip (play, pause, ends without moving on,
  → with the film focused); Home; blank; Shift+←; reduced motion.
- Not checked: real full screen and a physical presenter remote. Both run headless only, and they use the same keys.

## Open

- The final Demo film is not placed (`media/film.json`).
- Page 02 still spends part of each frame compositing one transform per plant. Baking positions into the geometry would
  go further, but it would change how the drawing is built.
- My Planting Notebook is presented as a research direction. If the Tool already keeps model-proposed knowledge for
  confirmation, the labels on page 04 should say so: a question for the Designer.
