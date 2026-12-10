# Real-input journeys · 46 / 46 steps

Run 2026-11-29 14:28:33 – 2026-11-29 14:31:05 · headless Chrome over CDP, ANGLE Metal; real mouse / wheel / keyboard events; one browser profile · viewport 1440 × 900 unless a step says otherwise · console errors: 0

Browser: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36` · renderer: `ANGLE (Intel, ANGLE Metal Renderer: Intel(R) Iris(TM) Plus Graphics 650, Unspecified Version)`

Written by `tools/phase02_1/report_tables.py` from [e2e.json](e2e.json); the observed values of every step are in that file.


## Journey 1 · Site, selection of any lawns, camera

| # | Done | Expected | Result | s |
|---|---|---|---|---|
| 1 | open the page | the whole site in axonometry; no S3 / S4 / S5 navigation; the bar offers to continue with the whole site | pass | 0.21 |
| 2 | Conditions (nothing selected) | the view turns to Plan and the whole framework is fitted into the free part of the window; classes of the whole site are drawn | pass | 1.21 |
| 3 | click one lawn (the one a section line cuts in two) | the whole physical lawn is selected as one; the classes of every lawn stay on the drawing; the camera does not move | pass | 0.9 |
| 4 | Shift-click two more lawns, not adjacent, in other sections | three lawns across Sections 3, 4 and 5 are selected together; selecting does not move the camera | pass | 1.12 |
| 5 | Focus | the union of the selected lawns is fitted into the free part of the window; picking still maps pixels to the same ground | pass | 0.9 |
| 6 | All, then Clear | all seven framework pieces (six lawns), then nothing: the whole site again | pass | 0.85 |
| 7 | double-click a small lawn, then Back to site | the lawn is selected and brought into view; Back to site shows all lawns again | pass | 1.63 |

## Journey 2 · Panels, window sizes, manual zoom, drawing while the layout changes

| # | Done | Expected | Result | s |
|---|---|---|---|---|
| 8 | 1440 × 900: a lawn in focus; minimise the panel, open it, open Layers, close Layers | after each change the lawn lies inside the measured free rectangle and under no panel; picking is unchanged | pass | 3.19 |
| 9 | 1024 × 520: a lawn in focus; minimise the panel, open it, open Layers, close Layers | after each change the lawn lies inside the measured free rectangle and under no panel; picking is unchanged | pass | 3.0 |
| 10 | 820 × 620: a lawn in focus; minimise the panel, open it, open Layers, close Layers | after each change the lawn lies inside the measured free rectangle and under no panel; picking is unchanged | pass | 2.99 |
| 11 | zoom in by wheel and pan by hand in Conditions, then Beds, Overlay, Beds | the position and the scale the user set stay exactly as they are through the step changes | pass | 3.03 |
| 12 | while a freehand stroke is in progress: the panel grows and a fit is requested | the camera does not move during the stroke; the fit waits and runs when the stroke ends; the stroke becomes a bed | pass | 2.79 |

## Journey 3 · Unknown soil, schemes, demo, values, a field of one's own

| # | Done | Expected | Result | s |
|---|---|---|---|---|
| 13 | Classification: Light, Habitat, Spatial with soil unknown | three different groupings of the real cells, each closing on the framework area; the soil is unknown and says so; no soil class is invented | pass | 3.46 |
| 14 | Demo: switch the Vancouver demo scenario on, then off | marked as demo; uniform values add no spatial difference (same number of classes); off restores exactly the classes before | pass | 2.63 |
| 15 | Fill in: draw an area on a lawn, moisture = wet (observation), Preview, Apply | the preview lists the cells; after Apply the Habitat classes gain a moisture axis: wet where stated, unknown everywhere else | pass | 5.25 |
| 16 | define a field of one's own: Winter waterlogging (none / occasional / frequent, in winter) | the field exists with a stable id, ordered values and its context; it holds no value and does not touch the classes | pass | 2.99 |
| 17 | try a duplicate name, then a number without a unit | both are refused with a reason; nothing is defined | pass | 2.8 |
| 18 | state Winter waterlogging = frequent for one lawn (assumption); then choose the field for classification | a value changes no class by itself; once the user chooses the field, the classes split by it and unknown stays unknown elsewhere | pass | 4.63 |
| 19 | undo everything (⌘Z) | the field, the records and the classes they made are gone: soil unknown again, nothing left behind | pass | 2.06 |
| 20 | Import the CSV template | areas become records after the preview; point samples stay points and change no cell | pass | 2.32 |

## Journey 4 · Drawing: the reported case and every tool

| # | Done | Expected | Result | s |
|---|---|---|---|---|
| 21 | the reported case: Sample bands on Lawn 01 selected, the lawn itself selected, then draw freehand on the neighbouring Lawn 02 | a new bed appears on Lawn 02 at once; the sample bed is untouched; no 'Keep' bar; the selection did not clip anything | pass | 6.64 |
| 22 | ⌘Z, then ⇧⌘Z | the new bed goes and comes back | pass | 0.85 |
| 23 | P, four corners on Lawn 04, Enter | a polygon bed of the drawn area; the area travelled with the pointer while drawing | pass | 3.64 |
| 24 | B (brush): one stroke, a second stroke beside it, Done | the first stroke makes a new bed; the second joins that same bed (named in the banner); Done ends the session | pass | 1.96 |
| 25 | Erase on the active bed, Done | only the active bed loses area | pass | 1.18 |
| 26 | explicit Add (a shape at the bed's edge), then explicit Cut (a hole in its middle) | the named bed grows, then gets a hole; each mode ends after its shape and returns to the bed | pass | 5.38 |
| 27 | Split: a straight line across the bed | two beds whose areas add up to the bed before | pass | 1.01 |
| 28 | Offset +0.5 m, then −0.5 m | the bed grows and shrinks; a neighbour it would meet asks first | pass | 2.3 |
| 29 | freehand outline that crosses itself (a bow tie) | the even-odd shape is shown as it will be (two parts); nothing is repaired silently: the result is said, or asked when much would be lost | pass | 3.37 |
| 30 | one freehand shape across the path between two lawns | one bed in two parts on the two lawns; the path is left out and that is said | pass | 2.75 |
| 31 | a freehand shape entirely on paving | nothing is written, no history entry, no 'Keep' button; a short reason and what to do | pass | 2.14 |
| 32 | Add a shape that lies wholly inside the bed already (no change) | nothing is written and no history entry; the reason is said | pass | 2.95 |
| 33 | a new shape over an existing bed | the overlap is shown in red and asks; nothing is written before the choice; 'Trim this shape' keeps the other bed whole; no area is counted twice | pass | 2.99 |
| 34 | Limit work to the selection, draw outside it, lift the limit, draw again | the limit is explicit and always shown; outside it nothing is drawn and the reason offers to lift it; after lifting the same shape is a bed | pass | 6.3 |
| 35 | cancel in the middle: Esc with three polygon corners, Esc during a stroke, then leave the step and come back | nothing is committed by a cancelled operation and no state is left hanging | pass | 3.11 |

## Journey 5 · The reserved Claude entries

| # | Done | Expected | Result | s |
|---|---|---|---|---|
| 36 | Conditions › Add what you know › Describe: type a sentence and press the button | the true state is shown (AI not connected · API pending); the button is disabled; typing creates nothing; Fill in still works | pass | 1.87 |
| 37 | Beds › Describe: type and press Generate; then 'Load editable example' | no bed is generated; the example is a real two-band bed made by the bed engine, labelled sample · deterministic, not AI | pass | 2.51 |
| 38 | edit a corner of the example by hand, then View overlay | it is an ordinary editable bed; its overlay closes on its area | pass | 1.75 |
| 39 | fixture: recorded tool calls through the assistant tools (no model): preview, apply, apply twice, stale, wrong step, bad arguments, undo | preview writes nothing; apply is one undoable step; a used or stale proposal and a tool of another step are refused with a code | pass | 0.32 |

## Journey 6 · Overlay, files, reload

| # | Done | Expected | Result | s |
|---|---|---|---|---|
| 40 | draw a bed, then View overlay | the same place and scale; the bed is divided by class; numbers on the drawing, rows in the panel and the computed areas agree and close on the bed | pass | 4.53 |
| 41 | Axo in Overlay, then Beds and back | the same geometry on the terrain with the crowns as outlines; a view the user chose is not switched back by a step change | pass | 3.65 |
| 42 | change the classification, then the bed | a classification change leaves the bed's geometry alone and re-divides it; a bed change is re-divided at once and still closes | pass | 1.48 |
| 43 | Import a design file written by Phase 02 on site data 1.0 | every bed and record as drawn, its own rule kept (not silently changed to the new default), overlays recomputed and closed; the user is told | pass | 1.79 |
| 44 | undo the import; add a field, a record and a working-area limit; reload the page | beds, field, record, scheme and the limit come back from this browser's storage | pass | 3.54 |
| 45 | Export JSON, Reset design, Import the exported file | the file carries the Phase 02.1 blocks (classification, customFields, workingArea, lawns) beside the 0.1.0 contract; re-imported it is the same design | pass | 2.94 |

## Journey 7 · A first visit (agent walk-through, not a user test)

| # | Done | Expected | Result | s |
|---|---|---|---|---|
| 46 | arrive with nothing stored; Continue; See the classes; Beds; Draw; one freehand loop; View overlay | from arrival to a first bed and its overlay without reading instructions: every panel is short and the next action is one visible button | pass | 6.53 |

## Recordings

| Journey | File | Frames |
|---|---|---|
| 1 | [recordings/j1-selection-and-camera.webp](recordings/j1-selection-and-camera.webp) | 10 |
| 3 | [recordings/j3-conditions.webp](recordings/j3-conditions.webp) | 45 |
| 4a | [recordings/j4-reported-case.webp](recordings/j4-reported-case.webp) | 15 |
| 4b | [recordings/j4-tools.webp](recordings/j4-tools.webp) | 37 |
| 6 | [recordings/j6-overlay.webp](recordings/j6-overlay.webp) | 18 |
| 7 | [recordings/j7-first-visit.webp](recordings/j7-first-visit.webp) | 13 |
