# 从课件到模型 · Phase 01 的依据与边界

2026-11-28。原始课件《Generative Planting at Scale》（2024-10-07，137 页，Thomas Rainer、Chris Landau、Xun Liu）在本机 `Main_Mall_Phase01_v1.1/` 中找到并**逐页打开查看**了下表所列页面（文字与图解）。课件是内部研究资料，没有提交到仓库，下文只转述主旨，不复制图像。

下表是本项目的实现推论，不是课件规定的唯一 schema。“局限”一栏写的是这个模型现在做不到的事。

| PDF 页 | 页面内容（实际所见） | 本阶段的实现（数据层 / 代码） | 局限 | 下一阶段接口 |
|---|---|---|---|---|
| 24 | “Scalable modules”：一个模块被复制成网格 | 同一场地可取单块、多块、全部：7 个候选块有稳定 ID（`cp.mm.*`），`getDesignExtent(ids)` 接受块 / 草坪 / Section / all | 没有“模块”这个对象；候选块是现状草坪，不是种植单元 | Phase 02 的 bed / cell 以 id 引用候选块，可跨块 |
| 25 | 剖面式图：树下的“Diverse, functional vegetative cover”与“Legible spatial framework” | 空间框架 = 真实的建筑、步道、红橡行列、草坪板块；Section 视图从同一模型出剖面 | 植被覆盖层不存在（本阶段不生成植物） | `futureLayers.plantInstances` |
| 28–29 | Operationalizing plant functions：Spatial layers、Time、Curated databases | 站点 schema 里**不放**植物属性；树木只记录现状事实。Knowledge 在 `archive/generative-planting/` 原样保留 | 环境层 ≠ 植物功能层，二者未连接 | Phase 03 通过 `querySiteAt` / `summarize` 的结果去匹配 Knowledge 中的耐受性 |
| 30–34 | 草原与花园实例；“Substitute species, but maintain functional layers and roles”；四类系统的功能角色表 | 未实现（范围外）。保留 `futureLayers.plantingMix` 为空 | 当前无法表达功能角色 | Phase 03–04 |
| 67 | “Design response to building shade”：建筑阴影下种植平面随之变化 | `sunExposure`：真实建筑屋面分区 + 树冠椭球，四个代表日，三种树冠假设，1 m 格；每个值带时间窗口与上下限 | 潜在直射小时，不含天气/散射；一天的数值不是长期适应性结论；有叶期是假设 | 可按日期、假设取 `sunPlane` 或逐点 `sunHours`，供分类使用 |
| 69 | 一张 3D 图标出 Site / Topo / Paving / Planting / Performance，“Rhino > GH > Land Kit” | 统一几何：`sections`（site）、`terrain`（topo）、`hardscape`（paving）、`softscape` + `existingTrees`（现状 planting），各自可独立查询 | Performance 是未来输出；“看起来是 3D”不是完成标准，标准是每层可查询 | `summarize()` 是 performance 指标的落点 |
| 71 | Rules-based Planting：Water / Shade / pH tolerance 三圆相交；分析层越多越复杂，并可能暴露植物清单的缺口 | 水分、pH、光照分别是独立图层，各自有缺失状态；不预先把场地划成固定类别 | 水分与 pH 目前 `unknown`（0 % 覆盖），所以三者的交集现在算不出来——这是如实的结果 | override 写入实测值后，Phase 02 才能做叠加分类 |
| 72 | “Layering Constraints”：Plants / Slope / Sun Exposure / Elevation / Proximity 的分层爆炸图 | Slope、Sun exposure、Elevation、Proximity 四层共享一个坐标系，可单独显示、单独查询、叠加显示；Proximity 区分目标（路、建筑、树干、冠缘、固定设施、水景） | “Plants” 层本阶段不存在；Proximity 没有预设阈值或对象偏好 | 分层爆炸视图未做（见 HAIRLINE_ADAPTATION 规则 02） |
| 84 | “What makes a good computational design approach?”：Automation、Relative predictability、Clarity、New possibilities、Customizability、Evolvability、Openness | 一键可重跑的管线；同输入同输出（`sun.bin` 哈希稳定）；JSON 可读、字段带单位与证据；来源可替换（换 LiDAR 只需重建） | Openness：UBC 官方 PDF 和课件不能再分发 | — |
| 122–126 | “AI for Plants(?) — Accuracy / Functionality / Time”；用本地地形、土壤、气候与群落数据训练的示意 | 保留地方条件及其来源、年代、适用尺度（`sources[]`、`climate.station`、每层 `evidence`） | 不训练模型，不复制课件中的 ML 流程 | LLM 以后读到的是带证据状态的数值，而不是图片 |
| 128–130 | “Generating Plants Layout based on Site Condition”；“Iterating Soil Condition”；“Iterating Topography” | 条件数据独立于渲染；土壤可通过 override 替换；地形换数据后重建 | 本阶段不改地形、不生成植物 | override + 重建入口 |
| 135 | Rule-based Generative Design（Quantitative、Deterministic、Predictable）对 Generative AI（Qualitative、Indeterminate） | 本阶段全部是确定性计算：坐标、高程、坡度、距离、日照都可复算；没有任何语言模型调用，也没有固定的“AI 答案” | — | LLM 只在以后解释意图，不猜坐标或高程 |

## 没有照搬的地方

- 课件第 69、72 页的 3D 图是概念图。Main Mall 的几何没有参考它们的形状，全部来自 GIS 与 LiDAR。
- 课件没有规定 schema；`Evidence` / `Datum` / `querySiteAt` 是本项目为“未知也是答案”而定的契约。
- 第 71 页的三圆图容易被读成“先把场地分成几类”。本阶段只提供逐点条件，不做分类（Phase 02 的事）。
