# Mini Mall 遗留问题清单

> 来自 2026-12-11 S0-04 独立代码与安全复审。按后续任务归档；未完成前不要当作已解决。
> 任务定义见 `docs/TASKS.md`，进度见 `docs/PROGRESS.md`。

## S0-05 测试与 CI 底座（2026-12-11 已处理）

- [x] **权限守卫负向测试**：`tests/unit/auth-guards.test.ts` 覆盖匿名、USER、ADMIN 三态，断言 `/login`、`/` 重定向与管理员放行。Server Action 尚未实现，M2 接入时仍需在 action 内重新鉴权并补测试。
- [x] **测试数据库守卫（正向确认）**：`tests/support/test-db.ts` 要求显式 `TEST_DATABASE_CONFIRM=test` 与 `TEST_DATABASE_BRANCH_ID=br-...`，pooled/unpooled 必须指向同一库与同一 Neon 主机；同时拒绝缺失连接串、`NODE_ENV=production`、示例占位符、非 PostgreSQL、与开发库相同主机（归一化 `-pooler`），并要求 `.env.test.local` 权限 600。集成 setup、迁移/种子脚本以及 `prisma.config.test.ts` 都复用守卫；执行前用 `current_database()` 与 `current_setting('neon.branch_id')` 复核实际库名和分支 ID。
  - [x] **2026-12-12 已完成配置并验证**：`.env.test.local` 增加 `TEST_DATABASE_CONFIRM` 与 test 分支 Branch ID，权限 600；pooled/unpooled 实际连接的分支 ID 与配置一致。`db:migrate:test` 成功应用 2 个迁移；`test:integration` 6 项通过且账号清理为 0；`db:seed:test` 创建 1 个 ADMIN、0 个 Session，复跑保持幂等。
  - 残余风险：Neon 分支名不由连接串携带；正向标识依赖 `TEST_DATABASE_BRANCH_ID` 与运行时 `neon.branch_id` 的一致性。换测试库时必须同步更新 Branch ID。
- [x] **Node 版本统一**：Node 22.24.0 下通过 lint、typecheck、单元测试、build、E2E；`.nvmrc`、`@types/node`、`engines` 均为 22。本地 shell 需 `nvm use 22`。
- [x] **安装脚本门禁**：`package.json` 显式 deny `@prisma/engines`、`esbuild`、`prisma`；CI 固定 npm 11.20 并显式执行 `prisma generate`；npm 11.20 全新安装 + 构建通过。
  - 残余风险：Node 22 自带 npm 10.9 不识别 `allowScripts`，本地若未升级 npm，依赖安装脚本仍会执行；CI 已强制执行该策略。
- [x] **认证种子与 hook 自动化测试**：`tests/unit/auth-validation.test.ts`、`tests/unit/seed-admin.test.ts` 覆盖占位符、长度边界、默认拒绝与提权路径；`tests/integration/auth.test.ts` 覆盖真实注册规则（已在 test 分支运行通过）。
- [x] **远程 CI**：2026-12-14 推送 `main`（`3af2771`）后，GitHub Actions `CI` 全绿（lint、typecheck、unit、build）。

### S0-05 独立审查残余（2026-12-11）

- 独立审查无 P0。以下不阻塞 S0-05，但需在后续任务处理：
  - [x] **P1 端点面**：M4-04 已改为认证端点白名单，仅开放注册/登录/登出/读取会话，其余默认端点服务端 403。
  - **P2 种子原子性**：创建管理员后，角色更新与会话清理是两次独立写入；极端崩溃可能留下未使用的 Session。当前种子进程会丢弃令牌，风险低；M4-06 部署前复核。
  - **P2 种子环境守卫**：开发 seed 没有生产库守卫（测试 seed 有）；生产种子按 M4-06 流程人工执行，不提前加限制。
  - **P2 测试库识别**：守卫以 `neon.branch_id` 作为正向标识，但连接串本身不含分支名；仍需人工从 `test` 分支复制 Branch ID。
  - **P2 已登录 403 集成测试**：`/update-user` 的 hook 决策已有单元测试；带会话的 HTTP 403 测试待 M2 受保护路由就绪后补。

## M2-01 注册/登录/登出

- [x] 注册表单实现确认密码、昵称/邮箱/密码字段级中文提示，并映射服务端 400/422 错误。（2026-12-20 复核：`components/auth/register-form.tsx` 与 `app/(auth)/actions.ts` 已实现，E2E 覆盖见 `tests/e2e/auth.spec.ts`）
- [x] 注册成功后自动登录的 UI 流程（服务端已返回会话）。（2026-12-20 复核：注册成功自动登录并跳转，E2E 已覆盖）
- [x] 邮箱 trim 与服务端校验已由 auth hook 提供；表单仍需即时反馈。（2026-12-20 复核：`lib/auth-validation.ts` 与表单错误展示已覆盖）
- [x] 保持 MVP 不做资料编辑：`/update-user` 已在服务端禁用，前端不要提供入口。（2026-12-20 复核：认证端点白名单与安全 E2E 已覆盖，无前端入口）

## M2-02 受保护路由与会话

- [x] 使用 `requireUser`/`requireAdmin` 接入购物车、结算、我的订单等受保护页面，并记录登录返回地址。（2026-12-20 复核：`app/(store)/cart`、`checkout`、`orders` 等已接入 `requireUser`，`next` 参数安全校验见 `lib/redirect.ts`）
- [x] 增加守卫的集成负向测试：匿名跳转 `/login`、普通用户访问管理区回首页、管理员放行、过期会话回登录。（2026-12-20 复核：E2E 见 `tests/e2e/protected-routes.spec.ts`、`tests/e2e/admin-access.spec.ts` 与过期会话集成测试）

## M4-04 安全加固

- [x] **`/get-session` 返回 `session.token`**：已在 auth route handler 的 HTTP 响应中裁剪 `session.token`（服务端 `auth.api.getSession` 不变），`auth.spec.ts` 断言响应不含 token。
- [x] **Better Auth 端点面盘点**：已改为白名单，仅 `/sign-up/email`、`/sign-in/email`、`/sign-out`、`/get-session`；其他账号端点 E2E 验证返回 403/404。
- [x] 安全响应头与 HSTS：`next.config.ts` 已配置 `X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`、HSTS，关闭 `X-Powered-By`。
- [ ] **CSP（P1）**：按任务/PRD 暂缓；引入时需评估 Next.js 内联脚本（nonce/hash）与 `next/image`。（2026-12-20 复核：P1 功能，本次范围外）
- [ ] **npm audit**：`effect` 间接 ReDoS（Prisma CLI 配置路径）仍为 3 个 high；随 Prisma 补丁升级处理，不要用 `--force` 降级到 Prisma 6；CI 已加信息性 `npm audit --audit-level=high || true` 步骤。（2026-12-20 复核：上游补丁依赖，保留）
- [ ] 登录限流/暴力破解按 PRD 属 P1；生产默认限流保持，不提前实现锁定/验证码。（2026-12-20 复核：P1 功能，保留）
- [ ] 登录/注册 Server Action 直接调用 `auth.api`，不经过 Better Auth `/api/auth/*` HTTP 路由的默认限流中间件；如需生产限流，应在 Action 层实现或改为经 handler 调用，按 P1 评估。（2026-12-20 复核：P1 功能，保留）
- [x] HTTPS 实际传输与 HSTS 生效需在 M4-06 公网部署后复核。（2026-12-20 复核：M4-06 已在 Vercel Production 验证 HTTPS、安全响应头与 Secure Cookie）

## M4-05 性能与图片优化

- [ ] 会话查询目前每次请求访问数据库；如后续出现性能问题，再评估 `cookieCache`，不要提前引入复杂缓存。

## M4-06 部署上线

- [x] 生产 `BETTER_AUTH_URL` 必须为 `https://`（M4-04 已在 Vercel 生产环境对非 https 显式报错，并依据 https 启用 `useSecureCookies`）；2026-12-18 已在 Vercel Production 配置为公网 https 域名并复核 `__Secure-better-auth.session_token` 带 Secure/HttpOnly/SameSite=Lax。
- [ ] Vercel Preview 的动态域名通过 `BETTER_AUTH_TRUSTED_ORIGINS` 配置（M4-04 已支持逗号分隔合法 origin），部署时补充环境变量，否则预览环境认证 POST 会被 403。
- [x] 将 `SEED_ADMIN_EMAIL` 从 `.env.example` 的示例地址改为真实管理员邮箱；该地址不是密钥，但示例域名不适合生产。（生产 `.env.production.local` 已使用非示例域名；`.env.example` 保留占位示例。）
- [ ] 决定管理员 `emailVerified` 策略；当前关闭邮箱验证，管理员为 `false`，未来启用验证需迁移为已验证。
- [x] 在 Vercel 环境变量中配置轮换后的 `BETTER_AUTH_SECRET` 与 `SEED_ADMIN_PASSWORD`，绝不提交到 Git。（2026-12-18 已配置并重新部署；本地生产种子使用合规凭据，未入库。）

## M5-01 管理员角色与后台骨架

- [x] 管理员页面与 Server Action 必须调用 `requireAdmin`，并增加未登录/USER/ADMIN 三态集成测试。（M5-01~10 全部后台页面首行 `requireAdmin()`；E2E 覆盖匿名/普通用户访问全部后台路由被拒、真实 Server Action 请求越权重放被拒，见 `docs/M5-ACCEPTANCE.md`）
- [ ] 审计日志（P1）不记录完整地址/手机号；按 PRD 实现。

## 其他 / 后续整理

- [ ] 种子脚本并发：两个 seed 同时运行时，后一个会因唯一冲突失败（失败关闭，不会提权）；如需并发运行，增加重试与明确提示。
- [ ] GitHub Actions 已固定到提交 SHA（checkout / setup-node）；后续升级需手动更新 SHA，或引入 Dependabot 自动更新。
- [ ] `shadcn`、`cn` 被 shadcn CLI 写入运行时依赖，属依赖整理项，非安全问题。
- [ ] `docs/TASKS.md` 末尾多余空行；该文档属确认文档，修改需单独批准。
- [ ] `next-env.d.ts` 被 `.gitignore` 忽略；Next 官方通常建议入库，当前会重建，无功能影响，评估是否调整。
- [x] 引入 `zod` 作为直接依赖（M3-01 经用户批准添加 `zod@4.6.7`，结算收货表单使用 Zod schema）；M1 筛选与认证表单仍为手写纯函数，后续可按需统一迁移。

## M1 代码审查遗留（待后续验收处理）

- [x] `lib/filters.ts` 价格档位不连续：`<5900 / 5900~5999 / >=6000` 与标称（≤59 / 60~99 / ≥100）之间在 5901~5999 分存在空洞，需统一边界并补边界测试（e.g. ¥59.50）。（2026-12-20 已修复：`<6000 / 6000~9999 / ≥10000` 连续无空洞，标签为“60 元以下 / 60~99 元 / ≥100 元”；`tests/unit/filters.test.ts` 覆盖 ¥59.50 与全部边界）
- [x] `prisma/seed.ts` upsert 的 `update` 覆盖 stock/price/description/isActive/isFeatured，重复 seed 会重置库存与上下架状态；需把可变字段移出 update 或提供显式重置路径。（2026-12-20 已修复：`buildSeedProductUpsert` 的 `update` 为空对象，只创建缺失商品；`tests/integration/seed-products.test.ts` 验证重复 upsert 保留管理员/订单修改的字段）
- [x] 筛选表单清空后非受控输入可能保留未提交的勾选/输入（`key` 未变化时），需显式 reset 或改受控。（M1-07 已通过 `ClearFiltersLink` 显式 `form.reset()` 修复并补 E2E）
- [x] 产区筛选依赖 `ORIGINS` 固定四项，后台新增其他产区后无法筛选；需动态派生选项或约束后台产区输入。（2026-12-20 已修复：`collectOriginOptions` 从当前上架商品派生产区，移除固定 `ORIGINS`；单元测试与 `tests/e2e-catalog/admin-product-form.spec.ts` 用后台新增产区“巴拿马”验证筛选）
- [x] 首页精选按 `createdAt asc` 取前 4，新设为精选的商品可能永远无法展示；需调整排序/规则。（2026-12-20 已修复：改为 `updatedAt desc, slug asc`；catalog E2E 验证新设精选商品出现在首页；库存变动也会刷新 `updatedAt` 的权衡已记录）
- [x] `q` 先 trim 再按 UTF-16 截断可能留下尾部空格或切断代理对；建议先截断再 trim 并按码点截断。（2026-12-20 已修复：按 Unicode 码点截断并去除截断后尾部空格；`tests/unit/filters.test.ts` 覆盖 emoji 代理对与尾部空格）
- [x] 商品列表未按 ARCHITECTURE §7.1 使用 Zod 与 Prisma `where` 组合（手写解析 + 内存过滤），需批准更新架构说明或引入依赖对齐。（2026-12-20 经用户批准更新 `docs/ARCHITECTURE.md` §7.1，记录当前纯函数过滤实现与规模理由）
- [x] 详情页占位说明用 `aria-describedby` 关联禁用按钮，键盘/读屏不可达；需改为可聚焦容器或可见关联文本。（2026-12-20 复核：当前 `AddToCartForm` 售罄时直接展示禁用的“售罄”按钮与数量选择，不再使用不可达的 `aria-describedby` 占位说明）
- [ ] E2E 依赖 dev 数据库精确数量（12 款、24 个数量选项等），需隔离到受守卫测试分支和/或改为结构性断言。（2026-12-20 复核：E2E 隔离/清理不在本次缺陷修复范围，保留）
- [ ] M2-01~M2-04 E2E 会在开发库创建 `e2e-m201-*` ~ `e2e-m205-*` / `e2e-m301-*` / `e2e-m303-*` ~ `e2e-m306-*` / `e2e-m402-*` ~ `e2e-m404-*` 测试用户与购物车项（每次运行唯一邮箱），需随 E2E 隔离到测试分支或增加清理机制。M2-04 的 `cart-page.spec.ts` 为构造库存不足/售罄/角标 99+ 边界，直接通过 Neon HTTP 执行参数化 SQL 写入并清理当前测试用户的购物车项，不修改商品数据。M3-03/M3-04/M3-06 的 `order.spec.ts` / `order-success.spec.ts` / `m3-flow.spec.ts` 会短暂修改 `yunnan-lincang-washed` / `colombia-cauca-washed` / `guatemala-huehuetenango-honey` / `ethiopia-harar-natural` / `colombia-huila-washed` / `guatemala-antigua-washed` 库存并在 `finally` 恢复、删除测试订单与购物车项；待 E2E 隔离到测试分支后移除这些生产开发库副作用。
- [ ] Playwright 默认 16 workers 本地并行访问 Neon dev 库时偶发 WebSocket 网络错误（页面报错/动作卡住）；M2-05 已将认证注册/登录跳转断言等待放宽到 15 秒，`--workers=2` 全量 57 用例稳定通过；待 E2E 隔离到测试分支后复测更高并发。
- [x] `lib/seed-products.ts` 哥伦比亚 娜玲珑 日晒描述错字“带到一点香草般的甜美尾韵”应改为“带出/带有”。（2026-12-20 已改为“带出一点”；注意已有数据库行不会被 seed 重写，可通过后台编辑修正）

## M3 代码审查遗留

- [x] `lib/order-operations.ts` 在事务内先读取商品快照再条件扣减；M5 允许管理员编辑价格时，若与下单并发，订单可能使用扣减前读取的旧价格。M5 前评估在扣减后重读商品或使用 `UPDATE ... RETURNING` 原子获取快照/价格。（2026-12-20 已修复：事务内使用参数化 `UPDATE ... RETURNING` 原子扣减并返回权威快照；`tests/integration/order.test.ts` 新增并发改价用例验证订单使用扣减时最新价格）
- [ ] `Order.idempotencyKey` 目前是全局唯一约束（UUID 生成，碰撞概率极低），跨用户误撞时返回通用冲突；如需多租户语义可在后续迁移为 `(userId, idempotencyKey)` 复合唯一。（2026-12-20 复核：需要 schema 迁移，不在本次范围，保留现状）
- [ ] `formatOrderNo` 当日序号超过 9999 时输出 5 位序号（保持唯一）；如业务要求严格 4 位需明确溢出策略（拒绝或扩位）。（2026-12-20 复核：当前 5 位输出保持唯一，作为已记录设计决策保留）

## M3-04 后续衔接

- [x] 下单成功页“查看订单”已由 M3-05 直接链接到 `/orders/[orderId]` 订单详情。

## M4-01 遗留

- [x] 移动端触控尺寸已覆盖导航、筛选、加购、购物车与结算主按钮；对话框取消/确认等次级按钮仍使用默认高度，M4-03 无障碍基础阶段统一审计。（2026-12-20 已修复：`AlertDialogAction` / `AlertDialogCancel` 默认 `h-11 sm:h-9`，移动端 ≥44px）
- [ ] 移动端筛选面板在提交/清除后按新 URL 重新挂载并默认收起；若用户反馈不便，可评估保留展开状态（需客户端状态同步 URL）。

## M4-02 遗留

- [ ] 路由级 `loading.tsx` 目前为通用骨架；M4-05 性能优化阶段可按页面（商品列表/详情/订单）提供更贴近版式的骨架或 Suspense 分区。

## M4-03 遗留

- [ ] 路由级 loading 边界放在 `(home)` / `products/(list)` / `orders/(list)` / `cart` / `checkout` 等不含 `notFound()` 的段；后续新增带 404 的详情路由时不要把 loading 放在其上层，避免流式响应把 404 变成 HTTP 200。
- [ ] axe 弹窗扫描需等待开/关动画完成（测试中等待 300ms）；后续如引入更多动画模态框可在测试里改用 `reducedMotion` 模拟或等待 `element.getAnimations()`。

## M4-05 后续优化

- [ ] 若商品规模明显增长，评估为商品列表排序补充 `Product (isActive, createdAt, slug)` 索引（当前 12 款商品且内存筛选，无需新增迁移）；当前 `isActive+roast/origin/priceCents` 索引已存在并由集成测试验证。
- [ ] 中文 Web 字体已改为系统 CJK 字体栈以消除 2MB+ 字体加载；若未来品牌需要自定义中文字体，应先评估按需子集化/仅首屏字符子集方案再引入。
- [ ] 首页移动端 Lighthouse 性能 94（LCP 约 3.0s，接近 3 秒目标值）；如后续引入新组件需继续保持字体/首屏图片预算。

## M4-07 遗留

- [ ] 浏览器矩阵目前覆盖 Playwright 的 Chromium/Firefox/WebKit 引擎与 Pixel 7/iPhone 13 设备模拟；未在真实 Edge、macOS Safari、iOS/Android 真机手工复测，上线宣传前可补一次真机点检。
- [ ] E2E 用例默认在 dev 分支创建 `e2e-*` 测试账号且不自动清理；后续可为 E2E 增加统一清理钩子或独立测试分支。（2026-12-20 复核：E2E 清理/测试分支隔离不在本次范围，保留）
- [x] M5 实现真实商品编辑/下架后，用后台操作补一条 AC-22 快照不变回归测试。（M5-03 集成/目录 E2E 验证编辑不影响历史订单快照；M5-04 集成/E2E 验证下架后历史订单快照不变）
- [ ] Linux 上运行 WebKit 矩阵项目需要系统依赖（Ubuntu 26.04：`libevent-2.1-7t64 libavif16 libmanette-0.2-0`），可在 README/CI 文档中补充。

## M5-01 遗留

- [x] 后台写操作越权 E2E 已在 M5-03 补齐：捕获管理员表单真实 Server Action 请求（去除管理员 Cookie）后在匿名与普通用户上下文重放，确认服务端返回无权限提示且无数据库写入。

## 2026-12-20 修复批次说明

已修复：商品筛选价格边界/关键词截断/动态产区、首页精选排序、种子 upsert 不覆盖可变字段与描述错字、下单事务快照竞态、弹窗按钮触控高度、已登录 `update-user` 403 测试；同步更新 `docs/ARCHITECTURE.md` §7.1（纯函数筛选实现）。其余未勾选项为 P1 功能、需 schema 迁移/依赖/部署环境决策或 E2E 测试分支隔离事项，本次未改动。
