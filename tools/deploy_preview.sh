#!/bin/bash
# Publish one commit of this repository as the GitHub Pages development preview.
#
#     tools/deploy_preview.sh            # publishes HEAD
#     tools/deploy_preview.sh <commit>   # publishes that commit
#
# What it does
#   - takes the files exactly as they are in the commit (git tree, not the working folder), so nothing
#     untracked or gitignored (private-inputs/, .venv/, local reference material) can be published;
#   - adds .nojekyll (serve the files as they are) and preview.json (which branch and commit this is);
#   - records the result as a new commit on the branch gh-pages and pushes it. No force push, main is
#     not touched, the working folder and the current branch are not changed.
#
# The commit must already be on the remote, so the preview always corresponds to a published commit.
# GitHub Pages must be set to "Deploy from a branch: gh-pages / (root)" once, in the repository settings.
set -euo pipefail

REMOTE=origin
PAGES_BRANCH=gh-pages
SRC=${1:-HEAD}

cd "$(git rev-parse --show-toplevel)"
sha=$(git rev-parse --verify "${SRC}^{commit}")
short=$(git rev-parse --short "$sha")

# the branch on the remote that holds this commit
git fetch -q "$REMOTE"
src_branch=$(git branch -r --contains "$sha" | sed 's/^ *//' | grep "^${REMOTE}/" | grep -v -e "/HEAD" -e "^${REMOTE}/${PAGES_BRANCH}\$" | head -1 | sed "s#^${REMOTE}/##")
if [ -z "$src_branch" ]; then
  echo "commit $short is not on $REMOTE yet: push the branch first" >&2; exit 1
fi

# never publish private material, whatever happened to .gitignore
bad=$(git ls-tree -r --name-only "$sha" | grep -Ei '(^|/)private-inputs/|(^|/)private-references/|\.(3dm|3dmbak|las|laz|dwg)$|approved_(style|axonometric)|Generative Planting at Scale' || true)
if [ -n "$bad" ]; then
  echo "refusing to publish, private or raw files are tracked in $short:" >&2; echo "$bad" >&2; exit 1
fi

# never publish a local secrets file (.env, .env.local, .env.production ...); only the example, which holds no secret
bad=$(git ls-tree -r --name-only "$sha" | grep -E '(^|/)\.env($|\.)' | grep -Ev '(^|/)\.env\.example$' || true)
if [ -n "$bad" ]; then
  echo "refusing to publish, a local secrets file is tracked in $short:" >&2; echo "$bad" >&2; exit 1
fi

# never publish anything that looks like an Anthropic API key: every tracked text file of the commit is searched,
# nothing is excluded, and only file names are shown (git grep: 0 = found, 1 = clean, anything else = it could not run)
bad=$(git grep -I -l -E 'sk-ant-[A-Za-z0-9_-]{20,}' "$sha") && scan=0 || scan=$?
if [ "$scan" -eq 0 ]; then
  echo "refusing to publish, these files in $short contain what looks like an Anthropic API key:" >&2; echo "$bad" | sed "s#^${sha}:##" >&2; exit 1
elif [ "$scan" -ne 1 ]; then
  echo "refusing to publish, the key scan of $short could not run (git grep exit $scan)" >&2; exit 1
fi

# build the tree in a throw-away index
idx=$(mktemp -t gp-preview-index); rm -f "$idx"
trap 'rm -f "$idx"' EXIT
export GIT_INDEX_FILE="$idx"
git read-tree "$sha"
empty=$(git hash-object -w --stdin </dev/null)
git update-index --add --cacheinfo "100644,${empty},.nojekyll"
info=$(printf '{\n "preview": "development preview, not a release",\n "sourceBranch": "%s",\n "sourceCommit": "%s",\n "deployed": "%s"\n}\n' "$src_branch" "$sha" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" | git hash-object -w --stdin)
git update-index --add --cacheinfo "100644,${info},preview.json"
# the public build lists only public knowledge layers (X06): a layer marked private is never in the published tree, so the public
# manifest does not ask the browser for it (no expected 404). Locally the full list stays, and a missing optional layer is still reported.
if git cat-file -e "${sha}:data/knowledge/layers.json" 2>/dev/null; then
  pub=$(git show "${sha}:data/knowledge/layers.json" | python3 -I -c 'import json,sys; d=json.load(sys.stdin); d["layers"]=[L for L in d.get("layers",[]) if L.get("visibility","public")=="public"]; d["note"]=d.get("note","")+" Public build: private layers are left out of this list."; sys.stdout.write(json.dumps(d,ensure_ascii=False,indent=1)+"\n")' | git hash-object -w --stdin)
  git update-index --add --cacheinfo "100644,${pub},data/knowledge/layers.json"
fi
tree=$(git write-tree)
unset GIT_INDEX_FILE

parent=""
if git ls-remote --exit-code --heads "$REMOTE" "$PAGES_BRANCH" >/dev/null 2>&1; then
  git fetch -q "$REMOTE" "$PAGES_BRANCH"
  parent=$(git rev-parse FETCH_HEAD)
fi
msg="Preview of ${src_branch} @ ${short}"
if [ -n "$parent" ]; then
  commit=$(git commit-tree "$tree" -p "$parent" -m "$msg")
else
  commit=$(git commit-tree "$tree" -m "$msg")
fi
git push "$REMOTE" "${commit}:refs/heads/${PAGES_BRANCH}"

url=$(git remote get-url "$REMOTE" | sed -E 's#(git@github.com:|https://github.com/)([^/]+)/([^/.]+)(\.git)?$#https://\2.github.io/\3/#')
echo
echo "source   ${src_branch} @ ${sha}"
echo "pages    ${PAGES_BRANCH} @ ${commit}"
echo "url      ${url}   (which commit is live: ${url}preview.json)"
