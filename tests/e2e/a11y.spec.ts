import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  getProductBySlug,
  getSql,
  getUserIdByEmail,
  insertCartItem,
} from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";

const PUBLIC_PAGES = [
  "/",
  "/products",
  "/products/ethiopia-yirgacheffe-washed",
  "/about",
  "/privacy",
  "/login",
  "/register",
  "/does-not-exist",
] as const;

function formatViolations(
  violations: Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"],
) {
  return violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.map((node) => ({
      target: node.target.join(" "),
      summary: node.failureSummary,
      html: node.html.slice(0, 160),
    })),
  }));
}

async function expectNoAxeViolations(page: Page, context: string) {
  await page.waitForLoadState("networkidle");
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(formatViolations(results.violations), `${context} axe violations`).toEqual(
    [],
  );
}

function uniqueEmail(label: string): string {
  return `e2e-m403-${label}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}@example.com`;
}

async function waitForReact(page: Page, selector: string) {
  await page.waitForFunction((sel) => {
    const element = document.querySelector(sel);
    return Boolean(
      element && Object.keys(element).some((key) => key.startsWith("__react")),
    );
  }, selector);
}

async function registerViaUi(
  page: Page,
  input: { nickname: string; email: string },
) {
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "创建账号" })).toBeVisible();
  await waitForReact(page, 'form[aria-label="注册表单"] button[type="submit"]');
  await page.getByLabel("昵称").fill(input.nickname);
  await page.getByLabel("邮箱").fill(input.email);
  await page.getByLabel("密码", { exact: true }).fill(PASSWORD);
  await page.getByLabel("确认密码").fill(PASSWORD);
  await page.getByRole("button", { name: "注册", exact: true }).click();
  await expect(page).toHaveURL(`${BASE_URL}/`, { timeout: 15000 });
  await expect(page.getByText(input.nickname).first()).toBeVisible();
}

async function focusedElementHasVisibleIndicator(page: Page) {
  return page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    if (!element) return false;
    const style = getComputedStyle(element);
    const hasOutline =
      style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0;
    const hasShadow = style.boxShadow !== "none";
    return hasOutline || hasShadow;
  });
}

test.describe("无障碍基础（M4-03）", () => {
  test.describe.configure({ timeout: 120_000 });

  test("公开关键页 axe 扫描（WCAG 2.1 A/AA）无违规", async ({ page }) => {
    for (const path of PUBLIC_PAGES) {
      await page.goto(path);
      await expectNoAxeViolations(page, path);
    }
  });

  test("登录后关键页与模拟支付弹窗 axe 扫描无违规", async ({ page }) => {
    const email = uniqueEmail("pages");
    await registerViaUi(page, { nickname: "无障碍测试员", email });

    const sql = getSql();
    const userId = await getUserIdByEmail(sql, email);
    const product = await getProductBySlug(sql, "ethiopia-yirgacheffe-washed");
    const orderId = `e2e-a11y-order-${Date.now()}`;
    const orderNo = `MM20991218${String(
      1000 + Math.floor(Math.random() * 8000),
    )}`;

    await insertCartItem(sql, {
      userId,
      productId: product.id,
      quantity: 2,
    });
    await sql`
      INSERT INTO "Order" (
        id, "orderNo", "userId", status, "recipientName", "recipientPhone",
        address, "subtotalCents", "shippingCents", "taxCents", "totalCents",
        "paymentMethod", "idempotencyKey", "createdAt", "updatedAt"
      )
      VALUES (
        ${orderId}, ${orderNo}, ${userId},
        ${"PENDING_SHIPMENT"}::"OrderStatus",
        ${"无障碍收货人"}, ${"13800138000"}, ${"云南省保山市隆阳区某路 1 号"},
        11600, 0, 0, 11600, ${"MOCK"}, ${randomUUID()}, NOW(), NOW()
      )
    `;
    await sql`
      INSERT INTO "OrderItem" (
        id, "orderId", "productId", "productName", "productSpec",
        "unitPriceCents", "imageUrl", quantity, "lineTotalCents"
      )
      VALUES (
        ${randomUUID()}, ${orderId}, ${product.id},
        ${"埃塞俄比亚 耶加雪菲 水洗"}, ${"200g"}, 5800,
        ${"/images/products/ethiopia-yirgacheffe-washed.webp"},
        2, 11600
      )
    `;

    try {
      for (const path of [
        "/cart",
        "/orders",
        `/orders/${orderId}`,
        `/orders/${orderId}/success`,
      ]) {
        await page.goto(path);
        await expectNoAxeViolations(page, path);
      }

      await page.goto("/checkout");
      await expectNoAxeViolations(page, "/checkout");

      // 打开模拟支付确认弹窗后再次扫描（弹窗标题/描述/焦点结构）。
      await waitForReact(
        page,
        'form[aria-label="收货信息表单"] button[type="submit"]',
      );
      await page.getByLabel("收货人姓名").fill("无障碍收货人");
      await page.getByLabel("手机号").fill("13800138000");
      await page
        .getByLabel("收货地址")
        .fill("云南省保山市隆阳区某路 1 号");
      await Promise.all([
        page.waitForResponse(
          (response) =>
            response.request().method() === "POST" &&
            response.url().includes("/checkout"),
        ),
        page.getByRole("button", { name: "提交订单" }).click(),
      ]);
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await page.waitForTimeout(300);
      await expectNoAxeViolations(page, "/checkout 模拟支付确认弹窗");
      await page.getByRole("button", { name: "取消" }).click();
      await expect(page.getByRole("alertdialog")).toBeHidden();
    } finally {
      await sql`DELETE FROM "Order" WHERE "userId" = ${userId}`;
      await sql`DELETE FROM "CartItem" WHERE "userId" = ${userId}`;
    }
  });

  test("移动端折叠菜单与筛选展开状态 axe 扫描无违规", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/");
    await page.locator("summary", { hasText: "导航菜单" }).click();
    await expect(
      page.getByRole("navigation", { name: "移动端导航" }),
    ).toBeVisible();
    await page.waitForTimeout(300);
    await expectNoAxeViolations(page, "360px 首页展开导航");

    await page.goto("/products");
    await page.getByRole("button", { name: "筛选与搜索" }).click();
    await expect(page.locator("#product-filters-panel")).toBeVisible();
    await page.waitForTimeout(300);
    await expectNoAxeViolations(page, "360px 商品列表展开筛选");
  });

  test("键盘可操作主要流程且焦点可见（跳转链接、搜索筛选、移动导航）", async ({
    page,
  }) => {
    // 跳过导航链接：Tab 首先聚焦并可见，Enter 将焦点移到主内容。
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: "跳到主要内容" });
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeVisible();
    expect(await focusedElementHasVisibleIndicator(page)).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main-content$/);
    await expect(page.locator("main#main-content")).toBeFocused();

    // 商品页：Tab 到搜索框输入关键词，继续 Tab 到“应用筛选”并 Enter 提交。
    await page.goto("/products");
    await expect(
      page.getByRole("heading", { level: 1, name: "全部咖啡豆" }),
    ).toBeVisible();
    let reachedSearch = false;
    for (let step = 0; step < 25; step += 1) {
      await page.keyboard.press("Tab");
      const activeId = await page.evaluate(
        () => document.activeElement?.id ?? "",
      );
      if (activeId === "product-search") {
        reachedSearch = true;
        break;
      }
    }
    expect(reachedSearch, "Tab 应能到达搜索框").toBe(true);
    expect(await focusedElementHasVisibleIndicator(page)).toBe(true);
    await page.keyboard.type("耶加雪菲");

    let reachedApply = false;
    for (let step = 0; step < 30; step += 1) {
      await page.keyboard.press("Tab");
      const activeText = await page.evaluate(
        () => document.activeElement?.textContent?.trim() ?? "",
      );
      if (activeText === "应用筛选") {
        reachedApply = true;
        break;
      }
    }
    expect(reachedApply, "Tab 应能到达“应用筛选”按钮").toBe(true);
    expect(await focusedElementHasVisibleIndicator(page)).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/products\?q=/);
    await expect(page.getByRole("article")).toHaveCount(1);

    // 移动端导航折叠按钮可用键盘展开。
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/");
    const summary = page.locator("summary", { hasText: "导航菜单" });
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("navigation", { name: "移动端导航" }),
    ).toBeVisible();
  });
});
