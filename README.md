# ExtremeRush《极速狂飙：极限赛道》

单人 3D 赛车闯关游戏（Android 首发）。开发方式：HBuilderX + uni-app Vue 3（外壳）+ Three.js（独立本地 3D 引擎页面）。

- 项目目录：`D:\ExtremeRush`
- DCloud AppID：`__UNI__1E11F29`
- 当前阶段：**阶段 5 车库成长与难度强化**（金币 / 车辆购买 / 4 项升级 / 闯关解锁；第 2、3 关取消护栏可坠落，巨锤改为击飞坠落，第 4 关车流改为顶住前车必须变道；引擎阶段 5 自动化 **39/39 PASS**、阶段 3 回归 **29/29 PASS**、uni-app 外壳 H5 **12/12 PASS**；**阶段 5 以及阶段 3/4 遗留的 Android 真机验证待用户实测**，清单 `docs/ANDROID_TEST_GUIDE_STAGE5.md`）
- 引擎版本锁定：`three@0.188.0`（r188）、`vite@8.4.6`、`typescript@5.9.3`

## 当前进度

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| 0 | 环境与项目审计 | 完成（ER-000） |
| 1 | 最小 3D 技术验证 | 完成：桌面 / H5 / 编译打包 PASS；Android 真机 WebGL 2 实测通过（ER-001 / ER-001b） |
| 2 | 基础赛车原型（赛车 / 赛道 / 物理 / 双视角 / 触屏控制） | 完成：自动化 32/32 PASS；**Android 真机回归通过**（61–72 FPS，触屏 / 双视角 / 冲线 / 重置正常；ER-002 / ER-003 / ER-003b） |
| 3 | 游戏基础系统（主菜单 / 暂停菜单 / 结算 / 音效 / 设置 / 流程状态机） | 代码、构建与桌面自动化验证完成（ER-004 / ER-004b）；**Android 真机回归待用户实测**（清单 `docs/ANDROID_TEST_GUIDE_STAGE3.md`） |
| 4 | 四种玩法（A 特技飞车 / B 障碍挑战 / C 公路竞速 / D 物理挑战） | 完成：5 关全部可玩，桌面自动化 34/34 PASS、H5 外壳 7/7 PASS（ER-005 / ER-005b / ER-005c）；**Android 真机验证待用户实测**（清单 `docs/ANDROID_TEST_GUIDE_STAGE4.md`） |
| 5 | 车库成长（金币消费 / 车辆购买 / 升级 / 关卡解锁）+ 关卡难度强化（无护栏坠落 / 巨锤击飞 / 车流顶车） | 完成：引擎自动化 **39/39 PASS**、阶段 3 回归 **29/29 PASS**、H5 外壳 **12/12 PASS**（ER-006 / ER-006b）；**Android 真机验证待用户实测**（清单 `docs/ANDROID_TEST_GUIDE_STAGE5.md`） |

详细记录见 `docs/DEVELOPMENT_LOG.md`，测试结果见 `docs/TEST_REPORT.md`，审计见 `docs/STAGE0_AUDIT.md`，真机验证清单见 **`docs/ANDROID_TEST_GUIDE_STAGE5.md`**（阶段 4 / 3 / 2 留档：`docs/ANDROID_TEST_GUIDE_STAGE4.md`、`STAGE3`、`STAGE2`）。

## 阶段 5 新增内容（车库成长 + 难度强化）

### 车库成长（`common/progress.js` + `pages/garage/garage.vue`）

- **进度**：`er_progress` = `{ coins, cars[], car, upg: { 车辆id: [引擎, 极速, 操控, 制动] }, cleared: { 关卡id: { rank, time, clears } } }`；读入时逐项校验（非法值回退默认），不会因脏数据崩溃。
- **金币来源**：赛道收集（成功冲线才计入：第 1 关 12 枚 / 第 2 关 28 枚 / 第 3 关 18 枚 / 第 4 关 18 枚 / 第 5 关 15 枚）+ 通关评级奖励（S 150 / A 90 / B 50 / C 20，首次达到某评级发放，评级提升补差额）。失败（超时 / 跌落过多）不计任何金币，防刷。
- **结算入账**：引擎 `result` 消息新增 `resultId / newRecord / coins / coinTotal / falls / reason`；`game.vue` 按 `resultId` 去重（实例级 + 模块级），H5 端消息监听为模块级单例（修复旧游戏页实例残留监听导致同一结算重复入账的问题）。
- **车辆**（`game-engine/src/vehicle/Vehicles.ts` 与 `common/progress.js` 公式镜像）：

| 车辆 | 类型 | 极速 (m/s → km/h) | 加速 | 刹车 | 横向抓地 | 价格 |
| --- | --- | --- | --- | --- | --- | --- |
| 疾风 GT `starter` | 均衡 | 56 → 202 | 15.5 | 32 | 18.0 | 初始拥有 |
| 赤焰 SR `speedster` | 极速 | 62 → 223 | 13.8 | 29 | 15.5 | 300 |
| 苍蓝 RS `grip` | 操控 | 52 → 187 | 17.0 | 36 | 22.5 | 300 |

- **升级**（每项 0–5 级，每级价格递增 60 / 100 / 150 / 220 / 320）：引擎 加速 +7%/级、极速 极速 +2.5%/级、操控 抓地 +6%/级且高速转向衰减 -3.5%/级、制动 刹车 +7%/级。
- **闯关解锁**：第 1 关默认开放；第 N 关需已通关第 N-1 关（成功冲线记入 `cleared`）。关卡页锁定卡片显示「未解锁 · 通关「上一关名」」，点击不进入。
- **页面**：主菜单显示金币 / 当前赛车 / 车库改装入口；关卡页显示金币、各关最佳与评级徽章；车库页可买车、切换出战车、升级四项；`game.vue` 把当前车与升级等级拼进 web-view query（`car=<id>&upg=a,b,c,d`），引擎按公式生成实际车辆参数；诊断面板新增「赛车」行与 `vehicle` 诊断字段。

### 关卡难度强化（按用户要求）

| 关卡 | 修改 |
| --- | --- |
| 2 云端回环 | 除 360° 螺旋环塔保留**内侧导向护栏**（外侧开放，速度过快会被甩出）外，全段 `guard:'none'`：冲出路面边缘立即失去支撑坠落（回检查点 / 计跌落）；新增 12 枚沿途金币（总 28 枚不变） |
| 3 钢构回廊 | 全部路段取消护栏（`guard:'none'`）；**旋转巨锤改为击飞**：命中后沿锤头切向施加 24 m/s 世界方向冲量（横向分量不足 0.85 时强制朝车所在一侧）、速度 ×0.85、提示「被旋转巨锤击飞！」，被扫中会横飞摔出无护栏路面；跌落上限 3 次；新增 18 枚金币 |
| 4 山海长路 | 车流由「×0.55 + 横推 1.1m」改为**顶车阻挡**：同车道（|d-lane|<1.9m）追上前车即被压在前车后 4.35m 处，速度被限制为前车速度，不能穿过也不能骑线挤过，必须转向变道才能脱离并超车；提示「顶住前车！变道超车」；可倒车脱离；新增 18 枚金币（路肩 ±6.9 与中线交替） |
| 1 海景直道 | 保持双侧护栏；新增 12 枚金币（路面与两侧交替） |
| 5 峡谷试炼 | 保持原有陡坡 / 窄桥 / 跳台；新增 15 枚金币 |

## 阶段 4 已有内容（四种玩法，5 关全开）

所有关卡共用同一套街机物理、摄像机、输入与关卡流程；阶段 4 起差异全部来自数据配置（`levelSpecs.ts` + `Levels.ts`），`RacingScene` 不含按关卡的分支；阶段 5 起车辆参数由「车辆库 + 升级等级」统一生成（`Vehicles.ts` 的 `buildVehicleSpec`，默认 `starter` 0 级即原 `DEFAULT_SPEC`），所有关卡通用同一套公式，只有车身颜色与参数随所选车辆变化。

| 关卡 | 玩法 | 赛道与机制 | 时限 / 跌落上限 | 评级 S / A / B |
| --- | --- | --- | --- | --- |
| 1 海景直道 | 基础驾驶 | 高架海岸直道（与阶段 2/3 同几何），熟悉操作与双视角 | 55s / 5 | 22 / 26 / 33 |
| 2 云端回环 | A 特技飞车 | 高空悬浮赛道（y=60）；爬升弯道 → 跳台飞越 32m 缺口 → 360° 螺旋环塔（半径约 73m、上升 22m，仅内侧导向护栏）→ 第二座跳台（28m 缺口）→ 终点；28 枚金币（含空中金币）；各检查点至下一跳台均有 160m 直道助跑；**阶段 5：除环塔内侧外全段无护栏，冲出边缘即坠落** | 75s / 5 | 43 / 52 / 66 |
| 3 钢构回廊 | B 障碍挑战 | 旋转巨锤 ×5（**阶段 5：命中击飞，可被甩出无护栏边缘**）、横向移动挡板 ×8、两段断裂道路、移动平台（会被带着走，站出去就坠落）；**阶段 5：全段无护栏**；18 枚金币 | 45s / 3 | 19 / 23 / 30 |
| 4 山海长路 | C 公路竞速 | 城市高速 → 盘山弯道 → 沿海公路；14 辆同向车流（**阶段 5：追尾即被前车顶住、速度受限，必须变道超车**）；高速「刹车 + 转向」漂移；18 枚金币 | 70s / 5 | 42 / 50 / 62 |
| 5 峡谷试炼 | D 物理挑战 | 0.30 陡坡（上坡掉速 / 下坡加速）、平衡桥与窄桥（无护栏）、跳台与坡道冲刺（桥后 160m 助跑，ER-005c）、路障桶 ×5；15 枚金币 | 58s / 4 | 25 / 30 / 38 |

- **赛道模型**：弧长 `s` + 横向偏移 `d` 的赛道坐标，赛道段支持直道 / 定曲率弯道 / 线性升降 / 变宽 / 缺口 / 断裂路面 / 移动平台 / 单双侧护栏；同一份数据同时驱动物理查询与程序化渲染。
- **物理扩展（仍无物理引擎）**：坡度重力、下坡贴地、跳台按坡度起飞、腾空与落地、移动平台带动、护栏钳制 + 导向（贴护栏时车头被带回赛道切线）、漂移（抓地 ×1.5、温和手刹减速）、**倒车**（停稳后继续按住「刹车 / 倒车」或 `S`，限速约 32 km/h，倒车中转向自然反向，踩油门先刹停再前进）。
- **交互实体**：金币（InstancedMesh、拾取音效、HUD 计数、结算金币行、`result` 消息带金币；阶段 5 起 5 关均有金币）、旋转巨锤（**阶段 5：击飞冲量**）、移动挡板（顶回 2m、×0.35）、路障桶（×0.55）、车流（**阶段 5：顶住前车阻挡，变道才能超车**）；视觉与判定使用同一套时间公式。
- **检查点 / 终点**：改为落地判定（`s >= 目标 && grounded`）；跌落阈值按关卡 `fallY`。
- **诊断与调试**：`?debug=1` 暴露 `window.__ER_DEBUG__{ teleport(s,d,speedKmh), forceFinish(), probe(s,d), snapshot() }`；诊断 JSON 新增 `race.kind/coins/coinTotal`、`track`、`entities`；计时条内金币计数 `#coin-hud`。
- **外壳**：关卡页 5 张卡片全部可玩（基础驾驶 + 四种玩法），`game.vue` 关卡映射 1–5。

## 阶段 3 已有内容（游戏基础系统，仍有效）

- **主菜单 / 关卡入口 / 设置**：`pages/index`、`pages/levels`、`pages/settings`；音效开 / 关、画质 高 / 中 / 低，保存在 `er_settings`，进入游戏页时拼进 `web-view` query。
- **流程状态机**：`countdown（3-2-1-GO）→ racing → finished | failed`；倒计时冻结、比赛计时、检查点分段、冲线评级、超时判负、跌落上限判负；结算冻结，统一由 `restart()` 清零。
- **暂停菜单 / 结算界面**：继续 / 重新开始 / 返回主菜单；评级徽章、用时、最佳纪录与新纪录、检查点、跌落、金币（有金币的关卡）、分段用时。
- **音效**：Web Audio 程序化合成（引擎声、撞墙、检查点、冲线、失败、倒计时、UI、金币），零音频文件。
- **宿主通信**：进游戏 = `web-view` query（`level / sound / quality`）；出引擎 = `uni.postMessage`（`exit` / `result`）。App 端页面在 `window.uni` 缺失时本地加载 `vendor/uni.webview.js`（官方 uni-app JSSDK 1.5.8，Apache-2.0）经 `plus.webview` 通道发出；SDK 未生效时用 `plus.webview.currentWebview().close()` 兜底；H5 / 普通 iframe 用 `window.parent.postMessage({er:true,...})`，`game.vue` 在 `#ifdef H5` 下监听 `window.message`。诊断面板「宿主」行实时显示通道状态（`uni 通道 ✓` / `H5 iframe 通道 ✓` / `App web-view（uni SDK 未生效，走关闭兜底）` / `未见 uni 注入`）。

## 阶段 2 基础原型内容（仍有效）

- **场景**：横屏 3D 驾驶视角、两侧护栏、路灯、起终点龙门、检查点拱门、天空与雾（阶段 4 起按关卡切换 5 套区域主题与 4 套天空）。
- **赛车**：原创程序化 GT 跑车（挤出车身 + 倒角、四轮、尾翼、头灯 / 刹车灯、驾驶舱内饰与方向盘），车漆金属清漆材质；随坡度 / 腾空俯仰。**占位模型，阶段 6 换正式美术**。
- **驾驶**：油门（极速约 200 km/h）、刹车（停稳后继续按住即为倒车，限速约 32 km/h）、滑行减速、速度相关转向、护栏限位减速、跌落检测与回检查点、漂移。
- **视角**：第三人称追尾（平滑跟随、速度 FOV 拉伸）与第一人称驾驶舱，`C` 或「视角」按钮切换，不重置车辆。
- **触屏**：左下 ◀ ▶ 转向、右下 刹车 / 倒车 / 油门、右上 视角 / 重置 / 暂停；顶部计时器（含金币）与进度条、状态胶囊（点击展开诊断面板）、底部速度表。
- **键盘（调试）**：`W/↑` 油门、`S/↓` 刹车（停稳后继续按住倒车）、`A/D` 或 `←/→` 转向、`C` 视角、`R` 重置、`ESC` 暂停。
- **安全细节**：多点触控独立跟踪、按钮指针捕获防卡键、页面失焦 / 切后台自动清空持续输入并暂停。

## 目录结构

```
ExtremeRush/
├── App.vue / main.js / index.html / manifest.json / pages.json   uni-app 外壳
├── common/progress.js 阶段 5 进度 / 车库数据（金币、车辆、升级、通关记录、解锁与结算入账公式，与引擎公式镜像）
├── pages/
│   ├── index/         主菜单（开始游戏 / 车库改装 / 设置 / 金币与当前赛车 / 最佳纪录）
│   ├── levels/        关卡入口（5 关，闯关解锁：锁定卡片不可进入；显示金币、最佳与评级徽章）
│   ├── garage/        车库（3 辆车购买与切换、4 项升级 0–5 级、金币消费）
│   ├── settings/      设置（音效 / 画质）
│   └── game/          web-view 容器，拼 query（level/sound/quality/car/upg）加载 /hybrid/html/game/index.html
├── hybrid/html/game/  3D 引擎构建产物（APK 运行必需，已提交 Git）
│   ├── index.html     页面 + DOM HUD / 金币计数 / 暂停菜单 / 结算面板 / 倒计时 + 触屏按钮 + 兜底错误提示
│   ├── assets/game.js IIFE 单文件（含 Three.js r188）
│   └── vendor/uni.webview.js  官方 uni-app JSSDK 1.5.8（App 端 postMessage 通道）
├── docs/licenses/     第三方许可证全文（Apache-2.0.txt 等）
├── game-engine/       Three.js 引擎源码（TypeScript + Vite，npm 管理）
│   └── src/
│       ├── main.ts              启动入口（query 解析 → WebGL2 检测 → 初始化 → 诊断 / 调试钩子）
│       ├── core/                渲染器生命周期、诊断、程序化贴图（沥青 / 天空主题 / 桥板 / 警示条…）、设置与画质档位、宿主消息桥
│       ├── audio/               Sfx：Web Audio 程序化音效（含金币）
│       ├── vehicle/             车辆物理（街机式 + 坡度 / 跳台 / 漂移 / 护栏导向 / 击退冲量）+ 车辆数据与升级公式（Vehicles.ts）+ 程序化赛车模型（车漆可参数化）
│       ├── track/               TrackModel 赛道数学模型、levelSpecs 5 关数据、Entities 交互实体、Track 程序化渲染
│       ├── camera/              第三人称追尾 + 第一人称驾驶舱
│       ├── input/               统一输入层（键盘 + 触屏共用）
│       ├── ui/                  HUD 控制、倒计时、暂停菜单、结算面板、触屏按钮绑定
│       └── gameplay/            Levels 关卡配置；RacingScene 流程状态机、实体命中与每帧更新
├── docs/              设计、架构、测试报告、版权清单、真机验证清单、证据截图
└── unpackage/         构建中间产物与 APK（不提交 Git）
```

## 立即运行（HBuilderX）

1. 打开 HBuilderX → **文件 → 导入 → 从本地目录导入** → 选择 `D:\ExtremeRush`。
2. 浏览器查看外壳：**运行 → 运行到浏览器 → Chrome**（主菜单 → 开始游戏 → 任选关卡；键盘 WASD 操控，C 切视角，ESC 暂停）。
3. 真机查看：**运行 → 运行到手机或模拟器 → 运行到 Android App 基座**（手机需开启 USB 调试并连接电脑，横屏游玩，使用触屏按钮）。
4. 真机验证项与回填模板见 **`docs/ANDROID_TEST_GUIDE_STAGE5.md`**（阶段 4 清单留档 `docs/ANDROID_TEST_GUIDE_STAGE4.md`）。

## 调试参数（引擎页 `hybrid/html/game/index.html`）

| 参数 | 说明 |
| --- | --- |
| `level=<id>` 或 `level=<1..5>` | 关卡：`coast-straight` / `stunt-skyway` / `obstacle-foundry` / `highway-riviera` / `physics-canyon`（默认第 1 关） |
| `sound=0\|1` | 音效开关（默认开） |
| `quality=high\|medium\|low` | 画质档位（默认 high，非法值回退 high） |
| `car=<id>&upg=a,b,c,d` | 阶段 5：出战车辆（`starter` / `speedster` / `grip`，非法回退 `starter`）与四项升级等级（0–5，超界钳制）；正常游玩由游戏页按车库进度自动拼接 |
| `notraffic=1` | 调试：移除公路关车流（仅用于 C3 护栏测试，正常游玩不要带） |
| `spawn=final` | 调试：从最后一个检查点出发（仅用于验证终点 / 结算逻辑） |
| `timeLimit=秒` | 调试：覆盖关卡时限（仅用于验证超时判负） |
| `debug=1` | 调试：暴露 `window.__ER_DEBUG__{ teleport(s,d,speedKmh), forceFinish(), probe(s,d), snapshot() }`（自动化测试用） |

> 正常游玩时 `level / sound / quality / car / upg` 由游戏页根据设置与车库进度自动拼接，无需手写。

## 修改 3D 引擎后重新构建

```bash
cd /d/ExtremeRush/game-engine
npm install          # 仅首次
npm run typecheck    # TypeScript 类型检查
npm run build        # 输出到 ../hybrid/html/game
```

> 手机上运行的是 `hybrid/html/game/` 里的构建产物；改了 `game-engine/src` 后必须先 `npm run build`，再在 HBuilderX 中运行或云打包。外壳（`pages/`）改动用 HBuilderX `publish web` / `publish app-android --type appResource` 重新导出。

## 技术要点（详见 docs/TECH_ARCHITECTURE.md 第 9 节）

- **本地页面路径**：按 uni-app 官方文档，App 端本地网页放 `hybrid/html/`，页面用 `<web-view src="/hybrid/html/game/index.html?...">` 加载。
- **经典脚本输出**：引擎构建为 IIFE 单文件 `assets/game.js`，不使用 ES Module，避免 `file://` 下 module 脚本被 CORS 拦截。
- **零外部资源文件**：所有贴图（路面、护栏、横幅、天空主题、桥板、警示条、环境反射）均在运行时用 Canvas 2D 程序化生成；所有音效由 Web Audio 实时合成；不读任何图片 / JSON / 音频文件，不依赖 CDN。
- **数据驱动关卡**：`TrackSpec` 描述几何与实体；`TrackModel` 解析积分 + 2m 采样 + 局部窗口查询；`Track` 与 `Entities` 共用同一数据；新增关卡只需写配置。
- **失败提示 / 资源释放**：脚本缺失、WebGL 2 不可用、初始化异常、8 秒超时均有中文错误面板；`GameApp.dispose()` 清理 rAF、输入、音频、几何 / 材质 / 贴图并 `forceContextLoss`。
- **性能参考**：阶段 2 真机 61–72 FPS（骁龙机型）、阶段 1 真机 120 FPS（Adreno 840）；阶段 4 新增装饰 / 实体尚未在真机测帧率，不宣称达标。

## 第三方组件与许可

| 组件 | 版本 | 许可 | 是否进入 APK |
| --- | --- | --- | --- |
| three（含 `examples/jsm/utils/BufferGeometryUtils`） | 0.188.0 | MIT | 是（`assets/game.js`） |
| vite / @types/three | 8.4.6 / 0.188.0 | MIT | 否（仅开发期） |
| typescript | 5.9.3 | Apache-2.0 | 否（仅开发期） |
| uni.webview.js（uni-app JSSDK） | 1.5.8 | Apache-2.0（DCloud） | 是（`hybrid/html/game/vendor/uni.webview.js`，未经 CDN） |
| HBuilderX / uni-app | 4.87 | DCloud 官方协议 | 运行框架 |

阶段 4 / 阶段 5 均未新增任何 npm 依赖（`package.json` 未变），未引入物理引擎；ER-005c 新增的 `uni.webview.js` 为官方 Apache-2.0 本地脚本文件（非 npm）。完整清单见 `docs/THIRD_PARTY_NOTICES.md`（许可证全文 `docs/licenses/Apache-2.0.txt`）；全部美术、音效与文字素材为项目原创 / 程序化生成（阶段 5 车漆仅按车辆切换颜色参数，无新增素材文件），见 `docs/ASSET_LICENSES.md`。未使用任何商业游戏素材、未接入广告 SDK、未引用 CDN。

## 注意事项

- 本机 C 盘空间紧张（约 9GB），依赖与构建请保持在 D 盘；不要把 npm 缓存或 SDK 安装到 C 盘。
- 云打包公共测试证书已不可用，请使用「云端证书」或后续配置自有证书（阶段 7 处理正式签名）。
- 本仓库使用 Git 管理，每个阶段完成后提交（ER-000、ER-001、ER-002、ER-003、ER-004、ER-005…），回滚方法见 `docs/TEST_REPORT.md`。
- 阶段 4（ER-005 / ER-005b / ER-005c）与阶段 5（ER-006 / ER-006b）的代码与文档已提交。请用户真机按 `docs/ANDROID_TEST_GUIDE_STAGE5.md` 回传结果（重点：车库买车 / 升级 / 金币是否入账、关卡解锁是否生效、第 2/3 关无护栏坠出边缘、第 3 关巨锤击飞、第 4 关顶住前车与变道超车；以及阶段 4 遗留的返回主菜单 / `result` 回传 / 倒车）后，再进入阶段 6 视觉音效完善。
