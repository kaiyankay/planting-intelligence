# Phase 03.2 · PROGRESS

```
Baseline: Phase 03.1 R1 · feature/phase-03-1-mix-engine @ fb20205 (code 0394b5a)
Branch / worktree: feature/phase-03-2-mix-workspace, main checkout ARCH540/Generative-Planting-Dev. LOCAL ONLY, a descendant of the
                   private R1 branch: never push. release/phase-03-1-public is untouched (3023967, local).
                   Public copy: release/phase-03-2-public (on origin; made by tools/phase03_2/make_public_branch.sh), deployed to gh-pages.
Last safe commit: see `git log --oneline -3` (the handoff commit is the tip)
Stage: A, B, C done · D done as far as function goes (no separate design review) · E done · PUBLISHED on 2026-11-30 at Kay's request,
       through the clean branch release/phase-03-2-public only (see HANDOFF_03_2.md section 12 and PUBLIC_RELEASE.md)
Completed (actual, tested in the real page with headless Chrome):
  A  stage 03 "Intention & Mix" is a real step of the workflow (04 "Composition" is named only) · no-bed guard with
     "Return to Spatial Design" · scope carried over from the bed selected in Beds, default all beds, switchable · region and
     site context from the engine (hypothetical beds / scenario flagged, hardiness on record) · the same command bar with the
     question, scope chip and a draft per stage; "AI not enabled", send disabled, 0 requests · camera identical across
     Spatial Design <-> stage 03 · way back returns to the mode that was open
  B  listed test input (?demo=fixtures) -> Run demo input -> mixes from the real engine side by side, labelled offline / not AI
     -> Explore -> five tabs from the same mix revision -> Add to palette -> export: mix-palette 0.2.0, file check ok, the
     placement reader reads it (concept), no positions · manual route (Compose by hand) without any demo input
  C  a proposal is changed only after "Add to palette" · share / role / replace / add / remove each as a previewed turn:
     Apply, Discard, Undo, Redo · "Replace with Hakonechloa macra": provisional name + mix change in one turn, needs listed ·
     "Add what I know" -> claim -> "Read again from the knowledge" · observation saved as the user's; no preference unless
     asked · duplicate / remove / undo · RELOAD: palette, revisions, shares, knowledge delta and the last intention come back ·
     export + import (merge) · a 0.1.0 file is read · selection change makes nothing stale · a bed edit makes the mixes scoped
     to it stale, composition kept, Re-check works
  D  three placement states, size options side by side, provisional spacing, one confirmation, row needs a line (reader says
     so) · five window sizes pass · small fixes after looking at the pictures: session-notes button hidden in stage 03, the
     level of a regional record in plain words, the earlier intention shown after a reload
  E  backend allowlist for the step "mix" (mix tools only; no spatial tool) + 2 backend tests (48 in all, fake transport) ·
     prepared model loop of the stage (src/mixui/live.js) behind the existing gate, run with a scripted test fixture only ·
     every earlier suite rerun · git / ignore check · HANDOFF_03_2.md
  Engine edits (src/mix): edit.js (a ground-share edit showed the old count instead of the old share) · tools.js (a harness
     fixture transport is not labelled as a live model; an interpretation says who handed it in). R1 suite 89/89 after them.
Acceptance (tools/phase03_2/e2e.py, real page, real engine, 127.0.0.1): see docs/phase-03-2/qa/e2e_summary.json
     A01 A02 A03 · B01 B02 B03 B04 (two visits) B05 (tree crowns) · C01–C06 · D01 D02 · D03 at five sizes · E01page ·
     E02fix (prepared model loop, scripted fixture). Full record and pictures: docs/phase-03-2/qa-local/ (git-ignored).
     Public seed alone: docs/phase-03-2/qa/e2e_public_summary.json (which steps pass without the local layers).
Regressions: docs/phase-03-2/qa/regression/*.txt (bash tools/phase03_2/regression.sh), numbers in HANDOFF_03_2.md section 4.
In progress: nothing.
Uncommitted files: none expected (check `git status`).
Start command / URL: python3 -I tools/serve.py --port 8801 -> http://127.0.0.1:8801/index.html?step=mix
                     offline demo: &demo=fixtures · without stored data: &store=0 · public seed alone: &layers=public
Data layers: public seed + two private layers under data/knowledge/private/ (git-ignored, present on this machine)
API: live flag false; vendor attempts = 0 (session.requests = {model: 0, network: 0}; backend tests fail on any outbound attempt)
Old expectations changed in this phase (each because stage 03 now exists; no test was deleted):
  - tests/workspace22-tests.js X1: STEP_PERMISSIONS has four steps (site, conditions, beds, mix); mix writes nothing spatial.
  - tools/phase02_2/e2e.py 1.1 / 1.2 / 1.3: stages are site, spatial, mix, composition; 01–03 are buttons reachable by Tab,
    only 04 is plain text; 1.3 now clicks only 04. 5.2: the per-stage drafts include "mix": "".
  - tests/workspace22-tests.js X10: tool_schemas.json = the page's spatial tools (compared as before) + the mix tools
    (compared with MODEL_TOOLS of src/mix/tools.js); the two sides share no step.
  - tools/ai_backend/tests/fixtures/tool_schemas.json: a "mix" list and two fixture tools (the step rules have a fourth step);
    tools/ai_backend/tool_schemas.json regenerated (version 03.2-…, 17 tools of the mix step). No existing assertion changed.
Decisions / deviations (for Kay, HANDOFF_03_2.md section 9):
  - Branch cut from the R1 working branch as the package says (first cut from the clean branch, then rebased; trees identical).
  - Mix "preview" is a schematic SECTION sample and share bars drawn from the real members, not a dot plan.
  - Offline demo only with ?demo=fixtures; the default page offers the manual route and says AI is not enabled.
  - A proposal is edited only after "Add to palette" (the session's undo covers the palette).
  - The mix step of the backend allowlist holds mix tools only; server limits and system text were left as they are.
  - No design review with a separate tool (Impeccable) was run.
```
