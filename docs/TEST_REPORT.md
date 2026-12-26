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

### 6.4 Android 运行时验证（本阶段的核心缺口，必须如实标注）

| 编号 | 测试内容 | 结果 | 原因 / 说明 |
| --- | --- | --- | --- |
| T19 | Android 真机连接 | **BLOCKED** | `adb devices` 为空：当前没有连接任何 Android 手机或开启 USB 调试的设备 |
| T20 | Android 真机 web-view 加载本地页面 | **BLOCKED** | 依赖 T19 |
| T21 | Android 真机 WebGL 2 可用性 | **BLOCKED** | 依赖 T19 |
| T22 | Android 真机 Three.js 初始化 / FPS | **BLOCKED** | 依赖 T19；**未取得任何真机 FPS 数据，不宣称达到 30 FPS** |
| T23 | Android 真机 APK 安装与启动 | **BLOCKED** | 无设备；APK 已生成但未安装运行 |
| T24 | MuMu 模拟器替代验证 | **BLOCKED** | `MuMuManager.exe control -v 0 launch` 返回 errcode 0，但实例 `is_process_started=false`；沙箱安全策略拦截了模拟器内部调用的 `wmic.exe`（程序黑名单），无法绕过。且模拟器本身也不能替代真机结论 |
| T25 | 断网状态启动（Android） | **NOT TESTED** | 需真机飞行模式；桌面 `file://` 无网络加载成功仅作间接参考 |
| T26 | 真机横屏 / 全屏 / 安全区 / 返回键 / 切后台恢复 | **NOT TESTED** | 依赖 T19（`pageOrientation: landscape` 仅验证已编译进配置） |
| T27 | 真机长时间运行稳定性与内存增长 | **NOT TESTED** | 依赖 T19 |
| T28 | 真机触屏输入 | **NOT TESTED** | 阶段 2 才实现触屏按钮，本阶段无触控内容 |

**阶段 1 结论**：桌面端、H5 外壳、uni-app 编译、本地 App 资源打包、APK 云打包链路均有实测证据（PASS）；**Android 真机 WebView / WebGL 2 运行仍为 BLOCKED，需用户在 HBuilderX 中连接真机完成验证后才可判定阶段 1 全部通过并进入阶段 2。**

## 7. 尚未验证的内容

- Android 真机（或任何 Android 设备）上的 web-view 本地页面加载、WebGL 2、Three.js 初始化、实际 FPS。
- APK 安装、启动、断网运行、横屏显示、返回键、切后台恢复、长时间稳定性。
- 桌面 headless 的 60 FPS 仅代表 GTX 1650 上渲染循环正常，**不代表任何手机性能**。

## 8. 已知问题 / 风险

1. `file://` 本地页面无法通过相对路径读取贴图与 JSON（T09/T10）：已确定「资源内联进 JS」策略，阶段 2 起强制执行。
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
