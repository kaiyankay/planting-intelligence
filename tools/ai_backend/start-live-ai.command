#!/bin/bash
# Planting Intelligence · local version with Claude. Double-click this file (macOS), or run it in a terminal.
#
# It starts the project's own server on this computer only (127.0.0.1) and opens the page. The page talks to that server; the
# server talks to Claude with the key in the file .env at the root of the repository. The key is never shown, never sent to the page and
# never leaves this computer except to the model provider. Nothing is sent until you press Send in stage 03 (or 02).
#   - To stop: close this window, or press Ctrl+C here. In the page: the status note of the bar has "Pause AI".
#   - To switch AI off for good: set AI_LIVE_ENABLED=false in .env. The page then works offline, as on the public site.
#   - The budget (requests and US$) is in .env (AI_BUDGET_MAX_REQUESTS, AI_BUDGET_USD); what was used: tools/ai_backend/budget.py status
cd "$(dirname "$0")/../.." || exit 1      # the root of the repository (this file is in tools/ai_backend/)
PORT="${GP_PORT:-8805}"; URL="http://127.0.0.1:$PORT/index.html?layers=public"
PY="$(command -v python3 || true)"; [ -x "$HOME/miniconda3/bin/python3" ] && PY="$HOME/miniconda3/bin/python3"
if [ -z "$PY" ]; then echo "Python 3 was not found on this computer."; read -r -p "Press Return to close." _; exit 1; fi
if [ ! -f .env ]; then echo "There is no .env file at the root of the repository yet. Copy .env.example to .env, paste the key after ANTHROPIC_API_KEY= and set AI_LIVE_ENABLED=true."; echo "Starting without AI (offline)."; fi
if curl -s -o /dev/null --max-time 2 "http://127.0.0.1:$PORT/api/ai/health"; then echo "The server is already running on port $PORT. Opening the page."; open "$URL"; exit 0; fi
echo "Planting Intelligence · starting on $URL"
"$PY" -I tools/ai_backend/budget.py status 2>/dev/null | sed 's/^/  /'
"$PY" -I tools/ai_backend/server.py --port "$PORT" &
SERVER=$!; trap 'kill $SERVER 2>/dev/null' EXIT INT TERM
for _ in $(seq 1 40); do curl -s -o /dev/null --max-time 1 "http://127.0.0.1:$PORT/api/ai/health" && break; sleep 0.25; done
open "$URL"
echo "Leave this window open while you work. Close it (or press Ctrl+C) to stop the server."
wait $SERVER
