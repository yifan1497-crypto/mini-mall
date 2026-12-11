# Mini Mall Coffee

Mini Mall 是一个用于学习全栈开发的精品咖啡豆电商项目。目标是完整走通“浏览 → 搜索筛选 → 注册登录 → 加购 → 结算 → 模拟支付 → 订单”的流程，并在 MVP 完成后继续学习后台管理。

## 技术栈

- Next.js 16.4（App Router、Server Components、Server Actions）
- React 19.3 + TypeScript
- Tailwind CSS 4
- Better Auth（计划于 S0-04 接入）
- Prisma 7 + Neon PostgreSQL（已接入，S0-03）
- 部署目标：Vercel Hobby + Neon Free（$0/月）

完整选型与取舍见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 环境要求

- Node.js >= 22.12（推荐 Node 22 LTS；当前验证环境为 Node 26.13.1）
- npm >= 10

## 快速开始

```bash
npm install
cp .env.example .env.local
npm run dev
```

打开 <http://localhost:3000>。

> 从 S0-03 起需要把 Neon `dev` 分支的连接串填入 `.env.local`；认证相关变量在 S0-04 完成。`.env.local` 已被 Git 忽略。

## 常用脚本

| 命令 | 作用 |
|---|---|
| `npm run dev` | 启动开发服务器（Turbopack） |
| `npm run build` | 生产构建 |
| `npm run start` | 启动生产服务器（需先构建） |
| `npm run lint` | ESLint 检查 |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm run db:migrate` | 创建/应用开发数据库迁移 |
| `npm run db:seed` | 运行种子脚本 |
| `npm run db:studio` | 打开 Prisma Studio |

## 目录说明

```text
app/            Next.js App Router 页面与布局
public/         静态资源
docs/           需求、架构与任务文档
```

后续会按架构文档增加 `components/`、`lib/`、`prisma/`、`tests/` 等目录。

## 项目文档

- [产品需求文档](docs/PRD.md)
- [技术架构](docs/ARCHITECTURE.md)
- [开发任务](docs/TASKS.md)

## 当前进度

- [x] S0-01 项目初始化与工程规范
- [x] S0-02 设计令牌与全局布局壳
- [x] S0-03 Neon + Prisma 数据层
- [ ] S0-04 Better Auth 认证底座
- [ ] S0-05 测试与 CI 底座

## 部署提示

目标部署平台是 Vercel Hobby。Hobby 计划仅限非商业个人项目；如果将来用于真实销售，需要升级到付费计划。生产环境变量不要提交到 Git，`.env.local` 已在 `.gitignore` 中排除。
