# ExtremeRush · ER-011 大型赛道交付

2026-12-28　[GitHub](https://github.com/8926-jip/ExtremeRush) · [离线实跑图册](ER011_GALLERY.html) · [文件清单](ER011_FILES.tsv) · [实测性能](ER011_PERFORMANCE.md) · [安装包与设备](ER011_ANDROID.md)

三条样板赛道都已接入「开始游戏 → 长途挑战」。三条主路合计 **40,732.918 m**，20 个区域、6 处分岔、43 个检查点。保留经典五关及其解锁顺序。桌面端完整流程 **PASS**，独立 WebView 测试 APK 构建 **PASS**。设备连接 **BLOCKED**，Android 真机 **NOT TESTED**。本轮没有启动其余九张地图的制作。

![图册中的实际飞跃与全程轨迹](evidence/er011/host/gallery/1440.jpg)

## 路线与时间

| 地图 | 三维铺装 | 高度范围 | 区域 / 门 | 谨慎主线 | 高速双捷径 | 低档混合 | 最终包解包后高速主线 |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| [天空之环](ER011_SKY_RING.md) | 14,485.523 m | 278–465.376 m | 6 / 16 | [10:23.12](evidence/er011/sky-ring/drive/finish.jpg) | [05:11.56](evidence/er011/sky-ring/alternate/finish.jpg) | [05:13.92](evidence/er011/sky-ring/compact/finish.jpg) | [05:15.87](evidence/er011/host/final-drive/finish-sky-ring.jpg) |
| [机械炼狱](ER011_IRON_INFERNO.md) | 11,715.492 m | 38–115.323 m | 6 / 13 | [11:43.47](evidence/er011/iron-inferno/drive/finish.jpg) | [04:44.40](evidence/er011/iron-inferno/alternate/finish.jpg) | [04:44.40](evidence/er011/iron-inferno/compact/finish.jpg) | [04:49.65](evidence/er011/host/final-drive/finish-iron-inferno.jpg) |
| [海岸狂飙](ER011_COAST_RUSH.md) | 14,531.903 m | −46–177 m | 8 / 14 | [10:46.45](evidence/er011/coast-rush/drive/finish.jpg) | [05:59.18](evidence/er011/coast-rush/alternate/finish.jpg) | [05:59.38](evidence/er011/coast-rush/compact/finish.jpg) | [06:09.28](evidence/er011/host/final-drive/finish-coast-rush.jpg) |

- **规模 PASS**。从出生位到终点按 1 m 间隔积算三维路面弦长。排除远景、支路重复加总、终点后缓冲和腾空缺口。天空另有 60.170 m 空隙。主路分别为一次通过的升高环轨、多层工业道路、沿海公路，车流循环不会增加路线长度。这是有边界的长途竞速与分路挑战。
- **时长有条件达标**。谨慎巡航目标速度按图约 62–82 km/h，三图都进入 10–20 分钟区间。高速跑法约 4 分 44 秒至 6 分 09 秒，短于目标。计时为游戏内实跑，采用输入脚本，未加速时钟、跳点、设置成绩或拖延等候。不能用脚本时长代表真人中位数。真人体验 **NOT TESTED**。
- **玩法 PASS**。浏览器分阶段共有 16 次完整驾驶，包含上表 12 次、[选图首轮三次](evidence/er011/host/results/results.json)及[机械低档单独重跑](evidence/er011/iron-inferno/compact-recheck/results.json)。每次都过完本图所有检查点，零复位、零跌落。失败、漏门和重试在专项中通过调试定位单独验证。图册内标有「区域」「专项」的截图也包含定位画面。
- **路线组合 PASS**。每图三个出战配置 × 30/60 Hz × 谨慎/高速 × 两处分岔四种组合，共 144 次固定步长模拟，未计入上述 16 次。双主线、双支线见各图报告。交叉走法见[天空](evidence/er011/sky-ring/mixed/results.json)、[机械](evidence/er011/iron-inferno/mixed/results.json)、[海岸](evidence/er011/coast-rush/mixed/results.json)。
- **画面核验范围**。桌面已采集三图 17、23、32 个定点视角，实际渲染和车辆支撑检查 **PASS**。远山、岩壁、树冠、观众、厂房等仍有分面或重复。检查覆盖抽样位置、行车记录及专项，不能保证所有角度没有穿模或遮挡。商业级视觉主观验收 **NOT TESTED**。

## 逐图证据

三份地图报告逐区列出截图、控制点和捷径。可查阅[汇总核对结果](evidence/er011/host/delivery/results.json)。可在本地浏览器打开 [219 张实拍](ER011_GALLERY.html)，切换地图、主路、双捷径、混合路线、区域、专项和结算。点击大图打开原件。首测图册在 844 px 横屏溢出 **FAIL**。修正网格最小宽度后，[三种宽度和全部图片解码复测](evidence/er011/host/gallery/results.json) **PASS**。

| 地图 | 全程及采样 | 两处分岔 | 独有交互 |
| --- | --- | --- | --- |
| 天空之环 | [全图](evidence/er011/sky-ring/flow/atlas.jpg) · [节点](evidence/er011/sky-ring/route.json) · [坐标](evidence/er011/sky-ring/stations.csv) | [风帆捷径](evidence/er011/sky-ring/alternate/branch-1.jpg) · [飞跃近道](evidence/er011/sky-ring/alternate/branch-2.jpg) | [立体环轨](evidence/er011/sky-ring/views/ring.jpg) · [连续飞跃](evidence/er011/sky-ring/drive/air-10299.jpg) · [失败恢复](evidence/er011/sky-ring/flow/results.json) |
| 机械炼狱 | [全图](evidence/er011/iron-inferno/flow/atlas.jpg) · [节点](evidence/er011/iron-inferno/route.json) · [坐标](evidence/er011/iron-inferno/stations.csv) | [检修近道](evidence/er011/iron-inferno/alternate/branch-1.jpg) · [横移桥捷径](evidence/er011/iron-inferno/alternate/branch-2.jpg) | [七类机关 23 处](evidence/er011/iron-inferno/mechanisms/results.json) · [巨锤](evidence/er011/iron-inferno/mechanisms/hammer-across.jpg) · [窄桥失去支撑](evidence/er011/iron-inferno/mechanisms/neck-fall.jpg) |
| 海岸狂飙 | [全图](evidence/er011/coast-rush/flow/atlas.jpg) · [节点](evidence/er011/coast-rush/route.json) · [坐标](evidence/er011/coast-rush/stations.csv) | [山腰快线](evidence/er011/coast-rush/alternate/branch-1.jpg) · [崖壁近道](evidence/er011/coast-rush/alternate/branch-2.jpg) | [跨海桥](evidence/er011/coast-rush/views/bridge.jpg) · [海底隧道](evidence/er011/coast-rush/views/deep.jpg) · [车流跟车、碰撞与超车](evidence/er011/coast-rush/traffic/results.json) |

## 提交与回滚

工作分支 `feature/er011-large-scale-maps`，远端交付分支 `origin/main`。保留原 `master`、`feature/er008-codex-visual-redesign`、本地标签 `er011-base` 和本地现场备份 `refs/backup/er011-local`。对空远端只推送 main 的当前提交和其祖先，整包超时后改为分批快进。未强推或上传本地备份引用。现场 `manifest.json` 和两份原有未跟踪文件继续留在本地。可用 `git worktree add --detach ../ExtremeRush-pre011 dba9f52` 在另一目录查看基线，不干扰工作区。

| 阶段 | 提交 | 说明 |
| --- | --- | --- |
| 接管 | f10ea1b | [审计与原始五关](ER011_MAP_AUDIT.md) |
| 架构 | d37c075 | [架构和扩展边界](ER011_MAP_ARCHITECTURE.md) · [8 项逻辑夹具](evidence/er011/foundation.json) |
| 天空 | ac74702、0ef49b8 | 六区、飞跃、主路和双捷径 |
| 机械 | c29c3ae、83c7389 | 七类动态机关、双分岔和主线 |
| 海岸 | f00959e | 八区、四组隧道口检查、桥隧和车流 |
| 选图 | 1a014ee | [选图、解锁、实际成绩与升级](ER011_MAP_SELECTION.md) |
| Android 与修正 | bf506a5 | 独立测试包、H5 离线修正、按车辆里程收起近处与车后金币 |
| 复测 | aef2394、c4a7385 | 混合走法、最终包文件实跑、独立复测、图册和性能表 |

完整增改清单见 [ER011_FILES.tsv](ER011_FILES.tsv)，可用 `git diff --name-status dba9f52 HEAD` 和 `git log --oneline dba9f52..HEAD` 核对，包含最终文档提交。驾驶物理、摄像机、赛车源资产、声音和发行密钥均未修改。最小接入涉及 `RacingScene.ts` 选择新旧赛道、支撑、机关响应、重生和过门，`GameApp.ts` 与 `Hud.ts` 更新分区提示和暂停地图，`Entities.ts` 仅在提供长图里程时启用金币可见范围。

新增游戏文件资产为 `static/er011/` 下天空、机械、海岸各一张 Three.js 实景 JPG 和路线 SVG。其余由程序生成，另有离线测试包图标。无新增第三方资源。[资产清单与商用条件](ASSET_LICENSES.md) · [第三方声明](THIRD_PARTY_NOTICES.md) · [CC BY 4.0 车辆及改编署名](../game-engine/assets/car/ER008-GT.md)。

## 复验和剩余风险

运行环境为本机 Node 22、Chrome 和 HBuilderX 4.87。以下命令在根目录运行，不带 --save 的测试输出进入忽略目录。完整三图两组实时驾驶会持续约 49 分钟。

```powershell
npm.cmd --prefix game-engine run typecheck
node game-engine/scripts/maps/meta.mjs
node game-engine/scripts/maps/foundation.mjs
foreach ($id in @('sky-ring','iron-inferno','coast-rush')) {
  node game-engine/scripts/maps/verify.mjs $id
  node game-engine/scripts/maps/simulation.mjs $id --mixed
}
node game-engine/scripts/maps/pickups.mjs
node game-engine/scripts/maps/check-gallery.mjs
node game-engine/scripts/maps/check-delivery.mjs
```

[真实构建与设备检查表](ER011_ANDROID.md)说明 APK 与 WGT 的用途。正式 uni-app 发行 APK **BLOCKED**。没有 Android 设备结果，触控、人手操控、系统栏、跨场景内存和温升仍需实机。桌面出现过长帧，详见[性能报告](ER011_PERFORMANCE.md)。优先在手机上完成连续三图、机械通行窗口、碰撞、重试、存档与热稳定性测试，再按实测决定地图分区及阴影预算。待三图验收之后再扩展九图。
