# ER-008-CAR 赛车模型重制专项 · 审计 / 资源缺口 / 展示审核报告

> **【第二轮更新 2026-12-27】** 本报告记录第一轮（程序化候选 V2）的审计与资源缺口结论，保留作历史。第二轮已找到并接入真实超跑模型 **Khronos CarConcept（CC-BY 4.0，213,347 三角面）**，主菜单 / 车库 / 比赛 / 车辆审核页全部切换；最新实拍与结论见 `docs/ER008_ROUND2_CAR_REPLACEMENT.md` 与 `docs/evidence/er008_car/*.jpg`。
>
> 任务编号：ER-008-CAR-REDESIGN。范围：只聚焦「一辆漂亮、比例真实、细节完整、材质优秀的原创超跑」。本报告所有结论以真实文件检查与 Three.js 实际运行截图为准，状态严格使用 PASS / FAIL / BLOCKED / NOT TESTED。

## 一、旧车（整改前阶段 6 版 `CarModel.ts`）审计

| 项目 | 实际情况 | 结论 |
| --- | --- | --- |
| 资产形态 | 无 GLB/GLTF/OBJ/FBX；`game-engine/src/vehicle/CarModel.ts` 纯代码几何，约 1.4 万三角形 | 自研程序化占位模型 |
| 车身 | 一个侧面轮廓 `ExtrudeGeometry`（bevel 0.14）直接当整车；无腰线/轮眉/引擎盖造型 | 明显「长方体拼接感」→ 需替换 |
| 车头 | 两个长方盒头灯 + 薄盒前唇；无格栅/进气口/灯腔 | 过度简化 → 需替换 |
| 车尾 | 单条盒体尾灯 + 平直尾翼 + 盒体扩散器 + 4 圆柱排气 | 细节不足 → 需替换 |
| 车轮 | `CylinderGeometry` 光面圆柱胎 + 5 根盒体辐条；无胎肩/胎壁/刹车盘结构 | 玩具感明显 → 需替换 |
| 车窗 | 半透明盒体（透明度 0.16）+ `BoxGeometry` 侧窗 | 像黑色贴片 → 需替换 |
| 车漆 | 单色 `MeshPhysicalMaterial`（clearcoat 1.0，无 roughness 变化、无金属颗粒、无涂装 UV） | 塑料感 → 需替换 |
| 展示环境（整改前） | 主菜单/车库无 3D 车（纯 DOM） | 已由 ER-008a 的 3D 展厅替换（`Showroom.ts` + `showroom.html`） |
| 控制系统 / 摄像机 / 重置兼容 | `root`、`cockpitAnchor`、`setCockpitView`、`update(state,dt,throttle)`、`dispose` 接口；物理/摄像机不依赖模型几何 | 保留接口，模型可独立替换 |

**判定：旧车（阶段 6）视觉不合格（FAIL）。** 用户在 Android 真机反馈的「长方拼接、车头像盒子、车轮简单、车漆像塑料」与代码审计完全一致。

## 二、外部高质量原创超跑模型搜寻与授权核查

| 来源 | 实际核查动作 | 结果 | 结论 |
| --- | --- | --- | --- |
| Poly Haven（CC0） | 调用 `api.polyhaven.com/assets?t=models`（522 个模型）检索 car/vehicle/automotive/sport | 仅 `covered_car`（罩布盖住的旧车）等道具，**无任何超跑/赛车模型** | 不适用 |
| Kenney（CC0 低模） | 请求 `kenney.nl/assets`（HTTP 403，站点拒绝脚本访问） | 已知为低多边形卡通风车包，非半写实超跑 | 不适用（低模/风格不符） |
| Sketchfab CC0/CC-BY | 检索页/API 需账号或 API Token；CC 下载需登录 | 无法在无账号、无付费前提下自动取得下载与逐模型授权确认 | **BLOCKED**（需用户账号/操作） |
| Mint.gg「CC0 3D Models」 | 实际下载 5 个候选 GLB（`supercar` 1.25MB/18,666 面、`widebody-supercar` 1.76MB/18,608 面、`track-only-hypercar` 2.14MB/19,092 面、`1990s-supercar` 1.77MB/19,984 面、`gt-race-car` 1.94MB/18,848 面），页面标注 **CC0 1.0 Universal**（可商用、无需署名，creditText "Mint"），并在 Three.js 中逐辆实际渲染（截图：`docs/evidence/er008_car/external_mint_*.jpg`） | **质量不合格（FAIL）**：全部为「单节点 + 单材质 + 烘焙贴图」的整块网格（18k–20k 面），无独立车轮/轮毂/卡钳/车门结构，不能转动车轮与转向，车灯是糊在贴图上的色块；渲染呈「融化软胶/橡皮泥」质感，典型 AI 生成低模，非可制作商业超跑的拓扑与零件 | 不采用（未入库、未进入 APK） |
| 免费 CC0 高模超跑（GitHub / 开源项目） | 检索与已知开源源：three.js 示例含 `ferrari.glb`（72.97 万字节）等；其为**真实品牌车型**（违反「不得仿制具体品牌量产车型/不得带品牌标识」）且示例模型授权不等于商用授权 | 不符合原创与授权要求 | 不采用 |
| 付费市场（CGTrader / TurboSquid 等） | 仅检索，未下单、未注册、未付费 | 有高质量可商用 PBR 超跑，但需购买/账号 | **BLOCKED（需用户授权预算/采购，不得擅自产生费用）** |

### 资源缺口报告（结论）

在「**不购买、不注册账号、不付费、模型需原创非品牌且明确允许商用**」的约束下，**未找到同时满足「商业级外观质量 + 完整可动零件结构 + 清晰商业授权」的免费超跑 GLB/GLTF**。
- 免费可下载的 CC0 候选（Mint.gg）已实测：质量不合格（FAIL），只作为评估证据保留，未进入代码/产物。
- 可行替代路径：
  1. **继续打磨自研原创程序化超跑**（零授权风险、零文件加载、天然适配 Android WebView `file://`——阶段 1 已证实 WebView 下 `fetch` 本地 JSON/模型会被 CORS 拦截，外部 GLB 需 base64 内嵌进 JS 包或改图片流程，且需 Draco/纹理兼容验证）；
  2. 用户提供 **明确商用许可的付费/已下载 GLB**（或授权使用某账号下载 Sketchfab CC-BY 模型并提供作者/许可证原文）→ 我方按 `GLTFLoader` + base64 内嵌适配层接入（保留现有控制接口），并补做 `ASSET_LICENSES` 登记。

## 三、候选新车（原创程序化超跑 V2）设计与实现

文件：`game-engine/src/vehicle/CarModel.ts`（统一接口：`root / cockpitAnchor / setCockpitView / update / dispose`，通过 `accentForPaint` 配色）。改动前已建安全回滚点 `fcefc7a`（ER-008a）。

| 部位 | 做法（全部代码几何 + 运行时贴图，无外部素材） | 三角面/网格 |
| --- | --- | --- |
| 车身 | 16 个控制截面 × 44 站位的 Catmull-Rom 放样（超椭圆圆角环 + 顶肩收窄 + 底部微收），长 4.55m / 宽 1.99m / 高约 0.885m 腰线、低鼻锥、宽后肩；平滑法线 | 2 个网格（车身 + 座舱罩） |
| 座舱罩/玻璃 | 9 控制截面 × 24 站位快背放样；玻璃从座舱罩网格按区域提取（前挡 / 后窗 / 侧窗列），沿法线外扩 12mm 贴合；侧窗收窄至中间 3 列保留 A/B 柱车漆 | 1 个玻璃网格 |
| 涂装 | 512×1024 运行时 Canvas：底色 + 双条主拉花 + 细边条 + 碳纤侧裙带 + 车肩明暗折线 + 引擎盖折线 + 4 处分缝线 | （并入车身材质） |
| 车漆材质 | `MeshPhysicalMaterial` + 程序化颗粒 roughnessMap（256² 噪点）+ clearcoat 1.0 / 0.035 + metalness 0.68 + envMapIntensity 1.35 | — |
| 车头 | 主灯组（细长透镜）+ Y 形三条日行灯 + 侧进气灯；碳纤前唇 + 两侧导流翼片 + 保险杠两侧进气口（碳纤） | 车灯 1 网格；并入碳纤 |
| 车尾 | 贯穿式尾灯（三段贴合车尾）+ 两侧竖向灯刃 + 倒车灯 + 中置双出大口径排气（镀铬）+ 7 鳍扩散器 + 碳纤后包围 + 鹅颈支架 + 翼型挤出尾翼（弦长 0.38 / 展长 1.78）+ 端板 | 尾灯/排气/碳纤各 1 网格 |
| 车侧 | 隐藏式门把手、侧进气口、侧裙 + 翼片、轮眉宽体套件（同车漆色实心拱形挤出，内径 0.385 / 外径 0.475，包覆宽体车轮） | 并入碳纤 / 同色漆 1 网格 |
| 车轮 | 轮径 0.36m、胎宽 0.28m 的 Lathe 轮胎（胎面/胎肩/胎壁/胎圈）；5 组双辐（10 根细辐）轮毂 + 开口轮辋 + 亮唇边；独立深色刹车盘；红色卡钳（不随轮转）；轮距 ±0.88m | 每轮 轮胎+轮毂+刹车盘+卡钳 |
| 材质分层 | 金属漆（车漆）/ 斜纹碳纤（前唇/侧裙/扩散器/尾翼/进气）/ 镀铬排气 / 深色高反射玻璃 / 高粗糙度橡胶 / 亮银轮毂 / 深灰刹车盘 / 红卡钳 / 自发光灯组（toneMapped=false）/ 加色光晕平面 / 透明火焰 | 18 材质 |
| 合计 | **13,916 三角面、31 网格、18 材质**（含内饰与轮组；不含影棚） | 实测取自 `__CARVIEW_DEBUG__.info()` |

**性能（桌面 headless Chrome / SwiftShader，非真机）**：车辆审核页 1600×900，55 draw calls、29,484 三角形（含影棚/转台/灯带/浮尘/阴影通道）、48–60 FPS；`carviewer.js` 620,492 字节（gzip 约 158KB）；`showroom.js` 629,130 字节；`game.js` 765,207 字节（三包均无外部模型/贴图文件）。

## 四、独立车辆展示页（审核用）与实际渲染截图

- 页面：`hybrid/html/game/carviewer.html`（`assets/carviewer.js`，可独立打开，也可在浏览器访问 `http://<local>/carviewer.html`）。
- 功能：11 个固定机位一键切换（正面 / 前左 45° / 前右 45° / 左侧面 / 右侧面 / 后面 / 后左 45° / 后右 45° / 车顶 / 轮毂特写 / 尾翼细节）；5 种车漆色板（金属橙 / 深空灰 / 冰川银 / 赤焰红 / 苍蓝）；拖拽自由旋转；右上角实时统计（车体三角面 / 材质数 / Draw Calls / FPS）；底部显示当前车漆与视角。
- 影棚：`Showroom.ts` 新增专业影棚建筑层次——顶部桁架环 + 10 条冷暖长条灯架、墙面 14 条橙/青竖向灯带、原创 `EXTREME RUSH · PERFORMANCE STUDIO` 品牌墙、6 根立柱、PMREM 程序化影棚环境反射、720° 转台 + 刻度环 + 发光边环、三灯位（主光 430 + 冷轮廓 420 + 暖轮廓 480）、接触阴影、浮尘粒子。
- **所有截图均为 Three.js 实时运行截图（非 AI 生成图、非设计效果图）**，存放于 `docs/evidence/er008_car/`：

| 视角 / 色板 | 文件 |
| --- | --- |
| 金属橙 正面 / 前左 45° / 前右 45° | `car_orange_front.jpg`、`car_orange_frontleft.jpg`、`car_orange_frontright.jpg` |
| 金属橙 左侧面 / 右侧面 | `car_orange_left.jpg`、`car_orange_right.jpg` |
| 金属橙 后面 / 后左 45° / 后右 45° | `car_orange_rear.jpg`、`car_orange_rearleft.jpg`、`car_orange_rearright.jpg` |
| 金属橙 车顶 / 轮毂特写 / 尾翼细节 | `car_orange_roof.jpg`、`car_orange_wheel.jpg`、`car_orange_wing.jpg` |
| 深空灰 / 冰川银 / 赤焰红 / 苍蓝（前左 45°） | `car_graphite_frontleft.jpg`、`car_silver_frontleft.jpg`、`car_red_frontleft.jpg`、`car_blue_frontleft.jpg` |
| 手机横屏 1280×576 布局 | `carviewer_phone_1280x576.jpg` |
| 外部 CC0 候选实测（评估用，未采用） | `external_mint_widebody_fleft.jpg`、`external_mint_hypercar_fleft.jpg`、`external_mint_gtr_fleft.jpg` |

## 五、我方自检结论（严格执行「不合格不进入集成」）

| 审核项 | 自检 | 说明 |
| --- | --- | --- |
| 真实汽车比例 | **部分达到 / 待评审** | 宽体低重心、长轴距、大轮径已具备；车头仍偏短钝、车顶弧线偏简单 |
| 车身自然曲面 | **部分达到** | 放样车身连续光滑、有肩线/宽体轮眉；但整体仍偏「光滑豆形」，缺少锐利折面/引擎盖与翼子板层次 |
| 车头完整度 | **待评审** | 有 Y 形日行灯、主灯、碳纤前唇与侧进气口；缺真实进气格栅网格/灯腔内部/前盖开孔造型 |
| 车尾完整度 | **待评审** | 有贯穿尾灯、灯刃、扩散器 7 鳍、中置双排气、翼型尾翼；扩散器/后包围仍偏「盒体感」 |
| 车灯精细 | **待评审** | 造型已分层发光，但仍是发光条 + 加色光晕，无灯腔玻璃与内部投射结构 |
| 车轮真实度 | **部分达到** | Lathe 胎肩 + 双辐轮毂 + 刹车盘 + 红卡钳；辐条仍偏粗、缺少镂空/中心锁/胎壁细节，轮眉拱罩视觉偏厚 |
| 玻璃自然 | **部分达到** | 贴合座舱罩的高反射深色玻璃 + 车漆 A/B 柱；无玻璃厚度与雨刷细节 |
| 车漆金属质感 | **部分达到** | clearcoat + 颗粒粗糙度 + 影棚反射（橙色/银色已经出现长条高光）；但离「电影级摄影」仍有差距，缺少真实环境 HDRI 与清漆层法线 |
| 穿模/破损/异常透明 | **PASS（桌面截图逐张检查）** | 无穿面/透明排序错误/零件飞离；轮眉与车轮贴合 |
| 商业手游超跑观感 | **未达标（FAIL，如实判定）** | 当前属于「较完整的原创程序化街机超跑」，介于低模与半写实之间，**不建议直接认定为商业级美术**；是否继续迭代或改用付费/授权模型请用户拍板 |

**状态汇总**

| 交付项 | 状态 | 证据 |
| --- | --- | --- |
| 旧车代码与资产审计 | **PASS** | 本报告第一节 |
| 外部免费可商用超跑资源寻找与授权核查 | **BLOCKED（未找到合格资源）** | 第二节 + Mint.gg 候选实测截图（已判定 FAIL 不采用） |
| 独立车辆展示页（多机位 / 多车漆 / 拖拽 / 统计） | **PASS（桌面 H5 实际运行）** | `carviewer.html` + `er008_car/*.jpg` + `__CARVIEW_DEBUG__` 实测 |
| 候选新车 V2 模型与材质 | **待用户审核（我方自检 FAIL）** | 13,916 面 / 18 材质 / 11 机位截图 |
| Android 真机实测（车辆审核页 / 主菜单 / 车库 / 游戏内） | **NOT TESTED** | 本机无 adb 设备；`publish web` / `appResource` 已重新导出，待用户运行到手机 |
| 游戏内集成（正式替换） | **NOT TESTED / 待审核后进行** | 当前工作区已将候选 V2 用于 `showroom` 与游戏 `CarModel`（同一模型文件）；**是否作为最终资产待用户审核**，未通过的部位按审核意见继续整改或替换 |

## 六、未解决问题清单

1. 候选车仍为**纯代码程序化模型**，无法达到真实超跑的微观细节（钣金折线、轮辐镂空、灯腔、真皮/金属接缝、贴花 UV 精度）；若要达到「电影级汽车摄影」需要外部高模或投入大量程序化雕刻工时。
2. 外部合格模型需**用户账号（Sketchfab CC-BY）或采购预算（CGTrader 等）**；按约束未擅自注册/购买。外部 GLB 接入还需解决 Android WebView `file://` 下的加载（base64 内嵌）与压缩纹理兼容，未见阻断证据但未实测。
3. 影棚反射使用程序化 PMREM 环境（无真实 HDRI），车漆呈现「玩具感光泽」的主要来源之一；真机 GPU 上环境反射与阴影性能 NOT TESTED。
4. 其余 4 关场景未按海岸示范赛道推广（按要求样板审核前不批量复制）。
5. 真机帧率/发热/触控旋转手感全部 **NOT TESTED**。

## 七、回滚方法

- 整体回滚到本轮之前：`git checkout df42907 -- .`（ER-007b 为 phase 6 终点）；或回滚到 ER-008a 安全点：`git reset --hard fcefc7a`。
- 回滚后重新 `cd game-engine && npm run build`（会重建 `hybrid/html/game` 三个 bundle）并在 HBuilderX 重新 `publish web` / `publish app-android --type appResource`。
- 车辆审核独立页 `carviewer.*` 与 `static/previews/` 不影响进度存储（`er_progress` / `er_best_*` 结构未变）。

## 八、Git 提交

- `fcefc7a ER-008a: visual overhaul base (3D showroom menu/garage, coast showcase, event select with real previews, candidate supercar)`（安全回滚点）
- 本轮提交：`ER-008b: car redesign audit, external CC0 gap report, independent car review showcase (multi-angle renders)`（随本次交付）
