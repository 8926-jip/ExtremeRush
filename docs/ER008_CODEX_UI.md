# ER-008 展厅、赛事界面和宿主验证

本阶段在[独立展车](ER008_CODEX_CAR_REVIEW.md)、[正式接入](ER008_CODEX_INTEGRATION.md)和[海景示范关](ER008_CODEX_COAST.md)之后进行。以下为本阶段实际运行证据，桌面 Chrome 159，ANGLE D3D11，GTX 1650。原始数据见 [WebView 页面](evidence/er008_codex/runtime/results.json)、[uni-app H5](evidence/er008_codex/ui/results.json)和[隔离编译](evidence/er008_codex/ui/build.json)。

![主菜单](evidence/er008_codex/ui/menu.jpg)
![车库](evidence/er008_codex/ui/garage.jpg)
![赛事选择](evidence/er008_codex/ui/events.jpg)

## 实现

| 区域 | 变更与文件 | 实际运行 |
| --- | --- | --- |
| 主菜单与车库 | `game-engine/src/showroom/{Showroom,ShowroomBay,main}.ts`、`game-engine/public/showroom.{html,css}` 和 `common/showroomBridge.js`。用实车固定初始构图，支持手动拖动和自动旋转。选中车辆与出战车辆分离，升级后同步性能值。 | [已购买两辆](evidence/er008_codex/ui/owned.jpg) · [升级与余额不足](evidence/er008_codex/ui/upgrade.jpg) |
| 赛事选择 | `pages/levels/levels.vue` 用五张引擎实拍图，选中关卡切换背景，保留最佳纪录、锁定、广告配置与开赛逻辑。拍摄代码在 `game-engine/scripts/photography.{ts,mjs}`，实测机位见 [events.json](evidence/er008_codex/runtime/events.json)。 | [第 2 关](evidence/er008_codex/ui/event-2.jpg) · [第 3 关](evidence/er008_codex/ui/event-3.jpg) · [第 4 关](evidence/er008_codex/ui/event-4.jpg) · [第 5 关](evidence/er008_codex/ui/event-5.jpg) |
| HUD、暂停和结算 | `game-engine/public/index.html`、`race.css`、`src/ui/Hud.ts`。方向、踏板、相机、重置、暂停仍接到原输入层，计时器可展开诊断。结算显示评级和各段时间。用 `src/core/Settings.ts` 对齐百分秒显示。 | [比赛](evidence/er008_codex/runtime/high-speed.jpg) · [暂停](evidence/er008_codex/runtime/pause.jpg) · [完赛](evidence/er008_codex/runtime/result.jpg) · [超时](evidence/er008_codex/ui/timeout.jpg) |
| 设置、署名和字体 | `pages/settings/settings.vue`、`static/er008`、`game-engine/scripts/type/subset.py`、`scripts/copy-html.mjs`。保留声音总开关和三档画质，设置页可读取完整软件和字体许可。图像与字体见[版权登记](ASSET_LICENSES.md#10-展厅赛事与界面字体当前)。 | [设置](evidence/er008_codex/ui/settings.jpg) · [署名](evidence/er008_codex/ui/credits.jpg) |
| Android 外壳 | `App.vue` 在 APP-PLUS 的 Android 前台回调请求横屏、全屏、隐藏导航栏。沿用 `pages.json` 的自定义导航。保留原始 manifest 本地修改。 | [横屏模拟](evidence/er008_codex/ui/grid-safe.jpg) |

## 实测

1. **PASS** 运行 `game-engine/scripts/check-ui.mjs`。由编译后的 H5 首页进入，独立浏览器配置，仅测试上下文预置 380 金币。购买赤焰 SR 花 300，升级引擎花 60，再次升级被拒，余额保持 20。菜单、车库切换出战，设置关闭声音和中画质，进场核实 `speedster`、升级 `[1,0,0,0]`、声音关闭、中画质。
2. **PASS** 以浏览器的触摸事件按住油门，真实通过四道检查门。此轮 [18.93 秒、S 级](evidence/er008_codex/ui/finish-compact.jpg)，4 枚赛道金币加 150 评级奖励，[余额 174](evidence/er008_codex/ui/progress.jpg)。只记一次通关，[第二关解锁](evidence/er008_codex/ui/unlocked.jpg)。另用 1 秒测试时限验证超时与[重新倒计时](evidence/er008_codex/ui/retry.jpg)。
3. **PASS** [640 × 320](evidence/er008_codex/ui/events-compact.jpg)、[844 × 390](evidence/er008_codex/ui/garage-safe.jpg)、1440 × 810。中间尺寸用 Chrome 模拟四边安全区，上 9、右 26、下 18、左 45 CSS 像素。首轮布局 **FAIL**，发现多车切换区遮挡旋转键、车库返回键超出边界、倾斜标题溢出。调整后自动测量边界与交叠并人工复查截图。车库小屏可纵向滚动。
4. **PASS** 静置 580 ms，展厅绘制累计帧数保持 2。开启旋转后增加到 44，手动拖拽后停止自动旋转。两套字体加载成功。浏览器脚本未记录异常或错误日志。
5. **PASS** HBuilderX 4.87 本地 H5 和 App 资源构建。两份产物分别逐字节核对 25 个静态文件，解码检查相同 GLB 哈希。App 配置为两个横屏方向，编译后的服务代码含恢复全屏和隐藏导航调用。编译器提示 Browserslist 数据过期。
6. **NOT TESTED** Android 真机 WebView、实际系统栏、硬件返回、刘海和手势区、多指输入、广告 SDK、APK 安装。Chrome 模拟与 App 资源导出仅用于开发侧预检。

## 复现

先在项目根目录运行 `npm.cmd --prefix game-engine run build`。将 HBuilderX 安装目录传给 `node game-engine/scripts/build-host.mjs "HBuilderX安装目录"`。脚本使用 HBuilderX 自带的 Vue 3 CLI，将运行必需文件复制到新建的 `.tmp-verify/er008-host-*/input` 并分别构建 `h5` 和 `app`。不会覆盖用户已有的 `unpackage`。用脚本末尾打印的 `node game-engine/scripts/check-ui.mjs "H5目录"` 运行测试。默认截图写入本地临时目录，指定 `--save` 才更新本页证据。
