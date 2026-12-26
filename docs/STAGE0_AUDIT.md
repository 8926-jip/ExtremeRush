# 阶段 0 环境与项目审计报告（ER-000）

- 审计时间：2026-12-26
- 审计执行：WorkBuddy（AI 技术负责人）
- 项目目录：`D:\ExtremeRush`

---

## 1. 环境审计结果

| 项目 | 实测结果 | 说明 |
| --- | --- | --- |
| 操作系统 | Windows 10 家庭中文版 10.0.19045 | 符合任务书 |
| 内存 | 约 15.4 GB（16GB 物理内存） | 符合任务书 |
| 显卡 | NVIDIA GeForce GTX 1650（驱动 27.21.14.5749） | 符合任务书；另有虚拟显示适配器（ToDesk/Oray/MuMu） |
| 磁盘可用 | C: 9.3 GB / D: 101.1 GB / E: 34.7 GB | **C 盘偏紧**，项目在 D 盘（充足），npm 缓存不要放 C 盘大依赖 |
| HBuilderX | **已安装**：`E:\youlanqidown\HBuilderX.4.87.2025121004\HBuilderX\HBuilderX.exe`（版本 4.87） | 当前有 HBuilderX 进程在运行 |
| HBuilderX 插件 | 已装 `uniapp-cli-vite`、`uniapp-runextension`、`uniapp-uts-v1`、`launcher-tools`、`app-safe-pack` | 具备 Vue3 编译、真机运行、云打包的基础插件 |
| Node.js | v22.23.4（`C:\Users\34521\.workbuddy\binaries\node\versions\22.23.4-6\node.exe`） | 满足 Vite 8 要求（>=22.12） |
| npm | 10.9.9，registry 为 `https://registry.npmmirror.com` | 可正常查询/下载包 |
| Git | 2.55.0.windows.3（`D:\git\Git\cmd\git.exe`） | 已初始化仓库 |
| Android SDK / Android Studio | **未安装** | 只能走 HBuilderX 真机运行 / 云打包，不能走离线打包 |
| adb | 存在：`E:\youlanqidown\HBuilderX.4.87.2025121004\HBuilderX\plugins\launcher-tools\tools\adbs\adb.exe`（1.0.41 / 35.0.2） | 不在系统 PATH |
| Android 设备 | **`adb devices` 为空：当前没有连接任何 Android 真机** | 真机验证 BLOCKED |
| MuMu 模拟器 | 仅后台远程服务进程在跑，模拟器本体/监听端口未运行 | 即便启动也只是模拟器，不能替代真机 WebView |
| 桌面浏览器 | Chrome（`C:\Program Files\Google\Chrome\Application\chrome.exe`）、Edge | 用于阶段 1 桌面端验证 |

## 2. 项目结构审计结果

- `D:\ExtremeRush` 在本次操作前**是空目录**（仅有 `.` 和 `..`），不存在任何已有代码、配置或旧版本。
- 结论：无需覆盖/迁移；本目录即项目根目录，从零建立 uni-app Vue 3 工程与 Three.js 引擎子工程。
- 已初始化 Git 仓库（默认分支 `master`）。

## 3. 开发路径结论

1. **uni-app 外壳**：HBuilderX 标准 Vue3 项目（非 CLI 模式，HBuilderX 可直接打开运行 / 云打包），负责首页、后续的车库/关卡/设置等原生页面。
2. **3D 游戏页面**：独立子工程 `game-engine/`（TypeScript + Vite + Three.js 固定版本 npm 依赖），`npm run build` 输出到 `hybrid/html/game/`，由 uni-app 的 `<web-view src="/hybrid/html/game/index.html">` 加载。依据 uni-app 官方文档：App 端本地网页及 js/css 等资源必须放 `项目根目录/hybrid/html` 或 `static` 下（已核对官方 web-view 文档）。
3. **构建产物形态**：**经典脚本（IIFE）而非 ES Module**。原因：Android WebView 以 `file://` 加载本地页面时，`<script type="module" src="...">` 会因 origin 为 null 被 CORS 拦截，vite 默认输出恰是 module 形式。因此构建为自包含 IIFE（`assets/game.js`）+ 手写静态 `index.html`，相对路径引用。
4. **本地资源读取**：贴图用 `TextureLoader`（底层 `<img>`，`file://` 下可用）；JSON 等需要 `fetch/XHR` 的资源在 `file://` 下会被拦截，因此关卡配置等一律随 JS 打包，不依赖运行时 fetch；后续模型文件需内联或走 data URI/JS 包装。阶段 1 会实测两种情况并记录。
5. **Android 验证路径**：HBuilderX → 运行到 Android App 基座（需连接真机并登录 DCloud 账号）→ 见阶段 1 交付的《真机验证操作清单》。当前无设备连接，该部分只能标 BLOCKED。

## 4. 技术风险清单

| 编号 | 风险 | 影响 | 应对 |
| --- | --- | --- | --- |
| R1 | 当前无 Android 真机连接、无 Android SDK | 真机运行 / APK 打包本轮无法验证 | 交付精确的 HBuilderX 手动步骤；待用户连接真机后补测 |
| R2 | 云打包需要 DCloud 账号登录 + AppID | 无法自动化完成 APK 构建 | manifest.json 预留空 appid，由用户在 HBuilderX 申请；阶段 7 执行 |
| R3 | `file://` 下 ES Module 脚本被 CORS 拦截 | vite 默认输出在本地 web-view 可能白屏 | 构建为 IIFE 经典脚本（已定方案）；阶段 1 用 file:// 实测 |
| R4 | `file://` 下 fetch/XHR 读取本地 JSON/模型被拦截 | GLTFLoader 等无法直接加载本地模型文件 | 配置随 JS 打包；模型内联/转换为 JS 模块；阶段 1 实测记录 |
| R5 | 旧版 Android WebView 不支持 WebGL 2 | 游戏无法初始化 | 启动时检测并给出明确失败提示；引导升级 Android System WebView |
| R6 | 虚拟显示适配器（ToDesk/Oray/MuMu）可能干扰 WebGL 设备选择 | 桌面端测试结果与真机不一致 | 只在桌面端验证逻辑，不用桌面 FPS 宣称真机性能 |
| R7 | C 盘仅剩约 9.3 GB | npm 缓存/临时文件可能撑爆 C 盘 | 项目与依赖在 D 盘；不再向 C 盘安装大体积 SDK |
| R8 | uni-app 编译器可能处理/压缩 hybrid 目录 | 构建产物被二次处理导致路径异常 | hybrid 目录只放最终产物；打包后用真机与 H5 两端核对资源 200/可读 |
| R9 | 横屏下刘海/挖孔/导航栏遮挡 HUD | 触控按钮或信息被裁切 | 阶段 1 页面使用安全区变量预留；真机验证后调整 |
| R10 | web-view 本地页面与 Vue 通信需 `uni.webview.js` | 阶段 3 起需要页面↔引擎消息通道 | 阶段 3 引入官方 `uni.webview.1.5.8.js` 到本地 hybrid 目录（不使用 CDN） |

## 5. 后续执行计划（阶段 1，本轮同步执行）

1. 创建 uni-app Vue3 外壳：`manifest.json`、`pages.json`、`main.js`、`App.vue`、`index.html`、`pages/index/index.vue`、`pages/game/game.vue`。
2. 创建 `game-engine/`：固定 `three@0.188.0`、`vite@8.4.6`、`typescript@5.9.x`；不引入其他运行时依赖。
3. 实现最小 3D 验证场景：WebGL2 检测、Three.js 初始化、旋转测试立方体、FPS 显示、WebGL/渲染器信息、加载失败提示、本地贴图与本地 JSON 加载验证。
4. `npm run build` 输出到 `hybrid/html/game/`，检查产物路径与脚本形态。
5. 用本机 Chrome（headless）分别以 `http://` 和 `file://` 加载构建产物，截图 + 读取 HUD 诊断结果。
6. 写测试报告（PASS / BLOCKED 如实标注）、更新版权清单、Git 提交 ER-000 / ER-001。
7. 给出用户在 HBuilderX 中导入运行、连接真机验证、云打包的具体菜单操作步骤。
