# 视觉试验与截图验收（Gate B）

2026-11-28。所有图片都是真实浏览器画面（headless Chrome，ANGLE Metal，Intel Iris Plus 650；设备像素比 2，入库前缩到 2160 px 宽并转 256 色），由 `tools/main_mall/shots.py`、`trial_shots.py`、`e2e.py` 生成，可重跑。没有使用任何图像生成工具。

用户批准的三张视觉参考（`private-references/01–03`）已逐张打开对照；它们是方向，不是 Main Mall 的几何资料，**没有提交到仓库**，下文只用文字描述。

## 1. A / B 试验：同一段真实场地、同一相机

裁片（Mall 轴坐标）：u 58–150 m、v −46…+46 m，包含草坪 03b / 04 / 05、两条斜向步道、Henry Angus 与 Chemistry 的临街面、十余棵红橡和三棵针叶树。页面 `trials/linework/index.html`。

| | A · WebGL | B · SVG 矢量 |
|---|---|---|
| 做法 | Three.js 正交相机，不透明白面，特征边做深度测试，树冠为体积 | 同一模型、同一相机逐面投影成 SVG，按深度从远到近绘制（画家算法） |
| 隐藏线 | 逐像素正确 | 长墙与树交错处顺序出错；建筑内部的墙会“透”出来（见 `qa/gateB-after-ab-default.png` 右半） |
| 旋转（两轮各两个视角的中位数） | 0.3–1.2 ms / 帧，画的是全场（38.7 万三角形，27 次绘制调用） | 每次旋转要重排并重建 523 个节点：5–20 ms，而且只画了裁片内的对象 |
| 线条 | 屏幕像素线宽，放大后仍是细线 | 真矢量，可直接导出打印 |
| 树 | 冠下可见地面（Veil），轮廓随视角正确 | 平面椭圆叠加，轮廓干净，但遮挡靠排序 |

**结论**：交互模型（Axo 与 Plan）用 A。B 的优点留给 Section：剖面本来就是二维图，用 SVG 画（`src/site/sectionview.js`），线条清晰、可导出。B 中“先描边后填充、只留整冠外轮廓”的树冠画法反过来改进了 A（见下）。试验页保留作为证据，不进入应用。

截图：`qa/gateB-before-ab-default.png`、`gateB-before-ab-rotated.png`（修改前），`qa/gateB-after-ab-default.png`、`gateB-after-ab-rotated.png`（修改后）；计时在同名 `.json`。

## 2. 对照参考图逐项检查，及一轮修改

| 对照项（参考图中的样子） | 修改前（`qa/before/`） | 修改 | 修改后（`qa/`） |
|---|---|---|---|
| 树冠：云朵状外轮廓、淡灰绿、不抢地面（参考 02） | 每个冠瓣都描边，冠内满是重叠弧线；填充 62 % 把冠下的草坪和步道盖住 | 轮廓的深度后移约一个冠瓣半径，只剩整棵树冠的外轮廓；填充降到 50 %（Plan 26 %）；轮廓线略加深 | `axo-detail.png`、`axo-default.png`：冠下的草坪板块和斜向步道可读 |
| 建筑：白模、细线、不抢眼（参考 01、02） | 屋顶边 1.25 px `#5E635B`，建筑是画面里最重的东西 | 屋顶边 1.1 px `#646960`，墙角 0.8 px `#858A81` | `axo-default.png` |
| 针叶树在平面里要有轮廓 | Plan 中锥形树只有一团无边的浅色 | 锥体底缘法线改为径向，俯视时也有轮廓 | `plan.png`、`plan-detail.png` |
| 全场构图完整（参考 02 的对角线构图与比例尺） | 20 m 比例尺落在画面外 | 取景时把比例尺算进去 | `axo-default.png` |
| 剖面：地面线、树、建筑清楚（参考 03 的 Section 小图） | 背景建筑的立面矩形画到了地面以下；地面线穿过被剖建筑；“m CGVD2013”与 A 重叠 | 地面线以下加白色遮罩；建筑下方的地面改为虚线（那里的裸地模型是插值）；标注挪位；投影深度 30 → 45 m | `section-cross.png`、`section-long.png` |
| Section 模式的平面条带太小 | 北朝上时场地只占一小块 | Section 模式里平面改为沿 Mall 横放（指北针随之转动）；Plan 模式仍北朝上，点指北针可切换 | `section-cross.png` |

修改前后成对的图：`before/axo-default.png` ↔ `axo-default.png`，`before/axo-detail.png` ↔ `axo-detail.png`，`before/plan.png` ↔ `plan.png`，`before/section-cross.png` ↔ `section-cross.png`。

对照后**仍与参考有差距**的地方：
- 参考 01 左上的树有枝干线描；这里的树干是一条线，冠面只有 2–3 条弧线（放大后才出现）。
- 参考 02 的行道树整齐等大；真实的红橡冠幅 5–14 m 不等，北侧一排明显更大，画面因此不如草图规整。这是数据如此。
- 建筑屋面分区的内部边界来自 0.5 m LiDAR 栅格，个别转角仍有半米级的折线，不是测绘级轮廓。
- 喷泉只有平面轮廓，没有池壁高度。

## 3. 地形换成 LiDAR 2022（0.5 m）前后

同一相机、同一图层设置；`qa/lidar2016/` 里是换之前的画面（HRDEM 2016，1 m）。视觉规则没有改，变化全部来自数据。

| 成对的图 | 看得到的变化 |
|---|---|
| `lidar2016/terrain-alone.png` ↔ `terrain-alone.png` | 喷泉下沉的水池、建筑前的坡道和台阶带成形；2016 年数据里建筑下方的几个鼓包（生产方插值）不见了 |
| `lidar2016/env-slope.png` ↔ `env-slope.png` | 坡度图出现草坪边缘、喷泉池壁、台阶这些真实的线状陡变；墙脚的宽红带收窄 |
| `lidar2016/section-long.png` ↔ `section-long.png` | 地面线细节更多，总升高仍约 1.9 m |
| `lidar2016/env-sun-summer.png` ↔ `env-sun-summer.png` | Section 3 的草坪略亮（最大的红橡按 LiDAR 从 30 m 以上降到 19–24 m） |
| `lidar2016/axo-default.png` ↔ `axo-default.png` | 屋面分区边界更直；David Lam 由 4 个高度区并为 3 个；大橡树变矮 |

## 4. 最终视觉收尾（Final Visual Addendum，2026-11-28）

依据：`Phase01_Final_Visual_Addendum` 包里的 `VISUAL_GUIDE.html`（18 张示意图，逐张看过）、10 张用户提供的现状截图和 `AGENT_INSTRUCTIONS.md`。示意图只当绘图方向，没有任何一张被复制进产品；它们和现状截图都留在本地，**没有提交**。本轮没有改动 `data/` 下任何文件，也没有改 `src/site/model.js`（查询模块），改的是画法。

### 4.1 先查清楚为什么之前的分析图是糊的

| 原因 | 位置 | 处理 |
|---|---|---|
| 1–2 m 的数值栅格被双线性放大 8–17 倍后直接上色 | `scene.setOverlay` 的 `field` 分支 | 改为“先插值、再按数值分级”，逐像素写入叠加层；级界是硬边 |
| 连续色带没有区间，图例只有两端数字 | `RAMPS` + 图例 | 每层有写明上下限的分级，图例从同一份分级定义生成 |
| 距离用 2 m 栅格显示 | `model.field('proximity')` | 显示改用 0.25 m 栅格（见 4.4）；原 2 m 栅格和精确查询保留不动 |
| 叠加层 85 % 透明度压在草坪、铺装填色上，颜色被底色带偏 | 地面纹理 | 开启分析层时底图换成近白的参照色，线稿减淡 |
| 等值线画在纹理里，缩小后被 mipmap 抹平 | 叠加层纹理 | 等高线、距离等值线、目标轮廓改为三维线对象，和其他线稿一样按屏幕像素定宽 |
| “单独显示”时没有任何空间参照 | `solo` | 默认保留减淡的场地线稿；“show alone”才是纯数据 |

### 4.2 逐项做了什么

| # | 要求 | 实现 | 证据 |
|---|---|---|---|
| 1 | Plan 默认沿 Mall 横放 | `planNorth` 默认改为 `false`；指北针右侧有可见的 “Mall aligned / North up” 切换；只转相机；`north=up` 写入地址 | `final/plan.png`、`final/plan-north-up.png`；e2e 17、18 |
| 2 | Axo 突出 Plantable Area | 新的显示强调 `focus=planting`（默认）：候选区填色加深、边线加粗，建筑线与现状树减淡；Layers 面板里可切回 “Existing site”（原画法）。候选几何没有动 | `final/axo.png`、`final/axo-selected.png`、`e2e/focus-existing-site.png`；e2e 22 |
| 3 | 分析图保留场地参照 | 开启任一环境层时切到 `analysis` 主题：线稿减淡、树冠只留轮廓、候选边界加深；“show alone” 隐藏全部场地图层 | `final/*`、`final/alone-*.png`；e2e 15 |
| 4 | Elevation | 0.5 m 等高线（整米加粗并标注）、候选块中心的标高点、0.5 m 浅分级；可切 “continuous” | `final/elevation.png`、`final/axo-elevation.png`；e2e 21 |
| 5 | Slope | 7 级，图例写百分比；建筑边缘高值的结论见 4.5 | `final/slope.png`、`final/scope-site.png` |
| 6 | Sun exposure | 7 级小时数；“0 h” 与 “no value · under a building” 是两个图例项；日期与树冠假设切换保留；图例写明是全天累计，不是某一时刻的阴影 | `final/sun.png`、`final/sun-winter.png`；e2e 20 |
| 7 | Proximity | 六个目标分开（新增 Water features）；真实目标轮廓 + 距离带 + 等值线；目标内 0 m 是单独一级 | `final/prox-*.png` |
| 8 | Soil | 细斜线 + “UNKNOWN” 标注；没有填任何值；override 的显示方式未变 | `final/soil-*.png` |
| 9 | Analysis scope | Site / Plantable（默认）/ Selected，在 Layers 面板的 “Show in”；图例第一行写当前范围和面积；Selected 为空时回退并提示 | `final/scope-*.png`；e2e 19 |
| 10 | Section | 没有改 | `section-*.png` 与此前一致 |

多图层同时开启时不混色：最后勾选的数值层填色，其余数值层只画级界线（各自一种线色），图例里写明并可一键换成填色；土壤层是斜线，可以叠在任何填色上（`final/multi.png`，e2e 14）。

### 4.3 分级是怎么定的

分级是**绘图分级**，根据本场地实际数值分布取整得到，不是生态阈值，也不是 Phase 02 的分类。分布由真实数据统计（0.5–1 m 采样），脚本 `tools/main_mall/value_distributions.py`，输出在 `qa/value_distributions.txt`。

| 图层 | 级界 | 依据（本场地实际数值） |
|---|---|---|
| Elevation | 每 0.5 m 一级，84.0–92.5 m | 范围内 84.35–92.09 m；候选草坪 89.43–91.43 m |
| Slope | 1 · 2 · 3 · 5 · 8 · 12 % | 候选草坪 10/25/50/75/90 分位 = 1.1 / 1.7 / 2.5 / 3.5 / 4.6 %，最大 8 %；全场 90 分位 11.6 %，95 分位 18.7 % |
| Sun exposure | 0 h；2 · 4 · 6 · 8 · 10 h | 四个代表日用同一套级界，便于跨日期比较。夏至候选草坪 1.0–10.3 h，冬至 2.7–5.7 h |
| 到步道 | 0（在铺装上）；1 · 2 · 3 · 5 · 10 m | 候选草坪 0–6.4 m，中位 2.3 m |
| 到建筑 | 0（建筑轮廓内）；5 · 10 · 15 · 20 · 25 · 30 · 35 m | 候选草坪 20.3–38.9 m |
| 到冠缘 | 0（冠下）；2 · 4 · 6 · 10 · 15 m | 候选草坪 0–10.4 m，12.9 % 在冠下 |
| 到树干 | 3 · 6 · 9 · 12 · 15 · 20 m | 候选草坪 7.3–16.7 m |
| 到固定设施 | 0（设施面内）；2 · 5 · 10 · 15 · 20 · 40 m | 候选草坪 0–20.5 m |
| 到水景 | 0（水面）；10 · 25 · 50 · 100 · 150 m | 候选草坪 9.7–164.6 m |

图例里当前范围内没有出现的级会变淡，不会消失，所以换范围时图例的结构不变。

### 4.4 显示用的数据从哪里来、分辨率是多少

| 图层 | 显示栅格 | 与查询值的关系（测试实测） |
|---|---|---|
| Elevation | 地形网格按 0.5 m 采样，做 σ = 2 m 高斯平滑后画分级和等高线（与此前的等高线同一做法，仅为图面可读） | 候选草坪上与 `sampleZ` 最大相差 0.029 m；标高点是未平滑的查询值；建筑下不画 |
| Slope | `field('slope')` 的 1 m 栅格 | 同一数组 |
| Sun exposure | `sun.bin` 的 1 m 栅格 | 同一数组 |
| Proximity | 真实目标几何栅格化到 0.25 m，再做精确欧氏距离变换；只取最近目标 | 六个目标各 1700 个采样点，与 `proximityAt` 的精确值平均差 0.04–0.08 m，最大 0.23 m |

显示范围只是画布裁切：换范围前后两处点查询、一块区域汇总、坡度栅格和日照平面逐字节相同（e2e 19）。

### 4.5 坡度：建筑边缘的高值是不是插值造成的

查了，结论是**主要不是**，没有因此删改任何值。

- 距建筑 3 m 以内有 21–27 % 的格子坡度超过 12 %，距建筑 10 m 以外是 6 %。
- 把建筑 3 m 内的格子按 3 × 3 m 计算窗口的支撑分开看：窗口**完全落在有地面回波的格子上**时，超过 12 % 的占 23.3 %；窗口**伸到建筑轮廓下**（那里的地面是插值）时占 21.5 %。两者几乎一样，所以高值不是插值带来的，而是建筑周边真实存在的台阶、坡道、勒脚、采光井和挡墙。
- 建筑 3 m 内有 46 % 的格子窗口会伸到建筑下方，这部分的具体数值取决于插值，精度较低；模型在建筑轮廓内本来就不给坡度。
- 建筑 3 m 以外，窗口含插值格子的位置更常出现高值（17.1 % 对 4.5 %）。没有地面回波的地方多是灌木、花池边和墙脚，这些地方本来就陡，现有数据分不开“真陡”和“插值”，需要现场核对。
- **候选草坪不受影响**：100 % 的格子有地面回波，坡度最大 8 %。

### 4.6 看图之后改了什么（至少一轮）

第一轮截图审查后改的：

1. 图例压在平面右下角并挡住比例尺 → Plan 改成“左边图、右边图例栏”的版式（场地本来受高度限制，不损失比例）。
2. Layers 面板打开时图例被挤到图上 → 图例留在右栏，面板在图例上方自动限高并可滚动。
3. 标高点与等高线标注叠在一起 → 标注做了避让，等高线标注优先。
4. 距离图里目标轮廓过重，全场的冠圈压过了数据 → 线宽与颜色减轻。
5. 到建筑、到树干的距离在候选草坪上只落在一两级里 → 按实际分布加密级界（见 4.3）。
6. 图例文字被截断（土壤、无值项、高程范围）→ 改短并允许换行。
7. 全场范围的坡度图最高一级过于刺眼 → 降低饱和度；图例色块带上与图面相同的透明度。
8. 分析模式下步道和草坪边线太淡，在填色上看不见 → 略加深。

第二轮（按你截图所用的窗口大小，约 1024 × 520）：

9. 窗口宽度在 900–1100 px 时图例仍压在平面上 → “左图右图例”的版式从 900 px 起生效。
10. 矮窗口里两个图例加上 Layers 面板放不下，面板被挤成一条 → 小窗口（高 < 700 px 或宽 < 1100 px）的图例只留标题、分级和单位，说明文字移到悬停提示；面板保留最小高度。窗口宽度小于 900 px 时图例仍可能盖住平面一角。

### 4.7 前后对比图

`docs/main-mall/qa/final/` 里是 29 张并排图（左：提交 `0f74ad3`；右：本轮），同一视口 1440 × 900、同一地址；`pairs.json` 记录地址和数据版本（前后三个数据哈希相同）。全尺寸原图在本地 `private-inputs/main-mall/final-shots/`，不入库。

需要说明的不同：同一个地址在新版里默认是 Mall 横放、显示范围为 Plantable areas，所以 `elevation`、`slope`、`sun`、`prox-*` 这些对比图左右的方向和显示范围不同；显示范围相同的对比看 `scope-site.png`。`prox-water`、`scope-plantable`、`scope-selected`、`scope-selected-empty` 在旧版里不存在，只有右半。

### 4.8 之前几项工作的状态（按任务书第 10 条核对）

| 事项 | 状态 | 证据 |
|---|---|---|
| Rhino 底图整合 | **评估过，没有整合**。文件是二维的，等高线没有高程；地形改用了 LiDAR 2022 | SOURCE_MANIFEST §4b |
| 两侧橡树下的草带纳入候选范围 | **没有做**。候选范围仍是官方 Section 内的六块中央草坪（7 块，1827.1 m²）；这是 HANDOFF §7 里等你决定的事项 | `site.json` 的 `candidatePlantable`；本轮未改 |
| Existing / Future 遮阴情景 | **没有做成两个情景**。目前只有一套日照分析，其中在建的三栋（Sauder Expansion、Gateway North、Old Fire Hall）按 UBC 记录高度计入，等于“含在建建筑”的单一情景 | `environment.sunExposure.obstaclesOutsideContext` |

这三项本轮都没有动，也没有为了画面去改范围或假设。

### 4.9 仍然存在的差距

- 等高线和高程分级来自平滑后的显示表面，与未平滑的查询值在草坪上相差最多约 3 cm；这是图面可读性的取舍，图例里写了。
- 距离带来自 0.25 m 栅格，带的边界有约 0.2 m 的不确定；点查询仍是精确值。
- Axo 里的分析标注（标高、UNKNOWN）是屏幕文字，不参与遮挡，转到建筑后面时仍会显示。
- 坡度在全场范围下信息量很大，建筑周边的高值没有再细分（见 4.5）。
- 分级是为这块场地定的；换场地要重新看分布。
- 触摸设备、Safari、Firefox 仍未测试；没有打印或矢量导出。

## 5. 截图索引

| 文件 | 内容 | 备注 |
|---|---|---|
| `axo-default.png` | 默认轴测，全场 | |
| `axo-detail.png` | 局部放大：草坪板块、斜向步道、橡树行列 | |
| `axo-rotated.png` | 旋转约 90° 后 | 树与建筑仍在原世界位置（另见 e2e 第 10 步） |
| `axo-outline-trees.png` | 树冠仅轮廓 | |
| `plan.png`、`plan-detail.png` | 平面，默认沿 Mall 横放（Agricultural Road 在左）；`final/plan-north-up.png` 是北朝上 | |
| `section-cross.png` | 横剖 Section 4，1:1 | 被剖：Henry Angus 19.0 m、Chemistry 16.4 m |
| `section-long.png` | 沿 Mall 纵剖 228 m，1:1 | 地面上升约 1.9 m |
| `section-long-ve5.png` | 同一剖切，竖向 5× | **仅显示**，图上注明 |
| `terrain-alone.png` | 只显示地形：高程色阶 + 等高线 | 建筑下方的起伏是裸地模型的插值 |
| `env-sun-summer.png`、`env-sun-winter.png`、`env-sun-axo.png` | 日照：6-21、12-21（平面），9-22（轴测） | 潜在直射小时，晴空几何 |
| `env-slope.png` | 坡度 | 建筑边缘的高值带来自 LiDAR 在墙脚的误差 |
| `env-proximity-path.png`、`env-proximity-crown.png` | 到步道 / 到树冠的距离 | |
| `env-soil-unknown.png` | 土壤 pH | **没有证据的显示状态**：斜线 = 无数值，覆盖率 0 % |
| `env-multi.png` | 坡度 + 土壤水分同时显示 | 土壤水分同样是无证据状态 |
| `extent-one.png` | 选中一块 + 点查询 Inspector | |
| `extent-multi.png` | 选中三块（跨 Section 3、4）+ 区域汇总 | |
| `extent-all.png` | 全部 7 块 | |
| `inspect-tree.png` | 红橡 tree.2017 的记录 | |
| `narrow.png`、`narrow-section.png` | 390 × 780 | 窄屏默认不显示地名 |
| `gateA-plan-diagnostic.png`、`gateA-sun-diagnostic.png` | Gate A 检查图（matplotlib，非界面） | 官方红线、候选草坪、等高线、屋面分区高度、冠幅；12 张日照平面 |
| `e2e/*.png` | 交互测试各步骤的画面 | 见 TEST_REPORT |
