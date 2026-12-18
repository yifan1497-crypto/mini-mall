# Mini Mall 部署上线清单

> 对应任务：M4-06。生产环境为 **Vercel Hobby + Neon Free**，目标月成本 **$0**（不含可选自定义域名）。
> 原则：生产数据库只执行 `prisma migrate deploy` 与幂等种子脚本，绝不运行 `migrate dev` / `migrate reset`。

## 1. 环境划分

| 环境 | 应用 | Neon 分支 | 用途 |
|---|---|---|---|
| 本地开发 | `next dev` | `dev` | 日常开发与调试 |
| 自动化测试 | Vitest / Playwright | `test` | 集成测试（受守卫，禁止指向 dev/prod） |
| 预览（可选） | Vercel Preview | `dev` | PR 预览；`BETTER_AUTH_TRUSTED_ORIGINS` 加入预览域名 |
| 生产 | Vercel Production（GitHub `main`） | `main` | 公网作品集 |

## 2. 生产环境变量（Vercel Production）

| 变量 | 说明 |
|---|---|
| `DATABASE_URL` | Neon `main` 分支连接池连接串（运行时使用，主机含 `-pooler`） |
| `DATABASE_URL_UNPOOLED` | Neon `main` 分支直连连接串（迁移/CLI 使用；Vercel 运行时可不依赖它） |
| `BETTER_AUTH_SECRET` | 至少 32 字节随机密钥（可用 `openssl rand -base64 32` 生成；绝不能使用示例占位符） |
| `BETTER_AUTH_URL` | 公网地址，必须以 `https://` 开头（例如 `https://mini-mall.vercel.app`）；**M4-04 起 Vercel 生产环境若为 http 会直接报错** |
| `BETTER_AUTH_TRUSTED_ORIGINS` | 可选，逗号分隔的合法 http/https origin（例如 Preview 域名）；生产只放可信 https origin |
| `SEED_ADMIN_EMAIL` | 种子管理员邮箱（非示例域名地址） |
| `SEED_ADMIN_PASSWORD` | 种子管理员强密码；不要提交到 Git，也不要复用其他网站密码 |

不使用的变量：`BLOB_READ_WRITE_TOKEN`（P1 上传功能，暂不启用）。不要在任何 `NEXT_PUBLIC_*` 变量中放密钥。

## 3. GitHub 与 Vercel 部署步骤

1. 确认 `main` 分支已推送最新代码到 GitHub（`yifan1497-crypto/mini-mall`）。
2. 在 Vercel 控制台 **Add New → Project** 导入该仓库；Framework 自动识别 Next.js。
3. Node.js 版本使用项目 `.nvmrc`（22）与 `package.json` `engines`（`>=22.12.0`）；Vercel 项目设置确认 Node 22。
4. 在 Project Settings → Environment Variables 配置上表的 Production 变量（建议同时对 Preview 配置 `dev` 分支变量与 `BETTER_AUTH_TRUSTED_ORIGINS`）。
5. 部署策略：Git push 到 `main` 自动触发生产构建；**不在 Vercel 构建命令中运行数据库迁移/种子**（避免预览部署误改生产库）。
6. 首次部署拿到公网域名后，将 `BETTER_AUTH_URL` 设为最终 `https://` 域名并重新部署（自定义域名可选，绑定后同样更新 `BETTER_AUTH_URL`）。
7. 验证：`https://<domain>` 可访问且证书有效；浏览器响应头含 `Strict-Transport-Security`、`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`Referrer-Policy`、`Permissions-Policy`；会话 Cookie 带 `Secure`、`HttpOnly`、`SameSite=Lax`。

## 4. 生产数据库：迁移与首次种子

> 高风险操作。仅使用 Neon `main` 分支连接串，先确认目标不是 `dev`/`test` 分支。

1. 在项目根目录创建 **Git 忽略** 的 `.env.production.local`（权限 600），写入生产变量（至少 `DATABASE_URL`、`DATABASE_URL_UNPOOLED`、`BETTER_AUTH_SECRET`、`BETTER_AUTH_URL`、`SEED_ADMIN_EMAIL`、`SEED_ADMIN_PASSWORD`）：

   ```bash
   chmod 600 .env.production.local
   ```

2. 复核数据库目标（只读）：连接生产库后确认 `current_database()` 与 `current_setting('neon.branch_id')`，并确认分支与本地 `.env.local`（dev）及 `.env.test.local`（test）不同；不要打印连接串或密钥。

3. 在导出了生产变量的 shell 中执行（进程环境变量优先于 `.env.local`）：

   ```bash
   set -a
   . ./.env.production.local
   set +a
   npx prisma migrate deploy
   npx prisma migrate status
   npm run db:seed
   ```

   - `migrate deploy` 只应用已有迁移，不改写迁移历史；
   - `db:seed` 幂等写入 12 款商品，并以“默认拒绝”策略创建管理员（已存在且凭据匹配则跳过，绝不自动提权或重置已有账号密码）；
   - 不要运行 `prisma migrate dev`、`prisma migrate reset` 或任何清库命令。

4. 首次种子后核对：商品 12 条且均 `isActive=true`（含 1 条库存 0 的演示售罄商品）、管理员 1 个且 `role="ADMIN"`、订单与购物车为空；如失败只做精确修复，不重置生产库。

## 5. 上线冒烟清单

从无痕窗口（匿名访客 + 全新注册账号）对公网 URL 依次验证：

- [ ] 首页品牌区、4 款精选、商品列表入口正常；360/768/1024 宽度无横向滚动。
- [ ] `/products` 展示 12 款商品；搜索（名称/产区/风味）、烘焙度/产区多选、价格单选与“清除全部筛选”正常；无结果有提示。
- [ ] 售罄商品（哥伦比亚 娜玲珑 日晒）详情按钮禁用显示“售罄”；其他商品数量上限为 `min(库存, 99)`。
- [ ] 未登录点击加购跳转登录并记录 `next`，登录后回到商品页且不自动加购。
- [ ] 注册 → 自动登录 → 刷新保持 → 登出后受保护页面跳转登录。
- [ ] 加购/改数量/删除/清空（二次确认）与购物车角标正常；空购物车有“去逛逛”。
- [ ] 结算页字段校验（姓名/手机 11 位/地址）、模拟支付确认弹窗金额、取消无副作用、确认支付创建订单。
- [ ] 下单成功页展示订单号/快照/金额/收货信息/“待发货”；刷新与浏览器后退不重复下单。
- [ ] 我的订单列表倒序、详情快照与金额正确；他人订单 URL 返回 404；无取消入口。
- [ ] 响应头与 HTTPS/安全 Cookie 正确；页面与网络响应不包含密钥；控制台无非预期阻断错误。
- [ ] 数据库核对：订单 1 条（冒烟账号）、库存按购买数量扣减、购物车清空。

冒烟清理（经确认后执行）：按冒烟使用的唯一邮箱精确删除该用户的订单/购物车/会话/账号记录，并按订单项回补本次冒烟扣减的商品库存；不得影响其他生产数据。

## 6. 成本与免费额度

| 服务 | 计划 | 免费额度（参考） | 备注 |
|---|---|---|---|
| Vercel | Hobby | 100GB 传输/月、100 万次函数调用、4 CPU 小时、100 次部署/天 | **仅限非商业个人项目**；商业用途需升级 Pro |
| Neon | Free | 1GB 存储、100 CU 小时/月、5GB 出站/月、5 分钟无活动挂起并自动唤醒 | 10 个分支；约 6 小时恢复窗口与 1 个手动快照；首次访问可能有轻微唤醒延迟 |
| 自定义域名 | 可选 | — | 约 $10/年；不购买可使用 `*.vercel.app` + 自动 HTTPS |

目标月成本：**$0/月**（不含自定义域名）。升级触发条件：数据库超 1GB、月传输超 100GB、需要商业使用或更高计算/分支数。

## 7. 监控、回滚与故障处理

- **监控**：Vercel Runtime Logs + Neon Metrics；MVP 不引入 Sentry 等额外服务；日志不记录完整地址/手机号。
- **回滚**：Vercel 控制台可将 Production 一键回滚到上一个健康部署；数据库迁移只向前应用，紧急修复优先用新迁移，不手改生产表结构。
- **备份**：Neon Free 约 6 小时恢复窗口 + 1 个手动快照；演示数据不可视为长期持久，重要数据先导出。
- **常见问题**：
  - 认证 POST 403：检查 `BETTER_AUTH_URL` 是否为实际公网 `https://` 域名，Preview 域名是否加入 `BETTER_AUTH_TRUSTED_ORIGINS`；
  - 登录后立即掉线：确认生产使用 HTTPS 且 `BETTER_AUTH_URL` 为 https（否则 Secure Cookie 失效）；
  - 首次访问慢：Neon 自动唤醒的正常延迟；
  - 部署构建失败：检查 Node 22、环境变量缺失（构建阶段不需要真实数据库连接，但需要 `BETTER_AUTH_SECRET` 满足长度/非占位符）。
