# Phase 03.2 · NEXT (resume here)

**FROZEN as `phase-03-offline-stable` (2026-11-30).** Phase 03 is closed: offline, API off, zero model requests. No further
overall changes to stage 03. Waiting for the Phase 04 task book. What is left for the live model is listed in
`docs/FINAL_INTEGRATION_TODO.md`; the final interface is described in `FINAL_VISUAL.md`. The text below is the earlier state.

Check first: `git status`, `git log --oneline -8`, then PROGRESS.md and HANDOFF_03_2.md.

State: **published as a development preview (2026-11-30) and waiting for review.** The public copy is the branch
`release/phase-03-2-public` (clean history, licence-unclear derived values left out: PUBLIC_RELEASE.md); the site is
https://kaiyankay.github.io/Generative-Planting-Dev/ (preview.json names the commit). The working branch stays local.
Before that: stopped at the local review checkpoint. Stages A–C work and are covered by the acceptance run; D is done as far as
function goes (no separate design review of the look); E (regressions, backend allowlist, safety check, handoff) is done.
Nothing is half-finished and nothing is uncommitted except what `git status` shows.

Waiting for Kay (HANDOFF_03_2.md section 9): server limits and system text before any live call, the allowlist of the mix
step, edit-after-keep rule, section sample instead of a dot plan, where the offline demo appears, a public branch for 03.2.

To run again:
    python3 -I tools/serve.py --port 8801          -> http://127.0.0.1:8801/index.html?step=mix   (&demo=fixtures, &store=0, &layers=public)
    .venv/bin/python tools/phase03_2/e2e.py        acceptance on the real page (GP_ONLY=1..6 for one journey; GP_LAYERS=public for the public seed alone)
    bash tools/phase03_2/regression.sh             every earlier suite + the acceptance run, results in docs/phase-03-2/qa/regression/
    git checkout -- docs/phase-02 docs/phase-02-1 docs/phase-02-2      afterwards: the Phase 02 runners rewrite their own QA records

Not started, on purpose: Phase 04 (placement), any real model call, a merge to main, a design review with a separate tool.

To publish a later state: commit on the working branch, then EITHER add the same change as a new commit on the public branch
(cherry-pick in a separate worktree, then `python3 -I tools/phase03_2/public_release.py scan <branch>` and `history <old>..<new>`)
OR rebuild the branch with make_public_branch.sh under a new name. Push only that branch; deploy with tools/deploy_preview.sh <branch>;
check with tools/phase02_2/check_live.py <url> <commit>; pictures with tools/phase03_2/review_shots.py <url> docs/phase-03-2/review.

Hard limits, unchanged: zero real Claude requests, no API key read, no push / merge / deploy, no Phase 04, no model switch,
no paid usage. This branch and its parent `feature/phase-03-1-mix-engine` are never pushed (their history holds data whose
licence is unclear); `release/phase-03-1-public` stays as it is.
