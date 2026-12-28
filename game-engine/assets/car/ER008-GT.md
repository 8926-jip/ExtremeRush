# ER-008 GT · 商业使用和制作记录

本目录的 `ER008-GT.glb` 是授权改编的概念赛车。原始车身、座舱、门窗、后视镜和轮圈来自已建模的 [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept)，2024，Eric Chadwick / Darmstadt Graphics Group GmbH。原案由 Unity Fan 以 CC0 公开，上游重制版采用 [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/legalcode)。请保留 [metadata.json](metadata.json)、[LICENSE.md](LICENSE.md)、[上游来源记录](SOURCE.md)。

CC BY 4.0 允许商用、再分发、改编和随应用发布。再分发应保留署名、来源、许可链接并表明改动，不暗示上游背书，不对该资产添加妨碍许可权利的限制。商标不在授权内。发布版只导入供体图像索引 2 的环境光遮蔽图（AO），仪表图已重新绘制，不带原车牌、原胎侧或旧商标图。胎侧字样和车牌用 Pillow 绘制为位图，未分发字库。其余车漆、碳纤维、胎纹、灯组和导流件均在此项目离线制作。未购买资产。

> ER-008 GT is adapted from “Car Concept” © 2024 Eric Chadwick / Darmstadt Graphics Group GmbH, via [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). ExtremeRush modified the body, aerodynamics, lights, wheels, dashboard, steering wheel, materials, textures, transforms and rig. Original marks removed.

## 重建

日常运行只需要已签入的派生 GLB。需要修改模型时，在 game-engine 目录使用 Node 22、Python 3.12、NumPy 2.5.1 和 Pillow 13.0.0。安装锁文件依赖后执行以下命令。

```powershell
npm run model
npm run test:review
```

- `scripts/gt/body.py` 先校验供体 SHA-256。曲面剪裁在三角面内插值位置、法线与 UV。输出坐标为米，Y 向上，车头沿 −Z，轮胎接触地面为 Y=0。
- `scripts/gt/gt.py` 切出前后格栅、制动风道、翼子板散热口、门下进气口，生成独立前后保险杠、双层灯具、碳纤维分流板、端板、翼型、排气口、扩散器及轮胎剖面。原始静态轮组姿态已去除。Steer 负责转向，Spin 仅带轮胎、轮圈和制动盘，Fixed 卡钳与 Spin 同级。DriverEye 为第一人称眼位，验证器的 NODE_EMPTY 是刻意保留的定位节点。
- `scripts/gt/interior.py` 重建仪表台、仪表屏、缝线、风口、固定换挡拨片及独立方向盘。正式 GLB 为 5,130,840 字节，SHA-256 为 `b1d681fb98fbef41a0bc18fe7298f6952267c578085b9118d6513509f7857768`。
- `scripts/gt/finish.mjs` 在离线构建中使用 meshoptimizer 简化指定部件，锁定网格边界，保留外壳曲面。经 Khronos glTF Validator 检查后才写入派生文件。供体不改写。完整中间网格位于 `dist/workshop/`，不参与打包。
- `npm run review` 生成独立 `dist/review/index.html`，可直接用桌面浏览器打开。拖动环绕、滚轮或双指缩放。净图模式双击恢复。测试使用本机 Chrome，16 个机位的实拍和原始测量写入 `../docs/evidence/er008_codex/interior-review/`。验证器 0 错误、0 警告，两个提示对应 DriverEye 和 768 × 192 的仪表贴图。
