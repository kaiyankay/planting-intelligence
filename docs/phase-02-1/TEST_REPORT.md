# Test Report · Phase 02.1

2026-11-29 · 分支 `feature/phase-02-1-workspace` · 本机 macOS，Chrome 无头模式（ANGLE Metal，Intel Iris Plus 650）

## 1. 结果一览

| 测试 | 结果 | 记录 |
|---|---|---|
| Phase 02.1 数据与逻辑测试（真实 Main Mall 数据，站点数据 1.1） | **23 / 23** | [qa/unit_tests.md](qa/unit_tests.md) · [qa/unit_tests.json](qa/unit_tests.json) |
| Phase 02.1 真实输入旅程（真实鼠标、滚轮、键盘事件） | **46 / 46**，控制台 0 错误 | [qa/e2e_steps.md](qa/e2e_steps.md) · [qa/e2e.json](qa/e2e.json) · 截图 `qa/e2e/` · 录屏 `qa/recordings/` |
| 导出文件的独立复核（Shapely / GEOS，不用写它的代码） | 演示设计 **33 / 33**；旅程 6 导出的文件 **23 / 23** | [qa/verify_context.json](qa/verify_context.json) |
| Phase 02 数据与几何测试（文件未改） | **42 / 42**（数据 1.1）；**36 / 36**（数据 1.0） | [qa/regression/](qa/regression/) |
| Phase 02 站点数据 1.1 对 1.0 的检查（Shapely） | **13 / 13** | 命令行输出 |
| Phase 01 单元测试 | **23 / 23** | 命令行输出 |
| Phase 01 站点测试（浏览器） | **45 / 45**（数据 1.0）；44 / 45（数据 1.1 页面，与 Phase 02 交付时相同：那一项断言的是 1.0 的面积） | [qa/regression/](qa/regression/) |
| Phase 01 真实输入旅程（断言未改） | **28 / 28**（数据 1.0，`nav=sections`）；默认选择条下 25 / 28，见 §4 | [qa/regression/](qa/regression/) |
| 线上预览检查 | 见 §6 | [qa/live.json](qa/live.json) |
| **语言模型的真实调用** | **没有做（API pending）** | — |

没有运行的：Phase 02 的真实输入旅程 `tools/phase02/e2e.py`（它驱动的旧面板已被重写，见 §4）。

## 2. 用户报告的问题：先复现，再修

**复现**（`tools/phase02_1/repro_baseline.py`，在基线 `c75b87c` 的检出上，真实指针输入）：Beds，选中 cp.mm.01，Load editable sample（Sample bands · S3，76.0 m²），Freehand + “Add to bed”，在相邻的 cp.mm.02 上画一圈。页面的反应（[qa/before/repro.json](qa/before/repro.json)）：

> `Sample bands · S3 · 76.0 m² · 31.6 m² lies off the plantable area and is cut off (hatched)` · `Keep 76.0 m²` · `Cancel`

也就是：一块完全在有效草坪上的图形被报告成“全部在可种植范围之外”，提示条提出保留原来的 76.0 m²，新 bed 没有出现。截图 [qa/before/02-add-to-bed-on-neighbour-lawn.png](qa/before/02-add-to-bed-on-neighbour-lawn.png)。

**原因**（两处，都在 `src/design/ui.js` 的旧版本）：

1. 选区被当成了裁切范围：`shape()` 把 `S.sel`（当时是 cp.mm.01）作为 `extentIds` 传给引擎，于是 cp.mm.02 上的图形被整个裁掉。
2. 模式被悄悄延续：选中了 bed 且上次用过 “Add to bed”，之后的每个图形都走 `union`。裁空之后 `union(原 bed, 空)` = 原 bed，面积 76.0，没有任何错误，于是出现 “Keep 76.0 m²”。

**修改**：选区不再参与裁切（只有显式的工作范围才裁）；普通绘制永远新建；`union` / `difference` / `editBed` 的结果如果没有改变目标，是错误（`NOTHING_ADDED` / `NOTHING_CUT` / `NO_CHANGE`），不能提交，不进历史。

**修复后的同一操作**（旅程 4 第 1 步，真实指针输入）：Sample bands 在 Lawn 01 上并保持选中，Lawn 01 也是选区；按 Draw another，在 Lawn 02 上画一圈 → 立刻出现一块新 bed（frameworkIds = cp.mm.02），Sample bands 的面积与 revision 都没变，没有提示条。画的过程中指针旁显示有效面积。录屏 [qa/recordings/j4-reported-case.webp](qa/recordings/j4-reported-case.webp)，截图 `qa/e2e/j4-01 … j4-04`。引擎层面的同一情形见单元测试 W6 第 1 项。

## 3. 七段旅程覆盖了什么

完整的 46 步在 [qa/e2e_steps.md](qa/e2e_steps.md)。每步的实测值在 e2e.json 里。

| 旅程 | 步数 | 要点（均为实测） |
|---|---|---|
| 1 选择与相机 | 7 | 首屏全场 Axo，没有 S3 / S4 / S5；Conditions 自动转 Plan 并把全部草坪放进空闲矩形；单击被分区线切开的草坪选中整块（cp.mm.03a + 03b）；Shift 加选跨 Section 3 / 4 / 5 的三块草坪，相机不动；Focus 取并集；All（7 个 piece）、Clear；双击小草坪聚焦，Back to site 返回。每次取景后屏幕 → 地面 → 屏幕的误差 < 1.5 px |
| 2 面板与窗口 | 5 | 1440 × 900、1024 × 520、820 × 620 三种窗口，各做“面板收起 / 展开 / 打开 Layers / 关闭”四种状态：目标都在实测的空闲矩形内、不在任何面板下。手动滚轮放大并平移后，Conditions → Beds → Overlay → Beds 相机逐位不变。画一笔的过程中让面板变高并请求取景：相机在笔画期间不动，取景被记下，松手后才执行，这一笔仍然成为一块 bed |
| 3 条件 | 8 | 土壤未知时 Light 3 类 / Habitat 6 类 / Spatial 4 类，各自面积闭合到 1870.86 m²；Demo 开启后类数不变（均匀值不产生差异），关闭后与之前逐项相同；手绘范围填 wet → 预览 → 应用，Habitat 多出水分轴（其余为 unknown）；定义 Winter waterlogging；重名与无单位的数字被拒绝；给一块草坪填 frequent 后类不变，在 Advanced 里选中该字段后类才按它细分；⌘Z 全部撤回；导入 CSV 模板（点样仍是点） |
| 4 绘图 | 15 | 报告的问题（见 §2）；撤销重做；Polygon；画笔会话（第二笔并入第一笔新建的 bed）；Erase 只擦当前 bed；显式 Add 与 Cut（挖洞）；直线 Split（两块面积之和 = 原面积）；Offset（如果碰到邻居会先问，等待期间其他按钮不生效）；自交的手绘（even-odd，结果两部分）；跨步道一笔（一块 bed 两部分，步道被留出）；全在铺装上（不写入、不进历史、没有 Keep）；加一个本来就在 bed 里的图形（不写入）；与别的 bed 重叠（必须选择，选之前不写，Trim 后无重复面积）；限制工作范围 → 范围外被拒 → 解除 → 同一图形成功；中途取消（多边形三点后 Esc、笔画中 Esc、换步骤）不留任何东西 |
| 5 Claude 预留 | 4 | 两处 Describe 都显示 `AI not connected · API pending`，按钮是禁用的，输入一句话再点按钮什么都不产生；Fill in 照常可用；Load editable example 是引擎生成的两条带（来源标 `sample: edge bands (deterministic)`），可以手动改角点，overlay 闭合；fixture 的工具调用：预览不写入、Apply 一步可撤销、重复 Apply `NO_PROPOSAL`、过期 `STALE_PROPOSAL`、别的步骤的工具 `WRONG_STEP`、未知工具 `NO_TOOL`、未知参数 `BAD_ARGUMENTS` |
| 6 Overlay 与文件 | 6 | 画完 bed 进 Overlay 相机不变；图上的类号、面板的行、计算的面积三者一致并闭合；Axo 下树冠为轮廓，用户选的视图不被换步骤改回；换分类不改 bed 几何，改 bed 立刻重分；导入 Phase 02 在数据 1.0 上写的文件（bed 与规则原样、overlay 重算闭合、有提示）；加字段、记录、工作范围后刷新页面全部还在；导出 → 重置 → 导入得到同一个设计 |
| 7 首次访问 | 1 | 见 §5 |

## 4. 回归：如实的说明

- **Phase 02 的 42 项数据与几何测试**：测试文件没有改一个字，全部通过。为此 `DesignWorkspace` 不带参数时仍然给出 Phase 02 的默认规则；网页创建工作区时才指定 Habitat。设计文件的 `schemaVersion` 仍是 `0.1.0`（那份测试断言了它），新增内容放在 `extensions` 声明的块里。
- **Phase 01 的 28 步旅程**：断言没有改。其中三步（5、7、19）点击底部的 S3 / S4 / S5 并读“N pieces”的文字，而任务书要求把这条导航从默认界面拿掉。处理方式是保留一个参考导航 `?nav=sections`（Phase 01 的条与逐 piece 选择原样），旅程在它下面是 28 / 28；在默认选择条下是 25 / 28，失败的正是这三步。重跑时给工具加了一个环境变量 `GP_SITE_QUERY` 来带上这个参数。另有一步（12，Fit 之后选区离窗口边 ≥ 100 px）起初不过：新的取景贴着空闲矩形留 18 px。已改为在 Site 步骤保留 Phase 01 的宽松留边（目标同时距窗口边 ≥ 104 px），这一步现在在两种模式下都通过。
- **Phase 02 的 30 步旅程**（`tools/phase02/e2e.py`）：没有运行。它点击的是旧面板里的 `data-tool`、`data-mode`、S4 按钮等，这些已不存在。它验证的行为在新的旅程里重新走过（条件输入与导入：旅程 3；全部 bed 工具、冲突、跨步道：旅程 4；overlay、Axo、刷新、导出导入：旅程 6），几何结果由未改的 42 项测试守着。
- Phase 02 的 QA 记录（`docs/phase-02/qa/`）没有被重跑覆盖。

## 5. 首次访问的自测（agent 做的，不是真人）

脚本清空浏览器存储后打开页面，不带任何地址参数，只点画面上看得见的按钮：`Continue with the whole site` → `See the classes` → `Beds` → `Draw` → 画一圈 → `View overlay`。记录见 e2e.json 的 `journeys.7.notes`，录屏 [qa/recordings/j7-first-visit.webp](qa/recordings/j7-first-visit.webp)。

它能说明的：从到达到第一块 bed 的 overlay 是 5 次点击加一笔；每个面板的文字都在 140 个词以内；每一步的下一个动作是一个看得见的按钮。它**不能**说明真人是否会找不到、是否理解 “Habitat”、是否知道可以多选。这些要等你实际使用。

开发过程中从截图和录屏里看出来并改掉的问题（都在提交里）：

| 看到的 | 改动 |
|---|---|
| 第一次取景把草坪塞进左面板下方与图例之间的窄缝 | 空闲矩形的选择：缩放比例相差 12 % 以内的候选里取面积最大的 |
| 在 Conditions 里单击草坪后，右侧 Inspector 盖住了右边三分之一的图，Shift 加选点不到 | 设计步骤里改变选择的单击不再弹出 Inspector |
| Habitat 首次显示成 “Sun < 6 h”：方案沿用了旧规则的界限 | 方案每次按自己的定义解析 |
| 画笔的第一笔有四分之一出界就弹出确认，第二笔被挡住 | 画笔不询问出界（颜料本来就停在草坪边上） |
| 一个确认还开着时，面板里的 Offset 还能再提一个 proposal | 一次只有一个待决定；其他会改设计的操作在此期间不生效 |
| 撤销“导入”之后分类规则没有回来 | 导入与重置的撤销包含分类 |
| 面板里出现文字 “nullnull” | 追加节点时跳过空值 |
| 图例里类名被截断 | 图例加宽，“Under a crown” 改为 “Under crown”（长的类名仍会截断，悬停可看全） |
| 1024 px 宽时底部选择条伸到图例下面 | 窄窗口下选择条放在角落控件与图例之间并换行 |
| Overlay 里 bed 内没有类号 | 类号是否显示按它所在区域在屏幕上的大小决定，overlay 的标签之前没有带这个尺寸 |

## 6. 线上预览

部署后用 `tools/phase02_1/check_live.py` 检查，结果写在 [qa/live.json](qa/live.json)：`preview.json` 的提交、所需文件、三个测试页在线上的结果、以及在线上页面用真实指针做的一小段操作（Continue → 类 → 画一块 bed → overlay → Describe 的状态 → 载入演示设计）。live.json 记录的是它所检查的那次部署的提交号；本文件所在的提交晚于它一次（只多了这份记录），最终部署的提交见交付说明。

## 7. 没有测的

- 任何真实的语言模型调用。
- Safari、Firefox、Edge；触屏、手写笔；真人用户。
- 大于 1440 × 900 的窗口与高分屏（脚本用 1 倍像素）；小于 820 px 宽只做了版式。
- 更大的场地或更多的 bed（旅程里是十块以内）下的性能。
- 分类对植物选择是否有用（Phase 03 / 04）。
