# ExtremeRush《极速狂飙：极限赛道》

单人 3D 赛车闯关游戏（Android 首发）。开发方式：HBuilderX + uni-app Vue 3（外壳）+ Three.js（独立本地 3D 引擎页面）。

- 项目目录：`D:\ExtremeRush`
- DCloud AppID：`__UNI__1E11F29`
- 当前阶段：**阶段 1 最小 3D 技术验证**（桌面 / H5 / 构建 / 云打包已验证；Android 真机验证待连接手机后完成）
- 引擎版本锁定：`three@0.188.0`（r188）、`vite@8.4.6`、`typescript@5.9.3`

## 当前进度

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| 0 | 环境与项目审计 | 完成（ER-000） |
| 1 | 最小 3D 技术验证 | 桌面 / H5 / 云打包 PASS；Android 真机 BLOCKED（ER-001） |
| 2 | 基础赛车原型 | 未开始（需真机验证通过后启动） |

详细记录见 `docs/DEVELOPMENT_LOG.md`、测试结果见 `docs/TEST_REPORT.md`、审计见 `docs/STAGE0_AUDIT.md`。

## 目录结构

```
ExtremeRush/
├── App.vue / main.js / index.html / manifest.json / pages.json   uni-app 外壳
├── pages/index/       首页（技术验证入口，阶段 3 起改为完整主菜单）
├── pages/game/        web-view 容器，加载 /hybrid/html/game/index.html
├── hybrid/html/game/  3D 引擎构建产物（APK 运行必需，已提交 Git）
├── game-engine/       Three.js 引擎源码（TypeScript + Vite，npm 管理）
├── docs/              设计、架构、测试报告、版权清单、真机验证清单、证据截图
└── unpackage/         构建中间产物与 APK（不提交 Git）
```

## 立即运行（HBuilderX）

1. 打开 HBuilderX → **文件 → 导入 → 从本地目录导入** → 选择 `D:\ExtremeRush`。
2. 浏览器查看效果：**运行 → 运行到浏览器 → Chrome** → 点击「进入 3D 技术验证」。
3. 真机查看：**运行 → 运行到手机或模拟器 → 运行到 Android App 基座**（手机需开启 USB 调试并连接电脑）。
4. 完整真机验证步骤与结果回填模板见 **`docs/ANDROID_TEST_GUIDE.md`**。

## 修改 3D 引擎后重新构建

```bash
cd /d/ExtremeRush/game-engine
npm install          # 仅首次
npm run typecheck    # TypeScript 类型检查
npm run build        # 输出到 ../hybrid/html/game
```

> 手机上运行的是 `hybrid/html/game/` 里的构建产物；改了 `game-engine/src` 后必须先 `npm run build`，再在 HBuilderX 中运行或云打包。

## 技术要点（详见 docs/TECH_ARCHITECTURE.md）

- **本地页面路径**：按 uni-app 官方文档，App 端本地网页放 `hybrid/html/`，页面用 `<web-view src="/hybrid/html/game/index.html">` 加载。
- **经典脚本输出**：引擎构建为 IIFE 单文件 `assets/game.js`，不使用 ES Module，避免 `file://` 下 module 脚本被 CORS 拦截。
- **资源内联**：`file://` 下相对路径图片与 `fetch` JSON 会被拦截（已实测），因此贴图用 `?inline` 内联为 data URI、配置随 JS 打包；不使用 CDN。
- **失败提示**：脚本缺失、WebGL 2 不可用、初始化异常、8 秒超时均有中文错误面板。
- **资源释放**：`GameApp.dispose()` 清理 rAF、事件监听、几何/材质/贴图并 `forceContextLoss`；切后台自动暂停渲染循环。
- **手机端 FPS 未验证**：桌面 headless 的 60 FPS 不代表真机，真机数据以 `docs/ANDROID_TEST_GUIDE.md` 实测后回填。

## 第三方组件与许可

| 组件 | 版本 | 许可 | 是否进入 APK |
| --- | --- | --- | --- |
| three | 0.188.0 | MIT | 是（`assets/game.js`） |
| vite / @types/three | 8.4.6 / 0.188.0 | MIT | 否（仅开发期） |
| typescript | 5.9.3 | Apache-2.0 | 否（仅开发期） |
| HBuilderX / uni-app | 4.87 | DCloud 官方协议 | 运行框架 |

完整清单见 `docs/THIRD_PARTY_NOTICES.md`；素材全部为项目自研（阶段 1 仅程序化生成的验证贴图），见 `docs/ASSET_LICENSES.md`。未使用任何商业游戏素材、未接入广告 SDK、未引用 CDN。

## 注意事项

- 本机 C 盘空间紧张（约 9GB），依赖与构建请保持在 D 盘；不要把 npm 缓存或 SDK 安装到 C 盘。
- 云打包公共测试证书已不可用，请使用「云端证书」或后续配置自有证书。
- 本仓库使用 Git 管理，每个阶段完成后提交一次（ER-000、ER-001…），回滚方法见 `docs/TEST_REPORT.md`。
