# ER-008 GT 独立展车与接入前验收

本页保留首轮实拍。当前 195,763 面版本见[驾驶舱独立复验](ER008_CODEX_INTERIOR.md)与[接入结果](ER008_CODEX_FINAL.md)。

2026-12-28 · 接管基线和退化场景见 [原车审计](ER008_CODEX_ASSET_AUDIT.md)。本记录在改动正式比赛及菜单入口之前完成，结论限于开发侧可视验收与桌面运行。

![Three.js 展车](evidence/er008_codex/review/studio.jpg)

## 交付和复核方式

- 二进制 [ER008-GT.glb](../game-engine/assets/car/ER008-GT.glb)，SHA-256 为 `52aa3ab0d5b2ea8e06cd3a1c8c51b44b92e2a6f97745cd11bc315eb852cada28`。授权改编自 Eric Chadwick / Darmstadt Graphics Group GmbH 的 Car Concept。商用、署名与改动说明见 [来源记录](../game-engine/assets/car/ER008-GT.md)。
- 制作工具位于 `game-engine/scripts/gt/`。开发阶段只写独立的 `game-engine/dist/review/`。页面源为 `game-engine/review.html`、`src/review/{main,Studio}.ts`、`src/vehicle/GTAsset.ts` 和 `scripts/build-review.mjs`。从 game-engine 运行 `npm run test:review`，用 Chrome 打开生成的 index.html。无网络依赖。
- 所有图像为 Chrome 加载 GLB 后的页面截图。完整测量见 [measurements.json](evidence/er008_codex/review/measurements.json)。净图模式只隐藏页面控件，没有后期修图。

## 视觉验收

| 检查 | 结果 | 实际观察与证据 |
| --- | --- | --- |
| 首版光照与接缝 | FAIL | 过曝，侧裙和灯条可见开口。重建端盖和扫掠剖面，缩小影棚主灯，改用渐变长条灯反射。 |
| 初版减面 | FAIL | 151,318 面版本在翼子板出现黑点。沿该像素检查射线，内门板紧贴车壳，简化后穿插。退回外壳原拓扑并内收座舱边缘。 |
| 曲面与轮拱 | PASS | [左侧](evidence/er008_codex/review/side.jpg) · [右侧](evidence/er008_codex/review/right.jpg) · [俯视](evidence/er008_codex/review/top.jpg)。肩线、门缝、镜壳与轮拱连续，前轮已回正。 |
| 车身比例及漆面 | PASS | [左前](evidence/er008_codex/review/hero.jpg) · [右前](evidence/er008_codex/review/starboard.jpg) · [冰银](evidence/er008_codex/review/silver.jpg)。约 4.76 × 2.17 × 1.34 米，宽含镜壳、高含尾翼。金属漆清漆层可读，明暗反射随曲面变化。 |
| 车轮与制动 | PASS | [特写](evidence/er008_codex/review/wheel.jpg)。多辐轮圈、中心锁、胎侧、钻孔刹车盘、独立卡钳。四轮接地点误差小于 0.1 mm。转向时卡钳不随滚动轴旋转。 |
| 格栅与灯组 | PASS | [正面](evidence/er008_codex/review/front.jpg) · [前灯](evidence/er008_codex/review/head.jpg) · [尾灯](evidence/er008_codex/review/tail.jpg)。独立包围、内凹风道、百叶与蜂窝格栅、日行灯、分段投射器、外透镜、两道制动灯光导。 |
| 车窗及侧进气口 | PASS | [肩线与侧窗](evidence/er008_codex/review/body.jpg)。挡风、三角窗、门窗和后窗保留独立网格，带有色透明清漆；车内可见，未启用高开销折射。 |
| 尾部 | PASS | [左后](evidence/er008_codex/review/rear.jpg) · [右后](evidence/er008_codex/review/aft.jpg) · [背面](evidence/er008_codex/review/back.jpg) · [翼型与端板](evidence/er008_codex/review/wing.jpg)。立柱落在后盖，两侧对称，扩散器、排气口、灯组与原创车牌可区分。 |

## 运行验证

测试设备为 Windows 主机上的 GTX 1650，Chrome 159.0.8154.113，ANGLE Direct3D11，原生桌面 1600 × 900 和 [844 × 390 横屏模拟](evidence/er008_codex/review/compact.jpg)。

| 项目 | 结果 | 数值或方法 |
| --- | --- | --- |
| 模型合规及坐标 | PASS | Khronos validator 0 错误、0 警告，1 条提示来自空定位节点 DriverEye。车头 −Z，轮距中心前轴 z ≈ −1.311，后轴 z ≈ 1.613。 |
| Three.js WebGL 2 | PASS | GLB 4,821,680 字节、181,526 面，90 网格、24 材质、6 贴图。纹理按 RGBA8 全 mip 链估算 10.33 MiB，不含帧缓冲与环境。单次数据解析 57 ms，含页面启动和首次着色器编译的首帧 2895 ms。 |
| 环绕与镜头 | PASS | 自动环绕实测 6.30 弧度，用时 37.73 秒，结束时近期采样 60 FPS。14 个预设画面可区分。首帧含阴影及反射 252 次调用，静止时停止重复绘制。 |
| 拖动与缩放 | PASS | 鼠标拖动、滚轮、按钮、Chrome 双指事件。双指放大使相机距离由 6.26 降至 3.31 m。 |
| Android WebView 与真机触摸 | NOT TESTED | 以上均为桌面证据，未据此判断真机帧率、触控或发热。 |

**接入判断 · PASS**。该 GLB 作为本轮主菜单、车库和玩家赛车的统一候选，进入适配层验证。此结论不包括正式游戏回归、Android 发布验收或用户本人验收。
