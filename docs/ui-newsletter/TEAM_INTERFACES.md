# 协作边界与依赖

按本次三人分工，旧版 docs/data-integration.md 的双人描述仅作历史参考。V2 顶端提交署名 glh5835，无法据此判断每段代码的作者。

| 负责人 | 已有实现与潜在冲突 | 对接方式 |
| --- | --- | --- |
| 白霖 | web/src 下 App.tsx、PublicApp.tsx、components/{Layout,PublicLayout}.tsx、pages/MySpace.tsx、public/PublicHomePage.tsx、styles.css | 两种入口同步检查。新样式按模块限定作用域，保持路由、菜单焦点和数据声明 |
| Seraphina | i18n/{en,zh,fr}.ts、components/LanguageToggle.tsx、features/pathways/ResourcesPage.tsx、features/market/{MarketPage,FilterPanel}.tsx、data/validation.ts | 使用现有词典键、资源 q/skill/level 查询约定和规范 ID。法语校对、数据展示、集成部署交她确认 |
| Annie | features/market/TrendsPage.tsx、marketHistory.ts、stats.ts、MarketPage.tsx | 趋势、组合及统计口径由她确认。UI 消费已计算结果，避免在邮件内重算 |
| 共同交界 | web/scripts/build-production.mjs、web/deployment/production-release.json、web/src/data/sources.ts | 保留现有包版本与摘要生成路径，不提交旧清单，不动流水线 |

## 远端在途事项

[PR 65](https://github.com/glh5835/UTSC/pull/65) 修正简历归属和否定，目标为 [PR 29](https://github.com/glh5835/UTSC/pull/29) 的分支，两者均开放，作者 wangzhuxirou-svg。避免调整画像抽取规则。未找到能独立归属 Annie 的在途 PR。数据 [63](https://github.com/glh5835/UTSC/pull/63)、[64](https://github.com/glh5835/UTSC/pull/64) 已合入对应发布线，[66](https://github.com/glh5835/UTSC/pull/66) 为待合入 staging 的 2.0.20261221022211。历史开放 PR 4、6、7 不作为 V2 基线。

## 只读与待设计接口

- 当前 MarketDigest 含 period.postedFrom/postedTo、count、analyzable、comparable、gains[{id,points}]。points 是百分点。没有可比分母时不得宣称增长。市场链接保留 from/to，版本和生成日取自同一包。与 Annie 核对缺期、部分覆盖和多伦多日期边界。
- 订阅接口尚未确认。建议按当前会话读取本人偏好，明确订阅状态、语言、频率、同意版本与时间。服务端决定身份和投递地址，浏览器不直接发信。接口缺失时单独使用明确标注的本地演示适配器。注册和收藏均不表示同意订阅。
- 待 Seraphina 确认隔离环境、身份权限、退订凭证和发送服务。正式设计应支持幂等退订、发送前再查状态、按收件人和期次去重、失败重试及脱敏日志。投递周期独立于五日统计区间。未配置时不得显示已发送或已订阅。

## V0.2 · Overview 数据与交接

- 预生产公开快照 2.0.20261220032127，SHA-256 dd9a3316aa097495df3cf935bcf3fee1995fb176c04dd085fb66866b5fcf6d13。生成于 2026-12-20 03:21 UTC，发布覆盖 09-27 至 12-14。12-21 多伦多日期下沿用 viewFilter 三个月窗口。formalJobs 333 条，D=249。每个方向显示 D / 方向样本数，技能提及率为 N / D，D=0 不展示虚假比例。实时状态与快照发布日期不同。
- summarizeWeek 以周一为起点按 posted_date 取数，非 first_seen_at。缺少当周覆盖时展示数据截止前最近完整自然周并注明缺口。12-07 至 12-13 计 11 条，其中实习 4 条，最多为 Data Engineer。不推断同比、首次发现或技能涨幅。月度与组合直接使用 history 与 skillPairs，五日摘要保持独立。
- 精选按日期倒序从合规记录中优先选择有公司、有技能和可分析描述的不同雇主，至多四条。详情使用内部 job_key，额外排除 unavailable、明显失效标题及不可用来源。展示列表去重与统计窗口相互独立。当前合同没有完整在招状态和精确城市，显示市场地区和职业阶段。Seraphina 需确认有效期、权威精选标记、精确地点、雇佣方式、云收藏类型和账号隔离。勿将旧分支的发布清单带上线。
- Annie 需核对跨期覆盖和可比性，提供可比较的周技能变化后再展示涨幅。周报只展示开放状态，未收集地址。法语新增文案待 Seraphina 校对。后续阶段以白霖最新指令为准。
