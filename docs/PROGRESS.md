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

## 2026-12-11 · S0-05 · 部分完成（本地底座完成；待 test 分支与远程 CI）

- 改动：
  - 测试依赖：`vitest@5.1.2`、`@playwright/test@1.66.0`（Chromium 已安装）；`package.json` 增加 `test`、`test:watch`、`test:integration`、`test:e2e`、`test:e2e:install`、`db:migrate:test`、`db:seed:test`。
  - 配置：[vitest.config.mts](vitest.config.mts)（unit）、[vitest.integration.config.mts](vitest.integration.config.mts)（integration，串行）、[playwright.config.ts](playwright.config.ts)（自动启动 dev server）、[prisma.config.test.ts](prisma.config.test.ts)（只读 `.env.test.local`）。
  - 安全规则可测试化：[lib/auth-validation.ts](lib/auth-validation.ts) 抽出 secret 校验、`update-user` 拒绝、注册字段校验与 before-hook 决策；[lib/seed-admin.ts](lib/seed-admin.ts) 抽出种子凭据校验与默认拒绝决策；[lib/auth.ts](lib/auth.ts)、[prisma/seed.ts](prisma/seed.ts) 改为调用这些纯函数。
  - 测试：[tests/unit/](tests/unit/) 4 个文件 34 个用例；[tests/integration/auth.test.ts](tests/integration/auth.test.ts) 真实注册安全规则；[tests/e2e/home.spec.ts](tests/e2e/home.spec.ts) 首页 360/768/1024 冒烟。
  - 测试库守卫：[tests/support/test-db.ts](tests/support/test-db.ts) 拒绝缺失、生产环境、占位符、非 PostgreSQL、与开发库同主机（归一化 `-pooler`）；setup 对 pooled/unpooled 两条连接串都做守卫并强制覆盖 `DATABASE_URL`。
  - CI：[.github/workflows/ci.yml](.github/workflows/ci.yml) 在 Node 22 + npm 11.20 下运行 lint、typecheck、unit、build；不运行需要真实数据库的集成测试，不推送远程。
  - 门禁：`package.json` `allowScripts` 显式 deny `@prisma/engines`、`esbuild`、`prisma`；CI 显式 `prisma generate`。
  - 文档：README 增加环境、测试数据库、CI 与脚本说明；`.gitignore` 忽略 Playwright 产物；BACKLOG 更新 S0-05 条目。
- 验证：
  - Node **22.24.0**（`.nvmrc` 对应版本）下：`npm test` 4 files / 34 tests ✅；`npm run lint` ✅；`npm run typecheck` ✅；`npm run build` ✅；`npm run test:e2e` 4 passed ✅（360/768/1024 无横向滚动、导航 href）。
  - npm 11.20 全新安装：`npx npm@11.20.0 ci` ✅；项目 `postinstall` 的 `prisma generate` 成功，被 deny 的第三方脚本未破坏构建/测试。
  - 负向证据：未配置 `.env.test.local` 时 `npm run test:integration` 在数据库连接前因缺少 `TEST_DATABASE_URL` 失败关闭；`db:migrate:test`、`db:seed:test` 同样失败关闭；seed 占位符密码被拒绝且不触库。
  - 独立审查（只读代理）无 P0；修复了“集成 setup 未校验 unpooled 连接串”的 P1，`npm test` 显式绑定 unit 配置；其余端点面/种子原子性/测试库分支识别记入 BACKLOG。
  - **未运行**：真实数据库集成测试（`.env.test.local` 未配置）；GitHub Actions（仓库无远程，未推送）。
- 安全审查：测试库守卫对 pooled/unpooled 均执行；拒绝生产 `NODE_ENV`、占位符、非 PostgreSQL 与开发库同主机；集成 setup 强制覆盖 `DATABASE_URL`；新文件无真实凭据（仅测试占位符与 CI 专用假密钥）；`.env*` 仍被忽略，仅 `.env.example` 入库；`allowScripts` 最小权限 deny，npm 11.20 全新安装验证通过。
- 验收：Vitest 样例 ✅、Playwright 样例 ✅、测试库守卫 ✅、npm scripts ✅；CI workflow 已就绪但未在 GitHub 运行（无远程）；集成测试待 test 分支配置。S0-05 尚不能标记完整完成。
- 决策/风险：
  - 本地 shell 默认仍是 Node 26；需 `nvm use 22`（Node 22 自带 npm 10.9，不识别 `allowScripts`；本地如需强制策略需升级 npm，CI 已固定 11.20）。
  - 测试库守卫只能对比开发库主机；无法从连接串识别 Neon `main`/生产分支，必须人工从 `test` 分支复制。
  - 端点面（change-password/change-email）、种子原子性与生产种子守卫按 BACKLOG 留到 M4；不阻塞本阶段。
  - 未创建提交、未配置远程、未推送。
- 下一步：S0-05 收尾（配置 `.env.test.local` → `db:migrate:test` → `test:integration`；GitHub 建仓后验证 CI）。M1 未开始。

## 2026-12-12 · S0-05 安全复核 · 阻塞（测试库配置指向开发库）

- 背景：用户报告测试库已配置，要求先复核测试库安全机制，确保只有经过确认的独立 test 分支能执行测试、迁移与种子，不能只靠排除开发库。
- 复核发现（未输出任何凭据）：
  - `.env.test.local` 存在、权限 `600`、未被 Git 跟踪，键名齐全。
  - `TEST_DATABASE_URL` 与 `.env.local` 的 `DATABASE_URL` **精确同一主机**；`TEST_DATABASE_URL_UNPOOLED` 与开发库 unpooled **精确同一主机**；两者归一化 `-pooler` 后仍相同。
  - 测试库名为 `neondb`，没有 `_test` 标识，且缺少 `TEST_DATABASE_CONFIRM`。
  - 结论：当前文件复制的是开发库连接串，不是 Neon `test` 分支。未执行任何迁移、集成测试或种子。
- 改动（正向守卫）：
  - [tests/support/test-db.ts](tests/support/test-db.ts)：要求 `TEST_DATABASE_CONFIRM=test`、库名以 `_test` 结尾、pooled/unpooled 同库同分支；保留生产环境/占位符/非 PostgreSQL/开发库同主机检查；新增 `.env.test.local` 权限 600 检查与 `current_database()` 运行时复核。
  - [tests/integration/setup.ts](tests/integration/setup.ts)、[tests/support/migrate-test.ts](tests/support/migrate-test.ts)、[tests/support/seed-test.ts](tests/support/seed-test.ts)、[prisma.config.test.ts](prisma.config.test.ts)：全部接入正向守卫；迁移/种子在执行前复核实际库名；直接使用测试 Prisma 配置也会被拦截。
  - [tests/unit/test-db.test.ts](tests/unit/test-db.test.ts)：新增确认值、`_test` 后缀、同库同分支、权限 600 等负向测试。
  - README/BACKLOG 同步新配置格式与阻塞状态。
- 验证（Node 22.24.0）：
  - `npm test` ✅ 4 files / 40 tests；`npm run lint` ✅；`npm run typecheck` ✅；`npm run build` ✅；`npm run test:e2e` ✅ 4 passed。
  - 负向证据：当前不安全配置下，`npm run test:integration`、`npm run db:migrate:test`、`npx prisma migrate status --config prisma.config.test.ts` 三条路径均在连接数据库前以 `UnsafeTestDatabaseError` 失败关闭。
  - **未执行**：测试库迁移、集成测试、种子（配置未指向 test 分支）。
- 安全审查：正向确认替代“仅排除开发库”；三条执行路径统一守卫；未读取或输出连接串/密码；未对开发库执行任何写操作。
- 验收：守卫代码与负向测试 ✅；真实迁移/集成/种子 ❌ 阻塞；CI 远程 ❌ 未推送。S0-05 仍为部分完成。
- 决策/风险：需要用户在 Neon `test` 分支创建 `mini_mall_test` 数据库，填写该库的 pooled/unpooled 连接串，并设置 `TEST_DATABASE_CONFIRM=test`。在修正前不运行任何数据库写操作。未提交、未推送、M1 未开始。
- 下一步：等待用户修正 `.env.test.local`，然后执行 `db:migrate:test`、`test:integration`、`db:seed:test` 并回归。

## 2026-12-12 · S0-05 测试库守卫改用 Neon Branch ID · 阻塞（缺少两项确认）

- 背景：用户修正 `.env.test.local` 后复核发现主机已与开发库不同（✅，独立分支），但库名仍为 `neondb`、缺少 `TEST_DATABASE_CONFIRM`，未满足上一版 `_test` 库名要求。
- 复核发现：Neon 数据库内暴露 `current_setting('neon.branch_id')`（`br-...`）。这比“新建 `_test` 库”更直接：可以在运行时正向确认实际连接的分支 ID。
- 改动：
  - [tests/support/test-db.ts](tests/support/test-db.ts)：删除 `_test` 库名强制要求；改为要求 `TEST_DATABASE_BRANCH_ID=br-...`，并在运行时查询 `current_setting('neon.branch_id')` 与配置比对。保留 `TEST_DATABASE_CONFIRM=test`、pooled/unpooled 同库同分支、开发库主机排除、文件权限 600、`current_database()` 复核。
  - [tests/integration/setup.ts](tests/integration/setup.ts)、[tests/support/migrate-test.ts](tests/support/migrate-test.ts)、[tests/support/seed-test.ts](tests/support/seed-test.ts)、[prisma.config.test.ts](prisma.config.test.ts)：传入并校验 Branch ID。
  - [tests/unit/test-db.test.ts](tests/unit/test-db.test.ts)：更新正向/负向用例；README、BACKLOG、CLAUDE.md 同步为 Branch ID 方案。
- 验证（Node 22.24.0）：`npm test` ✅ 4 files / 40 tests；`npm run lint` ✅；`npm run typecheck` ✅。当前配置缺少 `TEST_DATABASE_CONFIRM` 与 `TEST_DATABASE_BRANCH_ID`，`npm run test:integration` 仍在连接前失败关闭 ✅。
- 安全审查：分支 ID 校验是正向、运行时绑定，不依赖排除开发库；连接串/密码未输出；未执行任何数据库写操作。
- 验收：守卫代码与单测 ✅；真实迁移/集成/种子 ❌ 阻塞；CI 远程 ❌ 未推送。
- 决策/风险：不需要新建数据库；用户只需在 `.env.test.local` 增加 `TEST_DATABASE_CONFIRM="test"` 与 `TEST_DATABASE_BRANCH_ID="br-..."`（从 Neon `test` 分支页面复制）。在补齐前不连接测试库。
- 下一步：等待用户补齐两项配置，然后执行迁移、集成测试、种子与回归。

## 2026-12-12 · S0-05 测试库与集成验收 · 完成（远程 CI 未验证）

- 配置复核（未输出连接串/密码）：
  - `.env.test.local` 权限 600、未被 Git 跟踪；包含 `TEST_DATABASE_CONFIRM=test` 与 `TEST_DATABASE_BRANCH_ID`。
  - 测试库主机与开发库不同；pooled/unpooled 指向同一库、同一分支。
  - 只读连接复核：两条连接串的 `current_database()` 均为 `neondb`，`current_setting('neon.branch_id')` 均与配置的 test 分支 ID 一致。
- 执行：
  - `npm run db:migrate:test` ✅ 在确认的 test 分支应用 `20261211134858_init` 与 `20261211135026_user_email_lower_unique` 两个迁移；`prisma migrate status --config prisma.config.test.ts` 返回 “Database schema is up to date!”。
  - `npm run test:integration` ✅ 6 项通过（伪造 role 被忽略、密码 7/65、昵称 1/21、邮箱 255、大小写重复邮箱）。测试结束后测试库 `User` / `Session` 计数均为 0，无残留测试账号。
  - `npm run db:seed:test` ✅ 创建 1 个 ADMIN；复跑输出“已存在且凭据匹配”，保持幂等。复核：1 个 ADMIN、0 个 Session、1 条 credential 密码记录，种子邮箱匹配。
- 回归（Node 22.24.0）：
  - `npm test` ✅ 4 files / 40 tests
  - `npm run lint` ✅
  - `npm run typecheck` ✅
  - `npm run build` ✅
  - `npm run test:e2e` ✅ 4 passed（360/768/1024 + 导航）
  - 种子后复跑 `npm run test:integration` ✅ 6 passed；最终测试库：1 个 ADMIN、0 个 Session、0 个残留测试账号。
  - 负向证据保留：配置不安全时集成/迁移/种子/直接 Prisma 配置均在连接前失败关闭。
- 安全审查：测试/迁移/种子只作用于经 Branch ID 正向确认的 test 分支；`current_database()` 与 `neon.branch_id` 双重运行时校验；开发库未被写入；未读取或输出密码。
- 验收：S0-05 交付物 — Vitest 单元/集成 ✅、Playwright 样例 ✅、测试库守卫 ✅、npm scripts ✅、GitHub Actions workflow 文件 ✅。唯一未验证项：GitHub Actions 远程运行（按用户要求不推送，无远程仓库）。
- 决策/风险：
  - 按用户要求未推送 GitHub、未开始 M1；远程 CI 绿未获得证据，S0-05 标记为“完成（远程 CI 未验证）”。
  - `npm audit` 仍为 3 个 high（Prisma CLI 间接依赖 `effect`），按原计划留到 M4-04。
  - 端点面、种子原子性等 M4 残余项见 BACKLOG。
- 下一步：推送后验证 CI（需用户明确授权）；否则 S0-05 本地/测试库验收到此为止。M1 未开始。

## 2026-12-12 · S0-05 提交前审查与本地检查点 · 完成

- 审查范围：敏感配置、测试数据、生成文件、依赖风险、CI 工作流安全。
- 敏感配置：
  - `.env.local`、`.env.test.local` 均被 Git 忽略且从未进入历史；`.env.test.local` 权限 600。
  - 对 68 个提交候选文件做真实 env 值扫描：0 命中。候选文件中仅存在 `.env.example` 占位符、CI 假地址、测试用 `test:secret` 假连接串。
  - 未发现私钥标记。
- 测试数据：集成测试使用 `s0-test-*@example.com` 合成账号并在结束时清理；最终测试库 1 ADMIN / 0 Session / 0 残留；仓库无测试库导出或真实个人信息。
- 生成文件：`lib/generated/`、`.next/`、`node_modules/`、`test-results/`、`tsconfig.tsbuildinfo` 均被忽略，未进入提交。
- 依赖风险：
  - `npm audit` 仍为 3 个 high，全部来自 `effect@3.20.0 <- @prisma/config <- prisma`（Prisma CLI 配置解析路径）；`npm explain` 确认是 dev/构建期依赖，修复需降级 Prisma 6。按 BACKLOG 留到 M4-04，不使用 `--force`。
  - 锁文件 896 个包全部解析自 `registry.npmjs.org`；新增 Vitest/Playwright 无额外公告。
  - `allowScripts` 显式 deny 三个第三方安装脚本；npm 11.20 全新安装验证通过。
- CI 工作流安全：
  - `permissions: contents: read`；无 secrets；仅 CI 假 DB/假密钥；`timeout-minutes: 15`。
  - `actions/checkout`、`actions/setup-node` 固定到提交 SHA；checkout 设置 `persist-credentials: false`。
  - npm 固定 11.20；`npm ci` 使用锁文件；`npm run db:generate` 使用本地 Prisma，避免 npx 网络回退。
- 回归证据：40 单元测试、6 集成测试、4 E2E、lint、typecheck、build 全部通过；测试库迁移状态 up to date。
- 决策：创建 S0-05 本地 Git 检查点；不推送远程；不开始 M1。
- 下一步：按指引用 GitHub 私有仓库并验证远程 CI（推送需用户明确授权）。

## 2026-12-14 · S0-05 远程 CI 验证 · 完成

- 背景：用户创建私有 GitHub 仓库并完成首次推送；本地 `main` 与 `origin/main` 均指向 `3af2771`。
- 验证：GitHub Actions `CI` 工作流 `checks` 任务全绿（checkout、Node 22、npm 11.20、`npm ci`、`prisma generate`、lint、typecheck、unit、build）。用户确认远程结果；本地 `git status -sb` 显示 `main...origin/main` 同步。
- 安全审查：CI 无仓库 secrets、`permissions: contents: read`、actions 固定提交 SHA、checkout `persist-credentials: false`；未提交任何 `.env*` 或 Token。
- 验收：S0-05 全部验收项通过 —— 本地 40 单元测试、6 集成测试、4 E2E、test 分支迁移/种子/守卫、远程 CI 全绿。
- 决策/风险：当前网络直连 GitHub 被阻断且 SSH 经 Clash 节点在密钥交换阶段卡住，已改用 HTTPS + Clash 本地代理（7897）+ Fine-grained PAT 推送；Token 未写入仓库或文档。本地未提交本次文档状态更新。
- 下一步：M1-01（未开始，等待用户指示）。

## 2026-12-15 · M1-01 · 完成

- 改动：
  - 新增 [lib/seed-products.ts](lib/seed-products.ts)：12 款咖啡豆演示数据（4 个产区：埃塞俄比亚 4、哥伦比亚 3、云南 3、危地马拉 2；浅/中/深烘焙各 4；水洗 5、日晒 4、蜜处理 3；每款 2~3 个风味标签、200g、价格 39~168 元且三个价格档位各 4 款；1 款售罄、2 款低库存、4 款精选）。
  - [prisma/seed.ts](prisma/seed.ts)：管理员 noop 分支不再提前返回；在管理员种子后按唯一 `slug` 幂等 upsert 12 款商品（管理员默认拒绝逻辑不变）。
  - [public/images/products/](public/images/products/)：新增 12 张 800×800 WebP 统一风格主图（米白底、按产区配色、烘焙度/处理法标签、烘焙豆图案），单张 10.5~14.0 KB，总计约 172 KB。
  - 新增 [tests/unit/seed-products.test.ts](tests/unit/seed-products.test.ts)：6 个用例校验数量、slug 唯一、产区/烘焙/处理法/价格档位覆盖、字段边界、售罄/低库存/精选、图片文件存在。
  - README、CLAUDE.md 同步当前进度。
- 验证（Node 22.24.0）：
  - `npm test` ✅ 5 files / 46 tests（原 40 + 新增 6）。
  - `npm run lint` ✅、`npm run typecheck` ✅、`npm run build` ✅。
  - `npm run db:seed` 连续执行两次：均输出“管理员账号已存在且凭据匹配”与“商品种子完成：12 款已按 slug 幂等写入”；数据库复核 total=12、uniqueSlugs=12，管理员 1、Session 0。
  - 数据库分布复核与数据定义一致：价格档位各 4，库存 0 商品 1 款（`colombia-narino-natural`），低库存 2 款，精选 4 款，全部 imageUrl 与 slug 对应。
  - `npm run db:seed:test` ✅ 在守卫确认的 test 分支执行成功（管理员 noop，商品 12 款写入）。
  - 本地 dev server 临时验证图片：两款图片返回 `200 image/webp`（14036 / 11720 字节），不存在的图片返回 `404`；验证后已停止服务。
- 验收：种子可重复执行不产生重复商品 ✅；筛选数据覆盖完整（产区、烘焙度、处理法、价格三档）✅；12 张图片可加载 ✅。
- 决策/风险：
  - 未新增依赖、未改动 schema/迁移；管理员种子安全逻辑保持默认拒绝。
  - Prisma Studio 需要直连 5432（受本机网络/Clash 限制，未启动）；改为用 Prisma 只读查询复核表数据。
  - 商品图由本地脚本生成（未提交生成脚本）；图片尚未被页面引用，M1-02/M1-03 开始使用。
- 下一步：M1-02（未开始）。

## 2026-12-15 · M1-02 首页 · 部分完成（链接目标待 M1-03/M1-05）

- 改动：
  - 新增 [lib/money.ts](lib/money.ts)：`formatPriceCents` 将整数分格式化为 `¥xx.xx`（非负安全整数校验）。
  - 新增 [lib/constants.ts](lib/constants.ts)：`RoastLevel` 与烘焙度中文标签映射。
  - 新增 [components/store/featured-product-card.tsx](components/store/featured-product-card.tsx)：精选商品卡片（`next/image` 主图、名称、产区、烘焙度、风味、价格，整卡链接到 `/products/[slug]`）。
  - 重写 [app/(store)/page.tsx](app/(store)/page.tsx)：服务端查询 `isActive && isFeatured` 的 4 款商品（按 `createdAt`/`slug` 排序）；品牌区保留主按钮“浏览咖啡豆” → `/products`；新增精选区（含空状态兜底）、品牌故事区与“查看全部商品/开始挑选”入口；`dynamic = "force-dynamic"` 避免构建期连接数据库。
  - 新增 [tests/unit/money.test.ts](tests/unit/money.test.ts)（3 个用例）；扩展 [tests/e2e/home.spec.ts](tests/e2e/home.spec.ts)（精选卡片 3~4 款及详情链接格式、品牌故事与入口）。
  - README、CLAUDE.md 同步当前进度。
- 验证（Node 22.24.0）：
  - `npm test` ✅ 6 files / 49 tests（原 46 + 新增 3）。
  - `npm run lint` ✅、`npm run typecheck` ✅。
  - `npm run build` ✅，路由输出 `/` 为 `ƒ`（动态渲染，构建阶段不访问数据库）。
  - `npm run test:e2e` ✅ 6 passed：360/768/1024 无横向溢出、精选区 3~4 款卡片与 `/products/[slug]` 链接、价格 `¥xx.xx`、品牌故事入口。
- 验收：
  - AC-01 首页展示 ✅：品牌区、4 款精选商品（数据库 `isFeatured` 数据）、商品列表入口、品牌故事。
  - AC-01 点击跳转 ⏳：链接指向正确的 `/products` 与 `/products/[slug]` 路由，但这两个页面分别属于 M1-03（商品列表）与 M1-05（商品详情），尚未实现，当前点击会 404；将在对应任务完成后复核。
- 决策/风险：
  - 未新增依赖、未改动 schema/迁移。
  - 精选顺序暂按 `createdAt asc, slug asc`（种子写入顺序）；后续如需显式排序可在数据层演进时处理。
  - `next/image` 提示首张精选图可作为 LCP 优化（`loading="eager"`），留到 M4-05 性能任务统一处理。
- 下一步：M1-03（未开始）。

## 2026-12-15 · M1-03 商品列表与卡片 · 完成（详情部分待 M1-05）

- 改动：
  - 新增 [lib/stock.ts](lib/stock.ts)：`getStockStatus` / `getStockLabel`（>5 有货、1~5 仅剩 N 件、0 售罄；非负整数校验）。
  - 新增 [components/store/product-card.tsx](components/store/product-card.tsx)：统一商品卡片（`next/image` 主图与 alt、名称、产区、烘焙度、风味、价格、库存徽标，整卡链接到 `/products/[slug]`，支持标题层级）；删除原 `featured-product-card.tsx`。
  - 新增 [app/(store)/products/page.tsx](app/(store)/products/page.tsx)：服务端查询 `isActive = true` 商品（默认按 `createdAt`/`slug` 排序），响应式网格、空状态、`force-dynamic`、页面标题元数据。
  - [app/(store)/page.tsx](app/(store)/page.tsx)：精选区复用 `ProductCard`，查询补充 `stock`。
  - 新增 [tests/unit/stock.test.ts](tests/unit/stock.test.ts)（4 个用例）；新增 [tests/e2e/products.spec.ts](tests/e2e/products.spec.ts)（6 个用例：三宽度 12 款无溢出、卡片字段完整、库存三态、首页入口跳转）。
  - README、CLAUDE.md 同步当前进度。
- 验证（Node 22.24.0）：
  - `npm test` ✅ 7 files / 53 tests（原 49 + 新增 4）。
  - `npm run lint` ✅、`npm run typecheck` ✅。
  - `npm run build` ✅，`/` 与 `/products` 均为 `ƒ`（动态渲染，构建期不查库）。
  - `npm run test:e2e` ✅ 12 passed：列表页 360/768/1024 无横向溢出、12 款商品卡片、售罄与低库存/有货文案、首页“浏览咖啡豆”跳转 `/products`。
- 验收：
  - AC-02 ✅：12 款演示商品均展示图、名称、产区、烘焙度、风味、价格和库存状态；售罄商品显示“售罄”。
  - AC-05 库存展示部分 ✅：列表卡片按库存显示有货 / 仅剩 N 件 / 售罄；售罄卡片链接可进入详情（详情页与“售罄不可加购”属 M1-05，尚未实现，链接当前 404）。
  - M1-02 遗留的 `/products` 入口已由本任务实现并可正常跳转；`/products/[slug]` 仍待 M1-05。
- 决策/风险：
  - 未新增依赖、未改动 schema/迁移；库存规则集中到 `lib/stock.ts` 以便后续购物车/结算复用。
  - 空状态已实现但未用空数据库做 E2E（通过代码审查确认分支）。
  - `next/image` 的 LCP 提示仍在，留到 M4-05 统一处理。
- 下一步：M1-04（未开始）。

## 2026-12-15 · M1-04 搜索与筛选 · 完成

- 改动：
  - [lib/constants.ts](lib/constants.ts)：新增 `ROAST_LEVELS`、`ORIGINS`（演示数据 4 个产区）。
  - 新增 [lib/filters.ts](lib/filters.ts)：解析/归一化 URL 参数（`q` trim 并限 50 字符；`roast`/`origin` 多选去重并忽略未知值；`price` 单选非法值为空）；`hasActiveFilters`、`matchesKeyword`（名称/产区/风味，忽略大小写与首尾空格）、`matchesPriceRange`（≤59 元 / 60~99 元 / ≥100 元）、`filterProducts`（同组或、跨组与）。
  - 新增 [components/store/product-filters.tsx](components/store/product-filters.tsx)：纯 GET 表单（关键词搜索框、烘焙度/产区多选、价格单选含“不限”、应用筛选、清除全部筛选），无客户端状态。
  - [app/(store)/products/page.tsx](app/(store)/products/page.tsx)：读取 `await searchParams`，服务端过滤并展示结果数；无结果空状态含“清除全部筛选”；筛选条件变化时通过表单 `key` 重新挂载非受控输入，修复客户端导航（如清除筛选/点导航“商品”）后复选框与单选框状态不重置的问题。
  - 新增 [tests/unit/filters.test.ts](tests/unit/filters.test.ts)（11 个用例：参数解析、边界/非法值、关键词大小写与空格、同组或、跨组与、价格档位、种子数据结果）；新增 [tests/e2e/filters.spec.ts](tests/e2e/filters.spec.ts)（6 个用例：名称/产区/风味搜索、空状态与清除、多选与刷新保留、价格单选切换、跨组与搜索同时生效、URL 直接访问与非法参数）。
  - README、CLAUDE.md 同步当前进度。
- 验证（Node 22.24.0）：
  - `npm test` ✅ 8 files / 64 tests（原 53 + 新增 11 个用例）。
  - `npm run lint` ✅、`npm run typecheck` ✅。
  - `npm run build` ✅，`/products` 仍为动态渲染（`ƒ`）。
  - `npm run test:e2e` ✅ 18 passed：搜索三途径、无结果提示与清除、烘焙度/产区多选（8 款 / 6 款）、价格单选切换、跨组与搜索组合（1 款）、URL 复现与非法参数忽略；原有首页/列表/三宽度用例全部通过。
- 验收：
  - AC-03 ✅：名称（耶加雪菲）、产区（云南）、风味（黑巧克力）关键词均命中；首尾空格不影响结果；无结果有提示。
  - AC-04 ✅：烘焙度与产区可多选、价格单选；组内为或、跨组为且；清除全部筛选恢复 12 款完整列表。
- 决策/风险：
  - 未新增依赖、未改动 schema/迁移。架构文档建议用 Zod 解析参数，但 `zod` 目前只是传递依赖、未在 `package.json` 声明；按“新增依赖需批准”规则，本次沿用 `lib/auth-validation.ts` 的手写纯函数校验风格，后续如需统一引入 Zod 需先获批准（已记入 BACKLOG）。
  - 商品量小（12 款），在服务端加载 `isActive = true` 商品后用纯函数过滤，以便可靠覆盖风味标签数组的大小写不敏感匹配与组合逻辑；列表增长后再评估下推到 Prisma/SQL。
  - URL 保留用户原始输入（含首尾空格），服务端归一化后用于过滤与回显。
- 下一步：M1-05（未开始）。

## 2026-12-15 · M1-05 商品详情 · 完成

- 改动：
  - [lib/constants.ts](lib/constants.ts)：新增 `PROCESS_METHODS` / `PROCESS_LABELS`（水洗 / 日晒 / 蜜处理）。
  - [lib/stock.ts](lib/stock.ts)：新增 `getMaxQuantity(stock)` = `min(库存, 99)`（售罄为 0，非负整数校验），抽出共享库存校验。
  - 新增 [app/(store)/products/[slug]/page.tsx](app/(store)/products/[slug]/page.tsx)：按 slug 查询 `isActive = true` 商品（不存在或下架调用 `notFound()`）；展示主图、名称、价格、库存状态、简介、产区、处理法、烘焙度、规格、风味；数量下拉 1~min(库存, 99)，售罄时禁用且无可选数量；加购按钮为禁用占位（售罄显示“售罄”，其余显示“加入购物车”并附说明，M2-03 接入真实逻辑）；顶部返回列表入口；`generateMetadata` 设置商品标题/描述，与页面共享 React `cache` 查询；`force-dynamic` 避免构建期查库。
  - [tests/unit/stock.test.ts](tests/unit/stock.test.ts)：新增数量上限边界与非法输入用例（2 个）。
  - 新增 [tests/e2e/product-detail.spec.ts](tests/e2e/product-detail.spec.ts)（9 个用例：完整属性与数量选择、低库存上限 3、售罄禁用与不可选数量、首页精选进入详情、列表进入详情并返回、不存在商品 404、360/768/1024 无溢出）。
  - README、CLAUDE.md 同步当前进度。
- 验证（Node 22.24.0）：
  - `npm test` ✅ 8 files / 66 tests（原 64 + 新增 2）。
  - `npm run lint` ✅、`npm run typecheck` ✅。
  - `npm run build` ✅，路由新增 `ƒ /products/[slug]`（动态渲染，构建期不查库）。
  - `npm run test:e2e` ✅ 27 passed（原有 18 + 新增 9）。
- 验收：
  - AC-05 ✅：属性完整；库存为 0 时按钮禁用并显示“售罄”；数量选择上限为 min(库存, 99)，低库存商品仅能选到库存数。
  - M1-02 遗留项闭合 ✅：`/products` 与 `/products/[slug]` 均已存在，首页精选与列表卡片可正常跳转详情，AC-01 完整通过。
- 决策/风险：
  - 未新增依赖、未改动 schema/迁移。
  - 加购按钮与数量控件当前为服务端占位；M2-03 接入 Server Action 时替换为真实提交（保留同样的库存上限规则）。
  - 不可见/下架商品统一返回 404（不泄露存在性）；404 页面暂为 Next.js 默认页，自定义页面属 M1-06。
- 下一步：M1-06（未开始）。

## 2026-12-15 · M1-06 静态页、404 与错误页 · 完成

- 改动：
  - 新增 [app/(store)/about/page.tsx](app/(store)/about/page.tsx)：关于页（品牌介绍、三项坚持、演示性质说明，无联系表单），复用前台导航与页脚。
  - 新增 [app/(store)/privacy/page.tsx](app/(store)/privacy/page.tsx)：隐私与演示说明页（学习演示项目、收集的信息仅用于演示订单、不收集支付卡信息、数据可能被重置、虚构邮箱）。
  - 新增 [app/not-found.tsx](app/not-found.tsx)：自定义 404 页面，含返回首页与浏览咖啡豆入口，并复用站点导航与页脚。
  - 新增 [app/error.tsx](app/error.tsx)：客户端错误边界（记录错误、重试按钮、返回首页 / 商品列表入口）与 [app/global-error.tsx](app/global-error.tsx)：根布局错误兜底页（自带 html/body、内联样式、重试与返回入口）。
  - 页脚 [components/store/site-footer.tsx](components/store/site-footer.tsx) 原有关于、隐私与演示说明、虚构邮箱、版权链接全部可达，无需改动。
  - 新增 [tests/e2e/static-pages.spec.ts](tests/e2e/static-pages.spec.ts)（7 个用例：页脚链接与静态页内容、隐私说明要点、未知路径 404 与返回入口、商品 404 自定义页、360/768/1024 静态页与 404 无横向溢出）。
  - README、CLAUDE.md 同步当前进度；BACKLOG 记录 M1 代码审查遗留项，留待 M1-07 / 后续验收处理。
- 验证（Node 22.24.0）：
  - `npm test` ✅ 8 files / 66 tests（M1-06 未新增单元测试）。
  - `npm run lint` ✅、`npm run typecheck` ✅。
  - `npm run build` ✅：`/about`、`/privacy`、`/_not-found` 为静态（`○`），`/`、`/products`、`/products/[slug]` 仍为动态（`ƒ`）。
  - `npm run test:e2e` ✅ 34 passed（原 27 + 新增 7）。
  - 错误页手工验证 ✅：临时在关于页抛出错误后访问 `/about`，返回 HTTP 500，页面渲染自定义错误边界（“页面出了点问题”、重试按钮、返回首页与浏览咖啡豆链接，保留导航与页脚）；随后恢复代码并确认无残留服务进程。
- 验收：
  - AC-31 静态部分 ✅：404 页面（未知路径与不存在/下架商品）有明确提示与返回首页 / 商品列表入口；通用错误页有重试与返回入口；空购物车、空订单属后续 M2/M3。
  - 页脚链接 ✅：关于页、隐私与演示说明页邮件链接（虚构 `mailto:hello@minimall.example`）与版权；关于页无联系表单。
- 决策/风险：
  - 未新增依赖、未改动 schema/迁移。
  - 静态页放在 `(store)` 路由组以复用前台导航/页脚；`not-found.tsx` 与 `error.tsx` 放在 app 根级以覆盖全局未知路径，并在内部显式渲染 `SiteHeader` / `SiteFooter` 保持一致外观。
  - 代码审查（`/code-review`）的 10 条发现未在本任务处理，已记录到 `docs/BACKLOG.md`，留待后续验收统一评估。
- 下一步：M1-07（未开始）。

## 2026-12-15 · M1-06 修复 · 错误页「重试」无法恢复

- 改动：`app/error.tsx` 与 `app/global-error.tsx` 的“重试”按钮从 `reset()` 改为 Next.js 16 提供的 `retry()`，重试时会重新请求并渲染出错的 Server Component，而不是仅清空客户端错误状态。
- 验证（Node 22.24.0）：`npm run lint` ✅、`npm run typecheck` ✅、`npm run build` ✅、`npm run test:e2e` ✅ 34 passed；临时在 `/products` 注入服务端故障 → 错误页出现（HTTP 500），移除故障后点击“重试” → 恢复“全部咖啡豆”与 12 款商品，随后复原临时代码并确认无残留进程。
- 下一步：M1-07（未开始）。

## 2026-12-15 · M1-07 M1 测试与验收 · 完成

- 改动：
  - 新增 [components/store/clear-filters-link.tsx](components/store/clear-filters-link.tsx)：点击“清除全部筛选”时先 `form.reset()` 再回到 `/products`，修复 URL 本来无筛选参数时表单 key 不变、未提交的勾选/输入/价格选择残留的问题；[components/store/product-filters.tsx](components/store/product-filters.tsx) 改用该链接。
  - [tests/e2e/filters.spec.ts](tests/e2e/filters.spec.ts)：新增“未提交的勾选、输入与价格选择点击清除全部筛选后一并清空”用例。
  - 新增 [tests/e2e/m1-flow.spec.ts](tests/e2e/m1-flow.spec.ts)：完整浏览闭环 E2E（首页 → 列表 → 搜索+筛选 → 详情/数量 → 返回列表 → 售罄商品详情禁用态）。
  - M1 要求的单元测试已覆盖：金额格式化（`tests/unit/money.test.ts`）、库存文案与数量上限（`tests/unit/stock.test.ts`）、筛选解析与组合（`tests/unit/filters.test.ts`）。
  - README、CLAUDE.md 同步当前进度；BACKLOG 标记“清除筛选残留”已修复。
- 验证（Node 22.24.0）：
  - `npm test` ✅ 8 files / 66 tests；`npm run lint` ✅、`npm run typecheck` ✅、`npm run build` ✅。
  - `npm run test:e2e` ✅ 36 passed（原 34 + 新增 2）。
  - 浏览器手工走查（Playwright Chromium，360/768/1024 三宽度，作为首次到店顾客）：首页 4 款精选 → 点击“浏览咖啡豆”进入列表 12 款 → 搜索“耶加雪菲”命中 1 款 → 进入详情（属性完整、数量可选 3、占位加购按钮禁用）→ 返回列表搜索“不存在的风味”显示空状态并可清除 → 烘焙度多选（浅烘+深烘）8 款、产区多选（云南+哥伦比亚）6 款、价格单选 60~99 元 4 款、跨组组合（黑巧克力+深烘+≥100 元）3 款 → 未提交勾选/输入后点“清除全部筛选”全部清空且恢复 12 款 → 售罄商品（哥伦比亚 娜玲珑 日晒）详情按钮禁用显示“售罄”、数量不可选；三宽度全程无横向溢出。
  - 下架商品实际测试：临时将开发库 `guatemala-antigua-washed` 的 `isActive` 置为 `false`（仅此一行），确认 `/products` 列表为 11 款、按名称搜索命中 0 且有“没有找到”提示、直接访问 `/products/guatemala-antigua-washed` 返回 HTTP 404 自定义“页面未找到”页（带“返回首页”“浏览咖啡豆”链接）；随后恢复 `isActive=true`，确认列表恢复 12 款、详情返回 HTTP 200。开发库确认无 `isActive=false` 残留，无残留服务进程。
- 验收：
  - AC-01 首页 ✅：品牌区、4 款精选（数据库 `isFeatured`）与商品列表入口，点击可正常跳转。
  - AC-02 商品列表 ✅：12 款演示商品均展示图、名称、产区、烘焙度、风味、价格和库存状态；售罄商品显示“售罄”。
  - AC-03 搜索 ✅：名称、产区、风味关键词均能命中；大小写与首尾空格不影响结果；无结果有提示。
  - AC-04 筛选 ✅：烘焙度/产区多选、价格单选，同组为或、跨组为且，“清除全部筛选”恢复 12 款并清空表单（含未提交输入）。
  - AC-05 商品详情 ✅：属性完整；库存 0 时按钮禁用并显示“售罄”；数量上限为 min(库存, 99)。
  - M1 全部 AC 通过；360/768/1024 冒烟通过。
- 决策/风险：
  - 本次修复了未提交筛选清除不干净的问题（审查发现第 3 条）。
  - 其余代码审查发现仍在 `docs/BACKLOG.md`（如价格档位在 ¥59.01~¥59.99 的整分边界空洞、种子重复执行覆盖库存、产区选项硬编码、E2E 依赖开发库数量等），不阻断本次 M1 验收，留待后续里程碑处理。
  - 未新增依赖、未改动 schema/迁移。
- 下一步：M2-01（未开始）。

## 2026-12-15 · M2-01 注册 / 登录 / 登出 · 完成

- 改动：
  - [lib/auth-validation.ts](lib/auth-validation.ts)：新增 `normalizeEmail` / `isValidEmail` 与 `validateRegisterInput` / `validateLoginInput` 纯校验（昵称 2~20、邮箱格式与 254 上限、密码 8~64、两次密码一致；邮箱 trim + lowercase；登录失败统一提示）；新增共享表单状态类型。
  - 新增 [app/(auth)/actions.ts](app/(auth)/actions.ts)：`registerAction`（服务端重新校验 → Better Auth `signUpEmail` 自动登录；重复邮箱映射为邮箱字段错误；不记录密码）、`loginAction`（统一“邮箱或密码错误”，不区分账号是否存在）、`logoutAction`（`signOut` 清除服务端会话与 Cookie → 回首页）。
  - 新增 `app/(auth)/layout.tsx`、`app/(auth)/login/page.tsx`、`app/(auth)/register/page.tsx`：独立认证布局；已登录访问登录/注册页跳转首页。
  - 新增 [components/auth/register-form.tsx](components/auth/register-form.tsx)、[components/auth/login-form.tsx](components/auth/login-form.tsx)：`useActionState` 原生表单、字段级/表单级错误提示、`aria-invalid`/`aria-describedby`、提交中禁用按钮；错误后保留昵称/邮箱，不回显密码。
  - 新增 [components/auth/user-menu.tsx](components/auth/user-menu.tsx)：受控用户菜单（我的订单、退出登录，管理员额外“后台管理”），支持点击外部/Escape 关闭。
  - [components/store/site-header.tsx](components/store/site-header.tsx) 支持传入会话用户，未登录显示“登录”；[app/(store)/layout.tsx](app/(store)/layout.tsx) 读取 `getSession()` 并传入头部。
  - 测试：扩展 [tests/unit/auth-validation.test.ts](tests/unit/auth-validation.test.ts)（新增 7 个注册/登录校验用例）；新增 [tests/e2e/auth.spec.ts](tests/e2e/auth.spec.ts)（6 个用例：字段级校验、重复邮箱、错误凭证统一提示、正确登录、刷新保持、用户菜单、登出与刷新、旧 Cookie 重放失效、360/768/1024 无溢出）。
  - 文档同步 README、CLAUDE.md；BACKLOG 补充 E2E 测试用户清理项。
- 验证（Node 22.24.0）：
  - `npm run lint` ✅、`npm run typecheck` ✅、`npm test` ✅ 8 files / 73 tests。
  - `npm run test:integration` ✅ 1 file / 6 tests（守卫测试分支）。
  - `npm run build` ✅：`/login`、`/register` 为动态路由（`ƒ`）；`/about`、`/privacy` 因头部读取会话改为动态渲染。
  - `npm run test:e2e` ✅ 42 passed（原 36 + 新增 6）。
  - 实际浏览器手工走查（Chromium，开发服务器）：
    - 注册字段非法时四项字段级错误全部显示，错误后昵称/邮箱保留；
    - 用大小写混合且带首尾空格的邮箱注册成功并自动登录，头部显示昵称，数据库/会话邮箱为小写；刷新后仍保持登录；已登录访问 `/login`、`/register` 均跳回首页；
    - 用户菜单含“我的订单”（`/orders`）与“退出登录”，普通用户无“后台管理”；
    - 点击退出后头部恢复“登录”，`/api/auth/get-session` 返回 `null`，刷新仍保持未登录；重放登出前的 Cookie 访问 `/api/auth/get-session` 返回 `null`（服务端会话已删除）；
    - 错误密码与不存在邮箱均只显示“邮箱或密码错误”；正确登录（邮箱大写）后刷新仍保持登录；
    - 大小写不同的重复邮箱注册被拒绝并提示“该邮箱已注册，请直接登录。”。
    - 测试创建的开发库 `e2e-m201-*` / `m201.manual.*` 用户已清理，开发库仅余种子管理员；无残留开发服务器。
- 安全审查（高风险认证改动，独立复核）：
  - 凭据：未新增任何密钥/环境变量；`.env.local`、`.env.test.local` 仍被忽略且未进入工作区暂存内容；服务端不记录密码，表单错误状态只回显昵称/邮箱。
  - 账号枚举：登录对非法输入、错误密码、不存在邮箱统一返回“邮箱或密码错误”；Better Auth 对不存在邮箱也执行一次哈希以减小时序差异。
  - 角色与提权：`role` 仍为 `input: false`；注册 Action 不接收 role；既有集成测试验证伪造 `role: "ADMIN"` 注册结果仍为 `USER`；管理员入口仅在角色为 `ADMIN` 时显示（`/admin` 页面属 M5）。
  - 会话：数据库会话有效期配置为 7 天，E2E 校验剩余有效期约 7 天；登出后服务端会话删除且旧 Cookie 重放失效（`get-session` 为 `null`），刷新仍为未登录。
  - 输入校验：注册/登录均在 Server Action 服务端重新校验（不依赖前端）；单元测试覆盖边界/非法值，E2E 覆盖空表单外的实际交互错误，集成测试覆盖 7/65 位密码、1/21 字符昵称、255 字符邮箱、重复邮箱大小写绕过。
  - 残余风险：未引入直接依赖 `zod`，沿用项目手写纯函数校验风格（已记录 BACKLOG）；`/api/auth/get-session` 响应包含 `session.token` 的既有问题按 M4-04 计划处理；登录限流沿用 Better Auth 默认策略（PRD 将锁定/验证码列为 P1）。
- 验收：
  - AC-06 注册 ✅：合法信息注册成功并自动登录；邮箱大小写不同视为同一邮箱，重复注册被拒绝。
  - AC-07 注册校验 ✅：邮箱格式错误、密码不足 8 位、两次密码不一致、昵称超长均被服务端阻止并给出字段级提示。
  - AC-08 登录 / 登出 ✅：正确凭证可登录；错误凭证统一提示；刷新保持登录；登出后回到首页/未登录状态，刷新后仍为未登录（受保护页面跳转登录属 M2-02）。
- 决策/风险：
  - 未新增依赖、未改动 schema/迁移。
  - 头部读取会话使 `(store)` 布局动态渲染，`/about`、`/privacy` 从静态变为动态；这是会话感知导航的必要代价。
  - 管理员菜单的“后台管理”链接在 M5 提供 `/admin` 页面后生效。
  - 新增 E2E 注册会在开发库留下测试用户（已清理本次运行产生的数据，后续需随 E2E 隔离方案处理，见 BACKLOG）。
- 下一步：M2-02（未开始）。

## 2026-12-17 · M2-02 受保护路由与会话 · 完成

- 改动：
  - 新增 [lib/redirect.ts](lib/redirect.ts)：`getSafeNextPath` 只允许站内路径（拦截外链、协议相对地址 `//`、反斜杠、控制字符、编码绕过、超长值、登录/注册循环）；`buildLoginRedirect` 生成 `/login?next=...`；`withNextParam` 在登录/注册页互链时保留安全 next。
  - [lib/auth-guards.ts](lib/auth-guards.ts)：`requireUser(nextPath?)` / `requireAdmin(nextPath?)` 未登录时跳转带站内 next 的登录地址。
  - 新增受保护页面占位（均调用 `requireUser`，后续任务填充功能）：[app/(store)/cart/page.tsx](app/(store)/cart/page.tsx)、[app/(store)/checkout/page.tsx](app/(store)/checkout/page.tsx)、[app/(store)/orders/page.tsx](app/(store)/orders/page.tsx)。
  - [app/(auth)/login/page.tsx](app/(auth)/login/page.tsx)、[app/(auth)/register/page.tsx](app/(auth)/register/page.tsx)、[login-form.tsx](components/auth/login-form.tsx)、[register-form.tsx](components/auth/register-form.tsx)：读取并归一化 `next`，登录/注册互链保留 next，已登录访问登录/注册页时跳转安全 next。
  - [app/(auth)/actions.ts](app/(auth)/actions.ts)：`loginAction` 与 `registerAction` 从表单读取 `next` 并在服务端再次用 `getSafeNextPath` 校验后跳转，防止篡改隐藏字段。
  - 测试：新增 [tests/unit/redirect.test.ts](tests/unit/redirect.test.ts)（7 个用例覆盖安全与恶意 next）；扩展 [tests/unit/auth-guards.test.ts](tests/unit/auth-guards.test.ts)（next 跳转与非法 next 回退）；[tests/integration/auth.test.ts](tests/integration/auth.test.ts) 新增会话 7 天及过期失效用例；新增 [tests/e2e/protected-routes.spec.ts](tests/e2e/protected-routes.spec.ts)（7 个用例：匿名访问三页面跳转与 next、注册保留 next 回跳、登出后再次拦截、登录失败后 next 保留并正确回跳、开放重定向/篡改隐藏字段拦截、360/768/1024 无溢出）。
  - 文档同步 README、CLAUDE.md；BACKLOG 更新 E2E 测试用户清理说明并补充 Server Action 绕过 Better Auth HTTP 默认限流的残余风险。
- 验证（Node 22.24.0）：
  - `npm run lint` ✅、`npm run typecheck` ✅、`npm test` ✅ 9 files / 83 tests。
  - `npm run test:integration` ✅ 1 file / 7 tests（测试分支：7 天会话 + 过期后 `getSession` 返回 `null`）。
  - `npm run build` ✅：新增 `/cart`、`/checkout`、`/orders` 动态路由（`ƒ`）。
  - `npm run test:e2e` ✅ 49 passed（原 42 + 新增 7）。
  - 实际浏览器手工走查（Chromium + 开发服务器）：
    - 已登录访问 `/orders` 正常显示；登出后访问 `/cart` 跳转 `/login?next=%2Fcart`；
    - 登录页先输错密码提示“邮箱或密码错误”，此时隐藏字段 `next` 仍为 `/cart`；再输入正确密码成功回到 `/cart`；
    - 仅把该测试用户的 `Session.expiresAt` 改到过去（模拟 7 天过期）后，带着旧 Cookie 访问 `/checkout` 被跳转到 `/login?next=%2Fcheckout`；重新登录后回到 `/checkout`；
    - 测试用户已清理，开发库仅余种子管理员，无残留开发服务器。
- 安全审查（高风险认证/权限改动，独立复核）：
  - 开放重定向：单测覆盖 `https://evil.com`、`//evil.com`、`/\evil.com`、`%5C`/`%2F%2F` 编码、反斜杠、控制字符、`/..//evil.com`、`/login`、`/register`、超长值等；E2E 实际在登录页尝试外链/协议相对/反斜杠 payload，并篡改隐藏 `next` 字段，最终均只停留在 `http://localhost:3000/`。
  - 服务端二次校验：登录/注册 Server Action 不信任页面隐藏字段，每次提交重新 `getSafeNextPath`；错误状态下 next 不丢失。
  - 守卫：三页面均在页面服务端调用 `requireUser`，无客户端跳过路径；无 `middleware.ts`/`proxy.ts`；后续 Server Action 仍需独立调用守卫（架构不变）。
  - 会话：有效期 7 天由集成测试与 E2E 共同验证；会话过期（DB `expiresAt` 过去）后 `getSession` 返回 `null`，浏览器访问受保护页带 next 跳登录并可回跳；登出立即删除服务端会话（M2-01 旧 Cookie 重放验证 + M2-02 登出后访问 `/cart` 跳转验证）。
  - 角色：普通用户仍无“后台管理”入口；`/admin` 及管理员入口完整按角色控制留待 M5。
  - 凭据：未新增依赖/密钥；未改动 schema/迁移；`.env.local` 未被改动。
  - 残余风险：登录/注册 Server Action 直接调用 `auth.api`，不经过 Better Auth `/api/auth/*` HTTP 路由的默认限流（PRD 将登录限流列为 P1），已记入 BACKLOG；E2E 会在开发库创建测试用户，已清理本次运行并记录待 E2E 隔离方案统一处理。
- 验收：
  - AC-09 会话过期 ✅：会话超过 7 天/失效后访问受保护页需重新登录，且返回地址正确（`/cart`、`/checkout` 实测）。
  - AC-15 登录前置部分 ✅：未登录访问 `/checkout` 被引导登录并在登录后返回；购物车为空的完整结算门槛属 M3-01。
  - AC-08 登出行为 ✅：登录后访问受保护页正常；登出后受保护页立即跳转登录并带 next。
- 决策/风险：
  - 受保护页面当前为占位页，实际购物车/结算/订单内容由 M2-03/M2-04/M3-01/M3-05 填充。
  - 管理员入口继续按角色条件渲染（M5 提供 `/admin` 页面）。
  - 未新增依赖、未改动 schema/迁移。
- 下一步：M2-03（未开始）。

## 2026-12-17 · M2-03 购物车模型与操作 · 完成

- 改动：
  - 新增 [lib/cart.ts](lib/cart.ts)：购物车纯规则（`parseCartQuantity` 仅接受 1~99 整数；`mergeCartQuantity` / `clampCartQuantity` 按 min(库存, 99) 合并/截断并标记 adjusted；`getCartItemAvailability` 区分 AVAILABLE / INACTIVE / SOLD_OUT / INSUFFICIENT_STOCK 及文案；`calculateLineTotalCents` / `calculateCartSummary` 整数分小计与总计，默认包邮无税）、Action 状态类型。
  - 新增 [lib/cart-operations.ts](lib/cart-operations.ts)：基于 Prisma 的加购（存在/上架/有库存校验 + 唯一行合并 + 乐观并发 CAS 与 P2002 重试）、改数量（归属过滤、下架/售罄拒绝、库存截断）、删除（按 userId 归属过滤）、清空（仅当前用户）、`getCartForUser`（附带小计与可用状态，下架商品标记 INACTIVE）。
  - 新增 [app/(store)/cart/actions.ts](app/(store)/cart/actions.ts)：`addToCartAction` / `updateCartItemAction` / `removeCartItemAction` / `clearCartAction` Server Actions，每次校验登录并按用户归属操作；未登录使用安全 `next` 跳转登录；成功后 `revalidatePath("/cart")` 与 `revalidatePath("/", "layout")` 刷新页面和头部角标。
  - 新增 [components/store/add-to-cart-form.tsx](components/store/add-to-cart-form.tsx) 并接入 [app/(store)/products/[slug]/page.tsx](app/(store)/products/[slug]/page.tsx)：替换占位加购按钮，提交数量并显示成功/按上限调整/售罄/下架反馈；售罄仍禁用；未登录点击由 Server Action 跳转登录.
  - 测试：新增 [tests/unit/cart.test.ts](tests/unit/cart.test.ts)（9 个纯规则用例）；新增 [tests/integration/cart.test.ts](tests/integration/cart.test.ts)（6 个测试分支用例：唯一约束/合并/上限/跨用户隔离/售罄下架拒绝/改量归属/删除/清空）；新增 [tests/e2e/cart-actions.spec.ts](tests/e2e/cart-actions.spec.ts)（3 个用例：未登录加购回跳不自动加购、重复加购合并与上限反馈、两浏览器上下文跨设备共享）；更新 [tests/e2e/product-detail.spec.ts](tests/e2e/product-detail.spec.ts) 与 [tests/e2e/m1-flow.spec.ts](tests/e2e/m1-flow.spec.ts) 的按钮断言（库存商品按钮由占位禁用改为可用）。
  - 文档同步 README、CLAUDE.md；BACKLOG 补充 E2E 测试用户前缀与本地 Playwright 并行网络抖动说明。
- 验证（Node 22.24.0）：
  - `npm run lint` ✅、`npm run typecheck` ✅、`npm test` ✅ 10 files / 92 tests、`npm run build` ✅。
  - `npm run test:integration` ✅ 2 files / 13 tests（测试分支；期间遇到 Neon 瞬时网络错误，重试后全通过）。
  - `npm run test:e2e`：最终 `npx playwright test --workers=4` ✅ 52 passed。默认 16 workers 连续运行时遇到 Neon 开发库 WebSocket 瞬时网络错误导致个别旧用例超时（失败快照为“注册中…”或错误边界），改用 4 workers 后全部通过；M2-03 的 3 个购物车用例在两种并发下均通过。
  - 实际浏览器验证：E2E 使用真实 Chromium 完成：未登录点击加购跳转 `/login?next=/products/ethiopia-yirgacheffe-washed`，登录后回商品页且首次加购数量为 2（证明未自动加购）；同商品重复加购 5→10→24 件并出现“已按库存上限调整”提示；两个独立浏览器上下文登录同一账号，分别加购 2 件与 3 件后显示“当前数量 5 件”。
  - 开发库测试用户（`e2e-m201-*` / `e2e-m202-*` / `e2e-m203-*` / 手测账号）已清理，剩余 1 个种子管理员、0 条购物车项；无残留开发服务器。
- 安全审查（高风险购物车写操作，独立复核）：
  - 鉴权：四个 Server Action 第一行均调用 `getSession()`，未登录跳转带站内 next 的登录页；无游客购物车；页面守卫与 Action 守卫分离。
  - 越权（IDOR）：改数量、删除均按 `{ id, userId }` 过滤（更新用 `updateMany` 条件含 userId），删除/修改他人 itemId 统一返回“购物车商品不存在”；清空只按当前 userId 删除；集成测试验证 A 无法修改/删除 B 的购物车项；读取只按 userId。
  - 输入与边界：服务端重新解析数量，拒绝 0、负数、小数、超 99、非数字（`parseCartQuantity` / 操作层双重校验）；售罄/下架/不存在商品加购被拒；改数量下架/售罄被拒且库存上限截断；`getCartForUser` 对下架商品标记 `INACTIVE`（不可购买）。
  - 并发与唯一约束：依赖 `(userId, productId)` 唯一约束保证单行；合并使用 `quantity` 乐观条件 CAS，P2002/并发修改重读重试（最多 5 次），避免简单读改写丢数量；集成测试验证重复加购仅一行、总量正确、不同用户隔离。
  - 配置/凭据：无新增依赖、无 schema/迁移改动（CartItem 表与唯一约束在初始化迁移中已存在）；未改动环境变量/密钥。
  - 残余风险：购物车页面与头部角标 UI 仍待 M2-04（`revalidatePath("/", "layout")` 已为角标刷新准备好）；加购/改数量按读取时的库存截断，最终下单时仍会二次校验库存（M3 事务）；极高并发下 5 次 CAS 重试仍冲突会抛出错误进入错误边界，后续可按需增加重试或友好提示；E2E 创建开发库测试用户及本地并行访问 Neon 的网络抖动仍需 E2E 隔离方案（已记 BACKLOG）。
- 验收：
  - AC-10 加购登录门槛 ✅：未登录点击加购被引导登录，登录后回到原商品页，不自动加购。
  - AC-11 加购与合并 ✅：同一商品重复加购合并、不超过 min(库存, 99)；小计与总计计算由纯函数单测验证（购物车页面展示属 M2-04）。
  - AC-14 跨设备一致 ✅：同一账号两个独立浏览器上下文共享同一购物车（2 + 3 = 5），不同账号互相隔离（集成测试 + E2E）。
- 决策/风险：
  - 为避免远程 Neon 上交互式事务超时，加购合并改为“唯一约束 + 乐观并发 CAS 重试”，不持有长事务；后续订单扣库存仍按 M3 事务实现。
  - `/cart` 页面仍为受保护占位页，完整列表/数量控件/删除/清空二次确认/角标属 M2-04。
  - 本次改动未提交 Git。
- 下一步：M2-04（未开始）。
