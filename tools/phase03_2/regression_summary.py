"""Phase 03.2 · counts and exit codes of the regression run, without the logs.

    .venv/bin/python tools/phase03_2/regression_summary.py

Reads docs/phase-03-2/qa-local/regression/*.txt (local, git-ignored: a failing step prints evidence, which can show values of
the private knowledge layers) and writes docs/phase-03-2/qa/regression_summary.json: per suite the result line and the exit
code only. Safe to track.
"""
import glob, json, os, re, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "docs", "phase-03-2", "qa-local", "regression"); OUT = os.path.join(ROOT, "docs", "phase-03-2", "qa", "regression_summary.json")
rows = []
for path in sorted(glob.glob(os.path.join(SRC, "*.txt"))):
    text = open(path, encoding="utf-8", errors="replace").read()
    m = re.findall(r"^(\d+/\d+ (?:steps )?passed)", text, re.M); ran = re.findall(r"^Ran (\d+) tests", text, re.M); ex = re.findall(r"^exit (\d+)", text, re.M)
    result = m[-1] if m else ("%s tests, %s" % (ran[-1], "OK" if re.search(r"^OK", text, re.M) else "FAILED") if ran else ("matches the page" if "matches the page" in text else "see the local log"))
    rows.append({"suite": os.path.basename(path)[:-4], "result": result, "exit": int(ex[-1]) if ex else None, "failedSteps": len(re.findall(r"^FAIL", text, re.M)),
                 "logWritten": time.strftime("%Y-%m-%d %H:%M", time.localtime(os.path.getmtime(path)))})
json.dump({"note": "Result line and exit code per suite. The logs stay in docs/phase-03-2/qa-local/regression/ (local, git-ignored). No model was called by any suite.", "suites": rows}, open(OUT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
for r in rows: print("%-34s %-24s exit %s%s" % (r["suite"], r["result"], r["exit"], "   FAILED STEPS: %d" % r["failedSteps"] if r["failedSteps"] else ""))
