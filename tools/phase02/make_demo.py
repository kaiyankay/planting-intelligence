"""Build the demo design of Phase 02 on the real Main Mall model and export its design context.

    .venv/bin/python tools/phase02/make_demo.py      # writes docs/phase-02/demo/main-mall-demo-context.json and sample-beds.geojson

The design is made in the running app (headless Chrome) through the same tool contract the interface uses:
the Vancouver demo scenario, one assumed wet patch, a rule of sun x moisture, and three sample beds. Everything
in it is hypothetical: no soil value is a measurement and no bed is an existing UBC design.
"""
import json, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

BUILD = r"""
(() => {
  const W = GP.design.workspace, T = W.tools, M = GP.site, uv = (a) => a.map(([u, v]) => M.xy(u, v)), close = (r) => [...r, r[0]];
  const poly = (a) => ({ type: 'Polygon', coordinates: [close(uv(a))] });
  W.setScenario('vancouver-demo');
  W.setRule({ axes: [{ field: 'sunExposure', breaks: [6] }, { field: 'soilMoisture' }] });
  W.applyRecord({ values: { soilMoisture: 'wet' }, evidence: { kind: 'assumption', date: '2026-11-28', method: 'a low spot placed by hand for the demonstration; nobody observed it' },
    geometry: poly([[95, -5.6], [101, -6.2], [108.5, -4.4], [110, 0.2], [104.5, 2.6], [97.5, 1.4], [94, -2.2]]), note: 'demo: assumed wet patch' });
  const commit = (op, conflict) => T.commit(T.preview({ ...op, demo: true }).id, { conflict: conflict || 'reject' });
  commit({ type: 'edgeBand', frameworkId: 'cp.mm.03b', sides: 'both', widthM: 2.2, waveAmplitudeM: 0.7, waveLengthM: 15, name: 'Sample bands · west lawn', method: 'sample: edge bands' });
  const blob = []; for (let i = 0; i < 96; i++) { const t = (i / 96) * 2 * Math.PI, r = 5.2 + 1.1 * Math.sin(2 * t + 0.6) + 0.6 * Math.cos(3 * t); blob.push([103 + 1.4 * r * Math.cos(t), -0.5 + 0.62 * r * Math.sin(t)]); }
  commit({ type: 'createBed', geometry: poly(blob), name: 'Sample island', method: 'sample: free curve' });
  commit({ type: 'simplify', bedId: W.beds[1].bedId, toleranceM: 0.04 });
  commit({ type: 'createBed', geometry: poly([[115.5, -3.2], [131, -1.6], [132, 2.4], [117, 3.4]]), name: 'Sample across the path', method: 'sample: polygon' }, 'trim-new');
  return JSON.stringify(GP.design.getDesignContext());
})()
"""


def main():
    out = os.path.join(ROOT, "docs", "phase-02", "demo"); os.makedirs(out, exist_ok=True)
    srv = serve.make(8833); threading.Thread(target=srv.serve_forever, daemon=True).start()
    with Chrome(1440, 900, 1) as c:
        c.goto("http://127.0.0.1:8833/index.html?motion=0&store=0"); c.wait_for("document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'", timeout=90); time.sleep(0.3)
        raw = c.eval(BUILD); ctx = json.loads(raw)
        if c.errors: print("console:", c.errors); sys.exit(1)
    srv.shutdown()
    open(os.path.join(out, "main-mall-demo-context.json"), "w").write(raw)
    gj = {"type": "FeatureCollection", "crs": {"type": "name", "properties": {"name": "UBC-MM-LOCAL-2026"}},
          "_readme": "The three sample beds of the Phase 02 demo design as plain outlines, local metres. Hypothetical shapes for trying 'Import outline…'; not an existing UBC design.",
          "features": [{"type": "Feature", "properties": {"name": b["name"]}, "geometry": b["geometry"]} for b in ctx["beds"]]}
    json.dump(gj, open(os.path.join(out, "sample-beds.geojson"), "w"))
    print(f"{len(raw) / 1e6:.2f} MB · scenario {ctx['scenario']['id']} · rule {ctx['rule']['version']} · {len(ctx['cells'])} cells")
    for b in ctx["beds"]:
        o = ctx["overlay"]["byBed"][b["bedId"]]
        print(f"  {b['bedId']} {b['name']}: {b['areaM2']} m², {len(b['geometry']['coordinates'])} part(s), {o['fragmentCount']} fragments, closes {o['closure']['closed']}, " + ", ".join(f"{k['classId']} {k['areaM2']}" for k in o["byClass"]))
    print("  classes:", [(k["classId"], k["label"], k["areaM2"]) for k in ctx["classLegend"]["classes"]])


if __name__ == "__main__":
    main()
