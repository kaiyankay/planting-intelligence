# Phase 04 · Composition

2026-11-30 · 任务包 `Phase04_Final_Composition_Handoff`。第四个阶段已接入同一个工作区：Phase 03 保存的 Mix 被放到 Phase 02 的真实 bed 上，得到每一株的坐标、三种视图和数量表。界面按定稿原型实现；页面上的每个数字都由本页的 Placement Engine 当场算出，没有回放，没有调用任何模型。

> **冻结版本：`phase-04-composition-stable-r2`（2026-12-01）。** 本轮只做三件事，见 [§0](#0-r2-冻结2026-12-01)；界面布局、Placement Engine 的求解器、植物知识库都没有改。此前的 `phase-04-composition-stable`、`-r1` 两个 tag 原样保留。

## 0. R2 冻结（2026-12-01）

### 0.1 Trial 与正式设计分开（Project 层，`src/place/project.js`）

Trial 是“用还没确认的数值试一下”，是一个问题，不是设计的一部分。现在：

| | |
|---|---|
| 试配开始、变化、结束时 | 正式设计里**没有一株**被移动、删除或重排，Schedule 的合计、物种行、面积、行长都不变。正式的 assignment 只在彼此之间求解，当 Trial 不存在 |
| Trial 自己 | 仍按它在求解次序里的真实位置求解（row → pattern → fill），所以看到的就是确认后会得到的那一份。若确认后会挤掉正式设计里的植株（例如一条 row 穿过已满铺的 fill），这些植株**原地保留**，Trial 报告“确认将拿走 N 株”（`trialImpact`）；此时 Trial 的植株叠画在它们上面 |
| 统计、编辑、核查 | 合计与 Schedule 不含 Trial；对正式设计的 Move / Refine 不受 Trial 影响（Trial 让位）；独立核查先单独查正式设计，再把每个 Trial 放进“它被确认后所在的设计”里另查 |
| 提交 | 只有一条路：设计者在对话框里确认数值（Confirm）。之后 assignment 才成为正式的一部分，挡路的植株此时才让位，页面用提示条说明拿走了几株。确认后 assignment 上的 trial 标记被清除，日后 Mix 再出现未确认的数值不会自动又变成 Trial |
| 取消 | `cancelTrial(id)`：assignment 回到“已指定 · 数值未确认”，没有植株；正式设计与取消前、试配前逐株相同。Undo 则把整个文件恢复到试配之前，逐字节相同。页面上现有的两条出路是 Undo 与 Clear assignment（本轮没有加按钮） |

### 0.2 Area fill 如何结束，如实报告（`fillReportOf` / `project.fillReport(id)`）

求解器的终止逻辑没有动：轮到的那种植物没有位置时结束，这是正常的容量终止，不算异常。报告只是**读**求解器写下的结果，不重新求解：

| 报告 | 判定（`FILL_REPORT`，是报告的取值，不是求解器的） | Main Mall 实例 |
|---|---|---|
| 正常：容量终止 | 轮到的植物没有位置，且不属于下一行 | bed.003：85 株，剩余可放中心面积 0.1 m²，冠幅覆盖 70 %，无任何标记 |
| **提前终止：环境** | 轮到的植物在部分地面“已知不适配”，同时仍有 ≥ 2 % 的地面可以再放 Mix 里别的植物 | bed.002：20 株；Kinnikinnick 在 62 % 的地面不适配，21.1 m² 仍可放 Yarrow，为保持 Mix 而停 |
| **明显填充不足** | ≥ 10 % 的地面还能再放一株，或 ≥ 10 % 的地面对 Mix 的所有植物都不适配 | bed.002：28 % 仍开放，30 % 对所有成员关闭 |
| **比例偏离** | 某成员的份额与 Mix 相差 > 5 个百分点（按株数时还须相差 ≥ 1 整株，排除取整） | bed.002 选择 Continue 后：94 株，偏离 22 个百分点 |

出现在：地图右上角的异常摘要（`N fills ended early: conditions` · `clearly underfilled` · `off the mix proportions`）、Assign 的 assignment 卡片、Planting 检查器的 Details、Schedule 的 Result 列与 CSV 的 Note 列、`schedule().assignments[].fill`。这些都是原有位置里的文字，没有新增控件。阈值是我的取值，待确认（§6）。

### 0.3 一步 Re-check：说法统一

旧文在 §4 与“此前遗留 3”里还写着“先到 Intention & Mix 重新检查 Mix，再回来 Re-check（两步）”，与 §1 矛盾。实际行为自 R2 起就是**一步**（`readiness.js · recheck()`，验收旅程 2 第 08 步）：顶部 `N to re-check` 一个按钮，先由 Mix session 对当前设计重新校验所涉及的 Mix（不改 Mix 的任何内容），再把每个 assignment 在当前几何上重排。两处旧说法已改正。只有一种情况仍要回 Intention & Mix：Mix 缺少没有依据可提议的数值（半径无记录、来源不一致），那是补知识，不是 Re-check。

### 0.4 本轮改了哪些文件

`src/place/project.js`（Project 层：Trial 隔离、`cancelTrial`、`trialImpact`、`fillReportOf`、`fillReport`）· `src/compose/paint.js`、`compose.js`、`readiness.js`（只把上面两份报告的文字接进已有的摘要、卡片、提示条；无布局与控件改动）· `tests/placement-tests.js`（+3 项）· `tools/phase04/e2e.py`（旅程 2 第 02 步改为严格断言）· 本文件。`src/place/` 的求解器六个文件（`solvers.js`、`index.js`、`geometry.js`、`environment.js`、`assignment.js`、`verify.js`）与 `data/` 无任何改动；引擎版本仍是 1.0.0，85 / 95 / 5 逐株不变。

### 0.5 验收

引擎与 Project 层 47 / 47 · 页面 26 / 26（本机与线上各一遍）· 线上检查 13 / 13 · Phase 01–03 回归全部通过 · 公开发布扫描 clean。汇总与证据位置：[review/R2_FREEZE_REVIEW.md](review/R2_FREEZE_REVIEW.md)。

## 1. 怎么用（R2 · Paint by Mix，2026-12-01）

**拿起一个 Mix，点 bed；或者把它从 Palette 拖到 bed 上。真实植物立刻出现。** 没有 Apply，不换页面，相机不动，Mix 一直在手里，可以接着点下一块。

| 操作 | 在哪里 | 做什么 |
|---|---|---|
| 配置 | `01 Assign`，且手里有 Mix | 点 bed（或 zone、同一 class、手绘区域、中心线两端）即配置。手里没有 Mix 时，点击只是选中 |
| 检查 | `02 Planting` | 点击只选中 bed 或单株，从不配置 |
| 导航 | 任何时候 | 拖动是移动地图，滚轮缩放。拖动不算点击，所以不会改设计 |

- **目标看得见。** 指针下将被配置的真实范围先高亮（bed / zone / class）。手绘区域在闭合前就显示裁到 bed 内的实际范围和被裁掉的面积；Linear 在画线过程中显示引擎会放的每一株。
- **仍然要问的还是问。** 与别的 Mix 重叠（Replace · Keep existing · Cancel）、Trial、停止后继续，沿用原来的确认。同一个 Mix 已占满的地再点一次不会重复配置。
- **一份结果，两种读法。** Assign 与 Planting 画的是同一份配置结果。默认 Design view：只画植物（Phase 03 的六种形态，真实坐标与半径）。`Mix areas` 与 `Diagnostics` 是按需打开的图层。Design view 不补任何引擎留空的位置；地图右上角始终有一行异常摘要（环境冲突、边界限制、未配置、过期、适配未知），点它即打开诊断图层。
- **Axo** 里有记录高度的植物按 Phase 03 的侧视形态立在真实高度与宽度上；没有高度的只画占地，并说明有几株。Section、Schedule 未改。
- **配置前还缺什么，集中在一处。** 手里的 Mix 下方按植物列出（例如“Yarrow · spacing proposed (plants touch · 0.55 m centre to centre)”），不出现 `m1.spacing` 这类字段名。对话框逐株给出记录值与引擎规则的提议值；打开它不改任何东西。`Confirm` 才把提议变成设计者的选择（走的是 Phase 03 的 `planProvisionalParameters` / `planConfirm`）；`Place as a trial` 显示同样的真实数值。没有依据可提议的（半径无记录、来源不一致）只说明缺什么，指回 Intention & Mix，这里不填。Concept Mix 可以照常保存进 Palette。
- **过期一步处理。** bed 改了以后，顶部 `N to re-check` 列出全部过期项与原因，一个按钮完成“Mix 对当前设计重新校验 + 在当前几何上重排”，不必再绕到 Intention & Mix（§0.3）。底部与 Schedule 分开计数：current（进合计）· trial · out of date · not placed。

`03 Schedule`、Composition 文件、平面 SVG、`Load demo design` 同前（示例入口仍需确认；验收不依赖它）。

## 2. 位置

| | |
|---|---|
| 界面 | `src/compose/`：`compose.js`（页面、状态、动作、Planting）· `paint.js`（Paint by Mix：手中的 Mix、点击与拖放、预览、图层）· `readiness.js`（按植物的参数、Trial、一步重查）· `plants3d.js`（场景里的植株，用 Phase 03 的形态）· `compose.css` · `demo.js` |
| 引擎 | `src/place/`：原有六个文件 + `project.js`（assignment、结果、锁定三者一起改、一起撤销；单株编辑；Schedule；Composition 文件） |
| 既有文件的改动 | `src/design/ui.js` 等只加了阶段入口；`src/site/sectionview.js` 增加可选的植株层。Phase 01–03 的界面与数据没有重做 |
| 测试 | `tools/phase04/run_tests.py`（引擎与 Project 层 47 项）· `tools/phase04/e2e.py`（页面 26 步，真实鼠标与键盘；`GP_REC=<目录>` 同时逐帧记录旅程 1）|

```bash
.venv/bin/python tools/phase04/run_tests.py     # 引擎与 Project 层，约 50 秒 → qa/placement_tests.json
.venv/bin/python tools/phase04/e2e.py           # 页面验收，约 6 分钟 → qa/composition_e2e.json，截图在 qa-local/shots/
GP_URL=https://kaiyankay.github.io/Generative-Planting-Dev/ .venv/bin/python tools/phase04/e2e.py   # 同样的步骤跑线上页面
```

## 3. 引擎这一轮修了什么

审核时确认的默认值不变（packing 1、buffer 0、空点留空、未知标记、row → pattern → fill、可撤销的替换）。三个审核案例仍是 **85 / 95 / 5**，逐株与修改前相同。

1. **边界分两种。** 物理边界（bed 外沿、洞、两部分之间）之外是铺装或草地；内部边界（zone、手绘区域、另一个 assignment 的分界）只决定这株属于谁。现在：中心必须在自己的 assignment 内；edge rule 与 buffer 只对物理边界量；树冠可以越过内部边界，前提是间距成立，越过多少记在每株上（`overInternalM`）。之前 zone / 区域目标把内部边界也当成墙，窄 zone 里放不进大植物。
2. **障碍一律避开整株。** 现有树干与保留物在任何 edge rule 下都按整个半径避让；之前 row（centre_inside）只避开中心。
3. **Row 越界分开报告。** 越出 bed 边缘多少、其中越到铺装上多少（`overPathM`，读场地模型的 hardscape）。
4. **保留的植株重新检查。** 锁定或“区域外保留”的植株在重排时会对场地、别的 assignment、彼此再查一遍；不通过的逐个点名说明原因，不会悄悄留下，也不会悄悄丢掉。
5. **单株编辑有真实约束。** Move 用与求解器相同的检查（边界、障碍、环境、所有其它植株），不通过就拒绝并说原因，不做自动挪位；编号不变、自动锁定。Pattern 与 Row 的位置就是图案与次序本身，所以不提供移动 / 锁定 / 局部重排。每次编辑后独立核查（`verify.js`，12 项）再跑一遍，不通过则整步撤回。
6. **新植株不占用旧编号。** 同一 assignment 内编号只增不复用，导入文件后也一样。
7. **后加的 row 压在已有 fill 上：** 只拿走挡路的植株，其余原地不动，空隙补上；锁定的植株不让，row 在那里留空并报告。
8. **停止与继续。** Area fill 停止时写明是哪一种植物没有位置、被什么挡住；“继续放其它植物”必须在对话框里明确接受份额偏离，已有植株不动。

新增 16 项测试（B 边界 5 · E 编辑 6 · T trial / 停止 2 · F 文件与 Schedule 3），原有 28 项中 2 项按新规则改写（zone 目标的边界断言、版本号）。

## 4. Composition 文件（`planting-intelligence/composition` 1.0.0）

`assignments`（Mix、几何、seed、选项）· `results`（每个 assignment 的结果原样：每株坐标、适配、trial 状态）· `locks` · `fingerprints`（spatial / knowledge / mixes）。浏览器里自动保存，刷新或导入时**原样恢复，不重新配置**（测试核对坐标与每个结果的求解时间）。bed、条件、知识或 Mix 变了的 assignment 显示为 Out of date：原结果留在图上、变淡、不进任何合计，由设计者点 Re-check 才在当前几何上重排。Re-check 是一步：所涉及的 Mix 若被 Phase 03 判为 stale，同一个按钮先让 Mix session 对当前设计重新校验它（不改 Mix 内容），再重排；不必离开 Composition（§0.3）。未经 Re-check，stale 的 Mix 不会被配置。Trial 的结果、它将拿走的株数不写进正式结果：文件里 Trial 仍是单独标记的结果，正式结果与没有 Trial 时相同。

## 5. 验收

- 引擎与 Project 层 47 / 47（求解器未改；R2 冻结新增 3 项：Trial 与正式设计分开、Trial 不会自己回来且向正式设计让位、Area fill 的结束方式报告）。页面 26 / 26（`tools/phase04/e2e.py`，真实鼠标移动、按下、拖放与键盘）：旅程 1 是正常路径（Spatial Design 手绘三块 bed → Intention & Mix 手工组 Mix 并保存 → 在 Composition 集中确认参数 → 拖放一块、连续点两块 → Plan / Axo / Section / Schedule → 三种导出 → 刷新恢复）；旅程 2 是手绘区域与裁切、Pattern、Linear 预览、替换、真实知识缺口、Trial（试配前后正式结果的 hash 与 Schedule 合计逐项相同，取消后相同，确认后才让位）、局部重排、撤销、改 bed 后一步重查；旅程 3 是示例设计（85 / 95 / 5 不变）、两种视图、zone 目标、1024 × 768。
- 全阶段回归（含本机私有知识层）：见 `qa/regression_summary.json`。Phase 01–03 各套件全部通过；公开种子上的两套与之前相同（引擎 58 / 98、页面 25 / 28：B01、B02、E02fix 需要本机知识层）。Phase 02.2 的三步（阶段条 1.1–1.3）按“04 已可进入”改写。
- 截图是实际页面。公开分支的检查不接受它读不了的图片，所以 PNG 不入库：本机在 `docs/phase-04/qa-local/shots/`，每一步的文字证据在 `qa/composition_e2e.json`；平面与剖面另存为可读的 SVG：[review/Composition_plan.svg](review/Composition_plan.svg)（页面自己的“Save plan drawing”导出）、[review/Composition_section.svg](review/Composition_section.svg)（页面画出的剖面原样）。

## 6. 遗留

R2 冻结新增，待确认：

1. `FILL_REPORT` 的三个阈值（2 % · 10 % · 5 个百分点且 ≥ 1 株）是我的取值。
2. Trial 叠画在它将挤掉的正式植株上（两者同时可见），没有另做图形区分；数量在 Trial 卡片与提示条里。
3. 页面没有单独的“Cancel trial”按钮（本轮不改界面）：Undo 或 Clear assignment。`cancelTrial` 已在 Project 层，随时可接。
4. 在本轮之前保存的文件里，若某个 fill 当时已经为 Trial 让过位，那些植株不会自动回来（结果是记录，不重算）；对该 fill 做一次 Refine 即可。

R2 新增，待确认：

1. 公开知识种子里 Kinnikinnick 的冠幅两个来源不一致：含它的 Mix（Low dry carpet）在正常路径下无法配置，页面如实说明并指回 Intention & Mix。验收没有为此补数据。
2. ~~后加的 Pattern 即使只是 Trial，也会把挡路的 fill 植株拿掉~~ → **已按决定改正（§0.1）**：Trial 不动正式设计；求解次序（row → pattern → fill）只在确认提交时生效。
3. ~~Area fill 的停止只在两种情况下进摘要~~ → **已按决定细化（§0.2）**：容量终止仍是正常结束；环境导致的提前终止、明显填充不足、比例偏离分别报告。
4. 诊断图层对 Area fill 只有数字（详情里），没有“哪一片不适配”的图形：引擎结果里没有这块几何。
5. 拖放用指针事件实现（鼠标 / 触控笔）；触屏手指拖放未测。
6. 刷新后手里没有 Mix（防止第一下点击误配置），其余原样恢复。

此前遗留：

1. 公开知识种子里只有少数植物有高度与冠幅：Axo 中没有高度的只画占地，Section 中按该形态的典型高度淡显并标 “?”。
2. 满铺的 bed 里几乎没有空位，Move 只能在邻株留出的余量内移动；没有做“删除单株”。
3. ~~bed 被改过以后要两步 Re-check~~ → R2 已合成一步（§0.3）；此条是旧说法，保留编号仅为对照。
4. 清除一个 assignment 不会把它之前让出的地自动还给别的 assignment（审核时确认的做法）。
5. Area fill 是逐株生长的排法，密度约为最密排列的 83 %；半径相差很大的 Mix 较慢。很大的设计存进浏览器可能超出容量，页面会提示改用文件。
6. 核查的是几何、间距、数量和有记录的条件。成活、生长、竞争、养护、地下情况都不在其中。
