"""Final AI Integration · the whole path in the real page: beds drawn by hand -> a sentence in stage 03 -> what comes back is
reviewed and confirmed -> My Palette -> Composition, painted bed by bed -> plan, axo, section, schedule -> saved and reloaded.

    .venv/bin/python tools/final_ai/path.py                 # OFFLINE: a labelled scripted fixture stands in for the model
    GP_REC=<folder> .venv/bin/python tools/final_ai/path.py   # the same, one frame per mouse action (tools/phase04/recording.py makes the video)
    .venv/bin/python tools/final_ai/path.py --live          # the local AI server with its real configuration; steps are sent to it
                                                            # one by one (see serve() below). Costs money; only its owner runs it.

Every input is real mouse and keyboard input through the browser (the driver of tools/phase04/e2e.py is reused). In the
offline mode the "model" is the fixture written in this file: NOT model output, labelled "Test fixture · not AI" by the page;
the page is then served by tools/serve.py, which has no AI endpoint. In live mode nothing in this file writes a reply.
Record: docs/final-ai/qa/path_offline.json (public seed only). Pictures: docs/final-ai/qa-local/ (git-ignored).
"""
import importlib.util, json, os, sys, threading, time, traceback
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
LIVE = "--live" in sys.argv; PORT = int(os.environ.get("GP_PATH_PORT", "8806" if LIVE else "8867"))
os.environ["GP_URL"] = f"http://127.0.0.1:{PORT}/"          # the driver of Phase 04 reads its address from here
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402
_spec = importlib.util.spec_from_file_location("p4e2e", os.path.join(ROOT, "tools", "phase04", "e2e.py")); P4 = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(P4)

LOCAL = os.path.join(ROOT, "docs", "final-ai", "qa-local"); PUB = os.path.join(ROOT, "docs", "final-ai", "qa"); SHOTS = os.path.join(LOCAL, "path-live" if LIVE else "path-offline")
P4.SHOTS = SHOTS; REC = os.environ.get("GP_REC")
SENTENCE = "I want a naturalistic planting with grasses, seasonal flowers and low maintenance."
Q = "layers=public" + ("" if LIVE else "&harness=fixture")

# ---- the scripted fixture of the offline run (hand-written test text; not model output)
FIXTURE = r"""
(() => { const tu = (id, name, args) => ({ id, name, arguments: args }), HAK = 'Hakonechloa macra', say = (t) => '[fixture, not model output] ' + t; let i = 0; window.PATHLOG = [];
  const q = (min, max) => ({ kind: 'quantitative', data: { min, max, unit: 'm' } });
  const sub = { note: 'offline path fixture', proposals: [{ name: 'Fern, salal and a soft grass', rationale: 'Evergreen floor with a grass running through it. Test text written by hand.', roles: [{ id: 'floor', name: 'Floor', required: true }, { id: 'run', name: 'Run', required: false }, { id: 'weave', name: 'Weaving grass', required: false }],
    members: [{ ref: 'A', plantId: 'polystichum-munitum', role: 'floor', proportion: { share: 0.5, of: 'cover', basis: 'the fern carries the floor' } }, { ref: 'B', plantId: 'gaultheria-shallon', role: 'run', proportion: { share: 0.3, of: 'cover', basis: 'salal runs between' } }, { ref: 'C', plantName: HAK, role: 'weave', proportion: { share: 0.2, of: 'cover', basis: 'a light grass among them' } }],
    placement: { pattern: 'area_fill', members: ['A', 'B', 'C'].map((ref) => ({ ref, spacing: { kind: 'edge_gap_m', valueM: 0 }, note: 'plants touch at their spread' })) }, knowledgeNeeds: [{ plant: HAK, what: 'spread, light, soil moisture', why: 'not in the knowledge base' }] }] };
  const items = [{ field: 'exposure', value: { kind: 'categorical', data: ['exposure:full_sun', 'exposure:part_sun_part_shade', 'exposure:filtered_shade'] }, statement: 'Test text: grows in sun to part shade.', neededFor: 'site comparison: light' }, { field: 'water_drainage', value: { kind: 'categorical', data: ['water:average', 'water:moist'] }, statement: 'Test text: average to moist soil.', neededFor: 'site comparison: soil moisture' },
    { field: 'mature_spread', value: q(0.5, 0.7), statement: 'Test text: clumps 0.5 to 0.7 m wide.', neededFor: 'placement: operational radius' }, { field: 'mature_height', value: q(0.3, 0.5), statement: 'Test text: 0.3 to 0.5 m tall.', neededFor: 'layer sequence' }];
  const script = [(b) => ({ stop: 'tool_use', toolCalls: [tu('a1', 'submitInterpretation', { text: b.text, interpretation: { requests: [{ text: 'grasses', kind: 'prefer', facet: 'form', query: { forms: ['grass', 'sedge'] } }, { text: 'seasonal flowers', kind: 'open', facet: 'season' }, { text: 'low maintenance', kind: 'open', facet: 'care' }] } }), tu('a2', 'retrieveForIntent', { max: 12 }), tu('a3', 'resolvePlant', { name: HAK }), tu('a4', 'readDesignerNotes', {})] }),
    { stop: 'tool_use', toolCalls: [tu('b1', 'submitMixProposal', sub)] }, { stop: 'tool_use', toolCalls: [tu('c1', 'previewKnowledge', { plant: HAK, items })] }, { stop: 'end', toolCalls: [], message: say('One mix. The grass is new to the knowledge base; what the mix needs to know about it is listed for you to accept or not.') }];
  GP.design.ai.attachFixture('final-ai-path-fixture', async (body) => { window.PATHLOG.push(JSON.parse(JSON.stringify(body))); const r = script[Math.min(i++, script.length - 1)]; return JSON.parse(JSON.stringify(typeof r === 'function' ? r(body) : r)); }); return GP.design.ai.status().label; })()
"""
STATE = "(() => { const M = GP.design.mix, S = M.session(), st = M.state(), L = st.lastLive || {}; return { view: st.view, busy: st.busy, held: st.held, review: st.review, proposals: S.proposals.map((m) => ({ id: m.id, name: m.name, method: m.method, rules: m.validation.ruleState || m.validation.placementState, site: m.validation.suitability.state, members: m.members.map((x) => [x.plantName, x.role, x.proportion ? x.proportion.value : x.weight, x.radiusM, x.heightM, x.spacing ? x.spacing.valueM : null]) })), palette: S.palette.map((id) => { const m = S.mix(id); return { id, name: m.name, rules: m.validation.ruleState || m.validation.placementState, site: m.validation.suitability.state, reader: S.placementInput(id).state }; }), last: { error: L.error || null, message: L.message || null, rounds: L.rounds, stop: L.stop, calls: L.calls, rejected: L.rejected, usage: L.usage, budget: L.budget, model: L.model, held: L.held, proposalsTaken: L.proposalsTaken, previews: (L.previews || []).length }, label: document.querySelector('[data-ai-label]') ? document.querySelector('[data-ai-label]').textContent : null, msg: document.querySelector('#aibar .aimsg') ? document.querySelector('#aibar .aimsg').textContent : null, knowledge: { events: S.store.events.length, myPlants: S.store.plantList.filter((p) => String(p.id).startsWith('my:')).map((p) => [p.name, p.status]), pending: S.store.claimList.filter((c) => c.origin === 'user' && S.store.isPending(c)).length, accepted: S.store.claimList.filter((c) => c.origin === 'user' && c.proposedBy === 'model' && !S.store.isPending(c)).length, observations: S.store.observations().length, preferences: S.store.preferenceList.length } }; })()"


class Path:
    """The steps of the path. Each acts through the page with real input and returns what the page then shows."""
    def __init__(self, c): self.c = c; self.X = P4.Ctx(c, "1"); self.X.rec = bool(REC); self.st = {}
    def J(self, e): return self.X.J(e)
    def state(self): return self.J(STATE)
    def shot(self, name): os.makedirs(SHOTS, exist_ok=True); p = os.path.join(SHOTS, name + ".png"); self.c.screenshot(p); return os.path.relpath(p, ROOT)
    def open(self, clear=False):
        if clear: self.c.goto(os.environ["GP_URL"] + "tests/blank.html"); self.c.eval("localStorage.clear()")
        self.X.open(Q); return self.J("({ ai: GP.design.ai.status().label, live: GP.design.ai.status().live, backend: GP.design.ai.status().backend, layers: GP.design.mix.engine().store.layers.map((l) => [l.id, l.visibility]), plants: GP.design.mix.engine().store.plantList.length })")
    def draw_beds(self, lawns=("cp.mm.04", "cp.mm.03b", "cp.mm.06")):
        beds = P4.draw_beds(self.X, lawns=lawns); self.st["beds"] = [b["id"] for b in beds]; return beds
    def draw_bed_under_crown(self, half=(2.6, 1.8)):
        """One more bed, drawn by hand where recorded tree crowns cover lawn (the place with the most covered cells around it)."""
        X, J = self.X, self.J; X.click('#flow [data-stage="spatial"]', 0.8); X.click('#modes [data-step="beds"]', 0.8)
        p = J("""(() => { const ws = GP.design.workspace; ws.grid.ensureBase(); const cs = [...ws.grid.cells.values()].filter((k) => k.coverage > 0.999 && k.base && k.base.underCrownOf.length && !ws.bedAt(k.centre[0], k.centre[1])); let best = null, bn = -1;
            for (const a of cs) { let n = 0; for (const b of cs) if (Math.hypot(a.centre[0] - b.centre[0], a.centre[1] - b.centre[1]) <= 3.6) n++; if (n > bn) { bn = n; best = a; } } return best ? { pt: [best.centre[0], best.centre[1]], covered: bn, cells: cs.length, lawn: best.frameworkId || null } : null; })()""")
        if not p: return {"made": None, "why": "no lawn cell lies under a recorded tree crown"}
        uv = J(f"GP.site.uv({p['pt'][0]}, {p['pt'][1]})"); corners = [J(f"GP.view.screenOf(...GP.site.xy({uv[0] + a * half[0]}, {uv[1] + b * half[1]}))") for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for q in corners: X.on_map(q)
        n0 = J("GP.design.getBeds().length"); X.click('#work [data-draw-shape="polygon"]', 0.3)
        for q in corners: X.at(q[0], q[1], 0.15)
        X.key("Enter", "Enter", 13, 0.6); beds = J("GP.design.getBeds().map((b) => ({ id: b.bedId, name: b.name, areaM2: b.areaM2, lawns: b.frameworkIds }))"); X.key("Escape", "Escape", 27, 0.2); X.key("Escape", "Escape", 27, 0.2); X.click("#btnFit", 0.7)
        if len(beds) != n0 + 1: return {"made": None, "why": "the outline was not accepted", "picked": p}
        self.st.setdefault("beds", []).append(beds[-1]["id"]); self.st["crownBed"] = beds[-1]["id"]; return {"made": beds[-1], "picked": p}
    def to_mix(self):
        self.X.click('#flow [data-stage="mix"]', 1.0); self.c.wait_for("GP.design.mix.ready()", timeout=60); self.X.settle(0.6)
        return self.J("(() => { const c = GP.design.mix.session().context(); return { ok: c.ok, label: c.label, areaM2: c.areaM2, underCrown: c.fields.underCrown, sun: c.fields.sunHours ? c.fields.sunHours.intervals || c.fields.sunHours : null }; })()")
    def ask(self, text, timeout=780, every=1.0):
        """Type the sentence into the bar with real keys, press Send, wait until the turn has ended."""
        X = self.X; X.click('[data-ai-input]', 0.2); X.select_all(); X.type(text); X.settle(0.3); t0 = time.time(); X.click('[data-ai-send]', 0.3); seen = []
        while time.time() - t0 < timeout:
            busy = self.J("document.querySelector('#aibar').dataset.state === 'busy'"); lab = self.J("document.querySelector('[data-ai-label]').textContent")
            if lab not in seen: seen.append(lab)
            X.frame()
            if not busy: break
            time.sleep(every)
        X.settle(0.6); X.frame(3); s = self.state(); s["seconds"] = round(time.time() - t0, 1); s["labelsSeen"] = seen; return s
    def review_text(self): return self.J("document.querySelector('#mixreview').hidden ? null : document.querySelector('#mixreview').innerText")
    def confirm_held(self): self.X.click('#mixreview [data-held-confirm]', 0.9); return self.state()
    def apply_review(self): self.X.click('#mixreview [data-pending-apply]', 0.9); return self.state()
    def keep_confirmed(self, mix_id): self.X.click(f'#mixboard [data-mix-keep-confirm="{mix_id}"]', 0.9); return self.state()
    def keep(self, mix_id): self.X.click(f'#mixboard [data-mix-keep="{mix_id}"]', 0.9); return self.state()
    def compose(self):
        X = self.X; sel = '#mixchrome [data-flow="composition"]' if self.J("!document.querySelector('#mixchrome').hidden") else '#flow [data-stage="composition"]'; X.enter(sel); X.drawn()
        return self.J("({ state: T.C.state(), cards: [...document.querySelectorAll('[data-cmp-mix]')].map((e) => ({ id: e.dataset.cmpMix, name: e.querySelector('strong').innerText, pattern: e.dataset.pattern, ready: e.dataset.ready })) })")
    def paint(self, mix_id, beds=None):
        """Pick the mix up and click each bed: the real plants appear at once."""
        X, J = self.X, self.J; X.click(f'[data-cmp-mix="{mix_id}"]', 0.6); out = []
        for b in beds or self.st["beds"]:
            p = J(f"T.deep(T.bedMP('{b}'))"); X.ground(p[0], p[1], 0.8); X.drawn(); out.append({"bed": b, "toast": J("T.toast()")})
        a = J("T.asg()"); self.st["sig"] = J("T.sig()"); self.st["total"] = J("T.C.state().plants")
        return {"clicked": out, "assignments": a, "plants": self.st["total"], "sound": J("T.sound()"), "fill": J("T.P().plan.list.map((x) => { const r = T.P().fillReportOf ? T.P().fillReportOf(x.id) : null; return r ? { id: x.id, end: r.end || r.state || null, note: r.note || r.text || null } : null; })"), "bySpecies": J("(() => { const o = {}; for (const q of T.P().plants()) o[q.name] = (o[q.name] || 0) + 1; return o; })()")}
    def drawings(self):
        X, J = self.X, self.J; pics = [self.shot("p_plan")]
        # Planting: a click on a bed selects it (it never places); the section is cut through the selected bed
        X.click('[data-cmp-tab="planting"]', 0.7); fr = J(f"T.free('{self.st['beds'][0]}')"); X.ground(fr["pt"][0], fr["pt"][1], 1.0); pics.append(self.shot("p_planting_bed")); X.click('[data-cmp-fit]', 0.9); X.click('[data-cmp-view="axo"]', 1.6); X.drawn(); ax = J("T.C.state().drawn"); note = J("T.txt('#cmpnote')"); pics.append(self.shot("p_axo"))
        X.click('[data-cmp-view="plan"]', 1.2); X.click('[data-cmp-view="section"]', 2.0); pics.append(self.shot("p_section")); sec = J("({ view: GP.view.state().view, plants: document.querySelectorAll('#sectionSvg [data-plant]').length, real: [...document.querySelectorAll('#sectionSvg [data-plant]')].every((e) => !!T.P().find(e.dataset.plant)) })")
        X.click('[data-cmp-view="plan"]', 1.3); X.click('[data-cmp-fit]', 0.9); X.click('[data-cmp-tab="schedule"]', 0.7); pics.append(self.shot("p_schedule"))
        sch = J("({ plants: T.txt('[data-cmp-s-plants]'), species: T.txt('[data-cmp-s-species]'), rows: [...document.querySelectorAll('[data-cmp-species] tbody tr')].map((r) => r.innerText.replace(/\\s+/g, ' ').trim()), assignments: document.querySelectorAll('[data-cmp-assignments] tbody tr').length })")
        X.click('[data-cmp-menu]', 0.4); X.click('#cmpmodal [data-act="export"]', 0.4); doc = json.loads(J("T.C.lastDownload().text")); X.click('[data-cmp-tab="assign"]', 0.5)
        return {"axo": ax, "axoNote": note, "section": sec, "schedule": sch, "file": {"schema": doc["schema"], "version": doc["schemaVersion"], "assignments": len(doc["assignments"]), "plants": sum(len(r["plants"]) for r in doc["results"].values())}, "pictures": pics}
    def reload(self):
        X, J = self.X, self.J; before = {"sig": J("T.sig()"), "solved": J("T.P().plan.list.map((a) => T.P().result(a.id).solvedAt)")}; X.open(Q); X.enter(); X.drawn()
        after = J("({ sig: T.sig(), solved: T.P().plan.list.map((a) => T.P().result(a.id).solvedAt), restored: T.C.state().restored, stale: T.P().stale().length, mix: T.C.state().mixId, beds: T.P().out.beds.length, palette: T.P().palette.palette.length })")
        k = J("(() => { const S = GP.design.mix.session(); return { myPlants: S.store.plantList.filter((p) => String(p.id).startsWith('my:')).map((p) => p.name), accepted: S.store.claimList.filter((c) => c.origin === 'user' && c.proposedBy === 'model' && !S.store.isPending(c)).length, pending: S.store.claimList.filter((c) => c.origin === 'user' && S.store.isPending(c)).length, convo: S.convo.length }; })()")
        return {"same": after["sig"] == before["sig"], "solvedAtUnchanged": after["solved"] == before["solved"], **after, "knowledge": k, "picture": self.shot("p_after_reload")}
    def requests(self): return self.J("(() => { const u = performance.getEntriesByType('resource').map((r) => new URL(r.name)); return { hosts: [...new Set(u.map((x) => x.host))], turnPosts: u.filter((x) => /\\/api\\/ai\\/turn/.test(x.pathname)).length, privateFiles: u.filter((x) => /private/.test(x.pathname)).length }; })()")


def offline():
    os.makedirs(SHOTS, exist_ok=True); os.makedirs(PUB, exist_ok=True); srv = serve.make(PORT); threading.Thread(target=srv.serve_forever, daemon=True).start(); results = []; t0 = time.time()
    if REC: os.makedirs(REC, exist_ok=True); P4.REC = REC

    def step(sid, what, fn):
        t = time.time()
        if REC: P.X.caption(f"OFFLINE · scripted test fixture, not AI · {sid} · {what}")
        try: ev = fn() or {}; ok = bool(ev.pop("ok", True))
        except Exception as e: ev = {"error": f"{type(e).__name__}: {e}"[:900], "trace": traceback.format_exc()[-700:]}; ok = False
        results.append({"id": sid, "what": what, "ok": ok, "evidence": ev, "seconds": round(time.time() - t, 1), "consoleErrors": c.errors[:4]}); print(("PASS " if ok else "FAIL ") + f"{sid} {what}" + ("" if ok else "\n      -> " + json.dumps(ev, ensure_ascii=False)[:2400]), flush=True); c.errors.clear()

    with Chrome(1440, 900, 1) as c:
        P = Path(c); st = P.st

        def s01():
            o = P.open(clear=True); beds = P.draw_beds(); pic = P.shot("p01_beds_by_hand")
            return {"ok": len(beds) == 3 and all(b["areaM2"] > 20 for b in beds) and o["layers"] == [] and "not enabled" in o["ai"], "opened": o, "beds": beds, "picture": pic}

        def s02():
            ctx = P.to_mix(); lab = c.eval(FIXTURE); s = P.ask(SENTENCE); st["turn"] = s; log = P.J("window.PATHLOG.map((b) => b.toolResults ? b.toolResults.map((x) => [x.name, x.ok]) : ['first', Object.keys(b.context).sort().join(',')])"); pic = P.shot("p02_to_confirm")
            ok = ctx["ok"] and "Test fixture" in lab and s["last"]["rounds"] == 4 and s["last"]["held"] and s["held"] and s["held"]["newPlants"][0]["name"] == "Hakonechloa macra" and not s["proposals"] and not s["palette"] and s["knowledge"]["events"] == 0 and "[test fixture, not AI]" in (s["msg"] or "")
            return {"ok": ok, "scope": ctx, "label": lab, "turn": s["last"], "toolResults": log, "held": s["held"], "review": (P.review_text() or "")[:900], "picture": pic}

        def s03():
            s = P.confirm_held(); pic = P.shot("p03_draft_on_board"); m = s["proposals"][0] if s["proposals"] else None; st["mix"] = m["id"] if m else None
            ok = bool(m) and m["method"] == "test_fixture" and m["rules"] == "provisional" and all(x[3] and x[3] > 0 for x in m["members"]) and s["knowledge"]["myPlants"] == [["Hakonechloa macra", "provisional"]] and s["knowledge"]["accepted"] == 4 and s["knowledge"]["pending"] == 0 and not s["palette"] and s["view"] == "board"
            return {"ok": ok, "draft": m, "knowledge": s["knowledge"], "cardRules": P.J("(document.querySelector('[data-card-rules]') || { dataset: {} }).dataset.cardRules"), "boardLabel": P.J("document.querySelector('[data-mix-proposals]').innerText"), "picture": pic}

        def s04():
            site0 = st["turn"] and P.state()["proposals"][0]["site"]; s = P.keep_confirmed(st["mix"]); pic = P.shot("p04_in_palette"); p = s["palette"][0] if s["palette"] else None
            return {"ok": bool(p) and p["rules"] == "validated_input" and p["reader"] == "validated_input" and p["site"] == site0, "palette": s["palette"], "siteReadingBefore": site0, "note": P.J("(document.querySelector('[data-mix-note]') || {}).innerText"), "picture": pic}

        def s05():
            o = P.compose(); card = [k for k in o["cards"] if k["id"] == st["mix"]]; r = P.paint(st["mix"]); pic = P.shot("p05_three_beds_planted"); a = r["assignments"]
            ok = len(card) == 1 and card[0]["ready"] == "validated_input" and len(a) == 3 and all(k["state"] == "placed" and k["plants"] > 0 for k in a) and r["sound"]["ok"] and len(r["bySpecies"]) >= 2
            return {"ok": ok, "card": card, **r, "picture": pic}

        def s06():
            d = P.drawings(); ok = d["axo"]["symbols"] == st["total"] and d["section"]["view"] == "section" and d["section"]["real"] and d["schedule"]["plants"] == str(st["total"]) and d["schedule"]["assignments"] == 3 and d["file"]["plants"] == st["total"] and d["file"]["schema"] == "planting-intelligence/composition"
            return {"ok": ok, **d}

        def s07():
            r = P.reload(); ok = r["same"] and r["solvedAtUnchanged"] and r["restored"] == {"assignments": 3, "plants": st["total"], "stale": 0} and r["mix"] is None and r["beds"] == 3 and r["palette"] == 1 and r["knowledge"]["myPlants"] == ["Hakonechloa macra"] and r["knowledge"]["accepted"] == 4
            return {"ok": ok, **r}

        def s08():
            q = P.requests(); return {"ok": q["hosts"] == [f"127.0.0.1:{PORT}"] and q["turnPosts"] == 0 and q["privateFiles"] == 0, **q, "ai": P.J("GP.design.ai.status().label")}

        step("P01", "Spatial Design: three planting beds drawn by hand", s01)
        step("P02", "Intention & Mix: the sentence is typed and sent; the proposal names a plant the base does not hold, so it waits under To confirm", s02)
        step("P03", "To confirm: the new plant and the statements are confirmed; the draft appears on the board, validated", s03)
        step("P04", "The draft's parameters are confirmed and it is added to My Palette: ready for Composition; the site reading is unchanged", s04)
        step("P05", "Composition: the mix is picked up and three beds are painted by click; the real plants appear", s05)
        step("P06", "Plan, Axo, Section, Schedule and the Composition file hold the same plants", s06)
        step("P07", "Reload: the same plants at the same coordinates, the palette, the added plant and its accepted statements", s07)
        step("P08", "What the page asked for: this origin only, no turn was posted (the fixture is in the page), no private file", s08)
        if REC: json.dump({"captions": P4.captions}, open(os.path.join(REC, "captions.json"), "w"), ensure_ascii=False)
    srv.shutdown(); ok = sum(1 for r in results if r["ok"])
    doc = {"ran": time.strftime("%Y-%m-%d %H:%M:%S"), "seconds": round(time.time() - t0, 1), "runner": "headless Chrome over CDP with real mouse and keyboard input, 127.0.0.1 only, served by tools/serve.py (no AI endpoint)", "knowledge": "tracked public seed alone (?layers=public)", "sentence": SENTENCE, "passed": ok, "total": len(results),
           "label": "OFFLINE. The reply that stands for a model is a scripted test fixture written by hand (tools/final_ai/path.py): not model output, not a recommendation; its statements about the new plant are test text. Everything else is real: the beds were drawn by hand, the engine validated the mix, the placement engine placed the plants.", "results": results}
    json.dump(doc, open(os.path.join(PUB, "path_offline.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False); print(f"\n{ok}/{len(results)} steps passed in {doc['seconds']} s"); sys.exit(0 if ok == len(results) else 1)


def live():
    """The local AI server with the owner's real configuration, one headless browser, and a folder of commands.

    Each file <dir>/NNN.py is run once, in order of its name, with `P` (the Path above), `J`, `c` in scope; what it leaves in
    `out` is written to NNN.json. This lets a person (or an agent acting for the owner) take the real path one step at a time and
    look at what the model answered before the next step. Nothing here retries a request or writes a reply.
    """
    from ai_backend import server as backend
    cmd = os.environ.get("GP_CMD_DIR") or os.path.join(LOCAL, "live-commands"); os.makedirs(cmd, exist_ok=True); os.makedirs(SHOTS, exist_ok=True)
    if REC: os.makedirs(REC, exist_ok=True); P4.REC = REC
    srv = backend.make_server(PORT); threading.Thread(target=srv.serve_forever, daemon=True).start(); h = srv.ai.health()
    print(json.dumps({"url": os.environ["GP_URL"], "status": h["status"], "model": h["model"], "budget": h["budget"], "commands": cmd}), flush=True)
    keep = os.path.join(LOCAL, "live-page-storage.json")     # the page's own storage (beds, palette, knowledge, conversation): a headless browser starts with an empty profile
    with Chrome(1440, 900, 1) as c:
        if os.path.exists(keep): c.goto(os.environ["GP_URL"] + "tests/blank.html"); c.eval("(() => { const d = " + open(keep, encoding="utf-8").read() + "; localStorage.clear(); for (const k of Object.keys(d)) localStorage.setItem(k, d[k]); return Object.keys(d).length; })()")
        P = Path(c); done = {f for f in os.listdir(cmd) if f.endswith(".py") and os.path.exists(os.path.join(cmd, f[:-3] + ".json"))}   # a command that has its answer is never run again: a restart must not send a request twice
        while not os.path.exists(os.path.join(cmd, "STOP")):
            for name in sorted(f for f in os.listdir(cmd) if f.endswith(".py") and f not in done):
                done.add(name); ns = {"P": P, "J": P.J, "c": c, "P4": P4, "out": None, "json": json, "time": time, "os": os, "srv": srv}
                try: exec(open(os.path.join(cmd, name), encoding="utf-8").read(), ns); res = {"ok": True, "out": ns.get("out")}
                except Exception as e: res = {"ok": False, "error": f"{type(e).__name__}: {e}"[:1500], "trace": traceback.format_exc()[-1500:]}
                res["consoleErrors"] = c.errors[:6]; c.errors.clear(); json.dump(res, open(os.path.join(cmd, name[:-3] + ".json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False, default=str); print("ran", name, "ok" if res["ok"] else "FAILED", flush=True)
            time.sleep(0.4)
        try: open(keep, "w", encoding="utf-8").write(c.eval("JSON.stringify(Object.assign({}, localStorage))"))
        except Exception as e: print("the page storage could not be kept:", e, flush=True)
        if REC: json.dump({"captions": P4.captions}, open(os.path.join(REC, "captions.json"), "w"), ensure_ascii=False)
    srv.shutdown(); srv.server_close(); print("stopped", flush=True)


if __name__ == "__main__":
    live() if LIVE else offline()
