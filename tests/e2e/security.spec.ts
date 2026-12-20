import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { readEnvFile } from "../support/env";
import {
  getProductBySlug,
  getSql,
  getUserIdByEmail,
} from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";
const HEADER_CHECKS: Array<[string, string]> = [
  ["x-content-type-options", "nosniff"],
  ["x-frame-options", "DENY"],
  ["referrer-policy", "strict-origin-when-cross-origin"],
  ["permissions-policy", "camera=(), microphone=(), geolocation=()"],
  ["strict-transport-security", "max-age=63072000; includeSubDomains"],
];

function uniqueEmail(label: string): string {
  return `e2e-m404-${label}-${Date.now()}-${Math.random()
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

function expectSecurityHeaders(headers: Record<string, string>, label: string) {
  for (const [key, value] of HEADER_CHECKS) {
    expect(headers[key], `${label} 缺少 ${key}`).toBe(value);
  }
  expect(headers["x-powered-by"], `${label} 不应暴露 X-Powered-By`).toBeUndefined();
}

test.describe("安全加固（M4-04）", () => {
  test.describe.configure({ timeout: 90_000 });

  test("安全响应头生效，前端响应不包含敏感配置", async ({ page }) => {
    const env = readEnvFile(".env.local");
    const secrets = [
      env.DATABASE_URL,
      env.DATABASE_URL_UNPOOLED,
      env.BETTER_AUTH_SECRET,
    ].filter((value): value is string => Boolean(value));
    expect(secrets.length).toBe(3);

    for (const path of ["/", "/products", "/login", "/about"]) {
      const response = await page.goto(path);
      expect(response, `${path} 无响应`).not.toBeNull();
      expectSecurityHeaders(response!.headers(), path);
    }

    for (const path of ["/", "/login", "/products"]) {
      const response = await page.request.get(path);
      expect(response.status()).toBe(200);
      const html = await response.text();
      for (const secret of secrets) {
        expect(html.includes(secret), `${path} HTML 不应包含敏感配置`).toBe(
          false,
        );
      }
      expect(html.includes("postgresql://")).toBe(false);
    }

    const apiResponse = await page.request.get("/api/auth/get-session");
    expect(apiResponse.status()).toBe(200);
    expectSecurityHeaders(apiResponse.headers(), "/api/auth/get-session");
    const apiBody = await apiResponse.text();
    for (const secret of secrets) {
      expect(apiBody.includes(secret)).toBe(false);
    }
  });

  test("MVP 之外的账号管理端点被服务端拒绝", async ({ page }) => {
    for (const path of [
      "/api/auth/update-user",
      "/api/auth/change-password",
      "/api/auth/change-email",
      "/api/auth/delete-user",
      "/api/auth/request-password-reset",
      "/api/auth/reset-password",
      "/api/auth/send-verification-email",
      "/api/auth/list-sessions",
      "/api/auth/revoke-session",
    ]) {
      const response = await page.request.post(path, {
        data: {
          name: "新昵称",
          password: "password123",
          newPassword: "newpassword123",
          email: "attacker@example.com",
        },
      });
      expect([403, 404], `${path} 状态码 ${response.status()}`).toContain(
        response.status(),
      );
    }
  });

  test("已登录用户调用 MVP 之外的账号端点仍被服务端拒绝", async ({
    page,
  }) => {
    const email = uniqueEmail("update-user");
    const originalName = "账号端点测试员";
    await registerViaUi(page, { nickname: originalName, email });

    const sql = getSql();
    const userId = await getUserIdByEmail(sql, email);

    try {
      const response = await page.request.post("/api/auth/update-user", {
        headers: { Origin: BASE_URL },
        data: { name: "被篡改昵称" },
      });
      expect(response.status()).toBe(403);

      const rows = (await sql`
        SELECT name, email FROM "User" WHERE id = ${userId}
      `) as Array<{ name: string; email: string }>;
      expect(rows[0]).toEqual({ name: originalName, email });
    } finally {
      await sql`DELETE FROM "Session" WHERE "userId" = ${userId}`;
      await sql`DELETE FROM "Account" WHERE "userId" = ${userId}`;
      await sql`DELETE FROM "User" WHERE id = ${userId}`;
    }
  });

  test("昵称与收货地址中的脚本载荷按纯文本显示且不执行", async ({ page }) => {
    const dialogs: string[] = [];
    page.on("dialog", async (dialog) => {
      dialogs.push(dialog.message());
      await dialog.dismiss();
    });

    const nicknamePayload = "<img src=x>";
    const addressPayload = '<img src=x onerror="window.__xss=1">';
    const phone = "13800138000";
    const email = uniqueEmail("xss");

    await registerViaUi(page, { nickname: nicknamePayload, email });

    // 昵称按纯文本渲染在用户菜单中，未生成注入的 img 元素。
    await expect(
      page.getByRole("button", { name: `用户菜单：${nicknamePayload}` }),
    ).toBeVisible();
    const menuText = await page
      .locator('button[aria-controls="user-menu-panel"]')
      .innerText();
    expect(menuText).toContain(nicknamePayload);
    await expect(page.locator('img[src="x"]')).toHaveCount(0);

    const sql = getSql();
    const userId = await getUserIdByEmail(sql, email);
    const product = await getProductBySlug(sql, "ethiopia-yirgacheffe-washed");
    const orderId = `e2e-xss-order-${Date.now()}`;
    const orderNo = `MM20991218${String(
      1000 + Math.floor(Math.random() * 8000),
    )}`;

    await sql`
      INSERT INTO "Order" (
        id, "orderNo", "userId", status, "recipientName", "recipientPhone",
        address, "subtotalCents", "shippingCents", "taxCents", "totalCents",
        "paymentMethod", "idempotencyKey", "createdAt", "updatedAt"
      )
      VALUES (
        ${orderId}, ${orderNo}, ${userId},
        ${"PENDING_SHIPMENT"}::"OrderStatus",
        ${"脚本测试收货人"}, ${phone}, ${addressPayload},
        5800, 0, 0, 5800, ${"MOCK"}, ${randomUUID()}, NOW(), NOW()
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
        1, 5800
      )
    `;

    try {
      for (const path of [
        `/orders/${orderId}/success`,
        `/orders/${orderId}`,
      ]) {
        await page.goto(path);
        await expect(page.getByText(addressPayload)).toBeVisible();
        await expect(page.locator('img[src="x"]')).toHaveCount(0);
        expect(
          await page.evaluate(
            () => (window as unknown as { __xss?: unknown }).__xss,
          ),
        ).toBeUndefined();
        // 敏感收货信息不进入 URL。
        expect(page.url()).not.toContain(phone);
        expect(page.url()).not.toContain(encodeURIComponent(addressPayload));
      }
    } finally {
      await sql`DELETE FROM "Order" WHERE "userId" = ${userId}`;
      await sql`DELETE FROM "CartItem" WHERE "userId" = ${userId}`;
    }

    expect(dialogs).toEqual([]);
  });
});
