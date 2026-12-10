# 视觉与交互核对 · Phase 02

2026-11-29 · 真实浏览器截图（Chrome 无头模式，ANGLE Metal，设备比 1）· 1440 × 900 与 1024 × 520

原则没有变：全屏白底、细灰线、灰绿的可种植区、轻量控件，同一张画布。Phase 02 没有新页面，没有常驻的大侧栏；新东西只在进入对应步骤时出现。图解（`VISUAL_GUIDE.html`）是教学示意，这里的截图是真实 Main Mall 模型上的结果。

## 1. 截图索引

2026-11-29 修订：34 张截图已在站点数据 1.1 上重拍（Section 4 / 5 的草坪现在到斜向步道边缘）。两个数据版本在接缝处的对照截图在 `audit/app-*.png`，说明见 [PLANTABLE_AUDIT.md §6](PLANTABLE_AUDIT.md)。

`qa/shots/1440/` 与 `qa/shots/1024/` 各 17 张，同名同内容（`qa/shots.json` 记有每张的网址参数）。除“进行中”的三张外，画面内容是演示设计（`demo/main-mall-demo-context.json`）。

| # | 文件 | 内容 | 任务书要求的画面 |
|---|---|---|---|
| 01 | `site-default` | 默认：Phase 01 的现状图，只多了左上的工作流条 | 默认 Site |
| 02 | `conditions-unknown` | Conditions · observed · S4：土壤五项 unknown，两个日照类，图例标 partial | Conditions Unknown |
| 03 | `conditions-demo` | Vancouver demo + 一块假设的湿地：S4 三个类 | demo |
| 04 | `condition-input-preview` | 手绘范围、moisture = dry、预览中（受影响的格、旧值 → 新值、覆盖率） | 输入预览 |
| 05 | `cell-grid-inspector` | 放大：cell 边线、cell 编号、Inspector 的 Cell / Class 行 | 细网格 / Inspector |
| 06 | `classes-all-lawns` | 全部 7 块草坪的类与图例 | 类别图例 |
| 07 | `polygon-in-progress` | 多边形工具：已点四个角点，橡皮筋线跟着指针 | polygon |
| 08 | `freehand-in-progress` | 自由曲线：鼠标按下尚未松开 | curve |
| 09 | `brush-in-progress` | 画笔：涂抹途中，出界部分画成斜线 | brush |
| 10 | `beds-edit-corners` | 选中一块 bed，顶点与中点手柄 | 床编辑 |
| 11 | `bed-conflict` | 新轮廓伸进两块 bed：真实相交处画红色斜线，提示条给出三种处理 | 冲突 |
| 12 | `overlay-section-4` | S4 的 Overlay：每块 bed 按类分区、编号，面板里是面积与闭合 | Overlay 全场 |
| 13 | `overlay-all-lawns` | 全场 Overlay 与全部 bed 的面积汇总 | 面积汇总 |
| 14 | `overlay-one-bed` | 单块 bed 近景：bed 内被轮廓切开的 cell | 单床局部 |
| 15 | `overlay-axo` | 同一 Overlay 的 Axo | Axo 同步 |
| 16 | `overlay-axo-detail` | Axo 近景 | Axo 同步 |
| 17 | `site-with-beds` | 回到 Site：现状图上 bed 是淡色图形 | — |

`qa/e2e/` 里另有 27 张：旅程每一步结束时的画面（`NN-步骤名.png`），以及五张中途画面：`05a-condition-preview`、`09a-conflict-bar`、`11a-cut-off-bar`、`18a-overlay-after-condition`、`24a-small-beds`。

## 2. 第一轮截图发现的问题与修改

第一次能跑起来时截的三张留在 `qa/review/before-*.png`，对应的修改后画面是 `qa/shots/1440/` 里的同类画面。

| 第一轮看到的 | 修改 | 对照 |
|---|---|---|
| 面板标题下面多出一行 “null” | 空节点不再插入 | `before-1-conditions` → `02-conditions-unknown` |
| 选中草坪后，Inspector 的范围汇总盖住了右边三分之一的图面；取景也把草坪压到 Inspector 下面 | 设计步骤里不再弹出范围汇总，只有点了某一点才出现 Inspector；取景给左侧面板和右下图例留出位置 | `before-1-conditions` → `03-conditions-demo` |
| Beds 里所选草坪整块泛红（Phase 01 的选区底色加橙色描边），和“选中的 bed”用同一种强调色 | 设计步骤里工作范围改成一条暗色虚线；橙色只留给选中的 bed | `before-2-beds` → `10-beds-edit-corners` |
| 示例种植带每隔 0.5 m 一个顶点，手柄挤成一串 | 示例的内边按 3 cm 容差保留必要的顶点；屏幕上相邻不足 11 px 的顶点不画手柄 | `before-2-beds` → `10-beds-edit-corners` |
| Conditions 面板太长，输入表单把 Records 和 Import 挤到折叠线以下 | “Add what you know” 默认收起，点 `open` 才展开 | `before-1-conditions` → `02-conditions-unknown` / `04-condition-input-preview` |
| 点开某一点后 Inspector 变高，盖住右下的图例 | Inspector 的高度止于图例上方 | `qa/e2e/03-cell-grid-inspector` |

## 3. 第二轮（看了 1024 × 520 之后）

| 看到的 | 修改 |
|---|---|
| 面板下沿压在 “Mall aligned / North up” 和指北针上 | 矮窗口里面板多留 32 px；面板内的补充说明在矮窗口里隐藏（工具提示和空状态说明保留） |
| 提示条被挤成一个字一行，并盖住了冲突位置 | 提示条在面板右侧的空余部分居中；窄时按钮换行到文字下面 |
| 图例压住底部范围条的 “clear” | 宽度不足 1100 px 时类图例收窄到 248 px |
| Overlay 取景时 bed 被右下图例挡住 | Conditions 与 Overlay 的取景在底部多留出图例的高度 |

修改后重拍的画面是 `qa/shots/1024/`。旅程第 26 步用包围盒检查了同一件事：工作流条、面板、工具、范围条都在窗口内，互不遮挡，所选草坪不被面板盖住，Export 滚动可达。

## 4. 显示规则

- **类的颜色**：12 个低饱和、明度与色相都不同的颜色，按类号取用；任何地方颜色都和两位数的类号一起出现（图面、图例、面板、堆叠条）。规则里某一条件未知的类，在图面和色块上加斜线。类不是适宜性等级，图例里写明。
- **cell 网格**：全场只画类的色块和较大区域的类号（面积 ≥ 9 m² 且标注点离边 ≥ 0.9 m）。一格在屏幕上达到约 9 px 才画白色格线，达到约 34 px 才写 cell 编号（行列号），而且只写屏幕内的格。
- **Bed**：灰绿填充、深绿轮廓；选中的 bed 用唯一的强调色描边并显示手柄。Beds 步骤里 bed 中央标名称与面积；Overlay 里改标类号（部分面积 ≥ 1.2 m² 才标）。
- **Overlay**：bed 内按类填色，类与类之间一条白线，bed 轮廓压在最上面；bed 以外的草坪保持空白（没有 bed 的地方不种）。
- **提案**：保留的部分淡绿加深绿边；被草坪边缘裁掉的部分灰色斜线加虚线；与其他 bed 重叠的部分红色斜线。
- **条件记录**：用户画的范围是棕红色虚线；预览中的范围是棕红色斜线；点样是菱形（未使用为空心）。
- **底图**：有类或 Overlay 时用 Phase 01 的 analysis 主题（场地线稿退后、树冠只留轮廓）；画 bed 时用新增的 design 主题（候选草坪变淡，让位给 bed）。
- **贴地**：类、bed、overlay 画在一张只覆盖候选草坪的贴地纹理上（24 px/m），线条是屏幕像素宽度的贴地线，所以 Plan 与 Axo 是同一份几何，没有第二套坐标。编辑中的图形画在画布上方的二维层，每帧按当前相机投影。

## 5. 仍然不够好的地方

- 放得很大时，站点线稿会从左上的标题和工作流条后面穿过（Phase 01 就是这样，标题没有底色）。
- Overlay 面板的小标题对长的 bed 名会折成两行。
- 类号标注在很细长的部分上不显示（靠图例和 Inspector 查）。
- 贴地纹理是 24 px/m，放大到 40 px/m 以上时色块边缘略软（轮廓线和格线是矢量，仍然锐利）。
- Axo 里树冠会挡住 bed；可以在 Layers 里把 Crowns 改成 Outline。
- 760 px 以下的窄屏只保证不遮挡，没有专门设计。
