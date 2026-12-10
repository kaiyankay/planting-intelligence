"""Check a deployed copy of the site (the GitHub Pages development preview) in headless Chrome.

    .venv/bin/python tools/phase02/check_live.py https://kaiyankay.github.io/Generative-Planting-Dev/ [expected commit]

Reads preview.json, fetches the files the Phase 02 pages need, runs both test pages as served there, opens the
app, loads the demo design through the interface and checks that its overlay closes. Prints a JSON record.
"""
import json, os, sys, time, urllib.request
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "lib"))
from cdp import Chrome  # noqa: E402

FILES = ["index.html", "src/site/app.js", "src/design/ui.js", "src/design/panels.js", "src/design/workspace.js", "src/design/cells.js", "src/design/beds.js", "src/design/overlay.js", "src/design/geomops.js", "src/design/importers.js", "src/design/design.css",
         "vendor/polygon-clipping/polygon-clipping.esm.js", "vendor/polygon-clipping/splaytree.esm.js", "vendor/polygon-clipping/robust-predicates.esm.js", "vendor/polygon-clipping/LICENSE.md",
         "data/main-mall/site.json", "data/main-mall/v1.1/site.json", "data/main-mall/terrain.bin", "data/main-mall/sun.bin", "tests/fixtures/design-context-site-data-1.0.json", "docs/phase-02/PLANTABLE_AUDIT.md", "docs/phase-02/audit/fig-2-seam-S4-S5-v1.0.png", "docs/phase-02/demo/main-mall-demo-context.json", "docs/phase-02/templates/conditions-template.csv", "docs/phase-02/templates/conditions-template.geojson", "docs/phase-02/HANDOFF.md"]


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url + ("&" if "?" in url else "?") + f"t={int(time.time())}", headers={"User-Agent": "generative-planting-preview-check"}), timeout=60) as r:
        return r.status, r.read()


def main():
    base = sys.argv[1].rstrip("/") + "/"; want = sys.argv[2] if len(sys.argv) > 2 else None; R = {"base": base, "checked": time.strftime("%Y-%m-%d %H:%M:%S")}
    R["preview"] = json.loads(get(base + "preview.json")[1]); R["commitMatches"] = (R["preview"]["sourceCommit"] == want) if want else None
    R["files"] = {}
    for f in FILES:
        try: s, b = get(base + f); R["files"][f] = [s, len(b)]
        except Exception as e:  # noqa: BLE001
            R["files"][f] = ["ERROR", str(e)[:120]]
    with Chrome(1440, 900, 1) as c:
        J = lambda e: json.loads(c.eval(f"JSON.stringify({e})"))   # noqa: E731
        for page, var in (("tests/design-tests.html", "DESIGN_TESTS"), ("tests/site-tests.html", "SITE_TESTS")):
            c.goto(base + page); c.wait_for("document.querySelector('#summary') && document.querySelector('#summary').dataset.done === '1'", timeout=240)
            r = J(f"({{ ok: window.{var}.ok, total: window.{var}.total, failed: window.{var}.results.filter((r) => !r.ok).map((r) => r.name) }})"); R[page] = r
        c.goto(base + "index.html?motion=0&store=0&view=plan&sel=section.4"); c.wait_for("document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'", timeout=120); time.sleep(0.5)
        R["app"] = J("({ dataVersion: GP.site.doc.site.dataVersion || '1.0.0', plantableM2: GP.site.getDesignExtent('all').areaM2, triangleOfLawn05Plantable: GP.design.queryAt(...GP.site.xy(138.5, 5.5)).plantable, triangleOfLawn06Plantable: GP.design.queryAt(...GP.site.xy(136.0, -5.5)).plantable, diagonalPathPlantable: GP.design.queryAt(...GP.site.xy(137.5, 0)).plantable, cells: GP.design.getCells('all', { compact: true }).length, classes: GP.design.getClassLegend('all').classes.map((k) => [k.classId, k.label, k.areaM2]), llm: GP.design.llm.connected, siteVersion: GP.site.doc.site.geometryVersion })")
        c.eval("GP.design.ui.setStep('overlay')"); time.sleep(0.6)
        r = J("(() => { const b = document.querySelector('[data-load-demo]'); b.scrollIntoView({ block: 'nearest' }); const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; })()"); c.click(r[0], r[1])
        c.wait_for("GP.design.getBeds().length === 3", timeout=60); time.sleep(0.6)
        R["demo"] = J("({ beds: GP.design.getBeds().map((b) => [b.name, b.areaM2]), closes: GP.design.getBeds().map((b) => GP.design.getBedOverlay(b.bedId, { fragments: false }).closure.closed), scenario: GP.design.workspace.activeScenarioId, summary: GP.design.getOverlaySummary().byClass.map((k) => [k.classId, k.label, k.areaM2]) })")
        c.goto(base + "index.html?motion=0&store=0&data=1.0"); c.wait_for("document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'", timeout=120); time.sleep(0.4)
        R["data1.0"] = J("({ dataVersion: GP.site.doc.site.dataVersion || '1.0.0', plantableM2: GP.site.getDesignExtent('all').areaM2, cells: GP.design.getCells('all', { compact: true }).length, siteVersion: GP.site.doc.site.geometryVersion })")
        if len(sys.argv) > 3: c.goto(base + "index.html?motion=0&store=0&view=plan&step=conditions"); c.wait_for("document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'", timeout=120); time.sleep(0.6); c.key("f", "KeyF", 70); time.sleep(0.8); c.eval("GP.view.scene().renderNow()"); c.screenshot(sys.argv[3])
        R["consoleErrors"] = c.errors
    R["ok"] = bool(all(v[0] == 200 for v in R["files"].values()) and R["tests/design-tests.html"]["ok"] == R["tests/design-tests.html"]["total"] and R["tests/site-tests.html"]["ok"] == R["tests/site-tests.html"]["total"]
                   and all(R["demo"]["closes"]) and not R["consoleErrors"] and R["app"]["dataVersion"] == "1.1.0" and R["app"]["cells"] == 2054 and R["app"]["triangleOfLawn05Plantable"] and R["app"]["triangleOfLawn06Plantable"] and not R["app"]["diagonalPathPlantable"] and R["data1.0"]["cells"] == 2010 and R["data1.0"]["siteVersion"] == "3f2da5c947636b55" and R["commitMatches"] is not False)
    print(json.dumps(R, indent=1, ensure_ascii=False)); sys.exit(0 if R["ok"] else 1)


if __name__ == "__main__":
    main()
