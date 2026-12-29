# UTSC 周报真实邮件 P0 第二关 | 本机运行机制及受控上线手册

**本阶段仅获本机代码、全新隔离合成数据库与假HTTP供应商验收授权。以下真实项目、DNS、服务、邮箱、Cron 命令均为审批后模板，未执行。没有真实邮件、共享数据库迁移、Secrets、部署或 GitHub 上传。**

架构：Supabase 持久队列、原子claim和最终authorize → pg_cron 唤醒窄票据 → pg_net 只传单次ticket → Edge weekly-dispatch → 独立 Resend /emails；weekly-unsubscribe 免登录GET只确认、POST退订；weekly-webhook 原始签名与事务去重。不复用Auth SMTP。不改网站动效/三语模板及Annie、Seraphina职责。

## 安全与发信门禁

- 迁移源码不注册 schedule、不触发pg_net，不开启发送。DB默认 off、live_enabled=false、collection_enabled=false；Edge UTSC_WEEKLY_LIVE_ENABLE 默认非YES；两边都允许且双allowlist/明确同意/已验证邮箱才发。
- Toronto 上个完整自然周，次周周一10:00–周三10:00（本地DST）发送窗口，不补历史期。当前批准包 2.0.20261228041415 posting_to=2026-12-21，不覆盖12/21–12/27，必须阻断，不伪作0。
- data owner 批准 coverage、dataset、bundle/inventory SHA、code/contract SHA、九个schema SHA。Edge 固定HTTPS站点receipt+bundle+schema，验证raw bytes、schema/cross-record、完整周才共享现有统计/三语renderer。
- 同期pin不变、仅可撤回一次。冻结body/UUID/幂等键/语言/地址不变；如果同一环境同合约receipt规范更新到更晚dataset且旧pin仍获批准，只处理已冻结旧队列、不再次生成旧期。错环境、同版hash/code/contract错误或不可证明receipt则暂停。入队前换语言拒旧候选；入队后冻结。退订/换址/删号/退信投诉抑制取消未授权队列，已提交服务商不可撤回。
- 唯一账本/原子claim/authorize/预算，逐次重试保持字节一致且23h55m内同key；未知超窗隔离，accepted不等于 delivered。每期/日默认尝试10、最多50（包含重试）；单wake只领一封。90秒票据一次性消费后短期run5分钟；pg_net只传票据、不传管理员或Resend密钥（排队内容可见）。
- payload私有冻结含收件地址+退订URL，绝不写日志、客户端。token表只存摘要（绑定原地址，有效一年）；owner-only清理24h后的终态正文，保留摘要/审计/退订；无清理schedule。若长期off、取消期次或planned/retry僵滞，在试点前另批停止/隔离/终态标记/清理流程，不自动重发或删同意。
- Webhook Svix HMAC原始body、5分钟timestamp、事件去重及provider ID/tag匹配，乱序不逆退。不开打开/点击跟踪。

## 1. 可复现本机验收（不接真实服务）

~~~powershell
git status --short
git rev-parse HEAD
cd web
npm ci
npm run typecheck
npm test
npm run build:weekly-edge
npm run build:development
npm run build
npm run test:deployment
npm run test:publication
cd ..
deno check --no-remote --no-npm --no-config --no-lock supabase/functions/weekly-dispatch/index.ts supabase/functions/weekly-unsubscribe/index.ts supabase/functions/weekly-webhook/index.ts
deno run --no-remote --no-npm --no-config --no-lock --allow-net=127.0.0.1 supabase/tests/weekly-runtime-deno-smoke.ts
~~~

build:weekly-edge 使用锁定esbuild将共享web renderer、weeklyIssue及AJV/cross-record打包为 ignored supabase/functions/_shared/weekly-render.generated.mjs；三条Edge入口一同预检，实际deploy前必须重建及Deno检查，不部署跨项目web/src路径。实际 Supabase Gateway/Auth/PGRST/pg_net/cron、DNS与供应商收件未验证。用全新独立本机PG17.12/合成auth stub/假HTTP供应商测事务，绝不能使用现有数据库。测试脚本 web/tests/weekly-runtime-db-qa.mjs；环境依赖：便携 @embedded-postgres/windows-x64@17.12.0-beta.19 固定已验证包（禁安装脚本）、pg@8.23.1隔离ignored client、新ASCII temp root+SCRAM+随机loopback端口。先确认数据目录与临时身份，按脚本要求配置本地metadata与公开包；当前Toronto窗口执行 node web/tests/weekly-runtime-db-qa.mjs --p1 或 --http；不改系统时间。结束停止新集群，证据/便携工具在ignored artifacts。仅合成测试。

### 每周只读签发候选（避免人工抄SHA）

由既有审核/发布流程导出实际部署 deployment.json、固定公开 bundle 和 /contracts/2.0.0/schemas/ 九文件，仅公开批准归档。以下脚本读取本地文件和声明覆盖，核对 receipt 环境/原始bundle SHA，计算9个schema hash并用相同AJV+cross/完整周门禁。输出精确 approval candidate JSON；不足 candidate=null。不连接DB、不发信、不签发。

~~~powershell
cd web
npm run build:weekly-edge
node scripts/weekly-approval-candidate.mjs --receipt <DEPLOYMENT_RECEIPT_JSON> --bundle <APPROVED_BUNDLE_JSON> --schemas <APPROVED_SCHEMAS_DIR> --target staging --site-origin <APPROVED_HTTPS_SITE> --supabase-origin <APPROVED_SUPABASE_ORIGIN> --sender <APPROVED_PLAIN_SENDER_EMAIL> --template-version weekly-v1
~~~

--as-of <ISO UTC> 仅离线回放；现行DB强制当前周。candidate.approval_reference=null，automatically_approved=false。Seraphina仍需独立审核覆盖和正式归档；后续建议接既有受保护审核/发布CI生成候选及证据，另批最小权限签发流程写入一期immutable approval记录，绝不绕过数据审核或开启发信。**自动签发尚未接通，owner受控批准仍必需；候选资料不需手抄。**

## 2. staging 真实迁移及端点部署（待明确另批）

先确认独立staging project ref、源码/receipt、schema owner、迁移历史、备份恢复及批准环境，禁止默认操作共享staging/production。

~~~powershell
supabase link --project-ref <APPROVED_STAGING_PROJECT_REF>
supabase migration list --linked
supabase db push --linked --dry-run
# 审核增量、备份后单独批准
supabase db push --linked
cd web; npm run build:weekly-edge; cd ..
supabase functions deploy weekly-dispatch --project-ref <APPROVED_STAGING_PROJECT_REF> --no-verify-jwt
supabase functions deploy weekly-unsubscribe --project-ref <APPROVED_STAGING_PROJECT_REF> --no-verify-jwt
supabase functions deploy weekly-webhook --project-ref <APPROVED_STAGING_PROJECT_REF> --no-verify-jwt
~~~

验证上传包含generated renderer，无外部npm或其他项目源码运行时路径。JWT gateway关闭仅用于上述自认证端点；真实Auth验证邮箱/删号/RLS/Service RPC权限必须单独实测。Edge默认SUPABASE_URL和SUPABASE_SERVICE_ROLE_KEY不读取/提交/传Cron。

Edge Secrets owner在明确隔离目标设置（不进仓库）：
~~~powershell
supabase secrets set --project-ref <APPROVED_STAGING_PROJECT_REF> --env-file <OWNER_CONTROLLED_RESTRICTED_FILE>
~~~
UTSC_WEEKLY_TARGET=staging（或production）、UTSC_WEEKLY_SITE_ORIGIN=https://<approved-site>、UTSC_WEEKLY_SUPABASE_ORIGIN=https://<project>.supabase.co 必须等于Edge SUPABASE_URL；UTSC_WEEKLY_SENDER=<plain verified email>、UTSC_WEEKLY_SENDER_IDENTITY=<approved name>、UTSC_WEEKLY_CONTACT_ADDRESS=<approved contact/mail address>、UTSC_WEEKLY_TEMPLATE_VERSION=weekly-v1。UTSC_WEEKLY_ALLOWED_ADDRESS_SHA256=<exact email UTF8 SHA256 list max50>，默认空。UTSC_WEEKLY_LIVE_ENABLE=NO。RESEND_API_KEY独立team/发件域受限Sending key、RESEND_WEBHOOK_SECRET环境独立，只owner Secrets，禁止进Git、SQL/Cron/日志。真实试点须另批YES。

### DB owner 审批后手工配置（模板，未执行）

~~~sql
update weekly_private.settings set target='staging',
 delivery_mode='off', live_enabled=false, collection_enabled=false,
 site_origin='<APPROVED_SITE_ORIGIN>', supabase_origin='<APPROVED_SUPABASE_ORIGIN>',
 runner_endpoint='<APPROVED_SUPABASE_ORIGIN>/functions/v1/weekly-dispatch',
 unsubscribe_origin='<APPROVED_SUPABASE_ORIGIN>/functions/v1/weekly-unsubscribe',
 sender='<APPROVED_VERIFIED_EMAIL>', max_attempts_per_issue=10, max_attempts_per_day=10
where singleton;
~~~

仅data owner签认可重现候选、独立覆盖和正式归档后新增一期；schema_sha256s 9个键为 bundle/common/manifest/market-job/skill/course/resource/opportunity/organizer。现有同一期审批不可改写。当前12/21–12/27无完整包不能假造。

~~~sql
insert into weekly_private.approved_releases(
 target,week_start,dataset_version,bundle_sha256,inventory_sha256,code_commit,contract_commit,
 schema_sha256s,posting_from,posting_to,site_origin,supabase_origin,artifact_url,
 template_version,sender,unsubscribe_origin,approval_reference
) values (
 'staging','<TORONTO_MONDAY>','<DATASET>','<BUNDLE_SHA>','<INVENTORY_SHA>','<CODE_SHA>','<CONTRACT_SHA>',
 '<EXACT_9_SCHEMA_HASHES_JSON>'::jsonb,'<APPROVED_COVERAGE_FROM>','<APPROVED_COVERAGE_TO>',
 '<SITE_ORIGIN>','<SUPABASE_ORIGIN>','<SITE_ORIGIN>/releases/<DATASET>-<BUNDLE_SHA>/bundle.json',
 'weekly-v1','<APPROVED_VERIFIED_EMAIL>','<SUPABASE_ORIGIN>/functions/v1/weekly-unsubscribe','<DATA_OWNER_APPROVAL_EVIDENCE>'
);
~~~

仅经批准、已经验证邮箱的受控测试账号，明确user ID供owner加入DB allowlist。不查询/导入全校联系人。

~~~sql
insert into weekly_private.allowlist(user_id,verified_address_digest)
select id,sha256(convert_to(email,'UTF8')) from auth.users
where id in ('<APPROVED_TEST_USER_UUID>') and email_confirmed_at is not null
on conflict(user_id) do nothing;
~~~

实际项目须单独确认pg_net/pg_cron扩展及owner权限，未启用时按Supabase官方控制台流程，不擅改其它任务。端点部署及完整数据签发后才开启dry-run，仍无发信/入队：

~~~sql
update weekly_private.settings set delivery_mode='dry_run',live_enabled=false,collection_enabled=false where singleton;
-- Within approved Toronto issue window; returns UUID or null, never credentials.
select weekly_private.trigger_runner();
~~~

检查 dry-run/data-blocked，provider无请求、账本不创建。真实Auth A/B、已验证邮箱、换址、退订/删号人工测试不得使用未授权学生数据。

## 3. 供应商及真实收件（独立审批）

1. 选择独立Resend team/指定域Sending key/webhook secret。owner确认域名、DNS（SPF/DKIM/DMARC）、真实发件主体及联系/邮寄地址、CASL适用性与数据存放、费用配额。免费计划官方示例100/日、3000/月，须扣其它用途，禁自动超额，不复用Auth SMTP。
2. **供应商层测试**：官方 delivered@resend.dev、bounced@resend.dev、complained@resend.dev、suppressed@resend.dev 能测试真实供应商事件、不发给学生，仍需服务账号/额度许可。它们不是验证订阅者，**不加入UTSC正常或production名单**。单独供应商层测试/批准的临时receiver；未知delivery tag不得打正式Webhook。见 https://resend.com/docs/dashboard/emails/send-test-emails 。
3. **真实收件闭环**：无已验证域名时 onboarding@resend.dev 只能发Resend账号所有者本人；其他自愿测试者需独立验证发件子域。另批3–5个受控邮箱（硬上限10），每人真实验证账户与明示订阅，双allowlist。设置该环境 webhook=https://<project>.supabase.co/functions/v1/weekly-webhook，sent/delivered/bounced/complained/suppressed/failed。验收实际签名/回执关联、收件箱/垃圾箱、HTML/text与三语/手机、原始MIME SPF/DKIM/DMARC及List-Unsubscribe/One-Click被DKIM签名，并确保退订后下一周不发。不开打开/点击跟踪。
4. 经受控实际试点批准，才能分别打开 Edge UTSC_WEEKLY_LIVE_ENABLE=YES 和 DB delivery_mode=live、live_enabled=true、collection_enabled=true。检查名单/预算/完整源数据，先手工一次 trigger_runner 验收，再审批 schedule。
5. **以下调度命令未执行**，仅在明确审批后DB owner注册：
~~~sql
select cron.schedule('utsc-weekly-staging','*/5 * * * *',
  $$select weekly_private.trigger_runner();$$);
~~~
UTC tick 仅唤醒，DB+Edge以Toronto时区/DST校验；短期run五分钟内不会签新票，每期最多50尝试，包含重试；监控provider其它用途及总配额。完整一周通过后再扩大，并拒绝过期/旧数据补发。Production 独立目标/Secrets/provider/域/审批数据与保护分支，先20–50名自愿者试点一完整周期，再批准扩量。严禁直接复制staging/demo静态包到production。

## 4. 停发、回滚和监控（owner审批）

错对象/重复/跨环境、pin/覆盖错误、费用/投诉超阈、未知超窗、无心跳：先关停再核实。

~~~sql
update weekly_private.settings set delivery_mode='off',live_enabled=false,collection_enabled=false where singleton;
select cron.unschedule('utsc-weekly-staging');
-- exact invalid approval may be revoked once; never replace that issue.
update weekly_private.approved_releases set revoked_at=now()
where id='<EXACT_APPROVED_RELEASE_ID>' and revoked_at is null;
~~~

Edge UTSC_WEEKLY_LIVE_ENABLE=NO，保留 unsubscribe/webhook 与 consent/suppression/ledger，不恢复旧同意、不自动重发。监控仅status计数、超时/unknown、总attempts、事件计数/缺数据/心跳；不输出邮箱/token/payload。对账 accepted≠delivered，未知超窗只人工核实。实际留存、加密、备份与存放区域由owner批准。终态正文过24h的owner-only清理需另批 select weekly_private.purge_terminal_payloads(); 无自动清理schedule；不能清理/回滚同意和退订审计。若关停后计划/重试任务长期残留，实装前集体确认过期隔离标记及终态清理手册，避免永久存正文或误发送。

本地分支 codex/dot-weekly-runtime-20261228，父 5b25cd43ecb4b6a1f847beff36f597a951019297，#120/#121和早期工作区保持。候选无真实项目写入、无SQL实际环境迁移、无实际provider/域名/受控邮箱、无发布。下一阶段仅按具体审批范围推进。

官方来源：[Supabase deploy](https://supabase.com/docs/guides/functions/deploy) · [依赖](https://supabase.com/docs/guides/functions/dependencies) · [调度pg_net警示](https://supabase.com/docs/guides/functions/schedule-functions) · [Resend test](https://resend.com/docs/dashboard/emails/send-test-emails) · [idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys) · [Webhook验签](https://resend.com/docs/webhooks/verify-webhooks-requests) · [RFC8058](https://www.rfc-editor.org/rfc/rfc8058.html) · [CASL](https://crtc.gc.ca/eng/com500/faq500.htm)。


## 本地验收证据

- 指定SHA匹配公开包测试：725通过/3跳过，TS通过；独立PG真实多连接与HTTP闭环通过。覆盖Auth stub/角色ACL、默认关闭、票据两会话竞争、三会话claim、双authorize只一次、language前后冻结、地址变更/删号/退订、每日与每期预算、跨版本/环境错误、同pin原payload和UUID、429→200、24h未知、签名重放/乱序、终态清理。实际provider和正式Auth/PGRST/pg_net/cron未验。
- 原合格界面保持：44个静态文件字节完全一致、三语桌面/手机浏览器9/9。本机5313仅访客Demo，旧5311保留。
- 便携Deno2.6.10官方ZIP SHA256 6b26d272c2107ca63474c5702c824132a4a3e4469463edf0f327b9b5a5f5f854，三实际Edge离线check通过，环回HTTP smoke通过（无env权限，GET仅读、两种POST、文件拒绝、默认provider禁止）。
- 只读生成器从实际公开staging deployment receipt、SHA匹配2.0.20261228041415 bundle及九schema验证：eligible=false、automatically_approved=false、candidate=null。批准数据posting_from 2026-09-27、posting_to 2026-12-21，缺12/22–27，禁止回退旧期。
- 实际Supabase/Resend/DNS/学生账号/真实邮件和Cron未运行；不把本机SQL +假provider验收冒称已上线。

### 发布分支与迁移范围补充强制门禁

本地二阶段分支父提交源于2026-12-28的真实 release/staging 6ac9e8e；它不是未来的发布分支。任何后续上传/合并前先查询和安全对齐实际最新 release/staging，保持 #120/#121、Annie 与 Seraphina 已合入的内容，不从当前本地候选直接部署。按保护规则开经独立审核的 PR，并重跑完整验收；实际部署只能从明确批准的受保护发布提交进行。

**db push --linked --dry-run 必须逐条确认迁移清单恰好是本次获准的 weekly migrations**（20261228000200_weekly_subscription_p0.sql、20261228000300_weekly_delivery_p1.sql），或额外逐项列出且已明确批准的依赖。出现 #120/course plan、任何未审或未获明确授权的迁移、目标项目不一致、历史分叉、异常dry-run时，立即停止，不得顺手推送共享数据库的其它 pending migrations；不使用 --include-all 绕过。两个项目各自独立审核、备份及批准。
