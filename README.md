# ExtremeRush《极速狂飙：极限赛道》

单人 3D 赛车闯关游戏（Android 首发）。开发方式：HBuilderX + uni-app Vue 3（外壳）+ Three.js（独立本地 3D 引擎页面）。

- 项目目录：`D:\ExtremeRush`
- DCloud AppID：`__UNI__1E11F29`
- 当前阶段：**阶段 3 游戏基础系统**（引擎主流程桌面自动化 29/29 PASS，uni-app 外壳 H5 6/6 PASS；**阶段 3 Android 真机验证待用户实测**）
- 引擎版本锁定：`three@0.188.0`（r188）、`vite@8.4.6`、`typescript@5.9.3`

## 当前进度

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| 0 | 环境与项目审计 | 完成（ER-000） |
| 1 | 最小 3D 技术验证 | 完成：桌面 / H5 / 编译打包 PASS；Android 真机 WebGL 2 实测通过（ER-001 / ER-001b） |
| 2 | 基础赛车原型（赛车 / 赛道 / 物理 / 双视角 / 触屏控制） | 完成：自动化 32/32 PASS；**Android 真机回归通过**（61–72 FPS，触屏 / 双视角 / 冲线 / 重置正常；ER-002 / ER-003 / ER-003b） |
| 3 | 游戏基础系统（主菜单 / 暂停菜单 / 结算 / 音效 / 设置 / 流程状态机） | 代码、构建与桌面自动化验证完成（ER-004 / ER-004b）；**Android 真机回归待用户实测** |
| 4 | 四种玩法（A 特技飞车 / B 障碍挑战 / C 公路竞速 / D 物理挑战） | 未开始（需阶段 3 真机确认后启动） |

详细记录见 `docs/DEVELOPMENT_LOG.md`，测试结果见 `docs/TEST_REPORT.md`，审计见 `docs/STAGE0_AUDIT.md`，真机验证清单见 **`docs/ANDROID_TEST_GUIDE_STAGE3.md`**（阶段 2 留档：`docs/ANDROID_TEST_GUIDE_STAGE2.md`）。

## 阶段 3 新增内容（游戏基础系统）

- **主菜单**（`pages/index/index.vue`）：开始游戏 / 设置 / 海景直道最佳纪录（读取 `uni` storage `er_best_coast-straight`）。
- **关卡入口**（`pages/levels/levels.vue`）：「海景直道」可玩卡片（带最佳成绩）；A 特技飞车 / B 障碍挑战 / C 公路竞速 / D 物理挑战为阶段 4 占位卡片。
- **游戏设置**（`pages/settings/settings.vue`）：音效 开 / 关、画质 高 / 中 / 低（高：像素比上限 2 + 1024 阴影；中：1.5 + 512 阴影；低：1 + 关闭阴影）；保存到 `er_settings`，进入游戏页时拼进 `web-view` query。
- **流程状态机**（`RacingScene`）：`countdown（3-2-1-GO）→ racing → finished | failed`；倒计时期间车辆冻结、输入无效；比赛计时、检查点分段计时、冲线评级（S / A / B / C）；失败条件：超时（默认 120s）或跌落达到上限（5 次）；结算后冻结，统一由 `restart()` 清零。
- **暂停菜单**：继续游戏 / 重新开始 / 返回主菜单，显示当前用时与检查点进度；暂停冻结物理与计时。
- **结算界面**：评级徽章、用时、最佳纪录与新纪录标记、检查点、跌落次数、各检查点分段用时；成功 / 失败共用；按钮「再来一次 / 返回主菜单」。
- **音效**（`src/audio/Sfx.ts`）：Web Audio 程序化合成，零音频文件——引擎声（双振荡器 + 低通，随速度变调）、撞墙噪声、检查点提示、冲线琶音、失败滑音、倒计时提示、UI 点击；首次触屏 / 按键解锁音频。
- **宿主通信**：进游戏 = `web-view` query（`level / sound / quality`）；出引擎 = `uni.postMessage`（`exit` 返回主菜单、`result` 回传成绩写入最佳纪录），宿主未注入时以 iframe / `plus.webview` 兜底；诊断面板「宿主」行直接显示 uni 通道是否可用，「设置」行显示引擎实际收到的音效 / 画质 / 关卡。
- **修复阶段 2 真机暴露的问题**：冲线后重置导致「已冲线」残留且无法再次冲线（状态机 + 结算冻结 + 重开清零）；已通过检查点拱门荧光绿过亮（自发光 1.5 → 0.38，深绿）。

## 阶段 2 基础原型内容（仍有效）

- **场景**：横屏 3D 驾驶视角，高架海景直道（4 车道，约 940m），两侧护栏、路灯、起点 / 终点龙门、4 个检查点拱门、海面与远岛、黄昏天空与雾。
- **赛车**：原创程序化 GT 跑车（挤出车身 + 倒角、四轮、尾翼、头灯 / 刹车灯、驾驶舱内饰与方向盘），车漆金属清漆材质。**占位模型，阶段 6 换正式美术**。
- **驾驶**：街机式控制——油门（极速约 200 km/h）、刹车、滑行减速、速度相关转向、护栏碰撞限位减速、冲出赛道尽头自由落体 + 跌落检测、重置回最近检查点。
- **视角**：第三人称追尾（平滑跟随、速度 FOV 拉伸）与第一人称驾驶舱（方向盘、仪表台、A 柱），`C` 或「视角」按钮切换，不重置车辆。
- **触屏**：左下 ◀ ▶ 转向、右下 刹车 / 油门、右上 视角 / 重置 / 暂停；顶部计时器与进度条、状态胶囊（点击展开诊断面板）、底部速度表。
- **键盘（调试）**：`W/↑` 油门、`S/↓` 刹车、`A/D` 或 `←/→` 转向、`C` 视角、`R` 重置、`ESC` 暂停。
- **安全细节**：多点触控独立跟踪、按钮指针捕获防卡键、页面失焦 / 切后台自动清空持续输入并暂停。

## 目录结构

```
ExtremeRush/
├── App.vue / main.js / index.html / manifest.json / pages.json   uni-app 外壳
├── pages/
│   ├── index/         主菜单（开始游戏 / 设置 / 最佳纪录）
│   ├── levels/        关卡入口（海景直道 + A/B/C/D 四种玩法占位）
│   ├── settings/      设置（音效 / 画质）
│   └── game/          web-view 容器，拼 query 加载 /hybrid/html/game/index.html
├── hybrid/html/game/  3D 引擎构建产物（APK 运行必需，已提交 Git）
│   ├── index.html     页面 + DOM HUD / 暂停菜单 / 结算面板 / 倒计时 + 触屏按钮 + 兜底错误提示
│   └── assets/game.js IIFE 单文件（含 Three.js r188）
├── game-engine/       Three.js 引擎源码（TypeScript + Vite，npm 管理）
│   └── src/
│       ├── main.ts              启动入口（query 解析 → WebGL2 检测 → 初始化 → 诊断）
│       ├── core/                渲染器生命周期、诊断、程序化贴图、设置与画质档位、宿主消息桥
│       ├── audio/               Sfx：Web Audio 程序化音效
│       ├── vehicle/             车辆物理（街机式）+ 程序化赛车模型
│       ├── track/               赛道几何、护栏、检查点与碰撞查询
│       ├── camera/              第三人称追尾 + 第一人称驾驶舱
│       ├── input/               统一输入层（键盘 + 触屏共用）
│       ├── ui/                  HUD 控制、倒计时、暂停菜单、结算面板、触屏按钮绑定
│       └── gameplay/            Levels 关卡配置；RacingScene 流程状态机与每帧更新
├── docs/              设计、架构、测试报告、版权清单、真机验证清单、证据截图
└── unpackage/         构建中间产物与 APK（不提交 Git）
```

## 立即运行（HBuilderX）

1. 打开 HBuilderX → **文件 → 导入 → 从本地目录导入** → 选择 `D:\ExtremeRush`。
2. 浏览器查看外壳：**运行 → 运行到浏览器 → Chrome**（主菜单 → 开始游戏 → 海景直道；键盘 WASD 操控，C 切视角，ESC 暂停）。
3. 真机查看：**运行 → 运行到手机或模拟器 → 运行到 Android App 基座**（手机需开启 USB 调试并连接电脑，横屏游玩，使用触屏按钮）。
4. 真机验证项与回填模板见 **`docs/ANDROID_TEST_GUIDE_STAGE3.md`**。

## 调试参数（引擎页 `hybrid/html/game/index.html`）

| 参数 | 说明 |
| --- | --- |
| `level=coast-straight` | 关卡 id（默认第 1 关） |
| `sound=0\|1` | 音效开关（默认开） |
| `quality=high\|medium\|low` | 画质档位（默认 high，非法值回退 high） |
| `spawn=final` | 调试：从最后一个检查点出发（仅用于验证终点 / 结算逻辑） |
| `timeLimit=秒` | 调试：覆盖关卡时限（仅用于验证超时判负） |

> 正常游玩时 `level / sound / quality` 由游戏页根据设置自动拼接，无需手写。

## 修改 3D 引擎后重新构建

```bash
cd /d/ExtremeRush/game-engine
npm install          # 仅首次
npm run typecheck    # TypeScript 类型检查
npm run build        # 输出到 ../hybrid/html/game
```

> 手机上运行的是 `hybrid/html/game/` 里的构建产物；改了 `game-engine/src` 后必须先 `npm run build`，再在 HBuilderX 中运行或云打包。

## 技术要点（详见 docs/TECH_ARCHITECTURE.md）

- **本地页面路径**：按 uni-app 官方文档，App 端本地网页放 `hybrid/html/`，页面用 `<web-view src="/hybrid/html/game/index.html?...">` 加载。
- **经典脚本输出**：引擎构建为 IIFE 单文件 `assets/game.js`，不使用 ES Module，避免 `file://` 下 module 脚本被 CORS 拦截。
- **零外部资源文件**：所有贴图（路面、护栏、横幅、天空、环境反射）均在运行时用 Canvas 2D 程序化生成；所有音效由 Web Audio 实时合成；不读任何图片 / JSON / 音频文件，不依赖 CDN。真机实测：Android WebView 下 `fetch()` 读取本地 JSON 会被拦截，因此配置一律随 JS 打包。
- **失败提示**：脚本缺失、WebGL 2 不可用、初始化异常、8 秒超时均有中文错误面板；运行时上下文丢失有提示。
- **资源释放**：`GameApp.dispose()` 清理 rAF、输入监听、触屏绑定、音频上下文、几何 / 材质 / 贴图 / 渲染目标并 `forceContextLoss`；切后台自动暂停渲染循环并清空输入。
- **性能参考（桌面 headless）**：约 47 draw calls、1.04 万三角形；画质档位可调像素比上限与阴影。真机数据见 TEST_REPORT（阶段 1：Adreno 840 上 120 FPS；阶段 2：61 / 64 / 72 FPS；阶段 3 待真机回归）。

## 第三方组件与许可

| 组件 | 版本 | 许可 | 是否进入 APK |
| --- | --- | --- | --- |
| three（含 `examples/jsm/utils/BufferGeometryUtils`） | 0.188.0 | MIT | 是（`assets/game.js`） |
| vite / @types/three | 8.4.6 / 0.188.0 | MIT | 否（仅开发期） |
| typescript | 5.9.3 | Apache-2.0 | 否（仅开发期） |
| HBuilderX / uni-app | 4.87 | DCloud 官方协议 | 运行框架 |

阶段 3 未新增任何第三方依赖。完整清单见 `docs/THIRD_PARTY_NOTICES.md`；全部美术、音效与文字素材为项目原创 / 程序化生成，见 `docs/ASSET_LICENSES.md`。未使用任何商业游戏素材、未接入广告 SDK、未引用 CDN。

## 注意事项

- 本机 C 盘空间紧张（约 9GB），依赖与构建请保持在 D 盘；不要把 npm 缓存或 SDK 安装到 C 盘。
- 云打包公共测试证书已不可用，请使用「云端证书」或后续配置自有证书（阶段 7 处理正式签名）。
- 本仓库使用 Git 管理，每个阶段完成后提交（ER-000、ER-001、ER-001b、ER-002、ER-003、ER-003b、ER-004、ER-004b…），回滚方法见 `docs/TEST_REPORT.md`。
- 阶段 3 的代码与文档提交后，需等待用户真机按 `docs/ANDROID_TEST_GUIDE_STAGE3.md` 回传结果，再进入阶段 4（四种玩法）。
