"""Final AI Integration · OFFLINE acceptance of the AI interface, in the real page (headless Chrome, 127.0.0.1 only).

    .venv/bin/python tools/final_ai/e2e.py            # all journeys
    GP_ONLY=1 .venv/bin/python tools/final_ai/e2e.py  # one journey

Every "model" in this run is a SCRIPTED TEST FIXTURE (tools/final_ai/acceptance.js): replies written by hand to exercise the
interface. They are not model output and nothing leaves this computer. The page is served by tools/serve.py, which has no AI
endpoint at all, and the run uses the tracked public knowledge seed alone (?layers=public), so its record can be published:
docs/final-ai/qa/offline_acceptance.json. Pictures go to docs/final-ai/qa-local/ (git-ignored).
"""
import json, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

PORT = 8866; URL = os.environ.get("GP_URL"); ONLY = "6" if URL else os.environ.get("GP_ONLY"); BASE = (URL.rstrip("/") + "/") if URL else f"http://127.0.0.1:{PORT}/"   # GP_URL=<pages url>: the step without a server, on the deployed page
LOCAL = os.path.join(ROOT, "docs", "final-ai", "qa-local"); PUB = os.path.join(ROOT, "docs", "final-ai", "qa")
ACC = open(os.path.join(ROOT, "tools", "final_ai", "acceptance.js"), encoding="utf-8").read()
READY = "document.querySelector('#app').dataset.ready === '1' && window.GP && GP.design && GP.design.mix && (GP.design.mix.ready() || GP.design.mix.error())"
TITLES = {
    "F01": "A plant the knowledge base does not hold, in a FIRST proposal: held whole, plants + statements + mixes reviewed in one place, confirmed as one step, undone and redone",
    "F02": "Several edits in one turn: all shown together as one change, none dropped, none applied; a model cannot confirm; applied whole as one revision, recorded as proposed by the model; undo",
    "F03": "A follow-up: the conversation, the draft board and the designer's notes travel with the next request; a turn without a new proposal keeps the board",
    "F04": "Placement readiness: a size the sources disagree on is settled as a design parameter with its basis, the designer confirms, Composition's reader takes it; the site reading does not move",
    "F05": "A draft with proposed parameters: one press adds it to the palette and confirms them; ready for Composition; site fit said apart",
    "F12": "Statements about a plant the base holds but knows little of: accepted (still unverified), the draft is rebuilt and validated again, undo takes both back",
    "F13": "Found with the real model: a plant added to a palette mix comes with its spacing; a value set twice in one turn is one change; plain closing note; a held proposal and statements about recorded plants are confirmed in one press",
    "F06": "The designer's experience and a preference: recorded as theirs (not a species fact), each confirmed on its own, present in the next request",
    "F07a": "Visit 1: a draft on the board and a submission waiting with its statements",
    "F07b": "Visit 2 (reload): the draft, the waiting submission and the conversation are put back, validated again, labelled; the palette is untouched",
    "F08": "Failures and interruptions: provider error, cut-off answer, refusal, Stop, a selection that changed. The board is kept, nothing is applied, the reason is said",
    "F09": "Permissions: tools of other steps, the offline composer, editing a draft, a bad submission, an invented source. An unticked statement stays pending and changes no computed fact",
    "F10": "Limits: the rounds of a turn end it safely with what was prepared; an exhausted budget and a paused server close sending; round limits come from the server",
    "F11": "Without a server and without a fixture nothing changed: nothing is sent, the label says AI is not enabled, the hand-authored examples work",
}
Q = "step=beds&harness=fixture&layers=public"
JOURNEYS = [
    ("1", "New plant in a first proposal", Q + "&store=0", ["F01"]),
    ("2", "Several edits, follow-up, placement readiness, keep and confirm", Q + "&store=0", ["F02", "F03", "F04", "F05", "F12", "F13"]),
    ("3", "Designer's experience and preference", Q + "&store=0", ["F06"]),
    ("4", "Reload recovery (storage on)", Q, [("F07a", 1), ("F07b", 2)]),
    ("5", "Failures, permissions, limits", Q + "&store=0", ["F08", "F09", "F10"]),
    ("6", "No server, no fixture", "step=beds&store=0&layers=public", ["F11"]),
]


def call(c, sid):
    return json.loads(c.eval("(async () => { try { return JSON.stringify(await FACC." + sid + "()); } catch (e) { return JSON.stringify({ ok: false, error: String(e && e.stack || e).slice(0, 900) }); } })()"))


def load(c, q):
    c.goto(f"{BASE}index.html?{q}"); c.wait_for(READY, timeout=90); time.sleep(0.5); c.eval(ACC)


def main():
    os.makedirs(LOCAL, exist_ok=True); os.makedirs(PUB, exist_ok=True); srv = None
    if not URL: srv = serve.make(PORT); threading.Thread(target=srv.serve_forever, daemon=True).start()
    results, t0 = [], time.time()

    def rec(j, sid, r, c):
        pic = os.path.join(LOCAL, f"{j}-{sid}.png")
        try: c.screenshot(pic)
        except Exception as e: pic = "no picture: " + str(e)[:80]
        results.append({"journey": j, "id": sid, "title": TITLES[sid], "ok": bool(r.get("ok")), "evidence": r, "consoleErrors": list(c.errors)})
        print(("PASS " if r.get("ok") else "FAIL ") + f"[{j}] {sid}  {TITLES[sid][:100]}" + ("" if r.get("ok") else "\n      -> " + json.dumps(r, ensure_ascii=False)[:2600]), flush=True)

    for j, _title, q, steps in JOURNEYS:
        if ONLY and j not in ONLY.split(","): continue
        with Chrome(1440, 900, 1) as c:
            if j == "4":
                c.goto(f"{BASE}tests/blank.html"); c.eval("localStorage.clear()")
                for visit in (1, 2):
                    load(c, q)
                    for sid, v in steps:
                        if v == visit: rec(j, sid, call(c, sid), c)
                c.eval("localStorage.clear()"); continue
            load(c, q)
            for sid in steps: rec(j, sid, call(c, sid), c)
    if srv: srv.shutdown()
    ok = sum(1 for r in results if r["ok"]); errs = sum(len(r["consoleErrors"]) for r in results)
    doc = {"ran": time.strftime("%Y-%m-%d %H:%M:%S"), "seconds": round(time.time() - t0, 1), "runner": "headless Chrome over CDP, 127.0.0.1 only, served by tools/serve.py (no AI endpoint)", "knowledge": "tracked public seed alone (?layers=public)", "passed": ok, "total": len(results), "consoleErrors": errs,
           "label": "OFFLINE. Every reply that stands for a model in this run is a scripted test fixture written by hand: not model output, not a recommendation. The page, the engine, the knowledge store, the site data and every validation result are real. No request left this computer.", "results": results}
    if URL: doc["url"] = URL; doc["runner"] = "headless Chrome over CDP against the deployed page"; json.dump(doc, open(os.path.join(PUB, "live_page_no_server.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    elif not ONLY: json.dump(doc, open(os.path.join(PUB, "offline_acceptance.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    else: json.dump(doc, open(os.path.join(LOCAL, "offline_acceptance_partial.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(f"\n{ok}/{len(results)} steps passed in {doc['seconds']} s; console errors: {errs}"); sys.exit(0 if ok == len(results) and not errs else 1)


if __name__ == "__main__":
    main()
