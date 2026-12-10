# Method and Sources · Phase 02.1

2026-11-29 · Phase 02 的方法与来源（[../phase-02/METHOD_AND_SOURCES.md](../phase-02/METHOD_AND_SOURCES.md)）继续有效；这里只写本轮新增的。

## 1. 依据

| 来源 | 用在哪里 | 怎么用的 |
|---|---|---|
| 任务书 `Phase02_1_Workspace_Agent_Package` v1.0（PHASE_02_1_AGENT_BRIEF.md、VISUAL_GUIDE.html、九张图解） | 全部 | 图解是行为规范与概念示意，没有照着画；界面沿用 Phase 01 / 02 已认可的样式。任务包与其中的用户截图**没有**放进仓库 |
| 用户的五张截图（任务包 `private-references/`，仅本地） | W1、W2、W6 的问题复现；W4 的遮挡问题 | 只在本机查看。仓库里的“改动前”图是在基线代码上重新跑出来的（`docs/phase-02-1/qa/before/`） |
| 课件 *Generative Planting at Scale*（本地原件，不公开） | 多条件叠加、聚类示例的方向 | 沿用 Phase 02 已核对的页码理解；本轮没有重新摘录内容，也没有上传 |
| Land Kit *Create Environment*、*Fill Area with Plants*（公开文档页） | Environment / Planting Area 分离的思路 | 只作为“环境与种植范围是两个独立对象”的依据；没有复制其算法或界面 |
| UBC *Classifying a Site for Planting in Vancouver*（Vancouver Soil Map 2013） | Vancouver demo 情景里的质地描述 | 区域资料，不是 Main Mall 的实测；界面、图例、导出文件都标为 demo / assumption |
| Hairline（lucasmarkes/hairline） | 线稿与 QA 的做法 | 沿用 Phase 01 的适配；本轮没有新增组件 |
| Anthropic Messages API 文档（工具调用的请求与响应形状、当前模型命名） | AI_INTEGRATION_HANDOFF | 只用于写接入说明；**没有调用 API** |

## 2. 方法

- **多条件分类**：确定性规则。数值轴按声明的界限切分（等于界限的值归上一组），类别轴按取值，缺失值单独成组 “unknown”。方案（Light / Habitat / Spatial）只是“轴从哪里来”的名字；Habitat 只在某个土壤条件至少有一个已知值时才把它加入规则。研究与取舍见 [CLASSIFICATION_STUDY.md](CLASSIFICATION_STUDY.md)。
- **聚类对照**：自己实现的 k-means（z-score、k-means++、固定种子、Lloyd），约 60 行，无第三方依赖；只用于研究。
- **物理草坪**：按站点模型里已有的 `lawnId` 把 framework piece 归组。没有改任何几何、cell id 或 piece id。
- **空闲矩形与取景**：读取 DOM 边界，枚举障碍物边线构成的候选矩形，取最适合目标长宽比的最大空矩形；相机用站点场景原有的 `frame()` 计算。见 [UX_STATE_MACHINE.md §4](UX_STATE_MACHINE.md)。
- **绘图的即时反馈**：与提交用同一套多边形运算（polygon-clipping 0.15.7，Phase 02 已引入），在画的过程中每 70 ms 重算一次有效部分、被裁部分、与其他 bed 的相交。
- **自交损失的估计**：在 160 × 160 的离屏画布上分别按 nonzero 与 even-odd 填充同一条轮廓，比较像素数。只用于决定是否询问；面积一律来自多边形运算。
- **自定义字段**：值按“采样点落在记录范围内”写到 cell，后写的记录覆盖先写的（与土壤覆盖的顺序一致）。字段的值保存在工作区里，没有写进站点模型。

## 3. 没有改动的

- 站点数据 1.0（`data/main-mall/`）与 1.1（`data/main-mall/v1.1/`）的全部文件；原始 GIS、DEM、日照分析。
- `src/site/model.js`、`analysis.js`、`sectionview.js`、`trees.js`、`src/lib/geom.js`、`tests/site-tests.js`、`tests/design-tests.js`、`legacy/`、`docs/main-mall/`、`docs/phase-02/`（Phase 02 的 QA 记录没有被本轮的重跑覆盖；重跑结果在 `docs/phase-02-1/qa/regression/`）。
- 几何内核 `src/design/geomops.js`、overlay `src/design/overlay.js`、导入 `src/design/importers.js`：没有改。

## 4. 新增的第三方代码

没有。没有新增依赖、框架或字体。

## 5. 语言模型

本轮没有使用任何语言模型产生界面里的内容或数据。界面中的示例语句是手写的示例，标注为示例；“Load editable example” 是确定性几何。详见 [AI_INTEGRATION_HANDOFF.md](AI_INTEGRATION_HANDOFF.md)。
