# Mini Mall 开发进度

> 按任务追加记录，不重写历史。任务定义见 `docs/TASKS.md`。

## 2026-12-11 · S0-01 · 完成（回填）

- 改动：初始化 Next.js 16.4.6 + React 19.3.0 + TypeScript strict + Tailwind CSS 4.3.3 工程；新增 `.nvmrc`、`.env.example`、`.gitignore`、`README.md`、`eslint.config.mjs`、`next.config.ts`、`tsconfig.json`；配置 `dev` / `build` / `start` / `lint` / `typecheck` 脚本与 `@/*` 别名。
- 验证：`npm run dev` 首页返回 200；`npm run lint`、`npm run typecheck`、`npm run build` 通过（本次 S0-02 收尾时复跑确认）。
- 验收：S0-01 交付物齐备；工程可运行、可检查。
- 决策/风险：`typecheck` 先执行 `next typegen`，以满足 Next.js 16 生成路由类型的要求。
- 下一步：S0-02（已完成，见下条）。

## 2026-12-11 · S0-02 · 完成

- 改动：
  - 设计令牌与基础样式：`app/globals.css`（米白/深棕/文字/边框/间距/字体/圆角、亮色主题、标题衬线字体）。
  - 字体与根布局：`app/layout.tsx`（`next/font` 接入 Noto Sans SC / Noto Serif SC，`lang="zh-CN"`，Sonner Toaster）。
  - 前台布局壳：`app/(store)/layout.tsx`、`components/store/site-header.tsx`、`components/store/site-footer.tsx`。
  - 首页占位：`app/(store)/page.tsx`（品牌区、三个特色卡片；正式首页在 M1-02 实现）。
  - 后台侧边栏占位：`components/admin/admin-sidebar.tsx`（M5-01 接入）。
  - shadcn/ui（Radix，`radix-nova`，CLI 4.24.1）：新增 `components.json`、`lib/utils.ts`、`components/ui/` 下 Button、Input、Label、Card、Badge、AlertDialog、Table、Sonner；新增相关依赖（`radix-ui`、`lucide-react`、`sonner`、`next-themes` 等）。
- 验证：
  - `npm run lint` ✅、`npm run typecheck` ✅、`npm run build` ✅。
  - `npm run dev` 首页 200；页面渲染出导航、页脚、品牌与 CTA。
  - Headless Chrome 截图检查 360 / 768 / 1024 宽度：无横向滚动，导航与页脚布局正常。
  - 导航/页脚链接均有真实 `href`（首页、商品、我的订单、购物车、登录、关于、隐私与演示说明）。
- 验收：S0-02 验收项通过 —— 360/768/1024 无横向滚动；导航和页脚可点击；基础对比度可读。
- 决策/风险：
  - 站点为亮色主题，未实现暗色模式；shadcn 组件自带的 `dark:` 类在无 `.dark` 时不会生效。
  - `/products`、`/cart`、`/orders`、`/login`、`/about`、`/privacy` 目前尚是占位链接，会返回 404，分别由 M1、M2、M3、M1-06 实现；这是当前里程碑的预期状态。
  - 购物车角标暂固定为 0，M2-04 接入真实数量。
  - shadcn CLI 把 `shadcn`、`cn` 作为运行时依赖写入 `package.json`（CLI 4.x 的默认行为），构建时通过 `@import "shadcn/tailwind.css"` 使用。
- 下一步：S0-03（未开始）。

## 2026-12-11 · S0-03 · 完成

- 改动：
  - 依赖：锁定 `prisma@7.10.1`、`@prisma/client@7.10.1`、`@prisma/adapter-neon@7.10.1`；新增 `tsx`；`prisma` 放入 devDependencies。
  - 配置：新增 [prisma.config.ts](prisma.config.ts)（加载 `.env.local`，CLI 使用 `DATABASE_URL_UNPOOLED`）；`.gitignore` 忽略 `lib/generated/`；ESLint 忽略生成代码；`package.json` 增加 `postinstall` 与 `db:*` 脚本。
  - 数据模型：[prisma/schema.prisma](prisma/schema.prisma)，包含 User、Session、Account、Verification、Product、CartItem、Order、OrderItem、DailyOrderCounter、AuditLog 及三个枚举。
  - 迁移：`20261211134858_init`（建表、索引、外键）；`20261211135026_user_email_lower_unique`（`lower(email)` 唯一索引）。
  - 运行时：[lib/db.ts](lib/db.ts)（Neon 适配器 + 开发环境单例）；[prisma/seed.ts](prisma/seed.ts) 骨架。
  - 文档：README 技术栈/脚本/进度；CLAUDE.md 当前状态。
- 验证：
  - Neon 项目 `mini-mall` 已创建，`main` / `dev` / `test` 分支就绪；本地 `.env.local` 指向 `dev`。
  - 用户终端执行 `npx prisma migrate dev --name init` 成功；`npx prisma migrate deploy` 应用第二个迁移；`npx prisma migrate status` 全部已应用。
  - Prisma Studio 可见全部 10 张业务表（用户确认）。
  - 通过 Neon HTTPS/WebSocket 复核：`pg_tables` 返回全部表；`User` 存在 `User_email_key` 与 `User_email_lower_key`；`lib/db.ts` 执行 `SELECT 1` 成功。
  - `npm run lint` ✅、`npm run typecheck` ✅、`npm run build` ✅。
- 验收：S0-03 验收项通过 —— 迁移成功、Studio 可见表、应用可执行简单查询。
- 决策/风险：
  - 本机网络无法直连 Neon 5432（ISP 限制），且 Clash 默认规则/fake-IP 会阻断 Prisma。当前需要 **Clash 全局模式 + 支持 5432 的代理节点**；直连/部分节点会 `closed before response`。应用运行时使用 WebSocket（443）不受此限制。
  - 第二个迁移含 Prisma schema 无法表达的表达式索引，因此用 `prisma migrate deploy` 应用，避免 `migrate dev` 的影子库漂移检查。
  - `npm audit` 报告 Prisma CLI 间接依赖 `effect` 的 high 级 ReDoS（仅 CLI 配置解析路径）；修复会降级到 Prisma 6，暂不处理，留到 M4-04 安全加固与 Prisma 补丁升级。
  - 生成客户端 `lib/generated/` 不提交，由 `postinstall` 的 `prisma generate` 重建。
- 下一步：S0-04（未开始）。
