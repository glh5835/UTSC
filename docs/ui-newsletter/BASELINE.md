# V0.0 · 开发基线与恢复说明

2026-12-21，网站仓库 [glh5835/UTSC](https://github.com/glh5835/UTSC)，远端 origin。Windows 协作目录本身不含 Git 根。已从同级 utsc-v2-20261202 创建独立 worktree utsc-ui-newsletter-bailin。新分支 feature/v2-ui-newsletter-bailin，无远端跟踪。

| 远端分支 | 审计时 HEAD | 用途 |
| --- | --- | --- |
| feature/utsc-v2 | 600b3144b52385a7fcc4c73f8d1ab92db0dfe267 | 本地同 SHA，源工作树干净，三语导航与市场功能起点 |
| main | 79c3af2e832b75b4410e937082e21de7a663054c | 默认分支 |
| release/staging | 957f358af863f55eb45a0dcf9bb31bcdd7facb3b | 预生产 |
| release/production | 11134b135faa371870886d16128bae988962c882 | 正式 |

[main 与 V2](https://github.com/glh5835/UTSC/compare/main...feature/utsc-v2) 自 1033e4a9 分叉，V2 独有 19 个提交，main 独有 2 个，涉及 opportunities/criteria.ts 和 opportunities-calendar.test.ts。V2 相对 staging 独有 8 个提交，缺 44 个。staging 相对 production 独有 44 个，缺 39 个。不能按提交数量推断部署状态。两条发布线的清单均为 2.0.20261220032127，V2 为 2.0.20261201180344，且 validation.ts 与发布线不同。集成时只移交 UI 变更，独立核对活动规则、数据校验与清单，禁止将 V2 直接覆盖发布分支。

## 本机保护

同源副本 utsc-production-current 与 utsc-site-handoff-reference-20261201 分别停在 861833e、f20212a。utsc-release-pin-20261128 有未跟踪的 web/deployment/production-release.json，utsc-v5-closeout-20261103 领先自身跟踪分支一个提交。均保持原样。未从旧副本复制环境文件、数据库或数据包。

在新工作树执行 git status -sb、git log -1 和 git worktree list 复查。首次文档提交的父提交即上表完整起点。需要原貌时，在相邻目录名尚未占用的情况下运行下列命令，保留当前修改。

~~~powershell
git worktree add --detach ../utsc-ui-review-600b3144 600b3144b52385a7fcc4c73f8d1ab92db0dfe267
~~~

本基线只保护源代码。忽略目录中的截图不会随 Git 恢复。未创建远程分支，未变更上线状态。
