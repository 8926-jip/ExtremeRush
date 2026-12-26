# 开发日志（DEVELOPMENT_LOG）

## 2026-12-26 阶段 0：环境和项目审计（commit ER-000）

- 审计本机环境：Windows 10 19045 / 16GB / GTX 1650；HBuilderX 4.87 已安装（E 盘）且已登录；Node 22.23.4、npm 10.9.9（npmmirror）、Git 2.55；C 盘余 9.3GB，项目放在 D 盘。
- 发现：`adb devices` 为空（无 Android 真机）；未安装 Android SDK/Android Studio；MuMu 模拟器未运行。
- `D:\ExtremeRush` 为空目录，无历史代码；初始化 Git，建立 `.gitignore`（忽略 node_modules、unpackage、.tmp-test 等，保留 hybrid 构建产物与 lock 文件）。
- 核对 uni-app 官方 web-view 文档：App 端本地网页必须放 `hybrid/html` 或 `static`，`src="/hybrid/html/xxx.html"`。
- 设计技术路径与风险清单（R1–R10）写入 `docs/STAGE0_AUDIT.md`。

## 2026-12-26 阶段 1：最小 3D 技术验证（commit ER-001）

### 完成内容

1. uni-app Vue3 外壳：首页（横屏风格入口）+ `pages/game/game.vue`（web-view 加载 `/hybrid/html/game/index.html`），AppID `__UNI__1E11F29` 写入 manifest，`globalStyle.pageOrientation = landscape`。
2. `game-engine/` 子工程：TypeScript + Vite 8.4.6 + three 0.188.0（精确版本 + package-lock.json）。
3. 构建方案：Vite lib 模式输出 **IIFE 经典脚本** `assets/game.js`（规避 `file://` 下 ES Module 的 CORS 拦截），`scripts/copy-html.mjs` 复制 `index.html` 与静态资源到 `hybrid/html/game/`。
4. 引擎模块：`Diagnostics`（WebGL2 检测/FPS）、`GameApp`（渲染器生命周期、rAF 循环、resize、可见性暂停、上下文丢失提示、完整 dispose）、`ValidationScene`（旋转立方体 + 贴图地面 + 灯光阴影 + 装饰环）、`ResourceChecker`（内联贴图/相对路径贴图/fetch JSON 三项检测）、`Hud`（HUD 与诊断输出）。
5. 页面兜底：脚本加载失败 / 运行时异常 / 8 秒超时均显示中文错误面板；WebGL2 不可用显示升级 WebView 提示。
6. 测试贴图 `grid.png` 由自研脚本 `scripts/gen-test-texture.mjs` 程序化生成（原创，无版权风险）。

### 验证结果（详见 TEST_REPORT.md）

- `tsc --noEmit` 通过；`npm run build` 成功（game.js 554.6KB，gzip 146.85KB）。
- 桌面 Chrome 159（GTX 1650 / ANGLE D3D11 / headless）：
  - `http://` 加载：WebGL2 ✓、Three r188、60 FPS、4 draw calls、资源 3/3 ✓，无控制台错误。
  - `file://` 加载：WebGL2 ✓、60 FPS、内联贴图 ✓；**相对路径贴图与 fetch JSON 被 CORS 拦截**（证实本地页面资源必须内联的策略）。
  - 负向：脚本缺失 → 显示「脚本资源加载失败」；禁用 WebGL → 显示「未检测到 WebGL 2」。
- HBuilderX CLI：项目被识别为 `UniApp_VUE`；`publish app-android --type appResource` 编译成功，hybrid 资源 4 个文件完整进入 `unpackage/resources/__UNI__1E11F29/www/hybrid/html/game/`，`app-service.js` 含 web-view src 与 `pageOrientation:"landscape"`。
- `publish web` 成功；H5 桌面验证：首页渲染 → 点击按钮跳转 `#/pages/game/game` → iframe 加载本地游戏页成功（60 FPS、资源 3/3）。
- 云打包：公共测试证书（type 1）被云端拒绝；改用**云端证书（type 3）**成功，APK 14,643,716 字节，包名 `com.extremerush.game`，APK 内含完整 hybrid 游戏页（仅 arm64-v8a）。
- Android 真机 / 模拟器：`adb devices` 为空；MuMu 模拟器 `MuMuManager launch` 返回 errcode 0 但进程未能启动（沙箱安全策略拦截其内部 wmic.exe 调用）。**真机 WebView/WebGL2/触屏/横屏/断网等均未实测（BLOCKED / NOT TESTED）**。

### 问题与修复记录

| 问题 | 原因 | 修复 |
| --- | --- | --- |
| Vite 8 构建报错 `transformWithEsbuild` 缺失 | Vite 8（Rolldown）不再内置 esbuild，`minify:'esbuild'` 触发 | 改为 `minify: true`（使用 oxc） |
| 控制台警告 `PCFSoftShadowMap has been removed` | Three.js r188 已移除该类 | 改用 `THREE.PCFShadowMap` |
| favicon 404 | 浏览器自动请求 `/favicon.ico` | `index.html` 加 `<link rel="icon" href="data:,">` |
| HBuilderX 首次导入显示 `ExtremeRush(Web)`，导出本地 App 资源报“不支持” | 导入时空目录被缓存为 Web 项目类型 | `cli project close` 后重新 `project open`，类型变为 `UniApp_VUE` |
| 云打包 type 1 报“公共测试证书不再支持” | DCloud 政策 | 改用 `--android.androidpacktype 3` 云端证书成功 |
| H5 验证脚本端口冲突 | 调试端口与 HTTP 服务端口相同 | 拆分端口后重跑通过 |

### 未决事项

- 需要用户连接 Android 真机并在 HBuilderX 中运行到 Android 基座 / 安装 APK，完成真机 WebView 与 WebGL 2 验证（操作步骤见 `docs/ANDROID_TEST_GUIDE.md`）。
- 真机验证通过后再开始阶段 2（基础赛车原型）。

## 2026-12-26 19:58 阶段 1 真机验证回传（T19–T22 PASS）
- 用户通过 HBuilderX 真机运行并回传 2 张截图（docs/evidence/stage1_android_realdevice_1.jpg / _2.jpg）。
- 实测：WebGL 2 可用、Adreno (TM) 840、Three.js r188、120/119 FPS、4 draw calls、1636×710、像素比 2.00、环境 file:// · Android WebView · dpr 3.25；资源「贴图(内联) ✓ 贴图(相对路径) ✓ JSON(fetch) ✗」。
- 新结论：Android WebView file:// 下相对路径贴图可用，但 fetch 仍被拦截 → 阶段 2 起运行期资源一律内联或 Canvas 程序化生成，不依赖任何文件请求。
- 未验证（保留 NOT TESTED）：断网启动、返回键、切后台恢复、长时间稳定性、APK 实际安装启动、中低端机性能；沉浸式全屏留阶段 7。

## 2026-12-26 20:20 阶段 2 基础赛车原型完成（ER-002 / ER-003）
- 新增引擎模块：core/ProceduralTextures、input/InputManager、vehicle/{VehiclePhysics,CarModel}、track/Track、camera/CameraSystem、ui/TouchControls、gameplay/RacingScene；重写 GameApp / Hud / main / index.html；删除阶段 1 验证场景、资源检测与测试贴图。
- 全部贴图改为运行时 Canvas 程序化生成（零外部图片 / JSON）；金属材质通过 PMREM 程序化环境图获得环境反射。
- 玩法原型：高架直道 4 车道（约 940m），4 检查点（-200/-400/-600/-780）、终点线 -860、桥面尽头 -900 后坠落；极速 202 km/h；护栏碰撞钳制 + 撞击减速；跌落重置最近检查点；追尾 / 驾驶舱双视角（C 键或触屏切换，不重置车辆）；触屏 转向 / 油门 / 刹车 / 视角 / 重置 / 暂停 + 速度表 + 进度条 + 可展开诊断。
- 自动化验证（Chrome 159 headless + CDP 真实键盘 / 触摸事件）：32/32 PASS（docs/evidence/stage2-results.json）；桌面 47 draw calls、10,366 三角形、51 FPS（headless）；file:// 加载 PASS。
- 过程中修掉：spawn=final 检查点下标 off-by-one、暂停时诊断未同步、恢复后 rAF 未重启、驾驶舱看到头灯 / 前轮穿帮、远岛过大过亮、低速转向过灵、无环境反射金属发黑。
- HBuilderX appResource 导出成功：unpackage 资源包内 hybrid 仅 index.html + assets/game.js（623,614 字节）。
- NOT TESTED：Android 真机阶段 2 回归（触屏手感 / 驾驶舱 / FPS）、H5 外壳回归、阶段 2 APK 云打包、中低端机性能。用户在真机按 docs/ANDROID_TEST_GUIDE_STAGE2.md 回传后再进阶段 3。

## 2026-12-26 20:25 阶段 2 真机回归（用户回传 3 张 Android 截图，判定通过）
- 真机实测（骁龙机型 · WebView · 横屏）：61 / 64 / 72 FPS；追尾与驾驶舱双视角正常；触屏油门/转向、冲线（113 km/h 过终点）、进度 100%、重置均正常。
- 证据：docs/evidence/stage2_android_finish_crossing.jpg、stage2_android_cockpit_view.jpg、stage2_android_chase_after_reset.jpg。
- 截图暴露 1 个真实缺陷（已在阶段 3 修复，见 ER-004）：冲线后按「重置」回到最后检查点（进度 80%），顶部仍显示「已冲线」且无法再次触发终点 —— 根因是 resetVehicle 未清理 finished 标记、阶段 2 无正式流程状态机。阶段 3 改为 countdown/racing/finished/failed 状态机：结算后冻结并弹结算面板；重新开始统一清空 finished / 计时 / 检查点 / 拱门颜色（T11 / T19 / T20 验证）。
- 观感问题：已通过检查点拱门自发光 0x35ff8f @1.5 过亮，近距离像荧光绿巨柱；阶段 3 调为暗绿 0x2fd17a @0.38（待真机复查）。
- 未验证保留：断网启动、返回键、切后台恢复、长稳；阶段 2 APK 云打包（留阶段 7）。

## 2026-12-26 20:46 阶段 3 游戏基础系统完成（ER-004 / ER-004b）
- 新增引擎模块：audio/Sfx（Web Audio 程序化音效，手势解锁）、core/Settings（画质档位 / query 解析 / 最佳成绩）、core/PlatformBridge（uni.postMessage → iframe → plus 兜底）、gameplay/Levels（关卡配置与评级）；RacingScene 重写为 countdown/racing/finished/failed 状态机（计时、检查点分段、冲线评级、超时 / 跌落判负、restart）；Hud / GameApp / main / index.html / Track（拱门亮度与 resetCheckpoints）同步改造。
- uni-app：首页改为主菜单；新增 pages/levels/levels（关卡入口：海景直道 + 四玩法占位）、pages/settings/settings（音效 / 画质）；game.vue 支持 query 传参与 exit/result 消息（最佳成绩写 uni storage）；pages.json 注册新页面。
- 修复阶段 2 真机暴露的问题：冲线后重置残留「已冲线」→ 状态机后结算冻结 + 重开清零（T19/T20）；检查点拱门荧光绿过亮 → 暗绿 0.38（待真机复查）；倒计时数字提前消失空档 → 数字由下一次调用替换（探针脚本验证时间线连续）。
- 自动化验证：引擎主流程 29/29 PASS（verify-stage3.mjs，docs/evidence/stage3-results.json）；uni-app 外壳 H5 6/6 PASS（verify-h5-stage3.mjs，stage3-h5-results.json，含设置→游戏 query 生效回路、iframe 传参、最佳成绩 → 只读验证截断后通过）。HBuilderX appResource 导出成功（4 页面 + 新 game.js 638,824 字节入包）；publish web 编译成功。
- NOT TESTED：阶段 3 Android 真机（触屏手感 / 音效出声 / 结算与暂停外观 / host.hasUni 与 query 在 App web-view 是否生效）、阶段 3 APK 云打包、中低端机帧率、断网 / 返回键 / 长稳。待用户按 docs/ANDROID_TEST_GUIDE_STAGE3.md 实测后再进阶段 4。

## 2026-12-26 20:52 阶段 3 收尾：补「宿主」诊断行并复测
- 为真机直接确认 `uni.postMessage` 是否被 App 端注入，诊断面板新增「宿主」行（`main.ts` 写入 `uni 通道 ✓` / `iframe 兜底（未见 uni）` / `未见 uni 注入（独立页面或仅 plus 兜底）`；`Hud.ts` 静态键加 `host`；`index.html` 加 `#hud-host` 行），方便用户截图回传。
- 重新 `tsc --noEmit` + `npm run build`（game.js 638.99 kB / gzip 163.62 kB；index.html 23,234 字节），重跑全部自动化：引擎 29/29 PASS、H5 外壳 6/6 PASS（证据已刷新到 docs/evidence/）；HBuilderX `publish web` 与 `appResource` 重新导出成功。
- 文档收尾：更新 README（阶段 3 状态 / 新功能 / 目录 / 调试参数）、THIRD_PARTY_NOTICES（阶段 3 无新依赖）、ASSET_LICENSES（音效为 Web Audio 程序化合成，无音频文件）、TEST_REPORT（产物大小与宿主行说明）；新增 docs/ANDROID_TEST_GUIDE_STAGE3.md（23 项真机验证清单 + 回传模板 + 异常排查）。

## 2026-12-26 21:05 阶段 4 四种玩法启动（用户指示：先开始阶段 4；阶段 3 真机待确认项保留 NOT TESTED）
- 赛道重构为数据驱动：新增 `track/TrackModel.ts`（弧长 s + 横向偏移 d 的赛道坐标、PieceSpec 解析积分、2m 采样、局部窗口 query：支撑 / 缺口 / 断裂 band / 移动平台 slide+carry / 护栏钳制与切线朝向）、`track/levelSpecs.ts`（5 关 TrackSpec）、`track/Entities.ts`（金币 / 旋转巨锤 / 移动挡板 / 路障桶 / 车流，视觉与判定共用确定性时间公式）。
- `Track.ts` 重写为数据驱动渲染：按材质 / 缺口 / 移动平台分段生成路面、断裂路面、警示边条、侧裙、护栏 + 立柱、龙门 / 检查点拱门、路灯，以及 5 套区域装饰与 4 套天空主题（dusk/day/industrial/canyon）。
- `VehiclePhysics` 扩展（仍为街机式）：s/d/grade/drifting 状态、坡度重力、下坡贴地跟随、跳台按坡度起飞、平台带动、护栏钳制 + 导向、漂移（刹车 + 转向）；`CarModel` 车体随坡度 / 腾空俯仰。
- `RacingScene` / `Levels` / `Hud` / `GameApp` / `main` / `Sfx` / `ProceduralTextures` / `index.html` 同步改造：5 关配置、主题切换、金币计数与音效、障碍命中与冷却、落地检查点 / 终点、调试接口（`__ER_DEBUG__.teleport/forceFinish/probe/snapshot`）、诊断 `race.kind/coins` + `track` + `entities`；版本 0.4.0。
- uni-app 外壳：`pages/levels/levels.vue` 5 关全部可玩，`pages/game/game.vue` LEVEL_MAP 扩为 1–5，`pages/index/index.vue` 版本行改阶段 4。
- 验证方法补充：`.tmp-test/sim/headless.ts` 无头物理仿真（机器人司机按曲率限速 + 纯追踪，100% / 80% 配速各跑 5 关）与 `geom.ts` 赛道自交检查（5 关均 near=0），用于标定跳台缺口车速、环塔半径、评级阈值与时限。

## 2026-12-26 21:45 阶段 4 调试、验证与交付（ER-005 / ER-005b）
- 调试期修掉的关键问题：
  1. 螺旋环塔按住左转 + 油门在塔内左右撞墙打转 → 环塔半径 54m → 73.2m（460m / 360°、上升 22m、半宽 7.0、护栏内缩 6.0），并给物理层加**护栏导向**（贴护栏时车头以 8 rad/s 导向赛道切线、刮擦减速 2.2/s → 1.2/s），所有关卡弯道撞墙后沿护栏滑行而不再打转。
  2. 下坡「微跳」→ 贴地跟随量 `0.5 + speed·dt·0.5`；坡度重力系数 0.55 → 0.8。
  3. 评级 / 时限失真（80% 配速全 S）→ 按无头仿真相隔重新标定 5 关 S/A/B 阈值与时限（55 / 70 / 45 / 70 / 55s）。
  4. 跳台前加长加速直道（76m / 70m）、各关 fallY 按赛道高度重设、断裂路面仅在有路面的一侧生成护栏、移动平台警示边条随平台平移等。
  5. `TrackModel.query` 重复声明 `heading` 导致打包失败 → 删除重复行。
- 自动化验证（重跑全部）：引擎阶段 4 **32/32 PASS**（`verify-stage4.mjs`，`docs/evidence/stage4-results.json` + 25 张截图）；阶段 3 回归 **29/29 PASS**（版本号与出生点断言随阶段 4 更新）；H5 外壳 **6/6 PASS**（新脚本 `verify-h5-stage4.mjs`：5 关逐一从卡片进入并核对 query 与 `race.kind`、设置生效回路）。
- 构建与导出：`tsc --noEmit` 0 错误；`npm run build` → `game.js` 679.59 kB / gzip 175.82 kB（磁盘 663.7 KB）、`index.html` 23,724 字节；HBuilderX `publish web` 与 `appResource` 导出成功（`unpackage/resources/__UNI__1E11F29/www` 1.5 MB，`game.js` 679,597 字节与仓库产物 sha1 一致）。
- 文档：TEST_REPORT 追加阶段 4 报告（S4-1…S4-11）；TECH_ARCHITECTURE 追加第 9 节；GAME_DESIGN 追加四种玩法设计；README 更新至阶段 4；THIRD_PARTY_NOTICES / ASSET_LICENSES 更新（无新依赖、新增程序化贴图与模型登记）；新增 `docs/ANDROID_TEST_GUIDE_STAGE4.md`。
- NOT TESTED（如实保留）：阶段 4 五种玩法在 Android 真机上的手感 / 外观 / 帧率 / 音效；阶段 3 真机项（宿主行、postMessage、query、音效出声）；阶段 4 APK 云打包；断网 / 返回键 / 切后台 / 长稳；阶段 5 车库成长未开始。

## 2026-12-26 阶段 4 真机反馈修复（ER-005c）

- 用户真机反馈两条：① 暂停菜单点「返回主菜单」后回到重新开始倒计时而非主菜单；② 关卡 2 云端回环在 131 km/h 掉下第一座跳台、跌落 5 次判负，并建议增加倒车。
- 返回主菜单根因：App 端未加载 `uni.webview.js`（`window.uni` 不存在 → `hosted=false` → `exitToMenu()` 走到 `restart()`）；H5 端 uni-app `<web-view>` 不支持 `@message`，`parent.postMessage` 无人接收；`hasUni` 在启动时只快照一次，而 `window.plus` 注入更晚。修复：新增 `public/vendor/uni.webview.js`（官方 1.5.8，Apache-2.0，本地打包）并由 `index.html` 按需 `document.write` 加载；`copy-html.mjs` 复制 `vendor/`；`PlatformBridge` 改为实时检测 + `exit()` 返回布尔值 + `plus.webview.currentWebview().close()` 兜底；`game.vue` 在 `#ifdef H5` 下监听 `window.message`；`main.ts` 监听 `plusready` / `UniAppJSBridgeReady` 刷新宿主诊断。
- 跳台助跑根因：检查点位置从未校验「静止起步能否加到起跳速度」（实测 130 km/h 需 79m、150 km/h 需 125m、160 km/h 需 159m，32m 缺口需 ≥150 km/h）。`stunt-skyway` CP1→跳台仅 110m（131 km/h）、CP4→第二跳台仅 90m（124 km/h）；`physics-canyon` CP3→跳台仅 68m（111 km/h）。修复：`stunt-skyway` 两段助跑直道 76→160m / 70→160m（总长 1542、终点 1516、检查点 `[294,570,766,1234,1470]`，金币随赛道平移，时限 75s、S/A/B 43/52/66）；`physics-canyon` 桥后直道 40→160m（总长 1096、终点 1058、检查点 `[200,350,540,762,994]`，路障桶 s 顺延，时限 58s、S/A/B 25/30/38）。
- 倒车：`VehiclePhysics` 停稳（speed≤0.6）后继续按住刹车即倒车，加速度 6.5 m/s²、限速 9 m/s（约 32 km/h），倒车中转向自然反向，踩油门先全力刹停；静止无输入不溜坡；触屏按钮改「刹车 / 倒车」，速度表与快照显示速度大小并新增 `reversing`，诊断车辆行标注「倒车」。
- 验证：引擎阶段 4 **34/34 PASS**（新增 A7 跌落重生后静止满油门仍能飞越缺口、D8 倒车）；H5 外壳 **7/7 PASS**（新增 H07 真实宿主暂停→返回主菜单→`hash=#/`）；阶段 3 回归 **29/29 PASS**（单独运行）；`respawn.ts` 全部重生点 156–193 km/h 可越过；无头仿真 100% 配速全 S、80% 配速 S/A；`tsc --noEmit` 0 错误；`game.js` 680,336 字节，`vendor/uni.webview.js` 7,044 字节；HBuilderX `publish web` / `appResource` 重新导出成功。
- 文档：TEST_REPORT 追加「阶段 4 真机反馈修复（ER-005c）」，TECH_ARCHITECTURE 同步倒车 / 关卡数据 / 助跑约束 / 9.8 宿主通信桥，README / GAME_DESIGN / THIRD_PARTY_NOTICES（登记 uni.webview.js 与 Apache-2.0 全文）/ ASSET_LICENSES / ANDROID_TEST_GUIDE_STAGE4 同步更新。
- NOT TESTED：App 真机返回主菜单与 `result` 回传完整链路、触屏「刹车 / 倒车」长按手感与按钮排版、加长后各关真机手感 / 帧率 / 音效。

## 2026-12-26 阶段 5 车库成长与难度强化（ER-006 / ER-006b）

- 用户指示：进入阶段 5 车库成长；第 2 关取消道路两侧保护、能掉下去；第 3 关也要能掉下去，且被旋转巨锤碰到应被推下去；第 4 关撞到车应顶着前车开不动（而非闪退）；闯关游戏要有难度，并提出好想法。
- 引擎侧新增：`vehicle/Vehicles.ts`（车辆库 starter 疾风 GT / speedster 赤焰 SR / grip 苍蓝 RS、升级 4 项 0–5 级、`buildVehicleSpec`、`parseVehicleQuery` 解析并钳制 `?car=&upg=`），`VehiclePhysics` 新增外力击退冲量 `knockX/knockZ`（`applyKnock`，衰减 2.5/s），`CarModel(paintColor)` 车漆参数化，`RacingScene` 接收 `vehicleSpec/carColor`、`resolveTraffic(prevS)` 车流阻挡、巨锤击飞（`hammerHit` 返回 `{index,pushS,pushD}`，`KNOCK=24 m/s`，横向分量不足 0.62 时强制 ±0.85）、`?notraffic=1` 调试、诊断 `vehicle` 与 HUD「赛车」行、`result` 消息新增 `resultId/newRecord/coins/coinTotal/falls/reason`，版本 `0.5.0`。
- 关卡数据：第 2 关除环塔内侧导向护栏（`guard:'left', guardInner:6.0`）外全段 `guard:'none'`；第 3 关全段 `guard:'none'`（巨锤击飞可甩落）；第 4 关车流由「×0.55 + 横推 1.1m」改为顶车阻挡（同车道 |d-lane|<1.9、后车面板 GAP=4.35、`behind` 用 `prevS` 判断）；全 5 关补金币（12 / 28 / 18 / 18 / 15）。
- 外壳侧新增：`common/progress.js`（`er_progress` 进度结构、升级花费 60/100/150/220/320、评级奖励 S150/A90/B50/C20、`levelUnlocked` 闯关解锁、`applyResult` 入账与去重字段、`computeSpec` 公式镜像）、`pages/garage/garage.vue`（买车 / 切换 / 升级）；重写 `pages/index/index.vue`（金币与当前赛车 + 车库入口）、`pages/levels/levels.vue`（锁定卡片 + 评级徽章 + 最佳）；`game.vue` 拼 `car/upg` 并做结算入账。
- 过程中修掉的问题：
  1. 车流阻挡用 step 后位置判前后，高速一帧越过前车中心后被误判到车头瞬移 → 改用 step 前 `prevS` 判断 `behind`。
  2. H5 页面栈保留多个游戏页实例，各自 `window.addEventListener('message')` 导致同一 `result` 被 7 个旧实例重复入账（金币 199、clears=7）→ `game.vue` 改模块级单例监听 + `h5ActivePage` + 模块级 `lastHandledResultId` 去重。
  3. H5 测试脚本种进度格式与 uni-app H5 `getStorageSync` 的 `{type,data}` 包装不一致 → 脚本按包装格式读写。
- 验证（全部实跑）：`tsc --noEmit` 0 错误；`npm run build` → `game.js` 684,791 字节 / gzip 177.76 kB、`index.html` 24,496 字节；`verify-stage4.mjs` **39/39 PASS**（新增 A8 无护栏坠落、B1 巨锤击飞、C1 顶车、C1b 变道超车、C3 `notraffic` 护栏、E1–E3 车辆与升级）；`verify-stage3.mjs` **29/29 PASS**（版本断言改 0.5.0，T06 一次抖动后重跑通过）；`verify-h5-stage5.mjs` **12/12 PASS**（闯关解锁、车库升级与购车、结算去重与解锁回路、返回主菜单）；无头仿真 5 关 100% 配速全 FINISH 全 S、`respawn.ts` 第 2 关全部 LANDED；HBuilderX `publish web` 与 `appResource` 导出成功（`game.js` sha1 `702c49e1…` 一致、`vendor/uni.webview.js` 入包、`app-service.js` 含新逻辑）。
- 文档：README / GAME_DESIGN（含 9 条后续玩法建议）/ TECH_ARCHITECTURE 第 10 节 / TEST_REPORT 阶段 5 / 新增 `docs/ANDROID_TEST_GUIDE_STAGE5.md` / THIRD_PARTY_NOTICES（阶段 5 无新依赖）/ ASSET_LICENSES。
- NOT TESTED：阶段 5 在 Android 真机上的车库交互与金币入账、无护栏坠落 / 巨锤击飞 / 顶车手感、阶段 4 遗留真机项（返回主菜单、result 回传、倒车）、阶段 5 APK 云打包、中低端机帧率与长稳。

## 2026-12-26 阶段 6 视觉与音效完善（ER-007 / ER-007b）

- 用户指示「继续阶段 6」。按任务书阶段 6 清单实现：高品质赛车模型、赛道环境、车漆和材质、光照和阴影、速度特效、引擎音效、碰撞音效、UI 动画，全部原创 / 程序化素材。
- 引擎新增 / 重写：
  - `fx/Effects.ts`（新）：`SceneFx` — 相机空间速度线（`LineSegments`，68/46/28 条）+ 3 个固定容量粒子池（烟雾 180 / 火花 240 / 金币闪光 140 × 画质系数；`Points` + 自写点精灵 shader，世界尺寸按 `uHeight×P11/-z` 转像素）；`emitSmoke / emitSparks / emitCoinBurst / emitDust`。
  - `vehicle/CarModel.ts`（重写）：下车身 + 快背座舱罩挤出、4 个挤出轮眉、双色拉花、前唇 / 侧裙 / 进气口 / 扩散器 / 尾翼（主翼 + 襟翼 + 端板）/ 后视镜 / 四出排气、LED 头灯 + 日行灯 + 雾灯、贯穿尾灯 + 灯刃 + 倒车灯、轮胎 + 双五辐轮毂 + 刹车盘 + 红卡钳；按材质合并（`toNonIndexed()` 统一索引后 `mergeGeometries`）；`exterior / interiorGroup / wheelsGroup` 分组，驾驶舱视角隐藏外部；尾灯刹车增亮 + 尾灯光晕、倒车灯、全油门排气火焰。
  - `audio/Sfx.ts`（重写）：master → `DynamicsCompressor` → 输出；引擎三振荡器 + 5 挡换挡；风噪（速度平方）、漂移胎噪（高 Q 带通）；`impact()` / `hammer()`；原创程序化背景音乐（Am–F–C–G、112 BPM、90ms 预排、暂停恢复重对齐）；`setMusic / setPaused / setDrift`；`status()` 增 `music`。
  - `ProceduralTextures.ts`：`createWaterTexture / createCloudFloorTexture / createLampPoolTexture / createChevronTexture`；`Track.ts`：水面 / 云海 UV 滚动、路灯下合并暖色光池、急弯外侧箭头牌（`|turn|≥35°` 且有外侧护栏）；`Entities.ts`：`drainPickups()` 供金币闪光特效。
  - `RacingScene.ts`：注入 `fxQuality`、`scene.add(camera)` 挂速度线、`resize(w,h,pixelHeight)`、撞墙 / 漂移 / 落地 / 金币 / 巨锤 / 挡板 / 路障 / 追尾触发粒子与音效、`getSpeedRatio()/isDrifting()`、快照 `fx`、重置清粒子、GO 开音乐 / 结算与暂停停音乐；`GameApp.ts`、`Hud.ts`（速度氛围暗角 / 速度表 fast / 提示分类 / 金币跳动 / 分段延迟 / 诊断「特效」行）、`main.ts`（0.6.0、`?music=0`）、`public/index.html`（阶段 6 CSS 动画 + `#fx-vignette` + 特效诊断行）。
- 外壳：`pages/index` 版本行「阶段 6 · 视觉与音效完善」；index / levels / garage / settings 四页 CSS 入场 + 按压 + 徽章动画。
- 过程中修掉：CarModel `mergeGeometries` 因 Extrude（无索引）与 Box（有索引）混用失败 → 统一 `toNonIndexed()`；`PieceSpec.turn` 可选 → `?? 0`；预览发现车灯 / 尾翼 / 排气被挤出倒角外扩（车身包围盒 z ±2.28、顶 1.265）包住 → 按包围盒外移并压低腰线；`Sfx` 暂停恢复后音乐调度器一次性补播 → 恢复时重置 `musicNextTime`；阶段 3 T06 偶发读旧诊断 → 测试改轮询等待。
- 验证（全部实跑）：`tsc --noEmit` 0 错误；`npm run build` → `game.js` 720,752 字节（gzip 187.24 kB）、`index.html` 28,041 字节；`verify-stage4.mjs` **44/44 PASS**（原 39 项回归 + F1 高速漂移速度线/烟雾/速度表高亮/暗角、F2 护栏火花、F3 金币闪光、F4 音频 running/音乐开→暂停关→恢复开 + 诊断「特效」行、F5 画质联动 68 vs 28 条速度线）；`verify-stage3.mjs` **29/29 PASS**（版本 0.6.0）；`verify-h5-stage6.mjs` **12/12 PASS**；HBuilderX `publish web` 与 `appResource` 成功（`game.js` sha1 `8907d195…` 一致、`uni.webview.js` 入包、`app-service.js` 含阶段 6 页面）。
- 证据：`docs/evidence/stage6_*.png`（引擎 31 张 + H5 14 张）、`stage6-results.json`、`stage6-h5-results.json`。
- 文档：README / GAME_DESIGN / TECH_ARCHITECTURE §11 / TEST_REPORT S6 / THIRD_PARTY_NOTICES / ASSET_LICENSES / 新增 `docs/ANDROID_TEST_GUIDE_STAGE6.md`。
- NOT TESTED：真机新赛车与环境观感、速度特效 / 暗角 / 粒子触发频率、各音效与背景音乐听感音量、真机帧率与发热（高 / 低画质）、阶段 5 车库与难度项、阶段 4 遗留项、APK 云打包、长稳 / 断网 / 返回键 / 切后台音乐恢复。

## 2026-12-26 ER-008 视觉整改与 ER-008-CAR 赛车审核（安全点 fcefc7a；本轮提交 ER-008b）

- 用户真机反馈截图判定当前视觉为原型级（主菜单纯色、车库无 3D 车、关卡页文字卡、赛车低模、场景空旷、UI 网页感、Android 显示待改善），要求停止表面美化、做实质整改并先聚焦「一辆真正漂亮的原创超跑」，通过审核后再集成。
- 已实际完成（代码与真实截图）：`showroom.html` + `src/showroom/*`（3D 影棚主菜单/车库，含拖拽、换车、升级扣费、品牌墙、灯架/灯带/立柱）；`pages/index`、`pages/garage` 改 web-view 宿主 + `common/showroomBridge.js`；`pages/levels` 重写为实景赛事选择（`static/previews/*.jpg` 由真实引擎渲染）；`pages/settings` 重着色；`App.vue`/`manifest.json`/`pages.json` 统一深色与显示配置。
- `CoastShowcase.ts`：海景示范赛道（天空穹顶/海面着色器/地形岬角/远山/W 型护栏/路灯/龙门牌/广告牌/灯塔/帆船/植被实例化/HQ 沥青）；`Track.applySceneAtmosphere` + `RacingScene` 海岸夕阳/阴影/雾调整；其余 4 关不动。
- `CarModel.ts` 候选 V2：16 控制截面 × 44 站放样车身 + 9 × 24 座舱罩放样 + 贴合玻璃 + 宽体轮眉（同色漆）+ Y 形日行灯 + 中置双出排气 + 7 鳍扩散器 + 翼型尾翼 + Lathe 0.36m 轮胎 + 双五辐轮毂/刹车盘/红卡钳 + 涂装/颗粒粗糙度/碳纤编织贴图 + 5 车漆；13,916 面 / 31 网格 / 18 材质。
- `carviewer.html` 车辆审核独立页（11 机位 + 5 车漆 + 拖拽 + 实时统计，`__CARVIEW_DEBUG__`）；`docs/evidence/er008_car/` 19 张实拍截图。
- 外部资源搜寻：Poly Haven 无车；Kenney 403 且低模；Sketchfab 需账号 BLOCKED；Mint.gg 下载 5 个 CC0 GLB 实测渲染后判定质量不合格（单网格/无独立轮/橡皮泥质感）不采用 → 提交资源缺口报告（`docs/ER008_CAR_REVIEW.md`）。
- 测试：`verify-h5-er008.mjs` 12/12（T01 3D 主菜单渲染/拖动旋转、T03 进 3D 车库、T04 买车换车画面像素变化、T05 升级与余额不足拒绝、T06 返回主菜单刷新、T07 切车、T08–T09 实景赛事页/锁定拦截/进入游戏、T10 设置、T11 通关解锁/评级/最佳、T12 无控制台错误）；引擎 `verify-stage4` 44/44（版本 0.8.0）；`verify-stage3` 29/29；每次 typecheck 0 错、三次 vite build 成功、`publish web` 与 `appResource` 重新导出。
- 踩坑修复：修尾翼翼型挤出位置偏移（少减/多加 span/2）；`coast` 地形/远山索引绕序反向导致背面剔除与「天空黑洞」→ 翻转绕序并把天空/太阳改为跟随相机、远景收进相机 far=1300；海面着色器接入相机坐标；`showroom` 主菜单→车库使用 `redirectTo`、车库返回 `reLaunch` 规避 uni-app H5 同时保留两个 web-view 页面的 `$pageInstance` 报错；赛事页按钮由 `<button>` 改 `<view>` 规避同一报错；测试 iframe 选择器按 src 定位；车库换车漏调 `sync3D` 修复；carviewer `.hidden` 样式补齐。
- NOT TESTED：Android 真机（3D 展厅/示范赛道/赛事页/车辆审核页/帧率发热/显示与安全区）；候选车外观审核（用户）；外部模型接入（BLOCKED）；其他 4 关场景升级（未批量）。


## 2026-12-27 ER-008 第二轮：真实超跑模型替换（ER-008d / ER-008e）

- 用户真机复测判上一轮 FAIL（核心赛车仍是低模拼装），要求真正替换 3D 资产、记录来源与授权、禁止只改 UI / 灯光。
- 审计：仓库无任何 GLB/贴图加载代码，赛车全部来自 `CarModel.ts` 程序化几何（13,916 面、18 材质、无贴图）。外部搜寻：Poly Haven 无车、Kenney 低模、Sketchfab 需账号、Mint.gg 上轮候选质量 FAIL、付费市场未付费；最终采用 **Khronos glTF-Sample-Assets `CarConcept`**（CC-BY 4.0，Eric Chadwick / Darmstadt Graphics Group，源自 Unity Fan CC0 概念车）：11,778,688 B GLB、213,347 面、109 部件、23 材质、14 张贴图（最大 2048²）、独立车轮（Rim/BrakeDisc/BrakePad/轮胎）、门/盖/灯组/后视镜/完整内饰、KHR_materials_variants 三套配色。
- 实现：`src/vehicle/CarGltf.ts`（GLTFLoader.parseAsync 解析 base64 内嵌 GLB；模板单例 + 每车克隆；Y 轴翻转车头 -Z、缩放到 4.55m、贴地居中；车漆/副漆/内饰按车辆重着色；玻璃 transmission→透明清漆玻璃；Khronos 商标车牌→原创 Canvas 车牌；4 轮 `ER_STEER_*`/`ER_SPIN_*` 枢轴；`ER_TILT` 侧倾/俯仰；驾驶舱视角隐藏外观只留 Interior*；阴影仅外观）；`scripts/embed-car.mjs` 生成 `assets/carconcept-data.js`（15.7 MB base64，三页共用，适配 WebView file://）；`Showroom`/`RacingScene`/`CameraSystem`/`main`/`Hud`/`showroom main`/`carviewer main` 接入；展示时车头转 π 面向镜头。
- 踩坑：vite 清空 outDir 导致 embed 产物被删 → build 顺序改为 build → embed → copy-html；内饰材质是 MeshStandard 而非 Physical；移动 BodyUnderside.children 到独立 group 丢失其 matrix 导致整车倒伏 → ER_PARTS 挂为 BodyUnderside 子节点；依据 accessor 误判轴向 → 模型实为 Y-up/+Z；车牌 UV 镜像需反画；A1 采样间隔 30→15ms。
- 验证（最终构建后实跑）：tsc 0；game.js 838,524 B / showroom.js 713,276 B / carviewer.js 704,887 B / carconcept-data.js 15.7 MB；verify-stage4 44/44 PASS；verify-h5-er008 12/12 PASS；verify-stage3 29/29 PASS；carviewer 19 张实拍（213,347 面 / 23 材质 / 197 draw calls / 60 FPS 桌面）；海岸关 247 draw calls / 599k 三角形 / 60 FPS 桌面；重新生成 5 张关卡预览；publish web + appResource 成功（game.js sha1 decc89f0…，carconcept-data.js 入包）。
- 文档：新增 `docs/ER008_ROUND2_CAR_REPLACEMENT.md`、`game-engine/assets/car/{LICENSE.md,metadata.json,SOURCE.md}`；更新 ASSET_LICENSES §7、THIRD_PARTY_NOTICES §7、TEST_REPORT、README、本日志、ANDROID_TEST_GUIDE_ER008。
- NOT TESTED：Android 真机全部（加载耗时 / FPS / 发热 / 内存 / 长稳 / 断网 / 触屏 / 横竖屏与系统栏）、其余 4 关场景升级、中低端机性能。
