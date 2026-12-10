"""Write the example of the Spatial Design output (docs/phase-02-2/contract/) from the real demo design.

    .venv/bin/python tools/phase02_2/make_contract_example.py

Loads docs/phase-02-1/demo/main-mall-demo-context.json (the hypothetical demo design on the real Main Mall data) into a
workspace, builds the output with src/design/contract.js, checks it, and writes
  spatial-design-output.example.json   an excerpt a person can read: every block, with long lists cut to a few entries
  spatial-design-output.summary.json   counts, closure, the check result and three summaries (bed, zone, class group)
The full file (several MB) goes to tools/.cache/, which is not tracked: the page writes the same file from Files > Spatial Design output.
Runs in headless Chrome against 127.0.0.1 only.
"""
import json, os, sys, threading
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

JS = """(async () => {
  const { SiteModel } = await import('/src/site/model.js'), { DesignWorkspace } = await import('/src/design/workspace.js'), C = await import('/src/design/contract.js');
  const M = await SiteModel.load('/data/main-mall/v1.1/'), w = new DesignWorkspace(M, { today: '2026-11-29', clock: () => '2026-11-29T12:00:00Z', scheme: 'habitat' });
  w.importContext(await (await fetch('/docs/phase-02-1/demo/main-mall-demo-context.json')).json());
  const out = C.spatialDesignOutput(w, { selection: { kind: 'bed', bedId: w.beds[0].bedId } }), v = C.validateOutput(out), z = out.zones[0];
  return JSON.stringify({ out, check: v, summaries: { bed: C.summarize(out, { kind: 'bed', bedId: out.beds[0].bedId }), zone: C.summarize(out, { kind: 'zone', zoneId: z.zoneId }), classGroup: C.summarize(out, { kind: 'classGroup', classKey: z.classKey }) } });
})()"""


def cut(v, n, what):
    return v[:n] + [f"… {len(v) - n} more {what} in the full file"] if isinstance(v, list) and len(v) > n else v


def main():
    srv = serve.make(8857); threading.Thread(target=srv.serve_forever, daemon=True).start()
    with Chrome(600, 400, 1) as c:
        c.goto("http://127.0.0.1:8857/tests/blank.html"); c.wait_for("document.readyState === 'complete'"); r = json.loads(c.eval(JS))
    srv.shutdown(); out = r["out"]
    cache = os.path.join(ROOT, "tools", ".cache"); os.makedirs(cache, exist_ok=True); full = os.path.join(cache, "spatial-design-output.full.json"); json.dump(out, open(full, "w"))
    counts = {"cells": len(out["environment"]["cells"]), "beds": len(out["beds"]), "zones": len(out["zones"]), "fragments": len(out["fragments"]), "classes": len(out["classes"]), "records": len(out["environment"]["records"]), "fullFileBytes": os.path.getsize(full)}
    ex = json.loads(json.dumps(out))
    ex["_excerpt"] = {"note": "EXCERPT for reading. Long lists are cut and long outlines shortened; the full file is written by the page (Tools > Files > Spatial Design output) and by this script into tools/.cache/. Source: the hypothetical demo design (assumed soil values, sample beds) on the real Main Mall site data 1.1. Nothing in it is a UBC design or a measurement of the lawns.", "counts": counts}
    ex["environment"]["cells"] = cut(ex["environment"]["cells"], 3, "cells"); ex["fragments"] = cut(ex["fragments"], 4, "fragments"); ex["framework"] = cut(ex["framework"], 2, "framework pieces")
    for z in ex["zones"]: z["fragmentIds"] = cut(z["fragmentIds"], 4, "fragment ids")
    ex["zones"] = cut(ex["zones"], 5, "zones")

    def shorten(o):
        if isinstance(o, dict):
            if o.get("type") in ("Polygon", "MultiPolygon") and "coordinates" in o:
                n = json.dumps(o["coordinates"]).count("],[") + 1; ring = o["coordinates"][0] if o["type"] == "Polygon" else o["coordinates"][0][0]
                return {"type": o["type"], "coordinates": f"… outline of about {n} points; first three of the first ring: {json.dumps(ring[:3])}"}
            return {k: shorten(v) for k, v in o.items()}
        return [shorten(v) for v in o] if isinstance(o, list) else o
    ex = shorten(ex); order = ["_excerpt"] + [k for k in ex if k != "_excerpt"]; ex = {k: ex[k] for k in order}
    d = os.path.join(ROOT, "docs", "phase-02-2", "contract")
    json.dump(ex, open(os.path.join(d, "spatial-design-output.example.json"), "w"), indent=1, ensure_ascii=False)
    json.dump({"source": "docs/phase-02-1/demo/main-mall-demo-context.json (hypothetical demo design on real site data 1.1)", "schema": out["schema"], "schemaVersion": out["schemaVersion"], "counts": counts, "closure": out["closure"], "check": r["check"], "fingerprint": out["downstream"]["fingerprint"], "summaries": r["summaries"]}, open(os.path.join(d, "spatial-design-output.summary.json"), "w"), indent=1, ensure_ascii=False)
    print(counts, "check:", r["check"])


if __name__ == "__main__":
    main()
