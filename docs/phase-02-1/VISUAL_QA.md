# Visual QA · Phase 02.1

2026-11-29 · 所有图都是运行中的页面截的（无头 Chrome，1440 × 900，除非文件名里写了尺寸）。图在 `qa/e2e/`，由 `tools/phase02_1/e2e.py` 在真实输入的过程中保存；`qa/before/` 是基线 `c75b87c` 上的同一问题。任务包里的用户截图只在本机，不在仓库里。

## 1. 保留了什么

白底、细线、灰绿色、透明树冠、圆角悬浮面板、同一张画布、同一组字号与颜色变量。Site 步骤与 Phase 01 的差别只有底部那一条的内容。没有新增字体、图标库或组件库；本轮加的线条图标是内嵌的 16 px SVG 路径，用 `currentColor`。

| | 图 |
|---|---|
| Site，全场 Axo | ![](qa/e2e/j1-01-site-axo.png) |

## 2. 前后对比

| 问题 | 之前（基线上重现） | 之后 |
|---|---|---|
| 在相邻草坪上画的图形被裁空，提示 “Keep 76.0 m²” | ![](qa/before/02-add-to-bed-on-neighbour-lawn.png) | ![](qa/e2e/j4-04-new-bed.png) |
| 画的过程 | 只有轮廓 | ![](qa/e2e/j4-03-live-feedback.png) |
| 分类 | 日照 6 h 二分（用户截图：97 % / 3 %） | ![](qa/e2e/j3-02-habitat.png) |

## 3. 主要状态

| 状态 | 图 |
|---|---|
| Conditions，未选择：全部草坪的类，面板只展开 Understand | ![](qa/e2e/j1-02-conditions-plan.png) |
| 多选三块不相邻的草坪后 Focus（图上的框是 QA 画的：绿 = 实测的空闲矩形，蓝 = 目标，红 = 各面板） | ![](qa/e2e/j1-05-focus-union.png) |
| Light / Spatial | ![](qa/e2e/j3-01-light.png) ![](qa/e2e/j3-03-spatial.png) |
| 手绘条件范围的预览 | ![](qa/e2e/j3-05-preview.png) |
| 定义自己的字段 | ![](qa/e2e/j3-07-field-form.png) |
| 字段进入分类 | ![](qa/e2e/j3-08-field-in-classes.png) |
| Beds：画新 bed 时，之前的 bed 仍选中但不是目标 | ![](qa/e2e/j4-02-draw-armed-bed-still-selected.png) |
| 画笔会话 | ![](qa/e2e/j4-06-brush-session.png) |
| 显式 Add / Cut | ![](qa/e2e/j4-07-add.png) ![](qa/e2e/j4-08-cut-hole.png) |
| 跨步道的一笔 | ![](qa/e2e/j4-11-across-path.png) |
| 全在铺装上：只有一行原因 | ![](qa/e2e/j4-12-all-invalid.png) |
| 与另一块 bed 重叠：必须选择 | ![](qa/e2e/j4-13-overlap-asks.png) |
| 工作范围受限：条上有锁，范围外是斜线 | ![](qa/e2e/j4-14-working-area-limited.png) |
| Describe（Conditions / Beds）：未连接 | ![](qa/e2e/j5-01-conditions-describe.png) ![](qa/e2e/j5-02-beds-describe.png) |
| 确定性示例 | ![](qa/e2e/j5-03-deterministic-example.png) |
| Overlay：与刚才画图时同一位置 | ![](qa/e2e/j6-01-overlay-same-place.png) |
| Overlay，Axo，树冠为轮廓 | ![](qa/e2e/j6-02-overlay-axo.png) |

## 4. 三种窗口下的取景（旅程 2）

每张图上：绿框 = 从 DOM 实测的空闲矩形，蓝框 = 目标草坪的屏幕范围，红框 = 面板。蓝框都在绿框里。

| 窗口 | 面板展开 | 面板收起 | Layers 打开 |
|---|---|---|---|
| 1440 × 900 | ![](qa/e2e/j2-1440x900-a-panel-open.png) | ![](qa/e2e/j2-1440x900-b-panel-min.png) | ![](qa/e2e/j2-1440x900-c-layers-open.png) |
| 1024 × 520 | ![](qa/e2e/j2-1024x520-a-panel-open.png) | ![](qa/e2e/j2-1024x520-b-panel-min.png) | ![](qa/e2e/j2-1024x520-c-layers-open.png) |
| 820 × 620（面板在底部） | ![](qa/e2e/j2-820x620-a-panel-open.png) | ![](qa/e2e/j2-820x620-b-panel-min.png) | ![](qa/e2e/j2-820x620-c-layers-open.png) |

## 5. 录屏

输入过程中浏览器实际显示的帧（约每 4 个指针事件一帧，缩到 2/3，动图 WebP）。无头模式没有系统指针；指针位置可以从指针旁的面积标签和画笔圆圈看出。

| 内容 | 文件 |
|---|---|
| 选择任意草坪、多选、Focus、Back to site | [qa/recordings/j1-selection-and-camera.webp](qa/recordings/j1-selection-and-camera.webp) |
| 条件：方案对比、Demo、手绘范围、定义字段、撤销、导入 | [qa/recordings/j3-conditions.webp](qa/recordings/j3-conditions.webp) |
| 用户报告的情形，修复后 | [qa/recordings/j4-reported-case.webp](qa/recordings/j4-reported-case.webp) |
| Polygon、画笔、Erase、Add、Cut、Split、Offset | [qa/recordings/j4-tools.webp](qa/recordings/j4-tools.webp) |
| Overlay、Axo、换分类、旧文件、刷新、导出导入 | [qa/recordings/j6-overlay.webp](qa/recordings/j6-overlay.webp) |
| 首次访问（agent 自测） | [qa/recordings/j7-first-visit.webp](qa/recordings/j7-first-visit.webp) |

## 6. 看得出但没有改的

1. 加了土壤或自己的字段之后类名很长，图例里会截断（悬停可看全文）。
2. Advanced 展开后 Conditions 面板较长，需要在面板内滚动。
3. 从 Plan 切到 Axo 时保持的是同一位置与相近的比例，近处的 Axo 看不到整块草坪；按 Back to site 或 Focus 可以拉回。
4. Overlay 里小于 1.2 m² 或太窄的类区域不写类号（面板里有）。
5. 820 px 宽时底部面板占去近一半高度，可用的图面很小。
6. 远处（全场 Axo）看类时不显示类号，只有颜色与分界线；图例给出对应。
