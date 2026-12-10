# Phase 03.2 · Mix-centered Workspace · 交接报告

2026-11-30 · 分支 `feature/phase-03-2-mix-workspace`（基于 Phase 03.1 R1 `fb20205`）· 工作分支**只在本地、不推送**；未合并、未进入 Phase 04 · 真实 Claude 请求 **0** 次，没有读取 API key，没有换模型，没有付费调用

> **更新（2026-11-30 晚）**：应要求，已用一个**干净的公开分支** `release/phase-03-2-public` 把这一版发布到原来的开发预览网址。工作分支本身仍未推送。详见第 12 节和 [PUBLIC_RELEASE.md](PUBLIC_RELEASE.md)。

停在 Phase 03.2 本地审核节点。A、B、C 三个阶段的功能闭环已经在真实页面上跑通并有验收记录；D 完成了功能部分，没有做独立的视觉设计评审；E 的回归、后端白名单和安全检查已完成。第 8 节是还存在的限制，第 9 节是需要你决定的事项。

## 1. 怎么打开

```bash
cd Generative-Planting-Dev
python3 -I tools/serve.py --port 8801
```

| 地址 | 用途 |
|---|---|
| `http://127.0.0.1:8801/index.html?step=mix` | 正式工作区。默认状态：AI not enabled，手工路径可用，不发送任何请求 |
| `…/index.html?step=mix&demo=fixtures` | 加上左栏的 **Offline demo**：列出的几条测试输入，经过真实引擎得到 Mix。处处标注 test input / not AI，不是默认入口 |
| `…&store=0` | 不读写浏览器本地存储（干净状态）|
| `…&layers=public` | 只用仓库里公开的种子知识，不加载本机私有层（公开 checkout 能看到的样子）|

场地里还没有 bed 时，阶段 03 不生成任何东西，只给出“Return to Spatial Design”。要直接看有内容的状态：先在 Spatial Design → Beds 左栏的 Files 里点 `Load demo design`（三个示例 bed），再点顶部 `03 Intention & Mix`。

## 2. 现在能做什么（实际操作流程）

顶部流程是 `01 Site Setup · 02 Spatial Design · 03 Intention & Mix · 04 Composition (planned)`。03 是真实的一步，和 01、02 共用同一个场地画面、同一条 command bar、同一个 inspector；04 只有名字。

1. **进入**：从 Beds 带着选中的 bed 进入，该 bed 就是 scope；没有选中则是全部 bed；左栏可以随时切换。scope 只是“正在谈论的范围”，不分配任何东西。相机不动，Spatial Design 的撤销栈不动；返回时回到刚才的 Conditions 或 Beds。
2. **右侧 Site context**：地区（UBC Vancouver · Metro Vancouver · coastal PNW，来自场地，不询问用户）、直射日照按面积分段、树冠下面积、土壤（有记录的写值，没有的写 unknown）、耐寒区记录。示例 bed 和假设土壤情景用红字标明是假设。
3. **得到 Mix 的三条路**
   - 手工：`Compose by hand` → 按名字查植物或列出“有本地区记录的植物” → 给每个成员一个角色和份额 → Create。
   - Offline demo（仅 `?demo=fixtures`）：点一条列出的测试输入 → `Run demo input` → 真实引擎给出并列的 Mix，卡片标注来源，不排名。
   - 自由输入：AI 未启用时，文字留在输入框里作为本地草稿（按阶段各存一份），Send 不可用，提示 “AI is not enabled”。
4. **看一个 Mix**（Explore）：五个页签都来自同一个 Mix 修订版本。
   - Composition：成员的示意剖面（按操作高度和冠幅画，尺寸未知画虚线）、株数份额条与地面份额条、成员表。这是示意，不是种植布局，不含株数和坐标。
   - Relationships：只画这个 Mix 自己的成员；区分 recorded / derived / proposed 三种关系，点一条边展开依据。
   - Season：季节词保留为季节词，不展开成月份；没有记录的格子留空。
   - Conditions：每个成员在 scope 的真实地块上，哪些面积已比较且适配、哪些已知不适配、哪些未知（写明原因）。
   - Sources：每条用到的记录及其来源、地区、状态，可展开。
5. **保存**：`Add to palette`。选中不等于保存；proposal 保持原样，只有 palette 里自己的那份可以编辑。可以复制、移除、撤销。
6. **编辑**（在 palette 里的 Mix 上，每一步都是“预览 → Apply / Discard”，可 Undo / Redo）：改地面份额或株数份额、改角色、加成员、删成员、按名字替换、改名、勾选哪些角色是必需的。
7. **知识闭环**：把成员替换成库里没有的植物（验收用 Hakonechloa macra）→ 同一步里建立临时条目并替换，其它成员不动 → inspector 列出这个 Mix 需要、但库里没有的属性 → `Add what I know` 填值和可选来源 → 预览、确认 → `Read again from the knowledge` → 半径、光照比较、株数随之出现。个人经验按“我的观察”保存，不写成物种事实；只有明确要求时才记住偏好。
8. **放置参数**：来源记录的尺寸相差较大时并排列出，由用户选定；`Propose spacing` 给出标注为 provisional 的间距（规则 P-S1）；`Confirm all` 一次确认整组。“参数状态”（Concept / Provisional / Validated input）与“场地适配”是两个分开的陈述。
9. **导出 / 导入 / 重新打开**：`Export palette` 得到 `planting-intelligence/mix-palette` 0.2.0 文件，文件自检通过，Phase 04 的 reader 能读（0.1.0 文件仍可读）；文件里没有 bed 分配、株数、坐标。刷新页面后 palette、修订号、份额、知识增量、上一次的 Intention 都还在。
10. **回到 Spatial Design 再回来**：只改选中对象不会让任何 Mix 过期；真的改了 bed 的形状，scope 落在它上面的 Mix 标为 stale，内容保留，可以 `Re-check`。

截图（真实页面、headless Chrome，每个验收步骤一张）在 `docs/phase-03-2/qa-local/`，例如 `2-A02.png`（进入）、`2-B02.png`（并列的 Mix）、`2-C02.png`（替换与知识缺口）、`2-C04.png`（五个页签与成员 inspector）、`2-D01.png`（尺寸并列与确认）、`4-D03-*.png`（五种窗口尺寸）、`5-E02fix.png`（预备的模型回路，fixture）、`6-B05.png`（树冠下的 bed）。这个目录被 git 忽略：图里和 `e2e.json` 的 evidence 里有私有知识层的植物数值，不能公开。仓库里只跟踪通过 / 未通过的清单 `docs/phase-03-2/qa/e2e_summary.json`。

## 3. 验收（任务包 ACCEPTANCE_TESTS，真实页面 + 真实引擎 + 真实 Main Mall 数据）

```bash
.venv/bin/python tools/phase03_2/e2e.py                 # 全部；GP_ONLY=1..6 只跑一段
```

结果：**24 / 24 步通过，console error 0**（2026-11-30，最终代码，本机完整数据层）。步骤都通过页面上的真实控件操作（点击、输入），再从页面和引擎 session 读结果。

| ID | 内容 | 结果 |
|---|---|---|
| A01 | 无 bed：同一场地，不生成，返回 Spatial Design | 通过 |
| A02 | 三个跨 class 的示例 bed：承接选中 bed，可切到全部；地区来自场地；相机不变 | 通过 |
| A03 | 阶段切换：bar 的问题、chip、草稿按阶段；不发送；撤销栈与相机完好；session notes 按钮只在 Spatial Design 出现 | 通过 |
| B01 | 无偏好：自由文字只是草稿（0 请求）；列出的 demo 输入经引擎得到 Mix；手工路径可用 | 通过 |
| B02 | 同一 scope 两个不同输入得到不同结构、成员、份额；不排名；不称 AI | 通过 |
| B03 | 已知不适配（假设土壤）与土壤未知（按记录）分别如实显示 | 通过 |
| B04 | 选中≠保存；保存 / 复制 / 移除；导出导入；刷新后恢复（含上次的 Intention）；0.2.0，0.1.0 可读 | 通过（两次访问）|
| B05 | 有树冠下面积的 bed（42.3 m² 在树冠下）与开敞 bed：面积如实显示；“树下”的 Mix 在卡片上写明 scope 里有多少面积是这样的地方；在开敞 bed 上明确要求“树下”时，Mix 保留但写明“这个 scope 里没有这样的地方”，且不标为适配 | 通过 |
| C01 | 份额、角色、加、删：预览、应用、放弃、撤销；图跟着变；不写植物事实 | 通过 |
| C02 | 替换为 Hakonechloa macra（不在公开种子里）：临时条目、缺口、知识预览与确认、重新读取 | 通过 |
| C03 | 观察按用户自己的记录保存；只有要求时才记偏好；放弃不写入；撤销可回退 | 通过 |
| C04 | Relationships / Season / Conditions / Sources：三种关系、季节词不变月份、未知不补零、记录可展开 | 通过 |
| C05 | 针对旧修订的修改、错误数值、重复操作整体拒绝；草稿留在原对象上 | 通过 |
| C06 | 回到 Spatial Design：只改选择不 stale；改 bed 则 stale、内容保留、可重验 | 通过（第二次访问）|
| D01 | 尺寸分歧并列直到选定；provisional 间距；一次确认；fit 是另一句话 | 通过 |
| D02 | 列植需要一条线：reader 如实说明，不给株数和位置 | 通过 |
| D03 | 1440×900、1280×800、1024×768、760×900、390×844：board 与 bar 在窗口内，输入不触发绘图快捷键，回到场地相机不变 | 通过（5 种尺寸）|
| E01 | 页面只连本机，请求计数 0，bar 显示 AI not enabled；后端测试见第 5 节 | 通过 |
| E02fix | 预备的模型回路，用**脚本化测试 fixture**（不是 AI）驱动：见第 6 节 | 通过 |

任务包要求的四类情景都有真实运行：开敞（B01、B02）、树冠下（B05）、土壤未知与假设情景的差别（B03）、列植（D02）。

**只用公开种子再跑一遍**（`GP_LAYERS=public .venv/bin/python tools/phase03_2/e2e.py`，页面带 `?layers=public`）：**21 / 24**。不同的三步都是数据范围的差别，不是功能缺失：B01 的手工路径在脚本里查的是 *Sesleria autumnalis*，公开种子（287 种）里没有它；B02 和 E02fix 用的手写 proposal fixture 引用了只在本机知识层里的植物，按 R1 规则整份被拒绝（“ids are not invented”），所以没有 proposal 可看。其余 21 步（含替换未知植物、知识闭环、撤销、导出导入、刷新、过期重验、树冠、列植、五种窗口）在公开种子上同样通过。清单见 `docs/phase-03-2/qa/e2e_public_summary.json`。

测试通过只说明功能与合同成立，不证明植物能长好，也不证明搭配好看。离线输出不是设计建议。

## 4. 回归（E02）

```bash
bash tools/phase03_2/regression.sh        # 逐个跑；日志在 docs/phase-03-2/qa-local/regression/（本机），计数在 qa/regression_summary.json
git checkout -- docs/phase-02 docs/phase-02-1 docs/phase-02-2   # Phase 02 的脚本会重写它们自己的 QA 记录，跑完恢复
```

| 套件 | 结果（2026-11-30，本机完整数据层）|
|---|---|
| Phase 01 pipeline（unittest）| 23 项，OK |
| Phase 01 浏览器测试 | 45 / 45 |
| Phase 01 e2e（site data 1.0）| 28 / 28 |
| Phase 02 数据 1.1（unittest）| 13 项，OK |
| Phase 02 design | 42 / 42 |
| Phase 02.1 | 23 / 23 |
| Phase 02.2 unit | 20 / 20 |
| Phase 02.2 e2e（7 段旅程）| 68 / 68（见下面的说明） |
| AI 后端（离线）| 48 项，OK（原 46 项 + 阶段 03 白名单 2 项）；出站连接尝试 0 |
| 工具白名单文件与页面一致 | 一致 |
| Phase 03.1 R1 引擎 | 89 / 89 |
| Phase 03.1 R1 引擎，只用公开种子（`--public`）| 49 / 89（与 R1 交接时相同；其余需要本机知识层里的植物，脚本自己注明这是按设计） |

关于 Phase 02.2 e2e 的如实说明：这台机器当时负载很高（load average 约 25，主要是桌面应用自己的渲染进程）。在最终代码上，这个套件连跑了三次：第一次第 3 段在页面加载处超时（90 秒），第二次第 7 段的 1280×800 加载超时（66 / 68），第三次 **68 / 68**。超时每次落在不同的段，被影响的段单独重跑通过（第 7 段 9 / 9），所以我判断是加载超时而不是代码问题；三次的日志都留在本机 `qa-local/regression/`。

**改过的旧预期**（没有删除任何测试；每一条都是因为阶段 03 现在真实存在）

| 位置 | 原预期 | 现预期 | 原因 |
|---|---|---|---|
| `tests/workspace22-tests.js` X1 | `STEP_PERMISSIONS` 有三步 | 四步（site、conditions、beds、mix），mix 不写任何空间数据 | 新增了一步 |
| `tools/phase02_2/e2e.py` 1.1–1.3 | 03 是 “planned”，不可点 | 阶段为 site、spatial、mix、composition；01–03 是按钮，只有 04 是纯文字；1.3 只点 04 | 03 已启用 |
| `tools/phase02_2/e2e.py` 5.2 | 各阶段草稿三项 | 多一项 `"mix": ""` | 03 有自己的草稿 |
| `tests/workspace22-tests.js` X10 | `tool_schemas.json` 恰好等于页面的空间工具 | 空间部分与原来一样逐项比较；mix 部分与 `src/mix/tools.js` 的 `MODEL_TOOLS` 逐项比较；两边互不出现在对方的 step 里 | 文件里多了阶段 03 的工具 |
| `tools/ai_backend/tests/fixtures/tool_schemas.json` | 三个 step | 加 `mix` 一栏和两个 fixture 工具 | 后端白名单规则新增 step（见第 6 节）；原有断言一条未改 |
| `tools/ai_backend/tool_schemas.json`（生成文件）| 版本 `02.2-…`，3 个 step | `03.2-…`，4 个 step（mix 17 个工具）| 由 `export_tool_schemas.py` 从页面定义重新生成 |

**引擎（`src/mix/`）在本阶段的三处改动**，R1 套件之后仍是 89/89：
- `edit.js`：改地面份额时，预览里的 “from” 显示旧的地面份额（原来显示旧株数份额）。
- `tools.js`：`submitMixProposal` 只有经本地服务器连到模型时才标 `live_model`；测试用的脚本化 transport 仍标 test fixture（原来只看 `live`，会把 fixture 标成模型）。
- `tools.js`：`submitInterpretation` 写明是谁交来的结构（模型 / 测试 fixture / 人写的）；不经 provider 直接调用时行为与 R1 相同。

## 5. 数据与安全（E01、E03）

- **API**：真实请求 0。页面 `GP.design.mix.session().requests` = `{model: 0, network: 0}`；页面的网络记录里只有 `127.0.0.1`，没有 `POST /api/ai/turn`；后端测试在任何出站连接尝试时即失败，vendor transport 计数 0；没有读取、请求或记录任何 key（仓库里只有 `.env.example`）。
- **Git**：`git branch -r --contains HEAD` 为空（没有任何远端分支包含这些提交）；`release/phase-03-1-public` 仍是 `3023967`，未动。本分支是私有 R1 分支的后代，历史里有许可未明确的数据，**不可推送**。
- **私有数据**：`data/knowledge/private/`（两个私有知识层）与 `docs/phase-03-2/qa-local/`（含私有数值的截图和运行记录）都在 `.gitignore` 里，`git ls-files` 中没有它们。本阶段新增或修改的被跟踪文件里没有私有层的植物数值，没有原始问卷，没有课程 PDF。
- **Fixture 的标注**：Offline demo、手写 proposal、脚本化 transport 在卡片、左栏、bar 和 Mix 的 `method` 字段里都标为 test input / test fixture / not AI。有一条验收（E02fix）专门检查 fixture 不会被标成 language model。

## 6. AI：现状与已经备好的部分

现状：**AI 没有启用**。本地服务器默认 `AI_LIVE_ENABLED=false`，页面显示 “AI not enabled”，阶段 03 不发送任何东西。

已备好、只用 fixture 测过的部分（没有一行经过真实模型）：

- **后端白名单**（`tools/ai_backend/tools.py`、`tool_schemas.json`）：新增 step `mix`。规则：阶段 03 只声明 Mix 工具（R1 `MODEL_TOOLS` 的 17 个，不含离线原型 composer），**不声明任何空间工具，连只读的也没有**；空间步骤里也看不到 Mix 工具；一个回合中途不能换 step。后端测试 48 项（原 46 项 + 2 项新的），用 fake transport，只测 schema / step / 白名单 / 拒绝 / 回合上限。
- **页面回路**（`src/mixui/live.js`）：文字 + scope 摘要（约 1.7 KB，不含植物知识）→ 本地服务器 → 工具调用 → 页面用 `runMixTool`（按钮用的是同一套操作）作答 → 下一轮；页面侧上限 4 轮、每轮 12 个调用、单个结果 40 KB、每轮合计 56 KB。模型交来的完整 Mix 成为 **proposal**（不进 palette），修改成为**一张待确认的预览卡**（Apply / Discard 归用户），模型自己的植物陈述按 R1 规则保持 pending。页面不发送 key、模型名、工具列表或 system 文本。
- **验收 E02fix**（`?harness=fixture`，bar 显示 “Test fixture · not AI”）：脚本交来解释和两个完整 Mix → 成为标注 TEST FIXTURE 的 proposal，palette 仍为空；脚本调用空间工具 `createBed` 和离线原型 `proposeMixes` → 页面拒绝（NO_TOOL）；脚本提出一个份额修改 → 出现预览卡，Mix 未变，Apply 后修订 +1，Undo 回退；针对错误修订的修改 → 没有预览；永不结束的脚本 → 第 4 轮后停止，“Nothing in your palette was changed”，草稿保留；先交来 Mix、之后才不结束的脚本 → 同样在第 4 轮停止，但页面如实说明“之前交来的 Mix 已作为 proposal 显示”，不会在 board 上有内容时说什么都没发生。

**启用之前必须由你决定的事**（我没有动）：见第 9 节 1–3。

## 7. 文件

| 内容 | 位置 |
|---|---|
| 阶段 03 的界面 | `src/mixui/mixui.js`（状态、三个视图、inspector、bar）· `glyphs.js`（剖面、份额条、关系图）· `mixui.css` · `live.js`（预备的模型回路）|
| 接入既有工作区的钩子（都标了 “Phase 03.2”）| `src/design/{ui,panels,inspector,aibar,context,camera}.js` · `src/site/app.js` · `index.html` |
| 后端白名单 | `tools/ai_backend/{tools.py,server.py,tool_schemas.json}` · `tools/phase02_2/export_tool_schemas.py` |
| 验收与工具 | `tools/phase03_2/{e2e.py,acceptance.js,regression.sh,regression_summary.py,page.py,two_visits.py}` · `probes/` |
| 记录 | `docs/phase-03-2/{PROGRESS,NEXT}.md` · `qa/e2e_summary.json` · `qa/e2e_public_summary.json` · `qa/regression_summary.json`（只有计数）· 本机 `qa-local/`（截图、evidence、各套件日志） |

Phase 01 / 02 的数据和引擎文件没有改动；`src/design/` 里只加了上面列出的钩子。

## 8. 仍然存在的限制

1. **没有经过任何真实模型**。回路、白名单、提示词都只用手写 fixture 测过；模型是否会按预期使用这 17 个工具、schema 是否被 API 接受，都未验证。
2. **D 阶段没有做独立的设计评审**（任务包里的 Impeccable 检查没有跑）。我只逐张看了截图并修了明显的问题。1024 px 宽时内容区较窄，但可读；390 px 宽时 Mix 视图可用，页签条和成员表需要横向滑动，而且 bar 上 “AI not enabled” 这行字被 Phase 02.2 既有的窄屏样式收起（只剩空心圆点，点一下才展开）——这是既有行为，我没有改，但在阶段 03 它意味着窄屏上“未启用”的说明不是一眼可见。
3. **Offline demo 的 Mix 来自 R1 的离线原型 composer 或手写 proposal**，是测试输入，不是设计建议。
4. **proposal 不能直接编辑**，要先 Add to palette（R1 的撤销只覆盖 palette；见第 9 节 4）。
5. **Mix 的“预览图”是示意剖面和份额条**，不是平面点图：这一阶段不计算布局，点图会被读成种植设计（第 9 节 5）。
6. **刷新后**恢复的是 palette、知识增量和上一次的 Intention；未保存的 proposal 和待确认的预览卡不保留。
7. **只用公开种子时**，验收 21 / 24、R1 引擎 49 / 89：依赖本机知识层植物的步骤结果不同（第 3 节末尾）。公开仓库的读者暂时无法复现完整结果。
8. 一个回合里模型准备了多个修改时，只显示第一个预览卡，其余丢弃并在 bar 里说明。
9. R1 交接里列出的引擎限制（知识覆盖、关系记录少、没有 Phase 04 放置）全部仍然成立。

## 9. 需要你决定的事项

1. **启用模型前的服务器上限**：`AI_MAX_ROUNDS` 默认 3、`AI_MAX_OUTPUT_TOKENS` 默认 1024、请求体 64 KB，是为 Spatial Design 定的。阶段 03 的一个完整回合（读 scope → 交解释 → 检索 → 读组合知识 → 交完整 Mix）大概需要 4–6 轮，一份两个 Mix 的提交也超过 1024 tokens。按现在的默认值，真实回合多半会在轮数或输出长度上被截断（页面会如实报告回合提前停止、palette 未变）。调多少是花费决定，我没有改。
2. **System 文本**：服务器对所有 step 用同一段固定 system 文本；R1 写的 Mix 提示词草案（`src/mix/prompt.js`，未对任何模型测试）目前没有被服务器使用。启用前需要决定阶段 03 用哪一段。
3. **阶段 03 的白名单只含 Mix 工具**（不含空间只读工具）：模型看 scope 用 `readMixContext`。如果你希望它也能读 Conditions 的原始查询，需要放宽。
4. proposal 先保存再编辑的规则是否保留（另一种做法是把 proposal 也纳入撤销，需要改引擎）。
5. Mix 卡片用示意剖面而不是点状平面示意，是否符合你对 VISUAL_GUIDE 的预期。
6. Offline demo 只在 `?demo=fixtures` 时出现，是否合适（现在正式入口完全看不到它）。
7. 03.2 的公开版本：本分支不可推送。要公开需要像 R1 那样另做一个干净分支（`tools/phase03_1/make_public_branch.sh` 的做法），这次没有做，`release/phase-03-1-public` 未动。

## 10. 分支与提交

分支 `feature/phase-03-2-mix-workspace`，从 `feature/phase-03-1-mix-engine` 的 `fb20205` 切出（任务包要求从 R1 工作分支切）。全部只在本地。

| 提交 | 内容 |
|---|---|
| `e2b5f6e` | 开工前的恢复记录（当时周额度用尽，未实现任何东西）|
| `7e4a79a` | A：阶段 03 成为工作区里真实的一步（壳、scope、bar、相机保持）|
| `609aac7` | B：proposal → explore → palette → export 在真实页面跑通 |
| `7ed74b9` | C：编辑作为预览回合、知识闭环、撤销、刷新、导入、过期 |
| `f5a9fcd` | 更新 Phase 02.2 旅程里“03 只是 planned”的旧预期 |
| `e789a81` | 验收脚本，22 / 22 |
| `58e4c23` | D / E：看图后的修整、后端白名单、预备的模型回路（只用 fixture）、树冠与公开种子验收、完整回归 |
| 本文件所在的提交 | 交接报告（见 `git log -1`）|

`release/phase-03-1-public` = `3023967`，未动。没有 tag，没有 PR，没有部署。`git branch -r --contains HEAD` 为空。

## 11. 下一步（等你确认后）

（第 12 节是之后追加的公开发布记录。）

- 你审核界面与第 9 节的事项。
- 如需公开预览：制作 03.2 的干净分支并检查。
- 如需真实模型：由你在服务器环境里设置 key 与上限并明确授权；第一次只跑一个回合，先看工具调用是否符合预期。
- Phase 04（Composition / 放置）未开始。

## 12. 公开发布记录（2026-11-30）

| | |
|---|---|
| 线上地址（不变）| <https://kaiyankay.github.io/Generative-Planting-Dev/> · 直接到阶段 03：`?step=mix` · 带离线演示：`?step=mix&demo=fixtures` |
| 源码 | <https://github.com/kaiyankay/Generative-Planting-Dev/tree/release/phase-03-2-public> |
| 线上对应的提交 | 见 <https://kaiyankay.github.io/Generative-Planting-Dev/preview.json> |
| 审核截图 | [`review/`](review/)：20 张，由脚本在**线上页面**上真实点击后截取（公开种子数据），说明在 `review/shots.json` |

做法与检查：

- 公开分支从上一个已公开的提交（Phase 02.2，`b6caecd`）起，只有新的提交；本机两个工作分支及其含受限资料的旧提交都不是它的祖先，也没有被推送（`git branch -r --contains` 为空）。
- 没有放进公开版本的文件及原因列在 [PUBLIC_RELEASE.md](PUBLIC_RELEASE.md) 第 3 节：都是带有许可未定来源的短数值、句子，或由它们算出的输出（包括 Phase 03.1 的引擎测试文件和开发截图）。**这是我在你尚未就“派生短数值能否公开”作决定的情况下取的保守做法**；你决定可以公开的部分，之后可以再加进去。
- `tools/phase03_2/public_release.py` 对公开分支的文件树和将被推送的全部历史对象做了检查（对照本机私有层的 217 条记录 id、181 个句子等）：无命中。
- 公开分支的检出副本（没有私有层）上：Phase 01 / 02 / 02.1 / 02.2 全部套件通过（含 02.2 旅程 68 / 68、后端 48 项）；阶段 03 验收 21 / 24（不同的 3 步需要本机知识层里的植物，与此前“只用公开种子”的结果一致）；Phase 03.1 引擎测试在公开副本上无法运行（测试文件未公开）。
- 线上检查（`tools/phase02_2/check_live.py`）13 / 13：预览对应该提交；bar 显示 AI not enabled；页面的全部请求都是对预览自身主机的 GET，没有 API 路径；fixture 钩子在公开页面被拒绝；示例设计可加载；不提供 `.env`。记录在 `qa/live.json`。这个脚本的一条旧预期（“03 是 planned 占位”）已改为“03 是按钮、04 是占位”。
- 线上页面读取 `data/knowledge/private/` 两个可选层得到 404（预期：层不存在即跳过），知识为公开种子 287 种；请求计数 `{model: 0, network: 0}`。
- 没有合并到 `main`，没有 tag，没有启用 API，没有改动其它功能。

