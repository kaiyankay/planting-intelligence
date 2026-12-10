"""Write docs/phase-02-1/qa/e2e_steps.md and unit_tests.md from the recorded results (so the tables are the results, not a retelling).

    .venv/bin/python tools/phase02_1/report_tables.py
"""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); QA = os.path.join(ROOT, "docs", "phase-02-1", "qa")
E = json.load(open(os.path.join(QA, "e2e.json"))); U = json.load(open(os.path.join(QA, "unit_tests.json")))
esc = lambda s: str(s).replace("|", "\\|").replace("\n", " ")  # noqa: E731
J = {"1": "Site, selection of any lawns, camera", "2": "Panels, window sizes, manual zoom, drawing while the layout changes", "3": "Unknown soil, schemes, demo, values, a field of one's own", "4": "Drawing: the reported case and every tool", "5": "The reserved Claude entries", "6": "Overlay, files, reload", "7": "A first visit (agent walk-through, not a user test)"}
out = [f"# Real-input journeys · {E['ok']} / {E['total']} steps", "", f"Run {E['started']} – {E['finished']} · {E['runner']} · viewport {E['viewport'][0]} × {E['viewport'][1]} unless a step says otherwise · console errors: {len(E['consoleErrors'])}", "",
       f"Browser: `{E.get('userAgent', '')}` · renderer: `{E.get('gl', '')}`", "", "Written by `tools/phase02_1/report_tables.py` from [e2e.json](e2e.json); the observed values of every step are in that file.", ""]
cur = None
for s in E["steps"]:
    if s["journey"] != cur: cur = s["journey"]; out += ["", f"## Journey {cur} · {J.get(cur, '')}", "", "| # | Done | Expected | Result | s |", "|---|---|---|---|---|"]
    out.append(f"| {s['n']} | {esc(s['do'])} | {esc(s['expect'])} | {'pass' if s['ok'] else '**FAIL**'} | {s['seconds']} |")
out += ["", "## Recordings", "", "| Journey | File | Frames |", "|---|---|---|"]
for k, v in E["journeys"].items():
    if isinstance(v, dict) and v.get("recording"): out.append(f"| {k} | [{v['recording']}]({v['recording']}) | {v.get('frames')} |")
open(os.path.join(QA, "e2e_steps.md"), "w").write("\n".join(out) + "\n")
out = [f"# Workspace tests · {U['ok']} / {U['total']}", "", f"Run {U['ran']} · {U['runner']} · site data {U['siteData']} · {U['wallSeconds']} s · by gate {U['byGate']} · console errors: {len(U['consoleErrors'])}", "", "| Gate | Test | Result | ms |", "|---|---|---|---|"]
for r in U["results"]: out.append(f"| {r['gate']} | {esc(r['name'])} | {'pass' if r['ok'] else '**FAIL** ' + esc(r['detail'])} | {r['ms']} |")
open(os.path.join(QA, "unit_tests.md"), "w").write("\n".join(out) + "\n")
print(E["ok"], E["total"], U["ok"], U["total"])
