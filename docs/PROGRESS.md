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
