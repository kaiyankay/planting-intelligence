# Completion rerun · handoff for an independent Codex check

Status: **PARTIAL**. 24 of the 25 items in TASK §6A pass in the real UI. D03 stays PARTIAL because no real file was uploaded (see below). Item by item evidence: `docs/completion/PROGRESS.md`.

## Where
- Repo `kaiyankay/Generative-Planting-Dev`, branch `feature/completion-rerun` (from `374986a`), pushed. Not merged to main; no tag added or moved; no force push.
- Dev Preview: https://kaiyankay.github.io/Generative-Planting-Dev/. `preview.json` names the deployed source commit.
- Paid product AI requests in this run: 0 (the assistant bar stays offline).

## Run locally
```
python3 -I tools/serve.py --port 8813
```
Open `http://127.0.0.1:8813/` (use 127.0.0.1, not localhost, to keep one storage origin). The Example opens at `?project=example`. 404s for `/api/ai/health` and `data/knowledge/private/*.layer.json` are expected (no backend, private layers not in this repo).

## Check independently (suggested order)
1. **Names (D01).** 03 → Intention → Plants → Database: line 1 is the scientific name (Latin in italics, cultivar upright in ‘…’, hybrid ×), line 2 is the common name. Search `zabelii`, `japanese maple`, `parker's`. Regression page: `tests/names-tests.html` (15/15).
2. **Photos (D02, D04).** Database Inspector *Acer palmatum ‘Bloodgood’* shows the species photo, marked “not this cultivar”, with author and licence. `python3 -I tools/kb/check_names_photos.py --report /tmp/np.md` gives 413 plants, 0 errors, 14 held.
3. **Same data in three drawings (S01).** Example → 04: Community, Individual and Axo carry `data-cmp-committed-ids` = `4908:a47406a0`.
4. **Designer flow (W01–W06, E02).** New project: 02 Whole bed → Design this bed → Methods → card → Customize → Save draft → settle → Accept → Use as brush → 04 click → Complete bed → Keep partial → 05. The fill must not enter the design before the decision.
5. **Exports (E01).** 05 → Export: every button. Counts must match the committed design (Example: 4,908 plants, 28 species, 10 placements).
6. **UI (U00–U07).** Intro→05 at 1440×900 and 1024×768: no all-caps labels or kickers, sentence case, names wrap instead of “…”, and the header does not collide at 1024.

## Known open items
- **D03:** the real upload (05 → Plant references → Use my photo…) was not exercised: the built-in browser has no file chooser. Confirm, set aside, restore and reload were checked.
- **E01:** the built-in browser fires downloads but does not write them to disk. Contents were reconciled in the page (byte counts equal); “Printable page” was not opened.
- **E02:** three test failures inherited unchanged from `374986a`:
  - placement A obstacles/neighbours: a fill plant 0.676 m inside a row plant;
  - site data 1.1 expects 647.5 m² but gets 651.01;
  - workspace22 X10: `tools/ai_backend/tool_schemas.json` is out of date with the page.
- **Left as Fable designed:**
  - the 04 opening camera frames the work beds;
  - existing crowns are not drawn in the isolated 04 plan (S03 states the crown cover in words).
- **Database:** compatibility on “All planting beds” reads Conflict for most plants, because that scope mixes sun and shade.
- **Impeccable:** reports a setup issue (missing hook). Not changed.
