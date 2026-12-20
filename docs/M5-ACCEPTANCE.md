# Mini Mall M5 后台管理验收记录（AAC-01 ~ AAC-10）

> 验收日期：2026-12-20
> 对应文档：`docs/PRD.md` v1.1 §14（AAC-01~10）、`docs/TASKS.md` M5-10
> 验收范围：M5-01 ~ M5-09 后台管理扩展模块
> 环境：Node 22.24.0；默认 E2E 使用 Neon `dev` 分支，集成测试使用受守卫的 Neon `test` 分支；本地开发服务器 `http://localhost:3000`。
> 说明：M5 功能尚未部署到公网，本次验收在本地执行。

## 1. 验证汇总

| 检查项 | 命令 | 结果 |
|---|---|---|
| Lint | `npm run lint` | ✅ 通过 |
| 类型检查 | `npm run typecheck` | ✅ 通过 |
| 单元测试 | `npm test` | ✅ 19 files / 168 tests |
| 集成测试（test 分支） | `npm run test:integration` | ✅ 11 files / 55 tests |
| 生产构建 | `npm run build` | ✅ 通过 |
| 默认 E2E（含后台与 axe） | `npm run test:e2e` | ✅ 112 passed |
| 商品目录 E2E（含商品增改删/上下架） | `npm run test:e2e:catalog` | ✅ 5 passed |

补充说明：

- 本任务新增 [tests/e2e/a11y-admin.spec.ts](e2e/a11y-admin.spec.ts)（后台看板、商品列表、新增/编辑商品、订单列表/详情、用户列表与取消订单确认弹窗 axe WCAG 2.1 A/AA 扫描）与 [tests/e2e/m5-acceptance.spec.ts](e2e/m5-acceptance.spec.ts)（全部后台路由匿名/普通用户拦截、取消确认不生效、768/1024/1440 无横向溢出）。
- axe 首次扫描发现 `/admin/orders` 的“查看订单”链接 `aria-label` 与可见文字不一致（`label-content-name-mismatch`），已修正订单列表可见文字为“查看订单”并将用户列表链接可访问名称调整为包含可见文字“查看订单”，复跑 axe 无违规。
- 未新增数据库迁移与依赖；M5 期间所有写操作均通过已守卫的 Server Action 完成，测试数据由用例 `finally` 清理。

## 2. AAC 逐条验收清单

| AAC | 验收内容 | 主要证据 | 结论 |
|---|---|---|---|
| AAC-01 权限隔离 | 普通用户看不到后台入口；直接访问后台页面或操作被服务端拒绝 | `tests/e2e/admin-access.spec.ts`（匿名跳转登录、普通用户菜单无入口/直访重定向首页、管理员可访问）；`tests/e2e/m5-acceptance.spec.ts`（7 个后台路由匿名与普通用户全部被拒）；`tests/e2e-catalog/admin-product-form.spec.ts`、`tests/e2e-catalog/admin-product-status.spec.ts`、`tests/e2e/admin-order-status.spec.ts`、`tests/e2e/admin-order-cancel.spec.ts`（管理员真实 Server Action 请求去除 Cookie 后在匿名与普通用户上下文重放均返回“无权限执行该操作”且不写库）；`tests/unit/auth-guards.test.ts` | ✅ 通过 |
| AAC-02 商品新增 | 管理员可创建商品，必填/价格/库存校验生效；上架后顾客端可见 | `tests/unit/admin-product-form.test.ts`（字段边界、元→分、图片 URL）；`tests/integration/admin-products.test.ts`（创建、重复 slug 拒绝、更新）；`tests/e2e-catalog/admin-product-form.spec.ts`（空/非法表单不写库、合法创建后商城列表/详情可见、编辑同步、重复 slug 被拒） | ✅ 通过 |
| AAC-03 商品下架 | 下架后顾客列表/搜索/详情消失；购物车标记不可购买；历史订单不变 | `tests/e2e-catalog/admin-product-status.spec.ts`（二次确认、取消不生效；下架后列表/搜索/详情 404、购物车不可购买、结算跳转提示、历史订单快照不变；重新上架恢复）；`tests/integration/admin-products.test.ts`（商城查询不可见、购物车 `INACTIVE`、下单失败不扣库存不删购物车、快照不变） | ✅ 通过 |
| AAC-04 商品删除 | 有订单只能下架；无订单可删除并二次确认；外键兜底 | `tests/e2e-catalog/admin-product-status.spec.ts`（删除取消不生效、确认删除并级联清理购物车项；有历史订单删除按钮禁用并提示）；`tests/integration/admin-products.test.ts`（有订单删除被拒、直接删除触发外键 `P2003`、无订单删除级联、空/不存在 id） | ✅ 通过 |
| AAC-05 订单状态 | 管理员可筛选/查看订单并推进状态；顾客端状态同步 | `tests/e2e/admin-orders.spec.ts`（列表字段、订单号/邮箱搜索、状态/日期筛选、URL 持久化、分页、详情与 404、PII 权限）；`tests/e2e/admin-order-status.spec.ts`（确认/取消、待发货→已发货→已完成、顾客端列表与详情同步、终态无按钮、篡改跳级被拒、越权重放被拒）；`tests/integration/admin-orders.test.ts`、`tests/integration/admin-order-status.test.ts` | ✅ 通过 |
| AAC-06 订单取消 | 仅待发货可取消；取消后库存只回补一次，状态变为已取消 | `tests/e2e/admin-order-cancel.spec.ts`（二次确认、取消不生效、确认后状态已取消且库存 7→10、顾客端同步、已发货无取消入口、越权重放被拒、管理员重复取消不再回补）；`tests/integration/admin-order-cancel.test.ts`（多商品按数量回补、并发仅一次成功、重复/已发货/已完成/已取消不可取消、快照不变） | ✅ 通过 |
| AAC-07 用户只读 | 用户列表可查看与搜索，不能编辑；不显示密码 | `tests/e2e/admin-users.spec.ts`（昵称/邮箱/注册时间/订单数/累计消费、搜索/重置/分页/跳转订单筛选、行内仅“查看订单”链接、无编辑/禁用/删除/改角色入口、匿名与普通用户访问被拒且不泄露 PII）；`tests/integration/admin-users.test.ts`（字段集合无 password/accounts/sessions、消费不含已取消、搜索大小写不敏感）；代码审查 `lib/user-queries.ts` 显式 `select` | ✅ 通过 |
| AAC-08 看板一致 | 看板数字与订单/商品数据一致；已取消不计入销售额 | `tests/integration/admin-dashboard.test.ts`（基线差值验证非取消订单数/模拟销售额/待发货/低库存边界 5、0、6；仅取消订单不改变指标；与数据库逐项统计完全一致）；`tests/e2e/admin-dashboard.spec.ts`（四张卡片、金额格式、口径说明、响应式、匿名/普通用户被拒）；`tests/e2e/m5-acceptance.spec.ts`（后台路由权限与宽度） | ✅ 通过 |
| AAC-09 后台可用性 | 桌面端可完成全部后台操作；平板基本可用 | `tests/e2e/m5-acceptance.spec.ts`（7 个后台关键路由在 768/1024/1440 无横向溢出且标题可见）；`tests/e2e/admin-dashboard.spec.ts`、`tests/e2e/admin-products.spec.ts`（768/1024/1440 宽度断言）；各后台功能 E2E 在桌面视口完成创建/编辑/上下架/删除/状态流转/取消/搜索/分页/用户查看/看板查看 | ✅ 通过 |
| AAC-10 操作确认 | 删除、下架、取消订单等变更操作均有二次确认，误触不会直接生效 | 商品：`tests/e2e-catalog/admin-product-status.spec.ts`（下架/上架/删除取消均不写库）；订单状态：`tests/e2e/admin-order-status.spec.ts`（发货/完成取消不生效）；取消订单：`tests/e2e/admin-order-cancel.spec.ts`（取消二次确认）；`tests/e2e/m5-acceptance.spec.ts`（上架、发货、取消订单取消后数据库不变） | ✅ 通过 |

## 3. AAC-01 ~ AAC-10 人工复验步骤（可直接在本地浏览器执行）

> 本记录以自动化浏览器操作（Playwright）+ 数据库断言完成核对；下表步骤供人工随时复验。

| AAC | 人工复验步骤 | 预期结果 |
|---|---|---|
| AAC-01 | 普通用户登录后查看右上角菜单；直接访问 `/admin`、`/admin/products`、`/admin/orders`、`/admin/users`；匿名窗口重复访问 | 普通用户菜单无“后台管理”；直访被重定向首页；匿名跳转登录 |
| AAC-02 | 管理员访问 `/admin/products/new`，先提交空表单，再填写合法商品并勾选上架保存；打开 `/products` 与详情页 | 空表单出现字段错误不写库；合法商品保存后在顾客端可见 |
| AAC-03 | 在商品列表下架刚创建的商品并确认；查看顾客列表/搜索/详情，使用含该商品的购物车访问 `/cart` 与 `/checkout` | 顾客端不可见（详情 404）；购物车提示已下架不可购买；结算被阻止；历史订单详情不变 |
| AAC-04 | 对无订单商品点删除→取消→再确认删除；对有历史订单商品查看删除按钮 | 取消不删除；确认后商品消失；有订单时删除按钮禁用并提示仅可下架 |
| AAC-05 | 管理员在 `/admin/orders` 按邮箱搜索、按状态/日期筛选并打开详情；依次“标记为已发货”“标记为已完成”；顾客端打开 `/orders` 与详情 | 列表筛选与分页正确；状态逐步推进；顾客端同步显示新状态；终态无操作按钮 |
| AAC-06 | 新建待发货订单（或已有），记录商品库存；管理员取消订单→先取消确认→再确认取消；刷新顾客端订单 | 取消确认不生效；确认后状态“已取消”，库存按订单项增加一次；重复请求不再增加 |
| AAC-07 | 管理员访问 `/admin/users`，按昵称/邮箱搜索并点击“查看订单” | 展示昵称/邮箱/注册时间/订单数/累计消费（不含已取消）；页面无编辑/禁用/删除/改密码入口；跳转到该用户订单筛选 |
| AAC-08 | 记录 `/admin` 四张卡片数值，分别创建/取消一笔订单并刷新看板 | 累计订单数与模拟销售额不计已取消订单；待发货数与低库存数（库存 ≤5）与订单/商品页一致 |
| AAC-09 | 将浏览器宽度切换为 768、1024、1440，依次访问后台看板/商品/订单/用户页面并执行主要操作 | 页面无横向滚动溢出；操作可正常完成 |
| AAC-10 | 对商品上架/下架、删除、订单发货/完成、取消订单分别点击变更按钮后在确认弹窗选择“取消” | 数据不发生变化；仅在点击确认按钮后生效 |

## 4. 残余风险与说明

- **人工验收方式**：本次未单独进行人工截图/录像验收，AAC-01~10 通过自动化浏览器 E2E、集成测试、代码审查与数据库断言核对；上述人工步骤可用于随时复验。
- **看板全局数值 E2E**：默认 E2E 并行运行时其他用例会临时创建/删除订单与商品，因此 E2E 只校验卡片渲染、格式、口径说明与权限；看板聚合口径与数据库一致性由串行集成测试（`tests/integration/admin-dashboard.test.ts`）严格验证。
- **口径说明**：看板“累计订单数/模拟销售额”按 PRD §14.6 排除已取消订单；用户列表“订单数”为全部订单数量，“累计消费”不含已取消订单（页面已标注）；低库存统计全部商品（含已下架）。
- **未实现 / P1**：管理员操作审计日志（`AuditLog`，PRD §14.7 P1）、今日订单/今日销售额、图表与导出、用户编辑/禁用/删除、退款/退货。
- **部署**：M5 后台尚未部署到公网；上线前需提交代码并部署到 Vercel（本阶段无 schema 迁移变更）。
- **测试数据**：大多数 M5 E2E 在 `finally` 中清理临时用户/商品/订单；`npm run test:e2e` 并行访问 Neon dev 时偶发既有无障碍/响应式用例超时（重跑通过）。
