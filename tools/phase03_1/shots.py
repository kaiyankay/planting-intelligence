"""Screenshots of the Phase 03.1 development lab, taken from real runs of the engine in headless Chrome.

    .venv/bin/python tools/phase03_1/shots.py            # writes docs/phase-03-1/qa/shots/*.png and shots.json

Every picture is the lab page after real clicks and typing (buttons are found by their text); nothing is drawn in advance.
The interpretations come from hand-written fixtures and the page says so. These are NOT pictures of a Claude run and not the
product interface. 127.0.0.1 only.
"""
import json, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

OUT = os.path.join(ROOT, "docs", "phase-03-1", "qa", "shots")
CLICK = "(t, root) => { const b = [...document.querySelectorAll((root || '') + ' button')].find((x) => x.textContent.trim().includes(t) && !x.disabled); if (!b) throw new Error('no button ' + t); b.click(); return true; }"
STATE = "JSON.stringify({ tab: document.querySelector('#lab').dataset.tab, badges: [...document.querySelectorAll('.badge')].map((b) => b.textContent), question: (document.querySelector('#right .q') || {}).textContent, chips: [...document.querySelectorAll('#right .chip')].map((c) => c.textContent), cards: document.querySelectorAll('.card').length, palette: LAB.session.palette, open: LAB.session.openMixId, member: LAB.session.memberId, events: LAB.engine.store.events.length, net: LAB.L.net.filter((n) => n.method !== 'GET' || /\\/api\\//.test(n.url)).length, modelRequests: LAB.session.requests.model })"


def main():
    os.makedirs(OUT, exist_ok=True); srv = serve.make(8874); threading.Thread(target=srv.serve_forever, daemon=True).start(); log = []
    with Chrome(1560, 1000, 1) as c:
        def ready(): c.wait_for("document.querySelector('#lab') && document.querySelector('#lab').dataset.ready === '1'", timeout=40); time.sleep(0.3)
        def click(text, root=""): c.eval(f"({CLICK})({json.dumps(text)}, {json.dumps(root)})"); time.sleep(0.5)
        def typ(sel, text): c.eval(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); e.focus(); e.value = {json.dumps(text)}; e.dispatchEvent(new Event('input', {{ bubbles: true }})); }})()")
        def row(text): c.eval(f"(() => {{ const r = [...document.querySelectorAll('tr.memb')].find((x) => x.textContent.includes({json.dumps(text)})); if (!r) throw new Error('no member row ' + {json.dumps(text)}); r.click(); }})()"); time.sleep(0.5)
        def shot(name, what):
            c.screenshot(os.path.join(OUT, name + ".png")); st = json.loads(c.eval(STATE)); log.append({"file": name + ".png", "what": what, "state": st, "consoleErrors": list(c.errors)}); print(name, st["tab"], st["question"], "errors:", c.errors[:3])

        c.goto("http://127.0.0.1:8874/lab/mix/index.html?design=empty"); ready(); shot("01-no-beds", "An empty design: explicit empty state, way back to Spatial Design, nothing generated")
        c.goto("http://127.0.0.1:8874/lab/mix/index.html?scenario=observed"); ready(); shot("02-first-entry-context", "First entry on the real site with the sample beds; soil as documented (unknown); region from the site preset")
        click("F1-grasses", "#left"); time.sleep(0.8); shot("03-proposals-observed-soil", "Fixture F1: mix proposals side by side on unknown real soil (nothing reads as supported)")
        click("Retrieval", "#tabs"); shot("04-retrieval-trace", "Retrieval trace: matched with regional records, pool, hits known only from elsewhere, missing")
        c.goto("http://127.0.0.1:8874/lab/mix/index.html?scenario=vancouver-demo"); ready(); click("F1-grasses", "#left"); time.sleep(0.8); shot("05-proposals-hypothetical-soil", "Same fixture with the hypothetical demo soil scenario (marked)")
        click("Keep", ".card"); click("Open", ".card"); shot("06-mix-composition", "A kept mix opened: composition with weights, shares, parameters and their basis")
        row("m2"); shot("07-member-selected-plan", "A member selected: the plan shows where it is supported / not / unknown on the real fragments")
        click("Relationships", "#pane"); shot("08-relationships", "Relationships: recorded, derived and planned edges with their evidence")
        click("Season", "#pane"); shot("09-season", "Season: recorded flowering months per member and per source")
        click("Conditions", "#pane"); shot("10-conditions-coverage", "Conditions: area per member and field; union, intersection and every-role for the mix")
        click("Sources", "#pane"); shot("11-sources", "Sources: the claims behind the mix with place, source and status")
        click("Composition", "#pane"); typ("#rep", "Hakonechloa macra"); click("Preview replace", "#right"); c.eval("document.querySelector('#right .prev').scrollIntoView({ block: 'center' })"); shot("12-replace-preview", "Replace a member with a plant the base does not hold: preview of the mix change and the knowledge addition")
        click("Apply", "#right"); shot("13-replace-applied", "Applied: provisional plant, unknown parameters stay unknown, mix is a draft")
        row("m1"); typ("#obs", "I use this grass a lot; it flops after heavy rain in my projects."); click("Preview observation", "#right"); click("Apply", "#right"); click("Sources", "#pane"); shot("14-observation-saved", "A user-reported observation saved to the knowledge delta, shown with the mix; the seed is untouched")
        click("Undo", "#right"); click("Undo", "#right"); click("Composition", "#pane"); click("Edge gap 0.1 m for all", "#right"); click("Apply", "#right"); click("Confirm the whole mix", "#right"); click("Apply", "#right"); click("Contract & placement", "#tabs"); shot("15-contract-concept", "After spacing and confirmation: the palette contract is valid, and the reader says the mix is still a concept, because two members have no agreed radius (their recorded spreads are apart). Nothing is filled in; no positions")
        c.goto("http://127.0.0.1:8874/lab/mix/index.html?scenario=vancouver-demo"); ready(); click("F3-tree-line", "#left"); time.sleep(0.8); shot("16-tree-row", "Fixture F3: a single-species row, no matrix roles; draft until a centre line exists")
        click("F4-shade", "#left"); time.sleep(0.8); shot("17-shade-mix", "Fixture F4: a different intent on the same site gives different members")
        # R1: the design path. A complete mix proposal (fixture written offline, not a live model), provisional spacing, one confirmation.
        c.goto("http://127.0.0.1:8874/lab/mix/index.html?scenario=vancouver-demo"); ready(); click("PROPOSAL FIXTURE P-S4", "#left"); time.sleep(0.9); shot("19-proposal-fixture", "R1 design path: a complete mix proposal (test fixture, not a live model) validated by the engine: its own roles, concept state, suitability statement")
        click("Keep", "#pane"); click("Open", "#pane"); click("Provisional spacing", "#right"); shot("20-provisional-preview", "Preview of provisional spacing (rule P-S1) for every member that has a radius")
        click("Apply", "#right"); click("Confirm the whole mix", "#right"); click("Apply", "#right"); click("Contract & placement", "#tabs"); shot("21-validated-input", "After one confirmation for the whole mix: validated placement input; suitability is reported beside it and is not part of it; no positions")
        typ("#free", "Something that feels like a west coast forest edge."); click("Ask (uninterpreted)", "#left"); time.sleep(0.8); shot("18-uninterpreted", "Free text offline: kept as the user's words, literal word search only, labelled as not interpreted")
    srv.shutdown()
    json.dump({"label": "Screenshots of the development lab after real input in headless Chrome. Fixtures are hand-written interpretations, NOT AI; these are not pictures of a Claude run and not the product interface.", "ran": time.strftime("%Y-%m-%d %H:%M:%S"), "shots": log}, open(os.path.join(OUT, "shots.json"), "w"), indent=1, ensure_ascii=False)
    bad = [s for s in log if s["consoleErrors"] or s["state"]["net"] or s["state"]["modelRequests"]]
    print(len(log), "shots;", "problems:", [b["file"] for b in bad]); sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
