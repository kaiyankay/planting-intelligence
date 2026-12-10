# 交接 · Phase 02 — Spatial Design & Environmental Overlay

2026-11-29 · 仓库 `kaiyankay/Generative-Planting-Dev` · 分支 `feature/phase-02-spatial-overlay`（从标签 `phase-01-stable-r2` / `6871c9c` 建立）· `main`、`feature/main-mall-phase01`、两个 Phase 01 标签都没有动

执行的任务书：[PHASE_02_AGENT_BRIEF.md](PHASE_02_AGENT_BRIEF.md) v1.0。

## 0. 修订 · 站点数据 1.1（2026-11-29）

评审时发现斜向步道两侧的两块三角形草坪没有进入 Plantable Framework。逐层核对后确认是 Phase 01 候选几何的裁切错误（共四处，43.8 m²），已建立**站点数据 1.1** 修正；数据 1.0 原样保留，网页默认读 1.1，`?data=1.0` 仍可打开旧版本。成因、真实几何对比图、新旧对照和全部重新验证的结果见 **[PLANTABLE_AUDIT.md](PLANTABLE_AUDIT.md)**。

本文件下面的数字已按数据 1.1 更新：Plantable Framework 7 块、1870.9 m²、2054 个 cell。在 1.0 上画的设计文件和浏览器里保存的设计可以直接在 1.1 上打开。

## 1. 交付了什么

还是那一个网站、那一张画布。Phase 01 的模型、数据、线稿和界面原样保留，上面多了一条四步的工作流：**Site / Conditions / Beds / Overlay**。

| 模块 | 用户能做的 | 数据 |
|---|---|---|
| **02A** Environmental Cells & Condition Input | 看 1 m cell 与环境类；切换情景；改分类规则；按范围或手绘范围补充土壤条件（先预览再写入）；导入 CSV / GeoJSON | `src/design/cells.js`、`workspace.js`、`importers.js` |
| **02B** Planting Bed Editor | 整块采用、多边形、自由曲线、画笔、擦除、切分；增删拖动顶点；加入 / 挖去（洞）；偏移、简化；重命名、删除；撤销重做；可编辑示例 | `src/design/beds.js`、`geomops.js` |
| **02C** Spatial Overlay | 在同一张图上看每块 bed 按环境类的编号分区、面积、比例、闭合；Axo 同步；导出 / 导入设计文件 | `src/design/overlay.js`、`workspace.js` |

环境分类是**算法**从站点模型算出来的；Planting Bed 是**设计师**画的。两者各有身份、各自保存，只在 Overlay 相遇，Overlay 不改变任何一方。

没有做的（任务书 §8，留给后续阶段）：植物数据库、知识抽取、选种、Planting Mix、密度、植物模型。**语言模型没有接入**（没有密钥，也没有能放密钥的服务端；见 [METHOD_AND_SOURCES.md §5](METHOD_AND_SOURCES.md)），界面里没有聊天框。

## 2. 运行

```
python3 -I tools/serve.py --port 8801          # 只用标准库；打开 http://127.0.0.1:8801/
```

公开的 Development Preview：https://kaiyankay.github.io/Generative-Planting-Dev/ （分支 `gh-pages`；`preview.json` 写明是哪个分支的哪一次提交）。它不是发布版，不经过 `main`。

测试（需要 Python 虚拟环境与本机 Chrome，见 `docs/main-mall/SOURCE_MANIFEST.md §3`）：

```
.venv/bin/python tools/phase02/run_design_tests.py     # 42 项数据与几何测试（GP_SITE_DATA=1.0 时在旧数据上跑原 36 项）
.venv/bin/python tools/phase02/e2e.py                  # 30 步真实鼠标 / 键盘旅程，同时出截图
.venv/bin/python -m unittest discover -s tools/phase02/tests    # 站点数据 1.1 对 1.0 的 13 项检查（Shapely）
.venv/bin/python tools/phase02/audit_plantable.py      # Plantable Framework 逐层审计与对比图
.venv/bin/python tools/phase02/shots_framework.py      # 两个数据版本在接缝处的网站截图
.venv/bin/python tools/main_mall/build_site.py --data-version 1.1    # 重建站点数据 1.1（约 4 分钟；--data-version 1.0 重建 Phase 01 的记录）
.venv/bin/python tools/phase02/make_demo.py            # 重新生成演示设计
.venv/bin/python tools/phase02/verify_context.py docs/phase-02/demo/main-mall-demo-context.json    # 用 GEOS 独立复核
.venv/bin/python tools/phase02/shots.py                # 两种窗口尺寸的截图
.venv/bin/python tools/phase02/check_live.py https://kaiyankay.github.io/Generative-Planting-Dev/    # 核对线上预览
```

## 3. 完整操作流程

界面是英文的，以下按钮名照原样写。所有画面状态仍在 URL 里（新增 `step=`、`dl=`）。

1. **Site**（默认）。和 Phase 01 一样的现状图。左上多了一条 `01 Site · 02 Conditions · 03 Beds · 04 Overlay`。
2. **选工作范围**。底部 Plantable area 条点 `S4`（或在图上点一块草坪，Shift 加选）。不选就是全部 7 块。
3. **Conditions**。图转到 Plan 并对准所选范围；左侧出现本步的面板，右下出现类的图例。
   - *Scenario*：`Observed data`（默认）下 Soil known 五项都是 unknown，图例标 `partial`。
   - *Classify by*：默认只按日照，6 h 一条界限。可以勾选 Soil moisture / Soil pH / Slope，改界限（可填多个，逗号隔开），换日期和树冠假设。类、面积、图面立即更新。
   - 滚轮放大到一格约 9 px 以上出现 cell 边线，约 34 px 以上出现 cell 编号；点任意一点，右侧 Inspector 给出该点的精确查询值，外加 Cell、Class（以及所在的 Bed）。
   - `Vancouver demo`：手动开启的试验情景，质地来自区域资料，pH 6.5 与 moist 是试验值；面板、工作流条、图例三处都标着 demo。排水和土深仍是 unknown。
   - *Add what you know* → `open`：范围选当前工作范围或 `Draw an area`（在图上点角点，点回第一个角点 / 双击 / Enter 闭合）；填 Moisture、pH、Texture、Drainage、Soil depth 中的任意几项；Evidence 选 Observation / Measurement / Assumption，填日期与方法 → `Preview`（列出受影响的 cell 数与面积、每一项的旧值 → 新值、与更早记录的冲突、覆盖率变化）→ `Apply`。Records 列表里可以 `remove`。
   - *Import*：`CSV…` / `GeoJSON…`，旁边有模板链接。错误逐行列出，整份不导入；正确的文件先预览再 `Apply`。点样只作为点保存，要再点 `use for its cell` 或 `for its lawn piece` 才会影响 cell。
4. **Beds**。底图换成淡色，工具在面板里（括号内是快捷键）：
   - `Select`（V）：点 bed 选中；拖方形手柄移动顶点，拖圆形手柄加一个顶点，右键点顶点删除；Delete 删除 bed。
   - `Whole lawn`（W）：点一块草坪，整块成为一块 bed。
   - `Polygon`（P）：逐点点击；点第一个角点、双击或 Enter 闭合；Backspace 退一个角点；Esc 取消。可吸附到草坪边和已有 bed 的角点。
   - `Freehand`（D）：按住画一圈，松开闭合，自动简化成可以编辑的顶点。
   - `Brush`（B）：按米制半径涂抹（`[` `]` 调半径）；只在草坪上着色，出界部分以斜线显示、不计入。
   - `Erase`（E）：擦掉 bed 的一部分（选中了 bed 就只擦它）。
   - `Split`（X）：在选中的 bed 上拖一条直线，切成两块。
   - 选中一块 bed 后，Polygon / Freehand / Brush 可以切到 `Add to bed` 或 `Cut from bed`（挖洞、切口）；列表里可改名、`Offset ±0.25 / ±0.5 m`、`simplify`。
   - **出界**：轮廓有一部分不在草坪上时，底部出现一条提示，出界部分画成斜线，`Keep` 才写入。**重叠**：碰到别的 bed 时，重叠处画成红色斜线，必须选 `Trim this shape` / `Trim <另一块>` / `Merge` / `Cancel`；在选之前什么都不写。
   - `Undo` / `Redo`（⌘Z / ⇧⌘Z）；`Load editable sample` 载入“沿所选草坪两条长边的流动种植带、中间留草坪”的示例（假设方案，可以照常编辑）；`Import outline…` 读 GeoJSON 轮廓；`Clear beds`。
   - 画图时左键归工具，相机不动；右键拖动平移、滚轮缩放照常。
5. **Overlay**。每块 bed 被环境类分成带编号的部分；面板里是所选 bed 的按类面积、比例、闭合检查、日照 / 坡度 / 高程的面积加权统计、土壤已知与未知的面积，以及全部 bed 的合计和“没有 bed、仍是草坪”的面积。放大能看到 bed 内被轮廓切开的 cell。
   - 回到 Conditions 改条件或规则，或回到 Beds 改形状，Overlay 随之更新；改条件不动 bed，改 bed 只重算这一块。
   - 切到 `Axo`：同一份几何贴在地形上。
   - `Export JSON` 下载设计文件；`Import…` 读回；`Load demo design` 载入仓库里的完整演示；`Reset design` 回到现状。
6. **保存**。设计随时存在这台浏览器里，刷新后还在。要换机器或交给别人，用 Export JSON。
7. `Layers` 面板多了一组 **Design**（Classes / Cell grid / Beds / Overlay），可以在任何一步手动开关；`Reset`（R）回到现状图的默认图层和视角，设计保留。

演示旅程（任务书 §7）的每一步都由 `tools/phase02/e2e.py` 用真实输入走过，见 [TEST_REPORT.md §3](TEST_REPORT.md)。

## 4. 给 Phase 03 / 04 的接口

与渲染无关，全部可以 `JSON.stringify`。浏览器里是 `window.GP.design`；不经过界面时：

```js
import { SiteModel } from './src/site/model.js';
import { DesignWorkspace } from './src/design/workspace.js';
const site = await SiteModel.load('data/main-mall/');
const ws = new DesignWorkspace(site);              // 可选 { storage: localStorage }
ws.importContext(await (await fetch('docs/phase-02/demo/main-mall-demo-context.json')).json());

ws.getCells(['section.4'], { compact: true });     // cell：几何、面积、条件、证据、类
ws.getClassLegend('all');                          // 规则、情景、每个类的完整条件与面积
ws.getBeds();                                      // bed：几何、面积、修订号、来源、历史、metadata
ws.getBedOverlay('bed.002');                       // 片段、按类面积、闭合、统计、连片区域
ws.getOverlaySummary();                            // 全部 bed 合计与未设计面积
ws.queryAt(x, y);                                  // 任意放置点：cell、类、所在 bed、该点的精确条件
ws.getDesignContext();                             // 以上全部，加坐标系、单位、版本、约束
ws.tools.run('edgeBand', { frameworkId: 'cp.mm.04', widthM: 2, sides: 'both' });   // 工具合同：返回 proposal，再 run('commit', …)
```

字段逐项见 [DATA_CONTRACT.md](DATA_CONTRACT.md)。几条对下一阶段要紧的：

- **设计意图放哪里**：`bed.metadata`（空对象，随 bed 保存、导出、导入）。
- **不要求每个类配一种 mix**：`getBedOverlay().regions` 给出 bed 内每个类的连片区域（几何与面积），`fragments` 给出逐 cell 的真实部分；`queryAt` 可以对任意点直接取条件。mix 可以按 bed、按类、按区域或按点来定。
- **未知要当未知用**：土壤项是 `null` + `unknown`，类标签里是 “… unknown”，面积在 `unknownAreaM2`。知识库不应把它读成任何默认值。
- **演示情景是假设**：`scenario.assumption === true`，每条记录的 `evidence.kind` 说明是 `assumption`、`regional`、`observation` 还是 `measurement`。
- **版本**：每份导出带 `site.modelVersions`、`rule.version`、`scenario.revision`、每块 bed 的 `revision`；与当前不一致就是过期的，应当重算。
- **语言模型**：只应通过 `tools.run` 提案，由人确认后 `commit`。密钥必须在服务端；静态的 GitHub Pages 上不能有。
- Python 侧批处理：导出的 JSON 是普通 GeoJSON 几何，`tools/phase02/verify_context.py` 就是用 Shapely 读它的例子。

## 5. 对 Phase 01 文件的改动

| 文件 | 改了什么 |
|---|---|
| `src/site/app.js` | 只加了挂钩：状态里的 `step`、`dl` 与 URL；主题选择；图例、Inspector、Layers 各一处调用；指针与键盘先问设计层；取景时给左侧面板和右下图例留位置。设计步骤中点击取地面（不取树冠和建筑），Inspector 的范围汇总让位给步骤面板 |
| `src/site/scene.js` | 新增一张只覆盖候选草坪的高分辨率贴地纹理和一组按键管理的贴地线（`designPaint`、`designLines`）。只显示，不含数据 |
| `src/site/style.js` | 新增 `THEMES.design`（画 bed 时的淡底） |
| `index.html` | 多引一个样式表 `src/design/design.css` |
| `tools/lib/cdp.py` | 键盘修饰键、文件选择、下载目录、连续笔画（测试用） |
| `tools/main_mall/e2e.py`、`run_browser_tests.py` | 环境变量 `GP_QA_OUT`（回归重跑写到别处）、`GP_SITE_DATA`（旅程在哪个数据版本上跑）、`GP_SITE_TESTS_PAGE`（站点测试用哪个页面）；**断言一条没动** |
| `tools/main_mall/build_site.py` | 候选几何的生成移进 `plantable_framework(rule, …)`：规则 1 是原来的算法（数据 1.0），规则 2 是修正后的（数据 1.1）；加了 `--data-version`、`--out`。用规则 1 重建的结果与仓库里的 1.0 文件除构建时间外完全相同 |
| `src/site/app.js`（站点数据 1.1 时追加） | 默认读 `data/main-mall/v1.1/`；`?data=1.0` 读 Phase 01 的记录 |

没有改动（与 `phase-01-stable-r2` 逐字节相同）：`data/main-mall/` 里 Phase 01 的全部文件（数据 1.0；新版本放在子目录 `v1.1/`，与它并存）、`src/site/model.js`、`analysis.js`、`sectionview.js`、`trees.js`、`src/lib/geom.js`、`tests/site-tests.js`、`legacy/`、`docs/main-mall/`。

Site 步骤里看得见的差别只有两处：左上的工作流条，以及它下面的 “Sources” 链接下移了 32 px。另有一处版式修正对 Phase 01 也生效：Inspector 的高度现在止于图例上方，不再盖住图例。

## 6. 实际存在的限制与未完成项

1. **没有语言模型**，也没有自然语言输入。交付的是工具合同、统一的 preview / commit 和一个确定性示例。
2. **土壤仍然全未知。** Vancouver demo 的值是假设；界面、图例和导出文件都这样标注，不能当作 Main Mall 的实测。
3. **日照没有实地校核**；遮阴计入了 UBC 记录里的全部建筑（包括在建的），沿用 Phase 01 的假设与有叶期参数。
4. **条件的空间分辨率是 1 m。** 手绘的条件范围按 cell 的取样点落格；每格一个取样点。
5. **Split 只支持直线。** 没有按折线或曲线切分。
6. **手绘轮廓自交时按 even-odd 处理**（被套住偶数次的部分留空）并给出提示；多边形工具则直接拒绝自交。
7. **圆角是 24 边形。** 画笔和偏移的圆弧向内最多偏 0.9 % 的半径（1 m 画笔约 9 mm）。
8. **顶点编辑的范围**：相邻不足 11 px 的顶点不给手柄（放大即可）；超过 260 个顶点的 bed 需要先 `simplify`。吸附只到草坪边和 bed 角点；没有尺寸输入、角度约束、平行线。
9. **点样**只能扩展到“所在 cell”或“所在整块草坪”，没有按半径扩展；没有读报告 PDF、照片或做 OCR。
10. **经纬度导入**没有做 WGS 84 → NAD83 的基准改正（最多约 1.5 m）。
11. **Section 视图**没有 Phase 02 的内容（步骤面板在剖面视图里隐藏）。
12. **只在 Chrome 里测过**（无头模式、ANGLE Metal，1440 × 900 与 1024 × 520）。Safari、Firefox、触屏手势、760 px 以下的窄屏都没有测；窄屏只做了不遮挡的基本版式。
13. **存储在浏览器里**，按网址分开；撤销历史不保存；规则的修改不进撤销栈。
14. **设计文件约 3 MB**（每个 cell 都带多边形）。
15. **类号依赖出现顺序**：同一规则 × 情景下后出现的组合取后面的号。登记表随设计保存，所以同一份设计里号是稳定的；两份独立做出的设计，同一个组合可能是不同的号（`classKey` 才是规范标识）。
16. **站点模型自身的精度**：候选草坪与铺装的公共边在 `site.json` 里写到毫米，两者自己就有约 0.02–0.04 m² 的重叠；bed 在铺装上的面积以此为下限来检查。
17. **性能**（本机实测）：建网格约 0.15 s，首次分类约 0.45 s（每个 cell 一次完整的站点查询），换日期重分类约 0.07 s，532 m² 的 bed 做 overlay 约 25 ms，导出约 45 ms。超过几千平方米的场地没有测过。

## 7. 需要你决定的事

1. **工作界限**：日照 6 h、pH 6 / 7、坡度 5 % 都只是为了能演示分类。要不要换成你认可的默认值，或者默认就不给界限、由用户自己填。
2. **类号的规则**（上面第 15 条）是否合适；另一种做法是按规范顺序硬编号，代价是加一条记录就可能让别的类改号。
3. **容差**：小于 1 mm² 不算 cell / fragment；重叠小于 1 cm² 不算冲突；小于 100 cm² 不成 bed。
4. **手绘自交**用 even-odd 是否可以接受，还是应当一律拒绝。
5. **设计步骤里隐藏了范围汇总的 Inspector**（Phase 01 里选中草坪就会出现的那一块），只在点了某一点时出现。如果你想留着，可以恢复。
6. **任务书入库**：`PHASE_02_AGENT_BRIEF.md` 按 Phase 01 的做法放进了 `docs/phase-02/`（公开仓库）；图解的 SVG 没有放。不合适的话可以移除。
7. **稳定标签**：审查通过后建议打 `phase-02-stable`。本轮没有打标签，没有合并到 `main`。
8. **Phase 03 的语言模型**走哪一种服务端（密钥不能进静态页面），以及是否需要我先把 `tools.run` 包成一个本地 HTTP 端点。

9. **两侧树下草坪带**（13 块，1376.5 m²，在官方 Sections 3–5 范围之外）是否纳入 Plantable Framework。目前没有纳入；见 [PLANTABLE_AUDIT.md §4、§8](PLANTABLE_AUDIT.md)。
10. **`lawn.mm.03` 在纪念碑处的分界线**取了官方两条端线之间的中线（u = 62.76 m）；是否合适。
11. **是否为站点数据 1.1 建立新的稳定标签。** Phase 01 的两个标签指向的仍是数据 1.0，没有动。

## 8. 文件地图（新增）

```
src/design/geomops.js        多边形运算、校验、缓冲、切分、标注点（polygon-clipping 的封装）
src/design/cells.js          网格、取样、规则与分类
src/design/workspace.js      情景与记录、类号、bed 列表、overlay、设计文件导出导入、撤销、存储
src/design/beds.js           bed 工具与工具合同
src/design/overlay.js        bed × cell 相交、闭合、统计
src/design/importers.js      CSV / GeoJSON 读取与坐标系
src/design/ui.js             工作流、绘图工具、贴地显示
src/design/panels.js         步骤面板、提示条、图例、Inspector 行、Layers 行
src/design/design.css        样式
vendor/polygon-clipping/     polygon-clipping 0.15.7（MIT）及其两个依赖
tests/design-tests.{html,js} 数据与几何测试
tools/phase02/               run_design_tests / e2e / make_demo / verify_context / shots / optimize_shots / js_eval
docs/phase-02/               本目录：任务书、METHOD_AND_SOURCES、DATA_CONTRACT、TEST_REPORT、VISUAL_QA、HANDOFF
docs/phase-02/demo/          main-mall-demo-context.json、sample-beds.geojson
docs/phase-02/templates/     conditions-template.csv、conditions-template.geojson
docs/phase-02/qa/            测试结果 JSON、e2e 截图、两种尺寸的截图、第一轮截图、Phase 01 回归记录
data/main-mall/v1.1/         站点数据 1.1：site.json、build_report.json（地形与日照文件沿用 1.0 的）
docs/phase-02/PLANTABLE_AUDIT.md   Plantable Framework 审计报告
docs/phase-02/audit/         审计数字、真实几何对比图、两个数据版本的网站截图
tools/phase02/audit_plantable.py、shots_framework.py、tests/test_data_v11.py
tests/site-tests-data-1.1.html     Phase 01 的测试文件原样运行在数据 1.1 上
tests/fixtures/design-context-site-data-1.0.json   在数据 1.0 上导出的设计文件（兼容性测试用）
```
