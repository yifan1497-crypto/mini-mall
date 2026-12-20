import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { getSql, getUserIdByEmail } from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function uniqueEmail(label: string): string {
  return `e2e-m507-${label}-${uniqueSuffix()}@example.com`;
}

function uniqueOrderNo(index: number): string {
  return `MM209915${String(Date.now()).slice(-8)}${String(index).padStart(2, "0")}${Math.floor(
    Math.random() * 90 + 10,
  )}`;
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
  await registerViaUi(page, { nickname: "取消订单测试员", email });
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

async function insertInactiveProduct(
  sql: ReturnType<typeof getSql>,
  input: { id: string; slug: string; name: string; stock: number },
) {
  await sql`
    INSERT INTO "Product" (
      id, slug, name, origin, process, roast, "flavorTags",
      "weightGrams", "priceCents", stock, description, "imageUrl",
      "isActive", "isFeatured", "createdAt", "updatedAt"
    )
    VALUES (
      ${input.id}, ${input.slug}, ${input.name}, ${"云南"},
      ${"WASHED"}::"ProcessMethod", ${"LIGHT"}::"RoastLevel",
      ARRAY['测试风味']::text[], 200, 5800, ${input.stock},
      ${"取消订单回补库存测试商品。"},
      ${"/images/products/yunnan-baoshan-honey.webp"},
      false, false, NOW(), NOW()
    )
  `;
}

async function insertOrder(
  sql: ReturnType<typeof getSql>,
  input: {
    id: string;
    orderNo: string;
    userId: string;
    productId: string;
    productName: string;
    unitPriceCents: number;
    quantity: number;
    status?: "PENDING_SHIPMENT" | "SHIPPED" | "COMPLETED" | "CANCELLED";
  },
) {
  const lineTotalCents = input.unitPriceCents * input.quantity;
  const now = new Date().toISOString();
  await sql`
    INSERT INTO "Order" (
      id, "orderNo", "userId", status, "recipientName", "recipientPhone",
      address, "subtotalCents", "shippingCents", "taxCents", "totalCents",
      "paymentMethod", "idempotencyKey", "createdAt", "updatedAt"
    )
    VALUES (
      ${input.id}, ${input.orderNo}, ${input.userId},
      ${input.status ?? "PENDING_SHIPMENT"}::"OrderStatus",
      ${"取消测试收货人"}, ${"13800138000"},
      ${"云南省保山市隆阳区取消测试路 1 号"},
      ${lineTotalCents}, 0, 0, ${lineTotalCents}, ${"MOCK"},
      ${randomUUID()}, ${now}, ${now}
    )
  `;
  await sql`
    INSERT INTO "OrderItem" (
      id, "orderId", "productId", "productName", "productSpec",
      "unitPriceCents", "imageUrl", quantity, "lineTotalCents"
    )
    VALUES (
      ${randomUUID()}, ${input.id}, ${input.productId}, ${input.productName},
      ${"200g"}, ${input.unitPriceCents},
      ${"/images/products/yunnan-baoshan-honey.webp"},
      ${input.quantity}, ${lineTotalCents}
    )
  `;
}

async function getOrderState(
  sql: ReturnType<typeof getSql>,
  orderId: string,
): Promise<{ status: string; stock: number } | null> {
  const rows = (await sql`
    SELECT o.status::text AS status, p.stock AS stock
    FROM "Order" o
    JOIN "OrderItem" oi ON oi."orderId" = o.id
    JOIN "Product" p ON p.id = oi."productId"
    WHERE o.id = ${orderId}
    LIMIT 1
  `) as Array<{ status: string; stock: number }>;
  return rows[0] ?? null;
}

test.describe("后台取消订单与库存回补（M5-07 / AAC-06）", () => {
  test.describe.configure({ timeout: 150_000 });

  test("取消待发货订单需二次确认，状态变为已取消、库存回补、顾客端同步；非待发货无取消入口", async ({
    page,
    browser,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const productId = `e2e-m507-product-${stamp}`;
    const orderId = `e2e-m507-order-${stamp}`;
    const shippedId = `e2e-m507-shipped-${stamp}`;
    const orderNo = uniqueOrderNo(1);
    const shippedOrderNo = uniqueOrderNo(2);
    const adminUserId = await createAdminUser(page, "cancel-admin");
    const userContext = await browser.newContext();
    const userPage = await userContext.newPage();
    const customerEmail = uniqueEmail("cancel-customer");
    let userId = "";

    try {
      await registerViaUi(userPage, {
        nickname: "取消测试顾客",
        email: customerEmail,
      });
      userId = await getUserIdByEmail(sql, customerEmail);
      await insertInactiveProduct(sql, {
        id: productId,
        slug: productId,
        name: "取消回补测试豆",
        stock: 7,
      });
      await insertOrder(sql, {
        id: orderId,
        orderNo,
        userId,
        productId,
        productName: "取消回补快照咖啡",
        unitPriceCents: 5800,
        quantity: 3,
      });
      await insertOrder(sql, {
        id: shippedId,
        orderNo: shippedOrderNo,
        userId,
        productId,
        productName: "已发货不可取消咖啡",
        unitPriceCents: 5800,
        quantity: 1,
        status: "SHIPPED",
      });

      await page.goto(`/admin/orders/${orderId}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "订单详情" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "标记为已发货" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "取消订单" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "标记为已完成" }),
      ).toHaveCount(0);

      // 取消二次确认不会生效。
      await page.getByRole("button", { name: "取消订单" }).click();
      const cancelDialog = page.getByRole("alertdialog");
      await expect(
        cancelDialog.getByRole("heading", { name: "确认取消订单？" }),
      ).toBeVisible();
      await expect(cancelDialog).toContainText("回补库存");
      await cancelDialog
        .getByRole("button", { name: "取消", exact: true })
        .click();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      expect(await getOrderState(sql, orderId)).toEqual({
        status: "PENDING_SHIPMENT",
        stock: 7,
      });
      await expect(page.getByRole("status")).toHaveCount(0);

      // 确认取消：状态变为已取消，库存 7 → 10（回补 3 件），提示保存成功。
      await page.getByRole("button", { name: "取消订单" }).click();
      const confirmDialog = page.getByRole("alertdialog");
      await Promise.all([
        page.waitForURL(
          `${BASE_URL}/admin/orders/${orderId}?saved=cancelled`,
        ),
        confirmDialog.getByRole("button", { name: "确认取消" }).click(),
      ]);
      await expect(page.getByRole("status")).toHaveText(
        "订单已取消，库存已回补。",
      );
      expect(await getOrderState(sql, orderId)).toEqual({
        status: "CANCELLED",
        stock: 10,
      });
      await expect(page.getByText("已取消").first()).toBeVisible();
      await expect(
        page.getByRole("button", { name: "标记为已发货" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "标记为已完成" }),
      ).toHaveCount(0);
      await expect(page.getByRole("button", { name: "取消订单" })).toHaveCount(
        0,
      );
      await expect(page.getByText("无可执行的状态操作。")).toBeVisible();

      // 订单商品快照与金额不变。
      const items = (await sql`
        SELECT "productName", "unitPriceCents", quantity, "lineTotalCents"
        FROM "OrderItem" WHERE "orderId" = ${orderId}
      `) as Array<{
        productName: string;
        unitPriceCents: number;
        quantity: number;
        lineTotalCents: number;
      }>;
      expect(items).toEqual([
        {
          productName: "取消回补快照咖啡",
          unitPriceCents: 5800,
          quantity: 3,
          lineTotalCents: 17400,
        },
      ]);

      // 顾客端列表与详情同步显示已取消。
      await userPage.goto("/orders");
      await expect(
        userPage.getByRole("article", { name: `订单 ${orderNo}` }),
      ).toContainText("已取消");
      await userPage.goto(`/orders/${orderId}`);
      await expect(userPage.getByText("已取消").first()).toBeVisible();

      // 已发货订单没有取消入口。
      await page.goto(`/admin/orders/${shippedId}`);
      await expect(
        page.getByRole("button", { name: "标记为已完成" }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "取消订单" })).toHaveCount(
        0,
      );
      expect(await getOrderState(sql, shippedId)).toEqual({
        status: "SHIPPED",
        stock: 10,
      });
    } finally {
      await sql`DELETE FROM "Order" WHERE id = ${orderId}`;
      await sql`DELETE FROM "Order" WHERE id = ${shippedId}`;
      await sql`DELETE FROM "Product" WHERE id = ${productId}`;
      await deleteTestUser(sql, userId);
      await deleteTestUser(sql, adminUserId);
      await userContext.close();
    }
  });

  test("匿名与普通用户重放取消请求被拒绝；重复取消不再回补库存", async ({
    page,
    browser,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const productId = `e2e-m507-forged-product-${stamp}`;
    const orderId = `e2e-m507-forged-order-${stamp}`;
    const orderNo = uniqueOrderNo(3);
    const adminUserId = await createAdminUser(page, "forged-admin");
    const customerId = `e2e-m507-customer-${stamp}`;
    const customerEmail = uniqueEmail("forged-customer");
    const normalContext = await browser.newContext();
    const normalPage = await normalContext.newPage();
    const anonContext = await browser.newContext();
    const normalEmail = uniqueEmail("forged-normal");
    let normalUserId = "";

    try {
      const now = new Date().toISOString();
      await sql`
        INSERT INTO "User" (
          id, name, email, "emailVerified", role, "createdAt", "updatedAt"
        )
        VALUES (
          ${customerId}, ${"越权取消测试顾客"}, ${customerEmail}, false,
          ${"USER"}, ${now}, ${now}
        )
      `;
      await insertInactiveProduct(sql, {
        id: productId,
        slug: productId,
        name: "越权取消测试豆",
        stock: 7,
      });
      await insertOrder(sql, {
        id: orderId,
        orderNo,
        userId: customerId,
        productId,
        productName: "越权取消测试咖啡",
        unitPriceCents: 5800,
        quantity: 3,
      });

      // 捕获管理员真实取消请求后中止。
      await page.goto(`/admin/orders/${orderId}`);
      await waitForReact(page, "main button");
      await page.getByRole("button", { name: "取消订单" }).click();
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toBeVisible();

      const requestPromise = page.waitForRequest(
        (request) =>
          request.method() === "POST" &&
          Boolean(request.headers()["next-action"]),
        { timeout: 20_000 },
      );
      await page.route(`**/admin/orders/${orderId}*`, async (route) => {
        if (route.request().method() === "POST") {
          await route.abort();
        } else {
          await route.continue();
        }
      });
      const clickPromise = dialog
        .getByRole("button", { name: "确认取消" })
        .click()
        .catch(() => undefined);
      const request = await requestPromise;
      const headers = await request.allHeaders();
      const body = request.postDataBuffer();
      expect(body, "Server Action 请求应包含请求体").not.toBeNull();
      const captured = { url: request.url(), headers, body: body! };
      await clickPromise;
      await page.unroute(`**/admin/orders/${orderId}*`);

      expect(await getOrderState(sql, orderId)).toEqual({
        status: "PENDING_SHIPMENT",
        stock: 7,
      });

      // 普通用户注册（无管理员角色）。
      await registerViaUi(normalPage, {
        nickname: "构造请求普通用户",
        email: normalEmail,
      });
      normalUserId = await getUserIdByEmail(sql, normalEmail);

      function replayHeaders() {
        const result: Record<string, string> = {};
        for (const [name, value] of Object.entries(captured.headers)) {
          const lower = name.toLowerCase();
          if (
            lower === "cookie" ||
            lower === "host" ||
            lower === "content-length"
          ) {
            continue;
          }
          result[name] = value;
        }
        return result;
      }

      for (const context of [anonContext, normalContext]) {
        const response = await context.request.fetch(captured.url, {
          method: "POST",
          headers: replayHeaders(),
          data: captured.body,
        });
        const text = await response.text();
        expect(text).not.toContain("Failed to find Server Action");
        expect(text).toContain("无权限执行该操作");
      }
      expect(await getOrderState(sql, orderId)).toEqual({
        status: "PENDING_SHIPMENT",
        stock: 7,
      });

      // 管理员正常取消：状态变为已取消，库存 7 → 10。
      await page.goto(`/admin/orders/${orderId}`);
      await waitForReact(page, "main button");
      await page.getByRole("button", { name: "取消订单" }).click();
      await Promise.all([
        page.waitForURL(
          `${BASE_URL}/admin/orders/${orderId}?saved=cancelled`,
        ),
        page
          .getByRole("alertdialog")
          .getByRole("button", { name: "确认取消" })
          .click(),
      ]);
      expect(await getOrderState(sql, orderId)).toEqual({
        status: "CANCELLED",
        stock: 10,
      });

      // 重放已成功过的取消请求：服务端拒绝，库存不会二次回补。
      const repeatResponse = await page.context().request.fetch(captured.url, {
        method: "POST",
        headers: replayHeaders(),
        data: captured.body,
      });
      const repeatText = await repeatResponse.text();
      expect(repeatText).not.toContain("Failed to find Server Action");
      expect(repeatText).toContain("只有待发货订单可以取消");
      expect(await getOrderState(sql, orderId)).toEqual({
        status: "CANCELLED",
        stock: 10,
      });
    } finally {
      await sql`DELETE FROM "Order" WHERE id = ${orderId}`;
      await sql`DELETE FROM "Product" WHERE id = ${productId}`;
      await deleteTestUser(sql, customerId);
      await deleteTestUser(sql, normalUserId);
      await deleteTestUser(sql, adminUserId);
      await normalContext.close();
      await anonContext.close();
    }
  });
});
