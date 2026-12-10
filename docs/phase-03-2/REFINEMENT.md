# Phase 03 · Design Experience Refinement（变更说明）

> 这一轮的界面已被下一轮取代：见 [FINAL_VISUAL.md](FINAL_VISUAL.md)（按定稿原型实现）。本文保留为上一轮的记录，文中的截图链接指向的旧图已不在 `review/` 里。

线上：<https://kaiyankay.github.io/Generative-Planting-Dev/?step=mix>（先在 `02 Spatial Design → Beds → Files → Load demo design` 载入示例 bed，再进入 `03 Intention & Mix`）
源码分支：`release/phase-03-2-public` · 截图：[`review/`](review/)（从线上页面真实点击截取）

本轮只改界面层（`src/mixui/`）。Engine、知识库、后端都没有改动；没有启用 API，没有任何模型请求；没有进入 Phase 04。

## 1. 审视（Impeccable critique，站在第一次使用的景观设计师角度）

改之前的阶段 03 是 Engine 的检验界面：

| 问题 | 表现 |
|---|---|
| 没有“下一步” | 进入后左栏 12 个以上的操作和 5 段说明文字，看不出该做什么 |
| 文字压过图 | 每张 Mix 卡片是几根并排的符号加四五段说明；“test fixture / revision / Concept / Fits part of the scope”是工程词 |
| 三栏同时满载 | 左栏、看板、右侧场地表格同时出现，没有主次 |
| 符号不是种植 | 成员一字排开，各画一次，看不出比例、层次和整体气质 |
| Palette 不成形 | “My palette”只是看板下方的又一组卡片 |

认知负荷检查 8 项中 6 项不过（单一焦点、层级、最少选择、渐进展开、分组、一次一件事）。

## 2. 精简后的四个状态（distill）

左栏现在首先是四步导航，任何时候都能看到自己在哪一步、下一步是什么。

| 步骤 | 现在是什么 | 去掉 / 收起了什么 |
|---|---|---|
| **1 Intention** | 场地 + 一个问题（“What kind of planting would you like here?”）+ 四个起点 + 输入框。右侧“This place”用三条色带表示日照、树冠下、土壤湿度 | 场地表格、红色假设说明收进“About these values”；左栏的说明文字全部去掉 |
| **2 Discover** | Mix 并排比较，图在最上面：每张卡片是一幅完整的种植立面小图，下面只有名称、一句设计意图、植物名、形态图例和全年开花条 | 角色列表、面积表、份额条、方法标签移出卡片；右侧面板在这一步隐藏，看板用整个宽度 |
| **3 Customize** | 选中一个 Mix 后才展开：大图（可点选植物）→ 植物条 → 标签页 Plants & proportion / Season / Relationships / Site fit / Knowledge；右侧是所选植物或 Mix 的编辑 | 修改仍然是“预览 → Apply / Discard → 可撤销”，逻辑未动 |
| **4 My Palette** | 新的独立视图：用户留下的 Mix 作为一张图纸——所有植物按六种形态列一次，下面每个 Mix 一幅大图加比例条；底部写明下一步是 Composition（Phase 04，未开始） | Duplicate / Remove 从看板移到这里 |

## 3. 植物表达

`src/mixui/forms.js`：六种可复用的基础形态 Tree / Shrub / Grass / Groundcover / Perennial / Fern，细线立面、白底、淡彩。沿用旧 planting-db `plantforms.js` 的种子随机函数和“生长型决定画法、植物自身的高度和冠幅决定外形、不按物种名写任何东西”的规则，以及 `botanical.js` 各形态的构造（树 = 分叉的干 + 冠内叶团；灌木 = 丛生茎 + 圆丘；草 = 一个基点散开的叶；多年生 = 基生叶 + 花茎；蕨 = 从一个冠拱出的羽叶；地被 = 低矮的垫）。那里是 3D，这里改成 2D 线稿。

一个 Mix 画成一幅图（`mixScene`）：高的在后、矮的在前；每个成员出现的次数来自 Mix 记录的比例；占三分之一以上的成员贯穿全图，其余成群出现。同一个 Mix 每次画出来都一样。

图里哪些是数据、哪些只是画法：

- 来自 Mix：形态（生长型）、高度和冠幅（知识库有记录时）、比例、花色（有记录时）、是否常绿。
- 只是画法：轮廓、叶片和花茎的数量、植物在图中的位置。
- 尺寸没有记录的植物按该形态的典型尺寸画，线条较浅；Customize 的图下有一句说明。
- 高度经过压缩（乔木和地被要放进同一幅图），不是比例图，也不是种植平面。

形态一览页：`lab/plant-forms.html`。

## 4. 起点（没有模型时 Discover 看什么）

API 没有启用，页面仍显示 “AI not enabled”，自由输入只是本地草稿。为了让 Discover 在公开网站上可用，加了四个起点（`src/mixui/starters.json`）：一句话 + 人工写的解读 + 2–3 个完整 Mix，共 10 个 Mix，只用公开种子里已有的植物，走和任何 proposal 相同的 Engine 路径（解读 → submitProposals → 校验），所以卡片上的场地匹配、面积、状态都是 Engine 算出来的。界面上统一标注 “Example · written by hand, not AI”。它们不向知识库添加任何植物或记录。

这改变了一个之前留给你决定的默认值：以前离线演示只在 `?demo=fixtures` 下出现，现在起点默认可见（开发用的测试输入仍然只在 `?demo=fixtures` 下出现）。如果不希望默认出现，去掉 `starters.json` 的读取即可。

## 四个状态的截图（线上页面）

| 状态 | 截图 |
|---|---|
| 1 Intention | [`review/01-intention.png`](review/01-intention.png) |
| 2 Discover | [`review/02-discover.png`](review/02-discover.png) |
| 3 Customize | [`review/03-customize.png`](review/03-customize.png) · [Season](review/03b-customize-season.png) · [修改预览](review/03c-customize-edit-preview.png) |
| 4 My Palette | [`review/04-my-palette.png`](review/04-my-palette.png) |

另有无 bed 时的提示、1024 × 768 和 390 × 844 下的 Discover；每张图的说明和页面状态见 [`review/shots.json`](review/shots.json)。

## 5. 测试

| | 结果 |
|---|---|
| 阶段 03 验收（本机，含私有层）| 24 / 24 |
| 阶段 03 验收（仅公开种子）| 21 / 24（未过的 B01、B02、E02fix 与上一轮相同：都要用到本机知识层里的植物） |
| 之前各阶段回归 | 全部通过：Phase 01 45/45 · 28/28 · 23 项；Phase 02 42/42 · 13 项；02.1 23/23；02.2 20/20 · 68/68；后端 48 项；Engine 89/89（仅公开种子 49/89，按设计如此） |
| 线上检查 | 13 / 13（提交 `2170bd4`，`qa/live.json`）；9 张截图全部从线上页面截取，控制台无报错，请求计数为 0 |

验收脚本只改了一步：Duplicate / Remove 现在在 My Palette 里，B04 先进入该视图再点击。

## 6. 仍然存在的问题

1. **公开知识很薄。** 公开种子 287 种植物里只有 10 种有高度和冠幅，9 种有开花月份。草本草甸类的 Mix 因此大多按“典型尺寸”画，三个草甸方案看起来相近，开花条多数为空。这是数据问题，本轮按要求没有扩充数据库。
2. **起点是我离线写的示例**，不是模型输出，也不是设计推荐；植物搭配需要你审核。草甸和湿地两组用的是种子里只有名称的植物（来自 Oudolf 植物表），区域适用性未知，卡片上显示 “Site fit not known yet”。
3. **自由输入没有回应。** 没有 API 时，输入一句话只会得到“未连接”的提示。真正的 Intention 体验要等模型接入。
4. **比例编辑仍是数字框**（0–1）加 Preview，不是滑杆或直接在图上拖动。
5. **小窗口。** 1024 × 768 可用但 Intention 的问题卡片会盖住左栏下半部分；390 px 宽只保证不溢出，没有做手机版设计。
6. **Relationships / Site fit / Knowledge 三个标签页**只换了名称和顺序，内容仍是上一轮的表格。
7. 右侧编辑面板的措辞（“What this mix would need to know” 等）只做了少量清理。
8. Engine 状态词改成了平实说法（Concept / Sizes provisional / Ready to place；Suits part of this place / Site fit not known yet / No known mismatch），含义未变，需要你确认用词。
