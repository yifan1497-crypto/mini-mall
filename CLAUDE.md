# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 1. Operating model

Mini Mall is a learning/portfolio e-commerce app for specialty coffee beans. The user will normally give you **one task** — usually an ID from `docs/TASKS.md` — and expects you to read the docs, plan, implement, test, fix, log progress, and teach, without step-by-step approval.

**Sources of truth (highest first)**

1. The user's current explicit instruction.
2. `docs/PRD.md` — product scope, AC/AAC acceptance criteria.
3. `docs/ARCHITECTURE.md` — stack, data model, security, deployment.
4. `docs/TASKS.md` — task order, deliverables, verification.
5. `CLAUDE.md` — working rules.
6. `README.md` / `AGENTS.md` — setup and Next.js 16 warnings.

If the user's instruction contradicts a confirmed doc, point out the conflict and confirm before proceeding. If two confirmed docs conflict, stop and ask. Do not silently choose. Do not edit `docs/PRD.md`, `docs/ARCHITECTURE.md`, or `docs/TASKS.md` without explicit approval.

**Current state:** S0-01 through S0-05 and M1-01 through M1-07 are complete. S0-05 is verified locally, against the guarded Neon `test` branch, and in remote GitHub Actions (green CI on `main`, commit `3af2771`). M1-01 adds 12 seed products (`lib/seed-products.ts`, idempotent slug upsert in `prisma/seed.ts`), 12 WebP product images in `public/images/products/`, and unit coverage. The test-DB guard requires `TEST_DATABASE_CONFIRM=test` and `TEST_DATABASE_BRANCH_ID=br-...`, then verifies `current_database()` and `current_setting('neon.branch_id')` before any DB operation. Better Auth 1.7.30 is wired up in `lib/auth.ts` / `lib/auth-client.ts` with guards and a default-deny admin seed. M1-02 implements the homepage (`app/(store)/page.tsx`) with a server-side query for featured products (`isActive && isFeatured`), brand hero, brand story, and money/roast helpers (`lib/money.ts`, `lib/constants.ts`). M1-03 adds the `/products` list page (`app/(store)/products/page.tsx`), shared `components/store/product-card.tsx`, and stock status helpers (`lib/stock.ts`: >5 有货 / 1~5 仅剩 N 件 / 0 售罄); the homepage now reuses the shared `ProductCard`. M1-04 adds URL-driven search/filtering on `/products` (`lib/filters.ts`, `components/store/product-filters.tsx`): keyword over name/origin/flavor tags (case-insensitive, trimmed, 50-char limit), multi-select roast/origin with OR within a group, single-select price range (≤59 / 60~99 / ≥100 yuan), AND across groups, clear-all link, empty state, and URL persistence. M1-05 adds the `/products/[slug]` detail page (product attributes, quantity select `1..min(stock, 99)`, disabled placeholder add-to-cart button, sold-out state, 404 for missing/inactive products, back-to-list link); M1-02's detail links now resolve, so M1-02 is complete. M1-06 adds `/about` and `/privacy` static pages (in the `(store)` group, footer links resolve), custom `app/not-found.tsx` (404 with home/products links), `app/error.tsx` error boundary (retry + home/products links), and `app/global-error.tsx`; the footer's about/privacy/mailto/copyright links were already present and are now reachable. M1-07 completes M1 acceptance: added `components/store/clear-filters-link.tsx` so "清除全部筛选" explicitly resets unsaved form inputs before navigating, plus `tests/e2e/m1-flow.spec.ts` covering the full home → list → search/filter → detail → sold-out journey; M1 AC-01~05 and 360/768/1024 smoke checks pass. M2-01 adds the `/login` and `/register` pages under `app/(auth)/` with `useActionState` forms, server-side validation helpers in `lib/auth-validation.ts` (trim/lowercase email, field-level registration errors, unified login error), Server Actions in `app/(auth)/actions.ts` (register auto-login, login, logout), a session-aware store header (`SiteHeader` + `UserMenu`, showing 我的订单/退出登录 and admin 后台管理 conditionally), and auth unit + E2E coverage including refresh persistence and server-side session invalidation on logout. M2-02 adds safe-return-url handling in `lib/redirect.ts`, passes a sanitized `next` through `requireUser(nextPath?)` and the login/register pages and Server Actions (re-validated server-side), adds `/cart`, `/checkout`, and `/orders` protected placeholder pages behind `requireUser`, and adds redirect/guard unit tests, an expired-session integration test, and protected-route E2E coverage (anonymous redirects, login/register return-to-next, logout invalidation, open-redirect attempts). M2-03 adds cart rules in `lib/cart.ts`, Prisma cart operations in `lib/cart-operations.ts` (merge/cap min(stock, 99), sold-out/inactive rejection, userId ownership, optimistic CAS retry), Server Actions in `app/(store)/cart/actions.ts` (add/update/remove/clear with `revalidatePath`), and the real `AddToCartForm` on the product detail page (anonymous add redirects to login with return-to-product next and does not auto-add). M2-04 completes the cart experience: `/cart` (`app/(store)/cart/page.tsx`) lists items with image, name, weight, unit price, quantity controls (`components/store/cart-item-controls.tsx`), delete, clear with confirmation (`components/store/clear-cart-button.tsx`), subtotal/total summary (free shipping, no tax), availability warnings (insufficient stock/sold out/inactive) that block checkout, and an empty-cart “去逛逛” state; the store layout queries `getCartItemCountForUser` and `SiteHeader` shows the total item badge (`formatCartBadgeCount`, `99+` above 99). M2-05 completes M2 acceptance: added `tests/e2e/m2-flow.spec.ts` covering the full register → logout → anonymous add-to-cart login redirect → login return without auto-add → add → quantity change → delete → empty-cart journey, and extended auth E2E navigation waits to tolerate Neon latency. M3-01 adds `lib/checkout-validation.ts` (Zod 4 shipping schema: name 2~30, 11-digit phone, address 5~200, field-level Chinese errors, trimmed values, cart notice helper), `components/store/checkout-form.tsx` + `components/ui/textarea.tsx`, and `app/(store)/checkout/actions.ts` (`validateShippingAction` checks session first, validates fields with Zod, re-checks cart non-empty/available; no order writes yet). The `/checkout` page now requires login and a non-empty, fully purchasable cart (otherwise redirects to `/cart?notice=empty|unavailable` with a notice banner on `/cart`) and shows item summary plus subtotal/shipping/tax/total; `zod@4.6.7` was approved by the user as a direct dependency. M3-02 adds the mock payment confirmation step: `validateShippingAction` now returns a `ready` state (validated shipping values) instead of a placeholder success message; `components/store/checkout-form.tsx` opens a controlled `AlertDialog` showing the server-computed total (`totalCents` prop, formatted via `formatPriceCents`) with “确认支付 / 取消”, disables submit/confirm/cancel while pending, and calls `confirmMockPaymentAction` only when confirmed (cancel performs no confirm request). `confirmMockPaymentAction` in `app/(store)/checkout/actions.ts` re-checks session, Zod fields and cart availability, then returns a placeholder success result (no order/idempotency yet; M3-03 replaces it with the order transaction). M3-03 adds `lib/orders.ts` (Shanghai-date order-number helpers and UUID idempotency-key validation) and `lib/order-operations.ts` (`createOrderFromCart`: idempotency lookup/unique-conflict replay, single Prisma transaction that locks the user row `FOR UPDATE` to serialize concurrent checkouts per user, reads cart sorted by productId, conditionally decrements `isActive && stock >= quantity`, snapshots items, upserts `DailyOrderCounter` via parameterized raw SQL with max-existing-order self-healing, creates `Order` + `OrderItem`, deletes ordered cart items; rollback on any unavailable item; re-checks idempotency on every failure race; ownership conflicts return CONFLICT without leaking orders). Checkout now generates a server-side UUID `idempotencyKey` hidden field; `confirmMockPaymentAction` validates session/fields/key, calls `createOrderFromCart`, redirects to `/cart?notice=empty|unavailable` on cart/item failures, and on success returns the order number (staying on `/checkout` until M3-04 adds the success page; success path intentionally skips `revalidatePath` to avoid the checkout empty-cart guard redirecting immediately). M3-04 adds the read-only order success page `app/(store)/orders/[orderId]/success/page.tsx` (ownership-scoped query by `id + userId`, uniform 404 for missing/other-user orders, shows order number, status badge 待发货, item snapshots, subtotal/shipping/tax/total, recipient info, payment method 模拟支付, order time, and “查看订单”/“继续逛逛” links), plus order display helpers in `lib/orders.ts` (`getOrderStatusLabel`, `getPaymentMethodLabel`, `formatOrderDateTime`). `confirmMockPaymentAction` now refreshes `/cart` and `/,layout` and redirects to the success page on success (including idempotent replay); a successful order clears the cart badge to 0. M3-05 adds `lib/order-queries.ts` (`getOrdersForUser` ordered by createdAt desc with item thumbnails; `getOrderForUser(userId, orderId)` ownership-scoped detail with snapshots, no idempotencyKey selected), shared `components/store/order-details.tsx` (items/amounts/recipient/order info used by success + detail pages), `/orders` list page (order number, time, thumbnails, total, status, empty state “暂无订单” + 去逛逛), `/orders/[orderId]` detail page (404 for missing/other-user orders, no cancel entry), and points the success page “查看订单” button directly to `/orders/[orderId]`. M3-06 completes M3 acceptance: added `tests/e2e/m3-flow.spec.ts` covering the full register → add-to-cart → checkout → mock payment confirm → success page → order detail → order list journey with DB/cart-badge/snapshot assertions; M3 integration tests cover concurrent last-item, idempotency, order-number uniqueness/concurrency/counter self-heal, transaction rollback and ownership queries; AC-15~24 are accepted. M4-01 polishes responsive layout and navigation: mobile header navigation is now a collapsed `<details>` menu (touch-height ≥44px, desktop primary nav at `md+`), product filters (`components/store/product-filters.tsx`, now a client component) collapse behind a “筛选与搜索” toggle below `md` and always show on desktop, key mobile controls (header cart/login/user menu, filter inputs/checkboxes/buttons, add-to-cart select/button, cart quantity/delete/clear, checkout submit, auth/filter inputs) use ≥44px touch heights, and thumbnails have explicit `aspect-square`. Responsive E2E now covers 360/768/1024/1440 across pages plus mobile nav/filter interaction tests (`tests/e2e/responsive.spec.ts`). M4-02 completes loading/error/empty/toast states: added `components/page-loading.tsx` with `app/(store)/loading.tsx` and `app/(auth)/loading.tsx` (accessible `role=status` loading fallback with skeleton); Sonner toasts now fire for add-to-cart (success/error), cart quantity update, item removal, and cart clear (messages deliberately distinct from inline status text); products empty state distinguishes search-keyword vs filter conditions; `app/error.tsx` shows a friendly retry/home/products message plus error digest when available. Added `tests/e2e/status-feedback.spec.ts` (toast feedback flow + delayed RSC loading fallback). M4-03 adds accessibility basics: `@axe-core/playwright@4.14.1` devDependency (user-approved), `tests/e2e/a11y.spec.ts` (axe wcag2a/2aa/21a/21aa scans for public pages, authenticated cart/checkout/orders/detail/success, checkout mock-payment dialog, and mobile expanded nav/filter states, plus keyboard walk with visible-focus assertions), `tests/unit/contrast.test.ts` (parses `app/globals.css` tokens and asserts WCAG AA ≥4.5 contrast pairs → `110` unit tests), a `SkipLink` + `#main-content` focus target, global zero-specificity `:focus-visible` outline and `prefers-reduced-motion` CSS, and fixed brand-link accessible-name mismatch in store/auth headers. Loading boundaries were moved from `(store)/loading.tsx` into route groups (`(home)`, `products/(list)`, `orders/(list)`, `cart`, `checkout`, `(auth)`) so `notFound()` pages keep HTTP 404 instead of streaming 200. M4-04 hardens security: `next.config.ts` adds `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS and disables `X-Powered-By`; `lib/auth-config.ts` resolves/validates `BETTER_AUTH_URL` (http/https origin), optional `BETTER_AUTH_TRUSTED_ORIGINS`, enables `useSecureCookies` only for `https://`, and fails on Vercel production http URLs; `lib/auth-validation.ts` now enforces an auth endpoint allowlist (only `/sign-up/email`, `/sign-in/email`, `/sign-out`, `/get-session`; other Better Auth account endpoints return 403); the auth route handler strips `session.token` from HTTP `/api/auth/get-session` responses; `addToCartAction` checks session first; CI adds an informational `npm audit --audit-level=high || true` step. Tests: `tests/unit/auth-config.test.ts`, password-hash/cookie assertions in `tests/integration/auth.test.ts`, and `tests/e2e/security.spec.ts` (headers/no secrets, blocked endpoints, stored XSS payloads literal-only). M4-05 optimizes performance and images: replaced MB-scale Chinese web fonts (Noto Sans/Serif SC loaded 34–40 subset files ≈2.2–2.6MB and 558KB CSS) with system CJK font stacks plus a preloaded Latin-only Noto Serif via `next/font` (37KB, 54KB CSS); product card/detail LCP images use `loading="eager"` + `fetchPriority="high"` and refined `sizes`, while thumbnail images set explicit px `sizes` and `loading="lazy"`; store `<main>` reserves `min-h-[calc(100dvh-4rem)]` to eliminate footer layout shift while streaming loading skeletons; `tests/unit/images.test.ts` verifies 12 local WebP images exist, are valid WebP and ≤150KB; `tests/integration/query-index.test.ts` verifies key DB indexes via `pg_indexes`. Lighthouse (production `npm run start`, npx temporary): home mobile Performance 94 (LCP ~3.0s, CLS 0), products mobile 99 (LCP ~2.3s), home desktop 100 (LCP ~0.7s, CLS 0), Accessibility/Best Practices/SEO 100. M4-06 deploys the MVP to Vercel Production + Neon `main` (`https://mini-mall-siis.vercel.app/`), applies migrations/seed to `main`, verifies HTTPS/security headers/Secure cookies, and completes an incognito public smoke of the full purchase flow (see `docs/DEPLOYMENT.md`). M4-07 completes MVP acceptance: adds `tests/e2e/mvp-acceptance.spec.ts` (AC-09 expired-session return path, AC-22 snapshot invariance after DB product edit/deactivation), browser matrix config `playwright.matrix.config.ts` + `tests/e2e/matrix/mvp-matrix.spec.ts` (`npm run test:e2e:matrix`: Chromium desktop, Firefox desktop, WebKit desktop, Pixel 7, iPhone 13), `docs/MVP-ACCEPTANCE.md` with AC-01~32 evidence, and README/BACKLOG notes. `118` unit tests, `29` integration tests, `92` E2E tests, and 5 browser-matrix projects pass; AC-01~32 are accepted (M4 milestone done). M5-01 adds the admin shell: `app/admin/layout.tsx` calls `requireAdmin("/admin")` and renders `components/admin/admin-sidebar.tsx` (看板/商品/订单/用户 + 返回商店), placeholder pages `/admin`, `/admin/products`, `/admin/orders`, `/admin/users` each re-run `requireAdmin()`, and `requireAdminAction()` in `lib/auth-guards.ts` returns `UNAUTHENTICATED`/`FORBIDDEN` for backend Server Actions; `tests/e2e/admin-access.spec.ts` covers anonymous redirect, USER menu hidden + direct `/admin*` redirect home, and ADMIN access to the shell; unit tests cover the action guard (`121` unit tests). M5-01 complete. M5-02 replaces the `/admin/products` placeholder with an admin product table (`app/admin/products/page.tsx`): image/name/origin/roast/price/stock/status/updatedAt columns, URL-driven name/origin search + status/roast filters (form remounts via key on filter change), 20-per-page pagination clamped to valid pages, `新增商品` entry to protected `/admin/products/new` placeholder (M5-03 replaces); pure filter/pagination helpers live in `lib/admin-products.ts` with `tests/unit/admin-products.test.ts`, and `tests/e2e/admin-products.spec.ts` covers table render, search/filter/reset/invalid-params, pagination with temporary products, and 768/1024/1440 overflow checks (`131` unit tests). M5-02 complete. M5-03 adds admin product create/edit: pure Zod validation and yuan↔cents helpers in `lib/admin-product-form.ts`, DB write ops in `lib/admin-product-operations.ts`, guarded Server Actions `createProductAction`/`updateProductAction` in `app/admin/products/actions.ts` (first line `requireAdminAction()`, returns field errors, revalidates storefront/admin paths, redirects with saved notice), reusable client `components/admin/product-form.tsx` (all product fields, `datalist` built-in images, https URL), `/admin/products/new` and `/admin/products/[id]/edit` pages, edit links in the admin list, and `isRemoteImageUrl` + `unoptimized` on DB-sourced `<Image>` usages so admin https image URLs load directly without `images.remotePatterns`/optimizer fetching; `tests/unit/admin-product-form.test.ts`, `tests/integration/admin-products.test.ts`, and catalog-mutating E2E `tests/e2e-catalog/admin-product-form.spec.ts` (`npm run test:e2e:catalog`, kept separate from default 12-seed E2E because it creates active products; includes capturing and replaying real admin Server Action requests without admin cookies in anonymous/USER contexts to prove rejection). M5-03 complete (`144` unit tests, `33` integration tests, `98` default E2E + `2` catalog E2E). Prisma 7 + Neon `dev` branch are wired up; migrations are in `prisma/migrations/`. `docs/PROGRESS.md` and `docs/BACKLOG.md` are the status and backlog ledgers. Local Prisma CLI access requires Clash global mode with a proxy node that allows port 5432 (see the S0-03 entry).

## 2. Task execution loop

1. **Intake**
   - Map the request to a task ID in `docs/TASKS.md`; read the relevant sections of the PRD, architecture, task list, current code, and `docs/PROGRESS.md`.
   - Check dependencies and prior status. If a dependency is incomplete, stop and ask.
   - If the user says “继续 / 下一步”, take the next incomplete task. If multiple tasks are requested, do one at a time; ask for the order if unclear.
   - State the task ID, goal, and scope in one short paragraph.

2. **Plan**
   - S/M tasks: state a 3–6 line plan (files, approach, tests, risks), then proceed.
   - L tasks or high-risk changes: present the plan and wait for confirmation. High-risk means DB schema/migrations, auth/session/permissions, order/inventory transactions, security headers/CSP, deployment/env/secrets, new dependencies, or destructive operations. If unsure, treat it as high-risk.
   - Read only what is needed; do not over-plan.

3. **Implement**
   - One task at a time; make the smallest coherent change.
   - Follow `docs/ARCHITECTURE.md`; reuse existing utilities and patterns.
   - No scope creep, new dependencies, or stack changes without approval.
   - If you discover work outside the task, record it in `docs/BACKLOG.md` and ask before acting.

4. **Verify**
   - Run the narrowest relevant check first, then the full gate: `npm run lint`, `npm run typecheck`, `npm run build`.
   - Default (lightweight) review: inspect the diff, run the gate, add at least one relevant negative/boundary check, and confirm no secrets or ignored artifacts are staged.
   - High-risk changes (see Plan) require an **independent review pass**: re-read the code and docs, re-run evidence from scratch, and do not reuse the implementation-time acceptance conclusions. Use the checklist in §5.
   - Run relevant tests (when they exist). For UI tasks, start the dev server and check the affected route at 360/768/1024. For auth/admin tasks, test both allowed and unauthorized paths.
   - S0-05 added Vitest/Playwright: use `npm test`, `npm run test:integration`, `npm run test:e2e`. Integration tests require `.env.test.local` pointing at the guarded Neon `test` branch; never point them at dev/prod.

5. **Fix**
   - Diagnose before editing; fix the root cause; rerun the failing check and the broader gate.
   - Never disable lint/typecheck/tests or bypass auth/validation to get a pass.
   - If blocked after a reasonable attempt, stop and report the exact failure, what you tried, and options.

6. **Record**
   - Append to `docs/PROGRESS.md` (see §7). Update it after every task, including partial/blocked outcomes.

7. **Teach**
   - Give the beginner-friendly recap required by §8.

8. **Stop**
   - Do not start the next task. End with the task report and “next: S0-xx (not started)”.

## 3. Commands and acceptance

```bash
npm install          # install dependencies
npm run dev          # Next.js dev server (Turbopack), http://localhost:3000
npm run build        # production build
npm run start        # production server after build
npm run lint         # ESLint
npm run typecheck    # next typegen && tsc --noEmit
```

`npm run typecheck` must run `next typegen` first because Next.js 16 generates route types such as `LayoutProps` into `.next/types`. Without typegen, `tsc` fails on those types.

Stop any dev server or background process you start before ending the task; do not leave it running.

**Testing status:** S0-05 configured Vitest (unit + guarded integration) and Playwright (E2E). `npm test` runs unit tests only; `npm run test:integration` requires `.env.test.local` with `TEST_DATABASE_CONFIRM=test`, `TEST_DATABASE_BRANCH_ID=br-...` for the Neon `test` branch, and matching pooled/unpooled URLs; `npm run test:e2e` uses Chromium. The guard also verifies `current_database()`, `current_setting('neon.branch_id')`, and file mode 600. Integration tests must never run against dev/prod.

**Acceptance** = the task's section in `docs/TASKS.md` + its AC/AAC. Minimum evidence: lint, typecheck, build; relevant tests; manual checks for UI/auth/data. Do not claim completion without evidence. If checks cannot run, say why and what remains. For high-risk tasks, happy-path checks are insufficient: include negative tests and state which security properties were verified; an open P0 means the task is not complete.

**Task report format:**

```markdown
## 任务报告：<task ID>
- 状态：完成 / 部分完成 / 阻塞
- 改动：<files/areas>
- 验证：<commands + results; manual checks>
- 安全审查：<仅高风险任务：负向测试、配置/凭据检查、残余风险>
- 验收：AC-xx ✅ / ❌ / 未覆盖
- 已知问题/风险：<none or list>
- 教学要点：<see §8>
- 下一步：未开始
```

## 4. Architecture guardrails

Current code: Next.js **16.4.6** App Router, React **19.3.0**, TypeScript **5.9.3** (strict), Tailwind **4.3.3**. The auth foundation exists (Better Auth 1.7.30, S0-04); business routes do not yet exist. Full details are in `docs/ARCHITECTURE.md`; keep these invariants:

- App Router only. Server Components by default; add `'use client'` only for state, events, effects, or browser APIs.
- Writes use Server Actions. No REST/GraphQL/tRPC layer.
- Every Server Action must check session/role, validate input, then run business logic. Page guards are UX only.
- No `middleware.ts` / `proxy.ts` auth layer. Guards live in layouts, pages, and actions.
- Next 16 request APIs are async: `await cookies()`, `await headers()`, `await searchParams`.
- Money is integer cents; never use floats. Orders store product snapshots; `idempotencyKey` is unique; stock uses conditional `stock >= quantity` updates; order + stock + cart + daily counter run in one transaction.
- Stack: Better Auth 1.7.30 (`role` is a string, `input: false`, `nextCookies()` last; reject placeholder/short `BETTER_AUTH_SECRET`; seed admin is default-deny), Prisma 7 (pin `@7`; npm `latest` is Prisma 8 RC; pooled `DATABASE_URL`, direct `DATABASE_URL_UNPOOLED`), shadcn/ui with **Radix** (`-b radix`), Tailwind 4 CSS-first.
- Deployment target: Vercel Hobby + Neon Free. Vercel Hobby is non-commercial only.
- Do not add Redux/Zustand, React Query/SWR, tRPC, GraphQL, microservices, Docker, Redis, queues, real payment, email/SMS, a CMS, or a second UI/CSS framework.

**Code boundaries:** `app/` for routes/layouts/composition; `lib/` for pure business rules, validation, auth guards, and the DB client; `components/` for presentation only (no DB access); `prisma/` for schema/migrations/seed; `tests/` for unit/integration/E2E. Use the `@/*` alias and keep TypeScript strict.

## 5. Security and permission boundaries

**Allowed without asking:** read project files/docs/logs; run project scripts (`dev`, `build`, `lint`, `typecheck`, tests); edit task-scoped source/tests; create/update `docs/PROGRESS.md` and `docs/BACKLOG.md`; run a local dev server and `curl` localhost; run `npm install` for already-declared dependencies.

**Ask first:** adding dependencies; changing stack/architecture; DB schema or migrations (especially destructive or non-dev); auth/session/permission changes; security headers/CSP; deployment, Vercel/Neon resources, env vars, or secrets; editing the three confirmed docs; deleting/renaming many files; git commit/push/branch; global/system changes (global npm, Node version, OS packages, shell config); anything outside the project directory.

**Never:** print, commit, or expose secrets; read `.env.local` values into output; edit `.claude/settings.local.json` or change permission/sandbox settings; use `rm -rf`, `git reset --hard`, `git clean -fd`, force push, production DB reset, or destructive migrations; disable lint/typecheck/tests or bypass auth to make something pass; implement out-of-scope features; silently change the stack; send project data to external services without approval; expand your own permissions or use bypass flags.

If a command is blocked or a permission is denied, stop and ask the user — do not work around the boundary.

**High-risk review checklist** (auth/session/permissions, secrets/env, DB, orders/inventory, deployment):

- **Credentials:** a public example placeholder is never a valid secret, regardless of length or entropy. Verify provenance, `.env.local` mode `600`, and absence from Git history. Rotation must update env + DB hash and invalidate old sessions.
- **Bootstrap/seed:** default deny. Never auto-promote an existing account; verify an existing ADMIN's credential or fail; clean sessions created by seeding.
- **Authorization:** exercise anonymous / USER / ADMIN paths and every write path; role fields use `input: false`; block endpoints outside MVP scope on the server, not only in the UI.
- **Input:** validate and trim on the server at the auth/action boundary; test min/max/overlong/malformed input, not just the happy path.
- **Database:** confirm the target is dev/test, state the exact rows/tables to change, never delete unrelated data; prefer the test branch.
- **Evidence:** record commands, results, and residual risk; a green build alone is not a security review.

## 6. Tooling and known clarifications

- Use **npm** (`package-lock.json`). Node **>=22.12**; `.nvmrc` says `22` (local validation used Node 26.13.1).
- Keep **ESLint 9.x**. `eslint-config-next`'s plugins cap their peer ranges at ESLint 9; do not upgrade to ESLint 10 yet.
- `next.config.ts` intentionally disables `cacheComponents` and `partialPrefetching`. Keep rendering simple; do not re-enable complex caching without a decision.
- `AGENTS.md` is auto-generated by `next dev`. It warns that Next.js 16.4 differs from older training data; consult `node_modules/next/dist/docs/` before writing Next.js-specific code. Do not delete it; `next dev` recreates it.
- Prisma 7 is pinned for S0-03; do not install `prisma@latest` (currently Prisma 8 RC).
- `docs/TASKS.md` suggests a task branch per task. Repository policy takes precedence: do not create branches, commit, or push unless the user explicitly asks. When asked, run checks first and never commit secrets.
- `docs/BACKLOG.md` exists. Record out-of-scope work there; do not implement it without approval.
- `docs/PROGRESS.md` exists. Check it at intake; append after every task. Do not track status by editing `docs/TASKS.md`.
- Local shell defaults to Node **26.13.1**, while `.nvmrc`, `engines`, and `@types/node` are **22**. S0-05 validated all gates on Node 22.24.0; run `nvm use 22`. Node 22 bundles npm 10.9, which ignores `allowScripts`; CI pins npm 11.20 to enforce the dependency install-script policy.

## 7. Progress log

Append a new entry to `docs/PROGRESS.md` after every task. Never rewrite history. Suggested format:

```markdown
## YYYY-MM-DD · <task ID> · <完成 / 部分完成 / 阻塞>
- 改动：<files/areas>
- 验证：<commands + results; manual checks>
- 安全审查：<仅高风险任务：负向测试、配置/凭据检查、残余风险>
- 验收：<AC ✅/❌; what remains>
- 决策/风险：<none or list>
- 下一步：<task ID, not started>
```

Check `docs/PROGRESS.md` at intake. Do not start a task whose dependency is not marked complete.

## 8. Teaching requirement

After each task, give a short beginner-friendly recap (3–5 bullets):

1. What was built and why.
2. 1–3 key concepts in plain Chinese, with an analogy where useful (e.g., Server Components vs Client Components, sessions, ORM, transactions, idempotency).
3. How the user can verify it manually.
4. What to read next (specific file or doc section).

At the end of a milestone, give a deeper recap: how the pieces connect, common pitfalls, and what the next milestone will add. Do not paste code line-by-line. If the user says “不用解释”, skip the teaching section for that task.

## 9. Current task order

Follow `docs/TASKS.md` in order: S0 → M1 → M2 → M3 → M4 → M5. Do not jump ahead. Each milestone must end in a runnable, demonstrable state. S0-05 is complete (local, test DB, and remote CI verified). M1-01 through M1-07, M2-01 through M2-05, and M3-01 through M3-06 are complete (M3 milestone done). M4-01 through M4-07 are complete (M4 milestone done; AC-01~32 accepted in `docs/MVP-ACCEPTANCE.md`). M5-01 through M5-03 are complete. **M5-04 is next and has not started; wait for the user's instruction.**
