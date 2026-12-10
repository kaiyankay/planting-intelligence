"""Check the published development preview (GitHub Pages) of Phase 02.2. Reads the public page only; sends nothing.

    .venv/bin/python tools/phase02_2/check_live.py https://kaiyankay.github.io/Generative-Planting-Dev/ <commit>

Waits until preview.json names the commit, then opens the page in headless Chrome and records: the interface of this
phase is there, the command bar says that AI is not enabled, the page asked no API path and no other host than the
preview's own, the fixture hook is refused, the legacy Overlay address opens Beds with zones, the demo design loads
and its Spatial Design output passes its own check. Writes docs/phase-02-2/qa/live.json.
"""
import json, os, sys, time, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
from cdp import Chrome  # noqa: E402

READY = "document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'"


def main():
    base = sys.argv[1].rstrip("/") + "/"; commit = sys.argv[2]; out = {"url": base, "expectedCommit": commit, "checked": time.strftime("%Y-%m-%d %H:%M:%S"), "checks": []}
    info = None
    for _ in range(40):
        try:
            info = json.load(urllib.request.urlopen(base + "preview.json?t=" + str(time.time()), timeout=20))
            if info.get("sourceCommit", "").startswith(commit): break
        except Exception as e:  # noqa: BLE001
            info = {"error": str(e)}
        time.sleep(8)
    out["preview"] = info; ok = lambda name, cond, detail=None: out["checks"].append({"name": name, "ok": bool(cond), "detail": detail})  # noqa: E731
    ok("preview.json names the commit", info and str(info.get("sourceCommit", "")).startswith(commit), info)
    host = base.split("/")[2]
    with Chrome(1440, 900, 1) as c:
        c.call("Network.enable"); J = lambda e: json.loads(c.eval(f"JSON.stringify({e})"))  # noqa: E731
        c.call("Page.addScriptToEvaluateOnNewDocument", source="window.__net = []; (() => { const f = window.fetch; window.fetch = function (u, o) { window.__net.push([String(u), (o && o.method) || 'GET']); return f.apply(this, arguments); }; const x = XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open = function (m, u) { window.__net.push([String(u), m]); return x.apply(this, arguments); }; })();")
        c.goto(base + "?step=conditions&sel=cp.mm.06&motion=0&store=0&t=" + str(int(time.time()))); c.wait_for(READY, timeout=120); time.sleep(1.2)
        st = J("GP.design.ai.state()"); pv = J("GP.design.ai.status()"); net = J("window.__net")
        # Phase 03.2 made stage 03 a real stage (a button); Phase 04 did the same for 04 "Composition"
        ok("the Phase 02.2 interface is there (stages, modes, tools, inspector, command bar)", J("['#flow [data-stage=spatial]', '#modes [data-step=beds]', '#work', '#dinspect', '#aibar', '#flow button[data-stage=mix]', '#flow button[data-stage=composition]'].every((s) => document.querySelector(s))"))
        ok("display name", J("document.querySelector('#title h1').textContent") == "Planting Intelligence")
        ok("the bar says AI is not enabled, with no backend", pv["label"] == "AI not enabled" and pv["backend"] == "none" and not pv["live"], pv)
        ok("no AI request and no probe from the public page", st["requests"] == 0 and st["probes"] == 0, {"requests": st["requests"], "probes": st["probes"]})
        ok("send is disabled", J("document.querySelector('[data-ai-send]').disabled"))
        c.eval("(async () => { const t = document.querySelector('[data-ai-input]'); t.focus(); t.value = 'Soil moisture on Lawn 06'; t.dispatchEvent(new Event('input', { bubbles: true })); await GP.design.ui.instance().aiSend(); })()"); time.sleep(0.3)
        st2 = J("GP.design.ai.state()"); ok("Enter keeps the draft and sends nothing", st2["requests"] == 0 and "Not sent" in (st2["note"] or "") and st2["draft"], {"note": st2["note"]})
        ok("the fixture hook is refused on the public page", J("(() => { try { GP.design.ai.attachFixture('x', async () => ({})); return 'attached'; } catch (e) { return e.code; } })()") == "FIXTURE_NOT_ALLOWED")
        net = J("window.__net"); bad = [n for n in net if "/api/" in n[0] or "/turn" in n[0] or n[1] != "GET" or ("://" in n[0] and host not in n[0])]
        ok("every request of the page is a GET to the preview's own host; no API path", not bad, {"requests": len(net), "unexpected": bad[:5]})
        c.goto(base + "?step=overlay&motion=0&store=0"); c.wait_for(READY, timeout=120); time.sleep(0.8); u = J("GP.design.ui.state()")
        ok("the earlier Overlay address opens Beds with the Zones view", u["step"] == "beds" and u["zones"] is True, {"step": u["step"], "zones": u["zones"]})
        c.eval("GP.design.ui.instance().loadDemo()"); c.wait_for("GP.design.getBeds().length > 0", timeout=60); time.sleep(0.8)
        v = J("(() => { const o = GP.design.contract.get(), v = GP.design.contract.validate(o); return { ok: v.ok, errors: v.errors.slice(0, 3), beds: o.beds.length, zones: o.zones.length, fragments: o.fragments.length, closed: o.closure.allClosed, schema: o.schema + '@' + o.schemaVersion }; })()")
        ok("the demo design loads and its Spatial Design output passes its own check", v["ok"] and v["closed"] and v["beds"] == 3, v)
        ok("no .env is served", c.eval("(async () => (await fetch('.env')).status)()") == 404)
        ok("no console error", not c.errors, c.errors[:5]); c.screenshot(os.path.join(ROOT, "docs", "phase-02-2", "qa", "live-1440x900.png"))
    out["passed"] = sum(1 for k in out["checks"] if k["ok"]); out["total"] = len(out["checks"])
    json.dump(out, open(os.path.join(ROOT, "docs", "phase-02-2", "qa", "live.json"), "w"), indent=1)
    for k in out["checks"]: print(("PASS " if k["ok"] else "FAIL ") + k["name"] + ("" if k["ok"] else "  -> " + json.dumps(k["detail"])[:400]))
    print(f"{out['passed']}/{out['total']}"); sys.exit(0 if out["passed"] == out["total"] else 1)


if __name__ == "__main__":
    main()
