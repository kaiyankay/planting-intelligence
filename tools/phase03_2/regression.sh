#!/bin/bash
# Phase 03.2 · every earlier suite and the stage's own acceptance run, one after the other. Local only: headless Chrome on 127.0.0.1.
#     bash tools/phase03_2/regression.sh [scratch directory for the Phase 01 QA output]
# Writes one log per suite to docs/phase-03-2/qa-local/regression/ (LOCAL, git-ignored: a failing step prints evidence that can show
# values of the private knowledge layers) and the counts alone to docs/phase-03-2/qa/regression_summary.json (tracked).
# The Phase 02 runners rewrite their own QA records under docs/phase-02*/ : restore them afterwards with
#     git checkout -- docs/phase-02 docs/phase-02-1 docs/phase-02-2
# No model is called by any of these; the backend tests fail if anything tries to leave this computer.
cd "$(dirname "$0")/../.." || exit 1
R=docs/phase-03-2/qa-local/regression; S="${1:-${TMPDIR:-/tmp}/gp-qa-scratch}"; mkdir -p "$R" "$S"; PY="${PY:-.venv/bin/python}"   # PY=<path> to run a checkout that has no .venv of its own
run() { local name="$1"; shift; "$@" > "$R/$name.txt" 2>&1; echo "exit $?" >> "$R/$name.txt"; }
run p01_pipeline   $PY -m unittest discover -s tools/main_mall/tests
run p01_browser    env GP_QA_OUT="$S" $PY tools/main_mall/run_browser_tests.py
run p01_e2e        env GP_QA_OUT="$S" GP_SITE_DATA=1.0 GP_SITE_QUERY=nav=sections $PY tools/main_mall/e2e.py
run p02_data_v11   $PY -m unittest discover -s tools/phase02/tests
run p02_design     $PY tools/phase02/run_design_tests.py
run p021_unit      $PY tools/phase02_1/run_tests.py
run p022_unit      $PY tools/phase02_2/run_tests.py
run backend        $PY tools/ai_backend/run_tests.py
run tool_schemas   $PY tools/phase02_2/export_tool_schemas.py --check
run p031_engine    $PY tools/phase03_1/run_tests.py --no-write
run p022_e2e       $PY tools/phase02_2/e2e.py
run p032_acceptance $PY tools/phase03_2/e2e.py
# the same two on the tracked public seed alone (steps that need plants of the local layers differ there, by design)
run p031_engine_public    $PY tools/phase03_1/run_tests.py --public --no-write
run p032_acceptance_public env GP_LAYERS=public $PY tools/phase03_2/e2e.py
$PY tools/phase03_2/regression_summary.py
