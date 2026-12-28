# ER-008 GT 适配与行驶验证

独立展车通过开发侧 [视觉与操作验收](ER008_CODEX_CAR_REVIEW.md) 并提交 64193a6 后才开始本阶段。以下截图保留改造海岸和界面之前的状态。测试命令为 game-engine 目录下 `npm run build` 和 `node scripts/check-runtime.mjs integration`。使用本机 Chrome 独立临时上下文和 file 协议，自动化关卡以音效关闭运行。

## 文件与决策

- `src/vehicle/GTAdapter.ts` 保持现有 CarModelApi 调用方式。同一刚性父节点、材质、阴影状态的静态几何才允许合批。90 个原始网格合批为 62 个，卡钳与滚转轴分离。每实例只复制车漆、刹车灯和按需仪表资源。底盘俯仰与侧倾不改变四轮接地点。
- `src/vehicle/GTDimensions.ts`、`VehiclePhysics.ts`、`src/track/Entities.ts` 按半宽 1.055 m 计算护栏接触，排除镜尖，车流按两车半长相加。轴距 2.925 m，保持原街机操控的有效轴距 2.65 m，前轮显示角另行校正。轮胎半径 0.40128 m。
- `src/camera/CameraSystem.ts` 抵消车辆平移给追尾弹簧造成的高速滞后。第一人称沿用实际内饰，眼位 (0, 1.025, −0.296)，实时绘制数字车速，挡位为速度分段显示。显示层没有重写物理。
- `src/main.ts`、`src/showroom/{main,Showroom}.ts`、`src/gameplay/RacingScene.ts`、`src/core/GameApp.ts` 接入同一派生 GLB。原 3 辆车的解锁、数值与颜色仍独立。CarGltf.ts 和旧 CarModel.ts 只是保留源码，正式入口不引用。其他车辆的交通障碍不在这次玩家车替换范围内。
- `scripts/embed-car.mjs` 沿用 `hybrid/html/game/assets/carconcept-data.js` URL，内容是带署名的 ER008-GT.glb，变量为 __ER_GT__。实测解码后与审核资产字节相同。Vite 构建和 copy-html.mjs 不再清空整个输出目录。carviewer.html 和独立审核使用相同源。原 GLB 未动。

## 结果

[原始记录](evidence/er008_codex/integration/results.json) · Windows Chrome / GTX 1650 / WebGL 2 / 1440 × 810。以下均为真实页面截图。

| 验证 | 结果 | 证据 |
| --- | --- | --- |
| 统一资产 | PASS | [菜单](evidence/er008_codex/integration/menu.jpg) · [车库](evidence/er008_codex/integration/garage.jpg) · [锁定车辆预览](evidence/er008_codex/integration/garage-red.jpg) · [起点](evidence/er008_codex/integration/grid.jpg) · [打包审核页](evidence/er008_codex/integration/review.jpg) |
| 加速与轮轴 | PASS | [追尾](evidence/er008_codex/integration/chase.jpg)，该帧 174 次调用、450,381 个渲染三角形，模型解析 56 ms。 |
| 驾驶舱与追尾切换 | PASS | [内饰](evidence/er008_codex/integration/cockpit.jpg)，车内仪表与车辆速度均为 108 km/h，切回后外壳和车轮恢复。 |
| 转向、漂移、制动灯与碰撞 | PASS | [漂移](evidence/er008_codex/integration/drift.jpg) · [靠栏](evidence/er008_codex/integration/guard.jpg)，中心横向约 6.45 m，护栏内侧 7.5 m。 |
| 重置、倒车、双触点、暂停 | PASS | [重置](evidence/er008_codex/integration/reset.jpg) · [模拟触控](evidence/er008_codex/integration/touch.jpg) · [暂停](evidence/er008_codex/integration/pause.jpg)。 |
| 第一关实际完赛 | PASS | 用持续油门通过全部 4 个检查点，无传送、无强制结算。[高速](evidence/er008_codex/integration/high-speed.jpg) · [结算](evidence/er008_codex/integration/result.jpg)，23.58 s。 |
| 其他四关低画质加载 | PASS | 仅验证启动、模型面数及阴影关闭，未声称全通关。 |
| 缺失脚本 | PASS | [错误提示](evidence/er008_codex/integration/missing.jpg)，不进入拼装车。 |
| 真机 | NOT TESTED | 桌面触控事件模拟不等于 Android WebView。 |

下阶段重点为海岸层次、道路与遮挡，之后调整菜单、车库构图和 HUD。现阶段截图中可见旧菜单覆盖车鼻、高速拾取闪光过强以及 HUD 靠近车尾的情况。
