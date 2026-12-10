"""Write the two generated files of the local AI server from the definitions of the page:

    tools/ai_backend/tool_schemas.json   the tool allowlist: src/design/assistant.js for the spatial steps; since Phase 03.2 also
                                         src/mix/tools.js MODEL_TOOLS for the "mix" step (what a model would be given there,
                                         without the offline prototype composer)
    tools/ai_backend/mix_prompt.json     the system prompt of the "mix" step: src/mix/prompt.js (MIX_SYSTEM_PROMPT and its version),
                                         with the sha256 of the text, which the server checks when it starts

    .venv/bin/python tools/phase02_2/export_tool_schemas.py           # writes both files
    .venv/bin/python tools/phase02_2/export_tool_schemas.py --check   # exits 1 if either file differs from the JS

The local server declares to a model only the tools in the first file and sends only the prompt in the second; it accepts
neither from the browser. The files are generated so that the two sides cannot drift apart. Evaluated in headless Chrome
against the repository on 127.0.0.1 only: nothing leaves this computer.
"""
import hashlib, json, os, sys, threading
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

OUT = os.path.join(ROOT, "tools", "ai_backend", "tool_schemas.json")
PROMPT_OUT = os.path.join(ROOT, "tools", "ai_backend", "mix_prompt.json")
ME = "tools/phase02_2/export_tool_schemas.py"
JS = """(async () => { const A = await import('/src/design/assistant.js'); const all = [...A.COMMON_TOOLS, ...A.CONDITION_TOOLS, ...A.BED_TOOLS];
  const M = await import('/src/mix/tools.js');   // Phase 03.2: a "propose" tool hands in a proposal or a preview, which counts as writing here
  const P = await import('/src/mix/prompt.js');  // the system prompt of the "mix" step, taken as it is
  return JSON.stringify({ tools: [...all.map((t) => ({ name: t.name, description: t.description, input_schema: t.input_schema, writes: !!t.writes, step: t.step })),
    ...M.MODEL_TOOLS.map((t) => ({ name: t.name, description: t.description, input_schema: t.input_schema, writes: t.kind === 'propose', step: 'mix' }))],
    prompt: { version: P.MIX_SYSTEM_PROMPT_VERSION, text: P.MIX_SYSTEM_PROMPT } }); })()"""


def build():
    """-> (the tool schema document, the mix prompt document), both from one evaluation of the page's modules."""
    srv = serve.make(8856); threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        with Chrome(600, 400, 1) as c:
            c.goto("http://127.0.0.1:8856/tests/blank.html"); c.wait_for("document.readyState === 'complete'"); page = json.loads(c.eval(JS))
    finally:
        srv.shutdown(); srv.server_close()
    tools, prompt = page["tools"], page["prompt"]
    names = lambda step: [t["name"] for t in tools if t["step"] == "*" or t["step"] == step]     # noqa: E731
    steps = {"site": [t["name"] for t in tools if t["step"] == "*" and not t["writes"]], "conditions": names("conditions"), "beds": names("beds"),
             "mix": [t["name"] for t in tools if t["step"] == "mix"]}
    digest = hashlib.sha256(json.dumps(tools, sort_keys=True).encode()).hexdigest()[:12]
    schemas = {"version": "03.2-" + digest, "generatedFrom": "src/design/assistant.js + src/mix/tools.js (MODEL_TOOLS)", "generatedBy": ME,
               "note": "Generated. The version is a digest of the definitions; regenerate after changing the tools of the page.", "steps": steps, "tools": tools}
    if not isinstance(prompt.get("text"), str) or not prompt["text"].strip() or not isinstance(prompt.get("version"), str) or not prompt["version"].strip():
        raise SystemExit("src/mix/prompt.js did not give a prompt text and a version")
    mix_prompt = {"version": prompt["version"], "sha256": hashlib.sha256(prompt["text"].encode("utf-8")).hexdigest(), "generatedFrom": "src/mix/prompt.js",
                  "generatedBy": ME, "text": prompt["text"]}
    return schemas, mix_prompt


def as_text(doc):
    return json.dumps(doc, indent=1, ensure_ascii=False) + "\n"


def on_disk(path):
    if not os.path.exists(path):
        return None
    with open(path, "r", encoding="utf-8") as fh:
        return fh.read()


if __name__ == "__main__":
    schemas, mix_prompt = build()
    files = ((OUT, schemas), (PROMPT_OUT, mix_prompt))
    if "--check" in sys.argv:
        all_same = True
        for path, doc in files:
            same = on_disk(path) == as_text(doc); all_same = all_same and same
            print(os.path.basename(path), "matches the page" if same else "DIFFERS from the page: run export_tool_schemas.py")
        sys.exit(0 if all_same else 1)
    for path, doc in files:
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(as_text(doc))
    print("wrote", os.path.relpath(OUT, ROOT), schemas["version"], {k: len(v) for k, v in schemas["steps"].items()})
    print("wrote", os.path.relpath(PROMPT_OUT, ROOT), mix_prompt["version"], "sha256", mix_prompt["sha256"][:12], "%d characters" % len(mix_prompt["text"]))
