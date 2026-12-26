# ER-008 第二轮整改报告：用真实 3D 超跑模型替换程序化赛车

> 日期：2026-12-27。核心结论：**旧程序化赛车（顶部/车尾/车轮由代码几何拼接）已下线为兜底，游戏主菜单 / 车库 / 车辆审核页 / 5 关实际比赛全部改用真实 GLB 超跑模型**——Khronos glTF-Sample-Assets「Car Concept」（CC-BY 4.0，213,347 三角面、109 部件、23 材质、14 张 PBR 贴图、独立车轮 / 轮毂 / 刹车盘 / 车门 / 引擎盖 / 前后灯组 / 内饰）。状态严格使用 PASS / FAIL / BLOCKED / NOT TESTED。

---

## 一、资产审计（本轮开始时的真实状态）

### 1.1 仓库中所有 3D / 贴图 / 音频资源文件

| 检查项 | 结果 |
| --- | --- |
| `.glb` / `.gltf` / `.fbx` / `.obj` / `.dae` | 业务目录 **0 个**（仅 `game-engine/assets/car/CarConcept.glb` 为本轮新增）；`static/previews/*.jpg` 为引擎实拍预览图 |
| 贴图 / 音频文件 | 业务代码目录 **0 个**；全部运行时 Canvas / Web Audio 合成 |
| 模型加载代码 | 此前**没有任何 GLTFLoader / 模型加载代码**；`RacingScene` 与 `Showroom` 都是 `new CarModel(color)` 直接生成几何 |
| 主菜单 / 车库 / 比赛是否同一模型 | 是，同一个 `CarModel.ts`（程序化几何） |
| 是否有已下载但未接入的高质量模型 | **无**（上一轮 Mint.gg 的 5 个 CC0 候选只用于评估，未入库） |

### 1.2 被替换的模型（旧程序化车）审计

| 项目 | 实际情况 | 结论 |
| --- | --- | --- |
| 文件路径 | `game-engine/src/vehicle/CarModel.ts`（991 行，无模型文件） | 替换（保留为解析失败兜底） |
| 格式 | 代码几何（Extrude / 放样 / Lathe / Box / Cylinder / Torus） | — |
| 面数 | **13,916 三角面** / 31 网格 | 低模 |
| 材质 | 18 个运行时程序化材质（无任何贴图文件，涂装/碳纤/颗粒均为 256–512px Canvas 程序噪声） | 塑料感根因 |
| 贴图 | 1 张 512×1024 涂装 + 256² 噪声 + 64² 碳纤，均程序生成；无 AO、无法线、无金属度/粗糙度贴图 | 缺 PBR 贴图 |
| 结构 | 1 个车身 + 1 个座舱罩 + 盒体前后灯 + 盒体尾翼 + 圆柱轮胎 + 贴片辐条；无门缝/机盖分件、无真实轮毂/刹车盘细节、无内饰座椅/方向盘真实结构 | 拼装模型 |
| 来源 | 本项目 AI 手写代码生成 | 项目自有 |
| 授权 | 无第三方 | — |
| 结论 | **替换**（用户真机判定 FAIL） | |

### 1.3 分部件判定（对应用户第一轮审计表要求）

| 项目 | 旧状态 | 是否保留 | 新模型对应 |
| --- | --- | --- | --- |
| 车身 | 挤出侧轮廓单壳体 | 彻底替换 | 放样曲面车身（多部件：车顶、机盖、前后包围、侧围、车门、引擎盖、后舱等，带 AO 烘焙与法线贴图） |
| 轮胎 | 光面圆柱 | 彻底替换 | 胎面 + 胎壁分离网格，1024² 胎壁法线/底色 + 512×128 胎面花纹法线（Khronos 优化版，每轮 324 顶点） |
| 轮毂 | 5 根盒体辐条 | 彻底替换 | 双五辐（10 辐）轮辋 + 独立刹车盘 + 卡钳，金属 PBR |
| 车灯 | 2 个长方盒 + 盒体尾灯 | 彻底替换 | `BodyHeadlights` / `BodyTaillights` / `BodyTurnsignalsRear` 独立灯组，发光强度贴图 + emissive_strength |
| 车窗 | 半透明盒体 | 彻底替换 | 前挡风（含雨刷与密封条）/ 侧窗 / 后窗独立曲面玻璃（本项目改为低开销透明高反射玻璃） |
| 车漆材质 | 单色 clearcoat | 彻底替换 | 金属漆 + 清漆层 + 2048² 金属颗粒法线（`Paint 1` 主漆 / `Paint 2` 副漆 / `Interior 3` 内饰色），按车辆重着色 |
| 展示环境 | ER-008 已改为 3D 影棚 | 保留 | 影棚场景不变；车辆换为真实 GLB |

---

## 二、外部资源搜寻与最终选择（授权核查）

| 渠道 | 核查方式 | 结果 |
| --- | --- | --- |
| Poly Haven（CC0） | API 检索 522 个模型 | 无超跑，仅 `covered_car`（盖布道具）→ 不适用 |
| Kenney | 站点拒绝脚本访问；已知为低模卡通风格 | 不适用 |
| Sketchfab | 下载需要账号 / Token | BLOCKED（无账号，不擅自注册） |
| Mint.gg（页面标注 CC0） | 上轮下载 5 个 GLB 并在 Three.js 实测 | 全部为「单网格 + 单材质 + 烘焙贴图」整块模型（18–20k 面），无独立车轮/灯腔，橡皮泥质感 → **FAIL，不采用** |
| 付费市场（CGTrader 等） | 只检索未注册未付费 | 有合格模型但需预算 → BLOCKED，未产生费用 |
| **Khronos glTF-Sample-Assets · `CarConcept`** | 实际下载 GLB（11,778,688 字节，sha1 `e2fec36c…`，与 GitHub API 字节数一致）并解析、真实渲染 | **采用**：CC-BY 4.0，可商用/可修改/可随 APK 分发，仅需署名 |

**新模型资产表（按任务书要求）**

| 项目 | 内容 |
| --- | --- |
| 文件路径 | `game-engine/assets/car/CarConcept.glb`（构建时转 `hybrid/html/game/assets/carconcept-data.js`，15.3 MB base64，独立脚本三页面共用） |
| 格式 | GLB（glTF 2.0 Binary） |
| 面数 | **213,347 三角面**（旧车 13,916 的 15.3 倍） |
| 材质 | **23 个**（运行期，模板 29 个材质中含 3 套 KHR_materials_variants 配色变体）：Paint 1/2、Interior 1–3、Glass（本项目替换）、Tireside / Tiretread、Rim1 / Rim2、Brake / Disc、Headlight / Brakelight / Signallight、Mirror、Mechanical、Hardware、Dashboard、Floormat、License（本项目替换）等 |
| 贴图 | **14 张内嵌 PBR 贴图**：2048² ×1、1024² ×3（含 AO、胎壁法线/底色、机械法线/ORM）、512² ×2、512×128 ×2（胎面/胎壁）、其余 ≤1024；格式 PNG（上游另有 KTX2/BasisU+Draco、WebP、JPG 变体，未采用） |
| 结构 | 109 个网格部件：车身面板 / 引擎盖 / 左右车门（含门把手、后视镜）/ 前后保险杠 / 车顶 / 车窗 / 雨刷 / 前大灯 / 尾灯 / 转向灯 / 隔板；4 个车轮（`WheelFrontL/R`、`WheelRearL/R`，各含 Rim、BrakeDisc、BrakePad、轮胎）；完整内饰（座椅、方向盘、仪表台、踏板、中央通道、门板） |
| 来源 | KhronosGroup/glTF-Sample-Assets → Models/CarConcept；上游由 Eric Chadwick / Darmstadt Graphics Group GmbH 基于 Unity Fan 的 CC0 概念车 "Free Concept Car 004" 整理优化；原始下载链接与上游 LICENSE.md / metadata.json 见 `game-engine/assets/car/SOURCE.md` |
| 授权 | **CC-BY 4.0**（商用允许、修改允许、随 APK 分发允许、需署名并注明修改）；Khronos 商标/Logo 不在授权内，本项目已替换车牌贴图并在游戏内不渲染该商标 |
| 结论 | **替换旧车**（本轮已接入全部场景） |

---

## 三、替换实现（`game-engine/src/vehicle/CarGltf.ts`，新增 ~470 行）

1. **加载路径（适配 Android WebView `file://`）**：`scripts/embed-car.mjs` 把 GLB 转为 `assets/carconcept-data.js`（`window.__ER_CARCONCEPT_B64__`），`index.html` / `showroom.html` / `carviewer.html` 各加载一次；运行时 `atob → Uint8Array → GLTFLoader.parseAsync`。不依赖 `fetch`、不依赖网络、不重复打进三个 bundle（`game.js` 818 KB / `showroom.js` 696 KB / `carviewer.js` 688 KB）。
2. **模板单例**：`main.ts` / `showroom/main.ts` / `carviewer/main.ts` 在创建场景前 `await ensureCarTemplate()`；每辆车 = `root.clone(true)`（共享几何与贴图）+ 只克隆 4 个需要换色的材质。模板失败时回退旧 `CarModel` 并写诊断。
3. **朝向 / 尺寸归一**：模型导入后为 Y-up、车头 +Z、边界含后视镜宽 2.84m；套一层 `flip.rotation.y = π` 使车头朝 -Z（与物理 `heading=0` 一致），缩放到长 4.55m，按四轮包围盒最低点贴地 y=0、沿 X/Z 居中（实测 长 4.55 / 宽 2.84（含后视镜）/ 高 1.37m）。
4. **材质**：
   - 车漆 `Paint 1`（主漆）/`Paint 2`（深色副漆）/`Interior 3`（座椅内饰色）复制后按车辆色着色（橙 / 红 / 蓝），`envMapIntensity` 1.35 / 1.1 / 0.9；
   - 玻璃：原 `KHR_materials_transmission` 改为透明高反射深色玻璃（opacity 0.46、clearcoat、DoubleSide、depthWrite=false），去掉移动端昂贵的折射通道；
   - 车牌：`License` 材质原贴图为 **Khronos 商标 Logo**（CC-BY 明确排除商标），运行时替换为原创 Canvas 车牌（"EXTREME RUSH · ER·008"，先水平翻转以匹配车尾镜像 UV）；
   - 刹车灯：`Brakelight` 克隆材质，`state.braking` 时发光强度 ×3.2。
5. **车轮**：按节点名找到 4 个车轮，以各自包围盒中心建 `ER_STEER_*`（绕模型局部 Z 转向）→ `ER_SPIN_*`（绕局部 X 滚动）两层枢轴，`spin.attach(wheel)` 保持世界变换；`update()` 中 `steer.rotation.z = state.steerAngle`、`spin.rotation.x = state.wheelSpin`（模型在 BodyUnderside 局部空间为 Z-up / -Y 车头，符号与物理一致）。
6. **车身姿态**：`root` 套用坡度 / 腾空俯仰；新增 `ER_TILT` 层做过弯侧倾（yawRate×speed）与加减速俯仰（加速度）。
7. **驾驶舱视角**：`setCockpitView(true)` 时把 `BodyUnderside` 底面网格换成不可见材质（不能 `visible=false`，否则连带隐藏其下的内饰子节点），`ER_PARTS` 中只保留 `Interior*` 节点；`cockpitAnchor` 由方向盘包围盒中心向后 0.36m、向上 0.22m 计算。实测驾驶舱视角可见真实座椅、方向盘、仪表台、门板。
8. **阴影**：外观部件 `castShadow`，内饰 / 玻璃 / 引擎 / 车轴不投影；`receiveShadow` 仅外观。
9. **诊断**：`diagBase.carModel` 输出来源、三角面、部件数、材质数、长宽高、车轮枢轴数；HUD 诊断面板新增「车型」行（`#hud-carModel`）；模板缺失时写 `carModelError`。
10. **性能取舍（如实说明）**：未做 LOD / Draco / KTX2（需额外 wasm 解码器与 file:// 兼容验证）；直接使用上游未压缩 GLB 205k 面 + 原 PNG 贴图。桌面 Docker-less headless Chrome（SwiftShader）60 FPS，**真机帧率与首次加载耗时尚未实测（NOT TESTED）**。

---

## 四、界面与场景整合

| 位置 | 改动 | 证据 |
| --- | --- | --- |
| 主菜单（showroom menu） | 真实 GLB 超跑置于转台，车头朝向镜头；保留拖拽旋转 / 自动缓转 / 换车 / 金币入账 | `docs/evidence/er008_menu.png`、`.tmp-test/er008-preview/menu_01.png` |
| 车库（showroom garage） | 3 辆车切换时模型实时换色（主漆 / 座椅色 / 氛围灯），买车 / 升级扣费逻辑不变 | `docs/evidence/er008_garage.png`、`er008_garage_speedster.png` |
| 车辆审核页（carviewer） | 11 机位 + 5 车漆（橙 / 深空灰 / 冰川银 / 赤焰红 / 苍蓝），真实模型渲染；新增模板统计行 | `docs/evidence/er008_car/car_*.jpg`（19 张，全部重拍） |
| 实际比赛（5 关） | `RacingScene` 注入 `createCarModel`，车轮转向 / 滚动、刹车灯、驾驶舱视角、阴影全部生效；物理 / 碰撞 / 摄像机 / 结算逻辑零改动 | `docs/evidence/er008_level1_coast_1.png`、`er008_drive_*.png`、`er008_cockpit` 见 `er008_drive_03_cockpit.png` |
| 赛事选择预览图 | `static/previews/1-coast.jpg … 5-physics.jpg` 用新模型重新渲染（隐藏 HUD） | `static/previews/*`、`docs/evidence/er008_levels.png` |

---

## 五、测试结果（状态）

| 项目 | 状态 | 证据 / 说明 |
| --- | --- | --- |
| `npm run typecheck`（tsc --noEmit） | **PASS** | 0 错误 |
| `npm run build`（game / showroom / carviewer + 内嵌模型 + 复制 HTML） | **PASS** | `game.js` 838,524 B、`showroom.js` 713,276 B、`carviewer.js` 704,887 B、`carconcept-data.js` 15,704,953 B、`index.html` 28,294 B；资源目录 `hybrid/html/game` 合计约 17.9 MB |
| 车辆审核页渲染（carviewer） | **PASS（桌面）** | 11 机位 + 5 车漆 + 手机横屏共 19 张；`__CARVIEW_DEBUG__.info()`：carTriangles 213,347 / 109 网格（含枢轴组）/ 23 材质；studio 196–197 draw calls / 399k 三角形（含影棚与阴影通道）/ 60 FPS；无控制台错误 |
| 主菜单 / 车库 3D 渲染（showroom） | **PASS（桌面）** | 199 draw calls / 399k 三角形 / 60 FPS；拖拽旋转与换车生效（见 H5 E2E T01–T07） |
| 实际比赛（海岸关） | **PASS（桌面）** | 247 draw calls / 599k 三角形（含阴影通道）/ 60 FPS；驾驶舱视角正常（真实内饰可见）；车轮转向与滚动生效 |
| 引擎自动化 `verify-stage4.mjs`（44 项） | **PASS 44/44** | 新模型接入后完整回归（含 A 特技 / B 障碍 / C 公路 / D 物理 / E 车辆升级 / F 特效音频）；证据 `docs/evidence/er008-engine-results.json` |
| H5 外壳端到端 `verify-h5-er008.mjs`（12 项） | **PASS 12/12** | `docs/evidence/er008-h5-results.json`、`er008_*.png` |
| 阶段 3 回归 `verify-stage3.mjs`（29 项） | **PASS 29/29** | `docs/evidence/stage3-results.json` |
| `publish web` | **PASS** | `unpackage/dist/build/web` |
| `publish app-android --type appResource` | **PASS** | `unpackage/resources/__UNI__1E11F29/www`：`game.js` sha1 `decc89f0…` 与仓库一致，`carconcept-data.js`、`showroom.html`、`carviewer.html`、`static/previews` 均入包 |
| **Android 真机**：模型加载 / 纹理加载 / WebGL2 / FPS / 长时运行 / 页面切换释放 / 断网 / 触屏 / 横屏与系统栏 | **NOT TESTED** | 本机无 adb 设备，本轮只做了桌面 headless Chrome 与 uni-app H5 外壳；**不宣称 Android 通过** |
| 其余 4 关场景（云端回环 / 钢构回廊 / 山海长路 / 峡谷试炼）视觉升级 | **NOT TESTED（未开始）** | 本轮只按任务书优先处理海景直道；其余关卡仅替换了车辆（预览图已同步新模型） |
| 15.3 MB base64 模型脚本在真机 WebView 的解析 / 内存峰值 | **NOT TESTED** | 桌面解析 < 1s；真机内存与冷启动耗时需实测，如超标可走 KTX2+Draco 变体（上游提供，约 3.5 MB） |

---

## 六、已知问题与未解决项

1. **真机性能未知**：213k 三角面 + 23 材质 + 1024²/2048² 贴图，桌面 60 FPS；中低端手机（尤其高画质 + 阴影）可能掉帧，需真机确认后再决定是否降为 KTX2+Draco（上游有 `glTF-KTX-BasisU-Draco` 变体，需引入 Draco/Basis 解码 wasm 并验证 `file://`）。
2. **首次加载耗时**：`carconcept-data.js` 15.3 MB 需在 Android WebView 解析 base64 + GLB 解析；真机冷启动耗时未测（预计 1–3 s）。
3. **无 LOD**：远景 / 对手车不存在，本作只有玩家一辆车，暂未做 LOD；若后续加入车流对手需另行处理。
4. **车轮**：刹车卡钳（`BrakePad`）随轮转动（上游部件挂在车轮节点下），静止时不可见问题不大；未做前轮外倾 / 悬挂压缩。
5. **环境反射**：影棚与游戏仍使用程序化 PMREM 环境（未引入真实 HDRI，避免额外资源与授权）；车漆反射已显著好于旧模型，但离真实摄影棚 HDRI 仍有差距，可作为下一步增强项。
6. **其余 4 关环境**仍为旧场景（城市方块 / 云海 / 工业平台 / 峡谷），只有海岸关做了 `CoastShowcase`；按要求样板未确认前不批量推广。
7. **兜底**：`CarModel.ts` 仍保留在仓库，仅在 GLB 解析失败时启用（诊断会写 `carModelError`）；正常路径不会出现。
8. **车牌贴图**：上游 GLB 内仍含 Khronos 商标贴图字节（仅存档，运行时已被替换、不渲染）。

---

## 七、Android 真机测试指引（本轮重点）

见 `docs/ANDROID_TEST_GUIDE_ER008.md` 第「二、第二轮补充检查」：重点确认 ① 主菜单 / 车库看到的车是否就是真实超跑（轮廓、轮毂、尾灯、内饰）；② 15 MB 模型脚本加载耗时（首屏从点击到出现车）；③ 海岸关 FPS / 发热 / 内存；④ 驾驶舱视角（KeyC / 视角按钮）；⑤ 触屏转向时前轮是否跟着转、车轮滚动；⑥ 低 / 中 / 高画质表现；⑦ 断网启动；⑧ 页面切换后返回是否正常。

---

## 八、Git 提交与回滚

- 本轮之前安全点：`e7da1dc`（ER-008c）。
- 提交：`ER-008d: replace procedural car with Khronos CarConcept GLB (CC-BY 4.0) in showroom, game, viewer`（代码 + 资产 + 产物 + 证据）。
- 文档：`ER-008e: ER-008 round-2 docs, asset license attribution, audit and test report`。
- 回滚：`git revert <ER-008d> <ER-008e>` 或 `git reset --hard e7da1dc`，然后 `cd game-engine && npm run build` 并重新 `publish web` / `publish app-android --type appResource`。进度存储结构（`er_progress` / `er_best_*` / `er_settings`）未变，回滚不影响存档。
