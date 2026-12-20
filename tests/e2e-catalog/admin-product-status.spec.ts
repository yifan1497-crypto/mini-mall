import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import {
  getSql,
  getUserIdByEmail,
  insertCartItem,
} from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function uniqueEmail(label: string): string {
  return `e2e-m504-${label}-${uniqueSuffix()}@example.com`;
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
}

async function createAdminUser(page: Page, label: string) {
  const sql = getSql();
  const email = uniqueEmail(label);
  await registerViaUi(page, { nickname: "商品状态下测试员", email });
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

async function deleteTempProduct(
  sql: ReturnType<typeof getSql>,
  id: string,
) {
  if (!id) return;
  await sql`DELETE FROM "Product" WHERE id = ${id}`;
}

async function insertTempProduct(
  sql: ReturnType<typeof getSql>,
  input: {
    id: string;
    slug: string;
    name: string;
    isActive?: boolean;
    stock?: number;
    priceCents?: number;
  },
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
      ARRAY['测试风味']::text[], 200, ${input.priceCents ?? 5800},
      ${input.stock ?? 10}, ${"后台上下架与删除规则测试商品。"},
      ${"/images/products/yunnan-baoshan-honey.webp"},
      ${input.isActive ?? true}, false, NOW(), NOW()
    )
  `;
}

async function insertHistoricalOrder(
  sql: ReturnType<typeof getSql>,
  input: {
    orderId: string;
    userId: string;
    productId: string;
    productName: string;
    priceCents: number;
  },
) {
  const now = new Date().toISOString();
  await sql`
    INSERT INTO "Order" (
      id, "orderNo", "userId", status, "recipientName", "recipientPhone",
      address, "subtotalCents", "shippingCents", "taxCents", "totalCents",
      "paymentMethod", "idempotencyKey", "createdAt", "updatedAt"
    )
    VALUES (
      ${input.orderId}, ${`MM20991218${Date.now()}${Math.floor(Math.random() * 100)}`},
      ${input.userId}, ${"PENDING_SHIPMENT"}::"OrderStatus",
      ${"测试收货人"}, ${"13800138000"}, ${"云南省保山市隆阳区测试路 1 号"},
      ${input.priceCents}, 0, 0, ${input.priceCents}, ${"MOCK"},
      ${randomUUID()}, ${now}, ${now}
    )
  `;
  await sql`
    INSERT INTO "OrderItem" (
      id, "orderId", "productId", "productName", "productSpec",
      "unitPriceCents", "imageUrl", quantity, "lineTotalCents"
    )
    VALUES (
      ${randomUUID()}, ${input.orderId}, ${input.productId},
      ${input.productName}, ${"200g"}, ${input.priceCents},
      ${"/images/products/yunnan-baoshan-honey.webp"}, 1, ${input.priceCents}
    )
  `;
}

function productRow(page: Page, name: string) {
  return page
    .locator('table[aria-label="商品列表"] tbody tr')
    .filter({ hasText: name });
}

test.describe("后台商品上下架与删除规则（M5-04 / AAC-03、AAC-04）", () => {
  test.describe.configure({ timeout: 180_000 });

  test("下架与上架需二次确认；下架后顾客端消失、购物车不可购买、结算阻止、历史订单不变", async ({
    page,
    browser,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const productId = `e2e-m504-toggle-${stamp}`;
    const slug = `e2e-m504-toggle-${stamp}`;
    const name = `E2E 上下架商品 ${stamp}`;
    const orderId = `e2e-m504-order-${stamp}`;
    const adminUserId = await createAdminUser(page, "toggle-admin");
    const userContext = await browser.newContext();
    const userPage = await userContext.newPage();
    const userEmail = uniqueEmail("toggle-user");
    let userId = "";

    try {
      await insertTempProduct(sql, { id: productId, slug, name });

      // 普通用户注册、加购，并存在一笔历史订单快照。
      await registerViaUi(userPage, {
        nickname: "下单测试用户",
        email: userEmail,
      });
      userId = await getUserIdByEmail(sql, userEmail);
      await insertCartItem(sql, { userId, productId, quantity: 1 });
      await insertHistoricalOrder(sql, {
        orderId,
        userId,
        productId,
        productName: name,
        priceCents: 5800,
      });

      // 管理员：有历史订单的删除按钮禁用，仅可下架。
      await page.goto(`/admin/products?q=${encodeURIComponent(stamp)}`);
      let row = productRow(page, name);
      await expect(row).toBeVisible();
      await expect(row).toContainText("已上架");
      await expect(row.getByText("有历史订单，仅可下架")).toBeVisible();
      await expect(
        row.getByRole("button", { name: `删除 ${name}` }),
      ).toBeDisabled();

      // 取消二次确认不会生效。
      await row.getByRole("button", { name: `下架 ${name}` }).click();
      const offDialog = page.getByRole("alertdialog");
      await expect(
        offDialog.getByRole("heading", { name: "下架商品？" }),
      ).toBeVisible();
      await expect(offDialog).toContainText("历史订单不受影响");
      await offDialog.getByRole("button", { name: "取消" }).click();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      const beforeConfirm = (await sql`
        SELECT "isActive" FROM "Product" WHERE id = ${productId}
      `) as Array<{ isActive: boolean }>;
      expect(beforeConfirm[0]?.isActive).toBe(true);

      // 确认下架：提示、状态、数据库同步。
      await row.getByRole("button", { name: `下架 ${name}` }).click();
      const confirmOff = page.getByRole("alertdialog");
      await Promise.all([
        page.waitForURL(`${BASE_URL}/admin/products?saved=deactivated`),
        confirmOff.getByRole("button", { name: "确认下架" }).click(),
      ]);
      await expect(page.getByRole("status")).toHaveText("商品已下架。");

      await page.goto(`/admin/products?q=${encodeURIComponent(stamp)}`);
      row = productRow(page, name);
      await expect(row).toContainText("已下架");
      expect(
        ((await sql`
          SELECT "isActive" FROM "Product" WHERE id = ${productId}
        `) as Array<{ isActive: boolean }>)[0]?.isActive,
      ).toBe(false);

      // 顾客端列表/搜索/详情消失（详情返回 404）。
      await userPage.goto(`/products?q=${encodeURIComponent(stamp)}`);
      await expect(
        userPage.getByRole("article", { name }),
      ).toHaveCount(0);
      const detailResponse = await userPage.goto(`/products/${slug}`);
      expect(detailResponse?.status()).toBe(404);

      // 购物车标记不可购买，结算按钮禁用；直接访问结算页被重定向回购物车。
      await userPage.goto("/cart");
      await expect(userPage.getByText("商品已下架，不可购买")).toBeVisible();
      await expect(
        userPage.getByRole("button", { name: "去结算" }),
      ).toBeDisabled();
      await expect(
        userPage.getByText(
          "购物车中有商品库存不足、售罄或已下架，请调整数量或删除后再结算。",
        ),
      ).toBeVisible();
      await userPage.goto("/checkout");
      await expect(userPage).toHaveURL(
        `${BASE_URL}/cart?notice=unavailable`,
      );
      await expect(
        userPage.getByText(/无法进入结算：购物车中有商品库存不足、售罄或已下架/),
      ).toBeVisible();

      // 历史订单快照仍可查看且内容不变。
      await userPage.goto(`/orders/${orderId}`);
      await expect(
        userPage.getByRole("heading", { level: 1, name: "订单详情" }),
      ).toBeVisible();
      await expect(userPage.getByText(name).first()).toBeVisible();
      const snapshot = (await sql`
        SELECT "productName", "unitPriceCents"
        FROM "OrderItem" WHERE "orderId" = ${orderId}
      `) as Array<{ productName: string; unitPriceCents: number }>;
      expect(snapshot[0]).toEqual({
        productName: name,
        unitPriceCents: 5800,
      });

      // 重新上架同样需要二次确认；顾客端恢复可见，购物车恢复可结算。
      await page.goto(`/admin/products?q=${encodeURIComponent(stamp)}`);
      await productRow(page, name)
        .getByRole("button", { name: `上架 ${name}` })
        .click();
      const onDialog = page.getByRole("alertdialog");
      await expect(
        onDialog.getByRole("heading", { name: "上架商品？" }),
      ).toBeVisible();
      await Promise.all([
        page.waitForURL(`${BASE_URL}/admin/products?saved=activated`),
        onDialog.getByRole("button", { name: "确认上架" }).click(),
      ]);
      await expect(page.getByRole("status")).toHaveText("商品已上架。");

      await userPage.goto(`/products/${slug}`);
      await expect(
        userPage.getByRole("heading", { level: 1, name }),
      ).toBeVisible();
      await userPage.goto("/cart");
      await expect(
        userPage.getByText("商品已下架，不可购买"),
      ).toHaveCount(0);
      await expect(
        userPage.getByRole("link", { name: "去结算" }),
      ).toBeVisible();
    } finally {
      await sql`DELETE FROM "Order" WHERE id = ${orderId}`;
      await deleteTestUser(sql, userId);
      await deleteTempProduct(sql, productId);
      await deleteTestUser(sql, adminUserId);
      await userContext.close();
    }
  });

  test("无订单商品删除需二次确认并级联清理购物车项；取消不会删除", async ({
    page,
    browser,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const productId = `e2e-m504-delete-${stamp}`;
    const slug = `e2e-m504-delete-${stamp}`;
    const name = `E2E 可删除商品 ${stamp}`;
    const adminUserId = await createAdminUser(page, "delete-admin");
    const userEmail = uniqueEmail("delete-user");
    const userContext = await browser.newContext();
    const userPage = await userContext.newPage();
    let userId = "";

    try {
      await insertTempProduct(sql, { id: productId, slug, name });

      // 准备一个带着购物车项的普通用户（独立上下文，避免覆盖管理员会话）。
      await registerViaUi(userPage, {
        nickname: "删除测试用户",
        email: userEmail,
      });
      userId = await getUserIdByEmail(sql, userEmail);
      await insertCartItem(sql, { userId, productId, quantity: 2 });

      await page.goto(`/admin/products?q=${encodeURIComponent(stamp)}`);
      const row = productRow(page, name);
      await expect(row).toBeVisible();
      const deleteButton = row.getByRole("button", { name: `删除 ${name}` });
      await expect(deleteButton).toBeEnabled();

      // 取消二次确认不会删除。
      await deleteButton.click();
      const cancelDialog = page.getByRole("alertdialog");
      await expect(
        cancelDialog.getByRole("heading", { name: "删除商品？" }),
      ).toBeVisible();
      await expect(cancelDialog).toContainText("不可恢复");
      await cancelDialog.getByRole("button", { name: "取消" }).click();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      const stillExists = (await sql`
        SELECT id FROM "Product" WHERE id = ${productId}
      `) as Array<{ id: string }>;
      expect(stillExists).toHaveLength(1);

      // 确认删除：商品消失，购物车项级联清理。
      await deleteButton.click();
      const confirmDialog = page.getByRole("alertdialog");
      await Promise.all([
        page.waitForURL(`${BASE_URL}/admin/products?saved=deleted`),
        confirmDialog.getByRole("button", { name: "确认删除" }).click(),
      ]);
      await expect(page.getByRole("status")).toHaveText("商品已删除。");

      const deleted = (await sql`
        SELECT id FROM "Product" WHERE id = ${productId}
      `) as Array<{ id: string }>;
      expect(deleted).toHaveLength(0);
      const cartItems = (await sql`
        SELECT id FROM "CartItem" WHERE "productId" = ${productId}
      `) as Array<{ id: string }>;
      expect(cartItems).toHaveLength(0);
      const detailResponse = await page.goto(`/products/${slug}`);
      expect(detailResponse?.status()).toBe(404);
    } finally {
      await deleteTestUser(sql, userId);
      await deleteTempProduct(sql, productId);
      await deleteTestUser(sql, adminUserId);
      await userContext.close();
    }
  });

  test("匿名与普通用户重放上下架/删除 Server Action 请求均被拒绝且不写库", async ({
    page,
    browser,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const productId = `e2e-m504-forged-${stamp}`;
    const slug = `e2e-m504-forged-${stamp}`;
    const name = `E2E 越权测试商品 ${stamp}`;
    const adminUserId = await createAdminUser(page, "forged-admin");
    const normalEmail = uniqueEmail("forged-user");
    const normalContext = await browser.newContext();
    const normalPage = await normalContext.newPage();
    const anonContext = await browser.newContext();
    let normalUserId = "";

    async function captureAction(
      triggerName: string,
      confirmName: string,
    ) {
      await page.goto(`/admin/products?q=${encodeURIComponent(stamp)}`);
      const row = productRow(page, name);
      await expect(row).toBeVisible();
      await waitForReact(
        page,
        'table[aria-label="商品列表"] tbody tr button',
      );
      await row.getByRole("button", { name: triggerName }).click();
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toBeVisible();

      const requestPromise = page.waitForRequest(
        (request) =>
          request.method() === "POST" &&
          Boolean(request.headers()["next-action"]),
        { timeout: 20_000 },
      );
      await page.route("**/admin/products*", async (route) => {
        if (route.request().method() === "POST") {
          await route.abort();
        } else {
          await route.continue();
        }
      });
      const clickPromise = dialog
        .getByRole("button", { name: confirmName })
        .click()
        .catch(() => undefined);
      const request = await requestPromise;
      const headers = await request.allHeaders();
      const body = request.postDataBuffer();
      expect(body, "Server Action 请求应包含请求体").not.toBeNull();
      const captured = { url: request.url(), headers, body: body! };
      await clickPromise;
      await page.unroute("**/admin/products*");
      return captured;
    }

    async function replayAction(
      context: Awaited<ReturnType<typeof browser.newContext>>,
      captured: { url: string; headers: Record<string, string>; body: Buffer },
    ) {
      // 不复制管理员 Cookie；请求自动使用目标上下文自身的 Cookie。
      const headers: Record<string, string> = {};
      for (const [name, value] of Object.entries(captured.headers)) {
        const lower = name.toLowerCase();
        if (
          lower === "cookie" ||
          lower === "host" ||
          lower === "content-length"
        ) {
          continue;
        }
        headers[name] = value;
      }
      const response = await context.request.fetch(captured.url, {
        method: "POST",
        headers,
        data: captured.body,
      });
      return { status: response.status(), text: await response.text() };
    }

    try {
      await insertTempProduct(sql, { id: productId, slug, name });

      // 普通用户注册（无管理员角色）。
      await registerViaUi(normalPage, {
        nickname: "构造请求普通用户",
        email: normalEmail,
      });
      normalUserId = await getUserIdByEmail(sql, normalEmail);

      const capturedToggle = await captureAction(
        `下架 ${name}`,
        "确认下架",
      );
      const capturedDelete = await captureAction(
        `删除 ${name}`,
        "确认删除",
      );

      for (const context of [anonContext, normalContext]) {
        for (const captured of [capturedToggle, capturedDelete]) {
          const result = await replayAction(context, captured);
          expect(result.text).not.toContain("Failed to find Server Action");
          expect(result.text).toContain("无权限执行该操作");
        }
      }

      // 没有任何写入：商品仍存在且保持上架。
      const existing = (await sql`
        SELECT "isActive", slug FROM "Product" WHERE id = ${productId}
      `) as Array<{ isActive: boolean; slug: string }>;
      expect(existing).toEqual([{ isActive: true, slug }]);
    } finally {
      await deleteTestUser(sql, normalUserId);
      await deleteTempProduct(sql, productId);
      await deleteTestUser(sql, adminUserId);
      await normalContext.close();
      await anonContext.close();
    }
  });
});
