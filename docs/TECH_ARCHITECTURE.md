# 技术架构说明（TECH_ARCHITECTURE）

- 版本：阶段 1（2026-12-26）
- 适用工程：`D:\ExtremeRush`（HBuilderX 4.87 + uni-app Vue 3 + Three.js r188）

## 1. 架构总览

```
┌─────────────────────────────────────────────────────────────┐
│  Android APK（uni-app App，横屏）                             │
│                                                             │
│  ┌──────────────────────┐      ┌──────────────────────────┐ │
│  │ uni-app Vue3 页面层   │      │  Android WebView（本地）  │ │
│  │ pages/index 首页      │─────▶│  /hybrid/html/game/       │ │
│  │ pages/game  容器页    │ 跳转  │   index.html              │ │
│  │ （后续：车库/关卡/设置）│◀────▶│   assets/game.js (IIFE)   │ │
│  └──────────────────────┘ 消息  │   Three.js r188 渲染循环   │ │
│        不参与逐帧渲染           └──────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
        ▲ 源码与资源
┌───────┴────────────────────────────────────────────────────┐
│ game-engine/  （TypeScript 子工程）                          │
│   src/core      渲染器生命周期、诊断、资源检测                 │
│   src/debug     阶段 1 验证场景（后续替换为真实赛车场景）       │
│   src/ui        HUD 控制（后续：触屏控件）                     │
│   npm run build ──▶ hybrid/html/game/ （index.html + assets） │
└─────────────────────────────────────────────────────────────┘
```

核心原则：

1. uni-app 只负责页面、导航、数据与设置，**不参与每一帧 3D 渲染**。
2. Three.js 引擎运行在独立本地网页中，所有游戏逻辑离线可运行，不依赖远程服务器与 CDN。
3. 页面层与引擎通过明确的消息接口通信（阶段 3 实现，见第 5 节）。

## 2. 目录结构（阶段 1 实际建立）

```
D:\ExtremeRush\
├── App.vue / main.js / index.html         uni-app Vue3 入口（HBuilderX 标准结构）
├── manifest.json / pages.json             AppID=__UNI__1E11F29，横屏 pageOrientation=landscape
├── pages/index/index.vue                  首页（技术验证入口）
├── pages/game/game.vue                    web-view 容器（加载 /hybrid/html/game/index.html）
├── static/                                 uni-app 静态资源（暂空）
├── hybrid/html/game/                      ★ 引擎构建产物（随 APK 打包）
│   ├── index.html
│   ├── assets/game.js                     IIFE 单文件（含 Three.js）
│   ├── data/local-asset-test.json         本地资源验证用
│   └── textures/grid.png                  本地资源验证用贴图
├── game-engine/                           ★ 引擎源码工程（npm 管理）
│   ├── package.json / package-lock.json   版本精确锁定
│   ├── vite.config.ts / tsconfig.json
│   ├── public/                            源静态文件（构建时复制到 hybrid）
│   ├── scripts/copy-html.mjs              构建收尾：复制 HTML 与静态资源
│   ├── scripts/gen-test-texture.mjs       程序化生成测试贴图
│   └── src/
│       ├── main.ts                        启动入口（检测→初始化→资源检测）
│       ├── env.d.ts                       Vite 类型与 ?inline 声明
│       ├── core/Diagnostics.ts            WebGL 检测 + FPS 统计
│       ├── core/GameApp.ts                渲染器生命周期 / 循环 / 释放
│       ├── core/ResourceChecker.ts        本地资源读取检测
│       ├── debug/ValidationScene.ts       阶段 1 验证场景
│       └── ui/Hud.ts                      HUD 控制
├── docs/                                  文档与证据
└── unpackage/                             构建中间产物（.gitignore 忽略）
```

## 3. 关键工程决策与依据

### 3.1 本地网页路径：`hybrid/html/game/`

- 依据 uni-app 官方文档《web-view 组件》：App 端本地网页及相关 js/css/图片资源**必须放在项目根目录 `hybrid/html` 或 `static` 下**，页面写法 `<web-view src="/hybrid/html/game/index.html">`。
- 选择 `hybrid/html` 而不是 `static`：避免 uni-app 编译器把 3D 页面当普通静态资源二次处理；`hybrid` 目录原样进入 App 资源包（已实测，见 TEST_REPORT）。

### 3.2 构建产物使用 IIFE 经典脚本，不使用 ES Module

- **风险来源**：Android WebView 以 `file://` 加载本地页面时，`<script type="module" src="...">` 会因 origin 为 `null` 被 CORS 拦截（白屏）。Vite 默认输出恰为 module 形式。
- **方案**：`vite.config.ts` 使用 `build.lib` + `formats: ['iife']`，输出 `assets/game.js`；`public/index.html` 以 `<script src="./assets/game.js">` 经典脚本方式引用。
- **实测**：`file://` 下 Chrome 159 加载构建产物，WebGL 2 初始化成功、60 FPS、无脚本加载错误（桌面 headless 数据，不代表真机性能）。

### 3.3 资源打包策略：优先内联，禁止运行时依赖网络

`file://` 实测结论（Chrome 159，桌面）：

| 资源方式 | `http://` | `file://` | 结论 |
| --- | --- | --- | --- |
| 内联贴图（`import url from './x.png?inline'` → data URI） | ✓ | ✓ | **阶段 2 起贴图默认内联** |
| 相对路径贴图（`TextureLoader.load('./textures/grid.png')`） | ✓ | ✗（CORS 拦截） | 本地页面不可依赖 |
| 相对路径 JSON（`fetch('./data/xxx.json')`） | ✓ | ✗（CORS 拦截） | 关卡配置等**随 JS 打包** |

约定（阶段 2 起执行）：

1. 关卡 / 车辆 / 玩法配置全部写成 TypeScript 模块随 `game.js` 打包，不使用运行时 `fetch`。
2. 贴图通过 Vite `?inline` 或 `assetsInlineLimit` 内联为 data URI；大尺寸贴图需控制数量与分辨率。
3. 3D 模型（GLB 等）不得依赖 `GLTFLoader` 直接读取 `file://` 文件；需要时转换为内联 base64 / JS 模块，或评估改用程序化几何体。
4. 音频优先 Web Audio API 程序化合成；若使用音频文件同样遵守内联策略。

### 3.4 渲染与性能基线（阶段 1 设置，真机待校准）

| 项目 | 当前设置 | 说明 |
| --- | --- | --- |
| WebGL | Three.js r188（仅 WebGL 2） | 启动前 `detectWebGLSupport()` 检测，不支持时显示中文错误面板 |
| 像素比 | `min(devicePixelRatio, 2)` | 控制填充率开销 |
| 抗锯齿 | 开启（桌面验证） | 真机阶段按 FPS 实测决定是否关闭 |
| 阴影 | PCF 阴影，单光源，1024×1024 | r188 已移除 PCFSoftShadowMap |
| 色调映射 | ACESFilmic，曝光 1.05 | 半写实方向基线 |
| Draw Call | 验证场景 4 次 | 正式关卡目标 < 80（待真机实测校准） |
| HUD 刷新 | 250ms 一次 | 避免逐帧操作 DOM |

### 3.5 生命周期与资源释放（GameApp）

- 渲染循环：`requestAnimationFrame`；`document.hidden` 时暂停、恢复时重置计时并清空 FPS 统计。
- 页面退出（`pagehide`）调用 `dispose()`：取消 rAF → 移除全部监听 → 释放场景几何/材质/贴图 → `renderer.dispose()` + `forceContextLoss()` → 移除 canvas。
- 禁止重复初始化：`GameApp.start()` 已初始化时抛错。
- WebGL 上下文丢失：监听 `webglcontextlost`（`preventDefault`）与 `webglcontextrestored`，暂停循环并显示中文提示。
- 兜底错误面板：`index.html` 内联脚本监听脚本加载失败 / 运行时错误 / 8 秒超时，即使 `game.js` 完全加载失败也能给用户提示。

### 3.6 依赖管理

- 直接依赖精确版本：`three 0.188.0`、`vite 8.4.6`、`typescript 5.9.3`、`@types/three 0.188.0`。
- 提交 `package-lock.json`；不提交 `node_modules/`。
- 不引入物理引擎（街机式自研运动控制足够阶段 2；后续引入 Rapier 前需复核体积、性能、许可证）。
- 构建产物 `hybrid/html/game/` 提交到 Git（属于 APK 运行必需资源），但必须由 `npm run build` 可复现。

## 4. 模块规划（渐进式，未实现的目录不提前创建）

| 阶段 | 目录/模块 | 职责 |
| --- | --- | --- |
| 2 | `src/vehicle/` | 车辆模型构建（程序化几何体）、车轮、车辆状态 |
| 2 | `src/physics/` | 街机式运动控制：加速/刹车/转向/限速/地面高度/跌落/重置 |
| 2 | `src/camera/` | 第三人称追尾与第一人称驾驶舱，共享同一车辆状态 |
| 2 | `src/input/` | 统一输入接口：触屏按钮 + 键盘 → 同一 InputState |
| 2 | `src/track/` | 基础赛道：地面、护栏、坡度与检查点数据 |
| 3 | `src/gameplay/` | 暂停/结算/检查点/关卡流程 |
| 3 | `src/ui/` | 触屏控件、速度表、暂停菜单、结算面板 |
| 4 | `src/track/` + 配置 | 四种玩法关卡配置（数据驱动，共用控制器） |

## 5. 页面 ↔ 引擎通信接口（阶段 3 实施）

- 官方方案：页面侧 `<web-view>` 接收 `@message`；网页侧引入官方 `uni.webview.1.5.8.js` 后调用 `uni.postMessage({ data })`。
- **不引 CDN**：阶段 3 将 `uni.webview.1.5.8.js` 下载到 `hybrid/html/vendor/` 并记录来源与许可证。
- 应用 → 网页：App 端通过 `createWebviewContext` / `evalJS` 或 `window.postMessage` 约定消息格式。
- 消息协议（草案）：

| 方向 | 消息 `{ type, payload }` | 说明 |
| --- | --- | --- |
| 网页 → 页面 | `game.ready` | 引擎初始化完成 |
| 网页 → 页面 | `game.pause` / `game.resume` / `game.exit` | 暂停、恢复、退出关卡 |
| 网页 → 页面 | `game.finish` | 通关结算（时间、金币、星级） |
| 页面 → 网页 | `level.start` | 下发关卡配置与车辆数据 |
| 页面 → 网页 | `settings.update` | 画质、声音、控制设置 |

## 6. 已知技术限制

1. `file://` 下 `fetch/XHR` 与相对路径图片被 CORS 拦截 → 资源必须内联（见 3.3）。
2. Android WebView 版本差异：Android 7.0+ 系统 WebView 通常支持 WebGL 2；低版本或定制 ROM 需检测并提示升级。
3. `manifest.json` 当前 `minSdkVersion 24 / targetSdkVersion 34`；只打包了 arm64-v8a（云打包默认未勾选 x86），模拟器兼容性后续阶段 7 再评估。
4. 桌面 headless 的 FPS 数值只能验证渲染循环存活，**不能代表 Android 真机性能**。
