# ER-008 GT 驾驶舱复验

[首轮展车](ER008_CODEX_CAR_REVIEW.md)通过后，在[实际比赛第一人称](evidence/er008_codex/rendercheck/cockpit.jpg)中发现静态方向盘和简化仪表台不适合贴近观看。以下为追加建模后的独立复验，候选文件先放在 `game-engine/dist/workshop/GT-candidate.glb`，独立页面在 `game-engine/dist/candidate/index.html`，复验阶段尚未覆盖正式 GLB。

![驾驶位](evidence/er008_codex/interior-review/driver.jpg)
![方向盘](evidence/er008_codex/interior-review/rim.jpg)

## 制作

沿用同一份商用许可和外壳。保留驾驶座、车门、立柱、踏板和原车的固定舱体。拆除供体静态方向盘、仪表台与显示屏，新增 `game-engine/scripts/gt/interior.py`。以实车挡风边界放样曲面仪表台，单独制作皮料微粒、缝线、碳纤维饰板、金属风口、拨片、弧形屏和带定位条的非圆形握把。固定转向柱下设独立的 `SteeringRim` 子节点，拨片在柱上，方向盘绕局部 Z 轴转动。原车仪表图已替换为本项目绘制的静态表盘。外部贴图仅保留供体的 AO。

- `scripts/gt/{body,gt}.py` 输出眼位、转轴和曲面数据。眼位为 (0, 1.063, −0.185) 米。轮距、轴距、碰撞几何与外壳包围盒未变。
- `scripts/gt/finish.mjs`、`scripts/{build-review,check-review}.mjs` 都支持 `--candidate`。候选测试对比页面载荷和二进制原件，检查四个轮胎接地、制动卡钳层级、方向盘转轴与固定拨片层级。
- `src/review/main.ts` 扩充为 16 个机位，含驾驶位和方向盘，使用同一 GLB。

## 评审结论

| 项目 | 结果 | 证据 |
| --- | --- | --- |
| 初版驾驶位 | FAIL | 面板封口三角面穿过屏幕，方向盘上沿压住车速。增加封口曲面采样，调低轮轴、压平轮缘上弧，调整眼位。 |
| 第二版近景 | FAIL | 两侧通风叶片越过金属边框。按六边形开口独立设定每排长度，缩小碳纤维编织尺寸，补充按键标记。 |
| 修正后内饰 | PASS | [驾驶位](evidence/er008_codex/interior-review/driver.jpg)清晰显示静态数字、挡位和灯带。[斜向特写](evidence/er008_codex/interior-review/rim.jpg)可区分两种握把材质、换挡拨片、转向柱和缝线。 |
| 外壳、玻璃与车轮 | PASS | [前 45°](evidence/er008_codex/interior-review/hero.jpg) · [正面](evidence/er008_codex/interior-review/front.jpg) · [侧面](evidence/er008_codex/interior-review/side.jpg) · [车轮](evidence/er008_codex/interior-review/wheel.jpg) · [后侧](evidence/er008_codex/interior-review/rear.jpg) · [车尾](evidence/er008_codex/interior-review/back.jpg) · [车身](evidence/er008_codex/interior-review/body.jpg)。未见仪表穿出车壳。 |
| GLB 与交互 | PASS | [原始测量](evidence/er008_codex/interior-review/measurements.json) · 0 错误、0 警告，2 个提示为眼位空节点和 768 × 192 的内嵌仪表图。WebGL 2 支持该尺寸。桌面完成整圈旋转 6.30 弧度、拖动、缩放、双指模拟、静止停绘及[窄屏](evidence/er008_codex/interior-review/compact.jpg)。 |
| Android | NOT TESTED | 仅桌面 Chrome 159 / GTX 1650。 |

准入文件 SHA-256 为 `b1d681fb98fbef41a0bc18fe7298f6952267c578085b9118d6513509f7857768`，5,130,840 字节，195,763 三角面，106 网格，27 材质，7 张内嵌图，贴图估计 9.83 MiB。本轮内部视觉准入 **PASS**，随后已在正式比赛中另测[动态转向、仪表读数和上坡视野](ER008_CODEX_FINAL.md)。
