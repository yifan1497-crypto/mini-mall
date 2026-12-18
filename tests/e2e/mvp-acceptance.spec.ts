import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { getSql, getUserIdByEmail } from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";

function uniqueEmail(label: string): string {
  return `e2e-m407-${label}-${Date.now()}-${Math.random()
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

async function deleteTestUser(
  sql: ReturnType<typeof getSql>,
  userId: string,
) {
  await sql`DELETE FROM "Order" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "CartItem" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "Session" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "Account" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "User" WHERE id = ${userId}`;
}

test.describe("MVP 最终验收补充（M4-07）", () => {
  test.describe.configure({ timeout: 90_000 });

  test("AC-09 会话过期后访问受保护页需重新登录，并按 next 返回原地址", async ({
    page,
  }) => {
    const email = uniqueEmail("expired");
    const sql = getSql();

    await registerViaUi(page, { nickname: "会话过期测试员", email });
    const userId = await getUserIdByEmail(sql, email);

    try {
      // 模拟会话超过 7 天有效期：服务端应视为未登录。
      await sql`
        UPDATE "Session"
        SET "expiresAt" = NOW() - interval '1 hour'
        WHERE "userId" = ${userId}
      `;

      await page.goto("/orders");
      await expect(page).toHaveURL(/\/login\?/);
      const loginUrl = new URL(page.url());
      expect(loginUrl.pathname).toBe("/login");
      expect(loginUrl.searchParams.get("next")).toBe("/orders");

      // 重新登录后正确返回原受保护地址。
      await waitForReact(page, 'form[aria-label="登录表单"] button[type="submit"]');
      await page.getByLabel("邮箱").fill(email);
      await page.getByLabel("密码", { exact: true }).fill(PASSWORD);
      await Promise.all([
        page.waitForURL(`${BASE_URL}/orders`, { timeout: 15000 }),
        page.getByRole("button", { name: "登录", exact: true }).click(),
      ]);
      await expect(
        page.getByRole("heading", { level: 1, name: "我的订单" }),
      ).toBeVisible();
    } finally {
      await deleteTestUser(sql, userId);
    }
  });

  test("AC-22 商品被编辑或下架后，历史订单仍展示下单时的商品快照与金额", async ({
    page,
  }) => {
    const email = uniqueEmail("snapshot");
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const productId = `e2e-ac22-product-${stamp}`;
    const productSlug = `e2e-ac22-${stamp}`;
    const orderId = `e2e-ac22-order-${stamp}`;
    const orderNo = `MM20991218${String(
      1000 + Math.floor(Math.random() * 8000),
    )}`;
    const sql = getSql();

    await registerViaUi(page, { nickname: "快照测试员", email });
    const userId = await getUserIdByEmail(sql, email);

    try {
      // 临时下架商品：不进入顾客列表，也不会干扰并行测试的商品计数。
      await sql`
        INSERT INTO "Product" (
          id, slug, name, origin, process, roast, "flavorTags",
          "weightGrams", "priceCents", stock, description, "imageUrl",
          "isActive", "isFeatured", "createdAt", "updatedAt"
        )
        VALUES (
          ${productId}, ${productSlug}, ${"历史快照咖啡豆"}, ${"云南"},
          ${"WASHED"}::"ProcessMethod", ${"MEDIUM"}::"RoastLevel",
          ARRAY['坚果', '焦糖']::text[], 200, 8800, 10,
          ${"用于验证历史订单快照的商品。"},
          ${"/images/products/yunnan-baoshan-honey.webp"},
          false, false, NOW(), NOW()
        )
      `;

      // 订单项保存下单时的商品快照（名称、规格、单价、图片）。
      await sql`
        INSERT INTO "Order" (
          id, "orderNo", "userId", status, "recipientName", "recipientPhone",
          address, "subtotalCents", "shippingCents", "taxCents", "totalCents",
          "paymentMethod", "idempotencyKey", "createdAt", "updatedAt"
        )
        VALUES (
          ${orderId}, ${orderNo}, ${userId},
          ${"PENDING_SHIPMENT"}::"OrderStatus",
          ${"快照收货人"}, ${"13800138000"}, ${"云南省保山市隆阳区某路 8 号"},
          17600, 0, 0, 17600, ${"MOCK"}, ${randomUUID()}, NOW(), NOW()
        )
      `;
      await sql`
        INSERT INTO "OrderItem" (
          id, "orderId", "productId", "productName", "productSpec",
          "unitPriceCents", "imageUrl", quantity, "lineTotalCents"
        )
        VALUES (
          ${randomUUID()}, ${orderId}, ${productId},
          ${"历史快照咖啡豆"}, ${"200g"}, 8800,
          ${"/images/products/yunnan-baoshan-honey.webp"},
          2, 17600
        )
      `;

      // 模拟 M5 的商品编辑与下架操作。
      await sql`
        UPDATE "Product"
        SET name = ${"改名后的新商品"}, "priceCents" = 99900, "isActive" = false,
            "updatedAt" = NOW()
        WHERE id = ${productId}
      `;

      // 下架后顾客端详情不可见。
      const detailResponse = await page.goto(`/products/${productSlug}`);
      expect(detailResponse?.status()).toBe(404);
      await expect(
        page.getByRole("heading", { level: 1, name: "页面未找到" }),
      ).toBeVisible();

      // 历史订单详情仍展示下单时的快照名称、单价与金额。
      await page.goto(`/orders/${orderId}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "订单详情" }),
      ).toBeVisible();
      await expect(page.getByTestId("order-number")).toHaveText(orderNo);
      const items = page.getByRole("list", { name: "订单商品" });
      await expect(items).toContainText("历史快照咖啡豆");
      await expect(items).toContainText("200g · ¥88.00 × 2");
      await expect(items).toContainText("¥176.00");
      await expect(items).not.toContainText("改名后的新商品");
      await expect(items).not.toContainText("¥999.00");
      await expect(
        page.getByText("应付总额").locator(".."),
      ).toContainText("¥176.00");
      await expect(page.getByText("待发货").first()).toBeVisible();
      // AC-24：顾客端没有取消订单入口。
      await expect(page.getByRole("button", { name: /取消/ })).toHaveCount(0);
    } finally {
      await sql`DELETE FROM "Order" WHERE id = ${orderId}`;
      await sql`DELETE FROM "Product" WHERE id = ${productId}`;
      await deleteTestUser(sql, userId);
    }
  });
});
