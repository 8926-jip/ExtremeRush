# ER-008 海景直道

[整改前](evidence/er008_codex/integration/high-speed.jpg) · [驾驶实拍](evidence/er008_codex/coast/high-speed.jpg) · [驾驶舱](evidence/er008_codex/coast/cockpit.jpg) · [结果记录](evidence/er008_codex/coast/results.json)

![海景直道](evidence/er008_codex/coast/views/high-312.jpg)

## 改动范围

- [地貌与水面](../game-engine/src/track/CoastShowcase.ts) 使用和 TrackModel 一致的 z = −s，纠正了旧布景 40 m 的偏移、远山绕序、悬空路灯、缺失的近岸海面和反向 smoothstep。折射色按离岸距离过渡，着色器叠加波纹、浪花与太阳反射。护栏内侧 7.5 m，覆盖 s = 10 至 920 m。日照、PMREM 和照片中太阳共用方向。
- [海岸建筑与植被](../game-engine/src/track/CoastLandscape.ts) 以曲线剖面生成退台建筑、内凹玻璃、栏杆、门窗、遮阳及基座。弯曲棕榈、花灌木和树丛逐段实例化，只让近处树木参与阴影。远、中、近景分别采用多层山脊、岬角和沿岸植被。
- [门架](../game-engine/src/track/CoastGates.ts) 使用斜撑桁架、状态灯、分段编号与起终点旗。隧道仅是冲线后的景物。未改变 940 m 路程、900 m 冲线点、4 个检查点、收集判定与原有物理。其余四关沿用原有赛道，通用跟车镜头、接地阴影和粒子限幅适用于所有关卡。
- [赛事实体](../game-engine/src/track/Entities.ts) 为海景关改用浮雕徽章，接近镜头的漏捡物缩小。原有收集坐标与半径保持不变。[接地阴影](../game-engine/src/vehicle/GTContact.ts) 根据轮轴和车底轮廓生成，随车姿态运动，离地隐藏。
- [贴图加载](../game-engine/src/track/CoastMaps.ts) 在海景关构建前解码，避免 file:// 跨域。贴图离线内联，其他关卡不上传。官方来源、许可和作者见[第 9 节](ASSET_LICENSES.md#9-海景直道-er-008当前)。[生产脚本](../game-engine/scripts/coast/bake.py) 为可选开发工具，已有 WebP 可直接构建。需要复现时在仓库根目录运行 `python -B game-engine/scripts/coast/bake.py .tmp-verify/coast --fetch`，依赖 NumPy、Pillow 及 curl。

## 验证记录

Windows Chrome，NVIDIA GTX 1650，WebGL 2，1440 × 810。此阶段保留原 HUD，以便区分赛道与后续 UI 的修改。下列两类证据分开采集。

| 项目 | 结果 | 证据与边界 |
| --- | --- | --- |
| 第一版启动 | FAIL | 缓存早于 app.start() 释放，报缺少 road。已将释放移动到成功启动后及异常清理分支。 |
| 第一轮视觉复查 | FAIL | 漏捡金币挡车、车底接触阴影不足、检查点只有发光方框。第二轮还发现门架横杆遮挡文字。逐项修改后重拍。 |
| 类型检查、生产构建 | PASS | `npm.cmd --prefix game-engine run typecheck` 和 `npm.cmd --prefix game-engine run build` |
| 静态点位复测 | PASS | `node game-engine/scripts/check-coast.mjs --save`，使用调试定位，10 张高画质和 2 张低画质，见[点位与帧数据](evidence/er008_codex/coast/views/views.json)。[起点](evidence/er008_codex/coast/views/high-40.jpg) · [灯塔](evidence/er008_codex/coast/views/high-83.jpg) · [海湾](evidence/er008_codex/coast/views/high-216.jpg) · [中段](evidence/er008_codex/coast/views/high-430.jpg) · [终点](evidence/er008_codex/coast/views/high-866.jpg) · [低画质](evidence/er008_codex/coast/views/low-83.jpg) |
| 驾驶回归 | PASS | `node game-engine/scripts/check-runtime.mjs coast`。测试漂移、碰撞、重置等再从起点持续油门行驶，全程无传送、无强制完赛。4/4，23.58 秒，A。[拾取](evidence/er008_codex/coast/chase.jpg) · [漂移](evidence/er008_codex/coast/drift.jpg) · [护栏](evidence/er008_codex/coast/guard.jpg) · [结算](evidence/er008_codex/coast/result.jpg) |
| 其他四关启动与缺失资源处理 | PASS | [运行记录](evidence/er008_codex/coast/results.json)，只检查了启动与低画质无阴影。 |
| Android WebView、真机触控、发热 | NOT TESTED | 桌面测试不能替代实机。 |

实测高画质单次启动至调试入口可用 2686 ms，GLB 解析 49 ms。七张海景图按 RGBA8 及实际 mip 设置估算，高画质 44.33 MiB，低画质 16 MiB，不含场景其余纹理、帧缓冲和驱动开销。高速单帧记录 170 次绘制调用和 492,547 个渲染三角形，包含阴影及后处理。持续运行另测。

已知边界包括视距外植物分组裁剪、海面使用近似天空色与波纹反射、远处建筑没有室内可行驶区域。正式赛事为原海景直道，时限和路线未扩展。
