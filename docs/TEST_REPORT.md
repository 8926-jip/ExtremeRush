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

---

# 阶段 4 测试报告：四种玩法（ER-005）

- 报告日期：2026-12-26
- 对应提交：`ER-005: stage 4 four gameplay modes (stunt, obstacle, highway, physics)`；文档提交 `ER-005b`
- 状态定义：`PASS` 有实际测试证据；`FAIL` 测试失败；`BLOCKED` 受环境 / 外部条件阻塞；`NOT TESTED` 尚未执行。

## S4-1. 本阶段目标

在**不复制**赛车控制 / 车辆数据 / 摄像机 / 输入 / 关卡流程的前提下，用数据驱动的关卡定义支撑 5 个关卡（基础驾驶 + A/B/C/D 四种玩法），全部共用同一套 `DEFAULT_SPEC` 车辆物理、`CameraSystem`、`InputManager`、`RacingScene` 状态机与 HUD：

1. **通用赛道模型**：弧长 `s` + 横向偏移 `d` 的赛道坐标，支持直线 / 圆弧（定曲率）/ 高度线性变化 / 变宽 / 缺口（无路面）/ 断裂路面（band 函数）/ 移动平台（横向往复）/ 护栏（左右单选或双侧、可不带）。
2. **A 特技飞车「云端回环」**（`stunt-skyway`）：高空悬浮赛道（基础高度 y=60）、爬升弯道、360° 螺旋环塔、两座巨型跳台 + 空中缺口、空中金币、落地检查点（`s >= 检查点 && grounded`）。
3. **B 障碍挑战「钢构回廊」**（`obstacle-foundry`）：旋转巨锤、横向移动挡板、两段断裂道路、横向移动平台（站在上面会被带动，站到平台外坠落）、限时 + 跌落上限 3 次。
4. **C 公路竞速「山海长路」**（`highway-riviera`）：城市高速 → 盘山弯道 → 沿海公路（3 个区域主题）、同向行驶车流、高速「刹车 + 转向」漂移、护栏导向。
5. **D 物理挑战「峡谷试炼」**（`physics-canyon`）：陡坡（上坡掉速 / 下坡加速）、平衡桥与狭窄无护栏路段、跳台、坡道冲刺、路障桶。
6. **金币与结算**：关卡金币（HUD 计数、音效、结算金币行、`result` 回传给宿主）；金币为 0 的关卡不显示金币行。
7. **调参依据**：新增无头物理仿真（纯逻辑层机器人司机跑完全部关卡，见 S4-6）与赛道自交检查，用于标定跳台缺口所需车速、环塔半径、评级阈值与时限；**不代替真机手感验证**。

## S4-2. 修改的文件

| 文件 | 说明 |
| --- | --- |
| `game-engine/src/track/Track.ts` | 重写为数据驱动的程序化赛道渲染：按关卡 `TrackSpec` 生成路面 ribbon（按材质 / 缺口 / 移动平台分段）、断裂路面、路缘警示条、桥体侧裙、护栏 ribbon + 立柱、龙门 / 检查点拱门（按赛道切线朝向）、路灯，以及 5 套区域装饰（海岸 / 云海 / 工业钢构 / 城市山海 / 峡谷岩柱）+ 4 套天空主题 |
| `game-engine/src/vehicle/VehiclePhysics.ts` | 车辆状态新增 `s / d / grade / drifting`（速度可为负 = 倒车）；`SupportQuery` 接口改为赛道查询；坡度重力（系数 0.8）、下坡贴地跟随量、跳台按坡度起飞、平台带动、护栏钳制 + **护栏导向**（贴护栏时车头被导向赛道切线，速率 8 rad/s；首次撞击 ×0.72、持续刮擦 1.2/s）、漂移（刹车 + 转向 = 甩尾，抓地 ×1.5、温和手刹减速）、**倒车**（停稳后继续按住刹车/`S` 自动倒车，限速 9 m/s，踩油门即刹停并前进） |
| `game-engine/src/vehicle/CarModel.ts` | 车体俯仰：着地按 `atan(grade)`、腾空按 `atan(竖直速度/水平速度)` 指数平滑；`rotation.order='YXZ'` |
| `game-engine/src/gameplay/Levels.ts` | `LevelConfig` 新增 `kind`；5 个关卡配置（时限 / 跌落上限 / S-A-B-C 阈值按仿真重新标定；ER-005c 因助跑直道加长再次标定 stunt 与 physics） |
| `game-engine/src/gameplay/RacingScene.ts` | 按 `kind` 切换天空 / 光照主题；接入 `TrackModel` + `Track` + `TrackEntities`；金币收集与音效；四类障碍 / 车流命中效果与统一冷却；检查点与终点改为「落地判定」；跌落阈值取 `spec.fallY`；`restart` 清金币 / 冷却 / 仿真时间；调试接口 `debugTeleport / debugForceFinish / debugProbe` 与诊断信息 `getTrackInfo / getEntitySnapshot` |
| `game-engine/src/ui/Hud.ts` | 金币 HUD（`#coin-hud`，无金币关卡隐藏）；结算新增金币行（`#result-coins-stat`，`coinTotal<=0` 时隐藏） |
| `game-engine/src/core/GameApp.ts` | 每帧同步金币 HUD；诊断 `race` 增 `kind / coins / coinTotal`，新增 `track` / `entities`；`result` 消息带金币；暴露调试接口；`exitToMenu()` 改用 `bridge.exit()` 返回值决定是否重开；车辆描述新增「倒车」 |
| `game-engine/src/main.ts` | 版本 0.4.0；`?debug=1` 暴露 `window.__ER_DEBUG__{ teleport(s,d,kmh), forceFinish(), probe(s,d), snapshot() }`；宿主诊断行随 `plusready` / `UniAppJSBridgeReady` 刷新，诊断 `host` 增加 `appWebview` |
| `game-engine/src/audio/Sfx.ts` | 新增金币音效 `coin()`（1245Hz + 1660Hz triangle） |
| `game-engine/src/core/ProceduralTextures.ts` | `createSkyTexture(theme)` 支持 `dusk / day / industrial / canyon` 四套天空；新增 `createPlankTexture()`（桥板）、`createHazardStripeTexture()`（黄黑警示条 / 移动平台） |
| `game-engine/public/index.html` | 计时条内新增金币计数；结算面板新增金币行；诊断标题改「阶段 4 四种玩法」；按需加载本地 `./vendor/uni.webview.js`；刹车按钮改「刹车 / 倒车」 |
| `pages/game/game.vue` | `LEVEL_MAP` 扩为 1–5 及 5 个关卡 id；H5 条件编译下监听 `window.message`（H5 web-view 不支持 `@message`，官方文档要求直接用 `window.postMessage`） |
| `pages/levels/levels.vue` | 5 张关卡卡片全部 `playable: true`（含玩法标签与简介）；副标题改「阶段 4 已开放全部 5 个关卡」；清理占位文案 |
| `pages/index/index.vue` | 版本行改「阶段 4 · 四种玩法（5 关全开）」 |
| `hybrid/html/game/*` | 重新构建产物（`assets/game.js` 679.59 kB / gzip 175.82 kB；磁盘 663.7 KB；`index.html` 23,724 字节） |

## S4-3. 新增的文件

| 文件 | 职责 |
| --- | --- |
| `game-engine/src/track/TrackModel.ts` | 赛道数学模型：`PieceSpec`（长度 / 转角 / 高度变化 / 半宽 / 护栏 / 缺口 / 断裂 band / 移动平台 slide / 材质 / 区域）、解析积分生成采样（步长 2m）、局部窗口查询 `query(x,z,hintS,time,halfWidth)`（返回 `s,d,y,grade,support,wallSide,clampedX,clampedZ,heading,carryX,carryZ`） |
| `game-engine/src/track/levelSpecs.ts` | 5 个关卡的 `TrackSpec`（赛道段、检查点、终点、跌落高度、金币 / 巨锤 / 挡板 / 路障桶 / 车流数据） |
| `game-engine/src/track/Entities.ts` | 交互实体：金币（InstancedMesh）、旋转巨锤、移动挡板、路障桶、车流（InstancedMesh）；确定性时间公式驱动视觉与判定；碰撞检测与实体快照 |
| `game-engine/public/vendor/uni.webview.js` | 官方 uni-app web-view JSSDK v1.5.8（Apache-2.0，DCloud），随 `index.html` 本地加载（不经 CDN），是 App 端 `uni.postMessage` 生效的前提（ER-005c 新增） |
| `docs/licenses/Apache-2.0.txt` | 上述 SDK 的 Apache-2.0 许可证全文（ER-005c 新增） |
| `docs/ANDROID_TEST_GUIDE_STAGE4.md` | 阶段 4 真机验证清单与回填模板 |
| `docs/evidence/stage4_*.png / stage4*-results.json` | 阶段 4 测试证据（桌面引擎截图 + H5 外壳截图 + 引擎 34 项 / H5 7 项结果 JSON；ER-005c 已刷新） |

## S4-4. 删除的文件及原因

无（`Track.ts` 中阶段 2/3 的硬编码直线几何由 `TrackModel` + 数据驱动渲染取代，文件本身保留）。

## S4-5. 构建与编译命令

```bash
cd /d/ExtremeRush/game-engine
npx tsc --noEmit       # 0 错误
npm run build          # vite build + copy-html
# → ../hybrid/html/game/index.html  (24,398 字节)
# → ../hybrid/html/game/assets/game.js  (680,336 字节 = 664.4 KB；gzip 174,730 字节)
# → ../hybrid/html/game/vendor/uni.webview.js  (7,044 字节，含来源/许可声明横幅)

# HBuilderX：编译 uni-app 并导出 App 资源
cli.exe publish app-android --type appResource --project "D:/ExtremeRush"
# → unpackage/resources/__UNI__1E11F29/www/ 共 1.5 MB；hybrid/html/game/assets/game.js 680,336 字节、vendor/uni.webview.js 7,044 字节（与仓库产物 sha1 一致）
# → app-service.js 含 5 关文案（全部 5 个关卡）

# HBuilderX：发行 H5
cli.exe publish web --project "D:/ExtremeRush"
# → unpackage/dist/build/web/
```

## S4-6. 实际执行的测试与结果

**测试环境**：Windows 10、Chrome 159 headless（CDP 驱动）、ANGLE D3D11 / GTX 1650、`--enable-unsafe-swiftshader --autoplay-policy=no-user-gesture-required`；引擎测试视口 960×540，H5 外壳 1280×720。
**脚本（按 `.gitignore` 不入库）**：`.tmp-test/verify-stage4.mjs`（34 项，含 ER-005c 新增的 A7 重生可恢复、D8 倒车）、`.tmp-test/verify-h5-stage4.mjs`（7 项，含 H07 返回主菜单）、回归 `.tmp-test/verify-stage3.mjs`（29 项）；无头仿真 `.tmp-test/sim/headless.ts`（机器人司机跑全程）、`geom.ts`（赛道自交检查）、`respawn.ts`（从每个出生点/检查点满油门能否越过下一缺口）。
**输入方式**：`Input.dispatchKeyEvent` 真实按键事件；`?debug=1` 的 `__ER_DEBUG__.teleport(s,d,speedKmh)` 用于把车辆精确放到跳台 / 障碍 / 车流 / 陡坡 / 窄桥前（仅测试用，正常游玩不暴露）。

### 引擎主流程（34 项，全部 PASS）

| 编号 | 测试内容 | 结果 | 实测数据 |
| --- | --- | --- | --- |
| L1 | 关卡 1「海景直道」加载：`kind=coast`、长度 / 终点 / 检查点 / 实体计数，无控制台错误 | **PASS** | `totalLength=940 finish=900 cps=[240,440,640,820] fallY=-18`；无金币 / 障碍 / 车流 |
| L2 | 关卡 2「云端回环」加载 | **PASS** | `kind=stunt totalLength=1542 finish=1516 cps=[294,570,766,1234,1470] fallY=40 coins=28` |
| L3 | 关卡 3「钢构回廊」加载 | **PASS** | `kind=obstacle totalLength=728 finish=706 cps=[180,384,518,628] fallY=-4.5 hammers=5 sliders=8` |
| L4 | 关卡 4「山海长路」加载 | **PASS** | `kind=highway totalLength=1800 finish=1770 cps=[330,600,1210,1530] fallY=-2 traffic=14` |
| L5 | 关卡 5「峡谷试炼」加载 | **PASS** | `kind=physics totalLength=1096 finish=1058 cps=[200,350,540,762,994] fallY=-7 barrels=5` |
| A1 | A 特技：高速冲上第一座跳台腾空飞越 32m 缺口，落到落地平台（未坠落），收集空中金币 | **PASS** | `sawAir=true airY=87.07 landedS=540.94 y=84.5 falls=0 coins=2` |
| A2 | A 特技：HUD 金币计数显示，数值与快照一致 | **PASS** | `#coin-hud` 可见、`#coin-value=2/28`、`coinTotal=28` |
| A3 | A 特技：车速不足冲不过缺口 → 坠落 +1 并回到最近检查点重新起步 | **PASS** | `falls=1 s=294 cp=1 phase=racing` |
| A4 | A 特技：螺旋环塔（半径约 73m、上升 22m）进入后全程按住左转 + 油门可通过，沿环塔上行不坠落 | **PASS** | 到达 `s=850.7 y=96.65 d=-3.12`，`falls` 未增加（`fallsBeforeA4=1`），无坠落 |
| A5 | A 特技：冲线结算显示「金币 n/28」行并回传宿主 `success=true` | **PASS** | `resCoins=11/28` 行可见；`result` 消息 `{levelId:'stunt-skyway',levelIndex:2,success:true,time:20.08,rank:'S'}` |
| A7 | A 特技：跌落重生在检查点 1（s=294，静止）后只按油门即可飞越第一座跳台并落地（失误后不会卡死） | **PASS** | `respawnS=294.01`、坡道/缺口前 `speedAtRamp=160 km/h`、落地 `s=529`、`falls` 未再增加（`falls=1`） |
| A6 | A 特技流程无控制台错误 | **PASS** | `[]` |
| B1 | B 障碍：旋转巨锤命中 → 速度大幅下降并提示 | **PASS** | `speed=32 km/h`，toast「被旋转巨锤击中，减速！」 |
| B2 | B 障碍：撞上移动挡板 → 被顶回约 2m 且速度 ×0.35，并提示 | **PASS** | 传送到 `s=312` 挡板正前方后停在 `s=311.68`、`speed=21 km/h`，toast「撞上移动挡板，被顶回！」 |
| B3 | B 障碍：移动平台横向往复时带动静止车辆（车辆 d 跟随平台位置，不坠落） | **PASS** | 平台偏移 -0.52 → 2.47m，`d=2.44 grounded=true falls=0` |
| B4 | B 障碍：站到移动平台可通行带之外（平台缺口）→ 坠落 +1 并重置到检查点 | **PASS** | `falls=1`，重置到已通过检查点 `s=384` |
| B5 | B 障碍：断裂道路（右半缺失）——驶入缺失侧坠落 +1，留在左侧半幅路面稳定不坠落 | **PASS** | 缺失侧 `falls=2`；左侧 `d=-3 s=190 grounded=true falls 不再增加` |
| B6 | B 障碍：累计 3 次坠落（`maxFalls=3`）→ 判负「跌落过多」，失败样式并回传 `success=false` | **PASS** | `phase=failed failReason=falls`，标题「跌落过多」，副标「钢构回廊 · 跌落达到上限」，消息 `success:false rank:null` |
| B7 | B 障碍：判负后「再来一次」→ 回到起点倒计时，跌落 / 计时 / 位置清零 | **PASS** | `phase=countdown falls=0 s=24` |
| B8 | B 障碍：终点冲线 → `finished`，结算显示评级 / 用时（障碍关无金币行） | **PASS** | `phase=finished rank=S`，`#result-coins-stat` 不可见 |
| B9 | B 障碍流程无控制台错误 | **PASS** | `[]` |
| C1 | C 公路：追尾车流 → 速度 ×0.55 并横向推开约 1.1m，提示「撞到车流」 | **PASS** | 车道 5.2 → 被推到 `d=6.26`（+1.06m）、`speed=39 km/h`、toast「撞到车流，减速！」 |
| C2 | C 公路：高速「刹车 + 转向」进入漂移（`drifting=true`，减速温和）；松开方向继续刹车转为全力制动（减速快得多） | **PASS** | 漂移 0.32s 后 108 km/h（`yaw=0.90 rad/s`）；松方向 0.42s 后 55 km/h、`drifting=false` |
| C3 | C 公路：弯道外侧护栏有效——不转向直行被护栏钳制（`wallContact` 出现、`d` 不超过护栏内限 6.55m），沿护栏滑行不坠落 | **PASS** | `maxD=6.55 wallHits=2 falls=0 s=244.69` |
| C4 | C 公路：终点冲线 → `finished`，结算面板正常 | **PASS** | `rank=S`、结算遮罩可见 |
| C5 | C 公路流程无控制台错误 | **PASS** | `[]` |
| D1 | D 物理：坡度 0.30 的 80m 陡坡——全油门 190 km/h 冲坡 71m 后速度明显下降 | **PASS** | 190 → 170 km/h（`s=196.18 grade=0.30`） |
| D2 | D 物理：下坡松油门（坡度 -0.343）比平地松油门同距离后速度快得多 | **PASS** | 下坡 126 km/h vs 平地 78 km/h |
| D3 | D 物理：平衡桥（半宽 2.4m、无护栏）——居中静止稳定不坠落；高速偏出桥面立即坠落并回检查点 | **PASS** | 静止 `y=0 grounded=true falls=0`；偏出后 `falls=1 s=350` |
| D4 | D 物理：冲上跳台腾空飞越 26m 缺口并落到落地平台 | **PASS** | `sawAirD=true airYD=9.33`，落到 `y=7` 平台 `s=775.04`，坠落数未增加（`falls=1` 为此前 D3 累计） |
| D5 | D 物理：撞到路障桶 → 速度 ×0.55 并提示 | **PASS** | `speed=40 km/h`，toast「撞到路障桶，减速！」 |
| D6 | D 物理：坡道冲刺（34m 爬升 9m）飞越 24m 缺口后冲线 → `finished` | **PASS** | `sawAir2=true`，`rank=S`，`s=1058.41`，结算可见 |
| D8 | 倒车：静止后按住刹车（S）1.3s → 自动倒车；改按油门 → 刹停并恢复前进（ER-005c 新增） | **PASS** | 倒车 `s=94.44 speed=30 reversing=true`；前进 `s=101.14 speed=50 reversing=false` |
| D7 | D 物理流程无控制台错误 | **PASS** | `[]` |

### 阶段 3 回归（29 项，全部 PASS）

- `verify-stage3.mjs` 断言的版本号改为 0.4.0、出生点位置随赛道坐标调整（`z=-40`）后重跑：**29/29 PASS**（最终回归结果归档于 `docs/evidence/stage3-regression-stage4-results.json`；阶段 3 原始归档 `stage3-results.json` 保留不动）。注意：与阶段 4 测试并行运行时曾出现一次计时类用例 T05 因 CPU 抢占掉速（1.5s 只加速到 39 km/h）；单独运行稳定 29/29。
- 覆盖：倒计时 / 计时 / 检查点 / 冲线 / 结算 / 最佳成绩 / 暂停菜单三按钮 / 超时判负 / 再来一次 / 设置生效 / `file://` 加载，全部通过。

### uni-app 外壳 H5 版（7 项，全部 PASS，`verify-h5-stage4.mjs`）

| 编号 | 测试内容 | 结果 | 实测数据 |
| --- | --- | --- | --- |
| H01 | 主菜单：标题 / 开始游戏 / 设置 / 最佳纪录 / 阶段 4 版本行 | **PASS** | 文本含「阶段 4 · 四种玩法（5 关全开）」 |
| H02 | 关卡入口：5 张卡片全部可玩（无锁定卡片、无「敬请期待」） | **PASS** | `lockedCount=0`；5 个关名 + 四个玩法标签 + 「全部 5 个关卡」 |
| H03 | 5 关全部可从外壳进入：iframe 携带 `level=<id>` 且引擎 `race.kind` 一一对应 | **PASS** | 1→coast(940) 2→stunt(1542) 3→obstacle(728) 4→highway(1800) 5→physics(1096)；`sound=1&quality=high` |
| H04 | 设置页：切「音效关」「画质低」并写入 uni storage | **PASS** | `er_settings={"sound":false,"quality":"low"}` |
| H05 | 设置生效回路：再次进入关卡时引擎收到 `sound=0 & quality=low`，且为所选障碍关 | **PASS** | `level=obstacle-foundry&sound=0&quality=low`，诊断 `kind=obstacle settings={sound:false,quality:'low'}` |
| H07 | 返回主菜单（真实 uni-app H5 宿主）：引擎诊断 `host.hosted=true` → 暂停菜单点「返回主菜单」→ 宿主 `window.message` 收到 `exit` 并 `reLaunch` 回主菜单 | **PASS** | `host={hasUni:false,hosted:true,appWebview:false}`、暂停遮罩可见、返回后 hash=`#/` 且主菜单「开始游戏」可见（截图 `stage4_h5_back_home.png`） |
| H06 | H5 外壳无控制台错误 / 异常 | **PASS** | `[]` |

### 无头物理仿真（纯逻辑层，非真机 / 非浏览器）

机器人司机（纯追踪 + 按曲率限速 + 缺口 / 移动平台 / 断裂路面自动换线）以固定步长 1/60s 跑完全部关卡；「100% 配速」= 按 `maxLatAccel×0.92` 的弯道极限速度行驶，「80% 配速」= 把所有目标速度降为 80%（模拟谨慎驾驶）。结果仅用于标定关卡参数与评级阈值，**不作为真机性能或手感的证据**：

| 关卡 | 100% 配速用时 | 评级 | 80% 配速用时 | 评级 | 跌落 | 最大腾空 | 备注（跌落 0） |
| --- | --- | --- | --- | --- | --- | --- | --- |
| coast-straight | 18.95s | S | 21.37s | S | 0 | — | 评级阈值 S22 / A26 / B33 |
| stunt-skyway | 38.52s | S | 45.13s | A | 0 | 0.92s | 两座跳台均可飞越（落地 y 分别为 84.5 / 121.5）；ER-005c 加长助跑后重新标定 |
| obstacle-foundry | 15.77s | S | 17.43s | S | 0 | — | 全程不撞障碍；断裂路面 / 移动平台自动换线 |
| highway-riviera | 36.88s | S | 43.30s | A | 0 | — | 车流不碰撞（换线） |
| physics-canyon | 22.85s | S | 25.82s | A | 0 | 1.05s | 跳台 / 坡道冲刺均落在平台；ER-005c 加长助跑后重新标定 |

- 赛道自交检查（`geom.ts`）：5 条赛道弧长相距 > 40m 的采样点之间空间距离均 ≥ 9.5m 或高度差 ≥ 6m（`near=0`），无重叠路段；stunt 包围盒 x[-670,0] z[-603,0] y[60.0,121.5]。
- 重生点可恢复性检查（`respawn.ts`，ER-005c 新增）：从出生点与每个检查点静止满油门出发，检查能否越过前方缺口。修复后全部通过：stunt 294→缺口末 518 时 157 km/h 落地、1234→1440 时 156 km/h 落地；physics 540→752 时 158 km/h 落地、762→984 时 158 km/h 落地（其余重生点速度 171–193 km/h）。

### 本阶段发现并修复的问题

| # | 问题 | 根因 | 修复 |
| --- | --- | --- | --- |
| 1 | A4 螺旋环塔按住左转 + 油门时车辆在环塔内左右撞墙、甩头打转，无法通过 | ① 环塔半径 54m（340m / 360°）过小：全油门很快超过横向抓地上限，且触屏为二值转向，减速后转向半径骤减（r=v²/a）横穿路面；② 撞墙只钳制位置不导向，减速后车头继续朝内，反复撞墙失速 | ① 环塔加宽为 73.2m（460m / 360°、上升 22m、半宽 7.0、护栏内缩 6.0）；② 物理层新增**护栏导向**：贴护栏时车头以 8 rad/s 导向赛道切线，刮擦减速由 2.2/s 降为 1.2/s（所有关卡通用，弯道撞墙后沿护栏滑行而非打转）；A4 复测 PASS |
| 2 | 下坡时车辆出现「一顿一顿的微跳」，偶尔失去转向 | 贴地判定只允许 `y <= support + 0.8` 吸附，下坡时路面下降快于车辆吸附范围 | 增加贴地跟随量 `followDown = 0.5 + speed×dt×0.5`；坡度重力系数 0.55 → 0.8（上坡掉速、下坡加速更明显）；无头仿真 5 关下坡段无腾空 |
| 3 | 评级 / 时限失真：80% 配速在 5 关全是 S，时限 100–120s 几乎不可能超时 | 初版阈值按估计填写，未做标定 | 以无头仿真（100% / 80% 配速）重新标定：coast S22/A26/B33 限 55s；obstacle S19/A23/B30 限 45s；highway S42/A50/B62 限 70s（ER-005c 助跑加长后再次标定：stunt S43/A52/B66 限 75s；physics S25/A30/B38 限 58s；80% 配速为 S/A/S/A/A） |
| 4 | 车辆 / 赛道若干物理与渲染细节缺陷 | — | 跳台前加长加速直道（stunt 76m / 70m）使慢速过弯玩家也有足够距离提速到跳台所需车速（第一跳台约需 150 km/h、第二跳台约需 139 km/h）；断裂路面的护栏只立在仍有路面的一侧；移动平台黄黑警示边条改为平台网格子对象随平台平移；各关 `fallY` 按赛道高度重设（stunt 40、obstacle -4.5、highway -2、physics -7）；路灯灯臂矩阵补 `updateMatrix()` |
| 5 | `TrackModel.query` 重复声明 `heading` 导致打包报错 | 编辑时重复插入一行 | 删除重复声明，`tsc --noEmit` 与 `rolldown` 均通过 |

> 另修正测试脚本自身问题：A4 误把前序 A3 已累计的 `falls=1` 当作本次失败（改为记录基线 `fallsBeforeA4`）；B4 断言重置位置写死起点 24（传送到 420 时已通过检查点 180/384，实际重置到 384）；C1 横向推开方向写死 +1.1（改为断言推开量绝对值）；C3 从弯道中段出发 1 秒内尚未碰到护栏（改为从 45° 弯道入口 s=190 出发）；阶段 3 脚本清理 profile 目录在 Windows 上触发安全删除超时（改为每次运行独立 profile 目录）；A2 文案 n/29 → n/28。
>
> 交付前重跑全部自动化：**引擎阶段 4 34/34 PASS、阶段 3 回归 29/29 PASS、H5 外壳 7/7 PASS**（ER-005c 最终结果）；`tsc --noEmit` 0 错误；HBuilderX `publish web` 与 `appResource` 重新导出成功（`unpackage/resources/__UNI__1E11F29/www` 1.5 MB，`game.js` 680,336 字节与仓库产物 sha1 一致，`vendor/uni.webview.js` 已入包）。

## S4-7. 尚未验证的内容（不宣称通过）

| 项目 | 状态 | 说明 |
| --- | --- | --- |
| 阶段 4 四种玩法在 Android 真机上的手感 / 外观 / 音效 | **NOT TESTED** | 桌面 headless 自动化与无头仿真已通过；需用户按 `docs/ANDROID_TEST_GUIDE_STAGE4.md` 真机实测 5 关 |
| 真机 FPS / 中低端机性能 | **NOT TESTED** | 本阶段未采集任何真机帧率；装饰物 / 实例化 / 阴影开销需真机确认（headless SwiftShader 的 FPS 不代表手机） |
| 金币 / 障碍 / 车流 / 移动平台在真机上的观感与判定宽容度 | **NOT TESTED** | 判定数值按逻辑层实现并自动化验证，真机手感（尤其巨锤 / 挡板的躲避窗口、跳台速度门槛）待确认 |
| 螺旋环塔在真机触屏二值转向下的实际体验 | **NOT TESTED** | 逻辑层验证「按住左转 + 油门可沿护栏通过」；真机触屏长时间按住 + 低帧率下的可玩性待确认 |
| 阶段 3 真机项（宿主行、`postMessage`、query、音效出声） | **NOT TESTED** | 阶段 3 报告 S3-7 全部保留；如用户尚未实测，请在阶段 4 真机验证时一并确认 |
| 阶段 4 的 APK 云打包与实际安装 | **NOT TESTED** | 仅验证 `appResource` 导出；正式打包留阶段 7 |
| 断网启动 / 返回键 / 切后台恢复 / 长时间稳定性 | **NOT TESTED** | 阶段 1 遗留项，阶段 7 统一验证 |
| 阶段 5 车库成长系统 | **NOT TESTED（未开始）** | 下一阶段 |

## S4-8. 已知问题与阶段 4 边界

1. 赛车、场景装饰仍为程序化占位资产（阶段 6 替换 / 精细化）；5 个关卡共用同一套车辆数据 `DEFAULT_SPEC`（改装 / 升级在阶段 5）。
2. 金币仅第 2 关（云端回环，28 枚）有；其余关卡 `coinTotal=0` 时 HUD 与结算金币行自动隐藏；金币暂无消耗去处（阶段 5 车库消费）。
3. 车流为同向行驶（17–27 m/s），不会出现对向车；碰撞只做减速 + 横向推开，不做车辆损毁 / 物理推挤。
4. 障碍与车流碰撞使用统一冷却（`hazardCooldown`：巨锤 / 挡板 / 车流 0.9s，路障桶 0.6s），冷却期间不会重复判定；挡板 / 车流的「顶回 / 推开」为位置瞬移式修正（无动画过渡）。
5. 漂移为「高速 + 刹车 + 转向」触发的街机式甩尾，无独立漂移蓄力 / 得分系统。
6. 检查点 / 终点要求 `grounded`（落地判定），因此空中穿过检查点位置不会计数，需落地后再经过。
7. 真机上的触屏按钮布局、横屏、状态栏遮挡等外观问题沿用阶段 2/3 结论，本阶段未改 HUD 布局（仅新增金币计数与结算金币行）。
8. 无头仿真机器人不是玩家：它证明关卡「逻辑上可通行、评级阈值有区分度」，**不能证明手感好玩**。

## S4-9. 回滚方法

- 阶段 4 代码与产物在 `ER-005`，文档在 `ER-005b`；阶段 3 在 `ER-004 / ER-004b`。
- 回到阶段 3：`git revert <ER-005> <ER-005b>`，或 `git reset --hard f0dcfae`（仅本地仓库；之后 `cd game-engine && npm run build` 可重建阶段 3 产物）。
- 仅回滚引擎产物：`git checkout f0dcfae -- hybrid/html/game`。
- 仅回滚外壳页面：`git checkout f0dcfae -- pages`（会同时移除 5 关全开卡片，恢复阶段 3 占位）。

## S4-10. Git commit

- `ER-005: stage 4 four gameplay modes (stunt, obstacle, highway, physics)`
- `ER-005b: stage 4 docs, test report and android test guide`
- `ER-005c: fix return-to-menu (uni.webview.js), jump runways after respawn, add reverse`

## S4-11. 下一阶段任务（阶段 5：车库成长）

- 车辆数据从 `DEFAULT_SPEC` 单一常量升级为可升级配置（引擎 / 加速 / 操控 / 极速等），车库页读取 / 写入本地进度，金币可用于升级（阶段 4 已实现金币收集与回传接口）。
- 关卡解锁与进度：5 关（及后续关卡）按通关 / 评级解锁，主菜单与关卡页展示金币、最佳成绩、评级。
- 多车辆选择（如车型差异：极速型 / 操控型 / 均衡型）仍共用同一套车辆物理接口。
- 需先由用户完成阶段 4 真机验证（`docs/ANDROID_TEST_GUIDE_STAGE4.md`），确认四种玩法可玩、无明显卡点后再开始阶段 5。

---

# 阶段 4 真机反馈修复（ER-005c，2026-12-26）

- 触发：用户 Android 真机实测反馈两个问题：① 暂停菜单点「返回主菜单」后没有回主菜单，而是重新开始倒计时；② 第二关「云端回环」连续在 131 km/h 掉下第一座跳台、跌落 5 次判负（「跌落过多」），并提出增加倒车功能。
- 修复后自动化：**引擎 34/34 PASS、阶段 3 回归 29/29 PASS、H5 外壳 7/7 PASS**；`tsc --noEmit` 0 错误。

## 1. 「返回主菜单」变成重新开始

**根因**：
1. 阶段 0 审计风险 R10 已登记「web-view 本地页面与 Vue 通信需 `uni.webview.js`」，但阶段 3/4 未实际引入该 SDK。App 的 `<web-view>` 默认**不会**向页面注入 `window.uni`，于是 `PlatformBridge.hosted=false`，`GameApp.exitToMenu()` 走到 `else` 分支 `this.restart()`——表现就是回到发车倒计时。
2. H5 端 uni-app `<web-view>`（iframe）**官方不支持 `@message`**（只支持 `load`），原 `window.parent.postMessage({er:true,...})` 兜底无人接收；`bridge.exit()` 里的 `plus.webview` 关闭兜底又因为 `exitToMenu` 只在 `hosted=true` 时调用而永远执行不到。
3. `hasUni` 在启动时只算一次，而 App 的 `window.plus` 通常晚于脚本加载（`plusready`）才注入，即使加载了 SDK 也可能被误判。

**修复**：
| 文件 | 修改 |
| --- | --- |
| `game-engine/public/vendor/uni.webview.js`（新增） | 官方 `uni.webview.1.5.8.js`（Apache-2.0，DCloud），本地打包不经 CDN；`index.html` 在 `window.uni` 缺失时用 `document.write` 同步加载（已注入则保留） |
| `game-engine/scripts/copy-html.mjs` | 构建时把 `public/vendor/` 复制到 `hybrid/html/game/vendor/` |
| `game-engine/src/core/PlatformBridge.ts` | 检测改为实时函数；`hasUni` = 预注入 uni 或（官方 SDK + `window.plus`）；H5 / 普通 iframe 直接 `window.parent.postMessage({er:true,...})`；`exit()` 返回布尔值，App SDK 未生效时用 `plus.webview.currentWebview().close()` 兜底 |
| `game-engine/src/core/GameApp.ts` | `exitToMenu()`：`if (bridge.exit()) return`，只有确认无任何宿主通道才重开本关 |
| `game-engine/src/main.ts` | 宿主诊断行监听 `plusready` / `UniAppJSBridgeReady` 重算；`diag.host` 增加 `appWebview`，H5 显示「H5 iframe 通道 ✓（window.postMessage）」 |
| `pages/game/game.vue` | `#ifdef H5` 下监听 `window.message`，把 `{er:true, kind}` 交给已有 `handleEngineMessage`（H5 的 exit / result 同时恢复）；`onUnload` 移除监听 |

## 2. 第二关失误后速度上不去（检查点助跑不足）+ 倒车

**根因**：检查点位置与跳台助跑距离从未校验「从该检查点静止起步能否加到起跳速度」。实测 `DEFAULT_SPEC` 从静止满油门：130 km/h 需 79m、150 km/h 需 125m、160 km/h 需 159m；而 32m 缺口约需 ≥150 km/h。
- `stunt-skyway` 检查点 1（s=294）→ 跳台末端（s=404）只有 110m（76m 直道 + 34m 上坡跳台），重生后到缺口仅 **131 km/h**（与用户截图完全一致）→ 必掉 → 5 次判负，形成死循环；
- 检查点 4（s=1150）→ 第二座跳台末端（s=1240）只有 90m，仅 **124 km/h**，同样卡死；
- `physics-canyon` 检查点 3（s=540）→ 第一跳台缺口只有 68m，仅 **111 km/h**，同样卡死。
倒车对「重生点助跑不足」无效（重生点后方是弯道 / 桥），必须从关卡数据上保证每个检查点之后有足够助跑。

**修复**：
| 关卡 | 修改 |
| --- | --- |
| `stunt-skyway` | 出 95° 弯直道 76→160m、环塔出口直道 70→160m；总长 1368→1542、终点 1342→1516、检查点 `[294,570,766,1234,1470]`；28 枚金币随赛道平移（含两段空中金币，y 不变）；时限 75s、评级 S43 / A52 / B66 |
| `physics-canyon` | 桥后直道 40→160m；总长 976→1096、终点 938→1058、检查点 `[200,350,540,762,994]`；路障桶 s=846/856/866/876/882；时限 58s、评级 S25 / A30 / B38 |
| `VehiclePhysics.ts` + `RacingScene.ts` + `GameApp.ts` | **倒车**（采纳用户建议）：停稳后继续按住刹车（触屏按钮改为「刹车 / 倒车」两行文字，键盘 `S` 相同）自动倒车，加速度 6.5 m/s²、限速 9 m/s（≈32 km/h）；倒车中转向自然反向；踩油门先全力刹停再前进；坡上静止且无输入不自动溜坡；速度表 / 快照显示速度大小并新增 `vehicle.reversing`，诊断车辆行标注「倒车」 |

## 3. 验证结果（全部实跑）

- `verify-stage4.mjs`：**34/34 PASS**（新增 A7、D8；更新 L2/L5/A1/A3/A4/A5/D4/D5/D6 的坐标与断言）
  - A7：跌落重生在检查点 1（`s=294.01`，静止）→ 仅按 W → 坡前 `160 km/h` → 落地 `s=529`，`falls` 不再增加（修复前 131 km/h 必掉）；
  - D8：倒车 `s=94.44 / 30 km/h / reversing=true` → 改按油门后 `s=101.14 / 50 km/h / reversing=false`。
- `verify-h5-stage4.mjs`：**7/7 PASS**（新增 H07）
  - H07：真实 uni-app H5 宿主内暂停 → 点「返回主菜单」→ 宿主 `window.message` 收到 `exit` → `reLaunch` 回主菜单（`hash=#/`，截图 `stage4_h5_back_home.png`）；引擎诊断 `host={hasUni:false,hosted:true,appWebview:false}`。
- `verify-stage3.mjs`（注入 uni 通道回归）：**29/29 PASS**（说明：与 stage4 并行跑时曾因 CPU 抢占导致计时类用例 T05 1.5s 仅加速到 39 km/h 而失败 1 次；单独重跑通过）。
- 无头仿真：`headless.ts` 100% 配速全 S（stunt 38.52s、physics 22.85s），80% 配速 S/A（stunt 45.13s、physics 25.82s）全部 FINISH；`geom.ts` 自交 `near=0`；新增 `respawn.ts`：**全部重生点到下一缺口均可越过**（stunt 294→157 km/h、1234→156 km/h；physics 540→158 km/h、762→158 km/h；其余 171–193 km/h）。
- 构建 / 导出：`game.js` 680,336 字节（gzip 174,730）、`index.html` 24,398 字节、`vendor/uni.webview.js` 7,044 字节；HBuilderX `publish web` 与 `publish app-android --type appResource` 成功；`unpackage/resources/__UNI__1E11F29/www` 1.5 MB，`game.js` sha1 与仓库一致、`vendor/uni.webview.js` 入包；App 端 `app-service.js` 中 `addEventListener("message")` 为 0（H5 条件编译已剔除）。

## 4. 尚未验证（NOT TESTED）

| 项目 | 状态 | 说明 |
| --- | --- | --- |
| App 真机「返回主菜单」完整链路（`uni.webview.js` → `plus.webview` → `@message` → `game.vue` reLaunch） | **NOT TESTED** | 已按官方文档接入 SDK 并在真实 H5 宿主验证了宿主侧处理逻辑；App 端依赖 SDK 的 `plus.webview` 通道与 `@message` 实时性，需用户真机复测 |
| App 真机 `result` 消息回传与最佳成绩写入（同一通道） | **NOT TESTED** | 与上一条同链路；冲线后回主菜单看「最佳」是否更新即可确认 |
| 真机触屏「刹车 / 倒车」长按手感与按钮排版 | **NOT TESTED** | 逻辑层 D8 已验证；按钮文字改成两行，需真机确认显示与误触 |
| 加长后 5 关的真机手感 / 帧率 / 音效 / 重生体验 | **NOT TESTED** | 桌面自动化 + 无头仿真通过不代表真机手感 |

## 5. Git 提交

- `ER-005c: fix return-to-menu (uni.webview.js), jump runways after respawn, add reverse`

---

# 阶段 5：车库成长与难度强化（ER-006 / ER-006b）

## S5-1. 本阶段目标

1. 实现阶段 5 车库成长：金币获取（赛道收集 + 评级奖励）、车辆购买与切换、4 项升级（0–5 级）、闯关解锁、进度持久化、结算入账与去重。
2. 按用户要求强化关卡难度：第 2 关取消护栏可坠落（保留环塔内侧导向护栏）；第 3 关取消护栏且巨锤命中改为击飞坠落；第 4 关车流改为顶住前车、必须变道超车；全 5 关补充金币。

## S5-2. 修改的文件

- 引擎：`game-engine/src/vehicle/VehiclePhysics.ts`（击退冲量 `knockX/knockZ`）、`vehicle/CarModel.ts`（车漆参数化）、`vehicle/Vehicles.ts`（新增）、`track/Entities.ts`（`hammerHit` 返回击飞方向、`trafficBlock` 取代 `trafficHit`）、`track/levelSpecs.ts`（第 2/3 关护栏取消、金币补全）、`gameplay/RacingScene.ts`（车辆参数注入、`resolveTraffic`、巨锤击飞、`?notraffic`）、`core/GameApp.ts`（`vehicle` 依赖、`result` 新字段、诊断）、`main.ts`（解析 `car/upg`、版本 0.5.0、HUD 赛车行）、`ui/Hud.ts`、`public/index.html`。
- 外壳：`common/progress.js`（新增）、`pages/garage/garage.vue`（新增）、`pages/index/index.vue`、`pages/levels/levels.vue`、`pages/game/game.vue`（query 带 `car/upg`、结算入账、H5 模块级单例监听）、`pages.json`。
- 产物：`hybrid/html/game/assets/game.js`、`hybrid/html/game/index.html`。

## S5-3. 新增文件

`game-engine/src/vehicle/Vehicles.ts`、`common/progress.js`、`pages/garage/garage.vue`、`docs/ANDROID_TEST_GUIDE_STAGE5.md`、测试脚本 `.tmp-test/verify-h5-stage5.mjs`（不提交）、证据 `docs/evidence/stage5_*` 与 `stage5-results.json`、`stage5-h5-results.json`。

## S5-4. 构建与检查

| 命令 | 结果 |
| --- | --- |
| `npm run typecheck`（tsc --noEmit） | PASS（0 错误） |
| `npm run build` | PASS：`game.js` 684,791 字节（gzip 177.76 kB）、`index.html` 24,496 字节 |
| HBuilderX `publish web` | PASS：`unpackage/dist/build/web` 编译成功 |
| HBuilderX `publish app-android --type appResource` | PASS：`unpackage/resources/__UNI__1E11F29/www`；`game.js` sha1 `702c49e1…` 与仓库产物一致；`vendor/uni.webview.js` 入包；`app-service.js` 含「结算入账」新逻辑 |

## S5-5. 实际执行的测试与结果

| 测试 | 结果 | 证据 |
| --- | --- | --- |
| 引擎桌面自动化 `verify-stage4.mjs`（阶段 5 版，39 项） | **39/39 PASS** | `docs/evidence/stage5-results.json`、`stage5_*.png`（26 张） |
| uni-app 外壳 H5 自动化 `verify-h5-stage5.mjs`（12 项） | **12/12 PASS** | `docs/evidence/stage5-h5-results.json`、`stage5_h5_*.png`（14 张） |
| 阶段 3 回归 `verify-stage3.mjs`（29 项，单独运行） | **29/29 PASS**（仅版本断言 0.4.0→0.5.0） | `docs/evidence/stage3-results.json` |
| 无头仿真 `headless.ts`（5 关 100% 配速） | 全部 FINISH 全 S：coast 18.95s / stunt 38.52s / obstacle 15.77s / highway 36.88s / physics 22.85s，wall=0 | —（终端输出，未归档为文件） |
| 无头仿真 `respawn.ts`（重生点到下一缺口） | 第 2 关 24 / 294 / 570 / 766 / 1234 全部 LANDED（157–173 km/h）；其余关卡 LANDED | — |
| `geom.ts` 赛道自交检查 | 5 关 near=0（阶段 4 数据，阶段 5 未改几何） | — |

### 关键用例摘录（引擎 39 项）

- **L1–L5**：5 关加载，track 长度（940 / 1542 / 728 / 1800 / 1096）、终点、检查点、实体计数正确，无控制台错误。
- **A1–A8**：A 关（原编号，现对应第 2 关）——跳台飞越 32m 缺口落地、HUD 金币 `n/28`、检查点 1 后普通冲缺口会坠落并重生 s=294、重生后静止满油门可达 ≥145 km/h 飞越、**A8 冲出边缘（s=120,d=7.3）无护栏立即坠落回检查点**、环塔按住左转 + 油门通过、冲线结算金币行。
- **B1**：被旋转巨锤扫中 → 击飞横移坠落（falls+1 回到起点 s=24），提示含「巨锤」「击飞」；B2–B8 挡板 / 平台 / 断裂路面 / 3 次跌落判负 / 再来一次 / 终点金币行 `n/18`。
- **C1**：追尾同车道前车 → 被压在前车后约 4.35m（实测误差 <0.7）、速度≈前车、不横移弹开，提示「顶住」；**C1b**：左转变道后脱离前车（`d` 离开车道、相对前车前进 >2.5m、重新加速）；**C3**：`?notraffic=1` 下弯道外侧护栏仍钳制（`maxD=6.55m`、wallContact 出现）。
- **D1–D8、E1–E3**：物理关与倒车回归；E1 `car=speedster&upg=2,3,1,4` → 极速 239.9 km/h、加速 15.73、grip 16.43、brake 37.12；E2 诊断「赛车」行文本；E3 非法参数回退/钳制（`car=not-a-car&upg=9,-1,abc,0` → starter `[5,0,0,0]`、201.6 km/h）。

### 关键用例摘录（H5 12 项）

- **H01**：主菜单显示金币 / 当前赛车 / 开始游戏 / 车库改装 / 设置 / 阶段 5。
- **H02**：全新进度仅第 1 关可点，locked 卡片 4 张，点锁定卡片不跳转、不加载 iframe。
- **H02b**：写入已通关进度后 5 关全部解锁、5 个评级徽章、金币 120。
- **H03**：5 关 iframe query 均含 `level=<id>&sound=1&quality=high&car=starter&upg=0,0,0,0`，诊断 `race.kind/vehicle` 正确。
- **H04 / H05 / H07**：设置写入与生效回路（sound=0 / quality=low）、真实宿主暂停 → 返回主菜单（退出后无 iframe、回到主菜单首页）。
- **H08**：120 金币点引擎升级（60）→ 金币 60、`starter:[1,0,0,0]`；金币不足再点被拒。
- **H09 / H09b**：金币不足买赤焰 SR 被拒；置 500 后购买成功（金币 200、`car=speedster`）；下次进关 query `car=speedster`，诊断 `vehicle.carId=speedster`。
- **H10**：全新进度模拟引擎 `result`（S 级、收集 7、用时 21.5）两次同 `resultId` → 金币 157（7 + 150）、`cleared['coast-straight'].rank=S`、`clears=1`、`er_best_coast-straight=21.5`、关卡页 locked 3（第 2 关解锁）。

## S5-6. 本阶段发现并修复的问题

| 问题 | 根因 | 修复 |
| --- | --- | --- |
| 车流阻挡首次测试 C1 `gap=-17.5`：玩家 123 km/h 越过前车中心被误判到车头（瞬移到前车前方） | `resolveTraffic` 用 `state.s`（step 之后的位置）判断前后，高速一帧位移大，越过前车中心后被判为「在前方」 | 记录 step 之前的 `prevS`，`behind = prevS <= block.s + 0.05`，用本帧移动前位置判断前后；复测 C1/C1b PASS |
| H5 H10 重复入账：同一 `resultId` 发 2 次，金币 199、`clears=7` | uni-app H5 页面栈保留旧游戏页实例，每个实例在 `onLoad` 各注册一个 `window.message` 监听，同一 `result` 被 7 个实例各自 `applyResult` 一次（实例级 `lastResultId` 无法跨实例去重） | `game.vue` 改为模块级单例监听 + `h5ActivePage` 指向当前前台实例 + 模块级 `lastHandledResultId` 双重去重；App 端仍走 `@message`；重跑 H5 12/12 PASS |
| H5 验证脚本 H02b 种进度后未生效（`seedMode:"ls"`、`lockedCount2=4`） | 脚本直接写 `localStorage` 为裸 JSON，而 uni-app H5 `getStorageSync` 期望 `{type,data}` 包装；且全局 `uni` 不是页面模块内的 `uni`（无 `getStorageSync`） | 脚本改为按 `{type:'object',data}` 包装读写 `localStorage`（已验证 uni.setStorageSync 实际写入格式一致），并解包断言 |
| 阶段 3 回归 T01 失败 | 断言写死 `appVersion='0.4.0'` | 更新为 `'0.5.0'`（阶段 5 版本号）；T06 一次失败为无头 touchEnd 时序抖动，单独重跑 PASS |
| 阶段 5 验证脚本误覆盖阶段 4 截图 | `verify-stage4.mjs` 第 327 行仍写 `stage4_level*_*.png` | 改名 `stage5_level*_*.png` 并还原阶段 4 证据 |

## S5-7. 尚未验证（不宣称通过）

| 项目 | 状态 | 说明 |
| --- | --- | --- |
| Android 真机：车库页外观 / 点击 / 金币入账 / 买车升级 / 闯关解锁 | **NOT TESTED** | H5 已验证逻辑与页面，App 端 `uni.setStorageSync` 与 `web-view` query 携带 `car/upg` 需真机确认 |
| Android 真机：第 2/3 关无护栏坠落手感、巨锤击飞、第 4 关顶车阻挡与变道 | **NOT TESTED** | 桌面自动化已验证判定与数值，真机触屏难度与手感需实测（可能需回调冲量 / 间距） |
| Android 真机：阶段 4 遗留项（返回主菜单未实机复测、`result` 回传、倒车按钮、帧率） | **NOT TESTED** | 沿用 `ANDROID_TEST_GUIDE_STAGE5.md` 二、0 节 |
| Android APK 云打包（阶段 5 代码） | **NOT TESTED** | 阶段 5 只做了 `publish web` 与 `appResource` 导出；APK 打包留阶段 7 |
| 中低端机性能 / 断网 / 返回键 / 切后台 / 长稳 | **NOT TESTED** | 与阶段 4 相同 |

## S5-8. 已知边界

- 无护栏关卡冲出边缘即坠落，跌落上限沿用各关配置（第 2 关 5 次、第 3 关 3 次、第 4 关 5 次、第 5 关 4 次）。
- 巨锤击飞为单次冲量（不叠加连续撞击，冷却 1.1s）。
- 车流阻挡只对被追尾的前车生效（不处理玩家从侧面斜插时被前车侧面推动的连续推挤；越过重叠条件的瞬间会被压回前车后方）。
- 金币与升级公式在 `Vehicles.ts` 与 `common/progress.js` 两处镜像，后续调数值需同步修改并跑 E1 与 H08/H09。
- 阶段 5 未实现「好想法」建议列表（三星目标、每日挑战、专属关卡、漂移得分等），见 `GAME_DESIGN.md` 第四节。

## S5-9. 回滚方法

- 代码回滚：`git revert <ER-006>` / `git checkout 50b1764 -- .`（阶段 5 之前最后提交为 `50b1764`）；引擎产物需重新 `npm run build` 并重新 `publish web` / `appResource`。
- 进度数据：真机 / 浏览器清除 `er_progress`（及 `er_best_*`）即回到初始状态（仅 `starter`、0 金币、仅第 1 关解锁）。

## S5-10. Git 提交

- `ER-006: stage 5 garage progression + harder levels (no guards, hammer knock-off, traffic blocking)`
- `ER-006b: stage 5 docs, test report and android test guide`

---

# 阶段 6：视觉与音效完善（ER-007 / ER-007b）

## S6-1. 本阶段目标

按阶段 6 清单实现：高品质赛车模型、赛道环境、车漆与材质、光照和阴影、速度特效、引擎音效、碰撞音效、UI 动画；所有素材遵守版权规范（继续零外部素材、零新增依赖）。

## S6-2. 修改的文件

- 引擎：`vehicle/CarModel.ts`（重写为多部件合并 GT 赛车）、`fx/Effects.ts`（新增）、`audio/Sfx.ts`（重写：多挡引擎 / 风噪 / 胎噪 / 撞击 / 巨锤 / 背景音乐 / 压缩器总线）、`core/ProceduralTextures.ts`（+4 张贴图）、`track/Track.ts`（水面 / 云海滚动、路灯光池、弯道箭头牌）、`track/Entities.ts`（`drainPickups`）、`gameplay/RacingScene.ts`（特效 / 音效 / 音乐接入）、`core/GameApp.ts`、`ui/Hud.ts`、`main.ts`（0.6.0）、`public/index.html`（阶段 6 样式 / 暗角 / 特效诊断行）。
- 外壳：`pages/index/index.vue`（版本行「阶段 6 · 视觉与音效完善」+ 入场动效）、`pages/levels/levels.vue`、`pages/garage/garage.vue`、`pages/settings/settings.vue`（入场 / 按压 / 徽章动效）。
- 产物：`hybrid/html/game/assets/game.js`、`hybrid/html/game/index.html`。

## S6-3. 新增文件

`game-engine/src/fx/Effects.ts`、`docs/ANDROID_TEST_GUIDE_STAGE6.md`、测试脚本 `.tmp-test/verify-h5-stage6.mjs` 与 `.tmp-test/preview-stage6.mjs`（不提交）；证据 `docs/evidence/stage6_*.png`（引擎 31 张 + H5 14 张）、`stage6-results.json`、`stage6-h5-results.json`。

## S6-4. 构建与检查

| 命令 | 结果 |
| --- | --- |
| `npm run typecheck` | PASS（0 错误） |
| `npm run build` | PASS：`game.js` 720,752 字节（gzip 187.24 kB，较阶段 5 +36 kB）、`index.html` 28,041 字节 |
| HBuilderX `publish web` | PASS |
| HBuilderX `publish app-android --type appResource` | PASS：`unpackage/resources/__UNI__1E11F29/www`；`game.js` sha1 `8907d195…` 与仓库产物一致；`vendor/uni.webview.js` 入包；`app-service.js` 含「阶段 6」新页面代码 |

## S6-5. 实际执行的测试与结果

| 测试 | 结果 | 证据 |
| --- | --- | --- |
| 引擎桌面自动化 `verify-stage4.mjs`（阶段 6 版，44 项 = 原 39 项回归 + F1–F5） | **44/44 PASS** | `docs/evidence/stage6-results.json`、`stage6_*.png` |
| 阶段 3 回归 `verify-stage3.mjs`（29 项，版本断言 0.6.0） | **29/29 PASS** | `docs/evidence/stage3-results.json` |
| uni-app 外壳 H5 自动化 `verify-h5-stage6.mjs`（12 项，沿用阶段 5 全部流程） | **12/12 PASS** | `docs/evidence/stage6-h5-results.json`、`stage6_h5_*.png` |

### 新增 F1–F5 用例摘录

- **F1**（高速漂移）：第 4 关 `teleport(330,0,175)` → 速度表 `fast` 高亮、暗角 `--v = 0.48`；按 `S + A` 620ms → `drifting=true`、`fx.lineOpacity = 0.44`、`fx.particles = 28`、暗角 `drift` 染色 `--v = 0.44`，截图 `stage6_fx_drift.png`，无控制台错误。
- **F2**（撞护栏火花）：第 1 关 150 km/h 持续左转 → `wallContact=true`、`fx.particles` 峰值 20，截图 `stage6_fx_sparks.png`。
- **F3**（金币闪光）：第 1 关 `teleport(62,0,60)` 按住 W 驶过 s=70 第 1 枚金币 → `coins=1` 同时 `fx.particles = 10`，截图 `stage6_fx_coin.png`。
- **F4**（音频与音乐）：`sound=1` 首次按键解锁 → 诊断 `audio = {enabled:true, state:'running', music:true}`；ESC 暂停 → `audio.music=false` 且暂停菜单可见（`stage6_fx_pause.png`）；再按 ESC → `music=true`；诊断面板「特效」行显示「粒子 n · 速度线 xx% · 音景 音乐开」，状态胶囊含 FPS。
- **F5**（画质联动）：高画质 `fx.lines=68`、低画质 `fx.lines=28`，低画质下初始化无报错。

### 回归用例

- 原阶段 4 的 L1–L5 / A1–A8 / B1–B9 / C1–C5 / D1–D8 / E1–E3 全部继续 PASS（车辆模型重写、粒子与音频节点未改变任何物理判定与金币 / 实体计数）。
- H5 12 项（主菜单 / 闯关解锁 / 5 关加载 / 设置 / 返回主菜单 / 车库升级与购车 / 结算去重与解锁）在视觉改版后全部 PASS，证明新 CSS 动画未遮挡或破坏交互与文本。

## S6-6. 本阶段发现并修复的问题

| 问题 | 根因 | 修复 |
| --- | --- | --- |
| 首次预览时车漆件整块缺失，控制台报 `mergeGeometries() failed ... index attribute exists among all geometries, or in none of them` | 车漆合并组里 `ExtrudeGeometry`（无索引）与 `BoxGeometry`（有索引）混用 | `addMerged()` 合并前把带索引几何 `toNonIndexed()` 统一为非索引，再合并并释放临时几何 |
| `tsc` 报 `piece.spec.turn` 可能为 `undefined` | `PieceSpec.turn` 是可选字段 | 弯道箭头牌逻辑改用 `const turn = piece.spec.turn ?? 0` |
| 预览发现车灯 / 尾翼 / 排气被车身包住、玻璃埋进座舱罩 | `ExtrudeGeometry` 的 `bevelSize` 会把轮廓法向外扩 0.1m（实测车身包围盒 z 达 ±2.28、座舱罩顶 1.265m） | 按实测包围盒把外观件外移到表面之外（车灯 z≈±2.30、后包围 z=2.30、排气 z=2.30、玻璃沿法向偏移 0.105m），并压低车身腰线（最终顶高 0.96m）使比例更接近 GT 跑车 |
| 阶段 3 回归 T06 偶发失败（`heldAfterUp=1`） | 诊断 JSON 每 250ms 刷新一次，测试在 `touchEnd` 后固定 `sleep(250)` 读取，恰逢刷新间隙会读到旧值（非产品缺陷；单独重跑即通过） | 测试改为轮询最多 1.4s 等待诊断刷新到 `held.throttle=0`，复跑 29/29 PASS |
| 首次写完 `Sfx.setPaused(false)` 时音乐调度器恢复后可能一次性补播 | 暂停期间调度器 `nextTime` 未推进，恢复后 while 循环批量补排过去时间点的音符 | 恢复时重置 `musicNextTime = currentTime + 0.1`，且 `scheduleMusic()` 发现 `nextTime` 落后超过 0.05s 时重置到 `currentTime + 0.05` |

## S6-7. 尚未验证（不宣称通过）

| 项目 | 状态 | 说明 |
| --- | --- | --- |
| Android 真机：新赛车 / 水面 / 云海 / 光池 / 箭头牌观感 | **NOT TESTED** | 桌面 headless 截图已人工检查（见 `stage6_*.png`），真机屏幕亮度 / 材质反射 / 小屏构图需实测 |
| Android 真机：速度线 / 烟雾 / 火花 / 金币闪光与暗角 | **NOT TESTED** | 逻辑与粒子计数已验证，真机触屏漂移的触发频率与观感需实测 |
| Android 真机：引擎声、风噪、胎噪、撞击 / 巨锤音效、背景音乐 | **NOT TESTED** | 桌面 Chrome 已验证 AudioContext 状态与音乐开闭；真机 WebView 扬声器音色、音量平衡、与系统音量关系需实测（若音乐太大可按 `?music=0` 反馈，我调低或默认关闭） |
| Android 真机：帧率 / 发热（尤其 高画质 + 粒子 + 阴影） | **NOT TESTED** | 桌面 headless 960×540 自动化期间约 55–60 FPS 仅供参考，不宣称真机达标 |
| Android 真机：阶段 5 车库 / 难度项与阶段 4 遗留项 | **NOT TESTED** | 见 `docs/ANDROID_TEST_GUIDE_STAGE6.md` 二、0–1 |
| Android APK 云打包（阶段 6 代码） | **NOT TESTED** | 仅 `publish web` 与 `appResource`；APK 打包留阶段 7 |
| 长稳 / 断网 / 返回键 / 切后台音乐恢复 | **NOT TESTED** | 切后台会暂停渲染并静音（`setPaused` / 隐藏暂停 rAF），恢复逻辑已按代码路径处理但真机未跑 |

## S6-8. 已知边界

- 背景音乐为单段四小节循环（低音量氛围层），不是完整配乐；没有独立音乐音量 / 开关设置项，仅 `?music=0`。
- 光晕为加色平面而非真实 Bloom；相机贴近看会增加透明叠加亮度。
- 赛车仍为程序化几何（非外部建模软件资产），无车损变形；漂移烟雾 / 火花为点精灵粒子。
- 水面 / 云海动画为贴图 UV 滚动，不是真实波浪网格位移 / 反射折射。
- 箭头牌仅放在 `|turn| ≥ 35°` 且外侧有护栏、长度 ≥ 40m 的弯道外侧；无护栏弯道不放置。
- 速度线在相机空间绘制且 `depthTest=false`，极少数情况下会叠在近景物体上（设计取舍）。
- 未实现阶段 6 之外的玩法建议（三星目标 / 每日挑战 / 漂移得分等）。

## S6-9. 回滚方法

- 代码回滚：`git revert <ER-007>` / 或 `git checkout <ER-006b> -- .`（阶段 6 之前最后提交为 `ER-006b`）；回滚后需 `npm run build` 并重新 `publish web` / `appResource`。
- 新特效为纯视觉 / 音频层，回滚不影响存档（`er_progress` / `er_best_*`）。

## S6-10. Git 提交

- `ER-007: stage 6 visual & audio polish (procedural GT car, FX particles, richer SFX + music, UI animations)`
- `ER-007b: stage 6 docs, test report and android test guide`

---

# ER-008 视觉重大整改 + ER-008-CAR 赛车审核（进行中）

## ER8-1. 目标与范围

按用户整改要求：停止表面美化，实际替换主菜单/车库 3D 展示、一条海景示范赛道、实景赛事选择页、统一设计语言与 Android 显示配置；并按 ER-008-CAR 专项先审计旧车、搜寻可商用高质量超跑模型、制作独立车辆审核页，外观通过用户审核后才进入正式集成。

## ER8-2. 实际执行的测试与结果

| 测试 | 结果 | 证据 |
| --- | --- | --- |
| `npm run typecheck`（三次构建前） | PASS（0 错误） | — |
| `npm run build`（game.js / showroom.js / carviewer.js） | PASS：game.js 765,207 B；showroom.js 629,130 B；carviewer.js 620,492 B；`showroom.html` 24,008 B；`carviewer.html` 8,369 B；`index.html` 28,041 B | 产物 |
| `verify-h5-er008.mjs`（真实 uni-app H5 构建产物端到端，12 项） | **12/12 PASS** | `.tmp-test/er008-evidence/*.png`；结果 `.tmp-test/er008-h5-results.json`；已归档 `docs/evidence/er008_menu.png`、`er008_garage.png`、`er008_levels.png`、`er008_settings.png` |
| 引擎回归 `verify-stage4.mjs`（44 项，版本 0.8.0） | **44/44 PASS** | `docs/evidence/er008_*`（由脚本重命名，见产物） |
| 阶段 3 回归 `verify-stage3.mjs`（29 项，版本 0.8.0） | **29/29 PASS** | `docs/evidence/stage3-results.json` |
| 车辆审核页 `carviewer.html` 多机位/多车漆截图 | PASS（桌面 headless，无控制台错误）：11 机位 + 5 车漆 = 16 张 | `docs/evidence/er008_car/` |
| 关卡实景预览生成 | PASS：5 张 1024×576 JPEG（35–72KB），由真实引擎在 5 关现场渲染隐藏 HUD 截取 | `static/previews/` |
| 外部 CC0 候选模型实测 | FAIL（质量不合格）：5 个 GLB 在 Three.js 实际渲染 | `docs/evidence/er008_car/external_mint_*.jpg` |
| HBuilderX `publish web` / `publish app-android --type appResource` | PASS：`unpackage/dist/build/web` 与 `unpackage/resources/__UNI__1E11F29/www`（含 showroom.html / carviewer.html / 三个 JS / static/previews 5 张）；`game.js` sha1 `9f38459b…` 与仓库产物一致 | 导出目录核对 |

### H5 E2E 关键用例（verify-h5-er008）

- **T01** 主菜单 iframe=showroom.html?mode=menu，WebGL 实际渲染：drawCalls 47 / triangles 27,178 / fps 60 / carId=starter；金币 380、铭牌疾风 GT、开始游戏/车库改装/设置可见。
- **T02** 在 3D 画布上派发 pointerdown/move/up → yaw −0.412 → −2.064（实际旋转）。
- **T03** 点车库改装 → 宿主 `uni.redirectTo` → showroom.html?mode=garage 加载：3 车卡 / 4 升级 / 金币 380。
- **T04** 买赤焰 SR（300）→ 宿主 `er_progress`：coins 380→80、cars 含 speedster、car=speedster；3D carId=speedster，截图像素与之前不同。
- **T05** 升级引擎（60）→ coins 20、upg speedster [1,0,0,0]、界面「引擎 · Lv.1」；余额不足再点被拒（仍 20 / Lv.1）。
- **T06** 返回主菜单 → 新进度重载展厅：金币 20 / 赤焰 SR / 2 of 2。
- **T07** 主菜单「‹」切车 → progress car=starter，3D carId=starter。
- **T08** 赛事选择：5 缩略卡、海景直道详情、背景 `url("/static/previews/1-coast.jpg")`、锁定 4。
- **T09** 点锁定「云端回环」→ 详情/背景切 2-stunt、按钮「未解锁 LOCKED」且点击不跳转；点海景直道「开始比赛」→ 游戏 iframe `level=coast-straight`。
- **T10** 设置关/低 → `er_settings` {sound:false, quality:'low'}。
- **T11** 写入 S 级 21.5s → 赛事页锁定 4→3、第 2 关解锁、S 徽章与 00:21.50。
- **T12** 全流程无控制台错误。

## ER8-3. 尚未验证（NOT TESTED / BLOCKED）

| 项目 | 状态 | 说明 |
| --- | --- | --- |
| Android 真机运行（3D 主菜单/车库拖拽与帧率、海景示范赛道帧率发热、赛事页、车辆审核页、状态栏/安全区/手势条） | **NOT TESTED** | 本机无 adb 设备；只做了桌面 headless Chrome 与 H5 外壳；不得当作 Android 验收通过 |
| 候选超跑 V2 是否达到「成熟商业超跑」外观 | **待用户审核（我方自检 FAIL）** | 13,916 面、18 材质、11 机位截图在 `docs/evidence/er008_car/`；详见 `docs/ER008_CAR_REVIEW.md` |
| 外部免费可商用高模超跑 GLB | **BLOCKED** | 资源缺口报告见 `ER008_CAR_REVIEW.md` 第二节；需用户提供授权模型或采购授权 |
| 其余 4 关场景升级 | NOT TESTED / 未开始 | 按要求样板审核前不批量推广 |
| 性能真机指标（手机 GPU / 内存 / 首次加载） | NOT TESTED | 仅桌面 headless 数据：展厅 55 draw calls / 29,484 三角形 @1600×900 48–60FPS；海岸关 106 draw calls / 约 21.8 万三角形（含阴影通道）@1280×576 60FPS |
| APK 打包、断网、长稳 | NOT TESTED | 留阶段 7 |

## ER8-4. 回滚方法

- 回滚到阶段 6 终点：`git checkout df42907 -- .`；回滚到 ER-008a 安全点：`git reset --hard fcefc7a`；随后 `cd game-engine && npm run build` 并重新 `publish web` / `appResource`。
- 进度存储结构（`er_progress` / `er_best_*` / `er_settings`）未变，回滚不影响存档。

## ER8-5. Git 提交

- `fcefc7a ER-008a: visual overhaul base (3D showroom menu/garage, coast showcase, event select with real previews, candidate supercar)`
- `ER-008b: car redesign audit, CC0 resource gap report, independent car review showcase, docs and tests`（本次提交）


---

# ER-008 第二轮：真实超跑模型替换（ER-008d / ER-008e）

## R2-1. 目标

用户真机复测判定上一轮视觉整改 FAIL（核心赛车仍为代码几何拼装）。本轮按要求：审计实际模型 → 寻找可商用高质量模型 → 用真实 GLB 替换主菜单 / 车库 / 比赛 / 车辆审核页的赛车 → 重新生成赛事预览图 → 回归测试与证据。

## R2-2. 修改 / 新增文件

- 新增：`game-engine/assets/car/CarConcept.glb`（11.8 MB，CC-BY 4.0）、`assets/car/{LICENSE.md,metadata.json,SOURCE.md}`、`scripts/embed-car.mjs`、`src/vehicle/CarGltf.ts`、`docs/ER008_ROUND2_CAR_REPLACEMENT.md`。
- 修改：`src/vehicle/CarGltf.ts`→接入 `RacingScene.ts`（`createCarModel`）、`Showroom.ts`（换车/朝向/机位）、`camera/CameraSystem.ts`（类型改 `CarModelApi`）、`main.ts`（等待模板 + 诊断 `carModel` + 版本行）、`ui/Hud.ts`（`carModel` 行）、`public/index.html`（车型行 + 脚本引用）、`public/showroom.html`、`public/carviewer.html`（脚本引用）、`src/showroom/main.ts`、`src/carviewer/main.ts`、`src/carviewer/main.ts` 机位、`package.json`（build 顺序）、`scripts/copy-html.mjs`、`static/previews/*.jpg`（5 张重渲染）、`hybrid/html/game/*`（重建产物）。
- 未改：物理 `VehiclePhysics.ts`、赛道判定 `TrackModel.ts`、关卡数据、进度存储与结算逻辑。

## R2-3. 测试结果（最终一次构建后实跑）

| 测试 | 结果 | 证据 |
| --- | --- | --- |
| `npm run typecheck` | **PASS**（0 错误） | — |
| `npm run build` | **PASS**：`game.js` 838,524 B / `showroom.js` 713,276 B / `carviewer.js` 704,887 B / `carconcept-data.js` 15,704,953 B / `index.html` 28,294 B | 产物 |
| 引擎自动化 `verify-stage4.mjs`（44 项） | **PASS 44/44** | `docs/evidence/er008-engine-results.json`、`docs/evidence/er008_*.png`（重拍，含新车） |
| uni-app 外壳 H5 端到端 `verify-h5-er008.mjs`（12 项） | **PASS 12/12** | `docs/evidence/er008-h5-results.json`、`er008_*.png` |
| 阶段 3 回归 `verify-stage3.mjs`（29 项） | **PASS 29/29** | `docs/evidence/stage3-results.json` |
| 车辆审核页多机位 / 多车漆截图 | **PASS（桌面）**：19 张重拍（11 机位 + 4 车漆 + 手机横屏）；213,347 三角面 / 23 材质；studio 196–197 draw calls / 399k 三角形 / 60 FPS；无控制台错误 | `docs/evidence/er008_car/*.jpg` |
| 主菜单 / 车库 / 海岸关驾驶 / 驾驶舱视角截图 | **PASS（桌面）**：无控制台错误；驾驶舱可见真实内饰；前轮随转向偏转 | `docs/evidence/er008_menu.png`、`er008_garage.png`、`er008_drive_*.png` |
| 赛事预览图重生成 | **PASS**：5 张 1024×576 JPEG | `static/previews/1-coast.jpg … 5-physics.jpg` |
| `publish web` / `publish app-android --type appResource` | **PASS**：`game.js` sha1 `decc89f0…` 一致；`carconcept-data.js` 与三页 HTML 入包 | `unpackage/...` |

### 本轮修复过程中的问题记录

| 问题 | 根因 | 修复 |
| --- | --- | --- |
| 首次构建后 `carconcept-data.js` 消失 | 主 `vite build` 清空 `hybrid/html/game` 后再生成才有效，原顺序把 embed 放在 build 之前 | `package.json` build 顺序：三次 vite build → `embed-car.mjs` → `copy-html.mjs` |
| 模板加载报「车漆 / 内饰材质缺失」 | 误以为三种漆面都是 `MeshPhysicalMaterial`；glTF 中 `Interior 3 Carmine` 无 clearcoat 等扩展，是 `MeshStandardMaterial` | 放宽为 `MeshStandardMaterial` 并容错 `envMapIntensity` |
| 首次渲染部件散落 / 整车倒伏 | 把 `BodyUnderside.children` 移到独立 `ER_PARTS` 并挂到 `gltf.scene`，丢掉了 `BodyUnderside` 自带 matrix（局部 Z-up → 世界 Y-up 的换算） | `ER_PARTS` 挂为 `BodyUnderside` 子节点继承变换；且 `BodyUnderside` 在驾驶舱视角改用不可见材质而非 `visible=false` |
| 模型实际已是 Y-up/+Z 车头 | 依据未套节点矩阵的 accessor 包围盒误判为 Z-up | 按运行时世界包围盒改为只绕 Y 转 180° |
| 审核页「正面」看到车尾 | 游戏内车头 -Z，而展厅机位在 +Z | `Showroom.setCar` 展示时把车整体转 π，审核页轮毂/尾翼机位目标同步重设 |
| 车牌出现 Khronos 商标 | 模型 `License` 材质贴图为 Khronos Logo（CC-BY 排除商标） | 运行时替换为原创 Canvas 车牌，并镜像画布修正车尾 UV 反向 |
| A1 偶发失败（airY 86.08 < 86.5） | 30ms 轮询错过腾空最高点（物理未改） | 把 A1 轮询间隔 30ms→15ms；复跑 44/44 |

## R2-4. 尚未验证（NOT TESTED）

| 项目 | 状态 | 说明 |
| --- | --- | --- |
| Android 真机：模型 / 纹理加载、WebGL2、实际 FPS、发热、内存、长时运行、页面切换资源释放、断网、触屏、横屏与系统栏 | **NOT TESTED** | 本机无 adb 设备；只有桌面 headless Chrome 与 H5 外壳结果，**不代表 Android 通过** |
| 15.3 MB base64 模型脚本真机冷启动解析耗时 | **NOT TESTED** | 桌面 < 1s；超时可换上游 KTX2+Draco 变体 |
| 其余 4 关场景视觉升级 | **NOT TESTED** | 按要求仅先处理海景直道 |
| 真机 205k 面 + 阴影在中低端机的帧率 | **NOT TESTED** | 桌面 60 FPS |

## R2-5. 回滚

- `git reset --hard e7da1dc`（回到本轮之前 ER-008c），随后 `cd game-engine && npm run build` 并重新 `publish web` / `publish app-android --type appResource`。存档结构未变。

## R3. ER-008g 赛道环境 + 比赛后期（2026-12-27）

| 项目 | 结果 | 证据 |
| --- | --- | --- |
| `tsc --noEmit` / `npm run build` | **PASS** | — |
| 引擎自动化 `verify-stage4.mjs`（44 项，含低画质 `post=off` 直通路径） | **PASS 44/44** | — |
| H5 外壳 + 展厅 `verify-h5-er008.mjs`（12 项） | **PASS 12/12** | — |
| 比赛画面实拍（headless Chrome，桌面） | **PASS**：零控制台错误；260 draw calls / 599k 三角形 / 50 FPS（软件渲染） | `docs/evidence/er008_race/*.png` |
| 5 张赛事预览图重生成 | **PASS** | `static/previews/*.jpg` |
| Android 真机（后期链帧率 / 发热 / 内存 / 半浮点支持） | **NOT TESTED** | 本机无 adb 设备 |
| 其余 4 关场景视觉升级 | **未开始** | 仅吃到后期链，环境仍为原型级 |

说明见 `docs/ER008_RACE_LOOK.md`。
