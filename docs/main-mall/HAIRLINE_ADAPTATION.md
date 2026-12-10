# Hairline 在 Main Mall 模型中的应用记录

2026-11-28 · 对应执行规范 `docs/phase-01/HAIRLINE_ADAPTATION.md`

## 读了什么

上游仓库 [lucasmarkes/hairline](https://github.com/lucasmarkes/hairline)，commit `034f4bf9902c6adcf3cf39d82f85e6010cb4e094`（2026-11-13），MIT，作者 Lucas Marques。完整阅读：`skills/hairline-create/SKILL.md`、`rules.md`（十条规则）、`concepts.md`、`look.md`，`skills/hairline-adopt/SKILL.md`，以及 README 与 LICENSE。

- **没有复制任何 Hairline 代码**（kernel、bench、示例都没有进入本仓库），所以不需要附带其 MIT 声明；这里只是致谢与方法来源说明。
- **没有制作独立的 Hairline figure**。原 skill 的 `build.mjs / validate.mjs / look.mjs` 需要 Node，本机没有 Node，因此这三个脚本**没有运行**；不绕过、不声称通过了它的 validator。
- `hairline-adopt` 把 SVG 重建为符号化的等轴图形，不是图纸导入；没有用于场地几何。

借来的是三样东西：线稿的层级（外亮内暗、少画线）、交互规则（命中不动、静止即构图、空闲不渲染、两种时钟）、以及“每张图有地址、用真实浏览器截图检查再修”的质量流程（`look.mjs` 的八张图 → 本项目 `tools/main_mall/shots.py` 的 24 张图 + `e2e.py`）。

## 十条规则：采用、调整、未采用

| 规则 | 原意 | 在本模型中的做法 | 证据 |
|---|---|---|---|
| 01 hit | 命中区域不随画面动 | 点选用世界几何：射线与地形求交得到 (x, y)，再查模型的多边形；树和建筑用网格求交返回对象 id。高亮只是另外画的线，不参与命中 | e2e `edge-hit-is-stable`：在草坪边缘内 0.2 m 处连点三次，id 相同，指针静止时不重绘；`rotate-keeps-world-anchors`：旋转 95° 后地面点回算误差 1 µm 量级 |
| 02 order | 按距离错开动画 | **未采用**。没有做图层爆炸视图，因而没有需要错开的队列动画 | — |
| 03 reach | 极端状态不出框 | `scene.frame()` 把全场角点、屋顶、树顶、比例尺都放进扣除控件后的画布；Fit 对选区同样处理；相机缩放有上下限 | e2e `whole-site-fits-at-three-sizes`（1440×900、1024×640、390×780，Axo 与 Plan）；`fit-selection-and-reset` |
| 04 accent | 高亮只有一种，且是线 | 唯一强调色 `#D4573B`：选中的候选块（描边 + 11 % 淡填充）、选中的树/建筑、剖切线与 A / A′。**调整**：分析图层有颜色，因为那是数据，不是高亮 | `qa/extent-one.png`、`extent-multi.png`、`section-cross.png` |
| 05 rest | 静止画面是设计过的 | 默认画面就是成品轴测：无动画、无面板、无分析层；方位 292°、仰角 38° 让 Mall 沿对角线展开，两侧建筑不挡中央草坪 | `qa/axo-default.png`；e2e `default-axo` |
| 06 honesty | 构造诚实，不透明面遮线 | 建筑、地面是不透明面，线条全部做深度测试；网格用 polygonOffset 让边线贴面不闪；树冠先写深度再着色，只描整棵树冠的外轮廓 | A/B 试验 `qa/gateB-after-ab-*.png`（B 方案的画家排序会看穿墙体，A 不会）；`axo-rotated.png` |
| 07 cost | 空闲不运行 | 按需渲染：没有常驻 rAF 循环；相机变化、图层变化才画一帧；悬停只更新角落读数 | e2e `idle-does-not-render`（1.6 s 空闲帧数不变）；`view-change-eases-then-stops` |
| 08 clock | 连续输入直接响应，离散变化短缓动 | 轨道/平移/缩放无阻尼直接跟手；视图切换、Fit、Reset 用 520 ms ease-out，可被拖动立即打断；`prefers-reduced-motion` 或 `?motion=0` 时瞬时完成 | e2e `fast-switching-does-not-queue`、`view-change-eases-then-stops` |
| 09 radius | 圆角，少画线 | **调整**：真实建筑不做圆角。保留“少画线”：建筑只画屋顶边、平面真实转折处（> 28° 且非像素台阶）的墙角、墙脚线；不画三角网；地形不画网格只画等高线；树冠只描外轮廓 | `qa/axo-detail.png`；修改前后对比见 VISUAL_QA |
| 10 quiet | 图内无文字，名称放角落读数 | **调整**：图纸需要地名。保留建筑名、Section 编号、喷泉名（可用 Names 关掉）、一条 20 m 比例尺和指北针；其余信息进角落读数、Inspector（选中才出现）和图例（开了图层才出现） | e2e `corner-readout`、`default-axo`（面板默认隐藏） |

## 原 skill 的框架约束：没有套用的部分

固定 400 × 320 画幅、`Cam(45, 0.5, S)` 的 2:1 视角、单色四级线、每个 figure ≤ 200 行、figure 自带 tour。这些适用于独立的小图形。主模型需要真实地理几何、可旋转的正交相机、分析色阶、图例和尺寸，所以没有采用。

## 线稿层级（屏幕，CSS px）

建筑屋顶边 1.1 `#646960` · 墙角 0.8 · 墙脚 0.8 · 场地边界 1.1 · 草坪/种植池边 0.75 `#8E948A` · 候选草坪 0.95 · 铺装边 0.5 · 计曲线 0.75 · 首曲线 0.45 `#BABEB2` · 树干 1.2 · 树冠轮廓 1.0 `#6C7A62` · 冠面枝线 0.5（放大到 3.2 px/m 以上才出现）。打印线宽另列在 `src/site/style.js`（mm），与屏幕值不是同一组数字。

## 最终视觉收尾里对这些规则的再次使用

- **04 accent**：强调只有两种来源：选中（唯一的强调色）和数据（分级色）。开启分析层时场地线稿整体退后，候选边界留在最前。
- **05 rest**：默认静止画面就是 Planting focus 的轴测图；没有为切换加任何动画。
- **06 honesty**：等高线、距离等值线和目标轮廓是贴在地形上的三维线，参与深度遮挡，在 Axo 里会被建筑挡住。屏幕文字标注不参与遮挡，这一点没有做到。
- **07 cost**：仍然按需渲染；分级图层、等值线和图例统计各有缓存，同一状态重复应用不会重建几何。
- **09 radius**：等值线先连成折线再简化（偏差 ≤ 4 cm），不保留逐格的锯齿，也不把线抹圆。
- **10 quiet**：没有新增常驻工具条。新增的三个开关都在已有位置：方向在指北针旁（仅 Plan），强调与显示范围在 Layers 面板里。
