# 技术架构说明（TECH_ARCHITECTURE）

- 版本：阶段 1（2026-12-26）；阶段 2 实际实现见第 7 节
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
| 相对路径贴图（`TextureLoader.load('./textures/grid.png')`） | ✓ | 桌面 ✗（CORS 拦截）；Android 真机 WebView ✓（阶段 1 真机实测） | 不可依赖（平台行为不一致） |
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

---

## 7. 阶段 2 实际实现（基础赛车原型）

### 7.1 实际目录结构

```
game-engine/src/
├── main.ts                     入口：WebGL2 检测 → GameApp → 诊断写入
├── core/
│   ├── Diagnostics.ts          WebGL 能力检测 + FPS 统计（沿用阶段 1）
│   ├── GameApp.ts              渲染器生命周期 / 渲染循环 / 暂停 / 切后台 / dispose
│   └── ProceduralTextures.ts   Canvas 程序化贴图（天空 / 路面 / 护栏 / 横幅 / 格子旗 / 环境图）
├── input/
│   └── InputManager.ts         统一输入层（键盘 + 触屏 → HoldState + 单次动作边沿）
├── vehicle/
│   ├── VehiclePhysics.ts       街机式运动模型（纯逻辑，不依赖 Three.js / DOM）
│   └── CarModel.ts             程序化 GT 赛车 + 车轮 / 方向盘 / 刹车灯动画 + 驾驶舱可见性
├── track/
│   └── Track.ts                高架直道几何 / 护栏 / 路灯 / 龙门 / 检查点 + 物理查询接口
├── camera/
│   └── CameraSystem.ts         第三人称追尾 + 第一人称驾驶舱
├── ui/
│   ├── Hud.ts                  HUD / 速度表 / 提示 / 暂停遮罩 / 诊断面板控制
│   └── TouchControls.ts        DOM 触屏按钮 ↔ InputManager 绑定
└── gameplay/
    └── RacingScene.ts          场景组装与每帧更新（输入→物理→检查点/跌落→外观→摄像机→阴影跟随）
```

### 7.2 数据流（单一方向，无环）

```
触屏按钮 / 键盘
   ↓ (InputManager：来源集合计数，blur/visibility 清空)
HoldState { throttle, brake, left, right, steer }
   ↓
VehiclePhysics.step(dt, input, track)  ←  Track.supportHeightAt / resolveBarrier
   ↓  VehicleState { x, y, z, heading, speed, steerAngle, yawRate, grounded, wallContact, braking, wheelSpin }
   ├─▶ CarModel.update(state, dt)          外观（位置 / 朝向 / 侧倾 / 俯仰 / 车轮 / 方向盘 / 刹车灯）
   ├─▶ CameraSystem.update(dt, state, …)   追尾或驾驶舱（只读车辆状态，绝不回写）
   └─▶ RacingScene 检查点 / 终点 / 跌落判定 → 必要时 resetTo(最近检查点)
```

### 7.3 关键设计决策

| 主题 | 决策 | 理由 |
| --- | --- | --- |
| 赛车建模 | 侧面轮廓 `ExtrudeGeometry` + 倒角（车宽 1.90m、车长 4.48m、轴距 2.68m），其余部件用基础几何体，静态部件按材质 `mergeGeometries` 合并 | 不依赖外部模型文件；同材质合并降低 draw call |
| 贴图 | 全部运行时 Canvas 绘制（`CanvasTexture`） | 真机 `fetch` 被拦、桌面 `file://` 相对贴图被拦；零文件请求、零版权风险 |
| 环境反射 | `PMREMGenerator.fromEquirectangular(程序化渐变图)` → `scene.environment`（intensity 0.65） | 金属车漆 / 护栏 / 玻璃需要环境反光，否则金属发黑；一次性生成，dispose 释放 RenderTarget |
| 垂直物理 | `supportHeightAt(x,z)` 返回路面高度或 `null`（悬空）；悬空时自由落体（g=24），`y < -18` 判定跌落 | 接口化设计，阶段 4 坡道 / 跳台可返回非零高度；桥面尽头无护栏形成真实跌落 |
| 护栏碰撞 | `resolveBarrier(x,z,halfWidth)` 钳制横向位置；首次撞击速度 ×0.72，持续刮擦按 2.2/s 衰减 | 街机简单稳定；保证不穿墙；撞墙有明确代价 |
| 转向模型 | 自行车模型 ω = v/wb·tan(δ)，受抓地上限 `maxLatAccel/v` 与低速衰减 `min(1, v/3)` 限制；转向角随速度衰减 | 低速灵活、高速稳定、静止不能原地打转 |
| 摄像机 | 追尾：位置 λ=5.5、视线 λ=8.0 指数平滑 + 速度 FOV 62→76 + 防穿地；驾驶舱：取 `cockpitAnchor` 世界坐标，FOV 74，极轻微路感振动（≤5mm） | 平滑不抖、切换不改车辆状态 |
| 输入 | 每个动作 `Set<sourceId>`；触屏 Pointer Events + `setPointerCapture`；edge 动作只在 pointerdown 触发 | 多点触控互不干扰、手指滑出仍能收到 up、不卡键 |
| 暂停 | `GameApp.setPaused`：清输入 + 清按钮视觉 + 同步 UI + 冻结物理（只渲染）；恢复时重启 rAF | 暂停时诊断与画面一致，避免恢复后静止或「带油门」冲出 |
| 驾驶舱可见性 | 车身外壳从内部因背面剔除自动不可见；头灯与前轮在驾驶舱模式隐藏；仪表台下加前隔板 | 避免从车内看到自己车灯 / 前轮穿帮 |

### 7.4 性能画像（桌面浏览器实测，非手机数据）

| 指标 | 数值 |
| --- | --- |
| draw calls | 47（赛道 + 车 + 天空/环境） |
| 三角形 | ≈ 10,400 |
| 阴影 | 1 个方向光，1024² 贴图，正交范围 ±24m 跟随车辆 |
| 材质 / 贴图 | 无外部贴图；Canvas 贴图 5 张 + PMREM 环境 1 张 |
| DOM 更新 | 速度表逐帧（仅整数变化时写 textContent）；HUD 4Hz；诊断 4Hz |

### 7.5 调试与测试接口

- `#diag-json`（隐藏 `<pre>`）：每 250ms 写入 `{ stage, ok, appVersion, three, protocol, userAgent, webgl, glRenderer, runtime, racing, input }`，供自动化与真机排查读取。
- 状态胶囊 `#hud-chip`：点击展开 `#diag-panel`（含 WebGL、渲染器、Three.js、帧率、画面、车辆、环境）。
- `index.html?spawn=final`：从最后检查点出发（自动化验证终点冲线 / 跌落重置用）。

---

## 8. 阶段 3 实际实现（游戏基础系统）

### 8.1 目录增量

```
game-engine/src/
├── audio/
│   └── Sfx.ts                 Web Audio 程序化音效（引擎声 + 5 类提示音，手势解锁）
├── core/
│   ├── Settings.ts            设置 / 画质档位 / query 解析 / 最佳成绩 localStorage / formatTime
│   └── PlatformBridge.ts      引擎 → 宿主消息桥（uni.postMessage → iframe → plus.webview 兜底）
└── gameplay/
    ├── Levels.ts              关卡配置（时限 / 跌落上限 / S-A-B-C 评级阈值）
    └── RacingScene.ts         + 流程状态机（countdown / racing / finished / failed）
pages/
├── index/index.vue            主菜单（开始游戏 / 设置 / 最佳纪录）
├── levels/levels.vue          关卡入口（海景直道 + 四种玩法占位）
├── settings/settings.vue      设置（音效开关 / 画质档位 → er_settings）
└── game/game.vue              容器页（query 进 / postMessage 出）
```

### 8.2 关卡流程状态机（RacingScene）

```
constructor / restart()
        │  beginCountdown()：onCountdown(3) + sfx.countdown(3)
        ▼
  ┌────────────┐  3s（每跨 1s：onCountdown(2/1)）
  │ countdown  │  车辆静止、输入无效（physics 不 step、raceTime 不加）
  └─────┬──────┘
        │ ≤0：onCountdown(0)「GO!」+ sfx.countdown(0)
        ▼
  ┌────────────┐  每帧：raceTime += dt → physics.step → 撞墙音效 → 检查点（分段计时 + 拱门变色）
  │  racing    │
  └─┬────┬───┬─┘  z ≤ finishLineZ            → finishRace()：评级 / 最佳 / onFinish(success)
    │    │   │    hasFallen 且 falls≥maxFalls → failRace('falls')
    │    │   │    raceTime ≥ timeLimit        → failRace('timeout')
    │    │   └─▶ finished / failed：isFrozen()=true，GameApp 跳过 update（画面定格），Hud 显示结算
    │    └───── hasFallen 且未达上限 → resetVehicle(最近检查点)（仅 racing 允许重置）
    └────────── R / 重置按钮 → resetVehicle（仅 racing 生效）
```

- 结算后 **ESC 不再叠加暂停菜单**（`togglePause` 见 `isFrozen()` 直接返回）；`restart()` 由暂停菜单「重新开始」与结算「再来一次」共用，清空 checkpointPassed / falls / resets / splits / rank / failReason 并恢复检查点拱门颜色。
- 最佳成绩：`Settings.loadBest/saveBest`（localStorage `er_best_<levelId>`），同时随 `result` 消息回传宿主写入 uni storage 供主菜单 / 关卡页展示。
- 调试参数：`?spawn=final`（从最后检查点出发）、`?timeLimit=秒`（覆盖时限，用于自动化验证超时判负）。均在 README 说明。

### 8.3 引擎 ↔ 宿主（uni-app）通信

| 方向 | 通道 | 内容 |
| --- | --- | --- |
| 宿主 → 引擎 | `web-view src` 的 query | `level=1|coast-straight`、`sound=0|1`、`quality=high|medium|low`（game.vue 读 `er_settings` 后拼接；H5 iframe 实测保留，App 端待真机确认） |
| 引擎 → 宿主 | `uni.postMessage({ data })`，失败 / 不存在时 `window.parent.postMessage`，`exit` 再兜底 `plus.webview.currentWebview().close()` | `{ er: true, kind: 'exit' }` → 宿主 `reLaunch` 到首页；`{ er: true, kind: 'result', levelId, levelIndex, success, time, best, rank }` → 宿主仅在 `success && best` 时把最佳成绩写入 `er_best_<levelId>` |
| 诊断 | `#diag-json.host = { hasUni, hosted }` | 真机确认 App WebView 是否注入 `uni` 通道 |

**为什么不引入 uni.webview.js**：官方 SDK 需要额外文件来源（CDN 禁止）；App 端 4.x WebView 通常已注入 `uni`，未注入时用 iframe / `plus` 兜底，并通过 `host.hasUni` 诊断字段在真机确认。如果真机实测确需 SDK，再评估把官方文件离线入库并登记许可证（不改变本表结构）。

### 8.4 音效（Sfx，Web Audio 程序化合成）

| 事件 | 合成方式 |
| --- | --- |
| 引擎声 | sawtooth（46Hz + 速度×150 + 油门 14）+ square 低八度 → lowpass（420 + 速度×1500 + 油门 260）→ gain（怠速 0.04 → 油门 0.075 + 速度×0.05），`setTargetAtTime` 平滑；参数变化阈值过滤，避免堆积 automation 事件 |
| 撞墙 | 白噪声 0.35s buffer + bandpass(340–500Hz) + 指数衰减 0.2s |
| 检查点 | triangle 880Hz 0.11s → 1320Hz 0.16s（错开 0.09s） |
| 冲线 | triangle 琶音 C5-E5-G5-C6（各 0.2s，间隔 0.085s） |
| 失败 | sawtooth 340 → 130Hz 0.48s 下滑 |
| 倒计时 / GO | square 660Hz 0.12s / 990Hz 0.38s |
| UI | square 520Hz 0.05s |

- 自动播放策略：`AudioContext` 只在首次 `pointerdown` / `keydown`（窗口捕获阶段）时创建（`unlock()`）；创建前所有音效调用静默跳过；`suspended` 时再次手势会 `resume()`。
- 暂停 / 切后台 / 结算：`setEngine(0,false,false)` 静音；`dispose()` 停止振荡器并 `close()`。
- `sound=0`：`Sfx.enabled=false`，不创建 AudioContext，`diag.audio.state='disabled'`。

### 8.5 画质档位（Settings.QUALITY_PROFILES）

| 档位 | 像素比上限 | 实时阴影 | 阴影贴图 |
| --- | --- | --- | --- |
| high | 2 | 开 | 1024² |
| medium | 1.5 | 开 | 512² |
| low | 1 | 关（`renderer.shadowMap.enabled=false`） | — |

档位在启动时生效（进入游戏页时由 query 传入）；`resize()` 使用 `Math.min(devicePixelRatio, cap)`。

### 8.6 uni-app 页面与视角

- `pages/index/index.vue` 主菜单：开始游戏（→ levels）、设置（→ settings）、海景直道最佳纪录（`er_best_coast-straight`）。
- `pages/levels/levels.vue`：海景直道（可玩，带最佳成绩）+ 特技飞车 / 障碍挑战 / 公路竞速 / 物理挑战（A/B/C/D 占位，点击提示阶段 4 开放）。
- `pages/settings/settings.vue`：音效开 / 关、画质 高 / 中 / 低，立即写 `er_settings`。
- `pages/game/game.vue`：`<web-view :src="gameUrl">` 动态拼接 query；`@message` 兼容数组 / 对象两种 `detail.data` 形态，处理 `exit` 与 `result`。
- 页面方向继承 `globalStyle.pageOrientation: "landscape"`；三个新页面均为自定义导航（横屏 + 自绘返回按钮）。

### 8.7 HUD / 覆盖层结构（index.html）

```
#hud-chip 左上状态胶囊（FPS · 视角 · 检查点/准备发车/已完赛/挑战失败；点击展开诊断）
#diag-panel 诊断（WebGL/渲染器/Three.js/帧率/画面/车辆/设置/环境）
#progress 顶部进度条 + #timer 计时器（mm:ss.cc，20Hz 刷新）
#countdown 倒计时大字（3/2/1 由下一次调用替换；GO! 850ms 自动隐藏）
#pad-steer / #pad-pedals / #pad-menu 触屏按钮（阶段 2 不变）
#pause-overlay 暂停菜单：#pause-info + 继续游戏 / 重新开始 / 返回主菜单（z-index 20）
#result-overlay 结算：#result-badge（S/A/B/C 或 ×）+ #result-record 新纪录 + 四格统计 + 分段 + 再来一次 / 返回主菜单

---

## 9. 阶段 4 实际实现（四种玩法）

### 9.1 目录增量

```
game-engine/src/track/
├── TrackModel.ts     赛道数学模型（PieceSpec 解析积分 → 采样；query 查询赛道坐标 / 支撑 / 护栏 / 平台）
├── levelSpecs.ts     5 个关卡的 TrackSpec（几何段 + 检查点 + 实体数据）
├── Entities.ts       交互实体（金币 / 巨锤 / 挡板 / 路障桶 / 车流）：视觉与判定共用确定性时间公式
└── Track.ts          程序化渲染：按 TrackSpec 生成路面 / 护栏 / 拱门 / 装饰（5 个区域主题 + 4 套天空）
```

`RacingScene` 不再包含任何按关卡的分支：`kind` 仅用于选天空 / 光照主题（`THEMES`）与取 `TrackSpec`。

### 9.2 赛道坐标与 PieceSpec（TrackModel.ts）

- 位置参数：弧长 `s`（米）+ 横向偏移 `d`（右正左负）；heading `h`：0 = 朝 -Z，正值向左转；前向 `f = (-sin h, -cos h)`，右向 `r = (cos h, -sin h)`。
- 每段 `PieceSpec`：`length`、`turn`（弧度，正左负右）、`rise`（本段高度变化）、`halfWidth`、`guard`（`both|left|right|none`）、`guardInner`、`guardRange`、`surface`（`road|none|platform`）、`band` / `bandFn(localS, length)`（断裂路面返回 `[bandMin, bandMax]`）、`slide{amp, omega, phase}`（移动平台）、`surfaceStyle`（`asphalt|sky|hazard|canyon|bridge|platform`）、`zone`（`plain|coast|sky|industry|city|mountain|sea|canyon`）。
- 解析积分：定曲率圆弧 `dx = (cos h - cos h0)/κ`、`dz = -(sin h - sin h0)/κ`（κ=0 时直线）；高度按段内比例线性插值；`baseY` 整体抬高（云端关 y=60）。按 `SAMPLE_DS = 2m` 采样得 `samples[]`（含 `bandMin/bandMax/guardLeft/guardRight/style/zone`）。
- `query(x, z, hintS, time, halfWidth)`：局部窗口（`hintS ± 26` 段）找最近段，超出 26m 回退全局；返回 `s, d, y, grade, support, wallSide, clampedX, clampedZ, heading, carryX, carryZ`。
  - 护栏：`guardLeft/Right` 存「护栏距中心线距离」；车体中心钳制在 `-guardLeft + halfWidth`（左）/ `guardRight - halfWidth`（右）；仅当该侧有路面时才生成护栏。
  - 支撑：`hasSurface && bandMin <= d <= bandMax` 时 `support = y`，否则 `null`（缺口 / 断裂 / 平台外）。
  - 移动平台：`band += amp·sin(ω·time+phase)`，`carry = r · amp·ω·cos(ω·time+phase)`。
- `pointAt(s, d)` 给世界坐标与切线朝向（渲染与传送用）；`pieceAt(s)` / `sampleAt(s)` 给实体布局与渲染使用。

### 9.3 车辆物理扩展（VehiclePhysics.ts，仍为街机式，无物理引擎）

| 能力 | 实现 |
| --- | --- |
| 坡度 | 沿坡重力 `accel -= gravity × 0.8 × grade/√(1+grade²)`（上坡减速、下坡加速） |
| 下坡贴地 | 贴地吸附允许 `y ∈ [support - (0.5 + speed·dt·0.5), support + 0.8]`，下坡不误判腾空 |
| 跳台 | 离地首帧 `verticalVelocity = speed × max(0, 上一帧 grade) / √(1+grade²)`；腾空只受重力；只在从上方接近 `support` 时落地；处于路面下方（跳台没跳过去）不吸附 |
| 移动平台 | 着地时叠加 `carryX/carryZ·dt` |
| 护栏 | 位置钳制到护栏内限；首次撞击 `speed ×= 0.72`，持续刮擦 `1.2/s` 比例减速；**导向**：贴护栏时车头以 8 rad/s 转向 `q.heading`（赛道切线），避免减速后转向半径骤减导致横穿路面 / 打转 |
| 漂移 | `grounded && brake && |steer| > 0.3 && speed > 10` → `drifting=true`：横向抓地上限 ×1.5，减速改为手刹式 `-(6.5 + 0.05·speed)`；普通刹车仍为全力制动 |
| 倒车 | 着地且按住刹车 / `S` 且 `speed <= 0.6` → 以 6.5 m/s² 反向加速，限速 9 m/s（≈32 km/h）；倒车时转向按 `speed/wheelbase·tan(steer)` 负值自然反向；倒车中踩油门以 32 m/s² 先刹停再前进；静止且无输入时不自动溜坡；除「停稳后按住刹车」外，刹车 / 滑行 / 坡度不会把前进速度直接推成负值 |
| 车体俯仰 | 着地 `atan(grade)·0.9`，腾空 `clamp(atan(vY/speed)·0.8, ±0.45)`，指数平滑（CarModel） |

`VehicleState` 新增 `s / d / grade / drifting`（`speed` 可负 = 倒车）；`SupportQuery` 接口保留（`TrackModel` 实现），便于单元测试注入假赛道；快照新增 `vehicle.reversing`、`getSpeedKmh()` 返回速度绝对值。

### 9.4 关卡数据（levelSpecs.ts + Levels.ts）

| 关卡 | id / kind | 总长 / 终点 | 检查点 | 主要机制 | 时限 / 跌落上限 | 评级 S / A / B |
| --- | --- | --- | --- | --- | --- | --- |
| 1 海景直道 | coast-straight / coast | 940 / 900 | 240,440,640,820 | 基础驾驶（与阶段 2/3 同几何） | 55s / 5 | 22 / 26 / 33 |
| 2 云端回环 | stunt-skyway / stunt | 1542 / 1516 | 294,570,766,1234,1470 | y=60 高空；出弯直道 160m；第一跳台（34m 升 8.5m → 32m 缺口）→ 落地平台 → 螺旋环塔 R≈73.2m 上升 22m → 出口直道 160m → 第二跳台（30m 升 7m → 28m 缺口）；28 枚金币（含空中金币） | 75s / 5 | 43 / 52 / 66 |
| 3 钢构回廊 | obstacle-foundry / obstacle | 728 / 706 | 180,384,518,628 | 5 个旋转巨锤；8 个移动挡板；两段断裂路面（右半缺 24m → 全宽 60m → 左半缺 24m；第二段镜像）；34m 移动平台（宽 6m、±3.6m 往复）；`fallY=-4.5` | 45s / 3 | 19 / 23 / 30 |
| 4 山海长路 | highway-riviera / highway | 1800 / 1770 | 330,600,1210,1530 | 城市（60+120+150@45°+100+170@-55°）→ 盘山（150@70°+10、60、160@-65°+8、90@-8、150@-60°-10）→ 沿海（160@45°、160、150@-45°、120）；14 辆同向车流（4 车道，17–27 m/s，`fallY=-2`） | 70s / 5 | 42 / 50 / 62 |
| 5 峡谷试炼 | physics-canyon / physics | 1096 / 1058 | 200,350,540,762,994 | 80m 爬升 24m 陡坡（grade 0.30）+ 对应下坡；22° 桥（半宽 2.4m 无护栏）与 -22° 回弯；半宽 3.0m 桥段；跳台前直道 160m；跳台 28m 升 7m → 26m 缺口；5 个路障桶（s=846–882）；坡道冲刺 34m 升 9m → 24m 缺口 | 58s / 4 | 25 / 30 / 38 |

检查点判定：`state.s >= checkpointsS[checkpointPassed] && state.grounded`；终点 `s >= finishS && grounded`；跌落 `y < fallY`（各关独立）。

**助跑设计约束（ER-005c）**：从静止满油门到 150 km/h 约需 125m、160 km/h 约需 159m；每个检查点（重生点）到下一座跳台缺口必须足够长，使车辆从静止起步即可越过缺口。stunt 两段跳台前直道与 physics 跳台前直道均为 160m，并由 `.tmp-test/sim/respawn.ts` 对全部出生点 / 检查点逐一验证。

### 9.5 交互实体（Entities.ts）

视觉与判定使用同一套时间公式，`RacingScene` 在 countdown / racing 每帧调用 `track.updateDynamic(simTime)`。

| 实体 | 判定 | 效果 |
| --- | --- | --- |
| 金币 | 与车辆中心 (y+0.9) 距离 ≤ 1.75m；InstancedMesh 旋转 + 浮动 | 计数 +1，`sfx.coin()`；`restart` 复位 |
| 旋转巨锤 | 臂长 `radius`，角度 `θ = speed·time + phase`；`|rs·sinθ − rd·cosθ| < 0.95 && |投影| ≤ radius + 0.2` | 速度 ×0.45，冷却 0.9s |
| 移动挡板 | 横向位置 `d = amp·sin(ω·time + phase)`；`|Δs| < length/2 + 2.1 && |Δd| < width/2 + 0.9` | 顶回到 `s - 2m`、速度 ×0.35，冷却 0.9s |
| 路障桶 | 距离 < 1.55m | 速度 ×0.55，冷却 0.6s |
| 车流 | `s = -30 + ((s0 + speed·t + 30) mod (total + 60))`；`|Δs| < 4.6 && |Δd| < 1.9` | 速度 ×0.55，按 `d` 相对车道方向横推 1.1m，冷却 0.9s |

### 9.6 渲染与主题（Track.ts + ProceduralTextures.ts）

- 路面 ribbon 按 `surfaceStyle` + 缺口 + 移动平台分段合并为独立 Mesh；UV 按材质：`road` 用沥青贴图（`v = s/23.5`）、`bridge` 用桥板贴图（`v = s/3`）、`platform` 用黄黑警示贴图（`v = s/4`）。
- 断裂路面：每个采样点按 `bandMin/bandMax` 生成对应宽度的路面；缺掉的一侧用警示边条标出边缘，且不生成悬空护栏。
- 移动平台：独立 Mesh，`updateDynamic` 里按 `right · offset` 平移，黄黑警示边条为其子对象随平台移动。
- 护栏：左右两条 ribbon + 实例化立柱；`guardLeft/Right` 为空时断开；天空赛道用霓虹发光路缘、无立柱。桥段侧裙（`DoubleSide`）。
- 起终点龙门 + 格子线、检查点拱门（按赛道切线朝向、尺寸随半宽自适应）、路灯（InstancedMesh）。
- 区域装饰：`coast` 海面 / 远岛 / 路灯；`sky` 云海（y=26 平面）/ 云团 / 倒锥浮空岩；`industry` 地面 y=-7 / 钢构门架（每 32m）/ 警示灯（每 24m）；`city|mountain|sea` 城市楼群（InstancedMesh 每实例颜色）/ 山体桥墩 / 树 / 山峰 / 海面 / 远岛 / 路灯；`canyon` 地面 y=-10 / 岩柱。
- 天空主题 `SkyTheme = dusk | day | industrial | canyon`（`SKY_PALETTES`）；新增 `createPlankTexture()`（桥板）、`createHazardStripeTexture()`（黄黑警示条）。

### 9.7 调试与诊断扩展

| 位置 | 内容 |
| --- | --- |
| `?debug=1` → `window.__ER_DEBUG__` | `teleport(s, d, speedKmh)`、`forceFinish()`、`probe(s, d)`（返回中心线位姿 + 可通行带 + slide 参数，供自动化驾驶用）、`snapshot()` |
| `diag.host` | `{ hasUni, hosted, appWebview }`（实时求值）；诊断 HUD「宿主」行随 `plusready` / `UniAppJSBridgeReady` 刷新 |
| `racing.vehicle` | 新增 `reversing`（倒车中为 true）；`speedKmh` 为速度大小 |
| `#diag-json.race` | 新增 `kind`、`coins`、`coinTotal`；`vehicle` 新增 `s / d / grade / drifting` |
| `#diag-json.track` | `kind / totalLength / spawnS / startLineS / finishS / checkpointsS / fallY / pieces` |
| `#diag-json.entities` | `coins{collected,total} / hammers / sliders / barrels / traffic[]` |
| HUD | 计时条内 `#coin-hud`（金币 n/总数，`coinTotal<=0` 隐藏）；结算面板 `#result-coins-stat`（同规则隐藏） |
| `result` 消息 | 新增 `coins / coinTotal` |

> 阶段 4 未新增任何第三方依赖（`package.json` 未变）；未引入物理引擎（街机物理已足够支撑四种玩法）。

### 9.8 宿主通信桥（ER-005c 修正）

`game-engine/src/core/PlatformBridge.ts` 负责引擎 → uni-app 的消息（`exit` / `result`）：

| 运行环境 | 通道 | 说明 |
| --- | --- | --- |
| Android App（uni-app `<web-view>` 本地页面） | 本地 `uni.webview.js` v1.5.8 → `uni.postMessage({data})` → `plus.webview` → 宿主 `@message` → `game.vue` 处理 | App 的 web-view 不注入 `window.uni`，必须由页面加载 SDK；`index.html` 在 `window.uni` 缺失时用 `document.write` 同步引入 `./vendor/uni.webview.js`（`public/vendor/` 经 `copy-html.mjs` 复制；Apache-2.0，许可见 `docs/licenses/Apache-2.0.txt`）。SDK 需 `window.plus`（`plusready` 之后可用），因此桥的检测全部是实时函数，`hasUni = 注入uni 或 (SDK && plus)` |
| uni-app H5（`<web-view>` 实为 iframe，官方不支持 `@message`）与普通 iframe | `window.parent.postMessage({er:true, kind, ...}, '*')` → `game.vue`（`#ifdef H5` 条件编译的 `window.message` 监听）→ 同一个 `handleEngineMessage` | `result` 最佳成绩保存、`exit` 返回主菜单在 H5 同样可用；App 构建时该监听被条件编译剔除（已在 `app-service.js` 核对） |
| 注入 `window.uni`（自动化测试 / 特殊宿主） | 直接 `uni.postMessage({data})` | 若 `window.uni` 已存在，`index.html` 不再加载 SDK，保留注入版本 |
| 桌面直接打开 `index.html`（无宿主） | 无通道 | `hosted=false`；`exit()` 返回 false，`GameApp.exitToMenu()` 重开本关；诊断「宿主」行显示「未见 uni 注入（独立页面）」 |

`exit()` 顺序：`hasUni()` 或 `inIframe` → 发 `exit` 并返回 `true`；否则若存在 `plus.webview.currentWebview()` → 关闭当前 web-view 并返回 `true`（App 端 SDK 未生效时的最后兜底）；否则返回 `false`。

## 10. 阶段 5 实际实现（车库成长与难度强化）

### 10.1 目录增量

| 文件 | 说明 |
| --- | --- |
| `game-engine/src/vehicle/Vehicles.ts`（新） | 车辆库 `CARS`、升级上限 `UPGRADE_MAX=5`、升级键 `UPGRADE_KEYS=['engine','speed','grip','brake']`、成长系数 `UPGRADE_GAIN`、`buildVehicleSpec(carId, upgrades)`、`parseVehicleQuery(search)`（解析并钳制 `?car=&upg=a,b,c,d`） |
| `common/progress.js`（新，uni-app 外壳） | 进度读写（`er_progress`）、车辆 / 升级 / 解锁 / 结算公式（`computeSpec / upgradeCost / levelUnlocked / applyResult / loadProgress / saveProgress`），与引擎公式镜像，改动需两边同步 |
| `pages/garage/garage.vue`（新） | 车库页：车辆购买 / 切换、4 项升级、金币显示与校验 |
| `pages/index/index.vue`、`pages/levels/levels.vue`、`pages/game/game.vue`、`pages.json` | 主菜单金币与赛车行、关卡页闯关解锁与评级徽章、游戏页拼接 `car/upg` 与 `result` 入账、新页面注册 |
| `VehiclePhysics.ts`、`CarModel.ts`、`Entities.ts`、`RacingScene.ts`、`GameApp.ts`、`main.ts`、`Hud.ts`、`public/index.html`、`levelSpecs.ts` | 击退冲量、击飞、车流阻挡、车辆参数化、金币补全、诊断扩展 |

### 10.2 车辆与升级公式（两端一致）

- 基础值：`starter` 56 / 15.5 / 32 / 18 / 0.042；`speedster` 62 / 13.8 / 29 / 15.5 / 0.04；`grip` 52 / 17 / 36 / 22.5 / 0.046（顺序：maxSpeed m/s、accel m/s²、brakeDecel m/s²、maxLatAccel m/s²、steerFalloff）。
- 升级后：`maxSpeed ×(1+0.025×speedLv)`、`accel ×(1+0.07×engineLv)`、`brakeDecel ×(1+0.07×brakeLv)`、`maxLatAccel ×(1+0.06×gripLv)`、`steerFalloff ×(1-0.035×gripLv)`。
- `?car=` 未知值回退 `starter`；`upg` 缺位 / 非数字→0，超界钳制到 0–5（`parseVehicleQuery` 与 `sanitizeProgress` 同规则）。
- 诊断 JSON：`vehicle:{carId,name,upgrades,maxSpeedKmh,...}`（`diagBase.vehicle` 与每帧 `updateHud` 均带）；HUD 诊断面板新增 `#hud-car`「赛车」行；快照新增 `racing.maxSpeedKmh`。
- 车身颜色由 `CarModel(paintColor)` 注入，`RacingScene` 按 `CARS[carId].color` 传入（`RacingSceneOptions.carColor`）。

### 10.3 击退冲量（VehiclePhysics）

- `VehicleState` 新增 `knockX / knockZ`（世界坐标 m/s），`applyKnock(vx, vz)` 累加；每帧位移 `Δx = fx·speed·dt + knockX·dt`（`Δz` 同理）；衰减 `KNOCK_DECAY = 2.5 /s`（指数），<0.02 归零；`resetTo()` 清零。
- 冲量只是位移叠加，不改变车辆朝向与 `speed`；有护栏的路段仍会被 `TrackModel.query` 钳制在路面内，无护栏路段横向滑出 band 即失去支撑 → 自由落体 → 跌落。

### 10.4 旋转巨锤击飞（Entities.hammerHit + RacingScene.applyHazards）

- `hammerHit(state, time)` 命中时返回 `{ index, pushS, pushD }`：沿锤臂撞点切向速度方向（`vs = -speed·proj·sinθ`、`vd = speed·proj·cosθ`）；横向分量不足 0.62 时强制 `vd = 0.85`（按车辆所在侧取符号），保证「被推下去」而不是原地掉速。
- `RacingScene.applyHazards` 将 `(pushS, pushD)` 转为世界方向施加冲量：`applyKnock((fx·pushS + rx·pushD)·KNOCK, (fz·pushS + rz·pushD)·KNOCK)`，`KNOCK = 24 m/s`；同时 `speed *= 0.85`、提示「被旋转巨锤击飞！」、`hazardCooldown = 1.1s`。
- 验证：B1（s=115 处被锤扫中 → 横向滑出约 8m 坠落，falls+1 回起点）。

### 10.5 车流阻挡（Entities.trafficBlock + RacingScene.resolveTraffic）

- `trafficBlock(state, time)` 返回同车道重叠前车 `{ index, s, lane, speed }`；重叠条件：`|d - lane| < 1.9` 且 `|state.s - carS| < 4.3`（相邻车道 ±1.75 与中线 0 均算重叠，不能骑线穿过）。
- `RacingScene.update()` 在 `physics.step()` 之前记录 `prevS`，step 之后调用 `resolveTraffic(prevS)`：
  - 前车后面板 `GAP = 4.35m`；`behind = prevS <= block.s + 0.05`（用本帧移动前的位置判断在前还是在后，避免高速越顶时被误判到车头瞬移）；
  - 越界时把 `x / z / y / s / grade` 压回 `limitS = block.s ∓ GAP`，`grounded = true`、`verticalVelocity = 0`；
  - `behind` 时 `speed = min(speed, block.speed)`（可倒车脱离），否则 `speed = max(speed, block.speed)`；
  - 接触上升沿（`!trafficTouch`）触发 `sfx.hit()` 与提示「顶住前车！变道超车」；`trafficTouch` 在 `restart() / resetVehicle()` 清零。
- 调试：`?notraffic=1` 移除车流（仅用于 C3 护栏测试）。

### 10.6 关卡数据修订（levelSpecs.ts）

- `stunt`：除环塔段外所有 `guard:'none'`；环塔段 `{ length:460, turn:360°, rise:22, halfWidth:7.0, guard:'left', guardInner:6.0 }`（仅内侧导向护栏，外侧开放）；新增 12 枚金币（总 28）。
- `obstacle`：所有段 `guard:'none'`；新增 18 枚金币（断裂区金币放在完整半幅）。
- `highway`：新增 18 枚金币（路肩 ±6.9 与中线 0 交替）；车流 / 护栏数据不变。
- `coast` 新增 12 枚、`physics` 新增 15 枚金币。

### 10.7 宿主通信与 H5 监听（阶段 5 修正）

- `result` 消息新增字段：`resultId`（`${levelId}-${Date.now()}-${随机}`）、`newRecord`、`coins`、`coinTotal`、`falls`、`reason`。
- `game.vue`：`onLoad` 读 `er_progress` 取 `car` 与 `upg` 拼进 query；成功结算写 `er_best_<levelId>`，`applyResult(progress, msg)` 入账并 `saveProgress`；`lastResultId`（实例级）+ `lastHandledResultId`（模块级）双重去重。
- **H5 消息监听改为模块级单例**：uni-app H5 页面栈会保留旧游戏页实例，原实现每个实例各自 `window.addEventListener('message')`，导致同一 `result` 被 N 个旧实例重复结算（H10 实测 clears=7、金币 199）；现在只装一次监听，`h5ActivePage` 指向当前前台页面实例（`onShow` 更新、`onUnload` 清除），旧实例不再接收。App 端仍走 `@message`（组件级，无此问题）。
- 阶段 5 外壳验收发现：uni-app H5 的 `getStorageSync` 读取 `localStorage[key] = JSON.stringify({ type, data })` 包装；自动化脚本种数据时必须按同格式写入（已写入 H5 测试脚本说明）。

### 10.8 自动化验证与证据

- 引擎：`.tmp-test/verify-stage4.mjs`（39 项，含新增 A8 / B1 击飞 / C1 顶车 / C1b 变道超车 / C3 带 `notraffic=1` / E1–E3 车辆与升级）→ `docs/evidence/stage5-results.json`。
- H5 外壳：`.tmp-test/verify-h5-stage5.mjs`（12 项：主菜单 / 闯关解锁 / 车库升级与购车 / 结算入账去重 / 返回主菜单）→ `docs/evidence/stage5-h5-results.json`。
- 回归：`.tmp-test/verify-stage3.mjs`（29/29，版本断言更新为 0.5.0）。
- 无头仿真：`headless.ts` 5 关 100% 配速全 FINISH 全 S；`respawn.ts` 第 2 关 5 个重生点全部 LANDED。

## 11. 阶段 6 实际实现（视觉与音效完善）

### 11.1 目录增量

| 文件 | 说明 |
| --- | --- |
| `game-engine/src/fx/Effects.ts`（新） | `SceneFx`：速度线（相机空间 `LineSegments`）+ 三个固定容量粒子池（烟雾 / 火花 / 金色闪光，`THREE.Points` + 自定义 `ShaderMaterial`，按世界尺寸透视缩放、CPU 更新、单次绘制）；按画质缩放容量 |
| `game-engine/src/vehicle/CarModel.ts`（重写） | 外部（`exterior`，驾驶舱视角隐藏）/ 内饰（`interiorGroup`，驾驶舱视角显示）/ 车轮（`wheelsGroup`）分组；按材质合并为 paint / trim / accent / glass / headlight / taillight / reverse / chrome / rim / caliper 等少量网格；新增尾灯与车头灯光晕平面、排气火焰、倒车灯、刹车灯增亮；`update(state, dt, throttle?)` |
| `game-engine/src/audio/Sfx.ts`（重写） | 音频图：master → `DynamicsCompressorNode` → 输出；引擎三振荡器 + 5 挡换挡；风噪 / 漂移胎噪循环噪声；`impact()` / `hammer()`；程序化背景音乐调度器（`setInterval` 90ms 预排 16 分音符，`CHORDS`/`MUSIC_BPM`）；`setPaused()` / `setDrift()` / `setMusic()`；保留原 `setEngine / countdown / checkpoint / finish / fail / hit / coin / ui / unlock / setEnabled / status / dispose` 接口 |
| `game-engine/src/core/ProceduralTextures.ts` | 新增 `createWaterTexture` / `createCloudFloorTexture` / `createLampPoolTexture` / `createChevronTexture` |
| `game-engine/src/track/Track.ts` | 水面 / 云海贴图 + `updateDynamic` 中 UV 滚动；路灯下合并加色光池；`buildCurveChevrons()` 弯道箭头牌（`|turn| ≥ 35°` 且外侧有护栏的路段，每 18m 一块，左弯镜像） |
| `game-engine/src/track/Entities.ts` | 金币拾取坐标队列 `pickups` + `drainPickups()`（供特效使用，不改变金币判定与计数） |
| `game-engine/src/gameplay/RacingScene.ts` | 注入 `SceneFx`（`fxQuality`）、相机加入场景图（速度线挂在相机下）、`resize(width, height, pixelHeight)`、撞墙 / 漂移 / 落地 / 金币 / 障碍 / 追尾处触发粒子与音效；`getSpeedRatio()` / `isDrifting()`；快照新增 `fx`；`restart/resetVehicle/debugTeleport` 清空粒子 |
| `game-engine/src/core/GameApp.ts`、`src/ui/Hud.ts`、`src/main.ts`、`public/index.html` | 画质传参、暂停时 `sfx.setPaused`、速度表与暗角驱动、提示分类、金币跳动、分段延迟、诊断「特效」行、`music=0` query、版本 `0.6.0` |
| `pages/*/*.vue` | 主菜单版本行改阶段 6；四页入场 / 按压 / 徽章动画（CSS） |

### 11.2 粒子与速度线（Effects.ts）

- 粒子池：`Float32Array` 存 position / velocity / life / size / color / alpha，`ParticlePool.update(dt)` 逐粒子积分（重力、阻尼、尺寸增长、寿命淡出），`ShaderMaterial` 顶点着色器用 `gl_PointSize = aSize * uHeight * projectionMatrix[1][1] / -mv.z` 做世界尺寸到像素的换算（`uHeight` 由 `GameApp.resize` 传入绘制缓冲高度），片元用径向渐变贴图 × 颜色 × alpha；`AdditiveBlending`（火花 / 金币）/ `NormalBlending`（烟雾）。
- 容量：烟雾 `180 × k`、火花 `240 × k`、金币 `140 × k`（`k` = 1 / 0.6 / 0.3）。
- 速度线：`LineSegments` 几何挂在相机上（因此 `RacingScene` 构造时 `scene.add(camera)`），`68 / 46 / 28` 条；`FxFrameInput.speedRatio > 0.55` 时透明度渐入到最多 0.55（漂移 +0.2），线段沿相机 +Z 以 `26 + ratio×70 m/s` 流动并回绕。
- 触发点：漂移（后轮世界坐标 `wheelWorld(±0.82, 1.3)`，`46/s` 概率发射）、落地（`grounded` 上升沿扬尘）、撞墙（上升沿 16 火花 + 持续 `34/s`）、金币（`drainPickups()` → 每个 9 光点 + 中心亮斑）、巨锤（30 火花 + 7 尘）、挡板（16 火花）、路障桶（14 火花 + 5 尘）、追尾（12 火花）。

### 11.3 赛车模型（CarModel.ts）

- 车身由侧轮廓 `BODY_PROFILE` 挤出（depth 1.7 + bevel 0.1 → 宽 1.9m、z −2.27…2.28、y 0.15…0.96）与座舱轮廓 `CABIN_PROFILE`（depth 1.14 + bevel 0.1 → 宽 1.34m、顶高 1.265）组成；轮眉由环形扇面 `Shape` 挤出（4 个）；玻璃板按「轮廓线 + 法向偏移 0.105m」贴合在座舱罩表面；车灯 / 尾翼 / 排气等按包围盒外表面（z ≈ ±2.30）外移避免被车身遮挡。
- 合并策略：`addMerged()` 先把几何统一转为非索引（`toNonIndexed()`，避免 ExtrudeGeometry 与 Box/Cylinder 索引不一致导致 `mergeGeometries` 失败），再合并并释放源几何。
- 视角：`setCockpitView(enabled)` → `exterior.visible = !enabled`、`wheelsGroup.visible = !enabled`、`interiorGroup.visible = enabled`；`cockpitAnchor` 始终在 `shell` 内可见。
- 状态反馈：`update(state, dt, throttle)` — 刹车 `taillightMat.emissiveIntensity 6.0 / tailGlowMat.opacity 0.85`，否则 `1.8 / 0.3`；倒车 `reverseMat.emissiveIntensity 4.0`；全油门且加速度 > 1.2 m/s² 时点亮并抖动 `flame`（`flameMat.opacity` 正弦闪烁）。

### 11.4 赛道环境（Track.ts）

- 共享贴图：`waterTex`（repeat 40×40，offset 每秒 `(0.004, 0.012)`）、`cloudTex`（16×16，`(0.0022, 0.0016)`），在 `updateDynamic(time)` 中按时间取模滚动；`lampPoolTex` + `MeshBasicMaterial(AdditiveBlending, opacity 0.5)` 合并为 `LampPools` 单网格（每盏路灯下 8.6×5.8m 暖色光斑，y+0.06）；`chevronTex` 合并为 `CurveChevrons` 单网格（1.7×0.85m，`MeshStandardMaterial` + 自发光 0.22，`DoubleSide`，镜像靠 `dummy.scale.x = -1`）。
- 注意：`PieceSpec.turn` 可选，计算曲率符号前用 `?? 0`。

### 11.5 音频图（Sfx.ts）

```
引擎三振荡器 ─┐
风噪(loop noise→LP) ─┼→ 各自 Gain → master(0.9) → DynamicsCompressor(-14dB, ratio 5) → destination
胎噪(loop noise→BP) ─┤
事件音效(osc/noise 一次性节点) ─┤
背景音乐(每步 osc/noise 节点 → musicGain 0.2 基准) ─┘
```
- 换挡公式：`gearPos = ratio × 5`，`gear = min(4, floor(gearPos))`，`within = gearPos - gear`，`rpm = gear===0 ? 0.12 + 0.88×within : 0.36 + 0.64×within`；`freq = 44 + rpm×108 + throttle×9`；滤波 `420 + rpm×1500 + throttle×420`；音量 `(throttle ? 0.085 : 0.045) + ratio×0.045`。
- 音乐调度：`setInterval 90ms`；`nextTime < currentTime + 0.24` 时排音符；暂停 / 切后台恢复时若 `nextTime` 落后超过 0.05s 则重置到当前时间，避免一次性补播；`setPaused(false)` 时 `musicNextTime = currentTime + 0.1`。
- 兼容性：`status()` 在原有 `enabled/state` 基础上新增 `music: boolean`；`unlock()` 仍只在首次用户手势创建 `AudioContext`；上下文创建失败回退静音运行。

### 11.6 体积与验证

- `game.js` 720,752 字节（gzip 187.24 kB，较阶段 5 684,791 字节增加约 36 kB，全部为新增模型 / 特效 / 音频代码，无新资源文件）；`index.html` 28,041 字节。
- 自动化：`verify-stage4.mjs` 44/44（新增 F1 漂移速度线+烟雾+高亮+暗角、F2 护栏火花、F3 金币闪光、F4 音频 running/音乐开→暂停关→恢复开 + 诊断「特效」行、F5 画质联动 68 vs 28 条速度线）；`verify-stage3.mjs` 29/29（版本 0.6.0；T06 改为轮询等待诊断刷新）；`verify-h5-stage6.mjs` 12/12。
