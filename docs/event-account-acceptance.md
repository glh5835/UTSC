# 近期活动账号同步｜双设备验收与回滚

## 给验收同学：先验证“看到了”，再验证“不重复”

只在**已获批准、已装本次迁移和候选前端的隔离测试站**操作。普通公开 Demo 没有真实账号，不是此项验收入口。准备同一账号 A（电脑和手机各登录一次）、独立测试账号 B，以及尚未确认的活动 X。不要把密码、验证码或真实学生信息写进验收记录。

| 操作 | 应该看到 |
|---|---|
| 电脑 A 首次从普通首页恢复会话 | 提醒开启，至少真实看到一项匹配活动 X。不是在周报直达页等弹窗。 |
| 电脑 A 设置“比赛＋数据/AI”，手机 A 刷新 | 筛选与开关相同；手机改开关，电脑重新进入或刷新也相同。 |
| A 在电脑确认本批，手机重新加载 | 同一修订不再提示，包括该批折叠项；内容真正更新才重新提醒。 |
| 同一台电脑退出 A、登录新 B，不清浏览器 | B 用自己的设置，仍能看到 X。再回 A，原设置及确认记录不丢失。 |
| 离线或模拟保存失败、访客转登录 | 明示未同步，可重试；临时筛选不冒充账号设置，访客选择须主动采用。 |
| 核对候补或限人群活动 | 来源写明的候补/资格保留；不承诺有名额。只有明确截止且在临近窗口内才在提醒优先。 |

账号在重新登录、重新加载、恢复可见/前台时读取云状态；已打开的前台页也会定期刷新，不承诺两个设备同时打开时只显示一次。已确认历史最多保留最近 2,048 个唯一“活动＋修订”；已有浏览器旧设置只在同账号尚无云记录时由本人选择采用，最多导入最近 512 条。不要以两个空弹窗判通过。

**本次本地验证不等于真实 Supabase、PostgREST、测试账号或上正式站。** 未经批准不执行远端 SQL、不发送邮件，#122 仍暂停。

## Release notes (English)

This candidate extends the accepted homepage from PR #137. Its original rollback point is `3f95e48482ca3fb3453880902433b657841621d7`, one commit above the checked staging baseline `d46d0d04bdd81c33db5f018cb817ae8aa2fc099b`. Keep the public demo guest-only. Do not treat a build, mock account, or reviewed migration file as a deployment or a real-account pass.

## Scope

Account filters, sign-in notification preference and acknowledged event revisions belong to the authenticated identity, not to a particular device. A guest can explore events without creating a cloud subscription. No email, background push, cron, real-time delivery guarantee or change to account confirmation/recovery is part of this candidate. Monday/Thursday are editorial update days subject to review, not guaranteed notification times.

## Before live acceptance

1. The release owner confirms the approved target **isolated staging project**, scoped migration list, candidate commit, rollback reference, and who can run SQL. Do not run a bulk database push. If there are unrelated pending changes (including the course-plan migration), stop and resolve separately. No production database, provider, API secret or student account is needed for local simulation.
2. Stage the exact reviewed migration, then the account-enabled frontend. Confirm guest public demo still works without a Supabase client. An old frontend may still write browser-only settings; use the new build on both clients during acceptance.
3. Use two designated staging accounts A/B (do not use student accounts), two separate clean browser profiles/devices, same staging URL, and at least one eligible, approved, unexpired event X matching the test labels. Note the event title/revision, real timestamp, build and public data pin; never record passwords, tokens, user IDs, private activity history or real student screenshots.

## Manual acceptance (the owner performs this later)

- **Positive control:** Sign in as fresh A with reminders on. Restore the session on the ordinary homepage in a visible tab. Confirm X really appears before testing silence. Direct links to weekly and planner are deliberately quiet.
- **Same person, different device:** Choose a distinctive filter on device 1. On device 2 sign in as A and refresh; verify that filter and reminder switch match. Change the switch on device 2; refresh device 1 and verify. Turn reminders back on before the dismissal test. A save failure must not claim success.
- **Acknowledged revisions:** With an unseen matching event, confirm the entire displayed batch (including folded items) on device 1. Refresh device 2 and check that the same unchanged revision is not proposed again. A genuine reviewed revision update, not a language or ordinary bundle refresh, is a fresh candidate.
- **Distinct people, same device:** Switch from A to fresh B without clearing storage, using the same ordinary homepage. B should see their own filter/switch and X. Switch back to A and check the saved choices and X's acknowledged state. Two blank dialogs are not a positive control.
- **Guest and failures:** On weekly try a guest filter, sign in from that tab, choose “keep” and verify the cloud settings are unchanged. Repeat and explicitly adopt the filter. Check missing migration/offline reads and failed writes show an honest retry state and do not silently fall back to someone else's data.
- **Content/UI:** Check applicable eligibility, candidate/waitlist wording retained from reviewed sources and truthful CTA. Check the nearest published registration deadlines in the sign-in notice, homepage practice's three groups, homepage roundup's ten unfiltered groups, and all matching groups after filtering. Repeat narrow mobile + desktop, keyboard/Back, reduced motion and zh/en/fr.
- Report each row pass/fail/not run with expected vs actual. This is **not** the broad cloud signup/deletion/recovery suite.

## Rollback

For UI regressions, point the isolated preview back to the local rollback commit, or revert onto a fresh candidate branch; never force-push or reset a shared branch. Before any real rollout, preserve a protected release reference. Stop activation first and restore the previously approved application if necessary. Leave account-scoped rows and their access controls intact during UI rollback; do not drop tables or delete account state as a rollback shortcut. Any later data removal requires a separate owner-reviewed plan. Staging approval does not authorize production.
