# Land Kit 官方组件 · 阅读记录

2026-11-30 读取。来源只有 Land Kit 官方公开的组件参考页（landkit.design，标注版本 2.0）。旧的官方 Dropbox Paper 文档现在需要登录，没有读到；food4rhino 页面拒绝访问；没有读视频。**这里只记录文档写明的输入、输出和行为描述。它内部怎么算，文档没有写，也没有去找；本项目的三个求解器是独立实现，没有复制任何代码，也不声称与它的结果一致。**

| 官方组件 | 页面 |
|---|---|
| Fill Area with Plants（`+fillPLNTS[]`）| <https://www.landkit.design/landkit-components/fill-area-with-pattern-constrained-7djcd-cmc9h> |
| Fill Area with Pattern（`+fillPTRN[]`）| <https://www.landkit.design/landkit-components/fill-area-with-pattern-constrained-7djcd> |
| Layout Plant Row（`+ROW`）| <https://www.landkit.design/landkit-components/fill-area-with-pattern-constrained-7djcd-dydlg-d8zj8> |
| Add Plants Constrained（`[+PLNT]`）| <https://www.landkit.design/landkit-components/add-plants-constrained-tbem9> |
| Create Plant · Create Plants from CSV · Pack Plants · Create Niche | 同站点 `landkit-components/` 下 |

## 文档写明的

- **Plant**：radius、height、niche、self spacing（“与同种植物之间的间距”，CSV 页写的是**植株边界之间**的目标距离）、cluster radius（“种植组团的半径”）。weight 不是 Create Plant 的输入，而是植物属性 `w`（“该植物在配方 / mix 中的量”），可在 fill 组件上用 `weights` 覆盖。
- **Fill Area with Plants**：输入 area、environment、plants、`weights`、`packing_ratio`（默认 1.0，“手动调整”）、`fixed`（默认 False）、`constrained`（是否受 niche 约束，默认 True）、`buffer`（“与已有植物之间允许的距离”）。输出只有填好的 area。
- **Fill Area with Pattern**：按给定的点填充，“单株 self spacing 不起作用”；多一个 `tries`（每个点允许的尝试次数，默认 20），没有 `packing_ratio`；`fixed` 默认 True；多一个输出 `not filled`：因约束或尝试次数不够而没填上的点。
- **Layout Plant Row**：沿曲线成行，“按植物的 radius + spacing 堆叠”；多个植物时“随机排序”；输入 plants、curve、`spacing`、`fixed`（默认 True）；输出是植物，不是 area。没有 environment / niche / weights 输入。
- **Add Plants Constrained**：把植物加进 area，“当所有规则与参数都满足时”；输出 area 和 `invalid`（无效的位置）。
- **Niche**：约束名对应 environment 的图层，取值域加容差（cushion）。fill 可以不带 environment 运行，此时不检验 niche。

## 文档没有写的（因此这里不作任何假设）

seed；株数或覆盖率输出；边界内缩；洞与障碍物的处理；weights 换算成株数的公式；packing ratio 的确切含义；pattern 上每个点如何决定放哪种植物；row 上的距离是弧长还是弦长、首尾如何处理。

## 本项目的对应做法（独立设计，差异是有意的）

| Land Kit 文档里的概念 | 这里 |
|---|---|
| area + environment + plants | assignment 的目标区域（真实 bed / zone / 裁切区）+ Spatial Design output 的 fragment + Mix Contract 读取器给出的植物 |
| self spacing（同种、边界到边界）| Mix Contract 的间距规则：同一成员 2r + 边距；不同成员 rA + rB + max(边距)（合同 0.1 的决定）|
| weight | 合同的 `relative_count`：株数份额。实际株数、实际份额与偏差在结果里报告 |
| packing ratio | 未设时取 1 并记录；ρ 把中心距放大 1/√ρ（本项目自己的定义）|
| buffer（到已有植物）| 已有植株（其它 assignment、锁定的）按同一条间距规则避让；`bufferM` 在这里指到边界的额外距离（合同字段）|
| constrained / niche | 始终受约束：已知不适配不放；未知按策略放并标记 |
| pattern：self spacing 无效；`not filled` | 相同的两点；另外**不顶替**（文档没有说它怎么选植物；这里的规则是先定次序、放不了就留空）|
| row：radius + spacing 堆叠；多种植物随机排序 | 按弧长堆叠；**次序不随机**，用 Mix 声明的次序（显式单元或按份额）|
| fixed / Pack Plants | 没有全局松弛。先解的结果固定（row → pattern → fill），锁定的植株原地保留 |
| seed（文档未提）| 每个 assignment 必须记录 seed；同输入同 seed 结果相同 |
| 输出只有 area | 每株的坐标、成员、fragment、适配状态，加株数、份额偏差、未解决项和独立核查 |
