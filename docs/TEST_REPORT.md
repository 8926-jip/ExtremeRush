# 阶段 1 测试报告：最小 3D 技术验证（ER-001）

- 报告日期：2026-12-26
- 对应提交：`ER-001: threejs android validation`（阶段 0 为 `ER-000: project audit`）
- 结果状态说明：`PASS` 有实际测试证据；`FAIL` 测试失败；`BLOCKED` 受环境/外部条件阻塞；`NOT TESTED` 尚未执行。

---

## 1. 本阶段目标

搭建 uni-app Vue 3 外壳 + 本地 web-view 3D 页面 + 本地 Three.js 引擎，验证：本地网页加载、Three.js 初始化、WebGL 2 检测、FPS 与状态显示、加载失败提示、本地资源读取、构建产物进入 App 资源包，并尽可能推进到 Android 侧验证。

## 2. 修改的文件

| 文件 | 说明 |
| --- | --- |
| `manifest.json` | 阶段 1 新建；写入用户提供的 AppID `__UNI__1E11F29`、横屏页面方向、minSdk 24 / targetSdk 34、空权限列表 |

（阶段 0 修改/新增：`.gitignore`、`docs/STAGE0_AUDIT.md`）

## 3. 新增的文件

**uni-app 外壳**

- `index.html`、`main.js`、`App.vue`、`pages.json`
- `pages/index/index.vue`（首页入口）
- `pages/game/game.vue`（web-view 容器，`src="/hybrid/html/game/index.html"`）
- `static/.gitkeep`

**游戏引擎源码（`game-engine/`）**

- `package.json`、`package-lock.json`、`vite.config.ts`、`tsconfig.json`
- `scripts/copy-html.mjs`、`scripts/gen-test-texture.mjs`
- `public/index.html`、`public/data/local-asset-test.json`、`public/textures/grid.png`
- `src/env.d.ts`、`src/main.ts`
- `src/core/Diagnostics.ts`、`src/core/GameApp.ts`、`src/core/ResourceChecker.ts`
- `src/debug/ValidationScene.ts`、`src/ui/Hud.ts`、`src/assets/test-texture.png`

**引擎构建产物（`hybrid/html/game/`，随 APK 打包）**

- `index.html`、`assets/game.js`（IIFE，554.6 KB / gzip 146.85 KB）、`data/local-asset-test.json`、`textures/grid.png`

**文档与证据**

- `docs/TECH_ARCHITECTURE.md`、`docs/GAME_DESIGN.md`、`docs/DEVELOPMENT_LOG.md`、`docs/TEST_REPORT.md`、`docs/THIRD_PARTY_NOTICES.md`、`docs/ASSET_LICENSES.md`、`docs/ANDROID_TEST_GUIDE.md`
- `docs/evidence/`：6 张截图（构建产物 http / file、H5 首页、H5 iframe 游戏页、WebGL 禁用、脚本缺失）

## 4. 删除的文件及原因

无。

## 5. 安装 / 构建命令

```bash
cd /d/ExtremeRush/game-engine
npm install                 # 安装 three 0.188.0、vite 8.4.6、typescript 5.9.3、@types/three 0.188.0
npx tsc --noEmit            # 类型检查
npm run build               # vite build + copy-html → ../hybrid/html/game
```

HBuilderX CLI（`E:\youlanqidown\HBuilderX.4.87.2025121004\HBuilderX\cli.exe`）：

```bash
cli project open --path D:/ExtremeRush
cli publish app-android --type appResource --project D:/ExtremeRush   # 编译并导出本地 App 资源
cli publish web --project D:/ExtremeRush                              # H5 发行（用于外壳验证）
cli pack --project D:/ExtremeRush --platform android --android.packagename com.extremerush.game --android.androidpacktype 3
```

## 6. 实际执行的测试与结果

### 6.1 构建与静态检查

| 编号 | 测试内容 | 方法 | 结果 | 证据 |
| --- | --- | --- | --- | --- |
| T01 | TypeScript 类型检查 | `npx tsc --noEmit` | **PASS** | 退出码 0，无输出 |
| T02 | 引擎构建输出正确形态 | `npm run build` | **PASS** | 10 modules；`assets/game.js` 567.90 KB / gzip 146.85 KB；`index.html` 仅引用 `./assets/game.js` 经典脚本 + 4 个本地文件 |
| T03 | 依赖版本锁定 | `npm ls --depth=0` | **PASS** | three@0.188.0、vite@8.4.6、typescript@5.9.3、@types/three@0.188.0；`package-lock.json` 已生成 |

### 6.2 桌面浏览器验证（Chrome 159 headless，Windows 10，GTX 1650，ANGLE D3D11）

| 编号 | 测试内容 | 结果 | 证据 / 实测数据 |
| --- | --- | --- | --- |
| T04 | `http://` 本地页面加载 + Three.js 初始化 + WebGL 2 | **PASS** | `__ER_BOOT__.ready=true`；`webgl2=true`；`WebGL 2.0 (OpenGL ES 3.0 Chromium)`；renderer=`ANGLE (NVIDIA GeForce GTX 1650 ... D3D11)`；Three r188；canvas 1280×720 |
| T05 | 旋转测试物体渲染 + FPS / 状态显示 | **PASS** | HUD 显示 `60 FPS · 4 draw calls`，1562 triangles；截图见 `docs/evidence/stage1_desktop_http_1280x720.png`（立方体、阴影、贴图地面、装饰环可见） |
| T06 | 本地资源读取（http） | **PASS** | 贴图(内联) ✓ 256×256；贴图(相对路径) ✓ 256×256；JSON(fetch) ✓ `name=local-resource-check` |
| T07 | 控制台错误 | **PASS** | consoleErrors=[]，pageErrors=[] |
| T08 | `file://` 本地页面加载（模拟 WebView 本地文件场景） | **PASS** | ready=true；WebGL 2 ✓；60 FPS；4 draw calls；内联贴图 ✓；截图 `stage1_desktop_file_1280x720.png` |
| T09 | `file://` 下相对路径贴图 | **FAIL（已知限制，设计已规避）** | `Access to image ... blocked by CORS policy ... origin 'null'`，内联贴图不受影响 |
| T10 | `file://` 下 fetch JSON | **FAIL（已知限制，设计已规避）** | `Failed to fetch`；配置改为随 JS 打包 |
| T11 | 失败提示：脚本资源缺失 | **PASS** | 显示「3D 引擎加载失败 / 脚本资源加载失败：.../not-exist.js」，ready=false；截图 `stage1_neg_script_missing.png` |
| T12 | 失败提示：WebGL 被禁用 | **PASS** | 启动参数 `--disable-webgl --disable-webgl2 --disable-3d-apis`；显示「未检测到 WebGL 2。Three.js r188 需要 WebGL 2…」；截图 `stage1_neg_webgl_disabled.png` |

### 6.3 uni-app 外壳与打包链路验证（HBuilderX CLI 4.87，Vue3 编译器）

| 编号 | 测试内容 | 结果 | 证据 / 实测数据 |
| --- | --- | --- | --- |
| T13 | HBuilderX 识别项目类型 | **PASS** | 关闭后重新导入，`project list` 显示 `ExtremeRush(UniApp_VUE)` |
| T14 | uni-app 编译 + 导出本地 App 资源 | **PASS** | `项目 ExtremeRush 编译成功`；`unpackage/resources/__UNI__1E11F29/www/` 生成 |
| T15 | 打包后本地游戏页资源路径 | **PASS** | 资源包内含 `www/hybrid/html/game/index.html`、`assets/game.js`、`data/local-asset-test.json`、`textures/grid.png`；`app-service.js` 含 `hybrid/html/game/index.html` 与 `pageOrientation":"landscape"`；产物 manifest `id=__UNI__1E11F29, name=ExtremeRush, version=0.1.0` |
| T16 | H5 外壳：首页渲染 → 跳转 → web-view(iframe) 加载游戏页 | **PASS** | 首页文本正确；点击后 URL `#/pages/game/game`；iframe src=`/hybrid/html/game/index.html`；`bootOk=true`；HUD 60 FPS、资源 3/3 ✓、无错误；截图 `stage1_h5_home.png`、`stage1_h5_iframe_game.png` |
| T17 | Android 云打包（APK 生成） | **PASS** | 云端证书（type 3）打包成功；APK 14,643,716 字节，保存于 `unpackage/release/apk/ExtremeRush-0.1.0-stage1.apk`；`unzip -l` 确认 APK 内含 `assets/apps/__UNI__1E11F29/www/hybrid/html/game/` 全部 4 个文件；lib 仅 `arm64-v8a` |
| T18 | 云打包（公共测试证书 type 1） | **FAIL（云端策略）** | 返回「Android公共测试证书存在安全隐患，新应用不再支持使用此证书提交打包」，已改用云端证书 |

### 6.4 Android 真机运行时验证（2026-12-26 19:58 用户回传真机截图）

证据：`docs/evidence/stage1_android_realdevice_1.jpg`、`stage1_android_realdevice_2.jpg`（同一页面连续两次截图，FPS 分别为 120 / 119）。

截图实读数据：WebGL 2 可用；渲染器 `Adreno (TM) 840`；Three.js `r188`；FPS `120 / 119`，4 draw calls；资源「贴图(内联) ✓ 贴图(相对路径) ✓ JSON(fetch) ✗」；画面 `1636×710 · 像素比 2.00`；环境 `file:// · Android WebView · dpr 3.25`。横屏显示，左侧 HUD 未被状态栏 / 挖孔遮挡，顶部状态栏与底部手势条仍可见（未做沉浸式全屏）。

| 编号 | 测试内容 | 结果 | 原因 / 说明 |
| --- | --- | --- | --- |
| T19 | Android 真机连接与运行 | **PASS** | 用户通过 HBuilderX 在真机运行并回传截图；机型与 Android 版本用户未提供，记录为「未采集」 |
| T20 | Android 真机 web-view 加载本地页面 | **PASS** | HUD 环境行为 `file:// · Android WebView`，页面来自本地 `hybrid/html/game/index.html` |
| T21 | Android 真机 WebGL 2 可用性 | **PASS** | 显示「WebGL 2 可用」，渲染器 `Adreno (TM) 840`，Three.js r188 正常初始化 |
| T22 | Android 真机 Three.js 初始化 / FPS | **PASS（仅该设备）** | 截图读数 120 / 119 FPS、4 draw calls、1636×710、像素比 2.00。注意：Adreno 840 属高端 GPU，**不代表中低端机性能，不据此宣称全机型达到 30 FPS** |
| T23 | Android 真机 APK 安装与启动 | **NOT TESTED** | 无法从截图判断运行来源是调试基座还是 APK；阶段 7 统一验证正式安装包 |
| T24 | MuMu 模拟器替代验证 | **BLOCKED** | `MuMuManager.exe control -v 0 launch` 返回 errcode 0，但实例 `is_process_started=false`；沙箱安全策略拦截了模拟器内部调用的 `wmic.exe`（程序黑名单），无法绕过 |
| T25 | 断网状态启动（Android） | **NOT TESTED** | 用户未回传飞行模式测试结论；阶段 2 末尾真机回归时一并确认 |
| T26 | 真机横屏 / 安全区 / 返回键 / 切后台恢复 | **部分 PASS** | 横屏与 HUD 避开状态栏 / 挖孔：**PASS**（截图）；返回键、切后台恢复、沉浸式全屏：**NOT TESTED**（全屏留到阶段 7 处理） |
| T27 | 真机长时间运行稳定性与内存增长 | **NOT TESTED** | 依赖更长的实机运行，阶段 3 之后专项验证 |
| T28 | 真机触屏输入 | **NOT TESTED** | 阶段 1 无触控内容，阶段 2 实现触屏按钮后验证 |

**真机新发现（结论已并入设计约束）**：Android WebView 在 `file://` 下**允许** `<img>` 加载相对路径贴图（与桌面 Chrome 不同，T09 在真机上为 ✓），但 **`fetch()` 仍被拦截**（JSON(fetch) ✗，与桌面一致）。因此既定策略不变且更严格：**运行期一切数据与贴图全部内联进 JS 或由 Canvas 程序化生成，禁止依赖 fetch / XHR 读取本地文件。**

**阶段 1 结论**：核心目标——本地 web-view 加载页面、WebGL 2、Three.js 初始化、FPS/状态显示、失败提示、本地资源进入 App 资源包、APK 云打包、**Android 真机运行**——均有实测证据（PASS）。断网/返回键/切后台/长稳/触屏属于尚未执行的项（NOT TESTED），不宣称通过，转入阶段 2 的真机回归清单。

## 7. 尚未验证的内容

- 断网启动、返回键、切后台恢复、长时间稳定性（真机）。
- 中低端 Android 设备的 WebGL 2 与性能（当前仅一台 Adreno 840 高端机有数据）。
- APK 安装包在真机上的直接安装运行（阶段 7）。
- 桌面 headless 的 60 FPS 仅代表 GTX 1650 上渲染循环正常，真机 120 FPS 仅代表该高端机；**均不代表中低端手机性能**。

## 8. 已知问题 / 风险

1. `file://` 本地页面无法通过相对路径读取贴图与 JSON（T09/T10）：已确定「资源内联进 JS」策略，阶段 2 起强制执行。真机实测补充：Android WebView 下相对路径贴图可读（✓），但 fetch 不可读（✗），阶段 2 起所有运行期资源改为内联或 Canvas 程序化生成，不依赖任何文件请求。
2. `android.androidpacktype 1`（公共测试证书）已不可用：后续打包统一使用云端证书或自有证书（阶段 7 处理正式签名）。
3. 云打包警告（非阻塞）：未勾选 x86 CPU（仅 arm64-v8a）；缺少隐私政策配置（上架国内应用市场前需处理，阶段 7）；默认不含相机/麦克风等模块（本项目暂不需要）。
4. HBuilderX 曾因空目录缓存把项目识别为 `Web`：已通过重新导入修复；若用户本机 HBuilderX 项目树中仍显示旧的 Web 类型，请右键移除项目后重新添加 `D:\ExtremeRush`。
5. 测试用的 `hybrid/html/game/data/local-asset-test.json` 与 `textures/grid.png` 是验证资源，阶段 2 会清理或替换。
6. `@types/three` 会额外安装 Rapier 等类型依赖（仅开发期类型，不进入产物，已在 THIRD_PARTY_NOTICES 记录）。

## 9. 回滚方法

- 阶段 1 全部改动在提交 `ER-001: threejs android validation` 中，可用 `git log --oneline` 查看具体哈希。
- 回滚到阶段 0：`git revert <ER-001 哈希>` 或 `git reset --hard <ER-000 哈希>`（仅本地仓库）。
- 仅回滚构建产物：删除 `hybrid/html/game/` 后执行 `cd game-engine && npm run build` 重新生成。
- 回滚后重启 HBuilderX 项目或重新运行 `cli publish app-android --type appResource` 即可恢复纯外壳状态。

## 10. Git commit

- 阶段 0：`ER-000: project audit - environment, project dir and risk list`
- 阶段 1：`ER-001: threejs android validation`

## 11. 下一阶段任务（阶段 2：基础赛车原型，待真机验证通过后启动）

1. `src/vehicle/`：程序化低模赛车（车身 + 四轮，非最终美术资产，但具备车体比例与车漆金属材质）。
2. `src/physics/`：街机式运动控制——加速、刹车、转向、限速、阻力、地面高度、跌落检测、重置。
3. `src/track/`：基础赛道（地面、护栏、检查点数据）。
4. `src/camera/`：第三人称追尾 + 第一人称驾驶舱，共享车辆状态，切换不重置。
5. `src/input/`：统一输入层（触屏按钮 + 键盘），支持持续按住、多点触控、失焦清空。
6. `src/ui/`：速度显示、视角切换、暂停、重置按钮。
7. 构建后用桌面 Chrome 自动化回归；真机由用户在 HBuilderX 中运行验证。

---

# 阶段 2 测试报告：基础赛车原型（ER-002 / ER-003）

- 报告日期：2026-12-26
- 对应提交：`ER-002: basic racing prototype (car, track, physics, cameras, touch input)`；文档提交 `ER-003`
- 结果状态：`PASS` 有实际测试证据；`FAIL` 测试失败；`BLOCKED` 受环境/外部条件阻塞；`NOT TESTED` 尚未执行。

## S2-1. 本阶段目标

在阶段 1 已验证的本地 web-view + Three.js 管线上，实现可驾驶的基础赛车原型：
可见 3D 赛车（四轮）、基础赛道（地面 + 护栏）、加速 / 刹车 / 转向 / 限速 / 跌落检测 / 重置、第三人称与第一人称摄像机及视角切换、速度显示、手机触屏控制（键盘仅作调试），且全部建立在统一输入、统一物理、统一摄像机与统一赛中基础设施上。

## S2-2. 修改的文件

| 文件 | 说明 |
| --- | --- |
| `game-engine/src/core/GameApp.ts` | 重写：挂载 `RacingScene`、统一暂停（ESC/按钮/遮罩继续）、输入生命周期、诊断数据含车辆状态、修复切后台恢复后 rAF 未重启问题 |
| `game-engine/src/ui/Hud.ts` | 重写：速度表实时刷新、顶部状态胶囊、可折叠诊断面板、toast、暂停遮罩 |
| `game-engine/src/main.ts` | 改为启动赛车场景；异常兜底保留 |
| `game-engine/public/index.html` | 重写：横屏 HUD + 触屏按钮（转向 / 油门 / 刹车 / 视角 / 重置 / 暂停）+ 暂停遮罩 + 诊断面板 + 兜底脚本 |
| `game-engine/scripts/copy-html.mjs` | 只复制 `index.html`；清理阶段 1 遗留 `data/`、`textures/`，移除贴图 / JSON 复制逻辑 |
| `pages/index/index.vue` | 首页文案改为阶段 2「开始驾驶」 |
| `pages.json` | 游戏页标题改为「极速狂飙：极限赛道」 |
| `hybrid/html/game/*` | 重新构建产物（`assets/game.js` 609 KB，`index.html`） |

## S2-3. 新增的文件

**引擎源码**

| 文件 | 职责 |
| --- | --- |
| `src/core/ProceduralTextures.ts` | Canvas 程序化贴图：天空渐变、路面（沥青 + 4 车道线 + 路肩）、护栏镀锌板、龙门横幅、格子旗、环境反射贴图 |
| `src/input/InputManager.ts` | 统一输入层：键盘 + 触屏共用；来源集合计数；失焦 / 切后台清空；单次动作边沿触发 |
| `src/vehicle/VehiclePhysics.ts` | 街机式车辆模型：加速 / 刹车 / 滑行阻力 / 速度相关转向 + 抓地上限 / 限速 / 护栏碰撞 / 路面支撑与自由落体 / 重置 |
| `src/vehicle/CarModel.ts` | 程序化 GT 赛车：挤出车身 + 倒角、玻璃、饰件、头灯 / 刹车灯、四轮（前轮转向）、驾驶舱（仪表台、方向盘、A 柱、前后隔板）；驾驶舱视角可见性切换 |
| `src/track/Track.ts` | 高架直道赛道：路面、纵梁、护栏梁 + 立柱（Instanced）、路灯（Instanced）、海面、远岛、起终点龙门、检查点拱门；`supportHeightAt` / `resolveBarrier` 物理查询 |
| `src/camera/CameraSystem.ts` | 第三人称追尾（指数平滑 + 速度 FOV + 防穿地）与第一人称驾驶舱（锚点取车内世界坐标 + 极轻微速度振动） |
| `src/gameplay/RacingScene.ts` | 场景组装与每帧更新：灯光 / 阴影跟随 / 天空 / 环境反射 / 检查点 / 终点 / 跌落 / 重置 / 快照 |
| `src/ui/TouchControls.ts` | 触屏按钮绑定：Pointer Events + `setPointerCapture`，多点触控独立跟踪，单次动作按钮 |

**测试证据（docs/evidence/）**：`stage2_desktop_chase_start.png`、`stage2_desktop_cockpit.png`、`stage2_desktop_turning.png`、`stage2_desktop_touch_multitouch.png`、`stage2_desktop_paused.png`、`stage2_desktop_wall.png`、`stage2_desktop_after_fall_reset.png`、`stage2_desktop_diag_open.png`、`stage2_file_protocol.png`、`stage2-results.json`（32 项自动化结果）

**文档**：`docs/ANDROID_TEST_GUIDE_STAGE2.md`

## S2-4. 删除的文件及原因

| 文件 | 原因 |
| --- | --- |
| `game-engine/src/debug/ValidationScene.ts` | 阶段 1 验证场景（旋转立方体），已被 `RacingScene` 替换 |
| `game-engine/src/core/ResourceChecker.ts` | 阶段 1 本地资源读取检测（外部贴图 / JSON），阶段 2 起零外部资源文件，不再适用 |
| `game-engine/src/assets/test-texture.png`、`game-engine/scripts/gen-test-texture.mjs`、`game-engine/public/textures/grid.png`、`game-engine/public/data/local-asset-test.json` 及构建产物中的副本 | 阶段 1 验证用临时资源，阶段 2 全部改为运行时 Canvas 程序化贴图 |

## S2-5. 构建命令

```bash
cd /d/ExtremeRush/game-engine
npx tsc --noEmit      # 0 错误
npm run build         # vite build + copy-html
# → hybrid/html/game/index.html
# → hybrid/html/game/assets/game.js  (622.11 kB / gzip 158.41 kB；磁盘 609 KB IIFE)
```

HBuilderX CLI 重新编译并导出 App 资源（验证新产物可入包）：

```bash
cli.exe publish app-android --type appResource --project "D:/ExtremeRush"
# 导出成功；unpackage/resources/__UNI__1E11F29/www/hybrid/html/game/ 下仅 index.html + assets/game.js（623,614 字节）
```

## S2-6. 实际执行的测试与结果

**测试环境**：Windows 10、Chrome 159 headless（CDP 驱动）、ANGLE D3D11 / GTX 1650、窗口 1280×720（画布 1262×624）、SwiftShader 可用；测试脚本 `.tmp-test/verify-stage2.mjs`（本地临时脚本，按 `.gitignore` 不入库，结果归档于 `docs/evidence/stage2-results.json`）。
**输入注入方式**：`Input.dispatchKeyEvent` 真实键盘事件、`Input.dispatchTouchEvent` 真实触摸事件（非直接改状态），页面读取 `#diag-json` 诊断快照与 DOM 断言。

| 编号 | 测试内容 | 结果 | 实测数据 |
| --- | --- | --- | --- |
| T01 | 页面启动 + 引擎初始化 | **PASS** | ready=true，stage=running，WebGL 2 可用，渲染器 ANGLE GTX 1650 |
| T02 | 首帧渲染：FPS / draw calls / 三角形 | **PASS** | 51 FPS（headless），最慢帧 16.8ms，**47 draw calls，10,366 三角形**，画布 1262×624 |
| T03 | 初始状态 | **PASS** | 追尾视角、x=0/y=0/z=0、速度 0、着地 |
| T04 | 键盘 W 持续加速 | **PASS** | 1.8s 后 77 km/h，z=-20.26，heading=0，输入计数 throttle=1 |
| T05 | 松开油门滑行减速 + 释放输入 | **PASS** | 77 → 61 km/h，throttle 计数归 0 |
| T06 | W+A 左转 | **PASS** | heading=+1.02 rad，x=-5.18（向左），speed=55 km/h |
| T07 | 键盘 S 刹车至停止 | **PASS** | 86 → 0 km/h，`braking` 标志被采样到 true |
| T08 | C 切第一人称驾驶舱，不重置车辆 | **PASS** | camera chase→cockpit，z -10.17→-19.82（Δ9.7m，持续行驶中），速度 76 km/h 未归零 |
| T09 | C 切回追尾 | **PASS** | camera=chase |
| T10 | 触屏按钮布局（1280×720） | **PASS** | 油门 104px@(1192,556)、左转 94px@(65,561)、刹车 82px@(1085,567)，可见不重叠 |
| T11 | 触屏按住油门 | **PASS** | 1.5s 后 66 km/h，throttle 计数 1，按钮 active 样式 |
| T12 | 触屏松开油门 | **PASS** | 计数归 0，active 移除，速度回落 66→62 |
| T13 | 多点触控（油门 + 左转） | **PASS** | 43 km/h，heading=+1.09，x=-6.55（左移并顶到护栏限位），两路计数同时为 1 |
| T14 | 多点全部松开无残留 | **PASS** | 全部计数 0，无 active 按钮 |
| T15 | 触屏按住时失焦（blur） | **PASS** | 输入立即清 0、按钮复位，速度 42→41→28 滑行减速 |
| T16 | 键盘按住时失焦 | **PASS** | throttle 计数归 0 |
| T17 | ESC 暂停 | **PASS** | 遮罩显示；两次快照 elapsed=23.6/23.6、z=-3.65/-3.65 完全冻结；诊断 paused=true |
| T18 | 点击「继续游戏」恢复 | **PASS** | 遮罩隐藏，paused=false，物理继续（36→26 km/h 滑行） |
| T19 | 触屏「暂停」按钮 | **PASS** | paused=true 且遮罩显示 |
| T20 | 触屏「继续游戏」按钮 | **PASS** | paused=false |
| T21 | 触屏「重置」按钮 | **PASS** | z -6.32→0，速度 0，resets 计数 +1 |
| T22 | 触屏「视角」按钮 | **PASS** | camera=cockpit（截图 `stage2_desktop_cockpit.png`） |
| T23 | HUD 速度数字与物理速度一致 | **PASS** | 暂停同步瞬间 HUD=57 / 物理=57 km/h |
| T24 | 诊断面板展开 / 收起 | **PASS** | 点击状态胶囊切换显示，截图 `stage2_desktop_diag_open.png` |
| T25 | 护栏碰撞不穿墙 | **PASS** | 持续右转加速后 x=6.55（= 7.5 护栏内面 − 0.95 半宽），wallContact=true |
| T26 | 主页面无控制台错误 / 未捕获异常 | **PASS** | none |
| T27 | `?spawn=final` 调试出生点 | **PASS** | z=-780，检查点已通过 4/4 |
| T28 | 冲过终点线 | **PASS** | 4.2s 时 finished=true，最终 progress=100%（结束后回到检查点显示 85.5%） |
| T29 | 冲出赛道尽头 → 跌落检测 → 重置 | **PASS** | falls=1，resets=1，重置到 z=-780，最终速度≈0（截图 `stage2_desktop_after_fall_reset.png`） |
| T30 | 终点 / 跌落页面无控制台错误 | **PASS** | none |
| T31 | `file://` 本地加载（同 WebView 场景） | **PASS** | ready=true，55 FPS，protocol=file:，键盘可驾驶（0→33 km/h） |
| T32 | `file://` 页面无控制台错误 | **PASS** | none |

**合计 32 项全部 PASS**（`docs/evidence/stage2-results.json`）。

### 本阶段发现并修复的问题（均有复测）

| # | 问题 | 根因 | 修复 |
| --- | --- | --- | --- |
| 1 | `?spawn=final` 出生在 z=-600（应为 -780） | 检查点索引 off-by-one（`checkpointPassed - 1` 多减了 1） | `RacingScene` 改为 `checkpoints[checkpoints.length - 1]`；T27–T29 复测通过 |
| 2 | 暂停后诊断快照仍显示 `paused=false` | 暂停时循环只渲染不更新 UI，HUD / 诊断不刷新 | `GameApp.setPaused` 内同步调用 `syncUiNow()`（速度 + 诊断） |
| 3 | 切后台（或暂停时切后台）恢复后画面可能静止 | `resumeLoop` 在 `paused` 时直接返回且不重启 rAF | `setPaused(false)` 在 rAF 停止时重新 `requestAnimationFrame` |
| 4 | 第一人称看到漂浮的车头灯与前轮轮毂 | 车身外壳从内部因背面剔除不可见，但头灯 / 车轮是独立网格仍然渲染 | `CarModel.setCockpitView()` 在驾驶舱视角隐藏头灯与前轮；仪表台下加前隔板封缝 |
| 5 | 第一人称左侧大片黑墙、车顶遮挡上半屏、仪表背光刺眼 | 侧门内衬离眼位过近；车顶内衬延伸到相机上方；仪表背光过大过亮 | 去掉侧门内衬、车顶内衬后移、仪表背光缩小降亮、调整眼位与俯仰（T08/T22 截图复检） |
| 6 | 远景岛屿像巨大的橙色纸锥 | 锥体过大（高 200m）过近，被夕阳直射染成橙色 | 改为 14 座矮岛（高 46–110m）并外移到 560–1460m，颜色改灰蓝 |
| 7 | 低速转向过于灵敏（60 km/h 时 1.3s 就转 65°） | 横向抓地上限偏高 | `maxLatAccel` 15 → 13；T06/T13 复测 |
| 8 | 无环境反射时金属发黑 | 金属材质（车漆 / 护栏 / 玻璃）缺少环境贴图 | 启动时用 `PMREMGenerator` 从程序化渐变环境图生成 `scene.environment`（一次生成，`dispose` 释放） |

> 另有 3 处为**测试脚本自身时序**问题（非产品缺陷），已修正测试逻辑：刹车标志采样窗口过短、松开油门 1.8s 尚未完全滑行到 0、重置前位移阈值过严。

## S2-7. 尚未验证的内容

| 项目 | 状态 | 说明 |
| --- | --- | --- |
| Android 真机运行阶段 2 | **NOT TESTED** | 代码与桌面自动化已通过；触屏手感、驾驶舱视角、真机帧率需用户按 `docs/ANDROID_TEST_GUIDE_STAGE2.md` 实测 |
| Android 真机触屏（多点 / 失焦 / 长按） | **NOT TESTED** | 桌面已用 CDP 真实触摸事件验证，真机 WebView 行为待实测 |
| H5 外壳回归（首页文案改动后） | **NOT TESTED** | 本阶段未重跑 `publish web` 与浏览器外壳验证；`pages/game/game.vue` 未改动 |
| 阶段 2 的 APK 云打包 | **NOT TESTED** | 阶段 1 已验证云打包链路与本地产物入包；本阶段产物已通过 HBuilderX `appResource` 导出确认可入包，APK 在阶段 7 统一打包验证 |
| 中低端 Android 机性能 | **NOT TESTED** | 仅阶段 1 在 Adreno 840 高端机有 120 FPS 数据；本阶段 47 draw calls / 1.04 万三角形预计不高，但**不宣称任何机型帧率** |
| 断网启动 / 返回键 / 长时间稳定性 | **NOT TESTED** | 阶段 1 遗留项，随阶段 2 真机回归一并确认 |

## S2-8. 已知问题与阶段 2 边界

1. 赛车为**程序化占位模型**（非最终美术资产，阶段 6 替换）；碰撞为边界钳制 + 减速，不是刚体物理；无倒车档（刹车到 0 即停）。
2. 赛道为直线高架原型，无弯道 / 坡道 / 跳台（地面高度查询接口 `supportHeightAt` 已预留，阶段 4 玩法接入）。
3. 冲过终点仅记录 `finished=true` 并提示，无结算界面（阶段 3）。
4. 无音效（阶段 3）。
5. 顶部状态栏 / 手势条仍可见（沉浸式全屏留阶段 7）；暂停为简易遮罩（阶段 3 换正式暂停菜单）。
6. `index.html?spawn=final` 为自动化测试调试入口（影响极小，已在 README 说明）。
7. 触屏按钮只保证 1280×720 及常见横屏比例（媒体查询在窄屏缩小按钮）；极端分辨率待真机确认。

## S2-9. 回滚方法

- 阶段 2 代码与产物在 `ER-002` 提交中；文档在 `ER-003`。
- 回到阶段 1：`git revert <ER-002 哈希> <ER-003 哈希>`，或 `git reset --hard <ER-001b 哈希>`（仅本地仓库，之后重新 `npm run build` 即可恢复阶段 1 产物）。
- 仅回滚构建产物：`git checkout <ER-001b 哈希> -- hybrid/html/game` 或重新构建后覆盖。

## S2-10. Git commit

- `ER-002: basic racing prototype (car, track, physics, cameras, touch input)`
- `ER-003: stage 2 test report, docs and android test guide`

## S2-11. 下一阶段任务（阶段 3：游戏基础系统）

1. 主菜单 / 关卡入口（uni-app 页面 + 引擎消息接口，按 TECH_ARCHITECTURE 第 5 节方案，不引 CDN）。
2. 正式暂停菜单（继续 / 重新开始 / 返回主页）、结算界面（用时 / 检查点 / 铜银金评级雏形）。
3. 关卡流程：倒计时开始 → 检查点计时 → 冲线判定 → 结算；失败条件（跌落次数上限 / 超时）。
4. Web Audio 程序化合成基础音效：引擎声（随转速 / 速度变调）、碰撞、检查点、冲线（原创合成，无版权风险）。
5. 设置页雏形（画质档位 / 音效开关 / 控制选项），进度保存（uni.setStorageSync）。

---

# 阶段 3 测试报告：游戏基础系统（ER-004）

- 报告日期：2026-12-26
- 对应提交：`ER-004: gameplay foundation (menu, pause, result, timer, sfx, settings)`；文档提交 `ER-004b`
- 状态定义：`PASS` 有实际测试证据；`FAIL` 测试失败；`BLOCKED` 受环境 / 外部条件阻塞；`NOT TESTED` 尚未执行。

## S3-1. 本阶段目标

在阶段 2 的赛车原型之上，补齐一款完整游戏的基础系统层，并修复真机回传截图暴露的流程缺陷：

1. **关卡流程状态机**：`countdown（3-2-1-GO）→ racing → finished | failed`；倒计时期间车辆静止、输入无效；比赛计时、检查点分段计时、冲线判定、评级（S/A/B/C）；失败条件：超过时限（120s）或跌落达到上限（5 次）。
2. **主菜单 / 关卡入口**：主菜单（开始游戏、设置、最佳纪录）、关卡选择页（海景直道可玩 + A/B/C/D 四种玩法占位卡片）。
3. **暂停菜单**：继续游戏 / 重新开始 / 返回主菜单，并显示当前用时与检查点进度；冻结物理与计时。
4. **结算界面**：冲线成功（评级徽章、用时、最佳纪录、新纪录标记、检查点、跌落、各检查点分段用时）与失败（挑战超时 / 跌落过多）共用；按钮：再来一次 / 返回主菜单。
5. **基础音效**：Web Audio 程序化合成（引擎声随速度变调、撞墙噪声、检查点提示音、冲线琶音、失败滑音、倒计时提示、UI 点击），零音频文件、零版权风险；首次用户手势解锁。
6. **游戏设置**：音效开关、画质档位（高 / 中 / 低，影响像素比上限、阴影开关与阴影贴图尺寸）；保存在 uni storage，进入游戏页时通过 query 传给引擎。
7. **uni-app ↔ 引擎消息接口**：进游戏方向 = URL query（level / sound / quality）；出引擎方向 = `uni.postMessage`（`exit` 返回主菜单、`result` 回传成绩），宿主未注入时以 iframe `postMessage` / `plus.webview` 兜底。
8. **修复阶段 2 遗留缺陷**：冲线后重置导致「已冲线」残留且无法再次冲线（改为状态机后由 T19 / T20 覆盖）；已通过检查点拱门荧光绿过亮（自发光 1.5 → 0.38 并改深绿）。

## S3-2. 修改的文件

| 文件 | 说明 |
| --- | --- |
| `game-engine/src/gameplay/RacingScene.ts` | 重写为流程状态机：倒计时 / 计时 / 分段 / 冲线 / 评级 / 超时与跌落判负 / restart / onCountdown / onFinish；`?spawn=final` 与 `?timeLimit=`（仅调试） |
| `game-engine/src/core/GameApp.ts` | 接入 settings / level / bridge / sfx；暂停菜单、结算、重新开始、退出回调；引擎声每帧更新；画质档位（像素比上限 / 阴影）；首次手势解锁音频；结算后冻结循环更新 |
| `game-engine/src/ui/Hud.ts` | 新增计时器、倒计时大字、暂停菜单三按钮与进度摘要、结算面板（评级 / 分段 / 新纪录）、设置行；`chip-cp` 按阶段显示「准备发车 / 检查点 x/y / 已完赛 / 挑战失败」 |
| `game-engine/src/track/Track.ts` | 检查点拱门两种状态常量（待通过 / 已通过，亮度下调）；新增 `resetCheckpoints()` |
| `game-engine/src/main.ts` | 解析 query 设置与关卡、创建 `Sfx` 与 `PlatformBridge`、写入 `settings / level / host` 诊断、版本 0.3.0；诊断面板「宿主」行显示 uni 通道状态（真机验证用） |
| `game-engine/public/index.html` | 计时器、倒计时、暂停菜单（3 按钮 + 摘要）、结算面板、诊断面板设置行与「宿主」行及对应样式 |
| `pages/index/index.vue` | 重写为游戏主菜单（开始游戏 / 设置 / 最佳纪录 / 提示） |
| `pages/game/game.vue` | 读取设置与关卡拼 query；处理 `exit` / `result` 消息（写入 uni storage 最佳成绩） |
| `pages.json` | 注册 `pages/levels/levels`、`pages/settings/settings` |
| `hybrid/html/game/*` | 重新构建产物（`assets/game.js` 638.99 KB / gzip 163.62 KB；`index.html` 23 KB，含诊断面板「宿主」行） |

## S3-3. 新增的文件

| 文件 | 职责 |
| --- | --- |
| `game-engine/src/core/Settings.ts` | 设置类型、画质档位参数表、query 解析、最佳成绩 localStorage 读写、`formatTime` 计时格式化 |
| `game-engine/src/core/PlatformBridge.ts` | 宿主消息桥：`uni.postMessage` → iframe `postMessage` → `plus.webview` 兜底；`hosted` / `hasUni` 标记 |
| `game-engine/src/audio/Sfx.ts` | Web Audio 程序化音效：引擎声（双振荡器 + 低通 + 随速度变调）、撞墙噪声、检查点、冲线、失败、倒计时、UI；`unlock()` 手势解锁；`status()` 诊断 |
| `game-engine/src/gameplay/Levels.ts` | 关卡配置（id / 名称 / 时限 / 跌落上限 / S-A-B-C 评级阈值）、`findLevel`、`rankForTime` |
| `pages/levels/levels.vue` | 关卡入口页：海景直道卡片（带最佳成绩）+ 特技飞车 / 障碍挑战 / 公路竞速 / 物理挑战占位卡片（点击提示阶段 4 开放） |
| `pages/settings/settings.vue` | 设置页：音效开 / 关、画质 高 / 中 / 低，写入 `er_settings` |
| `docs/ANDROID_TEST_GUIDE_STAGE3.md` | 阶段 3 真机验证清单与回填模板 |
| `docs/evidence/stage3_*.png / stage3*-results.json` | 阶段 3 测试证据（13 张截图 + 2 份结果 JSON） |

## S3-4. 删除的文件及原因

无（本阶段未删除文件）。

## S3-5. 构建与编译命令

```bash
cd /d/ExtremeRush/game-engine
npx tsc --noEmit       # 0 错误
npm run build          # vite build + copy-html
# → ../hybrid/html/game/index.html
# → ../hybrid/html/game/assets/game.js  (638.99 kB / gzip 163.62 kB；磁盘 624.0 KB IIFE；index.html 23,234 字节)

# HBuilderX：编译 uni-app 并导出 App 资源（验证 4 个页面 + 新引擎产物入包）
cli.exe publish app-android --type appResource --project "D:/ExtremeRush"
# → unpackage/resources/__UNI__1E11F29/www/hybrid/html/game/{index.html,assets/game.js}
# → pages/index/index、pages/levels/levels、pages/settings/settings、pages/game/game 均注册在 app-config-service.js

# HBuilderX：发行 H5，用于外壳页面交互验证
cli.exe publish web --project "D:/ExtremeRush"
# → unpackage/dist/build/web/
```

## S3-6. 实际执行的测试与结果

**测试环境**：Windows 10、Chrome 159 headless（CDP 驱动）、ANGLE D3D11 / GTX 1650、视口 1280×720、触屏仿真开启、`--autoplay-policy=no-user-gesture-required`；测试脚本 `.tmp-test/verify-stage3.mjs`（29 项）与 `.tmp-test/verify-h5-stage3.mjs`（6 项），按 `.gitignore` 不入库，结果归档于 `docs/evidence/stage3-results.json` 与 `stage3-h5-results.json`。
**输入注入方式**：`Input.dispatchKeyEvent` / `Input.dispatchTouchEvent` / `Input.dispatchMouseEvent` 真实事件；脚本在页面加载前注入模拟宿主 `window.uni.postMessage` 以验证消息回传。

### 引擎主流程（29 项，全部 PASS）

| 编号 | 测试内容 | 结果 | 实测数据 |
| --- | --- | --- | --- |
| T01 | 启动：版本 0.3.0、query 设置 / 关卡解析、宿主通道识别 | **PASS** | `settings={sound:true,quality:'high'}`、`level=1 海景直道`、`host.hasUni=true` |
| T02 | 初始阶段为倒计时，车辆静止，倒计时大字可见 | **PASS** | `phase=countdown`、`countdown=3`、`#countdown` 可见文本「3」 |
| T03 | 倒计时期间按住 W 无效 | **PASS** | 按住 0.5s 后 `speed=0`，仍为 countdown |
| T04 | 倒计时结束进入比赛：计时开始、计时器格式、状态胶囊 | **PASS** | `phase=racing`、`raceTime=0.43`、`#timer-value=00:00.51`、`chip=检查点 0/4` |
| T05 | W 加速 + HUD 计时器与比赛计时一致 | **PASS** | 58 km/h、`z=-10.79`、timer 00:01.96 vs raceTime 1.75（±0.4s 内） |
| T06 | 触屏油门按住 / 松开 | **PASS** | 按住 1.2s：held=1、103 km/h；松开：held=0 |
| T07 | 音效经用户手势解锁后 running | **PASS** | `audio={enabled:true,state:'running'}` |
| T08 | ESC 暂停：菜单显示（含摘要）、计时与车辆冻结 | **PASS** | 摘要「海景直道 · 用时 00:04.01 · 检查点 0/4」；两次采样 t=4.02 / z=-63.58 不变 |
| T09 | 暂停菜单含继续 / 重新开始 / 返回主菜单三按钮 | **PASS** | 三者均可见 |
| T10 | 「继续游戏」：遮罩隐藏、计时与物理恢复 | **PASS** | `paused=false`、t 4.02 → 4.39 |
| T11 | 「重新开始」：回到倒计时，计时 / 检查点 / 位置清零 | **PASS** | `phase=countdown`、`t=0`、`cp=0`、`z=0`、`paused=false` |
| T12 | 「返回主菜单」：发送 exit 消息 | **PASS** | `posted=[{er:true,kind:'exit'}]` |
| T13 | 正常行驶通过检查点 1：分段计时、提示、进度 | **PASS** | `cp=1`、`split=6.63s`、toast「检查点 1/4 · 00:06.63」、进度 23% |
| T14 | 主流程页面无控制台错误 / 未捕获异常 | **PASS** | `[]` |
| T15 | `spawn=final` 出生在最后检查点，关卡 id 识别 | **PASS** | `level.id=coast-straight`、`z=-780`、countdown |
| T16 | 发车瞬间通过最后检查点 | **PASS** | `cp=4/4`、`splits=[0.02]`、chip「检查点 4/4」 |
| T17 | 冲线结算：评级 / 用时 / 最佳 / 检查点 / 分段 / 已完赛 | **PASS** | 徽章 S、`00:04.33`、最佳 00:04.33、4/4、1 条分段、新纪录标记可见、chip「已完赛」 |
| T18 | 最佳成绩写入 localStorage 并回传宿主 | **PASS** | `er_best_coast-straight=4.33`；`result` 消息 `{success:true,time:4.33,best:4.33,rank:'S'}` |
| T19 | 结算后冻结：ESC 不叠暂停、R 不重置（阶段 2 缺陷回归） | **PASS** | 0.6s 后 t / z 不变、`resets=0`、`paused=false`、暂停遮罩隐藏 |
| T20 | 结算「再来一次」：回到起点倒计时并全部清零 | **PASS** | `phase=countdown`、`cp=0`、`z=0`、`t=0`、结算遮罩隐藏 |
| T21 | 第二次（更慢）冲线：最佳不被覆盖、不显示新纪录 | **PASS** | 首局 4.33s / 次局 20.44s；best 仍 4.33；新纪录标签隐藏；消息 best=4.33 |
| T22 | 结算「返回主菜单」：发送 exit 消息 | **PASS** | 消息序列 `result, result, exit` |
| T23 | 冲线流程页面无控制台错误 | **PASS** | `[]` |
| T24 | 超时判负：failed + 「挑战超时」/ × / 失败样式 + success=false | **PASS** | `race.phase=failed`、`failReason=timeout`、`rank=null`、`time=5.01`、消息 `success:false` |
| T25 | 失败后「再来一次」：从起点重新倒计时 | **PASS** | `phase=countdown`、`z=0`、结算遮罩隐藏 |
| T26 | 判负流程页面无控制台错误 | **PASS** | `[]` |
| T27 | `quality=low&sound=0`：阴影关闭、像素比 1、音效禁用 | **PASS** | `runtime.shadows=false`、`pixelRatio=1`；手势后 `audio.state` 仍为 `disabled`；设置行「音效关 · 画质低 · 关卡 海景直道」 |
| T28 | `quality=medium`：阴影开、像素比 ≤1.5；音频 locked → running | **PASS** | `shadows=true`、`pr=1`（视口 dpr=1）、手势前 `locked`、按键后 `running` |
| T29 | `file://` 本地加载（同 Android WebView 场景） | **PASS** | `protocol=file:`、倒计时 → racing、61 km/h、`z=-11.81`、无错误 |

### uni-app 外壳 H5 版（6 项，全部 PASS）

| 编号 | 测试内容 | 结果 | 实测数据 |
| --- | --- | --- | --- |
| H01 | 主菜单：标题 / 开始游戏 / 设置 / 最佳纪录 | **PASS** | 文本与按钮均渲染（截图 `stage3_h5_home.png`） |
| H02 | 关卡入口：海景直道 + A/B/C/D 四种玩法占位 | **PASS** | 5 张卡片，含「阶段 4 开放」（截图 `stage3_h5_levels.png`） |
| H03 | 游戏页：iframe 加载引擎就绪，query 正确 | **PASS** | `src=.../index.html?level=coast-straight&sound=1&quality=high`，`__ER_BOOT__.ready=true` |
| H04 | 设置页：切「关」「低」并写入 uni storage | **PASS** | `er_settings={"type":"object","data":{"sound":false,"quality":"low"}}` |
| H05 | 设置生效回路：再次进入游戏引擎收到新参数 | **PASS** | `src=...?level=coast-straight&sound=0&quality=low`，引擎 `diag.settings={sound:false,quality:'low'}` |
| H06 | H5 外壳页面无控制台错误 / 异常 | **PASS** | `[]` |

### 本阶段发现并修复的问题

| # | 问题 | 根因 | 修复 |
| --- | --- | --- | --- |
| 1 | 倒计时数字提前消失，出现 0.5–0.7s 空白后才出现下一个数字 | 每个数字用独立 1050ms 定时器隐藏；首帧着色器编译卡顿使下一数字晚到，数字先被隐藏 | `Hud.showCountdown` 改为数字由下一次调用替换（与倒计时进度严格同步），只有「GO!」使用 850ms 定时隐藏（探针脚本复测时间线连续） |
| 2 | （阶段 2 真机缺陷）冲线后重置：回到检查点但顶部仍「已冲线」，且无法再次冲线 | 阶段 2 无流程状态机，`resetVehicle` 未清理 `finished` | 阶段 3 状态机：`finished` 后冻结并弹结算；`restart()` 统一清空 finished / 计时 / 检查点 / 拱门颜色（T11 / T19 / T20） |
| 3 | （阶段 2 真机关感）已通过检查点拱门荧光绿过亮 | 自发光 0x35ff8f × 1.5 | 深绿 0x2fd17a × 0.38；待通过态 0x2cc8ff × 0.85；`resetCheckpoints()` 支持重开恢复 |

> 另修正测试脚本自身问题 3 处：第二局从起点全程约 20s，等待上限 14s → 27s（T21/T22）；超时判负断言误读 `diag.race.failReason` → `diag.racing.failReason`（T24）；关卡页文本截断长度 240 → 560（H02）。
>
> 交付前为真机验证补了诊断面板「宿主」行（`hud-host`：`uni 通道 ✓` / `iframe 兜底（未见 uni）` / `未见 uni 注入（独立页面或仅 plus 兜底）`），方便在手机上直接确认 `uni.postMessage` 是否被 App 端注入；随后重新构建并**重跑全部自动化：引擎 29/29 PASS、H5 外壳 6/6 PASS**，`appResource` 重新导出成功（含新 `index.html` 23,234 字节与 `game.js` 638,995 字节）。

## S3-7. 尚未验证的内容（不宣称通过）

| 项目 | 状态 | 说明 |
| --- | --- | --- |
| 阶段 3 的 Android 真机运行（触屏 / 音效 / 结算 / 暂停 / 设置生效） | **NOT TESTED** | 代码与桌面自动化已通过；需用户按 `docs/ANDROID_TEST_GUIDE_STAGE3.md` 在真机实测 |
| Android 真机上 `uni.postMessage`（返回主菜单 / 回传成绩） | **NOT TESTED** | 桌面用模拟 `window.uni` 验证了发送逻辑与宿主编排；**App 端 web-view 是否自动注入 `uni` 通道须真机确认**（诊断面板「宿主」行直接显示 `uni 通道 ✓` / `未见 uni 注入`，同时 `#diag-json` 的 `host.hasUni` 可查；未注入时已做 `plus.webview` / iframe 兜底） |
| Android 真机 web-view 本地页面是否保留 query（`?level=&sound=&quality=`） | **NOT TESTED** | H5 iframe 实测保留；App 端本地页面路径带 query 需真机确认，诊断面板「设置」行会显示引擎实际收到的音效 / 画质 / 关卡（若被剥离则回退默认：音效开 / 高画质 / 第 1 关，不影响游玩） |
| Android 真机音效实际出声与音量 | **NOT TESTED** | 桌面 headless 验证了 AudioContext 经手势解锁进入 running；听感与音量需真机确认 |
| 真机 `quality=low/medium` 帧率收益 | **NOT TESTED** | 未采集任何机型帧率数据，不宣称达标 |
| 跌落达到上限判负（`falls >= 5`） | **NOT TESTED（本关不可达）** | 当前赛道终点线（-860）在桥尾（-900）之前，冲线即结束，正常游玩无法累计 5 次跌落；逻辑已实现，待阶段 4 带缺口 / 无护栏的关卡验证 |
| 阶段 3 的 APK 云打包与实际安装 | **NOT TESTED** | 阶段 1 已打通云打包链路；本阶段仅验证 `appResource` 导出包含 4 页面 + 新引擎产物；正式打包留阶段 7 |
| 真机返回键 / 断网启动 / 切后台恢复 / 长时间稳定性 | **NOT TESTED** | 阶段 1/2 遗留项，随阶段 3 真机回归一并确认 |
| 中低端机性能 | **NOT TESTED** | 桌面 draw calls ≈ 47（+ 结算 / 菜单 DOM 无 3D 开销）；**不宣称任何机型帧率** |

## S3-8. 已知问题与阶段 3 边界

1. 赛车仍为程序化占位模型（阶段 6 替换）；赛道仍只有直线高架一关（阶段 4 扩展四种玩法）。
2. 评级阈值（S ≤ 28s / A ≤ 36s / B ≤ 48s）、时限 120s、跌落上限 5 为初版估计，未针对手感调优；可用 `?timeLimit=秒` 在调试时覆盖（仅用于自动化验证超时判负）。
3. 音频为 1 个引擎声 + 5 类提示音，无背景音乐（阶段 6 评估）；引擎声在倒计时期间以低怠速存在。
4. 结算后不可「自由驾驶」——只能再来一次或返回主菜单。
5. 设置（音效 / 画质）在进入游戏页时生效，游玩中途修改需退出重进；暂停菜单内不含设置项。
6. 首页 / 关卡页 / 设置页为 H5 验证通过的 uni-app 页面，**App 端真机外观尚未截图确认**。
7. 顶部系统状态栏、手势条仍可见（阶段 1 遗留，沉浸式全屏留阶段 7）；无人声 / 引擎转速表 UI。
8. 题目书阶段 3 列表中的「检查点」为检查点计时 + 视觉拱门变色（阶段 2 已有），未新增检查点类型。

## S3-9. 回滚方法

- 阶段 3 代码与产物在 `ER-004`，文档在 `ER-004b`；阶段 2 真机证据在 `ER-003b`。
- 回到阶段 2：`git revert <ER-004 提交> <ER-004b 提交>`，或 `git reset --hard 8ba6186`（ER-003b 哈希，仅本地仓库；之后在 `game-engine` 重新 `npm run build` 恢复产物）。
- 仅回滚引擎产物：`git checkout 8ba6186 -- hybrid/html/game`。
- 仅回滚 uni-app 页面：`git checkout 8ba6186 -- pages pages.json`（会同时移除 levels / settings 两页的注册与目录，需手动删除这两个新目录）。

## S3-10. Git commit

- `ER-004: gameplay foundation (menu, pause, result, timer, sfx, settings)`
- `ER-004b: stage 3 test report, docs and android test guide`

## S3-11. 下一阶段任务（阶段 4：四种玩法）

按任务书阶段 4，在**共用**的统一车辆控制、摄像机、输入、关卡流程之上，逐一接入四种玩法的独立关卡配置与赛道结构：

- **A 特技飞车**：高空悬浮赛道、巨型跳台（腾空与落地判定）、环形 / 斜坡 / 空中弯道、空中金币、特技落地检查点。
- **B 障碍挑战**：旋转巨锤、移动挡板、伸缩障碍、断裂道路、移动平台、限时通过（与时限 / 检查点复用）。
- **C 公路竞速**：城市高速、山路、沿海道路（弯道与高度变化，`Track.supportHeightAt` 已预留非零高度）、多车道、交通车辆、漂移与超车、计时挑战。
- **D 物理挑战**：陡坡、平衡桥、狭窄道路、跳跃、坡道冲刺、碰撞与惯性（先评估街机物理是否足够，再决定是否引入物理引擎并核查许可证）。

**开阶段 4 前需要用户完成**：按 `docs/ANDROID_TEST_GUIDE_STAGE3.md` 在真机走一遍阶段 3 的菜单 / 倒计时 / 暂停 / 结算 / 音效 / 设置，并回传 3–4 张截图与诊断面板文字（重点确认 `host.hasUni` 与 query 是否生效）。
