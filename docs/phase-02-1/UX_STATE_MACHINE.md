# UX State Machine · 交互状态

2026-11-29 · 这里写的表就是运行的表：`src/design/state.js`（`BED_TABLE`、`AREA_TABLE`、`STEP_CAMERA`、`COMMIT_POLICY`、`decide()`），测试见 `tests/workspace21-tests.js` W5。

界面按 `step + selection + mode + activeBed + pendingProposal` 渲染。任何时刻只有一个 mode。

## 1. 六个不同的东西

| 概念 | 是什么 | 谁决定 | 在代码里 |
|---|---|---|---|
| Site | 整个 Main Mall 模型 | 数据 | `SiteModel` |
| Plantable Framework | 真实的可种植范围（7 个 piece，1870.9 m²） | 数据 1.1 | `candidatePlantable` |
| Physical lawn | 一块真实草坪。被行政线切成两个 piece 的仍是一块（Lawn 03 = cp.mm.03a + cp.mm.03b） | 数据的 `lawnId` | `ws.lawns` |
| Selection（焦点） | 用户此刻在看哪些草坪。**不限制绘图** | 单击 / Shift 单击 / All / Clear | `S.sel` |
| Working area（工作范围） | 用户**主动**设的限制：新图形只落在这些草坪上 | 只有按 “Limit work to selection” | `ws.workArea` |
| Bed | 设计师画的独立几何 | 设计师 | `ws.beds` |
| Environmental cell | 固定的 1 m 计算单元 | 算法 | `ws.grid` |

UBC Section 3 / 4 / 5 只保留为元数据（`piece.sectionId`、`lawn.sectionIds`、Layers 里的 Sections 图层）和旧文件兼容。默认界面里没有按 Section 导航；`?nav=sections` 仍可打开 Phase 01 的 S3 / S4 / S5 条（参考导航，Phase 01 回归用）。

## 2. Beds 步骤的 mode

| mode | 含义 | 左键 | 面板显示 |
|---|---|---|---|
| `idle` | 什么都没选 | 平移；点 bed 选中，点草坪设为焦点 | 三个入口 Draw / Use whole area / Describe；bed 列表 |
| `draw` | 画**新** bed（不管之前选中了哪块） | 归画图工具 | “New bed” 横幅 + Polygon / Freehand / Brush + 一行提示 |
| `whole` | 下一次点击的草坪整块成为新 bed | 点草坪 | “Use a whole lawn” 横幅 |
| `bed` | 一块 bed 是当前对象 | 平移；点别的 bed 切换 | bed 卡片：Edit boundary / Draw another / View overlay；Add / Cut / Split / Erase；Offset、simplify、focus、delete |
| `edit` | 拖动、增删当前 bed 的角点 | 角点手柄 | “Editing 〈名字〉” 横幅 + Done |
| `add` | 画的图形**并入**当前 bed | 归画图工具 | “Adding to 〈名字〉” 横幅 + 形状工具 + Done |
| `cut` | 画的图形从当前 bed **挖去** | 归画图工具 | “Cutting from 〈名字〉” 横幅 |
| `split` | 一条直线把当前 bed 切成两块 | 拖线 | “Splitting 〈名字〉” 横幅 |
| `erase` | 橡皮只擦当前 bed | 涂抹 | “Erasing from 〈名字〉” 横幅 |
| `describe` | 预留的自然语言入口（未连接） | 平移 | AI 状态 + 示例 |

### 转移表（事件 → 下一个 mode）

| 当前 \ 事件 | DRAW | WHOLE | DESCRIBE | PICK_BED | EDIT | ADD | CUT | SPLIT | ERASE | COMMITTED | DONE | ESC | BED_GONE | LEAVE（换步骤） |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| idle | draw | whole | describe | bed | – | – | – | – | – | bed | – | idle | – | idle |
| draw | draw | whole | describe | – | – | – | – | – | – | **bed**（画笔：仍 draw） | bed/idle | bed/idle | draw | bed/idle |
| whole | draw | – | describe | – | – | – | – | – | – | bed | bed/idle | bed/idle | – | bed/idle |
| bed | draw | whole | describe | bed | edit | add | cut | split | erase | bed | – | idle | idle | bed |
| edit | draw | – | – | – | – | add | cut | split | erase | edit | bed | bed | idle | bed |
| add | draw | – | – | – | edit | – | cut | – | – | **bed**（画笔：仍 add） | bed | bed | idle | bed |
| cut | draw | – | – | – | edit | add | – | – | – | **bed**（画笔：仍 cut） | bed | bed | idle | bed |
| split | draw | – | – | – | edit | – | – | – | – | bed | bed | bed | idle | bed |
| erase | draw | – | – | – | edit | – | – | – | – | erase | bed | bed | idle | bed |
| describe | draw | whole | – | bed | – | – | – | – | – | bed | bed/idle | bed/idle | – | bed/idle |

“–” = 这个事件在该 mode 下不改变 mode。“bed/idle” = 有当前 bed 就回 `bed`，否则 `idle`。

不变量（都有测试）：

1. **普通绘制永远新建。** `draw` 下的图形走 `createBed`，之前选中的 bed 只是继续显示，不是目标。唯一的例外是同一次画笔会话：第一笔新建 bed，之后的笔触并入**这一笔刚建的那块**，横幅写 “Painting 〈名字〉”，按 Done 结束。
2. **改已有对象必须点名。** 只有 `edit / add / cut / split / erase` 修改 bed，横幅里写着它的名字和退出方式。`add / cut` 用 Polygon 或 Freehand 时画完一个图形就回到 `bed`；用画笔时保持，直到 Done。
3. **需要 bed 的 mode 不会在没有 bed 时存在**（bed 被删除 → `idle`）。
4. **离开步骤或按 Esc 不会留下武装着的工具**，未闭合的草图直接丢弃，不提交。
5. **有待决定的 proposal 时只有两件事可做**：在提示条里选择，或取消（Esc）。画布不接新图形，面板里其他会改设计的按钮也不生效。

## 3. Conditions 步骤

三段，一次展开一段：**Understand**（现有数据、未知项）→ **Add what you know**（Fill in / Import / Demo / Describe，一次一个入口；可以整段跳过）→ **Classification**（Light / Habitat / Spatial；Advanced 折叠）。

画条件范围是一个小状态机：`off → drawing →（闭合：预览）| （Esc / 换步骤：off）`。它与 Beds 的画图状态互不相干：条件范围不会变成 bed。

## 4. 相机

相机只在有明确意图时自己动：换步骤、Focus、双击、Back to site、Fit / F、换视图、开合面板、改窗口大小。滚轮和拖动不触发任何模式转换。

| 时刻 | 相机 |
|---|---|
| 首次打开（Site） | 全场 Axo（Phase 01 的取景，未改） |
| 单击草坪 | 选中，不动相机 |
| 双击草坪，或 Focus / F | 把选中的草坪（多选时取并集）放进**空闲矩形** |
| Back to site | 全部草坪放进空闲矩形 |
| Site → Conditions / Beds / Overlay | 转到 Plan；有选择则对准选择，没有则对准全部草坪 |
| Conditions ↔ Beds ↔ Overlay | **位置、比例、视图都不变** |
| 回到 Site | 回到离开 Site 时的视图与相机（默认全场 Axo） |
| 用户自己切到 Axo / Section | 之后换步骤不再切回 Plan；**开始画图**时才转到 Plan，位置与比例保持 |
| 面板收起 / 展开、Layers 开合、窗口改大小 | 如果当前视角是自动取景得到的，重新放进新的空闲矩形；如果用户手动动过，不动 |
| 正在画一笔、拖角点、有待决定的 proposal | **冻结**。这期间请求的取景被记下，操作结束后再执行 |

**空闲矩形**（`src/design/camera.js`）：读取此刻屏幕上每个悬浮面板的真实 DOM 边界（标题、流程条、步骤面板、视图切换、工具按钮、Layers、Inspector、图例、选择条、方向切换、指北针、读数、提示条），在其中找最大的空矩形。按目标的长宽比打分；缩放比例相差不到 12 % 的候选里取面积最大的，避免把目标塞进面板之间的窄缝。目标再留 18 px 边距。小草坪不会被放大到超过 30 px/m。没有用 CSS 平移或裁剪画布，所以屏幕坐标到世界坐标的映射不变（e2e 旅程 1、2 每次取景后都验证）。

窄屏（< 900 px）时步骤面板变成底部的一条（高度不超过 44 %），空闲矩形就是它上面的部分；Back to site 与 Limit 按钮在这个宽度下隐藏（限制见 HANDOFF §6）。

语义缩放：远处读区域（类的分界线与少量类号），≥ 9 px/m 出现 1 m 网格，≥ 34 px/m 出现 cell 编号；角点手柄只在 `edit` 下出现。缩放不改变选择、数据、mode 或工作范围。

## 5. 提交策略（W6）

每个图形先 `preview`，再由 `decide()` 决定：

| 情况 | 结果 |
|---|---|
| 有错误：没有有效面积（全在铺装上）、什么都没加上、什么都没切到、形状没变、在工作范围之外 | **不写入，不进历史**，不出现 Keep 按钮；提示条给一句原因和下一步（在工作范围外时带 “Lift the limit” 按钮） |
| 与另一块 bed 重叠 | **总是询问**：Trim this shape / Trim 〈另一块〉 / Merge / Cancel。选择之前什么都不写 |
| 画的图形有超过 **25 %** 且超过 **2 m²** 落在草坪外 | 询问：Keep 〈面积〉 / Redraw / Cancel。画笔不问（它的颜料在画的时候就停在草坪边上，看得见） |
| 手绘轮廓自交，按 even-odd 留空的部分超过它围住面积的 **15 %** | 询问。比例是在 160 px 栅格上估的，只用来决定要不要问，不用来算面积 |
| 其余 | 直接提交，是一步可撤销的操作；提示条一行写明结果和被裁掉的面积，带 Undo |

画的过程中的即时反馈（与提交用的是同一套裁切）：有效部分填色，会被裁掉的部分灰色斜线，碰到别的 bed 的部分红色斜线；指针旁的标签写当前有效面积、草坪外的面积、碰到了谁。

## 6. 提示

- 普通提示是画布下方的一行（`#hint`），几秒后自己消失，可以关；需要用户知道但不必确认的（裁掉了多少、轮廓自交）是黄色的一行，带 Undo。
- 需要决定的只出现在提示条（`#propbar`），红框。
- 步骤面板里不再有整块的红色警告。
- 状态、工具、范围都有文字和线条图标，不只靠颜色。
