import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { getSql, getUserIdByEmail } from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function uniqueEmail(label: string): string {
  return `e2e-m510-a11y-${label}-${uniqueSuffix()}@example.com`;
}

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
  expect(
    formatViolations(results.violations),
    `${context} axe violations`,
  ).toEqual([]);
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

async function createAdminUser(page: Page, label: string) {
  const sql = getSql();
  const email = uniqueEmail(label);
  await registerViaUi(page, { nickname: "无障碍管理员", email });
  const userId = await getUserIdByEmail(sql, email);
  await sql`
    UPDATE "User" SET role = 'ADMIN', "updatedAt" = NOW() WHERE id = ${userId}
  `;
  return userId;
}

async function deleteTestUser(
  sql: ReturnType<typeof getSql>,
  userId: string,
) {
  if (!userId) return;
  await sql`DELETE FROM "Order" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "CartItem" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "Session" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "Account" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "User" WHERE id = ${userId}`;
}

test.describe("后台关键页无障碍（M5-10）", () => {
  test.describe.configure({ timeout: 180_000 });

  test("后台看板、商品、订单、用户与确认弹窗 axe 扫描无违规", async ({
    page,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const adminUserId = await createAdminUser(page, "pages");
    const customerId = `e2e-m510-a11y-customer-${stamp}`;
    const customerEmail = uniqueEmail("customer");
    const productId = `e2e-m510-a11y-product-${stamp}`;
    const orderId = `e2e-m510-a11y-order-${stamp}`;
    const productName = `无障碍后台测试豆 ${stamp}`;
    const orderNo = `MM209917${String(Date.now()).slice(-8)}${Math.floor(
      Math.random() * 90 + 10,
    )}`;
    const now = new Date().toISOString();

    try {
      await sql`
        INSERT INTO "User" (
          id, name, email, "emailVerified", role, "createdAt", "updatedAt"
        )
        VALUES (
          ${customerId}, ${"无障碍后台顾客"}, ${customerEmail}, false,
          ${"USER"}, ${now}, ${now}
        )
      `;
      await sql`
        INSERT INTO "Product" (
          id, slug, name, origin, process, roast, "flavorTags",
          "weightGrams", "priceCents", stock, description, "imageUrl",
          "isActive", "isFeatured", "createdAt", "updatedAt"
        )
        VALUES (
          ${productId}, ${productId}, ${productName}, ${"云南"},
          ${"WASHED"}::"ProcessMethod", ${"LIGHT"}::"RoastLevel",
          ARRAY['测试风味']::text[], 200, 5800, 10,
          ${"后台无障碍测试用临时商品。"},
          ${"/images/products/yunnan-baoshan-honey.webp"},
          false, false, NOW(), NOW()
        )
      `;
      await sql`
        INSERT INTO "Order" (
          id, "orderNo", "userId", status, "recipientName", "recipientPhone",
          address, "subtotalCents", "shippingCents", "taxCents", "totalCents",
          "paymentMethod", "idempotencyKey", "createdAt", "updatedAt"
        )
        VALUES (
          ${orderId}, ${orderNo}, ${customerId},
          ${"PENDING_SHIPMENT"}::"OrderStatus",
          ${"无障碍后台收货人"}, ${"13800138000"},
          ${"云南省保山市隆阳区无障碍测试路 1 号"},
          5800, 0, 0, 5800, ${"MOCK"},
          ${randomUUID()}, NOW(), NOW()
        )
      `;
      await sql`
        INSERT INTO "OrderItem" (
          id, "orderId", "productId", "productName", "productSpec",
          "unitPriceCents", "imageUrl", quantity, "lineTotalCents"
        )
        VALUES (
          ${randomUUID()}, ${orderId}, ${productId}, ${productName},
          ${"200g"}, 5800,
          ${"/images/products/yunnan-baoshan-honey.webp"}, 1, 5800
        )
      `;

      for (const path of [
        "/admin",
        "/admin/products",
        "/admin/products/new",
        `/admin/products/${productId}/edit`,
        "/admin/orders",
        `/admin/orders/${orderId}`,
        "/admin/users",
      ]) {
        await page.goto(path);
        await expectNoAxeViolations(page, path);
      }

      // 取消订单二次确认弹窗同样满足无障碍要求。
      await page.goto(`/admin/orders/${orderId}`);
      await waitForReact(page, "main button");
      await page.getByRole("button", { name: "取消订单" }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await page.waitForTimeout(300);
      await expectNoAxeViolations(page, "/admin/orders/[orderId] 取消订单弹窗");
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "取消", exact: true })
        .click();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
    } finally {
      await sql`DELETE FROM "Order" WHERE id = ${orderId}`;
      await sql`DELETE FROM "Product" WHERE id = ${productId}`;
      await deleteTestUser(sql, customerId);
      await deleteTestUser(sql, adminUserId);
    }
  });
});
