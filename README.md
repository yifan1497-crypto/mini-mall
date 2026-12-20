# Mini Mall Coffee

Mini Mall 是一个用于学习全栈开发的精品咖啡豆电商项目。目标是完整走通“浏览 → 搜索筛选 → 注册登录 → 加购 → 结算 → 模拟支付 → 订单”的流程，并在 MVP 完成后继续学习后台管理。

## 技术栈

- Next.js 16.4（App Router、Server Components、Server Actions）
- React 19.3 + TypeScript
- Tailwind CSS 4
- Better Auth 1.7（S0-04 接入）
- Prisma 7 + Neon PostgreSQL（S0-03 接入）
- Vitest + Playwright（S0-05 接入）
- 部署目标：Vercel Hobby + Neon Free（$0/月）

完整选型与取舍见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 环境要求

- Node.js >= 22.12（项目统一使用 Node 22 LTS，见 `.nvmrc`）
- npm 11.20+（项目使用 `allowScripts` 显式管理依赖安装脚本）。注意：Node 22 自带的 npm 10.9 不识别该策略；CI 已固定 npm 11.20，本地如需同样强制执行，请自行升级 npm。

```bash
nvm use          # 读取 .nvmrc，切换到 Node 22
npm ci
cp .env.example .env.local
npm run dev
```

打开 <http://localhost:3000>。

> 从 S0-03 起需要把 Neon `dev` 分支的连接串填入 `.env.local`；认证相关变量在 S0-04 完成。`.env.local` 已被 Git 忽略。可选设置 `BETTER_AUTH_TRUSTED_ORIGINS`（逗号分隔的 http/https origin，例如 Vercel Preview 域名）以扩展受信任登录来源；Vercel 生产环境要求 `BETTER_AUTH_URL` 为 `https://`。

## 常用脚本

| 命令 | 作用 |
|---|---|
| `npm run dev` | 启动开发服务器（Turbopack） |
| `npm run build` | 生产构建 |
| `npm run start` | 启动生产服务器（需先构建） |
| `npm run lint` | ESLint 检查 |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm test` | 运行 Vitest 单元测试 |
| `npm run test:watch` | Vitest 监听模式 |
| `npm run test:integration` | 运行集成测试（只连 Neon `test` 分支） |
| `npm run test:e2e` | 运行 Playwright E2E（Chromium，自动启动 dev server） |
| `npm run test:e2e:catalog` | 运行会临时新增/启用商品的 E2E（M5-03+，与商城 12 款种子用例分开避免并行干扰） |
| `npm run test:e2e:matrix` | 运行 AC-29 浏览器矩阵冒烟（需先安装 chromium / firefox / webkit） |
| `npm run test:e2e:install` | 安装 Playwright Chromium（矩阵另需 `npx playwright install firefox webkit`） |
| `npm run db:migrate` | 创建/应用开发数据库迁移 |
| `npm run db:migrate:test` | 对独立 `test` 分支应用迁移（不重置数据） |
| `npm run db:seed` | 运行开发环境种子脚本 |
| `npm run db:seed:test` | 对独立 `test` 分支运行种子 |
| `npm run db:studio` | 打开 Prisma Studio |

## 测试数据库

集成测试**绝不连接开发库或生产库**，并且采用**正向确认**而不是“只要不是开发库就放行”。

1. 打开 Neon 项目 → Branches → 选择 `test` 分支，记下该分支的 **Branch ID**（形如 `br-...`）。
2. 复制 `test` 分支（默认数据库 `neondb` 即可）的 pooled / unpooled 连接串，创建权限为 `600` 的 `.env.test.local`：

```dotenv
TEST_DATABASE_URL="postgresql://...-pooler.../neondb?sslmode=require"
TEST_DATABASE_URL_UNPOOLED="postgresql://.../neondb?sslmode=require"
TEST_DATABASE_CONFIRM="test"
TEST_DATABASE_BRANCH_ID="br-..."
SEED_ADMIN_EMAIL="test-admin@example.com"
SEED_ADMIN_PASSWORD="test-only-password"
```

守卫会拒绝：缺少显式 `TEST_DATABASE_CONFIRM=test`、缺少或格式错误的 `TEST_DATABASE_BRANCH_ID`、pooled/unpooled 指向不同库或不同分支、`NODE_ENV=production`、示例占位符、文件权限不是 `600`，以及与 `.env.local` 开发库相同 Neon 主机（自动归一化 `-pooler`）。

迁移、集成测试和种子在执行前还会连接数据库，用 `current_database()` 与 `current_setting('neon.branch_id')` **复核实际库名和分支 ID**；只有与 `.env.test.local` 中确认的 `test` 分支完全一致才继续。

配置后首次运行：

```bash
npm run db:migrate:test
npm run test:integration
```

`npm run db:seed:test` 使用同一守卫；种子本身仍是默认拒绝（不会提权已有用户）。

## 持续集成

`.github/workflows/ci.yml` 在 push / pull request 时运行 lint、typecheck、单元测试和 build。CI 使用 `.nvmrc` 的 Node 22，并显式执行 `prisma generate`；不运行需要真实数据库的集成测试，也不推送任何远程资源。

## 目录说明

```text
app/            Next.js App Router 页面与布局
components/     展示组件（不访问数据库）
lib/            业务规则、校验、认证守卫与 Prisma 客户端
prisma/         schema、迁移与种子
tests/          unit / integration / e2e 测试
docs/           需求、架构与任务文档
```

## 项目文档

- [产品需求文档](docs/PRD.md)
- [技术架构](docs/ARCHITECTURE.md)
- [开发任务](docs/TASKS.md)

## 当前进度

- [x] S0-01 项目初始化与工程规范
- [x] S0-02 设计令牌与全局布局壳
- [x] S0-03 Neon + Prisma 数据层
- [x] S0-04 Better Auth 认证底座
- [x] S0-05 测试与 CI 底座（本地、test 分支与远程 CI 均通过）
- [x] M1-01 演示商品与种子数据
- [x] M1-02 首页
- [x] M1-03 商品列表与卡片
- [x] M1-04 搜索与筛选
- [x] M1-05 商品详情
- [x] M1-06 静态页、404 与错误页
- [x] M1-07 M1 测试与验收
- [x] M2-01 注册/登录/登出
- [x] M2-02 受保护路由与会话
- [x] M2-03 购物车模型与操作
- [x] M2-04 购物车页面与角标
- [x] M2-05 M2 测试与验收
- [x] M3-01 结算页与收货表单
- [x] M3-02 模拟支付确认
- [x] M3-03 订单创建事务与库存扣减
- [x] M3-04 下单成功页
- [x] M3-05 我的订单列表与详情
- [x] M3-06 M3 测试与验收
- [x] M4-01 响应式与导航打磨
- [x] M4-02 加载/错误/空状态完善
- [x] M4-03 无障碍基础
- [x] M4-04 安全加固
- [x] M4-05 性能与图片优化
- [x] M4-06 部署上线
- [x] M4-07 E2E 与最终验收（AC-01~32 见 `docs/MVP-ACCEPTANCE.md`）
- [x] M5-01 管理员角色与后台骨架
- [x] M5-02 后台商品列表
- [x] M5-03 商品新增/编辑
- [x] M5-04 上下架与删除规则
- [x] M5-05 后台订单列表/详情
- [x] M5-06 订单状态流转
- [x] M5-07 取消订单与库存回补
- [x] M5-08 只读用户列表
- [x] M5-09 数据看板
- [x] M5-10 M5 测试与验收（AAC-01~10 见 `docs/M5-ACCEPTANCE.md`）

## 部署提示

目标部署平台是 Vercel Hobby。Hobby 计划仅限非商业个人项目；如果将来用于真实销售，需要升级到付费计划。生产环境变量不要提交到 Git，`.env.local` 已在 `.gitignore` 中排除。

- 完整部署清单、环境变量、生产迁移/种子步骤、冒烟测试与成本/免费额度说明见 [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)。
- 月成本目标：Vercel Hobby $0 + Neon Free $0 = **$0/月**（不含可选自定义域名）；Neon 5 分钟无活动会挂起并自动唤醒，首次访问可能略慢。
