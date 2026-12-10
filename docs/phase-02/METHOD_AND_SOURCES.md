# 方法与来源 · Phase 02 — Spatial Design & Environmental Overlay

2026-11-29 · 分支 `feature/phase-02-spatial-overlay` · 基线 `phase-01-stable-r2`（`6871c9c`）

这份文件回答三件事：读了什么、每一项来源支持了哪个模块、哪些是本项目自己的决定。**来源说了什么**与**我们据此做了什么**分两列写，不混在一起。

## 1. 课程课件（本地原件，未入库）

`20241007_Generative Planting at Scale _ DC.pdf`，137 页，页码按 PDF 从 1 起算。本轮实际打开并查看了任务书列出的 12 页（渲染成图逐页看过，同时抽取了页面文字）。课件和任何页面图像都没有复制进仓库。

| 页 | 页面上有什么 | 在本阶段支持什么 | 它**不**支持什么 |
|---|---|---|---|
| 24 | “Scalable modules”：一个种植模块被重复铺开 | Phase 04 的事；本阶段只留出“bed 内按环境分区”的数据 | 不是要求固定网格，也不是每格一种植物 |
| 25 | 剖面示意：“Legible spatial framework” 在上，“Diverse, functional vegetative cover” 在下 | 空间框架（设计师画的 bed）与植被内容分开：02B 只做形状，不放植物 | — |
| 26 | “Conventional approach: Paint by number”：一块地被分成带编号的色块 | Overlay 的编号分区**是派生视图**；bed 仍是一个对象 | 不是本项目的配置方法，只是对照 |
| 67 | “Design response to building shade”：种植随建筑阴影变化 | 分类的第一条轴用日照（现有的遮阴分析） | 没有给出阈值 |
| 71 | “Rules-based Planting”：Water / Shade / pH Tolerance 三个圆相交；“More Analysis Layers = More Complexity”，可能暴露植物清单的缺口 | 规则式分类、可选的多条轴、组合成类；轴越多类越碎，所以默认只开一条 | 没有给出任何区间或四类的说法 |
| 72 | “Layering Constraints”：Plants / Slope / Sun Exposure / Elevation / Proximity 分层 | cell 保存全部条件（高程、坡度、日照、距离），分类只用其中被选中的轴 | — |
| 73 | Tina Chee Landscape Studio 的 Computational Planting Design：六边形离散铺排 | 说明“离散单元承载属性”是通行做法 | 是方法示例，不证明应当用哪种单元 |
| 74 | Proving Ground 的机器学习自动聚类，Group = 3 … 14 | 说明类的数量不是固定的 | 本阶段**没有**做聚类；也不证明四类是标准 |
| 128–130 | SWA（Xun Liu, Nandi Yang）：Generating Plants Layout based on Site Condition / Iterating Soil Condition / Iterating Topography | 土壤是可以更换的情景：换情景，结果跟着变，场地事实不变 | 那是训练过的生成模型；本阶段不做 |
| 135 | 两列对照：Rule-based Generative Design（Quantitative, Deterministic Controls, Predictable Result）与 Generative AI（Qualitative, Indeterminate Outcomes） | 本阶段全部是确定性规则与确定性几何；语言模型只会被允许调用这些工具 | — |

## 2. 公开资料（2026-11-29 读取）

| 来源 | 页面上写的（原文短语） | 我们据此做的 | 页面没写、因此是本项目的决定 |
|---|---|---|---|
| Land Kit · [Create Environment](https://www.landkit.design/landkit-components/create-environment) | 输入 `boundaries`、`cell size`（“Default >> 5.0ft”）、`topo`；输出 `<E>`“environment definition”；描述为 “a container for different layers of analysis” | 环境 = 边界内的一组 cell，每个 cell 是各分析图层的容器 | cell 的形状、边界处怎么处理、容器里有哪些字段：页面都没写。**正方形 1 m、边界处按真实相交多边形裁切并保留面积**是我们的决定 |
| Land Kit · [Fill Area with Plants](https://www.landkit.design/landkit-components/fill-area-with-pattern-constrained-7djcd-cmc9h) | 输入 `<A>` planting area、`<E>` environment、`<P>` plant library、`weights`、`packing_ratio`、`fixed`、`constrained`（“Whether plants will be constrained by niches”）、`buffer` | 把“种植区域”和“环境”做成两个独立输入，在 Overlay 才相遇；`getDesignContext()` 就是交给后续配置算法的这两样东西 | 页面没有算法说明。我们**没有**复制、也无从复制它的实现；本阶段不做任何植物摆放 |
| Land Kit · [Planting components](https://www.landkit.design/plant) | “Create a data-rich ‘Environment’ by inputting topo and boundaries”；“Limit a plant to full sun or to moist areas”；constrained fill “will do all of the sorting” | 日照与水分作为默认可选的两条轴 | 没有任何数值阈值。6 h、pH 6 / 7、坡度 5 % 都是本项目的**工作界限** |
| Land Kit · [Planting Workflow](https://www.landkit.design/workflow-packages/planting) | 文字描述：选环境条件、指定植物约束、导出；列出的是 2.0 / 2.3 版的四项功能改进 | 只作为“环境 → 约束 → 布局”这一顺序的旁证 | 页面没有逐步的组件顺序 |
| UBC *Plants in the Landscape* · [Classifying a Site for Planting in Vancouver](https://blogs.ubc.ca/plantingdesignlandscape/learn/conditions-for-planting/vancouver-region/) | Vancouver Soil Map（2013）四个 soil management group；**Bose-Heron**：“Mid-Vancouver including neighbourhoods at higher elevations (e.g. Queen Elizabeth Park, UBC)”，“Texture: coarse; gravelly sandy loam or loamy sand”，“moderately well to well drained at the knoll and poorly drained in the depression” | Vancouver demo 情景里的**质地**一项，证据写作 `regional`（`estimated`） | 页面**没有任何 pH 或含水量数值**。demo 里的 pH 6.5 与 “moist” 是试验值，证据写作 `assumption`。排水随地形位置而变，页面没有给出本场地的位置判断，所以 demo **不填排水**，也不从地形推断 |
| [Hairline](https://github.com/lucasmarkes/hairline)、Pollinator Pathmaker | — | 沿用 Phase 01 已经落地的线稿规则（见 `docs/main-mall/HAIRLINE_ADAPTATION.md`），本阶段没有新的引用 | — |

## 3. 模块对照

| 模块 | 依据 | 实现 | 自主假设（都可改，改了会得到新的规则版本或新的情景） |
|---|---|---|---|
| 02A cell | 课件 72、73；Land Kit Create Environment | Phase 01 已有的 1 m Mall 对齐栅格（日照分析与 `field()` 用的同一套原点、轴线、行列号），裁到 7 块候选草坪 | 1 m；每格一个取样点（格心在草坪上取格心，否则取格内草坪部分的内点）；小于 1 mm² 的相交不算面积 |
| 02A 分类 | 课件 71、74、135 | 确定性规则：数值轴在界限处分段（等于界限归上段），类别轴按取值，缺值单独成组 “unknown” | 默认只用日照、界限 6 h；可加水分、pH（6 / 7）、坡度（5 %）；类号按“规则 × 情景”登记，新组合取下一个号 |
| 02A 条件输入 | 课件 128–130；UBC 资料 | 情景（Observed / Vancouver demo）+ 记录（范围、取值、证据、日期）；先预览再写入；CSV、GeoJSON | demo 的 pH 6.5、moist；条件多边形按 cell 的取样点落到 cell 上（1 m 分辨率） |
| 02B bed | 课件 25、26 | 独立的 MultiPolygon；全块、多边形、自由曲线、画笔、擦除、切分、偏移；一律裁到候选草坪；bed 之间不允许静默重叠 | 画笔与偏移的圆角用 24 边形；自交的手绘轮廓按 even-odd 处理并提示；重叠小于 1 cm² 视为舍入 |
| 02C overlay | 任务书 §5；Land Kit Fill Area 的两个独立输入 | bed ∩ cell 的真实多边形相交，按面积计；闭合检查；按类汇总 | 闭合容差 max(0.001 m², 1e-6 × 面积)（任务书建议值） |

## 4. 库与许可

| 库 | 版本 | 用途 | 许可 | 说明 |
|---|---|---|---|---|
| polygon-clipping | 0.15.7 | 全部多边形布尔运算（并、交、差） | MIT | `vendor/polygon-clipping/`，与 `legacy/` 里的是同一份文件；Martinez-Rueda-Feito 扫描线，带 robust-predicates 的精确方向判断；纯 ES module，离线和 GitHub Pages 都能用，不需要构建 |
| splaytree（依赖） | 3.1.2 | 扫描线事件队列 | MIT | 同目录 |
| robust-predicates（依赖） | 3.0.2 | 精确 orient2d | Unlicense | 同目录 |
| three.js | r186 | 沿用 Phase 01 | MIT | 未改 |

没有引入前端框架，没有 Node，没有构建步骤。独立校验用的 Shapely 2.2.0（GEOS 3.14.1）和 pyproj 只在本机 Python 虚拟环境里运行，不随网站发布。

选 polygon-clipping 的理由与验证：它处理带洞、多部分、共边、共点的多边形（`tests/design-tests.js` 的内核测试逐项有手算答案）；真实导出的两份设计文件里 1 000 多个相交片段，用 GEOS 重算后逐个比对，面积差不超过 2 × 10⁻⁶ m²（`docs/phase-02/qa/verify_context.json`）。它不做偏移，偏移和画笔由“沿每条边的胶囊形的并”实现。个别近共线输入会让扫描线失败，代码里会把坐标舍入到 0.1 µm 重试一次，再失败就报错而不是给出错误几何。

## 5. 语言模型

本机只有 `ANTHROPIC_BASE_URL`，**没有 API key，也没有可以放密钥的服务端**；GitHub Pages 是纯静态站点，不能放密钥。因此本阶段**没有接入语言模型，界面里也没有聊天框**。交付的是：

- 工具合同 `TOOL_SCHEMAS`（14 个工具，名称、说明、JSON Schema），`GP.design.tools.run(name, args)` 一个入口：未知工具、未知参数、缺参数都会被拒绝；任何工具只返回 proposal，写入必须再调一次 `commit`。
- 一个由真实几何运算生成的可编辑示例（`edgeBand`：沿草坪两条长边的流动种植带，中间留草坪），对应任务书里“S4 沿两侧步道做约 2 m 宽种植带”的那句话将来会落到的工具。
- `GP.design.llm = { connected: false }`，如实说明。

Phase 03 接入时，模型只负责把一句话翻译成“工具名 + 参数”，坐标由同一套校验、裁切、冲突检查和人工确认把关。
