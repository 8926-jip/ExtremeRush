# ER-011 大型地图接管审计

2026-12-28，Windows 工作区 `D:\ExtremeRush`。本页路径与行号对应接管前的 dba9f52，后续改动另记。

## 安全接管

- **PASS** 从 `feature/er008-codex-visual-redesign` 建立 `feature/er011-large-scale-maps`。原 HEAD 为 dba9f52821f555cb28cd64505e8cce912f761408，已标记 `er011-base`。此前三次提交分别是 dba9f52 交接、336356a 驾驶舱和 ae4732b 独立模型。
- **PASS** 暂存区空。已用独立 Git index、`hash-object --no-filters` 和 `commit-tree` 备份现场至本地 `refs/backup/er011-local`（118da709bb4bb9dd0b5dc3d3192ca6eb0bbb9399）。`manifest.json`、`docs/evidence/er008_race/race_coast_highspeed.miora` 与根目录 `阶段0环境审计和项目搭建.miora` 的原始字节均已比较。原件留在本地，忽略的导出、缓存等保留。可用 `git worktree add --detach ../ExtremeRush-pre011 er011-base` 在旁边查看初始版本。
- 根目录含 `App.vue`、`main.js`、`pages.json`、`manifest.json`、`common/`、`pages/`、`static/`、`game-engine/`、`hybrid/html/game/`、`docs/`。生成的 Vite IIFE 发布文件也由 Git 管理。

## 规模基线

Node 22.19.0 逐一实例化 `game-engine/src/track/levelSpecs.ts:279` 的 TRACK_SPECS 与 `TrackModel.ts` 中的 TrackModel。下表为[真实采样数据](evidence/er011/baseline.json)，单位 m，s 是平面里程坐标，差值含旧跳台间隙，不能作为新地图的实际铺装长度。

| 原始关卡 | 出生 / 冲线 | s 差 | 数据全长 | 高度范围 | 采样点 | 检查点 |
| --- | --- | --- | --- | --- | --- | --- |
| 海景直道 | 40 / 900 | 860 | 940 | 0 | 471 | 4 |
| 云端回环 | 24 / 1516 | 1492 | 1542 | 60–121.5 | 772 | 5 |
| 钢构回廊 | 24 / 706 | 682 | 728 | 0 | 365 | 4 |
| 山海长路 | 24 / 1770 | 1746 | 1800 | 0–18 | 901 | 4 |
| 峡谷试炼 | 24 / 1058 | 1034 | 1096 | 0–24 | 549 | 5 |

## 实际路径与限制

| 入口或模块 | 当前行为与风险 |
| --- | --- |
| 赛事选择与存档 | `pages/levels/levels.vue:108–290` 硬编码五关，id 经 `pages/game/game.vue:18–57` 转换。未知 id 回落海景直道。`common/progress.js:53,93,162,174` 及 `game-engine/src/showroom/main.ts:34,73` 都过滤白名单，遗漏新 id 会丢新成绩或误加载。 |
| WebView | `game-engine/src/main.ts:33,112–153` 解析关卡、预载 GT，海景关另解码 WebP。`src/gameplay/Levels.ts` 定义评级、时限和跌落上限，`src/gameplay/RacingScene.ts:270–335` 根据 getTrackSpec 建 Track 并创建车和物理。 |
| 路线 | `src/track/TrackModel.ts` 用常曲率圆弧、线性升降、2 m 步长和一条横向可用带。query 在上一里程 ±26 个采样段搜索，横向超过 26 m 会全图按平面最近点搜索。多层环道需保持当前层，分流后需独立支撑与护栏。 |
| 车辆 | `src/vehicle/VehiclePhysics.ts:189–376` 对 SupportQuery 两次采样，读取支撑、切线、护栏、坡度和平台带动，缺口起跳使用离开路面前的坡度。保留车辆、摄像机及数值，通过地图侧实现相同接口。 |
| 检查点与结算 | `RacingScene.ts:403–450,560–598,768–840` 的恢复按已过检查点 s，冲线只检查 s 与着地。分支需在安全合流后计进度，长图应校验全部检查点、采用局部坠落高度并避开机关重生。 |
| 分区与环境 | `src/track/Track.ts:69–152` 构造时生成全图路面、裙边、护栏、装饰和实体；`CoastShowcase.ts` 专为旧直道而建。直接放大将常驻沿线细节。需将廉价路径数据与近景、远景分开。 |
| 实体 | `src/track/Entities.ts:121–182,274–382` 支持金币、锤、横挡、桶和车流。`RacingScene.ts:844–944` 应用碰撞。升降、闸门与伸缩物缺少同步判定，旧挡板带冷却，不适合充当持续封闭的门。 |
| 渲染与销毁 | `src/core/GameApp.ts:81–125,267–335` 创建 WebGL 2、画质及后处理，退出释放渲染器和场景。长赛道还需在运行中释放分区，以及记录加载时间、活动资源和峰值。 |

## 资源、打包和决策

`git ls-files` 中 GLB 仅有 `game-engine/assets/car/{CarConcept,ER008-GT}.glb`。现役 GT 195,763 面，CC BY 4.0 改编，见[模型授权](../game-engine/assets/car/ER008-GT.md)。`game-engine/assets/coast/` 有 7 张 WebP，含已登记的 Poly Haven CC0 衍生物和自制植被，见[项目登记](ASSET_LICENSES.md)。本次优先复用和自制，不更换赛车。

HBuilderX 4.87，uni-app Vue 3，Three.js r188。引擎使用 `npm.cmd --prefix game-engine run build`，输出 `hybrid/html/game`。App 在 `App.vue:7–9` 恢复横屏及沉浸式，`pages.json:64` 横屏，`manifest.json:36–37` 为 minSdk 24 / targetSdk 34。资源构建与签名 APK、手机运行分开记录。审计时 ER-011 Android **NOT TESTED**。

保留技术栈及五条经典关卡。新地图通过可选的地图实现和现有 SupportQuery、RacingScene、进度消息对接，先单独验证路线、分区、机关时间函数和重置，再按天空、机械、海岸顺序开发。默认车极速 56 m/s，持续极速 12 km 理论仅约 214 s，平均 20 m/s 才需 10 分钟。完赛时长必须另测，不以超时阈值或脚本等待充数。
