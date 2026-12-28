# ER-011 Android 构建与设备验收

## 可安装的离线测试包

当前交付的本地目录为 `unpackage/release/ER011/`。此目录在原有 Git 忽略清单中。仓库提供源代码、构建脚本、[编译记录](evidence/er011/android/host-build.json)、[签名及解包记录](evidence/er011/android/build.json)。请以此表中的文件和哈希为准。旧测试版标记为 `ER-011 测试`，本版为 `ER-011 离线测试`。

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| ExtremeRush-ER011-WebView-test.apk | 8,561,482 | `8be0cc06fa91e39fce4eb4585196d8e507f74e2cbc08eac1bfbe8e8d2ed33049` |
| ExtremeRush-ER011-app.wgt | 8,477,838 | `07574f295b249e365330c9cd626d0ec295f38d293e7bdc53dc11e1757137bbf8` |

APK 为 **独立系统 WebView 测试容器**，包名 `dev.extremerush.er011.offline`，内含 HBuilderX 编译的 uni-app H5、完整菜单和 Three.js 离线文件。WGT 为单独的 uni-app App 资源包，需要匹配的原生宿主，不能单独安装。两个客户端的 `game.js` 均为 `1c605f225deaf2094eaaf6bfc2a7328de1c1660b69c0459c0c3003d047b882cf`，GT 模型未变。

**正式 uni-app 发行 APK 为 BLOCKED**。当前工具包含 H5 / App 编译器与 Android 基础打包工具，未找到可直接构建的项目原生离线发行工程。未将项目送云打包，未读取或更换发行签名，未修改旧 APK、旧基座和存档。测试容器使用独立存储和一次性测试证书。重新运行脚本会生成新证书，不能保证覆盖安装旧测试构建。请保留有进度的版本。调试模式以外不开启 WebView 调试。

## 构建和离线回归

| 范围 | 结果 | 证据 |
| --- | --- | --- |
| HBuilderX 4.87 | PASS | H5 / App 各比对 31 个静态文件、内嵌模型。App 双向横屏配置和沉浸式调用做了静态校验 |
| 安装包结构 | PASS | Android 24 起，目标 34，要求 OpenGL ES 3，硬件加速、横屏，不申请网络或存储权限。aapt2、D8、zipalign、apksigner 校验通过。v2 签名有效，未使用 v1 |
| 解包字节 | PASS | APK 内 53 个运行文件与 H5 比较，WGT 内 54 个与 App 比较，排除空的 .gitkeep |
| 初版严格断网 | FAIL | [首次记录](evidence/er011/android/initial/results.json) 中 uni-app 的隐藏动画尝试向 CDN 请求 shadow-grey.png。测试明确阻止了该请求 |
| 修正后 | PASS | [离线复测](evidence/er011/android/offline/results.json)及[最终版](evidence/er011/android/desktop-touch/results.json)。`index.html` 停用 H5 的预加载动画，未下载外部图片。两次均未发生外部请求和控制台错误 |
| 最终资源八图导航 | PASS | [导航记录](evidence/er011/host/final-nav/results.json)覆盖菜单、逐图进入、暂停返回、无效 id。[经典九项](evidence/er011/host/final-classic/results.json)也做了复测。Chrome 运行解包内容 |
| 真机连接 | BLOCKED | [ADB 记录](evidence/er011/android/device/results.json)中设备数为零 |

初次打包时本机旧版签名工具不识别 v4 选项，构建 **FAIL**。移除该工具不支持的选项后重跑，使用系统支持的 v2 签名并独立验签。H5 编译器提示浏览器版本数据库可更新，javac 提示兼容旧 Android 的全屏 API 已弃用。

### 解包后的双指触控

桌面 Chrome 159、GTX 1650、844 × 390 CSS 像素、DPR 2.625，通过本地请求拦截读取 APK 内的文件，测试期间拒绝所有外网请求。按住油门、增加第二触点左转、释放再刹车，验证速度、转角和制动状态，切换驾驶舱、复位、暂停并返回。下表为两次采样的速度，单位 km/h。设备实测另列。

| 地图 | 触控 | 转向 → 刹车 | 实拍 |
| --- | --- | ---: | --- |
| 天空之环 | PASS | 69 → 32 | [行驶](evidence/er011/android/desktop-touch/sky-ring-turn.jpg) · [驾驶舱](evidence/er011/android/desktop-touch/sky-ring-cockpit.jpg) · [暂停](evidence/er011/android/desktop-touch/sky-ring-pause.jpg) |
| 机械炼狱 | PASS | 68 → 23 | [行驶](evidence/er011/android/desktop-touch/iron-inferno-turn.jpg) · [驾驶舱](evidence/er011/android/desktop-touch/iron-inferno-cockpit.jpg) · [暂停](evidence/er011/android/desktop-touch/iron-inferno-pause.jpg) |
| 海岸狂飙 | PASS | 69 → 22 | [行驶](evidence/er011/android/desktop-touch/coast-rush-turn.jpg) · [驾驶舱](evidence/er011/android/desktop-touch/coast-rush-cockpit.jpg) · [暂停](evidence/er011/android/desktop-touch/coast-rush-pause.jpg) |

## 真机待测项目

| 设备测试 | 天空之环 | 机械炼狱 | 海岸狂飙 |
| --- | --- | --- | --- |
| 安装、WebGL 2、首次加载、再次进入 | NOT TESTED | NOT TESTED | NOT TESTED |
| 双指、前后台、挖孔、安全区、系统栏、两向横屏 | NOT TESTED | NOT TESTED | NOT TESTED |
| 路线、分岔、检查点、特色交互、重置和完赛 | NOT TESTED | NOT TESTED | NOT TESTED |
| 奖励、存档、重试和返回 | NOT TESTED | NOT TESTED | NOT TESTED |
| 帧率、长帧、PSS、回收、温升、长时稳定性 | NOT TESTED | NOT TESTED | NOT TESTED |
| 正式 uni-app 原生桥接与生命周期 | NOT TESTED | NOT TESTED | NOT TESTED |

## 可复验步骤

使用项目根目录、Node 22 与 HBuilderX 4.87。构建脚本每次写入新目录。将 `<HOST>` 和 `<APK_WORK>` 分别换成两次输出的 Workspace 路径。正式开发仍使用 uni-app 工程。

```powershell
npm.cmd --prefix game-engine run build
node game-engine/scripts/build-host.mjs "$env:HBUILDERX_HOME"
node game-engine/scripts/maps/android/build.mjs "<HOST>" "$env:HBUILDERX_HOME"
node game-engine/scripts/maps/android/touch.mjs "<APK_WORK>"
node game-engine/scripts/maps/android/compact.mjs "<APK_WORK>"
node game-engine/scripts/maps/android/preflight.mjs "$env:HBUILDERX_HOME"
```

手机解锁、USB 调试授权且只连接指定测试机后，确认没有同名测试包再执行普通安装。不要覆盖已安装包或清数据。正常从图标进入以验证主菜单、成绩和返回。以下独立赛道模式仅供测量，直接启动比赛不经过存档宿主。

```powershell
$adb = Join-Path $env:HBUILDERX_HOME 'plugins/launcher-tools/tools/adbs/adb.exe'
& $adb devices -l
& $adb shell pm path dev.extremerush.er011.offline
& $adb install "unpackage/release/ER011/ExtremeRush-ER011-WebView-test.apk"
& $adb shell am start -W -n dev.extremerush.er011.offline/.TestActivity --ez measure true --es scene race --es level sky-ring --es quality medium
& $adb shell dumpsys meminfo dev.extremerush.er011.offline
```

可选地图为 `sky-ring`、`iron-inferno`、`coast-rush`，画质为 `low`、`medium`、`high`。测量模式允许调试测试容器内的 WebView 和保持亮屏，退出后用图标正常启动。测量应记录设备型号、系统、WebView 版本、首次和再次就绪时间、每区 FPS 与慢帧、分区创建及释放、升降与横移桥、飞跃失败、追车接触及三次全程前后的内存。区分应用进程与 WebView 渲染进程。正式原生包还需单独验证 plus 通道及系统返回键。
