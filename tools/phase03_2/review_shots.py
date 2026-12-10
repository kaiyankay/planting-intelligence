"""Phase 03.2 (refined) · review pictures of the stage "Intention & Mix", taken from a running copy of the page by real clicks.

    .venv/bin/python tools/phase03_2/review_shots.py https://kaiyankay.github.io/Generative-Planting-Dev/ docs/phase-03-2/review
    .venv/bin/python tools/phase03_2/review_shots.py local docs/phase-03-2/qa-local/review      # this checkout, on 127.0.0.1

Headless Chrome opens the address, acts through the page's own controls (the same ones a person uses) and saves one picture
per step, with shots.json saying what each shows and what the page reported. Pictures taken from the PUBLIC site show the
public knowledge seed only and may be published; pictures taken from a local copy that has the private layers may not
(write those under qa-local/).

No model is involved: the stage says "AI not enabled"; the offline demo inputs are listed test inputs, labelled as such.
"""
import json, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
from cdp import Chrome  # noqa: E402

BASE = sys.argv[1] if len(sys.argv) > 1 else "local"; OUT = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "docs", "phase-03-2", "qa-local", "review"))
srv = None
if BASE == "local":
    import serve  # noqa: E402
    srv = serve.make(8884); threading.Thread(target=srv.serve_forever, daemon=True).start(); BASE = "http://127.0.0.1:8884/index.html"
READY = "document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1' && window.GP && GP.design && GP.design.mix && (GP.design.mix.ready() || GP.design.mix.error())"
PRE = """const wait = (ms) => new Promise((r) => setTimeout(r, ms)), one = (q) => document.querySelector(q), all = (q) => [...document.querySelectorAll(q)];
const click = async (q, t = 500) => { const e = typeof q === 'string' ? one(q) : q; if (!e) throw new Error('nothing to click: ' + q); e.click(); await wait(t); };
const setVal = (q, v) => { const e = one(q); if (!e) throw new Error('no element ' + q); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
const M = () => GP.design.mix, S = () => GP.design.mix.session(), ui = () => GP.design.ui.instance();
const say = () => ({ step: ui().S.step, view: M().state().view, label: one('[data-ai-label]') ? one('[data-ai-label]').textContent : null, knowledge: M().engine().store.revision, plants: M().engine().store.plantList.length, layersMissing: (M().engine().store.layersMissing || []).length, beds: ui().ws.beds.length, proposals: S().proposals.length, palette: S().palette.length, requests: S().requests });
"""
# (file, what it shows, script). Each script continues from the state the one before it left.
# Final visual: the eight screens of the confirmed handoff (same file names as its pictures), as a first-time visitor
# reaches them with the public seed and the sample beds, then two checks of an edit, then two smaller windows.
MAIN = [
    ("01_Intention", "Intention: the real site and its sample beds, the design scope, one question, the examples while AI is offline. This place opens on demand.", "await ui().loadDemo(); await wait(900); await click('#flow [data-stage=\"mix\"]', 1500); return say();"),
    ("02_Discover", "Discover: the mixes of one example side by side. Section study and plan swatch from each mix's own members and proportions; not ranked.", "await click('[data-starter=\"S1-meadow\"]', 1500); return say();"),
    ("03_Customize", "Customize, Composition: the mix opened and added to My Palette, one plant selected: its share as a slider, replacement, details, experience, gaps.", "await click('[data-mix-open]', 900); await click('#mixboard [data-mix-keep]', 600); await click('[data-mix-members] [data-member]', 600); return say();"),
    ("03e_Season", "Customize, Season: a month is filled only where a source gives flowering months; hatched means no monthly record.", "await click('[data-mix-tab=\"season\"]', 700); return say();"),
    ("03b_Relationships", "Customize, Relationships: recorded, derived and design-intent relations of this mix, told apart; none is ecological proof.", "await click('[data-mix-tab=\"relationships\"]', 700); return say();"),
    ("03c_Site_Fit", "Customize, Site fit: the real bed x cell fragments of the scope by what is known about the fit (fits, known not to fit, not known). A comparison, not a placement.", "await click('[data-mix-leave], [data-mix-back]', 300); await click('[data-mix-step=\"site\"]', 500); await click('[data-starter=\"S3-carpet\"]', 1400); await click('[data-mix-open]', 900); await click('#mixboard [data-mix-keep]', 500); await click('[data-mix-tab=\"conditions\"]', 800); await click(all('[data-mix-members] [data-member], .timeline .tn')[0] || one('[data-mix-tab=\"conditions\"]'), 300); return say();"),
    ("03d_Knowledge", "Customize, Knowledge: design role, the plant attributes the knowledge holds (unknown stays unknown), my experience; records and sources open on demand.", "await click('[data-mix-tab=\"composition\"]', 500); await click(all('[data-mix-members] [data-member]')[1], 500); await click('[data-mix-tab=\"sources\"]', 800); return say();"),
    ("05_Edit_Preview", "An edit: the share of the selected plant moved with the slider; the change is previewed with Apply and Discard before anything is written.", "await click('[data-mix-tab=\"composition\"]', 500); setVal('[data-member-share]', '45'); await click('[data-member-share-set]', 900); return { ...say(), pending: M().state().pending };"),
    ("06_Edit_Applied", "The edit applied: drawing, bar and plant cards follow the new proportion; Undo is offered in the step bar.", "await click('[data-pending-apply]', 900); return { ...say(), shares: S().mix(S().openMixId).members.map((x) => x.proportion && x.proportion.value) };"),
    ("04_My_Palette", "My Palette: the saved mixes on a page of their own (three examples kept here), with what comes next named as planned. Nothing is placed in the beds.", "await click('[data-mix-undo]', 600); await click('[data-mix-back]', 300); await click('[data-mix-step=\"site\"]', 500); await click('[data-starter=\"S2-woodland\"]', 1400); await click(all('#mixboard [data-mix-keep]')[0], 500); await click('[data-mix-step=\"palette\"]', 900); return say();"),
]
# R2 · arrangement: three more pictures of the same production page (public examples: an even rhythm is a point pattern, a line is a row)
ARR = [
    ("09_Discover_Pattern", "Discover, the rhythm example: one mix, a point pattern because the sentence asks for an even rhythm. The card names the arrangement and gives no area fit.", "await click('[data-mix-step=\"site\"]', 500); await click('[data-starter=\"S4-rhythm\"]', 1500); return { ...say(), arrangements: all('#mixboard [data-arrangement]').map((e) => e.dataset.arrangement) };"),
    ("10_Customize_Pattern", "Customize, Composition, Pattern fill: the arrangement selector, the section as an even beat and the swatch as a regular point pattern in the order of the mix.", "await click('[data-mix-open]', 900); await click('#mixboard [data-mix-keep]', 700); return { ...say(), rules: S().mix(S().openMixId).validation.ruleState };"),
    ("11_Customize_Linear", "Customize, Composition, Linear planting (the line example): elevation along the line and a plan with the centreline. The line itself is drawn in Composition.", "await click('[data-mix-leave], [data-mix-back]', 300); await click('[data-mix-step=\"site\"]', 500); await click('[data-starter=\"S5-line\"]', 1500); await click('[data-mix-open]', 900); await click('#mixboard [data-mix-keep]', 700); return { ...say(), geometry: S().mix(S().openMixId).validation.geometry.state };"),
    ("12_Arrangement_Preview", "Changing the arrangement: previewed with Apply and Discard like every other change; plants and proportions are kept.", "await click('[data-arr=\"area_fill\"]', 900); return { ...say(), pending: !!one('[data-pending-arrangement]') };"),
    ("13_My_Palette_Arrangements", "My Palette with mixes of different arrangements, each drawn in its own kind; what Composition will offer follows the palette.", "await click('[data-pending-discard]', 500); await click('[data-mix-step=\"palette\"]', 900); const sc = one('#mixboard > .content'); if (sc) sc.scrollTop = 0; return { ...say(), operations: one('[data-mix-operations]').dataset.mixOperations };"),
]
SMALL = [("07_Discover_1024x768", "Discover in a 1024 x 768 window.", "await ui().loadDemo(); await wait(700); await click('#flow [data-stage=\"mix\"]', 1300); await click('[data-starter=\"S2-woodland\"]', 1500); return say();"),
         ("08_Customize_1024x768", "Customize in a 1024 x 768 window.", "await click('[data-mix-open]', 900); await click('[data-mix-members] [data-member]', 600); return say();")]


def run(c, js):
    r = c.eval("(async () => { try { " + PRE + js + " } catch (e) { return { error: String(e && e.stack || e).slice(0, 500) }; } })()")
    return r if isinstance(r, dict) else json.loads(r) if isinstance(r, str) else r


def url(q): return BASE + ("&" if "?" in BASE else "?") + q


def main():
    os.makedirs(OUT, exist_ok=True); rec, t0 = [], time.time()

    def shot(c, name, what, js):
        r = run(c, js); time.sleep(0.4); c.screenshot(os.path.join(OUT, name + ".png")); rec.append({"file": name + ".png", "shows": what, "page": r})
        print(("ok   " if not (isinstance(r, dict) and r.get("error")) else "ERR  ") + name + ("" if not (isinstance(r, dict) and r.get("error")) else "  " + r["error"][:300]))

    with Chrome(1440, 900, 1) as c:
        c.goto(url("store=0&step=beds")); c.wait_for(READY, timeout=120); time.sleep(1.0)
        for name, what, js in MAIN: shot(c, name, what, js)
        for name, what, js in ARR: shot(c, name, what, js)
        errors = list(c.errors)
    with Chrome(1024, 768, 1) as c:
        c.goto(url("store=0&step=beds")); c.wait_for(READY, timeout=120); time.sleep(0.8)
        for name, what, js in SMALL: shot(c, name, what, js)
        errors += list(c.errors)
    if srv: srv.shutdown()
    bad = [r for r in rec if isinstance(r["page"], dict) and r["page"].get("error")]
    json.dump({"taken": time.strftime("%Y-%m-%d %H:%M:%S"), "from": BASE, "seconds": round(time.time() - t0, 1), "note": "Real page, real clicks. No model is involved. The starting points are examples written by hand, not AI and not recommendations.",
               "consoleErrors": errors[:20], "shots": rec}, open(os.path.join(OUT, "shots.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(f"{len(rec) - len(bad)}/{len(rec)} pictures without a script error; console errors: {len(errors)}; in {OUT}"); sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
