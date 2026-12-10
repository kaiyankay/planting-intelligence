# 数据来源清单 · UBC Main Mall Sections 3–5

2026-11-28 · Phase 01 · 对应模型 `data/main-mall/site.json`（geometry `dc5ce32be482bc3e` · terrain `364f1cf0b1b45dfe` · sun `6fc1f0de7b1e9c65`）

所有来源在取用当天（2026-11-28）实际下载或读取。原始文件放在 `private-inputs/main-mall/raw/`（已 gitignore），提交到仓库的只有派生资产。`raw/fetch_log.json` 记录每个文件的 URL、时间、字节数和 sha256。

## 1. 已使用的来源

| id | 内容 | 入口 | 版本 / 取得 | 许可 | 坐标 / 基准 | 采集年代 | 本模型的用法 |
|---|---|---|---|---|---|---|---|
| `ubc-landscape` | 软景（Lawn / PlantingBed）与硬景（Pedestrian / Driveway / Concrete）多边形 | [UBCGeodata · ubcv/landscape](https://github.com/UBCGeodata/ubc-geospatial-opendata/tree/master/ubcv/landscape) | commit `885732d332a20a59143f655c83fb15e1367ebe4d`（2026-08-04） | ODC PDDL 1.0（公有领域） | EPSG:4326（发布格式） | 2020 年 McElhanney 航测编绘，2021 更新，编辑至 2026 | `layers.softscape`（91 个）、`layers.hardscape`（16 个）、候选草坪 |
| `ubc-trees` | 校园树木点（位置、树种、树高、冠幅、枝下高、胸径） | 同上，[字段说明](https://github.com/UBCGeodata/ubc-geospatial-opendata/blob/master/ubcv/landscape/README.md) | 同一 commit | ODC PDDL 1.0 | EPSG:4326 | 位置 2019–2025；测量多为 2019–2020 | `layers.existingTrees`（范围内 143 棵；分析范围内 3452 棵参与遮阴） |
| `ubc-buildings` | 建筑轮廓、名称、`BLDG_HEIGHT`（地面至屋顶最高点） | [ubcv/locations](https://github.com/UBCGeodata/ubc-geospatial-opendata/tree/master/ubcv/locations) | 同一 commit | ODC PDDL 1.0 | EPSG:4326 | 持续维护 | `layers.buildings`（范围内 4 栋；另 139 栋只参与遮阴） |
| `ubc-waterfeatures` | 水景多边形（Martha Piper Fountain 等） | ubcv/landscape | 同一 commit | ODC PDDL 1.0 | EPSG:4326 | — | `fixedElements`（2 个） |
| `ubc-bollards` | 护柱点 | ubcv/transportation | 同一 commit | ODC PDDL 1.0 | EPSG:4326 | 2018–2020 | `fixedElements`（范围内 3 个） |
| `ubc-roads` | 道路中心线（简化） | ubcv/transportation | 同一 commit | ODC PDDL 1.0 | EPSG:4326 | — | 只用于确定 Main Mall 轴线原点（与 Agricultural Road 的交点） |
| `ubc-sitemap-annotated` | Main Mall Annotated Site Map，Sections 3–5（第 2 页） | [PDF](https://planning.ubc.ca/sites/default/files/2024-08/File_AnnotatedSiteMap_MAIN.pdf#page=2) | 2024-08 | © UBC；只读参考，**PDF 不随仓库分发** | 无坐标（示意图） | 2024 | 三个 Section 的红色边界（PDF 矢量路径）、3 个消防栓与 12 个电源点的符号位置 |
| `cov-lidar-2022` | City of Vancouver LiDAR 2022，分类点云，瓦片 `481000_5456000`、`481000_5457000`（LAS 1.4，点格式 7） | [opendata.vancouver.ca/explore/dataset/lidar-2022](https://opendata.vancouver.ca/explore/dataset/lidar-2022/)；两个 zip **由人在浏览器下载**（主机对脚本请求返回 HTTP 403，没有绕过） | 2026-11-28 下载；文件生成于 2023-02-25 | Open Government Licence – Vancouver | EPSG:26910；高程 CGVD28GVRD，构建时加 0.112 m 换到 CGVD2013 | **2022-09-09**（所用点的 GPS 时间 20:42–21:04 UTC） | **地形**（0.5 m 裸地）、**屋面分区高度**（建筑类点）、**树高检核与缺失树高**（植被类点）。见 §4b |
| `hrdem-2016` | HRDEM 1 m DTM 与 DSM，LiDAR 项目 BC-Lower_Mainland_2016 | [STAC item](https://datacube.services.geo.ca/stac/api/collections/hrdem-lidar/items/BC-Lower_Mainland_2016-1m)（NRCan CanElevation，COG 窗口读取） | 2026-11-28 读取 | Open Government Licence – Canada 2.0 | EPSG:3979；高程 CGVD2013 | 文件标注 2016-09-12 | 2022 地形的**独立检核**；2022 瓦片以东 10 m 条带（分析范围东缘，距场地 440 m）的补充。提交 `96dd268` 及以前的地形来源；没有 2022 栅格时构建会退回到它 |
| `eccc-normals-1981-2010` | 气候常年值，VANCOUVER INT'L A（1108447） | [MSC GeoMet API](https://api.weather.gc.ca/collections/climate-normals/items?CLIMATE_IDENTIFIER=1108447) | 2026-11-28 | Open Government Licence – Canada | 站点：海拔 4.3 m，距场地 9.4 km | 1981–2010 | `climate`（区域背景，不是逐格数据） |

同时查阅但只作对照、未进入模型：[Blank Site Map](https://planning.ubc.ca/sites/default/files/2024-08/File_BlankSiteMap_MAIN.pdf)（比例尺 0–15–30 m，用于核对比例）、[Main Mall location library](https://planning.ubc.ca/about-us/film-outdoor-events-outdoor-signage/location-library/main-mall)、[Campus Maps](https://planning.ubc.ca/about-us/campus-maps)。

## 2. 未能使用的来源（数据缺口）

| 来源 | 状态 | 影响 | 以后怎么补 |
|---|---|---|---|
| 2022 年 9 月以后的地形与高度变化 | LiDAR 采集于 2022-09-09；UBC 树木记录更新到 2025，建筑记录到 2026 | 此后的整地、新植或移除的树、新建建筑不在高程和高度数据里；在建建筑（如 Sauder Expansion）仍用 UBC 记录高度 | 下一次公开 LiDAR，或现场测量以 override 写入 |
| 土壤（水分、pH、质地、有效土深、排水、压实） | 没有任何实测或调查资料 | 三个土壤图层全部 `unknown`，覆盖率 0 % | 现场取样或管理方资料，以 override 方式写入（见 LAYER_SPEC §6） |
| 树木根区、灌溉、地下管线 | 无资料 | 候选草坪只是掩膜，不代表可施工 | 管线/灌溉图、根系调查 |
| 耐寒区（plant hardiness zone） | 本阶段没有从来源抓取 | `climate.notProvided` 中列出 | NRCan Plant Hardiness 数据 |
| 喷泉池壁、台阶、座椅等小品的高度与位置 | GIS 中只有喷泉平面多边形 | 喷泉只画平面轮廓，不挤出；没有添加任何家具 | 现场测量或施工图 |

## 3. 处理流程（可重跑）

```
python3 -m venv .venv && .venv/bin/pip install numpy scipy shapely pyproj rasterio pymupdf matplotlib pillow laspy contourpy
.venv/bin/python tools/main_mall/fetch_sources.py     # 下载 → private-inputs/main-mall/raw + fetch_log.json
.venv/bin/python tools/main_mall/fetch_climate.py     # data/main-mall/climate.json
# LiDAR 2022：在浏览器下载两个 zip 到 private-inputs/main-mall/raw/lidar/，各自解压到 x_<瓦片名>/，然后：
.venv/bin/python tools/main_mall/lidar2022.py         # private-inputs/main-mall/derived/lidar2022/*.tif（约 1 分钟）；跳过则构建退回 HRDEM 2016
.venv/bin/python tools/main_mall/build_site.py        # data/main-mall/site.json, terrain.bin, sun.bin, build_report.json（约 2.5 分钟）
.venv/bin/python tools/main_mall/diagnostics.py       # docs/main-mall/qa/gateA-*.png
.venv/bin/python tools/main_mall/outline.py           # docs/main-mall/site-model.outline.txt
```

1. **坐标**：全部来源转到 EPSG:26910（NAD83 / UTM 10N），再减去固定原点 E 481560、N 5457000，得到局部米制坐标（frame `UBC-MM-LOCAL-2026`，x 东、y 北、z 上）。原点经纬度 −123.2534605, 49.2654843。子午线收敛角 −0.19206°（格网北在真北以西 0.19°，日照计算已换算）；点比例因子 0.9996042（100 m 实地 = 99.96 m 格网，4 cm/100 m，未改正，记录在模型里）。`tools/main_mall/frame.py` 提供正反算，往返误差 < 1 mm（测试）。
2. **基准差**：UBC 以 “WGS84” 发布，LiDAR 是 NAD83(CSRS)；pyproj 对 EPSG:26910 不做基准平移（理论上可有约 1–1.5 m 差）。实测配准：2022 年 9 月前建成的建筑轮廓与 LiDAR 2022 建筑类点高出地面 > 4 m 的范围，在 −3…+3 m 整数平移中 **(0, 0) 重叠最大**（223 029 m² / 轮廓 240 070 m²），因此没有施加平移；亚米级偏差未量化。
3. **Main Mall 轴线**：方向取六块中央草坪并集的最小外接矩形长边（格网方位 151.871°），原点取 Agricultural Road 中心线与它的交点。`u` 沿 Mall 指向 University Blvd，`v` 指向 Chemistry 一侧。
4. **官方 Section 边界**：从 PDF 第 2 页读出三条红色矢量边界，用相似变换配到 GIS 草坪（3 个控制量：首块草坪西端、末块草坪东端、草坪横向中心）。独立检核：Section 3|4 分界与草坪中八边形铺地中心相差 0.29 m；量得长度 54.8 / 76.9·66.1 / 16.8·28.0 m，宽 13.0 m（官方标注 55 / 79·66 / 17·28，13 m；79 m 与图上量得的 76.9 m 不一致，属于官方图自身标注与图形的差异）。边界精度约 1 m。**这是活动场地范围，不是种植边界。**
5. **地面覆盖**：软景、硬景多边形 `make_valid` → 裁到范围 → 坐标取到 1 mm。范围 39 360 m² 中：硬景 14 619、软景 14 123、建筑 10 282、未分类 437 m²；硬/软重叠 11 m²（来源自身）。
6. **候选草坪**：六块中央草坪（OBJECTID 2676, 2649, 2648, 2597, 2538, 2491）减去硬景、建筑、水景，再按 Section 的沿轴界线切开 → 7 块、1827.1 m²（S3 647.5 · S4 882.7 · S5 296.9）。草坪总面积 1871.2 m²，其中 43.8 m² 落在三个 Section 的沿轴范围之外（斜向步道处的尖角），未计入。
7. **建筑高度**：`BLDG_HEIGHT` 是“最高点”，直接挤出会夸大裙房。对 LiDAR 采集前建成、且 LiDAR 最大值与记录高度相符（0.6–1.3 倍）的建筑，在与 Mall 对齐的 0.5 m 网格上把“建筑类点最高值 − 裸地”分成屋面高度区（3.5 m 中值滤波；层差 ≥ 3.5 m、面积 ≥ 120 m²），每区取 60 分位高度。只用建筑类点，所以伸到屋顶上方的树冠不会抬高屋面。范围内 4 栋共 11 个屋面区（Henry Angus 19.0 / 23.0 / 28.7 m，UBC 记录 31.27 m；David Lam 6.6 / 15.5 / 21.5；Chemistry 4.6 / 14.3 / 16.5 / 19.8；Mathematics Annex 9.2）。不满足条件的建筑（如在建的 Sauder Expansion，记录 51.7 m）整体使用 UBC 记录高度并注明。
8. **树木**：位置、树种、树高、冠幅、枝下高来自 UBC 记录。每棵树另存 LiDAR 2022 的两个读数：树干 1.5 m 内的植被最高点，和记录冠幅内的植被最高点（`heightCheck`）。**规则**：记录树高比“整个冠幅内的最高回波”还高出 2 m 且 10 % 以上时，说明冠内没有任何东西达到记录高度，模型改用该 LiDAR 最高值（`calculated`，是该树在采集日的上限），原记录保留在 `evidence.replaces`；反过来 LiDAR 高于记录时原因不唯一（生长，或旁边大树的冠盖在小树上方），保留记录只做标记。范围内 143 棵：记录与 LiDAR 相符 73、**记录偏高改用 LiDAR 22**（最大的几棵红橡记录 30–32 m，2016 与 2022 两次 LiDAR 都只有 19–24 m）、LiDAR 偏高仅标记 37、采集日该处无植被回波 1（`tree.12142`，仍按记录保留）、无记录 10（其中 9 棵由 LiDAR 2022 估计，1 棵未知）。冠幅实测 132，其余用 `0.25 × 树高` 的显示代理并标 `estimated`；落叶/常绿按属名查表（`estimated`）。根区一律 `unknown`。
9. **地形**：LiDAR 2022 地面类点在局部 0.5 m 网格（566 × 628）上逐格取平均；没有地面点的格（建筑下、密冠下）用周围地面格做 TIN 线性插值；加 0.112 m 换到 CGVD2013；以毫米整数存储。等高线 0.25 m（计曲线 1 m）由 σ = 2 m 高斯平滑后的副本生成，仅为图面可读；查询使用未平滑网格。坡度在该表面上以 1 m 步长做 Horn 3×3（3 m 窗口，与此前 1 m 网格时的定义相同）。范围内高程 84.35–92.09 m；沿 Mall 中线从 Agricultural Road 到 University Blvd 上升约 1.9 m。
10. **日照**：见 LAYER_SPEC §4.3。

## 4. 生成的资产

| 文件 | 字节 | 内容 |
|---|---|---|
| `data/main-mall/site.json` | 360 803 | 统一场地模型 |
| `data/main-mall/terrain.bin` | 177 724 | Int16 LE，毫米，283 × 314，行 0 = 南 |
| `data/main-mall/sun.bin` | 472 320 | Uint8，12 个平面（4 日 × 3 假设），240 × 164，单位 0.1 h，255 = 无数据 |
| `data/main-mall/climate.json` | — | 区域气候常年值 |
| `data/main-mall/build_report.json` | — | 构建时的面积、残差、统计 |

同一输入重复构建，`terrain.bin` 与 `sun.bin` 的哈希保持不变（两次构建均为 `3702ed8c22c27abe` / `b253bc0c5f3af340`）。

## 4b. LiDAR 2022 的处理与检核

脚本 `tools/main_mall/lidar2022.py`（laspy，分块读取）：把两个 LAS（共 1.14 亿点，解压后 4.1 GB）裁到 900 × 900 m 的分析范围，得到 4340 万点（54 点/m²），去掉噪声类和 withheld 点，在 0.5 m 网格上写出裸地、最高回波、建筑类最高点、植被类最高点和每格地面点数。产物在 `private-inputs/main-mall/derived/lidar2022/`（不入库），`build_site.py` 读取它们。

| 项目 | 结果 |
|---|---|
| 输入校验 | `481000_5456000.zip` sha256 `bd0a11ca…e806fc`（1 063 980 619 字节）；`481000_5457000.zip` sha256 `d6742cc4…836629`（1 194 233 835 字节） |
| 分类点数（分析范围内） | 地面 10.64 M · 低植被 0.81 M · 高植被 16.36 M · 建筑 10.47 M · 未分类 5.12 M |
| 高程基准换算 | H(CGVD2013) = H(CGVD28) + **0.112 m**：在场地原点读 NRCan 的两个大地水准面格网（cdn.proj.org），N(HT2_2010v70) − N(CGG2013a) = −18.9368 − (−19.0493)。HT2 的另两个历元给出 0.119 / 0.124 m。发布方写的是区域实现 CGVD28GVRD，它与全国 CGVD28 的差没有随数据公布 |
| 换算的独立检核 | 与 HRDEM 2016（本身就是 CGVD2013）逐格相减，范围内**硬质铺装**上中位差 **−0.005 m**（5–95 分位 −0.057…+0.092，14 597 格）。铺装六年间不会整体升降，所以换算在厘米级是对的 |
| 候选草坪 | 2022 − 2016 中位 −0.023 m（5–95 分位 −0.051…+0.004）；**100 %** 的 0.5 m 格有地面回波，草坪上没有插值地面 |
| 其余地面 | 有地面回波的格：硬景 92.3 %、软景 83.8 %（缺的在树冠和灌木下，95 % 的缺口距最近地面点 ≤ 3.2 m）、整个范围 68.0 %（其余主要是建筑） |
| 瓦片未覆盖 | 分析范围最东 10 m（E ≥ 482000，9000 个 1 m 格）用 HRDEM 2016 补；距场地 440 m，只影响那里的遮挡物底标高 |

**评估过但没有采用的资料：课程提供的 Rhino 底图。** 用户提供的一份 UBC 校园 Rhino 底图（二维，米制，UTM 10N）含一层“0.5 m contours”。检查结果：18 168 条线全部在 z = 0，没有名称或属性记录高程，文件本身读不出每条线的高度；与 LiDAR 2022 相比只有 26 % 的顶点落在某条 0.5 m 等高线的 5 cm 以内，不能确认同源；建筑是无高度的平面填充。因此没有进入模型。它内嵌的 2022 年正射影像（约 0.62 m/像素）用来目视核对了草坪、斜向步道、喷泉与树列的位置，吻合。该文件是课程资料，留在本地，不入库。

## 5. 没有提交到仓库的内容

`private-inputs/`（UBC 开放数据克隆、官方 PDF、HRDEM 裁片、LiDAR 2022 的两个瓦片及其 0.5 m 栅格、探索脚本）、课程提供的 Rhino 底图、三张用户批准的视觉参考截图、课程 PDF《Generative Planting at Scale》、`.venv/`。`site.json` 中不含这些文件的名称或内容（测试 `test_no_private_material_in_the_published_data`）。

第三方代码：`vendor/three`（three.js r186，MIT，含 `LICENSE`）。Hairline（MIT）只阅读未复制代码，见 HAIRLINE_ADAPTATION.md。
