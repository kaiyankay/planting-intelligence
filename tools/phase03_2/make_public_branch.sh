#!/bin/bash
# Phase 03.2 · make the branch that may be published: a history and a tree without the data whose licence is not settled.
#
#     tools/phase03_2/make_public_branch.sh [branch-name]        # default: release/phase-03-2-public
#
# LOCAL. It pushes nothing and deploys nothing; the working branch is left as it is.
#
# What it does
#   1. starts a new branch at the last commit that was already public (origin/feature/phase-02-2-claude-integration) and puts
#      the committed tree of the working branch on it as ONE commit. None of the working branch's commits is an ancestor of
#      it, so the old commits that held the regional research capture cannot travel with a push.
#   2. LEAVES OUT the files added since then that carry values or sentences of the regional sources, or outputs computed
#      from them (the list below). Whether such short derived values may be public is the researcher's decision
#      (docs/phase-03-1/r1/DATA_LICENSING.md, section 4, in the private copy) and has not been made.
#   3. REPLACES tests/fixtures/mix-proposal-fixtures.json by its public part (tools/phase03_2/public_release.py fixtures):
#      the page reads this file for its offline demo.
#   4. checks the result: tools/phase03_2/public_release.py scan (tree) and history (every blob of every new commit), plus
#      the checks of the Phase 03.1 script. Any trace: the branch is deleted again and the script fails.
#
# The private knowledge layers (data/knowledge/private/) are git-ignored and were never part of any tree; they must be on
# this machine, because the checks read them to know what to look for.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
NEW="${1:-release/phase-03-2-public}"
SRC="$(git rev-parse --abbrev-ref HEAD)"
PUBLIC_REF="${PUBLIC_REF:-origin/feature/phase-02-2-claude-integration}"
PY="${PY:-python3 -I}"
LEFT_OUT="
docs/phase-03-1/qa
docs/phase-03-1/r1/data
docs/phase-03-1/r1/R0_R1_COMPARISON.md
docs/phase-03-1/r1/KNOWLEDGE_LOOP_RECORD.md
docs/phase-03-1/r1/DATA_LICENSING.md
docs/phase-03-1/KNOWLEDGE_AUDIT.md
docs/phase-03-1/TEST_REPORT.md
docs/phase-03-1/contract/retrieval.example.json
docs/phase-03-1/contract/mix-palette.example.json
docs/phase-03-1/contract/placement-input.example.json
docs/phase-03-1/contract/mix-proposal.example.json
tests/mix-engine-tests.js
tests/mix-engine-tests.html
tools/phase03_1/make_supplement.py
"

[ -z "$(git status --porcelain)" ] || { echo "commit or stash the working tree first"; exit 1; }
git rev-parse -q --verify "$PUBLIC_REF" >/dev/null || { echo "no ref $PUBLIC_REF: fetch it, or set PUBLIC_REF to the last public commit"; exit 1; }
git rev-parse -q --verify "refs/heads/$NEW" >/dev/null && { echo "branch $NEW exists; delete it first (git branch -D $NEW)"; exit 1; }
BASE="$(git merge-base "$SRC" "$PUBLIC_REF")"
SRC_SHA="$(git rev-parse --short "$SRC")"
echo "source $SRC @ $SRC_SHA · public base $(git rev-parse --short "$BASE") · new branch $NEW"
FIX="$(mktemp -t gp-public-fixtures)"; trap 'rm -f "$FIX"' EXIT
$PY tools/phase03_2/public_release.py fixtures "$SRC" > "$FIX"

git checkout -q -b "$NEW" "$BASE"
fail() { echo "FAILED: $1"; git checkout -q -f "$SRC"; git branch -q -D "$NEW"; exit 1; }
git checkout -q "$SRC" -- .                                                    # every tracked file of the source tree
for f in $(git diff --name-only --diff-filter=D "$BASE" "$SRC"); do git rm -q --cached --ignore-unmatch "$f"; rm -f "$f"; done   # and its deletions
for p in $LEFT_OUT; do git rm -q -r -f --ignore-unmatch "$p"; done             # left out of the public copy (index and folder)
cp "$FIX" tests/fixtures/mix-proposal-fixtures.json; git add tests/fixtures/mix-proposal-fixtures.json
git commit -q -m "Phase 03.1 + 03.2: Mix engine and the Intention & Mix stage of the workspace (public history)

One commit made from the tree of the private working branch at $SRC_SHA.

The knowledge seed in this history is the public base. Left out, because they carry short values or sentences of regional
sources whose licence is not settled, or outputs computed from them: the Phase 03.1 engine tests, its QA records and
screenshots, the contract examples, the R0/R1 comparison, the knowledge-loop record, the knowledge audit and the supplement
builder. tests/fixtures/mix-proposal-fixtures.json is the public part of that file. See docs/phase-03-2/PUBLIC_RELEASE.md.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>" || fail "nothing to commit"

# ---- checks: the tree, then every blob of the history that is not already public ------------------------------------------------
$PY tools/phase03_2/public_release.py scan "$NEW" --base "$BASE" || fail "the tree of the new branch carries a trace of the private layers"
$PY tools/phase03_2/public_release.py history "$BASE..$NEW" --base "$BASE" || fail "the history of the new branch carries a trace of the private layers"
git ls-tree -r --name-only "$NEW" | grep -E '(^|/)\.env($|\.)' | grep -v -E '(^|/)\.env\.example$' && fail "a local secrets file is tracked"
git grep -I -l -E 'sk-ant-[A-Za-z0-9_-]{20,}' "$NEW" >/dev/null 2>&1 && fail "something that looks like an API key is in the tree"
while read -r sha path; do
  [ -n "${path:-}" ] || continue
  [ "$(git cat-file -t "$sha")" = blob ] || continue
  case "$path" in data/*|tests/fixtures/*|docs/*) if git cat-file -p "$sha" | grep -q -E '"response_id"|"submitted_at"'; then fail "blob $path holds raw survey fields"; fi ;; esac
done < <(git rev-list --objects "$BASE..$NEW")
[ "$(git rev-list --count "$BASE..$NEW")" = 1 ] || fail "the new branch has more than one commit on the public base"
git merge-base --is-ancestor "$SRC" "$NEW" && fail "the private branch is an ancestor of the public one"
git checkout -q "$SRC"
echo "OK · $NEW @ $(git rev-parse --short "$NEW") is ready locally: one commit on $(git rev-parse --short "$BASE"). NOT pushed. Push THIS branch, never $SRC."
