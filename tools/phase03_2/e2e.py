"""Phase 03.2 · acceptance run of "Intention & Mix" in the REAL workspace page (headless Chrome, 127.0.0.1 only).

    .venv/bin/python tools/phase03_2/e2e.py            # every journey
    GP_ONLY=2 .venv/bin/python tools/phase03_2/e2e.py  # one journey (1 no beds · 2 main path · 3 two visits · 4 window sizes · 5 prepared model loop with a scripted fixture · 6 tree crowns · 7 arrangement)

The steps are in tools/phase03_2/acceptance.js and act through the page: clicks on real controls, typed input, the real R1
engine behind them, the real Main Mall site data with the three sample beds of the demo design. Where a step needs
proposals it uses the listed OFFLINE DEMO inputs (?demo=fixtures): hand-written test input, NOT a live model.

Writes  docs/phase-03-2/qa-local/e2e.json + pictures   the full record; LOCAL ONLY (git-ignored): evidence and pictures show
                                                        values of the private knowledge layers
        docs/phase-03-2/qa/e2e_summary.json            ids, titles and pass / fail only; safe to track
No model is called; the last step of journey 2 reads the page's own network record and request counters.

    GP_LAYERS=public .venv/bin/python tools/phase03_2/e2e.py   # the same steps on the tracked public seed alone (?layers=public)
writes docs/phase-03-2/qa/e2e_public_summary.json and docs/phase-03-2/qa-local/e2e_public.json. Steps that need a plant or a
value of the local layers are expected to differ there; the summary says which passed.
"""
import json, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

PORT = 8883; ONLY = os.environ.get("GP_ONLY"); PUBLIC = os.environ.get("GP_LAYERS") == "public"; LOCAL = os.path.join(ROOT, "docs", "phase-03-2", "qa-local"); PUB = os.path.join(ROOT, "docs", "phase-03-2", "qa")
ACC = open(os.path.join(ROOT, "tools", "phase03_2", "acceptance.js"), encoding="utf-8").read()
READY = "document.querySelector('#app').dataset.ready === '1' && window.GP && GP.design && GP.design.mix && (GP.design.mix.ready() || GP.design.mix.error())"
TITLES = {
    "A01": "No beds: the stage opens on the same site, generates nothing, and leads back to Spatial Design",
    "A02": "Real Main Mall with three beds across classes: the selected bed is carried over as the scope, all beds otherwise; region from the site; camera kept",
    "A03": "Stage change: the bar's question, chip and draft belong to the stage; nothing is sent; the drawing's undo and the camera are intact",
    "B01": "No preference yet: free text stays a draft (AI not enabled, 0 requests); a listed demo input gives mixes from the engine; the manual route works",
    "B02": "Two different inputs on the same scope give different structures, members and shares; nothing is ranked; nothing is called AI",
    "B03": "Known mismatch (assumed soil) and unknown soil (as documented) are shown as what they are",
    "B05": "A bed with ground under tree crowns next to an open one: the area is shown; a mix meant for under trees says how much of the scope is such a place, and on the open bed says that there is none",
    "B04": "Selecting is not saving; keep, duplicate, remove; export and import; a reload brings everything back; contract 0.3.0, 0.1.0 still read",
    "C01": "Share, role, add, remove: preview, apply, discard, undo; the drawing follows; no plant fact is written",
    "C02": "Replace by Hakonechloa macra (not in the base): provisional name, gaps listed, knowledge previewed and confirmed, member read again",
    "C03": "An observation is saved as the user's; a preference only when asked; a discard writes nothing; undo takes it back",
    "C04": "Relationships, Season, Conditions, Sources: three kinds of relation, no month from season words, unknown not zero, records open",
    "C05": "A change made for an older revision, a bad value and a duplicate are refused whole; a draft stays with what it was written about",
    "C06": "Back in Spatial Design: a selection change makes nothing stale; a bed edit makes the mix stale, keeps it, and it can be re-checked",
    "D01": "Sizes that are apart stay side by side until one is chosen; provisional spacing; one confirmation; fit stays a separate statement",
    "D02": "A row needs a line: the reader says so and produces no count and no position",
    "D03": "Window sizes: the board and the bar stay inside the window, typing does not trigger drawing keys, back to site keeps the camera",
    "E01page": "The page contacted only this machine; request counters are 0; the bar says AI not enabled",
    "R01": "Arrangement follows the intention: the meadow example is three area fills and its palette offers Area fill only; a rhythm is a point pattern, a line is a row; neither is given an area fit",
    "R02": "Customize: a proposal is not changed before it is kept; the arrangement is previewed, discarded, applied and undone; plants and proportions stay; the drawing changes in kind",
    "R03": "Rules apart from geometry: a row lists what the mix lacks, not the missing line; provisional spacing completes its rules; the reader is ready only with the line of an application, and the mix is not changed by it; Site fit is context only",
    "R04": "My Palette shows each arrangement and offers Composition only what the palette uses; the page scrolls; looking saves nothing; contract 0.3.0 export, import, export is unchanged",
    "E02fix": "Prepared model loop with a SCRIPTED TEST FIXTURE (not AI): mixes handed in become labelled proposals, an edit becomes a preview, wrong tools and a stale revision are refused, the rounds are capped",
}
JOURNEYS = [
    ("1", "No beds", "store=0", (1440, 900), ["A01"]),
    ("2", "Main path on the demo design (offline demo inputs)", "step=beds&store=0&demo=fixtures", (1440, 900), ["A02", "A03", "B01", "B02", "B03", "C01", "C02", "C03", "C04", "C05", "D01", "D02", "E01page"]),
    ("3", "Two visits with storage on", "step=beds&demo=fixtures", (1440, 900), [("B04", 1), ("B04", 2), ("C06", 2)]),
    ("5", "Prepared model loop in the local harness (scripted fixture, not AI)", "step=beds&store=0&harness=fixture", (1440, 900), ["E02fix"]),
    ("6", "Tree crowns and an open bed (offline demo input)", "step=beds&store=0&demo=fixtures", (1440, 900), ["B05"]),
    ("7", "Arrangement on the public examples (hand-written, not AI)", "step=beds&store=0", (1440, 900), ["R01", "R02", "R03", "R04"]),
    ("4", "Window sizes", "step=beds&store=0&demo=fixtures", None, [("D03", (1440, 900)), ("D03", (1280, 800)), ("D03", (1024, 768)), ("D03", (760, 900)), ("D03", (390, 844))]),
]


def call(c, sid):
    r = c.eval("(async () => { try { return JSON.stringify(await ACC." + sid + "()); } catch (e) { return JSON.stringify({ ok: false, error: String(e && e.stack || e).slice(0, 600) }); } })()")
    return json.loads(r)


def load(c, q):
    c.goto(f"http://127.0.0.1:{PORT}/index.html?{q}" + ("&layers=public" if PUBLIC else "")); c.wait_for(READY, timeout=60); time.sleep(0.5); c.eval(ACC)


def main():
    os.makedirs(LOCAL, exist_ok=True); os.makedirs(PUB, exist_ok=True); srv = serve.make(PORT); threading.Thread(target=srv.serve_forever, daemon=True).start()
    results, t0 = [], time.time()

    def rec(j, sid, r, c, tag=""):
        name = ("public-" if PUBLIC else "") + f"{j}-{sid}{tag}"; pic = os.path.join(LOCAL, name + ".png")
        try: c.screenshot(pic)
        except Exception as e: pic = "no picture: " + str(e)[:80]
        results.append({"journey": j, "id": sid, "variant": tag.strip("-") or None, "title": TITLES[sid], "ok": bool(r.get("ok")), "evidence": r, "picture": os.path.relpath(pic, ROOT) if os.path.exists(pic) else pic, "consoleErrors": list(c.errors)})
        print(("PASS " if r.get("ok") else "FAIL ") + f"[{j}] {sid}{tag}  {TITLES[sid][:96]}" + ("" if r.get("ok") else "\n      -> " + json.dumps(r, ensure_ascii=False)[:700]))

    for j, _title, q, size, steps in JOURNEYS:
        if ONLY and j not in ONLY.split(","): continue
        if j == "4":
            for sid, (w, h) in steps:
                with Chrome(w, h, 1) as c: load(c, q); rec(j, sid, call(c, sid), c, f"-{w}x{h}")
            continue
        with Chrome(size[0], size[1], 1) as c:
            if j == "3":
                for visit in (1, 2):
                    load(c, q + f"&visit={visit}")
                    for sid, v in steps:
                        if v == visit: rec(j, sid, call(c, sid), c, f"-visit{visit}")
                continue
            load(c, q)
            for sid in steps: rec(j, sid, call(c, sid), c)
    srv.shutdown()
    ok = sum(1 for r in results if r["ok"]); errs = sum(len(r["consoleErrors"]) for r in results)
    doc = {"ran": time.strftime("%Y-%m-%d %H:%M:%S"), "seconds": round(time.time() - t0, 1), "runner": "headless Chrome over CDP, 127.0.0.1 only", "knowledge": "tracked public seed alone (?layers=public)" if PUBLIC else "public seed + the local knowledge layers of this machine", "passed": ok, "total": len(results), "consoleErrors": errs,
           "label": "Real page, real engine, real Main Mall data with the three sample beds. Proposals come from listed offline demo inputs (test input, NOT a live model). No model was called; no ecological performance was validated.", "results": results}
    json.dump(doc, open(os.path.join(LOCAL, "e2e_public.json" if PUBLIC else "e2e.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    if not ONLY:
        json.dump({k: doc[k] for k in ("ran", "seconds", "runner", "knowledge", "passed", "total", "consoleErrors", "label")} | {"results": [{"journey": r["journey"], "id": r["id"], "variant": r["variant"], "title": r["title"], "ok": r["ok"]} for r in results], "note": "Pass / fail only. The evidence and the pictures are in docs/phase-03-2/qa-local/ (local, git-ignored), because they show values of the private knowledge layers."},
                  open(os.path.join(PUB, "e2e_public_summary.json" if PUBLIC else "e2e_summary.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(f"\n{ok}/{len(results)} steps passed in {doc['seconds']} s; console errors: {errs}"); sys.exit(0 if ok == len(results) and not errs else 1)


if __name__ == "__main__":
    main()
