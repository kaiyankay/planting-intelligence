# 数据来源清单 · Neville Scarfe Building Courtyard, UBC

2026-12-25 · 对应模型 `data/scarfe/site.json`（site-model 0.2.0，数据版本 0.1.0，**provisional**）

这份场地模型全部由公开数据计算得到，没有任何现场测量。模型里每个数值都带有证据状态：`source`（来自公开数据）、`calculated`（由程序从公开数据算出）、`estimated`（估算）、`unknown`（没有资料，不填值）。没有资料的地方保持未知，不用假设的尺寸或地形补齐。

原始下载文件在 `private-inputs/scarfe/raw/`（已 gitignore，不进仓库），提交的只有派生数据。

## 1. 这个“庭院”指哪一块地

没有任何 UBC 公开来源把 Scarfe 的某个空间称为 courtyard，也没有官方范围线。本模型的范围是**本项目自己定义的研究范围**：

- 规则：Neville Scarfe Building（`BLDG_UID` VBL10095）建筑轮廓的最大凹口（凸包减去轮廓，625.6 m²），再并入至少一半面积落在凹口内的软景地块，使草坪和种植床不被一条画出来的线切开。结果 656.9 m²。
- 位置：教育图书馆翼与中央楼之间、向南开口的花园，内有 UBC GIS 记录的 “Neville Scarfe Stream”（观赏水景，VWF10013）。
- 把它认作“Scarfe 庭院”是推断：依据是 UBC Graduate Studies 2025-01 的一篇博客（“建筑里藏着一个有小溪的小花园，朝向教育图书馆”）加上 UBC 地理数据。**需要现场确认。**

## 2. 已使用的来源（真实数据）

| id | 内容 | 入口 | 版本 | 许可 | 采集年代 | 在模型中的用法 |
|---|---|---|---|---|---|---|
| `ubc-landscape` | 软景（Lawn / PlantingBed）与硬景多边形 | [UBCGeodata · ubcv/landscape](https://github.com/UBCGeodata/ubc-geospatial-opendata/tree/master/ubcv/landscape) | commit `885732d3` | ODC PDDL 1.0 | 2020 年航测编绘，2021 更新，编辑至 2026 | 软景 26 块、硬景 3 块；可种植范围 7 块共 398.2 m² |
| `ubc-trees` | 校园树木点（位置、树种、树高、冠幅、胸径） | 同上 | 同一 commit | ODC PDDL 1.0 | 位置 2019–2025，测量多为 2019–2020 | 现状树 102 株（范围及周边） |
| `ubc-buildings` | 建筑与子建筑轮廓、`BLDG_HEIGHT` | [ubcv/locations](https://github.com/UBCGeodata/ubc-geospatial-opendata/tree/master/ubcv/locations) | 同一 commit | ODC PDDL 1.0 | 持续更新 | 建筑体量、遮阴计算、范围规则的基准 |
| `ubc-entrances` | 建筑出入口点 | 同上 | 同一 commit | ODC PDDL 1.0 | — | 出入口位置 |
| `ubc-waterfeatures` | 水景多边形 | ubcv/landscape | 同一 commit | ODC PDDL 1.0 | — | 固定要素（溪流、雨水池） |
| `ubc-bollards` | 护柱点 | ubcv/transportation | 同一 commit | ODC PDDL 1.0 | 2018–2020 | 固定要素 |
| `hrdem-2016` | HRDEM 1 m DTM 与 DSM，BC-Lower_Mainland_2016 | [NRCan STAC item](https://datacube.services.geo.ca/stac/api/collections/hrdem-lidar/items/BC-Lower_Mainland_2016-1m) | LiDAR 2016-09-12 | Open Government Licence – Canada 2.0 | 2016 | 地形（1 m 格网）、屋顶与树冠高度、日照遮挡计算 |
| `eccc-normals-1981-2010` | 气候常年值，VANCOUVER INT'L A | [MSC GeoMet API](https://api.weather.gc.ca/collections/climate-normals/items?CLIMATE_IDENTIFIER=1108447) | 取自 Main Mall 模型 | Open Government Licence – Canada | 1981–2010 | 区域气候背景（站点距场地约 9 km，不是微气候） |

配准检查：把 2016 年测量前已建成的 UBC 建筑轮廓与 LiDAR 中高于地面 4 m 的像元叠合，在 ±3 m 的整米偏移里最佳偏移为 (0, 0)，说明两套数据对得上。

## 3. 计算得到的数据

| 内容 | 方法 | 注意 |
|---|---|---|
| 研究范围 | 第 1 节的规则 | provisional |
| 场地轴线 | 建筑轮廓最小外接矩形的长边（方位 151.98°），原点取范围中心的整米点 | 只决定平面朝向与格点方向 |
| 可种植范围 | 范围内的软景地块，扣除硬景、建筑和水景 | 有两块软景与一块硬景记录重叠 50.5 m²，两者必有一个过时；保留为可种植，需现场确认 |
| 坡度、坡向 | 1 m 地形上的 Horn 3×3 差分 | 离墙 2 m 以内受屋顶下插值影响，视为未知 |
| 潜在直射日照 | 四个节气日，建筑与树冠遮挡（三种树冠情形） | 是“潜在日照时数”，不是实测光照；树冠高度来自 2016 年 |

## 4. 未能使用的来源

| 来源 | 状态 | 影响 |
|---|---|---|
| City of Vancouver LiDAR 2022（瓦片 `481000_5456000`，约 49 点/m²） | 数据门户对脚本下载返回 HTTP 403。记录了这一点，没有绕过。 | 地形只能用 2016 年 1 m 数据，分辨不了台阶、挡墙、花池和铺装标高。手动在浏览器下载该瓦片后可以重建。 |
| 土壤（水分、pH、质地、土深、排水） | 没有任何实测或调查资料 | 土壤图层全部 `unknown`。结果是方案里每一株植物的“适配”都显示为未知，而不是通过。 |
| 种植床内现有的灌木、多年生和地被 | UBC 只清查乔木 | 床内现状未知 |
| 立面的窗、门、室内用途 | GIS 只有出入口点 | 未建模 |
| 家具、照明、艺术品、标识的位置 | 没有图层 | 未建模 |
| 植物耐寒区 | 来源互相矛盾，官方查询未能访问 | 没有写入模型（见第 6 节） |
| 植物价格 | 没有找到按树种、按规格、地址稳定的 BC 价格表 | 知识库没有价格记录，造价显示为 Unknown |

## 5. 需要现场核实的事项

模型里的 `site.toVerify`（Site Setup 面板会显示）：

1. **研究范围**：由建筑轮廓计算得到，不是官方范围。
2. **范围内没有景观记录的地面**：北侧种植床之间一条蜿蜒的带状地、草坪里一块圆形地，表面类型未知。
3. **现状树**：UBC 记录多为 2019 年测量；之后的移除、新植和生长不在模型里。
4. **床内灌木、多年生与地被**：未知。
5. **地形**：2016 年 1 m 数据，台阶、挡墙、花池、铺装标高分辨不出。
6. **土壤、排水、灌溉、地下管线、屋面排水口**：未知，没有做任何假设。
7. **朝向庭院的窗、门和房间用途**：未知。
8. **家具、照明、艺术品、标识**：未知。

另外，资料检索中发现但没有进入模型的几件事，也需要现场确认：

- **溪流是否有水。** 三个来源说法不一：2025-01 的博客称 stream，2025-05 的一条评论称 dry stream bed，GIS 属性为 `Active`。
- **1987 年儿童花园的遗存。** 有来源提到蓝莓灌木、雕刻、铺石、老式水泵，以及一件名为 “Raven Brings the Light” 的雕刻壁画在“Scarfe 后面的花园”。具体位置都没有记录。
- **各翼的层数与高度。** GIS 只有整栋的最高点 21.13 m。

## 6. 资料检索记录（未经核实，不是模型数据）

下面这些来自公开网页检索，是背景参考。它们没有被写进场地模型，引用前应再核对原文。

**空间与历史**

- UBC Graduate Studies 博客（Marie Erikson，2025-01-10）：沿 Main Mall 向东南，过 Scarfe 后右转，建筑内有一个带小溪的小花园。<https://www.grad.ubc.ca/campus-commmunity/blog/explore-restore-four-walks-discover-ubcs-hidden-gems-support-your-wellbeing>
- UBC Outdoor Classroom 历史页：Neville Scarfe Children's Garden 建于 1987 年，约三年后因抗震改造和图书馆加建而被取代。页面没有给出位置。<https://blogs.ubc.ca/outdoorclassroom/history/>
- First Nations House of Learning（2025-05-27）：“Raven Brings the Light” 壁画在 Scarfe 后面的花园。<https://fnhl.ubc.ca/2025/05/27/raven-brings-the-light/>
- Orchard Garden 博客评论（2025-05-30）：儿童花园的部分遗存仍在，溪床是干的。<https://theorchardgarden.blogspot.com/2025/05/elements-of-nature-as-basis-for-play-is.html>
- 建筑：1962 年建成，1965 年加建，1995–96 年加建教育图书馆翼并做抗震加固（UBC Archives 建筑记录、UBC Reports 1996-11-14）。

**照片（只记录出处，没有下载或放进仓库）**

| 页面 | 作者 | 日期 | 许可 |
|---|---|---|---|
| <https://commons.wikimedia.org/wiki/File:ScarfeGarden.JPG> | User:Gaijin Ninja | 2012-05-24 | CC0 1.0（图内嵌的 GPS 指向市中心，是错的） |
| <https://commons.wikimedia.org/wiki/File:Neville_Scarfe.jpg> | Flahool | 2011-11-29 | CC BY-SA 3.0 |
| <https://commons.wikimedia.org/wiki/File:Biological_Science_Road_UBC.jpg> | Xicotencatl | 2013-07-27 | CC BY-SA 3.0 |
| UBC Archives 照片（open.library.ubc.ca，1962–1987 多张） | 各异 | — | 仅供研究参考，发表需 UBC Archives 许可 |

本阶段没有现场照片。场地照片需要现场拍摄后补入。

**耐寒区（来源矛盾，未写入模型）**

- UBC “Plants in the Landscape” 工具页：温哥华为 8a（称依据 NRCan 2024 更新）。<https://blogs.ubc.ca/plantingdesignlandscape/learn/conditions-for-planting/vancouver-region/>
- Cottage Life（2026-04-12）：按更新后的 1991–2020 加拿大图为 9a。
- NRCan 官方查询（planthardiness.gc.ca）三次未能访问，没有核到官方值。

**植物价格（没有可靠来源）**

- BCLNA：没有找到价格调查或价格表。
- NALT Native Plant Nursery（Nanaimo）零售清单：只有按盆径的价格区间，不分树种，文件地址每几周更换。
- UBC Technical Guidelines 32 93 00 Plants（2025-11 修订）：没有价格，但有可用的设计规定（木本植物按成年冠幅退离路缘、窗前不种乔木、距铺装 60 cm 内的乔木设 45 cm 根障等）。<https://www.technicalguidelines.ubc.ca/guidelines/329300-Plants_UBCV.pdf>

## 7. 假设的任务书

`data/scarfe/brief.json` 是为这次研究写的 **Hypothetical brief**，没有询问任何委托方，不代表 UBC、教育学院或任何人的意见。从它生成的每一条空间条件都以 `assumption` 记录，来源写明 “Hypothetical brief (hypothetical: not a client's words)”，在 02 Spatial Planning 里可以逐条修改或删除。任务书里“灌溉计划”一项只描述任务书的打算，不代表土壤水分：土壤水分仍然是未知。

## 8. 重建方法

```
.venv/bin/python tools/site/fetch_sources.py tools/site/sites/ubc-scarfe-courtyard.json   # 下载 → private-inputs/scarfe/raw
.venv/bin/python tools/site/build_site.py tools/site/sites/ubc-scarfe-courtyard.json      # → data/scarfe/
```

两个脚本读同一份场地定义（`tools/site/sites/*.json`）。换一个场地只需要再写一份定义，不需要改脚本。构建记录在 `data/scarfe/build_report.json`。
