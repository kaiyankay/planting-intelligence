#!/bin/bash
# Phase 03.1 R1 · prepare a branch whose WHOLE history is free of the data whose licence is not settled.
#
#     tools/phase03_1/make_public_branch.sh [branch-name]        # default: release/phase-03-1-public
#     EXTRA_EXCLUDE="docs/phase-03-1/r1/data" tools/phase03_1/make_public_branch.sh
#
# LOCAL ONLY. Nothing is pushed, merged or deployed. The working branch is left as it is.
#
# Why this exists: the working branch feature/phase-03-1-mix-engine holds, in its OLDER commits, the regional research
# capture and the seed that contained its claims. Removing the files from the working tree does not remove them from those
# commits, so pushing that branch would publish them. This script makes a new branch from the last commit that is already
# public and puts the current committed tree on it as ONE commit; the old commits are not ancestors of it. It then checks
# every commit and every blob of the new branch, and deletes the branch again if anything restricted is found.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
NEW="${1:-release/phase-03-1-public}"
SRC="$(git rev-parse --abbrev-ref HEAD)"
PUBLIC_REF="${PUBLIC_REF:-origin/feature/phase-02-2-claude-integration}"
MARK='proposed 2026-11-29; value and licence not yet reviewed'

[ -z "$(git status --porcelain)" ] || { echo "commit or stash the working tree first"; exit 1; }
git rev-parse -q --verify "$PUBLIC_REF" >/dev/null || { echo "no ref $PUBLIC_REF: fetch it, or set PUBLIC_REF to the last public commit"; exit 1; }
git rev-parse -q --verify "refs/heads/$NEW" >/dev/null && { echo "branch $NEW exists; delete it first (git branch -D $NEW)"; exit 1; }
BASE="$(git merge-base "$SRC" "$PUBLIC_REF")"
echo "source $SRC @ $(git rev-parse --short "$SRC") · public base $(git rev-parse --short "$BASE") · new branch $NEW"

git checkout -q -b "$NEW" "$BASE"
fail() { echo "FAILED: $1"; git checkout -q -f "$SRC"; git branch -q -D "$NEW"; exit 1; }
git checkout -q "$SRC" -- .                                                    # every tracked file of the source tree
for f in $(git diff --name-only --diff-filter=D "$BASE" "$SRC"); do git rm -q --cached --ignore-unmatch "$f"; rm -f "$f"; done   # and its deletions
for p in ${EXTRA_EXCLUDE:-}; do git rm -q -r --cached --ignore-unmatch "$p"; echo "left out of the public commit: $p"; done
git commit -q -m "Phase 03.1: Mix Development Engine with the R1 refinement (public history)

One commit made from the tree of $SRC @ $(git rev-parse --short "$SRC").
The knowledge seed in this history is the public base. The regional supplement and the survey experience layer are
optional private layers (data/knowledge/layers.json) and are not part of this history.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>" || fail "nothing to commit"
for p in ${EXTRA_EXCLUDE:-}; do git checkout -q -- . 2>/dev/null || true; done

# ---- checks over the whole history of the new branch that is not already public ---------------------------------------------
PATHS="$(git log --name-only --pretty=format: "$BASE..$NEW" | sort -u)"
echo "$PATHS" | grep -E 'regional_research_2026-11-29\.json|regional_supplement(\.r0)?\.json|data/knowledge/private/' && fail "a restricted path is in the history"
N=0
while read -r sha path; do
  [ -n "${path:-}" ] || continue
  [ "$(git cat-file -t "$sha")" = blob ] || continue
  case "$path" in tools/phase03_1/make_public_branch.sh|tools/phase03_1/make_supplement.py|docs/phase-03-1/r1/DATA_LICENSING.md) continue ;; esac   # they name the marker; they hold no data
  if git cat-file -p "$sha" | grep -q -F "$MARK"; then fail "blob $path holds supplement claims"; fi
  case "$path" in data/*|tests/fixtures/*|docs/*) if git cat-file -p "$sha" | grep -q -E '"response_id"|"submitted_at"'; then fail "blob $path holds raw survey fields"; fi ;; esac
  N=$((N + 1))
done < <(git rev-list --objects "$BASE..$NEW")
git cat-file -p "$NEW:data/knowledge/seed.json" | grep -q -F '"origin": "layer"' && fail "the seed of the public branch holds layer records"
echo "checked $N blobs in $(git rev-list --count "$BASE..$NEW") commit(s): no restricted path, no supplement claim, no raw survey field"
git checkout -q "$SRC"
echo "OK · $NEW @ $(git rev-parse --short "$NEW") is ready locally. NOT pushed. When the time comes, push THIS branch, never $SRC."
