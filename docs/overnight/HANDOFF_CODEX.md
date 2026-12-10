# Overnight completion · handoff for independent acceptance (Codex)

Branch `feature/overnight-completion` (from `feature/spatial-refinement` @ `0cfcb74`), not merged. Dev Preview: https://kaiyankay.github.io/Generative-Planting-Dev/ (`preview.json` names the deployed commit). Paid AI requests: 0.

## What to try (normal UI, no console writes)

1. **03 → 04 brush (P0·1).** Example → 03 → Methods → Matrix Based → Low matrix → Explore → Customize.
   Expect: header button **Save draft** (not "+ Palette"); under Area/Row/Pattern a **Review** list: 5 spacings "plants touch at their spread (rule P-S1)" and Kinnikinnick "sources differ on the spread" with the three recorded values as links.
   Save draft → note names what remains. Click a Kinnikinnick value → saved, the row goes. **Accept N proposed** → "Brush ready", same palette entry.
   04: pick Low matrix, Paint on Open Bed → trail while solving, plants along the stroke, Complete / Cancel.
   Second path: 03 Intention → Plants → tick three plants → Customize selected → Area → Apply → Review → Accept → 04 card is ready.
   Draft in 04: its card says "Draft · finish in Customize →" and opens that recipe with Review open. A brush in "values to confirm" state answers the first press with the settle dialog (`bench.js strokeDown` → `paint()`); this state was not reproduced in the UI.
2. **Partial result (P0·2).** Example 04: Flower-rich → Fill tool → Open Bed. Expect a dialog "Flower-rich ended early on Open Bed" (597 plants, Blanketflower known not to fit 14 %) with shares placed vs asked, and Continue with the others… / Replace it here… / Discard / Keep partial / Decide later. Discard returns to 4,908. A fill that ends because there is no room (Low matrix) only says so in a line.
   `strokeNearest` no longer draws plants away from the stroke.
3. **Type and navigation.** Every stage: Instrument Sans (self-hosted, `assets/fonts/instrument-sans/`, OFL), one-line header "Planting Intelligence" + text stages with a short rule, quiet segmented view modes, text tabs. Check 1440 and 1024: no cut brand, no overlap. Project name shows beside the brand only from 1600 px; otherwise brand tooltip and Project button tooltip.
4. **Names / photos.** 03 Customize → select a plant → small linked photo with "Photo of <species> · author · licence · Wikimedia Commons" (cultivars: "not of this cultivar"). 05 → Realistic View → Plant References: "22 of 28 placed species have a photo reference", the last touched species shown.
5. **Exports.** 05 → Export → Current view · PNG now downloads through a Blob (was a multi-MB data: link). SVG / CSV unchanged.

## Known open (not done tonight)
- Under Trees: 03 sample vs 04 layered placement not compared.
- Example first load: no snapshot cache (still solved in the page, ~8–10 s here).
- Community `planGroups` vs instance totals not reconciled (groups are view-dependent); Individual = engine result verified.
- Copy reduction was done through shared rules and dialog kickers only; Database, Schedule, Legend long-name audit not done.
- Photos: no designer upload/replace in Realistic View yet; PNG file on disk not confirmed from the browser pane (download event fired).
- Old smoke tests were not updated.
