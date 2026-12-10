# 图层说明与数据契约 · UBC Main Mall Sections 3–5

2026-11-28 · schema `generative-planting/site-model` 0.2.0（0.1.0 → 0.2.0：地形改为 LiDAR 2022 / 0.5 m；`lidarHeight2016M` 改名 `lidarHeightM` 并加 `lidarSurvey`；树加 `heightCheck`；`terrain.survey`、`environment.slope.stepM`）· 运行时 API 0.1.0（`src/site/model.js`）

**原则：数据结构与显示结构分离。** 所有视图（Axo / Plan / Section）、图例、Inspector 和以后的算法都通过 `SiteModel` 读同一份 `data/main-mall/site.json` + 两个二进制文件。显示开关只改 `scene.vis`，不进入任何计算。

**Site Section ≠ Lawn Polygon ≠ Planting Bed ≠ Environmental Cell。** 本阶段只有前两者和“候选掩膜”；后两者是空接口（`futureLayers` 全部为 `null`）。

## 1. 坐标

- Frame `UBC-MM-LOCAL-2026`：EPSG:26910 减原点 (481560, 5457000)，米。x = 格网东，y = 格网北，z = CGVD2013 正高，竖向 1:1。
- `georef.mallAxis`：`u` 沿 Main Mall（格网方位 151.871°，u = 0 在 Agricultural Road 中心线），`v` 向 Chemistry 一侧。`model.uv(x, y)` / `model.xy(u, v)`。
- 显示范围 `georef.contextExtent`：u ∈ [−40, 200]、v ∈ [−82, 82]（240 × 164 m，39 360 m²）。日照分析的障碍物取自原点 ±450 m 的方形范围，不受显示范围限制。

## 2. A · Geographical Base

| ID | 位置 | 内容 | 状态 |
|---|---|---|---|
| `site.sections` | `sections[]` | `section.3 / .4 / .5`：官方活动范围边界（708 / 923 / 289 m²），含官方标注尺寸 | source（PDF 矢量，约 1 m） |
| `site.georef` | `georef` | CRS、原点、收敛角、比例因子、竖向基准、轴线、配准检核 | — |
| `site.terrain` | `terrain` + `terrain.bin` | 0.5 m 高程网格（mm 存储）、等高线 0.25 m；`terrain.survey` 写明测次 | source（City of Vancouver LiDAR 2022） |
| `site.climate` | `climate` | VANCOUVER INT'L A 1981–2010 月均温、最高/最低温、降水、降雨、降雪、>5 °C 积温 | source，区域尺度；不派生微气候 |

## 3. B · Physical Layers（默认画面）

| ID | 数量 | 字段要点 | 证据 |
|---|---|---|---|
| `buildings` | 4（Henry Angus、David Lam、Chemistry B–E、Mathematics Annex） | `geometry` 全轮廓；`parts[]` 屋面分区（`heightM`）；`displayParts[]` 裁到范围；`baseZ`；`ubcHeightM`；`lidarHeightM`（+ `lidarSurvey`） | 轮廓 source；高度 calculated（LiDAR 2022）或 source（UBC 记录） |
| `hardscape` | 16 | `type` Pedestrian / Driveway / Concrete | source |
| `softscape` | 91 | `type` Lawn / PlantingBed | source |
| `existingTrees` | 143 | 点、`taxon`、`heightM`、`crownRadiusM`、`crownBaseM`、`dbhCm`、`leafHabit`、`form`、`present`、`rootZone`（unknown）、`lidarHeightM`、`heightCheck`（记录与 LiDAR 的比对结果） | 每个值各自带 evidence：measured / calculated / estimated / unknown。树高 calculated = 记录被 LiDAR 否定后改用 LiDAR，原值在 `evidence.replaces` |
| `fixedElements` | 21 | 喷泉与水景（面）、草坪中的八边形铺地、护柱 3、消防栓 3、电源点 12 | 面 source；消防栓/电源点来自图面符号，`positionUncertaintyM: 3.5` |
| `lawnParcels` | 6 | `lawn.mm.01–06`，对应 `softscapeId` 与所属 Section | — |
| `candidatePlantable` | 7 | `cp.mm.01, 02, 03a, 03b, 04, 05, 06`；`lawnId`、`sectionId`、`areaM2` | calculated；**只是候选掩膜，不是施工许可** |

候选块面积（m²）：01 234.0 · 02 103.6 · 03a 310.0 · 03b 214.3 · 04 532.1 · 05 136.3 · 06 296.9；合计 1827.1。草坪 3（`ss.2648`）横跨 Section 3 与 4，在八边形铺地处被切为 03a / 03b，各自有稳定 ID。

边界规则：几何是闭集；落在草坪与铺装公共边上的点归铺装（`candidatePlantable: false`）。

## 4. C · Environmental Layers（七层）

| Layer | 值 / 单位 | 方法 | 状态 | 覆盖 |
|---|---|---|---|---|
| `elevation` | m（CGVD2013） | 与地形同一网格，双线性 | **source** | 范围 100 %；建筑下方为插值，查询时标 `estimated` |
| `slope`（附 `aspect`） | %（并给度）；坡向为下坡方向、自格网北顺时针 | 查询时在地形表面上以 1 m 步长做 Horn 3×3（3 m 窗口，`environment.slope.stepM`）；坡度 < 0.5 % 时坡向为 `null` | **calculated** | 建筑以外；建筑下方 `null` |
| `sunExposure` | h/日（潜在直射） | 见 4.3 | **calculated** | 建筑以外，1 m 格 |
| `soilMoisture` | 类别或含水率 | 无观测 | **unknown** | 0 % |
| `soilPH` | pH | 无土壤检测 | **unknown** | 0 % |
| `soilCharacteristics` | 质地、有效土深、排水、压实、有机质，各自独立 | 无资料 | **unknown**（逐字段） | 0 % |
| `proximity` | m | 到目标几何边界的精确水平距离，目标内部为 0 | **calculated** | 处处可查 |

### 4.1 Elevation / Slope
同一份 `terrain.bin`，没有第二套高程。精度说明：0.5 m 网格由 LiDAR 2022 地面点逐格平均得到，发布方给出的垂直精度是 0.081 m（95 %）；几厘米的微起伏会表现为约 1–2 % 的坡度变化；建筑和密冠下没有地面点，由周围地面插值（候选草坪上没有这种格）。存储为毫米，避免量化给坡度引入误差（厘米存储会带来约 0.07 % 的误差，已在测试中发现并改掉）。

### 4.2 Proximity
目标：`path`（全部硬景）、`building`、`treeTrunk`、`treeCrown`（树干距离减冠幅，冠下为 0）、`fixed`、`water`。每个返回值带 `nearestId`。没有该类目标时返回 `null`（不是 0 或 ∞）。消防栓/电源点的距离附 `positionUncertaintyM`。**距离不是净距规则。**

### 4.3 Sun exposure
- 代表日（2026）：3-20、6-21、9-22、12-21。每 10 分钟一个样本，只统计太阳高度 ≥ 5° 的时段；该时段长度存为 `windowHours`（11.0 / 14.83 / 10.83 / 6.67 h），窗口起止时刻用太平洋标准时给出。
- 太阳位置：NOAA GML 公式；真方位按收敛角换成格网方位。
- 遮挡：建筑屋面分区（不透明棱柱，138 栋）+ 树冠（按树高、枝下高、冠幅建立的椭球；光可以从冠下穿过；3616 棵；树高取值规则见 SOURCE_MANIFEST §4 第 8 条）。在 1 m 障碍栅格上向太阳方向步进，最长 600 m。
- 三种假设各存一份：`buildingsOnly`（上限）、`allCanopy`（全部树冠不透明，下限）、`seasonal`（默认：常绿常年 + 落叶仅在 05-01…10-15 有叶）。
- **未纳入**：天气与云、散射光、树冠部分透光、分析范围外的障碍、未进入 UBC 建筑数据的新建工程。没有树高或冠幅的树不产生阴影。阴影边缘有 1 m / 10 分钟的粒度（约 ±0.3 h）。有叶期是假设。
- 候选草坪上的均值（seasonal）：Section 3 夏至 5.6 h（3.2–10.3），Section 5 夏至 7.2 h（4.2–8.7）。Section 3 比使用记录树高时多约 0.5 h，因为几棵被记录为 30 m 以上的红橡按 LiDAR 降到了 19–24 m。

### 4.4 Soil
默认全部 `null` + `unknown`。**不从地形推断湿度**（若以后做汇流代理，必须是另一个单独命名的图层）。不把 Vancouver 的通用 pH 铺满场地。界面上以中性斜线表示“没有数值的软景”，图例写明覆盖率 0 %。

## 5. 证据与返回契约

```ts
type Evidence = { status: 'measured' | 'source' | 'calculated' | 'estimated' | 'user_defined' | 'unknown';
                  sourceId?: string; date?: string; method?: string; resolutionM?: number; uncertainty?: string; inputIds?: string[] };
type Datum<T> = { value: T | null; unit?: string; evidence: Evidence };

model.querySiteAt(x, y, { day?, variant?, proximity? }) => {
  x, y, u, v, inContext: boolean,
  sectionId: string | null,            // 官方边界内，或所在候选块的 Section
  inOfficialPerimeter: boolean | null, // 是否在 PDF 红线内（草坪比 13 m 标称宽度略宽）
  surface: 'softscape' | 'hardscape' | 'building' | 'water' | 'unclassified' | null,
  softscapeId, softscapeType, hardscapeId, hardscapeType, buildingId, waterId,
  candidatePlantable: boolean | null,  // 范围外为 null
  candidateId, lawnId,
  elevation: Datum<number>,            // + datum
  slope: Datum<number>,                // + degrees
  aspect: Datum<number>,
  sunExposure: Datum<number>,          // + day, date, variant, windowHours, window, bounds{buildingsOnly, allCanopy}, analysisVersion
  soilMoisture: Datum<string>, soilPH: Datum<number>,
  soilCharacteristics: Record<'texture'|'effectiveDepthM'|'drainage'|'compaction'|'organicMatterPct', Datum<unknown>>,
  proximity: Record<'path'|'building'|'treeTrunk'|'treeCrown'|'fixed'|'water', Datum<number> & { nearestId }>,
  underCrownOf: string[],
  versions: { geometry, terrain, sun }
}
```

| 调用 | 返回 |
|---|---|
| `SiteModel.load(base)` | 模型实例（浏览器；`window.GP.site`） |
| `sampleZ(x, y)` | 高程 m，网格外 `null` |
| `slopeAt(x, y)` | `{ pct, deg, aspectDeg | null }` |
| `sunHours(x, y, day, variant)` / `sunPlane(day, variant)` | 小时数 / 原始平面 |
| `proximityAt(x, y, { targets? })` | 各目标距离 |
| `getDesignExtent(ids)` | `ids` 可为 `'all'`、候选块、草坪或 Section 的 id（可混合）→ `{ ids, geometry, areaM2, bbox, sectionIds, lawnIds }`；不改变场地 |
| `summarize(ids | polygon, { day?, variant?, stepM? })` | 面积加权统计：每项 `mean / min / max / validCoverage`；土壤项 `knownFraction / unknownFraction / valuesByAreaFraction` |
| `profile(ax, ay, bx, by, { depthM? })` | 剖切：地面点列、沿线各段（类型与 id）、被剖建筑、投影的树与建筑 |
| `field(name, opts)` / `exportField` | Mall 对齐栅格上的数值（NaN / null = 无数据） |
| `addOverride / removeOverride / listOverrides` | 见下 |
| `layerStatus()` | 各环境层的状态与覆盖 |

无数据一律返回 `null` 并带 `unknown` 证据，**从不返回 0 或“适宜”**。

## 6. Override：以后写入现场数据的方式

```js
model.addOverride({ layer: 'soilPH',                       // soilMoisture | soilPH | soilCharacteristics.<field>
                    geometry: polygon,                     // 或 extentIds: ['cp.mm.04']
                    value: 6.2, unit: 'pH',
                    evidence: { status: 'measured', date: '2027-03-12', method: 'lab, 1:1 water', sourceId: '…' } });
```
- 原始来源不被覆盖：查询返回 override 的值与证据，同时在 `base` 里保留原来的 `unknown`。
- 多个 override 重叠时后加入的生效，全部保留在 `listOverrides()`。
- 必须有面状范围、取值、`evidence.status`、`evidence.date`；否则拒绝。
- `site.json` 的 `overrides[]` 在加载时读入。本阶段没有输入界面（只有数据与查询支持，由合成 fixture 测试）。

## 7. D · Future Design Layers（只留边界）

`designExtent`：可交互（界面上的 Extent；`getDesignExtent`）。`plantingBeds`、`environmentalCells`、`bedEnvironmentOverlay`、`plantingMix`、`plantInstances`：`null`，没有占位数据，界面上也没有锁住的按钮。站点 schema 中没有任何植物属性（Knowledge 保持在 `legacy/` 中原样）。

## 8. 查询记录（真实坐标，2026-11-28，夏至 / seasonal）

完整 JSON 在 `docs/main-mall/qa/site_tests.json` 的 `queryRecord`。

| 位置 | x, y | 地表 | 候选 | 高程 m | 坡度 % | 日照 h（下限–上限） | 到路 / 建筑 / 树干 / 冠缘 m | 土壤 |
|---|---|---|---|---|---|---|---|---|
| 草坪内（cp.mm.04） | 12.72, −13.59 | Lawn | 是 · Section 4 | 90.73 | 2.8（朝 WNW） | 3.5（3.5–12.0） | 5.59 / 28.67 / 15.41 / 4.43 | 全部 null |
| 草坪间步道上 | 25.78, −20.95 | Pedestrian | 否 | 90.86 | 2.0 | 5.2（5.2–11.3） | 0 / 21.37 / 9.33 / 0.01 | null |
| 红橡 tree.2017 旁 2.2 m | 26.53, 1.16 | Pedestrian | 否 | 90.94 | 6.1 | 2.7（2.7–13.0） | 0 / 22.20 / 2.24 / 0（冠下） | null |
| Henry Angus 墙外 1.2 m | −10.06, −29.23 | Pedestrian | 否 | 91.37 | 4.2 | 2.0（2.0–6.7） | 0 / 1.22 / 14.05 / 5.13 | null |

两个不同区域的可复现汇总（0.5 m 采样，重复两次结果逐字节相同）：

| 区域 | 面积 m² | 高程均值（范围）m | 坡度均值 % | 夏至日照均值 h | 冠下比例 | 土壤未知比例 |
|---|---|---|---|---|---|---|
| Section 3（cp.mm.01, 02, 03a） | 647.5 | 89.79（89.44–90.14） | 2.6 | 5.6 | 10 % | 100 % |
| Section 5（cp.mm.06） | 296.9 | 91.25（91.02–91.42） | 2.3 | 7.2 | 0 % | 100 % |

## 9a. 分析图的显示规则（只影响画面）

实现在 `src/site/analysis.js`（分级、显示栅格、等值线）和 `src/site/style.js` 的 `THEMES`。这一层不产生任何模型数值：`querySiteAt`、`field`、`summarize`、`exportField` 的结果与显示方式无关（有测试）。

- **显示范围** `scope`：`site` / `plantable`（默认）/ `selected`。只是画布裁切。`selected` 而没有选区时回退到 `plantable` 并在图例提示。地址参数 `scope=`。
- **显示强调** `focus`：`planting`（默认）/ `site`。开启任一环境层时自动换成 `analysis` 主题。地址参数 `focus=site`。
- **Plan 方向**：默认沿 Mall 横放；`north=up` 为格网北朝上。只转相机。
- **分级**：`classesFor(id, opts)` 给出级界、颜色和标注；图面与图例用同一份定义。级界见 VISUAL_QA §4.3。`env=slope:0.85:c` 的第三段 `c` 表示连续色带。
- **多图层**：最后开启的数值层填色，其余数值层只画级界线。
- **显示栅格**：`displayLattice(model, id, opts)`，分辨率见 VISUAL_QA §4.4；`GP.view.display()` 返回当前画面用的范围、分级和分辨率。
- **未知**：土壤三层仍然只有斜线和 “UNKNOWN”，没有数值。
- 显示分级**不是** Environmental Cells，也不是分类结果；Phase 02 的分类应从 `field` / `querySiteAt` 的数值出发，不要读这里的颜色或级号。

## 9. 界面中的图层（显示结构）

Layers 面板两组：**Base**（Buildings、Hardscape、Softscape、Existing trees〔Veil / Solid / Outline〕、Fixed elements、Candidate plantable、Terrain contours、Section limits、Names）与 **Environment**（上表七层；每层有状态标签、透明度、`show alone`；日照可选日期与树冠假设，距离可选目标）。可多选叠加，各有独立图例；`Existing site` 一键回到默认。所有画面状态都写在 URL 里（例如 `?view=plan&env=sunExposure:0.9&day=winter-solstice&sel=cp.mm.04`）。
