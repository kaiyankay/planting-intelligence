"""Interaction tests of the running app with real mouse, wheel and keyboard input (headless Chrome, CDP).

    .venv/bin/python tools/main_mall/e2e.py            # writes docs/main-mall/qa/e2e.json and e2e/*.png

Each step states what is done, what is expected and what was observed. The steps follow the Phase 01
gates and the ten Hairline rules as translated for this model (docs/main-mall/HAIRLINE_ADAPTATION.md).
"""
import json, os, sys, threading, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

OUT = os.environ.get("GP_QA_OUT") or os.path.join(ROOT, "docs", "main-mall", "qa"); SHOTS = os.path.join(OUT, "e2e")      # GP_QA_OUT: write a later rerun elsewhere and keep the Phase 01 record
READY = "document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'"

# a point of each candidate piece that is visible ground (nothing in front of it) and clear of the chrome
FIND = """(() => { const V = GP.view, M = GP.site, out = {}; const w = innerWidth, h = innerHeight;
  for (const c of M.candidates) { const pts = c.geometry.coordinates.flat(c.geometry.type === 'Polygon' ? 1 : 2); let b = [1e9, 1e9, -1e9, -1e9]; for (const p of pts) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); }
    for (let k = 1; k < 900 && !out[c.id]; k++) { const x = b[0] + (b[2] - b[0]) * ((k * 0.618) % 1), y = b[1] + (b[3] - b[1]) * ((k * 0.381) % 1); const cand = M.aCand.at(x, y); if (!cand || cand.id !== c.id) continue;
      if (M.proximityAt(x, y, { targets: ['path'] }).path.value < __MARGIN__) continue;
      const s = V.screenOf(x, y); if (s[0] < 30 || s[0] > w - __RIGHT__ || s[1] < 90 || s[1] > h - 90) continue; const hit = V.pickAt(s[0], s[1]); if (hit && hit.kind === 'ground' && Math.hypot(hit.x - x, hit.y - y) < 0.05) out[c.id] = { x, y, sx: s[0], sy: s[1] }; } }
  return JSON.stringify(out); })()"""


def main():
    os.makedirs(SHOTS, exist_ok=True)
    srv = serve.make(8822); threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = "http://127.0.0.1:8822/index.html"
    # GP_SITE_DATA=1.0 runs the journey on the Phase 01 data version (the page opens site data 1.1 by default since Phase 02); the steps and their assertions are the same
    DATA_Q = ("&data=" + os.environ["GP_SITE_DATA"]) if os.environ.get("GP_SITE_DATA") else ""
    # GP_SITE_QUERY: further address parameters for the rerun. Since Phase 02.1 the bar selects physical lawns; nav=sections opens the Phase 01 bar (S3 / S4 / S5) that these steps drive
    if os.environ.get("GP_SITE_QUERY"): DATA_Q += "&" + os.environ["GP_SITE_QUERY"]
    log = {"runner": "headless Chrome over CDP, ANGLE Metal; real mouse / wheel / keyboard events", "started": time.strftime("%Y-%m-%d %H:%M:%S"), "viewport": [1440, 900], "steps": []}
    with Chrome(1440, 900, 1) as c:
        J = lambda e: json.loads(c.eval(f"JSON.stringify({e})"))       # noqa: E731
        state = lambda: J("GP.view.state()")                            # noqa: E731

        def load(q="", size=(1440, 900)):
            c.resize(size[0], size[1], 1); c.goto(base + "?" + q + ("&" if q else "") + "motion=0" + DATA_Q); c.wait_for(READY, timeout=90)
            c.eval("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"); time.sleep(0.3)

        def rect(sel):
            return J(f"(() => {{ const r = document.querySelector({json.dumps(sel)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height]; }})()")

        def tap(sel):
            c.eval(f"document.querySelector({json.dumps(sel)}).scrollIntoView({{ block: 'nearest' }})")      # a person scrolls the panel to reach a row
            r = rect(sel); c.click(r[0], r[1]); time.sleep(0.15)

        def find(margin=0.6, right=40):
            return json.loads(c.eval(FIND.replace('__MARGIN__', str(margin)).replace('__RIGHT__', str(right))))

        n = [0]

        def step(gate, name, action, expected, fn, shot=False):
            n[0] += 1; e0 = len(c.errors); t = time.time(); rec = {"n": n[0], "gate": gate, "name": name, "action": action, "expected": expected}
            try:
                got = fn(); ok = bool(got.pop("ok")); rec.update(observed=got, result="pass" if ok else "FAIL")
            except Exception as e:  # noqa: BLE001
                rec.update(observed=str(e)[:600], result="FAIL")
            if shot:
                c.eval("GP.view.scene().renderNow()"); c.screenshot(os.path.join(SHOTS, f"{n[0]:02d}-{name}.png")); rec["screenshot"] = f"e2e/{n[0]:02d}-{name}.png"
            rec["seconds"] = round(time.time() - t, 2); rec["newConsoleErrors"] = c.errors[e0:]
            if rec["newConsoleErrors"]:
                rec["result"] = "FAIL"
            log["steps"].append(rec); print(f"{rec['n']:02d} {rec['result']:4} [{gate}] {name}  {'' if rec['result'] == 'pass' else json.dumps(rec['observed'])[:500]}", flush=True)

        # ------------------------------------------------------------ default state
        load()

        def s_default():
            st = state(); cam = J("GP.view.camera()")
            corners = J("(() => { const M = GP.site, V = GP.view, b = M.ctxUV; return [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([u, v]) => V.screenOf(...M.xy(u, v))); })()")
            inside = all(0 <= p[0] <= 1440 and 0 <= p[1] <= 900 for p in corners)
            return {"ok": st["view"] == "axo" and not st["env"] and st["sel"] == [] and inside and abs(cam["el"] - 38) < 0.5, "view": st["view"], "camera": cam, "siteCornersOnScreen": corners,
                    "inspectorHidden": J("document.querySelector('#inspector').hidden"), "layersHidden": J("document.querySelector('#layers').hidden")}
        step("B/D", "default-axo", "Open the app with no parameters.", "Axonometric view of the whole of Sections 3-5 with context, no analysis layer, no panel open (Hairline 05 rest, 10 quiet).", s_default, shot=True)

        def s_idle():
            a = J("GP.view.stats().frames"); time.sleep(1.6); b = J("GP.view.stats().frames")
            c.mouse("mouseMoved", 700, 500); c.mouse("mouseMoved", 720, 520); time.sleep(0.4); d = J("GP.view.stats().frames")
            return {"ok": a == b and d == b, "framesBefore": a, "framesAfter1.6sIdle": b, "framesAfterHoverOnly": d}
        step("C", "idle-does-not-render", "Leave the page alone for 1.6 s, then only move the pointer.", "No frame is drawn while nothing changes; hover updates the corner read-out without redrawing the model (Hairline 07 cost).", s_idle)

        def s_hover():
            pts = find(); p = pts["cp.mm.04"]; c.mouse("mouseMoved", p["sx"], p["sy"]); time.sleep(0.25); t1 = J("document.querySelector('#readout').textContent")
            c.mouse("mouseMoved", 5, 890); time.sleep(0.25); c.eval("document.querySelector('#c3d').dispatchEvent(new PointerEvent('pointerleave'))"); t2 = J("document.querySelector('#readout').textContent")
            return {"ok": "cp.mm.04" in t1 and " m " in t1 and t2 == "rest", "overLawn": t1, "away": t2}
        step("C", "corner-readout", "Move the pointer over the Section 4 lawn, then away.", "The corner read-out names what is under the pointer (coordinates, elevation, piece id) and says 'rest' otherwise; nothing is written into the drawing (Hairline 10).", s_hover)

        # ------------------------------------------------------------ selection
        def s_click():
            pts = find(right=380); p = pts["cp.mm.04"]; c.click(p["sx"], p["sy"]); time.sleep(0.3); st = state()
            head = J("document.querySelector('#inspector h3').textContent"); txt = J("document.querySelector('#inspector').innerText")
            return {"ok": st["sel"] == ["cp.mm.04"] and "Lawn" in head and "yes · cp.mm.04" in txt and "unknown" in txt, "clicked": p, "sel": st["sel"], "inspectorTitle": head, "extentText": J("document.querySelector('[data-extent-sum]').textContent"),
                    "inspectorRows": [r for r in txt.split("\n") if r.strip()][:14]}
        step("C", "click-one-lawn", "Real click on visible ground inside lawn piece cp.mm.04.", "That piece becomes the design extent; the inspector appears with the point's conditions; unknown soil stays unknown.", s_click, shot=True)

        def s_shift():
            pts = find(right=380); p = pts["cp.mm.06"]; c.click(p["sx"], p["sy"], shift=True); time.sleep(0.3); st = state(); t = J("document.querySelector('[data-extent-sum]').textContent")
            pressed = J("[...document.querySelectorAll('#extent [data-extent]')].map(b => [b.dataset.extent, b.getAttribute('aria-pressed')])")
            return {"ok": st["sel"] == ["cp.mm.04", "cp.mm.06"] and t.startswith("2 pieces"), "sel": st["sel"], "extentText": t, "chips": pressed}
        step("C", "shift-click-adds", "Shift-click another piece (cp.mm.06, Section 5).", "Both pieces are selected (pieces of different sections); the extent bar reports 2 pieces and their area.", s_shift, shot=True)

        def s_views_keep():
            seen = {}
            for v in ("plan", "section", "axo"):
                tap(f"#views [data-v={v}]"); time.sleep(0.25); st = state(); seen[v] = {"view": st["view"], "sel": st["sel"]}
            return {"ok": all(seen[v]["view"] == v and seen[v]["sel"] == ["cp.mm.04", "cp.mm.06"] for v in seen), "byView": seen}
        step("C", "selection-survives-views", "Click the Plan, Section and Axo tabs in turn.", "The selected ids are the same in all three views: one model, one selection.", s_views_keep)

        def s_section_chip():
            c.key("Escape"); time.sleep(0.1); tap("#extent [data-extent='section.3']"); st = state(); a = J("GP.site.getDesignExtent(GP.view.state().sel).areaM2")
            tap("#extent [data-extent='all']"); st2 = state(); a2 = J("GP.site.getDesignExtent('all').areaM2"); hs = J("GP.site.hardscape.length")
            return {"ok": st["sel"] == ["cp.mm.01", "cp.mm.02", "cp.mm.03a"] and len(st2["sel"]) == 7 and abs(a - 647.5) < 1 and abs(a2 - 1827.1) < 1, "section3": st["sel"], "section3AreaM2": a, "all": st2["sel"], "allAreaM2": a2, "hardscapeFeaturesStill": hs}
        step("C", "section-and-all-extents", "Click the S3 chip, then All.", "Section 3 = its three lawn pieces (647.5 m2); All = seven pieces (1827.1 m2). Paths and context are untouched.", s_section_chip, shot=True)

        def s_edge():
            c.eval("GP.view.set({ sel: [], inspect: null })")
            p = J("(() => { const M = GP.site, V = GP.view; for (const c of M.candidates) { const r = c.geometry.coordinates[0]; for (let i = 0; i < r.length - 1; i++) { const a = r[i], b = r[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 4) continue; const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; for (const f of [0.5, 0.3, 0.7]) for (const s of [1, -1]) { const x = a[0] + (b[0] - a[0]) * f + nx * 0.2 * s, y = a[1] + (b[1] - a[1]) * f + ny * 0.2 * s, k = M.aCand.at(x, y); if (k && k.id === c.id && !M.aHard.at(x, y)) { const q = V.screenOf(x, y), h = V.pickAt(q[0], q[1]); if (h && h.kind === 'ground' && Math.hypot(h.x - x, h.y - y) < 0.05 && q[1] > 90 && q[1] < innerHeight - 90 && q[0] > 30 && q[0] < innerWidth - 30) return { id: c.id, x, y, sx: q[0], sy: q[1], distanceToEdgeM: 0.2 }; } } } } return null; })()")
            seen = []
            for _ in range(3):
                c.click(p["sx"], p["sy"]); time.sleep(0.2); seen.append(state()["sel"])
            c.mouse("mouseMoved", p["sx"], p["sy"]); time.sleep(0.4); frames1 = J("GP.view.stats().frames"); time.sleep(0.6); frames2 = J("GP.view.stats().frames")
            return {"ok": all(s == [p["id"]] for s in seen) and frames1 == frames2, "point0.2mInsideTheEdge": p, "selectionAfterEachClick": seen, "framesWhilePointerRests": [frames1, frames2]}
        step("C", "edge-hit-is-stable", "Click three times at a point 0.2 m inside the edge of a lawn piece, with the selection highlight on, then rest the pointer there.", "The same id every time and no redraw while the pointer rests: picking tests world geometry, not what is drawn (Hairline 01 hit).", s_edge)

        def s_tree():
            c.eval("GP.view.set({ sel: [], inspect: null })")
            p = J("(() => { const V = GP.view, M = GP.site, S = V.scene(); for (const t of M.trees) { if (!t.present || !t.inContext || t.heightM.value == null) continue; const h = S.treeHead.get(t.id); if (!h) continue; const q = S.project(h.x, h.y, h.z - t.heightM.value * 0.3); if (q[0] < 60 || q[0] > innerWidth - 380 || q[1] < 100 || q[1] > innerHeight - 100) continue; const hit = V.pickAt(q[0], q[1]); if (hit && hit.kind === 'tree' && hit.id === t.id) return { id: t.id, sx: q[0], sy: q[1], taxon: t.taxon }; } return null; })()")
            c.click(p["sx"], p["sy"]); time.sleep(0.3); st = state(); txt = J("document.querySelector('#inspector').innerText")
            return {"ok": st["inspect"]["id"] == p["id"] and (p["taxon"] or "Tree") in txt and "Root zone" in txt and st["sel"] == [], "tree": p, "inspect": st["inspect"], "rows": [r for r in txt.split("\n") if r.strip()][:10]}
        step("C", "click-a-tree", "Real click on a tree crown.", "The inspector shows that tree's record with the evidence status of each value; the root zone is unknown; no extent is selected.", s_tree, shot=True)

        # ------------------------------------------------------------ camera
        def anchors():
            return J("(() => { const V = GP.view, M = GP.site; const pts = [M.byId.get('tree.2017').geometry.coordinates, M.xy(60, 0), M.xy(150, -20), M.xy(10, 30)]; return pts.map(([x, y]) => { const s = V.screenOf(x, y), g = V.groundAt(s[0], s[1]); return { x, y, sx: s[0], sy: s[1], err: g ? Math.hypot(g.x - x, g.y - y) : null }; }); })()")

        def s_rotate():
            c.eval("GP.view.set({ inspect: null, sel: ['cp.mm.03a', 'cp.mm.05'] })"); a0 = anchors(); cam0 = J("GP.view.camera()")
            c.drag(720, 520, 1060, 520, steps=24); time.sleep(0.3); cam1 = J("GP.view.camera()"); a1 = anchors(); st = state()
            daz = (cam1["az"] - cam0["az"] + 540) % 360 - 180
            moved = max(abs(p["sx"] - q["sx"]) + abs(p["sy"] - q["sy"]) for p, q in zip(a0, a1))
            return {"ok": abs(daz) > 60 and all(p["err"] is not None and p["err"] < 0.05 for p in a0 + a1) and moved > 100 and st["sel"] == ["cp.mm.03a", "cp.mm.05"],
                    "azimuthBefore": round(cam0["az"], 1), "azimuthAfter": round(cam1["az"], 1), "maxGroundErrorM": max(p["err"] for p in a0 + a1), "screenShiftPx": round(moved), "selAfter": st["sel"]}
        step("B/C", "rotate-keeps-world-anchors", "Drag with the left button 340 px across the model.", "The model orbits (more than 60 degrees); a tree base and three ground points still map back to the same world coordinates within 5 cm; the selection is unchanged (Hairline 06, 08).", s_rotate, shot=True)

        def s_zoom_pan():
            cam0 = J("GP.view.camera()"); c.wheel(720, 450, -480); time.sleep(0.3); cam1 = J("GP.view.camera()"); g = J("GP.view.groundAt(720, 450)")
            c.drag(720, 450, 600, 380, steps=10, button="right"); time.sleep(0.3); cam2 = J("GP.view.camera()"); a = anchors()
            return {"ok": cam1["zoom"] > cam0["zoom"] * 1.2 and abs(cam1["az"] - cam0["az"]) < 0.01 and (abs(cam2["x"] - cam1["x"]) + abs(cam2["y"] - cam1["y"])) > 3 and all(p["err"] is None or p["err"] < 0.05 for p in a),
                    "zoom": [round(cam0["zoom"], 2), round(cam1["zoom"], 2)], "targetMovedM": round(abs(cam2["x"] - cam1["x"]) + abs(cam2["y"] - cam1["y"]), 1), "groundUnderCursorAfterZoom": g}
        step("B", "zoom-and-pan", "Wheel in at the centre, then drag with the right button.", "Zoom changes without rotation, panning moves the target, world anchors still resolve.", s_zoom_pan, shot=True)

        def s_fit_reset():
            tap("#btnFit"); time.sleep(0.2); cam = J("GP.view.camera()"); pts = J("(() => { const M = GP.site, V = GP.view; return GP.site.getDesignExtent(GP.view.state().sel).geometry.coordinates.flat(2).map(p => V.screenOf(p[0], p[1])); })()")
            inside = all(100 <= p[0] <= 1340 and 100 <= p[1] <= 800 for p in pts)
            tap("#btnReset"); time.sleep(0.2); st = state(); cam2 = J("GP.view.camera()")
            return {"ok": inside and st["sel"] == [] and not st["env"] and abs(cam2["az"] - 292) < 0.5 and abs(cam2["el"] - 38) < 0.5, "fitZoom": round(cam["zoom"], 2), "selectionInsideViewportAfterFit": inside, "afterReset": {"sel": st["sel"], "env": st["env"], "az": round(cam2["az"], 1), "el": round(cam2["el"], 1)}}
        step("C", "fit-selection-and-reset", "Press Fit with two pieces selected, then Reset.", "Fit frames the selection keeping the viewing angle; Reset returns to the existing site: default camera, default layers, nothing selected (Hairline 03 reach).", s_fit_reset)

        # ------------------------------------------------------------ layers
        def s_layers():
            probe = "JSON.stringify([GP.site.querySiteAt(14.9, -0.6, { day: 'winter-solstice' }), GP.site.querySiteAt(60, 20, { day: 'summer-solstice' }).sunExposure, Array.from(GP.site.sunPlane('autumn-equinox', 'seasonal')).reduce((a, b) => (a * 31 + b) % 1000003, 7)])"
            before = c.eval(probe); tap("#btnLayers"); time.sleep(0.15); open_ = J("!document.querySelector('#layers').hidden")
            tap("#layers [data-base=buildings]"); tap("#layers [data-base=existingTrees]"); time.sleep(0.2); vis = J("[GP.view.scene().vis.buildings, GP.view.scene().vis.existingTrees, GP.view.scene().layers.buildings.visible]"); after = c.eval(probe)
            c.eval("GP.view.scene().renderNow()"); c.screenshot(os.path.join(SHOTS, "layers-buildings-trees-off.png"))
            tap("#layers [data-base=buildings]"); tap("#layers [data-base=existingTrees]")
            return {"ok": open_ and vis == [False, False, False] and before == after, "panelOpen": open_, "sceneVisibility": vis, "sunAndQueryDataIdentical": before == after, "probeBytes": len(before)}
        step("C", "hiding-buildings-does-not-change-sun", "Open Layers with a real click and switch Buildings and Existing trees off.", "They disappear from the drawing; the sun planes and a full point query are byte-identical before and after: display never feeds analysis.", s_layers)

        def s_env():
            tap("#layers [data-env=sunExposure]"); time.sleep(0.3); st = state(); lg = J("[...document.querySelectorAll('#legend .lg')].map(e => e.dataset.legend)")
            r = rect("#layers [data-opacity=sunExposure]"); c.click(r[0] - r[2] / 2 + r[2] * 0.25, r[1]); time.sleep(0.2); op = state()["env"]["sunExposure"]["opacity"]
            tap("#layers [data-env=slope]"); tap("#layers [data-env=soilPH]"); time.sleep(0.3); st2 = state(); lg2 = J("[...document.querySelectorAll('#legend .lg')].map(e => e.dataset.legend)"); unk = J("document.querySelector('#legend [data-legend=soilPH]').innerText")
            c.eval("GP.view.scene().renderNow()"); c.screenshot(os.path.join(SHOTS, "three-layers.png"))
            v = J("GP.site.querySiteAt(14.9, -0.6).soilPH")
            roles = J("Object.fromEntries([...document.querySelectorAll('#legend .lg[data-role]')].map(e => [e.dataset.legend, e.dataset.role]))"); disp = J("GP.view.display()")
            return {"ok": list(st["env"]) == ["sunExposure"] and lg == ["scope", "sunExposure"] and op < 0.6 and sorted(st2["env"]) == ["slope", "soilPH", "sunExposure"] and lg2 == ["scope", "slope", "sunExposure", "soilPH"] and "unknown" in unk.lower() and v["value"] is None
                          and roles == {"slope": "fill", "sunExposure": "lines"} and disp["top"] == "slope" and disp["scope"]["mode"] == "plantable",
                    "afterFirst": {"env": st["env"], "legends": lg}, "opacityAfterSliderClick": op, "afterThree": {"env": st2["env"], "legends": lg2, "roles": roles}, "soilLegend": unk, "soilPHValueStill": v}
        step("C", "layers-on-opacity-multi", "Tick Sun exposure, click its opacity slider at one quarter, then tick Slope and Soil pH.", "Each layer has its own legend with unit and status; opacity changes; three layers are shown together without mixing colours: the last field layer is filled, the other is drawn as class-limit lines; Soil pH is a hatch marked unknown and its value stays null.", s_env)

        def s_solo_reset():
            tap("#layers [data-solo=sunExposure]"); time.sleep(0.3); st = state(); fills = J("GP.view.scene().vis.baseFills")
            c.eval("GP.view.scene().renderNow()"); c.screenshot(os.path.join(SHOTS, "sun-alone.png"))
            hidden = J("(() => { const s = GP.view.scene(); return ['buildings', 'hardscape', 'softscape', 'existingTrees', 'candidatePlantable'].map(k => s.layers[k].visible); })()"); base = st["base"]
            c.eval("document.querySelector('#layers').scrollTop = 0")
            r = J("(() => { const b = [...document.querySelectorAll('#layers .link')].find(e => e.textContent === 'reset').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()"); c.click(r[0], r[1]); time.sleep(0.3); st2 = state()
            return {"ok": st["solo"] == "sunExposure" and list(st["env"]) == ["sunExposure"] and fills is False and hidden == [False] * 5 and base["buildings"] is True and not st2["env"] and st2["solo"] is None and J("GP.view.scene().vis.baseFills") is True and J("GP.view.scene().layers.buildings.visible") is True,
                    "solo": {"solo": st["solo"], "env": list(st["env"]), "baseFills": fills, "siteLayersVisible": hidden, "baseChoiceKept": base["buildings"]}, "afterReset": {"env": st2["env"], "solo": st2["solo"]}}
        step("C", "show-alone-and-back", "Click 'show alone' on Sun exposure, then 'reset'.", "Only that layer: no site linework, no massing, no trees (the user's layer choices are kept for later); one click returns to the existing site with no analysis layer.", s_solo_reset)

        def s_sun_select():
            c.eval("GP.view.set({ env: { sunExposure: { opacity: 0.9 } }, layersOpen: true })"); time.sleep(0.2)
            c.eval("(() => { const s = document.querySelector('#layers [data-sel=day]'); s.value = 'winter-solstice'; s.dispatchEvent(new Event('change', { bubbles: true })); })()"); time.sleep(0.2)
            t = J("document.querySelector('#legend [data-legend=sunExposure]').innerText"); st = state(); c.eval("GP.view.set({ env: {}, layersOpen: false })")
            return {"ok": st["day"] == "winter-solstice" and "Dec 21" in t and "08:50" in t, "day": st["day"], "legend": t}
        step("C", "sun-day-is-explicit", "Choose 21 December in the Sun exposure layer.", "The legend names the date, the canopy assumption, the counted time window and the resolution.", s_sun_select)

        # ------------------------------------------------------------ plan and section
        def s_plan():
            tap("#views [data-v=plan]"); time.sleep(0.3); cam = J("GP.view.camera()"); a = anchors(); mall = J("(GP.site.doc.georef.mallAxis.bearingGridDeg + 270) % 360")
            c.drag(700, 500, 760, 540, steps=8); time.sleep(0.2); cam2 = J("GP.view.camera()")
            pts = find(); p = pts["cp.mm.02"]; c.click(p["sx"], p["sy"]); time.sleep(0.2); st = state()
            ends = J("(() => { const M = GP.site, V = GP.view, b = M.ctxUV; return [V.screenOf(...M.xy(b[0], 0)), V.screenOf(...M.xy(b[2], 0))]; })()")      # Agricultural Road end, fountain end
            return {"ok": abs(cam["el"] - 90) < 0.1 and abs(cam["az"] - mall) < 0.1 and abs(cam2["el"] - 90) < 0.1 and abs(cam2["az"] - mall) < 0.1 and all(q["err"] < 0.05 for q in a) and st["sel"] == ["cp.mm.02"]
                          and ends[1][0] - ends[0][0] > 600 and abs(ends[1][1] - ends[0][1]) < 2 and st["planNorth"] is False,
                    "camera": {"az": round(cam["az"], 2), "el": round(cam["el"], 2)}, "mallAzimuth": round(mall, 2), "afterLeftDrag": {"az": round(cam2["az"], 2), "el": round(cam2["el"], 2)}, "maxGroundErrorM": max(q["err"] for q in a), "sel": st["sel"], "mallAxisOnScreen": ends}
        step("B/C", "plan-is-true-top-view", "Switch to Plan, drag with the left button, click lawn piece cp.mm.02.", "Straight-down orthographic view, mall aligned by default: the long axis is horizontal with Agricultural Road on the left and the fountain end on the right; dragging pans and never tilts; the same world coordinates and ids as in Axo.", s_plan, shot=True)

        def s_orient():
            q0 = c.eval("JSON.stringify([GP.site.querySiteAt(14.9, -0.6), GP.site.sunHours(14.9, -0.6, 'summer-solstice', 'seasonal'), GP.site.doc.georef.mallAxis])"); sel0 = state()["sel"]
            needle = lambda: J("(() => { const m = /rotate\\(([-0-9.]+)\\)/.exec(document.querySelector('#northNeedle').getAttribute('transform')); return +m[1]; })()")   # noqa: E731
            n0 = needle(); tap("#orient [data-orient=north]"); time.sleep(0.3); cam = J("GP.view.camera()"); n1 = needle(); url1 = J("location.search"); st1 = state(); a1 = anchors()
            pts = find(); p = pts["cp.mm.05"]; c.click(p["sx"], p["sy"]); time.sleep(0.2); sel1 = state()["sel"]
            tap("#orient [data-orient=mall]"); time.sleep(0.3); cam2 = J("GP.view.camera()"); n2 = needle(); url2 = J("location.search"); a2 = anchors()
            q1 = c.eval("JSON.stringify([GP.site.querySiteAt(14.9, -0.6), GP.site.sunHours(14.9, -0.6, 'summer-solstice', 'seasonal'), GP.site.doc.georef.mallAxis])")
            mall = J("(GP.site.doc.georef.mallAxis.bearingGridDeg + 270) % 360")
            return {"ok": abs(cam["az"]) < 0.1 and st1["planNorth"] is True and "north=up" in url1 and abs(n1) < 0.1 and sel1 == ["cp.mm.05"] and abs(cam2["az"] - mall) < 0.1 and "north=" not in url2 and abs(n2 + mall) < 0.1 and abs(n0 + mall) < 0.1
                          and q0 == q1 and all(q["err"] < 0.05 for q in a1 + a2),
                    "selectionBefore": sel0, "northUp": {"az": round(cam["az"], 2), "needleDeg": n1, "url": url1, "clickSelects": sel1}, "mallAligned": {"az": round(cam2["az"], 2), "needleDeg": n2, "url": url2}, "queryAndSunIdentical": q0 == q1, "maxGroundErrorM": max(q["err"] for q in a1 + a2)}
        step("B/C", "plan-orientation-is-camera-only", "In Plan click 'North up', click lawn piece cp.mm.05, then click 'Mall aligned'.", "A visible control switches the orientation; the north arrow turns with the camera, the address records it, a click still selects the piece under the pointer, and a point query, its sun hours and the mall axis are identical before and after: only the camera turns.", s_orient, shot=True)

        def s_scope():
            c.eval("GP.view.set({ env: { slope: { opacity: 0.85 } }, sel: [], inspect: null, layersOpen: true })"); time.sleep(0.4)
            probe = "JSON.stringify([GP.site.querySiteAt(14.9, -0.6), GP.site.querySiteAt(25.78, -20.95), GP.site.summarize(['cp.mm.04']), Array.from(GP.site.field('slope', {}).values).reduce((a, b) => (a * 31 + (Number.isNaN(b) ? 7 : Math.round(b * 1000))) % 1000003, 7), Array.from(GP.site.sunPlane('summer-solstice', 'seasonal')).reduce((a, b) => (a * 31 + b) % 1000003, 7)])"
            alpha = "(() => { const s = GP.view.scene(), M = GP.site, g = s.oCanvas.getContext('2d'), at = (x, y) => { const [u, v] = M.uv(x, y), b = s.uvBox; return g.getImageData(Math.floor((u - b[0]) * s.ok), Math.floor((b[3] - v) * s.ok), 1, 1).data[3]; }; return { inPiece04: at(14.9, -0.6), inPiece01: at(...(() => { const r = M.byId.get('cp.mm.01').geometry.coordinates[0]; let x = 0, y = 0; for (const p of r.slice(0, -1)) { x += p[0]; y += p[1]; } return [x / (r.length - 1), y / (r.length - 1)]; })()), onPath: at(25.78, -20.95) }; })()"
            p0 = c.eval(probe); out = {}
            for mode in ("site", "plantable", "selected"):
                tap(f"#layers [data-scope={mode}]"); time.sleep(0.35); d = J("GP.view.display().scope"); out[mode] = {"scope": {k: d[k] for k in ("mode", "requested", "fallback")}, "areaM2": round(d["areaM2"], 1), "alpha": J(alpha), "url": J("location.search"), "warn": J("!!document.querySelector('#legend .warn')")}
            tap("#extent [data-extent='section.4']"); time.sleep(0.35); d = J("GP.view.display().scope"); out["selectedS4"] = {"scope": {k: d[k] for k in ("mode", "requested", "fallback", "ids")}, "areaM2": round(d["areaM2"], 1), "alpha": J(alpha), "warn": J("!!document.querySelector('#legend .warn')")}
            p1 = c.eval(probe); c.eval("GP.view.scene().renderNow()")
            ok = (out["site"]["alpha"]["onPath"] > 0 and out["site"]["alpha"]["inPiece04"] > 0 and out["plantable"]["alpha"] == {"inPiece04": out["site"]["alpha"]["inPiece04"], "inPiece01": out["site"]["alpha"]["inPiece01"], "onPath": 0}
                  and out["selected"]["scope"] == {"mode": "plantable", "requested": "selected", "fallback": True} and out["selected"]["warn"] is True and out["selected"]["alpha"]["onPath"] == 0 and out["selected"]["alpha"]["inPiece01"] > 0
                  and out["selectedS4"]["scope"]["mode"] == "selected" and out["selectedS4"]["scope"]["fallback"] is False and out["selectedS4"]["alpha"]["inPiece04"] > 0 and out["selectedS4"]["alpha"]["inPiece01"] == 0 and out["selectedS4"]["warn"] is False
                  and "scope=site" in out["site"]["url"] and "scope=" not in out["plantable"]["url"] and abs(out["plantable"]["areaM2"] - 1827.1) < 0.2 and abs(out["selectedS4"]["areaM2"] - 882.7) < 0.2 and p0 == p1)
            return {"ok": ok, **out, "queriesFieldAndSunIdentical": p0 == p1}
        step("C", "analysis-scope-is-a-display-mask", "With Slope on, click Site, Plantable and Selected in the Layers panel (nothing selected), then click S4.", "Entire site draws everywhere outside buildings; Plantable areas (the default) draws only inside the candidate mask; Selected with nothing selected falls back to the plantable areas and says so; after S4 only Section 4 is drawn. Two point queries, a region summary, the slope field and the sun plane are byte-identical throughout.", s_scope, shot=True)

        def s_classes():
            c.eval("GP.view.set({ scope: 'site', sel: [], inspect: null, env: { sunExposure: { opacity: 1 } }, day: 'winter-solstice', layersOpen: false })"); time.sleep(0.4)
            r = json.loads(c.eval("(async () => { const A = await import('./src/site/analysis.js'), M = GP.site, s = GP.view.scene(), g = s.oCanvas.getContext('2d'), L = A.displayLattice(M, 'sunExposure', { day: 'winter-solstice', variant: 'seasonal' }), C = A.classesFor('sunExposure'); const rows = [], pts = [[14.9, -0.6], [60, 20], [-30, 60], [25.78, -20.95], [40, -60], [-10, -29]]; find0: for (let j = 2; j < L.nv - 2; j++) for (let i = 2; i < L.nu - 2; i++) { let z = true; for (let b = -1; b <= 1 && z; b++) for (let a = -1; a <= 1; a++) if (L.values[(j + b) * L.nu + i + a] !== 0) { z = false; break; } if (z) { pts.push(M.xy(L.u0 + (i + 0.5) * L.cellM, L.v0 + (j + 0.5) * L.cellM)); break find0; } } for (const [x, y] of pts) { const [u, v] = M.uv(x, y), b = s.uvBox, px = Math.floor((u - b[0]) * s.ok), py = Math.floor((b[3] - v) * s.ok), d = g.getImageData(px, py, 1, 1).data, val = A.latticeAt(L, b[0] + (px + 0.5) / s.ok, b[3] - (py + 0.5) / s.ok), ci = A.classIndex(val, C); rows.push({ value: Number.isNaN(val) ? null : +val.toFixed(2), queried: M.sunHours(x, y, 'winter-solstice', 'seasonal'), cls: ci < 0 ? 'no value' : C.classes[ci].label, painted: '#' + [0, 1, 2].map(k => d[k].toString(16).padStart(2, '0')).join(''), expected: (ci < 0 ? A.NODATA_FILL : C.classes[ci].color).toLowerCase() }); } const lg = [...document.querySelectorAll('#legend [data-legend=sunExposure] ul.sw li')].map(e => [e.textContent, getComputedStyle(e.querySelector('i')).backgroundColor]); return JSON.stringify({ rows, legend: lg, classes: C.classes.map(c => [c.label, c.color]) }); })()"))
            hexrgb = lambda h: "rgb(%d, %d, %d)" % (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16))   # noqa: E731
            same = all(a["painted"] == a["expected"] for a in r["rows"]); leg = [[lab, col] for lab, col in r["legend"][:len(r["classes"])]] == [[lab, hexrgb(col)] for lab, col in r["classes"]]
            kinds = {a["cls"] for a in r["rows"]}; txt = J("document.querySelector('#legend [data-legend=sunExposure]').innerText")
            c.eval("GP.view.set({ env: {}, scope: 'plantable', day: 'summer-solstice' })")
            return {"ok": same and leg and "no value" in kinds and any(k.startswith("0 h") for k in kinds) and len(kinds) >= 3 and "Not a shadow at one moment" in txt and r["legend"][-1][0].startswith("no value"),
                    "paintedEqualsClassOfValue": same, "legendEqualsClasses": leg, "samples": r["rows"], "legend": r["legend"]}
        step("C", "classes-on-the-drawing-match-the-legend", "Show Sun exposure for 21 December over the entire site and read seven pixels of the drawing, one of them in a place with no direct sun that day.", "Each pixel has exactly the colour of the class its value falls in; the legend lists the same classes with the same colours; 0 h of sun and 'no value under a building' are two different entries; the legend says the hours are summed over the day.", s_classes, shot=True)

        def s_elev():
            c.eval("GP.view.set({ scope: 'plantable', sel: [], inspect: null, env: { elevation: { opacity: 0.85 } } })"); time.sleep(0.5)
            r = J("(() => { const M = GP.site, d = GP.view.display().layers.elevation, lev = [...document.querySelectorAll('.lab.lev')].map(e => e.textContent), spot = [...document.querySelectorAll('.lab.spot')].map(e => +e.textContent.replace('+', '')); const z = M.candidates.map(c => { const r = c.geometry.type === 'Polygon' ? c.geometry.coordinates[0] : c.geometry.coordinates[0][0]; let x = 0, y = 0; for (const p of r.slice(0, -1)) { x += p[0]; y += p[1]; } x /= r.length - 1; y /= r.length - 1; return M.aCand.at(x, y) ? +M.sampleZ(x, y).toFixed(2) : null; }).filter(v => v !== null); return { breaks: d.breaks, cellM: d.cellM, levelLabels: lev, spotLabels: spot, queried: z, baseContoursVisible: GP.view.scene().layers.contours.visible, analysisLineObjects: GP.view.scene().layers.analysis.children.length, datum: M.doc.terrain.verticalDatum, legend: document.querySelector('#legend [data-legend=elevation]').innerText }; })()")
            steps = {round(b - a, 3) for a, b in zip(r["breaks"], r["breaks"][1:])}
            ok = steps == {0.5} and r["cellM"] == 0.5 and len(r["levelLabels"]) >= 2 and all(v.isdigit() for v in r["levelLabels"]) and sorted(r["spotLabels"]) == sorted(r["queried"]) and r["baseContoursVisible"] is False and r["analysisLineObjects"] == 2 and r["datum"] in r["legend"] and "0.5 m" in r["legend"]
            c.eval("GP.view.set({ env: {} })"); time.sleep(0.2)
            return {"ok": ok and J("GP.view.scene().layers.contours.visible") is True and J("GP.view.scene().layers.analysis.children.length") == 0, **{k: r[k] for k in ("cellM", "levelLabels", "spotLabels", "queried", "analysisLineObjects")}, "bandStepsM": sorted(steps)}
        step("C", "elevation-contours-and-spot-levels", "Tick Elevation.", "Bands and contours every 0.5 m from the same grid, heavier lines every metre with their level written on them; each spot level on a lawn equals the terrain query at that point; the legend names the datum; switching the layer off removes the lines and returns the base contours.", s_elev, shot=True)

        def s_focus():
            c.eval("GP.view.setView('axo'); GP.view.set({ layersOpen: true, env: {}, sel: [], inspect: null })"); time.sleep(0.6)
            look = "(() => { const s = GP.view.scene(); let cand = null, bld = null; s.scene.traverse(o => { if (o.userData && o.userData.style === 'candidate') cand = [o.material.linewidth, '#' + o.material.color.getHexString()]; if (o.userData && o.userData.style === 'bldMain') bld = [o.material.linewidth, '#' + o.material.color.getHexString()]; }); return { candidateLine: cand, buildingLine: bld, candidateFill: s.fills.candidate, area: GP.site.getDesignExtent('all').areaM2, pieces: GP.site.candidates.map(c => JSON.stringify(c.geometry)).join('').length }; })()"
            a = J(look); tap("#layers [data-focus=site]"); time.sleep(0.3); b = J(look); url = J("location.search"); c.eval("GP.view.scene().renderNow()"); c.screenshot(os.path.join(SHOTS, "focus-existing-site.png"))
            tap("#layers [data-focus=planting]"); time.sleep(0.3); d = J(look); c.eval("GP.view.set({ layersOpen: false })")
            return {"ok": a == d and a["candidateLine"][0] > b["candidateLine"][0] and a["buildingLine"][0] < b["buildingLine"][0] and a["candidateFill"] != b["candidateFill"] and a["area"] == b["area"] and a["pieces"] == b["pieces"] and "focus=site" in url,
                    "plantingFocus": a, "existingSite": b, "url": url}
        step("B", "planting-focus-and-existing-site", "In Axo switch the emphasis to 'Existing site' and back to 'Planting focus'.", "Planting focus (default) draws the plantable area with a stronger fill and edge and lightens massing and trees; Existing site is the earlier drawing; the candidate geometry and its area are identical in both: only weights and tones change.", s_focus, shot=True)

        def s_section():
            c.eval("GP.view.set({ sel: ['cp.mm.02'] })"); time.sleep(0.2)
            tap("#views [data-v=section]"); time.sleep(0.4); s0 = J("GP.view.section()"); st0 = state()
            h = J("[...document.querySelectorAll('#handles .handle')].map(e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })")
            c.drag(h[1][0], h[1][1], h[1][0] - 120, h[1][1] + 40, steps=14); time.sleep(0.4); s1 = J("GP.view.section()"); st1 = state()
            kinds0 = [r["kind"] for r in s0["runs"]]; kinds1 = [r["kind"] for r in s1["runs"]]
            svgn = J("document.querySelectorAll('#sectionSvg *').length")
            return {"ok": st0["sel"] == ["cp.mm.02"] and "candidate" in kinds0 and "building" in kinds0 and abs(s1["lengthM"] - s0["lengthM"]) > 3 and abs(s1["bearingDeg"] - s0["bearingDeg"]) > 3 and st1["cutPreset"] is None and svgn > 40 and s0["ve"] == 1,
                    "presetCut": {"lengthM": round(s0["lengthM"], 1), "bearingDeg": round(s0["bearingDeg"], 1), "runs": kinds0, "treesProjected": s0["trees"]}, "afterDraggingAprime": {"lengthM": round(s1["lengthM"], 1), "bearingDeg": round(s1["bearingDeg"], 1), "runs": kinds1}, "svgNodes": svgn}
        step("B/C", "section-follows-the-cut", "Switch to Section and drag the A' handle 120 px in the plan with the mouse.", "The section is redrawn from the model along the new line: other length and bearing, real ground profile, cut and projected objects; vertical scale 1:1.", s_section, shot=True)

        def s_section_presets():
            tap("#sectionBar [data-cut=long]"); time.sleep(0.3); s = J("GP.view.section()"); z = J("(() => { const P = GP.site.profile(...GP.view.state().cut); return [P.points[0].z, P.points.at(-1).z, P.datum, P.subsurface.status]; })()")
            tap("#sectionBar [data-ve]"); time.sleep(0.2); ve = J("GP.view.section().ve"); label = J("document.querySelector('#sectionSvg').textContent.includes('display only')"); tap("#sectionBar [data-ve]")
            r = rect("#sectionSvg"); c.mouse("mouseMoved", r[0], r[1]); time.sleep(0.2); ro = J("document.querySelector('#sectionRead').textContent")
            return {"ok": abs(s["lengthM"] - 228) < 1 and z[1] - z[0] > 1.5 and z[2] == "CGVD2013" and z[3] == "unknown" and ve == 5 and label and " m from A" in ro, "longCut": {"lengthM": s["lengthM"], "groundAtA": z[0], "groundAtAprime": z[1], "datum": z[2], "subsurface": z[3]}, "exaggerationToggle": {"ve": ve, "labelledDisplayOnly": label}, "readout": ro}
        step("B/C", "long-section-and-readout", "Choose 'Along the mall', toggle the vertical exaggeration, move the pointer over the drawing.", "228 m cut along the axis with the real rise towards University Boulevard; the exaggeration is labelled display only; the read-out gives distance, elevation and surface; below ground nothing is invented.", s_section_presets, shot=True)

        def s_fast():
            for v in ("axo", "plan", "section", "axo", "plan"):
                r = rect(f"#views [data-v={v}]"); c.click(r[0], r[1])
            time.sleep(0.5); st = state(); c.key("1"); time.sleep(0.2); st2 = state(); c.key("Escape"); c.key("Escape"); time.sleep(0.1)
            return {"ok": st["view"] == "plan" and st2["view"] == "axo", "afterFiveFastClicks": st["view"], "afterKey1": st2["view"]}
        step("C", "fast-switching-does-not-queue", "Click five view tabs as fast as possible, then press 1.", "The app ends in the last requested view with no error; keyboard shortcuts work (Hairline 08 clock).", s_fast)

        # ------------------------------------------------------------ motion, reach, performance
        def s_motion():
            c.goto(base + DATA_Q.replace("&", "?", 1)); c.wait_for(READY, timeout=90); time.sleep(0.4); tap("#views [data-v=plan]"); time.sleep(0.12); mid = J("GP.view.camera().el"); time.sleep(0.9); end = J("GP.view.camera().el")
            f1 = J("GP.view.stats().frames"); time.sleep(1.0); f2 = J("GP.view.stats().frames")
            tap("#views [data-v=axo]"); time.sleep(0.1); c.drag(700, 500, 760, 500, steps=4); time.sleep(0.7); cam = J("GP.view.camera()")
            return {"ok": 38 < mid < 90 and abs(end - 90) < 0.1 and f1 == f2 and cam["el"] < 89, "elevationMidTransition": round(mid, 1), "elevationAtEnd": round(end, 1), "framesAfterTransition": [f1, f2], "interruptedByDrag": {"el": round(cam["el"], 1)}}
        step("C", "view-change-eases-then-stops", "With motion enabled, switch to Plan; later start a switch and grab the model during it.", "A short ease between views that lands exactly and then stops rendering; a drag interrupts it at once.", s_motion)

        def s_reach():
            out = {}
            for w, h in ((1440, 900), (1024, 640), (390, 780)):
                load(size=(w, h)); res = {}
                for v in ("axo", "plan"):
                    c.eval(f"GP.view.set({{ view: '{v}' }}); GP.view.home()")
                    pts = J("(() => { const M = GP.site, V = GP.view, b = M.ctxUV; return [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([u, v]) => V.screenOf(...M.xy(u, v))); })()")
                    res[v] = all(-1 <= p[0] <= w + 1 and -1 <= p[1] <= h + 1 for p in pts)
                ov = J("(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const a = r('#views'), b = r('#tools'), t = r('#title'); const hit = (p, q) => !(p.right <= q.left || q.right <= p.left || p.bottom <= q.top || q.bottom <= p.top); return [hit(a, b), hit(a, t), hit(b, t), document.documentElement.scrollWidth <= innerWidth]; })()")
                res["chromeOverlap"] = ov[:3]; res["noHorizontalScroll"] = ov[3]; out[f"{w}x{h}"] = res
            c.screenshot(os.path.join(SHOTS, "narrow-plan.png"))
            return {"ok": all(r["axo"] and r["plan"] and not any(r["chromeOverlap"]) and r["noHorizontalScroll"] for r in out.values()), "bySize": out}
        step("B/D", "whole-site-fits-at-three-sizes", "Load at 1440x900, 1024x640 and 390x780 and go to the home camera in Axo and Plan.", "All four corners of the model are inside the canvas, the controls do not overlap, no horizontal scroll (Hairline 03 reach).", s_reach)

        def s_perf():
            load()
            r = J("(() => { const V = GP.view, S = V.scene(), gl = S.renderer.getContext(), c0 = V.camera(), t = []; for (let i = 0; i < 120; i++) { const a = performance.now(); S.setCamera({ ...c0, az: c0.az + i * 3 }); S.renderNow(); gl.finish(); t.push(performance.now() - a); } S.setCamera(c0); S.renderNow(); t.sort((a, b) => a - b); return { medianMs: t[60], p95Ms: t[114], maxMs: t[119], stats: V.stats(), renderer: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info') ? gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL : gl.RENDERER) }; })()")
            t0 = time.time(); c.eval("GP.site._fc = null; GP.site.field('proximity', { target: 'path' }); GP.site.field('slope', {}); GP.site.field('elevation', {})"); r["analysisLatticesBuildSeconds"] = round(time.time() - t0, 2)
            return {"ok": r["medianMs"] < 50, **r}
        step("D", "frame-time-while-orbiting", "Render 120 frames orbiting the full model, forcing the GPU to finish each one; build the proximity, slope and elevation lattices.", "Reported as measured on this machine (not a promise for other hardware).", s_perf)

        log["consoleErrors"] = list(c.errors)
    srv.shutdown()
    ok = sum(1 for s in log["steps"] if s["result"] == "pass"); log["ok"] = ok; log["total"] = len(log["steps"])
    json.dump(log, open(os.path.join(OUT, "e2e.json"), "w"), indent=1)
    print(f"\n{ok}/{len(log['steps'])} steps passed; console errors: {log['consoleErrors']}")
    sys.exit(0 if ok == len(log["steps"]) and not log["consoleErrors"] else 1)


if __name__ == "__main__":
    main()
