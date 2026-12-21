# V0.2 · Overview · 2026-12-21

**白霖已确认 V0.2 Overview 视觉验收通过。** 验收代码 dde55c4，独立 GitHub 分支 feature/v2-ui-newsletter-bailin-v0.2。保留 V0.1 基线 a1e8c76。未进入 V0.3。

- 起点 6a96e52d750f2aae2dddd34d5afe08e7239c884f，父提交为已验收的 a1e8c76。两者仅进度文档不同。手机参考图路径当前不可访问，已重新运行 V0.1 并保存首屏。保留 Pocket 顶栏、蓝色纸飞机、搜索框、四个快捷入口、菜单、语言和五项底栏。
- 变更包括 web/src 下的 App.tsx、pages/Home.tsx、components/Pocket.tsx、public/PublicHomePage.tsx、features/market/TrendsPage.tsx（导出既有五日摘要并保护空期）、features/overview 下的 Overview.tsx、Jobs.tsx、Market.tsx、model.ts 和 overview.css、i18n 下的 en、zh、fr 词典、web/tests/overview.test.ts 以及本目录三份记录。
- 本机 http://127.0.0.1:5192/ 运行独立的只读公开快照预览。http://127.0.0.1:5193/phone、/zh 和 /fr 用于电脑模拟手机，/ 为 25 张截图。5173 继续使用标记为 SYNTHETIC 的项目样例。真实数据与截图只在被忽略的 artifacts/v02 中。重开时在仓库根分别运行 node artifacts/v02/localdata.cjs 和 node artifacts/v02/gallery.cjs，依赖本机忽略目录，普通 Git checkout 不包含快照。
- 默认使用 DataVersionProvider、useMarketBundle 和 Ajv 进行全包校验。本机仅下载预生产已公开的 bundle.json，按 release/staging 957f358a 的发布清单校验 SHA-256，再用独立本地 Vite 进程提供给现有版本入口。没有复用私人 JSONL，未加载云账号。未改发布清单、流水线、算法或数据库。
- 手机首页主搜索进入同路由查询结果及岗位详情。点击技能能进入资源检索。收藏仅用当前标签页的 sessionStorage，按访客、公开预览或登录用户以及数据集版本分开，身份变化时重建收藏状态，未核验真实双账号。未开通邮件，没有个性化推荐。详情只展示数据包可用字段，申请状态由原发布方确认。
- 回退对照可在相邻路径未占用时运行 git worktree add --detach ../utsc-review-v01-6a96e52 6a96e52。保留原工作树与两枚基线提交。后续工作需等白霖明确指定。

# V0.1 · 2026-12-21 · 移动端视觉重做

白霖未通过 V0.0 原界面视觉验收，要求按六张手机浏览器参考图重做。此次按移动端修订记录为 V0.1，起点 a64a8b9。2026-12-21 白霖确认手机端视觉验收通过，验收基线为 a1e8c760cdcf011cbe2451449e43a2f40f6e5286。无远端操作。

- 820px 及以下启用居中页头、语言入口、五项悬浮底栏、支持拖动手柄或按钮展开的工具菜单。首页搜索进入 /resources?q=，四项快捷入口、个人中心和数据包选择改为紧凑布局。桌面沿用原布局。保留公开与完整入口权限差异，未添加模拟未读数和发信能力。
- 修改 web/src 下 components/{Layout,PublicLayout,Pocket}.tsx、pages/MySpace.tsx、public/PublicHomePage.tsx、features/market/DatasetPicker.tsx、i18n/{en,zh,fr}.ts、styles.css 和 pocket.css。法语短标签为临时适配，待 Seraphina 校对。未调整市场算法、发布清单及数据库。
- 本地开发 http://127.0.0.1:5173/ ，电脑交互预览 http://127.0.0.1:5185/phone 和 /zh ，截图 http://127.0.0.1:5185/ 。本机 artifacts/v01 保留图库、日志和脚本。预览脚本可在根目录执行 node artifacts/v01/gallery.cjs，依赖开发服务。公开演示需使用 vite preview --mode demo，默认 production 模式受到仓库保护。
- typecheck、build:development、build 均通过。Vitest 328 通过、3 项本地 RLS 跳过。部署与发布检查分别 11、39 通过。构建提示部分分块超过 500 kB，暂未调整打包。真实账号、实际手机浏览器、生产数据及邮件未测试。
- Chromium 模拟四视口、13 条路由和四张菜单图共 56 张，均核对尺寸，无整页横向溢出及控制台错误。开发及公开演示验证了 SQL 检索、无匹配恢复、个人入口隔离、上拉与收起、数据包切换、语言、Esc、摘要跳转和桌面切换。图库遮挡问题修复后复测通过。
- 如需对照旧版，在新目录用 git worktree add --detach ../utsc-review-a64a8b9 a64a8b9 恢复独立副本。视觉验收范围限于本次移动端界面。保留现有验证边界，等待下一阶段明确指令。

---

# V0.0 · 2026-12-21

**工程审计完成，等待白霖视觉验收。V0.1 未启动。**

- 已对齐远端 V2 和本机干净副本，独立分支 feature/v2-ui-newsletter-bailin 起始 600b3144b52385a7fcc4c73f8d1ab92db0dfe267。参见 [基线与恢复](BASELINE.md)。
- 文档范围为本记录、[计划](PROJECT_PLAN.md)、[架构与视觉](ARCHITECTURE_AUDIT.md)、[分工](TEAM_INTERFACES.md)、[验收](ACCEPTANCE.md) 和基线。未改业务、旧工作树内容、数据、工作流或授权配置。
- 本机 http://127.0.0.1:5173/ 为 Vite 开发入口，http://127.0.0.1:5184/ 为只读截图索引。停止服务后可直接打开 artifacts/v00/index.html。截图与日志不纳入 Git。

| 验证 | 结果 |
| --- | --- |
| npm ci | 安装 116 个包。npm 安装脚本警告触发 PowerShell 错误处理，后续独立执行各项检查 |
| typecheck、build:development、build | 各退出 0 |
| Vitest | 328 通过、3 跳过，无失败 |
| test:deployment、test:publication | 分别通过 11 和 39 项，均无失败 |
| Chromium 153.0.8010.12 | 本地 Playwright，13 路由 × 4 视口，另有 4 张菜单图，56 张 PNG 已核尺寸。截图遍历无页面异常或控制台错误 |
| 操作 | 四视口 Esc 关闭菜单并归还焦点。手机跳转正文、期次到市场、资源空结果与清除、级别筛选与后退、中法英切换及进入收藏共 10 项断言通过 |
| 数据与证据 | 正常包→空包→拒收→正常包成功。图库 56 项，已打开手机首页原图 |

本机终端初始启动失败，改由恢复在线的 Desktop Commander 执行。根目录忽略的 node_modules 使用本机缓存安装 Playwright 1.65.0，未改项目清单或锁文件。artifacts/v00 下 metrics.json、actions.json、results.txt、日志、检查脚本和页面图片可供复核。

未验证真实登录、RLS、线上部署、发布数据实际渲染或邮件投递。截图使用英文开发环境样例。旧 Python 演示未修改，未跑其回归。需与 Seraphina 对齐发布校验、法语及资源筛选，与 Annie 确认摘要统计边界。V0.1 建议先处理导航可达性与基础样式，只在收到指令后执行。
