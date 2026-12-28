# 素材版权登记清单（ASSET_LICENSES）

- 维护时间为 2026-12-28。现行 ER-008 GT 及海景直道见第 8、9 节，前文保留历史版本登记。
- 原则：**项目内每一个美术 / 音频 / 字体素材都必须在此登记**；来源不明、仅限学习、禁止商用的素材一律不得进入正式版本。

## 1. 历史素材（阶段 6）

阶段 2 起**不再包含任何图片 / 音频文件**（阶段 4 / 5 / 6 同样零新增外部文件）：所有贴图均在运行时由 Canvas 2D 程序化绘制，所有音效在运行时由 Web Audio API 合成，随 `assets/game.js` 代码分发；所有 3D 模型由 Three.js 基础几何体 / 挤出几何在运行时构建。

| 资源（代码位置） | 类型 | 说明 | 来源 | 作者 / 版权方 | 许可证 | 允许商用 | 需署名 | 允许修改 | 限制 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `src/core/ProceduralTextures.ts` → `createRoadTexture` | 运行时 Canvas 贴图 | 沥青路面、4 车道线、虚线、水泥路肩、噪点 | 本项目代码运行时绘制 | 本项目（原创） | 项目自有 | 是 | 否 | 是 | 无 |
| 同上 → `createSkyTexture` / `createEnvironmentTexture` | 运行时 Canvas 贴图 | 天空主题渐变背景（阶段 4 扩展为 `dusk / day / industrial / canyon` 四套，由关卡 `kind` 选择）；环境反射贴图（PMREM 用） | 本项目代码运行时绘制 | 本项目（原创） | 项目自有 | 是 | 否 | 是 | 无 |
| 同上 → `createPlankTexture` / `createHazardStripeTexture`（阶段 4 新增） | 运行时 Canvas 贴图 | 桥板木纹（平衡桥 / 窄桥路面）、黄黑警示条（移动平台路面与平台边缘 / 断裂路面边缘） | 本项目代码运行时绘制 | 本项目（原创） | 项目自有 | 是 | 否 | 是 | 无 |
| 同上 → `createGuardrailTexture` | 运行时 Canvas 贴图 | 护栏镀锌板明暗条纹 | 本项目代码运行时绘制 | 本项目（原创） | 项目自有 | 是 | 否 | 是 | 无 |
| 同上 → `createBannerTexture` / `createCheckerTexture` | 运行时 Canvas 贴图 + 系统字体 | 起终点龙门横幅文字（EXTREME RUSH / FINISH）与格子旗；文字使用系统字体渲染为位图 | 本项目代码运行时绘制 | 本项目（原创） | 项目自有 | 是 | 否 | 是 | 字体未打包字体文件，仅使用设备系统字体绘制 |
| `src/vehicle/CarModel.ts` | 程序化 3D 模型 | GT 跑车：挤出车身 + 倒角、玻璃、黑色饰件、头灯 / 刹车灯、五辐轮毂、驾驶舱（仪表台、方向盘、A 柱、隔板） | 本项目代码构建（原创造型，未参考任何真实车型或游戏模型） | 本项目（原创） | 项目自有 | 是 | 否 | 是 | **占位资产**，非最终美术，阶段 6 替换 |
| `src/track/Track.ts`（阶段 4 重写为数据驱动） | 程序化 3D 场景 | 按关卡 `TrackSpec` 生成路面 / 断裂路面 / 路缘警示条 / 桥体侧裙 / 护栏与立柱 / 龙门与格子线 / 检查点拱门 / 路灯；区域装饰：海岸海面与远岛、云海云团与浮空岩、工业钢构门架与警示灯、城市楼群 / 山体 / 树 / 海面 / 远岛、峡谷岩柱 | 本项目代码构建 | 本项目（原创） | 项目自有 | 是 | 否 | 是 | 占位场景资产，非最终美术；阶段 6 精细化 |
| `src/track/Entities.ts`（阶段 4 新增） | 程序化 3D 模型 | 金币（圆环）、旋转巨锤（转轴 + 长臂 + 锤头）、移动挡板（黄黑警示箱体）、路障桶、车流车辆（轿车 / 客车造型 + 每车配色） | 本项目代码构建（Three.js 基础几何 + InstancedMesh，原创造型） | 本项目（原创） | 项目自有 | 是 | 否 | 是 | 占位资产，阶段 6 替换 |
| `public/index.html`（CSS） | UI 样式 | HUD、计时器、倒计时、触屏按钮、暂停菜单、结算面板、诊断面板（纯 CSS，无图片、无图标字体） | 本项目代码 | 本项目（原创） | 项目自有 | 是 | 否 | 是 | 无 |
| `game-engine/src/audio/Sfx.ts` | 程序化音效 | 引擎声（双振荡器 + 低通，随速度变调）、撞墙噪声、检查点提示、冲线琶音、失败滑音、倒计时提示、UI 点击、金币音效（阶段 4 新增）——全部由 Web Audio API 振荡器 / 噪声缓冲 / 滤波器实时合成 | 本项目代码运行时合成（未使用任何采样、音乐或第三方音频库） | 本项目（原创） | 项目自有 | 是 | 否 | 是 | 占位音效，阶段 6 调优 |
| `pages/index/index.vue` | UI 样式 | 主菜单（纯 CSS 渐变，无图片） | 本项目代码 | 本项目（原创） | 项目自有 | 是 | 否 | 是 | 无 |
| `pages/levels/levels.vue` | UI 样式 | 关卡选择页（5 张关卡卡片：基础驾驶 + 四种玩法，纯 CSS，无图片） | 本项目代码 | 本项目（原创） | 项目自有 | 是 | 否 | 是 | 无 |
| `pages/settings/settings.vue` | UI 样式 | 设置页（音效 / 画质分段按钮，纯 CSS，无图片） | 本项目代码 | 本项目（原创） | 项目自有 | 是 | 否 | 是 | 无 |

> 阶段 1 的两张验证贴图（`test-texture.png`、`grid.png`）与验证 JSON 已在阶段 2 删除，不再存在于仓库与构建产物中。
>
> 说明（阶段 6 / ER-007）：视觉与音效完善仍零外部素材文件——新赛车模型（`CarModel.ts` 重写）为代码生成几何（挤出车身 / 座舱罩 / 轮眉、盒体与圆柱细节件，按材质合并）；粒子贴图（柔边圆 / 亮点）与光晕贴图在运行时由 Canvas 生成；`ProceduralTextures.ts` 新增水面 / 云海 / 路灯灯光光斑 / 弯道箭头牌 4 张 Canvas 贴图；背景音乐为本项目原创和弦进行（Am–F–C–G）与合成器音色，由 `Sfx.ts` 实时合成，无任何采样或第三方音乐；未使用 AI 生成图片 / 音频。
>
> 说明（阶段 5 / ER-006）：车库成长未新增任何外部素材文件——3 辆车的差异仅通过 `CarModel(paintColor)` 切换车漆颜色（橙 / 红 / 蓝，纯颜色参数）；车库页车辆色块与图标样式均为 CSS / 内联样式；金币沿用阶段 4 程序化圆环模型，仅调整了各关摆放位置。
>
> 说明（ER-005c）：`game-engine/public/vendor/uni.webview.js`（构建后位于 `hybrid/html/game/vendor/`）是 DCloud 官方 uni-app JSSDK 1.5.8 第三方代码（Apache-2.0），**不是本项目创作的素材**，仅用于 App 端 `postMessage` 宿主通信，已在 `docs/THIRD_PARTY_NOTICES.md` 第 2.1 节登记、许可证全文见 `docs/licenses/Apache-2.0.txt`。

## 2. AI 生成素材

截至阶段 4：**未使用任何 AI 生成素材**（文字、代码、几何体、贴图、音效均为本项目原创 / 程序化生成）。

后续若使用 AI 生成概念图 / UI / 音效，必须在下方登记，并记录：工具名称与版本、生成日期、使用条款核查结论、是否包含第三方输入素材、是否可商用。

| 资源路径 | 工具与版本 | 生成日期 | 条款核查 | 备注 |
| --- | --- | --- | --- | --- |
| （暂无） | | | | |

## 3. 素材准入规则（后续阶段执行）

1. 自研 / 程序化生成：优先，版权最清晰。
2. CC0 / 明确允许商用的开源素材（如 Kenney、Quaternius 等需逐个核对各自许可证文本）：入库前登记来源 URL、作者、许可证原文链接。
3. AI 生成：核查生成平台条款，不输入受版权保护的他方素材，登记工具与日期。
4. **禁止**：商业游戏（如《极品飞车》《狂野飙车》等）的模型、贴图、UI、音乐、音效、Logo、宣传图；真实汽车品牌商标与涂装；来源不明或仅限个人学习的素材。
5. 每次新增素材，同步更新本文件与 `THIRD_PARTY_NOTICES.md`；发布 APK 前进行版权复核。

## 4. 待核查清单（阶段 6 视觉与音效完善前）

- [ ] 赛车模型：正式美术资产（自制程序化精细模型 或 明确允许商用的开源模型，需核查许可证）
- [x] 赛道环境 / 障碍 / 金币 / 车流模型：阶段 4 已采用自研程序化占位模型，无外部素材
- [ ] 赛道环境 / 障碍等正式美术资产（阶段 6 视需要替换为自研精细模型或 CC0 素材，需逐项登记）
- [x] 引擎 / 碰撞音效：已采用 Web Audio 程序化合成（阶段 3），无音频文件；阶段 6 评估调优或替换
- [ ] UI 图形：自研 CSS / SVG
- [ ] 字体：仅使用系统字体（当前未引入任何字体文件）
## 5. 阶段 6 新增（全部原创 / 程序化）

| 文件 / 位置 | 类型 | 内容 | 生成方式 | 版权 | 是否进入产物 |
| --- | --- | --- | --- | --- | --- |
| `src/vehicle/CarModel.ts`（阶段 6 重写） | 程序化 3D 模型 | 低鼻锥车身 + 快背座舱罩 + 4 个挤出轮眉 + 拉花 + 空气动力学件 + 尾翼 + 车灯 + 轮毂 / 刹车盘 / 卡钳 + 内饰；尾灯 / 车灯 / 排气火焰光晕 | 本项目代码构建（ExtrudeGeometry / Box / Cylinder / Torus / Shape，按材质合并；贴图为运行时 Canvas 径向渐变） | 本项目（原创） | 是 |
| `src/fx/Effects.ts`（阶段 6 新增） | 粒子贴图 + 着色器 | 柔边圆粒子、亮点粒子；速度线（LineSegments） | 运行时 Canvas 径向渐变 + 自写 GLSL 顶点 / 片元着色器（点精灵） | 本项目（原创） | 是 |
| `src/core/ProceduralTextures.ts`（阶段 6 新增 4 张） | 运行时 Canvas 贴图 | 水面波浪、云海云团、路灯地面光池、弯道人字箭头牌 | 本项目代码运行时绘制（伪随机种子固定，可复现） | 本项目（原创） | 是 |
| `src/audio/Sfx.ts`（阶段 6 重写） | 程序化音效 + 原创背景音乐 | 多挡引擎、风噪、漂移胎噪、撞墙 / 重击 / 巨锤金属声、提示音；Am–F–C–G 四小节 112 BPM 合成器循环（底鼓 / 镲 / 锯齿贝斯 / 三角琶音 / 锯齿铺底） | Web Audio API 振荡器、噪声缓冲、滤波器、压缩器实时合成（无采样、无音频文件、无第三方音频库） | 本项目（原创旋律与音色） | 是 |

> 阶段 6 未新增任何字体、图片、模型、音频文件或第三方库；`package.json` / `package-lock.json` 未变。

## 6. ER-008 视觉整改与 ER-008-CAR 车辆审核新增资产

| 资产 | 位置 | 来源 / 作者 | 许可证 | 是否进入产物 |
| --- | --- | --- | --- | --- |
| 原创六边形 ER 品牌标志（内联 SVG） | `game-engine/public/showroom.html`、`carviewer.html` | 本项目原创 | 项目自有 | 是 |
| 3D 影棚场景（建筑/灯光/材质/环境反射）与汽车审核展示逻辑 | `game-engine/src/showroom/*`、`src/carviewer/*`、`public/carviewer.html` | 本项目原创（代码生成） | 项目自有 | 是 |
| 海岸示范赛道场景与程序化贴图（天空/海面着色器/地形/远山/护栏/招牌/广告牌/灯塔/帆船/棕榈等） | `game-engine/src/track/CoastShowcase.ts` | 本项目原创（Canvas + GLSL + 代码几何） | 项目自有 | 是 |
| 候选超跑 V2 模型、涂装、颗粒粗糙度与碳纤贴图 | `game-engine/src/vehicle/CarModel.ts` | 本项目原创（放样几何 + 运行时 Canvas） | 项目自有 | 是 |
| 5 张关卡实景预览图（由本项目引擎在 5 关现场渲染、隐藏 HUD 后截取） | `static/previews/1-coast.jpg` … `5-physics.jpg` | 本项目引擎渲染产出 | 项目自有 | 是 |
| 外部 CC0 候选评估截图（只作审计证据，**不进入代码与 APK**） | `docs/evidence/er008_car/external_mint_*.jpg` | Mint.gg（页面标注 CC0 1.0 Universal，creditText "Mint"），仅渲染评估后弃用 | CC0 1.0（评估用，未分发模型） | 否 |

> ER-008 未新增任何 npm 依赖或第三方代码/音频/模型文件；`package.json` 依赖仍为 three 0.188.0 / vite 8.4.6 / typescript 5.9.3。

## 7. ER-008 第二轮新增（第三方 CC-BY 4.0 模型）

### 7.1 Car Concept（Khronos glTF-Sample-Assets）— 接管前历史基线

| 字段 | 内容 |
| --- | --- |
| 资产名称 | Car Concept（glTF-Sample-Assets 示例资产 `CarConcept`） |
| 文件 | `game-engine/assets/car/CarConcept.glb`（11,778,688 B，sha1 `e2fec36c5b3353614f720b17fbaa0248cde51368`）→ 构建产物 `hybrid/html/game/assets/carconcept-data.js`（base64，15,704,953 B） |
| 原始下载地址 | https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept （`glTF-Binary/CarConcept.glb`）；上游说明 `README.md`；上游 `LICENSE.md`、`metadata.json`、`SOURCE.md` 原样存档于 `game-engine/assets/car/` |
| 作者 / 版权方 | Eric Chadwick（艺术与整理）；Darmstadt Graphics Group GmbH（所有者）。源自 Unity Fan 发布于 Sketchfab 的公有领域（CC0）概念车 "Free Concept Car 004" |
| 许可证 | Creative Commons Attribution 4.0 International（**CC-BY 4.0**）https://creativecommons.org/licenses/by/4.0/legalcode |
| 商业使用权限 | 允许商用、修改、再分发、随 APK 分发；需署名并注明是否修改；无 ShareAlike |
| 署名要求 / 署名文本 | "Car Concept" by Eric Chadwick / Darmstadt Graphics Group GmbH, from Khronos glTF-Sample-Assets, licensed under CC-BY 4.0; modified by ExtremeRush (materials, plate, scale, wheel pivots). |
| 修改权限 / 已做修改 | 允许修改；本项目修改：玻璃材质替换（transmission → 透明清漆玻璃）、车牌贴图替换为原创车牌（去除 Khronos 商标）、车漆/内饰色按车辆重着色、缩放贴地/车头朝向归一、车轮转向与滚动枢轴、阴影标记 |
| 商标 / Logo 说明 | 上游 LICENSE.md 注明 "This license excludes logos and associated trademarks"；原 GLB 内 `License` 材质使用 Khronos 商标 Logo 贴图（仅作上游原样存档，**运行时已被替换，游戏内不渲染**） |
| 使用位置 | 主菜单 3D 展厅、车库、车辆审核页 `carviewer.html`、5 关实际比赛（`RacingScene`）、赛事选择预览图 `static/previews/*.jpg` |
| 实测数据 | 213,347 三角面 / 109 网格部件 / 23 材质（运行期）/ 14 张内嵌 PBR 贴图（最大 2048²） |

### 7.2 本项目仍保留的程序化内容

| 资产 | 位置 | 说明 |
| --- | --- | --- |
| 旧程序化赛车 V2（现仅作 GLB 解析失败兜底） | `game-engine/src/vehicle/CarModel.ts` | 项目自有；正常游戏路径不再使用 |
| 原创车牌贴图 "EXTREME RUSH · ER·008" | `CarGltf.ts → createPlateTexture()` 运行时 Canvas | 项目自有 |

## 8. ER-008 GT 改编版（当前）

[派生模型制作与署名记录](../game-engine/assets/car/ER008-GT.md) · [源文件](../game-engine/assets/car/ER008-GT.glb)

Car Concept © 2024 Eric Chadwick / Darmstadt Graphics Group GmbH，来自 [Khronos glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept)。[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 允许商用和改编，分发时须保留署名、来源、许可链接与修改说明。ExtremeRush 重做包围、进气口、灯组、尾翼、轮胎、仪表台、方向盘、材质、贴图与车轮层级。移除原车牌和胎侧商标图。先前表格记录 2de5c2c 及更早版本的情况。

## 9. 海景直道 ER-008（当前）

核对于 2026-12-28。以下三套外部资源由 [Poly Haven](https://polyhaven.com/license) 以 [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/legalcode) 提供，可修改、随付费或免费产品分发及商用，无强制署名。游戏运行不调用素材站。开发阶段使用[官方文件接口](https://polyhaven.com/our-api)读取元数据和原文件地址，仅使用资源本体，不使用站点缩略图。

| 源资产及链接 | 作者 | 运行包中使用的改编内容 |
| --- | --- | --- |
| [Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) | Greg Zaal 摄影，Jarod Guest 天空编辑 | `sky.webp`，4K 辐射度图提取上半球，压缩高光、调色，匹配太阳和车漆反射 |
| [Aerial Asphalt 01](https://polyhaven.com/a/aerial_asphalt_01) | Rob Tuytel | `road.webp`、`road-n.webp`、`road-r.webp`，补充轮迹、标线、接缝，调整法线和粗糙度 |
| [Coast Sand Rocks 02](https://polyhaven.com/a/coast_sand_rocks_02) | Rob Tuytel | `stone.webp`、`stone-n.webp`，调色、缩放，按坡高与植被重新着色 |

`game-engine/assets/coast/botanical.webp` 由本项目脚本绘制棕榈羽叶、灌木与柏树，无第三方输入。门架、建筑、植被网格、山脊、路牌和海水着色器为项目代码制作。七张 WebP 均在 `game-engine/assets/coast/`，随游戏本地脚本分发。六个外部原文件的 SHA-256 和直接下载地址构造规则见 [离线生产脚本](../game-engine/scripts/coast/bake.py)，校验失败会停止生成。运行包不依赖原始 HDR 或 Python。

## 10. 展厅、赛事与界面字体（当前）

2026-12-28 从 Fontsource npm 分发包取得以下两套 WOFF2。两者均采用 [SIL Open Font License 1.1](https://openfontlicense.org/)，允许商用和随应用分发。随字体保留原版权和完整许可，不单卖字体，不把保留名称用于改编字体。游戏逻辑不受 OFL 约束。

| 包与原作者 | 处理、位置及版权 |
| --- | --- |
| [@fontsource/barlow-condensed 6.0.1](https://www.npmjs.com/package/@fontsource/barlow-condensed/v/6.0.1) · [Barlow Project](https://github.com/jpt/barlow) | © 2017 The Barlow Project Authors。直接用 Latin 800 italic，文件 `static/er008/type/barlow-condensed-800i.woff2`。[许可全文](../static/er008/type/OFL-Barlow.txt) |
| [@fontsource-variable/noto-sans-sc 6.0.0](https://www.npmjs.com/package/@fontsource-variable/noto-sans-sc/v/6.0.0) · [Noto CJK](https://github.com/notofonts/noto-cjk) | © 2014–2021 Adobe，保留名 “Source”。用 fontTools 对简体中文 WOFF2 按标题字表取子集，固定 900 字重，改名为 ER Heading，输出 `static/er008/type/er-heading.woff2`。[许可全文](../static/er008/type/OFL-NotoSansSC.txt) |

[字形脚本](../game-engine/scripts/type/subset.py) 仅离线使用。Python 需 fontTools 与 Brotli，参数指向解包后含上述两个包的 `node_modules`。构建时把同一份 WOFF2 与版权声明嵌入 WebView 样式，另附两份 OFL 原文。设置页面提供可离线展开的许可文本。

`static/er008/events/1.jpg` 至 `5.jpg` 来自本项目的 Three.js 实时场景，使用第 8 节改编模型及第 9 节的海景素材，源为 [赛事拍摄脚本](../game-engine/scripts/photography.mjs)。`static/er008/head.webp` 来自[独立展车前灯特写](evidence/er008_codex/review/head.jpg)，缩至 1600 × 900 并转 WebP。模型署名与改编说明同时展示在游戏的「设置 → 署名与许可」。界面图标、车库布景和样式由本项目编写。

## 11. ER-011 大型地图与离线测试包

三条路线、分区地形、建筑、桥隧断面、标识图集、三维车流、机械装置、海水和天空效果均由项目的 [地图代码](../game-engine/src/maps/) 在本地生成。地图配置见 [Sky](../game-engine/src/maps/courses/Sky.ts)、[Forge](../game-engine/src/maps/courses/Forge.ts) 和 [Bay](../game-engine/src/maps/courses/Bay.ts)。测试包矢量图标为[本项目绘制](../game-engine/scripts/maps/android/res/drawable/track.xml)。本轮没有购买、下载或添加新的第三方模型、声音、字体或纹理。

- `static/er011/sky-ring.jpg`、`iron-inferno.jpg`、`coast-rush.jpg` 为 [Three.js 场景摄影](../game-engine/scripts/maps/photograph.mjs)，含第 8 节的 CC BY 4.0 赛车改编和第 9 节的 CC0 环境材质。来源、商用许可、修改范围和署名条件见[车辆制作记录](../game-engine/assets/car/ER008-GT.md)。截图单独分发时也请附上原车署名和改动说明。
- 同目录三个 SVG 使用 [map metadata](../game-engine/scripts/maps/meta.ts) 从项目路线采样生成。图册、地图全景和实测截图由项目生成，沿用相同授权和署名。
- 延用第 10 节字体及其 OFL。静态资源、GT 和引擎原有授权不变。仅开发时使用本机 HBuilderX 的编译工具，不把 Android SDK、签名密钥或打包工具加入资产目录。
