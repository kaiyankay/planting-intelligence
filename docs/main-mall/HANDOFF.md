# 交接 · Phase 01 — UBC Main Mall Sections 3–5 环境场地模型

2026-11-28 · 仓库 `kaiyankay/Generative-Planting-Dev` · 分支 `feature/main-mall-phase01`（`main` 未改动）· **Phase 01 稳定版：标签 `phase-01-stable-r2`**（`phase-01-stable` 是同一轮的前一次提交，缺少小窗口下的图例版式修正）

最后一轮是视觉收尾（Plan 默认方向、Planting focus、分级的分析图、显示范围），做了什么、前后对比和核对结论见 [VISUAL_QA.md §4](VISUAL_QA.md)。那一轮没有改数据和查询模块。

## 1. 交付了什么

一个真实尺度、可旋转、可分层、可查询的 Main Mall Sections 3–5 现状模型：

- **数据**：`data/main-mall/site.json` + `terrain.bin` + `sun.bin` + `climate.json`，由 `tools/main_mall/` 的脚本从 UBC 开放数据、官方场地图、City of Vancouver LiDAR 2022（地形与高度）和 NRCan HRDEM 2016（检核）生成，可重跑。LiDAR 2022 的两个瓦片要由人下载（见 SOURCE_MANIFEST §4b）；没有它们时构建退回 2016 年 1 m 数据并在模型里写明。
- **查询模块**：`src/site/model.js`（无 DOM、无渲染）：`querySiteAt`、`sampleZ`、`slopeAt`、`sunHours`、`proximityAt`、`getDesignExtent`、`summarize`、`profile`、override。
- **三个视图，一份模型**：Axo（默认）与 Plan 是同一个 WebGL 场景的两种相机；Section 是从同一模型沿剖切线生成的 SVG。
- **界面**：视图切换、一个可折叠的 Layers 面板（Base / Environment，含显示强调与分析显示范围）、选中才出现的 Inspector、底部的 Plantable area 条、角落读数、指北针与 Plan 方向切换、分级图例。
- **分析图画法**：`src/site/analysis.js`（分级、显示栅格、等值线），只影响画面。
- **验收材料**：`docs/main-mall/qa/` 下的真实截图、A/B 试验、修改前后对比、三套测试的结果文件。

没有做的（按任务书留给后续阶段）：环境 Cell 分类、Planting Bed 绘制与 Overlay、数据库、LLM、Planting Mix、任何新植物。

## 2. 运行

```
python3 -I tools/serve.py --port 8801          # 只用标准库；打开 http://127.0.0.1:8801/
```
- 入口 `index.html`，默认场地即 Main Mall（`?data=` 可换数据目录）。
- 旧原型：`http://127.0.0.1:8801/legacy/generative-planting/`（Detroit、Knowledge，只读快照）。
- A/B 试验页：`/trials/linework/`；模型测试页：`/tests/site-tests.html`。
- 操作：左键拖动旋转（Plan 中为平移）、右键拖动平移、滚轮缩放；点草坪 = 选这一块并查询该点，Shift 点击 = 加减；点树或建筑 = 看它的记录；`1 / 2 / 3` 切视图，`F` 取景，`R` 复位，`L` 图层，`Esc` 关闭。Section 视图里拖动 A / A′。
- 每个画面状态都在 URL 里，可直接分享或截图复现。

重建数据与跑测试需要 Python 3.13 虚拟环境（见 SOURCE_MANIFEST §3）。本机没有 Node，也不需要。

## 3. 图层覆盖率与证据状态

| 内容 | 状态 | 说明 |
|---|---|---|
| Section 3–5 官方范围 | 已核实（source） | PDF 矢量边界配到 GIS，检核残差 0.29 m；量得 54.8 / 76.9·66.1 / 16.8·28.0 × 13.0 m |
| 草坪、种植池、铺装、步道 | 已核实（source） | UBC 航测编绘 2020–21；范围内 91 + 16 个多边形 |
| 候选草坪 7 块，1827.1 m² | 计算 | 草坪减已知障碍；不是施工许可 |
| 建筑轮廓 | 已核实（source） | 4 栋在范围内 |
| 建筑高度 / 屋面体块 | 计算（LiDAR 2022，建筑类点）或 UBC 记录 | 11 个屋面区；精度约 0.5 m，分区边界约 0.5 m |
| 树木位置、树种 | 实测（GPS，米级） | 143 棵，全部有树种 |
| 树高 | 实测 111 · 计算 22 · 估计 9 · 未知 1 | 22 棵的记录被 LiDAR 否定（冠幅内没有任何回波达到记录高度，差 2–13 m），改用 LiDAR 2022 最高点，原记录保留；9 棵无记录的由 LiDAR 2022 估计，可能读到邻树；另有 37 棵 LiDAR 高于记录，只标记不改 |
| 冠幅 | 实测 132 · 代理 10 · 未知 1 | 代理 = 0.25 × 树高，只用于显示，已标注 |
| 落叶 / 常绿 | 估计 | 按属名查表 |
| 喷泉、水景、护柱 | 已核实（source） | 喷泉只有平面 |
| 消防栓 3、电源点 12 | 来源为图面符号 | 位置 ±3.5 m |
| 高程 | 已核实（source） | City of Vancouver LiDAR 2022，0.5 m；范围内 84.3–92.1 m；沿 Mall 上升约 1.9 m。与 2016 年数据在铺装上中位差 −0.005 m；候选草坪 100 % 有地面回波 |
| 坡度、坡向 | 计算 | 0.5 m 地形上的 3 m 窗口；建筑下不给值 |
| 日照（4 日 × 3 假设） | 计算 | 晴空几何；候选草坪夏至均值 5.3 h（1.0–10.3） |
| 距离（路、建筑、树干、冠缘、固定设施、水景） | 计算 | 精确矢量距离 |
| 区域气候 | 来源（区域尺度） | 机场站 1981–2010，距 9.4 km、低 86 m |
| **土壤水分、pH、质地、土深、排水、压实** | **未知** | 覆盖率 0 %，返回 `null` |
| **根区、灌溉、地下管线** | **未知** | 未建模 |

## 4. 实际存在的缺口

1. **地形与高度数据是 2022 年 9 月 9 日的。** 此后的整地、树木生长、新植或移除不在模型里；在建建筑仍用 UBC 记录高度。高程基准换算（+0.112 m）与 2016 年数据核对到厘米级，但发布方的区域基准（CGVD28GVRD）与全国 CGVD28 的差没有公开数值。
2. **土壤全未知。** 课件第 71 页的 Water / pH / Shade 三项叠加，现在只有 Shade 有数。
3. **日照没有实地校核**，树冠只有“不透明 / 不存在”两种状态。
4. **建筑屋面分区**来自 0.5 m 栅格，转角仍可能有半米级折线；`BLDG_HEIGHT` 与 LiDAR 主屋面相差 2–7 m（最高点 vs 主体）。**树高**：UBC 记录与 LiDAR 的不一致很普遍（范围内 143 棵中 59 棵相差超过容差），目前只在 LiDAR 能证伪记录时改值，其余保留记录。
5. **基准**：UBC 数据与 LiDAR 之间未施加平面基准平移，整数米级检核为零偏移，亚米级未量化。
6. **界面**：没有 override 的输入界面（只有 API）；没有图层爆炸视图；没有打印 / 矢量导出；触摸手势未实测；只在 Chrome 中测试。Axo 里的分析标注不参与遮挡。
7. **没有做的三件事**（核对结果见 VISUAL_QA §4.8）：Rhino 底图没有整合；两侧橡树下的草带没有纳入候选范围；没有 Existing / Future 两套遮阴情景。
7. **Proximity 图层首次打开约 1–2 s**（现算栅格）。
8. **树的画法**比用户参考图简单（树干一条线，冠内只有少量弧线）。
9. **Hairline 的 build / validate / look 脚本没有运行**（无 Node），也没有做独立 figure。
10. **旧项目**以只读快照放在 `legacy/`，与新场地模型**没有集成**：Knowledge 还读不到 Main Mall 的条件。

## 5. Phase 02 的接口（Environmental Classification / Bed Overlay）

下一阶段不需要重新建模，直接使用：

```js
import { SiteModel } from './src/site/model.js';
const site = await SiteModel.load('data/main-mall/');

site.querySiteAt(x, y, { day: 'summer-solstice', variant: 'seasonal' });   // 任意点的全部条件 + 候选状态
site.getDesignExtent(['section.4']);                                        // 工作范围：几何、面积、bbox
site.summarize(['cp.mm.04'], { day: 'winter-solstice' });                   // 面积加权统计 + 未知比例
site.field('sunExposure', { day, variant });                                // 1 m 栅格（Mall 对齐），NaN = 无数据
site.field('slope'); site.field('elevation'); site.field('proximity', { target: 'treeCrown' });
site.addOverride({ layer: 'soilPH', extentIds: ['cp.mm.04'], value: 6.2, evidence: { status: 'measured', date: '…', method: '…' } });
```

建议的落点（都还不存在，`futureLayers` 中为 `null`）：
- `environmentalCells`：在 `field()` 的栅格或候选块内的更细栅格上分类；每个 cell 记录所用的 `versions`（geometry / terrain / sun），以便数据更新后知道哪些分类过期。
- `plantingBeds`：人画的多边形，可跨候选块、跨环境类别；用 `summarize(polygon)` 直接取条件。
- `bedEnvironmentOverlay`：beds ∩ cells，按真实相交几何计算；只在 `designExtent` 与候选掩膜内。
- 分类规则在土壤未知时应输出“无法判定”的类别，而不是默认适宜。

Python 侧若要批处理，`site.json` 的结构与二进制格式在 LAYER_SPEC §2–§5 与 `site.json` 的 `terrain.grid`、`environment.sunExposure.storage` 里写明，可直接用 numpy 读取。

## 6. 文件地图

```
index.html                      应用入口（Main Mall 为默认场地）
src/site/model.js               数据与查询（契约的实现）
src/site/scene.js               线稿渲染（Three.js，正交相机，按需渲染）
src/site/sectionview.js         剖面（SVG）
src/site/trees.js               树冠体块（3D 与剖面共用）
src/site/style.js               线宽、颜色、色阶、图层表
src/site/app.js, app.css        界面外壳与 URL 状态
src/lib/geom.js                 几何谓词（迁移自旧仓库）
data/main-mall/                 统一模型与派生资产
tools/main_mall/                fetch_sources / fetch_climate / build_site / sun / frame / diagnostics / shots / trial_shots / e2e / run_browser_tests / tests/
tools/lib/cdp.py, tools/serve.py 浏览器驱动（迁移并扩展）、预览服务器
tests/site-tests.{html,js}      模型查询测试
trials/linework/                A/B 线稿试验
legacy/generative-planting/     旧原型只读快照（Detroit、Knowledge）
docs/main-mall/                 本目录：SOURCE_MANIFEST、LAYER_SPEC、SLIDES_TO_MODEL、HAIRLINE_ADAPTATION、VISUAL_QA、TEST_REPORT、HANDOFF、qa/
vendor/three/                   three.js r186（MIT）
private-inputs/, .venv/         不入库
```

## 7. 需要你决定的事

1. 树高取值规则是否接受：记录被 LiDAR 证伪时改用 LiDAR（22 棵，主要是最大的红橡，30–32 m → 19–24 m），其余保留记录。它使 Section 3 候选草坪的夏至日照均值从 5.1 h 变为 5.6 h。如果你更信任现场记录，可在 `build_site.py` 的树木一节关掉这条规则。
2. 候选范围是否扩大到两侧橡树下的草带（目前只取官方 Section 内的六块中央草坪；改 `build_site.py` 中的选择条件即可）。
3. 有叶期假设（05-01 … 10-15）是否合适；是否需要其他代表日。
4. 在建的 Sauder Expansion 是否按记录高度 51.7 m 计入遮阴（目前计入）。
5. 是否合并到 `main`。公开的 Development Preview 已部署在 GitHub Pages（分支 `gh-pages`，https://kaiyankay.github.io/Generative-Planting-Dev/ ），内容取自开发分支的某一次提交，`preview.json` 写明是哪一次；推送后运行 `tools/deploy_preview.sh` 更新。它不经过 `main`。
