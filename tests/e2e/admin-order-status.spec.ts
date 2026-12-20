import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import {
  getProductBySlug,
  getSql,
  getUserIdByEmail,
} from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";
const PRODUCT_SLUG = "ethiopia-yirgacheffe-washed";

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function uniqueEmail(label: string): string {
  return `e2e-m506-${label}-${uniqueSuffix()}@example.com`;
}

function uniqueOrderNo(index: number): string {
  return `MM209914${String(Date.now()).slice(-8)}${String(index).padStart(2, "0")}${Math.floor(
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
  await registerViaUi(page, { nickname: "订单流转测试员", email });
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
      ${"状态流转收货人"}, ${"13800138000"},
      ${"云南省保山市隆阳区状态流转路 1 号"},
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

async function getOrderStatus(
  sql: ReturnType<typeof getSql>,
  orderId: string,
): Promise<string | null> {
  const rows = (await sql`
    SELECT status::text AS status FROM "Order" WHERE id = ${orderId} LIMIT 1
  `) as Array<{ status: string }>;
  return rows[0]?.status ?? null;
}

test.describe("后台订单状态流转（M5-06 / AAC-05）", () => {
  test.describe.configure({ timeout: 150_000 });

  test("待发货 → 已发货 → 已完成需二次确认，顾客端同步且终态无操作", async ({
    page,
    browser,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const orderId = `e2e-m506-order-${stamp}`;
    const orderNo = uniqueOrderNo(1);
    const adminUserId = await createAdminUser(page, "advance-admin");
    const userContext = await browser.newContext();
    const userPage = await userContext.newPage();
    const customerEmail = uniqueEmail("advance-customer");
    const product = await getProductBySlug(sql, PRODUCT_SLUG);
    let userId = "";

    try {
      await registerViaUi(userPage, {
        nickname: "状态流转顾客",
        email: customerEmail,
      });
      userId = await getUserIdByEmail(sql, customerEmail);
      await insertOrder(sql, {
        id: orderId,
        orderNo,
        userId,
        productId: product.id,
        productName: "状态流转快照咖啡",
        unitPriceCents: 5800,
        quantity: 2,
      });

      await page.goto(`/admin/orders/${orderId}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "订单详情" }),
      ).toBeVisible();
      await expect(page.getByText("待发货").first()).toBeVisible();
      await expect(
        page.getByRole("button", { name: "标记为已发货" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "标记为已完成" }),
      ).toHaveCount(0);

      // 取消二次确认不写库。
      await page.getByRole("button", { name: "标记为已发货" }).click();
      const shipDialog = page.getByRole("alertdialog");
      await expect(
        shipDialog.getByRole("heading", { name: "确认发货？" }),
      ).toBeVisible();
      await expect(shipDialog).toContainText("顾客端");
      await shipDialog.getByRole("button", { name: "取消" }).click();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      expect(await getOrderStatus(sql, orderId)).toBe("PENDING_SHIPMENT");
      await expect(page.getByRole("status")).toHaveCount(0);

      // 确认发货。
      await page.getByRole("button", { name: "标记为已发货" }).click();
      const confirmShip = page.getByRole("alertdialog");
      await Promise.all([
        page.waitForURL(`${BASE_URL}/admin/orders/${orderId}?saved=shipped`),
        confirmShip.getByRole("button", { name: "确认发货" }).click(),
      ]);
      await expect(page.getByRole("status")).toHaveText(
        "订单已标记为已发货。",
      );
      expect(await getOrderStatus(sql, orderId)).toBe("SHIPPED");
      await expect(
        page.getByRole("button", { name: "标记为已完成" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "标记为已发货" }),
      ).toHaveCount(0);

      // 顾客端列表与详情同步显示已发货。
      await userPage.goto("/orders");
      const customerListCard = userPage.getByRole("article", {
        name: `订单 ${orderNo}`,
      });
      await expect(customerListCard).toBeVisible();
      await expect(customerListCard).toContainText("已发货");
      await userPage.goto(`/orders/${orderId}`);
      await expect(userPage.getByText("已发货").first()).toBeVisible();

      // 确认完成。
      await page.goto(`/admin/orders/${orderId}`);
      await page.getByRole("button", { name: "标记为已完成" }).click();
      const completeDialog = page.getByRole("alertdialog");
      await expect(
        completeDialog.getByRole("heading", { name: "确认完成？" }),
      ).toBeVisible();
      await Promise.all([
        page.waitForURL(
          `${BASE_URL}/admin/orders/${orderId}?saved=completed`,
        ),
        completeDialog.getByRole("button", { name: "确认完成" }).click(),
      ]);
      await expect(page.getByRole("status")).toHaveText(
        "订单已标记为已完成。",
      );
      expect(await getOrderStatus(sql, orderId)).toBe("COMPLETED");
      await expect(
        page.getByRole("button", { name: "标记为已发货" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "标记为已完成" }),
      ).toHaveCount(0);
      await expect(page.getByText("无可执行的状态操作。")).toBeVisible();

      // 顾客端同步显示已完成。
      await userPage.goto(`/orders/${orderId}`);
      await expect(userPage.getByText("已完成").first()).toBeVisible();
      await userPage.goto("/orders");
      await expect(
        userPage.getByRole("article", { name: `订单 ${orderNo}` }),
      ).toContainText("已完成");

      // 订单快照与金额保持不变。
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
          productName: "状态流转快照咖啡",
          unitPriceCents: 5800,
          quantity: 2,
          lineTotalCents: 11600,
        },
      ]);

      // 后台列表同步展示新状态。
      await page.goto(
        `/admin/orders?q=${encodeURIComponent(orderNo)}`,
      );
      await expect(page.getByRole("row", { name: new RegExp(orderNo) })).toContainText(
        "已完成",
      );
    } finally {
      await sql`DELETE FROM "Order" WHERE id = ${orderId}`;
      await deleteTestUser(sql, userId);
      await deleteTestUser(sql, adminUserId);
      await userContext.close();
    }
  });

  test("篡改状态跳级被服务端拒绝；匿名与普通用户重放 action 被拒绝且不写库", async ({
    page,
    browser,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const orderId = `e2e-m506-forged-${stamp}`;
    const orderNo = uniqueOrderNo(2);
    const adminUserId = await createAdminUser(page, "forged-admin");
    const customerId = `e2e-m506-customer-${stamp}`;
    const customerEmail = uniqueEmail("forged-customer");
    const product = await getProductBySlug(sql, PRODUCT_SLUG);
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
          ${customerId}, ${"越权测试顾客"}, ${customerEmail}, false,
          ${"USER"}, ${now}, ${now}
        )
      `;
      await insertOrder(sql, {
        id: orderId,
        orderNo,
        userId: customerId,
        productId: product.id,
        productName: "越权测试咖啡",
        unitPriceCents: 5800,
        quantity: 1,
      });

      // 1. 管理员会话下篡改 nextStatus 跳级：服务端按当前状态拒绝。
      await page.goto(`/admin/orders/${orderId}`);
      await page.getByRole("button", { name: "标记为已发货" }).click();
      const tamperDialog = page.getByRole("alertdialog");
      await expect(tamperDialog).toBeVisible();
      await tamperDialog
        .locator('input[name="nextStatus"]')
        .evaluate((element) => {
          (element as HTMLInputElement).value = "COMPLETED";
        });
      await tamperDialog.getByRole("button", { name: "确认发货" }).click();
      await expect(tamperDialog.getByRole("alert")).toHaveText(
        "当前状态为“待发货”，不能变更为“已完成”。",
      );
      await expect(page).toHaveURL(
        `${BASE_URL}/admin/orders/${orderId}`,
      );
      expect(await getOrderStatus(sql, orderId)).toBe("PENDING_SHIPMENT");
      await tamperDialog.getByRole("button", { name: "取消" }).click();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);

      // 2. 捕获真实管理员状态推进请求并在匿名/普通用户上下文重放。
      await page.goto(`/admin/orders/${orderId}`);
      await waitForReact(page, "main button");
      await page.getByRole("button", { name: "标记为已发货" }).click();
      const captureDialog = page.getByRole("alertdialog");
      await expect(captureDialog).toBeVisible();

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
      const clickPromise = captureDialog
        .getByRole("button", { name: "确认发货" })
        .click()
        .catch(() => undefined);
      const request = await requestPromise;
      const headers = await request.allHeaders();
      const body = request.postDataBuffer();
      expect(body, "Server Action 请求应包含请求体").not.toBeNull();
      const captured = { url: request.url(), headers, body: body! };
      await clickPromise;
      await page.unroute(`**/admin/orders/${orderId}*`);

      // 普通用户注册（无管理员角色）。
      await registerViaUi(normalPage, {
        nickname: "构造请求普通用户",
        email: normalEmail,
      });
      normalUserId = await getUserIdByEmail(sql, normalEmail);

      async function replayAction(
        context: Awaited<ReturnType<typeof browser.newContext>>,
      ) {
        const replayHeaders: Record<string, string> = {};
        for (const [name, value] of Object.entries(captured.headers)) {
          const lower = name.toLowerCase();
          if (
            lower === "cookie" ||
            lower === "host" ||
            lower === "content-length"
          ) {
            continue;
          }
          replayHeaders[name] = value;
        }
        const response = await context.request.fetch(captured.url, {
          method: "POST",
          headers: replayHeaders,
          data: captured.body,
        });
        return response.text();
      }

      for (const context of [anonContext, normalContext]) {
        const responseText = await replayAction(context);
        expect(responseText).not.toContain("Failed to find Server Action");
        expect(responseText).toContain("无权限执行该操作");
      }

      // 没有任何写入：订单仍为待发货。
      expect(await getOrderStatus(sql, orderId)).toBe("PENDING_SHIPMENT");
    } finally {
      await sql`DELETE FROM "Order" WHERE id = ${orderId}`;
      await deleteTestUser(sql, customerId);
      await deleteTestUser(sql, normalUserId);
      await deleteTestUser(sql, adminUserId);
      await normalContext.close();
      await anonContext.close();
    }
  });
});
