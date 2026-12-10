# 交接 · Phase 02.2 — Contextual Spatial Workspace & AI-ready Interaction（离线）

2026-11-29 · 仓库 `kaiyankay/Generative-Planting-Dev` · 分支 `feature/phase-02-2-claude-integration` · 起点 `d29d00c`（`feature/phase-02-1-workspace` 的最新提交；远端在它之后没有新提交，工作区干净）· 没有合并到 `main`，没有打标签，`phase-01-stable-r2`、旧分支、`legacy/`、两个站点数据版本都没有动

执行的任务包：`Phase02_2_Contextual_AI_Agent_Package`（任务书、API_SETUP、十张图解、用户截图；都只在本机，没有进仓库）。显示名称改为 **Planting Intelligence**。

**对任何语言模型的真实请求：0。** 没有读取或询问任何 API Key。界面上没有任何模拟的 AI 输出。见 [API_SETUP.md](API_SETUP.md)。

## 1. 交付了什么

还是那一个网站、那一张画布、那一套白底细线稿与悬浮面板。变化的是组织方式：

| | Phase 02.1 | Phase 02.2 |
|---|---|---|
| 流程 | Site / Conditions / Beds / Overlay 四步并列 | **两级**：项目阶段 `01 Site Setup · 02 Spatial Design · 03 Intention & Knowledge（planned）· 04 Planting Mix（planned）`；Spatial Design 里两个平级模式 `Conditions | Beds`，顺序任意 |
| Overlay | 必须走到的第四步 | **Planting Zones**：自动推导的结果，Beds 里的一个可选视图（`Beds | Zones`）。没有“运行”按钮；bed、条件、分类一变就跟着变。旧的 `?step=overlay`、旧接口、旧文件都兼容 |
| 左面板 | 每步一个面板，说明与工具混在一起 | **Tools**：只放手做的事 |
| 右侧 | 右下角的图例框；点读数 | **Inspector**：范围 → Light / Ground / Soil / Spatial / 自己的字段 → 分类。每一行都可以点，点了只是“指着它”，不写入、不发送 |
| 自然语言 | Conditions 与 Beds 各一个 Describe 框 | **底部一个统一的命令条**：上下文 chip（步骤、范围、点到的字段 / bed / 类 / zone）、一个引导问题、只填草稿的建议、本地草稿、手动路径、如实的状态 `Claude · AI not enabled` |
| 选择条 | 底部一条 | 并入命令条：范围 chip（× 清除）；工作范围限制是带 `Lift` 的 chip，任何窗口宽度都在 |
| 分类的名字 | `Habitat` + `partial` | `Habitat · Light + canopy` + `Soil unknown`：说的是此刻真正参与分类的轴 |
| 图例 | 全部类，长标签 | 只列出现的类；短标签；点开看完整条件；点一类在画布上突出它 |
| 改分类 | 不能撤销 | 是一步可撤销的操作 |
| 土壤轴自动加入 | 悄悄发生 | 立刻告知（`6 → 9`），并给 `Keep the earlier classes` |
| AI 接入 | 单次调用的预留边界，未连接 | 本地安全服务端 + 共享 Provider + 有界的读工具循环 + 原子提案；**全部离线**，用手写 fixture 测试 |
| 交给 Phase 03 | 设计文件 | 另有带版本的 **Spatial Design output**（[SPATIAL_DESIGN_OUTPUT.md](SPATIAL_DESIGN_OUTPUT.md)）|

## 2. 运行

```
python3 -I tools/serve.py --port 8801              # 只看网页：http://127.0.0.1:8801/
python3 -I tools/ai_backend/server.py --port 8801  # 网页 + 本地 AI 状态接口（离线；启动时打印 AI: offline）
```

公开的 Development Preview：https://kaiyankay.github.io/Generative-Planting-Dev/ （`preview.json` 写明分支与提交）。它是静态页面：没有服务端，没有 key，命令条写 `AI not enabled`，其余功能照常。已发布的是代码提交 `f76a4f2`（gh-pages `e9d8e80`），发布后用 `tools/phase02_2/check_live.py` 在浏览器里核对过 13 / 13（`qa/live.json`、`qa/live-1440x900.png`）：界面在、命令条如实、公开页面没有任何 API 路径的请求也不探测服务端、fixture 入口被拒绝、旧的 Overlay 地址可用、演示设计的 Spatial Design output 自检通过。本文件所在的提交只多了这次核对的记录。

```
.venv/bin/python tools/phase02_2/run_tests.py             # 20 项：上下文、建议、状态、闸门、提案、读工具、事务、合同、zones
.venv/bin/python tools/ai_backend/run_tests.py            # 46 项：本地服务端（带网络守卫）
.venv/bin/python tools/phase02_2/e2e.py                   # 真实鼠标 / 键盘旅程，出截图与录屏（GP_ONLY=4 只跑某一段）
.venv/bin/python tools/phase02_2/shots.py after           # 四种窗口尺寸的截图（before 由同一脚本在基线上拍）
.venv/bin/python tools/phase02_2/export_tool_schemas.py   # 网页的工具定义 → 服务端白名单（--check 只核对）
.venv/bin/python tools/phase02_2/make_contract_example.py # Spatial Design output 的示例
.venv/bin/python tools/phase02_1/run_tests.py             # Phase 02.1 的 23 项，文件未改
.venv/bin/python tools/phase02/run_design_tests.py        # Phase 02 的 42 项，文件未改
GP_QA_OUT=/tmp/x GP_SITE_DATA=1.0 GP_SITE_QUERY=nav=sections .venv/bin/python tools/main_mall/e2e.py   # Phase 01 的 28 步
```

## 3. 怎么用（界面是英文，按钮名照原样）

1. **Site Setup**。全场 Axo，和以前一样。单击草坪选中，Shift 加选。命令条里是范围 chip；`Open Spatial Design`（或顶部 `02 Spatial Design`）进入。
2. **Conditions**。
   - 右侧 Inspector：标题是范围（`Lawn 06 · 315 m²`，可切 `show whole site`）。Light / Ground 是站点模型已有的值（点开看来源）；Soil 五项现在都是 `Unknown`，各有 `+ Add`。
   - 点 `+ Add`（或点那一行）：底部命令条出现 `Lawn 06` 与 `Soil moisture` 两个 chip、一个问题、几个建议。`Enter by hand` 打开左侧 Manual input 并把光标放在那一项上：这是现在真正能录入的路。建议（`Describe seasonal moisture` 等）只把一句话放进可编辑的草稿，不发送。`I don't know` 放开这一项，值保持 unknown。
   - 左侧 Tools：`Manual input`（范围 → 值 → Evidence → `Preview` → `Apply`）、`Import data`、`Custom field`、`Demo scenario`；折叠的 `Classification`（Light / Habitat / Spatial，advanced）、`Records`、`Files`。
   - Inspector 下半是分类：`Habitat · Light + canopy`、`Soil unknown`、出现的类。点一类：画布上突出它，展开完整条件。
3. **Beds**。位置与比例不变。
   - 左侧：`Polygon`（P）/ `Freehand`（D）/ `Brush`（B）/ `Use whole area`（W）/ `Import boundary…`。选中 bed 后上面多出它自己的工具：`Edit boundary`（E）、`Add`、`Cut`、`Split`、`Erase`、Offset、Simplify、Focus、Delete。绘制规则与上一版相同（普通绘制永远新建；改已有 bed 必须进入点名的模式）。
   - 右侧：bed 列表；选中一块后是它的 **Planting zones**（最多先列三类，面积与比例）、`Zones cover the whole bed`、`Soil unknown`、`Details`（闭合检查、日照 / 坡度 / 土壤统计、版本、导出）。
   - `Beds | Zones`：切到 Zones，bed 按类分区显示；点一类只突出该 bed 里的这一类，再点清除。没有选中 bed 时给出全部 bed 的合计并写明范围。一块 bed 只有一类也是正常结果；没有任何地方要求切分。
   - 命令条：选中草坪时 `Limit work here` 设工作范围；设了之后一直有 `Limit: … · Lift`。
4. **命令条**在三步里都在。点 `Claude · AI not enabled` 看说明。输入框里的字是本地草稿，按步骤各自保留；`Keep note` 把它留在本次会话的记录里（右上角的图标）。`/` 把光标放进输入框；输入时绘图快捷键不触发。
5. **保存**：照旧存在本机浏览器；Tools › Files 里 `Export design`、`Import…`、`Spatial Design output`、`Load demo design`、`Reset design`。

## 4. 给后续阶段的接口

- [SPATIAL_DESIGN_OUTPUT.md](SPATIAL_DESIGN_OUTPUT.md)：`planting-intelligence/spatial-design-output` 1.0.0。
- [AI_ARCHITECTURE.md](AI_ARCHITECTURE.md)：上下文、工具、会话协议、提案规则。
- 浏览器：`GP.design.context`、`GP.design.ai`、`GP.design.zones`、`GP.design.contract`（新增）；Phase 02 / 02.1 的接口全部照旧（`apiVersion` 仍是 `0.2.0`，设计文件 `schemaVersion` 仍是 `0.1.0`）。

## 5. 对已有文件的改动

| 文件 | 改了什么 |
|---|---|
| `src/design/ui.js` | 两级流程；`overlay` 步骤改为 Beds + Zones 的兼容映射；Zones 与类的突出显示；共享上下文；命令条的动作；提案在画布上的显示；分类改动进撤销栈；`Spatial Design output` 导出 |
| `src/design/panels.js` | 流程条改为阶段 + 模式；左面板改为 Tools（表单、分类、记录、文件的内容基本保留，重新归组）；原来的 Overlay 面板、Describe 框、图例框移除（内容分别去了 Inspector 与命令条）|
| `src/design/design.css` | 末尾新增 “Phase 02.2” 一段；之前的规则没有删 |
| `src/design/assistant.js` | 新增三个只读工具 `readLawn / readBed / readClassRegion`；Site Setup 只读；`kindOf / has`。Phase 02.1 的 `AssistantProvider` 原样保留给它的测试 |
| `src/design/workspace.js` | 新增 `transaction()`；`emit()` 在事务期间排队。已有方法的行为不变（42 + 23 项旧测试未改、全过）|
| `src/design/camera.js` | 面板清单加入 `#modes / #dinspect / #aibar`；命令条按展开后的高度计入 |
| `src/site/app.js` | 副标题；`?step=overlay` 与 `?zones=1`；Reset 清除 zones；地址里保留 `harness` |
| `index.html` | 标题与显示名称；关于 AI 连接的注释 |
| `.gitignore`、`tools/deploy_preview.sh` | 放行 `.env.example`；发布前拒绝被跟踪的 `.env*` 与形如 key 的字符串 |

新增：`src/design/{context,suggest,aistate,provider,session,aibar,inspector,contract}.js`、`tools/ai_backend/`、`tools/phase02_2/`、`tests/workspace22-tests.{html,js}`、`tests/fixtures/assistant22-turns.json`、`.env.example`、`docs/phase-02-2/`。

没有改动：两个站点数据版本的全部文件、`src/site/model.js`、`scene.js`、`analysis.js`、`sectionview.js`、`style.js`、`trees.js`、`src/design/{cells,beds,geomops,overlay,importers,fields,state,cluster}.js`、`tests/site-tests.js`、`tests/design-tests.js`、`tests/workspace21-tests.js`、`legacy/`、`docs/main-mall/`、`docs/phase-02/`、`docs/phase-02-1/`。

## 6. 实际存在的限制与未完成项

见 [TEST_REPORT.md](TEST_REPORT.md) 与 [VISUAL_QA.md](VISUAL_QA.md) 的对应小节；这里是清单。

1. **AI 没有启用，也没有被真实测试过。** 命令条的发送、读工具循环、提案、Refine 只用手写 fixture 走通。真实模型会不会选对工具、给出合理参数，完全未知。
2. **服务端里唯一会联系 provider 的代码（HTTP 错误、超时的处理）没有被执行过。**
3. **模型标识 `claude-sonnet-5-5` 是候选值，没有在账户上验证**；`AI_MAX_OUTPUT_TOKENS=1024` 可能偏小（见 API_SETUP §4）。
4. **建议里写的事离线时做不了。** 例如 `Widen this bed` 只是填一句草稿；能做的是旁边的手动路径。命令条因此把手动路径排在前面。
5. **土壤仍然全未知**；Habitat 实际是光照 × 树冠。
6. **新轴是否值得加入分类没有自动判断**，只做到“加入即告知、可一键保持原样”。
7. **只在 Chrome 无头模式下测过**（ANGLE Metal）。Safari、Firefox、真实触屏都没有测。
8. **窄屏**（< 900 px）做到了抽屉互斥、工具可及、限制可解除；没有做触控手势的专门设计，绘制在手机上仍然不现实。
9. **Section 视图**里没有本阶段的内容，命令条在该视图隐藏。
10. **`?nav=sections`**（Phase 01 的参考导航）下命令条隐藏，底部仍是 S3 / S4 / S5 条。Phase 01 的 28 步旅程是在这个模式下通过的。
11. **录屏**是输入过程中浏览器实际显示的帧拼成的动图，不是连续视频；无头模式没有系统鼠标指针。
12. **旅程测试是 agent 的脚本化自测**，不是真人使用。
13. Phase 02 / 02.1 HANDOFF 里与本轮无关的限制没有变化。

## 7. 需要你决定的事

1. **`+ Add` 的落点**：按任务书，它把字段放进命令条（离线时那里只能写草稿，真正录入要再点 `Enter by hand`）。离线期间是否改为直接打开左侧 Manual input？
2. **`Show zones` 按钮**：图解里是 bed 面板上的一个按钮；实现为 Inspector 顶部的 `Beds | Zones` 切换（一个状态只留一个控件）。
3. **视图切换**（Axo / Plan / Section）从顶部正中移到右上第二行，给阶段条让位。
4. **类的短标签**：前两个条件 + `+3 more`。
5. **土壤轴加入分类**：现在是自动加入并告知。是否改为默认不加、由你勾选；是否需要按面积占比自动判断。
6. **默认方案、3 h / 6 h 界限、提交策略阈值、Lawn 的名字**：沿用上一版，未变。
7. **启用 AI 的时间、预算与测试范围**；本地服务端之外是否需要可公开的部署。
8. **冻结**：等你用过之后再决定是否打 `phase-02-stable` 与进入 Phase 03。
