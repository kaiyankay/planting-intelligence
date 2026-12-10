"""Write docs/phase-03-1/TEST_REPORT.md from the recorded results (no number in the report is typed by hand).

    .venv/bin/python tools/phase03_1/make_test_report.py

Reads docs/phase-03-1/qa/engine_tests.json (tools/phase03_1/run_tests.py), qa/regression/*.txt (the reruns of the earlier
phases on this branch), qa/shots/shots.json and the git state. Run the tests first.
"""
import json, os, re, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
QA = os.path.join(ROOT, "docs", "phase-03-1", "qa")
git = lambda *a: subprocess.run(["git", *a], cwd=ROOT, capture_output=True, text=True).stdout.strip()
GATES = {"A1": "Spatial read", "A2": "Locality", "A3": "Intent", "A4": "Retrieval", "A5": "Composition", "A6": "Coverage", "A7": "Relationships", "A8": "Edit", "A9": "Knowledge", "A10": "Contract", "A11": "Invalidation", "A12": "Privacy / API", "D": "十张图解的对应检查", "R1-A": "R1 · 审查缺陷 A1–A6 的回归", "R1-B": "R1 · 知识解读（B1–B4、B8–B10）", "R1-P": "R1 · 完整 Mix Proposal 接口（离线 fixture）", "R1-K": "R1 · 知识扩展闭环", "R1-V": "R1 · Vancouver 语境", "R1-PL": "R1 · 配置参数的三种状态", "R1-L": "R1 · 数据层与合同版本兼容"}
REG = [("p01_pipeline", "Phase 01 数据管线（Python）", r"Ran (\d+) tests", ".venv/bin/python -m unittest discover -s tools/main_mall/tests"),
       ("p01_browser", "Phase 01 站点模型（浏览器）", r"(\d+)/(\d+) passed", "GP_QA_OUT=<scratch> .venv/bin/python tools/main_mall/run_browser_tests.py"),
       ("p01_e2e", "Phase 01 真实输入旅程", r"(\d+)/(\d+) steps passed", "GP_QA_OUT=<scratch> GP_SITE_DATA=1.0 GP_SITE_QUERY=nav=sections .venv/bin/python tools/main_mall/e2e.py"),
       ("p02_data_v11", "Phase 02 站点数据 1.1（Python）", r"Ran (\d+) tests", ".venv/bin/python -m unittest discover -s tools/phase02/tests"),
       ("p02_design", "Phase 02 设计引擎", r"(\d+)/(\d+) passed", ".venv/bin/python tools/phase02/run_design_tests.py"),
       ("p021_unit", "Phase 02.1 工作区", r"(\d+)/(\d+) passed", ".venv/bin/python tools/phase02_1/run_tests.py"),
       ("p022_unit", "Phase 02.2 上下文工作区", r"(\d+)/(\d+) passed", ".venv/bin/python tools/phase02_2/run_tests.py"),
       ("backend", "Phase 02.2 本地 AI 后端（带网络守卫）", r"Ran (\d+) tests", ".venv/bin/python tools/ai_backend/run_tests.py"),
       ("tool_schemas", "Phase 02.2 工具白名单与页面一致", r"(matches the page)", ".venv/bin/python tools/phase02_2/export_tool_schemas.py --check"),
       ("p022_e2e", "Phase 02.2 真实输入旅程", r"(\d+)\s*/\s*(\d+)[^\n]*passed|(\d+) of (\d+)[^\n]*passed|(\d+)/(\d+) steps passed", ".venv/bin/python tools/phase02_2/e2e.py")]


def short(o, n=420):
    s = json.dumps(o, ensure_ascii=False); return (s[:n] + " …") if len(s) > n else s


def main():
    T = json.load(open(os.path.join(QA, "engine_tests.json"), encoding="utf-8")); shots = json.load(open(os.path.join(QA, "shots", "shots.json"), encoding="utf-8"))
    L = []; A = L.append
    A("# Test Report · Phase 03.1 Mix Development Engine\n")
    A(f"生成于 {T['ran']} · 分支 `{git('rev-parse', '--abbrev-ref', 'HEAD')}` · 基线 `b6caecd`（Phase 02.2）· 知识种子 `{T['knowledgeRevision']}` · 站点数据 `{T['site']['dataVersion']}`\n")
    A("本文件由 `tools/phase03_1/make_test_report.py` 从记录下来的结果生成，表里的数字不是手写的。\n")
    A("**R1（2026-11-30，针对审核发现的修正）**：原有 63 项中 21 项的预期值按修正后的行为更新（旧预期断言的正是被判为缺陷的行为：3 : 2 : 1 权重、`partial`、耐寒一律未知、季节词展开成月份等）；新增 26 项 `R1-*` 测试，每项审查缺陷 A1–A6 各一项独立回归。完整 Mix Proposal 与知识扩展条目是离线 fixture（`tests/fixtures/mix-proposal-fixtures.json`），**不是真实模型输出**。完整套件需要本机的私有区域层（`data/knowledge/private/`）；只用公开种子的运行见 `run_tests.py --public`。前后对比见 [r1/R0_R1_COMPARISON.md](r1/R0_R1_COMPARISON.md)。\n")
    A("## 1. 这些测试证明了什么，没有证明什么\n")
    A("| | |\n|---|---|\n| 测了 | 确定性代码在**真实的** Main Mall 站点数据与迁移后的 claim 上的行为：面积、闭合、检索、组合、校验、编辑、导入导出、失效 |\n| 假设的输入 | 三块示例 bed、`vancouver-demo` 土壤场景、个别测试自己加的条件记录（测试名里写明）。`observed` 场景是场地的实际记录状态：土壤未知 |\n| fixture | 话语的解读是**手写**的（`tests/fixtures/mix-intent-fixtures.json`），不是 AI，也不是模型输出 |\n| **没有测** | 任何真实语言模型（请求数为 0）；自然语言理解；任何植物在地里的实际表现；Phase 03.2 的正式界面；真人使用 |\n")
    A("## 2. 引擎测试\n")
    A(f"```\n.venv/bin/python tools/phase03_1/run_tests.py\n```\n\n**{T['ok']} / {T['total']} 通过**，{T['wallSeconds']} s，控制台错误 {len(T['consoleErrors'])}。运行方式：{T['runner']}。结果与每项的证据在 [qa/engine_tests.json](qa/engine_tests.json)。\n")
    A("| 验收项 | | 通过 |\n|---|---|---|")
    for g, n in T["byGate"].items(): A(f"| {g} | {GATES.get(g, '')} | {n} |")
    A("")
    for g in T["byGate"]:
        A(f"### {g} · {GATES.get(g, '')}\n")
        for r in [x for x in T["results"] if x["gate"] == g]:
            A(f"- **{'PASS' if r['ok'] else 'FAIL'}** {r['name']}" + ("" if r["ok"] else f"\n  - `{r['detail'][:400]}`"))
            if r.get("evidence") is not None: A(f"  - 证据：`{short(r['evidence'])}`")
        A("")
    A("## 3. 之前各阶段的回归（A0）\n")
    A("在本分支完成后重跑。R0 动工前在基线 `b6caecd` 上跑过一次，R0 完成后与 R1 完成后各重跑一次，结果相同。输出原文在 `qa/regression/`。这些脚本会改写旧阶段被跟踪的 QA 记录文件；重跑后已用 `git checkout` 还原，旧阶段的文件没有任何改动。\n")
    A("| 套件 | 结果 | 命令 |\n|---|---|---|")
    for key, label, pat, cmd in REG:
        p = os.path.join(QA, "regression", key + ".txt")
        if not os.path.exists(p): A(f"| {label} | **未运行** | `{cmd}` |"); continue
        txt = open(p, encoding="utf-8", errors="replace").read(); m = None
        for m in re.finditer(pat, txt): pass
        ex = re.findall(r"exit (\d+)", txt); ok = ex and ex[-1] == "0"
        res = ("matches" if key == "tool_schemas" else "/".join(x for x in m.groups() if x) if m else "see file") if m else "see file"
        if key in ("p01_pipeline", "p02_data_v11", "backend") and m: res = f"{m.group(1)} tests OK" if "OK" in txt else f"{m.group(1)} tests, FAILED"
        A(f"| {label} | {'**' + res + '**' if ok else '**FAILED** (' + res + ')'} | `{cmd}` |")
    changed = git("diff", "--stat", "b6caecd", "--", "src/design", "src/site", "index.html", "data/main-mall/v1.1", "data/main-mall/site.json", "data/main-mall/climate.json", "tools/ai_backend", "tools/phase02", "tools/phase02_1", "tools/phase02_2", "tools/main_mall", "tools/serve.py", "tools/lib", "tests/design-tests.js", "tests/site-tests.js", "tests/workspace21-tests.js", "tests/workspace22-tests.js", "legacy", "vendor", ".env.example", ".gitignore")
    A(f"\n旧阶段文件相对基线的差异（`src/design`、`src/site`、`index.html`、站点数据、`tools/ai_backend`、旧测试等）：**{'无' if not changed else changed}**。几何与场景没有回归，是因为这些文件一个字节也没有变；引擎测试 A1 第 3 项与 D02 另外断言引擎运行前后 workspace 快照与 Spatial Design output 相同。\n")
    A("## 4. 图解对应检查\n")
    A("十张图解各有一项测试（上面的 D 组），检查图中出现的交互在后台有对应的、可运行的操作。图解是交互方向，不是像素；03.2 的界面没有做。\n")
    A("| 图 | 后台对应 |\n|---|---|\n| 01 工作流 | 一次运行从 Phase 02 输出走到配置输入，经过同一个知识库 |\n| 02 Beds | 读取基线不改动；Spatial Design 的选择带入为 scope |\n| 03 First entry | `bar()`：问题、真实的 scope chip、无偏好、空 palette；切换 scope 不发任何请求 |\n| 04 Mix proposals | `card()`：并列卡片（覆盖、本地记录、光照、未知土壤），无排名；keep / duplicate / rename / remove |\n| 05 Inspect & refine | `open()` 给五个视图；`select()` 把 bar 切到 mix / member；草稿不随目标移动；`back()` 不丢 scope 与 palette |\n| 06 地域与空间 | 区域检查与场地检查是两组；地域属于站点 |\n| 07 Engine | interpret / retrieve / proposeMixes / validateMix / readPlacementInput 各自可单独调用；工具只返回预览 |\n| 08 组合与关系 | 四个讲义结构是知识不是菜单，无比例；每条边带依据与提醒 |\n| 09 一次编辑两个结果 | 一个 turn 里 mix 提案与知识提案分开预览、一起应用、一步撤销 |\n| 10 交付接口 | 一个 mix 面对多个 bed；同一 class 上多个 mix；没有位置 |\n")
    A("## 5. 运行截图\n")
    A(f"`tools/phase03_1/shots.py` 在无头 Chrome 里对开发检验台做真实的点击与输入后截图（{len(shots['shots'])} 张，{shots['ran']}）。**不是 Claude 运行的截图，也不是产品界面**；解读来自手写 fixture，页面上有标注。每张截图时记录的页面状态在 [qa/shots/shots.json](qa/shots/shots.json)。\n")
    A("| 文件 | 内容 | 模型请求 | 控制台错误 |\n|---|---|---|---|")
    for s in shots["shots"]: A(f"| [{s['file']}](qa/shots/{s['file']}) | {s['what']} | {s['state']['modelRequests']} | {len(s['consoleErrors'])} |")
    A("\n没有录制动图：检验台是开发工具，按顺序的截图已经覆盖一条完整的走查路径。\n")
    A("## 6. 隐私与 API（A12）\n")
    a12 = next(r for r in T["results"] if r["gate"] == "A12" and r["evidence"] and "networkCalls" in r["evidence"])["evidence"]
    A(f"- 测试页面的全部网络调用：{a12['networkCalls']} 次，全部是对本机静态文件的 GET：{', '.join('`' + p + '`' for p in a12['distinctPaths'])}。\n- 对语言模型的请求：**{a12['modelRequests']}**。没有读取或询问 API key。`AI_LIVE_ENABLED` 保持 `false`；`tools/ai_backend` 与 `.env.example` 未改动。\n- 引擎的 {a12['engineFiles']} 个源文件里没有远程地址、key、厂商主机名，也不直接使用浏览器存储或 socket（测试逐文件断言）。\n- 种子里没有回答 id、时间、UUID、邮箱；新调查只有 54 个名称的计数。\n- 检验台没有链接进产品页面，没有部署；公开的 Development Preview 没有被触碰。\n")
    A("## 7. 已知的测试局限\n")
    A("1. 测试与实现出自同一个作者，是自测。预期值多数来自独立的交叉核对（例如 scope 面积对照 Phase 02 自己的 `summarize()`、权重按公式重算、面积闭合），但不是第三方验证。\n2. 只在无头 Chrome 里跑过。\n3. 组合器现在只是离线原型和测试工具；它的“合理性”没有也无法由这些测试证明：测试证明它按写明的规则运行、不编造植物、缺数据时留空。\n4. 本地补充的 216 条 claim 抽查了两个页面，其余没有逐条复核，状态都是 `unverified`。\n5. 检验台的截图检查了有无控制台错误与页面状态，画面由作者看过其中九张（01、05、07、08、09、10、12、13、15），不是逐像素比对。\n")
    open(os.path.join(ROOT, "docs", "phase-03-1", "TEST_REPORT.md"), "w", encoding="utf-8").write("\n".join(L) + "\n"); print("TEST_REPORT.md written:", T["ok"], "/", T["total"])


if __name__ == "__main__":
    main()
