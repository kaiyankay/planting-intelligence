"""Check a deployed copy of the site (the GitHub Pages development preview) in headless Chrome, Phase 02.1.

    .venv/bin/python tools/phase02_1/check_live.py https://kaiyankay.github.io/Generative-Planting-Dev/ [expected commit] [screenshot.png]

Reads preview.json, fetches the files the pages need, runs the three test pages as served there, then uses the
live app with real pointer input: continue from the site, see the classes, draw a bed, read its overlay, open
Describe (which must say it is not connected), and load the demo design. Prints a JSON record.
"""
import json, math, os, sys, time, urllib.request
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "lib"))
from cdp import Chrome  # noqa: E402

FILES = ["index.html", "src/site/app.js", "src/design/ui.js", "src/design/panels.js", "src/design/workspace.js", "src/design/cells.js", "src/design/beds.js", "src/design/overlay.js", "src/design/geomops.js", "src/design/importers.js", "src/design/design.css",
         "src/design/camera.js", "src/design/state.js", "src/design/fields.js", "src/design/assistant.js", "src/design/cluster.js", "vendor/polygon-clipping/polygon-clipping.esm.js",
         "data/main-mall/site.json", "data/main-mall/v1.1/site.json", "data/main-mall/terrain.bin", "data/main-mall/sun.bin", "tests/fixtures/design-context-site-data-1.0.json", "tests/fixtures/assistant-tool-calls.json",
         "docs/phase-02-1/demo/main-mall-demo-context.json", "docs/phase-02-1/HANDOFF.md", "docs/phase-02-1/CLASSIFICATION_STUDY.md", "docs/phase-02-1/study/fig-1-rules.png", "docs/phase-02-1/AI_INTEGRATION_HANDOFF.md", "docs/phase-02-1/qa/recordings/j4-reported-case.webp",
         "docs/phase-02/templates/conditions-template.csv", "docs/phase-02/PLANTABLE_AUDIT.md"]
READY = "document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'"


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url + ("&" if "?" in url else "?") + f"t={int(time.time())}", headers={"User-Agent": "generative-planting-preview-check"}), timeout=60) as r:
        return r.status, r.read()


def main():
    base = sys.argv[1].rstrip("/") + "/"; want = sys.argv[2] if len(sys.argv) > 2 else None; R = {"base": base, "checked": time.strftime("%Y-%m-%d %H:%M:%S")}
    R["preview"] = json.loads(get(base + "preview.json")[1]); R["commitMatches"] = (R["preview"]["sourceCommit"] == want) if want else None; R["files"] = {}
    for f in FILES:
        try: s, b = get(base + f); R["files"][f] = [s, len(b)]
        except Exception as e:  # noqa: BLE001
            R["files"][f] = ["ERROR", str(e)[:120]]
    with Chrome(1440, 900, 1) as c:
        J = lambda e: json.loads(c.eval(f"JSON.stringify({e})"))   # noqa: E731
        def tap(sel):
            r = J(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); e.scrollIntoView({{ block: 'nearest' }}); const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }})()"); c.click(r[0], r[1]); time.sleep(0.5)
        for page, var in (("tests/design-tests.html", "DESIGN_TESTS"), ("tests/site-tests.html", "SITE_TESTS"), ("tests/workspace21-tests.html", "WORKSPACE21_TESTS")):
            c.goto(base + page); c.wait_for("document.querySelector('#summary') && document.querySelector('#summary').dataset.done === '1'", timeout=300)
            R[page] = J(f"({{ ok: window.{var}.ok, total: window.{var}.total, failed: window.{var}.results.filter((r) => !r.ok).map((r) => r.name) }})")
        c.goto(base + "index.html?motion=0&store=0"); c.wait_for(READY, timeout=120); time.sleep(0.6)
        R["site"] = J("({ view: GP.view.state().view, sectionNav: !!document.querySelector('#extent [data-extent=\"section.3\"]'), bar: document.querySelector('#extent').innerText.replace(/\\n/g, ' | ') })")
        tap("[data-continue]"); time.sleep(0.6); rep = J("GP.design.camera.report()"); lg = J("GP.design.getClassLegend('all')")
        R["conditions"] = {"view": J("GP.view.state().view"), "scheme": lg["scheme"], "classes": [[k["classId"], k["label"], k["areaM2"]] for k in lg["classes"] if k["present"]], "fitInsideFreeRect": rep["inside"], "coveredBy": rep["coveredBy"], "dataVersion": J("GP.site.doc.site.dataVersion"), "cells": J("GP.design.getCells('all', { compact: true }).length")}
        tap('[data-step="beds"]'); tap("[data-draw-new]"); tap('[data-shape="freehand"]')
        ctr = J("(() => { const g = GP.design.workspace.grid, cs = g.inFrameworks(['cp.mm.03a']).filter((c) => c.coverage > 0.999); return cs[Math.floor(cs.length * 0.25)].sample; })()")
        pts = [J(f"GP.view.screenOf({ctr[0] + 3 * math.cos(t / 22 * 2 * math.pi)}, {ctr[1] + 3 * math.sin(t / 22 * 2 * math.pi)})") for t in range(23)]; c.path(pts, steps=3); time.sleep(0.8)
        b = J("GP.design.getBeds().map((b) => [b.bedId, b.name, b.areaM2, b.frameworkIds])"); R["draw"] = {"beds": b, "mode": J("GP.design.ui.state().mode"), "message": J("GP.design.ui.state().message")}
        tap("[data-view-overlay]"); time.sleep(0.6); R["overlay"] = J("(() => { const o = GP.design.getBedOverlay(GP.design.getBeds()[0].bedId, { fragments: false }); return { closed: o.closure.closed, areaM2: o.areaM2, byClass: o.byClass.map((k) => [k.classId, k.areaM2]) }; })()") if b else None
        if len(sys.argv) > 3: c.eval("GP.view.scene().renderNow()"); c.screenshot(sys.argv[3])
        tap('[data-step="beds"]'); c.key("Escape", "Escape", 27); c.key("Escape", "Escape", 27); time.sleep(0.3); tap("[data-describe]")
        R["describe"] = J("({ status: document.querySelector('[data-ai-status]').innerText, sendDisabled: document.querySelector('[data-ai-send=\"beds\"]').disabled, state: GP.design.assistant.status().state, llm: GP.design.llm.status })")
        tap('[data-step="overlay"]'); tap("[data-files]"); tap("[data-load-demo]"); c.wait_for("GP.design.getBeds().length === 3", timeout=60); time.sleep(0.6)
        R["demo"] = J("({ beds: GP.design.getBeds().map((b) => [b.name, b.areaM2]), closes: GP.design.getBeds().map((b) => GP.design.getBedOverlay(b.bedId, { fragments: false }).closure.closed), scenario: GP.design.workspace.activeScenarioId, fields: GP.design.fields().map((f) => f.label), scheme: GP.design.workspace.scheme })")
        R["consoleErrors"] = c.errors
    tests_ok = all(R[p]["ok"] == R[p]["total"] for p in ("tests/design-tests.html", "tests/site-tests.html", "tests/workspace21-tests.html"))
    R["ok"] = bool(all(v[0] == 200 for v in R["files"].values()) and tests_ok and not R["consoleErrors"] and R["site"]["view"] == "axo" and not R["site"]["sectionNav"] and R["conditions"]["view"] == "plan" and R["conditions"]["scheme"] == "habitat" and R["conditions"]["fitInsideFreeRect"] and R["conditions"]["cells"] == 2054
                   and len(R["draw"]["beds"]) == 1 and R["overlay"] and R["overlay"]["closed"] and R["describe"]["sendDisabled"] and R["describe"]["state"] == "notConfigured" and len(R["demo"]["beds"]) == 3 and all(R["demo"]["closes"]) and R["commitMatches"] is not False)
    print(json.dumps(R, indent=1, ensure_ascii=False)); sys.exit(0 if R["ok"] else 1)


if __name__ == "__main__":
    main()
