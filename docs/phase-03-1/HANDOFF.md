# 交接 · Phase 03.1 — Mix Development Engine（离线）

> **本文件是 R0（2026-11-30 上午）的交接报告。R1 的修正与当前状态见 [r1/HANDOFF_R1.md](r1/HANDOFF_R1.md)；两者不一致处以 R1 为准。**

2026-11-30 · 仓库 `kaiyankay/Generative-Planting-Dev` · 分支 `feature/phase-03-1-mix-engine` · 基线 `b6caecd`（`feature/phase-02-2-claude-integration` 的最新提交；动工前核对过本地与远端一致、工作区干净）· 代码提交 `f907391`

执行的任务包：`Phase03_1_Mix_Engine_Agent_Package`（任务书、三份研究文件、十张图解、合同建议稿、验收表；都只在本机，没有进仓库）。

**对任何语言模型的真实请求：0。** 没有读取或询问任何 API key。没有任何模拟的 AI 输出：离线的“解读”全部来自手写 fixture 或人手输入的结构，并且处处标注 not AI。

**停在审核节点。** 没有合并到 `main`，没有打标签，没有部署，没有推送本分支（见 §7 第 1 条）。Phase 03.2 没有开始。

## 1. 交付了什么

| | |
|---|---|
| 引擎 | `src/mix/`，19 个模块。无 DOM、无渲染、除读取自身数据文件外无网络。入口 `createMixEngine({ workspace })` |
| 知识 | `data/knowledge/seed.json`（`kb-bf9133b62040`）：301 个植物实体、988 条 claim、41 条关系、8 个 Detroit 配方、5 个组合结构。由 `tools/phase03_1/build_knowledge.py` 从旧知识库的公开副本迁移，可重复、逐字节一致 |
| 地域 | `data/main-mall/region.json`：站点预设，自动给出 UBC / Metro Vancouver / coastal PNW，不问用户 |
| 合同 | `planting-intelligence/mix-palette` 0.1.0：schema、运行时检查、导入导出、失效判断、Phase 04 最小读取器 |
| 测试 | `tests/mix-engine-tests.*`：63 项，覆盖 A1–A12 与十张图解；之前各阶段的回归全部重跑 |
| 开发检验台 | `lab/mix/`：隔离的检查页面，实时调用同一个引擎。不是产品界面，没有部署 |
| 文档 | 本文件、[KNOWLEDGE_AUDIT.md](KNOWLEDGE_AUDIT.md)、[ENGINE_METHOD.md](ENGINE_METHOD.md)、[MIX_CONTRACT.md](MIX_CONTRACT.md)、[TEST_REPORT.md](TEST_REPORT.md)，以及 `contract/` 下由真实运行生成的示例 |

没有改动的：Phase 01 / 02 / 02.1 / 02.2 的全部文件。`src/design`、`src/site`、`index.html`、两个站点数据版本、`tools/ai_backend`、`.env.example`、旧测试相对基线的差异为空。`index.html` 的阶段导航没有动（03 / 04 仍是 planned）。

## 2. 运行

```
python3 -I tools/phase03_1/lab.py                      # 开发检验台：http://127.0.0.1:8803/lab/mix/
.venv/bin/python tools/phase03_1/run_tests.py          # 63 项引擎测试，写 qa/engine_tests.json
```

其余：

```
python3 -I tools/phase03_1/build_knowledge.py --check  # 种子与重新构建的结果是否逐字节一致
python3 -I tools/phase03_1/build_knowledge.py          # 重建种子（需要旁边的 Generative-Planting-knowledge-public 工作树，只读）
python3 -I tools/phase03_1/make_supplement.py          # 本地研究记录 → 补充 claim
python3 -I tools/phase03_1/anonymize_survey.py <私有的 plant_candidates 文件>   # 只写出名称与计数
.venv/bin/python tools/phase03_1/make_examples.py      # 合同示例
.venv/bin/python tools/phase03_1/shots.py              # 检验台的 18 张真实运行截图
.venv/bin/python tools/phase03_1/make_test_report.py   # 由结果生成 TEST_REPORT.md
.venv/bin/python tools/phase03_1/probe.py "scenario=vancouver-demo" out.png [snippet.js]   # 看检验台的某个状态
```

## 3. 检验台怎么用（界面是英文）

它的用途是让你检查后台，不是 03.2 的界面。顶部的标签始终显示：`Model requests: 0`、`AI not enabled`、知识修订号、示例 bed 与土壤场景是否为假设、解读是否来自 fixture。

1. **左栏 · Design**：`Demo design`（真实 Main Mall 草坪上的三块示例 bed）或 `No beds`（空设计：引擎必须拒绝编造场地）。土壤选 `Soil as documented: unknown`（场地实际记录状态）或 `Demo scenario`（假设值，有标记）。
2. **Scope**：全部 bed、单个 bed、bed 里的某个 zone、某个 class 跨 bed。来自真实设计，不是写死的。
3. **Intent**：七个 fixture（每个是一句话加一份手写解读）。也可以自己打字：离线时它保持为你的原话，只做字面词检索，并如实标为未解读。`Author an interpretation by hand` 可以直接输入结构。
4. **中间上方**：scope 内每块 bed 的真实 fragment。默认按日照区间着色；打开 mix 后可切到“某个成员 / 全部成员 / 任一成员”的适配状态（绿 = 适配，红 = 不适配，灰斜线 = 未知）。
5. **标签页**：`Context`（面积、闭合、各字段的原始范围 / 未知面积 / 证据、地域、会给模型的摘要）· `Retrieval`（检索轨迹、命中、本地池、只在别处有记录的、没找到的）· `Proposals`（并列卡片，不排序）· `Mix`（Composition / Relationships / Season / Conditions / Sources）· `Contract & placement`（合同检查、Phase 04 读取器的输出）。
6. **右栏**：03.2 的统一 bar 在当前状态下会显示的问题与 chip；对打开的 mix 做替换、改权重、设间距、增删成员；记录个人观察；“remember this”。每个操作先 `Preview` 再 `Apply`，可 `Undo` / `Redo`。

一条完整的走查路径见 `qa/shots/` 的 18 张截图。

## 4. 后台对图解里每个交互的支持

03.2 的界面没有做，但图解里的每个交互在 `MixSession`（`src/mix/session.js`）里有对应操作，并有测试（D01–D10）：

| 图解里的交互 | 操作 |
|---|---|
| 进入 Phase 03，承接选区，scope 可切换 | `scopeFromSelection()` · `setScope()` · `scopeOptions()` |
| 没有 bed 时解释并回到 Phase 02 | `context()` 返回 `NO_BEDS` 与回退指向；只选 Lawn 不构成 scope |
| Bar 的问题与 chip 随上下文变化 | `bar()`：site / proposals / mix / member 四种状态 |
| 点击、切换不发请求 | 测试断言切换 scope 后网络调用数不变 |
| 提出偏好，得到并列的 mix | `ask()` · `propose()` · `card()` |
| 保存到 My Palette、复制、改名、移除 | `keep()` · `duplicate()` · `rename` · `remove()` |
| 打开 mix，看组成 / 关系 / 季相 / 条件 / 来源 | `open()` 返回五个视图 |
| 选中成员，bar 上下文切到 member；草稿不随目标移动 | `select()` · `setDraft()` · `retargetDraft()` |
| 返回场地不丢相机、选区、mix | `back()`：scope、提案、palette、intent 都保留（相机属于 02 的界面，引擎不碰）|
| 替换植物、改相对用量（经 LLM 或手动）| `planReplace()` · `preview()` · `apply()`；离线手动同样可用 |
| 库里没有的植物 | 同一个 turn 里加为临时实体，未知参数保持 `null` |
| 录入个人经验 | `planObservation()`：用户观察，不是物种事实 |
| 只有明确要求才记住偏好 | `planRemember()`；没有 `consent: true` 的偏好事件被拒绝 |
| preview / apply / undo | 每个 turn 整体应用，一步撤销（mix 与知识一起）|
| palette 在空间编辑后重新验证，保留 mix 内容 | `refresh()` · `recheck()` · `revalidate()` |
| 把 mix 交给配置 | `exportPalette()` · `placementInput()` |

为模型准备的 11 个工具定义在 `src/mix/tools.js`，未注册到本地 AI 后端，未发送给任何模型。

## 5. 主要的设计决定（需要你知道的）

1. **离线组合器是确定性原型**。它拿知识库里的角色结构，逐个角色检查植物有没有相应记录。它没有审美判断，也不理解语言。每个它产生的 mix 都标 `deterministic_prototype · not AI`。
2. **角色的填充条件是我的操作化解读**，不是讲义规定的。例如“matrix = 草或莎草且操作高度 ≤ 1 m”“under trees = 记录为耐阴或半阴且 < 2 m”。全部写在 `data/knowledge/src/composition_structures.json` 里，逐条可改。
3. **权重规则是原型的假设**（A-W1：base 3 : companion 2 : accent 1；A-W2：再除以操作半径的圆面积换算成相对数量）。讲义没有给比例。每个权重都标 `design_assumption`，用户确认或修改后才是 `user_selected`。
4. **间距不给默认值**。提案一律是 `draft`，直到用户选定间距；这是“不编造默认值”的直接后果。
5. **光照界限 3 h / 6 h** 沿用 Phase 02。**土壤水分的对应**（A-M1）是三个场地类别对五个植物类别的约定。
6. **pH 只比较 claim 里写明的数值范围**。旧库的 acidic / alkaline 标签太粗（把 pH 6.0–8.0 标成了 alkaline），按标签比较会得出错误的“不适配”。这是在看截图时发现并改掉的。
7. **本地依据分七级，只有三级算支持**（区域项目选入、公共树木清单、区域来源描述）。原产状态、目击、调查提及都不算。
8. **真实场地土壤未知时，没有任何成员会显示为适配**。光照照常计算。
9. **合同版本保持 0.1.0**，相对建议稿只做了增加（见 MIX_CONTRACT.md §8）。新增检查状态 `mixed`。
10. **class group 不限 bed 时，任何 bed 的变化都会使它作废**（它是全体 bed 的汇总）；规则改变不会使整块 bed 的 scope 作废。

## 6. 实际存在的限制与未完成项

1. **没有真实模型的测试**。模型会不会把话正确地变成 request、会不会选对工具、会不会提出合理的结构，完全未知。
2. **没有自然语言理解**。fixture 之外的句子不被解读。
3. **没有生态验证**。“supported” 只表示记录的耐受范围包含这个场地值。
4. **知识很薄**。26 个植物可进入组合；有效的植物间关系只有 1 条有来源的 companion 和 15 条同列。三个结构里的 “Dynamic fillers”、整个 “True meadow”、所有 “Ephemerals” 因为缺数据而空着（KNOWLEDGE_AUDIT §8）。
5. **本地补充的 216 条 claim 是提议**：状态 `unverified`，只抽查了两页，版权由你判断（§7 第 2 条）。
6. **场地的 hardiness zone 没有记录**，区域耐寒检查全部是 `unknown`。
7. **花期多数只到季节**（两个本地来源只给季节词），季相视图里标为粗略。
8. **十个旧植物的冠幅多数只有 UK 来源**，操作半径因此取自别处的记录（已标层级）。
9. **组合器对“合理”没有概念**。例如它会把蓍草放进林下结构的蔓延角色，因为记录里它耐半阴且蔓延。它按规则办事，规则需要你审。
10. **03.2 的界面没有做**；检验台不是它的雏形，只是检查工具。导航里的 03 / 04 名称没有改。
11. **没有接入本地 AI 后端**：工具定义只是文件，后端白名单未动。
12. **只在无头 Chrome 里跑过**；检验台没有做窄屏与触控。
13. **没有录制动图**；用 18 张顺序截图代替。
14. Phase 02.2 HANDOFF 里的限制没有变化。

## 7. 需要你决定的事

1. **是否推送本分支**。仓库是公开的；分支里有第 2 条所说的补充数据。我没有推送，等你对第 2 条有结论。
2. **本地补充数据的版权**。Great Plant Picks 与 Grow Green Guide 都声明版权，没有数据再利用许可。现在存的是短的结构化数值、页面 URL 和署名，没有描述性文字和图片。保留、缩减或删除由你定；它们集中在 `data/knowledge/src/regional_research_2026-11-29.json` 与 `regional_supplement.json`，删掉后种子可重建。
3. **角色的填充条件与权重假设**（§5 第 2、3 条）：是否符合你对这几种结构的理解。
4. **是否把 Hakonechloa macra 等加入种子**。它在两个本地来源里都有记录，目前故意留在外面做测试对照。
5. **场地的 hardiness zone** 用哪个来源、哪种分区制。
6. **光照与水分的对应约定**（A-L1、A-M1）是否接受。
7. **两个不同成员之间的间距取较大的边距**：v0.1 的决定，是否保留给 Phase 04。
8. **启用真实模型的时间、预算与测试范围**：仍需你单独授权。
9. **03.2 的范围**：导航命名（`Intention & Mix` / `Composition`）、左栏“我的 mix”、是否沿用检验台里的某些读法。

## 8. Phase 03.2 的剩余任务

- 正式 workspace：进入 Phase 03 时保持 02 的相机、选区、画布；左侧“我的意图 / 我的 mix”，中间场地或 mix 研究，右侧 inspector，底部统一 bar。
- 把 `MixSession` 接到现有的 `aibar.js` / `inspector.js` / `context.js`；bar 的四种状态已由 `bar()` 给出。
- 把 `src/mix/tools.js` 的工具并入 `tools/ai_backend` 的白名单与会话循环（仍然离线，直到授权）。
- 关系图、季相条、条件面积条的正式绘制（数据已齐）；植物形态代理与合法来源的照片。
- palette 回到 Phase 02 编辑空间后的重新验证提示。
- Impeccable 的界面评审（按任务书，留到 03.2）。
