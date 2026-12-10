# 交接 · Phase 02.1 — Intelligent Spatial Design Workspace

2026-11-29 · 仓库 `kaiyankay/Generative-Planting-Dev` · 分支 `feature/phase-02-1-workspace` · 起点 `c75b87c`（`feature/phase-02-spatial-overlay` 的最新提交，已含三角草坪审查与站点数据 1.1）· `main`、旧分支、`phase-01-stable-r2`、`legacy/` 都没有动；没有打标签，没有合并

执行的任务包：`Phase02_1_Workspace_Agent_Package` v1.0（任务包与其中的用户截图只在本机，没有进仓库）。

**LLM live integration: NOT IMPLEMENTED (API pending).** 见 [AI_INTEGRATION_HANDOFF.md](AI_INTEGRATION_HANDOFF.md)。

## 0. 起点的核对（W1）

- 远端在 `c75b87c` 之后没有新的提交；工作区干净。
- “另行委托的三角草坪审查”就是 `09d5d95` 与 `c75b87c`：结论是**几何遗漏**（四处，43.8 m²），已由站点数据 1.1 修正，报告在 [../phase-02/PLANTABLE_AUDIT.md](../phase-02/PLANTABLE_AUDIT.md)。本轮直接以它为基线，没有重复这项工作，也没有再改 framework：7 个 piece、1870.858 m²、2054 个 cell。
- 用户截图框出的两块三角形（Lawn 05、Lawn 06 靠斜向步道的一角）在 1.1 里是可种植的；线上检查脚本每次都验证这一点。

## 1. 交付了什么

还是那一个网站、那一张画布、那一套白底线稿与悬浮面板。流程仍是 **Site / Conditions / Beds / Overlay**。变化在于怎么用：

| | Phase 02 | Phase 02.1 |
|---|---|---|
| 工作单位 | 底部 S3 / S4 / S5，选区同时是裁切范围 | 任意物理草坪：单块、多块、全部。选区只是焦点，**不裁切**。要限制范围必须按 “Limit work to selection”，限制一直显示，可随时解除 |
| 被行政线切开的草坪 | 两个 piece 分别选 | 一块草坪（Lawn 03 = cp.mm.03a + cp.mm.03b） |
| 默认分类 | 夏至日照 6 h 一条界限（65 % / 35 %） | **Habitat**：日照 3 / 6 h × 树冠，土壤已知时自动加入；另有 Light、Spatial。研究见 [CLASSIFICATION_STUDY.md](CLASSIFICATION_STUDY.md) |
| 类的显示 | 只画选中的范围 | 全部草坪都画；选中的强调，其余退后 |
| 取景 | 固定留边，目标常被左面板盖住 | 按真实面板位置算出空闲矩形，目标放进去；面板开合、改窗口后保持；画图时冻结 |
| 换步骤 | 经常重新取景 | Site → 设计步骤转 Plan 并对准；Conditions ↔ Beds ↔ Overlay 位置、比例、视图都不变 |
| 面板 | 所有工具与长说明常驻 | 按当前在做的事显示少量控件：三段折叠的 Conditions；Beds 的入口 → 画 → bed 卡片 → 编辑横幅；Overlay 先给当前 bed |
| 画 bed | 选中了 bed 时会悄悄变成“加入”，并被选区裁切 | 普通绘制**永远新建**；改已有 bed 必须进 Edit / Add / Cut / Split / Erase，横幅点名 |
| 画的过程 | 只有轮廓 | 有效部分、被裁部分、与别的 bed 相交的部分实时区分；指针旁显示面积 |
| 无效的图形 | 出现 “Keep 76.0 m²” | 不写入、不进历史、没有 Keep 按钮，一句原因 |
| 条件输入 | 固定五项土壤 | 另可定义自己的字段（如 Winter waterlogging），带类型、单位或取值、时间语境；按全场 / 选区 / 手绘范围填写 |
| 自然语言 | 没有 | Conditions 与 Beds 各有一个 Describe 入口，如实显示 `AI not connected · API pending`；真实的工具合同、上下文、预览 → 应用 → 撤销、过期保护都已实现并用 fixture 测试 |

新增与改写的模块见 §8。

## 2. 运行

```
python3 -I tools/serve.py --port 8801          # http://127.0.0.1:8801/
```

公开的 Development Preview：https://kaiyankay.github.io/Generative-Planting-Dev/ （`preview.json` 写明分支与提交）。

```
.venv/bin/python tools/phase02_1/run_tests.py              # 23 项数据与逻辑测试（真实 Main Mall 数据）
.venv/bin/python tools/phase02_1/e2e.py                    # 46 步真实鼠标 / 键盘旅程，出截图与录屏（GP_ONLY=4 只跑某一段）
.venv/bin/python tools/phase02_1/classification_study.py   # 分类研究的数字与图
.venv/bin/python tools/phase02_1/make_demo.py              # 重新生成演示设计
.venv/bin/python tools/phase02/verify_context.py docs/phase-02-1/demo/main-mall-demo-context.json   # 用 Shapely 独立复核
.venv/bin/python tools/phase02_1/check_live.py https://kaiyankay.github.io/Generative-Planting-Dev/ <commit>
git worktree add /tmp/gp-base c75b87c && .venv/bin/python tools/phase02_1/repro_baseline.py --root /tmp/gp-base   # 在基线上复现用户报告的问题

.venv/bin/python tools/phase02/run_design_tests.py         # Phase 02 的 42 项，文件未改
GP_QA_OUT=/tmp/x GP_SITE_DATA=1.0 GP_SITE_QUERY=nav=sections .venv/bin/python tools/main_mall/e2e.py   # Phase 01 的 28 步
```

## 3. 怎么用（界面是英文，按钮名照原样）

1. **Site**。全场 Axo，和以前一样。底部一条：`PLANTABLE AREA · 6 lawns · 1871 m²`。单击一块草坪选中它（被分区线切开的草坪整块选中），Shift 单击加选或减选，`All`、`Clear`；选中后出现 `Focus`（或双击草坪、按 F）。`Continue` 进入 Conditions；不选就是 `Continue with the whole site`。
2. **Conditions**。图转到 Plan 并把目标放进面板之间的空处。面板三段：
   - *Understand*：站点模型已有的（日照、坡度、高程、树冠、步道）与土壤五项的已知比例。土壤现在全是 unknown。
   - *Add what you know*（可以跳过）：`Fill in`（范围选 Whole site / 当前选区 / Draw an area；填土壤或自己的字段；Evidence、日期、方法 → `Preview` → `Apply`）；`Import`（CSV / GeoJSON）；`Demo`（Vancouver demo 情景，开与关）；`Describe`（未连接）。表单里的 “+ a condition of your own” 定义新字段。
   - *Classification*：`Light / Habitat / Spatial`；一句话说明按什么分、哪些未知所以没用。`advanced` 里可勾选任何轴、改界限、换日期与冠层假设、把自己的字段选进分类。
   - 类的图例在右下：类号、条件、面积、比例；有选区时可切换“选区 / 全场”的面积口径。再点一次已选中的草坪，右侧 Inspector 给出该点的精确值、所在 cell、类与自己的字段。
3. **Beds**。位置与比例不变。入口三个：`Draw`、`Use whole area`（有选区时是 `Use selection`）、`Describe`。
   - `Draw` → `Polygon`（P）/ `Freehand`（D）/ `Brush`（B）。画的时候有效部分是绿色，草坪外的是灰色斜线，碰到别的 bed 的是红色斜线，指针旁有面积。松手或闭合就是一块**新** bed。
   - 画完后是 bed 卡片：改名、面积、`Edit boundary`（E，或双击 bed）、`Draw another`、`View overlay`；下面一排 `Add`（A）`Cut`（C）`Split`（X）`Erase`；再下面 Offset ±0.25 / ±0.5 m、simplify、focus、delete。
   - 进入 Edit / Add / Cut / Split / Erase 后，面板顶上是一条写着 “Adding to 〈名字〉” 之类的横幅和 `Done`。
   - 需要你决定时（与别的 bed 重叠、很大一部分落在草坪外、自交损失很大）屏幕下方出现红框的一条：`Trim this shape / Trim 〈另一块〉 / Merge / Cancel` 或 `Keep / Redraw / Cancel`。选之前什么都不写。
   - `more`：`Load editable example`、`Import outline…`、`Clear beds`、手绘平滑度、吸附、快捷键、最近的历史。撤销与重做在面板标题右侧（⌘Z / ⇧⌘Z）。
   - 底部条：选中草坪后可以 `Limit work to selection`。限制期间条上一直显示 `WORKING AREA …` 与 `Lift limit`，范围外的草坪画成斜线；在范围外画会被拒绝并给出 `Lift the limit` 按钮。
4. **Overlay**。位置、比例、视图都不变。当前 bed 按类分区、编号；面板给出它的类面积分布，下面三行写明口径：This bed / （Working area）/（Selection）/ Whole site。`all figures` 展开闭合检查、日照、坡度、高程、土壤与全部 bed 的合计；`files` 展开 Export JSON / Import… / Load demo design / Reset design。切到 Axo 时树冠只画轮廓。
5. **保存**：随时存在这台浏览器里（bed、记录、字段、工作范围、分类方案）。换机器用 Export JSON。

## 4. 给后续阶段的接口

见 [DATA_CONTRACT.md](DATA_CONTRACT.md)。要点：Phase 02 的接口全部照旧；新增物理草坪、工作范围、分类方案、自定义字段、三种口径的统计、分类预览，以及 `GP.design.assistant`（模型接入的边界）。设计文件 `schemaVersion` 仍是 `0.1.0`，新增的块列在 `extensions` 里；Phase 02 的文件照常导入。

## 5. 对已有文件的改动

| 文件 | 改了什么 |
|---|---|
| `src/design/ui.js`、`panels.js`、`design.css` | 重写：状态、选择、即时反馈、上下文面板、选择条、提示行 |
| `src/design/workspace.js` | 增加：方案、自定义字段、物理草坪、工作范围、三种口径统计、分类预览、文件扩展块与迁移；导入 / 重置的撤销包含分类。已有方法的行为不变（Phase 02 的 42 项测试未改、全过） |
| `src/design/cells.js` | 增加轴（树冠、距步道等、自定义字段）与方案定义 |
| `src/design/beds.js` | 新图形裁到工作范围；proposal 增加损失、无变化、依据版本；`commit` 拒绝过期与无变化 |
| `src/site/app.js` | 挂钩：选择条交给设计层；单击选物理草坪；双击聚焦；Fit 与设计步骤的 home 用空闲矩形；换视图时保持位置；设计步骤里改变选择的单击不再弹出 Inspector；`?nav=sections` 保留 Phase 01 的条 |
| `index.html` | 两个 `<meta>`：模型服务端地址与模型标识，都为空 |
| `tools/main_mall/e2e.py` | 增加环境变量 `GP_SITE_QUERY`（给重跑加地址参数）；**断言一条没动** |

没有改动：两个站点数据版本的全部文件、`src/site/model.js`、`scene.js`、`analysis.js`、`sectionview.js`、`style.js`、`trees.js`、`src/lib/geom.js`、`src/design/geomops.js`、`overlay.js`、`importers.js`、`tests/site-tests.js`、`tests/design-tests.js`、`legacy/`、`docs/main-mall/`、`docs/phase-02/`。

Site 步骤里看得见的差别：底部条的内容（不再有 S3 / S4 / S5；多了 Continue），以及 Fit 会避开右侧的 Inspector。

## 6. 实际存在的限制与未完成项

1. **没有接入语言模型。** Describe 两处是预留；按钮禁用。真实调用的测试一项都没有做。
2. **土壤仍然全未知。** Habitat 在当前数据下只是光照 × 树冠（6 类，其中一类只占 0.7 %）。
3. **Lawn 01 的光照本来就均匀**：换成两条界限它仍是 97 % / 3 %，靠树冠轴才分开（166 / 60 m²）。没有为它另调界限。
4. **Phase 01 的真实输入旅程**在默认界面上是 25 / 28：三步要点击已经按任务书移除的 S3 / S4 / S5。加 `?nav=sections`（保留的参考导航）是 28 / 28。也就是说，这 28 步验证的是保留的兼容模式加上未受影响的部分；默认的选择条由本轮的 46 步覆盖。
5. **Phase 02 的真实输入旅程**（`tools/phase02/e2e.py`，30 步）驱动的是被重写的旧面板，**不再适用，没有运行**。它覆盖的几何旅程在本轮的旅程 3、4、6 里重新走了一遍；Phase 02 的 42 项数据与几何测试原样通过。`tools/phase02/shots.py`、`check_live.py` 同理，由 `tools/phase02_1/` 下的新工具取代。
6. **只在 Chrome 里测过**（无头模式，ANGLE Metal，1440 × 900、1024 × 520、820 × 620）。Safari、Firefox、真实触屏、手写笔都没有测。
7. **窄屏**（< 900 px）：面板是底部的一条，取景避开它；但 Back to site 与 Limit 按钮在这个宽度下隐藏，760 px 以下只做了不遮挡的基本版式。
8. **Section 视图**没有 Phase 02 / 02.1 的内容（任务书：暂不重做）。
9. **录屏**是输入过程中浏览器实际显示的帧拼成的动图（约 2–3 帧 / 秒，缩到 2/3），不是连续视频；无头模式下没有系统鼠标指针，指针位置靠画面里的反馈（指针旁的面积标签、画笔圆圈）看出。
10. **“首次用户旅程”是 agent 的脚本化自测**，不是真人测试。它能说明步数与面板文字量，不能说明真人是否会迷路。
11. **自交损失的比例是栅格估计**，只用于决定是否询问。
12. **画笔会话**：同一次画笔里的笔触并入第一笔新建的 bed；想用画笔画第二块要先按 Done。这是有意的，但可能需要你的意见。
13. **多边形工具**仍然直接拒绝自交的角点（与 Phase 02 相同）；只有手绘走 even-odd。
14. **规则的修改仍不进撤销栈**（Phase 02 的限制），但导入与重置的撤销现在会一并恢复分类。
15. **距离类的轴**（距步道、距设施）只是几何距离，不是退距或根区；固定设施的位置误差 ±3.5 m。
16. **性能**（本机）：打开设计步骤首次分类约 0.5 s；画图时的即时裁切每 70 ms 一次；46 步旅程全程无控制台错误。没有在更大的场地上测。
17. Phase 02 HANDOFF §6 里与本轮无关的限制（Split 只支持直线、圆角是 24 边形、点样不按半径扩展、经纬度导入没有基准改正、设计文件约 3 MB 等）没有变化。

## 7. 需要你决定的事

1. **默认方案**用 Habitat（光照 × 树冠）是否合适，还是先用更简单的 Light（3 类）。
2. **日照界限** 3 h / 6 h 只是起始建议（敏感度见研究 §3）。
3. **提交策略的阈值**：落在草坪外超过 25 % 且超过 2 m² 才询问；自交损失超过 15 % 才询问。
4. **画完之后**：Polygon / Freehand 画完即退出绘制并选中新 bed（要再画按 `Draw another` 或快捷键）；画笔保持会话直到 Done。是否符合你的习惯。
5. **设计步骤里的单击**：改变选择的单击不再弹出 Inspector，再点一次已选中的草坪才读该点。
6. **物理草坪的名字** Lawn 01–06 是按 `lawnId` 顺序起的；如果有惯用的叫法可以换。
7. **`?nav=sections`** 这个参考导航是否保留。
8. **模型服务端**放在哪里（见 AI_INTEGRATION_HANDOFF §3），以及拿到 key 后由谁来做真实调用测试。
9. Phase 02 HANDOFF §7 里尚未决定的项（树下草带是否纳入 framework、Lawn 03 在纪念碑处的分界线、容差、数据 1.1 的标签等）没有变化。
10. **冻结**：等你亲自用过之后再决定是否打 `phase-02-stable` 与进入 Phase 03。本轮没有打标签，没有合并到 `main`。

## 8. 文件地图（新增）

```
src/design/camera.js         空闲矩形与取景；延迟到操作结束的取景
src/design/state.js          bed 模式转移表、条件范围状态、换步骤时的相机规则、提交策略
src/design/fields.js         用户定义的条件字段：校验、取值检查、成为分类轴的条件
src/design/assistant.js      模型接入的边界：provider 状态、上下文、工具、预览 / 应用 / 过期
src/design/cluster.js        k-means（研究用）
tests/workspace21-tests.{html,js}             23 项测试
tests/fixtures/assistant-tool-calls.json      手写的工具调用记录（不是模型输出）
tools/phase02_1/             e2e / run_tests / classification_study(+study.js) / make_demo / check_live / repro_baseline
docs/phase-02-1/             HANDOFF、DATA_CONTRACT、CLASSIFICATION_STUDY、METHOD_AND_SOURCES、UX_STATE_MACHINE、
                             AI_INTEGRATION_HANDOFF、TEST_REPORT、VISUAL_QA、assistant.config.example.json
docs/phase-02-1/demo/        main-mall-demo-context.json、sample-beds.geojson
docs/phase-02-1/study/       classification_study.json、两张对比图
docs/phase-02-1/qa/          unit_tests.json、e2e.json、e2e/（截图）、recordings/（六段录屏）、before/（基线上的复现）、
                             regression/（Phase 01 / 02 的重跑记录）、verify_context.json、live.json
```
