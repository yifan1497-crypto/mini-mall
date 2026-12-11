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

## 2026-12-11 · S0-04 · 完成

- 改动：
  - 依赖：`better-auth@1.7.30`（精确锁定；其内置依赖 `@better-auth/prisma-adapter@1.7.30`，无需单独安装）。
  - [lib/auth.ts](lib/auth.ts)：Prisma 适配器、邮箱密码（服务端强制 8~64 位，对齐 PRD §6.4）、7 天数据库会话、`role` 附加字段（`type: "string"`、默认 `"USER"`、`input: false`）、`trustedOrigins`、`nextCookies()`（插件最后一项）。
  - [lib/auth-client.ts](lib/auth-client.ts)：`createAuthClient` + `inferAdditionalFields<typeof auth>()`；auth 使用 `import type`，避免服务端代码进入客户端包。
  - [app/api/auth/[...all]/route.ts](app/api/auth/[...all]/route.ts)：`toNextJsHandler(auth)`。
  - [lib/auth-guards.ts](lib/auth-guards.ts)：`getSession`（异步 `headers()`）、`requireUser`、`requireAdmin`。
  - [prisma/seed.ts](prisma/seed.ts)：加载 `.env.local`，幂等创建管理员并确保 `role = "ADMIN"`；重复执行不重置已有密码。
- 验证：
  - `npm run lint` ✅、`npm run typecheck` ✅、`npm run build` ✅（认证路由为动态 `ƒ /api/auth/[...all]`）。
  - 真实请求（dev server + curl cookie jar）：
    - 注册 200；注册时伪造 `role: "ADMIN"` 被忽略，返回 `USER`。
    - 会话 `expiresAt` 约 7.00 天；带 Cookie 再次请求会话保持。
    - 登出 200，随后 `get-session` 返回 `null`；重新登录 200。
    - 大小写不同的重复邮箱注册返回 422 `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`。
    - 错误密码与不存在邮箱均返回 401 `INVALID_EMAIL_OR_PASSWORD`，错误信息一致。
    - 密码边界：8 位可通过；65 位返回 `PASSWORD_TOO_LONG`（测试账号已清理）。
  - `npm run db:seed` 创建管理员成功；重复运行输出“已存在，跳过创建”；管理员登录 200 且 session `role = "ADMIN"`。
  - 验证用测试账号已删除，临时文件已清理，dev server 已停止。
- 验收：S0-04 验收项全部 ✅ —— 注册/登录/登出可用、会话保持、session 含 `role`、管理员种子可登录。PRD AC-06/AC-08/AC-09 的服务端基础已就绪；完整表单校验与页面跳转由 M2-01/M2-02 实现。
- 决策/风险：
  - Better Auth 1.7.3+ 启动时校验数据库 schema；本次真实注册成功，确认现有 schema 无需迁移。
  - 未启用 Better Auth 遥测（默认关闭）；生产默认限流（100 次/10 秒）保持默认；登录锁定/验证码按 PRD 不做。
  - `trustedOrigins` 当前取 `BETTER_AUTH_URL`（本地 localhost）；部署域名在 M4-06 配置。
  - npm 11.20 提示 `@prisma/engines`、`esbuild`、`prisma` 的安装脚本尚未加入 `allowScripts` 允许列表；本次安装、构建、种子均正常，留到 S0-05/CI 时验证全新安装流程。
  - `npm audit` 仍为 3 个 high（`effect` ReDoS，Prisma CLI 配置路径），按原计划留到 M4-04。
- 下一步：S0-05（未开始）。

## 2026-12-11 · S0-04 安全复审修复 · 完成

- 背景：独立安全复审发现 4 项 P0 —— `BETTER_AUTH_SECRET` 与 `SEED_ADMIN_PASSWORD` 均为公开示例占位符；`.env.local` 权限 664；种子脚本可把已存在的普通账号直接提权；昵称/邮箱缺少服务端校验且 `/update-user` 超出 MVP 范围。
- 改动：
  - [lib/auth.ts](lib/auth.ts)：启动时拒绝缺失、少于 32 字符或仍为示例值的 `BETTER_AUTH_SECRET`；注册 hook trim 并校验昵称 2~20、邮箱 ≤254；直接拒绝 `/update-user`（MVP 不做资料编辑）。
  - [prisma/seed.ts](prisma/seed.ts)：默认拒绝。已存在普通用户绝不自动提权；已存在 ADMIN 必须存在唯一 credential 密码记录且与 `SEED_ADMIN_PASSWORD` 匹配才通过；占位符/不匹配/凭据异常一律失败且不修改；新建账号后清理 `signUpEmail` 自动创建的会话。
  - `.env.local`：轮换 `BETTER_AUTH_SECRET`（64 字符随机值）与 `SEED_ADMIN_PASSWORD`（43 字符随机值，非占位符），权限改为 600；数据库管理员 credential 密码哈希同步更新；删除该管理员全部 Session。
- 数据库修改范围：仅种子管理员这一条 User 的 Account 密码哈希、该管理员的 Session，以及 `.env.local` 两个键；未删除其他数据。目标为 Neon `neondb`（PROGRESS 记录的 dev 分支，`ep-morning-queen-bi5nfq2g`）。
- 验证：
  - 凭据自检：旧 secret/密码均确认为示例占位符；新值非占位符、互不相同（secret 64 字符、密码 43 字符）；`.env.local` 权限 600；数据库存哈希而非明文；管理员新密码登录 `role=ADMIN`；旧密码登录被拒绝；管理员 Session = 0。
  - 占位符拒绝：`BETTER_AUTH_SECRET` 为示例值时 `lib/auth` 拒绝加载；`SEED_ADMIN_PASSWORD` 为示例值时 seed 非零退出且未修改数据库。
  - 种子默认拒绝：已有 USER（无论密码是否匹配）运行 seed 均失败且角色保持 USER；已有 ADMIN 但密码不匹配失败且不修改；已有 ADMIN 且密码匹配成功；新账号路径创建 ADMIN 且残留 Session = 0。
  - 注册校验（真实 HTTP）：昵称 1/21/500 字符 → 400；20 字符 → 200；312 字符邮箱 → 400；首尾空格+大小写邮箱 → 200 且已 trim/lower；重复邮箱 422；非法邮箱 400。
  - 权限负向：`/update-user` 修改昵称/角色均 403，session 中昵称与角色不变；注册伪造 `role=ADMIN` 仍返回 USER；恶意 Origin 403；密码 8/64 通过、65 拒绝；登出后 session=null；会话 7.00 天；Cookie `HttpOnly`、`SameSite=Lax`、`Max-Age=604800`。
  - `npm run lint` ✅、`npm run typecheck` ✅、`npm run build` ✅。
  - 测试账号按 `s0-p0-http-` 前缀精确清理；最终库中 1 个 ADMIN、0 个 Session；临时脚本/文件已删除，dev server 已停止。
- 验收：P0-1（公开 secret）✅、P0-2（文件权限）✅、P0-3（种子提权）✅、P0-4（服务端字段校验与 update-user）✅。S0-04 在修复后完成。
- 决策/风险：
  - 种子管理员邮箱仍是 `.env.example` 的示例地址；本次未更换（缺少真实邮箱），已记入 BACKLOG，部署前处理。该地址不是密钥，登录仍需已轮换的强密码。
  - 未配置独立测试库连接串；运行时测试在已确认的 dev 目标上使用临时账号并精确清理。
  - 权限守卫的运行时负向测试、Node 版本统一、CI 安装脚本、`session.token` 暴露等其余问题已记入 `docs/BACKLOG.md`，对应 S0-05/M2/M4/M5。
- 下一步：S0-05（未开始）。

## 2026-12-11 · S0-04 复盘与规范更新 · 完成

- 复盘：初版验收偏重 happy path 和“存在/长度”检查，未按攻击路径取证。具体缺口：配置只确认被忽略和长度，未检查公开占位符、文件权限、Git 历史；种子只测新账号，未测已有账号被提权；字段校验只测密码，未测昵称/邮箱边界和 `update-user` 端点面；实现者直接自验收，缺少独立复审。
- 规范：[CLAUDE.md](CLAUDE.md) 增加轻量审查 vs 高风险独立审查、§5 高风险审查清单、P0 未关闭不得验收、任务报告增加“安全审查”项；更新当前状态、S0-05 次序、Node 版本漂移、PROGRESS/BACKLOG 说明。
- 验证：`npm run lint` ✅、`npm run typecheck` ✅、`npm run build` ✅；提交前泄露扫描确认新 secret/密码未出现在其他工作区文件或 Git 历史；`.env.local` 权限 600 且未被跟踪；最终库 1 个 ADMIN、0 个 Session；无临时文件或后台进程。
- 决策/风险：创建 S0-04 本地 Git 检查点；不推送远程；S0-05 未开始。
- 下一步：S0-05（未开始）。
