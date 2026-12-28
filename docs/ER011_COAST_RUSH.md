# 海岸狂飙

[配置](../game-engine/src/maps/courses/Bay.ts) · [地形](../game-engine/src/maps/Shore.ts) · [建筑和港口](../game-engine/src/maps/BayDistrict.ts) · [车流模型](../game-engine/src/maps/Fleet.ts) · [路线统计](evidence/er011/coast-rush/route.json) · [10 米坐标](evidence/er011/coast-rush/stations.csv)

![暂停地图](evidence/er011/coast-rush/flow/atlas.jpg)

**规模 PASS**。s=32 发车，s=14420 冲线，主线 14,531.903 m，最低点低于海平面 46 m，最高 177 m。高度变化 223 m。主路与支线按同一套三维采样计算，未将车流循环、远景、隧道外壳、缓冲区或桥索计入里程。

| 区域 | 主线 m | 玩法与实际画面 |
| --- | ---: | --- |
| 滨海城市 | 1592.126 | [临海棕榈、咖啡座、塔楼和游艇](evidence/er011/coast-rush/views/city.jpg)，四车道 |
| 海滨高速 | 2320.766 | [沿海直道](evidence/er011/coast-rush/views/express.jpg)。s=2726–3536，右侧[山腰快线](evidence/er011/coast-rush/alternate/branch-1.jpg)高 23 m，少走 45.76 m，避开主线车流 |
| 悬崖山路 | 1939.774 | [连续弯道](evidence/er011/coast-rush/views/turns.jpg)与 [364 m 穿岩隧道](evidence/er011/coast-rush/views/rock.jpg) |
| 跨海大桥 | 1666.980 | [双湾大桥](evidence/er011/coast-rush/views/bridge.jpg)共 1576 m，多跨桥塔、吊索、[海面](evidence/er011/coast-rush/views/bay.jpg)和高速超车 |
| 海底隧道 | 1743.537 | s=7540–9152 [入口](evidence/er011/coast-rush/traffic/tube-7510.jpg)、[水下弯道](evidence/er011/coast-rush/traffic/tube-8444.jpg)和[出口](evidence/er011/coast-rush/traffic/tube-9148.jpg)。仅在管壁穿过海平面的两个直线段裁剪水面，两个洞口均在海面以上 |
| 港口工业区 | 1412.597 | [岸桥、仓场和集装箱](evidence/er011/coast-rush/views/quay.jpg)、[车流转弯](evidence/er011/coast-rush/views/crane.jpg) |
| 山顶公路 | 2822.647 | [上山连续弯道](evidence/er011/coast-rush/views/climb.jpg)。s=11594–12410 左侧[崖壁近道](evidence/er011/coast-rush/alternate/branch-2.jpg)下降 39 m，少走 46.13 m，避开主线车流 |
| 灯塔广场 | 1033.475 | [双灯塔和观赛旗](evidence/er011/coast-rush/views/square.jpg)、[终点拱门](evidence/er011/coast-rush/views/finish.jpg) |

## 实际测试

- **PASS** [主线](evidence/er011/coast-rush/drive/results.json) Chrome 高画质 1366 × 768，GTX 1650。按键脚本连续驾驶 10 分 46.45 秒，八区、14/14 门、两次车流接触，零跌落、零重置。[逐秒记录](evidence/er011/coast-rush/drive/telemetry.json)和[结算](evidence/er011/coast-rush/drive/finish.jpg)。38,799 个帧间隔，平均 60.02 FPS，P95 为 16.8 ms，最大 28 ms。
- **PASS** [高速双捷径](evidence/er011/coast-rush/alternate/results.json) 中画质，14/14，零复位、零跌落，5 分 59.18 秒，平均 60.00 FPS，一帧超过 50 ms。高速驾驶比 10–20 分钟设计目标快。两组全程无传送、无加速时钟。
- **PASS** [车流、隧道、暂停和复位专项](evidence/er011/coast-rush/traffic/results.json)，使用调试定位。以 145 km/h [追近](evidence/er011/coast-rush/traffic/closing.jpg)，与 61.56 km/h 的旅行车[接触](evidence/er011/coast-rush/traffic/bumper.jpg)后速度表约 62 km/h，[跟车](evidence/er011/coast-rush/traffic/following.jpg)车心相距约 4.65 m，持续接触只记一次，再变道[领先 8.07 m](evidence/er011/coast-rush/traffic/pass.jpg)。四组隧道口共 144 个位置的支撑正常。
- **PASS** [逐米路面与护栏](evidence/er011/coast-rush/alignment/results.json)、[24 组固定步长驾驶模拟](evidence/er011/coast-rush/logic/results.json)、[32 个视点](evidence/er011/coast-rush/views/results.json)、[漏门、重生、超时和重试](evidence/er011/coast-rush/flow/results.json)。首轮模拟把持续接触当成多次撞车，修复后同组主线高速由 751 降到 11 次。
- **PASS** [四轮跨区压力](evidence/er011/coast-rush/cycle/results.json)。每次返回起点均为 137 个几何、26 个纹理、32 个程序，回收后堆从 9.05 至 9.19 MiB。没有长期无泄漏的推论。
- **NOT TESTED** 本阶段未在 Android 运行。设备结果另列。

## 车流和限制

110 个交通车状态使用两种剖面车身、八种漆色和四轮旋转。两列车各以固定车速沿主线运行，分叉前后平滑横移，支线无车，重置点中线留空。近车使用共享实例批次，绘制前方 680 m、后方 145 m 窗口，玩家与车流按里程和横向包围体判定。没有模拟车辆主动换道或多车连环撞击。环境采用项目已有 PBR 贴图和程序化几何。山脊、树冠和远楼在远景使用简化形体，部分角度仍可见分面和重复。
