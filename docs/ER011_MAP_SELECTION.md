# ER-011 地图选择与宿主联调

## 入口与存档

- `pages/levels/levels.vue` 首屏为长途挑战。三张样板地图直接开放，五张经典图仍按原顺序解锁。点击右栏切换实景、难度、主题、标签、里程、区域数、捷径数、时限和最佳成绩，点击开始比赛进入所选地图。窄屏隐藏评级阈值，保留路线与操作。
- `common/mapCatalog.js`、`static/er011/*.svg` 由 `game-engine/scripts/maps/meta.ts` 从路线定义和实测三维铺装长度生成。示意图主线白色、分支青色、终点橙色，以 12 m 步长取样，横向偏移在图面纵轴最多放大 2.7 倍。暂停地图与里程使用真实坐标。三张 JPG 来自同一赛车、道路和环境的[实景摄影参数](evidence/er011/host/previews/results.json)。
- `pages/game/game.vue` 检查关卡 id 和结果归属。`game-engine/src/gameplay/Levels.ts` 与 `track/levelSpecs.ts` 拒绝未知 id。原有数值关卡 1–5 保留，新增 6–8。`common/progress.js` 和 `game-engine/src/showroom/main.ts` 统一八图记录及进度。无须清空旧存档。
- `game-engine/public/showroom.*` 和 `hybrid/html/game/` 对应入口与离线产物。`build-host.mjs` 与 `check-ui.mjs` 覆盖新资源和菜单流程。

## HBuilderX 4.87 和 Chrome 159 实测

**PASS** [H5 和 App 资源编译](evidence/er011/host/build.json)。每个平台核对 31 个文件、内嵌 GT 原模型和引擎哈希。App 双向横屏与沉浸式调用已做静态检查。编译使用本地清单快照，现场既有的 iOS 和广告配置没有进入提交。此处只测编译和桌面浏览器。

**PASS** [八图导航](evidence/er011/host/navigation/results.json)。在独立浏览器档案预置五张已通关经典图，逐图点击开始，检查 URL、比赛 id 和实际加载的 World，暂停后回到主菜单。错误 id [回到选择](evidence/er011/host/navigation/invalid-selection.jpg)，不创建旧地图。另用空存档完成[九项经典回归](evidence/er011/host/classic/results.json)，包含锁定、触控油门、结算解锁、超时重试、设置、车库交易和横屏安全区。

**PASS** [空存档按键全程](evidence/er011/host/results/results.json)。从编译的 H5 主菜单触控进入，每图仅打开诊断读数并用自动键盘驾驶，不跳点、无写入进度、无复位。点击到读取就绪状态包括页面切换和首帧等待，单次计时不代表平均耗时。奖励列为捡取金币与评级奖励之和。

| 地图 | 点击到就绪 | 检查点 | 计时 | 奖励 / 余额 | 宽屏 / 小屏 | 实测证据 |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| 天空之环 | 2758 ms | 16/16 | 05:16.16 | 169 / 169 | [1280](evidence/er011/host/navigation/choose-sky-ring.jpg) · [640](evidence/er011/host/navigation/compact-sky-ring.jpg) | [冲线](evidence/er011/host/results/finish-sky-ring.jpg) · [记录](evidence/er011/host/results/saved-sky-ring.jpg) |
| 机械炼狱 | 991 ms | 13/13 | 04:44.39 | 170 / 339 | [1280](evidence/er011/host/navigation/choose-iron-inferno.jpg) · [640](evidence/er011/host/navigation/compact-iron-inferno.jpg) | [冲线](evidence/er011/host/results/finish-iron-inferno.jpg) · [记录](evidence/er011/host/results/saved-iron-inferno.jpg) |
| 海岸狂飙 | 1361 ms | 14/14 | 05:59.16 | 178 / 517 | [1280](evidence/er011/host/navigation/choose-coast-rush.jpg) · [640](evidence/er011/host/navigation/compact-coast-rush.jpg) | [冲线](evidence/er011/host/results/finish-coast-rush.jpg) · [记录](evidence/er011/host/results/saved-coast-rush.jpg) |

刷新后[进度 3 / 8](evidence/er011/host/results/reloaded.jpg)，升级引擎花费 60，三图清关数据逐项一致。三套宿主测试错误列表均为空。Android 设备在此阶段 **NOT TESTED**。

## 最终离线包回归

上表保留选图提交 1a014ee 的原始成绩。金币可见性与离线预加载调整后，针对最终 APK 的解包文件重新跑完 [八图导航](evidence/er011/host/final-nav/results.json)、[三次全程与升级后存档](evidence/er011/host/final-drive/results.json)及[经典回归](evidence/er011/host/final-classic/results.json)。三项 **PASS**。末次余额依序 168、338、458，逐秒指标见[性能记录](ER011_PERFORMANCE.md)。Android 真机 **NOT TESTED**。

## 复测

在根目录执行以下命令。将 `<H5>` 替换成构建输出 Workspace 下的 h5 目录。默认测试不覆盖交付证据。

```powershell
node game-engine/scripts/maps/meta.mjs
npm.cmd --prefix game-engine run typecheck
node game-engine/scripts/build-host.mjs "$env:HBUILDERX_HOME"
node game-engine/scripts/check-ui.mjs "<H5>" --name=classic
node game-engine/scripts/maps/host-check.mjs "<H5>"
node game-engine/scripts/maps/host-check.mjs "<H5>" --drive
```
