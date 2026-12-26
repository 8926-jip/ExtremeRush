# ER-008 视觉整改 · 资产与显示审计（AUDIT）

> 审计时间：2026-12-26。审计依据：项目文件实际内容、真实渲染截图（`docs/evidence/stage6_*` 为整改前、`docs/evidence/er008_*` 为整改后）、Git 历史；不含任何推测或「报告美化」。

## 1. 现有 3D / 媒体资产审计表

| 项目 | 当前实际情况（文件级检查） | 判定 | 整改方案 |
| --- | --- | --- | --- |
| GLB / GLTF / OBJ / FBX 模型文件 | **0 个**（全仓库检索，排除 docs 证据图后无任何模型文件） | — | 外部候选见 `ER008_CAR_REVIEW.md`；正式版本仍用原创程序化模型 |
| 贴图 / 音频文件（png/jpg/webp/hdr/mp3/…） | 业务代码目录 **0 个**；仅 `docs/evidence/` 证据截图、`static/previews/`（本轮由引擎实拍生成）与 H5 平台生成文件 | — | 预览图为本项目引擎渲染的自有截图；其余全部运行时 Canvas / Web Audio 生成 |
| 赛车模型 `CarModel.ts`（整改前，阶段 6 版） | 挤出侧轮廓 + 盒体玻璃 + 盒体尾翼/扩散器 + 圆柱车轮；低模感源于「挤出 + 盒体拼接」与单层贴图 | **替换**（已于 ER-008a 换为放样候选 V1，本轮继续迭代为 V2；最终是否通过需用户审核，见审核报告） | 截面放样（loft）车身/座舱罩 + 独立玻璃面 + 宽体轮眉 + 翼型尾翼 + 原型灯组 + Lathe 轮胎 + 双五辐轮毂/刹车盘/卡钳 + 程序化金属漆/碳纤/玻璃材质 |
| 轮胎 / 轮毂 / 刹车 | 整改前：圆柱轮胎 + 5 根盒体辐条；ER-008a 起：Lathe 胎肩胎壁 + 10 辐轮毂 + 刹车盘 + 卡钳（V2 放大到 R0.36m、5 组双辐） | 整改中（用户审核待定） | 继续细化辐条造型 / 胎壁文字 / 卡钳造型；或替换为经授权的高质量 GLB |
| 车灯 | 整改前：两个长方盒；ER-008a/V2：贯穿尾灯条 + 灯刃 + 倒车灯 + 头灯主透镜 + Y 形日行灯 + 前雾灯 + 加色光晕平面 | 整改中 | 可继续细化灯腔与内部结构 |
| 车窗 | 整改前：半透明盒体；ER-008a：从座舱罩放样网格提取玻璃区域并外扩 12mm，深色高反射不透明玻璃 | 保留（改进型） | 可加黑边 / 密封条 |
| 车漆材质 | 整改前：单色 clearcoat；V2：`MeshPhysicalMaterial` + 程序化颗粒 roughnessMap + 涂装 map（底色/双条拉花/肩线/分缝线）+ clearcoat 1.0 + 环境反射 1.35 + 金属度 0.68 | 保留（改进型） | 需更真实金属漆需光照/反射探针级打磨，见审核报告「未解决问题」 |
| 碳纤材质 | 整改前：纯黑 Standard；V2：斜纹编织 Canvas 贴图 + clearcoat 0.85 的 Physical 材质 | 保留 | 同材质一并审核 |
| 展示环境（主菜单 / 车库） | 整改前：DOM 纯色背景 + 文字按钮、参数卡；ER-008a 起：全屏 3D 展厅（`showroom.html` + 影棚反射/灯架/灯带/品牌墙/转台/浮尘/三灯位/拖拽旋转/换车） | **替换完成**（ER-008a） | 本轮补充影棚建筑层次（顶灯架/墙面灯带/品牌墙/立柱），见 `docs/evidence/er008_menu.png`、`er008_garage.png` |
| 关卡选择页 | 整改前：纯文字卡片；ER-008a：全屏实景预览（5 张由真实引擎渲染的 1024×576 JPEG，`static/previews/`）+ 左侧赛事详情/右侧缩略列表/锁定与评级状态 | **替换完成** | 见 `docs/evidence/er008_levels.png` |
| 海景直道场景（示范赛道） | 整改前：纯色海面 + 圆锥岛 + 简化路灯；ER-008a：`CoastShowcase.ts`（天空穹顶/太阳、海面着色器（深浅/波光/浪花/雾化）、两侧噪声地形与岬角、4 组远山、W 型护栏+立柱+反光片、红白震动带、弯臂路灯+光晕+光池、3 座指路龙门、3 块原创广告牌、旗阵、灯塔、帆船、棕榈/礁石/灌木实例化、高清沥青贴图） | **替换完成（仅 coast）** | 其余 4 关**未批量套用**（按要求样板未审核前不批量推广）；见 `er008_coast_design.png` |
| 性能预算 | 车辆 13,916 三角面 / 31 网格 / 18 材质；展厅 55 draw calls / 29,484 三角形（含影棚）@1600×900；海景直道 106 draw calls / 约 10.8 万三角形（含阴影通道统计 21.8 万）@1280×576；全部桌面无头 48–60 FPS | 见报告 | 真机帧率 NOT TESTED |

结论：**项目不存在任何外部 GLB/GLTF/贴图/音频文件**，此前所有视觉资产 100% 为程序化生成；整改的根因不是「贴图没换」，而是表现方式与设计层面过于原型化。本轮已按「真实 3D 场景 + 实景预览 + 统一设计语言」替换四个主要界面与示范赛道；赛车模型候选仍未达「成熟商业超跑」标准，如实列为待审核/未通过，并给出资源缺口结论（见 `ER008_CAR_REVIEW.md`）。

## 2. 整改前问题清单（对应用户截图与桌面复核）

| 编号 | 问题 | 根因（代码层） | 本轮处理 | 状态 |
| --- | --- | --- | --- | --- |
| V1 | 主菜单是纯色背景 + 文字按钮，无赛车主视觉 | `pages/index/index.vue` 为纯 DOM 渐变背景页面 | 改为 `web-view` 加载 `showroom.html?mode=menu`：3D 展厅 + 旋转赛车 + 品牌大字 + 卡钳式斜切按钮 + 最佳/关卡进度 | PASS（桌面/H5 实测） |
| V2 | 车库只有参数卡，没有 3D 车 | `pages/garage/garage.vue` 纯 DOM | 改为 `showroom.html?mode=garage`：3D 实车居中、拖拽旋转、车辆列表点选即时换车、4 项升级实时更新数值与扣费 | PASS（H5 E2E T03–T07） |
| V3 | 关卡选择只有文字卡片 | `pages/levels/levels.vue` 纯文字卡 | 重写为全屏实景预览 + 赛事信息（玩法/难度/时限/跌落/金币/评级线/最佳/解锁）+ 右侧缩略赛道列表 | PASS（T08–T11） |
| V4 | 赛车模型明显低模 | 挤出 + 盒体拼接 | 放样车身/座舱罩 + 宽体轮眉 + 翼型尾翼 + 新灯组/排气/轮毂 + 涂装/金属漆/碳纤/玻璃材质（候选 V2） | **待用户审核**（自检：仍未达商业超跑，见审核报告） |
| V5 | 场景周边空旷、远景简单 | 只有少量盒体装饰 + 圆锥岛 | 海景直道专项场景（地形/海面着色器/远山/植被/护栏/路灯/广告牌/灯塔等） | PASS（仅示范关；其他关未推广） |
| V6 | 道路/护栏/天空无整体设计 | 单一贴图 + 纯色天空 + 平面护栏 | 高清沥青 + 标线/轮迹/路肩 + W 型护栏 + 天空穹顶与海面着色器 + 统一金色时刻氛围 | PASS（coast） |
| V7 | UI 像网页模板 | 各页各自为政的渐变卡片 | 统一设计语言：暗夜碳黑底 + 橙色速度斜切 CTA + 青色辅助 + 斜体超粗标题 + 切角面板 + 统一 SVG 品牌标 | PASS（菜单/车库/赛事/设置，H5 截图复核） |
| V8 | 品牌视觉与交互不统一 | 无品牌标识、无动效 | 原创六边形 ER 标（内联 SVG）、统一字号/间距/切角、按钮按压、拖拽旋转、扣费提示、锁定拦截 | PASS（桌面/H5） |
| V9 | 横屏布局与沉浸显示 | manifest 未配置状态栏/安全区；页面各自处理 | `manifest.json` 增补 `app-plus.statusbar(style:light, background:#05070B, immersed:false)`、`safearea`、`bounce:none`；`pages.json` 全部页面 `titleNView:false` + `bounce:none`，背景 `#05070B`；所有新页面使用 `env(safe-area-inset-*)` | 代码 PASS；**Android 真机 NOT TESTED** |
| V10 | 无资源清单 / 版权记录 | 仅有阶段 6 记录 | 更新 `ASSET_LICENSES.md` / `THIRD_PARTY_NOTICES.md`：记录外部候选评估（未入库）、本轮全部新增均为项目自有程序化内容 | 完成 |

## 3. 新增 / 修改的核心文件

- 引擎：`src/vehicle/CarModel.ts`（V2 候选）、`src/track/CoastShowcase.ts`（新，仅 coast）、`src/track/Track.ts`、`src/gameplay/RacingScene.ts`、`src/showroom/Showroom.ts`（新）、`src/showroom/main.ts`（新）、`src/carviewer/main.ts`（新）、`src/main.ts`（0.8.0）、`public/showroom.html`（新）、`public/carviewer.html`（新）、`vite.showroom.config.ts`（新）、`vite.carviewer.config.ts`（新）、`scripts/copy-html.mjs`、`package.json`（build 三次 vite）。
- 外壳：`common/showroomBridge.js`（新）、`common/progress.js`（导出 sanitize）、`pages/index/index.vue`、`pages/garage/garage.vue`（改为 web-view 宿主）、`pages/levels/levels.vue`（重写）、`pages/settings/settings.vue`（重着色）、`App.vue`、`manifest.json`、`pages.json`。
- 资产：`static/previews/1-coast.jpg` … `5-physics.jpg`（由 `verify` 同源脚本用真实引擎在 5 关现场渲染、隐藏 HUD 后截取，约 256KB）。
- 构建产物：`hybrid/html/game/assets/game.js` 765,207 B、`showroom.js` 629,130 B、`carviewer.js` 620,492 B；`showroom.html` 24,008 B、`carviewer.html` 8,369 B、`index.html` 28,041 B。**无新增 npm 依赖**（仍为 three 0.188.0 / vite 8.4.6 / typescript 5.9.3）。

## 4. Android 显示审查结论

| 检查项 | 现状 | 处理 | 状态 |
| --- | --- | --- | --- |
| 横屏方向 | 阶段 1 起 `pageOrientation: landscape` | 保留 | PASS（阶段 1–6 真机有横屏记录；本轮未重测） |
| 状态栏 | 整改前默认浅色/系统默认；深色场景下状态栏不协调 | `manifest.json` 设置浅色图标 + 背景 `#05070B` 与内容融为一体；未使用 immersed（避免与未知 env safe-area 冲突导致顶栏被时钟遮挡） | 配置 PASS；真机 NOT TESTED |
| 导航栏 | 所有页面 `navigationStyle: custom` | 进一步对全部页面 `app-plus.titleNView=false`、`bounce:none` | 配置 PASS；真机 NOT TESTED |
| 沉浸式全屏 | 状态栏保留、内容全屏贴边并尊重安全区；页面内 UI 统一使用 `env(safe-area-inset-*)` | 新增页面遵守；手势条/系统返回键留阶段 7 | 部分；真机 NOT TESTED |
| 页面尺寸适配 | 844×390 / 1280×576 / 1600×900 实测三档；CSS 使用 clamp + 短屏媒体查询（≤430px 高度） | 展厅、赛事页、车辆审核页均已在 844×390 与 1280×576 截图检查，无裁切/溢出 | 桌面 PASS；真机 NOT TESTED |
| 触摸区域 | 按钮最小高度 30–44px、斜切按钮 pointer 区域完整；拖拽使用 Pointer Events + 捕获 | 实测拖拽旋转 yaw 变化（T02） | H5 PASS；真机 NOT TESTED |
| 返回操作 | 车库/主菜单通过宿主 `uni.reLaunch('/pages/index/index')`；赛事/设置 `navigateBack` | 兼容页面栈差异 | H5 PASS；真机 NOT TESTED |
