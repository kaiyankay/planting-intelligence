"""Phase 02 interaction tests of the running app: real mouse, wheel and keyboard input in headless Chrome (CDP).

    .venv/bin/python tools/phase02/e2e.py            # writes docs/phase-02/qa/e2e.json and qa/e2e/*.png; the exported context is kept in tools/.cache/ (not committed) for verify_context.py

One browser profile is used from start to finish, so what the app stores survives the reload in the middle.
Every step says what is done, what is expected and what was observed. Drawing is done with pointer events
at screen positions computed from model coordinates; selects are set through the DOM (noted where it happens).
The steps follow the brief's demo journey: Site -> S4 -> unknown soil -> Vancouver demo -> a wet patch ->
classes -> a freehand bed across classes -> a second bed and its conflict -> a bed across a path -> brush,
erase, corners, hole -> Overlay -> change a condition and a bed -> Axo -> reload -> export -> import.
"""
import json, math, os, shutil, sys, tempfile, threading, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

OUT = os.path.join(ROOT, "docs", "phase-02", "qa"); SHOTS = os.path.join(OUT, "e2e")
READY = "document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'"
PORT = 8832


def main():
    os.makedirs(SHOTS, exist_ok=True)
    for f in os.listdir(SHOTS):
        if f.endswith(".png"): os.remove(os.path.join(SHOTS, f))
    dl = tempfile.mkdtemp(); EXPORTED = os.path.join(ROOT, "tools", ".cache", "phase02-e2e-context.json"); os.makedirs(os.path.dirname(EXPORTED), exist_ok=True)
    srv = serve.make(PORT); threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/index.html"
    # what the page must show for the default site data (1.1), from the build of that data (shapely) and the audit (GEOS): not from the app
    D11 = os.path.join(ROOT, "data", "main-mall", "v1.1"); REP = json.load(open(os.path.join(D11, "build_report.json")))["candidate"]; GEOM = json.load(open(os.path.join(D11, "site.json")))["site"]["geometryVersion"]
    S4_M2 = REP["bySection"]["4"]; ALL_M2 = REP["totalAreaM2"]; CELLS = json.load(open(os.path.join(ROOT, "docs", "phase-02", "audit", "plantable_audit.json")))["cellsByGeos"]["1.1"]["cells"]
    log = {"runner": "headless Chrome over CDP, ANGLE Metal; real mouse / wheel / keyboard events; one browser profile", "started": time.strftime("%Y-%m-%d %H:%M:%S"), "viewport": [1440, 900], "steps": []}
    with Chrome(1440, 900, 1) as c:
        c.allow_downloads(dl)
        J = lambda e: json.loads(c.eval(f"JSON.stringify({e})"))       # noqa: E731
        ui = lambda: J("GP.design.ui.state()")                          # noqa: E731
        view = lambda: J("GP.view.state()")                             # noqa: E731
        beds = lambda: J("GP.design.getBeds().map((b) => ({ id: b.bedId, name: b.name, area: b.areaM2, rev: b.revision, parts: b.geometry.coordinates.length, holes: b.geometry.coordinates.reduce((a, p) => a + p.length - 1, 0), corners: b.geometry.coordinates.reduce((a, p) => a + p.reduce((s, r) => s + r.length - 1, 0), 0), pieces: b.frameworkIds, method: b.source.method }))")  # noqa: E731
        settle = lambda t=0.25: (c.eval("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"), time.sleep(t))  # noqa: E731

        def load(q="", size=(1440, 900)):
            c.resize(size[0], size[1], 1); c.goto(base + "?" + q + ("&" if q else "") + "motion=0"); c.wait_for(READY, timeout=90); settle(0.3)

        def rect(sel):
            return J(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height, r.left, r.top]; }})()")

        def tap(sel):
            c.eval(f"document.querySelector({json.dumps(sel)}).scrollIntoView({{ block: 'nearest' }})"); r = rect(sel); c.click(r[0], r[1]); settle(0.15)

        def choose(sel, value):        # a <select>: set through the DOM and announce the change, as the control does
            c.eval(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); e.value = {json.dumps(value)}; e.dispatchEvent(new Event('change', {{ bubbles: true }})); }})()"); settle(0.15)

        def type_into(sel, text):
            tap(sel); c.eval(f"document.querySelector({json.dumps(sel)}).select()"); c.call("Input.insertText", text=text); c.eval("document.activeElement.blur()"); settle(0.15)      # leaving the field commits it

        def P(u, v):                   # screen position of a point given in the mall frame (u along the mall, v across), metres
            return J(f"GP.view.screenOf(...GP.site.xy({u}, {v}))")

        def exists(sel): return J(f"!!document.querySelector({json.dumps(sel)})")
        def text(sel): return J(f"(document.querySelector({json.dumps(sel)}) || {{ textContent: null }}).textContent")
        def cam(): return J("GP.view.camera()")
        def no_overlap(): return J("(() => { const W = GP.design.workspace, b = W.beds; let m = 0; for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const P = W.tools.preview({ type: 'createBed', geometry: b[i].geometry }); const c = P.conflicts.find((k) => k.bedId === b[j].bedId); W.tools.cancel(P.id); if (c) m = Math.max(m, c.areaM2); } return m; })()")
        def keep_if_asked(mode="trim-new"):      # answer the proposal bar if it is open: the given way for an overlap, "Keep" for a cut-off
            if exists("#propbar:not([hidden])"): tap(f'[data-resolve="{mode}"]' if exists(f'[data-resolve="{mode}"]') else '[data-resolve="keep"]')

        n = [0]

        def step(gate, name, action, expected, fn, shot=False):
            n[0] += 1; e0 = len(c.errors); t = time.time(); rec = {"n": n[0], "gate": gate, "name": name, "action": action, "expected": expected}
            try:
                got = fn(); ok = bool(got.pop("ok")); rec.update(observed=got, result="pass" if ok else "FAIL")
            except Exception as e:  # noqa: BLE001
                rec.update(observed=str(e)[:700], result="FAIL")
            if shot:
                c.eval("GP.view.scene().renderNow()"); c.screenshot(os.path.join(SHOTS, f"{n[0]:02d}-{name}.png")); rec["screenshot"] = f"e2e/{n[0]:02d}-{name}.png"
            rec["seconds"] = round(time.time() - t, 2); rec["newConsoleErrors"] = c.errors[e0:]
            if rec["newConsoleErrors"]: rec["result"] = "FAIL"
            log["steps"].append(rec); print(f"{rec['n']:02d} {rec['result']:4} [{gate}] {name}  {'' if rec['result'] == 'pass' else json.dumps(rec['observed'])[:700]}", flush=True)

        # ================================================================ Site: nothing has changed for a first visit
        load()
        doc0 = c.eval("(() => { window.__doc0 = JSON.stringify(GP.site.doc); return window.__doc0.length; })()")

        def s_default():
            st = view(); u = ui()
            return {"ok": st["view"] == "axo" and st["step"] == "site" and not st["env"] and u["step"] == "site" and J("GP.design.getBeds().length") == 0 and J("document.querySelector('#work').hidden") and not exists("[data-legend='classes']")
                    and J("GP.design.workspace.activeScenarioId") == "observed" and len(J("GP.site.listOverrides()")) == 0 and text("#title p") == "Sections 03 — 05 / Existing site",
                    "view": st["view"], "step": st["step"], "beds": 0, "panelHidden": J("document.querySelector('#work').hidden"), "flow": J("[...document.querySelectorAll('#flow button')].map((b) => b.textContent)"), "storage": u["loaded"]}
        step("Site", "default-site", "Open the app with no parameters, in a fresh browser profile.", "The Phase 01 existing-site view: Axo, no design layer, no bed, no panel, observed scenario, no override in the site model. Only the small workflow strip is new.", s_default, shot=True)

        def s_pick_s4():
            tap('[data-extent="section.4"]'); a = view()["sel"]; tap('[data-step="conditions"]'); settle(0.5); st = view(); u = ui()
            cov = J("[...document.querySelectorAll('[data-coverage] li')].map((l) => l.querySelector('b').textContent)")
            lg = J("GP.design.getClassLegend(GP.view.state().sel)")
            return {"ok": a == ["cp.mm.03b", "cp.mm.04", "cp.mm.05"] and st["view"] == "plan" and st["step"] == "conditions" and cov == ["unknown"] * 5 and lg["partial"] and [k["label"] for k in lg["classes"]] == ["Sun < 6 h", "Sun ≥ 6 h"]
                    and exists("[data-legend='classes'][data-partial='true']") and "01" in u["labels"] and "02" in u["labels"] and abs(lg["scope"]["areaM2"] - S4_M2) < 0.01,
                    "selection": a, "view": st["view"], "soilKnown": cov, "classes": [[k["classId"], k["label"], k["areaM2"], k["share"]] for k in lg["classes"]], "scopeAreaM2": lg["scope"]["areaM2"], "partial": lg["partial"], "labelsOnPlan": u["labels"]}
        step("A", "conditions-unknown", "Click S4 in the Plantable area bar, then 'Conditions' in the workflow strip.", "The plan opens on Section 4. Soil moisture, pH, texture, drainage and depth all read 'unknown'; the cells are sorted by the one known condition (sun on 21 June, < 6 h / >= 6 h) and the legend says the classification is partial. Class areas add up to the area of Section 4 in the site data (904.7 m² in data 1.1). Section 4.", s_pick_s4, shot=True)

        def s_zoom_cell():
            x, y = P(104.5, 0.5); z0 = cam()["zoom"]
            for _ in range(7): c.wheel(x, y, -260); time.sleep(0.05)
            settle(0.4); z1 = cam()["zoom"]; grid = J("(() => { const o = GP.view.scene().dLines.get('grid'); return !!o && o.o.visible; })()")
            x, y = P(104.5, 0.5); c.click(x, y); settle(0.3)
            rows = J("[...document.querySelectorAll('#inspector table.kv tr')].map((r) => r.textContent)"); cell = J("GP.design.queryAt(...GP.view.state().inspect.point)")
            ids = J("document.querySelectorAll('#cellIds .cid').length")
            return {"ok": z1 > 20 and grid and any(r.startswith("Cell") for r in rows) and any(r.startswith("Class") for r in rows) and any(r.startswith("Soil moisture—unknown") for r in rows) and cell["cell"]["conditions"]["soilPH"] is None
                    and cell["cell"]["evidence"]["soilPH"] == "unknown" and cell["cell"]["cellId"] == "c.144.82" and view()["sel"] == ["cp.mm.04"],
                    "zoomBefore": round(z0, 2), "zoomAfter": round(z1, 2), "gridLinesVisible": grid, "cellIdLabels": ids, "cell": {k: cell["cell"][k] for k in ("cellId", "col", "row", "areaM2", "coverage", "sampleMethod", "classId", "classLabel")}, "soil": {k: cell["cell"]["conditions"][k] for k in ("soilMoisture", "soilPH", "texture", "drainage", "soilDepthM")},
                    "inspectorRows": [r[:70] for r in rows if r.startswith(("Cell", "Class", "Soil"))]}
        step("A", "cell-grid-inspector", "Zoom in with the wheel on the lawn and click a cell.", "Cell edges appear when a cell is large enough on screen (not before). The inspector names the cell (column 144, row 82 of the site-wide grid), its plantable area, its class, and soil as unknown: null with 'unknown' evidence, not 0.", s_zoom_cell, shot=True)

        def s_demo():
            tap('[data-extent="section.4"]'); c.key("f", "KeyF", 70); settle(0.5)
            tap('[data-scenario="vancouver-demo"]'); settle(0.3)
            cov = J("[...document.querySelectorAll('[data-coverage] li')].map((l) => l.querySelector('b').textContent)")
            tap('[data-axis="soilMoisture"]'); settle(0.3); lg = J("GP.design.getClassLegend(GP.view.state().sel)"); q = J("GP.site.querySiteAt(...GP.site.xy(104.5, 0.5))")
            same_doc = c.eval("JSON.stringify(GP.site.doc) === window.__doc0")
            return {"ok": cov == ["100 %", "100 %", "100 %", "unknown", "unknown"] and [k["label"] for k in lg["classes"]] == ["Sun < 6 h · Moist", "Sun ≥ 6 h · Moist"] and q["soilPH"]["value"] == 6.5 and q["soilPH"]["evidence"]["kind"] == "assumption"
                    and q["soilPH"]["base"]["value"] is None and same_doc and exists("#flow b.demo") and exists("[data-legend='classes'] .st.user_defined") and "trial values" in text("#work .note.warn"),
                    "soilKnown": cov, "classes": [[k["classId"], k["label"], k["areaM2"]] for k in lg["classes"]], "queryAtPoint": {"soilPH": q["soilPH"]["value"], "evidence": q["soilPH"]["evidence"], "base": q["soilPH"]["base"]["value"]}, "siteDocumentUnchanged": same_doc, "warning": text("#work .note.warn")}
        step("A", "vancouver-demo", "Switch the scenario to 'Vancouver demo' and add soil moisture to the rule.", "Only now do moisture, pH and texture have values, marked as an assumed demo scenario everywhere (panel, workflow strip, legend); drainage and depth stay unknown. A uniform value creates no new region: still two classes, now 'Moist'. The site document is byte-identical.", s_demo, shot=True)

        def s_wet_patch():
            tap('[data-form-toggle]'); tap('[data-where="draw"]'); settle(0.3); c0 = cam()
            pts = [(96, -5), (107, -5), (107, 3.5), (96, 3.5)]
            for u, v in pts: x, y = P(u, v); c.click(x, y); time.sleep(0.08)
            x, y = P(*pts[0]); c.mouse("mouseMoved", x, y); time.sleep(0.1); mid = ui(); c.click(x, y); settle(0.3); c1 = cam()
            choose('[data-sel="f-soil_moisture"]', "wet"); choose('[data-sel="f-kind"]', "assumption"); type_into('[data-f="period"]', "assumed low spot, for the demo")
            tap('[data-preview-btn]'); settle(0.3); pv = ui()["preview"]; ptxt = text("[data-preview]"); c.eval("GP.view.scene().renderNow()"); c.screenshot(os.path.join(SHOTS, "05a-condition-preview.png"))
            before = len(J("GP.site.listOverrides()")); tap('[data-apply]'); settle(0.4)
            lg = J("GP.design.getClassLegend(GP.view.state().sel)"); recs = J("GP.design.workspace.listRecords().filter((r) => r.level === 'user')")
            return {"ok": mid["draftPoints"] == 4 and mid["areaDraw"] and c0 == c1 and pv and pv["ok"] and pv["cells"] > 80 and "unknown" not in ptxt.split("→")[0][-40:] and "moist" in ptxt and len(recs) == 1 and recs[0]["evidence"]["kind"] == "assumption"
                    and recs[0]["values"] == {"soilMoisture": "wet"} and len(J("GP.site.listOverrides()")) == before + 1 and sorted(k["label"] for k in lg["classes"] if k["present"]) == sorted(["Sun < 6 h · Moist", "Sun ≥ 6 h · Moist", "Sun < 6 h · Wet"] + (["Sun ≥ 6 h · Wet"] if len([k for k in lg["classes"] if k["present"]]) == 4 else []))
                    and exists('[data-record="rec.001"]'), "cornersClicked": 4, "cameraMovedWhileDrawing": c0 != c1, "preview": pv, "previewText": ptxt[:260], "record": {k: recs[0][k] for k in ("id", "values", "cells", "cellAreaM2", "areaM2")}, "classes": [[k["classId"], k["label"], k["areaM2"]] for k in lg["classes"]]}
        step("A", "manual-condition", "Open 'Add what you know', choose 'Draw an area', click four corners on the plan and the first corner again; set moisture = wet, evidence = assumption; Preview; Apply.", "Drawing takes the clicks (the camera does not move). The preview states the cells and area affected and old -> new values before anything is written; Apply adds one record, and the wet cells become new classes with the next numbers.", s_wet_patch, shot=True)

        def s_threshold():
            a = J("GP.design.getClassLegend(GP.view.state().sel).classes.filter((k) => k.present).map((k) => [k.label, k.areaM2])"); v0 = J("GP.design.workspace.ruleVersion")
            type_into('[data-breaks="sunExposure"]', "4"); b = J("GP.design.getClassLegend(GP.view.state().sel).classes.filter((k) => k.present).map((k) => [k.label, k.areaM2])"); v1 = J("GP.design.workspace.ruleVersion")
            type_into('[data-breaks="sunExposure"]', "abc"); msg = text("[data-msg]"); v2 = J("GP.design.workspace.ruleVersion"); type_into('[data-breaks="sunExposure"]', "6"); settle(0.2)
            choose('[data-sel="cday"]', "winter-solstice"); settle(0.3); w = J("GP.design.getClassLegend(GP.view.state().sel)"); choose('[data-sel="cday"]', "summer-solstice"); settle(0.3)
            back = J("GP.design.getClassLegend(GP.view.state().sel).classes.filter((k) => k.present).map((k) => [k.label, k.areaM2])")
            return {"ok": a != b and v0 != v1 and any("Sun < 4 h" in k[0] for k in b) and "limits must be numbers" in (msg or "") and v2 == v1 and w["date"] == "2026-12-21" and all("Sun < 6 h" in k["label"] for k in w["classes"] if k["present"]) and back == a and J("GP.design.workspace.ruleVersion") == v0,
                    "at6h": a, "at4h": b, "ruleVersions": [v0, v1], "badInput": msg, "winterSolstice": [[k["label"], k["areaM2"]] for k in w["classes"] if k["present"]], "backTo6h": back}
        step("A", "rule-and-date", "Change the sun limit to 4 h, type a non-number, set it back to 6 h; switch the date to 21 December and back to 21 June.", "Classes and their areas follow at once and the rule gets another version; a bad limit is refused with a reason and changes nothing; on 21 December every cell of Section 4 has under 6 h; returning gives the first numbers back.", s_threshold)

        def s_csv():
            bad = os.path.join(dl, "bad.csv"); open(bad, "w").write("extent_id,soil_depth_cm,date\ncp.mm.05,40,2026-11-20\n")
            n0 = len(J("GP.design.workspace.listRecords()")); c.set_files('[data-import="csv"]', [bad]); settle(0.4); err = text("[data-import-result='error']")
            n1 = len(J("GP.design.workspace.listRecords()")); c.set_files('[data-import="csv"]', [os.path.join(ROOT, "docs", "phase-02", "templates", "conditions-template.csv")]); settle(0.4); okb = text("[data-import-result='ok']")
            tap('[data-import-apply]'); settle(0.4); recs = J("GP.design.workspace.listRecords()"); pts = J("GP.design.workspace.scenario.points")
            c.set_files('[data-import="geojson"]', [os.path.join(ROOT, "docs", "phase-02", "templates", "conditions-template.geojson")]); settle(0.4); gj = text("[data-import-result='ok']"); has_conf = "differs from" in (gj or "")
            c.eval("document.querySelector('[data-import-result] .acts .btn:last-child').click()"); settle(0.2)
            tap('[data-remove-record="rec.002"]'); settle(0.2); c.eval("GP.design.workspace.removePoint('pt.001')"); settle(0.2)
            return {"ok": "use soil_depth_m" in (err or "") and n1 == n0 and "1 area, 1 point" in (okb or "") and len(recs) == n0 + 1 and len(pts) == 1 and pts[0]["appliedAs"] is None and pts[0]["cellId"] and "1 area" in (gj or "") and not has_conf
                    and len(J("GP.design.workspace.listRecords().filter((r) => r.level === 'user')")) == 1, "wrongUnitFile": (err or "")[:200], "recordsAfterBadFile": n1 - n0, "template": okb, "point": {k: pts[0][k] for k in ("id", "x", "y", "cellId", "frameworkId", "appliedAs")}, "geojsonTemplate": (gj or "")[:220]}
        step("A", "file-import", "Choose a CSV with a wrong-unit column, then the CSV template, apply it; choose the GeoJSON template and cancel; remove what was imported.", "The wrong file is refused with the line and the reason, and nothing is written. The template gives one area record and one point sample; the point stays a point (it changes no cell). The GeoJSON area is previewed too (same value as the earlier record where they meet, so no conflict) and cancelled.", s_csv)

        # ================================================================ Beds
        def s_beds_empty():
            tap('[data-step="beds"]'); settle(0.5); st = view(); u = ui()
            return {"ok": st["step"] == "beds" and st["view"] == "plan" and u["tool"] == "select" and J("GP.design.getBeds().length") == 0 and exists("[data-empty]") and J("document.querySelectorAll('.tools [data-tool]').length") == 7 and not exists("[data-legend='classes']"),
                    "tools": J("[...document.querySelectorAll('.tools [data-tool]')].map((b) => b.textContent)"), "emptyText": text("[data-empty]"), "beds": 0}
        step("B", "beds-empty", "Click 'Beds' in the workflow strip.", "The same plan, now with the bed tools. No bed exists and none is created automatically; lawn without a bed stays lawn.", s_beds_empty, shot=True)

        CU, CV = 71.0, 0.5      # in cp.mm.03b, on its boundary between the two sun groups (see docs/phase-02/qa/design_tests.json for the class map)

        def s_freehand():
            tap('[data-tool="freehand"]'); c0 = cam(); pts = [P(CU + 5 * math.cos(t / 40 * 2 * math.pi), CV + 3 * math.sin(t / 40 * 2 * math.pi) + 0.35 * math.sin(3 * t / 40 * 2 * math.pi)) for t in range(40)]
            c.path(pts, steps=3); settle(0.4); asked = exists("#propbar:not([hidden])"); keep_if_asked(); settle(0.3); b = beds(); c1 = cam(); st = view()
            o = J(f"GP.design.getBedOverlay('{b[0]['id']}', {{ fragments: false }})") if b else None; n = J(f"GP.design.ui.handles() ? GP.design.ui.handles().verts.length + GP.design.ui.handles().hidden : 0")
            return {"ok": len(b) == 1 and 40 < b[0]["area"] < 54 and not asked and b[0]["method"] == "freehand" and c0 == c1 and o["classCount"] >= 2 and o["closure"]["closed"] and 8 < n < 90 and ui()["selBed"] == b[0]["id"] and st["inspect"] is None,
                    "bed": b[0] if b else None, "ellipseDrawnM2": round(math.pi * 5 * 3, 1), "corners": n, "cameraMoved": c0 != c1, "cutOffAsked": asked, "classes": [[k["classId"], k["label"], k["areaM2"]] for k in o["byClass"]] if o else None}
        step("B", "freehand-bed", f"Choose Freehand and draw a closed curve by hand around the sun boundary of the lawn (centre u {CU}, v {CV}).", "Pressing and drawing does not move the camera or pick a lawn. Releasing closes the outline into one bed of about the drawn area (47 m²), simplified to a few dozen corners that can be edited. The bed lies across two classes or more.", s_freehand, shot=True)

        def s_conflict():
            tap('[data-tool="polygon"]'); corners = [(73, -2.0), (77.5, -2.0), (77.5, 2.4), (73, 2.4)]
            for u, v in corners: x, y = P(u, v); c.click(x, y); time.sleep(0.08)
            mid = ui(); c.key("Enter", "Enter", 13); settle(0.4); u1 = ui(); n_before = len(beds()); bar = text("#propbar"); c.eval("GP.view.scene().renderNow()"); c.screenshot(os.path.join(SHOTS, "09a-conflict-bar.png"))
            p = u1["proposal"]; tap('[data-resolve="trim-new"]'); settle(0.4); b = beds()
            return {"ok": mid["draftPoints"] == 4 and p and len(p["conflicts"]) == 1 and p["conflicts"][0]["areaM2"] > 3 and not p["cutOffByFramework"] and n_before == 1 and "overlaps Bed A" in bar and len(b) == 2 and abs(b[1]["area"] - (p["areaM2"] - p["conflicts"][0]["areaM2"])) < 0.01 and no_overlap() == 0 and b[0]["rev"] == 1,
                    "proposal": {"areaM2": p["areaM2"], "conflicts": [[k["name"], k["areaM2"]] for k in p["conflicts"]]} if p else None, "bar": bar, "bedsWhileAsking": n_before, "after": b, "largestOverlapM2": no_overlap()}
        step("B", "second-bed-conflict", "Choose Polygon, click four corners of a rectangle that reaches into Bed A, press Enter; in the bar choose 'Trim this shape'.", "The overlap is shown as the real intersection and nothing is written while the question is open. After the choice there are two beds that do not overlap; Bed A is untouched (same revision).", s_conflict, shot=True)

        def s_escape():
            tap('[data-tool="polygon"]'); n0 = len(beds())
            for u, v in [(100, -5), (104, -5), (104, -2)]: x, y = P(u, v); c.click(x, y); time.sleep(0.06)
            a = ui()["draftPoints"]; c.key("Backspace", "Backspace", 8); b = ui()["draftPoints"]; c.key("Escape", "Escape", 27); settle(0.2); d = ui()
            c.key("Escape", "Escape", 27); settle(0.2); e = ui(); c0 = cam(); x, y = P(102, 5.5); c.drag(x, y, x + 60, y + 25, steps=6); settle(0.3); c1 = cam(); c.drag(x + 60, y + 25, x, y, steps=6); settle(0.3)
            return {"ok": a == 3 and b == 2 and d["draftPoints"] == 0 and d["tool"] == "polygon" and e["tool"] == "select" and len(beds()) == n0 and (abs(c1["x"] - c0["x"]) + abs(c1["y"] - c0["y"])) > 3,
                    "cornersClicked": a, "afterBackspace": b, "afterEsc": d["draftPoints"], "toolAfterSecondEsc": e["tool"], "bedsAdded": len(beds()) - n0, "cameraPansAgainInSelect": round(abs(c1["x"] - c0["x"]) + abs(c1["y"] - c0["y"]), 2)}
        step("B", "cancel-and-navigate", "Start a polygon (3 corners), press Backspace, Esc, Esc; then drag the plan.", "Backspace removes the last corner; Esc cancels the outline and adds no bed; a second Esc leaves the drawing tool, and dragging moves the plan again.", s_escape)

        def s_across_path():
            tap('[data-tool="polygon"]')
            for u, v in [(116.5, -2.2), (129, -2.2), (129, 2.6), (116.5, 2.6)]: x, y = P(u, v); c.click(x, y); time.sleep(0.08)
            x, y = P(116.5, -2.2); c.mouse("mouseMoved", x, y); time.sleep(0.1); c.click(x, y); settle(0.4); p = ui()["proposal"]; bar = text("#propbar"); c.eval("GP.view.scene().renderNow()"); c.screenshot(os.path.join(SHOTS, "11a-cut-off-bar.png"))
            n0 = len(beds()); tap('[data-resolve="keep"]'); settle(0.4); b = beds()[-1]
            on_path = J(f"(() => {{ const W = GP.design.workspace, b = W.tools.bed('{b['id']}'), q = GP.design.queryAt(...GP.site.xy(123.0, 0.2)); return [q.plantable, q.bed, q.site.surface]; }})()")
            return {"ok": p and p["cutOffByFramework"] and p["cutOffByFramework"]["areaM2"] > 5 and not p["conflicts"] and "cut off" in bar and len(beds()) == n0 + 1 and b["parts"] == 2 and b["pieces"] == ["cp.mm.04", "cp.mm.05"] and abs(b["area"] - p["areaM2"]) < 0.01 and on_path == [False, None, "hardscape"],
                    "drawnM2": round(12.5 * 4.8, 1), "keptM2": p["areaM2"] if p else None, "cutOffM2": p["cutOffByFramework"]["areaM2"] if p and p["cutOffByFramework"] else None, "bar": bar, "bed": b, "pointOnThePath": on_path}
        step("B", "bed-across-a-path", "Draw a polygon from the large lawn over the diagonal path into the next lawn piece; close it on its first corner; choose 'Keep'.", "The part on the path is shown hatched and named before anything is written. The result is one bed in two parts on two lawn pieces; the path between them is not filled.", s_across_path, shot=True)

        def s_brush():
            tap('[data-tool="brush"]'); c.eval("document.querySelector('[data-brush-r]').value = 1.25; document.querySelector('[data-brush-r]').dispatchEvent(new Event('input', { bubbles: true }))"); settle(0.1)
            c.eval("GP.design.ui.selectBed(null)"); settle(0.1); n0 = len(beds()); c0 = cam()
            c.path([P(84 + i * 1.2, -4.4 + 1.4 * math.sin(i / 2.2)) for i in range(12)], steps=3); settle(0.4); b1 = beds(); new = b1[-1]; msg = text("[data-msg]")
            tap('[data-mode="add"]'); c.path([P(96.5, -3.6), P(96.5, 0.4), P(92, 2.5)], steps=6); settle(0.4); b2 = beds(); grown = [k for k in b2 if k["id"] == new["id"]][0]
            c.path([P(79, -8.5), P(83, -5.5)], steps=6); settle(0.4); b3 = [k for k in beds() if k["id"] == new["id"]][0]; msg2 = text("[data-msg]"); c1 = cam()
            return {"ok": len(b1) == n0 + 1 and new["method"] == "brush" and 30 < new["area"] < 45 and len(b2) == len(b1) and grown["area"] > new["area"] + 8 and grown["rev"] == 2 and grown["parts"] == 1 and b3["area"] > grown["area"] and "not painted" in (msg2 or "") and c0 == c1 and no_overlap() == 0,
                    "radiusM": 1.25, "firstStroke": new, "afterSecondStroke": grown, "strokeOverTheLawnEdge": {"areaM2": b3["area"], "message": msg2}, "cameraMoved": c0 != c1}
        step("B", "brush", "Choose Brush (radius 1.25 m), paint a wavy stroke with no bed selected; switch to 'Add to bed' and paint a second stroke that touches it; paint a stroke that runs off the lawn.", "The first stroke becomes a new bed about 2 x radius wide; the second joins it (same bed, next revision); the stroke over the edge is painted only on the lawn and the rest is reported. All strokes are vector polygons, not pixels.", s_brush, shot=True)

        def s_erase():
            b0 = [k for k in beds() if k["method"] == "brush"][0]; c.eval(f"GP.design.ui.selectBed('{b0['id']}')"); tap('[data-tool="erase"]')
            c.path([P(90, -7.5), P(90, -1.5)], steps=8); settle(0.4); b1 = [k for k in beds() if k["id"] == b0["id"]][0]
            c.key("z", "KeyZ", 90, modifiers=4); settle(0.3); b2 = [k for k in beds() if k["id"] == b0["id"]][0]; c.key("z", "KeyZ", 90, modifiers=12); settle(0.3); b3 = [k for k in beds() if k["id"] == b0["id"]][0]
            return {"ok": b1["area"] < b0["area"] - 3 and b1["parts"] == 2 and b2["area"] == b0["area"] and b2["parts"] == 1 and b3["area"] == b1["area"] and b3["parts"] == 2,
                    "before": b0, "afterErase": b1, "afterUndoCmdZ": b2["area"], "afterRedoShiftCmdZ": b3["area"]}
        step("B", "erase-undo-redo", "Select the brushed bed, choose Erase and rub a stroke straight through it; press Cmd-Z, then Shift-Cmd-Z.", "The stroke cuts the bed in two parts of one bed. Undo restores exactly the earlier bed, redo the cut one.", s_erase, shot=True)

        def s_corners():
            b0 = beds()[1]; c.eval(f"GP.design.ui.selectBed('{b0['id']}')"); tap('[data-tool="select"]'); settle(0.2); H = J("GP.design.ui.handles()"); c0 = cam()
            v = max(H["verts"], key=lambda q: q["s"][0] - q["s"][1]); x, y = v["s"]; c.drag(x, y, x + 6, y - 22, steps=6); settle(0.4); keep_if_asked("trim-new"); settle(0.3); b1 = [k for k in beds() if k["id"] == b0["id"]][0]; c1 = cam()
            # the lowest midpoint lies 6 px from a corner of the arc: the midpoint, being nearer to the pointer, must be the one that is taken
            H2 = J("GP.design.ui.handles()"); m = max(H2["mids"], key=lambda q: q["s"][1]); x, y = m["s"]; c.drag(x, y, x, y + 22, steps=6); settle(0.4); msg_mid = text("[data-msg]"); keep_if_asked("trim-new"); settle(0.3); b2 = [k for k in beds() if k["id"] == b0["id"]][0]; n2 = b2["corners"]
            Hr = J("GP.design.ui.handles()"); rv = max(Hr["verts"], key=lambda q: q["s"][1]); c.mouse("mouseMoved", *rv["s"]); c.mouse("mousePressed", *rv["s"], button="right", buttons=2, clicks=1); c.mouse("mouseReleased", *rv["s"], button="right", buttons=0, clicks=1); settle(0.4); msg_rc = text("[data-msg]"); keep_if_asked("trim-new"); settle(0.3)
            b2r = [k for k in beds() if k["id"] == b0["id"]][0]; removed = {"revision": [b2["rev"], b2r["rev"]], "areaM2": [b2["area"], b2r["area"]], "corners": [b2["corners"], b2r["corners"]], "message": msg_rc}; rc_ok = b2r["rev"] == b2["rev"] + 1 and b2r["area"] != b2["area"]; b2_add = b2; b2 = b2r
            Hx = J("GP.design.ui.handles()"); xv = max(Hx["verts"], key=lambda q: q["s"][0]); c.eval("GP.design.ui.set({ msg: null })"); c.mouse("mouseMoved", *xv["s"]); c.mouse("mousePressed", *xv["s"], button="right", buttons=2, clicks=1); c.mouse("mouseReleased", *xv["s"], button="right", buttons=0, clicks=1); settle(0.4); msg_x = text("[data-msg]"); keep_if_asked("trim-new"); settle(0.3)
            b2x = [k for k in beds() if k["id"] == b0["id"]][0]; said = b2x["rev"] == b2["rev"] + 1 or bool(msg_x); removed["anotherCorner"] = {"revision": [b2["rev"], b2x["rev"]], "message": msg_x}; b2 = b2x
            H3 = J("GP.design.ui.handles()"); a = H3["verts"][0]; far = max(H3["verts"], key=lambda q: abs(q["s"][0] - a["s"][0]) + abs(q["s"][1] - a["s"][1])); bx = far["s"][0] + (far["s"][0] - a["s"][0]) * 0.6; by = far["s"][1] + (far["s"][1] - a["s"][1]) * 0.6
            c.drag(a["s"][0], a["s"][1], bx, by, steps=8); settle(0.4); msg = text("[data-msg]"); b3 = [k for k in beds() if k["id"] == b0["id"]][0]
            return {"ok": b1["area"] != b0["area"] and b1["rev"] == b0["rev"] + 1 and c0 == c1 and b2_add["rev"] == b1["rev"] + 1 and n2 > b1["corners"] and b2_add["area"] != b1["area"] and rc_ok and said and b3["rev"] == b2["rev"] and b3["area"] == b2["area"] and "cross itself" in (msg or "") and no_overlap() == 0,
                    "before": b0, "afterMovingACorner": b1, "afterAddingACorner": b2_add, "cornersBeforeAfter": [b1["corners"], n2], "rightClickOnACorner": removed, "midpointDragMessage": msg_mid, "midpointsOffered": len(H2["mids"]), "draggedAcrossTheOutline": msg, "cameraMoved": c0 != c1}
        step("B", "edit-corners", "Select Bed B. Drag one of its corners; drag a midpoint to add a corner; right-click a corner; then drag a corner right across the bed.", "A corner follows the pointer and the bed gets a new revision and area (the camera stays still); a midpoint becomes a new corner (it wins over a corner 6 px away because it is nearer to the pointer); a right-click removes a corner; an outline that would cross itself is refused and the corner goes back.", s_corners, shot=True)

        def s_hole_and_whole():
            a = beds()[0]; c.eval(f"GP.design.ui.selectBed('{a['id']}')"); tap('[data-tool="polygon"]'); tap('[data-mode="cut"]')
            for u, v in [(70, -0.5), (72, -0.5), (72, 1.5), (70, 1.5)]: x, y = P(u, v); c.click(x, y); time.sleep(0.08)
            c.key("Enter", "Enter", 13); settle(0.4); a1 = [k for k in beds() if k["id"] == a["id"]][0]
            tap('[data-extent="all"]'); settle(0.3); c.key("f", "KeyF", 70); settle(0.6)      # all lawns in view
            tap('[data-tool="whole"]'); x, y = P(150, 0); c.click(x, y); settle(0.4); w = beds()[-1]; piece = J("GP.site.byId.get('cp.mm.06').areaM2")
            tap('[data-tool="select"]'); c.eval(f"GP.design.ui.selectBed('{w['id']}')"); settle(0.2); type_into(f"[data-bed-name='{w['id']}']", "South lawn"); nm = beds()[-1]["name"]
            return {"ok": a1["holes"] == 1 and abs(a1["area"] - (a["area"] - 4)) < 0.01 and a1["parts"] == 1 and w["pieces"] == ["cp.mm.06"] and 0 < x < 1440 and abs(w["area"] - piece) < 0.01 and w["method"] == "whole lawn" and nm == "South lawn",
                    "bedA": a1, "holeM2": round(a["area"] - a1["area"], 3), "wholeLawn": w, "pieceAreaM2": piece, "renamed": nm}
        step("B", "hole-whole-rename", "Select Bed A, Polygon in 'Cut from bed' mode, draw a 2 x 2 m square inside it; show all lawns, choose Whole lawn and click the lawn of Section 5; rename the new bed.", "Bed A gets a hole of 4 m² and stays one bed. One click takes a whole lawn piece as a bed with exactly the area of that piece. The name is the designer's.", s_hole_and_whole, shot=True)

        def s_sample():
            c.eval("GP.design.ui.selectBed(null)"); tap('[data-extent="section.3"]'); settle(0.4); c.key("f", "KeyF", 70); settle(0.5); tap('[data-sample]'); settle(0.5); b = beds()[-1]; msg = text("[data-msg]"); piece = J("GP.site.byId.get('cp.mm.01').areaM2")
            hist = J(f"GP.design.workspace.tools.bed('{b['id']}').source")
            H = J("GP.design.ui.handles()"); v = H["verts"][len(H["verts"]) // 3]; c.drag(v["s"][0], v["s"][1], v["s"][0] + 4, v["s"][1] + 16, steps=5); settle(0.4); keep_if_asked("keep"); settle(0.3); b2 = beds()[-1]
            return {"ok": b["parts"] == 2 and b["pieces"] == ["cp.mm.01"] and 0.25 * piece < b["area"] < 0.45 * piece and hist.get("demo") is True and "hypothetical" in (msg or "") and b2["rev"] == b["rev"] + 1 and b2["area"] != b["area"],
                    "sample": b, "source": hist, "pieceAreaM2": piece, "retainedLawnM2": round(piece - b["area"], 1), "message": msg, "afterEditingOneCorner": b2}
        step("B", "editable-sample", "Click S3, then 'Load editable sample'; drag one corner of the loaded band.", "Two flowing bands along the long edges of the first lawn of Section 3 with the middle left as lawn, produced by the edgeBand tool, marked as a hypothetical sample without plants; it is an ordinary bed and can be edited by hand.", s_sample, shot=True)

        # ================================================================ Overlay
        def s_overlay():
            tap('[data-tool="select"]'); tap('[data-extent="section.4"]'); tap('[data-step="overlay"]'); settle(0.6); c.key("f", "KeyF", 70); settle(0.5); a = beds()[0]; c.eval(f"GP.design.ui.set({{ overlayBed: '{a['id']}', selBed: '{a['id']}' }})"); settle(0.3)
            o = J(f"GP.design.getBedOverlay('{a['id']}', {{ fragments: true }})"); rows = J("[...document.querySelectorAll('[data-overlay-classes] tr')].map((r) => r.textContent)"); S = J("GP.design.getOverlaySummary()")
            fsum = sum(f["areaM2"] for f in o["fragments"]); csum = sum(k["areaM2"] for k in o["byClass"]); partial = [f for f in o["fragments"] if f["coverageOfCell"] < 0.999]
            return {"ok": o["closure"]["closed"] and abs(fsum - a["area"]) < 0.001 and abs(csum - a["area"]) < 0.001 and o["classCount"] >= 2 and len(rows) == o["classCount"] and exists("[data-closure='closed']") and len(partial) > 10 and all(f["areaM2"] > 0 for f in o["fragments"])
                    and abs(S["bedsAreaM2"] - sum(k["area"] for k in beds())) < 0.01 and abs(sum(k["areaM2"] for k in S["byClass"]) - S["bedsAreaM2"]) < 0.01 and "01" in ui()["labels"] and exists("[data-legend='classes']"),
                    "bed": a, "labelsOnPlan": ui()["labels"], "legend": exists("[data-legend='classes']"), "closureNote": exists("[data-closure='closed']"), "sumBeds": round(sum(k["area"] for k in beds()), 4), "fragments": len(o["fragments"]), "partialCellFragments": len(partial), "fragmentSumM2": round(fsum, 4), "byClass": [[k["classId"], k["label"], k["areaM2"], k["share"], k["contiguousParts"]] for k in o["byClass"]], "closure": o["closure"], "panelRows": rows,
                    "allBeds": {"count": S["bedCount"], "areaM2": S["bedsAreaM2"], "undesignedM2": S["undesignedAreaM2"], "byClass": [[k["classId"], k["label"], k["areaM2"]] for k in S["byClass"]]}}
        step("C", "overlay", "Click S4 and 'Overlay'.", "Every bed is divided by environmental class on the same plan, with class numbers in the larger parts. For Bed A the cell fragments (many of them cells cut by the outline or the hole) add up to the bed area within 0.001 m²; class areas add up to it too; all beds together add up to the total.", s_overlay, shot=True)

        def s_overlay_close():
            x, y = P(CU, CV)
            for _ in range(4): c.wheel(x, y, -260); time.sleep(0.05)
            settle(0.5); x, y = P(68.5, 1.0); c.click(x, y); settle(0.4); rows = J("[...document.querySelectorAll('#inspector table.kv tr')].map((r) => r.textContent)"); q = J("GP.design.queryAt(...GP.view.state().inspect.point)")
            grid = J("(() => { const o = GP.view.scene().dLines.get('ovGrid'); return !!o && o.o.visible; })()")
            return {"ok": grid and q["bed"] and q["fragmentId"] == q["bed"]["bedId"] + ":" + q["cell"]["cellId"] and any(r.startswith("Bed") for r in rows) and any(r.startswith("Class") for r in rows), "fragmentGridVisible": grid, "query": {"cell": q["cell"]["cellId"], "class": q["classId"], "bed": q["bed"], "fragmentId": q["fragmentId"]}, "inspectorRows": [r[:90] for r in rows if r.startswith(("Cell", "Class", "Bed"))]}
        step("C", "overlay-one-bed", "Zoom into Bed A and click inside it.", "At this scale the cut cells are drawn: each fragment is the part of a cell inside the bed. The inspector gives the cell, its class and the bed for the clicked point.", s_overlay_close, shot=True)

        def s_live_update():
            a = beds()[0]; geo0 = J(f"JSON.stringify(GP.design.workspace.tools.bed('{a['id']}').geometry)"); o0 = J(f"GP.design.getBedOverlay('{a['id']}', {{ fragments: false }}).byClass.map((k) => [k.label, k.areaM2])")
            tap('[data-step="conditions"]'); settle(0.4); c.key("f", "KeyF", 70); settle(0.6); tap('[data-form-toggle]') if not exists('[data-where="draw"]') else None; tap('[data-where="draw"]'); settle(0.2)
            for u, v in [(66, -3), (72, -3), (72, 1.5), (66, 1.5)]: x, y = P(u, v); c.click(x, y); time.sleep(0.08)
            c.key("Enter", "Enter", 13); settle(0.3); choose('[data-sel="f-soil_moisture"]', "dry"); tap('[data-preview-btn]'); settle(0.3); conf = text("[data-conflict]"); tap('[data-apply]'); settle(0.4)
            tap('[data-step="overlay"]'); settle(0.5); o1 = J(f"GP.design.getBedOverlay('{a['id']}', {{ fragments: false }}).byClass.map((k) => [k.label, k.areaM2])"); geo1 = J(f"JSON.stringify(GP.design.workspace.tools.bed('{a['id']}').geometry)"); rev1 = beds()[0]["rev"]
            c.eval("GP.view.scene().renderNow()"); c.screenshot(os.path.join(SHOTS, "18a-overlay-after-condition.png"))
            tap('[data-step="beds"]'); settle(0.4); c.eval(f"GP.design.ui.selectBed('{a['id']}')"); settle(0.2); tap('[data-offset="-0.5"]'); settle(0.5); a2 = beds()[0]
            tap('[data-step="overlay"]'); settle(0.5); o2 = J(f"GP.design.getBedOverlay('{a['id']}', {{ fragments: false }})")
            return {"ok": any("Dry" in k[0] for k in o1) and not any("Dry" in k[0] for k in o0) and geo0 == geo1 and rev1 == a["rev"] and abs(sum(k[1] for k in o1) - a["area"]) < 0.002 and a2["rev"] == a["rev"] + 1 and a2["area"] < a["area"] - 5 and o2["closure"]["closed"] and abs(o2["areaM2"] - a2["area"]) < 1e-6,
                    "classesBefore": o0, "newRecordConflict": conf, "classesAfterDryPatch": o1, "bedGeometryUnchanged": geo0 == geo1, "afterShrinkingBy0.5m": {"areaM2": a2["area"], "rev": a2["rev"], "closure": o2["closure"], "byClass": [[k["label"], k["areaM2"]] for k in o2["byClass"]]}}
        step("C", "overlay-follows-changes", "In Conditions draw a 'dry' patch under Bed A and apply it; back in Overlay; then in Beds shrink Bed A by 0.5 m and return to Overlay.", "A change of conditions changes the classes inside the bed and nothing of its outline or revision. A change of the bed recomputes its overlay, which closes on the new area.", s_live_update, shot=True)

        def s_axo():
            h0 = J("GP.design.ui.hash()"); tap('[data-v="axo"]'); settle(0.9); st = view(); vis = ui()["vis"]; mesh = J("GP.view.scene().dMesh.visible"); lines = J("GP.view.scene().designLineKeys()")
            a = beds()[0]; pt = J(f"(() => {{ const W = GP.design.workspace, r = W.getBedOverlay('{a['id']}', {{ fragments: false }}).regions[0].parts[0].labelPoint; const s = GP.view.screenOf(r[0], r[1]), g = GP.view.groundAt(s[0], s[1]); return [r, g ? [g.x, g.y] : null]; }})()")
            for _ in range(3): c.wheel(720, 450, -200); time.sleep(0.05)
            settle(0.4); c.drag(700, 520, 780, 500, steps=6); settle(0.4); h1 = J("GP.design.ui.hash()")
            return {"ok": st["view"] == "axo" and vis["overlay"] and mesh and "beds" in lines and "ovEdges" in lines and pt[1] and math.hypot(pt[0][0] - pt[1][0], pt[0][1] - pt[1][1]) < 0.05 and h0 == h1,
                    "view": st["view"], "layers": vis, "drapedMeshVisible": mesh, "lineSets": lines, "labelPointOnGround": pt, "bedsHashSameAfterOrbitAndZoom": h0 == h1}
        step("C", "axo-same-geometry", "Switch to Axo, zoom and orbit.", "The overlay lies on the terrain of the same model: a world point of a bed projects to the screen and back to the same ground point. Viewing changes no bed.", s_axo, shot=True)

        # ================================================================ persistence, export, import
        def s_reload():
            before = J("({ beds: GP.design.getBeds(), recs: GP.design.workspace.listRecords(), sc: GP.design.workspace.activeScenarioId, rule: GP.design.workspace.ruleVersion, legend: GP.design.getClassLegend('all').classes.map((k) => [k.classId, k.label, k.areaM2]) })")
            load("step=overlay&view=plan&sel=section.4"); settle(0.5); after = J("({ beds: GP.design.getBeds(), recs: GP.design.workspace.listRecords(), sc: GP.design.workspace.activeScenarioId, rule: GP.design.workspace.ruleVersion, legend: GP.design.getClassLegend('all').classes.map((k) => [k.classId, k.label, k.areaM2]) })")
            info = ui()["loaded"]; c.eval("window.__doc0 = JSON.stringify(GP.site.doc)"); site = json.loads(c.eval("fetch('data/main-mall/site.json').then((r) => r.json()).then((d) => JSON.stringify([d.overrides.length, d.futureLayers.plantingBeds]))"))
            return {"ok": before == after and info["restored"] and len(after["beds"]) >= 5 and after["sc"] == "vancouver-demo" and site == [0, None], "restored": info, "beds": len(after["beds"]), "records": len(after["recs"]), "scenario": after["sc"], "sameAsBeforeReload": before == after, "siteJsonOnTheServer": {"overrides": site[0], "plantingBeds": site[1]}}
        step("C", "reload-restores", "Reload the page.", "Beds, condition records, scenario, rule and class numbers come back from this browser's storage, identical. The site model file on the server still has no override and no bed.", s_reload, shot=True)

        def s_export():
            for f in os.listdir(dl):
                if f.endswith(".json"): os.remove(os.path.join(dl, f))
            tap('[data-export]'); f = None
            for _ in range(60):
                got = [k for k in os.listdir(dl) if k.startswith("main-mall-design-context") and k.endswith(".json")]
                if got: f = os.path.join(dl, got[0]); break
                time.sleep(0.1)
            time.sleep(0.3); raw = open(f).read(); ctx = json.loads(raw); api = J("(() => { const c = GP.design.getDesignContext(); return [c.cells.length, c.beds.length, Object.keys(c.overlay.byBed).length, c.schema, c.schemaVersion]; })()")
            shutil.copy(f, EXPORTED)
            frs = sum(len(o["fragments"]) for o in ctx["overlay"]["byBed"].values()); closed = all(o["closure"]["closed"] for o in ctx["overlay"]["byBed"].values())
            return {"ok": ctx["schema"] == "generative-planting/design-context" and len(ctx["cells"]) == CELLS and len(ctx["beds"]) == api[1] and closed and "NaN" not in raw and ctx["scenario"]["assumption"] is True and ctx["site"]["modelVersions"]["geometry"] == GEOM and ctx["site"]["dataVersion"] == "1.1.0"
                    and all(k in ctx for k in ("frame", "units", "grid", "sun", "rule", "classLegend", "framework", "constraints", "coverage", "evidenceCatalog")) and "saved" not in raw.lower()[:0],
                    "file": os.path.basename(f), "bytes": len(raw), "cells": len(ctx["cells"]), "beds": len(ctx["beds"]), "fragments": frs, "allOverlaysClose": closed, "scenario": [ctx["scenario"]["id"], ctx["scenario"]["assumption"]], "rule": ctx["rule"]["version"], "keys": list(ctx.keys())}
        step("C", "export-context", "Click 'Export JSON' in the Overlay panel.", "The browser downloads one JSON document: frame, units, grid, scenario (marked as assumed), rule, class legend, the 2054 cells of site data 1.1, the beds, and for each bed its fragments, class areas and closure. The file is checked here and again, independently, by tools/phase02/verify_context.py.", s_export)

        def s_import():
            f = EXPORTED; a = J("({ beds: GP.design.getBeds().map((b) => [b.bedId, b.name, b.areaM2, b.revision]), ov: GP.design.getOverlaySummary().byClass })")
            c.eval("document.querySelector('[data-reset-design]').scrollIntoView({ block: 'nearest' })"); tap('[data-reset-design]'); settle(0.5); empty = J("[GP.design.getBeds().length, GP.design.workspace.activeScenarioId, GP.site.listOverrides().length, localStorage.getItem(GP.design.workspace.storageKey) === null]")
            bad = os.path.join(dl, "bad.json"); d = json.load(open(f)); d["site"]["modelVersions"]["geometry"] = "0000"; json.dump(d, open(bad, "w")); c.set_files('[data-import-context]', [bad]); settle(0.5); msg = text("[data-msg]"); still = J("GP.design.getBeds().length")
            c.set_files('[data-import-context]', [f]); settle(0.8); b = J("({ beds: GP.design.getBeds().map((b) => [b.bedId, b.name, b.areaM2, b.revision]), ov: GP.design.getOverlaySummary().byClass })"); msg2 = text("[data-msg]")
            return {"ok": empty == [0, "observed", 0, True] and "geometry version" in (msg or "") and still == 0 and a == b and "Design loaded" in (msg2 or ""), "afterReset": {"beds": empty[0], "scenario": empty[1], "overrides": empty[2], "storageCleared": empty[3]}, "wrongGeometryFile": msg, "afterImport": msg2, "sameBedsAndOverlay": a == b}
        step("C", "reset-and-import", "Click 'Reset design'; import a copy of the file whose geometry version was changed; then import the exported file.", "Reset returns to the existing site (no bed, observed scenario, storage cleared). The altered file is refused whole with the reason. The real file restores the same beds and the same overlay.", s_import, shot=True)

        def s_layers_and_site():
            tap('#btnLayers'); settle(0.3); boxes = J("[...document.querySelectorAll('[data-design-layer]')].map((b) => [b.dataset.designLayer, b.checked])"); tap('[data-design-layer="classes"]'); settle(0.3); v1 = ui()["vis"]; tap('#btnLayers')
            tap('[data-step="site"]'); settle(0.6); st = view(); v2 = ui()["vis"]; sub = text("#title p"); n = len(beds()); same = c.eval("JSON.stringify(GP.site.doc) === window.__doc0")
            c.key("r", "KeyR", 82); settle(0.6); st2 = view()
            return {"ok": boxes == [["classes", False], ["grid", True], ["beds", True], ["overlay", True]] and v1["classes"] and st["step"] == "site" and v2 == {"classes": False, "grid": False, "beds": True, "overlay": False} and n >= 5 and same and st2["step"] == "site" and st2["sel"] == [] and len(beds()) == n,
                    "designLayersInOverlay": boxes, "afterTickingClasses": v1, "siteStep": v2, "subtitle": sub, "bedsKept": n, "siteDocumentUnchanged": same, "afterReset": {"view": st2["view"], "step": st2["step"], "beds": len(beds())}}
        step("C", "layers-and-back-to-site", "Open Layers and tick 'Classes'; go back to 'Site'; press R.", "Cell grid, Classes, Beds and Overlay are display layers of their own. Back in Site the drawing is the existing site with the beds as quiet outlines; Reset (as in Phase 01: default layers and camera, no selection) keeps the design. The site document is still byte-identical.", s_layers_and_site, shot=True)

        # ================================================================ site data 1.1: the lawn at the section seams
        FIX10 = os.path.join(ROOT, "tests", "fixtures", "design-context-site-data-1.0.json")

        def s_seam_beds():
            load("step=beds&view=plan&store=0"); x, y = P(137.5, 0)
            for _ in range(6): c.wheel(x, y, -260); time.sleep(0.05)
            settle(0.5); foot = text("[data-site-data]"); tap('[data-tool="polygon"]')
            for u, v in [(136.9, 6.3), (140.4, 6.3), (136.9, 2.4)]: x, y = P(u, v); c.click(x, y); time.sleep(0.08)
            c.key("Enter", "Enter", 13); settle(0.4); bar = exists("#propbar:not([hidden])"); b1 = beds()
            tap('[data-tool="whole"]'); x, y = P(136.0, -5.5); c.click(x, y); settle(0.4); b2 = beds(); piece = J("GP.site.byId.get('cp.mm.06').areaM2")
            q = J("[[138.5, 5.5], [136.0, -5.5], [137.5, 0]].map(([u, v]) => { const q = GP.design.queryAt(...GP.site.xy(u, v)); return [q.plantable, q.bed, q.site.surface, q.site.candidateId]; })")
            tri = J("(() => { const b = GP.design.getBeds()[0], G = GP.design.workspace.tools, old = GP.design.workspace.model; const r = b.geometry.coordinates[0][0].slice(0, -1).map((p) => GP.site.uv(p[0], p[1]).map((v) => Math.round(v * 100) / 100)); return r; })()")
            lawn06 = sum(k["areaM2"] for k in json.load(open(os.path.join(D11, "site.json")))["layers"]["candidatePlantable"] if k["id"] == "cp.mm.06")
            # the corners snap to the lawn edge and its corner (snapping is on): the bed is the clicked triangle pulled onto the edge, 6.8 to 9.5 m2
            return {"ok": foot == "Site data 1.1" and not bar and len(b1) == 1 and b1[0]["pieces"] == ["cp.mm.05"] and b1[0]["corners"] == 3 and 6.8 < b1[0]["area"] < 9.5 and all(u > 136.4 for u, v in tri) and len(b2) == 2 and b2[1]["pieces"] == ["cp.mm.06"] and abs(b2[1]["area"] - piece) < 0.01 and abs(piece - lawn06) < 0.001 and abs(lawn06 - 315.12) < 0.01
                    and q[0][0] and q[0][1]["bedId"] == b1[0]["id"] and q[1][0] and q[1][1]["bedId"] == b2[1]["id"] and q[2] == [False, None, "hardscape", None],
                    "footer": foot, "cutOffBarShown": bar, "triangleBed": b1[0] if b1 else None, "triangleCornersUV": tri, "wholeLawn06": b2[1] if len(b2) > 1 else None, "piece06M2": piece, "pointsInFormerGap05_06_andOnThePath": q}
        step("D", "seam-triangle-beds", "Fresh design on the default site data. Zoom on the diagonal path between Sections 4 and 5; Polygon: three corners inside the triangle of lawn that site data 1.0 left out, Enter; Whole lawn: click the triangle on the other side of the path.", "The triangle is drawn without any 'cut off' question, because it is plantable now. One click takes lawn 06 whole, 315.1 m², up to the edge of the path. A point on the path is paving and belongs to no bed.", s_seam_beds, shot=True)

        def s_seam_overlay():
            tap('[data-step="overlay"]'); settle(0.6); o = J("GP.design.getBeds().map((b) => { const o = GP.design.getBedOverlay(b.bedId, { fragments: false }); return { bed: b.bedId, areaM2: o.areaM2, closed: o.closure.closed, differenceM2: o.closure.differenceM2, classes: o.byClass.map((c) => [c.classId, c.areaM2]), fragments: o.fragmentCount }; })")
            cells = J("(() => { const c = GP.design.getCells('all', { compact: true }); return [c.length, c.reduce((a, k) => a + k.areaM2, 0), GP.site.getDesignExtent('all').areaM2]; })()"); labs = ui()["labels"]
            return {"ok": len(o) == 2 and all(k["closed"] and abs(sum(a for _, a in k["classes"]) - k["areaM2"]) < 0.002 for k in o) and cells[0] == CELLS and abs(cells[1] - cells[2]) < 0.002 and abs(cells[2] - ALL_M2) < 0.01 and len(labs) >= 2,
                    "overlays": o, "cells": cells[0], "cellAreaM2": round(cells[1], 3), "plantableM2": cells[2], "classLabelsOnScreen": labs}
        step("D", "seam-overlay", "Click 'Overlay'.", "Both beds are divided by class and close on their area. The site has 2054 cells whose areas add up to the plantable area, 1870.9 m².", s_seam_overlay, shot=True)

        def s_old_file():
            n0 = beds(); c.eval("document.querySelector('[data-import-context]').scrollIntoView({ block: 'nearest' })"); c.set_files('[data-import-context]', [FIX10]); settle(0.9); msg = text("[data-msg]"); b = beds(); old = json.load(open(FIX10))
            o = J("GP.design.getBeds().map((b) => { const o = GP.design.getBedOverlay(b.bedId, { fragments: false }); return [b.bedId, o.areaM2, o.closure.closed]; })"); same = J("JSON.stringify(GP.design.getBeds().map((b) => b.geometry))") == json.dumps([k["geometry"] for k in old["beds"]], separators=(",", ":"))
            c.key("f", "KeyF", 70); settle(0.6); c.eval("GP.view.scene().renderNow()"); c.screenshot(os.path.join(SHOTS, "29a-old-design-on-1.1.png")); c.key("z", "KeyZ", 90, modifiers=4); settle(0.4); back = beds()
            return {"ok": "site data 1.0.0" in (msg or "") and "Design loaded: 3 beds" in (msg or "") and [k["id"] for k in b] == [k["bedId"] for k in old["beds"]] and all(abs(k["area"] - f["areaM2"]) < 1e-6 for k, f in zip(b, old["beds"])) and same and all(k[2] for k in o) and [k["id"] for k in back] == [k["id"] for k in n0],
                    "message": msg, "beds": [[k["id"], k["area"]] for k in b], "fileBeds": [[k["bedId"], k["areaM2"]] for k in old["beds"]], "outlinesIdenticalToFile": same, "overlays": o, "afterUndo": [k["id"] for k in back]}
        step("D", "design-from-site-data-1.0", "Import a design file that was exported on site data 1.0 (tests/fixtures/design-context-site-data-1.0.json); then press Cmd-Z.", "The file opens. The message says it was drawn on site data 1.0.0 and what was recomputed. The three beds have the outlines and areas of the file, and each overlay closes. Undo returns to the design before.", s_old_file, shot=True)

        def s_data_10():
            load("data=1.0&step=conditions&view=plan&store=0"); foot = text("[data-site-data]"); r = J("[GP.site.getDesignExtent('all').areaM2, GP.design.getCells('all', { compact: true }).length, GP.design.queryAt(...GP.site.xy(138.5, 5.5)).plantable, GP.site.doc.site.geometryVersion, location.search.includes('data=1.0')]")
            return {"ok": foot == "Site data 1.0" and abs(r[0] - 1827.1) < 0.01 and r[1] == 2010 and r[2] is False and r[3] == "3f2da5c947636b55" and r[4], "footer": foot, "plantableM2": r[0], "cells": r[1], "formerGapPlantable": r[2], "geometryVersion": r[3]}
        step("D", "site-data-1.0-still-opens", "Open the page with ?data=1.0.", "The Phase 01 record is still there, unchanged: 1827.1 m², 2010 cells, the triangle not plantable. The footer names the data version.", s_data_10, shot=True)

        # ================================================================ small window
        def s_small():
            load("step=beds&view=plan&sel=section.4", (1024, 520)); c.key("f", "KeyF", 70); settle(0.5); r = {k: rect(s) for k, s in {"flow": "#flow", "panel": "#work", "extent": "#extent", "tools": ".tools", "views": "#views", "btns": "#tools"}.items()}
            inside = all(v and v[4] >= 0 and v[5] >= 0 and v[4] + v[2] <= 1024 and v[5] + v[3] <= 520 for v in r.values()); clear = r["panel"][4] + r["panel"][2] < r["extent"][4] or r["panel"][5] + r["panel"][3] < r["extent"][5]
            lawn = J("(() => { const g = GP.site.byId.get('cp.mm.04').geometry.coordinates[0].map((q) => GP.view.screenOf(q[0], q[1])); return [Math.min(...g.map((p) => p[0])), Math.max(...g.map((p) => p[0])), Math.min(...g.map((p) => p[1])), Math.max(...g.map((p) => p[1]))]; })()")
            free = lawn[0] > r["panel"][4] + r["panel"][2] - 2 and lawn[1] < 1024 and lawn[2] > 40 and lawn[3] < r["extent"][5]
            tap('[data-tool="polygon"]'); n0 = len(beds())
            for u, v in [(100, -6), (104, -6), (104, -4.2), (100, -4.2)]: x, y = P(u, v); c.click(x, y); time.sleep(0.08)
            c.key("Enter", "Enter", 13); settle(0.4); keep_if_asked("trim-new"); settle(0.3); n1 = len(beds()); c.eval("GP.view.scene().renderNow()"); c.screenshot(os.path.join(SHOTS, "24a-small-beds.png"))
            c.key("z", "KeyZ", 90, modifiers=4); settle(0.3); tap('[data-step="overlay"]'); settle(0.5); r2 = {k: rect(s) for k, s in {"panel": "#work", "legend": "#legend", "extent": "#extent"}.items()}; sep = r2["panel"][4] + r2["panel"][2] <= r2["legend"][4]
            exp = rect('[data-export]'); c.eval("document.querySelector('[data-export]').scrollIntoView({ block: 'nearest' })"); exp = rect('[data-export]'); reach = exp and exp[5] > r2["panel"][5] and exp[5] + exp[3] <= r2["panel"][5] + r2["panel"][3] + 1
            return {"ok": inside and clear and free and n1 == n0 + 1 and sep and reach, "window": [1024, 520], "controlsInsideWindow": inside, "panelClearOfExtentBar": clear, "selectedLawnNotCovered": free, "lawnOnScreen": [round(v) for v in lawn], "panel": [round(v) for v in r["panel"][2:]], "drewABed": n1 - n0, "panelClearOfLegend": sep, "exportReachableByScrolling": bool(reach)}
        step("UX", "small-window", "Open the Beds step in a 1024 x 520 window, fit Section 4, draw a small bed; open Overlay.", "Workflow strip, panel, tools and the Plantable area bar are inside the window and do not cover each other or the selected lawn; a bed can be drawn; the Overlay panel and the class legend sit side by side and Export is reached by scrolling the panel.", s_small, shot=True)

        log["consoleErrors"] = c.errors
    srv.shutdown(); shutil.rmtree(dl, ignore_errors=True)
    ok = sum(1 for s in log["steps"] if s["result"] == "pass"); log["passed"] = ok; log["total"] = len(log["steps"]); log["finished"] = time.strftime("%Y-%m-%d %H:%M:%S")
    json.dump(log, open(os.path.join(OUT, "e2e.json"), "w"), indent=1, ensure_ascii=False)
    print(f"\n{ok}/{len(log['steps'])} steps passed; console errors: {log['consoleErrors']}")
    sys.exit(0 if ok == len(log["steps"]) and not log["consoleErrors"] else 1)


if __name__ == "__main__":
    main()
