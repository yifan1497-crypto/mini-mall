# Mini Mall 技术架构

> 版本：1.0
> 日期：2026-12-11
> 对应需求：`docs/PRD.md` v1.1
> 状态：已确认（2026-12-11）。本文件为后续开发的技术依据。

## 1. 结论摘要

| 层次 | 选型 | 版本 / 服务 | 选择理由 |
|---|---|---|---|
| 语言 | TypeScript | 5.x | 类型安全，AI 辅助与生态最成熟 |
| 框架 | Next.js | 16.4.x（至少 16.4.1） | 前后端一体，Server Components + Server Actions，Vercel 免费部署 |
| UI 运行时 | React | 19.3.x | Next.js 16 配套版本 |
| 样式 | Tailwind CSS | 4.x | 快速实现“简约高级”视觉，无需额外 CSS 体系 |
| 组件 | shadcn/ui（Radix） | CLI 4.x | 复制到项目内、可改、可访问性好；Radix 版本资料更成熟 |
| 图标 / 提示 | lucide-react / sonner | 最新稳定 | 轻量、与 shadcn 配套 |
| 认证 | Better Auth | 1.x | 新项目官方推荐，内置邮箱密码、会话、密码哈希 |
| ORM | Prisma | 7.x | 对初学者最友好：声明式 schema、迁移、Studio |
| 数据库 | Neon PostgreSQL | Free | 免费、自动唤醒、支持分支，适合作品集 |
| 测试 | Vitest + Playwright + axe | 最新稳定 | 单元、集成、端到端和基础无障碍 |
| 部署 | Vercel Hobby | Free | 自动 HTTPS、Git 部署、$0 |
| 包管理 / Node | npm + Node.js | Node 22.12+ | Prisma 7 与 Neon 驱动的运行要求 |
| CI | GitHub Actions | — | lint、类型检查、单测、构建 |

**目标成本**：$0/月（不含可选自定义域名）。**目标可用性**：公网链接随时可打开；Neon 5 分钟无活动会挂起，但会自动唤醒，首次查询可能有轻微延迟。

## 2. 为什么是这套方案

### 2.1 与备选方案对比

| 方案 | 优点 | 不选的原因 |
|---|---|---|
| Django 5.2 LTS + PostgreSQL | 内置认证、权限、后台、CSRF，代码量最少 | 稳定公网部署约 $5/月；Render 免费档休眠约 1 分钟，且免费 Postgres 30 天过期；你选择了 $0 优先 |
| Laravel 13 + Filament 5 | 后台管理非常成熟，开发效率高 | 需要额外学 PHP，和 JavaScript 生态分离 |
| Next.js + Supabase | 认证、数据库、存储一体化 | Supabase 免费项目 7 天不活跃会暂停，不适合长期挂在作品集里 |
| SvelteKit / Remix | 代码更简洁，服务端模型清晰 | 生态、教程和 AI 辅助资料明显少于 Next.js，初学排错成本更高 |
| 自托管 VPS | 完全可控、成本约 $4~6/月 | 需要自己维护 Linux、HTTPS、备份和安全补丁，运维成本最高 |

### 2.2 为什么选 Next.js 而不是 Django

- 你的部署预算选择是“完全免费”。Vercel Hobby + Neon Free 是目前最省心的 $0 全栈组合。
- 你希望学习完整的全栈流程；Next.js 覆盖页面、表单、服务端逻辑、数据库、认证、部署，一门 TypeScript 贯穿前后端。
- M5 后台需要自定义商品、订单、用户和看板界面；Next.js 可以直接复用前台组件，学习“自建后台”的完整过程。
- 代价是 App Router 的概念比 Django 多。应对方式：默认使用 Server Components，只在小交互处引入客户端组件；认证交给 Better Auth；不引入多余的状态管理库。

### 2.3 关键取舍

| 取舍 | 决定 | 原因 |
|---|---|---|
| 认证 | Better Auth，不自研 | 自研会话和密码哈希的安全风险高；Better Auth 是 2026 年新项目推荐方案 |
| ORM | Prisma，不用 Drizzle | 初学者更易上手；schema、迁移、Studio 齐全。代价是 Prisma 7 的 Neon 适配器配置略多 |
| 数据访问 | Server Components 直查 + Server Actions 写入 | 不额外建 REST/GraphQL 层，减少样板代码 |
| 管理后台 | 自建 `/admin` | Next.js 没有内置后台；M5 的学习目标就是权限与数据管理 |
| 金额 | 整数“分”存储 | 避免 JavaScript 浮点误差 |
| 订单历史 | 保存商品快照 | 商品改价或下架不影响历史订单 |
| 幂等 | 结算幂等键 + 唯一约束 | 防止重复点击、刷新、后退造成重复订单 |
| 图片 | MVP 本地图片；M5 使用图片 URL / 内置素材 | 避免文件上传和对象存储的额外复杂度；上传列为 P1 |
| 缓存 | 不做复杂缓存 / ISR | 商品只有 12 个，动态渲染足够快；减少“缓存不更新”的坑 |

## 3. 系统架构

```mermaid
flowchart LR
  U[浏览器] -->|HTTPS| V[Vercel Edge / CDN]
  V --> N[Next.js 16 App Router]
  N -->|Server Components 读取| P[Prisma 7]
  N -->|Server Actions 写入| P
  N -->|/api/auth/*| A[Better Auth]
  A --> P
  P --> DB[(Neon PostgreSQL)]
  N --> IMG[public/images 本地商品图]
  N -.->|P1 商品图上传| B[(Vercel Blob)]
```

**架构要点**

- 单体应用，没有独立后端服务、没有消息队列、没有 Redis。
- 读取在 Server Components 中完成；写入通过 Server Actions 完成；认证接口由 Better Auth 挂载在 `/api/auth/[...all]`。
- 所有写操作在 Server Action 内部再次鉴权和校验，不依赖前端隐藏按钮。
- 商品图在 MVP/M5 阶段使用本地素材或外部 URL；真正的文件上传列 P1。
- 未来若迁出 Vercel/Neon，数据层集中在 Prisma 和 `lib/storage.ts` 中，替换成本可控。

## 4. 技术栈细节与兼容性

### 4.1 Next.js 16

- 使用 **App Router**，不使用 Pages Router。
- 默认使用 Server Components；只有需要状态、事件、浏览器 API 时才加 `'use client'`。
- 写操作使用 **Server Actions**；每个 action 内部必须重新校验登录状态、角色和输入。
- 不依赖 `middleware.ts`；Next.js 16 已将其改名为 `proxy.ts`。本项目把鉴权放在页面、布局和 Server Action 中，避免代理层“只查 cookie 不验签”的假安全。
- 注意 Next.js 16 的异步 API：`cookies()`、`headers()`、`searchParams` 都需要 `await`。
- 使用 Turbopack 构建；不引入自定义 Webpack 配置。
- 安全版本：至少 16.4.1；建议安装 16.4.4 或更高补丁。

### 4.2 Better Auth

- 自托管在 Next.js 内，数据表存放在 Neon PostgreSQL。
- 启用邮箱密码；关闭邮箱验证（PRD 明确 MVP 不做）。
- 会话有效期 7 天；使用数据库会话。
- 用户表使用 Better Auth 默认字段，`name` 作为昵称；通过 `additionalFields` 增加 `role`：
  - 角色使用**字符串** `"USER" | "ADMIN"`，默认 `"USER"`。
  - `input: false`，普通注册不能自行设置角色。
  - 不使用 Prisma 枚举作为 Better Auth 附加字段，避免已知的类型兼容问题。
- 客户端使用 `inferAdditionalFields` 让 session 类型包含 `role`。
- `nextCookies()` 必须是插件数组的最后一项。
- 设置 `trustedOrigins`（生产域名 + 本地开发地址），配合 Better Auth 的来源校验；Server Actions 本身也要求同源 POST。
- 登录失败统一映射为“邮箱或密码错误”，不暴露邮箱是否存在。
- 管理员账号由种子脚本创建，不开放管理员注册。

### 4.3 Prisma 7 + Neon

- 安装并锁定 `prisma@7`、`@prisma/client@7`、`@prisma/adapter-neon@7`；不要使用 `latest` 标签，避免被 Prisma 8 预发布版影响。
- Prisma 7 使用驱动适配器，不再携带 Rust 查询引擎：
  - 运行时使用 Neon 连接池连接串 `DATABASE_URL`（主机名含 `-pooler`）。
  - CLI（迁移、Studio）使用直连串 `DATABASE_URL_UNPOOLED`。
- 使用 `prisma.config.ts` 读取 `.env.local` / `.env`，把 CLI 的数据源指向 `DATABASE_URL_UNPOOLED`。
- `schema.prisma` 使用 `provider = "prisma-client"` 并指定生成目录（例如 `src/generated/prisma`）；应用从生成目录导入 `PrismaClient`。
- 运行时客户端通过 `PrismaNeon` 适配器创建，并做开发环境单例，避免热更新产生大量连接。
- Node.js 必须为 20.19+ / 22.12+ / 24+；本项目统一 Node 22.12+。
- 迁移流程：本地 `prisma migrate dev`；生产部署前用直连串执行 `prisma migrate deploy`。不在 Vercel 构建阶段自动迁移，避免预览部署误改生产库。

### 4.4 Tailwind CSS 4 + shadcn/ui

- Tailwind 4 使用 CSS-first 配置，不再需要 `tailwind.config.ts`；设计令牌写在 `app/globals.css` 的 `@theme` 中。
- shadcn CLI 当前默认使用 Base UI；本项目显式选择 **Radix 版本**（`-b radix`），因为教程、示例和 AI 辅助资料更成熟，稳定优先。
- 只引入实际使用的组件：Button、Input、Label、Textarea、Select、Checkbox、RadioGroup、Card、Badge、AlertDialog、Dialog、Table、DropdownMenu、Sonner。
- 不引入第二套 CSS 框架或组件库。

### 4.5 其他库

| 用途 | 选型 | 说明 |
|---|---|---|
| 校验 | Zod 4.x | 服务端为准；同一 schema 可用于客户端提示 |
| 表单 | 原生表单 + Server Actions + `useActionState` | 不引入 React Hook Form，减少依赖和客户端状态 |
| 金额格式化 | 原生 `Intl.NumberFormat` | 人民币、两位小数 |
| 日期 | 原生 `Intl.DateTimeFormat` / `Date` | MVP 不需要日期库 |
| 图标 | lucide-react | 与 shadcn 配套 |
| 提示 | sonner | 加购、删除、下单反馈 |
| 测试 | Vitest、Playwright、@axe-core/playwright | 单元、E2E、无障碍 |

### 4.6 免费额度与兼容性检查

| 服务 | 免费额度 | 对本项目的影响 |
|---|---|---|
| Vercel Hobby | 100GB 传输 / 月、100 万次函数调用、4 CPU 小时、100 次部署/天 | 足够 12 个商品的演示；**仅限非商业个人项目** |
| Neon Free | 1GB 存储、100 CU 小时/月、5GB 出站/月、5 分钟后挂起、10 个分支 | 足够演示；首次访问可能有轻微唤醒延迟 |
| Vercel Blob（P1） | 1GB 存储 | 只有将来做图片上传才需要 |
| 自定义域名 | 可选，约 $10/年 | 不买也能用 `*.vercel.app` + HTTPS |

**兼容性结论**

- Next.js 16 + Better Auth：兼容；使用 `nextCookies()`，不使用旧版 middleware 写法。
- Next.js 16 + Prisma 7 + Neon：兼容；必须使用 Neon 驱动适配器和两个连接串。
- Tailwind 4 + shadcn Radix：兼容；显式选择 Radix 变体。
- Node 22.12+：满足 Prisma 7 和 Neon 驱动要求。
- 所有组件均为 TypeScript；`strict` 模式开启。

## 5. 目录结构

```text
mini-mall/
├─ app/
│  ├─ (store)/                 # 商城前台布局
│  │  ├─ layout.tsx            # 导航、页脚、购物车角标
│  │  ├─ page.tsx              # 首页
│  │  ├─ products/             # 列表 + 搜索筛选
│  │  ├─ products/[slug]/      # 商品详情
│  │  ├─ cart/                 # 购物车 + actions
│  │  ├─ checkout/             # 结算 + actions
│  │  └─ orders/               # 我的订单、订单详情、成功页
│  ├─ (auth)/                  # 登录、注册（独立布局）
│  ├─ admin/                   # M5 后台
│  │  ├─ layout.tsx            # 管理员守卫 + 侧边栏
│  │  ├─ page.tsx              # 看板
│  │  ├─ products/             # 商品管理
│  │  ├─ orders/               # 订单管理
│  │  └─ users/                # 只读用户列表
│  ├─ api/auth/[...all]/       # Better Auth 路由
│  ├─ about/  privacy/         # 静态页
│  ├─ not-found.tsx  error.tsx  global-error.tsx
│  └─ globals.css
├─ components/
│  ├─ ui/                      # shadcn 组件
│  ├─ store/                   # 商品卡片、筛选、购物车控件
│  ├─ admin/                   # 后台表格、表单、确认按钮
│  └─ forms/                   # 可复用字段与错误提示
├─ lib/
│  ├─ auth.ts  auth-client.ts  # Better Auth 配置
│  ├─ auth-guards.ts           # requireUser / requireAdmin
│  ├─ db.ts                    # Prisma + Neon 适配器单例
│  ├─ money.ts                 # 分与元的转换、格式化
│  ├─ cart.ts                  # 购物车数量与库存规则
│  ├─ orders.ts                # 订单号、状态流转、快照辅助
│  ├─ filters.ts               # 搜索/筛选参数解析
│  ├─ validation/              # Zod schema
│  ├─ storage.ts               # 图片 URL 校验；P1 上传抽象
│  └─ constants.ts             # 产区、烘焙度、价格档位等
├─ prisma/
│  ├─ schema.prisma
│  ├─ seed.ts
│  └─ migrations/
├─ public/images/products/     # 12 张本地商品图（WebP）
├─ tests/
│  ├─ unit/                    # Vitest
│  ├─ integration/             # Prisma + 测试库
│  └─ e2e/                     # Playwright
├─ docs/                       # PRD、ARCHITECTURE、TASKS
├─ .env.example
├─ prisma.config.ts
├─ next.config.ts
└─ package.json
```

**职责边界**

- `app/` 只做路由、页面组合和调用 action；业务规则不写在 JSX 里。
- `lib/` 放可单测的纯逻辑与共享 schema。
- `components/` 只做展示与交互，不直接访问数据库。
- `prisma/` 只放 schema、迁移和种子脚本。

## 6. 数据模型

### 6.1 关系图

```mermaid
erDiagram
  USER ||--o{ SESSION : owns
  USER ||--o{ ACCOUNT : owns
  USER ||--o{ CART_ITEM : has
  USER ||--o{ ORDER : places
  USER ||--o{ AUDIT_LOG : "admin actions"
  PRODUCT ||--o{ CART_ITEM : "added as"
  PRODUCT ||--o{ ORDER_ITEM : "snapshot source"
  ORDER ||--|{ ORDER_ITEM : contains
```

### 6.2 表与字段

> 金额统一用整数“分”存储；展示时转换为人民币两位小数。

| 表 | 关键字段 | 约束与索引 |
|---|---|---|
| User | id、name（昵称）、email、emailVerified、image、role、createdAt、updatedAt | email 唯一；`role` 默认 `"USER"`；另加 `lower(email)` 唯一索引兜底大小写 |
| Session | Better Auth 生成：id、token、expiresAt、userId 等 | token 唯一；按 userId 索引；有效期 7 天 |
| Account | Better Auth 生成：provider、password 哈希、userId 等 | 按 userId 索引；密码哈希不得外泄 |
| Verification | Better Auth 生成 | MVP 不使用邮箱验证，表保留 |
| Product | id、slug、name、origin、process、roast、flavorTags、weightGrams、priceCents、stock、description、imageUrl、isActive、isFeatured、createdAt、updatedAt | slug 唯一；按 `isActive + roast`、`isActive + origin`、`isActive + priceCents` 建索引 |
| CartItem | id、userId、productId、quantity、createdAt、updatedAt | `(userId, productId)` 唯一；按 userId 索引 |
| Order | id、orderNo、userId、status、recipientName、recipientPhone、address、subtotalCents、shippingCents、taxCents、totalCents、paymentMethod、idempotencyKey、createdAt、updatedAt | orderNo 唯一；idempotencyKey 唯一；按 `userId + createdAt`、`status + createdAt` 索引 |
| OrderItem | id、orderId、productId、productName、productSpec、unitPriceCents、imageUrl、quantity、lineTotalCents | 按 orderId、productId 索引；productId 外键使用 `Restrict`，保护历史订单 |
| DailyOrderCounter | date（YYYYMMDD，主键）、lastSequence、updatedAt | 每个日期一行，原子递增 |
| AuditLog（P1） | id、adminId、action、targetType、targetId、summary、createdAt | 按 createdAt 索引；不记录完整地址/手机号 |

### 6.3 枚举与状态

| 枚举 | 值 | 说明 |
|---|---|---|
| Role | `"USER"`、`"ADMIN"` | 用字符串保存，兼容 Better Auth 附加字段 |
| RoastLevel | `LIGHT`、`MEDIUM`、`DARK` | 界面显示浅/中/深 |
| ProcessMethod | `WASHED`、`NATURAL`、`HONEY` | 水洗/日晒/蜜处理 |
| OrderStatus | `PENDING_SHIPMENT`、`SHIPPED`、`COMPLETED`、`CANCELLED` | MVP 只产生“待发货”；M5 增加流转 |

### 6.4 数据规则

- 商品价格 `priceCents` 必须大于 0；库存 `stock` 必须为非负整数。应用层用 Zod 校验，必要时补数据库检查约束。
- 购物车数量：1 ≤ 数量 ≤ min(库存, 99)。
- 订单创建时保存商品快照：名称、规格、单价、图片、数量、小计。
- 订单金额以创建时快照为准；商品后续改价、下架不影响历史订单。
- 删除商品：有历史订单的商品只能下架，不能物理删除；数据库外键 `Restrict` 兜底。
- 订单号：`MM` + `YYYYMMDD` + 4 位当日序号；通过 `DailyOrderCounter` 原子递增。单日超过 9999 单时返回明确错误（演示项目不会触发）。
- 邮箱：注册/登录前统一 `trim().toLowerCase()`；数据库加 `lower(email)` 唯一索引，防止大小写绕过。

## 7. 关键流程

### 7.1 浏览、搜索与筛选

1. 商品列表页读取 URL 查询参数（关键词、烘焙度、产区、价格档位）。
2. 在 `lib/filters.ts` 中解析和归一化：关键词去首尾空格、按 Unicode 码点限长 50；烘焙度与价格按白名单取值；产区选项从当前上架商品动态派生（`collectOriginOptions`），忽略未知值并去重。
3. 查询 `isActive = true` 的商品后，用纯函数 `filterProducts` 在内存中组合筛选（当前商品规模约 12 款，MVP 阶段不额外引入依赖或 raw SQL；风味标签的大小写不敏感部分匹配用纯函数实现更直接）：
   - 关键词：名称、产区、风味标签三者的“或”，大小写不敏感。
   - 烘焙度、产区：组内为“或”，跨组为“且”。
   - 价格档位：60 元以下 / 60~99 元 / ≥100 元（`< 6000 分`、`6000~9999 分`、`≥ 10000 分`），单选；整数元时对应 PRD 的 ≤59 / 60~99 / ≥100，且边界连续无空洞。
4. 只查询 `isActive = true` 的商品（与第 3 步为同一次查询）。
5. 筛选表单使用 GET 表单，条件直接体现在 URL 中；无需客户端状态，刷新和分享都能复现结果。
6. 无结果时展示空状态与“清除全部筛选”。
7. 若未来商品数量增长或需要数据库分页/排序，再评估改为 Zod 参数解析 + Prisma `where`/raw SQL 下推。（2026-12-20 经用户批准更新本节，以反映当前实现。）

### 7.2 加入购物车

1. Server Action 先校验登录；未登录返回引导登录的结果。
2. 校验商品存在、已上架、库存大于 0。
3. 读取当前购物车数量，与本次数量合并，并按 min(库存, 99) 截断。
4. 用 `upsert` 写入 `(userId, productId)` 唯一的购物车项。
5. `revalidatePath` 刷新购物车页面和布局角标。
6. 页面向用户显示明确反馈（成功、已按库存上限调整、售罄等）。

### 7.3 结算与模拟支付

1. 结算页要求已登录且购物车非空；否则提示并跳转。
2. 页面展示商品摘要、总价（包邮、无税）和收货表单。
3. 服务端生成一次性 `idempotencyKey`，作为隐藏字段随表单提交。
4. 用户点击“提交订单”后，弹出模拟支付确认（金额 + 确认/取消）：
   - 取消：不产生任何写操作。
   - 确认：提交 Server Action。
5. Server Action 再次校验表单与库存；成功后进入下单成功页。
6. 支付方式是“模拟支付”，不收集任何支付卡信息。

### 7.4 订单创建事务（核心）

1. 校验登录、收货字段和 `idempotencyKey`。
2. 若同一用户已存在该幂等键的订单，直接返回已有订单（不重复创建）。
3. 开启数据库事务。
4. 读取购物车项及其商品；购物车为空则中止。
5. 按商品 ID 排序，固定加锁顺序，降低死锁概率。
6. 对每个商品执行**条件扣减**：仅当 `isActive = true` 且 `stock >= 购买数量` 时扣减库存。
7. 任一扣减影响行数为 0，立即抛错并回滚，返回“库存不足”及问题商品。
8. 原子递增当日订单计数器，生成唯一订单号。
9. 创建订单和订单项快照，金额按当前商品价格计算。
10. 删除该用户的购物车项。
11. 提交事务。
12. 刷新相关页面并跳转到下单成功页。
13. 唯一键冲突（并发重复提交）时，读取并返回已存在的订单。

**一致性保证**

- 条件扣减保证库存不会被扣成负数，也不会超卖。
- 多商品订单要么全部成功，要么全部回滚，不产生部分订单。
- 幂等键 + 唯一约束保证重复点击、刷新、后退最多生成一个订单。
- 订单与库存扣减在同一事务中，满足 PRD 的“同成败”要求。

### 7.5 订单查询与越权防护

- “我的订单”和订单详情只查询 `userId = 当前用户` 的订单。
- 订单不存在或不属于当前用户时统一返回 404，不泄露订单是否存在。
- 下单成功页同样校验归属；刷新页面安全，不会重复下单。
- 管理员订单详情走 `/admin/orders`，必须通过 `requireAdmin`。

### 7.6 后台管理（M5）

**访问控制**

- `/admin` 布局调用 `requireAdmin`；每个后台 Server Action 内部再次校验。
- 普通用户看不到入口，也无法通过直接输入 URL 或构造请求获得管理数据。
- 种子脚本预置 1 个管理员；不开放管理员注册。

**商品管理**

- 列表：搜索、按上下架/烘焙度筛选、每页 20 条。
- 新增/编辑：复用 Zod schema；价格按元输入、转成分存储；库存非负；主图使用内置素材或 URL。
- 下架：顾客端列表、搜索、详情不再出现；购物车标记不可购买；结算条件扣减会失败；历史订单不变。
- 删除：有订单的商品拒绝删除，只能下架；无订单商品可删除并二次确认。
- 库存调整：直接设置新库存，不得为负。

**订单管理**

- 列表：按订单号/顾客邮箱搜索，按状态/日期筛选，每页 20 条，时间倒序。
- 状态流转：待发货 → 已发货 → 已完成；只允许前进一步，不允许跳级或回退。
- 取消：仅“待发货”可取消；条件更新订单状态成功后，在同一事务内按订单项回补库存；状态变为“已取消”。
- 取消操作天然幂等：只有第一次状态更新会成功，库存只回补一次。
- 顾客端同步看到状态变化；不涉及退款。

**用户管理（只读）**

- 列表展示昵称、邮箱、注册时间、订单数、累计消费（不含已取消）。
- 支持邮箱/昵称搜索，每页 20 条。
- 不提供编辑、禁用、改角色、删除；不查询密码/账号凭据字段。
- 可跳转到该用户的订单筛选结果。

**数据看板**

- 卡片：累计订单数、累计销售额（不含已取消）、待发货数、低库存商品数（库存 ≤ 5）；今日数据为可选。
- 通过聚合查询计算；数字与订单、商品数据一致。

## 8. 安全设计

| 风险 | 措施 | 对应验收 |
|---|---|---|
| 密码泄露 | Better Auth 安全哈希；数据库不存明文；任何界面不显示密码 | AC-25 |
| 会话劫持 | HttpOnly、Secure（生产）、SameSite 会话 Cookie；7 天过期；登出立即失效 | AC-08/09 |
| CSRF | Better Auth `trustedOrigins` + 来源校验；Server Actions 同源 POST | AC-27 |
| XSS | React 默认转义；禁止 `dangerouslySetInnerHTML`；图片 URL 校验；禁止 SVG 上传 | AC-26 |
| SQL 注入 | Prisma 参数化查询，不拼接 SQL | AC-26 |
| 越权（IDOR） | 所有购物车、订单查询按 userId 过滤；后台 action 校验角色；不依赖前端隐藏 | AC-23、AAC-01 |
| 开放重定向 | 登录后的 `next` 参数只允许以单个 `/` 开头的站内路径 | AC-08 |
| 账号枚举 | 登录失败统一提示“邮箱或密码错误” | AC-08 |
| PII 泄露 | 地址/手机号只存在数据库和订单页；不放入 URL、不写日志；后台仅管理员可见 | 10.4 |
| 敏感配置 | 全部走环境变量；密钥不使用 `NEXT_PUBLIC_` 前缀；`.env.local` 不入库 | AC-27 |
| 上传风险（P1） | 限制 MIME 与大小、随机文件名、禁止 SVG；服务端校验 | — |
| 暴力登录 | MVP 不做锁定/验证码（PRD 明确排除）；P1 可启用 Better Auth 限流或 Vercel WAF | — |
| 传输安全 | Vercel 自动 HTTPS；生产强制安全 Cookie；可加 HSTS | AC-27 |
| 安全响应头 | `X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`；CSP 作为 P1 | AC-27 |
| 依赖漏洞 | CI 执行 `npm audit`（信息性）；定期升级补丁版本 | — |

**执行原则**

- 每个 Server Action 的第一行是鉴权，第二行是输入校验，然后才是业务逻辑。
- 页面层的守卫只改善体验，不能替代 action 内的鉴权。
- 错误信息对用户友好，但不返回堆栈、SQL 或内部路径。

## 9. 部署架构

### 9.1 环境划分

| 环境 | 应用 | 数据库 | 用途 |
|---|---|---|---|
| 本地开发 | `next dev` | Neon `dev` 分支 | 日常开发、调试 |
| 自动化测试 | Vitest / Playwright | Neon `test` 分支 | 集成与 E2E；禁止指向生产 |
| 预览 | Vercel Preview | Neon `dev` 分支 | 每个 PR 的预览链接 |
| 生产 | Vercel Production | Neon `main` 分支 | 公网作品集 |

Neon Free 提供 10 个分支，足够 `main` / `dev` / `test` 三个环境。

### 9.2 环境变量

| 变量 | 用途 | 是否敏感 |
|---|---|---|
| `DATABASE_URL` | Neon 连接池地址，运行时使用 | 是 |
| `DATABASE_URL_UNPOOLED` | Neon 直连地址，迁移/Studio 使用 | 是 |
| `BETTER_AUTH_SECRET` | 会话签名密钥，至少 32 字节随机值 | 是 |
| `BETTER_AUTH_URL` | 应用公网地址（本地为 `http://localhost:3000`） | 否 |
| `SEED_ADMIN_EMAIL` | 种子管理员邮箱 | 是 |
| `SEED_ADMIN_PASSWORD` | 种子管理员密码 | 是 |
| `BLOB_READ_WRITE_TOKEN` | P1 图片上传时使用 | 是 |

`.env.example` 只放占位符；真实值放在 `.env.local` 和 Vercel 环境变量中。

### 9.3 迁移与种子

- 本地：`npx prisma migrate dev`。
- 生产：部署前用 `DATABASE_URL_UNPOOLED` 指向生产库执行 `npx prisma migrate deploy`；不在 Vercel 构建命令中自动迁移。
- 种子：`npm run db:seed`；按 slug / email 做幂等 upsert；管理员账号从环境变量读取。
- 首次上线顺序：创建 Neon 库 → 执行迁移 → 执行种子 → 部署 Vercel → 冒烟测试。
- 演示数据重置：本地可 `prisma migrate reset`；生产使用单独的种子脚本，不随意清库。

### 9.4 CI/CD

- GitHub Actions：
  - `npm ci`
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`（单元测试）
  - `npm run build`（连接 CI 测试库）
- E2E 可在本地或手动触发；需要测试库凭据的 workflow 使用 GitHub Secrets。
- Vercel 连接 GitHub 主分支，自动构建和部署；生产环境变量单独配置。

### 9.5 备份、监控与成本

- Neon Free 提供约 6 小时恢复窗口和 1 个手动快照；演示项目应定期导出数据。
- 监控使用 Vercel 运行日志和 Neon 指标；MVP 不引入 Sentry 等额外服务。
- 成本：Vercel $0 + Neon $0 = **$0/月**；可选域名约 $10/年。
- 升级触发条件：数据库超过 1GB、月传输超过 100GB、需要商业使用（Vercel Pro）、需要更高计算/更多分支。

## 10. 测试策略

### 10.1 单元测试（Vitest）

- 金额转换与格式化。
- 购物车数量合并、库存上限、售罄判断。
- 搜索/筛选参数解析与“或/且”组合。
- 订单号格式化、状态流转合法性。
- Zod 表单 schema。
- 纯函数不依赖数据库，运行快。

### 10.2 集成测试（Vitest + Prisma）

使用 Neon `test` 分支，测试前清空并重新种子数据；必须用环境变量守卫，拒绝连接生产库。重点覆盖：

- 购物车唯一约束、合并、库存上限。
- 订单创建成功：订单、订单项、库存扣减、购物车清空、快照正确。
- 并发购买最后一件：仅一个成功，库存不为负。
- 重复幂等键：只生成一个订单。
- 订单号唯一。
- 管理员取消订单：库存只回补一次。
- 越权查询：用户 A 查不到用户 B 的订单。

### 10.3 端到端测试（Playwright）

覆盖 PRD 的核心验收：

- 首页、列表、搜索、筛选、详情、空状态。
- 注册、登录、登出、受保护页面跳转。
- 加购、改数量、删除、库存变化提示。
- 结算表单校验、支付取消、支付成功、重复提交、库存不足。
- 订单列表/详情、越权访问被拒绝。
- M5：普通用户访问后台被拒绝；商品增删改/上下架；订单状态/取消；用户只读；看板数字。
- 360 / 768 / 1024 宽度冒烟；关键页 axe 无障碍扫描。

### 10.4 手工验收

- 按 PRD 的 AC-01~AC-32、AAC-01~AAC-10 逐条勾选。
- 浏览器矩阵：Chrome、Edge、Firefox、Safari 最近两个大版本；iOS Safari、Android Chrome。
- 安全类条目通过代码审查、数据检查和手工越权测试验证。

## 11. 风险与应对

| 风险 | 影响 | 应对 |
|---|---|---|
| App Router 概念多，初学易卡 | 进度慢、易误用客户端组件 | 默认 Server Component；只在小交互用客户端；每阶段先跑通再优化 |
| Prisma 7 配置与旧教程不同 | 初始化卡住 | 严格按 Prisma 7 + Neon 官方文档；S0 阶段单独设检查点；锁定 @7 |
| Better Auth 自定义角色字段 | session 类型或权限判断出错 | 用字符串字段 + `input: false` + `inferAdditionalFields`；S0 阶段验证 |
| shadcn 默认 Base UI 与旧资料不一致 | 组件用法困惑 | 显式使用 Radix 变体，固定 CLI 版本 |
| Vercel Hobby 禁止商业使用 | 不能用于真实销售 | 本项目是学习/作品集；商业化时升级 Pro |
| 免费额度用尽 | 功能暂停 | 压缩图片、控制流量；监控 Vercel/Neon 用量 |
| Neon 挂起后首次访问慢 | 首屏略慢 | 可接受；不做复杂保活；避免在关键流程外频繁冷启动 |
| 并发抢最后一件超卖 | 数据错误 | 条件扣减 + 事务 + 集成测试 |
| 重复提交产生多单 | 数据错误 | 幂等键 + 唯一约束 + E2E |
| 范围蔓延 | 项目延期 | PRD 的 Out of Scope 和 P1 清单；新想法先记录不插队 |
| 图片外链失效 | 页面破图 | 优先使用本地图片；URL 必须通过校验；`next/image` 兜底 |

## 12. 明确不引入的技术

- 不做独立后端 API、微服务、GraphQL、tRPC。
- 不用 Redux、Zustand、React Query、SWR；服务端渲染 + Server Actions 足够。
- 不用 Docker、Redis、消息队列、定时任务。
- 不自研认证、不存明文密码、不做第三方登录。
- 不接真实支付、不发送邮件/短信。
- 不用 CMS、不用第二套 UI 框架。
- 不做复杂缓存/ISR；商品量小，动态渲染更可预测。
- 不做完整移动端后台；M5 以桌面为主，平板基本可用。

## 13. 架构决策记录（ADR）

| 编号 | 决策 | 结论 / 代价 |
|---|---|---|
| ADR-01 | Next.js 而非 Django | $0 部署、JS 作品集；代价是概念更多 |
| ADR-02 | Better Auth 而非自研 | 安全性高；代价是依赖库版本演进 |
| ADR-03 | Prisma 而非 Drizzle | 初学者友好；代价是 Prisma 7 配置略多 |
| ADR-04 | Server Actions 而非 REST | 样板少；代价是必须记住 action 内鉴权 |
| ADR-05 | 金额用整数分 | 精度可靠；展示时需转换 |
| ADR-06 | 订单快照 | 历史稳定；订单项冗余存储 |
| ADR-07 | 幂等键 + 唯一约束 | 防重复下单；多一个字段 |
| ADR-08 | 自建后台 | 学习目标；比 Django Admin 工作量大 |
| ADR-09 | 图片 URL/素材，不做上传 | 降低复杂度；P1 再引入 Blob |
| ADR-10 | shadcn Radix 变体 | 资料稳定；暂不跟 Base UI 默认迁移 |

## 14. 参考来源

- Next.js 15 EOL / 16 升级：[safeguard.sh](https://safeguard.sh/resources/blog/nextjs-15-end-of-life-october-2026-upgrade-to-16)
- Django 5.2 LTS：[djangoproject.com](https://www.djangoproject.com/download/)
- Neon 套餐与免费额度：[neon.com/docs](https://neon.com/docs/introduction/plans.md)
- Supabase 免费项目暂停：[supabase.com/docs](https://supabase.com/docs/guides/platform/free-project-pausing)
- Vercel Hobby 限制：[vercel.com/docs](https://vercel.com/docs/plans/hobby)
- Railway 定价：[railway.com/pricing](https://railway.com/pricing)
- Render 免费档：[render.com/docs/free](https://render.com/docs/free)
- Better Auth + Next.js：[better-auth.com/docs](https://www.better-auth.com/docs/integrations/next)
- Better Auth 扩展字段：[better-auth.com/docs/concepts/database](https://better-auth.com/docs/concepts/database)
- Prisma 7 + Neon：[neon.com/docs/guides/prisma](https://neon.com/docs/guides/prisma)
- Prisma 7 PostgreSQL：[docs.prisma.io](https://docs.prisma.io/docs/orm/v7/core-concepts/supported-databases/postgresql)
- shadcn + Tailwind 4：[ui.shadcn.com](https://ui.shadcn.com/docs/installation/next)
- Prisma vs Drizzle：[bytebase.com](https://www.bytebase.com/blog/drizzle-vs-prisma/)
