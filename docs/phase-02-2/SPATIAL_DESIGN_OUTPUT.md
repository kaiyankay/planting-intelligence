# Spatial Design Output · Phase 02 → Phase 03 的数据合同

2026-11-29 · schema `planting-intelligence/spatial-design-output` · version `1.0.0` · 代码 `src/design/contract.js`

这是 Spatial Design 阶段交给下一阶段（03 Design Intention & Knowledge）的东西：**数据，不是决定**。里面没有植物、没有推荐、没有分配。环境分类（class）是“在某条规则下条件相近的一组 cell”，**不是适宜性评级，也不是种植组合**：同一个 mix 可以跨多个 zone，同一个 class 在不同设计意图下可以得到不同的 mix。

它是 Phase 02 设计文件（`generative-planting/design-context` `0.1.0`）的一个**带版本的视图**。设计文件本身没有改动，仍然是导出、再导入用的那个文件；这里没有重新计算任何东西，只是把同一批 cell、bed 和精确相交整理成后续阶段可以点名引用的形状。

## 1. 怎么得到

| 方式 | |
|---|---|
| 界面 | Tools › Files › `Spatial Design output`；或选中 bed 后 Inspector › Details › `Spatial Design output (JSON)` |
| 浏览器 | `GP.design.contract.get({ selection })`、`GP.design.contract.summarize(out, target)`、`GP.design.contract.validate(out)` |
| 模块 | `spatialDesignOutput(ws, { selection })`、`summarize(out, target)`、`validateOutput(out)`、`changedSince(fingerprint, out)` |
| 示例 | [contract/spatial-design-output.example.json](contract/spatial-design-output.example.json)（节选，可读）与 [contract/spatial-design-output.summary.json](contract/spatial-design-output.summary.json)（数量、闭合、三种摘要）。由 `tools/phase02_2/make_contract_example.py` 用真实的 Main Mall 数据 1.1 上的演示设计生成：2054 个 cell、3 个 bed、10 个 zone、302 个 fragment，完整文件约 3.8 MB |

演示设计是假设的（土壤值是假设值，bed 是样例），不是 UBC 的设计，也不是对草坪的测量。

## 2. 结构

| 块 | 内容 | 性质 |
|---|---|---|
| `versions` | 站点数据版本与模型版本、网格版本、scenario（id、revision、是否假设）、分类（scheme、`ruleVersion`、`ruleRevision`、各轴与界限）、日照日期与冠层假设 | 标识 |
| `frame` / `units` | 坐标系 `UBC-MM-LOCAL-2026`（EPSG:26910 减原点，单位米，x 东 y 北）、高程基准、各量的单位 | 标识 |
| `provenance` | 哪些是原始的、哪些是推导的、空值怎么表示 | 说明 |
| `environment.cells[]` | 每个 1 m cell：id、几何、面积、所属草坪；`conditions`（高程、坡度、日照小时、土壤五项及其他、各种距离、树冠）；`evidence`（每一项的证据状态，土壤项写明来自哪条记录或 `unknown`）；`custom` 与 `customEvidence`（用户字段）；`classId` / `classKey` | 原始值 + 推导的类 |
| `environment.records[]` / `points[]` / `customFields[]` / `coverage` / `rule` | 用户陈述的条件记录（范围、证据、日期、方法）、点样、字段定义、各项已知比例、分类规则全文 | 原始（用户陈述）|
| `classes[]` | `classId`（短别名）、`classKey`（身份 = 各轴分组 @ 规则版本）、标签、各轴条件、是否含未知、全场面积 | 推导 |
| `lawns[]` / `framework[]` | 物理草坪与可种植范围的 piece（含几何） | 原始（站点）|
| `beds[]` | `bedId`、名称、`revision`、面积、所在 piece、几何、来源 | 原始（设计师绘制）|
| `zones[]` | 每个 bed 里每个 class 一条：`zoneId = <bedId>/<classKey>`、`bedRevision`、面积、占 bed 的比例、`contiguousParts`（不相连的片数）、合并后的几何、`fragmentIds`、该 zone 的条件统计 | 推导 |
| `fragments[]` | bed × cell 的**真实相交**：`fragmentId = <bedId>:<cellId>`、面积、几何、该 cell 的条件与证据、`classKey`、`bedRevision` | 推导 |
| `closure` | 每个 bed：bed 面积、fragment 面积之和、差、容差、是否闭合；`allClosed` | 检查 |
| `targets` | 后续阶段点名对象的三种形式（见 §3），以及导出时界面上选中的对象 `selection` | 引用 |
| `unknowns` | 全场各土壤项的未知面积与比例；每个 bed 的未知项；`notVerified`（根区、灌溉、地下管线等） | 明示的空白 |
| `constraints` | 可种植范围的定义、不是施工许可；`workingArea` 只是绘图时的限制，不是场地属性 | 约束 |
| `downstream` | `intent / knowledge / mixes` 三个键恒为 `null`；规则四条；`invalidation`（§4）；`fingerprint`（§4） | 交接 |

空值的约定：缺失的值是 `null`（不是 0、false 或默认值），它的证据写 `unknown`。Zone 是真实相交，不吸附到网格；同一 class 的几片不相连的部分仍然是同一个 bed 的同一个 zone，`contiguousParts` 记片数，`parts[]` 给出每片的面积与标注点。

## 3. 怎么引用对象（`targets`）

```jsonc
{ "kind": "bed",        "bedId": "bed.001" }
{ "kind": "zone",       "zoneId": "bed.001/<classKey>" }
{ "kind": "classGroup", "classKey": "<classKey>", "bedIds": ["bed.001", "bed.003"] }   // bedIds 可省略 = 所有含该类的 bed
```

对象是“谈论的范围”，不是种植处方：合同里没有任何一处说一个 zone 需要自己的 mix。`summarize(out, target)` 返回该对象的面积、类的构成、各数值条件的面积加权均值与范围、各类别条件的面积、以及**未知面积**（例如演示设计里 `drainage` 在 bed.001 上 100 % 未知）。用 `classKey` 作身份，不要用 `classId`：后者只在同一条规则、同一个 scenario 下稳定。

## 4. 什么时候下游的结果作废

| 变化 | 作废 | 看 `downstream.fingerprint` 的 |
|---|---|---|
| bed 被编辑、切分、合并、删除 | 引用该 bed、它的 zone 与 fragment 的一切 | `beds[bedId]`（revision 变了或 id 消失）|
| 新增 bed | 已有的不作废；“所有 bed”的汇总作废 | `beds` |
| 条件记录增删改，或切换 scenario | cell 的值，以及由此得到的类、zone 和所有条件摘要 | `scenario`（`id#revision`）|
| 分类规则或方案改变 | 类的身份（`classKey`）、zone、class group；**原始 cell 值与 bed 几何仍然有效** | `rule` |
| 字段定义增删改 | 每个 cell 里的该字段；若它参与分类，则类也作废 | `fields` |
| 站点数据版本改变 | 全部；设计由 workspace 在导入时迁移 | `siteData` |
| 工作范围或选择改变 | 不作废任何东西 | – |

`changedSince(旧 fingerprint, 新 output)` 返回变化的清单（空 = 仍然有效）。Phase 03 不需要重新计算场地：原始 cell 值都在文件里，可以直接从条件出发推理，也可以用类作为分组的辅助。

## 5. 检查

`validateOutput(out)`：每个 fragment 的 bed、cell、class 都存在且 revision 对得上；每个 zone 的 fragment 面积之和等于 zone 面积；每个 bed 的 zone 面积之和等于 bed 面积；所有 bed 闭合；fingerprint 与 bed revision 一致；`downstream` 的三个键为空。测试见 `tests/workspace22-tests.js` X8、X9。

## 6. 本阶段没有做的

没有 Phase 03 / 04 的任何流程、界面或数据：没有植物知识、没有设计意图的结构、没有 mix。`downstream` 只是占位与规则说明。
