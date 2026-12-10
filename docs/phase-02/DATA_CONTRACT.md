# 数据契约 · Phase 02

2026-11-29 · design context schema `generative-planting/design-context` **0.1.0** · design API **0.1.0**（`src/design/`）· 站点模型 schema 0.2.0 / API 0.1.0 **未改** · 站点数据 **1.1**（修正了 Plantable Framework，见 [PLANTABLE_AUDIT.md](PLANTABLE_AUDIT.md)；数据 1.0 保留）

**四个对象，四套身份，互不替代：**

| 对象 | 是什么 | 身份 | 谁产生 | 存在哪里 |
|---|---|---|---|---|
| Plantable framework | 可研究的 7 块草坪（候选掩膜）：每块中央草坪整块，到真实铺装边缘为止 | `cp.mm.01 … 06` | 站点模型的构建流程 | `data/main-mall/v1.1/site.json`（数据 1.1，默认）；`data/main-mall/site.json` 是数据 1.0。网页只读 |
| Cell | 1 m × 1 m 的计算采样单元 | `c.<col>.<row>` | 算法，由站点模型派生 | 不落盘；按需计算，随设计文件导出 |
| Environmental class | 条件相近的 cell 的编号组 | `classKey`（规则含义）与 `classId`（可读别名 01、02…） | 规则 + 情景 | 规则、情景、类号登记表随设计保存 |
| Planting bed | 设计师画的矢量区域 | `bed.001 …` | 人（或工具提案 + 人确认） | 浏览器存储、导出的设计文件 |

Overlay（bed × cell 的相交片段）是**派生**的：它从不改变 bed，也从不落盘为“真相”，导入时总是按站点模型重算。

## 1. 坐标与网格

- 几何一律是站点模型的局部米制坐标 `UBC-MM-LOCAL-2026`（EPSG:26910 减原点 (481560, 5457000)；x 东、y 北）。GeoJSON 形状，`MultiPolygon`，环闭合，坐标保留到 1 µm。
- 网格就是 Phase 01 已有的 Mall 对齐 1 m 栅格（`environment.sunExposure.storage.lattice`，也是 `site.field()` 的栅格）：`u0 = −40, v0 = −82, nu = 240, nv = 164`。cell `(col, row)` 占 `u ∈ [u0+col, u0+col+1]`、`v ∈ [v0+row, v0+row+1]`。**编号来自全场行列号，与当前工作范围无关**，切换范围不会重新编号。
- 只有与候选草坪有面积交集的格才成为 cell：全场 **2054 个**（1506 个整格，548 个被草坪边缘裁切），面积合计 1870.858 m²，与 7 块草坪逐块闭合（差 ≤ 0.001 m²）。数据 1.0 是 2010 个、1827.100 m²；1.0 的每个 cell 在 1.1 里 id 相同、面积不减。
- 相交面积小于 **1 mm²**（`MIN_PART_M2 = 1e-6`）的不算 cell，也不算 fragment：存储几何舍入到 1 µm，更小的面积是数值噪声。（按 1e-9 计本来会多出 1 个落在草坪与铺装公共边上的碎片格，面积不足 1 mm²。）
- `grid.version`（当前 `grid.7797b1c8`）由栅格参数与站点 `geometryVersion` 算出；几何一变它就变，旧设计文件会被拒绝导入。

## 2. Cell

`GP.design.getCells(extent, { compact })`。`extent` 同 Phase 01：候选块 / 草坪 / Section id 或 `'all'`。

```jsonc
{
  "cellId": "c.148.80", "col": 148, "row": 80,
  "centre": [12.497277, -13.622134],          // 格心，局部米
  "samplePoint": [12.497277, -13.622134],     // 实际取样点
  "sampleMethod": "cell centre",              // 或 "representative point inside the plantable part of the cell (the centre is outside it)"
  "areaM2": 1, "coverage": 1,                 // 草坪内的真实面积；coverage = 面积 / 1 m²
  "frameworkIds": ["cp.mm.04"],
  "geometry": { "type": "MultiPolygon", "coordinates": [...] },   // 裁切后的真实多边形
  "classId": "01", "classKey": "sunExposure:b0@rule.baa813e1", "classLabel": "Sun < 6 h",
  "ruleVersion": "rule.baa813e1", "scenarioId": "observed",
  "conditions": { ... }, "evidence": { ... }
}
```

**取样规则**：格心落在该格的草坪部分上就取格心（1870 格），否则取草坪部分里离边界最远的内点（140 格）。每格一个取样点，不冒充亚米测量。条件在取样点上调用 `site.querySiteAt(x, y, { day, variant })` 得到，因此与 Phase 01 的查询逐字段一致（有测试）；格心取样的格与 `site.field()` 的同一格一致。

`conditions` 两种形式：

- 完整（默认）：与 `querySiteAt` 相同的 `Datum`（`{ value, unit, evidence, … }`）：`elevation, slope, aspect, sunExposure`（含 `day, date, variant, bounds`）、`soilMoisture, soilPH, soilCharacteristics.{texture, effectiveDepthM, drainage, compaction, organicMatterPct}`、`proximity.{path, building, treeTrunk, treeCrown, fixed, water}`、`underCrownOf`；另有 `sunExposureAllDays`（4 日 × 3 种树冠假设）与 `sourceVersions`。
- 紧凑（`{ compact: true }`，导出文件用）：`elevationM, slopePct, aspectDeg, sunHours, soilMoisture, soilPH, texture, drainage, soilDepthM, compaction, organicMatterPct, distPathM, distBuildingM, distTreeTrunkM, distTreeCrownM, distFixedM, distWaterM, underCrownOf`；`evidence` 为状态字符串：`"source" | "calculated"`，土壤项为 `"unknown"` 或 `"<status>:<record id>"`（例如 `"user_defined:rec.001"`、`"estimated:demo.texture"`），记录本身在 `scenario.records[]`，基础图层的证据对象在 `evidenceCatalog`。

**缺值是 `null`**（内部可以是 NaN，JSON 里没有 NaN），证据为 `unknown`。没有任何地方把未知写成 0、“moist” 或“适宜”。未被规则选中的条件仍然留在 cell 里。

## 3. 情景与条件记录

两个情景，彼此独立，都不写 `site.json`：

| id | 含义 | 自带的值 |
|---|---|---|
| `observed`（默认） | Observed / available data：只有有记载的东西 | 无。土壤全部 unknown |
| `vancouver-demo` | 由用户手动开启的试验 | 质地 = `coarse: gravelly sandy loam or loamy sand`（`regional` → `estimated`，区域土壤组描述）；pH 6.5、moisture = moist（`assumption` → `user_defined`，试验值）。排水、土深不填 |

情景值通过站点模型自己的 `addOverride` 进入查询（内存里，id 以 `sc:` 开头），所以 `querySiteAt`、`summarize` 和 Inspector 回答的就是当前情景；切回 `observed` 后覆盖项被移除，`site.doc` 与载入时逐字节相同（有测试）。

记录（`scenario.records[]`）：

```jsonc
{
  "id": "rec.001", "scenarioId": "vancouver-demo", "level": "user",        // "base" = 情景自带，不能单独删除
  "values": { "soilMoisture": "wet" },                                     // 只写填了的项；其余保持原状
  "extent": { "ids": ["cp.mm.04"] } | null, "drawn": true,                // 范围：模型 id，或手绘多边形
  "geometry": { "type": "MultiPolygon", ... },                             // 已裁到候选草坪
  "areaM2": 99.49, "cells": 99, "cellAreaM2": 99.0,                        // 画的面积；实际改变的 cell 数与面积
  "evidence": { "kind": "observation | measurement | assumption | regional", "status": "user_defined | measured | estimated",
                "date": "2026-11-20", "method": "…", "source": "…", "observedPeriod": "…" },
  "overrides": [{ "recordId": "rec.000", "layer": "soilMoisture", "areaM2": 4 }],   // 它压过了哪条更早的记录
  "origin": "manual | csv | geojson | demo", "seq": 1, "createdAt": "…"
}
```

- 可填项与取值：`soilMoisture` dry / moist / wet；`soilPH` 0–14；`soilCharacteristics.texture` 文本；`.drainage` poor / imperfect / moderate / well / rapid；`.effectiveDepthM` ≥ 0 m；另有 `.compaction`、`.organicMatterPct`（文件导入可用）。
- **观察不是测量**：`observation` → `user_defined`；只有用户选了 `measurement` 并写明方法才是 `measured`。日期不得晚于今天。
- **分辨率**：条件多边形按 cell 的取样点落到 cell 上（取样点在多边形内的 cell 整格取该值）。预览同时给出画的面积与实际受影响的 cell 面积。
- **重叠规则**：同一项、不同取值的两条用户记录相遇即为冲突，预览里列出记录号、面积、双方取值；必须显式确认（`acknowledgeConflicts`）才写入，写入后**后加入的优先**，被压过的记录保留并标在 `overrides`。取值相同不算冲突。用户记录总是压过情景自带值。
- 点样（CSV 的 x / y 行、GeoJSON 的 Point）存为 `scenario.points[]`，**不改变任何 cell**，直到用户明确把它用于“所在的 cell”或“所在的整块草坪”。

`previewRecord(draft)` 返回 `{ ok, errors, draft, areaM2, cells, cellAreaM2, clippedM2, changes: { layer: { to, from: { 旧值: m² }, changedM2 } }, conflicts, coverageAfter }`，不写任何东西；`applyRecord(preview, { acknowledgeConflicts })` 才写。

### 文件格式

模板：`docs/phase-02/templates/conditions-template.csv`、`conditions-template.geojson`。

- **CSV**：一行一条陈述。要么 `extent_id`（面），要么 `x, y`（点），不能都有。列名即单位：`soil_moisture, soil_ph, texture, drainage, soil_depth_m, compaction, organic_matter_pct, kind, date, method, source, observed_period, note`。坐标系写在 `# crs:` 注释行或 `crs` 列：`local`、`EPSG:26910`、`EPSG:4326`（x = 经度，y = 纬度）。
- **GeoJSON**：`FeatureCollection`，`Polygon` / `MultiPolygon`（面）或 `Point`（点样）；`crs` 成员必填，否则界面要求用户指明；属性名同 CSV 列名。
- **拒绝而不是猜**：未识别的列或属性（`soil_depth_cm` 会提示改用 `soil_depth_m`）、缺坐标系、不支持的坐标系、场地范围以外的坐标、自交多边形、字段数不对的行。任何一处错误整份文件不导入，逐行报错。经纬度按 NAD83(CSRS) 读入 UTM 10N（与 PROJ 相差 < 1 mm，有测试）；WGS 84 与 NAD83 之间最多约 1.5 m 的差**没有**改正，导入时提示。

## 4. 规则与类

```jsonc
"rule": { "version": "rule.d7a70502", "revision": 4,
          "axes": [ { "field": "sunExposure", "breaks": [6] }, { "field": "soilMoisture" } ],
          "day": "summer-solstice", "variant": "seasonal" }     // 仅当规则用到日照时出现
```

- 可用的轴：`sunExposure`（h，默认界限 6）、`soilMoisture`（类别）、`soilPH`（默认 6、7）、`slope`（%，默认 5）。界限可改，可多个。
- **等于界限归上一组**：`v ≥ b` 进上组。缺值单独成组 `unknown`，不并入任何一组；含 unknown 的类在图上加斜线、在图例里标出。只要有未知的土壤项，图例标 `partial`。
- `classKey = "<轴>:<组>|…@rule.<hash>"`，例如 `sunExposure:b0|soilMoisture:wet@rule.d7a70502`。hash 是规范化规则（轴、界限、日期、树冠假设）的指纹：同样的规则永远是同一个版本号，改任何一项都是新版本。
- `classId`（01、02…）是别名。登记表 `classRegistry["<rule hash>|<scenario id>"] = [key, …]`：某个规则 × 情景下首次出现的组合按规范顺序取号，**以后出现的新组合取下一个号，已有的号不动**；切换工作范围不改号；回到以前的规则，号也回来。登记表随设计保存和导出。
- 相邻同类在图上连成一片；不相邻的同类仍是同一个号。类不是适宜性等级，界限不是植物阈值。

`getClassLegend(extent)` → `{ ruleVersion, ruleRevision, rule, scenarioId, scenarioRevision, day, variant, date, axes, scope: { ids, areaM2, cellCount }, classes: [{ classId, number, classKey, label, color, hasUnknown, conditions: [{ field, group, label, min, maxExclusive, unknown }], areaM2, share, cellCount, present }], classCount, soilNotInRule, partial, note }`。

## 5. Bed

```jsonc
{
  "bedId": "bed.002", "name": "Sample island",
  "geometry": { "type": "MultiPolygon", "coordinates": [...] },   // 已裁到候选草坪；可以是多个不相连的部分，可以有洞
  "frameworkIds": ["cp.mm.04"], "areaM2": 75.3441, "revision": 2,
  "source": { "author": "designer", "method": "polygon | freehand | brush | whole lawn | tool:<name> | sample: … | import: <file>", "demo": true },
  "sourceShape": { "type": "MultiPolygon", ... } | null,          // 画出来、裁切之前的轮廓
  "operationHistory": [ { "revision": 1, "op": "create:polygon", "at": "…", "areaM2": 75.9 }, { "revision": 2, "op": "simplify", … } ],
  "metadata": {}, "createdAt": "…", "updatedAt": "…"               // metadata 留给 Phase 03 的设计意图
}
```

- bed 从不栅格化，网格不会改变它的形状。`bedId` 与 cell、class 无关，改形状不改 id，只加 `revision`。
- **不变量**（提交时保证，导入时校验，GEOS 独立复核）：几何有效；完全在候选草坪内；铺装和建筑上没有；任意两块 bed 的交集 < 1 cm²。
- 容差：重叠小于 `1e-4 m²` 视为坐标舍入；结果小于 `0.01 m²` 报告为“没有面积”，不会留下看不见的 bed。

### 工具合同

`GP.design.tools.schemas`（= `TOOL_SCHEMAS`）与 `GP.design.tools.run(name, args)`。手绘工具、测试、示例和将来的语言模型走同一条路：**preview → commit**。

| 工具 | 作用 |
|---|---|
| `createBed { geometry, name?, extentIds? }` | 由闭合轮廓提案一块新 bed，裁到候选草坪（或指定的工作范围） |
| `wholePiece { extentIds }` | 整块草坪作为 bed |
| `edgeBand { frameworkId, widthM, sides?, waveAmplitudeM?, waveLengthM? }` | 沿一块草坪的一条或两条长边做种植带，中间留草坪 |
| `editBed { bedId, geometry }` | 替换几何（拖动、增删顶点） |
| `union` / `difference { bedId, geometry }` | 加上 / 挖去一块（挖去可形成洞） |
| `erase { geometry, bedIds? }` | 从碰到的所有 bed 里擦掉 |
| `buffer { bedId, distanceM }` | 偏移，正为外扩，负为内收，圆角 |
| `split { bedId, line }` | 用过两点的直线切成两块，大的保留原 id（只支持直线） |
| `clip { bedId, extentIds }`、`merge { bedIds }`、`simplify { bedId, toleranceM }` | 裁到指定草坪、合并、减少顶点 |
| `validate { geometry }` | 只检查：闭合、自交、洞、面积 |
| `commit { proposalId, conflict? }` | 写入。有重叠时必须说明 `trim-new` / `trim-existing` / `merge`，默认 `reject` |

proposal（`run` 的返回值）：`{ proposalId, op, bedId, ok, errors, warnings, areaM2, geometry, vertices, cutOffByFramework: { areaM2, geometry } | null, frameworkIds, conflicts: [{ bedId, name, areaM2, geometry }], results, needsDecision }`。错误代码：`NOT_CLOSED, TOO_FEW_VERTICES, SELF_INTERSECTION, ZERO_AREA, HOLE_OUTSIDE, NON_FINITE, OUTSIDE_FRAMEWORK, BED_CONFLICT, NO_BED, NO_TOOL, BAD_ARGUMENTS, …`。未列入的工具名和参数一律拒绝。

## 6. Overlay

`GP.design.getBedOverlay(bedId, { fragments = true })`：

```jsonc
{
  "bedId": "bed.002", "name": "Sample island", "bedRevision": 2, "areaM2": 75.3441, "frameworkIds": ["cp.mm.04"],
  "scenarioId": "vancouver-demo", "scenarioRevision": 1, "ruleVersion": "rule.d7a70502", "day": "summer-solstice", "variant": "seasonal",
  "modelVersions": { "data": "1.1.0", "geometry": "daaa5d6faa685748", "terrain": "3702ed8c22c27abe", "sun": "b253bc0c5f3af340", "grid": "grid.9f4eb7c4" },
  "closure": { "bedAreaM2": 75.3441, "fragmentAreaM2": 75.3441, "differenceM2": -1.2e-7, "toleranceM2": 0.001, "closed": true },
  "fragmentCount": 100, "classCount": 2,
  "byClass": [ { "classId": "01", "classKey": "…", "label": "Sun < 6 h · Moist", "hasUnknown": false, "color": "#E6D7AC",
                 "areaM2": 11.9041, "share": 0.158, "fragmentCount": 31, "contiguousParts": 5, "stats": { … } }, … ],
  "stats": { "areaM2": 75.3441,
             "numeric": { "sunExposure": { "unit": "h/day", "mean": 3.0, "min": 1.7, "max": 4.0, "knownAreaM2": 75.3441, "unknownAreaM2": 0, "knownFraction": 1 }, … },
             "category": { "soilMoisture": { "valuesByAreaM2": { "wet": 63.44, "moist": 11.9 }, "knownAreaM2": …, "unknownAreaM2": 0, "knownFraction": 1 }, … },
             "underCrownAreaM2": 0 },
  "regions": [ { "classId": "03", "areaM2": 63.4399, "geometry": { … }, "parts": [ { "areaM2": 63.4399, "labelPoint": [x, y] } ] }, … ],
  "fragments": [ { "fragmentId": "bed.002:c.141.80", "bedId": "bed.002", "bedRevision": 2, "cellId": "c.141.80",
                   "classId": "03", "classKey": "…", "areaM2": 0.412345, "coverageOfCell": 0.412345, "coverageOfSquare": 0.412345,
                   "geometry": { … }, "conditions": { 紧凑形式 }, "evidence": { … },
                   "scenarioId": "vancouver-demo", "ruleVersion": "rule.d7a70502", "modelVersion": "3f2da5c947636b55" }, … ]
}
```

- **fragment = bed 多边形 ∩ cell 多边形（cell 已裁到草坪）**，是真实的相交多边形；面积按相交面积计，不看格心落在哪，也不用整格面积。
- **闭合**：每块 bed 的 fragment 面积之和与 bed 面积之差不超过 `max(0.001 m², 1e-6 × 面积)`。实测差在 10⁻⁶ m² 量级，来自 1 µm 的坐标舍入。条件未知的面积照样计入（`unknownAreaM2`），不丢。
- `numeric` 为面积加权的均值与范围，缺值不参与均值，但其面积单列。
- **连通的定义**（`contiguousParts`、`regions[].parts`）：同一 bed 内同一类的部分，**共边**算一片，只在一个角点相接或完全分开的算两片；两片仍是同一个类号。`regions` 是按这个定义并起来的多边形，用于画图和放编号。
- **更新**：改一块 bed 只重算这块 bed 的相交几何；改情景、规则、日期不重算相交几何，只重新给片段挂类和条件。旧的导出文件带着它的 `ruleVersion`、`scenarioRevision`、`modelVersions`，与当前不同就是过期的。

`getOverlaySummary()` → 全部 bed 的 `bedsAreaM2`、按类合计、每块 bed 的按类面积、`undesignedAreaM2`（没有 bed 的草坪，仍是草坪）。

`queryAt(x, y)` → 任意放置点：`{ plantable, frameworkId, cell (紧凑), classId, classKey, classLabel, bed: { bedId, name, revision } | null, fragmentId, site (该点的精确 querySiteAt), scenarioId, ruleVersion }`。`site` 是点上的精确值，`cell` 是它所在的采样单元（类与情景值按 cell）。

## 7. Design context（导出 / 导入）

`GP.design.getDesignContext({ extent = 'all', cells = true, fragments = true })`，界面上是 Overlay 面板的 **Export JSON**。顶层键：

`schema, schemaVersion, apiVersion, exportedAt, phase, site { id, name, siteSchemaVersion, modelVersions }, frame { name, units, crs, originEN, originLonLat, mallAxis, verticalDatum }, units, grid, sun { day, date, variant, variantMeaning, analysisVersion, note }, scenario, scenarios, activeScenarioId, rule, classRegistry, classLegend, evidenceCatalog, framework [{ id, sectionId, lawnId, areaM2, geometry, cellCount }], constraints { knownExclusions, notVerified, permission }, coverage, cells, beds, bedSeq, overlay { summary, byBed }, toolContract, notes`

- 约 3.0 MB（2054 个 cell 各带多边形）；不含凭据、附件、浏览器信息。`site.dataVersion` 写明导出时的站点数据版本（没有这个键的文件是 1.0.0）。
- **跨数据版本**：站点模型用 `site.supersedes` 声明它取代的旧版本（同一坐标系、同一网格、同一组 Framework id，Framework 只增不减）。来自被取代版本的文件可以导入：bed 与条件记录原样保留，cell、类和 overlay 重算，返回值带 `migratedFrom`，界面给出说明。其他几何版本仍然整份拒绝。
- **导入**（`importContext(ctx)`，界面上是 Import…）：先全部检查，任何一项不过就**整份拒绝、什么都不写**：schema 名与主次版本、站点 id、`geometry` 与 `grid` 版本、规则、日照日期、每块 bed 的几何有效性、是否在候选草坪内、bed 之间是否重叠、每条记录的取值与证据。`terrain` 或 `sun` 版本不同只给警告。
- 导入只取“人做的东西”：情景记录与点样、规则、类号登记表、bed。**cell、类、overlay 一律按当前站点模型重算**，再与文件里写的 overlay 比对并报告是否一致。
- 示例：`docs/phase-02/demo/main-mall-demo-context.json`（真实 Main Mall 模型上的演示设计：Vancouver demo 情景、一块假设的湿地、三块示例 bed；由 `tools/phase02/make_demo.py` 通过同一套工具生成；Overlay 面板的 **Load demo design** 载入的就是它）。`sample-beds.geojson` 是其中三块 bed 的轮廓，可用来试 Import outline…。

## 8. 存储

- 浏览器 `localStorage`，键 `gp.design.<site id>.v1`，每次改动后写入：bed、用户的条件记录与点样、当前情景、规则、类号登记表。**不存**：撤销历史、站点模型、任何派生数据。
- 按“浏览器 × 网址”分开：本机预览与 GitHub Pages 预览各有各的；换浏览器或清除站点数据就没有了。要带走或交给别人，用 Export JSON。
- 站点几何版本变了，旧存档不会被载入（留在存储里，界面状态里说明）；例外是被当前站点数据声明取代的版本（1.0 → 1.1），这样的存档会被恢复并说明来源。**Reset design** 清空设计并删除存档（在刷新前可撤销）。`?store=0` 可关闭存储。

## 9. 没有改动的

`data/main-mall/` 里 Phase 01 的五个文件（数据 1.0）、`src/site/model.js`、`src/site/analysis.js`、`src/lib/geom.js`、`site.json` 的 `futureLayers`（仍是 `null`）、`legacy/`：与 `phase-01-stable-r2` 逐字节相同。Phase 02 的全部数据在 `src/design/` 的内存对象、浏览器存储和导出文件里。
