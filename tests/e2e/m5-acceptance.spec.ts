import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { getSql, getUserIdByEmail } from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function uniqueEmail(label: string): string {
  return `e2e-m510-${label}-${uniqueSuffix()}@example.com`;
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
  await registerViaUi(page, { nickname: "M5 验收管理员", email });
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

test.describe("M5 后台验收（AAC-01 ~ AAC-10）", () => {
  test.describe.configure({ timeout: 240_000 });

  test("后台全部路由权限隔离、确认弹窗取消不生效，管理员在平板/桌面无横向溢出", async ({
    page,
    browser,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const adminUserId = await createAdminUser(page, "accept-admin");
    const customerId = `e2e-m510-customer-${stamp}`;
    const customerEmail = uniqueEmail("accept-customer");
    const productId = `e2e-m510-product-${stamp}`;
    const orderId = `e2e-m510-order-${stamp}`;
    const productName = `M5 验收临时商品 ${stamp}`;
    const orderNo = `MM209918${String(Date.now()).slice(-8)}${Math.floor(
      Math.random() * 90 + 10,
    )}`;
    const now = new Date().toISOString();

    const anonContext = await browser.newContext();
    const anonPage = await anonContext.newPage();
    const userContext = await browser.newContext();
    const userPage = await userContext.newPage();
    const normalEmail = uniqueEmail("accept-user");
    let normalUserId = "";

    const adminPaths = [
      "/admin",
      "/admin/products",
      "/admin/products/new",
      `/admin/products/${productId}/edit`,
      "/admin/orders",
      `/admin/orders/${orderId}`,
      "/admin/users",
    ];

    try {
      await sql`
        INSERT INTO "User" (
          id, name, email, "emailVerified", role, "createdAt", "updatedAt"
        )
        VALUES (
          ${customerId}, ${"M5 验收顾客"}, ${customerEmail}, false,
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
          ${"M5 综合验收用临时商品。"},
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
          ${"M5 验收收货人"}, ${"13800138000"},
          ${"云南省保山市隆阳区验收测试路 1 号"},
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

      // AAC-01：匿名访问全部后台路由均被重定向登录。
      for (const path of adminPaths) {
        await anonPage.goto(path);
        await expect(anonPage).toHaveURL(/\/login/);
        expect(new URL(anonPage.url()).pathname).toBe("/login");
        expect(await anonPage.content()).not.toContain("MINI MALL ADMIN");
      }

      // AAC-01：普通用户访问全部后台路由均被重定向首页且无后台内容。
      await registerViaUi(userPage, {
        nickname: "M5 验收普通用户",
        email: normalEmail,
      });
      normalUserId = await getUserIdByEmail(sql, normalEmail);
      for (const path of adminPaths) {
        await userPage.goto(path);
        await expect(userPage).toHaveURL(`${BASE_URL}/`);
        const content = await userPage.content();
        expect(content).not.toContain("MINI MALL ADMIN");
        expect(content).not.toContain(customerEmail);
        expect(content).not.toContain(orderNo);
      }

      // AAC-09：管理员在平板 768 与桌面 1024/1440 下访问全部后台关键页无横向溢出。
      for (const width of [768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const path of adminPaths) {
          await page.goto(path);
          await expect(
            page.getByRole("heading", { level: 1 }),
          ).toBeVisible();
          const overflow = await page.evaluate(
            () =>
              document.documentElement.scrollWidth >
              document.documentElement.clientWidth,
          );
          expect(overflow, `${width}px ${path} 后台横向溢出`).toBe(false);
        }
      }

      // AAC-10：上下架、发货、取消订单二次确认弹窗中点击取消均不生效
      // （临时商品保持已下架，避免影响默认 E2E 的 12 款在售商品断言）。
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`/admin/products?q=${encodeURIComponent(productName)}`);
      await page
        .getByRole("row", { name: new RegExp(productName) })
        .getByRole("button", { name: `上架 ${productName}` })
        .click();
      let dialog = page.getByRole("alertdialog");
      await expect(
        dialog.getByRole("heading", { name: "上架商品？" }),
      ).toBeVisible();
      await dialog.getByRole("button", { name: "取消", exact: true }).click();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      expect(
        ((await sql`
          SELECT "isActive" FROM "Product" WHERE id = ${productId}
        `) as Array<{ isActive: boolean }>)[0]?.isActive,
      ).toBe(false);

      await page.goto(`/admin/products?q=${encodeURIComponent(productName)}`);
      await expect(
        page
          .getByRole("row", { name: new RegExp(productName) })
          .getByRole("button", { name: `删除 ${productName}` }),
      ).toBeDisabled();

      await page.goto(`/admin/orders/${orderId}`);
      await waitForReact(page, "main button");
      await page.getByRole("button", { name: "标记为已发货" }).click();
      dialog = page.getByRole("alertdialog");
      await expect(
        dialog.getByRole("heading", { name: "确认发货？" }),
      ).toBeVisible();
      await dialog.getByRole("button", { name: "取消", exact: true }).click();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);

      await page.getByRole("button", { name: "取消订单" }).click();
      dialog = page.getByRole("alertdialog");
      await expect(
        dialog.getByRole("heading", { name: "确认取消订单？" }),
      ).toBeVisible();
      await dialog.getByRole("button", { name: "取消", exact: true }).click();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      expect(
        ((await sql`
          SELECT status::text AS status FROM "Order" WHERE id = ${orderId}
        `) as Array<{ status: string }>)[0]?.status,
      ).toBe("PENDING_SHIPMENT");
    } finally {
      await sql`DELETE FROM "Order" WHERE id = ${orderId}`;
      await sql`DELETE FROM "Product" WHERE id = ${productId}`;
      await deleteTestUser(sql, customerId);
      await deleteTestUser(sql, normalUserId);
      await deleteTestUser(sql, adminUserId);
      await anonContext.close();
      await userContext.close();
    }
  });
});
