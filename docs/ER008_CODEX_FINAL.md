# ER-008 GT 交付记录

2026-12-28 · 分支 `feature/er008-codex-visual-redesign`，游戏与资源提交 `336356a`。桌面结果见下表。Android 实测和后续测试由项目方接手。以下图片均来自本项目的 Three.js 或 H5 实际运行画面。

![ER-008 GT 独立展车](evidence/er008_codex/interior-review/hero.jpg)

## 打开项目

- 用 Chrome 打开本地 `hybrid/html/game/carviewer.html`，可切换 16 个机位、拖动环绕、滚轮或双指缩放。开启自动旋转可看完整一圈。[独立入口](../hybrid/html/game/carviewer.html) · [正式 GLB](../game-engine/assets/car/ER008-GT.glb)
- 在 HBuilderX 打开项目根目录，从运行菜单启动浏览器或连接的手机。主菜单进入赛事选择，选择海景直道。独立打开 `hybrid/html/game/index.html` 可查看原生 WebView 所用的比赛页面，完整购买、解锁和存档流程需要 uni-app 宿主。
- 当前 `hybrid/html/game` 已包含最新产物。引擎源码修改后，在根目录用 `npm.cmd --prefix game-engine run typecheck` 和 `npm.cmd --prefix game-engine run build` 更新。只需要重建独立审核页时运行 `npm.cmd --prefix game-engine run review`。
- 原始提交标签为 `er008-codex-base`（2de5c2c）。原有 manifest 修改与两个 .miora 文件另有本地备份 `refs/backup/er008-codex-local`（f31a572），未进入本分支提交。见[接管审计及回滚方法](ER008_CODEX_ASSET_AUDIT.md)。

## 变更与实拍

| 阶段 | 实现和范围 | 证据 |
| --- | --- | --- |
| [资产审计](ER008_CODEX_ASSET_AUDIT.md) · 8e6450a | 正常入口原本已有真实 Car Concept，比赛缺资源时曾回退到拼装车。现在加载失败明确提示，保留旧源文件。 | [旧车](evidence/er008_codex/before/review.jpg) · [原回退](evidence/er008_codex/before/missing.jpg) · [当前缺资源处理](evidence/er008_codex/final/missing.jpg) |
| [首轮展车](ER008_CODEX_CAR_REVIEW.md) · 64193a6 | 通过 `game-engine/scripts/gt/` 在离线模型中切出独立包围、进气与散热开口，制作灯组、翼型、扩散器、排气、制动与胎面。 | [前灯](evidence/er008_codex/interior-review/head.jpg) · [车轮](evidence/er008_codex/interior-review/wheel.jpg) · [侧身](evidence/er008_codex/interior-review/side.jpg) · [车尾](evidence/er008_codex/interior-review/rear.jpg) |
| [车辆系统](ER008_CODEX_INTEGRATION.md) · a222f36 | `GTAsset.ts`、`GTAdapter.ts` 和 `GTDimensions.ts` 接入车轮、灯光、碰撞尺寸与成套相机。三种可选车仍各有参数和颜色，玩家车辆共用同一个 GT。 | [菜单](evidence/er008_codex/final-ui/menu.jpg) · [车库](evidence/er008_codex/final-ui/garage.jpg) · [比赛](evidence/er008_codex/final/grid.jpg) |
| [海景示范](ER008_CODEX_COAST.md) · dd735f2 | 更新海岸地貌、海水、沥青、护栏、天空、植被、度假建筑、灯塔、门架和阴影。保留 940 m 路线、s=900 m 冲线、四个检查点。其余四关保留原关卡设计。 | [海湾](evidence/er008_codex/coast/views/high-216.jpg) · [高速追尾](evidence/er008_codex/final/high-speed.jpg) |
| [七个界面](ER008_CODEX_UI.md) · 7f1a886 | 展厅、车库、赛事图、HUD、暂停、结算及设置统一排版，保留原有经济与解锁规则。 | [赛事](evidence/er008_codex/final-ui/events.jpg) · [设置](evidence/er008_codex/final-ui/settings.jpg) · [暂停](evidence/er008_codex/final/pause.jpg) · [结算](evidence/er008_codex/final/result.jpg) |
| [渲染优化](ER008_CODEX_RENDERING.md) · 6815f5e | 调整后处理目标、画布像素上限、暂停和空闲停绘、连续慢帧自动降档。阶段记录保留旧模型对照数据，本页下表为新版。 | [降档记录](evidence/er008_codex/adaptation/results.json) · [最新高画质](evidence/er008_codex/final-performance/high-grid.jpg) |
| [驾驶舱复验](ER008_CODEX_INTERIOR.md) · ae4732b → 336356a | 独立验收后接入曲面仪表台、方向盘、拨片和动态表盘。挡位、转速条与引擎共用五挡曲线。相机跟随坡度，驾驶舱关闭速度线和径向模糊，追尾的速度线留在两侧。 | [方向盘](evidence/er008_codex/interior-review/rim.jpg) · [转向](evidence/er008_codex/cockpit/right.jpg) · [倒车](evidence/er008_codex/cockpit/reverse.jpg) · [上坡](evidence/er008_codex/cockpit/hill.jpg) |

![驾驶位高速实拍](evidence/er008_codex/cockpit/coast.jpg)

## 资产准入与许可

原始概念车为 Eric Chadwick / Darmstadt Graphics Group GmbH 的 Car Concept，CC BY 4.0 允许商用和改编，分发须保留作者、来源、许可链接和修改说明。已移除原车牌及胎侧商标图。设置页含[署名](evidence/er008_codex/final-ui/credits.jpg)。未购买资源。[模型制作和署名](../game-engine/assets/car/ER008-GT.md) · [海景 CC0、字体 OFL 登记](ASSET_LICENSES.md) · [第三方声明](THIRD_PARTY_NOTICES.md)

- 开发侧视觉与结构复验 **PASS**。最终视觉决定由项目方作出。[独立测量](evidence/er008_codex/interior-review/measurements.json)记录完整旋转、缩放、16 个机位、轮轴层级和验证器 0 错误、0 警告。第一轮及第二轮均先做独立展示再接入。
- 当前 GLB 为 5,130,840 字节，195,763 三角面，106 网格，27 材质，7 张内嵌图。合批后 78 个网格。SHA-256 为 `b1d681fb98fbef41a0bc18fe7298f6952267c578085b9118d6513509f7857768`。
- 长宽高 4.762 × 2.165 × 1.338 m，车头沿 −Z，轮胎接地面 Y=0，轮胎半径 0.40128 m，轴距 2.925 m，碰撞半宽 1.055 m，眼位 (0, 1.063, −0.185) m。固定卡钳随前轮转向，独立于滚转轴。

## 最终实测

| 项目 | 状态 | 记录 |
| --- | --- | --- |
| TypeScript、Vite 正式构建、独立展车构建 | PASS | 输出包含同一辆 5,130,840 字节的 GT。 |
| [驾驶回归 10 项](evidence/er008_codex/final/results.json) | PASS | 统一 GLB、油门、车轮、刹车、[漂移](evidence/er008_codex/final/drift.jpg)、[碰撞](evidence/er008_codex/final/guard.jpg)、双视角、倒车、重置、暂停、模拟双触点、完赛、其余关卡启动、缺资源和控制台。 |
| [驾驶舱 6 项](evidence/er008_codex/cockpit/results.json) | PASS | 方向盘转至 ±1.872 rad 并回正，前轮 ±0.39 rad。仪表与速度快照一致，R、3、5 挡、高速切换与爬坡均有实拍。 |
| [H5 宿主 9 项](evidence/er008_codex/final-ui/results.json) | PASS | 隔离测试存档，购买、升级、余额不足、设置持久化、赛事、触控模拟、通关解锁、超时重试。1440 × 810、640 × 320 及 844 × 390 模拟安全区。 |
| [HBuilderX 4.87 资源编译](evidence/er008_codex/final/build.json) | PASS | H5 与 App 产物分别核对 25 个静态文件、模型及引擎哈希，App 含两个横屏方向和全屏恢复调用。Browserslist 数据有过期提示。 |
| 长时间连续运行 | NOT TESTED | 应项目方接手测试，已停止循环，单局数据仅作性能参考。 |
| APK 打包安装、Android 系统 WebView 和硬件实测 | NOT TESTED | ADB 曾识别 PKS110，但未在设备运行本游戏。未上传云端或安装 APK。真机系统栏、安全区、触控、帧率、内存、发热和长期稳定性均待实测。 |

### GTX 1650 性能

[原始数据](evidence/er008_codex/final-performance/results.json)来自 Chrome 159、WebGL 2 / ANGLE D3D11，1440 × 810，DPR 1。各档独立上下文，关闭声音，以实际油门到达终点，检查四道门与结算停绘。计时取浏览器动画回调间隔。每行一局，首帧计入页面初始化，不同上下文可能共享缓存。

| 档位 | 状态 | GLB 解析 / 首帧 ms | 平均 FPS | 帧间隔 P95 / 最大 ms | 绘制调用中位数 | 渲染三角面中位数 | 回收后 JS 堆 MiB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 高 | PASS | 59 / 1368 | 59.81 | 17 / 83.3 | 175 | 482,678 | 8.40 |
| 中 | PASS | 61 / 468 | 60.02 | 17 / 17.3 | 161 | 482,664 | 8.23 |
| 低 | PASS | 62 / 543 | 60.02 | 17 / 17.3 | 139 | 389,371 | 7.85 |
| 高，关闭实时阴影 | PASS | 62 / 435 | 60.02 | 17 / 17.3 | 155 | 390,447 | 8.04 |

高档阴影对照的绘制量相差 20 次调用、92,231 面。车辆纹理约 9.83 MiB，海景纹理按高、中、低档估算约 44.33、32.33、16 MiB。数值不含全部 GPU 分配。JS 堆也不代表进程内存。高档单帧最长 83.3 ms，平均帧率不能排除偶发卡顿。
