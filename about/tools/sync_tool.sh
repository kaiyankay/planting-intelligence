#!/bin/sh
# Narrative R1 · refresh the copy of the Tool's plant drawing. Reads src/mixui/forms.js, writes narrative/tool/forms.js.
set -e
here="$(cd "$(dirname "$0")/.." && pwd)"; src="$here/../src/mixui/forms.js"; dst="$here/tool/forms.js"
[ -f "$src" ] || { echo "not found: $src"; exit 1; }
before="$(grep -o '^export [a-z]* [A-Za-z_]*' "$dst" | sort)"; cp "$src" "$dst"; after="$(grep -o '^export [a-z]* [A-Za-z_]*' "$dst" | sort)"
if [ "$before" = "$after" ]; then echo "copied; exported names unchanged"; else echo "copied; exported names changed:"; echo "before:"; echo "$before"; echo "after:"; echo "$after"; fi
echo "the narrative uses: glyph, sceneModel, section"
