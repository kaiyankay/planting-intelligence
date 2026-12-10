# Phase 01 — Main Mall Environmental Site Model
Version 1.1 · 2026-11-28 · ARCH 540 · 当前唯一执行任务

## 目标与执行原则
以 UBC Main Mall Sections 3–5 为唯一默认实验场地，交付真实尺度、可交互、可查询的景观建筑线稿场地模型。不是生成花园，不是网站重设计，不是静态效果图。结果导向：实际获取数据、构建、运行、截图、检查、修正和测试；报告不能替代可运行成果。先复用旧项目的可靠组件，再决定是否重写。独立 feature/main-mall-phase01 分支开发，不 force push 或修改旧仓库。新仓库初始 main 仅为任务书；先检查 HEAD、权限、已有工作和依赖，再从 https://github.com/kaiyankay/Generative-Planting 读取可授权复用的源码、模型组件、知识资产及测试，记录来源 commit；不盲目复制整个历史或公开私有材料。Detroit 保留为历史参考而非默认站点。

## 研究路线
01 Environmental Site Model（本轮）→ 02 Environmental Classification / Human Planting Bed Overlay → 03 Design Intention / LLM API / Living Knowledge → 04 Adaptive Planting Mix / Computational Arrangement / Evaluation。
Cell 是计算单元，环境类别不是人为 bed；本轮仅保留独立的几何、条件场及查询接口。禁止提前做聚类、bed 绘制和 overlay、植物配置、生态竞争模拟、数据库重构、LLM 聊天、假按钮和复杂 UI。

## 课件依据
内部原件：20241007_Generative Planting at Scale _ DC.pdf（137 页；Thomas Rainer、Chris Landau、Xun Liu）。如本地有，必须看原图；不公开上传。以下是依据与本项目实现推论，不是课件规定的唯一 schema：
- P24–25 Scalable Modules / Legible Spatial Framework：同一场地单块、多块、全范围选择。
- P28–34 spatial/functional roles、time、curated database：未来植物、角色、群落引用分离；本轮不生成。
- P67 building shade：建筑高度和树冠参与日照。
- P69 Site / Topo / Paving / Planting / Performance：现状空间与可计算数据统一；performance 为未来输出。
- P71 water/pH/shade tolerance：各条件独立储存，缺失状态可查询；未来发现植物清单缺口。
- P72 Slope / Sun Exposure / Elevation / Proximity / Plants：叠加坐标统一，Plants 是未来结果。
- P84 automation, clarity, customizability, evolvability, openness：数据可复现、可更换。
- P122–130 accuracy/functionality/time、local topo/soil/climate、soil/topography iteration：环境数据独立于渲染，有来源与时段。
- P135 rule-based design vs generative AI：本轮确定性空间计算，未来由 LLM 读取。
输出 SLIDES_TO_MODEL.md：页码、对应代码、缺口、后续用途。

## 场地及资料
Sections 3–5，Agricultural Road 至 University Boulevard / Martha Piper Plaza 喷泉北侧，中央草坪及两侧必要建筑、树木、道路。官方活动地图第2页的 55m、79/66m、17/28m 与约13m草坪宽仅用于核对；不是施工图，不把红色活动范围当可种植边界。保留真实斜向/横向步道，不预设 meadow。
- 官方地图：https://planning.ubc.ca/sites/default/files/2024-08/File_AnnotatedSiteMap_MAIN.pdf
- GIS：https://github.com/UBCGeodata/ubc-geospatial-opendata （检查 ubcv/landscape 实际文件和许可）
- 现场照片：https://planning.ubc.ca/about-us/film-outdoor-events-outdoor-signage/location-library/main-mall
- 地形候选：https://opendata.vancouver.ca/explore/dataset/lidar-2022/ （先验证覆盖、分类、垂直基准和分辨率；不足找公开 BC 高程数据）
- 植物表现参考：https://pollinator.art/pathmaker
- 课件工具参考：https://www.landkit.design/plant
记录来源 URL、版本/日期、许可、CRS、水平/垂直单位、有效范围、准确度、获取失败。GIS/地图/现场互相核对；仅将获准公开的衍生数据入库。缺失不编造。

## 数据与图层合同
单一 canonical site model；统一米制坐标（优先验证 EPSG:26910 或相符 UTM；记录原始 CRS、局部原点、变换与高程基准）；真实几何和显示参数分离，稳定 ID。
Base：site boundary / extent、orientation、terrain XYZ 或 DEM（可采样）、regional climate（站点级元数据，不伪造空间差异）。
Physical：building footprints + height；hardscape（步道、广场）；softscape（草坪/原种植）；existing trees（位置、树种、冠幅/高、属性来源）；fixed elements（喷泉等）；plantable mask（由有效草坪及排除几何导出，明确仅是潜在种植范围而非审批）。
Environment：elevation(m)；slope(% 或 degree，明确单位) + aspect；sun exposure（建筑/树冠遮挡，季节、时段、采样与假设）；soil moisture（实测/用户输入或明确标注的地形积水代理，不能把代理当含水量）；soil pH（无资料为 Unknown）；soil characteristics（深度、质地、排水、无资料为 Unknown）；proximity（距步道/建筑/现有树木等各自距离 m，记录参考几何）。
每项值包含 value, unit, status, sourceId, method, resolution/scale, temporalContext（适用时）；status measured / calculated / estimated / user-defined / unknown；空值 null，禁止缺失默认为0。计算数据保留输入及误差假设。未知用灰色斜线或空白+图例，不能随机填色。以实际数据精度决定网格，不把插值当测量。统一读取任意位置的条件（例如 querySite(x,y,timeContext)），返回 inside、plantable、environment、来源和未知状态；场地外返回 outside，不返回虚构属性；采样、边界裁切、距离和面积均有测试。条件字段是未来 Cell 分类、Plant Profile tolerance 和 LLM 上下文的接口。

## Hairline 方法：明确采用、不盲目套用
原库 https://github.com/lucasmarkes/hairline ，MIT；已查 README、skills/hairline-create/SKILL.md、skills/hairline-adopt/SKILL.md、skills/hairline-create/rules.md 和 LICENSE。运行前复查并记录 commit，保留许可证。可用 npx skills add lucasmarkes/hairline 安装到 agent 环境（先审查代码、依赖与权限），或仅阅读原文件并独立实现。禁止修改 upstream kernel/bench 冒充官方 skill。
- hairline-create 是单一 400×320 isometric 交互图，不是 GIS/3D 场地引擎；hairline-adopt 将 SVG 重建为符号实体，不是精确导入图纸。Terrain 是柱阵；Exploded 是四层 app 示意。不得用这些组件替代真实地形、坐标、建筑或剖面。
- 借鉴规则 01 稳定 picking、03 极限状态不出框、04 轮廓/选中层级、05 静止画面构图、06 遮挡正确、07 idle/offscreen 不空转、08 离散选择和连续操作区别、09 减少无意义边线、10 安静构图。规则02可用于必要的展开动画，但不为动画制造交互。
- 不照搬圆角、固定相机/比例、200行限制、禁止文字或全部单色规则；真实建筑棱角、地形、尺寸、北针、图例、条件色和植物色优先。Hairline 的 opaque plates 原则转为正确深度/遮挡，不能简单 painter order 冒充隐藏线。
- 使用当前实际几何的代表段做 A/B：正交 Three.js 深度遮挡+外轮廓/必要 crease vs 矢量投影（或混合），评估旋转、选择、剖面、线条和性能。择优应用全场，不重写整个 app。若独立 Hairline figure 有实际价值可做一个图层展开试验，遵循原 skill 的 build/validate/look 及实际截图检查；其通过不能替代主模型验收。

## 正式视觉标准
用户已选三张截图（本地包 private-references/01_approved_style.jpeg、02_approved_axonometric.jpeg、03_approved_views.png）。不要强制 SALA 暖纸风；白底景观建筑线稿 + Pollinator Pathmaker 植物表达。背景纯白/近白；建筑白模、细灰黑边、只保留实际几何必要线；草坪极浅灰绿；现有树冠细线、轻透明填色、自然轮廓、真实位置/尺寸或注明估计；不能用球体、低模塑料树、游戏化底座、粗线、强阴影、渐变或材质噪声。地形真实等高线（间距与数据精度相称），不为了好看放大坡度；若显示夸张必须标注并可复位。建议屏幕线宽起点轮廓 1–1.3px、次要 0.65–0.9px、细节 0.35–0.6px，按截图可读性调整；地形线浅于主轮廓。未来新植物用物种形态差异与色彩成为主角，本轮不生成新植物，不复制 Pollinator Pathmaker 版权插画。
默认 orthographic Axo（长轴对角线构图、场地完整 fit、可旋转/缩放/复位）；Plan 正北可读并有比例尺；Section 从用户选定切线实际采样地形与建筑/树木，明确后景与切面，绝非固定示意。所有视图共享同一几何、ID、选择、坐标；模型居中，控件克制；layer inspector 选中才显示属性，图层可单独看/叠加/透明度/复位；隐藏不改变物理约束。支持单块、多块、全场设计范围；本轮不划新 bed。Reference 现状不可修改，Working 仅为未来设计容器。分析色彩独立于现状风格，必须带单位和图例。

## 实际执行顺序与验收（不可只交计划）
A 数据→B canonical geometry→C 小段视觉 A/B 与修正→D 环境层与查询→E 全场交互与 QA。不要等逐步确认；自行按参考图做质量门。缺数据继续可完成部分，但不可将缺失标成通过。
1. GIS/图纸对齐、真实步道裁切、范围和面积核对；现场树木数量、位置、建筑形状以数据为准，不凭示意图。
2. 高程/坡度/距离计算有单位、输入、边界和异常值测试；用已知测试平面/坡面验证。
3. 至少三个位置（草坪、步道、边界/树附近）及场地外查询；图层切换与数值对应；Unknown 可追溯。
4. Axo/Plan/Section 同 ID，实际截面与地形一致；选择、缩放、旋转、fit、单块/多块/全场、图层 hide/show/opacity 实际生效；没有静态图假交互。
5. 浏览器实际截图：全场默认 Axo、局部 Axo、Plan、至少一条 Section、环境单层、叠加及选中 inspector。对照用户截图逐项评审：白底、线条层级、树冠非球体、遮挡正确、无粗底座、无裁切/重影、视觉重点清楚；至少一次看图修正并保留前后对比。1440×900 与窄屏检查，记录实际运行环境及性能，不虚报通过。
6. 提供可运行 preview、运行命令、数据清单、SLIDES_TO_MODEL.md、LAYER_SCHEMA.md、HAIRLINE_ADAPTATION.md、QA 报告、截图和 HANDOFF.md（Phase 02 输入/接口/缺口）；提交独立开发分支并给出 SHA、实际链接。旧站不动；无部署权限时报告本地 preview，不声称已上线。
本轮完成定义：真实、漂亮、可计算的场地；以后无需重建场地即可做 Cell/Bed overlay。不要提前推进 Phase 02。