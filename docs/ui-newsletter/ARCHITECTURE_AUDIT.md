# V0.0 · 架构与界面审计

审计目标为 [600b3144](https://github.com/glh5835/UTSC/tree/600b3144b52385a7fcc4c73f8d1ab92db0dfe267)。本地 Vite 开发入口、英文、SYNTHETIC、未连接账户。公开入口差异来自源码。未访问线上页面。

## 工程地图

| 路径 | 职责 |
| --- | --- |
| web/src/main.tsx、App.tsx、PublicApp.tsx | React 根、HashRouter、完整应用和公开预览路由 |
| web/src/components、pages、public、styles.css | 双布局、个人入口、公开页、全局样式 |
| web/src/features | market、opportunities、pathways、profile、favorites |
| web/src/auth、lib、data、i18n | 登录与回调、Supabase 与推荐、数据版本与校验、语言 |
| web/public/contracts、web/tests、web/scripts、web/deployment | 样例与合同、测试、构建、发布清单 |
| supabase/migrations | A1 六表、A3 技能来源、A4 路径幂等、删除本人账号四次迁移 |
| scripts、.github/workflows、docs、plans | 校验与浏览器脚本、检查、协作说明和历史记录 |
| .streamlit、utsc_nav、tests、data | 旧版 Python 演示和相关数据，保持隔离 |

web/package.json 要求 Node ≥22.12。实测 Node 24.22.3、npm 11.19.1。React 与 React DOM 19.3.1、React Router DOM 7.18.4、TypeScript 5.9.3、Vite 7.3.7、Vitest 4.1.12、Supabase JS 2.118.0、Ajv 8.20.0、ajv-formats 3.0.1。全局 CSS 与原生控件，无需引入新框架。website.yml 使用 Node 24。普通 build 生成演示与 Worker 资源，build:development 检查完整开发入口。docs/cloud-release.md 描述受保护分支和 Cloudflare Workers Builds；历史 README 的公开演示状态不用于证明现网状态。

## 导航和状态

| Hash 路径 | 当前功能与保护点 |
| --- | --- |
| #/ | PublicHomePage 展示趋势、五日摘要和四个任务入口。开发 Home 另附样例链接 |
| #/market、#/compare | 八类方向、技能提及率、组合、同条件比较。筛选写进 URL。可分析描述数为技能提及率分母，无分母与零提及分开 |
| #/trends | 按月岗位数、技术和软技能各前五。默认窗口回溯三个自然月，线上模式以多伦多日历为准，样例用包生成日。月末截取有效日期，跨四个月份标签有可能 |
| #/resources、#/opportunities | 关键词、技能与初中级检索；机会筛选、时间与日历。保留来源和过期状态 |
| #/me、#/account | 导航按钮打开原生 dialog，另有独立个人页。账号邮箱注册、登录、恢复与退出。未配置状态不模拟成功 |
| #/courses、#/profile | 完成课程存 profiles.completed_course_ids。经历候选本地抽取，显式确认才写 user_skills，不能根据课程自动认定掌握 |
| #/pathways、#/favorites | 完整版按目标技能维护路径及条目，隐藏无提及行。资源与活动收藏按用户重建控制器并提示结果 |
| #/sample | 开发样例可切换正常、空和拒收状态。published 隐藏。未知路由显示 NotFound |

PublicApp 未挂载完整账户功能，个人菜单仅有课程和路径及语言切换，#/pathways 指向 PublicResourcesPage，#/resources 指向独立资源检索。不能复用完整账户菜单暴露不可用操作。语言由 URL 的 lang、utsc-web.lang、本地缺省英文依次确定。已有 en、zh、fr，切换时保留规范 ID 和用户原文。本次未审定法语译文。

## 数据、身份与通知

DataVersionProvider 传递 marketBundlePath、schemaBasePath 和版本，缓存 Ajv 校验器。useMarketBundle 处理加载、取回失败、整体拒收、有效数据、过旧提示与重试，避免旧请求覆盖新结果。数据源区分 demo、integration、published。禁止将上游原始 JSONL 接入客户端或用样例替换失败结果。

AuthProvider 与 Supabase 会话配合。profiles、experiences、user_skills、favorites、learning_paths、path_items 六表依赖 RLS。保留邮箱确认与恢复回调、换号状态隔离和来源清理。未配置 Supabase，只检查公开或未登录状态。

TrendsPage.tsx 同时包含趋势、SkillCombinations 和 FiveDayDigest。构建脚本注入 marketDigests，缺省用 digestIssues 从快照计算最多 19 期，以完整五日区间对比前期。摘要链接带区间进入市场。未发现业务订阅表、退订端点或邮件投递队列。Auth 的邮件回调和监听器 unsubscribe 不能充当订阅服务。外部服务情况待确认。

## 四视口实测与优先级

截图位于 artifacts/v00。坐标以首页初始滚动位置的 CSS 像素计。下表任务卡片指四个首页任务链接所在容器。

| 视口 | 摘要顶部 | 任务卡片顶部 | 观察 |
| --- | ---: | ---: | --- |
| 1440 × 900 | 675 | 1005 | 摘要部分进入首屏，操作卡片在下方 |
| 1920 × 1080 | 675 | 1005 | 内容宽 816，首屏只露出卡片上沿部分 |
| 390 × 844 | 872 | 1299 | 导航视区 x=16–374，“我的”起点约 1023，需横滑 |
| 768 × 1024 | 764 | 1117 | 导航两行，高 84，任务卡片仍在首屏下方 |

1. 优先保证个人入口与语言可发现。完整应用在 640px 以内横向滚动，公开布局允许换行。保留原生对话框、Esc 和焦点返回，建议让个人入口独立于滚动区域。开发样例多一项导航，线上坐标需单独核对。
2. 首页标题说明后先出现趋势和摘要。建议先给学生明确的市场、资源或机会入口，保留日期、来源与演示标识，合并重复的演示说明。不要用删除风险提示换取首屏空间。
3. .site-main 最大宽 880，桌面正文有效宽 816。长说明沿用阅读宽度，比较表与趋势可以另设宽容器。移动端市场、趋势有内部滚动，增加列可滚动提示并保留行头。52 个页面视口均无文档级横向溢出。
4. 390px 下机会页高 6282、资源页 4683、市场页 4074。优先显示当前筛选、结果数与清除动作。保留空态、拒收原因、重试、收藏反馈和跳转正文。
5. styles.css 已有颜色变量、8px 圆角、系统字体、焦点轮廓与减少动效支持。部分后加规则硬编码颜色，角色条先换行后又覆盖为横滚。先归并重复规则，避免全局覆盖造成登录表单或表格回归。
