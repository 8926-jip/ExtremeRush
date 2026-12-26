# CarConcept.glb — 资产来源与授权记录

- 资产名称：Car Concept（Khronos glTF-Sample-Assets 示例资产，Model "CarConcept"）
- 文件：`CarConcept.glb`（glTF 2.0 Binary，11,778,688 字节，sha1 `e2fec36c5b3353614f720b17fbaa0248cde51368`）
- 原始下载地址：https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept （`glTF-Binary/CarConcept.glb`）
- 获取时间：2026-12-27（GitHub 直连下载超时，改用 jsDelivr 镜像 `https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/CarConcept/glTF-Binary/CarConcept.glb` 完整拉取，字节数 11,778,688 与 GitHub API 列出的文件大小一致）
- 作者 / 版权方：Eric Chadwick（美术与整理），Darmstadt Graphics Group GmbH（所有者）。上游 README 说明：模型源自 Sketchfab 上由 Unity Fan 发布的公有领域（CC0）概念车 "Free Concept Car 004"（https://sketchfab.com/3d-models/free-concept-car-004-public-domain-cc0-4cba124633eb494eadc3bb0c4660ad7e），经重拓扑 UV、烘焙 AO、RapidPipeline 优化后整理为规范 glTF。
- 许可证：**Creative Commons Attribution 4.0 International（CC-BY 4.0）** — https://creativecommons.org/licenses/by/4.0/legalcode
- 商业使用条件：允许商用、修改、再分发、随 APK 分发；要求署名（作者 / 版权方 / 许可证链接 / 是否修改）；无 ShareAlike、无禁止商业条款。
- 署名要求（已在 `docs/ASSET_LICENSES.md` 第 7 节与 `docs/THIRD_PARTY_NOTICES.md` 登记）：
  "Car Concept" by Eric Chadwick / Darmstadt Graphics Group GmbH, from Khronos glTF-Sample-Assets, licensed under CC-BY 4.0; modified by ExtremeRush (materials, plate, scale, wheel pivots).
- 商标排除：上游 LICENSE.md 注明 "This license excludes logos and associated trademarks" —— 模型自带的 `License` 材质（车牌）使用 Khronos Group 商标 Logo 贴图，不在 CC-BY 授权范围内。本项目在运行时（`src/vehicle/CarGltf.ts` → `createPlateTexture()`）把该材质贴图替换为本项目原创车牌（EXTREME RUSH ER·008），游戏内不渲染 Khronos 商标；原始 GLB 文件仅为上游原样存档，不直接展示其中商标贴图。
- 本项目所做修改：
  1. 玻璃材质由 `KHR_materials_transmission` 改为透明高反射清漆玻璃（避免移动端额外渲染通道）；
  2. 车牌贴图替换为原创车牌（去除 Khronos 商标）；
  3. 车身主漆 / 副漆 / 座椅材质按 3 辆可玩车辆重新着色（橙 / 红 / 蓝）；
  4. 统一缩放到 4.55m、贴地、车头朝 -Z；为 4 个车轮建立「转向枢轴 → 滚动枢轴」两层节点（`ER_STEER_*` / `ER_SPIN_*`）；
  5. 由 `scripts/embed-car.mjs` 以 base64 内嵌为 `assets/carconcept-data.js`（供三个页面共用，适配 Android WebView `file://`）。
- 本目录同时保存上游 `LICENSE.md` 与 `metadata.json` 原文，供核查。
