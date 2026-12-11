# Mini Mall 遗留问题清单

> 来自 2026-12-11 S0-04 独立代码与安全复审。按后续任务归档；未完成前不要当作已解决。
> 任务定义见 `docs/TASKS.md`，进度见 `docs/PROGRESS.md`。

## S0-05 测试与 CI 底座

- [ ] **权限守卫负向测试**：为 `getSession`、`requireUser`、`requireAdmin` 增加 Vitest 测试（mock `next/headers`）或临时受保护路由集成测试，覆盖匿名、USER、ADMIN 三态，并验证 Server Action 内重新鉴权。
- [ ] **测试数据库守卫**：引入独立 `test` 分支连接串与启动守卫，拒绝在 `main`/生产库上运行测试；当前 `.env.local` 未配置独立测试库。
- [ ] **Node 版本统一**：本地实际 Node 26.13.1，但 `.nvmrc` 为 22、`@types/node` 为 22。CI 与本地二选一：统一到 22，或同步升级 `.nvmrc`、`@types/node` 与 engines；不要混用。
- [ ] **安装脚本门禁**：npm 11.20 提示 `prisma`、`@prisma/engines`、`esbuild` 的安装脚本未加入 `allowScripts`。需要在 CI 显式执行 `prisma generate`，验证 `npm ci` 全新安装，并由项目负责人决定 approve/deny 策略。
- [ ] **认证种子与 hook 的自动化测试**：把本次手工验证固化为 Vitest 测试，避免后续回归。

## M2-01 注册/登录/登出

- [ ] 注册表单实现确认密码、昵称/邮箱/密码字段级中文提示，并映射服务端 400/422 错误。
- [ ] 注册成功后自动登录的 UI 流程（服务端已返回会话）。
- [ ] 邮箱 trim 与服务端校验已由 auth hook 提供；表单仍需即时反馈。
- [ ] 保持 MVP 不做资料编辑：`/update-user` 已在服务端禁用，前端不要提供入口。

## M2-02 受保护路由与会话

- [ ] 使用 `requireUser`/`requireAdmin` 接入购物车、结算、我的订单等受保护页面，并记录登录返回地址。
- [ ] 增加守卫的集成负向测试：匿名跳转 `/login`、普通用户访问管理区回首页、管理员放行、过期会话回登录。

## M4-04 安全加固

- [ ] **`/get-session` 返回 `session.token`**：JSON 可被 JavaScript 读取，削弱 HttpOnly 的纵深防御。评估避免客户端调用该端点、或在自定义路由中裁剪响应；需确认 Better Auth 客户端兼容性。
- [ ] **Better Auth 端点面盘点**：确认 `change-password`、`set-password`、`list-sessions`、`revoke-session` 等默认端点是否符合 MVP 范围；需要时通过 hooks 禁用。
- [ ] **npm audit**：`effect` 间接 ReDoS（Prisma CLI 配置路径）仍为 3 个 high；随 Prisma 补丁升级处理，不要用 `--force` 降级到 Prisma 6。
- [ ] 安全响应头、CSP、HSTS 等按 M4-04 原计划实现。
- [ ] 登录限流/暴力破解按 PRD 属 P1；生产默认限流保持，不提前实现锁定/验证码。

## M4-05 性能与图片优化

- [ ] 会话查询目前每次请求访问数据库；如后续出现性能问题，再评估 `cookieCache`，不要提前引入复杂缓存。

## M4-06 部署上线

- [ ] 生产 `BETTER_AUTH_URL` 必须为 `https://`，否则 Better Auth 可能不设置 Secure/`__Secure-` Cookie；部署前增加检查或显式 `advanced.useSecureCookies: true`。
- [ ] Vercel Preview 的动态域名加入 `trustedOrigins`（如 `VERCEL_URL`/分支域名），否则预览环境认证 POST 会被 403。
- [ ] 将 `SEED_ADMIN_EMAIL` 从 `.env.example` 的示例地址改为真实管理员邮箱；该地址不是密钥，但示例域名不适合生产。
- [ ] 决定管理员 `emailVerified` 策略；当前关闭邮箱验证，管理员为 `false`，未来启用验证需迁移为已验证。
- [ ] 在 Vercel 环境变量中配置轮换后的 `BETTER_AUTH_SECRET` 与 `SEED_ADMIN_PASSWORD`，绝不提交到 Git。

## M5-01 管理员角色与后台骨架

- [ ] 管理员页面与 Server Action 必须调用 `requireAdmin`，并增加未登录/USER/ADMIN 三态集成测试。
- [ ] 审计日志（P1）不记录完整地址/手机号；按 PRD 实现。

## 其他 / 后续整理

- [ ] 种子脚本并发：两个 seed 同时运行时，后一个会因唯一冲突失败（失败关闭，不会提权）；如需并发运行，增加重试与明确提示。
- [ ] `shadcn`、`cn` 被 shadcn CLI 写入运行时依赖，属依赖整理项，非安全问题。
- [ ] `docs/TASKS.md` 末尾多余空行；该文档属确认文档，修改需单独批准。
- [ ] `next-env.d.ts` 被 `.gitignore` 忽略；Next 官方通常建议入库，当前会重建，无功能影响，评估是否调整。
