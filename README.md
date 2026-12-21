# UTSC Career & Practice Navigator

面向 University of Toronto Scarborough（UTSC）学生的职业与实践导航平台，帮助学生了解数据分析相关职业方向、识别市场技能需求、探索课程与实践资源，并制定个性化学习路径。

A bilingual career exploration and learning-planning platform for UTSC students, connecting labour market insights, academic courses, professional skills, learning resources, and career opportunities.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Database-3FCF8E?logo=supabase&logoColor=white)
![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)
[![Website checks](https://github.com/glh5835/UTSC/actions/workflows/website.yml/badge.svg)](https://github.com/glh5835/UTSC/actions/workflows/website.yml)

## 项目愿景 · Project Vision

帮助 UTSC 学生建立从职业探索到实际行动的完整学习路径：

**职业探索 → 市场分析 → 技能评估 → 课程选择 → 学习规划 → 实践机会**

项目将招聘市场数据、学校课程、学习资源及实践机会整合到统一平台，帮助学生作出有数据依据的职业与学习决策。

## 核心功能 · Features

| 功能模块 | 主要功能 |
| --- | --- |
| Market Overview | 职业市场概览、八类规范职业方向、岗位筛选、技能需求统计 |
| Role Comparison | 不同职业方向之间的技能需求与市场样本比较 |
| Courses & Skills | 课程浏览、课程完成记录、候选技能映射及技能确认 |
| Resources | 根据目标职业和技能推荐学习资源 |
| Profile | 个人经历管理、候选技能提取及个人技能记录 |
| Pathways | 个性化学习路径、学习任务与进度管理 |
| Opportunities | 经审核的活动与实践机会、日期筛选及日历导出 |
| Saved Items | 学习资源与活动收藏 |
| Account | 用户注册、登录、邮箱验证、密码重置及账户管理 |
| Localization | English / 中文界面切换 |

平台支持匿名浏览公开内容；登录后可使用个人资料、技能确认、学习路径和收藏等功能。

## 项目状态 · Project Status

截至 **2026-12-21**：

- 网站 A0–A8 功能已实现。
- 已建立 React 正式网站及 Cloudflare Workers 发布流程。
- 已建立 Supabase 用户认证与个人数据管理架构。
- 已建立独立的预生产与正式发布环境。
- 已实现版本化真实数据包验证及发布机制。
- 已建立 GitHub Actions 自动化检查流程。
- 网站 V2 UI 与用户体验改进持续开发中，未合并功能不计入当前正式版本。

### 数据版本

| 项目 | 当前状态 |
| --- | --- |
| 数据合同版本 | `2.0.0` |
| 正式分支数据版本 | `2.0.20261220032127` |
| 预生产分支数据版本 | `2.0.20261220032127` |
| 最新候选数据版本 | `2.0.20261221022211` |
| 正式数据更新 | [PR #64](https://github.com/glh5835/UTSC/pull/64) |
| 最新预生产候选 | [PR #66](https://github.com/glh5835/UTSC/pull/66) |

以上为 README 更新时核实的 GitHub 仓库状态。

最新数据版本请以各发布分支的 release pin 及实际部署回执为准：

- [Staging Release Pin](https://github.com/glh5835/UTSC/blob/release/staging/web/deployment/production-release.json)
- [Production Release Pin](https://github.com/glh5835/UTSC/blob/release/production/web/deployment/production-release.json)

GitHub PR 合并不等同于完成线上部署及实际用户验收。

## 技术架构 · Architecture

```mermaid
flowchart TD
    A[Independent Data Repository] --> B[Data Collection and Processing]
    B --> C[Classification and Data Review]
    C --> D[Approved Versioned Data Package]

    D --> E[GitHub Staging Release]
    E --> F[Validation and Staging Deployment]
    F --> G[GitHub Production Release]
    G --> H[Cloudflare Workers]

    H --> I[React Web Application]
    I --> J[Market and Career Insights]
    I --> K[Courses and Resources]
    I --> L[Opportunities]

    I <--> M[Supabase Auth and Database]
    M --> N[Personal Profile and Skills]
    M --> O[Learning Pathways and Favorites]
```

### Frontend

- React
- TypeScript
- Vite
- React Router
- Responsive Web Design
- Internationalization

### Backend & Database

- Supabase Auth
- PostgreSQL
- Row Level Security（RLS）
- Database Migrations

### Deployment & Quality Assurance

- Cloudflare Workers
- GitHub Actions
- Protected Release Branches
- Vitest
- Runtime Schema Validation
- SHA-256 Data Integrity Verification

## 数据架构 · Data Architecture

网站与数据采集管线采用独立仓库架构。

### Website Repository

本仓库负责：

- 网站开发与用户交互。
- 职业市场数据展示。
- 课程与技能资源展示。
- 用户账户与个人数据管理。
- 学习路径及实践机会功能。
- 数据包消费、验证与网站部署。

### Data Repository

[Canadian Early Career Data Analytics Job Market](https://github.com/wangzhuxirou-svg/Canadian-Early-Career-Data-Analytics-Job-Market)

独立数据仓库负责：

- 招聘市场数据采集。
- 数据清洗与去重。
- 职业角色分类。
- 技能提取与统计。
- 课程及资源数据维护。
- 实践机会候选审核。
- 版本化数据包生成。

网站正式构建仅接受符合数据合同、具有批准记录且通过完整性校验的数据包。

## 数据可靠性 · Data Reliability

项目采用明确的数据统计与发布规则：

- 以规范职业角色组织招聘市场数据。
- 对岗位记录进行去重。
- 技能提及率以具有可分析职位描述的岗位数量为分母。
- 不将缺乏有效样本的结果错误展示为 0%。
- 区分真实发布数据、历史数据及 SYNTHETIC 模拟数据。
- 保留数据来源、采集时间及数据版本信息。
- 使用 SHA-256 校验发布包、清单与归档文件。
- 未通过审核或完整性检查的数据不得进入正式发布环境。

岗位中的技能提及不直接代表岗位的必需条件，也不代表学生已经掌握相关技能。

课程和活动的实际开设情况、参加资格及有效性应以原始官方来源为准。

## 用户数据与隐私 · Privacy & Security

项目使用 Supabase 管理用户身份认证及个人数据。

目前个人数据模型包含六张核心数据表：

| Table | Purpose |
| --- | --- |
| `profiles` | 用户个人资料与课程完成记录 |
| `experiences` | 用户个人经历 |
| `user_skills` | 用户确认的个人技能 |
| `favorites` | 学习资源与活动收藏 |
| `learning_paths` | 个人学习路径 |
| `path_items` | 学习路径任务及进度 |

安全设计包括：

- Row Level Security（RLS）用户数据隔离。
- 公开市场数据与私人用户数据分离。
- 独立的预生产与正式 Supabase 环境。
- 邮箱验证及密码重置。
- 用户自助账户删除。
- 禁止将数据库管理密钥放入前端。
- 禁止将用户个人记录或未经授权的原始数据提交到 GitHub。

## 分支管理 · Branch Management

| Branch | Purpose |
| --- | --- |
| `main` | 网站主要开发基线 |
| `release/staging` | 预生产发布与数据验证 |
| `release/production` | 正式网站发布 |
| Feature branches | 独立功能开发及缺陷修复 |

预生产与正式发布分支采用受保护的 Pull Request 流程。

### Release Workflow

```mermaid
flowchart LR
    A[Development or Data Update] --> B[Pull Request]
    B --> C[Automated Checks]
    C --> D[Independent Review]
    D --> E[Staging Deployment]
    E --> F[Release Verification]
    F --> G[Production Approval]
    G --> H[Production Deployment]
```

数据更新和网站发布应保留必要的版本、审批、校验及部署记录。

正式环境发生异常时，应使用最近一次已批准的 Cloudflare Worker 版本进行回退，并同步发布分支记录。网站回退不应擅自重置用户数据库。

## 本地开发 · Getting Started

### Prerequisites

- Git
- Node.js ≥ 22.12
- npm
- Docker（仅在使用本地 Supabase 时需要）

GitHub Actions 使用 Node.js 24 运行网站检查。

### 1. Clone the Repository

```bash
git clone https://github.com/glh5835/UTSC.git
cd UTSC
```

### 2. Install Frontend Dependencies

```bash
cd web
npm ci
```

### 3. Start the Development Server

```bash
npm run dev
```

默认开发地址：

```text
http://localhost:5173
```

未配置 Supabase 时，仍可浏览独立的公开样例内容。

### 4. Configure Supabase（Optional）

在仓库根目录执行：

```bash
npm ci
npm run supabase:start
```

复制 `web/.env.example` 为 `web/.env`，配置本地隔离 Supabase 环境：

```env
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_publishable_key
```

不得提交实际环境凭据、数据库管理密钥或私人测试资料。

详细配置说明见 [web/README.md](web/README.md)。

## 测试与构建 · Testing & Build

在 `web/` 目录执行：

```bash
npm run typecheck
npm test
npm run build:development
npm run build
npm run test:deployment
npm run test:publication
```

在仓库根目录运行本地真实账户与 RLS 隔离验收：

```bash
npm run test:rls-acceptance
```

该验收需要已启动并正确配置的本地隔离 Supabase 环境。

正式应用构建命令：

```bash
npm run build:production
```

正式构建需要对应的批准数据包、目标环境配置及发布 pin。不得使用合成演示构建替代正式应用。

自动化检查历史：

[GitHub Actions — Website checks](https://github.com/glh5835/UTSC/actions/workflows/website.yml)

## 部署架构 · Deployment

项目使用独立的 Cloudflare Workers 环境。

| Environment | Git Branch | Worker |
| --- | --- | --- |
| Staging | `release/staging` | `utsc-career-navigator-staging` |
| Production | `release/production` | `utsc-career-navigator` |

两个环境使用独立的 Supabase 项目及发布配置。

正式构建产物位于：

```text
web/production-dist/
```

每次正式数据发布需核对：

- Website commit SHA
- Data contract commit
- Dataset version
- Bundle SHA-256
- Inventory SHA-256
- Archive SHA-256
- Approval reference
- Cloudflare deployment receipt

详细发布流程见：

[Cloudflare & Supabase Release Guide](docs/cloud-release.md)

## 项目结构 · Repository Structure

```text
UTSC/
├── .github/
│   └── workflows/          # GitHub Actions
├── web/                    # React 正式网站
│   ├── src/                # 前端页面、组件与业务逻辑
│   ├── public/             # 公开资源与合同文件
│   ├── deployment/         # 发布与构建配置
│   ├── scripts/            # 网站构建及验证脚本
│   └── tests/              # 网站自动化测试
├── supabase/
│   └── migrations/         # 数据库迁移及 RLS
├── scripts/                # 数据验证、发布及维护工具
├── docs/                   # 项目文档及验收记录
├── plans/                  # 项目计划及历史开发记录
├── data/                   # 旧版 Demo 数据
├── utsc_nav/               # 旧版 Streamlit 应用逻辑
├── tests/                  # 旧版 Python 测试
├── app.py                  # 旧版 Streamlit 入口
├── AGENTS.md               # 开发及协作规范
└── README.md
```

## 后续开发方向 · Roadmap

网站 V2 的主要推进方向包括：

- 移动端 UI 与整体用户体验优化。
- Market Overview 页面重构。
- 更清晰的市场技能组合分析。
- 职业市场与技术技能历史趋势分析。
- 学习资源检索及难度分类。
- 个人中心与学习路径整合。
- 法语语言支持。
- 用户通知与邮件推送方案。
- 用户注册及功能使用统计。
- 数据质量与自动化发布流程持续优化。

以上为后续规划，不代表所有功能已经完成或部署。具体进度以已合并的 Pull Request 和实际验收结果为准。

## 旧版 Streamlit Demo · Legacy Demo

仓库根目录保留早期 Streamlit 原型，用于历史功能复现与独立模拟演示。

该原型使用 SYNTHETIC 数据，与正式 React 网站及生产账户系统相互独立。

Windows PowerShell 启动方式：

```powershell
py -3.12 -m venv .venv

& .\.venv\Scripts\python.exe -m pip install --only-binary=:all: -r requirements-lock.txt

& .\.venv\Scripts\python.exe -X utf8 scripts/prepare_demo.py

& .\.venv\Scripts\python.exe -X utf8 run_local.py
```

默认访问：

```text
http://127.0.0.1:8510
```

## 团队协作 · Collaboration

项目采用网站与数据管线独立维护、统一数据合同协作的开发模式。

| Repository | Responsibility |
| --- | --- |
| [UTSC Career & Practice Navigator](https://github.com/glh5835/UTSC) | 网站开发、产品设计、账户系统、用户体验及部署 |
| [Canadian Early Career Data Analytics Job Market](https://github.com/wangzhuxirou-svg/Canadian-Early-Career-Data-Analytics-Job-Market) | 数据采集、处理、统计、数据合同及数据发布 |

### Contribution Guidelines

1. 开发前阅读 `AGENTS.md` 与相关项目文档。
2. 从对应开发基线创建独立任务分支。
3. 保持修改范围明确，避免无关变更。
4. 运行相关自动化测试。
5. 通过 Pull Request 提交修改。
6. 保留必要的审查与验收记录。
7. 不直接绕过正式发布分支保护规则。
8. 不提交私人数据、密钥或本地开发环境。

## 项目文档 · Documentation

| Document | Description |
| --- | --- |
| [AGENTS.md](AGENTS.md) | 项目开发规范 |
| [Documentation Index](docs/README.md) | 项目文档导航 |
| [Website README](web/README.md) | 网站技术说明 |
| [Local Setup](docs/app_setup.md) | 本地开发与启动 |
| [Deployment Guide](docs/deployment.md) | 网站交付与部署 |
| [Cloud Release Guide](docs/cloud-release.md) | Cloudflare 与 Supabase 发布流程 |
| [Data Integration](docs/data-integration.md) | 数据合同及跨仓库协作 |
| [Production Delivery Review](docs/reviews/production-delivery-20261126.md) | 正式交付阶段验收记录 |
| [V5 Closeout Review](docs/reviews/v5-closeout-20261103.md) | V5 历史演示验收记录 |

历史阶段记录保留当时的环境、数据及验收边界，不应直接视为最新生产状态的证明。

## Disclaimer

This project is an independently developed career exploration and learning-planning platform intended to support UTSC students.

It is not an official University of Toronto service and does not guarantee employment outcomes, course availability, or eligibility for opportunities.

Users should verify important academic, employment, and event information through their original official sources.

---

**UTSC Career & Practice Navigator**

Explore careers. Build skills. Find opportunities.

Last updated: 2026-12-21
