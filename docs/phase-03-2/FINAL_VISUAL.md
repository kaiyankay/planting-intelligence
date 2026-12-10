# Phase 03 · Final visual implementation（交付说明）

线上：<https://kaiyankay.github.io/Generative-Planting-Dev/?step=mix>
进入方式：`02 Spatial Design → Beds → Files → Load demo design`，再点 `03 Intention & Mix`。
源码分支：`release/phase-03-2-public`（冻结为 tag `phase-03-offline-stable`。线上运行的代码是提交 `8c7e2ab`，与 `preview.json` 一致；它之后的一个提交只加入截图和记录，没有再部署） · 截图：[`review/`](review/)（从线上页面真实点击截取，文件名与定稿包一致）

验收规格是 `Phase03_Final_Visual_Handoff`（`Phase03_Visual_Prototype.html` + 八张 PNG + `IMPLEMENTATION.md`）。本轮没有重新设计：版式、CSS 和 SVG 画法直接取自原型，原型里的示意数据全部换成真实的 Engine、Knowledge、Spatial Context 和 Mix。Engine、知识库、后端没有改动；API 关闭，0 次模型请求；没有进入 Phase 04；没有合并 main。

## 1. 八个画面（逐张对照）

| 定稿图 | 线上实际画面 | 与定稿的差别（都来自真实数据或真实功能） |
|---|---|---|
| `01_Intention.png` | [`review/01_Intention.png`](review/01_Intention.png) | 地图是真实的 Main Mall 场地和示例 bed，不是示意图；状态写 “AI not enabled”；scope 是真实选项（示例 bed 共 213.9 m²） |
| `02_Discover.png` | [`review/02_Discover.png`](review/02_Discover.png) | 说明行多了 “side by side, not ranked”；场地状态是 Engine 算出的面积和匹配状态 |
| `03_Customize.png` | [`review/03_Customize.png`](review/03_Customize.png) | Mix 已加入 My Palette（否则不能编辑）；公开种子里没有俗名的植物显示学名；没有高度记录的植物标 “typical form”；右上有 Close 回到 Mix 面板 |
| `03e_Season.png` | [`review/03e_Season.png`](review/03e_Season.png) | 有月份记录的植物按月填色（真实记录）；其余为斜线 |
| `03b_Relationships.png` | [`review/03b_Relationships.png`](review/03b_Relationships.png) | 连线是 Engine 给出的真实关系，按 recorded / derived / design intent 三种线型区分，不是原型的星形示意 |
| `03c_Site_Fit.png` | [`review/03c_Site_Fit.png`](review/03c_Site_Fit.png) | 地图是真实的 bed × cell 片段，按“已知适配 / 已知不适配 / 未知”着色；这张用 Low dry carpet，因为它在公开数据上有已知不适配的区域 |
| `03d_Knowledge.png` | [`review/03d_Knowledge.png`](review/03d_Knowledge.png) | “Plant attributes on record” 是知识库里的真实取值，没有记录的写 “not on record” |
| `04_My_Palette.png` | [`review/04_My_Palette.png`](review/04_My_Palette.png) | 多了 Import、Duplicate；“04 Composition →” 假按钮换成 “Planned · not implemented” 标签 |

另附：[`05_Edit_Preview.png`](review/05_Edit_Preview.png)、[`06_Edit_Applied.png`](review/06_Edit_Applied.png)（比例修改的预览和应用）、[`07_Discover_1024x768.png`](review/07_Discover_1024x768.png)、[`08_Customize_1024x768.png`](review/08_Customize_1024x768.png)。每张图的说明和页面当时报告的状态在 [`review/shots.json`](review/shots.json)。

## 2. 怎么实现的

- `src/mixui/mixui.css`：第一部分是原型的样式表，逐条保留，所有选择器加 `.mx` 前缀，不会影响 Phase 01 / 02；第二部分是把页面放进工作区、以及真实功能需要而原型没有的样式。
- `src/mixui/forms.js`：原型的 `glyph`（立面和俯视）、`section`、`plan` 原样移植。成员、形态、比例、高度来自真实 Mix。排布方式（一种植物贯穿 / 交织 / 成组）从 Mix 记录的比例读出，没有编造布局规则。Plan Swatch 不产生坐标、数量或 bed 分配。
- `src/mixui/mixui.js`：阶段 03 有自己的页面——顶栏（阶段）、步骤栏（四步 + Design scope）、Intention 留在真实场地上，Discover / Customize / My Palette 为全幅页面并隐藏地图和地图工具。左栏和旧的右侧面板在这个阶段不再出现。底部仍是工作区原有的同一条 command bar，只是画成原型的样子，所以草稿、上下文和准备好的模型回路都还在。
- `src/mixui/starters.json`：三个示例（Naturalistic meadow / Woodland floor / Low dry carpet），名称、说明和比例按定稿图；仍然只用公开种子里的植物，走 Engine 的正常校验路径，标注 “hand-authored examples, not AI-generated”。

## 3. IMPLEMENTATION.md 里的遗留项

| 项 | 结果 |
|---|---|
| 六种形态，去掉每株后面的色块、阴影、叠影 | 已换成原型的透明底细线稿；统一基线和线宽 |
| 图与成员、比例同步 | 修改比例或替换后，Section、Plan Swatch、比例条、植物卡、关系和知识一起刷新（见 05 / 06 两张图）|
| 未知株数份额不能显示成 100% | 页面只画 Mix 记录的比例；没有记录比例的成员画斜线，不占份额 |
| 比例操作直观 | 滑杆 + 百分比。所选植物得到显示的百分比，其余按原有相互比例填满剩余部分，作为一次修改预览，再 Apply / Discard，可 Undo |
| 清除开发者措辞和重复说明 | “Example reading”“Open this” 等已去掉；卡片上不再列学名长串；详细来源、未知原因、逐株表格都收进可展开的部分 |
| 1440×900 和 1024×768 | 两种尺寸都实际检查过：导航、面板、底部 bar、滚动、图形没有被截断；1024 宽时植物卡变三列，底部 bar 会盖住正在滚动的内容（与原型相同）|
| 推荐未保存时刷新 | Engine 不保存未加入 Palette 的推荐。刷新后 Intention 的问题卡里会出现 “Your last request”，点一下把那句话放回输入框，再出一次推荐。没有改 Engine |
| 知识确认后成员刷新 | 已在界面层解决：确认一条知识后，如果它会改变当前打开的 Mix，页面立即把“重新读取这株植物”作为下一条待确认的修改显示出来，不再只给一句提示 |
| 同回合多个修改 | 界面层的比例修改已经是一次批量修改。模型一次给出多条修改时仍只显示第一条，这属于真实模型的工具回路，按说明留到 Live AI Validation |

## 4. 测试

| | 结果 |
|---|---|
| 阶段 03 验收（本机，含私有层）| 24 / 24，控制台无报错 |
| 阶段 03 验收（仅公开种子）| 21 / 24（未过的 B01、B02、E02fix 与之前相同：都要用到本机知识层里的植物），控制台无报错 |
| 之前各阶段回归 | 全部通过：Phase 01 45/45 · 28/28 · 23 项；Phase 02 42/42 · 13 项；02.1 23/23；02.2 20/20 · 68/68；后端 48 项；Engine 89/89（仅公开种子 49/89，按设计如此）；工具 schema 与页面一致 |
| 线上检查 | 13 / 13（线上代码提交 `8c7e2ab`，与 `preview.json` 一致，记录在 `qa/live.json`）；12 张截图全部从线上页面截取，控制台无报错，请求计数为 0 |

验收脚本随界面改了读取方式，检查的内容没有变：比例改用滑杆的百分比；选植物点植物卡而不是表格行；My Palette 里的 Mix 从卡片打开；收起的内容用文本读取。

## 4b. 视觉通过后的四项修复（冻结前）

| 问题 | 修复 |
|---|---|
| Intention 的问题卡遮住 bed | 进入 Intention、切换 scope 或展开 This place 时，相机把当前 scope 的 bed 放进卡片、步骤栏和 This place 留出的空白里（用工作区原有的避让面板的取景）。离开阶段 03 时把 Spatial Design 原来的视图放回去 |
| Discover 一屏放不下 | 1440×900 和 1024×768 下，标题、三张卡片和脚注都在一屏内，不需要滚动；窗口矮时立面和 Swatch 按窗口高度缩小，卡片文字收紧 |
| LLM bar 遮住按钮 | Discover 和 Customize 里，内容区在 bar 上方结束并在自己的区域内滚动；bar 有自己的一条位置，不再盖在卡片和按钮上 |
| Site fit 状态有歧义 | 把两件事分开写：**Target place**（这个 Mix 是为哪种地方设计的，scope 里有多少这样的地方）和 **Plant fit**（地图和三个面积：所有植物都已知适配 / 有植物已知不适配 / 未知）。地图始终是整个 Mix，不再随选中的植物变化；状态词改为 “Known not to fit on part of the scope”“Fit unverified” 等，不再出现 “Fits part of the scope” 同时已知适配面积为 0 的说法。卡片上写成 “40.5 m² of this scope is such a place · plant fit unverified” |

验收脚本相应改了两处：相机不再要求进入阶段 03 时不动，改为检查 Intention 上 bed 没有被面板盖住，以及去过阶段 03 之后 Spatial Design 的视图不变。

冻结：tag `phase-03-offline-stable`（公开分支）。剩余的 AI 接口问题记在 [`docs/FINAL_INTEGRATION_TODO.md`](../FINAL_INTEGRATION_TODO.md)。

## 5. 仍未解决

1. **公开知识薄。** 287 种植物里只有 10 种有高度和冠幅，9 种有开花月份。草甸类 Mix 的多数成员按 “typical form” 画，Season 多为斜线，Site fit 多为“未知”。本轮按要求没有扩库。
2. **俗名不全。** 只有名称的那批植物没有俗名，页面显示学名，所以同一行里会同时出现 “Yarrow” 和 “Echinacea purpurea”。
3. **示例 Mix 是离线手写的**，不是模型输出，也不是适宜性结论，植物搭配仍需你审核。
4. **自由输入没有回应**，要等真实模型接入；专用 system prompt、轮次上限、批量修改的工具回路都留到 Live AI Validation。
5. （已修复，见 4b）Intention 的问题卡遮住 bed。
6. **植物的颜色是识别色。** 有花色记录时取同色系，没有记录时从固定的低饱和色里取一个，用来在比例条、立面和 Swatch 里区分成员，不代表花色。页面脚注写了 “colours identify the plants”。
7. **关系图**在成员多、关系多时连线会交叉；没有做布局优化。
8. 没有做手机版（按说明不做）。
