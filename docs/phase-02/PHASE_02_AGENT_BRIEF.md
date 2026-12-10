# Phase 02 — Spatial Design & Environmental Overlay
**v1.0 | ARCH 540 | UBC Main Mall Sections 3–5 | 2026-11-28**

## 0. 最终目标与基线
在现有网站继续开发，不另建网站，不重新建模，不更换已经认可的 UI 与线稿风格。交付一个实际可操作的种植空间工作区：设计师可补充场地条件、画自己的 planting beds，系统将环境分类映射到 bed 内部并输出可被后续植物配置读取的空间数据。结果导向：实现、运行、截图、修正、测试、提交、更新公开预览；不要只交文档或静态图。

- 仓库 https://github.com/kaiyankay/Generative-Planting-Dev
- 正式基线 tag `phase-01-stable-r2`，SHA `6871c9c1c5263ee69adb6b2af6a0df40d2d38c48`。先确认实际 HEAD 与 tag，保护用户未提交工作；从 tag 创建 `feature/phase-02-spatial-overlay`（若已存在先检查，不覆盖）。保留 Phase 01 分支与 tag、main、旧项目 legacy，不 force push。
- 当前预览 https://kaiyankay.github.io/Generative-Planting-Dev/；现有 `tools/deploy_preview.sh` 和 `preview.json`，检查其源分支设置后更新 gh-pages，验证线上资源与页面测试，明确 sourceCommit。无部署权限则说明并交本地预览，不声称上线。
- 先阅读 `docs/main-mall/HANDOFF.md`, `LAYER_SPEC.md`, `VISUAL_QA.md`, `TEST_REPORT.md`、`src/site/model.js`, `analysis.js`, `scene.js`, `app.js`, `sectionview.js`, `src/lib/geom.js` 及当前测试。复用现有 Three.js、按需渲染、真实世界坐标、稳定 ID、选区、图层和 UI。不要因为新增编辑工具引入整套前端框架。当前无 Node 的环境可以继续标准库 Python 静态预览与 Chrome 测试；如增加库须说明许可、版本、离线/Pages 兼容及理由。
- 现状数据与查询保持稳定；新设计和情景为独立可版本化的 working data。不可改原始数据或覆盖 Phase 01 tag。当前 7 个候选块、约 1827.1 m²，以模型实际值为准；不扩大至两侧树下草带，不重建 Rhino（其二维等高线无 Z）；2022 LiDAR；沿用含在建三栋建筑的遮阴情景，明确标注；保持有叶期及季节参数，未实测的光照、根区、地下设施仍不确定。

## 1. 研究依据（实际阅读并区分来源与本项目决定）
原始课程文件 `20241007_Generative Planting at Scale _ DC.pdf`（137 页），读取本地原件，勿将课程文件上传公共仓库。页码以 PDF 1-index 为准。
- P24–26 scalable modules、legible spatial framework、conventional paint by number：空间框架与种植配置的关系；不是要求固定网格或每格一种植物。
- P67 building shade；P71 rules-based planting：water/pH/shade 各条件影响放置、更多分析会暴露植物清单缺口；P72 layering constraints：slope, sun exposure, elevation, proximity, plants。
- P73 Tina Chee Landscape Studio computational planting design 的离散铺排；P74 Proving Ground ML clustering 3–14 groups。两页是方法示例，不证明特定分类算法或四类是标准。
- P128–130 site condition、iterating soil、iterating topography；P135 deterministic rule-based design 与 generative AI 区分。土壤情景可改变结果但不改原始事实。
公开参考（已核对内容）：
- https://www.landkit.design/landkit-components/create-environment ：boundaries / cell size（默认 5 ft）/ topo，输出 Environment。支持网格化环境数据，但未规定必须正方形。
- https://www.landkit.design/landkit-components/fill-area-with-pattern-constrained-7djcd-cmc9h ：planting area / environment / plant library / weights / packing ratio / constrained 等独立输入。不能宣称复制其私有算法。
- https://www.landkit.design/plant 及 https://www.landkit.design/workflow-packages/planting ：环境、niche constraints、constrained layout；后续 Phase 04 再处理植物配置。
- https://blogs.ubc.ca/plantingdesignlandscape/learn/conditions-for-planting/vancouver-region/ ：UBC 所在较高地带属于 Bose-Heron 区域土壤管理组，粗质砂壤/壤砂、凸地与低洼排水不同。不能推定 Main Mall 回填土的 pH、含水量或实际排水。该资料仅支持 regional demo 的背景。
- Hairline https://github.com/lucasmarkes/hairline 与 Pollinator Pathmaker 仍是视觉方法参考；继承 Phase 01 的实际效果，不改成示意图或游戏界面。
交付 `METHOD_AND_SOURCES.md`，对应页码/链接、实施模块、哪些是自主假设。原始图解不是真实数据，不复制课件/第三方图片到公开仓库。

## 2. 统一空间数据流（看 VISUAL_GUIDE.html）
四个对象绝不能混淆：
1. Plantable framework：真实场地里可研究的 7 块草坪，保留已知排除几何；不是施工许可。
2. Cell：固定 1 m × 1 m 的计算采样单元，具备唯一坐标与 ID、环境属性；不是植物位置、不是一格一棵。
3. Environmental Class：将类似条件的 cells 编为 01、02…，不是质量等级，不限制为四类；不同位置可同类。
4. Planting Bed：设计师画出的独立矢量区域（可由多个不连通 polygon 和 holes 组成）；不会被网格强迫改变形状。Overlay 是 bed 与 cell 的真实面积交集，数字分区是派生视图，保持 bed identity。
总体：Phase 01 → A 环境条件/Cell（独立） + B 人为几何（独立） → C Overlay → Phase 03 Design Intention / Living Knowledge / LLM → Phase 04 Planting Mix。分类、绘图不依赖植物库。用户可先画 bed 或先设环境，两条路径可往返；三个内部 gate 不做三个新页面。

## 3. 02A — Environmental Cells & Condition Input
### 3.1 网格与查询合同
- 检查 `field()` 当前 1 m 栅格的实际轴线、原点、格心、维度、有效掩膜、局部/投影坐标变换。优先沿用既有 Mall-aligned 1 m grid，不重新任意转格或改变 world geometry。固定网格 ID 与全场原点，切换范围时不能重新编号；只为当前有效候选区生成活动片段。边缘 cell 与 framework 相交后存实际 polygon/multipolygon、面积和 coverage；保留完整格子的原始索引与坐标。没有面积的交集不计。
- 原始条件从 `querySiteAt`、`field`、`sampleZ`、`proximityAt` 及实际模型接口读取。优先使用原始数值和证据而非 `analysis.js` 绘图分级或平滑等高线。采样规则写清：格心在有效区域内则格心，否则用有效相交部分内代表点；多片段可分别取样/汇总，保留采样方法、源格及分辨率，不冒充亚米测量。坡度/日照使用现有 1 m 数据及其有效状态；地形 0.5 m，坡度 3 m 窗口；距离为原查询。无效建筑区域不得假装 0。
- 每个 cell 至少保存 `cellId, row, col, geometry, areaM2, frameworkIds, samplePoint, conditions, evidence, classId, classKey, ruleVersion, scenarioId, sourceVersions`。条件含 elevation, slope/aspect, sun（date/variant/assumption）, moisture, pH, soil properties, proximity（按目标）和原始 evidence。值缺失为 null（内部 NaN 可，JSON 不允许 NaN）。不需要把全部属性硬塞进分类。Grid 可开关，可缩放点击 Inspector；全场只显示 class 色及简洁编号，细网格及 cell ID 在近距离出现，不能铺满每格数字。

### 3.2 条件输入（最小可用但真实）
- 默认 `Observed / Available data`：保留土壤 Unknown，显示 coverage，不默认填任何值。提供一个单独可切换的 `Vancouver demo scenario`，显式用户启用，区域资料支持 coarse/sandy loam 的背景；例如实验假设 pH 6.5、moist（均是实验值，不是区域资料实测），可在选区用 wet/dry 覆盖。Demo 绝不写入原始 site.json，也不默认代表 Main Mall 实情。无数据和 uniform demo 不应凭空生成空间差异。
- 人工输入：选 Site/Section/候选区/任意编辑多边形，输入可选的 moisture（dry/moist/wet 或 unknown，记录观察时段）、pH（0–14）、texture、drainage、soil depth（m，>=0）等字段。填哪项只更新哪项，其他保持原状态。输入来源、日期、方法可编辑；人工观察不自动叫 measured；实测需用户注明。先预览受影响范围、原值与新值、冲突、覆盖率，再 Apply；允许撤回/删除、返回原始数据。优先复用 `addOverride` 或写兼容适配器，实际检查 API，不假定其已支持任意 polygon。重叠规则明确：用户显式确认的最新 override 优先，同级冲突需提示，保留被覆盖记录。只影响当前情景。需要保存/刷新恢复及导入导出。
- 文件导入最低交付：CSV（示例模板含 extent_id 或 x/y、CRS/局部坐标约定、字段、单位、source/date；点测量不可自动推断全场，默认点证据，用户确认影响区才扩展）及 GeoJSON Polygon/MultiPolygon（明确 CRS，范围预览，属性映射；不自动假定经纬度/米）。拒绝无效/超范围坐标、单位错误、未识别字段；显示错误不吞掉。报告 PDF/照片可保留本地附件和手工录入；如果已有可用真实 LLM，可提取为候选记录并确认，不要求本轮开发 OCR 或自动读所有文件格式。用户数据仅本地/显式授权传输，不提交公共仓库。

### 3.3 分类方法
采用可解释、可配置 rule-based 作为第一版；不是 ML 聚类，不照搬 Phase 01 七级绘图分级。先选择影响本轮类别的条件轴，然后计算语义 tuple。例如默认仅选代表日光照两个区间（<6 / >=6 h，**仅演示分界，不是植物生态阈值**）；可调整阈值，选择现有日期/树冠假设。可加土壤水分 dry/moist/wet；若无已知数据则分组写 Unknown，不当 moist；只选光照时仍保留土壤未知状态，输出是 partial classification 而不是适宜性。示例 2×2 demo 采用 moist/wet，不强制四类。可增加 pH 或坡度数值区间（配置简单、确定、可验证）；避免把高度相关的字段全部组合导致碎片化。未选轴仍保留在原始条件向量。分类编号是可读别名，classKey 为规范化条件组合+规则版本；在同一规则/情景与范围切换时保持映射稳定；规则改版需新 revision，明确旧 overlay 已过期。图例说明每类完整条件、未知值/覆盖率、面积、规则与日期。相邻同类可用于显示合并，非相邻同类仍同 classId，不把它们变成连续区域。不得通过 smoothing 改底层 class；不强制任何类数量、占比或颜色面积。用户修改条件/阈值立即更新受影响 cells、overlay、统计，且不改变床边界。

## 4. 02B — Planting Bed Editor
在同一真实 Main Mall 画布，默认进入 Plan（Mall aligned）编辑，Axo 看结果，Section 保持原有能力，不本轮重新设计。保留 north up、zoom/pan/fit、现有 Layers 与选择。选候选草坪、Section 或全部，开始在其 framework 内画设计形状；任何 bed 不得越过有效候选掩膜，跨步道的连续设计意图可为同一 bed 的多个断开部分，步道不能被填。未设计区域就是现有草坪，不自动种植。允许同一框架多个 bed、全块使用、部分使用、留空、holes。
- 最低交付的真实操作：全块采用、点选多边形（CAD 顶点，关闭轮廓、编辑/删除点，可选 snap）、自由曲线/自由手绘闭合（采样 + 可调简化/平滑 + 编辑控制点，不是漂亮但不可编辑 SVG）、画笔涂抹/擦除（Procreate 灵感，世界米制半径，stroke buffer/union/difference，实时预览，最终矢量化）。撤销/重做、选择/重命名/删除、面积读数、保存与恢复。可支持导入 GeoJSON polygon（坐标验证）。不必实现完整 Rhino NURBS 或复杂 CAD；但三种画法要真的能创建和修改几何。操作模式明确，绘画时不触发相机拖动或环境点选，Esc 取消，退出绘画恢复导航。
- 每次生成/编辑先验证几何闭合、自交、孔洞、最小有效面积（容差记录，不擅自丢弃有效小边缘），进行稳健 polygon boolean 运算。有效形状裁切到 `selected extent ∩ framework`，预览被裁掉部分，用户确认。禁止床之间隐性重叠/面积双计；冲突显示实际相交区域，默认拒绝提交，允许明确选择扣除重叠或合并，保留操作历史。几何库按实际能力选用经验证的 polygon clipping 实现，许可入库，测试 holes、多片段、边界接触、退化与浮点；不要自己写仅能矩形相交的临时函数冒充通用。
- 存 `bedId, name, geometry, frameworkIds, areaM2, revision, author/source, operationHistory`；bed 稳定 ID 与 cell/class 独立；存原始可编辑形状及派生裁切结果（如需要），不把床栅格化。后续设计意图字段可保留 metadata，不在本轮实现植物数据库。
- 几何工具合同（手动和未来 LLM 共用）：`createBed`, `editBed`, `buffer/offset`, `split`（可以先最小可用切割或明确未支持）, `union`, `difference`, `clip`, `validate`, `preview`, `commit`；真实能力才对外暴露。自然语言例：“S4 沿两侧步道做约 2 m 宽种植带，中间留草坪”；调用确定性边缘/offset/clip 工具生成 proposal，返回几何/面积/冲突，用户确认后写入，可继续画笔编辑。不能用 LLM 任意坐标绕过规则。
- LLM 接入边界：本轮先落实工具 schema、可复用 preview/commit 与一套可编辑 Demo（由真实几何运算生成；明确标记 Demo，不假称 AI）。如果 agent 环境已有用户授权真实 API 与安全服务端，可提供最小自然语言调用（验证工具参数、允许列表、用户确认、无密钥在浏览器/GitHub Pages）；没有则交付真实可运行手绘/几何 Demo 和接口测试，记录 LLM 未连接，不假聊天、不要求额外购买、不在本轮建设完整 AI/知识库。静态 Pages 不可放密钥。设计意图和真实 LLM 主集成仍在 Phase 03。
- Demo：在真实候选框架中可加载“一侧或两侧流动种植带 + 中央保留草坪”的 editable sample，另可自由画小 bed、多 bed、跨多块连续设计。明确为假设设计不是 UBC 既有方案，不预填任何植物。初始现状无新 bed，Demo 必须主动加载，可重置。

## 5. 02C — Spatial Overlay（关键验收）
Overlay = 每个真实 bed polygon ∩ 有效 cell polygon（已裁切 framework）。用可靠 polygon intersection；partial cell 按实际相交面积计算，不使用中心落点或整格面积近似。所有片段保留实际几何、`bedId, bedRevision, cellId, classId/key, geometry, areaM2, coverage, conditions/evidence, scenarioId, ruleVersion, modelVersion`。按 bed/class 聚合面积、比例、未知覆盖、条件范围/面积加权统计；另提供 contiguous components（如果实现，明确连通定义，非相连同类仍同编号）。一块 bed 跨多个 class 仍是一块 bed；Overlay 不会改原始形状。图面可显示编号、颜色、网格（近景可选）和 outline；编号在区域内避免拥挤。空区、无值、不相交明确显示。面积闭合：每 bed 各片段总面积 ≈ 有效床面积（考虑已记录数值容差，建议 max(0.001 m², 1e-6×面积)，如库精度不同记录并证实）。未知条件区域也计入，不丢失。无 overlap、无铺装/建筑内有效 fragment。修改 bed 仅重新算受影响的交集；修改情景/分类更新相关 overlay，保留 geometry 与版本。

后续 Phase 03/04 需要一个稳定、与渲染无关、JSON serializable 的接口：`getCells(extent)`、`getClassLegend()`、`getBeds()`、`getBedOverlay(bedId)`、`getDesignContext()`（实际命名可适配但文档明确），包括局部/投影坐标元数据、units、scenario、versions、原始属性与来源、unknown、bed geometry、fragments、面积、class summary、已知排除/未核实约束。可对任意 placement point 查询 cell/bed/conditions；不要求每个 class 都独立种一种 mix。输出 JSON 下载/重新导入（保留 schema version、验证兼容、拒绝错误），本地持久化（localStorage/IndexedDB 任选，明确存储/清除行为）。区域统计与原始查询接口兼容，保存文件不含凭据、私人附件。提供一份真实 Main Mall 的 demo context 导出，不能只是 mock fixture。

## 6. UX 与视觉标准（继承 Phase 01，不做三套页面）
保留当前全屏白底、细灰线、植物区灰绿、现有轻量控制。用户视角是同一空间画布上的连续设计工作，不是 database dashboard。建议顶部或现有区域增加小型 workflow：Site / Conditions / Beds / Overlay（实际命名可根据现有界面简化），功能逐步出现，环境面板和 Inspector 按需显示。已有 Base/Environment layers 不重复；Cell grid、Classes、Beds、Overlay 为新增可控显示层。工作范围沿用底部选择，明确当前绘画对象/情景/单位；不要创建常驻大侧栏、长说明、假按钮、过度动画。分类颜色清晰、低饱和、色盲可区分（配数字/边线/图例），场地线稿淡化，Bed 外轮廓清晰，裁切区域有反馈。Plan 编辑与 Axo 显示共享世界几何；Section 不做复杂新展示，可保留已有剖面。用户能在不看说明的情况下从“选地”到“画床”到“看编号”。既有 Phase 01 视觉不回退。查看 VISUAL_GUIDE.html（图解仅为教学，不是界面像素稿或真实 Main Mall 结果）。

## 7. 执行 gates 与端到端验收
A 完成后先跑分类/输入测试，B 完成后先跑几何编辑测试，两者可内部独立推进，C 再集成。不要每一步等待用户确认，但不可跳过 gate；如遇 API/文件格式限制，交付可运行核心并明确缺项，不能将未实现标为完成。
- A：真实数据在同一地点与 Phase 01 query 一致；网格稳定、边缘面积闭合、未知不变成 0、阈值边界无歧义、规则/日期切换、覆盖/撤回、CSV/GeoJSON 合法及错误文件、刷新恢复、demo 与原始数据隔离。测试在一个选区、一整个 section、全部候选区；不把 class 色阶当植物适宜性。
- B：全块、polygon、freehand/curve、brush、erase 实际鼠标输入；编辑、撤销重做、跨步道裁切、holes、multi-polygon、床冲突解决、取消操作、切换 Plan/Axo 和缩放后坐标一致；保存/重载；空设计/小床不崩溃。
- C：合成 fixture 用手算的面积交集（如 3.5 m²、hole、partial cell），验证 class 汇总与几何一致、缺失值保留、无重叠或越界；真实单 bed 跨多个 class、多 bed/多框架、修改条件和 bed 分别触发 overlay 更新；切换视图/范围只改显示而非数据；JSON 导出导入一致，下一阶段可直接读取；旧模型原始数据和稳定 tag 不变。原 Phase 01 回归测试全部重跑，确认测试断言未被降低或删除。
- 必须有一个完整 demo journey：打开默认场地 → 选 S4 → 看真实 Unknown → 主动启用 Vancouver Demo → 补充一小块 moisture → 看 Cells/Classes 改变 → 画一个跨类曲线 bed → 再画第二个 bed → overlap 冲突/确认裁切 → Overlay 显示数字与面积 → 修改边界或土壤值后实时更新 → Axo → 保存/刷新 → 导出真实 design context。演示数据标假设，不能说是 UBC 实测。
- 截图审查：真实浏览器、1440×900 与约 1024×520；默认 Site、Conditions Unknown、demo、输入预览、细网格/Inspector、类别图例、polygon/curve/brush、床编辑/冲突、Overlay 全场与单床局部、面积汇总、Axo 同步；至少一轮查看实际截图并改进，记录前后对比。窄屏检查不遮盖核心操作，不声称未测浏览器通过。录制短真实操作视频可选，截图必需。
- 交付：代码、可运行本地命令和公开 Development Preview（可用才声称）、提交 SHA/分支、`docs/phase-02/METHOD_AND_SOURCES.md`, `DATA_CONTRACT.md`, `HANDOFF.md`, `TEST_REPORT.md`, `VISUAL_QA.md`, QA screenshots、可导入 demo 与 context 文件。记录库/许可、实际测试、未实现/限制、性能、下一阶段接口。不要改旧稳定版或 main，勿在审查前合并；完成后仅建议新的稳定 tag，由审查决定。

## 8. 明确不做
不重建 Phase 01、不改真实地形/基础 GIS、不提前开发植物库/LLM 知识抽取/植物选种/Planting Mix/competition/packing/种植密度/植物 3D 资产/预算/生态表现、不把实验 demo 当实际施工建议。不因土壤未知或 API 缺失停止可完成的核心工作。只完成 Phase 02，输出空间设计与环境条件合同。
