# UX State Machine · Phase 02.2

2026-11-29 · 本文件只写**变化与新增**。Beds 的绘制状态（`idle / draw / whole / bed / edit / add / cut / split / erase`）、提交策略、相机规则照 [../phase-02-1/UX_STATE_MACHINE.md](../phase-02-1/UX_STATE_MACHINE.md)，代码仍是 `src/design/state.js`，没有改。

## 1. 两级流程

| 层 | 项 | 说明 |
|---|---|---|
| 项目阶段（顶部 `#flow`）| `01 Site Setup` · `02 Spatial Design` · `03 Intention & Knowledge` · `04 Planting Mix` | 前两项是按钮。后两项只写 `planned`，不是链接，点了什么都不发生，也没有占位页面 |
| Spatial Design 的编辑模式（`#modes`）| `Conditions` · `Beds` | 两个平级的模式，顺序任意，可以来回。Conditions 录入与查看数据，Beds 绘制几何 |
| Beds 里的视图 | `Beds`（干净的几何，默认）· `Zones` | **Planting Zones** 是自动推导的结果，不是步骤：bed、已应用的条件、分类或 scenario 一变就跟着变，没有“运行”按钮 |

内部的步骤值仍是 `site | conditions | beds`。原来的 `overlay` 步骤不存在了，兼容方式：

| 旧入口 | 现在 |
|---|---|
| 地址 `?step=overlay` | 打开 Beds 并开启 Zones（地址改写为 `step=beds&zones=1`）|
| `GP.design.ui.setStep('overlay')` | 同上 |
| Layers 里的 `Overlay` 图层 | 改名 `Zones`，开关不变 |
| Phase 02 / 02.1 导出的设计文件 | 照常导入；文件里的 overlay 块仍被重算核对 |
| `getBedOverlay / getOverlaySummary` 等接口、代码里的 overlay 命名 | 没有改 |

从 Site Setup 进入 Spatial Design 时回到上次所在的模式（默认 Conditions）。

## 2. 屏幕上的四个位置

| 位置 | 元素 | 放什么 |
|---|---|---|
| 上 | `#title`、`#flow`、`#modes`；右上 `#tools`（Layers / Fit / Reset）与 `#views`（Axo / Plan / Section）| 在哪一步、怎么看 |
| 左 | `#work` · Tools | **手做的一切**。Conditions：Manual input、Import data、Custom field、Demo scenario；折叠的 Classification、Records、Files。Beds：选中 bed 时先是它的工具（Edit boundary / Add / Cut / Split / Erase / Offset / Simplify / Delete），然后 Polygon / Freehand / Brush / Use whole area / Import boundary；折叠的 Options、Files。撤销与重做在标题右侧 |
| 右 | `#dinspect` · Inspector | **已知的一切，每一行都可以点**。Conditions：范围名与面积；Light / Ground / Soil / Spatial / Yours 各字段的值或 `Unknown`；然后是分类：诚实的标题（如 `Habitat · Light + canopy`）、`Soil unknown`、只列出现的类。Beds：bed 列表，或选中 bed 的 Planting zones 摘要、`Beds | Zones` 切换、`Details` |
| 下 | `#aibar` · 统一的命令条 | 状态（`Claude · AI not enabled`）；上下文 chip；一个引导问题；建议；本地草稿；手动路径 |

提示行 `#hint` 与需要决定的 `#propbar` 紧贴在命令条上方。类的图例不再是右下角的独立方框，它并入了 Inspector。底部原来的选择条取消：选择显示为命令条里的范围 chip（点 × 清除），工作范围限制显示为带 `Lift` 的 chip，在任何窗口宽度都看得见。

点已选中的草坪仍然打开站点的点读数（`#inspector`），它占 Inspector 的位置，关掉后 Inspector 回来。Layers 打开时 Inspector 让位。

窄窗口（< 900 px）：Tools 与 Inspector 变成命令条上方的两个抽屉，**一次只开一个**，默认都关，画布始终可及；模式条右侧多出 `Tools`、`Inspector` 两个按钮。视图切换移到右下、命令条上方。文字大小不变。

## 3. 共享的上下文（`src/design/context.js`）

Inspector、左侧工具、命令条读的是同一个描述：

| 部分 | 内容 |
|---|---|
| `step` / `stage` | 当前步骤与阶段 |
| `scope` | 聚焦的草坪，或全场。**只是焦点，不是写入的许可** |
| `workingArea` | 用户主动设的限制（如果有）|
| `refs` | 在 Inspector 或画布上点到的东西：`field`（Conditions）、`class`、`bed`、`zone`（某个 bed 里的某个类）|
| `permissions` | 这一步可读、可写什么：Site Setup 只读；Conditions 写条件记录与字段；Beds 写 bed |
| `revisions` | 目标所依据的版本：规则、scenario、字段、每个 bed 的 revision、工作范围 |
| `key` | 目标的身份（说的是谁，不含版本）|

点击只改变这个描述。**点击不写任何数据，也不发送任何东西。**

| 动作 | 结果 |
|---|---|
| 点 Inspector 的字段行 | `fieldRef` 设为它；行展开显示来源 / 覆盖 / 证据；命令条出现该字段的 chip、问题与建议 |
| 点字段的 `+ Add` | 同上，并把光标放进命令条的输入框 |
| 点类的行（Conditions）| 画布上其余类退后、该类描边；chip `Class 03`；展开完整条件 |
| 点类的行（Beds，选中 bed）| 自动开启 Zones；只突出该 bed 里的这个类；chip `Class 05 zone`。再点一次清除 |
| 点 chip 的 × | 去掉这一项（范围 chip 的 × = 清除选择）|
| Esc | 先清除字段 / 类的引用，再按原来的规则退出模式 |

## 4. 命令条的状态（`src/design/aistate.js`）

连接与阶段分开：连接是 `offline`（本阶段恒定）或 `ready`（以后，明确启用之后）；阶段如下。

| 阶段 | 含义 |
|---|---|
| `idle` | 没有输入（离线时显示为 `offline`）|
| `composing` | 正在写本地草稿。不花费、不发送 |
| `sending` | 请求发往项目自己的服务端（需要 `ready`）|
| `toolQuery` | 模型要读数据，浏览器正在回答（需要 `ready`）|
| `proposal` | 一份校验过的提案显示在画布上：Apply / Discard / Refine |
| `refining` | 用户要求修改提案（需要 `ready`）|
| `applied` / `discarded` / `error` | 已写入（一步可撤销）/ 已丢弃 / 出错（草稿保留）|

| 当前 \ 事件 | TYPE | CLEAR | SEND | TOOL_CALLS | TOOL_RESULTS | PROPOSAL | MESSAGE | APPLY | DISCARD | STALE / TARGET_CHANGED | REFINE | FAIL | RESET |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| idle | composing | – | sending* | – | – | – | – | – | – | – | – | – | – |
| composing | composing | idle | sending* | – | – | – | – | – | – | – | – | – | – |
| sending | – | – | – | toolQuery | – | proposal | idle | – | – | – | – | error | – |
| toolQuery | – | – | – | – | sending | – | – | – | – | – | – | error | – |
| proposal | – | – | – | – | – | – | – | applied | discarded | discarded | refining* | error | – |
| refining | – | – | – | toolQuery | – | proposal | proposal | – | – | – | – | error | – |
| applied / discarded | composing | – | sending* | – | – | – | – | – | – | – | – | – | idle |
| error | composing | idle | sending* | – | – | – | – | – | – | – | – | – | idle |

`*` 需要连接为 `ready`；离线时事件被拒绝（`AI_DISABLED`），阶段不变。选择、导航、加载、点建议、键入都不是能到达 `sending` 的事件。

## 5. 草稿、建议与手动路径

- **建议来自确定性的注册表**（`src/design/suggest.js`），不是模型：由目标（步骤、范围、引用）和这一步**真实存在的工具**决定。缺工具就不出现（例如没有类区域的读取工具，就没有 “Create a bed from this class”）。没有多选 bed 的能力，所以没有任何针对多个 bed 的建议。
- 点建议只把一句话放进可编辑的草稿（`…` 处等你填），不发送、不修改设计。草稿非空时再点建议是追加一行，不覆盖你写的。
- `I don't know` 是动作而不是草稿：放开该字段，值保持 unknown，什么都不写。
- **草稿按步骤各自保存**，并记住它是为哪个目标写的。之后选了别的对象，草稿不会悄悄改指向：出现一行 “This draft is about … You are now on …”，由你选 `Use the current selection` 或 `Clear draft`。
- 离线时 `Send` 禁用；`Keep note` 把草稿留在本次会话的记录里（只在这个窗口，不上传）。
- 每个目标同时给出手动路径：字段 → `Enter by hand`（打开左侧 Manual input 并把光标放在那一项上）；草坪 → `Draw` / `Use selection`；bed → `Edit boundary` / `Offset +0.5 m`。
- 输入框有焦点时，绘图快捷键（D / P / B / E / A / C / X / W / [ ]）不触发。`/` 把焦点放进输入框，Esc 离开。

## 6. 提案（`src/design/session.js`，本阶段只在测试 harness 里用 fixture 走通）

1. 一次回答里的全部写操作合成**一份**提案；先在事务里试运行再全部回滚，得到确切的前后差异（新增 / 改变 / 删除的 bed 与面积、受影响的 cell、类的数目），试运行不留痕迹（状态、id 计数、撤销栈、监听、本地保存都不变）。
2. 画布上区分：已有（虚线）、提议（实线与浅填充）、增加（绿色斜线）、去掉（红色斜线）、条件范围（赭色斜线）。
3. `Apply`：全部成功或全部不写；是**一步**撤销。提案里任何一个操作无效，整份不可应用。
4. 提案之后设计变了（bed 被改、有了新记录、规则变了）或选择变了：提案被丢弃并说明原因，**不改指向**。
5. 提案超出所选范围（改到别的草坪，或改了不是所选的 bed）：不能直接 Apply，需要你明确点 “Apply to that scope too”。
6. 有提案等待时：画布不接新图形，相机冻结，面板里改设计的工具不生效；Esc = Discard。
