# 第三方组件与许可证清单（THIRD_PARTY_NOTICES）

现行版本的模型、海景资源、字体与随包署名见第 8 至 10 节。设置页可离线查看版权说明和软件许可。以下早期记录仅适用于对应阶段。

- 维护时间：2026-12-26（阶段 6；**阶段 6 未新增任何 npm 依赖或第三方文件**——新赛车模型 / 粒子特效（自写 GLSL 着色器）/ 水面与云海等程序化贴图 / 音效与背景音乐（Web Audio 实时合成）均为项目自有代码，未引入任何后处理库（EffectComposer、Bloom、音频库均未使用），`package.json` 与 `package-lock.json` 未变；阶段 4、5 同样未新增依赖，仅 ER-005c 新增随 APK 分发的官方 `uni.webview.js` 1.5.8（Apache-2.0），见第 2.1 节）
- 维护规则：**每次新增 npm 依赖、原生插件、SDK 或第三方素材，必须同步更新本文件与 `ASSET_LICENSES.md`**。正式发布 APK 前须完整复核。
- 范围：本文件只记录「第三方」；本项目自研代码与自研素材见 `ASSET_LICENSES.md`。

## 1. 游戏引擎（game-engine）直接依赖

| 名称 | 版本（锁定） | 用途 | 来源 | 许可证 | 允许商用 | 需署名 | 允许修改 | 其他限制 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three | 0.188.0 | Three.js 3D 渲染库（**会被打包进 APK 产物**）；阶段 2 另使用包内 `examples/jsm/utils/BufferGeometryUtils.js`（`mergeGeometries`），与核心库同属 MIT 许可 | https://threejs.org / https://github.com/mrdoob/three.js | MIT（© 2010-2026 three.js authors） | 是 | 是（MIT 要求保留版权与许可声明） | 是 | 产物内须保留版权与许可声明（见第 4 节） |
| vite | 8.4.6 | 构建工具（仅开发机使用，不进入产物） | https://vite.dev | MIT | 是 | 是 | 是 | 无 |
| typescript | 5.9.3 | 类型检查（仅开发机使用，不进入产物） | https://www.typescriptlang.org | Apache-2.0 | 是 | 是（含 NOTICE 要求） | 是 | 无 |
| @types/three | 0.188.0 | three 的 TypeScript 类型声明（仅开发机使用，不进入产物） | https://github.com/DefinitelyTyped/DefinitelyTyped | MIT | 是 | 是 | 是 | 无 |

> 版本通过 `game-engine/package.json` 精确锁定（无 `^`/`~`），并由 `game-engine/package-lock.json` 固化依赖树。

## 2. 传递依赖（由上述包自动安装，均为构建期/类型期使用，不进入 APK 产物）

已核实运行时产物 `hybrid/html/game/assets/game.js` 中只包含 three 核心代码及包内工具 `BufferGeometryUtils`（Rapier、meshoptimizer、tween.js、GLTFLoader 等均未被打入，grep 结果为 0）。阶段 2、3、4 均未修改 `package.json` 依赖。

| 名称 | 许可证 | 用途 | 备注 |
| --- | --- | --- | --- |
| rolldown、@rolldown/binding-win32-x64-msvc、@rolldown/pluginutils、@oxc-project/types | MIT | Vite 8 打包内核 | 仅构建期 |
| lightningcss、lightningcss-win32-x64-msvc | MPL-2.0 | CSS 处理 | 仅构建期；MPL 只约束其自身源文件修改，未随产物分发 |
| postcss、nanoid、picomatch、tinyglobby、fdir、napi-windows-process-start-time | MIT | 构建期工具依赖 | 仅构建期 |
| picocolors | ISC | 终端着色 | 仅构建期 |
| detect-libc | Apache-2.0 | 平台探测 | 仅构建期 |
| source-map-js | BSD-3-Clause | Source map | 仅构建期 |
| @dimforge/rapier3d-compat（Apache-2.0）、@tweenjs/tween.js（MIT）、meshoptimizer（MIT）、fflate（MIT）、@types/stats.js（MIT）、@types/webxr（MIT） | 见左 | @types/three 的类型引用依赖 | **仅类型检查期**，不进入产物；未来若实际引入 Rapier 物理引擎需单独重新评估性能/体积/许可 |

完整依赖树以 `game-engine/package-lock.json` 为准。

## 2.1 随产物分发的第三方 SDK（非 npm，ER-005c 新增）

| 名称 | 版本 | 用途 | 来源 | 许可证 | 允许商用 | 需署名 | 允许修改 | 其他限制 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| uni.webview.js（uni-app JSSDK，web-view 页面与 App 通信） | 1.5.8 | App 端 `uni.postMessage({data})` 经 `plus.webview` 把 `exit` / `result` 消息回传给宿主页面（`@message`） | DCloud 官方 uni-app 仓库（`uni-app-vue2-dev` 分支 `dist/uni.webview.1.5.8.js`，https://github.com/dcloudio/uni-app） | Apache-2.0 | 是 | 是（保留版权与许可声明） | 是（须标注修改） | 文件随仓库存放于 `game-engine/public/vendor/` 与 `hybrid/html/game/vendor/`，构建产物内仅加注来源横幅、未改逻辑；许可证全文见 `docs/licenses/Apache-2.0.txt` |

> 该 SDK 只在 `index.html` 检测到 `window.uni` 不存在时经本地相对路径 `./vendor/uni.webview.js` 同步加载，不经 CDN、不发起网络请求；H5 / 普通 iframe 环境不使用它（直接 `window.parent.postMessage`）。

## 3. 开发工具与平台（非 npm 依赖）

| 名称 | 来源 / 发布方 | 说明 |
| --- | --- | --- |
| HBuilderX 4.87（2025121004） | DCloud（https://www.dcloud.io） | 开发工具，闭源免费；本阶段用于 uni-app 编译、本地 App 资源导出、H5 发行与云打包 |
| uni-app（Vue 3 编译器 / App 运行时） | DCloud（https://uniapp.dcloud.net.cn） | 按 DCloud 官方协议使用；本阶段仅使用免费功能（云打包在 100MB 以内免费） |
| Node.js 22.23.4 / npm 10.9.9 | OpenJS Foundation | 开发机构建环境，不进入产物 |
| Google Chrome 159 | Google | 阶段 1 桌面自动化验证用浏览器，不进入产物 |

## 4. 许可证署名保留事项（发布前检查）

three.js 的 MIT 许可证与 `uni.webview.js` 的 Apache-2.0 许可证均要求分发时保留版权声明与许可声明。正式 APK 发布前需在「关于 / 开源许可」页面（阶段 3 设置页仅含音效与画质，尚未加入许可展示，最迟阶段 7 正式打包前补齐）或随 APK 的 `THIRD_PARTY_NOTICES` 中附上以下内容：

```
three.js
Copyright © 2010-2026 three.js authors
Licensed under the MIT License — https://github.com/mrdoob/three.js/blob/dev/LICENSE

uni.webview.js (uni-app JSSDK) 1.5.8
Copyright DCloud (https://www.dcloud.io)
Licensed under the Apache License, Version 2.0 — 许可证全文见 docs/licenses/Apache-2.0.txt
```

## 5. 明确未引入的依赖（截至阶段 6 / ER-007）

- 未引入任何广告 SDK（符合「第一版不接入广告」）
- 未引入网络请求库 / 后端 SDK / 数据分析 SDK
- 未引入物理引擎（阶段 1–6 均未使用；坡度 / 跳台 / 移动平台 / 碰撞 / 击退冲量 / 车流阻挡全部在自研街机物理中实现；后续如引入 Rapier 等须先复核）
- 未引入后处理 / 粒子 / 音频第三方库：阶段 6 的速度线、粒子池（自写顶点 / 片元着色器）与背景音乐调度器均自研；光晕用加色平面替代 Bloom
- 未使用任何 CDN 资源
- 未使用任何商业游戏素材或来源不明素材
- 阶段 2、3、4、5、6 均未新增任何 npm 依赖（仅使用已锁定的 three / vite / typescript / @types/three）；ER-005c 新增的 `uni.webview.js` 是官方单文件 SDK（非 npm、Apache-2.0），已登记于第 2.1 节；阶段 5 的进度存储使用 uni-app / 浏览器本地存储 API，阶段 6 的音频使用浏览器内置 Web Audio API，无第三方库
- 未引入字体文件、图标库、图片素材、音乐 / 音效文件：阶段 2 起全部贴图为运行时 Canvas 绘制（阶段 4 新增桥板 / 黄黑警示条贴图与 4 套天空主题，同为 Canvas 绘制）；**阶段 3 起音效由浏览器内置 Web Audio API 程序化合成（振荡器 + 噪声缓冲 + 滤波器），阶段 4 新增金币音效，阶段 5 未新增音频，**阶段 6 重写为多挡位引擎声 / 风噪 / 胎噪 / 撞击与巨锤音效 + 原创程序化背景音乐（仍无任何音频文件、无采样、无第三方音频库）**

## 6. ER-008 更新（截至 2026-12-26）

- 未新增任何 npm 依赖或第三方库（构建脚本 `npm run build` 改为连续三次 Vite 构建：游戏主入口 / 3D 展厅入口 / 车辆审核展示入口，共用已锁定的 three、vite、typescript）。
- 全部新增视觉内容（影棚、海岸示范赛道、涂装/碳纤/颗粒粗糙度贴图、品牌 SVG、实景预览图）均为项目自有代码与引擎渲染产出，无外部素材文件。
- 外部候选 CC0 模型（Mint.gg）仅下载用于质量与授权审计，渲染截图留存 `docs/evidence/er008_car/`；**模型本体未进入仓库、未打包入 APK**，页面标注 CC0 1.0 Universal、creditText "Mint"。
- 仍无 CDN、无网络请求、无商业游戏素材、无广告 SDK。

## 7. ER-008 第二轮（2026-12-27）：新增第三方 3D 资产（非软件依赖）

- **新增 npm 依赖：无**（仍为 three 0.188.0 / vite 8.4.6 / typescript 5.9.3，`package.json` 仅新增内嵌脚本 `scripts/embed-car.mjs`，无新包）。
- **新增第三方资产（CC-BY 4.0）**：
  - 名称：Car Concept（Khronos glTF-Sample-Assets，`Models/CarConcept`）
  - 作者 / 版权方：Eric Chadwick / Darmstadt Graphics Group GmbH（源自 Unity Fan 的 CC0 概念车）
  - 来源：https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept
  - 许可证：Creative Commons Attribution 4.0 International（CC-BY 4.0）— https://creativecommons.org/licenses/by/4.0/legalcode
  - 随 APK 分发：是（`assets/carconcept-data.js`，base64 内嵌 GLB）
  - 修改：已修改（材质、车牌贴图、缩放与车轮枢轴；详见 `docs/ASSET_LICENSES.md` 第 7 节）
  - 署名：见 `docs/ASSET_LICENSES.md` 7.1；上游 `LICENSE.md` / `metadata.json` 存档在 `game-engine/assets/car/`
  - 商标：上游许可排除 Khronos 商标/Logo；模型自带车牌贴图为 Khronos Logo，运行时不渲染（已替换为原创车牌）
- **仍未引入**：物理引擎、后处理库、音频库、字体、CDN、网络请求、广告 SDK。

## 8. ER-008 GT

“Car Concept” © 2024 Eric Chadwick / Darmstadt Graphics Group GmbH, via [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted by ExtremeRush for ER-008 GT. Changes include bodywork, lamps, aerodynamics, wheels, dashboard, steering wheel, rig, textures, materials and removal of the upstream marks. [Source notes](../game-engine/assets/car/ER008-GT.md).

仅开发与测试使用 meshoptimizer 0.24.0（MIT，Arseny Kapoulkine）、gltf-validator 2.0.0-dev.3.10（Apache-2.0）、playwright-core 1.55.0（Apache-2.0）。离线 Python 工具使用 NumPy 与 Pillow。这些工具不进入 WebView 运行包。

## 9. ER-008 coastal course

[Poly Haven](https://polyhaven.com/license) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) · “Kloofendal 48d Partly Cloudy (Pure Sky)” by Greg Zaal and Jarod Guest, “Aerial Asphalt 01” and “Coast Sand Rocks 02” by Rob Tuytel. Adapted for the offline coastal course. [Sources and alterations](ASSET_LICENSES.md#9-海景直道-er-008当前).

## 10. ER-008 界面及随包声明

- Barlow Condensed © 2017 The Barlow Project Authors. [SIL OFL 1.1](../static/er008/type/OFL-Barlow.txt). Latin 800 italic via Fontsource 6.0.1.
- ER Heading, a renamed 900-weight subset of Noto Sans SC via Fontsource 6.0.0. Copyright 2014–2021 Adobe, with Reserved Font Name “Source”. [SIL OFL 1.1](../static/er008/type/OFL-NotoSansSC.txt).
- [资源及制作说明](ASSET_LICENSES.md#10-展厅赛事与界面字体当前)。制作工具 fontTools（MIT）和 Brotli（MIT）仅用于本机生成字体，未加入游戏运行时。
- 三维运行时代码包括 three.js 的 GLTFLoader、BufferGeometryUtils 和后处理模块，与 three.js 同属 MIT 许可。构建时从已安装版本拷贝 [MIT 原文](../hybrid/html/game/assets/MIT-three.txt) 和 [uni.webview.js 的 Apache-2.0 原文](../hybrid/html/game/assets/Apache-2.0.txt)。这些许可、两份 OFL 及第 8、9 节的署名可在「设置 → 署名与许可」离线阅读。第 1 至 7 节中与当前不符的描述仅作历史记录。

## 11. ER-011 long courses

The three course previews and the evidence gallery include the ER-008 GT adaptation of [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) © 2024 Eric Chadwick / Darmstadt Graphics Group GmbH, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). ExtremeRush modified the body, aero, wheels, lights, interior, textures, materials and rig. [Changes, credits and terms](../game-engine/assets/car/ER008-GT.md). The Poly Haven CC0 sources and OFL font notices in sections 9–10 still apply. [Map asset record](ASSET_LICENSES.md#11-er-011-大型地图与离线测试包).
