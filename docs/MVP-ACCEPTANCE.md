# Mini Mall MVP 验收记录（AC-01 ~ AC-32）

> 验收日期：2026-12-18
> 对应文档：`docs/PRD.md` v1.1、`docs/TASKS.md` M4-07
> 公网地址：`https://mini-mall-siis.vercel.app/`
> 环境：Node 22.24.0；本地 E2E 使用 Neon `dev` 分支，集成测试使用受守卫的 Neon `test` 分支；生产为 Neon `main` 分支（Vercel Production）。

## 1. 验证汇总

| 检查项 | 命令 | 结果 |
|---|---|---|
| Lint | `npm run lint` | ✅ 通过 |
| 类型检查 | `npm run typecheck` | ✅ 通过 |
| 单元测试 | `npm test` | ✅ 15 files / 118 tests |
| 集成测试（test 分支） | `npm run test:integration` | ✅ 5 files / 29 tests |
| 生产构建 | `npm run build` | ✅ 通过 |
| Chromium E2E | `npm run test:e2e` | ✅ 92 passed |
| 浏览器矩阵 | `npm run test:e2e:matrix` | ✅ 5 projects passed（Chromium 桌面 / Firefox 桌面 / WebKit 桌面 / Pixel 7 / iPhone 13） |
| 公网只读复测 | `curl`（2026-12-18） | ✅ 页面状态码、响应头、错误登录、12 款商品、未登录跳转均正常 |

补充说明：

- 公网只读复测覆盖：`/`、`/products`、`/products/ethiopia-yirgacheffe-washed`、`/about`、`/privacy` 返回 200；未知路径返回 404；HSTS、`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy` 生效且无 `X-Powered-By`；错误登录返回 401 统一提示；`/products` 展示 12 款商品；未登录访问 `/orders` 服务端返回跳转 `/login?next=%2Forders`。
- 公网完整下单闭环由 M4-06 无痕浏览器冒烟验证并已清理冒烟数据（见 `docs/PROGRESS.md` M4-06 条目）；M4-07 按用户选择只做公网只读复测，不写入生产库。
- 本地 dev 分支 E2E 产生的 `e2e-*` 测试账号、会话与购物车项已精确清理，保留 1 个种子管理员与 12 款种子商品，订单为 0。

## 2. AC 逐条验收清单

| AC | 验收内容 | 主要证据 | 结论 |
|---|---|---|---|
| AC-01 | 首页品牌区、3~4 款精选、列表入口与跳转 | `tests/e2e/home.spec.ts`、`tests/e2e/m1-flow.spec.ts` | ✅ 通过 |
| AC-02 | 12 款商品展示图/名称/产区/烘焙度/风味/价格/库存状态，售罄文案 | `tests/e2e/products.spec.ts`、`tests/unit/seed-products.test.ts` | ✅ 通过 |
| AC-03 | 关键词搜索名称/产区/风味，忽略大小写与首尾空格，无结果提示 | `tests/e2e/filters.spec.ts`、`tests/unit/filters.test.ts` | ✅ 通过 |
| AC-04 | 烘焙度/产区多选、价格单选，组内或、跨组且，清除恢复 | `tests/e2e/filters.spec.ts`、`tests/unit/filters.test.ts` | ✅ 通过 |
| AC-05 | 详情属性完整；库存 0 禁用并显示售罄；数量不超库存 | `tests/e2e/product-detail.spec.ts`、`tests/unit/stock.test.ts` | ✅ 通过 |
| AC-06 | 合法注册成功并自动登录；邮箱大小写归一；重复邮箱拒绝 | `tests/e2e/auth.spec.ts`、`tests/integration/auth.test.ts` | ✅ 通过 |
| AC-07 | 注册字段级校验（邮箱/密码长度/二次确认/昵称长度） | `tests/e2e/auth.spec.ts`、`tests/unit/auth-validation.test.ts` | ✅ 通过 |
| AC-08 | 登录成功、错误统一提示、刷新保持、登出后受保护页跳转 | `tests/e2e/auth.spec.ts`、`tests/integration/auth.test.ts` | ✅ 通过 |
| AC-09 | 会话过期后需重新登录且返回地址正确 | `tests/e2e/mvp-acceptance.spec.ts`（AC-09）、`tests/integration/auth.test.ts`、`tests/unit/redirect.test.ts` | ✅ 通过 |
| AC-10 | 未登录加购引导登录，登录后回原页且不自动加购 | `tests/e2e/cart-actions.spec.ts`、`tests/e2e/m2-flow.spec.ts` | ✅ 通过 |
| AC-11 | 重复加购合并，上限 min(库存,99)，金额计算正确 | `tests/e2e/cart-actions.spec.ts`、`tests/unit/cart.test.ts`、`tests/integration/cart.test.ts` | ✅ 通过 |
| AC-12 | 库存变化时提示并阻止结算，调整或删除后恢复 | `tests/e2e/cart-page.spec.ts`、`tests/integration/cart.test.ts` | ✅ 通过 |
| AC-13 | 删除单件、清空二次确认、空购物车“去逛逛” | `tests/e2e/cart-page.spec.ts` | ✅ 通过 |
| AC-14 | 同账号跨设备购物车一致 | `tests/e2e/cart-actions.spec.ts`、`tests/integration/cart.test.ts` | ✅ 通过 |
| AC-15 | 未登录或空购物车不能结算并正确跳转/提示 | `tests/e2e/checkout.spec.ts`、`tests/e2e/protected-routes.spec.ts` | ✅ 通过 |
| AC-16 | 姓名/手机/地址校验，错误定位到字段 | `tests/e2e/checkout.spec.ts`、`tests/unit/checkout-validation.test.ts` | ✅ 通过 |
| AC-17 | 取消模拟支付不生成订单、不扣库存、购物车不变 | `tests/e2e/checkout.spec.ts` | ✅ 通过 |
| AC-18 | 支付成功生成唯一订单（待发货）、扣库存、清购物车、成功页订单号 | `tests/e2e/order.spec.ts`、`tests/e2e/m3-flow.spec.ts`、`tests/integration/order.test.ts` | ✅ 通过 |
| AC-19 | 重复点击/刷新/后退不重复下单或扣库存 | `tests/e2e/order-success.spec.ts`、`tests/e2e/order.spec.ts`、`tests/integration/order.test.ts` | ✅ 通过 |
| AC-20 | 库存不足不创建订单、无部分扣减，返回购物车指出问题商品 | `tests/e2e/order.spec.ts`、`tests/integration/order.test.ts` | ✅ 通过 |
| AC-21 | 订单列表按时间倒序，详情含快照/收货信息/金额/状态 | `tests/e2e/orders.spec.ts`、`tests/integration/order-query.test.ts` | ✅ 通过 |
| AC-22 | 商品编辑或下架后历史订单快照与金额不变 | `tests/e2e/mvp-acceptance.spec.ts`（AC-22）、`tests/e2e/matrix/mvp-matrix.spec.ts` | ✅ 通过（以数据库改价/下架模拟 M5 操作，M5 提供真实后台后复核） |
| AC-23 | 直接访问他人订单被拒且不泄露信息 | `tests/e2e/orders.spec.ts`、`tests/e2e/order-success.spec.ts`、`tests/integration/order-query.test.ts` | ✅ 通过 |
| AC-24 | 顾客端没有取消入口，订单状态固定“待发货” | `tests/e2e/m3-flow.spec.ts`、`tests/e2e/orders.spec.ts`、`tests/e2e/mvp-acceptance.spec.ts` | ✅ 通过 |
| AC-25 | 不存明文密码，界面/接口不返回密码 | `tests/integration/auth.test.ts`、`tests/e2e/security.spec.ts` | ✅ 通过 |
| AC-26 | 昵称/地址脚本载荷按纯文本显示且不执行 | `tests/e2e/security.spec.ts` | ✅ 通过 |
| AC-27 | 公网 HTTPS、安全响应头、前端不含敏感配置 | `tests/e2e/security.spec.ts`、M4-04 安全审查、M4-06/M4-07 公网只读检查 | ✅ 通过 |
| AC-28 | 360/768/1024/1440 无横向滚动，主流程可完成 | `tests/e2e/responsive.spec.ts`、各页面宽度用例、`tests/e2e/matrix/mvp-matrix.spec.ts` | ✅ 通过 |
| AC-29 | 最近两大版本 Chrome/Edge/Firefox/Safari、iOS Safari、Android Chrome 可完成主流程 | `playwright.matrix.config.ts`、`tests/e2e/matrix/mvp-matrix.spec.ts`（Chromium 桌面、Firefox、WebKit 桌面、Pixel 7、iPhone 13 五项目全绿） | ✅ 通过（Playwright 引擎/设备模拟；详见残余风险） |
| AC-30 | 表单可见标签、图片 alt、键盘可操作、焦点可见、对比度达标 | `tests/e2e/a11y.spec.ts`、`tests/unit/contrast.test.ts` | ✅ 通过 |
| AC-31 | 404、空购物车、空订单、搜索无结果、加载/错误状态、Toast 完整 | `tests/e2e/static-pages.spec.ts`、`tests/e2e/cart-page.spec.ts`、`tests/e2e/orders.spec.ts`、`tests/e2e/filters.spec.ts`、`tests/e2e/status-feedback.spec.ts` | ✅ 通过 |
| AC-32 | 公网链接可访问，访客可浏览、注册用户可完成下单全流程 | M4-06 无痕公网完整冒烟记录 + M4-07 公网只读复测 | ✅ 通过 |

## 3. 残余风险与说明

- **AC-29 真实设备/Edge**：浏览器矩阵在 Linux 上运行 Playwright 的 Chromium、Firefox、WebKit 引擎及 Pixel 7 / iPhone 13 设备模拟；未安装 Microsoft Edge 通道，也未在真实 macOS Safari、iPhone 或 Android 真机上手工复测。WebKit/Chromium 与 Edge/移动浏览器内核一致，风险低；如需上线宣传可在真机上补一次主流程点检。
- **AC-22 后台编辑**：M5 尚未实现后台编辑/下架功能，本次通过数据库更新模拟并验证订单详情仍读订单快照；M5-04 完成后应补一条经由后台操作的回归验证。
- **公网完整下单**：M4-07 仅做只读公网复测，未在生产库创建新订单；完整下单证据来自 M4-06 的无痕冒烟记录。
- **E2E 测试数据**：现有 E2E 用例默认会在 dev 分支创建 `e2e-*` 测试用户且不自动删除（本次已由人工精确清理）。后续可考虑增加测试清理钩子（见 `docs/BACKLOG.md`）。
- **流式重定向**：`/orders` 等受保护页在未登录时响应体包含 `NEXT_REDIRECT` 并以 HTTP 200 流式返回，浏览器正常跳转；这是为保留 404 状态码而设置的 loading 边界行为。
- **依赖告警**：`npm audit` 仍有 Prisma CLI 间接依赖 `effect` 的 ReDoS 公告（运行时不受影响），沿用 M4-04 的信息性 CI 处理。
