# ER-008 车辆资产接管审计

2026-12-27，Windows 工作区 `D:\ExtremeRush`。以下行号与截图都对应接管基线 `2de5c2c`，不代表改造后的结果。

## 回滚与范围

- PASS · 从本地 master 建立 `feature/er008-codex-visual-redesign`，原提交保留在 `er008-codex-base`。近期提交依次为 2de5c2c 广告开关、f2da34e 海岸、dcc5246 展厅、6e0da68 文档、4d70ad4 CarConcept 接入。
- PASS · 原暂存区为空。原有 `manifest.json` 修改（含 dSYMs、ad 等）、`docs/evidence/er008_race/race_coast_highspeed.miora` 和根目录 `阶段0环境审计和项目搭建.miora` 用独立 Git 索引和原始字节建立本地备份 `refs/backup/er008-codex-local`（f31a572），对三个 blob 逐个核对。三者仍在原工作区，未进入功能分支提交。忽略的缓存、已有导出、原模型均原地保留。
- 要在旁边找回旧版本，可在根目录执行 `git worktree add --detach ../ExtremeRush-pre008 er008-codex-base`。若需要连同三份本地文件一起查看，将最后的引用换为 `refs/backup/er008-codex-local`。精确字节在该引用的 Git blob 中。不要覆盖当前工作区。

## 实际调用链

| 入口 | 基线源文件与行为 |
| --- | --- |
| 主菜单 | `pages/index/index.vue:24` → `common/showroomBridge.js:20` → `hybrid/html/game/showroom.html?mode=menu` |
| 车库 | `pages/garage/garage.vue:23` → 同一页面 mode=garage。两者均在 `game-engine/src/showroom/main.ts:154` 等待模板，`game-engine/src/showroom/Showroom.ts:559` 创建实例。加载失败显示错误。 |
| 比赛 | `pages/game/game.vue:89` → `hybrid/html/game/index.html` → `game-engine/src/main.ts:111` → `game-engine/src/gameplay/RacingScene.ts:332`。加载失败继续进入旧车工厂。 |
| 原审核页 | `game-engine/public/carviewer.html:166` → `game-engine/src/carviewer/main.ts:49`。沿用 Showroom 的 studio 模式。可拖动水平角，没有捏合、滚轮缩放和灯组专用镜头。 |
| 资源 | `game-engine/scripts/embed-car.mjs` 将 GLB 转为 JS 中的 base64。上述三个 HTML 通过经典脚本共用 `hybrid/html/game/assets/carconcept-data.js`。解码后与源 GLB 的字节完全相同。`game-engine/src/vehicle/CarGltf.ts:116` 用 GLTFLoader.parseAsync 解析，克隆模板，共用几何。 |
| 回退 | `game-engine/src/vehicle/CarGltf.ts:563` 在模板为空时调用 `game-engine/src/vehicle/CarModel.ts:413`。后者包含自制车身曲面及 BoxGeometry（380、771）、CylinderGeometry（716、820）等组件。拦截模型脚本后已复现这条路径。正常加载时三处玩家车均为真实 GLB。 |

## 资产与形体证据

`git ls-files "*.glb" "*.gltf" "*.fbx" "*.obj" "*.blend"` 仅列出 `game-engine/assets/car/CarConcept.glb`。另以 rg 的 --hidden --no-ignore 查工作目录，发现忽略目录 `.tmp-test/cars2/CarConcept.glb` 以及 `.tmp-test/cars/` 下 1990s-supercar、gt-race-car、supercar-with-scissor-doors、supercar、track-only-hypercar、widebody-supercar 六个 GLB。逐个读 JSON 块，后六个各只有 1 节点、1 网格、1 材质，没有独立轮组，未引入。未发现另存的 GLTF、OBJ、FBX 车辆。

源 GLB 11,778,688 字节，SHA-256 为 `c272098089d78c5cd9fd9f24ff50ee8acf8d932c55f2d55fc10adb6c8998966b`。读取 GLB 第一个 JSON 块，按 meshes[].primitives[].indices 对应的 accessor.count / 3 求和。101 节点、97 个 mesh、109 个 primitive、213,347 三角面。29 条材质记录（含变体），默认显示 23 种，14 张内嵌图。以下编号从 0 开始。

| 部位 | 检查结果和问题 |
| --- | --- |
| 曲面、比例 | BodyHood 网格 42 有 13,296 面，BodyRearPanelsColor1 网格 33 有 12,984 面。连续曲面和成形轮拱可用。旧版按旋转过的局部包围盒估计出 4.55 × 2.84 × 1.37 m，宽度和轮径不能直接作为碰撞依据。 |
| 轮胎与制动 | WheelFrontL/R、WheelRearL/R 分别是节点 80、85、90、95。前轮原始矩阵第一列约 (0.866, −0.5, 0)，静止已有约 −30° 偏角。胎侧网格局部半径约 0.361 m，计入完整胎面后约 0.384 m，审核页却报 0.558 m。每轮轮圈 12,176 面，轮胎仅 504 面，有胎纹贴图。原 spin.attach(node) 连卡钳一起旋转。 |
| 前后保险杠、侧裙 | 前后覆盖面与钣金连为一体，缺独立保险杠和有深度的制动风道。BodyPanelsColor2 有底部侧裙。BodyHoodTopgrill、左右门把和镜壳存在。无独立后翼，旧 wing 镜头只拍到车尾。 |
| 灯组、玻璃 | Headlights 网格 47 仅 288 面，Taillights 网格 38 仅 224 面，发光面缺少光学层次。挡风、门窗、后三角窗与后风挡有独立几何。原模板把 transmission 换为透明清漆；内饰和后视镜齐全。 |
| PBR 与性能 | 有 AO、法线、刹车盘、胎侧和胎纹图。雨刷网格 3 单独占 24,336 面。橙色车漆近看噪点重。反射、阴影和后处理均有额外成本，审核页实测单帧 326 次调用，623,482 个渲染三角形，不等于单车面数。 |

## 实测与打包

在 Chrome 的本地 file 协议下，WebGL 2 / ANGLE D3D11 / NVIDIA GeForce GTX 1650，1366 × 720。使用 Playwright 启动独立无头浏览器，截取整个页面，保存 [原始运行记录](evidence/er008_codex/before/baseline.json)。下列数据为单次取样，不能推断持续帧率或 Android 表现。

| 项目 | 结果 | 证据 |
| --- | --- | --- |
| GLB 解析、页面启动 | PASS | [审核](evidence/er008_codex/before/review.jpg) · [菜单](evidence/er008_codex/before/menu.jpg) · [车库](evidence/er008_codex/before/garage.jpg) · [比赛](evidence/er008_codex/before/race.jpg) |
| 缺失资源时保持正式车辆一致性 | FAIL | [仅拦截 carconcept-data.js 的比赛](evidence/er008_codex/before/missing.jpg)，日志记录程序化回退。 |
| 原车造型验收 | FAIL | 轮组偏转、投影悬空感、前后覆盖件与灯组细节不足，缺尾翼。 |
| Android 真机 | NOT TESTED | HBuilderX launcher-tools 的 adb devices -l 无已连接设备。 |

引擎位于 `game-engine/`，Node 22.19.0、Three.js 0.188.0。该目录执行 `npm run typecheck`、`npm run build`，Vite IIFE 构建和 copy-html.mjs 生成已纳入版本管理的 `hybrid/html/game/`。外层为 HBuilderX 4.87 导入根目录的 uni-app Vue 3 工程，`pages.json` 管路由，`manifest.json` 的 Android minSdk 24、targetSdk 34。HBuilderX 运行到手机或导出 appResource；签名 APK 另走发行的 Android 打包流程，生成的资源包不等于 APK。接管阶段不触发云上传或签名。

## 选型决定

采用已建模并可追溯的 [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) 作供体。Eric Chadwick，Darmstadt Graphics Group GmbH，2024，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。允许商业使用、修改和再分发，须署名并说明改动。见 `game-engine/assets/car/metadata.json`、`LICENSE.md`、`SOURCE.md`。商标除外，旧版只在解析后替换车牌，原图仍进入包内。新派生资产应移除原车牌图片，独立展车先验收，再接入正式入口。
