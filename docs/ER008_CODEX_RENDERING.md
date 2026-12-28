# ER-008 渲染成本与自动降档验证

测试对象为 7f1a886 界面版本所用的 181,526 面 GT，以及这次渲染管线优化后的同一台车。Windows 10、Chrome 159、WebGL 2、ANGLE D3D11、GTX 1650，1440 × 810，DPR 1。每档独立浏览器上下文，按住油门跑完 900 m，计时期间未截图、未手工触发垃圾回收。帧间隔由 requestAnimationFrame 时间戳计算，约每 250 ms 抽样一次 Three.js 渲染统计。此处没有安卓设备数据。

[优化前结果](evidence/er008_codex/performance-before/results.json) · [优化后结果](evidence/er008_codex/performance/results.json) · [慢帧与暂停记录](evidence/er008_codex/adaptation/results.json) · [驾驶回归](evidence/er008_codex/rendercheck/results.json)

![高画质实拍](evidence/er008_codex/performance/high-grid.jpg)

| 画质 | 结果 | GLB 解析 ms | 首次观察到绘制 ms | 平均 FPS | 帧间隔 P95 / 最大 ms | 调用中位数 | 含各遍绘制的三角面中位数 | 赛后回收后 JS 堆 MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [高](evidence/er008_codex/performance/high-grid.jpg) | PASS | 53 | 1441 | 59.81 | 17 / 83.3 | 173 | 480399 | 8.32 |
| [中](evidence/er008_codex/performance/medium-grid.jpg) | PASS | 57 | 465 | 60.02 | 17 / 17.3 | 159 | 478481 | 8.14 |
| [低](evidence/er008_codex/performance/low-grid.jpg) | PASS | 59 | 547 | 60.02 | 17 / 17.2 | 137 | 385722 | 7.75 |
| [高，调试关闭实时阴影](evidence/er008_codex/performance/high-high-unlit-grid.jpg) | PASS | 59 | 447 | 60.02 | 17 / 17.4 | 153 | 387108 | 7.94 |

高画质优化前后均为 59.81 FPS，最大单帧 83.3 ms。不能依据单次样本断言帧率提高。首帧含页面、脚本、资源及着色器初始化，同一浏览器中按表格顺序测试，后续上下文可能受缓存影响。阴影对照的调用和三角面中位数相差 20 次和 93,291 面。JS 堆不含显存，不能用它估算 Android 进程常驻内存。

## 处理与验证

- `game-engine/src/fx/PostPipeline.ts` 按场景色彩和深度附件支持的采样数量分配 MSAA。固定 RenderPass 的目标，另一张全屏缓冲不分配深度和 MSAA。关闭泛光释放 11 个中间目标，关闭后处理释放两张全屏目标。高、中、低档中间目标按宽高、通道与样本数估算 83.8、22.25、0 MiB。未计阴影贴图、交换链、车漆环境、驱动对齐与压缩。车模贴图约 10.33 MiB，海景贴图按档位约 44.33、32.33、16 MiB。
- `src/core/{GameApp,Diagnostics,Settings}.ts`、`src/showroom/{Showroom,ShowroomBay,main}.ts` 对手机限制 DPR 和最大画布面积。暂停、结算、展厅静止后停止持续绘制，窗口变化和恢复前台重新提交画面。中档从轻量后处理开始，低档从关闭开始，慢帧只降低负载。
- **FAIL** 初次测试在 27 ms 调度延迟下平均约 30 FPS，原先使用连续慢帧数的算法运行 283 帧仍未降低高档后处理。
- **PASS** 改为每 2.5 秒按平均帧间隔判定。Chrome 844 × 390、DPR 2 施加相同调度延迟，纹理数从 48 变为 37，再到 35，最终 DPR 从 2 降至 1。中档从 37 到 35，低档保持 33。各档暂停 820 ms 绘制数和比赛时间不变，调整尺寸[重绘](evidence/er008_codex/adaptation/paused-resize.jpg)，继续后重新计时。
- **PASS** 各档完赛停留 520 ms 帧计数不再增加。完整回归含[两个触点同时操作](evidence/er008_codex/rendercheck/touch.jpg)、[重置](evidence/er008_codex/rendercheck/reset.jpg)、[完赛](evidence/er008_codex/rendercheck/result.jpg)和缺模型时显式终止加载。
- **NOT TESTED** Android WebView、真实多指触控、CPU/GPU 温度、功耗及系统回收。以上是桌面测试。

根目录运行 `node game-engine/scripts/check-performance.mjs --profiles=high,medium,low,high-high-unlit` 和 `node game-engine/scripts/check-adaptation.mjs`。延迟注入只存在于测试浏览器。指定 `--runs=次数` 可重复比赛。默认输出临时目录，`--save` 写入证据目录。
