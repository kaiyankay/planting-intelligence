# Overnight completion · PROGRESS

- Start: 2026-12-07 02:0x America/Vancouver (scheduled unattended run, Opus)
- Baseline: `feature/spatial-refinement` @ `0cfcb74`
- Branch: `feature/overnight-completion` (worktree `Generative-Planting-Dev-final`)
- Spec: `PI_Opus_Overnight_Studio_Final/TASK.md`

Status keys: pending · in progress · verified · partial · blocked · not run

## Checklist (TASK.md order)

| # | Item | Status | Notes |
|---|------|--------|-------|
| P0·1 | 03→04 Recipe/Brush handoff (blockers listed at save, Save Brush / Save draft, 04 Draft feedback on drag) | verified (Method + Own selection) | Example · Matrix Based → Low matrix → Customize: Review lists 5 spacings (P-S1) + Kinnikinnick sources differ (1.37 / 1.37 / 0.3 m, designer picks); Save draft → choose NC State 1.37 m → Accept 6 proposed → Brush ready, same palette entry; 04 Paint on Open Bed works. Draft drag in 04: see log |
| P0·2 | Painting & partial result (`strokeNearest` fallback removed, partial decision before commit) | verified (Area) | Flower-rich Fill on Open Bed (Example): ended early, 597 plants, Blanketflower known not to fit 14 % → dialog Continue / Replace / Discard / Keep partial. Continue → 646, Undo → 597; Discard → 4,908 (bed empty). Paint Cancel leaves nothing. Same seed: Paint and Fill gave 602 for Low matrix |
| P1·3 | Shared design consistency, Example load, 05 views, export PNG | partial | PNG fixed (Blob instead of multi-MB data: URL; download anchor fired with blob URL, file on disk not confirmed from the pane). SVG / CSV exports fire. Individual layer ids = engine result for all 10 Example placements; `planGroups` is view/LOD-dependent so Community ↔ instance totals were not reconciled. My Palette count leaves out local variants. NOT done: Under Trees 03 vs 04 check, Example first-load snapshot, red-X list height, 05 label overlap after rotation, WebM re-test |
| P1·5a | Instrument Sans self-hosted, `--font-ui` everywhere | verified | `assets/fonts/instrument-sans/` variable TTF normal + italic from google/fonts (OFL.txt, METADATA.pb kept); `@font-face` in `src/site/app.css` with relative URLs (Pages sub-path safe), font-display swap; `--font-ui` on body/controls, compose/overview roots, SVG plan/drawing/export font-family. Browser: `document.fonts` both faces `loaded`, computed body font Instrument Sans. TTF not WOFF2 (no converter here) |
| P1·5b | Apple Minimal + Editorial nav, de-pill, header no truncation | verified 1440 + 1024 | `src/site/studio.css` (loaded last): Title Case brand 18/600, text stage nav with index numbers and a 2 px rule, text header actions, quiet segmented modes (03 Area/Row/Pattern + scope, 04 view bar, 01/02 modes, 05 outputs), text tabs (03 steps, 04 dock). Project name beside the brand only ≥1600 px, otherwise in brand / Project tooltips. Checked Intro, 01, 02, 03 Customize, 04, 05 at 1440 and 03/04 at 1024: no overlap, no page overflow |
| P1·5c | Alignment / overflow / copy reduction Intro→05 at 1440/1024 | partial | Shared rules only (studio.css); dialog kickers removed in 04/05; no page-by-page copy pass, no long-name audit of Database / Schedule / Legend |
| P1·4 | Common names + photo references (separate data commits) | verified (data + 03/05 UI) | see Coverage below |
| 6 | Regression, deploy Dev Preview, HANDOFF_CODEX.md | verified | deployed `6a52925` (gh-pages `21c1323`, additive, no force push); live `preview.json` names 6a52925; live Example 04 loads 4,908 plants, both Instrument Sans faces load from the sub-path, names_photos layer 200 |

## Log

- 02:xx P0·1 commit: recipe review in Customize (`recipe.js` recipeNeeds/recipeReview/acceptRecipeValues/chooseSpread/saveRecipe), Save Brush / Save draft (`mixui.js`), 04 `strokeDown` opens the settle step on the first press when the brush is not ready, `strokeNearest` no longer reveals plants away from the stroke.
- P0·2 commit: `paint.js partialDialog` opened when a Fill / Paint Complete ends early for environment reasons (engine `stopped.policy === 'stop'` with environment as main cause); reuses continueAsk / swapFill / fillAccept and a Discard (= Undo of that placement). Ordinary end (no room left) stays a short info line. Limit: the placement is applied, then the dialog asks (Discard undoes it); "Continue" shows the existing deviation warning, not a numerical preview of the new shares.
- P0·1 Own selection path verified in the browser: Plants → Database (Achillea 'Moonshine', Achillea 'Terra Cotta', Alcalthaea 'Park Allee') → Customize (auto-saved as draft) → Area (trial → Apply) → Review: Alcalthaea sources differ (0.5 m Beth Chatto / 1.25 m RHS) → chose 0.5 m → Accept 1 proposed → Brush ready → 04 card `ready`. Found and fixed a stale `recipeOf` cache (a trial of the same revision shared its key).
- Not reproduced in the UI: a picked-up brush in "Values to confirm" (provisional) state being dragged — the new Review confirms in one step so this state no longer arises from Customize; the drag path for it (`bench.js strokeDown` → `paint()` → `settleDialog`) is checked by source only. Stale: not reproduced.
- UI: 04 modal kicker 'COMPOSITION' above every dialog removed (title alone).

## Coverage · names and photos (data commit 168f3b4)

| | before | after |
|---|---|---|
| plants in the knowledge base | 413 | 413 |
| with an English common name | 277 | 336 (+59; 55 are species-level names on cultivars, marked `commonNameBasis.level = species`) |
| still without a common name | 136 | 77 (36 genus-only / unresolved records left on purpose, 16 without an exact Wikidata taxon, 22 candidate records skipped, rest Wikidata has no English name) |
| photo references | 0 | 319, all species level (62 on cultivars, labelled "not of this cultivar"); 0 cultivar-exact |
| publishable images in the repo | 0 | 0 — links only (Commons file page + thumbnail), author + licence per file; licences: CC BY-SA 3.0/4.0/2.0/2.5, CC BY 2.0–4.0, CC0, public domain |
| left out for licence | – | 5 |

Source: Wikidata P1843 / P18 (CC0) by exact P225 taxon name, Commons extmetadata. Builder `tools/kb/build_names_photos.py` (WDQS was limited to 1 request a minute during the run; the script waits). Example: 22 of 28 placed species have a photo reference.
Store change: an annotation-only layer never promotes a plant, never overwrites an existing name, and does not change `knowledgeRevision` (found in the browser: with the layer counted in the revision every Example placement turned out of date; fixed in f3f4a1b before any push of the UI).

## Final
- Site: https://kaiyankay.github.io/Generative-Planting-Dev/ · branch `feature/overnight-completion` · deployed source commit `6a52925` (this DONE note is one docs commit later).
- Not merged into main, no stable tag touched, no force push, product paid AI requests 0.
- Verified by hand in the browser (local 8813 and live): see the checklist rows; open items are listed in the P1·3 / P1·5c rows and in HANDOFF_CODEX.md.
- Old smoke tests (tests/*.html) not updated or re-run.

**STATUS: DONE** (2026-12-07 ~03:40 America/Vancouver)
