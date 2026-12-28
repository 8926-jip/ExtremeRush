# 机械炼狱

[路线与机关时序](../game-engine/src/maps/courses/Forge.ts) · [区域场景](../game-engine/src/maps/MillDistrict.ts) · [机械结构](../game-engine/src/maps/Rigs.ts) · [运动公式](../game-engine/src/maps/Motion.ts) · [接触处理](../game-engine/src/maps/Interactions.ts) · [测量结果](evidence/er011/iron-inferno/route.json) · [10 米采样](evidence/er011/iron-inferno/stations.csv)

![比赛暂停时的完整路线和纵断面](evidence/er011/iron-inferno/flow/atlas.jpg)

**规模 PASS**。从发车位 s=32 到终点 s=11640，沿主线一米弦长积分得到 11,715.492 m，最高 115.323 m，最低 38 m，13 个检查点。桥居中、升降桥与道路对齐，未加上平台运动行程。最早测量 11,725.348 m 将横移桥初始偏移算进了两个连接点，已在 [Survey.ts](../game-engine/src/maps/Survey.ts) 统一扣除。支线里程在单独选择该支线时测量。

| 区域 | 主线 m | 区域实拍和驾驶选择 |
| --- | ---: | --- |
| 工业入口 | 1738.953 | [装货厂房和烟囱](evidence/er011/iron-inferno/pickups/s165.jpg)、[进料隧道](evidence/er011/iron-inferno/views/tunnel.jpg)、闸门和横移挡板 |
| 重型机械区 | 2161.422 | [吊装桁桥](evidence/er011/iron-inferno/views/bridge.jpg)、[转子](evidence/er011/iron-inferno/views/rotor.jpg)。s=2546–3266，左侧[检修近道](evidence/er011/iron-inferno/views/fork.jpg)低 23 m，少走 38.48 m，额外经过闸门和挡板 |
| 巨锤挑战区 | 1943.223 | [两组锻压线](evidence/er011/iron-inferno/views/line.jpg)四处回旋锤，交替旋向和周期，中间穿插挡板 |
| 熔炉核心 | 1899.704 | [倾注槽与炉体](evidence/er011/iron-inferno/views/forge.jpg)、伸缩臂、[熔铁铸廊](evidence/er011/iron-inferno/views/gallery.jpg)、升降桥及定时闸 |
| 机械运输区 | 2135.492 | [槽车和运输轨道](evidence/er011/iron-inferno/views/rail.jpg)。s=8760–9520，右侧[横移桥捷径](evidence/er011/iron-inferno/views/split.jpg)高 16 m，少走 51.15 m，多过一组横移桥与伸缩窄道 |
| 终极机械竞技场 | 1836.697 | [看台和组合挑战](evidence/er011/iron-inferno/views/arena.jpg)先穿挡板、伸缩臂与回旋锤，再经过升降、横移和闸门进入[终点](evidence/er011/iron-inferno/views/finish.jpg) |

## 七类机关

[真实浏览器专项测试与车辆数据](evidence/er011/iron-inferno/mechanisms/results.json)通过调试入口设置初始车位和速度，之后在真实游戏帧中等待、按油门、接触、跌落和复位。连续冲线另测。以下数值取自状态采样，截图在其后数帧采集。红绿灯给出**当前**窗口。巨锤绿灯表示侧面有通路，不能从转轴正中穿过。

| 专项 | 触发和观测 | 结果 |
| --- | --- | --- |
| 回旋锤 | [横扫](evidence/er011/iron-inferno/mechanisms/hammer-across.jpg)与[侧向空档](evidence/er011/iron-inferno/mechanisms/hammer-window.jpg)。周期 4.1–6.6 秒，锤轴和锤头做帧间扫掠。侧偏 5.3 m 无碰撞通过，另一次正碰后速度降至 70 km/h，随后横移 2.28 m。初版命中时转轴与车顶相交，已加入[液压回收](evidence/er011/iron-inferno/mechanisms/hammer-hit.jpg)，回收高度 3.48 m，冷却 1.05 秒 | PASS |
| 横移挡板 | 中心正弦移动 ±5.3 m。[挡停](evidence/er011/iron-inferno/mechanisms/slider-hit.jpg)于 s=1413.62，避开挡板后[通过](evidence/er011/iron-inferno/mechanisms/slider-through.jpg) | PASS |
| 伸缩臂 | 从护栏向内伸出 0.25–10.95 m，碰撞使用同一个伸出量。[闭合](evidence/er011/iron-inferno/mechanisms/piston-closed.jpg)、[挡停](evidence/er011/iron-inferno/mechanisms/piston-hit.jpg)与[缩回](evidence/er011/iron-inferno/mechanisms/piston-through.jpg) | PASS |
| 升降桥 | 桥面差超过 16 cm 时[挡在边缘](evidence/er011/iron-inferno/mechanisms/lift-hit.jpg)。s=6708 停车，车随桥从 [46.00 m](evidence/er011/iron-inferno/mechanisms/lift-up.jpg) 到 [42.20 m](evidence/er011/iron-inferno/mechanisms/lift-down.jpg) | PASS |
| 定时闸 | 闸板下缘低于车高时停止。s=269.62 [停住](evidence/er011/iron-inferno/mechanisms/gate-hit.jpg)，保持油门，[闸门升起](evidence/er011/iron-inferno/mechanisms/gate-through.jpg)后通过 | PASS |
| 横移桥 | 水平行程 ±4.3 m，向支撑查询返回侧向速度。s=7940 停车搭乘，[位置一](evidence/er011/iron-inferno/mechanisms/shuttle-a.jpg)至[位置二](evidence/er011/iron-inferno/mechanisms/shuttle-b.jpg)平移约 8.40 m，车相对平台偏差变化 0.01 m | PASS |
| 危险窄道 | [双翼展开](evidence/er011/iron-inferno/mechanisms/neck-wide.jpg) 9 m，[回收](evidence/er011/iron-inferno/mechanisms/neck-retracted.jpg)至 5.6 m。停车在 d=3.95 m，车失去支撑后[坠落](evidence/er011/iron-inferno/mechanisms/neck-fall.jpg)，未经过检查点时[返回发车位](evidence/er011/iron-inferno/mechanisms/neck-recovered.jpg) | PASS |

## 回归验证

- **FAIL** [旧版 s=165](evidence/er011/iron-inferno/views/yard.jpg) 中，未拾取的环处于追尾机位与车身之间，遮挡车辆。**PASS** [同点复拍](evidence/er011/iron-inferno/pickups/s165.jpg)、[前后检查](evidence/er011/iron-inferno/pickups/results.json)。长图在更新金币实例时使用路线里程缩小近处的环，只提交前方 0.6–540 m 的可见实例。没有按世界 Z 裁剪，也没有改摄像机或拾取判定。[三图逻辑检查](evidence/er011/host/pickup-tests/results.json)覆盖 139 枚金币的拾取、重复拾取与重置，单次抽查最多显示三个实例。

- **PASS** [24 组驾驶模拟](evidence/er011/iron-inferno/logic/results.json)。三个基础车配置、两种路线、两种节奏、30/60 Hz，使用原有 VehiclePhysics。首轮 13 组通过、11 组失败，驾驶脚本没有预判横移桥的到达位置，升降口也会重复触发碰撞。调整测试脚本、闸口停车线与事件计数后全部通过。
- **PASS** [路面核对](evidence/er011/iron-inferno/alignment/results.json)。1 m 间隔主支线采样 13,089 点，另有 824 次护栏探测，七处活动桥各取 40 个时相及三个纵向位置，共 840 次核对中心、两侧内外边缘和传递速度。桥面纵向必须保持平直。测试不涵盖所有视角下的环境遮挡。
- **PASS** [23 个定点](evidence/er011/iron-inferno/views/results.json)检查定点位置、渲染、车身支撑。[流程](evidence/er011/iron-inferno/flow/results.json)验证禁止跳过检查点、跨区重置、暂停全图、小屏横屏、重开、超时和重试。
- **FAIL** [首轮压力](evidence/er011/iron-inferno/cycle-initial/results.json)。返回起点时几何数为 121、122、121、122，纹理与程序稳定。红绿灯最初分别创建网格，按显示过的相位上传。改成原地修改同一网格的顶点颜色。**PASS** [同一脚本与相等断言复测](evidence/er011/iron-inferno/cycle/results.json)四轮均为 121 个几何、23 个纹理、26 个着色程序。回收后堆从 8.39 至 8.57 MiB。这个测试不能排除更长时间运行时的泄漏。
- **PASS** [捷径全程](evidence/er011/iron-inferno/alternate/results.json)。Chrome，1366 × 768，中画质，GTX 1650，键盘事件脚本无传送、无强制结算。先走[检修近道](evidence/er011/iron-inferno/alternate/branch-1.jpg)，再走[横移桥捷径](evidence/er011/iron-inferno/alternate/branch-2.jpg)，13/13，零跌落、零复位，[4 分 44.40 秒冲线](evidence/er011/iron-inferno/alternate/finish.jpg)。平均 57.29 FPS，P95 帧间隔 18.1 ms，最大 71.5 ms，一帧超过 50 ms。高速跑法短于 10–20 分钟目标。此轮和机关专项在优化信号灯缓存及调整暂停图标注前录制。
- **PASS** [主线全程](evidence/er011/iron-inferno/drive/results.json)。信号和暂停图调整后的高画质，Chrome，1366 × 768，GTX 1650。按键脚本谨慎驾驶，六区、13/13 门、零跌落、零复位，[11 分 43.47 秒冲线](evidence/er011/iron-inferno/drive/finish.jpg)。触发闸门 2 次、巨锤 7 次、升降桥 2 次、横移挡板 1 次。40,440 个帧间隔，均值 57.49 FPS，P95 为 18.1 ms，最大 36 ms。碰撞查询平均 5 µs，所有分区回调合计平均 23 µs。可对照[逐秒记录](evidence/er011/iron-inferno/drive/telemetry.json)与每公里截图。
- **NOT TESTED** 本阶段未在 Android 上运行。设备结果另列。
