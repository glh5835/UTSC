# Career Prereq · UTSC

**What should I learn before applying for the job I want?**

Career Prereq helps University of Toronto Scarborough students connect Canadian job postings with skills, courses and campus opportunities. The interface is available in **English, Français and 中文**.

面向多伦多大学士嘉堡校区学生的独立项目。你可以从目标岗位出发，了解招聘中常见的技能，再选择相关课程、学习资源和校园活动。本项目由学生团队维护，非多伦多大学官方网站。

[预生产分支](https://github.com/glh5835/UTSC/tree/release/staging) · [正式分支](https://github.com/glh5835/UTSC/tree/release/production) · [自动化检查](https://github.com/glh5835/UTSC/actions) · [文档索引](https://github.com/glh5835/UTSC/blob/release/staging/docs/README.md)

## 从职业方向到本周计划

例如，你想做数据分析师，可以先在首页选好专业、年级和方向，再按下面的顺序探索。

| 想解决的问题 | 在哪里看 |
| --- | --- |
| 这个方向有哪些入门岗位？ | **Jobs** 按地区、职业阶段和技能筛选岗位，查看招聘来源。 |
| SQL 和 Python 在不同方向有多常见？ | **Market** 比较方向、技能提及率与历史趋势，区分招聘样本和官方统计。 |
| 下学期该选什么课？ | **Courses & Planner** 查看课程关系，结合先修要求安排选课计划。 |
| 缺少的技能怎么补？ | **Resources & Pathways** 查找学习材料，把目标技能加入个人学习路径。 |
| 这周有哪些实践机会？ | **Opportunities & Weekly** 按兴趣筛选活动，核对场次、资格和报名截止日期，导出日历。 |

## 如何理解数据

- **岗位日期**　默认窗口为近六个日历月。发布日期未知时，系统按首次采集的多伦多日期判断是否纳入，页面仍显示日期未知。手动指定日期时仅匹配已知发布日期。
- **技能提及率**　分母为筛选后去重且描述可分析的岗位数。提及率反映样本中的出现频率，无法直接判断某项技能是否为录用硬性条件。
- **活动周报**　默认最多展示十组活动，本期新增优先，组内按卡片日期排序。岗位是否仍开放、活动资格和课程安排请以原始来源为准。

网站使用经过审核的版本化数据包。查看[正式分支的数据版本与批准记录](https://github.com/glh5835/UTSC/blob/release/production/web/deployment/production-release.json)或[独立数据管线](https://github.com/wangzhuxirou-svg/Canadian-Early-Career-Data-Analytics-Job-Market)。实际线上版本以部署回执为准。

## 本地开发

使用 Node.js 24 和 npm。主网站位于 `web/`，采用 React、TypeScript 和 Vite。

```sh
git clone --branch release/staging https://github.com/glh5835/UTSC.git
cd UTSC/web
npm ci
npm run dev
```

打开 Vite 输出的本地地址。账户功能依赖 Supabase 配置，正式数据构建需要获批的数据包。根目录的 Python / Streamlit 原型保留供历史复现，启动主网站无需安装 Python 原型依赖。

### 提交前检查

在 `web/` 目录运行以下命令。

```sh
npm run typecheck
npm test
npm run build:development
npm run build
npm run test:deployment
npm run test:publication
```

`npm run build` 生成演示构建。真实账户隔离、Cloudflare 部署和线上页面需要分别验证。

## 协作与发布

功能与文档变更通过 PR 进入 `release/staging`，验证后再提交到 `release/production`。请勿提交密钥、个人资料、原始招聘数据或私有审核材料。

- [活动分期与站内提醒](https://github.com/glh5835/UTSC/blob/release/staging/docs/event-updates.md)
- [Cloudflare 发布、Supabase 验收与回退](https://github.com/glh5835/UTSC/blob/release/staging/docs/cloud-release.md)
- [开发环境与历史原型](https://github.com/glh5835/UTSC/blob/release/staging/docs/app_setup.md)
