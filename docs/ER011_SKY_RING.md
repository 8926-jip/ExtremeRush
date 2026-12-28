# 天空之环

[地图配置](../game-engine/src/maps/courses/Sky.ts) · [空中建筑、群岛、峡谷、环轨与看台](../game-engine/src/maps/SkyDistrict.ts) · [路线测量](evidence/er011/sky-ring/route.json) · [10 m 采样坐标](evidence/er011/sky-ring/stations.csv)

![暂停界面全程轨迹](evidence/er011/sky-ring/flow/atlas.jpg)

**规模 PASS**。从里程 32 m 发车到 14,438 m 冲线，按一米弦长积分主线 14,545.692 m，扣除腾空缺口 60.170 m 后计入铺装 14,485.523 m。高度 278–465.376 m。环道以半径约 229 m 绕天轴一周并爬升 94 m，之后直接离开。没有重复绕圈。

| 区域 | 主线铺装 m | 实际画面与动作 |
| --- | ---: | --- |
| 未来天空城 | 2094.898 | [塔群、高架、入口](evidence/er011/sky-ring/views/city.jpg) |
| 浮空群岛 | 2493.257 | [白翼天桥](evidence/er011/sky-ring/views/islands.jpg) · [右侧风帆捷径](evidence/er011/sky-ring/views/fork.jpg)，s=3010–3830，抬高 28 m，少走约 44.71 m |
| 巨型环形轨道 | 2510.677 | [立体环轨](evidence/er011/sky-ring/views/ring.jpg) · [上层弯道](evidence/er011/sky-ring/views/apex.jpg) |
| 云层峡谷 | 2432.385 | [隧道](evidence/er011/sky-ring/views/tunnel.jpg) · [窄弯](evidence/er011/sky-ring/views/canyon.jpg) · [吊桥](evidence/er011/sky-ring/views/bridge.jpg) |
| 空中断桥 | 2992.655 | [18 m](evidence/er011/sky-ring/drive/air-9817.jpg)、[22 m](evidence/er011/sky-ring/drive/air-10299.jpg)、[20 m](evidence/er011/sky-ring/drive/air-12231.jpg)主线断桥。[左侧飞跃近道](evidence/er011/sky-ring/views/split.jpg)在 s=10584–11424，额外飞越 24 m，少走约 58.41 m。 |
| 天空竞技场 | 1961.650 | [侧看台](evidence/er011/sky-ring/views/stadium.jpg) · [终点](evidence/er011/sky-ring/views/finish.jpg) |

![连续驾驶中的第二次飞跃](evidence/er011/sky-ring/drive/air-10299.jpg)

- **PASS** [主线连续驾驶](evidence/er011/sky-ring/drive/results.json)。Chrome 159，1366 × 768，高画质，GTX 1650。键盘事件脚本以谨慎巡航节奏、起跳前加速跑完 6 个区域，16/16 门，3 次起飞与落地，零重置、零跌落，用时 10 分 23.12 秒，墙钟 623.2 秒。[结算](evidence/er011/sky-ring/drive/finish.jpg) · [逐秒记录](evidence/er011/sky-ring/drive/telemetry.json)。该次拍摄后加入暂停地图，降低迎光路面反射和泛光，用新版本复拍定点和流程。各套原始记录保留对应引擎哈希。
- **PASS** [两条捷径连续驾驶](evidence/er011/sky-ring/alternate/results.json)。中画质，按键脚本全程高速，先过[风帆捷径](evidence/er011/sky-ring/alternate/branch-1.jpg)，再过[飞跃近道](evidence/er011/sky-ring/alternate/branch-2.jpg)。共 [4 次腾空](evidence/er011/sky-ring/alternate/air-10981.jpg)和落地，16/16 门，零复位、零跌落，5 分 11.56 秒。实测均值 57.39 FPS，P95 帧间隔 18.1 ms，两帧超过 50 ms，最长 179.4 ms。
- **PASS** [24 组固定步长模拟](evidence/er011/sky-ring/logic/results.json)。三个出战配置，各两种节奏、两种路线组合和 30/60 Hz。最快一组约 312 秒。10–20 分钟是谨慎驾驶设计目标，不保证熟练玩家花满 10 分钟。
- **PASS** [独立定位与流程](evidence/er011/sky-ring/flow/results.json)使用调试车位测试漏门、重置、[速度不足](evidence/er011/sky-ring/flow/short-jump.jpg)和[坠落恢复](evidence/er011/sky-ring/flow/recovered.jpg)、暂停、小屏、重开、[超时](evidence/er011/sky-ring/flow/timeout.jpg)和重试。[17 个定点](evidence/er011/sky-ring/views/results.json)单独记录。
- **PASS** [四轮双向跨区压力](evidence/er011/sky-ring/cycle/results.json)。每次回到同一起点均为 117 个几何、26 个纹理、27 个着色程序，强制回收后 JS 堆从 8.38 到 8.68 MiB。没有据此推断长时间无泄漏。
- **NOT TESTED** 本阶段未在 Android 运行。完整真机情况以最终报告为准。
