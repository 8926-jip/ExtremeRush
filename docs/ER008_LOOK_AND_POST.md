# ER-008f 画面质感整改：后期处理链 + 地面反射 + 清漆车漆

日期：2026-12-27
状态：展厅样板已完成并自检通过；**未在 Android 真机验证**；比赛画面尚未接入后期链。

## 1. 差距诊断（对标真实赛车游戏 / three.js 车漆示例）

用户判定"不好看"是准确的。审计代码后确认问题不在模型精度（车已是 21 万面的 CC-BY 概念车），
而在下面三项地基缺失：

| 维度 | 行业做法 | 整改前现状 |
|---|---|---|
| 后期处理 | RenderPass(HDR) → Bloom → 色调映射 → 暗角/色差/颗粒 | **完全没有后期链**，只有 renderer 的 ACES |
| 地面 | 抛光地面带车辆倒影 | 普通 PBR 平面，反射的是一张与场景对不上的假环境贴图 |
| 车漆 | `MeshPhysicalMaterial` + clearcoat 1.0 | `MeshStandardMaterial`，缺清漆层，车漆像塑料 |
| 环境反射 | 由真实场景烘焙（PMREM.fromScene） | 手绘 canvas 环境贴图，灯位与场景不一致 |
| 机位 | 低机位 + 长焦压缩 | 俯视中焦，车身线条与倒影都拍不到 |

另发现一个静默 bug：模板阶段把车漆材质 `clone()` 后未替换网格上的材质，
实例化时 `swap` 用的键是新材质、网格上挂的是原材质 → **车辆换色一直不生效**，
所有车都停在模型原始红色。本次一并修复（证据：比赛画面车色由红变为车辆定义的橙色）。

## 2. 改动清单

| 文件 | 改动 |
|---|---|
| `game-engine/src/fx/PostPipeline.ts`（新增） | 半浮点 HDR 缓冲 + EffectComposer：RenderPass → 高光钳位 → UnrealBloomPass → OutputPass → FinalPass（暗角 / 径向色差 / 胶片颗粒 / 径向速度模糊）。含半浮点能力检测、MSAA、档位开关（off/low/high） |
| `game-engine/src/fx/MirrorFloor.ts`（新增） | 自实现镜像反射：镜像相机 + 斜近裁剪面渲染到离屏 RT，着色器按菲涅尔叠加到地面；mip 偏置采样做粗糙抛光模糊；可指定倒影中隐藏的对象 |
| `game-engine/src/vehicle/CarGltf.ts` | 车漆升级为清漆材质（clearcoat 1.0 / 0.85，clearcoatRoughness 0.035）；修复换色失效 |
| `game-engine/src/showroom/Showroom.ts` | 场景重做：顶部柔光灯箱阵列（HDR 发光驱动 Bloom）、格栅墙 + 洗墙光、暖白灯带、品牌墙；环境反射改为现场景烘焙；地面改纯漫反射 + 镜像倒影；低机位长焦机位；接入后期链；运行时自适应降级 |

### 关键决策

- **地面改纯漫反射**：粗糙度 0.5~0.7 的地面上，聚光灯会铺开一大片宽高光瓣，把车和倒影都淹掉
  （第一版截图里那块青色亮斑就是 rimCool 的高光瓣）。抛光感全部交给镜像倒影层，可控且干净。
- **倒影里隐藏发光体**：抛光地面映出天花板灯箱物理上没错，但会盖过车的倒影。
  倒影中只保留车、墙、立柱与品牌字。
- **Bloom 前加高光钳位**：清漆上的镜面高光在 HDR 里可达 10+，不钳位会被 Bloom 放大成整屏白斑
  （第一版截图整屏过曝就是这个原因）。
- **8-bit + mipmap 的倒影 RT**：倒影不需要 HDR（着色器里钳位），mip 偏置采样一次完成模糊，
  避免"低分辨率锯齿 × 规则偏移"叠出的格纹。

## 3. 验证结果

| 项目 | 结果 |
|---|---|
| `tsc --noEmit` | PASS |
| 完整构建（game / showroom / carviewer / carconcept-data） | PASS |
| 展厅主菜单 / 车库 headless Chrome 实拍 | PASS，截图见 `docs/evidence/er008_look/` |
| 比赛画面（海景直道）headless Chrome 实拍 | PASS，`boot.ready=true`，控制台无错误 |
| 展厅桌面性能 | 约 330 draw calls / 62 万三角形（含倒影那一遍）/ 56–60 FPS（headless SwiftShader，**非真机**） |
| Android 真机（加载耗时、帧率、发热、内存） | **NOT TESTED** |

证据截图：

- `docs/evidence/er008_look/showroom_menu_after.png`（改造后主菜单）
- `docs/evidence/er008_look/showroom_garage_after.png`（改造后车库）
- `docs/evidence/er008_look/showroom_garage_grip.png`（切车后换色生效）
- `docs/evidence/er008_look/race_coast_after.png`（比赛画面，车漆升级 + 换色修复生效）
- `docs/evidence/er008_look/race_cockpit_after.png`（驾驶舱视角）
- 改造前对照：`docs/evidence/er008_menu.png`、`docs/evidence/er008_garage.png`

## 4. 未完成 / 下一步

1. **比赛画面尚未接入后期链**：`PostPipeline` 已就绪，尚未接入 `RacingScene`。
   接入后可用 `setRadialBlur()` 做速度感径向模糊（赛道场景无景深，径向模糊成本可接受）。
2. **赛道环境仍是低模卡通风格**：棕榈树、石头、山体、天空、路面都还没升级，
   这是目前观感与真实赛车游戏差距最大的一块。
3. **其余 4 关场景升级**：未开始。
4. **Android 真机验证**：全部 NOT TESTED。当前展厅在移动端的降级路径为
   连续约 1.5 秒平均帧耗时 > 24ms → 先关 Bloom 与 MSAA → 再关倒影并把 DPR 压到 1.25（只降不升）。
